import {Application, workspaceDestinations} from './application.js';
import {browserMedia, browserQuality, canvas, paint, encode, decode} from './browser-media.js';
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
let selection:{kind:'layer'|'mask'; id:string}|undefined;
let previewUrl:string|undefined;
let busy = false;
let editor:ReturnType<typeof canvasEditor>|undefined;
let pendingNotice:string|undefined;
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
      const project=next?{...snapshot.project,layers:snapshot.project.layers.map(item=>item.id===next.id?next:item)}:snapshot.project;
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
  const {width,height} = state.project.canvas;
  const fit = Math.min(width/asset.size.width,height/asset.size.height,1);
  const next = {...shape(), kind:'image' as const,asset:asset.id,rect:{x:0,y:0,
    width:asset.size.width*fit,height:asset.size.height*fit}};
  await send({type:'layer.put',payload:next});
  selection={kind:'layer',id:next.id};
}
async function place(asset:Resource,slot:string,replace=false) {
  await send({type:'resource.deliver',payload:{resourceId:asset.id,destination:asset.kind==='font'?'font-library':'workspace-inbox',
    placement:asset.kind==='font'?'library':slot,focus:'background',replace}});
}
async function importFile(file:Blob,name:string) {
  if (file.size > maxBytes) throw new Error('Choose a file under 24 MiB.');
  const {layerId} = await ingest(encode(new Uint8Array(await file.arrayBuffer())),name,async()=>state,send);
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
function properties() {
  const editor=$('properties');
  const layer=selection?.kind==='layer'?state.project.layers.find(l=>l.id===selection?.id):undefined;
  const mask=selection?.kind==='mask'?state.project.masks.find(m=>m.id===selection?.id):undefined;
  const item=layer??mask;
  if (!item) {editor.textContent='Select a layer or redaction.';return;}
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
      label.append(textarea);
      form.append(label);
      labelInput(form,'Color',layer.color);
      labelInput(form,'Font size',layer.fontSize,{min:1,max:512});
      selectInput(form,'Alignment',[['left','Left'],['center','Center'],['right','Right']],layer.align);
      const fonts=state.resources.filter((r):r is Extract<Resource,{kind:'font'}>=>r.kind==='font'&&state.fonts.includes(r.id));
      selectInput(form,'Font',[['','System sans-serif'],...fonts.map(f=>[f.id,f.name] as [string,string])],layer.font??'');
    } else {
      const asset=state.resources.find(r=>r.id===layer.asset);
      if (asset?.kind==='image') {
        const crop=layer.crop??{x:0,y:0,...asset.size};
        labelInput(form,'Source crop X',crop.x,{min:0});labelInput(form,'Source crop Y',crop.y,{min:0});
        labelInput(form,'Source crop width',crop.width,{min:0.01});labelInput(form,'Source crop height',crop.height,{min:0.01});
      }
    }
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
      if (mask) await send({type:'redaction.put',payload:{...mask,rect,color}});
      else if (layer) {
        const next:Layer={...layer,rect,locked:values.has('Locked'),visible:values.has('Visible'),
          rotation:n('Rotation'),opacity:n('Opacity'),flipX:values.has('Flip horizontally'),flipY:values.has('Flip vertically')};
        if (next.kind==='text') Object.assign(next,{text:String(values.get('Text')),color,fontSize:n('Font size'),
          align:values.get('Alignment'),font:values.get('Font')||undefined});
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
  editor.replaceChildren(form,actions);
}
function drawControls() {
  const {project}=state;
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
    const row=document.createElement('p');row.textContent=r.name;return [row];
  }));
  $('layers').replaceChildren(...[...project.layers].reverse().map(l=>{
    const name=l.kind==='text'?l.text.trim().slice(0,35)||'Text':'Image';
    const entry=button(name+(l.locked?' · Locked':'')+(l.visible?'':' · Hidden'),()=>showSelection('layer',l.id));
    entry.setAttribute('aria-pressed',String(selection?.id===l.id));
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
function importFiles(files:File[]) {
  if (files.length) void run(async()=>{for (const file of files) await importFile(file,file.name);},'Files imported.');
}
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
$('capture').onclick=()=>void run(async()=>{
  await importFile(await captureFrame(),'Screen capture');
},'Captured one frame and stopped sharing.');
const runtime=globalThis.chrome?.runtime;
runtime?.onMessage?.addListener((message,sender)=>{
  if (sender.id===runtime.id && !sender.tab && message?.type==='snipar.image-menu-result' &&
      typeof message.notice==='string') handleNotice(message.notice);
});
void (async()=>{
  try {
    state=await app.inspect();
    editor=canvasEditor(()=>({project:state.project,resources:state.resources,
      selected:selection?.kind==='layer'?selection.id:undefined,busy:()=>busy,resizeCanvas,
      viewport:next=>{viewport=next;$('pasteboard').hidden=!next;schedulePaint();},
      select:id=>{selection=id?{kind:'layer',id}:undefined;drawControls();},
      commit:(layer,previous)=>void run(async()=>{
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
