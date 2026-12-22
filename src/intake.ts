import type {Application} from './application.js';
import type {Command} from './contracts.js';

export const workspaceSlots = ['slot-a','slot-b'] as const;
type Intent = Command extends infer C ? C extends Command ? Pick<C,'type'|'payload'> : never : never;
type Value = Extract<Awaited<ReturnType<Application['dispatch']>>,{ok:true}>['value'];
type Snapshot = Awaited<ReturnType<Application['inspect']>>;

export async function ingest(data:string,name:string,read:()=>Promise<Snapshot>,send:(intent:Intent)=>Promise<Value>) {
  const imported = await send({type:'resource.import',payload:{data,name:name.slice(0,100)}});
  const state = await read();
  const asset = state.resources.find(resource=>resource.id===imported.resourceId);
  if (!asset) throw new Error('The imported resource could not be found.');
  if (asset.kind==='font') {
    await send({type:'resource.deliver',payload:{resourceId:asset.id,destination:'font-library',
      placement:'library',focus:'background',replace:false}});
    return {};
  }
  const slot = workspaceSlots.find(slot=>!state.inbox[slot]);
  if (slot) await send({type:'resource.deliver',payload:{resourceId:asset.id,destination:'workspace-inbox',
    placement:slot,focus:'background',replace:false}});
  if (state.project.layers.length) return {};
  const current = await read();
  if (current.project.layers.length) return {};
  await send({type:'canvas.set',payload:{size:asset.size,background:null}});
  const {width,height}=asset.size;
  if (width>32768 || height>32768) return {};
  const id=crypto.randomUUID();
  await send({type:'layer.put',payload:{id,kind:'image',asset:asset.id,rect:{x:0,y:0,width,height},
    rotation:0,flipX:false,flipY:false,visible:true,locked:false,opacity:1}});
  return {layerId:id};
}
