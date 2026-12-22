import {flood,selectionMask,type PixelPoint,type Region} from './pixel-tools.js';
import {readFontsZip} from './font-zip.js';
import {presetFamilies} from './preset-catalog.js';
import {Application, workspaceDestinations} from './application.js';
import {browserMedia, browserQuality, canvas, paint, encode, decode, loadPreset} from './browser-media.js';
import {maxBytes, maxProjectBytes, type Command, type ExportOptions, type Layer, type Output, type Resource} from './contracts.js';
import {ingest,workspaceSlots} from './intake.js';
import {enclosing,layerBounds} from './editor-geometry.js';
import {canvasEditor} from './canvas-editor.js';
import {captureFrame} from './capture.js';
import {IndexedStore} from './indexed-store.js';
import {mountWorkspaceTools,workspacePolicy} from './workspace-profile.js';

const slots = workspaceSlots;
const app = new Application(new IndexedStore(),browserMedia,workspaceDestinations(slots),workspacePolicy,browserQuality);
type Snapshot = Awaited<ReturnType<typeof app.inspect>>;
type Intent = Command extends infer C ? C extends Command ? Pick<C,'type'|'payload'> : never : never;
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
  if(!layer) $('draft-preview').hidden=true;
  schedulePaint();
}
function schedulePaint() {
  redraw=true;
  if(painting) return;
  painting=true;
  requestAnimationFrame(async()=>{
    redraw=false;
    const next=draftLayer,view=viewport,snapshot=state;
    const visible=$<HTMLCanvasElement>(view?'pasteboard':'draft-preview');
    try {
      if ((!next&&!view)||!snapshot) return;
      if (sourceCache?.revision!==snapshot.revision) {
        sourceCache={revision:snapshot.revision,resources:app.backup().then(archive=>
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
      if(viewport===view&&state===snapshot&&draftLayer===next) {
        visible.width=temp.width;
        visible.height=temp.height;
        visible.getContext('2d')?.drawImage(temp,0,0);
        visible.hidden=false;
      }
    } catch {
      visible.hidden=true;
      sourceCache=undefined;
    } finally {
      painting=false;
      if(redraw) schedulePaint();
    }
  });
}

function resizeCanvas(bounds:Layer['rect'],background?:string|null) {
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
  sent:'Image sent to Snipak. Find the original in Local images and in the first available inbox slot.',
  unavailable:'Snipak could not read the original image from this page. Download it yourself, then import the file.',
  unsupported:'Snipak could not identify a supported PNG, JPEG or WebP image. Try a supported file.',
  'save-failed':'Snipak could not complete image intake. Check Local images before retrying or import a saved file.'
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

async function send(intent:Intent) {
  const result = await app.dispatch({...intent,apiVersion:1,commandId:crypto.randomUUID(),expectedRevision:state.revision});
  if (!result.ok) throw new Error(result.error.message);
  state = await app.inspect();
  return result.value;
}
async function run(task:()=>Promise<void>, message:string|(()=>string)='Saved locally.') {
  if (busy || !state) return;
  busy = true;
  status('Working…');
  try {
    await task();
    projectList=await app.listProjects();
    drawControls();
    await preview();
    status(typeof message==='function'?message():message);
  } catch (error) {
    status(error instanceof Error ? error.message : 'The operation could not be completed.');
  } finally {busy=false;showNotice();}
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
  const {width,height} = state.project.canvas;
  const scale = Math.min(1,1250/Math.max(width,height));
  const result = await app.dispatch({apiVersion:1,commandId:crypto.randomUUID(),expectedRevision:state.revision,
    type:'export.render',payload:{size:{width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))},
      mime:'image/png',quality:1,fit:'contain',matte:null}});
  if (!result.ok || !result.value.output) throw new Error(result.ok ? 'No preview was produced.' : result.error.message);
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(blob(result.value.output));
  $<HTMLImageElement>('preview').src=previewUrl;
}
function showSelection(kind:'layer'|'mask',id:string) {
  selection={kind,id};
  drawControls();
}
const shape = () => ({id:crypto.randomUUID(),rotation:0,flipX:false,flipY:false,visible:true,locked:false,opacity:1});
async function addImage(asset:Resource) {
  if (asset.kind !== 'image') return;
  const id=crypto.randomUUID();
  await send({type:'layer.placeImage',payload:{resourceId:asset.id,id}});
  selection={kind:'layer',id};
}
async function place(asset:Resource,slot:string,replace=false) {
  await send({type:'resource.deliver',payload:{resourceId:asset.id,destination:asset.kind==='font'?'font-library':'workspace-inbox',
    placement:asset.kind==='font'?'library':slot,focus:'background',replace}});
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
  const {layerId} = await ingest(encode(bytes),name,async()=>state,send);
  if (layerId) selection={kind:'layer',id:layerId};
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
  for (const [key,text] of choices) select.add(new Option(text,key));
  select.value=value;
  label.append(select);
  form.append(label);
}
function editableProject() {
  return {...state.project,layers:[...state.project.layers,...state.project.masks.map(maskLayer)]};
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
      item('Delete',()=>void run(async()=>{await send({type:'layer.remove',payload:{id:layer.id}});selection=undefined;}));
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
  if (!item) {propertiesPanel.textContent='Select a layer or redaction.';return;}
  const form=document.createElement('form');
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
      textarea.oninput=()=>drawDraft({...layer,text:textarea.value});
      textarea.onblur=()=>{editor?.textFocus();drawDraft();};
      label.append(textarea);
      form.append(label);
      labelInput(form,'Color',layer.color);
      labelInput(form,'Font size',layer.fontSize,{min:1,max:512});
      selectInput(form,'Alignment',[['left','Left'],['center','Center'],['right','Right']],layer.align);
      const fonts=state.resources.filter((r):r is Extract<Resource,{kind:'font'}>=>
        r.kind==='font'&&(state.fonts.includes(r.id)||state.project.layers.some(item=>item.kind==='text'&&item.font===r.id)));
      labelInput(form,'Weight',layer.weight??400,{min:100,max:900,step:100});
      labelInput(form,'Italic',Boolean(layer.italic));
      labelInput(form,'Letter spacing',layer.spacing??0,{min:-10,max:100});
      labelInput(form,'Line height',layer.lineHeight??1.2,{min:.6,max:4,step:.1});
      labelInput(form,'Outline',Boolean(layer.outline));
      labelInput(form,'Outline color',layer.outline??'#ffffff').type='color';
      labelInput(form,'Shadow',Boolean(layer.shadow));
      labelInput(form,'Shadow color',layer.shadow??'#000000').type='color';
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
      font.onchange=()=>{chosen=font.value;void showPreview();};
      refresh();
      fontLabel.append(font);
      form.append(settings,search,category,fontLabel,sample);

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
  form.onsubmit=event=>{
    event.preventDefault();
    const values=new FormData(form);
    const n=(name:string)=>Number(values.get(name));
    void run(async()=>{
      const rect={x:n('X'),y:n('Y'),width:n('Width'),height:n('Height')};
      const color=String(values.get('Color'));
      if (mask) {
        if(JSON.stringify(rect)!==JSON.stringify(mask.rect)&&!confirm('Change the secure redaction coverage?')) return;
        await send({type:'redaction.put',payload:{...mask,rect,color}});
      }
      else if (layer) {
        const next:Layer={...layer,rect,locked:values.has('Locked'),visible:values.has('Visible'),
          rotation:n('Rotation'),opacity:n('Opacity'),flipX:values.has('Flip horizontally'),flipY:values.has('Flip vertically')};
        const adjustments={brightness:n('brightness'),contrast:n('contrast'),saturation:n('saturation'),
          blur:n('blur'),preset:values.get('Preset') as NonNullable<Layer['adjustments']>['preset']};
        const blend=values.get('Blend') as Layer['blend'];
        if(blend!== 'source-over'||layer.blend) next.blend=blend;
        if(layer.adjustments||adjustments.brightness!==1||adjustments.contrast!==1||adjustments.saturation!==1||
          adjustments.blur!==0||adjustments.preset!=='original') next.adjustments=adjustments;
        if(next.kind==='drawing') Object.assign(next,{color,thickness:n('Stroke width'),filled:values.has('Filled')});
        if (next.kind==='text') Object.assign(next,{text:String(values.get('Text')),color,fontSize:n('Font size'),
          align:values.get('Alignment'),
          preset:String(values.get('Font')).startsWith('preset:')?String(values.get('Font')).slice(7):undefined,
          font:values.get('Font')&&!String(values.get('Font')).startsWith('preset:')?values.get('Font'):undefined,
          weight:n('Weight')===400&&!next.weight?undefined:n('Weight'),italic:values.has('Italic')||undefined,
          spacing:n('Letter spacing')||undefined,lineHeight:n('Line height')===1.2&&!next.lineHeight?undefined:n('Line height'),
          outline:values.has('Outline')?String(values.get('Outline color')):undefined,
          shadow:values.has('Shadow')?String(values.get('Shadow color')):undefined});
        if (next.kind==='image' && values.has('Source crop X')) {
          const crop={x:n('Source crop X'),y:n('Source crop Y'),width:n('Source crop width'),height:n('Source crop height')};
          const asset=state.resources.find(resource=>resource.id===next.asset);
          if (asset?.kind==='image' && (crop.x || crop.y || crop.width!==asset.size.width ||
            crop.height!==asset.size.height || next.crop)) next.crop=crop;
        }
        await send({type:'layer.put',payload:next});
      }
    });
  };
  const actions=document.createElement('div');
  actions.className='actions';
  if (layer) {
    for(const [name,degrees] of [['Rotate 90° left',-90],['Rotate 90° right',90],['Rotate 180°',180]] as const) {
      const control=button(name,()=>void run(async()=>{
        await send({type:'layer.put',payload:{...layer,rotation:((layer.rotation+degrees+540)%360)-180}});
      }));
      control.disabled=layer.locked;
      actions.append(control);
    }
    if(layer.adjustments&&!layer.locked) actions.append(button('Reset adjustments',()=>void run(async()=>{
      await send({type:'layer.put',payload:{...layer,adjustments:undefined}});
    })));
    for (const [title,direction] of [['Raise',1],['Lower',-1]] as const) {
      actions.append(button(title,()=>void run(async()=>{await send({type:'layer.move',payload:{id:layer.id,direction}});})));
    }
    actions.append(button('Duplicate',()=>void run(async()=>{
      const id=crypto.randomUUID();
      await send({type:'layer.put',payload:{...layer,id,locked:false}});
      selection={kind:'layer',id};
    })));
  }
  actions.append(button('Remove',()=>{
    if (mask && !confirm('Remove this redaction? Future exports may reveal the underlying pixels.')) return;
    void run(async()=>{
      await send(mask ? {type:'redaction.remove',payload:{id:mask.id}} : {type:'layer.remove',payload:{id:item.id}});
      selection=undefined;
    });
  }));
  propertiesPanel.replaceChildren(form,actions);
}
function drawControls() {
  const {project}=state;
  const picker=$<HTMLSelectElement>('project-picker');
  if(projectList) {
    picker.replaceChildren(...projectList.projects.map(item=>new Option(item.title,item.id)));
    picker.value=projectList.selected.id;
    document.title='Snipak · '+projectList.selected.title;
  }
  $('empty-workspace').hidden=Boolean(project.layers.length||project.masks.length);
  $('descr').textContent=project.canvas.width+' × '+project.canvas.height+' px · Revision '+state.revision;
  $<HTMLButtonElement>('undo').disabled=!state.undo;
  $<HTMLButtonElement>('redo').disabled=!state.redo;
  const form=$<HTMLFormElement>('canvas-form');
  (form.elements.namedItem('width') as HTMLInputElement).value=String(project.canvas.width);
  (form.elements.namedItem('height') as HTMLInputElement).value=String(project.canvas.height);
  (form.elements.namedItem('background') as HTMLInputElement).value=project.background??'#ffffff';
  (form.elements.namedItem('transparent') as HTMLInputElement).checked=project.background===null;
  $('slots').replaceChildren(...slots.map((slot,index)=>{
    const row=document.createElement('p');
    const image=state.resources.find(r=>r.id===state.inbox[slot]);
    row.textContent='Slot '+(index+1)+' · '+(image?'Ready':'Empty')+' ';
    if (image) {
      row.append(button('Add layer',()=>void run(()=>addImage(image))),button('Clear',()=>void run(async()=>{
        await send({type:'inbox.clear',payload:{slot}});
      })));
    }
    return row;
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
    for (const [slotIndex,slot] of slots.entries()) {
      row.append(button('Send to '+(slotIndex+1),()=>{
        const replace=Boolean(state.inbox[slot] && state.inbox[slot]!==asset.id);
        if (!replace || confirm('Replace the image in slot '+(slotIndex+1)+'?')) void run(()=>place(asset,slot,replace));
      }));
    }
    return row;
  }));
  $('fonts').replaceChildren(...state.resources.flatMap(r=>{
    if (r.kind!=='font'||!state.fonts.includes(r.id)) return [];
    const row=document.createElement('p');row.textContent=r.name+' ';
    row.append(button('Remove from library',()=>void run(async()=>{await send({type:'font.remove',payload:{id:r.id}});})));
    return [row];
  }));
  $('layers').replaceChildren(...[...project.layers].reverse().map(l=>{
    const name=l.kind==='text'?l.text.trim().slice(0,35)||'Text':l.kind==='drawing'?l.tool[0].toUpperCase()+l.tool.slice(1):'Image';
    const entry=button(name+(l.locked?' · Locked':'')+(l.visible?'':' · Hidden'),()=>showSelection('layer',l.id));
    entry.setAttribute('aria-pressed',String(selection?.id===l.id));
    entry.draggable=!l.locked;
    entry.ondragstart=event=>{
      draggingLayer=l.id;
      event.dataTransfer?.setData('application/x-snipak-layer',l.id);
      if(event.dataTransfer) event.dataTransfer.effectAllowed='move';
    };
    entry.ondragend=()=>{draggingLayer=undefined;};
    entry.ondragover=event=>{if(draggingLayer&&draggingLayer!==l.id)event.preventDefault();};
    entry.ondrop=event=>{
      if(!draggingLayer||draggingLayer===l.id) return;
      event.preventDefault();
      const id=draggingLayer;draggingLayer=undefined;
      void run(async()=>{await send({type:'layer.placeBefore',payload:{id,before:l.id}});});
    };
    return entry;
  }));
  $('masks').replaceChildren(...project.masks.map((m,i)=>{
    const entry=button('Block '+(i+1),()=>showSelection('mask',m.id));
    entry.setAttribute('aria-pressed',String(selection?.id===m.id));
    return entry;
  }));
  properties();
  editor?.layout();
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
$<HTMLSelectElement>('project-picker').onchange=event=>{
  const id=(event.currentTarget as HTMLSelectElement).value;
  void run(async()=>{await send({type:'project.open',payload:{id}});selection=undefined;editor?.reset();});
};
$<HTMLFormElement>('project-form').onsubmit=event=>{
  event.preventDefault();
  const title=String(new FormData(event.currentTarget as HTMLFormElement).get('title')??'').trim();
  if(!title) return;
  projectDialog.close();
  void run(async()=>{
    await send(renameProject?{type:'project.rename',payload:{title}}:{type:'project.create',payload:{id:crypto.randomUUID(),title}});
    if(!renameProject){selection=undefined;editor?.reset();}
  });
};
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
  if ((event.target as Element|null)?.closest('input,textarea,[contenteditable]')) return;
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
document.addEventListener('keydown',event=>{
  if (!(event.ctrlKey||event.metaKey)||event.altKey||event.key.toLowerCase()!=='z'||
      (event.target as Element|null)?.closest('input,textarea,[contenteditable]')||
      document.querySelector('dialog[open]')) return;
  event.preventDefault();
  void run(async()=>{await send({type:event.shiftKey?'history.redo':'history.undo',payload:{}});});
});
$('drop').ondragover=event=>event.preventDefault();
$('drop').ondrop=event=>{event.preventDefault();importFiles(Array.from(event.dataTransfer?.files??[]));};
$('text').onclick=()=>void run(async()=>{
  const layer={...shape(),kind:'text' as const,text:'Text',rect:{x:20,y:20,width:300,height:85},
    fontSize:32,align:'left' as const,color:'#151925'};
  await send({type:'layer.put',payload:layer});
  selection={kind:'layer',id:layer.id};
});
$('mask').onclick=()=>void run(async()=>{
  const {width,height}=state.project.canvas;
  const mask={id:crypto.randomUUID(),rect:{x:width/4,y:height/4,width:width/2,height:height/4},color:'#000000'};
  await send({type:'redaction.put',payload:mask});
  selection={kind:'mask',id:mask.id};
},'Position the block over the sensitive pixels.');
$('undo').onclick=()=>void run(async()=>{await send({type:'history.undo',payload:{}});});
$('redo').onclick=()=>void run(async()=>{await send({type:'history.redo',payload:{}});});
$('refresh').onclick=()=>void run(async()=>{state=await app.inspect();},'Workspace refreshed.');
$<HTMLFormElement>('canvas-form').onsubmit=event=>{
  event.preventDefault();
  if(!state||busy) return;
  const values=new FormData(event.currentTarget as HTMLFormElement);
  const width=Number(values.get('width')),height=Number(values.get('height'));
  const anchor=values.get('anchor');
  const factor=anchor==='center'?.5:anchor==='bottom-right'?1:0;
  resizeCanvas({width,height,x:Math.round((state.project.canvas.width-width)*factor),
    y:Math.round((state.project.canvas.height-height)*factor)},
    values.has('transparent')?null:String(values.get('background')));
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
    await send({type:'backup.restore',payload:JSON.parse(await file.text())});
    selection=undefined;
  },'Backup restored.');
};
const dialog=$<HTMLDialogElement>('export-dialog');
$('export').onclick=()=>{
  if (!state || busy) return;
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
    state=await app.inspect();
    projectList=await app.listProjects();
    editor=canvasEditor(()=>({project:editableProject(),resources:state.resources,
      selected:selection?.id,pixelTool,context:contextActions,isMask:id=>state.project.masks.some(mask=>mask.id===id),busy:()=>busy,resizeCanvas,notice:status,
      add:layer=>void run(async()=>{await send({type:'layer.put',payload:layer});selection={kind:'layer',id:layer.id};}),
      viewport:next=>{viewport=next;$('pasteboard').hidden=!next;schedulePaint();},
      select:id=>{selection=id?{kind:state.project.masks.some(mask=>mask.id===id)?'mask':'layer',id}:undefined;drawControls();},
      commit:(layer,previous)=>void run(async()=>{
        const mask=state.project.masks.find(mask=>mask.id===previous.id);
        if(mask) {
          if(JSON.stringify(mask.rect)!==JSON.stringify(previous.rect)) throw new Error('The redaction changed. Try again.');
          if(confirm('Change the secure redaction coverage?')) await send({type:'redaction.put',payload:{...mask,rect:layer.rect}});
          return;
        }
        if (state.project.layers.find(item=>item.id===previous.id)!==previous) {
          throw new Error('The selected layer changed. Try the action again.');
        }
        await send({type:'layer.put',payload:layer});
      }),draft:drawDraft}));
    drawControls();
    await preview();
    status('Workspace ready. Drop, paste or import an image.');
    mountWorkspaceTools(app,async()=>{state=await app.inspect();drawControls();});
    if (location.hash.startsWith('#image-')) {
      handleNotice(location.hash.slice(7));
      history.replaceState(null,'',location.pathname+location.search);
    } else showNotice();
  } catch(error) {
    console.error('Snipak workspace startup failed',error);
    status('Local workspace could not be opened. Check browser storage, refresh, and verify you loaded dist/unpacked or dist/unpacked-dev.');
  }
})();
