const capturePage=chrome.runtime.getURL('capture.html');
let opening:Promise<void>|undefined;
let grant:{nonce:string;expires:number}|undefined;

chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(sender.id!==chrome.runtime.id||message?.type!=='snipak.authorize-screenshot'||
    typeof message.nonce!=='string'||!grant||message.nonce!==grant.nonce||Date.now()>grant.expires||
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
  grant={nonce,expires:Date.now()+10_000};
  await chrome.windows.create({url:capturePage+'#'+nonce,type:'popup',focused:true,width:460,height:305});

}
