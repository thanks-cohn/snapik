import {canonical,maxPixels,rect, type Command, type Project, type Stored} from './contracts.js';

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
    } else if (layer.font) {
      requireDomain(resources[layer.font]?.meta.kind === 'font','MISSING_RESOURCE','Supply the original font.');
    }
  }
}
export function edit(project:Project, command:Command):Project {
  switch (command.type) {
    case 'canvas.bounds': {
      const {size,x,y}=command.payload;
      requireDomain(size.width*size.height<=maxPixels,'RESOURCE_LIMIT','This canvas exceeds the local pixel budget.');
      const shift=(item:{rect:Project['layers'][number]['rect']})=>{
        const bounds={...item.rect,x:item.rect.x-x,y:item.rect.y-y};
        requireDomain(rect.safeParse(bounds).success,'INVALID_BOUNDS','The canvas move would put an object outside the supported coordinate range.');
        return bounds;
      };
      return {...project,canvas:size,background:command.payload.background===undefined?project.background:command.payload.background,layers:project.layers.map(layer=>({...layer,rect:shift(layer)})),
        masks:project.masks.map(mask=>({...mask,rect:shift(mask)}))};
    }
    case 'canvas.set': return {...project, canvas:command.payload.size,background:command.payload.background};
    case 'layer.put': {
      const next = command.payload;
      const existing = project.layers.find(l => l.id === next.id);
      if (existing?.locked) {
        const {locked: _before, ...before} = existing;
        const {locked: _after, ...after} = next;
        requireDomain(canonical(before) === canonical(after),'LOCKED_LAYER','Unlock the layer first.');
      }
      return {...project,layers:existing ? project.layers.map(l => l.id === next.id ? next : l) : [...project.layers,next]};
    }
    case 'layer.remove': {
      const existing = project.layers.find(l => l.id === command.payload.id);
      requireDomain(existing && !existing.locked,'LAYER_UNAVAILABLE','Select an unlocked layer.');
      return {...project,layers:project.layers.filter(l => l.id !== command.payload.id)};
    }
    case 'layer.move': {
      const layers = [...project.layers];
      const index = layers.findIndex(l => l.id === command.payload.id);
      requireDomain(index >= 0 && !layers[index].locked,'LAYER_UNAVAILABLE','Select an unlocked layer.');
      const target = index + command.payload.direction;
      if (target >= 0 && target < layers.length) [layers[index],layers[target]] = [layers[target],layers[index]];
      return {...project,layers};
    }
    case 'redaction.put': return {...project,masks:[...project.masks.filter(m => m.id !== command.payload.id), command.payload]};
    case 'redaction.remove': return {...project,masks:project.masks.filter(m => m.id !== command.payload.id)};
    default: throw new Rejected('UNSUPPORTED','This command does not edit the project.');
  }
}
