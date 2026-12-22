import {center} from './editor-geometry.js';
import type {Layer} from './contracts.js';
import type {Point} from './editor-geometry.js';

export type Drawing=Extract<Layer,{kind:'drawing'}>;
export function paintDrawing(ctx:CanvasRenderingContext2D,layer:Drawing) {
  const {width,height}=layer.rect;
  const toPixel=([x,y]:[number,number])=>[x*width,y*height] as const;
  const first=toPixel(layer.points[0]),last=toPixel(layer.points[layer.points.length-1]);
  ctx.lineWidth=layer.thickness;
  ctx.strokeStyle=ctx.fillStyle=layer.color;
  ctx.lineCap=layer.tool==='pencil'?'butt':'round';
  ctx.lineJoin='round';
  ctx.beginPath();
  if(layer.tool==='ellipse') {
    ctx.ellipse((first[0]+last[0])/2,(first[1]+last[1])/2,
      Math.abs(last[0]-first[0])/2,Math.abs(last[1]-first[1])/2,0,0,Math.PI*2);
  } else if(layer.tool==='rectangle') {
    ctx.rect(first[0],first[1],last[0]-first[0],last[1]-first[1]);
  } else {
    const path=layer.tool==='line'||layer.tool==='arrow'?[first,last]:layer.points.map(toPixel);
    ctx.moveTo(...path[0]);
    for(const next of path.slice(1)) ctx.lineTo(...next);
    if(path.length===1) ctx.lineTo(path[0][0]+.001,path[0][1]);
    if(layer.tool==='arrow') {
      const theta=Math.atan2(last[1]-first[1],last[0]-first[0]),length=Math.max(7,layer.thickness*4);
      for(const angle of [theta-.5,theta+.5]) {
        ctx.moveTo(...last);
        ctx.lineTo(last[0]-Math.cos(angle)*length,last[1]-Math.sin(angle)*length);
      }
    }
  }
  if(layer.filled&&(layer.tool==='rectangle'||layer.tool==='ellipse')) ctx.fill();
  else ctx.stroke();
  for(const erasure of layer.erasures??[]) {
    ctx.globalCompositeOperation='destination-out';
    ctx.lineCap='round';
    ctx.lineWidth=erasure.thickness;
    ctx.beginPath();
    const [first,...points]=erasure.points.map(toPixel);
    ctx.moveTo(...first);
    for(const point of points) ctx.lineTo(...point);
    if(!points.length) ctx.lineTo(first[0]+.001,first[1]);
    ctx.stroke();
  }
}

export function drawing(id:string,tool:Drawing['tool'],color:string,thickness:number,filled:boolean,points:Point[]):Drawing {
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const point of points) {
    left=Math.min(left,point.x);right=Math.max(right,point.x);
    top=Math.min(top,point.y);bottom=Math.max(bottom,point.y);
  }
  const pad=tool==='arrow'?Math.max(8,thickness*4):thickness;
  const rect={x:Math.max(-32768,left-pad),y:Math.max(-32768,top-pad),
    width:Math.min(32768,Math.max(1,right-left+2*pad)),height:Math.min(32768,Math.max(1,bottom-top+2*pad))};
  return {id,tool,kind:'drawing',color,thickness,filled,rect,rotation:0,flipX:false,flipY:false,
    visible:true,locked:false,opacity:tool==='highlight'?.28:1,
    points:points.map(point=>[(point.x-rect.x)/rect.width,(point.y-rect.y)/rect.height])};
}

export function erase(layer:Drawing,points:Point[],thickness:number):Drawing {
  const pivot=center(layer.rect),theta=-layer.rotation*Math.PI/180;
  const c=Math.cos(theta),s=Math.sin(theta);
  const normalized:Drawing['points']=[];
  for(const p of points.slice(0,1024)) {
    const x=p.x-pivot.x,y=p.y-pivot.y;
    const u=.5+(x*c-y*s)*(layer.flipX?-1:1)/layer.rect.width;
    const v=.5+(x*s+y*c)*(layer.flipY?-1:1)/layer.rect.height;
    if(u>=-2&&u<=3&&v>=-2&&v<=3) normalized.push([u,v]);
  }
  if(!normalized.length||(layer.erasures?.length??0)>=48) return layer;
  return {...layer,erasures:[...layer.erasures??[],{points:normalized,thickness}]};
}
