import {regionBounds,type Region} from './pixel-tools.js';
import {drawing,erase,type Drawing} from './drawing.js';
import {clamp,center,contains,crop,canvasResize,enclosing,layerBounds,move,resize,turn,type Point,type Edge,type Size} from './editor-geometry.js';
import type {Layer,Project,Resource} from './contracts.js';

type Bounds=Layer['rect'];
type View = {
  project:Project; resources:Resource[]; selected:string|undefined;
  viewport(view:{x:number;y:number;scale:number;width:number;height:number}|undefined):void;
  resizeCanvas(bounds:Bounds):void;
  add(layer:Drawing):void;
  notice(message:string):void;
  context(layer:Layer,screen:Point):void;
  isMask(id:string):boolean;
  pixelTool(tool:'eyedropper'|'fill',p:Point,region?:Region):void;
  select(id?:string):void; commit(layer:Layer,previous:Layer):Promise<boolean>; draft(layer?:Layer):void; busy():boolean;
};

const svg=(tag:string,attributes:Record<string,string|number>)=>{
  const element=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value] of Object.entries(attributes)) element.setAttribute(key,String(value));
  return element;
};
const edges:Edge[]=[{x:-1,y:-1},{x:1,y:-1},{x:-1,y:1},{x:1,y:1}];
const cropEdges:Edge[]=[{x:-1,y:0},{x:1,y:0},{x:0,y:-1},{x:0,y:1}];

export function canvasEditor(get:()=>View) {
  const stage=document.querySelector<HTMLElement>('#drop')!;
  const board=document.querySelector<HTMLElement>('#artboard')!;
  const overlay=document.querySelector<SVGSVGElement>('#selection-overlay')!;
  const scaleLabel=document.querySelector<HTMLOutputElement>('#zoom-level')!;
  const cropButton=document.querySelector<HTMLButtonElement>('#crop-mode')!;
  const documentButton=document.querySelector<HTMLButtonElement>('#canvas-mode')!;
  const outside=document.querySelector<HTMLInputElement>('#show-outside')!;
  const live=document.querySelector<HTMLOutputElement>('#canvas-size-live')!;
  const aspect=document.querySelector<HTMLInputElement>('#canvas-aspect')!;
  let canvasMode=false;
  let region:Region|undefined;
  const selectionCrop=document.querySelector<HTMLButtonElement>('#selection-crop')!;
  selectionCrop.onclick=()=>{
    if(!region||action) return;
    const bounds=regionBounds(region);
    if(bounds.width<1||bounds.height<1) return;
    region=undefined;outline();
    get().resizeCanvas(bounds);
  };
  const tool=document.querySelector<HTMLSelectElement>('#editor-tool')!;
  const color=document.querySelector<HTMLInputElement>('#draw-color')!;
  const widthInput=document.querySelector<HTMLInputElement>('#draw-width')!;
  const filled=document.querySelector<HTMLInputElement>('#draw-fill')!;
  type Stroke={id:number;mode:'draw';screen:Point;strokeId:string;points:Point[];tool:Drawing['tool']|'eraser';
    color:string;width:number;filled:boolean;source?:Drawing;draft?:Drawing};
  function strokeDraft(stroke:Stroke) {
    if(stroke.tool==='eraser'&&stroke.source) return erase(stroke.source,stroke.points,stroke.width);
    if(stroke.tool!=='eraser') return drawing(stroke.strokeId,stroke.tool,stroke.color,stroke.width,stroke.filled,stroke.points);
  }
  const panButton=document.querySelector<HTMLButtonElement>('#pan-mode')!;
  const dialog=document.querySelector<HTMLDialogElement>('#direct-text')!;
  const text=dialog.querySelector('textarea')!;
  let sideFocus:string|undefined;
  let editing:Extract<Layer,{kind:'text'}>|undefined;
  let viewZoom=1,offset={x:0,y:0},scale=1;
  let cropId:string|undefined,panMode=false,space=false;
  let lastTextTap:{id:string;time:number;point:Point}|undefined;
  type Edit={id:number;start:Point;screen:Point;layer:Layer;mode:'move'|'resize'|'turn'|'crop';edge?:Edge;size?:Size;draft?:Layer};
  let action:Edit|Stroke|{id:number;mode:'selection';screen:Point;previous?:Region}|{id:number;mode:'canvas';screen:Point;edge:Edge;size:Size;draft?:Bounds}|{id:number;mode:'pan';screen:Point;offset:Point}|undefined;
  const pick=(point:Point)=>{
    const {canvas,layers}=get().project;
    if(!outside.checked&&(point.x<0||point.y<0||point.x>canvas.width||point.y>canvas.height)) return;
    return [...layers].reverse().find(layer=>layer.visible&&contains(layer,point));
  };
  const selected=()=>get().project.layers.find(layer=>layer.id===get().selected);
  const at=(x:number,y:number)=>{
    const origin=board.getBoundingClientRect();
    return {x:(x-origin.left)/scale,y:(y-origin.top)/scale};
  };
  const localScreen=(x:number,y:number)=>{
    const origin=stage.getBoundingClientRect();
    return {x:x-origin.left-stage.clientLeft,y:y-origin.top-stage.clientTop};
  };

  function layout() {
    const {width,height}=get().project.canvas;
    scale=Math.max(.00001,Math.min(Math.max(1,stage.clientWidth-84)/width,Math.max(1,stage.clientHeight-84)/height)*viewZoom);
    const w=width*scale,h=height*scale;
    Object.assign(board.style,{width:w+'px',height:h+'px',left:((stage.clientWidth-w)/2+offset.x)+'px',
      top:((stage.clientHeight-h)/2+offset.y)+'px'});
    overlay.setAttribute('viewBox',`0 0 ${width} ${height}`);
    scaleLabel.value=Math.round(viewZoom*100)+'%';
    stage.classList.toggle('show-exterior',outside.checked);
    get().viewport(outside.checked?{x:(stage.clientWidth-w)/2+offset.x,y:(stage.clientHeight-h)/2+offset.y,
      scale,width:stage.clientWidth,height:stage.clientHeight}:undefined);
    outline();
  }
  function outline() {
    const layer=action&&'layer' in action?action.draft??action.layer:selected();
    if (cropId && (layer?.id!==cropId || layer.locked || !layer.visible)) cropId=undefined;
    cropButton.disabled=layer?.kind!=='image'||layer.locked||!layer.visible;
    cropButton.setAttribute('aria-pressed',String(Boolean(cropId)));
    overlay.replaceChildren();
    selectionCrop.disabled=!region || regionBounds(region).width<1 || regionBounds(region).height<1;
    if(region?.points.length) {
      const bounds=regionBounds(region);
      const style={class:'marquee','vector-effect':'non-scaling-stroke'};
      if(region.kind==='lasso') overlay.append(svg('polygon',{...style,points:region.points.map(p=>p.x+','+p.y).join(' ')}));
      else if(region.kind==='ellipse') overlay.append(svg('ellipse',{...style,cx:bounds.x+bounds.width/2,
        cy:bounds.y+bounds.height/2,rx:bounds.width/2,ry:bounds.height/2}));
      else overlay.append(svg('rect',{...bounds,...style}));
    }
    documentButton.setAttribute('aria-pressed',String(canvasMode));
    live.value='';
    if(canvasMode) {
      const bounds=action?.mode==='canvas'&&action.draft?action.draft:{x:0,y:0,...get().project.canvas};
      const {x,y,width,height}=bounds;
      live.value=width+' × '+height+' px';
      overlay.append(svg('rect',{x,y,width,height,class:'editor-canvas-bounds','vector-effect':'non-scaling-stroke'}));
      for(const edge of [...edges,...cropEdges]) {
        const handle=svg('circle',{cx:x+width*(edge.x+1)/2,cy:y+height*(edge.y+1)/2,
          r:7/scale,class:'editor-handle editor-canvas-handle'});
        handle.dataset.editorHandle='canvas';handle.dataset.x=String(edge.x);handle.dataset.y=String(edge.y);
        overlay.append(handle);
      }
      return;
    }
    if(!layer?.visible) return;
    const {width,height}=layer.rect;
    const c=center(layer.rect);
    const group=svg('g',{transform:`translate(${c.x} ${c.y}) rotate(${layer.rotation})`});
    group.append(svg('rect',{x:-width/2,y:-height/2,width,height,class:cropId?'editor-crop':(editing?.id===layer.id||sideFocus===layer.id)?'editor-bounds editor-text-active':'editor-bounds',
      'vector-effect':'non-scaling-stroke'}));
    if (!layer.locked) {
      for (const edge of cropId?cropEdges:edges) {
        const h=svg('circle',{cx:width*edge.x/2,cy:height*edge.y/2,r:6/scale,class:'editor-handle'});
        h.dataset.editorHandle=cropId?'crop':'resize';
        h.dataset.x=String(edge.x);h.dataset.y=String(edge.y);
        group.append(h);
      }
      if (!cropId&&!get().isMask(layer.id)) {
        group.append(svg('line',{x1:0,y1:-height/2,x2:0,y2:-height/2-24/scale,class:'editor-bounds',
          'vector-effect':'non-scaling-stroke'}));
        const handle=svg('circle',{cx:0,cy:-height/2-24/scale,r:6/scale,class:'editor-handle'});
        handle.dataset.editorHandle='turn';
        group.append(handle);
      }
    }
    overlay.append(group);
  }
  function zoom(next:number,point={x:stage.clientWidth/2,y:stage.clientHeight/2}) {
    if (action) return;
    const value=clamp(next,.25,8);
    const ratio=value/viewZoom;
    const cx=stage.clientWidth/2,cy=stage.clientHeight/2;
    offset={x:point.x-cx-(point.x-cx-offset.x)*ratio,y:point.y-cy-(point.y-cy-offset.y)*ratio};
    viewZoom=value;
    layout();
  }
  function startText(layer:Layer|undefined) {
    if (layer?.kind!=='text'||layer.locked||!layer.visible||get().busy()||dialog.open) return;
    editing=layer;
    text.value=layer.text;
    const position=board.getBoundingClientRect(),area=stage.getBoundingClientRect();
    const x=clamp(position.left+layer.rect.x*scale,area.left+8,Math.max(area.left+8,area.right-270));
    const y=clamp(position.top+layer.rect.y*scale,area.top+8,Math.max(area.top+8,area.bottom-200));
    Object.assign(dialog.style,{position:'fixed',inset:'auto',left:x+'px',top:y+'px',margin:'0',width:'min(265px, 85vw)'});
    dialog.show();
    text.focus();
    text.select();
    outline();
  }
  dialog.querySelector('form')!.onsubmit=async event=>{
    event.preventDefault();
    const layer=editing;
    const value=text.value;
    if (!layer||value===layer.text||await get().commit({...layer,text:value},layer)) dialog.close();
  };
  function cancelText() {
    const panel=document.querySelector<HTMLTextAreaElement>('#properties textarea[name=Text]');
    if(editing&&panel) panel.value=editing.text;
    dialog.close();
  }
  dialog.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick=cancelText;
  dialog.onclose=()=>{editing=undefined;get().draft();outline();stage.focus();};
  text.oninput=()=>{
    if(!editing) return;
    get().draft({...editing,text:text.value});
    const panel=document.querySelector<HTMLTextAreaElement>('#properties textarea[name=Text]');
    if(panel) panel.value=text.value;
  };
  text.onkeydown=event=>{
    if(event.isComposing) return;
    if(event.key==='Escape'){event.preventDefault();cancelText();return;}
    if (event.key==='Enter' && (event.ctrlKey||event.metaKey)) {
      event.preventDefault();
      dialog.querySelector('form')!.requestSubmit();
    }
  };
  stage.addEventListener('pointerdown',event=>{
    if (dialog.open||action || get().busy() || (event.button!==0&&event.button!==1)) return;
    const screen={x:event.clientX,y:event.clientY};
    stage.focus({preventScroll:true});
    if (space||panMode||event.button===1) action={id:event.pointerId,screen,mode:'pan',offset};
    else if(canvasMode) {
      const data=(event.target as SVGElement).dataset;
      if(data.editorHandle!=='canvas') return;
      action={mode:'canvas',id:event.pointerId,screen,edge:{x:Number(data.x),y:Number(data.y)} as Edge,size:get().project.canvas};
    } else if(tool.value.endsWith('-select')) {
      const point=at(screen.x,screen.y);
      action={id:event.pointerId,mode:'selection',screen,previous:region};
      region={kind:tool.value.split('-')[0] as Region['kind'],points:[point,point]};
      outline();
    } else if(tool.value==='fill'||tool.value==='eyedropper') {
      get().pixelTool(tool.value,at(screen.x,screen.y),region);
      return;
    } else if(tool.value!=='move') {
      const mode=tool.value as Stroke['tool'];
      const source=selected();
      if(mode==='eraser'&&(source?.kind!=='drawing'||source.locked||!source.visible)) {
        get().notice('Select an unlocked drawing layer before erasing.');
        return;
      }
      action={id:event.pointerId,mode:'draw',screen,strokeId:crypto.randomUUID(),
        points:[at(screen.x,screen.y)],tool:mode,color:color.value,width:clamp(widthInput.valueAsNumber||5,1,128),
        filled:filled.checked,source:source?.kind==='drawing'?source:undefined};
      action.draft=strokeDraft(action);
      get().draft(action.draft);
    } else {
      const start=at(screen.x,screen.y);
      const handle=(event.target as SVGElement).dataset.editorHandle;
      const layer=handle?selected():pick(start);
      get().select(layer?.id);
      if (!layer||layer.locked) return;
      const mode=handle==='resize'||handle==='turn'||handle==='crop'?handle:'move';
      const data=(event.target as SVGElement).dataset;
      const edge={x:Number(data.x),y:Number(data.y)} as Edge;
      const resource=layer.kind==='image'?get().resources.find(r=>r.id===layer.asset):undefined;
      action={id:event.pointerId,start,screen,layer,mode,edge,size:resource?.kind==='image'?resource.size:undefined};
    }
    event.preventDefault();
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove',event=>{
    if (!action||action.id!==event.pointerId) return;
    const x=event.clientX-action.screen.x,y=event.clientY-action.screen.y;
    if (action.mode==='pan') {
      offset={x:action.offset.x+x,y:action.offset.y+y};
      layout();
      return;
    }
    if(action.mode==='selection') {
      if(!region) return;
      const point=at(event.clientX,event.clientY);
      if(region.kind==='lasso'&&region.points.length<512) region.points.push(point);
      else region.points[region.points.length-1]=point;
      outline();
      return;
    }
    if (!action.draft && Math.hypot(x,y)<3) return;
    if(action.mode==='canvas') {
      action.draft=canvasResize(action.size,action.edge,{x:x/scale,y:y/scale},event.shiftKey||aspect.checked);
      outline();
      return;
    }
    const point=at(event.clientX,event.clientY);
    if(action.mode==='draw') {
      const limit=action.tool==='eraser'?1024:2048;
      if(action.points.length<limit) action.points.push(point);
      else action.points[limit-1]=point;
      action.draft=strokeDraft(action);
      get().draft(action.draft);
      return;
    }
    const delta={x:point.x-action.start.x,y:point.y-action.start.y};
    const {layer,edge,size}=action;
    if (action.mode==='resize'&&edge) action.draft=resize(layer,edge,delta);
    else if (action.mode==='turn') action.draft=turn(layer,action.start,point,event.shiftKey);
    else if (action.mode==='crop'&&edge&&size&&layer.kind==='image') action.draft=crop(layer,size,edge,delta);
    else if (action.mode==='move') action.draft=move(layer,delta);
    outline();
    get().draft(action.draft);
  });
  function finish(event:PointerEvent,commit:boolean) {
    if (!action||action.id!==event.pointerId) return;
    const previous=action;
    action=undefined;
    get().draft();
    if(!commit&&previous.mode==='selection')region=previous.previous;
    if(commit&&previous.mode==='draw'&&previous.draft) {
      if(previous.tool!=='eraser') get().add(previous.draft);
      else if(previous.source&&previous.draft!==previous.source) get().commit(previous.draft,previous.source);
    }
    if(commit&&previous.mode==='canvas'&&previous.draft) get().resizeCanvas(previous.draft);
    if (commit&&'layer' in previous&&previous.draft&&
      JSON.stringify(previous.draft)!==JSON.stringify(previous.layer)) get().commit(previous.draft,previous.layer);
    if (commit&&previous.mode==='move'&&!previous.draft&&previous.layer.kind==='text') {
      const {clientX:x,clientY:y,timeStamp:time}=event;
      const last=lastTextTap;
      if(last?.id===previous.layer.id&&time-last.time<450&&Math.hypot(x-last.point.x,y-last.point.y)<6) {
        lastTextTap=undefined;
        startText(previous.layer);
      } else lastTextTap={id:previous.layer.id,time,point:{x,y}};
    } else lastTextTap=undefined;
    outline();
  }
  stage.addEventListener('pointerup',event=>finish(event,true));
  stage.addEventListener('pointercancel',event=>finish(event,false));
  stage.addEventListener('lostpointercapture',event=>finish(event,false));
  stage.addEventListener('contextmenu',event=>{
    if(get().busy()||canvasMode||action) return;
    const layer=pick(at(event.clientX,event.clientY));
    if(!layer) return;
    event.preventDefault();
    get().select(layer.id);
    get().context(layer,{x:event.clientX,y:event.clientY});
  });
  stage.addEventListener('dblclick',event=>{
    if (!space&&!panMode&&tool.value==='move') startText(pick(at(event.clientX,event.clientY)));
  });
  stage.addEventListener('wheel',event=>{
    if (!event.ctrlKey&&!event.metaKey) return;
    event.preventDefault();
    zoom(viewZoom*(event.deltaY<0?1.15:1/1.15),localScreen(event.clientX,event.clientY));
  },{passive:false});
  stage.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing||event.target!==stage||document.querySelector('dialog[open],:popover-open')) return;
    if (event.code==='Space') {space=true;event.preventDefault();return;}
    if (event.key==='Escape') {action=undefined;region=undefined;cropId=undefined;canvasMode=false;get().draft();get().select();return;}
    if(!event.ctrlKey&&!event.metaKey&&!event.altKey) {
      const shortcuts:Record<string,string>={v:'move',b:'brush',e:'eraser',l:'lasso-select',m:'rectangle-select',i:'eyedropper'};
      const next=shortcuts[event.key.toLowerCase()];
      if(next){tool.value=next;tool.dispatchEvent(new Event('change'));return;}
      if(event.key.toLowerCase()==='c'){cropButton.click();return;}
      if(event.key.toLowerCase()==='h'){panButton.click();return;}
    }
    if (event.key==='Enter') {startText(selected());return;}
    const directions:Record<string,Point>={ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},ArrowUp:{x:0,y:-1},ArrowDown:{x:0,y:1}};
    const direction=directions[event.key];
    const layer=selected();
    if (!direction||action||get().busy()) return;
    if (panMode||space) {
      event.preventDefault();
      offset={x:offset.x+direction.x*24,y:offset.y+direction.y*24};
      layout();
    } else if (layer?.visible&&!layer.locked) {
      event.preventDefault();
      const step=event.shiftKey?10:1;
      get().commit(move(layer,{x:step*direction.x,y:step*direction.y}),layer);
    }
  });
  window.addEventListener('keyup',event=>{if(event.code==='Space')space=false;});
  window.addEventListener('blur',()=>{space=false;action=undefined;get().draft();outline();});
  document.querySelector<HTMLButtonElement>('#zoom-in')!.onclick=()=>zoom(viewZoom*1.25);
  document.querySelector<HTMLButtonElement>('#zoom-out')!.onclick=()=>zoom(viewZoom/1.25);
  const reset=()=>{if(!action){viewZoom=1;offset={x:0,y:0};region=undefined;layout();}};
  document.querySelector<HTMLButtonElement>('#zoom-reset')!.onclick=reset;
  document.querySelector<HTMLButtonElement>('#zoom-actual')!.onclick=()=>{
    if(action) return;
    viewZoom/=scale;
    offset={x:0,y:0};
    layout();
  };
  panButton.onclick=()=>{
    panMode=!panMode;
    panButton.setAttribute('aria-pressed',String(panMode));
    stage.focus();
  };
  tool.onchange=()=>{canvasMode=false;cropId=undefined;panMode=false;panButton.setAttribute('aria-pressed','false');outline();};
  outside.onchange=layout;
  documentButton.onclick=()=>{canvasMode=!canvasMode;cropId=undefined;outline();stage.focus();};
  document.querySelector<HTMLButtonElement>('#fit-all')!.onclick=()=>{
    if(action) return;
    const p=get().project;
    outside.checked=true;
    const bounds=enclosing([{x:0,y:0,...p.canvas},...p.layers.filter(layer=>layer.visible).map(layerBounds)]);
    if(!bounds) return;
    const available={width:Math.max(1,stage.clientWidth-84),height:Math.max(1,stage.clientHeight-84)};
    const target=Math.min(available.width/bounds.width,available.height/bounds.height);
    viewZoom=target/Math.min(available.width/p.canvas.width,available.height/p.canvas.height);
    offset={x:(p.canvas.width/2-bounds.x-bounds.width/2)*target,y:(p.canvas.height/2-bounds.y-bounds.height/2)*target};
    layout();
  };
  cropButton.onclick=()=>{
    canvasMode=false;
    tool.value='move';
    const layer=selected();
    cropId=cropId?undefined:layer?.id;
    outline();
    stage.focus();
  };
  new ResizeObserver(layout).observe(stage);
  return {layout,reset,hasGesture:()=>Boolean(action),
    textDraft:()=>editing&&text.value!==editing.text?{id:editing.id,previous:editing.text,value:text.value}:undefined,
    discardText:()=>{if(dialog.open) cancelText();},
    finishText:()=>{if(dialog.open) dialog.close();},
    updateTextLayer:(layer:Layer|undefined)=>{if(layer?.kind==='text'&&editing?.id===layer.id) editing=layer;},
    textFocus:(id?:string)=>{sideFocus=id;outline();}};
}
