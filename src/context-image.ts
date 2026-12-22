// Serialized by Chrome and run in the clicked frame's isolated world.
// Keep this function self-contained. The injected script receives only that click's URL.
export async function readClickedImage(source:string,limit:number):Promise<string> {
  const url = new URL(source);
  if (!['http:','https:','data:','blob:'].includes(url.protocol) || url.username || url.password ||
    source.length>limit*4/3+256) throw new Error('Unsupported image source.');
  if (url.protocol==='data:' && !/^data:image\/(png|jpeg|webp)[;,]/i.test(source)) {
    throw new Error('Unsupported inline image.');
  }
  const response = await fetch(url,{credentials:'same-origin',redirect:'error',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(15000)});
  if (!response.ok || !response.body || Number(response.headers.get('content-length'))>limit) {
    await response.body?.cancel().catch(()=>{});
    throw new Error('Image unavailable or too large.');
  }
  const reader = response.body.getReader();
  let length=0;
  let encoded='';
  let remainder=new Uint8Array(0);
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      length+=value.length;
      if (length>limit) throw new Error('Image too large.');
      const bytes=new Uint8Array(remainder.length+value.length);
      bytes.set(remainder);
      bytes.set(value,remainder.length);
      const complete=bytes.length-bytes.length%3;
      for (let offset=0;offset<complete;offset+=24576) {
        encoded+=btoa(String.fromCharCode(...bytes.subarray(offset,Math.min(complete,offset+24576))));
      }
      remainder=bytes.slice(complete);
    }
    if (!length) throw new Error('Empty image.');
    return encoded+btoa(String.fromCharCode(...remainder));
  } catch (error) {
    await reader.cancel().catch(()=>{});
    throw error;
  } finally {reader.releaseLock();}
}
