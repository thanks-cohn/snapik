export type PixelPoint={x:number;y:number};
export type Region={kind:'rectangle'|'ellipse'|'lasso';points:PixelPoint[]};

export function regionBounds(region:Region) {
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const point of region.points) {
    left=Math.min(left,point.x);top=Math.min(top,point.y);
    right=Math.max(right,point.x);bottom=Math.max(bottom,point.y);
  }
  const x=Math.floor(left),y=Math.floor(top);
  return {x,y,width:Math.ceil(right)-x,height:Math.ceil(bottom)-y};
}

export function selectionMask(width:number,height:number,region:Region) {
  const mask=new Uint8Array(width*height);
  const bounds=regionBounds(region);
  const start=Math.max(0,bounds.y),end=Math.min(height,bounds.y+bounds.height);
  const xmin=Math.max(0,bounds.x),xmax=Math.min(width,bounds.x+bounds.width);
  if(region.kind==='lasso') {
    for(let y=start;y<end;y++) {
      const edgeY=y+.5,cuts:number[]=[];
      for(let i=0,j=region.points.length-1;i<region.points.length;j=i++) {
        const a=region.points[i],b=region.points[j];
        if((a.y>edgeY)!==(b.y>edgeY)) cuts.push(a.x+(edgeY-a.y)*(b.x-a.x)/(b.y-a.y));
      }
      cuts.sort((a,b)=>a-b);
      for(let i=0;i+1<cuts.length;i+=2) {
        const left=Math.max(xmin,Math.ceil(cuts[i]-.5)),right=Math.min(xmax,Math.ceil(cuts[i+1]-.5));
        if(right>left) mask.fill(1,y*width+left,y*width+right);
      }
    }
  } else for(let y=start;y<end;y++) {
    if(region.kind==='rectangle') mask.fill(1,y*width+xmin,y*width+xmax);
    else for(let x=xmin;x<xmax;x++) {
      const u=(x+.5-bounds.x)*2/bounds.width-1,v=(y+.5-bounds.y)*2/bounds.height-1;
      if(u*u+v*v<=1) mask[y*width+x]=1;
    }
  }
  return mask;
}

export async function flood(width:number,height:number,rgba:Uint8ClampedArray,point:PixelPoint,
  color:[number,number,number],tolerance:number,mask?:Uint8Array) {
  const x=Math.floor(point.x),y=Math.floor(point.y);
  if(x<0||y<0||x>=width||y>=height) throw new Error('Click inside the canvas to fill.');
  const seed=y*width+x;
  if(mask&&!mask[seed]) throw new Error('Click inside the selection.');
  const size=width*height;
  const seen=new Uint8Array(size),queue=new Uint32Array(size),output=new Uint8ClampedArray(size*4);
  const offset=seed*4;
  let head=0,tail=1;
  queue[0]=seed;seen[seed]=1;
  const enqueue=(target:number)=>{
    if(seen[target]||mask&&!mask[target]) return;
    seen[target]=1;
    const j=target*4;
    for(let channel=0;channel<4;channel++) if(Math.abs(rgba[j+channel]-rgba[offset+channel])>tolerance) return;
    queue[tail++]=target;
  };
  while(head<tail) {
    if(head&&head%65536===0) await new Promise<void>(resolve=>setTimeout(resolve,0));
    const index=queue[head++],i=index*4;
    output[i]=color[0];output[i+1]=color[1];output[i+2]=color[2];output[i+3]=255;
    const column=index%width;
    if(column>0) enqueue(index-1);
    if(column<width-1) enqueue(index+1);
    if(index>=width) enqueue(index-width);
    if(index+width<size) enqueue(index+width);
  }
  return output;
}
