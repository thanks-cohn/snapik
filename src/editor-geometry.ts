import type {Layer} from './contracts.js';

export type Point={x:number;y:number};
export type Size={width:number;height:number};
export type Edge={x:-1|0|1;y:-1|0|1};
type Bounds=Layer['rect'];

export const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
export const center=(r:Bounds)=>({x:r.x+r.width/2,y:r.y+r.height/2});
const offset=(a:Point,b:Point)=>({x:a.x-b.x,y:a.y-b.y});
function rotate(p:Point,degrees:number):Point {
  const a=degrees*Math.PI/180;
  return {x:p.x*Math.cos(a)-p.y*Math.sin(a),y:p.x*Math.sin(a)+p.y*Math.cos(a)};
}
function local(layer:Layer,point:Point) { return rotate(offset(point,center(layer.rect)),-layer.rotation); }
export function contains(layer:Layer,point:Point) {
  const p=local(layer,point);
  return Math.abs(p.x)<=layer.rect.width/2 && Math.abs(p.y)<=layer.rect.height/2;
}
export function move(layer:Layer,delta:Point):Layer {
  const rect={...layer.rect,x:clamp(layer.rect.x+delta.x,-32768,32768),y:clamp(layer.rect.y+delta.y,-32768,32768)};
  return {...layer,rect};
}
function resized(layer:Layer,left:number,right:number,top:number,bottom:number):Bounds {
  const c=center(layer.rect);
  const change=rotate({x:(left+right)/2,y:(top+bottom)/2},layer.rotation);
  const width=right-left,height=bottom-top;
  return {x:clamp(c.x+change.x-width/2,-32768,32768),y:clamp(c.y+change.y-height/2,-32768,32768),width,height};
}
export function resize(layer:Layer,edge:Edge,delta:Point):Layer {
  const change=rotate(delta,-layer.rotation);
  const {width,height}=layer.rect;
  const min=Math.min(1,width,height);
  const left=-width/2+(edge.x===-1?clamp(change.x,width-32768,width-min):0);
  const right=width/2+(edge.x===1?clamp(change.x,min-width,32768-width):0);
  const top=-height/2+(edge.y===-1?clamp(change.y,height-32768,height-min):0);
  const bottom=height/2+(edge.y===1?clamp(change.y,min-height,32768-height):0);
  return {...layer,rect:resized(layer,left,right,top,bottom)};
}
export function turn(layer:Layer,start:Point,end:Point,snap:boolean):Layer {
  const c=center(layer.rect);
  const angle=(p:Point)=>Math.atan2(p.y-c.y,p.x-c.x);
  const rotation=layer.rotation+(angle(end)-angle(start))*180/Math.PI;
  const rounded=snap?Math.round(rotation/15)*15:rotation;
  return {...layer,rotation:((rounded%360+540)%360)-180};
}
export function crop(layer:Extract<Layer,{kind:'image'}>,size:Size,edge:Edge,delta:Point):Layer {
  const source=layer.crop??{x:0,y:0,...size};
  const change=rotate(delta,-layer.rotation);
  const {width,height}=layer.rect;
  const sourceLeft=layer.flipX?size.width-source.x-source.width:source.x;
  const sourceTop=layer.flipY?size.height-source.y-source.height:source.y;
  const sx=width/source.width,sy=height/source.height;
  const minX=Math.min(1,source.width),minY=Math.min(1,source.height);
  const dx=change.x/sx,dy=change.y/sy;
  const left=edge.x===-1 ? clamp(sourceLeft+dx,Math.max(0,sourceLeft+source.width-32768/sx),sourceLeft+source.width-minX) : sourceLeft;
  const right=edge.x===1 ? clamp(sourceLeft+source.width+dx,sourceLeft+minX,Math.min(size.width,sourceLeft+32768/sx)) : sourceLeft+source.width;
  const top=edge.y===-1 ? clamp(sourceTop+dy,Math.max(0,sourceTop+source.height-32768/sy),sourceTop+source.height-minY) : sourceTop;
  const bottom=edge.y===1 ? clamp(sourceTop+source.height+dy,sourceTop+minY,Math.min(size.height,sourceTop+32768/sy)) : sourceTop+source.height;
  const x=Math.max(0,layer.flipX?size.width-right:left),y=Math.max(0,layer.flipY?size.height-bottom:top);
  const crop={x,y,width:Math.min(right-left,size.width-x),height:Math.min(bottom-top,size.height-y)};
  return {...layer,crop,rect:resized(layer,-width/2+(left-sourceLeft)*sx,
    -width/2+(right-sourceLeft)*sx,-height/2+(top-sourceTop)*sy,-height/2+(bottom-sourceTop)*sy)};
}

export function layerBounds(layer:Layer):Bounds {
  const c=center(layer.rect);
  const {x:dx,y:dy}=rotate({x:layer.rect.width/2,y:layer.rect.height/2},layer.rotation);
  const {x:ex,y:ey}=rotate({x:layer.rect.width/2,y:-layer.rect.height/2},layer.rotation);
  const rx=Math.max(Math.abs(dx),Math.abs(ex)),ry=Math.max(Math.abs(dy),Math.abs(ey));
  return {x:c.x-rx,y:c.y-ry,width:rx*2,height:ry*2};
}
export function enclosing(bounds:Bounds[]):Bounds|undefined {
  if(!bounds.length) return;
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const r of bounds) {
    left=Math.min(left,r.x);top=Math.min(top,r.y);
    right=Math.max(right,r.x+r.width);bottom=Math.max(bottom,r.y+r.height);
  }
  const x=Math.floor(left+1e-9),y=Math.floor(top+1e-9);
  return {x,y,width:Math.max(1,Math.ceil(right-1e-9)-x),height:Math.max(1,Math.ceil(bottom-1e-9)-y)};
}
export function canvasResize(size:Size,edge:Edge,delta:Point,aspect:boolean):Bounds {
  let right=size.width,bottom=size.height,left=0,top=0;
  if(edge.x<0) left=Math.min(right-1,Math.round(delta.x));
  if(edge.x>0) right=Math.max(1,right+Math.round(delta.x));
  if(edge.y<0) top=Math.min(bottom-1,Math.round(delta.y));
  if(edge.y>0) bottom=Math.max(1,bottom+Math.round(delta.y));
  if(aspect) {
    const w=right-left,h=bottom-top;
    const byWidth=edge.x!==0&&(edge.y===0||Math.abs(w/size.width-1)>=Math.abs(h/size.height-1));
    if(byWidth) {
      const next=Math.max(1,Math.round(w*size.height/size.width));
      if(edge.y<0) top=bottom-next;
      else bottom=top+next;
    } else {
      const next=Math.max(1,Math.round(h*size.width/size.height));
      if(edge.x<0) left=right-next;
      else right=left+next;
    }
  }
  return {x:left,y:top,width:right-left,height:bottom-top};
}
