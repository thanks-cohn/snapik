import {regionBounds,type Region} from './pixel-tools.js';
import {drawing,erase,type Drawing} from './drawing.js';
import {clamp,center,contains,crop,canvasResize,enclosing,layerBounds,move,resize,turn,type Point,type Edge,type Size} from './editor-geometry.js';
import type {Layer,Project,Resource} from './contracts.js';

type Bounds=Layer['rect'];
type View = {
  project:Project; projectId:string|null; resources:Resource[]; selected:string|undefined;
  viewport(view:{x:number;y:number;scale:number;width:number;height:number}|undefined):void;
  resizeCanvas(bounds:Bounds):void;
  add(layer:Drawing):void;
  notice(message:string):void;
  context(layer:Layer,screen:Point):void;
  isMask(id:string):boolean;
  pixelTool(tool:'eyedropper'|'fill',p:Point,region?:Region):void;
  select(id?:string):void;
  commit(layer:Layer,previous:Layer,scope:string,accommodate?:boolean):Promise<boolean>;
  draft(layer?:Layer):void; busy():boolean;
  saveText():void; settleText():void;
  textFamily(layer:Extract<Layer,{kind:'text'}>):Promise<string>;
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
  const text=document.querySelector<HTMLTextAreaElement>('#direct-text')!;
  let composing=false;
  let settleAfterComposition=false;
  let sideFocus:string|undefined;
  let editing:Extract<Layer,{kind:'text'}>|undefined;
  let viewZoom=1,offset={x:0,y:0},scale=1;
  let cropId:string|undefined,panMode=false,space=false;
  let lastTextTap:{id:string;scope:string;time:number;point:Point}|undefined;
  type Edit={id:number;start:Point;screen:Point;layer:Layer;scope:string;mode:'move'|'resize'|'turn'|'crop';edge?:Edge;size?:Size;draft?:Layer};
  let action:Edit|Stroke|{id:number;mode:'selection';screen:Point;previous?:Region}|{id:number;mode:'canvas';screen:Point;edge:Edge;size:Size;draft?:Bounds}|{id:number;mode:'pan';screen:Point;offset:Point}|undefined;
  const pick=(point:Point)=>{
    const {canvas,layers}=get().project;
    if(!outside.checked&&(point.x<0||point.y<0||point.x>canvas.width||point.y>canvas.height)) return;
    const outsideCanvas=point.x<0||point.y<0||point.x>canvas.width||point.y>canvas.height;
    return [...layers].reverse().find(layer=>layer.visible&&layer.opacity>0&&
      (!outsideCanvas||!get().isMask(layer.id))&&contains(layer,point));
  };
  const selected=()=>get().project.layers.find(layer=>layer.id===get().selected);
  const at=(x:number,y:number)=>{
    const matrix=overlay.getScreenCTM();
    return matrix?new DOMPoint(x,y).matrixTransform(matrix.inverse()):{x:0,y:0};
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
    positionText();
    outline();
  }
  function outline() {
    const layer=action&&'layer' in action?action.draft??action.layer:selected();
    if (cropId && (layer?.id!==cropId || layer.locked || !layer.visible)) cropId=undefined;
    cropButton.disabled=layer?.kind!=='image'||layer.locked||!layer.visible;
    cropButton.setAttribute('aria-pressed',String(Boolean(cropId)));
    const focused=overlay.contains(document.activeElement)?document.activeElement?.getAttribute('data-handle-key'):null;
    overlay.replaceChildren();
    const handle=(mode:string,x:number,y:number,edge?:Edge)=>{
      const circle=svg('circle',{cx:x,cy:y,r:9/scale,class:'editor-handle'+(mode==='canvas'?' editor-canvas-handle':''),
        tabindex:0,role:'button','aria-label':mode==='turn'?'Rotate selected artwork':
          (mode==='canvas'?'Resize canvas':mode==='crop'?'Crop image':'Resize selected artwork')+
          ' '+[edge?.y===-1?'top':edge?.y===1?'bottom':'',edge?.x===-1?'left':edge?.x===1?'right':''].filter(Boolean).join(' ')});
      circle.dataset.editorHandle=mode;
      circle.dataset.handleKey=mode+'/'+(edge?.x??0)+'/'+(edge?.y??0);
      if(edge){circle.dataset.x=String(edge.x);circle.dataset.y=String(edge.y);}
      if(focused===circle.dataset.handleKey) requestAnimationFrame(()=>{
        if(circle.isConnected&&document.activeElement===document.body)circle.focus({preventScroll:true});
      });
      return circle;
    };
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
        overlay.append(handle('canvas',x+width*(edge.x+1)/2,y+height*(edge.y+1)/2,edge));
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
        group.append(handle(cropId?'crop':'resize',width*edge.x/2,height*edge.y/2,edge));
      }
      if (!cropId&&!get().isMask(layer.id)) {
        group.append(svg('line',{x1:0,y1:-height/2,x2:0,y2:-height/2-27/scale,class:'editor-bounds',
          'vector-effect':'non-scaling-stroke'}));
        group.append(handle('turn',0,-height/2-27/scale));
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
  function positionText(layer=editing) {
    if(!layer)return;
    const {rect,rotation,flipX,flipY,fontSize,spacing,weight,italic,lineHeight,align,color}=layer;
    const [r,g,b]=[1,3,5].map(index=>Number.parseInt(color.slice(index,index+2),16));
    const luminance=[r,g,b].map(value=>{
      const channel=value/255;
      return channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4;
    });
    const lightInk=.2126*luminance[0]+.7152*luminance[1]+.0722*luminance[2]>.179;
    Object.assign(text.style,{
      backgroundColor:lightInk?'#111522':'#ffffff',
      left:rect.x*scale+'px',top:rect.y*scale+'px',width:rect.width*scale+'px',height:rect.height*scale+'px',
      transform:`rotate(${rotation}deg) scale(${flipX?-1:1},${flipY?-1:1})`,
      fontSize:fontSize*scale+'px',letterSpacing:(spacing??0)*scale+'px',
      fontWeight:String(weight??400),fontStyle:italic?'italic':'normal',lineHeight:String(lineHeight??1.2),
      textAlign:align,color
    });
  }
  function syncTextFamily(layer:Extract<Layer,{kind:'text'}>) {
    void get().textFamily(layer).then(family=>{
      if(editing===layer)text.style.fontFamily=family;
    },()=>{if(editing===layer)get().notice('The text font could not be loaded for preview.');});
  }
  function startText(layer:Layer|undefined,selectAll=false) {
    if(layer?.kind!=='text'||layer.locked||!layer.visible||editing) return;
    editing=layer;
    text.value=layer.text;
    text.style.fontFamily='sans-serif';
    text.hidden=false;
    positionText();
    syncTextFamily(layer);
    text.focus({preventScroll:true});
    if(selectAll)text.select();
    else text.setSelectionRange(text.value.length,text.value.length);
    outline();
  }
  function finishText(focus=false) {
    if(!editing) return;
    editing=undefined;
    composing=false;settleAfterComposition=false;
    text.hidden=true;
    get().draft();
    outline();
    if(focus)stage.focus({preventScroll:true});
  }
  text.oninput=()=>{
    if(editing)get().draft({...editing,text:text.value});
  };
  text.addEventListener('compositionstart',()=>{composing=true;});
  text.addEventListener('compositionend',()=>{
    composing=false;
    if(settleAfterComposition){settleAfterComposition=false;get().settleText();}
  });
  const typographyControl=(target:EventTarget|null)=>target instanceof Element&&
    Boolean(target.closest('#properties [data-typography],#properties [data-font-browser]'));
  text.onblur=event=>{
    if(!editing||typographyControl(event.relatedTarget))return;
    if(composing){settleAfterComposition=true;return;}
    if(text.value===editing.text)finishText();
    else get().settleText();
  };
  text.onkeydown=event=>{
    if(event.isComposing||composing)return;
    if(event.key==='Escape'){event.preventDefault();finishText(true);}
    else if((event.ctrlKey||event.metaKey)&&['Enter','s'].includes(event.key)){
      event.preventDefault();get().saveText();
    }
  };
  stage.addEventListener('pointerdown',event=>{
    const view=get();
    if(action||event.target===text||!event.isPrimary||(event.button!==0&&event.button!==1)||!view.projectId) return;
    if(view.busy()){view.notice('Please wait for the current action to finish.');return;}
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
      if(layer?.id!==get().selected)get().select(layer?.id);
      if (!layer||layer.locked) {lastTextTap=undefined;return;}
      const mode=handle==='resize'||handle==='turn'||handle==='crop'?handle:'move';
      const data=(event.target as SVGElement).dataset;
      const edge={x:Number(data.x),y:Number(data.y)} as Edge;
      const resource=layer.kind==='image'?get().resources.find(r=>r.id===layer.asset):undefined;
      action={id:event.pointerId,start,screen,layer,scope:view.projectId,mode,edge,size:resource?.kind==='image'?resource.size:undefined};
    }
    event.preventDefault();
    stage.setPointerCapture(event.pointerId);
  });
  function updateGesture(event:PointerEvent) {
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
      const origin=at(action.screen.x,action.screen.y),pointer=at(event.clientX,event.clientY);
      action.draft=canvasResize(action.size,action.edge,{x:pointer.x-origin.x,y:pointer.y-origin.y},event.shiftKey||aspect.checked);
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
  }
  stage.addEventListener('pointermove',updateGesture);
  function finish(event:PointerEvent,commit:boolean) {
    if (!action||action.id!==event.pointerId) return;
    if(commit)updateGesture(event);
    const previous=action;
    action=undefined;
    if(editing)get().draft({...editing,text:text.value});
    else get().draft();
    if(!commit&&previous.mode==='selection')region=previous.previous;
    if(commit&&previous.mode==='draw'&&previous.draft) {
      if(previous.tool!=='eraser') get().add(previous.draft);
      else if(previous.source&&previous.draft!==previous.source) get().commit(previous.draft,previous.source,get().projectId!);
    }
    if(commit&&previous.mode==='canvas'&&previous.draft) get().resizeCanvas(previous.draft);
    if (commit&&'layer' in previous&&previous.draft&&
      JSON.stringify(previous.draft)!==JSON.stringify(previous.layer)) {
      void get().commit(previous.draft,previous.layer,previous.scope,previous.mode==='turn'||previous.mode==='resize');
    }
    if (commit&&previous.mode==='move'&&!previous.draft&&previous.layer.kind==='text') {
      const {clientX:x,clientY:y,timeStamp:time}=event;
      const last=lastTextTap;
      if(last?.id===previous.layer.id&&last.scope===previous.scope&&time-last.time<500&&Math.hypot(x-last.point.x,y-last.point.y)<6) {
        lastTextTap=undefined;
        startText(previous.layer);
      } else lastTextTap={id:previous.layer.id,scope:previous.scope,time,point:{x,y}};
    } else lastTextTap=undefined;
    if(editing&&document.activeElement!==text&&!composing)get().settleText();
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
  stage.addEventListener('wheel',event=>{
    if (!event.ctrlKey&&!event.metaKey) return;
    event.preventDefault();
    zoom(viewZoom*(event.deltaY<0?1.15:1/1.15),localScreen(event.clientX,event.clientY));
  },{passive:false});
  stage.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing||document.querySelector('dialog[open],:popover-open')) return;
    const view=get(),target=event.target as HTMLElement|SVGElement;
    const handle=target.dataset.editorHandle;
    if(handle&&view.projectId&&!view.busy()&&!event.repeat&&event.key.startsWith('Arrow')) {
      const step=event.shiftKey?10:1;
      const delta={x:event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0,
        y:event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0};
      event.preventDefault();
      const edge={x:Number(target.dataset.x),y:Number(target.dataset.y)} as Edge;
      if(handle==='canvas')view.resizeCanvas(canvasResize(view.project.canvas,edge,delta,aspect.checked));
      else {
        const layer=selected();
        if(!layer||layer.locked||!layer.visible)return;
        if(handle==='turn') {
          const angle=delta.x||delta.y;
          void view.commit({...layer,rotation:((layer.rotation+angle+540)%360)-180},layer,view.projectId,true);
        } else if(handle==='resize') void view.commit(resize(layer,edge,delta),layer,view.projectId,true);
        else if(layer.kind==='image') {
          const resource=view.resources.find(item=>item.kind==='image'&&item.id===layer.asset);
          if(resource?.kind==='image')void view.commit(crop(layer,resource.size,edge,delta),layer,view.projectId);
        }
      }
      return;
    }
    if(target!==stage||!view.projectId)return;
    if (event.code==='Space') {space=true;event.preventDefault();return;}
    if(event.key==='Escape') {
      if(action){
        const id=action.id;
        finish({pointerId:id} as PointerEvent,false);
        if(stage.hasPointerCapture(id))stage.releasePointerCapture(id);
      }
      region=undefined;cropId=undefined;canvasMode=false;lastTextTap=undefined;
      if(!editing)get().draft();
      get().select();
      return;
    }
    if(!event.ctrlKey&&!event.metaKey&&!event.altKey) {
      const shortcuts:Record<string,string>={v:'move',b:'brush',e:'eraser',l:'lasso-select',m:'rectangle-select',i:'eyedropper'};
      const next=shortcuts[event.key.toLowerCase()];
      if(next){tool.value=next;tool.dispatchEvent(new Event('change'));return;}
      if(event.key.toLowerCase()==='c'){cropButton.click();return;}
      if(event.key.toLowerCase()==='h'){panButton.click();return;}
    }
    if(event.key==='Enter'){event.preventDefault();startText(selected());return;}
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
      void view.commit(move(layer,{x:step*direction.x,y:step*direction.y}),layer,view.projectId);
    }
  });
  window.addEventListener('keyup',event=>{if(event.code==='Space')space=false;});
  window.addEventListener('blur',()=>{
    space=false;
    if(action) {
      const id=action.id;
      finish({pointerId:id} as PointerEvent,false);
      if(stage.hasPointerCapture(id))stage.releasePointerCapture(id);
    }
  });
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
  return {layout,fit:reset,reset:()=>{
    finishText();lastTextTap=undefined;cropId=undefined;canvasMode=false;space=false;
    tool.value='move';panMode=false;panButton.setAttribute('aria-pressed','false');
    reset();
  },hasGesture:()=>Boolean(action),startText,
    textDraft:()=>editing&&text.value!==editing.text?{id:editing.id,previous:editing.text,value:text.value}:undefined,
    textFocused:()=>document.activeElement===text||composing||Boolean(editing&&typographyControl(document.activeElement)),
    isComposing:()=>composing,
    discardText:()=>finishText(),
    finishText,
    updateTextLayer:(layer:Layer|undefined)=>{
      if(layer?.kind==='text'&&editing?.id===layer.id){editing=layer;positionText();syncTextFamily(layer);get().draft({...layer,text:text.value});}
    },
    previewTextStyle:(layer:Extract<Layer,{kind:'text'}>)=>{if(editing?.id===layer.id)positionText(layer);},
    textFocus:(id?:string)=>{sideFocus=id;outline();}};
}
