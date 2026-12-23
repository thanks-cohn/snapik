import {canonical,maxPixels,rect, type Command, type Layer, type Project, type Stored} from './contracts.js';
import {enclosing,layerBounds} from './editor-geometry.js';

export class Rejected extends Error {
  constructor(readonly code:string, message:string) { super(message); }
}
export function requireDomain(condition:unknown, code:string, message:string):asserts condition {
  if (!condition) throw new Rejected(code,message);
}
export function validateReferences(project:Project, resources:Record<string,Stored>) {
  for (const layer of project.layers) {
    if (layer.kind === 'image') {
      const image = resources[layer.asset]?.meta;
      requireDomain(image?.kind === 'image','MISSING_RESOURCE','Supply the original image.');
      const crop = layer.crop;
      requireDomain(!crop || (crop.x >= 0 && crop.y >= 0 &&
        crop.x+crop.width <= image.size.width && crop.y+crop.height <= image.size.height),
        'INVALID_CROP','Crop must fit inside the original image.');
    } else if (layer.kind==='text'&&layer.font) {
      requireDomain(resources[layer.font]?.meta.kind === 'font','MISSING_RESOURCE','Supply the original font.');
    }
  }
}
function setBounds(project:Project,{size,x,y,background}:Extract<Command,{type:'canvas.bounds'}>['payload']):Project {
  requireDomain(size.width*size.height<=maxPixels,'RESOURCE_LIMIT','This canvas exceeds the local pixel budget.');
  const shift=(item:{rect:Layer['rect']})=>{
    const bounds={...item.rect,x:item.rect.x-x,y:item.rect.y-y};
    requireDomain(rect.safeParse(bounds).success,'INVALID_BOUNDS','The canvas move would put an object outside the supported coordinate range.');
    return bounds;
  };
  return {...project,canvas:size,background:background===undefined?project.background:background,
    layers:project.layers.map(layer=>({...layer,rect:shift(layer)})),
    masks:project.masks.map(mask=>({...mask,rect:shift(mask)}))};
}
function accommodate(project:Project,before:Layer,next:Layer):Project {
  const original={x:0,y:0,...project.canvas};
  const turned=before.rotation!==next.rotation;
  const resized=before.rect.width!==next.rect.width||before.rect.height!==next.rect.height;
  if(!next.visible||(!turned&&!resized)) return project;
  const previousBounds=enclosing([layerBounds(before)])!;
  const fitImage=turned&&next.kind==='image'&&project.layers.length===1&&!project.masks.length&&
    canonical(previousBounds)===canonical(original);
  const {x,y,width,height}=enclosing(fitImage?[layerBounds(next)]:[original,layerBounds(next)])!;
  if(x===0&&y===0&&width===original.width&&height===original.height) return project;
  return setBounds(project,{x,y,size:{width,height}});
}
export function edit(project:Project, command:Command):Project {
  switch (command.type) {
    case 'canvas.bounds': return setBounds(project,command.payload);
    case 'canvas.set': return {...project, canvas:command.payload.size,background:command.payload.background};
    case 'layer.put': {
      const next = command.payload;
      const existing = project.layers.find(l => l.id === next.id);
      if (existing?.locked) {
        const {locked: _before, ...before} = existing;
        const {locked: _after, ...after} = next;
        requireDomain(canonical(before) === canonical(after),'LOCKED_LAYER','Unlock the layer first.');
      }
      const updated={...project,layers:existing ? project.layers.map(l => l.id === next.id ? next : l) : [...project.layers,next]};
      return existing&&command.accommodateCanvas?accommodate(updated,existing,next):updated;
    }
    case 'layer.remove': {
      const existing = project.layers.find(l => l.id === command.payload.id);
      requireDomain(existing && !existing.locked,'LAYER_UNAVAILABLE','Select an unlocked layer.');
      return {...project,layers:project.layers.filter(l => l.id !== command.payload.id)};
    }
    case 'layer.placeBefore': {
      const selected=project.layers.find(layer=>layer.id===command.payload.id);
      requireDomain(selected&&!selected.locked,'LAYER_UNAVAILABLE','Select an unlocked layer.');
      if(command.payload.id===command.payload.before) return project;
      const layers=project.layers.filter(layer=>layer.id!==selected.id);
      const anchor=layers.findIndex(layer=>layer.id===command.payload.before);
      requireDomain(anchor>=0,'LAYER_UNAVAILABLE','The target layer no longer exists.');
      layers.splice(anchor+1,0,selected);
      return {...project,layers};
    }
    case 'layer.reorder': {
      const layers=[...project.layers];
      const from=layers.findIndex(layer=>layer.id===command.payload.id);
      requireDomain(from>=0&&!layers[from].locked,'LAYER_UNAVAILABLE','Select an unlocked layer.');
      const target={front:layers.length-1,back:0,forward:Math.min(from+1,layers.length-1),backward:Math.max(0,from-1)};
      layers.splice(target[command.payload.target],0,...layers.splice(from,1));
      return {...project,layers};
    }
    case 'layer.move': {
      const layers = [...project.layers];
      const index = layers.findIndex(l => l.id === command.payload.id);
      requireDomain(index >= 0 && !layers[index].locked,'LAYER_UNAVAILABLE','Select an unlocked layer.');
      const target = index + command.payload.direction;
      if (target >= 0 && target < layers.length) [layers[index],layers[target]] = [layers[target],layers[index]];
      return {...project,layers};
    }
    case 'redaction.put': return {...project,masks:project.masks.some(mask=>mask.id===command.payload.id)
      ? project.masks.map(mask=>mask.id===command.payload.id?command.payload:mask)
      : [...project.masks,command.payload]};
    case 'redaction.remove': return {...project,masks:project.masks.filter(m => m.id !== command.payload.id)};
    default: throw new Rejected('UNSUPPORTED','This command does not edit the project.');
  }
}

export function placeImage(project:Project,resources:Record<string,Stored>,args:{id:string;resourceId:string;emptyOnly?:boolean}):Project {
  const asset=resources[args.resourceId]?.meta;
  requireDomain(asset?.kind==='image','MISSING_RESOURCE','Choose a local image.');
  const empty=!project.layers.length&&!project.masks.length;
  requireDomain(!args.emptyOnly||empty,'DESTINATION_OCCUPIED','The current composition was preserved. Add the image from Incoming Images.');
  requireDomain(!project.layers.some(layer=>layer.id===args.id),'LAYER_EXISTS','The layer already exists.');
  const canvas=empty?asset.size:project.canvas;
  const scale=Math.min(1,canvas.width/asset.size.width,canvas.height/asset.size.height,
    32768/asset.size.width,32768/asset.size.height);
  const width=asset.size.width*scale,height=asset.size.height*scale;
  return {...project,canvas,background:empty?null:project.background,layers:[...project.layers,
    {id:args.id,kind:'image',asset:asset.id,rect:{x:(canvas.width-width)/2,y:(canvas.height-height)/2,width,height},
      rotation:0,flipX:false,flipY:false,visible:true,locked:false,opacity:1}]};
}
