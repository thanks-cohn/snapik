import {runShortcut} from './screenshot.js';
import {Application,workspaceDestinations} from './application.js';
import {browserMedia,decode,rasterHeader} from './browser-media.js';
import {maxBytes} from './contracts.js';
import {readClickedImage} from './context-image.js';
import {IndexedStore} from './indexed-store.js';
import {ingest,workspaceSlots} from './intake.js';

const menuId='send-image-to-snipar';
const workspaceUrl=chrome.runtime.getURL('index.html');
let openingWorkspace:Promise<void>|undefined;
type IntakeNotice = 'capture-cancelled'|'capture-unavailable'|'queued'|'sent'|'unavailable'|'unsupported'|'save-failed';

async function workspaceContexts() {
  const contexts=await chrome.runtime.getContexts({contextTypes:['TAB']});
  return contexts.filter(context=>context.documentUrl?.split('#')[0]===workspaceUrl && context.tabId>=0);
}

async function openWorkspace(notice?:IntakeNotice) {
  const [workspace]=await workspaceContexts();
  if (workspace) {
    try {
      const tab=await chrome.tabs.update(workspace.tabId,{active:true});
      if (tab) await chrome.windows.update(tab.windowId,{focused:true});
    } catch (error) {
      if ((await workspaceContexts()).some(context=>context.tabId===workspace.tabId)) throw error;
      await chrome.tabs.create({url:workspaceUrl+(notice?'#image-'+notice:'')});
      return;
    }
    if (notice) await chrome.runtime.sendMessage({type:'snipar.image-menu-result',notice}).catch(()=>{});
    return;
  }
  await chrome.tabs.create({url:workspaceUrl+(notice?'#image-'+notice:'')});
}

chrome.action.onClicked.addListener(()=>{
  openingWorkspace ??= openWorkspace().catch(error=>console.error('Could not open Snipak workspace',error))
    .finally(()=>{openingWorkspace=undefined;});
});

chrome.runtime.onInstalled.addListener(()=>{
  chrome.contextMenus.removeAll(()=>{
    chrome.contextMenus.create({id:menuId,title:'Send image to Snipak',contexts:['image']},()=>{
      if (chrome.runtime.lastError) console.error('Could not register Snipak image menu',chrome.runtime.lastError.message);
    });
  });
});

async function acquireImage(info:chrome.contextMenus.OnClickData,tab?:chrome.tabs.Tab):Promise<string|undefined> {
  if (tab?.id===undefined || !info.srcUrl) return;
  try {
    const [injected]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[info.frameId??0]},
      func:readClickedImage,args:[info.srcUrl,maxBytes]});
    return injected?.result;
  } catch {return;}
}

async function sendImage(data:string|undefined,name='Web image'):Promise<IntakeNotice> {
  if (!data) return 'unavailable';
  try {
    if (!rasterHeader(decode(data))) return 'unsupported';
    const app=new Application(new IndexedStore(),browserMedia,workspaceDestinations(workspaceSlots));
    const placed=await ingest(data,name,()=>app.inspect(),async intent=>{
      const state=await app.inspect();
      const result=await app.dispatch({...intent,apiVersion:1,commandId:crypto.randomUUID(),expectedRevision:state.revision});
      if (!result.ok) throw new Error(result.error.code);
      return result.value;
    },'background');
    return placed.layerId?'sent':'queued';
  } catch {return 'save-failed';}
}

let intakeQueue=Promise.resolve();
chrome.contextMenus.onClicked.addListener((info,tab)=>{
  if (info.menuItemId!==menuId) return;
  // Start reading immediately while Chrome's access for this user gesture is available.
  const work=acquireImage(info,tab);
  intakeQueue=intakeQueue.then(async()=>{
    if (openingWorkspace) await openingWorkspace;
    await openWorkspace(await sendImage(await work));
  }).catch(()=>console.error('Could not show Snipak image intake result'));
});

chrome.commands.onCommand.addListener(command=>{
  if(command!=='capture-screen') return;
  runShortcut();
});
