import type {Inspection} from './quality.js';

function ascii(bytes:Uint8Array,i:number,n:number) {
  return String.fromCharCode(...bytes.subarray(i,i+n));
}
function exifOrientation(bytes:Uint8Array) {
  const start=ascii(bytes,0,6)==='Exif\0\0'?6:0;
  if(bytes.length<start+8) return null;
  const endianness=ascii(bytes,start,2);
  if(endianness!=='II' && endianness!=='MM') return null;
  const little=endianness==='II';
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint16(start+2,little)!==42) return null;
  const table=start+view.getUint32(start+4,little);
  if(table+2>bytes.length) return null;
  const count=view.getUint16(table,little);
  for(let i=0;i<count && table+2+(i+1)*12<=bytes.length;i++) {
    const offset=table+2+i*12;
    if(view.getUint16(offset,little)===274 && view.getUint16(offset+2,little)===3 &&
      view.getUint32(offset+4,little)===1) {
      const value=view.getUint16(offset+8,little);
      return value>=1&&value<=8?value:null;
    }
  }
  return null;
}
export function inspectContainer(bytes:Uint8Array,mime:string,width:number,height:number):Inspection {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const result:Inspection={algorithm:'containers-v1',format:mime,bytes:bytes.byteLength,width,height,
    megapixels:width*height/1_000_000,encoding:'unknown',channelDepth:null,colorProfile:'unspecified',
    transparency:'unknown',orientation:null,metadata:[]};
  const metadata=new Set<string>();
  const exif=(offset:number,length:number)=>{
    metadata.add('EXIF');
    result.orientation=exifOrientation(bytes.subarray(offset,offset+length));
  };
  if(mime==='image/png' && bytes.length>=26) {
    result.encoding='lossless DEFLATE';
    result.channelDepth=bytes[24];
    result.transparency=[4,6].includes(bytes[25])?'possible':'none';
    for(let i=8;i+12<=bytes.length;) {
      const length=view.getUint32(i);
      const tag=ascii(bytes,i+4,4);
      if(i+12+length>bytes.length) break;
      if(tag==='iCCP') result.colorProfile='embedded ICC';
      if(tag==='sRGB'&&result.colorProfile!=='embedded ICC') result.colorProfile='sRGB';
      if(tag==='cICP'&&result.colorProfile==='unspecified') result.colorProfile='cICP color signaling';
      if(tag==='tRNS') result.transparency='possible';
      if(['tEXt','zTXt','iTXt','pHYs','tIME','gAMA','cHRM','cICP','iCCP','sRGB','acTL'].includes(tag)) metadata.add(tag);
      if(tag==='eXIf') exif(i+8,length);
      i+=12+length;
    }
  } else if(mime==='image/jpeg') {
    result.transparency='none';
    for(let i=2;i+4<=bytes.length&&bytes[i]===255;) {
      const marker=bytes[i+1];
      if(marker===255) {i++;continue;}
      if(marker===218||marker===217) break;
      const length=view.getUint16(i+2);
      if(length<2||i+2+length>bytes.length) break;
      const offset=i+4;
      const tag=ascii(bytes,offset,Math.min(12,length-2));
      if(marker===225&&tag.startsWith('Exif\0\0')) exif(offset,length-2);
      if(marker===225&&tag.startsWith('http://ns.ad')) metadata.add('XMP');
      if(marker===226&&tag==='ICC_PROFILE\0') {metadata.add('ICC');result.colorProfile='embedded ICC';}
      if(marker===254) metadata.add('COM');
      if(marker===224&&tag.startsWith('JFIF\0')) metadata.add('JFIF');
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&length>=8) {
        result.channelDepth=bytes[offset];
        result.encoding=marker===194?'progressive DCT':marker===192?'baseline DCT':'JPEG SOF '+marker.toString(16);
      }
      i+=2+length;
    }
  } else if(mime==='image/webp') {
    result.transparency='none';
    for(let i=12;i+8<=bytes.length;) {
      const tag=ascii(bytes,i,4),length=view.getUint32(i+4,true);
      if(i+8+length>bytes.length) break;
      if(tag==='ICCP') {metadata.add('ICC');result.colorProfile='embedded ICC';}
      if(tag==='EXIF') exif(i+8,length);
      if(tag==='XMP ') metadata.add('XMP');
      if(tag==='VP8X'&&length&&bytes[i+8]&16) result.transparency='possible';
      if(tag==='ALPH') result.transparency='possible';
      if(tag==='VP8L') {
        result.transparency=length>=5&&bytes[i+12]&16?'possible':result.transparency;
        result.channelDepth=8;result.encoding='VP8L lossless';
      }
      if(tag==='VP8 ') {result.channelDepth=8;result.encoding='VP8 lossy';}
      i+=8+length+(length%2);
    }
  }
  result.metadata=[...metadata].sort();
  return result;
}

function pngDensity(bytes:Uint8Array) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let i=8;i+12<=bytes.length;) {
    const length=view.getUint32(i);
    if(i+12+length>bytes.length) break;
    if(ascii(bytes,i+4,4)==='pHYs'&&length===9&&bytes[i+16]===1&&view.getUint32(i+8)&&view.getUint32(i+12)) {
      return bytes.subarray(i+8,i+17);
    }
    i+=12+length;
  }
}
export function retainPngDensity(source:Uint8Array,output:Uint8Array) {
  const density=pngDensity(source);
  if(!density) return null;
  // Normalize to one pHYs chunk before any image data. Regenerate its CRC.
  const chunk=new Uint8Array(21);
  const view=new DataView(chunk.buffer);
  view.setUint32(0,9);
  chunk.set([112,72,89,115],4);
  chunk.set(density,8);
  let crc=0xffffffff;
  for (const byte of chunk.subarray(4,17)) {
    crc^=byte;
    for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  view.setUint32(17,(crc^0xffffffff)>>>0);
  const encodedView=new DataView(output.buffer,output.byteOffset,output.byteLength);
  const result=new Uint8Array(output.length+chunk.length);
  result.set(output.subarray(0,33));
  result.set(chunk,33);
  let offset=33+chunk.length;
  for(let i=33;i+12<=output.length;) {
    const length=encodedView.getUint32(i)+12;
    if(i+length>output.length) return null;
    if(ascii(output,i+4,4)!=='pHYs') {
      result.set(output.subarray(i,i+length),offset);
      offset+=length;
    }
    i+=length;
  }
  return result.slice(0,offset);
}
