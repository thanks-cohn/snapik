import {flood,selectionMask,type PixelPoint,type Region} from './pixel-tools.js';
import {readFontsZip} from './font-zip.js';
import {presetFamilies} from './preset-catalog.js';
import {Application, workspaceDestinations} from './application.js';
import {browserMedia, browserQuality, canvas, paint, encode, decode, loadPreset} from './browser-media.js';
import {canonical,maxBytes, maxProjectBytes, type Command, type ExportOptions, type Layer, type Output, type Resource} from './contracts.js';
import {ingest,workspaceSlots} from './intake.js';
import {enclosing,layerBounds} from './editor-geometry.js';
import {canvasEditor} from './canvas-editor.js';
import {captureFrame} from './capture.js';
import {IndexedStore} from './indexed-store.js';
import {mountWorkspaceTools,workspacePolicy} from './workspace-profile.js';

const slots = workspaceSlots;
const rootApp = new Application(new IndexedStore(),browserMedia,workspaceDestinations(slots),workspacePolicy,browserQuality);
let app=rootApp,projectId='workspace';
let viewOpen=false;
const emptyProject:Snapshot['project']={schemaVersion:1,canvas:{width:640,height:400},background:null,layers:[],masks:[]};
const visibleProject=()=>viewOpen?state.project:emptyProject;
let serial:Promise<boolean>|undefined;
let writes=0;
const transactionIds=new Set(rootApp.discover().operations.filter(op=>op.mode==='transaction').map(op=>op.id));
const closedTabs=new Set<string>();
let closingId:string|undefined;
let closeInFlight=false;
type TextLayer=Extract<Layer,{kind:'text'}>;
type Typography=Pick<TextLayer,'color'|'fontSize'|'align'|'weight'|'italic'|'spacing'|'lineHeight'|'outline'|'shadow'>;
type TypographyRequest={project:string;layer:string;changes:Partial<Typography>;font?:{value:string;field:HTMLSelectElement}};
const typographyQueue=new Map<string,TypographyRequest>();
let typographyRunning=0;
type PropertyDraft={form:HTMLFormElement;apply:()=>Promise<void>;accept:(layer:Layer)=>void};
let currentProperties:{key:string;draft:PropertyDraft}|undefined;
const draftForms=new Map<string,PropertyDraft>();
const formKey=(id=selection?.id)=>projectId+'/'+(id??'');
const dirtyHere=()=>viewOpen&&([...draftForms.keys()].some(key=>key.startsWith(projectId+'/'))||Boolean(editor?.textDraft()));
const unload=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
let watchingUnload=false;
function reflectDirty(){
  const dirty=dirtyHere()||writes>0||typographyQueue.size>0||typographyRunning>0||Boolean(editor?.hasGesture());
  if(dirty!==watchingUnload) {
    watchingUnload=dirty;
    if(dirty) addEventListener('beforeunload',unload);
    else removeEventListener('beforeunload',unload);
  }
  $('save-state').textContent=busy?'Working…':!viewOpen?'No composition open':dirty?'Unsaved changes':'Saved locally';
  $('save').toggleAttribute('data-dirty',dirty);
}
async function bindProject(id:string) {
  const bound=rootApp.forProject(id);
  const snapshot=await bound.inspect();
  app=bound;projectId=id;state=snapshot;selection=undefined;viewOpen=true;
  if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=undefined;}
  $('preview').removeAttribute('src');$('pasteboard').hidden=true;
  closedTabs.delete(id);
  const url=new URL(location.href);url.searchParams.set('project',id);
  history.replaceState(null,'',url);
  editor?.reset();
}
async function refreshProjects() {
  const catalog=await rootApp.listProjects();
  projectList={...catalog,selected:catalog.projects.find(project=>project.id===projectId)??catalog.selected};
}
type Snapshot = Awaited<ReturnType<typeof app.inspect>>;
type Intent = Command extends infer C ? C extends Command ? Omit<C,'apiVersion'|'commandId'|'expectedRevision'> : never : never;
const $ = <T extends HTMLElement = HTMLElement>(id:string) => document.getElementById(id) as T;
const status = (message:string) => {$('status').textContent=message;};
let state:Snapshot;
let projectList:Awaited<ReturnType<typeof app.listProjects>>|undefined;
let selection:{kind:'layer'|'mask'; id:string}|undefined;
let previewUrl:string|undefined;
let busy = false;
let editor:ReturnType<typeof canvasEditor>|undefined;
let pendingNotice:string|undefined;
let draggingLayer:string|undefined;
let draftLayer:Layer|undefined;
type Viewport={x:number;y:number;scale:number;width:number;height:number};
let viewport:Viewport|undefined;
let redraw=false,painting=false;
let sourceCache:{revision:number;resources:Promise<Record<string,Awaited<ReturnType<typeof app.backup>>['resources'][number]>>}|undefined;

function drawDraft(layer?:Layer) {
  draftLayer=layer;
  if(state) reflectDirty();
  if(!layer) $('draft-preview').hidden=true;
  schedulePaint();
}
function schedulePaint() {
  redraw=true;
  if(painting) return;
  painting=true;
  requestAnimationFrame(async()=>{
    redraw=false;
    const next=draftLayer,view=viewport,snapshot=state,scope=projectId,bound=app;
    const visible=$<HTMLCanvasElement>(view?'pasteboard':'draft-preview');
    try {
      if(!viewOpen||(!next&&!view)||!snapshot)return;
      if (sourceCache?.revision!==snapshot.revision) {
        sourceCache={revision:snapshot.revision,resources:bound.backup().then(archive=>
          Object.fromEntries(archive.resources.map(resource=>[resource.meta.id,resource])))};
      }
      const size=view??snapshot.project.canvas;
      const ratio=Math.min(window.devicePixelRatio||1,1500/Math.max(size.width,size.height));
      const temp=canvas(Math.max(1,Math.round(size.width*ratio)),Math.max(1,Math.round(size.height*ratio)));
      const layers=snapshot.project.layers;
      const mask=next&&snapshot.project.masks.some(mask=>mask.id===next.id);
      const project=next?mask?{...snapshot.project,masks:snapshot.project.masks.map(mask=>
        mask.id===next.id?{...mask,rect:next.rect}:mask)}:{...snapshot.project,layers:layers.some(layer=>layer.id===next.id)?
        layers.map(item=>item.id===next.id?next:item):[...layers,next]}:snapshot.project;
      await paint(temp,project,await sourceCache.resources,'contain',null,undefined,'smooth',
        view?{x:view.x*ratio,y:view.y*ratio,scale:view.scale*ratio}:undefined);
      if(viewOpen&&projectId===scope&&viewport===view&&state===snapshot&&draftLayer===next) {
        visible.width=temp.width;
        visible.height=temp.height;
        visible.getContext('2d')?.drawImage(temp,0,0);
        visible.hidden=false;
      }
    } catch {
      if(projectId===scope&&state===snapshot)visible.hidden=true;
      sourceCache=undefined;
    } finally {
      painting=false;
      if(redraw) schedulePaint();
    }
  });
}

function resizeCanvas(bounds:Layer['rect'],background?:string|null) {
  if(!viewOpen)return;
  if(bounds.x===0&&bounds.y===0&&bounds.width===state.project.canvas.width&&bounds.height===state.project.canvas.height&&
    (background===undefined||background===state.project.background)) return;
  void run(async()=>{
    await send({type:'canvas.bounds',payload:{size:{width:bounds.width,height:bounds.height},
      x:bounds.x,y:bounds.y,background}});
  },state.project.masks.length?'Canvas resized. Review redaction coverage before sharing.':'Saved locally.');
}

const intakeNotices:Record<string,string> = {
  'capture-cancelled':'Screen capture was cancelled.',
  'capture-unavailable':'The screenshot shortcut could not capture a frame. Try Capture screen, file import or paste.',
  queued:'Image added to Incoming Images. The current composition was preserved.',
  'capture-saved':'Screenshot saved. Reopen it from the composition list.',
  sent:'Image sent to SNAPIK. Find the original in Local images and in the first available inbox slot.',
  unavailable:'SNAPIK could not read the original image from this page. Download it yourself, then import the file.',
  unsupported:'SNAPIK could not identify a supported PNG, JPEG or WebP image. Try a supported file.',
  'save-failed':'SNAPIK could not complete image intake. Check Local images before retrying or import a saved file.'
};
function handleNotice(notice:string) {
  if (!Object.hasOwn(intakeNotices,notice)) return;
  pendingNotice=notice;
  showNotice();
}
function showNotice() {
  if (!state||busy||!pendingNotice) return;
  const notice=pendingNotice;
  pendingNotice=undefined;
  void run(async()=>{state=await app.inspect();},intakeNotices[notice]);
}

class CommandError extends Error {
  constructor(readonly code:string,message:string){super(message);}
}
async function send(intent:Intent) {
  const writesState=transactionIds.has(intent.type);
  if(writesState) {writes++;reflectDirty();}
  try {
    const result=await app.dispatch({...intent,apiVersion:1,commandId:crypto.randomUUID(),expectedRevision:state.revision});
    if (!result.ok) throw new CommandError(result.error.code,result.error.message);
    state=await app.inspect();
    return result.value;
  } finally {
    if(writesState){writes--;reflectDirty();}
  }
}
function run(task:()=>Promise<void>, message:string|(()=>string)='Saved locally.',flushText=true) {
  if (busy || !state) {status('Please wait for the current action to finish.');return Promise.resolve(false);}
  busy = true;
  status('Working…');
  const execute=async()=>{
    try {
      if(flushText&&!editor?.textFocused()&&editor?.textDraft())await persistCanvasText();
      await task();
      await refreshProjects();
      drawControls();
      void preview().catch(error=>{
        if(!busy&&error instanceof CommandError&&error.code!=='REVISION_CONFLICT')status(error.message);
      });
      status(typeof message==='function'?message():message);
      return true;
    } catch (error) {
      status(error instanceof Error ? error.message : 'The operation could not be completed.');
      return false;
    } finally {
      busy=false;serial=undefined;reflectDirty();
      if(typographyQueue.size)void drainTypography();
      else showNotice();
    }
  };
  serial=execute();
  reflectDirty();
  return serial;
}
function queueTypography(layer:string,changes:Partial<Typography>,font?:TypographyRequest['font']) {
  const key=formKey(layer);
  const pending=typographyQueue.get(key);
  typographyQueue.set(key,{project:projectId,layer,changes:{...pending?.changes,...changes},font:font??pending?.font});
  reflectDirty();
  void drainTypography();
}
async function drainTypography() {
  if(busy||!typographyQueue.size)return;
  const [key,request]=typographyQueue.entries().next().value!;
  typographyQueue.delete(key);
  if(!viewOpen||request.project!==projectId) {
    status('The composition changed. Choose the typography settings again.');
    void drainTypography();
    return;
  }
  typographyRunning++;
  let superseded=false;
  const ok=await run(async()=>{
    const layer=state.project.layers.find(layer=>layer.id===request.layer);
    if(layer?.kind!=='text'||layer.locked)throw new Error('Select an unlocked text layer.');
    const value=request.font?.value;
    const preset=value===undefined?layer.preset:value.startsWith('preset:')?value.slice(7):undefined;
    const font=value===undefined?layer.font:preset?undefined:value||undefined;
    const updated:TextLayer={...layer,...request.changes,preset,font};
    if(canonical(updated)===canonical(layer))return;
    if(preset)await loadPreset(preset,updated.weight??400,Boolean(updated.italic));
    const newer=typographyQueue.get(key);
    if(newer) {
      typographyQueue.set(key,{...newer,changes:{...request.changes,...newer.changes},font:newer.font??request.font});
      superseded=true;return;
    }
    await send({type:'layer.put',payload:updated});
    const saved=state.project.layers.find(item=>item.id===layer.id);
    if(saved){
      draftForms.get(key)?.accept(saved);
      if(currentProperties?.key===key)currentProperties.draft.accept(saved);
      editor?.updateTextLayer(saved);
      if(!editor?.textDraft()&&draftLayer?.id===saved.id)drawDraft();
    }
  },()=>superseded?'Applying the latest typography settings…':
    request.font?'Font applied and saved locally.':'Text style saved locally.',false);
  typographyRunning--;
  if(!typographyQueue.size&&editor?.textDraft()&&!editor.textFocused())settleCanvasText();
  reflectDirty();
  if(!ok&&!typographyQueue.has(key)) {
    const stored=state.project.layers.find(layer=>layer.id===request.layer);
    if(stored?.kind==='text')editor?.updateTextLayer(stored);
    if(!editor?.textDraft())drawDraft();
  }
  if(!ok&&request.font?.field.isConnected&&!typographyQueue.has(key)) {
    const saved=state.project.layers.find(layer=>layer.id===request.layer);
    if(saved?.kind==='text')request.font.field.value=saved.font??(saved.preset?'preset:'+saved.preset:'');
  }
}
function button(label:string,action:()=>void) {
  const element = document.createElement('button');
  element.type='button';
  element.textContent=label;
  element.onclick=action;
  return element;
}
function download(blob:Blob,name:string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href=url;
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30_000);
}
function blob(output:Output) { return new Blob([new Uint8Array(output.bytes)],{type:output.mime}); }
async function preview() {
  if(!viewOpen)return;
  const snapshot=state,bound=app,scope=projectId;
  const {width,height} = snapshot.project.canvas;
  const scale = Math.min(1,1250/Math.max(width,height));
  const result = await bound.dispatch({apiVersion:1,commandId:crypto.randomUUID(),expectedRevision:snapshot.revision,
    type:'export.render',payload:{size:{width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))},
      mime:'image/png',quality:1,fit:'contain',matte:null}});
  if(!viewOpen||projectId!==scope||state!==snapshot)return;
  if(!result.ok)throw new CommandError(result.error.code,result.error.message);
  if(!result.value.output)throw new Error('No preview was produced.');
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(blob(result.value.output));
  $<HTMLImageElement>('preview').src=previewUrl;
}
function showSelection(kind:'layer'|'mask',id:string) {
  if(!viewOpen)return;
  selection={kind,id};
  drawControls();
}
const shape = () => ({id:crypto.randomUUID(),rotation:0,flipX:false,flipY:false,visible:true,locked:false,opacity:1});
async function addImage(asset:Resource) {
  if (asset.kind !== 'image') return;
  const id=crypto.randomUUID();
  if(viewOpen)await send({type:'layer.placeImage',payload:{resourceId:asset.id,id}});
  else {
    state=await app.inspect();
    const composition=crypto.randomUUID();
    await send({type:'project.create',payload:{id:composition,title:'Local image',image:{resourceId:asset.id,id}}});
    await bindProject(composition);
  }
  selection={kind:'layer',id};
}
async function importFile(file:Blob,name:string) {
  if (file.size > maxBytes) throw new Error('Choose a file under 24 MiB.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(name.toLowerCase().endsWith('.zip')) {
    if(!await app.canImportFonts()) throw new Error('Custom font archives require premium. Offline preset fonts are free.');
    const files=readFontsZip(bytes).map(entry=>({data:encode(entry.bytes),name:entry.name.slice(0,100)}));
    await send({type:'font.importBatch',payload:{files}});
    return;
  }
  if(!viewOpen)state=await app.inspect();
  const placed=await ingest(encode(bytes),name,async()=>state,send,viewOpen?'explicit':'new-composition');
  if(placed.projectId)await bindProject(placed.projectId);
  if(placed.layerId)selection={kind:'layer',id:placed.layerId};
}
async function putArtwork(layer:Layer,accommodate=false) {
  const before=state.project.canvas;
  await send({type:'layer.put',payload:layer,...(accommodate?{accommodateCanvas:true as const}:{})});
  const after=state.project.canvas;
  if(before.width!==after.width||before.height!==after.height)editor?.fit();
}
function commitCanvasLayer(layer:Layer,previous:Layer,scope:string,accommodate=false) {
  const isMask=state.project.masks.some(mask=>mask.id===previous.id);
  return run(async()=>{
    if(!viewOpen||projectId!==scope)throw new Error('The composition changed. Repeat the canvas action.');
    const snapshot=state;
    const latest=await app.inspect();
    const mask=latest.project.masks.find(item=>item.id===previous.id);
    const current=mask?maskLayer(mask):latest.project.layers.find(item=>item.id===previous.id);
    const expected=previous.kind==='text'&&layer.kind==='text'&&current?.kind==='text'&&
      canonical(snapshot.project)===canonical(latest.project)?{...previous,text:current.text}:previous;
    state=latest;
    if(!current||canonical(current)!==canonical(expected)||canonical(snapshot.project)!==canonical(latest.project)) {
      drawControls();
      void preview().catch(()=>{});
      throw new Error('This composition changed in another view. Repeat the canvas action.');
    }
    if(mask)await send({type:'redaction.put',payload:{...mask,rect:layer.rect}});
    else await putArtwork(layer.kind==='text'&&current.kind==='text'?{...layer,text:current.text}:layer,accommodate);
  },()=>isMask?'Redaction coverage saved. Review it before sharing.':
    accommodate&&state.project.masks.length?'Saved locally. Review redaction coverage before sharing.':'Saved locally.');
}
function labelInput(form:HTMLElement,name:string,value:string|number|boolean,options:{min?:number;max?:number;step?:number}={}) {
  const label=document.createElement('label');
  const input=document.createElement('input');
  input.name=name;
  label.textContent=name;
  if (typeof value==='boolean') {
    input.type='checkbox';
    input.checked=value;
    label.prepend(input);
  } else {
    input.type=typeof value==='number'?'number':name==='Color'?'color':'text';
    input.value=String(value);
    input.required=true;
    if (typeof value==='number') {
      input.step=String(options.step ?? 'any');
      if (options.min!==undefined) input.min=String(options.min);
      if (options.max!==undefined) input.max=String(options.max);
    }
    label.append(input);
  }
  form.append(label);
  return input;
}
function selectInput(form:HTMLElement,name:string,choices:[string,string][],value:string) {
  const label=document.createElement('label');
  label.textContent=name;
  const select=document.createElement('select');
  select.name=name;
  select.setAttribute('aria-label',name);
  for (const [key,text] of choices) select.add(new Option(text,key));
  select.value=value;
  label.append(select);
  form.append(label);
  return select;
}
function editableProject() {
  const project=visibleProject();
  return {...project,layers:[...project.layers,...project.masks.map(maskLayer)]};
}
function maskLayer(mask:Snapshot['project']['masks'][number]):Layer {
  return {...mask,kind:'drawing',tool:'rectangle',filled:true,color:mask.color,thickness:1,
    points:[[0,0],[1,1]],rotation:0,visible:true,locked:false,flipX:false,flipY:false,opacity:1};
}
function contextActions(layer:Layer,screen:{x:number;y:number}) {
  const menu=$('object-menu');
  const mask=state.project.masks.find(item=>item.id===layer.id);
  menu.replaceChildren();
  const item=(name:string,invoke:()=>void)=>{
    menu.append(button(name,()=>{menu.hidden=true;invoke();}));
  };
  if(mask) {
    const info=document.createElement('small');info.textContent='Secure redaction always stays above artwork.';
    menu.append(info);
    item('Delete redaction',()=>{
      if(confirm('Remove this redaction and reveal the underlying pixels?')) {
        void run(async()=>{await send({type:'redaction.remove',payload:{id:mask.id}});selection=undefined;});
      }
    });
  } else {
    if(!layer.locked) {
      for(const [title,target] of [['Bring to Front','front'],['Bring Forward','forward'],
        ['Send Backward','backward'],['Send to Back','back']] as const) {
        item(title,()=>void run(async()=>{await send({type:'layer.reorder',payload:{id:layer.id,target}});}));
      }
      item('Delete',()=>deleteArtwork(layer));
    }
    item('Duplicate',()=>void run(async()=>{
      const id=crypto.randomUUID();
      await send({type:'layer.put',payload:{...layer,id,locked:false}});
      selection={kind:'layer',id};
    }));
    item(layer.locked?'Unlock':'Lock',()=>void run(async()=>{await send({type:'layer.put',payload:{...layer,locked:!layer.locked}});}));
  }
  menu.hidden=false;
  menu.style.left=Math.max(0,Math.min(screen.x,innerWidth-menu.offsetWidth-8))+'px';
  menu.style.top=Math.max(0,Math.min(screen.y,innerHeight-menu.offsetHeight-8))+'px';
  menu.querySelector('button')?.focus();
}
document.addEventListener('pointerdown',event=>{
  if(!$('object-menu').contains(event.target as Node)) $('object-menu').hidden=true;
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!$('object-menu').hidden) {$('object-menu').hidden=true;$('drop').focus();}
});

function properties() {
  const propertiesPanel=$('properties');
  const layer=selection?.kind==='layer'?state.project.layers.find(l=>l.id===selection?.id):undefined;
  const mask=selection?.kind==='mask'?state.project.masks.find(m=>m.id===selection?.id):undefined;
  const item=layer??mask;
  const key=formKey(item?.id);
  const existing=draftForms.get(key);
  if(existing && item){
    if(!propertiesPanel.contains(existing.form))propertiesPanel.replaceChildren(existing.form);
    return;
  }
  if(!item){currentProperties=undefined;propertiesPanel.textContent='Select a layer or redaction.';return;}
  if(currentProperties?.key===key&&propertiesPanel.contains(document.activeElement)&&
    (document.activeElement as HTMLElement).dataset.typography!==undefined)return;
  const form=document.createElement('form');
  let base=item;
  const grid=document.createElement('div');
  grid.className='grid';
  form.append(grid);
  labelInput(grid,'X',item.rect.x); labelInput(grid,'Y',item.rect.y);
  labelInput(grid,'Width',item.rect.width,{min:0.01}); labelInput(grid,'Height',item.rect.height,{min:0.01});
  if (layer) {
    labelInput(form,'Rotation',layer.rotation,{min:-360,max:360});
    labelInput(form,'Opacity',layer.opacity,{min:0,max:1,step:0.01});
    labelInput(grid,'Flip horizontally',layer.flipX); labelInput(grid,'Flip vertically',layer.flipY);
    labelInput(grid,'Visible',layer.visible); labelInput(grid,'Locked',layer.locked);
    if (layer.kind==='text') {
      const label=document.createElement('label');
      label.textContent='Text';
      const textarea=document.createElement('textarea');
      textarea.name='Text';
      textarea.maxLength=4000;
      textarea.value=layer.text;
      textarea.onfocus=()=>editor?.textFocus(layer.id);
      textarea.oninput=()=>{
        const latest=state.project.layers.find(item=>item.id===layer.id);
        if(latest?.kind==='text')drawDraft({...latest,text:textarea.value});
      };
      textarea.onblur=()=>{editor?.textFocus();drawDraft();};
      label.append(textarea);
      form.append(label);
      const style=<K extends keyof Typography>(field:HTMLInputElement|HTMLSelectElement,key:K,read:()=>Typography[K])=>{
        field.dataset.typography='';
        field.disabled=layer.locked;
        field.addEventListener('input',()=>{
          if(!field.checkValidity()||editor?.hasGesture())return;
          const current=state.project.layers.find(item=>item.id===layer.id);
          if(current?.kind!=='text')return;
          const edited:TextLayer={...current,[key]:read()};
          editor?.previewTextStyle(edited);
          const text=editor?.textDraft();
          drawDraft({...edited,text:text?.id===edited.id?text.value:edited.text});
        });
        field.addEventListener('change',()=>{
          if(field.checkValidity())queueTypography(layer.id,{[key]:read()});
        });
        return field;
      };
      const color=labelInput(form,'Color',layer.color);
      style(color,'color',()=>color.value);
      const size=labelInput(form,'Font size',layer.fontSize,{min:1,max:512});
      style(size,'fontSize',()=>size.valueAsNumber);
      const align=selectInput(form,'Alignment',[['left','Left'],['center','Center'],['right','Right']],layer.align);
      style(align,'align',()=>align.value as TextLayer['align']);
      const fonts=state.resources.filter((r):r is Extract<Resource,{kind:'font'}>=>
        r.kind==='font'&&(state.fonts.includes(r.id)||state.project.layers.some(item=>item.kind==='text'&&item.font===r.id)));
      const weight=labelInput(form,'Weight',layer.weight??400,{min:100,max:900,step:100});
      style(weight,'weight',()=>weight.valueAsNumber);
      const italic=labelInput(form,'Italic',Boolean(layer.italic));
      style(italic,'italic',()=>italic.checked||undefined);
      const spacing=labelInput(form,'Letter spacing',layer.spacing??0,{min:-10,max:100});
      style(spacing,'spacing',()=>spacing.valueAsNumber||undefined);
      const lineHeight=labelInput(form,'Line height',layer.lineHeight??1.2,{min:.6,max:4,step:.1});
      style(lineHeight,'lineHeight',()=>lineHeight.valueAsNumber);
      for(const [name,key,fallback] of [['Outline','outline','#ffffff'],['Shadow','shadow','#000000']] as const) {
        const enabled=labelInput(form,name,Boolean(layer[key]));
        const shade=labelInput(form,name+' color',layer[key]??fallback);
        shade.type='color';
        const read=()=>enabled.checked?shade.value:undefined;
        style(enabled,key,read);style(shade,key,read);
      }
      const fontLabel=document.createElement('label');
      fontLabel.textContent='Font family';
      const search=document.createElement('input');search.type='search';search.placeholder='Find an offline font';
      search.setAttribute('aria-label','Search offline fonts');
      const category=document.createElement('select');category.setAttribute('aria-label','Font category');
      category.add(new Option('All categories',''));
      for(const value of new Set(presetFamilies.map(family=>family.category))) category.add(new Option(value,value));
      const font=document.createElement('select');font.name='Font';font.setAttribute('aria-label','Font family');
      const settings=document.createElement('p');settings.textContent=presetFamilies.length+' offline families';
      const sample=document.createElement('p');sample.textContent='The quick brown fox · 123';sample.className='font-sample';
      let chosen=layer.font??(layer.preset?'preset:'+layer.preset:'');
      const showPreview=async()=>{
        const value=font.value;
        const id=value.startsWith('preset:')?value.slice(7):undefined;
        if(!id){sample.style.fontFamily='';return;}
        try {
          const family=await loadPreset(id,Number((form.elements.namedItem('Weight') as HTMLInputElement).value),
            (form.elements.namedItem('Italic') as HTMLInputElement).checked);
          if(value===font.value){sample.textContent='The quick brown fox · 123';sample.style.fontFamily=family;}
        } catch {if(value===font.value) sample.textContent='Font preview unavailable.';}
      };
      const refresh=()=>{
        const query=search.value.trim().toLowerCase();
        font.replaceChildren(new Option('System sans-serif',''));
        for(const item of presetFamilies) {
          const value='preset:'+item.id;
          if(value===chosen||((!category.value||category.value===item.category)&&item.name.toLowerCase().includes(query))) {
            font.add(new Option(item.name,value));
          }
        }
        for(const item of fonts) if(item.id===chosen||item.name.toLowerCase().includes(query)) font.add(new Option(item.name,item.id));
        if(chosen&&!Array.from(font.options).some(option=>option.value===chosen)) font.add(new Option('Unavailable font (retained)',chosen));
        font.value=chosen;
      };
      search.oninput=refresh;category.onchange=refresh;
      font.onchange=()=>{
        chosen=font.value;
        queueTypography(layer.id,{},{value:chosen,field:font});
        void showPreview();
      };
      font.dataset.typography='';
      font.disabled=layer.locked;
      refresh();
      fontLabel.append(font);
      const fontBrowser=document.createElement('details');
      fontBrowser.dataset.fontBrowser='';
      const browserLabel=document.createElement('summary');browserLabel.textContent='Browse offline fonts';
      fontBrowser.append(browserLabel,settings,search,category,sample);
      form.prepend(label,fontLabel,fontBrowser);

    } else if(layer.kind==='image') {
      const asset=state.resources.find(r=>r.id===layer.asset);
      if (asset?.kind==='image') {
        const crop=layer.crop??{x:0,y:0,...asset.size};
        labelInput(form,'Source crop X',crop.x,{min:0});labelInput(form,'Source crop Y',crop.y,{min:0});
        labelInput(form,'Source crop width',crop.width,{min:0.01});labelInput(form,'Source crop height',crop.height,{min:0.01});
      }
    }
    if(layer.kind==='drawing') {
      labelInput(form,'Color',layer.color);
      labelInput(form,'Stroke width',layer.thickness,{min:1,max:128});
      if(layer.tool==='ellipse'||layer.tool==='rectangle') labelInput(form,'Filled',layer.filled);
    }
    const effects=document.createElement('details');
    const title=document.createElement('summary');title.textContent='Adjustments and blending';effects.append(title);
    const a=layer.adjustments??{brightness:1,contrast:1,saturation:1,blur:0,preset:'original'};
    for(const key of ['brightness','contrast','saturation'] as const) labelInput(effects,key,a[key],{min:0,max:3,step:.01});
    labelInput(effects,'blur',a.blur,{min:0,max:40,step:.1});
    selectInput(effects,'Preset',['original','grayscale','sepia','vivid','warm','cool','vintage','high-contrast','invert']
      .map(value=>[value,value]),a.preset);
    selectInput(effects,'Blend',[['source-over','Normal'],['multiply','Multiply'],['screen','Screen'],
      ['overlay','Overlay'],['soft-light','Soft Light']],layer.blend??'source-over');
    form.append(effects);
  } else if (mask) labelInput(form,'Color',mask.color);
  const save=document.createElement('button');
  save.textContent='Apply changes';
  form.append(save);
  const apply=async()=>{
    if(!key.startsWith(projectId+'/')) throw new Error('Open the composition containing this draft.');
    const current=mask?state.project.masks.find(item=>item.id===base.id):
      state.project.layers.find(item=>item.id===base.id);
    if(canonical(current??null)!==canonical(base)) {
      throw new Error('This object changed. Keep your draft or close without saving to discard it.');
    }
    if(!form.reportValidity()) throw new Error('Correct the highlighted field before saving.');
    const values=new FormData(form);
    const n=(name:string)=>Number(values.get(name));
      const rect={x:n('X'),y:n('Y'),width:n('Width'),height:n('Height')};
      const color=String(values.get('Color'));
      if (mask) {
        if(canonical({...mask,rect,color})!==canonical(mask)) await send({type:'redaction.put',payload:{...mask,rect,color}});
      }
      else if (layer) {
        const next:Layer={...(base as Layer),rect,locked:values.has('Locked'),visible:values.has('Visible'),
          rotation:n('Rotation'),opacity:n('Opacity'),flipX:values.has('Flip horizontally'),flipY:values.has('Flip vertically')};
        const adjustments={brightness:n('brightness'),contrast:n('contrast'),saturation:n('saturation'),
          blur:n('blur'),preset:values.get('Preset') as NonNullable<Layer['adjustments']>['preset']};
        const blend=values.get('Blend') as Layer['blend'];
        if(blend!== 'source-over'||layer.blend) next.blend=blend;
        if(layer.adjustments||adjustments.brightness!==1||adjustments.contrast!==1||adjustments.saturation!==1||
          adjustments.blur!==0||adjustments.preset!=='original') next.adjustments=adjustments;
        if(next.kind==='drawing') Object.assign(next,{color,thickness:n('Stroke width'),filled:values.has('Filled')});
        if(next.kind==='text')next.text=String(values.get('Text'));
        if (next.kind==='image' && values.has('Source crop X')) {
          const crop={x:n('Source crop X'),y:n('Source crop Y'),width:n('Source crop width'),height:n('Source crop height')};
          const asset=state.resources.find(resource=>resource.id===next.asset);
          if (asset?.kind==='image' && (crop.x || crop.y || crop.width!==asset.size.width ||
            crop.height!==asset.size.height || next.crop)) next.crop=crop;
        }
        if(canonical(next)!==canonical(base))await putArtwork(next,layer.rotation!==next.rotation||
          layer.rect.width!==next.rect.width||layer.rect.height!==next.rect.height);
      }
    draftForms.delete(key);
  };
  const baseline=()=>JSON.stringify([...new FormData(form)].filter(([name])=>
    (form.elements.namedItem(name) as HTMLElement|null)?.dataset.typography===undefined));
  let starting=baseline();
  let savedText=layer?.kind==='text'?layer.text:undefined;
  const draft={form,apply,accept:(updated:Layer)=>{
    if(updated.kind==='text'&&updated.text!==savedText) {
      const field=form.elements.namedItem('Text') as HTMLTextAreaElement;
      if(field.value===savedText){
        field.value=updated.text;
        if(!draftForms.has(key))starting=baseline();
      }
      savedText=updated.text;
    }
    base=updated;
  }};
  currentProperties={key,draft};
  form.addEventListener('input',event=>{
    if((event.target as HTMLElement).dataset.typography!==undefined)return;
    if(baseline()===starting) draftForms.delete(key);
    else draftForms.set(key,draft);
    reflectDirty();
  });
  form.onsubmit=event=>{
    event.preventDefault();
    void run(apply,mask?'Redaction coverage saved. Review it before sharing.':'Saved locally.');
  };
  const actions=document.createElement('div');
  actions.className='actions';
  if (layer) {
    for(const [name,degrees] of [['Rotate 180°',180]] as const) {
      const control=button(name,()=>void commitCanvasLayer(
        {...layer,rotation:((layer.rotation+degrees+540)%360)-180},layer,projectId,true));
      control.disabled=layer.locked;
      actions.append(control);
    }
    if(layer.adjustments&&!layer.locked) actions.append(button('Reset adjustments',()=>void run(async()=>{
      await send({type:'layer.put',payload:{...layer,adjustments:undefined}});
    })));
    actions.append(button('Duplicate',()=>void run(async()=>{
      const id=crypto.randomUUID();
      await send({type:'layer.put',payload:{...layer,id,locked:false}});
      selection={kind:'layer',id};
    })));
  }
  actions.append(button('Remove',()=>{
    if(layer){deleteArtwork(layer);return;}
    if (mask && !confirm('Remove this redaction? Future exports may reveal the underlying pixels.')) return;
    void run(async()=>{
      await send(mask ? {type:'redaction.remove',payload:{id:mask.id}} : {type:'layer.remove',payload:{id:item.id}});
      selection=undefined;
    });
  }));
  propertiesPanel.replaceChildren(form,actions);
}
function drawControls() {
  const focus=(document.activeElement as HTMLElement|null)?.dataset.layerFocus;
  const fontFocused=(document.activeElement as HTMLElement|null)?.getAttribute('name')==='Font';
  const project=visibleProject();
  $('workspace').toggleAttribute('data-no-composition',!viewOpen);
  for(const id of ['save','export','copy-image','backup','rename-project','quality-tools','editor-tool','canvas-mode',
    'pan-mode','show-outside','canvas-fit-layers','canvas-fit-image','zoom-in','zoom-out','zoom-reset','zoom-actual','fit-all']) {
    $<HTMLButtonElement>(id).disabled=!viewOpen;
  }
  $('canvas-form').hidden=!viewOpen;
  const picker=$<HTMLSelectElement>('project-picker');
  if(projectList) {
    picker.replaceChildren(new Option('Choose a composition',''),...projectList.projects.map(item=>new Option(item.title,item.id)));
    picker.options[0].disabled=true;picker.value='';
    document.title=viewOpen?'SNAPIK · '+projectList.selected.title:'SNAPIK';
    const tablist=$('project-tabs');
    const focused=(document.activeElement as HTMLElement|null)?.dataset.projectTab;
    const rows=projectList.projects.filter(project=>!closedTabs.has(project.id)).map((project,index)=>{
      const row=document.createElement('div');row.className='project-tab';
      const tab=button(project.title,()=>void changeProject(project.id));
      tab.dataset.projectTab=project.id;
      tab.setAttribute('role','tab');tab.setAttribute('aria-controls','workspace');
      tab.setAttribute('aria-selected',String(viewOpen&&project.id===projectId));tab.tabIndex=(viewOpen?project.id===projectId:index===0)?0:-1;
      const close=button('×',()=>void closeProject(project.id));
      close.setAttribute('aria-label','Close '+project.title);
      row.append(tab,close);
      return row;
    });
    tablist.replaceChildren(...rows);
    if(focused) Array.from(tablist.querySelectorAll<HTMLButtonElement>('[data-project-tab]'))
      .find(button=>button.dataset.projectTab===focused)?.focus({preventScroll:true});
  }
  $('empty-workspace').hidden=Boolean(project.layers.length||project.masks.length);
  $('descr').textContent=viewOpen?project.canvas.width+' × '+project.canvas.height+' px':'No composition open';
  $('descr').dataset.revision=String(state.revision);
  $<HTMLButtonElement>('undo').disabled=!viewOpen||!state.undo;
  $<HTMLButtonElement>('redo').disabled=!viewOpen||!state.redo;
  const form=$<HTMLFormElement>('canvas-form');
  if(!draftForms.has(formKey('@canvas'))) {
  (form.elements.namedItem('width') as HTMLInputElement).value=String(project.canvas.width);
  (form.elements.namedItem('height') as HTMLInputElement).value=String(project.canvas.height);
  (form.elements.namedItem('background') as HTMLInputElement).value=project.background??'#ffffff';
  (form.elements.namedItem('transparent') as HTMLInputElement).checked=project.background===null;
  }
  $('slots').replaceChildren(...slots.flatMap(slot=>{
    const image=state.resources.find(r=>r.id===state.inbox[slot]);
    if(!image||project.layers.some(layer=>layer.kind==='image'&&layer.asset===image.id)) return [];
    const row=document.createElement('div');row.className='incoming-item';
    row.append('Received image ',button('Add to canvas',()=>void run(()=>addImage(image))),
      button('Clear incoming reference',()=>void run(async()=>{await send({type:'inbox.clear',payload:{slot}});})));
    return [row];
  }));
  $('assets').replaceChildren(...state.resources.filter(r=>r.kind==='image').map((asset,index)=>{
    const row=document.createElement('p');
    row.textContent='Image '+(index+1)+' · '+asset.size.width+' × '+asset.size.height+' ';
    row.append(button('Add layer',()=>void run(()=>addImage(asset))));
    row.append(button('Inspect',()=>void run(async()=>{
      const {inspection}=await send({type:'image.inspect',payload:{resourceId:asset.id}});
      const {analysis}=await send({type:'image.analyze',payload:{resourceId:asset.id}});
      $('asset-details').textContent=JSON.stringify({measured:inspection,estimated:analysis},null,2);
      $('asset-details').hidden=false;
    },'Image inspected.')));
    row.append(button('Download original',()=>{
      if (!confirm('Original bytes retain all metadata and ignore edits and redactions. Download the untouched original?')) return;
      void run(async()=>{
        const {original}=await send({type:'resource.original',payload:{resourceId:asset.id}});
        if (original) download(new Blob([decode(original.data)],{type:asset.mime}),'original.'+asset.mime.split('/')[1]);
      },'Untouched original downloaded.');
    }));
    return row;
  }));
  $('fonts').replaceChildren(...state.resources.flatMap(r=>{
    if (r.kind!=='font'||!state.fonts.includes(r.id)) return [];
    const row=document.createElement('p');row.textContent=r.name+' ';
    row.append(button('Remove from library',()=>void run(async()=>{await send({type:'font.remove',payload:{id:r.id}});})));
    return [row];
  }));
  $('layers').replaceChildren(...[...project.layers].reverse().map((l,index)=>{
    const name=l.kind==='text'?l.text.trim().slice(0,35)||'Text':l.kind==='drawing'?l.tool[0].toUpperCase()+l.tool.slice(1):'Image';
    const row=document.createElement('div');row.className='layer-row';row.dataset.layerId=l.id;
    const entry=button(name+(l.locked?' · Locked':'')+(l.visible?'':' · Hidden'),()=>showSelection('layer',l.id));
    entry.className='layer-name';entry.dataset.layerFocus=l.id;
    entry.setAttribute('aria-pressed',String(selection?.id===l.id));
    for(const [direction,label,disabled] of [[1,'Move layer up',index===0],[-1,'Move layer down',index===project.layers.length-1]] as const) {
      const arrow=button(direction===1?'↑':'↓',()=>void run(async()=>{
        const current=state.project.layers.findIndex(layer=>layer.id===l.id);
        if(current<0||state.project.layers[current].locked||current+direction<0||current+direction>=state.project.layers.length) return;
        await send({type:'layer.move',payload:{id:l.id,direction}});
      }));
      arrow.setAttribute('aria-label',label);arrow.title=label;arrow.className='layer-order';
      arrow.dataset.layerFocus=l.id+'/'+direction;arrow.disabled=disabled||l.locked;
      row.append(arrow);
    }
    const handle=document.createElement('span');handle.className='layer-grab';handle.draggable=!l.locked;
    handle.title='Drag to reorder';handle.setAttribute('aria-disabled',String(l.locked));
    const image=document.createElement('img');image.src='icons/layer-grabber.png';image.alt='';image.draggable=false;handle.append(image);
    handle.ondragstart=event=>{
      draggingLayer=l.id;
      event.dataTransfer?.setData('application/x-snipak-layer',l.id);
      if(event.dataTransfer) event.dataTransfer.effectAllowed='move';
    };
    handle.ondragend=()=>{draggingLayer=undefined;};
    row.ondragover=event=>{if(draggingLayer&&draggingLayer!==l.id)event.preventDefault();};
    row.ondrop=event=>{
      if(!draggingLayer||draggingLayer===l.id) return;
      event.preventDefault();
      const id=draggingLayer;draggingLayer=undefined;
      void run(async()=>{await send({type:'layer.placeBefore',payload:{id,before:l.id}});});
    };
    row.prepend(entry);row.append(handle);
    return row;
  }));
  $('masks').replaceChildren(...project.masks.map((m,i)=>{
    const entry=button('Block '+(i+1),()=>showSelection('mask',m.id));
    entry.setAttribute('aria-pressed',String(selection?.id===m.id));
    return entry;
  }));
  properties();
  const layer=activeLayer();
  for(const id of ['layer-size','turn-left','turn-right','flip-horizontal','flip-vertical','delete-layer']) {
    $<HTMLButtonElement>(id).disabled=!layer||layer.locked||(id!=='delete-layer'&&!layer.visible);
  }
  if(fontFocused) $('properties').querySelector<HTMLSelectElement>('select[name=Font]')?.focus({preventScroll:true});
  if(focus) {
    const controls=Array.from($('layers').querySelectorAll<HTMLButtonElement>('[data-layer-focus]'));
    const next=controls.find(button=>button.dataset.layerFocus===focus&&!button.disabled)
      ??controls.find(button=>button.dataset.layerFocus===focus.split('/')[0]);
    (next??$('drop')).focus({preventScroll:true});
  }
  editor?.layout();
  reflectDirty();
}
const projectDialog=$<HTMLDialogElement>('project-dialog');
let renameProject=false;
function showProjectDialog(rename:boolean) {
  if(!state||busy) return;
  renameProject=rename;
  $('project-dialog-title').textContent=rename?'Rename composition':'New composition';
  const field=projectDialog.querySelector('input')!;
  field.value=rename?projectList?.selected.title??'Untitled':'Untitled';
  projectDialog.showModal();
  field.select();
}
$('new-project').onclick=()=>showProjectDialog(false);
$('rename-project').onclick=()=>showProjectDialog(true);
$('cancel-project').onclick=()=>projectDialog.close();
async function changeProject(id:string) {
  if(!id||id===projectId&&!closedTabs.has(id)) return;
  if(draftForms.has(formKey('@canvas'))) {status('Save or discard the canvas dimensions before switching.');return;}
  if(editor?.hasGesture()) {status('Finish the canvas gesture before switching compositions.');return;}
  await run(async()=>{
    if(editor?.textDraft())await persistCanvasText();
    await bindProject(id);
  });
}
function discardDrafts(id:string) {
  for(const key of draftForms.keys()) if(key.startsWith(id+'/')) draftForms.delete(key);
  if(id===projectId) editor?.discardText();
}
async function persistCanvasText() {
  const text=editor?.textDraft();
  if(!text)return;
  if(editor?.isComposing())throw new Error('Finish composing text before saving.');
  const before=state.project.layers.find(layer=>layer.id===text.id);
  const latest=await app.inspect();
  const layer=latest.project.layers.find(layer=>layer.id===text.id);
  if(before?.kind!=='text'||layer?.kind!=='text'||layer.locked||layer.text!==text.previous) {
    throw new Error('The text changed in another view. Copy your draft before reopening the layer.');
  }
  state=latest;
  await send({type:'layer.put',payload:{...layer,text:text.value}});
  const updated=state.project.layers.find(item=>item.id===text.id);
  if(updated)draftForms.get(formKey(text.id))?.accept(updated);
  editor?.finishText();
}
let textSaveTimer:ReturnType<typeof setTimeout>|undefined;
function settleCanvasText() {
  clearTimeout(textSaveTimer);
  const scope=projectId;
  textSaveTimer=setTimeout(()=>{
    if(viewOpen&&projectId===scope&&!busy&&!editor?.textFocused()&&!editor?.hasGesture()&&editor?.textDraft()) {
      void run(persistCanvasText,'Saved locally.',false);
    }
  },160);
}
async function flush() {
  await persistCanvasText();
  for(const [key,draft] of draftForms) if(key.startsWith(projectId+'/')) await draft.apply();
}
async function saveProject() {
  const intent=projectId;
  while(serial) await serial;
  if(projectId!==intent||busy) {status('Wait for this composition to finish updating.');return false;}
  if(!dirtyHere()){status('Already saved locally.');return true;}
  return run(flush,'Saved locally.',false);
}
async function hideProject(id:string) {
  if(id===projectId) {
    const next=projectList?.projects.find(project=>project.id!==id&&!closedTabs.has(project.id));
    if(next) {
      if(!await run(async()=>{await bindProject(next.id);closedTabs.add(id);})) return;
    } else {
      closedTabs.add(id);
      viewOpen=false;selection=undefined;
      if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=undefined;}
      $('preview').removeAttribute('src');$('pasteboard').hidden=true;
      editor?.reset();
      drawControls();
      $('drop').focus({preventScroll:true});
    }
  } else {closedTabs.add(id);drawControls();}
}
async function closeProject(id:string) {
  if(busy||editor?.hasGesture()) {status('Finish the current action before closing.');return;}
  clearTimeout(textSaveTimer);
  const dirty=[...draftForms.keys()].some(key=>key.startsWith(id+'/'))||id===projectId&&editor?.textDraft();
  if(dirty) {
    closingId=id;
    $('close-status').textContent='';
    closeDialog.showModal();
  } else await hideProject(id);
}
const closeDialog=$<HTMLDialogElement>('close-project-dialog');
closeDialog.addEventListener('cancel',event=>{if(closeInFlight)event.preventDefault();});
$('close-save').onclick=async()=>{
  if(!closingId||closeInFlight)return;
  const id=closingId;
  closeInFlight=true;
  const buttons=Array.from(closeDialog.querySelectorAll('button'));
  buttons.forEach(button=>{button.disabled=true;});
  try {
    if(projectId!==id) {
      if(editor?.textDraft()){ $('close-status').textContent='Save or cancel the open text edit first.';return; }
      if(!await run(async()=>{await bindProject(id);})) {$('close-status').textContent=$('status').textContent;return;}
    }
    if(await saveProject()){closingId=undefined;closeDialog.close();await hideProject(id);}
    else $('close-status').textContent=$('status').textContent;
  } finally {
    closeInFlight=false;
    buttons.forEach(button=>{button.disabled=false;});
  }
};
$('close-discard').onclick=()=>{
  if(!closingId||closeInFlight)return;
  const id=closingId;
  closingId=undefined;
  discardDrafts(id);
  closeDialog.close();
  void hideProject(id);
};
$('close-cancel').onclick=()=>{closingId=undefined;closeDialog.close();};
$('save').onclick=()=>void saveProject();
$<HTMLSelectElement>('project-picker').onchange=event=>{
  const picker=event.currentTarget as HTMLSelectElement;
  const id=picker.value;picker.value='';
  void changeProject(id);
};
$('project-tabs').addEventListener('keydown',event=>{
  const key=(event as KeyboardEvent).key;
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(key)) return;
  const tabs=Array.from($('project-tabs').querySelectorAll<HTMLButtonElement>('[role=tab]'));
  const index=tabs.indexOf(document.activeElement as HTMLButtonElement);
  if(index<0) return;
  event.preventDefault();
  const next=key==='Home'?0:key==='End'?tabs.length-1:(index+(key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
  tabs[next]?.focus();
});
$<HTMLFormElement>('project-form').onsubmit=event=>{
  event.preventDefault();
  const title=String(new FormData(event.currentTarget as HTMLFormElement).get('title')??'').trim();
  if(!title) return;
  projectDialog.close();
  void run(async()=>{
    if(!viewOpen)state=await app.inspect();
    if(renameProject) await send({type:'project.rename',payload:{title}});
    else {
      const id=crypto.randomUUID();
      await send({type:'project.create',payload:{id,title}});
      await bindProject(id);
    }
  });
};
async function ensureView(title:string) {
  if(viewOpen)return;
  state=await app.inspect();
  const id=crypto.randomUUID();
  await send({type:'project.create',payload:{id,title}});
  await bindProject(id);
}
function importFiles(files:File[]) {
  if (files.length) void run(async()=>{for (const file of files) await importFile(file,file.name);},'Files imported.');
}
$<HTMLInputElement>('custom-font-files').onchange=event=>{
  const input=event.currentTarget as HTMLInputElement;
  importFiles(Array.from(input.files??[]));
  input.value='';
};
$<HTMLInputElement>('files').onchange=event=>{
  const input=event.currentTarget as HTMLInputElement;
  importFiles(Array.from(input.files??[]));
  input.value='';
};
$('canvas-fit-layers').onclick=()=>{
  if(!state||busy) return;
  const {layers,masks}=state.project;
  const bounds=enclosing([...layers.filter(layer=>layer.visible).map(layerBounds),...masks.map(mask=>mask.rect)]);
  if(bounds) resizeCanvas(bounds);
  else status('Add a visible layer before fitting the canvas.');
};
$('canvas-fit-image').onclick=()=>{
  if(!state||busy) return;
  const image=state.project.layers.find(layer=>layer.id===selection?.id&&selection.kind==='layer'&&layer.kind==='image');
  if(image) {
    const bounds=enclosing([layerBounds(image)]);
    if(bounds) resizeCanvas(bounds);
  } else status('Select an image layer before fitting the canvas.');
};
document.addEventListener('paste',event=>{
  if ((event.target as Element|null)?.closest('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open],:popover-open')) return;
  const clipboard=event.clipboardData;
  const files=Array.from(clipboard?.files??[]);
  if (!files.length) {
    for (const item of Array.from(clipboard?.items??[])) {
      if (item.kind!=='file'||!item.type.startsWith('image/')) continue;
      const file=item.getAsFile();
      if (file) files.push(file);
    }
  }
  if (!files.length) return;
  event.preventDefault();
  importFiles(files);
});
function activeLayer() {
  return selection?.kind==='layer'?state.project.layers.find(layer=>layer.id===selection?.id):undefined;
}
function deleteArtwork(target?:Layer) {
  const layer=target??activeLayer();
  if(!layer||layer.locked) return;
  void run(async()=>{await send({type:'layer.remove',payload:{id:layer.id}});draftForms.delete(formKey(layer.id));selection=undefined;});
}
$('delete-layer').onclick=()=>deleteArtwork();
$('layer-size').onclick=()=>{
  const input=$('properties').querySelector<HTMLInputElement>('input[name=Width]');
  input?.scrollIntoView({block:'nearest'});input?.focus();input?.select();
};
for(const [id,transform] of Object.entries({
  'turn-left':(layer:Layer)=>({...layer,rotation:((layer.rotation+450)%360)-180}),
  'turn-right':(layer:Layer)=>({...layer,rotation:((layer.rotation+630)%360)-180}),
  'flip-horizontal':(layer:Layer)=>({...layer,flipX:!layer.flipX}),
  'flip-vertical':(layer:Layer)=>({...layer,flipY:!layer.flipY})
})) $(id).onclick=()=>{
  const layer=activeLayer();
  if(layer&&!layer.locked) void commitCanvasLayer(transform(layer),layer,projectId,id.startsWith('turn-'));
};
$('privacy-info').onclick=()=>$<HTMLDialogElement>('privacy-dialog').showModal();
for(const trigger of document.querySelectorAll<HTMLButtonElement>('[popovertarget]')) {
  const menu=$(trigger.getAttribute('popovertarget')!);
  function position() {
    const anchor=trigger.getBoundingClientRect();
    const left=Math.max(8,Math.min(anchor.left,innerWidth-menu.offsetWidth-8));
    const top=Math.max(8,Math.min(anchor.bottom+6,innerHeight-menu.offsetHeight-8));
    Object.assign(menu.style,{left:left+'px',top:top+'px'});
  }
  menu.addEventListener('toggle',()=>{
    const showing=menu.matches(':popover-open');
    trigger.setAttribute('aria-expanded',String(showing));
    if(showing) {
      position();
      menu.querySelector<HTMLElement>('button:not([disabled]):not([hidden]), select, input')?.focus({preventScroll:true});
    }
  });
  menu.addEventListener('keydown',event=>{
    if((event.target as Element).matches('select,input')||!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
    const controls=Array.from(menu.querySelectorAll<HTMLElement>('button:not([disabled]):not([hidden]),select,input'));
    const index=controls.indexOf(document.activeElement as HTMLElement);
    const target=event.key==='Home'?0:event.key==='End'?controls.length-1:
      (index+(event.key==='ArrowDown'?1:-1)+controls.length)%controls.length;
    if(controls[target]){event.preventDefault();controls[target].focus();}
  });
  menu.addEventListener('click',event=>{
    if((event.target as Element).closest('button')) menu.hidePopover();
  });
  addEventListener('resize',()=>{if(menu.matches(':popover-open')) position();});
}
document.addEventListener('keydown',event=>{
  const target=event.target as Element;
  if(!state||!viewOpen||event.defaultPrevented||event.isComposing||event.repeat||editor?.hasGesture()||
    target.closest('input,textarea,select,[contenteditable="true"]')||
    document.querySelector('dialog[open],:popover-open')||!$('object-menu').hidden||$('workspace').hidden) return;
  const mod=event.ctrlKey||event.metaKey,key=event.key.toLowerCase();
  if(key==='delete'&&!mod&&!event.altKey&&target.closest('#drop,#layers')) {
    event.preventDefault();deleteArtwork();
  } else if(mod&&!event.altKey&&key==='s') {
    event.preventDefault();void saveProject();
  } else if(mod&&!event.altKey&&(key==='z'||key==='y')) {
    event.preventDefault();
    const redo=key==='y'||event.shiftKey;
    if(viewOpen&&(redo?state.redo:state.undo)) void run(async()=>{await send({type:redo?'history.redo':'history.undo',payload:{}});});
  }
});
$('drop').ondragover=event=>event.preventDefault();
$('drop').ondrop=event=>{event.preventDefault();importFiles(Array.from(event.dataTransfer?.files??[]));};
$('text').onclick=async()=>{
  let id:string|undefined;
  if(await run(async()=>{
    await ensureView('Untitled');
    const {width,height}=state.project.canvas;
    const fontSize=Math.max(1,Math.min(64,Math.min(width,height)/10));
    const layer={...shape(),kind:'text' as const,text:'Text',rect:{x:width*.08,y:height*.08,
      width:Math.min(width*.84,fontSize*14),height:Math.min(height*.84,fontSize*4)},
      fontSize,align:'left' as const,color:'#151925'};
    await send({type:'layer.put',payload:layer});
    id=layer.id;selection={kind:'layer',id};
  })) {
    $('drop').scrollIntoView({block:'nearest'});
    editor?.startText(state.project.layers.find(layer=>layer.id===id),true);
  }
};
$('mask').onclick=()=>void run(async()=>{
  await ensureView('Untitled');
  const {width,height}=state.project.canvas;
  const mask={id:crypto.randomUUID(),rect:{x:width/4,y:height/4,width:width/2,height:height/4},color:'#000000'};
  await send({type:'redaction.put',payload:mask});
  selection={kind:'mask',id:mask.id};
},'Position the block over the sensitive pixels.');
$('undo').onclick=()=>void run(async()=>{await send({type:'history.undo',payload:{}});});
$('redo').onclick=()=>void run(async()=>{await send({type:'history.redo',payload:{}});});
$('refresh').onclick=()=>void run(async()=>{state=await app.inspect();},'Workspace refreshed.');
const canvasForm=$<HTMLFormElement>('canvas-form');
canvasForm.oninput=event=>{
  const field=event.target as HTMLInputElement;
  if(field.id==='canvas-aspect'||field.name==='anchor') return;
  const key=formKey('@canvas'),compose=projectId,original=canonical(state.project.canvas);
  const values=new FormData(canvasForm);
  const width=Number(values.get('width')),height=Number(values.get('height'));
  const background=values.has('transparent')?null:String(values.get('background'));
  if(width===state.project.canvas.width&&height===state.project.canvas.height&&background===state.project.background) draftForms.delete(key);
  else draftForms.set(key,{form:canvasForm,accept:()=>{},apply:async()=>{
    if(projectId!==compose||canonical(state.project.canvas)!==original) throw new Error('The canvas changed. Reopen its settings before retrying.');
    const data=new FormData(canvasForm),anchor=data.get('anchor');
    const factor=anchor==='center'?.5:anchor==='bottom-right'?1:0;
    if(!canvasForm.reportValidity()) throw new Error('Enter a valid canvas size.');
    const size={width:Number(data.get('width')),height:Number(data.get('height'))};
    if(size.width!==state.project.canvas.width||size.height!==state.project.canvas.height||background!==state.project.background) {
      await send({type:'canvas.bounds',payload:{size,
        x:Math.round((state.project.canvas.width-size.width)*factor),
        y:Math.round((state.project.canvas.height-size.height)*factor),background}});
    }
    draftForms.delete(key);
  }});
  reflectDirty();
};
canvasForm.onsubmit=event=>{
  event.preventDefault();
  const draft=draftForms.get(formKey('@canvas'));
  if(draft) void run(draft.apply,state.project.masks.length?'Canvas resized. Review redaction coverage before sharing.':'Saved locally.');
};
$('backup').onclick=()=>{
  if (!confirm('Editable backups include original images and fonts, even behind redactions. Save this backup?')) return;
  void run(async()=>download(new Blob([JSON.stringify(await app.backup())],{type:'application/json'}),'snipar.backup.json'),'Backup downloaded.');
};
$<HTMLInputElement>('restore').onchange=event=>{
  const input=event.currentTarget as HTMLInputElement;
  const file=input.files?.[0];
  input.value='';
  if (!file || !confirm('Open this backup as the current composition? You can undo this edit.')) return;
  void run(async()=>{
    if(file.size>Math.ceil(maxProjectBytes/3)*4+4_000_000) throw new Error('This backup exceeds the local safety budget.');
    const archive=JSON.parse(await file.text());
    await ensureView('Restored composition');
    await send({type:'backup.restore',payload:archive});
    selection=undefined;
  },'Backup restored.');
};
const dialog=$<HTMLDialogElement>('export-dialog');
$('export').onclick=()=>{
  if (!state || busy || !viewOpen) return;
  const form=$<HTMLFormElement>('export-form');
  for (const key of ['width','height'] as const) (form.elements.namedItem(key) as HTMLInputElement).value=String(state.project.canvas[key]);
  const format=form.elements.namedItem('mime') as HTMLSelectElement;
  const masked=state.project.masks.length>0;
  const sources=$<HTMLSelectElement>('compare-source');
  sources.replaceChildren(new Option('None',''));
  for(const [index,r] of state.resources.filter(r=>r.kind==='image').entries()) {
    sources.add(new Option('Image '+(index+1)+' · '+r.size.width+' × '+r.size.height,r.id));
  }
  $<HTMLSelectElement>('resolution').value='canvas';
  const selected=format.value;
  const available=app.discover().formats.filter(f=>!masked||f.maskSafe);
  format.replaceChildren(...available.map(f=>new Option(f.label+' · '+(f.lossless?'lossless':'lossy'),f.mime+':'+(f.lossless?'lossless':'lossy'))));
  if ([...format.options].some(option=>option.value===selected)) format.value=selected;
  const metadata=form.elements.namedItem('metadata') as HTMLSelectElement;
  metadata.value='strip';
  metadata.options[1].disabled=masked;
  $('export-note').textContent=masked?'PNG preserves opaque block coverage. Verify where the blocks land before sharing.':
    'JPEG uses a white matte unless you select a color.';
  if(appliedProfile) {
    const profile=appliedProfile;
    appliedProfile=undefined;
    const set=(name:string,value:string)=>{const field=form.elements.namedItem(name) as HTMLInputElement|HTMLSelectElement;field.value=value;};
    const mode=profile.mime+':'+(profile.encoding??(profile.mime==='image/png'?'lossless':'lossy'));
    if([...format.options].some(option=>option.value===mode)) set('mime',mode);
    if(!masked) set('metadata',profile.metadata);
    if(profile.metadataSourceId&&[...sources.options].some(option=>option.value===profile.metadataSourceId)) {
      sources.value=profile.metadataSourceId;
    }
    const useMatte=form.elements.namedItem('useMatte') as HTMLInputElement;
    useMatte.checked=Boolean(profile.matte);
    if(profile.matte) set('matte',profile.matte);
    set('resolution','custom');
    set('width',String(profile.size.width));set('height',String(profile.size.height));
    set('quality',String(profile.quality*100));set('fit',profile.fit);set('resampling',profile.resampling);
  }
  dialog.showModal();
};
const applyResolution=()=>{
  const mode=$<HTMLSelectElement>('resolution').value;
  if(mode==='custom') return;
  const source=state.resources.find(r=>r.id===$<HTMLSelectElement>('compare-source').value);
  if(mode==='original' && source?.kind!=='image') return;
  const size=mode==='original' && source?.kind==='image'?source.size:state.project.canvas;
  const form=$<HTMLFormElement>('export-form');
  for(const key of ['width','height'] as const) (form.elements.namedItem(key) as HTMLInputElement).value=String(size[key]);
};
$('resolution').onchange=applyResolution;
$('compare-source').onchange=applyResolution;
$('close-export').onclick=()=>dialog.close();
$<HTMLFormElement>('export-form').onsubmit=event=>{
  event.preventDefault();
  const data=new FormData(event.currentTarget as HTMLFormElement);
  dialog.close();
  let resultMessage='';
  void run(async()=>{
    const [mime,encoding]=String(data.get('mime')).split(':') as [ExportOptions['mime'],ExportOptions['encoding']];
    const sourceId=String(data.get('source')??'');
    if(data.get('resolution')==='original' && !sourceId) throw new Error('Select the source image for original dimensions.');
    if (data.has('compare') && !sourceId) throw new Error('Select the source image for comparison.');
    const options:ExportOptions={mime,encoding,quality:Number(data.get('quality'))/100,
      size:{width:Number(data.get('width')),height:Number(data.get('height'))},
      fit:data.get('fit') as ExportOptions['fit'],matte:data.has('useMatte')?String(data.get('matte')):null,
      resampling:data.get('resampling') as ExportOptions['resampling'],colorProfile:'srgb',
      metadata:data.get('metadata') as ExportOptions['metadata'],metadataSourceId:sourceId||undefined};
    const value=await send({type:'export.render',payload:{...options,compareSourceId:data.has('compare')?sourceId:undefined}});
    if (!value.output) throw new Error('The renderer returned no file.');
    const output=value.output;
    const name=String(data.get('filename')).replace(/[^a-zA-Z0-9 _.-]/g,'_');
    download(blob(output),name+'.'+mime.split('/')[1]);
    const inspection=browserQuality.inspect(output.bytes,output.mime,output.width,output.height);
    resultMessage='Downloaded '+inspection.width+' × '+inspection.height+' · '+inspection.bytes.toLocaleString()+' bytes.';
    $('asset-details').textContent=JSON.stringify({exported:inspection,comparison:value.comparison},null,2);
    $('asset-details').hidden=false;
  },()=>resultMessage);
};
const qualityDialog=$<HTMLDialogElement>('quality-dialog');
const qualityForm=$<HTMLFormElement>('quality-form');
const qualityStatus=(value:string)=>{$('quality-status').textContent=value;};
let qualityJob:AbortController|undefined;
let appliedProfile:ExportOptions|undefined;
$('quality-tools').onclick=()=>{
  if(!state||busy) return;
  const field=qualityForm.elements.namedItem('source') as HTMLSelectElement;
  field.replaceChildren(...state.resources.filter(resource=>resource.kind==='image')
    .map((resource,index)=>new Option('Image '+(index+1)+' · '+resource.size.width+' × '+resource.size.height,resource.id)));
  $('quality-results').replaceChildren();
  qualityStatus('Local QA can enable test access. Standard export remains free.');
  qualityDialog.showModal();
};
$('quality-close').onclick=()=>{qualityJob?.abort();qualityDialog.close();};
qualityDialog.oncancel=()=>qualityJob?.abort();
$('quality-cancel').onclick=()=>qualityJob?.abort();
qualityForm.onsubmit=event=>event.preventDefault();
function qualityAction(kind:'compare'|'optimize'|'batch'|'save'|'apply') {
  if(qualityJob||busy) return;
  const data=new FormData(qualityForm);
  const controller=new AbortController();
  qualityJob=controller;
  $<HTMLButtonElement>('quality-cancel').disabled=false;
  $('quality-results').replaceChildren();
  qualityStatus('Working locally…');
  void (async()=>{
    try {
      const snapshot=await app.inspect();
      const base={size:snapshot.project.canvas,resampling:'smooth',colorProfile:'srgb',metadata:'strip',
        matte:null,fit:'contain'} as const;
      const png={...base,mime:'image/png',encoding:'lossless',quality:1} as const;
      const sourceId=String(data.get('source')??'');
      const profile=String(data.get('profile')).trim();
      const inputs:Record<typeof kind,Intent>={
        compare:{type:'image.compare',payload:{sourceId,target:{export:png},fidelity:true}},
        optimize:{type:'export.optimize',payload:{base,objective:'highest-fidelity',fidelity:{metric:'ssim',minimum:.6},
          byteBudget:Number(data.get('target'))*1024,candidates:snapshot.project.masks.length?
            [{mime:'image/png',quality:1,encoding:'lossless'}]:[{mime:'image/png',quality:1,encoding:'lossless'},
              ...(['image/jpeg','image/webp'] as const).flatMap(mime=>[.9,.75,.55,.35].map(quality=>({
                mime,quality,encoding:'lossy' as const
              })))]}},
        batch:{type:'export.batch',payload:{outputs:data.getAll('batch').map(value=>value==='image/png'?png:
          {...base,mime:value==='image/jpeg'?'image/jpeg':'image/webp',quality:.9,encoding:'lossy'})}},
        save:{type:'quality.profile.create',payload:{id:profile,name:profile,profileVersion:1,options:png}},
        apply:{type:'quality.profile.apply',payload:{id:profile}}
      };
      if(kind==='compare'&&!sourceId) throw new Error('Import an image of the same dimensions before comparing.');
      if(kind==='batch'&&(data.getAll('batch').length<2||snapshot.project.masks.length)) {
        throw new Error('Choose at least two formats. Secure redaction permits PNG only.');
      }
      const result=await app.dispatch({...inputs[kind],apiVersion:1,commandId:crypto.randomUUID(),
        expectedRevision:snapshot.revision},controller.signal,progress=>{
        qualityStatus('Rendered '+progress.done+' of '+progress.total+' outputs…');
      });
      if(!result.ok) throw new Error(result.error.message);
      const {comparison,output,outputs,qualityProfile}=result.value;
      if(comparison) {
        qualityStatus('PSNR '+(comparison.identical?'∞':comparison.psnr?.toFixed(2)??'—')+' dB · SSIM '+comparison.ssim?.toFixed(4));
      } else if(output||outputs) {
        qualityStatus('Ready to download.');
        for(const item of outputs??[output!]) {
          $('quality-results').append(button(item.mime.split('/')[1].toUpperCase()+' · '+item.bytes.length.toLocaleString()+' B',
            ()=>download(blob(item),'snipak.'+item.mime.split('/')[1])));
        }
      } else if(qualityProfile&&kind==='apply') {
        appliedProfile=qualityProfile.options;qualityDialog.close();$('export').click();
      } else {
        state=await app.inspect();
        drawControls();
        qualityStatus('Profile saved.');
      }
    } catch(error) {qualityStatus(error instanceof Error?error.message:'Quality tool failed.');}
    finally {qualityJob=undefined;$<HTMLButtonElement>('quality-cancel').disabled=true;}
  })();
}
for(const kind of ['compare','optimize','batch','save','apply'] as const) $('quality-'+kind).onclick=()=>qualityAction(kind);

$('copy-image').onclick=()=>{
  if(!state||busy) return;
  if(state.project.masks.length&&!confirm('Copy the current flattened redacted preview? Review the mask coverage before sharing.')) return;
  if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined') {status('Clipboard images are unavailable. Use Export.');return;}
  void run(async()=>{
    const image=new Promise<Blob>((resolve,reject)=>{
      void send({type:'export.render',payload:{size:state.project.canvas,mime:'image/png',encoding:'lossless',
        quality:1,fit:'contain',matte:null,resampling:'smooth',colorProfile:'srgb',metadata:'strip'}})
        .then(value=>value.output?resolve(blob(value.output)):reject(new Error('No image was rendered.')),reject);
    });
    await navigator.clipboard.write([new ClipboardItem({'image/png':image})]);
  },'Copied the canvas image.');
};
$('capture').onclick=()=>void run(async()=>{
  await importFile(await captureFrame(),'Screen capture');
},'Captured one frame and stopped sharing.');
function pixelTool(tool:'eyedropper'|'fill',point:PixelPoint,region?:Region) {
  void run(async()=>{
    const {width,height}=state.project.canvas;
    const x=Math.floor(point.x),y=Math.floor(point.y);
    if(x<0||y<0||x>=width||y>=height) throw new Error('Choose a pixel inside the canvas.');
    if(width*height>4_000_000) throw new Error('This tool supports canvases up to 4 megapixels.');
    const value=await send({type:'export.render',payload:{size:{width,height},mime:'image/png',encoding:'lossless',
      quality:1,fit:'contain',matte:null,resampling:'smooth',colorProfile:'srgb',metadata:'strip'}});
    if(!value.output) throw new Error('The image preview is unavailable.');
    const pixels=await browserQuality.decode(value.output.bytes,'image/png');
    const color=$<HTMLInputElement>('draw-color');
    if(tool==='eyedropper') {
      color.value='#'+[...pixels.rgba.slice((y*width+x)*4,(y*width+x)*4+3)].map(n=>n.toString(16).padStart(2,'0')).join('');
      return;
    }
    const rgb=[1,3,5].map(offset=>parseInt(color.value.slice(offset,offset+2),16)) as [number,number,number];
    const tolerance=Math.min(255,Math.max(0,$<HTMLInputElement>('fill-tolerance').valueAsNumber||0));
    const mask=region?selectionMask(width,height,region):undefined;
    const filled=await flood(width,height,pixels.rgba,point,rgb,tolerance,mask);
    const bitmap=canvas(width,height),context=bitmap.getContext('2d');
    if(!context) throw new Error('The fill canvas is unavailable.');
    context.putImageData(new ImageData(filled,width,height),0,0);
    const result=await new Promise<Blob|null>(resolve=>bitmap.toBlob(resolve,'image/png'));
    if(!result) throw new Error('Could not encode the fill layer.');
    const data=encode(new Uint8Array(await result.arrayBuffer()));
    const {resourceId}=await send({type:'resource.import',payload:{data,name:'Fill layer'}});
    if(!resourceId) throw new Error('Could not save the fill layer.');
    const id=crypto.randomUUID();
    await send({type:'layer.put',payload:{...shape(),id,kind:'image',asset:resourceId,rect:{x:0,y:0,width,height}}});
    selection={kind:'layer',id};
  },tool==='fill'?'Added a fill layer.':'Picked the canvas color.');
}
const shortcuts=globalThis.chrome?.commands;
if(shortcuts) {
  const button=$<HTMLButtonElement>('shortcut-settings');
  button.hidden=false;
  button.onclick=async()=>{
    const assigned=(await shortcuts.getAll().catch(()=>[])).find(command=>command.name==='capture-screen')?.shortcut;
    $('shortcut-state').textContent=assigned?'Assigned in Chrome: '+assigned:'Unassigned in Chrome. Choose an available shortcut and set its scope to Global where supported.';
    $<HTMLDialogElement>('shortcut-dialog').showModal();
  };
  $('shortcut-remap').onclick=()=>void chrome.tabs.create({url:'chrome://extensions/shortcuts'}).catch(()=>{
    $('shortcut-state').textContent='Open chrome://extensions/shortcuts in the Chrome address bar.';
  });
}
const runtime=globalThis.chrome?.runtime;
runtime?.onMessage?.addListener((message,sender)=>{
  if (sender.id===runtime.id && !sender.tab && message?.type==='snipar.image-menu-result' &&
      typeof message.notice==='string') handleNotice(message.notice);
});
void (async()=>{
  try {
    const catalog=await rootApp.listProjects();
    const requested=new URL(location.href).searchParams.get('project');
    if(requested&&!catalog.projects.some(project=>project.id===requested)) {
      throw new Error('The requested composition is unavailable.');
    }
    await bindProject(requested??catalog.selected.id);
    await refreshProjects();
    editor=canvasEditor(()=>({project:editableProject(),projectId:viewOpen?projectId:null,resources:state.resources,
      selected:selection?.id,pixelTool,context:contextActions,isMask:id=>state.project.masks.some(mask=>mask.id===id),busy:()=>busy,resizeCanvas,notice:status,
      add:layer=>void run(async()=>{await send({type:'layer.put',payload:layer});selection={kind:'layer',id:layer.id};}),
      viewport:next=>{viewport=viewOpen?next:undefined;if(!viewport)$('pasteboard').hidden=true;schedulePaint();},
      select:id=>{selection=id?{kind:state.project.masks.some(mask=>mask.id===id)?'mask':'layer',id}:undefined;drawControls();},
      commit:commitCanvasLayer,draft:drawDraft,
      textFamily:async layer=>layer.preset?loadPreset(layer.preset,layer.weight??400,Boolean(layer.italic)):
        layer.font?'snipar-'+layer.font+', sans-serif':'sans-serif',
      saveText:()=>{void saveProject().then(ok=>{if(ok){editor?.finishText(true);$('drop').focus({preventScroll:true});}});},
      settleText:settleCanvasText}));
    drawControls();
    await preview();
    status('Workspace ready. Drop, paste or import an image.');
    mountWorkspaceTools(()=>app,async()=>{state=await app.inspect();drawControls();});
    if (location.hash.startsWith('#image-')) {
      handleNotice(location.hash.slice(7));
      history.replaceState(null,'',location.pathname+location.search);
    } else showNotice();
  } catch(error) {
    console.error('SNAPIK workspace startup failed',error);
    status('Local workspace could not be opened. Check browser storage, refresh, and verify you loaded dist/unpacked or dist/unpacked-dev.');
  }
})();
