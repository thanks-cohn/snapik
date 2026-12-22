import {Inflate} from 'fflate';
import {maxBytes} from './contracts.js';

const maxExpanded=32*1024*1024;
const maxEntries=128;
const invalid=(reason:string):never=>{throw new Error('Cannot import this font archive. '+reason);};

function crc32(bytes:Uint8Array) {
  let state=-1;
  for(const byte of bytes) {
    state^=byte;
    for(let bit=0;bit<8;bit++) state=(state>>>1)^((state&1)?0xedb88320:0);
  }
  return (state^-1)>>>0;
}

export function readFontsZip(bytes:Uint8Array) {
  if(bytes.length>maxBytes||bytes.length<22) invalid('Archive size is outside the supported range.');
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const get16=(offset:number)=>data.getUint16(offset,true);
  const get32=(offset:number)=>data.getUint32(offset,true);
  const utf8=new TextDecoder('utf-8',{fatal:true});
  let eocd=bytes.length-22;
  const maxPadding=32;
  const floor=Math.max(0,eocd-65535-maxPadding);
  function endRecord(offset:number) {
    if(get32(offset)!==0x06054b50) return false;
    const end=offset+22+get16(offset+20),padding=bytes.length-end;
    return padding>=0&&padding<=maxPadding&&bytes.subarray(end).every(byte=>byte===0);
  }
  while(eocd>=floor&&!endRecord(eocd)) eocd--;
  if(eocd<floor) invalid('ZIP directory is missing.');
  const count=get16(eocd+10),central=get32(eocd+16),length=get32(eocd+12);
  if(get16(eocd+4)||get16(eocd+6)||get16(eocd+8)!==count||count>maxEntries||central+length!==eocd) {
    invalid('Multi-volume, ZIP64 or oversized archives are unsupported.');
  }
  let cursor=central,total=0;
  const names=new Set<string>(),ranges:{start:number;end:number}[]=[];
  const files:{name:string;size:number;start:number;packed:number;method:number;crc:number}[]=[];
  for(let index=0;index<count;index++) {
    if(cursor+46>eocd||get32(cursor)!==0x02014b50) invalid('Invalid ZIP directory entry.');
    const flags=get16(cursor+8),method=get16(cursor+10),crc=get32(cursor+16),packed=get32(cursor+20),size=get32(cursor+24);
    const n=get16(cursor+28),local=get32(cursor+42),attributes=get32(cursor+38);
    const next=cursor+46+n+get16(cursor+30)+get16(cursor+32);
    if(next>eocd||get16(cursor+34)||(flags&~0x080e)||![0,8].includes(method)||(attributes>>>28)===10) {
      invalid('Encrypted, symlinked, split or unsupported entry.');
    }
    const name=utf8.decode(bytes.subarray(cursor+46,cursor+46+n));
    const directory=name.endsWith('/');
    const clean=directory?name.slice(0,-1):name;
    if(!clean||clean.length>240||/[\\:\x00-\x1f]/.test(clean)||
      clean.split('/').some(part=>!part||part==='.'||part==='..')||names.has(clean.toLowerCase())) {
      invalid('Unsafe or duplicate entry name.');
    }
    names.add(clean.toLowerCase());
    cursor=next;
    if(local+30>central||get32(local)!==0x04034b50||get16(local+6)!==flags||get16(local+8)!==method) {
      invalid('Invalid ZIP local header.');
    }
    const localName=get16(local+26),start=local+30+localName+get16(local+28);
    if(start+packed>central||utf8.decode(bytes.subarray(local+30,local+30+localName))!==name) invalid('Entry offsets do not match.');
    if(!directory&&!/\.(ttf|otf|woff2?|txt|md)$/i.test(name)) invalid('Only fonts and text notices are supported.');
    if(directory&&size) invalid('Directory entry unexpectedly contains data.');
    total+=size;
    if(size>maxBytes||total>maxExpanded||(method===0&&packed!==size)) invalid('Expanded data exceeds the supported budget.');
    ranges.push({start:local,end:start+packed});
    if(!directory&&/\.(ttf|otf|woff2?)$/i.test(name)) files.push({name:name.split('/').at(-1)!,size,start,packed,method,crc});
  }
  ranges.sort((a,b)=>a.start-b.start);
  if(cursor!==eocd||ranges.some((range,i)=>i>0&&range.start<ranges[i-1].end)||!files.length||files.length>64) {
    invalid('Overlapping entries or unsupported font count.');
  }
  return files.map(file=>{
    const input=bytes.subarray(file.start,file.start+file.packed);
    const output=new Uint8Array(file.size);
    if(file.method===0) output.set(input);
    else {
      let written=0;
      const inflate=new Inflate(chunk=>{
        if(written+chunk.length>output.length) invalid('Entry exceeds its declared size.');
        output.set(chunk,written);
        written+=chunk.length;
      });
      for(let offset=0;offset<input.length;offset+=1024) {
        inflate.push(input.subarray(offset,offset+1024),offset+1024>=input.length);
      }
      if(written!==output.length) invalid('Entry ended before its declared size.');
    }
    if(crc32(output)!==file.crc) invalid('Entry checksum does not match.');
    return {name:file.name,bytes:output};
  });
}
