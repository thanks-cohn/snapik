import {archive, canonical, command, maxProjectBytes, type Archive, type Command,
  type Output, type ExportOptions, type QualityProfile, type Project, type Resource, type Stored} from './contracts.js';
import {edit, Rejected, requireDomain, validateReferences, placeImage} from './core.js';
import {Policy, type Capability} from './policy.js';
import {analyze,compare,optimize,type QualityPort} from './quality.js';

type Delivery = Extract<Command,{type:'resource.deliver'}>['payload'];
type Value = {resourceId?:string; resourceIds?:string[]; delivery?:Delivery; output?:Output; outputs?:Output[]; qualityProfile?:QualityProfile;
  inspection?:ReturnType<QualityPort['inspect']>; analysis?:Awaited<ReturnType<typeof analyze>>;
  comparison?:Awaited<ReturnType<typeof compare>>; estimate?:{actualBytes:number; digest:string; profile:string};
  original?:Stored; optimization?:Omit<Awaited<ReturnType<typeof optimize>>,'output'>};
type Success = {apiVersion:1; ok:true; commandId:string; revision:number; value:Value};
export type Result = Success | {apiVersion:1; ok:false; commandId:string; error:{code:string; message:string}};
type Receipt = {fingerprint:string; result:Success; operation:Command['type']};
type SavedProject={title:string;project:Project;undo:Project[];redo:Project[]};
export type State = {
  schemaVersion:1; revision:number; project:Project; resources:Record<string,Stored>;
  inbox:Record<string,string>; fonts:string[]; undo:Project[]; redo:Project[];
  receipts:Record<string,Receipt>;
  qualityProfiles?:Record<string,QualityProfile>;
  document?:{id:string;title:string};
  additionalProjects?:Record<string,SavedProject>;
};
export const initialState = ():State => ({
  schemaVersion:1,revision:0,project:{schemaVersion:1,canvas:{width:1000,height:700},background:'#ffffff',
    layers:[],masks:[]},resources:{},inbox:{},fonts:[],undo:[],redo:[],receipts:{}
});
export interface Storage {
  read():Promise<State>;
  update<T>(apply:(state:State)=>T):Promise<T>;
}
export type Format = {mime:ExportOptions['mime']; label:string; lossless:boolean; alpha:boolean; maskSafe:boolean};
export interface Media {
  formats?:readonly Format[];
  fingerprint(text:string):Promise<string>;
  validate(data:string,name:string):Promise<Stored>;
  render(project:Project,resources:State['resources'],options:Extract<Command,{type:'export.render'}>['payload'],
    signal?:AbortSignal):Promise<Output>;
}
export interface Destination {
  id:string;
  kind:Resource['kind'];
  placements?:readonly string[];
  apply(state:State,resource:Resource,intent:Delivery):void;
}
export const workspaceDestinations = (slots:readonly string[]):Destination[] => [{
  id:'workspace-inbox',kind:'image',placements:slots,
  apply(state,resource,intent) {
    requireDomain(!state.inbox[intent.placement] || state.inbox[intent.placement] === resource.id || intent.replace,
      'OCCUPIED','The slot already contains an image. Confirm replacement or choose another slot.');
    state.inbox[intent.placement] = resource.id;
  }
},{
  id:'font-library',kind:'font',placements:['library'],
  apply(state,resource) {
    if (!state.fonts.includes(resource.id)) state.fonts.push(resource.id);
  }
}];
const capabilities = {
  'resource.import':'intake','font.importBatch':'custom-fonts','font.remove':'custom-fonts','resource.deliver':'intake','inbox.clear':'intake',
  'project.create':'edit','project.open':'edit','project.rename':'edit','canvas.set':'edit','canvas.bounds':'edit','layer.put':'edit','layer.placeImage':'edit','layer.reorder':'edit','layer.placeBefore':'edit','layer.remove':'edit','layer.move':'edit',
  'redaction.put':'edit','redaction.remove':'edit','history.undo':'edit','history.redo':'edit',
  'backup.restore':'backup','export.render':'standard-export','resource.original':'intake',
  'image.inspect':'intake','image.analyze':'intake','image.compare':'standard-export',
  'export.estimate':'standard-export','export.batch':'batch-export','export.optimize':'compression-optimization',
  'quality.profile.create':'quality-profiles','quality.profile.apply':'quality-profiles'
} satisfies Record<Command['type'],Capability>;
const effects = new Set<Command['type']>(['export.render','resource.original','image.inspect','image.analyze',
  'image.compare','export.estimate','export.batch','export.optimize','quality.profile.apply']);
export const operationCatalog = Object.entries(capabilities).map(([id,capability])=>({
  id, capability, apiVersion:1, mode:effects.has(id as Command['type']) ? 'effect' : 'transaction'
}));
function selectedId(s:State) {return s.document?.id??'workspace';}
function selectStored(s:State,id:string) {
  if(selectedId(s)===id) return;
  const projects=s.additionalProjects??={};
  const target=projects[id];
  requireDomain(Object.hasOwn(projects,id)&&target,'PROJECT_UNAVAILABLE','This composition is unavailable. Reopen it from the composition list.');
  const current=s.document??{id:'workspace',title:'Untitled'};
  projects[current.id]={title:current.title,project:s.project,undo:s.undo,redo:s.redo};
  delete projects[id];
  s.document={id,title:target.title};
  s.project=target.project;
  s.undo=target.undo;
  s.redo=target.redo;
}
function scopedStorage(storage:Storage,id:string):Storage {
  return {
    async read(){
      const source=await storage.read();
      const state={...source,additionalProjects:{...source.additionalProjects}};
      selectStored(state,id);
      return state;
    },
    update(apply){
      return storage.update(state=>{
        const active=selectedId(state);
        selectStored(state,id);
        const result=apply(state);
        selectStored(state,active);
        return result;
      });
    }
  };
}
export class Application {
  private readonly destinations:Map<string,Destination>;
  constructor(private readonly storage:Storage, private readonly media:Media,
    destinations:Destination[], private readonly policy = new Policy(), private readonly quality?:QualityPort,private readonly scope?:string) {
    this.destinations = new Map(destinations.map(destination=>[destination.id,destination]));
    requireDomain(this.destinations.size === destinations.length,'INVALID_REGISTRY','Destination IDs must be unique.');
  }
  /** Bind a trusted local view to an existing composition without changing the legacy active pointer. */
  forProject(id:string) {
    requireDomain(!this.scope,'PROJECT_SCOPE','Bind a composition from the root application.');
    return new Application(scopedStorage(this.storage,id),this.media,[...this.destinations.values()],this.policy,this.quality,id);
  }
  canImportFonts() {return this.policy.allows('custom-fonts');}
  discover() {
    return {apiVersion:1,operations:operationCatalog,formats:this.media.formats??[],
      destinations:[...this.destinations.values()].map(({id,kind,placements})=>({id,kind,placements}))};
  }
  async listProjects() {
    const s=await this.storage.read();
    const selected=s.document??{id:'workspace',title:'Untitled'};
    return {selected,projects:[selected,...Object.entries(s.additionalProjects??{}).map(([id,record])=>({id,title:record.title}))]};
  }
  async inspect() {
    const s = await this.storage.read();
    return {revision:s.revision, project:s.project, inbox:s.inbox, fonts:s.fonts,
      resources:Object.values(s.resources).map(r=>r.meta),undo:s.undo.length,redo:s.redo.length};
  }
  async events(after = 0, limit = 100) {
    const {receipts} = await this.storage.read();
    return Object.values(receipts).filter(r=>r.result.revision > after)
      .sort((a,b)=>a.result.revision-b.result.revision).slice(0,Math.max(0,Math.min(100,limit)))
      .map(({operation,result})=>({operation,commandId:result.commandId,revision:result.revision}));
  }
  async backup():Promise<Archive> {
    const s = await this.storage.read();
    return {archiveVersion:1,project:s.project,resources:Object.values(s.resources)};
  }
  async dispatch(raw:unknown, signal?:AbortSignal,progress?:(status:{done:number;total:number})=>void):Promise<Result> {
    const parsed = command.safeParse(raw);
    const commandId = parsed.success ? parsed.data.commandId : '';
    const fail = (code:string,message:string):Result => ({apiVersion:1,ok:false,commandId,error:{code,message}});
    if (!parsed.success) return fail('INVALID_REQUEST','The command does not match API version 1.');
    const c = parsed.data;
    const active = () => requireDomain(!signal?.aborted,'CANCELLED','The request was cancelled.');
    const checkRevision = (s:State) => requireDomain(s.revision === c.expectedRevision,'REVISION_CONFLICT',
      'The workspace changed. Refresh and repeat the action.');
    try {
      active();
      requireDomain(!this.scope||c.type!=='project.open','PROJECT_SCOPE','Select the composition in the local view.');
      if (!await this.policy.allows(capabilities[c.type]) ||
        (c.type === 'image.compare' && c.payload.fidelity && !await this.policy.allows('fidelity-metrics'))) {
        return fail('ENTITLEMENT_REQUIRED','Use the free single-project editing and export workflow.');
      }
      const success = (revision:number,value:Value):Success => ({apiVersion:1,ok:true,commandId,revision,value});
      const fingerprint = await this.media.fingerprint(canonical(this.scope?{scope:this.scope,command:c}:c));
      const duplicate = (s:State) => {
        const receipt = s.receipts[commandId];
        requireDomain(!receipt || receipt.fingerprint === fingerprint,'IDEMPOTENCY_CONFLICT','Use a new command ID.');
        return receipt?.result;
      };
      const before = await this.storage.read();
      const previous = duplicate(before);
      if (previous) return previous;
      checkRevision(before);
      const render = async (options:ExportOptions) => {
        active();
        const format=this.media.formats?.find(format=>format.mime===options.mime &&
          (!options.encoding || format.lossless === (options.encoding==='lossless')));
        requireDomain(!this.media.formats || format,'UNSUPPORTED_FORMAT','Select a format supported by this renderer.');
        requireDomain(!before.project.masks.length || (format?.maskSafe ?? options.mime === 'image/png'),'REDACTION_REQUIRES_PNG',
          'Use PNG to preserve exact opaque redaction pixels.');
        requireDomain(!before.project.masks.length || options.metadata === 'strip','REDACTION_METADATA_UNSAFE',
          'Strip source metadata when exporting a redacted composition.');
        return this.media.render(before.project,before.resources,options,signal);
      };
      const quality = () => {
        requireDomain(this.quality,'QUALITY_UNAVAILABLE','This adapter does not provide image analysis.');
        return this.quality;
      };
      const resource = (id:string) => {
        const item = before.resources[id];
        requireDomain(item,'MISSING_RESOURCE','Select an imported resource.');
        return item;
      };
      const original = (id:string) => {
        const item = resource(id);
        requireDomain(item.meta.kind==='image','UNSUPPORTED_RESOURCE','Select an image resource.');
        return {meta:item.meta,bytes:Uint8Array.from(atob(item.data),character=>character.charCodeAt(0))};
      };
      const readonlyResult = (value:Value) => {active();return success(before.revision,value);};
      switch(c.type) {
        case 'export.render': {
          const output=await render(c.payload);
          if (!c.payload.compareSourceId) return readonlyResult({output});
          const source=original(c.payload.compareSourceId);
          requireDomain(source.meta.size.width===output.width && source.meta.size.height===output.height,
            'INCOMPARABLE_DIMENSIONS','Use the original dimensions for pixel comparison.');
          const port=quality();
          const comparison=await compare(await port.decode(source.bytes,source.meta.mime,signal),
            await port.decode(output.bytes,output.mime,signal),false,signal);
          return readonlyResult({output,comparison});
        }
        case 'resource.original': return readonlyResult({original:resource(c.payload.resourceId)});
        case 'image.inspect': {
          const {meta,bytes}=original(c.payload.resourceId);
          return readonlyResult({inspection:quality().inspect(bytes,meta.mime,meta.size.width,meta.size.height)});
        }
        case 'image.analyze': {
          const {meta,bytes}=original(c.payload.resourceId);
          return readonlyResult({analysis:await analyze(await quality().decode(bytes,meta.mime,signal),signal)});
        }
        case 'image.compare': {
          const source=original(c.payload.sourceId);
          const target='resourceId' in c.payload.target?original(c.payload.target.resourceId):await render(c.payload.target.export);
          const targetMime='meta' in target?target.meta.mime:target.mime;
          const targetSize='meta' in target?target.meta.size:target;
          requireDomain(source.meta.size.width===targetSize.width && source.meta.size.height===targetSize.height,
            'INCOMPARABLE_DIMENSIONS','Use the original dimensions for pixel comparison.');
          const port=quality();
          return readonlyResult({comparison:await compare(await port.decode(source.bytes,source.meta.mime,signal),
            await port.decode(target.bytes,targetMime,signal),c.payload.fidelity,signal)});
        }
        case 'export.estimate': {
          const output=await render(c.payload);
          return readonlyResult({inspection:this.quality?.inspect(output.bytes,output.mime,output.width,output.height),
            estimate:{actualBytes:output.bytes.byteLength,digest:output.digest,profile:output.profile}});
        }
        case 'export.batch': {
          const outputs:Output[]=[];
          let bytes=0;
          for(const options of c.payload.outputs) {
            const result=await render(options);
            active();
            bytes+=result.bytes.byteLength;
            requireDomain(bytes<=48*1024*1024,'RESOURCE_LIMIT','The batch exceeds the 48 MiB result budget.');
            outputs.push(result);
            progress?.({done:outputs.length,total:c.payload.outputs.length});
          }
          return readonlyResult({outputs});
        }
        case 'export.optimize': {
          requireDomain(await this.policy.allows('fidelity-metrics'),'ENTITLEMENT_REQUIRED',
            'Use free manual export and compare the result.');
          const {base,candidates,objective,fidelity,byteBudget}=c.payload;
          const {output,...optimization}=await optimize(base,candidates,objective,fidelity.metric,fidelity.minimum,
            byteBudget,render,quality(),signal);
          return readonlyResult({output,optimization});
        }
        case 'quality.profile.apply': {
          const profile=before.qualityProfiles?.[c.payload.id];
          requireDomain(profile,'PROFILE_NOT_FOUND','Select a saved quality profile.');
          return readonlyResult({qualityProfile:profile});
        }
      }
      let staged:Stored[] = [];
      if (c.type === 'resource.import') {
        staged=[await this.media.validate(c.payload.data,c.payload.name)];
        if(staged[0].meta.kind==='font'&&!before.resources[staged[0].meta.id]) {
          requireDomain(await this.canImportFonts(),'ENTITLEMENT_REQUIRED','Importing a new custom font requires premium. Bundled presets are free.');
        }
      }
      if(c.type==='layer.put'&&c.payload.kind==='text'&&c.payload.font) {
        const font=c.payload.font;
        const alreadyUsed=before.project.layers.some(layer=>layer.kind==='text'&&layer.font===font);
        requireDomain(alreadyUsed||await this.canImportFonts(),'ENTITLEMENT_REQUIRED',
          'Adding a custom font to this composition requires premium. Existing text keeps its font.');
      }
      const mayListFont=c.type==='resource.deliver'&&before.resources[c.payload.resourceId]?.meta.kind==='font'
        ? await this.canImportFonts() : false;
      if(c.type==='font.importBatch') {
        let encodedBytes=0;
        for(const item of c.payload.files) {
          active();
          encodedBytes+=item.data.length;
          requireDomain(encodedBytes <= Math.ceil(32*1024*1024/3)*4+256,'RESOURCE_LIMIT','Expanded font data is too large.');
          const font=await this.media.validate(item.data,item.name);
          requireDomain(font.meta.kind==='font','INVALID_FONT','The package contains an invalid font.');
          if(!staged.some(existing=>existing.meta.id===font.meta.id)) staged.push(font);
        }
      }
      if (c.type === 'backup.restore') {
        const input = archive.parse(c.payload);
        let bytes = 0;
        requireDomain(new Set(input.resources.map(r=>r.meta.id)).size === input.resources.length,
          'INVALID_ARCHIVE','The backup contains duplicate resource IDs.');
        for (const entry of input.resources) {
          active();
          bytes += entry.data.length;
          requireDomain(bytes <= Math.ceil(maxProjectBytes/3)*4,'RESOURCE_LIMIT','Backup is too large.');
          const verified = await this.media.validate(entry.data,entry.meta.kind === 'font' ? entry.meta.name : '');
          requireDomain(canonical(verified.meta) === canonical(entry.meta),'ARCHIVE_INTEGRITY',
            'Backup resource does not match its manifest.');
          staged.push(verified);
        }
        validateReferences(input.project,Object.fromEntries(staged.map(r=>[r.meta.id,r])));
      }
      return await this.storage.update(s=>{
        active();
        const repeated = duplicate(s);
        if (repeated) return repeated;
        checkRevision(s);
        for (const item of staged) s.resources[item.meta.id] ??= item;
        requireDomain(Object.values(s.resources).reduce((sum,item)=>sum+item.meta.bytes,0) <= maxProjectBytes,
          'RESOURCE_LIMIT','The local resource budget is full. Back up before moving to a new profile.');
        const value:Value = {};
        switch (c.type) {
          case 'project.create':
          case 'project.open': {
            const id=c.payload.id;
            const current=s.document??{id:'workspace',title:'Untitled'};
            const others=s.additionalProjects??={};
            if(c.type==='project.open'&&id===current.id) break;
            const saved=others[id];
            requireDomain(c.type==='project.open'?saved:!saved&&id!==current.id,
              'PROJECT_UNAVAILABLE','That composition is unavailable or its ID already exists.');
            requireDomain(c.type==='project.open'||Object.keys(others).length<23,
              'RESOURCE_LIMIT','The local composition budget is full. Back up projects before starting a new browser profile.');
            others[current.id]={title:current.title,project:s.project,undo:s.undo,redo:s.redo};
            if(c.type==='project.open') {
              delete others[id];
              s.document={id,title:saved.title};
              s.project=saved.project;
              s.undo=saved.undo;
              s.redo=saved.redo;
            } else {
              const blank=initialState().project;
              s.document={id,title:c.payload.title};
              s.project=c.payload.image?placeImage(blank,s.resources,c.payload.image):blank;
              s.undo=c.payload.image?[blank]:[];
              s.redo=[];
            }
            break;
          }
          case 'project.rename':
            s.document={id:s.document?.id??'workspace',title:c.payload.title};
            break;
          case 'quality.profile.create':
            s.qualityProfiles ??= {};
            requireDomain(!s.qualityProfiles[c.payload.id],'PROFILE_EXISTS','Choose a different profile ID.');
            s.qualityProfiles[c.payload.id]=c.payload;
            value.qualityProfile=c.payload;
            break;
          case 'font.importBatch': {
            value.resourceIds=staged.map(font=>font.meta.id);
            for(const id of value.resourceIds) if(!s.fonts.includes(id)) s.fonts.push(id);
            break;
          }
          case 'font.remove': {
            const id=c.payload.id;
            requireDomain(s.fonts.includes(id),'MISSING_RESOURCE','Choose a custom font in the library.');
            const saved=Object.values(s.additionalProjects??{}).flatMap(project=>[project.project,...project.undo,...project.redo]);
            requireDomain(![s.project,...s.undo,...s.redo,...saved].some(project=>project.layers.some(layer=>
              layer.kind==='text'&&layer.font===id)),'FONT_IN_USE','This font is referenced by the project or its undo history.');
            s.fonts=s.fonts.filter(font=>font!==id);
            break;
          }
          case 'resource.import': value.resourceId = staged[0].meta.id; break;
          case 'resource.deliver': {
            const intent = c.payload;
            const resource = s.resources[intent.resourceId]?.meta;
            const destination = this.destinations.get(intent.destination);
            requireDomain(destination && resource && destination.kind === resource.kind &&
              (!destination.placements || destination.placements.includes(intent.placement)),
              'INVALID_DESTINATION','The destination or placement does not accept this resource.');
            if(resource.kind==='font'&&destination.id==='font-library'&&!s.fonts.includes(resource.id)) {
              requireDomain(mayListFont,'ENTITLEMENT_REQUIRED','Adding a custom font to the library requires premium.');
            }
            destination.apply(s,resource,intent);
            value.delivery = intent;
            break;
          }
          case 'inbox.clear':
            requireDomain(this.destinations.get('workspace-inbox')?.placements?.includes(c.payload.slot),
              'INVALID_DESTINATION','Choose a configured inbox slot.');
            delete s.inbox[c.payload.slot];
            break;
          case 'history.undo': {
            const previous = s.undo.pop();
            requireDomain(previous,'EMPTY_HISTORY','There is no edit to undo.');
            s.redo.push(s.project);
            s.project = previous;
            break;
          }
          case 'history.redo': {
            const next = s.redo.pop();
            requireDomain(next,'EMPTY_HISTORY','There is no edit to redo.');
            s.undo.push(s.project);
            s.project = next;
            break;
          }
          default: {
            const next=c.type==='backup.restore'?c.payload.project:c.type==='layer.placeImage'?
              placeImage(s.project,s.resources,c.payload):edit(s.project,c);
            validateReferences(next,s.resources);
            s.undo.push(s.project);
            if (s.undo.length > 50) s.undo.shift();
            s.project = next;
            s.redo = [];

          }
        }
        const result = success(++s.revision,value);
        s.receipts[commandId] = {fingerprint,result,operation:c.type};
        return result;
      });
    } catch (error) {
      if(error instanceof Error&&error.name==='QuotaExceededError') {
        return fail('STORAGE_FULL','Local storage is full. The edit is unsaved. Back up or make space and retry.');
      }
      if (signal?.aborted) return fail('CANCELLED','The request was cancelled.');
      return error instanceof Rejected ? fail(error.code,error.message) :
        fail('EFFECT_FAILED','The operation failed. Refresh the workspace before retrying.');
    }
  }
}
