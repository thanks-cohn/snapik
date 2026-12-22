import {captureSelectedStream} from './capture.js';
import {encode,browserMedia} from './browser-media.js';
import {maxBytes} from './contracts.js';
import {Application,workspaceDestinations} from './application.js';
import {IndexedStore} from './indexed-store.js';
import {ingest,workspaceSlots} from './intake.js';

async function start() {
  const nonce=location.hash.slice(1);
  if(!nonce||!chrome.runtime?.sendMessage) return;
  let notice='capture-unavailable';
  try {
    const answer=await chrome.runtime.sendMessage({type:'snipak.authorize-screenshot',nonce});
    if(!answer?.approved) return;
    const token=await new Promise<string>((resolve,reject)=>chrome.desktopCapture.chooseDesktopMedia(['screen','window'],
      streamId=>chrome.runtime.lastError?reject(new Error('Picker unavailable')):resolve(streamId)));
    if(!token) notice='capture-cancelled';
    else {
      // The chooser token is bound to this extension page. Consume it in this page immediately.
      const image=await captureSelectedStream(token);
      if(image.size>maxBytes) throw new Error('Capture exceeds image byte limit.');
      const app=new Application(new IndexedStore(),browserMedia,workspaceDestinations(workspaceSlots));
      const placed=await ingest(encode(new Uint8Array(await image.arrayBuffer())),'Screen capture',()=>app.inspect(),async intent=>{
        const state=await app.inspect();
        const result=await app.dispatch({...intent,apiVersion:1,commandId:crypto.randomUUID(),expectedRevision:state.revision});
        if(!result.ok) throw new Error(result.error.code);
        return result.value;
      },'background');
      notice=placed.layerId?'sent':'queued';
    }
  } catch {}
  location.replace(chrome.runtime.getURL('index.html')+'#image-'+notice);
}
void start();
