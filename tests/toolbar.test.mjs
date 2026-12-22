import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

test('packaged toolbar opens one workspace and focuses an existing workspace',async()=>{
  const source=await readFile('dist/unpacked/worker.js','utf8');
  const workspaceUrl='chrome-extension://snipar/index.html';
  const calls=[];
  const errors=[];
  let click;
  let workspace;
  const event={addListener(){}};
  const chrome={
    contextMenus:{onClicked:event},
    action:{onClicked:{addListener(listener){click=listener;}}},
    runtime:{
      onInstalled:event,
      getURL(path){assert.equal(path,'index.html');return workspaceUrl;},
      async getContexts(query){
        assert.equal(query.contextTypes.join(','),'TAB');
        return workspace ? [workspace] : [];
      }
    },
    tabs:{
      async create({url}){calls.push(['open',url]);workspace={tabId:42,windowId:7,documentUrl:workspaceUrl};},
      async update(id,{active}){calls.push(['activate',id,active]);return workspace;}
    },
    windows:{async update(id,{focused}){calls.push(['focus',id,focused]);}}
  };
  runInNewContext(source,{chrome,console:{error:(...args)=>errors.push(args)}});
  click();
  click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[['open',workspaceUrl]]);
  click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[['open',workspaceUrl],['activate',42,true],['focus',7,true]]);
  assert.deepEqual(errors,[]);
});
