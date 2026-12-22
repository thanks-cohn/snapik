let openingWorkspace;
const workspaceUrl = chrome.runtime.getURL('index.html');

async function openWorkspace() {
  const [workspace] = await chrome.runtime.getContexts({contextTypes:['TAB'],documentUrls:[workspaceUrl]});
  if (workspace && workspace.tabId >= 0) {
    try {
      const tab = await chrome.tabs.update(workspace.tabId,{active:true});
      if (tab) await chrome.windows.update(tab.windowId,{focused:true});
      return;
    } catch (error) {
      // A workspace can close between lookup and activation. Verify before opening a replacement.
      const remaining = await chrome.runtime.getContexts({contextTypes:['TAB'],documentUrls:[workspaceUrl]});
      if (remaining.some(context=>context.tabId === workspace.tabId)) throw error;
    }
  }
  await chrome.tabs.create({url:workspaceUrl});
}

chrome.action.onClicked.addListener(() => {
  openingWorkspace ??= openWorkspace().catch(error=>console.error('Could not open Snipar workspace',error))
    .finally(()=>{openingWorkspace=undefined;});
});
