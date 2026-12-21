import {requireDomain} from './core.js';
import type {ExportOptions, Output} from './contracts.js';

export type Inspection = {
  algorithm:'containers-v1'; format:string; bytes:number; width:number; height:number; megapixels:number;
  channelDepth:number|null; encoding:string; colorProfile:string; transparency:'possible'|'none'|'unknown';
  orientation:number|null; metadata:string[];
};
export type Pixels = {width:number;height:number;rgba:Uint8ClampedArray};
export interface QualityPort {
  inspect(bytes:Uint8Array, mime:string, width:number,height:number):Inspection;
  decode(bytes:Uint8Array,mime:string,signal?:AbortSignal):Promise<Pixels>;
}
export type Comparison = Awaited<ReturnType<typeof compare>>;
export const model = 'srgb-premultiplied-rgba-v1';
const yieldTask=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
export async function compare(a:Pixels,b:Pixels,extended:boolean,signal?:AbortSignal) {
  requireDomain(a.width===b.width && a.height===b.height,'INCOMPARABLE_DIMENSIONS',
    'Pixel comparison requires equal dimensions and corresponding coordinates.');
  let square=0, absolute=0, different=0, windows=0, similarity=0;
  for (let top=0;top<a.height;top+=8) {
    if(top && top%64===0) await yieldTask();
    signal?.throwIfAborted();
    for (let left=0;left<a.width;left+=8) {
      let sx=0,sy=0,sxx=0,syy=0,sxy=0,n=0;
      for (let y=top;y<Math.min(top+8,a.height);y++) {
        for (let x=left;x<Math.min(left+8,a.width);x++) {
          const i=(y*a.width+x)*4;
          let changed=false;
          for(let c=0;c<4;c++) {
            const p=c===3?a.rgba[i+3]/255:a.rgba[i+c]*a.rgba[i+3]/65025;
            const q=c===3?b.rgba[i+3]/255:b.rgba[i+c]*b.rgba[i+3]/65025;
            const delta=p-q;
            if(delta!==0) changed=true;
            absolute+=Math.abs(delta);
            if(extended) {
              square+=delta*delta;
              sx+=p;sy+=q;sxx+=p*p;syy+=q*q;sxy+=p*q;n++;
            }
          }
          if(changed) different++;
        }
      }
      if(extended) {
        const mx=sx/n,my=sy/n,vx=Math.max(0,sxx/n-mx*mx),vy=Math.max(0,syy/n-my*my),cov=sxy/n-mx*my;
        similarity+=((2*mx*my+0.0001)*(2*cov+0.0009))/((mx*mx+my*my+0.0001)*(vx+vy+0.0009));
        windows++;
      }
    }
  }
  const samples=a.width*a.height*4;
  return {algorithm:model,width:a.width,height:a.height,alignment:'pixel-coordinate' as const,
    color:'browser-decoded sRGB, premultiplied alpha' as const,changedPixels:different,
    meanAbsoluteError:absolute/samples,
    ...(extended?{psnr:square===0?null:10*Math.log10(samples/square),identical:square===0,
      ssim:Math.max(-1,Math.min(1,similarity/windows)),ssimVariant:'8x8 pooled premultiplied RGBA; population moments'}:{})};
}
export async function analyze(p:Pixels,signal?:AbortSignal) {
  let edges=0,fine=0,blocks=0,other=0,bc=0,oc=0,count=0;
  const luminance=(i:number)=>(.2126*p.rgba[i]+.7152*p.rgba[i+1]+.0722*p.rgba[i+2])/255;
  const stride=p.width*4;
  for(let y=1;y+1<p.height;y++) {
    if(y%64===0) await yieldTask();
    signal?.throwIfAborted();
    for(let x=1;x+1<p.width;x++) {
      const i=y*stride+x*4;
      if ([i,i-4,i+4,i-stride,i+stride].some(index=>p.rgba[index+3]!==255)) continue;
      const center=luminance(i);
      const left=luminance(i-4),right=luminance(i+4),top=luminance(i-stride),bottom=luminance(i+stride);
      const horizontal=Math.abs(center-left);
      edges+=Math.hypot(right-left,bottom-top)/2;
      fine+=Math.abs(4*center-left-right-top-bottom)/4;
      if(x%8===0) {blocks+=horizontal;bc++;} else {other+=horizontal;oc++;}
      count++;
    }
  }
  return {algorithm:'opaque-luma-spatial-v1',sampleCount:count,
    gradientMean:count?edges/count:null,highFrequencyResidual:count?fine/count:null,
    horizontalBlockBoundaryExcess:bc&&oc?blocks/bc-other/oc:null,
    classification:'estimated proxies',
    limitations:'Texture, noise, sharpening and compression can raise the same metrics. Block estimate assumes an 8-pixel grid. Transparent neighborhoods are excluded.'};
}
export async function optimize(
  options:Omit<ExportOptions,'mime'|'quality'|'encoding'>, candidates:Pick<ExportOptions,'mime'|'quality'|'encoding'>[],
  objective:'smallest'|'highest-fidelity', metric:'psnr'|'ssim',minimum:number,byteBudget:number|undefined,
  encode:(options:ExportOptions)=>Promise<Output>,port:QualityPort,signal?:AbortSignal
) {
  const reference=await encode({...options,mime:'image/png',quality:1,encoding:'lossless'});
  const pixels=await port.decode(reference.bytes,reference.mime,signal);
  let best:{output:Output; score:number; compare:Comparison; parameters:Pick<ExportOptions,'mime'|'quality'|'encoding'>}|undefined;
  const trials=[];
  for(const parameters of candidates) {
    signal?.throwIfAborted();
    const output=await encode({...options,...parameters});
    const result=await compare(pixels,await port.decode(output.bytes,output.mime,signal),true,signal);
    const score=metric==='psnr' ? result.psnr ?? Infinity : result.ssim ?? -Infinity;
    const qualifies=score>=minimum && (byteBudget===undefined || output.bytes.byteLength<=byteBudget);
    trials.push({parameters,bytes:output.bytes.byteLength,qualifies,comparison:result});
    if(!qualifies) continue;
    const smaller=!best || output.bytes.byteLength<best.output.bytes.byteLength;
    const higher=!best || score>best.score;
    if (!best || (objective==='smallest'
      ? smaller || (output.bytes.byteLength===best.output.bytes.byteLength && higher)
      : higher || (score===best.score && smaller))) best={output,score,compare:result,parameters};
  }
  requireDomain(best,'CONSTRAINT_UNSATISFIABLE','No tested encoding meets the supplied fidelity and byte constraints.');
  return {output:best.output,parameters:best.parameters,comparison:best.compare,trials};
}
