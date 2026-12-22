const capturePage=chrome.runtime.getURL('capture.html');
let opening:Promise<void>|undefined;
let grant:string|undefined;

chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(sender.id!==chrome.runtime.id||message?.type!=='snipak.authorize-screenshot'||
    typeof message.nonce!=='string'||!grant||message.nonce!==grant||
    sender.url?.split('#')[0]!==capturePage) return;
  grant=undefined;
  respond({approved:true});
});

export function runShortcut() {
  opening ??= openCapture().catch(()=>{}).finally(()=>{opening=undefined;});
}

async function openCapture() {
  const [existing]=(await chrome.runtime.getContexts({contextTypes:['TAB']}))
    .filter(context=>context.documentUrl?.split('#')[0]===capturePage&&context.tabId>=0);
  if(existing) {
    const tab=await chrome.tabs.update(existing.tabId,{active:true});
    if(tab) await chrome.windows.update(tab.windowId,{focused:true});
    return;
  }
  const nonce=crypto.randomUUID();
  grant=nonce;
  const tab=await chrome.tabs.create({url:capturePage+'#'+nonce});
  await chrome.windows.update(tab.windowId,{focused:true});
}
