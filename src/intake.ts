import type {Application} from './application.js';
import type {Command} from './contracts.js';

export const workspaceSlots = ['slot-a','slot-b'] as const;
type Intent = Command extends infer C ? C extends Command ? Pick<C,'type'|'payload'> : never : never;
type Value = Extract<Awaited<ReturnType<Application['dispatch']>>,{ok:true}>['value'];
type Snapshot = Awaited<ReturnType<Application['inspect']>>;

export async function ingest(data:string,name:string,read:()=>Promise<Snapshot>,send:(intent:Intent)=>Promise<Value>,placement:'explicit'|'background'|'new-composition'='explicit') {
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
  const id=crypto.randomUUID();
  if(placement==='new-composition'||(placement==='background'&&(state.project.layers.length||state.project.masks.length))) {
    const projectId=crypto.randomUUID();
    await send({type:'project.create',payload:{id:projectId,title:name.slice(0,100),image:{id,resourceId:asset.id}}});
    return {layerId:id,projectId};
  } else {
    await send({type:'layer.placeImage',payload:{resourceId:asset.id,id,emptyOnly:placement==='background'}});
  }
  return {layerId:id};
}
