import {captureSelectedStream} from './capture.js';
import {encode,browserMedia} from './browser-media.js';
import {maxBytes} from './contracts.js';
import {Application,workspaceDestinations} from './application.js';
import {IndexedStore} from './indexed-store.js';
import {ingest,workspaceSlots} from './intake.js';

function chooseScreen() {
  return new Promise<string>((resolve,reject)=>{
    let finished=false;
    const timeout=setTimeout(()=>{
      if(finished) return;
      finished=true;
      chrome.desktopCapture.cancelChooseDesktopMedia(request);
      reject(new Error('The picker timed out.'));
    },120_000);
    const request=chrome.desktopCapture.chooseDesktopMedia(['screen','window'],token=>{
      if(finished) return;
      finished=true;
      clearTimeout(timeout);
      if(chrome.runtime.lastError) reject(new Error('The picker is unavailable.'));
      else resolve(token);
    });
  });
}

async function start() {
  const nonce=location.hash.slice(1);
  let composition:string|undefined;
  let notice='capture-unavailable';
  try {
    if(!nonce||!chrome.runtime?.sendMessage) throw new Error('Open capture from the screenshot shortcut.');
    const reviewed=await chrome.runtime.sendMessage({type:'snipak.authorize-screenshot',nonce});
    if(!reviewed?.approved) throw new Error('The shortcut request expired.');
    const token=await chooseScreen();
    if(!token) notice='capture-cancelled';
    else {
      const image=await captureSelectedStream(token);
      if(image.size>maxBytes) throw new Error('Capture exceeds image byte limit.');
      const app=new Application(new IndexedStore(),browserMedia,workspaceDestinations(workspaceSlots));
      const placed=await ingest(encode(new Uint8Array(await image.arrayBuffer())),'Screen capture',()=>app.inspect(),async intent=>{
        const state=await app.inspect();
        const result=await app.dispatch({...intent,apiVersion:1,commandId:crypto.randomUUID(),expectedRevision:state.revision});
        if(!result.ok) throw new Error(result.error.code);
        return result.value;
      },'new-composition');
      composition=placed.projectId;
      if(!composition) throw new Error('The captured composition could not be saved.');
      const editor=new URL(chrome.runtime.getURL('index.html'));
      editor.searchParams.set('project',composition);
      editor.hash='image-sent';
      // Target a normal window. The picker popup must never become the editor.
      const windows=await chrome.windows.getAll({windowTypes:['normal']});
      const target=windows.find(window=>window.focused)??windows[0];
      if(target?.id!==undefined) {
        await chrome.tabs.create({windowId:target.id,url:editor.href});
        await chrome.windows.update(target.id,{focused:true}).catch(()=>{});
      } else await chrome.windows.create({url:editor.href,type:'normal',focused:true});
      notice='sent';
    }
  } catch {
    if(composition) notice='capture-saved';
  } finally {
    await chrome.runtime.sendMessage({type:'snipar.image-menu-result',notice}).catch(()=>{});
    window.close();
  }
}
void start();
