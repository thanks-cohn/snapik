import {presetFamilies} from './preset-catalog.js';
import {paintDrawing} from './drawing.js';
import {dimensions, maxBytes, maxPixels, type Project, type Stored} from './contracts.js';
import {requireDomain} from './core.js';
import type {Format, Media,State} from './application.js';
import type {QualityPort} from './quality.js';
import {inspectContainer,retainPngDensity} from './metadata.js';

const profile = 'canvas2d-srgb-v1';
const digest = async (bytes:Uint8Array<ArrayBuffer>) => Array.from(
  new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
export function encode(bytes:Uint8Array) {
  let result = '';
  for (let offset = 0; offset < bytes.length; offset += 24576) {
    result += btoa(String.fromCharCode(...bytes.subarray(offset,offset+24576)));
  }
  return result;
}
export const decode = (data:string) => Uint8Array.from(atob(data),character=>character.charCodeAt(0));
const file = (stored:Stored) => new Blob([decode(stored.data)],{type:stored.meta.mime});
const text = (b:Uint8Array,start:number,length:number) => String.fromCharCode(...b.subarray(start,start+length));
export function rasterHeader(b:Uint8Array<ArrayBuffer>) {
  const view = new DataView(b.buffer);
  if (b.length >= 24 && text(b,0,8) === '\x89PNG\r\n\x1a\n' && text(b,12,4) === 'IHDR') {
    return {mime:'image/png' as const,width:view.getUint32(16),height:view.getUint32(20)};
  }
  if (b.length > 4 && b[0]===255 && b[1]===216) {
    let offset = 2;
    while (offset+8 < b.length && b[offset] === 255) {
      const marker = b[offset+1];
      if (marker === 255) { offset++; continue; }
      if (marker === 218 || marker === 217) break;
      const length = view.getUint16(offset+2);
      if (length < 2 || offset+2+length > b.length) break;
      if ([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker) && length >= 8) {
        return {mime:'image/jpeg' as const,width:view.getUint16(offset+7),height:view.getUint16(offset+5)};
      }
      offset += 2+length;
    }
  }
  if (b.length >= 30 && text(b,0,4)==='RIFF' && text(b,8,4)==='WEBP') {
    const tag = text(b,12,4);
    if (tag === 'VP8X' && !(b[20]&2)) {
      return {mime:'image/webp' as const,width:1+b[24]+256*b[25]+65536*b[26],height:1+b[27]+256*b[28]+65536*b[29]};
    }
    if (tag === 'VP8L' && b[20]===47) {
      const bits = view.getUint32(21,true);
      return {mime:'image/webp' as const,width:1+(bits&16383),height:1+((bits>>>14)&16383)};
    }
    if (tag === 'VP8 ' && b[23]===157 && b[24]===1 && b[25]===42) {
      return {mime:'image/webp' as const,width:view.getUint16(26,true)&16383,height:view.getUint16(28,true)&16383};
    }
  }
}
const family = (id:string) => 'snipar-'+id;
const loadedFonts = new Map<string,Promise<FontFace>>();
function loadFont(id:string,bytes:ArrayBuffer) {
  const existing = loadedFonts.get(id);
  if (existing) return existing;
  const load = new FontFace(family(id),bytes).load().then(face=>{
    document.fonts.add(face);
    return face;
  });
  loadedFonts.set(id,load);
  void load.catch(()=>loadedFonts.delete(id));
  return load;
}
function fontType(signature:string) {
  switch(signature) {
    case '\x00\x01\x00\x00': case 'true': return 'font/ttf';
    case 'OTTO': return 'font/otf';
    case 'wOFF': return 'font/woff';
    case 'wOF2': return 'font/woff2';
  }
}
export function canvas(width:number,height:number) {
  const result = document.createElement('canvas');
  result.width=width;
  result.height=height;
  return result;
}
function context(canvas:HTMLCanvasElement) {
  const result = canvas.getContext('2d',{colorSpace:'srgb'});
  requireDomain(result,'RENDER_UNAVAILABLE','Canvas2D is unavailable.');
  return result;
}
export async function loadPreset(id:string,weight:number,italic:boolean) {
  const preset=presetFamilies.find(family=>family.id===id);
  requireDomain(preset,'MISSING_PRESET','This offline font is missing. Rebuild SNAPIK with the preset catalog.');
  const style=italic?'italic':'normal';
  const faces=preset.faces.filter(face=>face.style===style);
  const available=faces.length?faces:preset.faces;
  const cost=(face:typeof available[number])=>face.axes.wght?
    Math.max(0,face.axes.wght[0]-weight,weight-face.axes.wght[2]):Math.abs(face.weight-weight);
  const face=[...available].sort((a,b)=>cost(a)-cost(b))[0];
  const family='snipak-preset-'+id+'-'+face.style+'-'+face.weight;
  let pending=loadedFonts.get(family);
  if(!pending) {
    const source=globalThis.chrome?.runtime?.getURL(face.path)??new URL('/'+face.path,location.href).href;
    const font=new FontFace(family,`url("${source}")`,{style:face.style,
      weight:face.axes.wght?`${face.axes.wght[0]} ${face.axes.wght[2]}`:String(face.weight)});
    pending=font.load().then(loaded=>{document.fonts.add(loaded);return loaded;});
    loadedFonts.set(family,pending);
    void pending.catch(()=>loadedFonts.delete(family));
  }
  await pending;
  return family;
}

export type PaintView={x:number;y:number;scale:number};
export async function paint(target:HTMLCanvasElement,project:Project,resources:State['resources'],
  fit:'contain'|'stretch'='contain',matte:string|null=null,signal?:AbortSignal,resampling:'smooth'|'nearest'='smooth',view?:PaintView) {
  const ctx = context(target);
  ctx.imageSmoothingEnabled=resampling==='smooth';
  ctx.imageSmoothingQuality='high';
  const {width,height} = project.canvas;
  const ratioX = target.width/width;
  const ratioY = target.height/height;
  const scaleX = view?.scale ?? (fit === 'contain' ? Math.min(ratioX,ratioY) : ratioX);
  const scaleY = view?.scale ?? (fit === 'contain' ? scaleX : ratioY);
  const x = view?.x ?? (target.width-width*scaleX)/2;
  const y = view?.y ?? (target.height-height*scaleY)/2;
  ctx.clearRect(0,0,target.width,target.height);
  if (matte) {
    ctx.fillStyle=matte;
    ctx.fillRect(0,0,target.width,target.height);
  }
  ctx.save();
  try {
    ctx.translate(x,y);
    ctx.scale(scaleX,scaleY);
    if(!view){ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();}
    if (project.background) {
      ctx.fillStyle=project.background;
      ctx.fillRect(0,0,width,height);
    }
    for (const layer of project.layers) {
      signal?.throwIfAborted();
      if (!layer.visible || !layer.opacity) continue;
      const {width,height,x,y} = layer.rect;
      ctx.save();
      try {
        ctx.globalAlpha=layer.opacity;
        if(layer.blend) ctx.globalCompositeOperation=layer.blend;
        if(layer.adjustments) {
          const a=layer.adjustments;
          const presets={original:'',grayscale:'grayscale(1)',sepia:'sepia(1)',vivid:'saturate(1.45) contrast(1.1)',
            warm:'sepia(.24) saturate(1.2)',cool:'sepia(.15) hue-rotate(155deg) saturate(1.1)',
            vintage:'sepia(.45) contrast(.9)', 'high-contrast':'contrast(1.5)',invert:'invert(1)'};
          ctx.filter=`brightness(${a.brightness}) contrast(${a.contrast}) saturate(${a.saturation}) blur(${a.blur*Math.min(scaleX,scaleY)}px) ${presets[a.preset]}`.trim();
        }
        ctx.translate(x+width/2,y+height/2);
        ctx.rotate(layer.rotation*Math.PI/180);
        ctx.scale(layer.flipX ? -1 : 1,layer.flipY ? -1 : 1);
        if (layer.kind === 'image') {
          const image = await createImageBitmap(file(resources[layer.asset]));
          try {
            const c = layer.crop ?? {x:0,y:0,width:image.width,height:image.height};
            ctx.drawImage(image,c.x,c.y,c.width,c.height,-width/2,-height/2,width,height);
          } finally {image.close();}
        } else if(layer.kind==='drawing') {
          if(layer.erasures?.length) {
            const ratio=Math.min(Math.max(scaleX,scaleY),1600/Math.max(width,height));
            const scratch=canvas(Math.max(1,Math.ceil(width*ratio)),Math.max(1,Math.ceil(height*ratio)));
            const local=context(scratch);
            local.scale(scratch.width/width,scratch.height/height);
            paintDrawing(local,layer);
            ctx.drawImage(scratch,-width/2,-height/2,width,height);
          } else {
            ctx.translate(-width/2,-height/2);
            paintDrawing(ctx,layer);
          }
        } else {
          const font = layer.font;
          if (font) await loadFont(font,decode(resources[font].data).buffer);
          ctx.beginPath();
          ctx.rect(-width/2,-height/2,width,height);
          ctx.clip();
          ctx.font=(layer.italic?'italic ':'')+(layer.weight??400)+' '+layer.fontSize+'px '+
            (font?family(font):layer.preset?await loadPreset(layer.preset,layer.weight??400,Boolean(layer.italic)):'sans-serif');
          ctx.letterSpacing=(layer.spacing??0)+'px';
          if(layer.shadow){ctx.shadowColor=layer.shadow;ctx.shadowBlur=3;ctx.shadowOffsetX=2;ctx.shadowOffsetY=2;}
          ctx.fillStyle=layer.color;
          ctx.textBaseline='top';
          ctx.textAlign=layer.align;
          const left = layer.align==='left' ? -width/2 : layer.align==='right' ? width/2 : 0;
          for (const [index,line] of layer.text.split('\n').entries()) {
            const y=-height/2+index*layer.fontSize*(layer.lineHeight??1.2);
            if(layer.outline){ctx.strokeStyle=layer.outline;ctx.lineWidth=2;ctx.strokeText(line,left,y,width);}
            ctx.fillText(line,left,y,width);
          }
        }
      } finally {ctx.restore();}
    }
  } finally {ctx.restore();}
  for (const {rect,color} of project.masks) {
    const left = Math.max(0,rect.x), top = Math.max(0,rect.y);
    const right = Math.min(width,rect.x+rect.width), bottom = Math.min(height,rect.y+rect.height);
    if (right <= left || bottom <= top) continue;
    const px = Math.floor(x+left*scaleX), py = Math.floor(y+top*scaleY);
    ctx.fillStyle=color;
    ctx.fillRect(px,py,Math.ceil(x+right*scaleX)-px,Math.ceil(y+bottom*scaleY)-py);
  }
}
export const canvasFormats:readonly Format[] = [
  {mime:'image/png',label:'PNG',lossless:true,alpha:true,maskSafe:true},
  {mime:'image/jpeg',label:'JPEG',lossless:false,alpha:false,maskSafe:false},
  {mime:'image/webp',label:'WebP',lossless:true,alpha:true,maskSafe:false},
  {mime:'image/webp',label:'WebP',lossless:false,alpha:true,maskSafe:false}
];
export function createBrowserMedia(pixelBudget = maxPixels):Media { return {
  formats:canvasFormats,
  fingerprint: value => digest(new TextEncoder().encode(value)),
  async validate(data,name) {
    const bytes = decode(data);
    requireDomain(bytes.length > 0 && bytes.length <= maxBytes,'RESOURCE_LIMIT','Choose a file under 24 MiB.');
    const id = await digest(bytes);
    const header = rasterHeader(bytes);
    if (header) {
      requireDomain(dimensions.safeParse({width:header.width,height:header.height}).success && header.width*header.height<=pixelBudget,
        'RESOURCE_LIMIT','Image dimensions exceed the local safety budget.');
      const bitmap = await createImageBitmap(new Blob([bytes],{type:header.mime}));
      try {
        const size = dimensions.safeParse({width:bitmap.width,height:bitmap.height});
        requireDomain(size.success && bitmap.width*bitmap.height<=pixelBudget,'RESOURCE_LIMIT','Decoded dimensions exceed the local safety budget.');
        return {data,meta:{kind:'image',id,mime:header.mime,bytes:bytes.length,size:size.data}};
      } finally {bitmap.close();}
    }
    const mime = fontType(text(bytes,0,4));
    requireDomain(mime,'UNSUPPORTED_RESOURCE','Choose PNG, JPEG, WebP, TTF, OTF, WOFF or WOFF2.');
    // Validate with the browser's font parser, without registering the font in the document.
    await new FontFace(family(id),bytes).load();
    return {data,meta:{kind:'font',id,mime,bytes:bytes.length,name:name.trim().slice(0,100)||'Imported font'}};
  },
  async render(project,resources,options,signal) {
    const {width,height} = options.size;
    requireDomain(width*height<=pixelBudget,'RESOURCE_LIMIT','Requested resolution exceeds this renderer’s pixel working-set budget. No file was encoded.');
    const target = canvas(width,height);
    await paint(target,project,resources,options.fit,options.matte ?? (options.mime==='image/jpeg' ? '#ffffff' : null),signal,options.resampling);
    const quality = options.encoding==='lossless' ? 1 : options.quality;
    const blob = await new Promise<Blob|null>(resolve=>target.toBlob(resolve,options.mime,quality));
    requireDomain(blob?.type === options.mime,'UNSUPPORTED_FORMAT','The browser cannot encode the selected format.');
    let bytes = new Uint8Array(await blob.arrayBuffer());
    if (options.metadata==='retain-png-density') {
      const source=options.metadataSourceId?resources[options.metadataSourceId]:undefined;
      requireDomain(options.mime==='image/png' && source?.meta.mime==='image/png','METADATA_UNSUPPORTED',
        'Density retention requires a PNG output and an imported PNG source.');
      const retained=retainPngDensity(decode(source.data),bytes);
      requireDomain(retained,'METADATA_UNAVAILABLE','The selected PNG has no supported physical density metadata.');
      bytes=retained;
    }
    const header = rasterHeader(bytes);
    requireDomain(header?.mime === options.mime && header.width === width && header.height === height,
      'INVALID_OUTPUT','The encoded file does not match the requested size and format.');
    if (options.encoding) {
      const actual=inspectContainer(bytes,options.mime,width,height).encoding;
      const lossless=actual==='lossless DEFLATE'||actual==='VP8L lossless';
      requireDomain(lossless===(options.encoding==='lossless'),'ENCODING_MISMATCH',
        'This browser returned a different encoding mode. Select another mode or quality setting.');
    }
    return {bytes,mime:blob.type,width,height,profile,digest:await digest(bytes)};
  }
}; }
export const browserMedia=createBrowserMedia();

export function createBrowserQuality(pixelBudget = maxPixels):QualityPort { return {
  inspect:inspectContainer,
  async decode(bytes,mime,signal) {
    signal?.throwIfAborted();
    const bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:mime}));
    try {
      requireDomain(bitmap.width*bitmap.height<=pixelBudget,'RESOURCE_LIMIT','Image exceeds this renderer’s working-set budget.');
      const ctx=context(canvas(bitmap.width,bitmap.height));
      ctx.drawImage(bitmap,0,0);
      return {width:bitmap.width,height:bitmap.height,rgba:ctx.getImageData(0,0,bitmap.width,bitmap.height).data};
    } finally {bitmap.close();}
  }
}; }
export const browserQuality=createBrowserQuality();
