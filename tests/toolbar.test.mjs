import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

test('packaged toolbar opens one workspace and focuses an existing workspace',async()=>{
  const source=await readFile('dist/unpacked/worker.js','utf8');
  const workspaceUrl='chrome-extension://snipar/index.html';
  const calls=[];
  const errors=[];
  let click,command;
  let workspace;
  const event={addListener(){}};
  const chrome={
    contextMenus:{onClicked:event},commands:{onCommand:{addListener(listener){command=listener;}}},
    action:{onClicked:{addListener(listener){click=listener;}}},
    runtime:{
      onInstalled:event,onMessage:event,
      getURL(path){return 'chrome-extension://snipar/'+path;},
      async getContexts(query){
        assert.equal(query.contextTypes.join(','),'TAB');
        return workspace ? [workspace] : [];
      }
    },
    tabs:{
      async create({url}){calls.push(['open',url]);workspace={tabId:42,windowId:7,documentUrl:workspaceUrl};},
      async update(id,{active}){calls.push(['activate',id,active]);return workspace;}
    },
    windows:{async create(details){calls.push(['popup',details.type,details.url.startsWith('chrome-extension://snipar/capture.html#')]);},async update(id,{focused}){calls.push(['focus',id,focused]);}}
  };
  runInNewContext(source,{chrome,crypto,console:{error:(...args)=>errors.push(args)}});
  click();
  click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[['open',workspaceUrl]]);
  click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[['open',workspaceUrl],['activate',42,true],['focus',7,true]]);
  command('capture-screen');
  command('capture-screen');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls.slice(3),[['popup','popup',true]]);
  assert.deepEqual(errors,[]);
});

test('shortcut page saves once before opening a bound editor and cancels without another tab',async()=>{
  const {chromium}=await import('playwright-core');
  const {browserOptions}=await import('../tools/browser.mjs');
  const browser=await chromium.launch(browserOptions());
  const origin='http://localhost:47849';
  try {
    const context=await browser.newContext();
    await context.addInitScript(()=>{
      const cancelled=location.search.includes('cancel');
      window.qualification={events:[],tabs:[],closed:false};
      window.close=()=>{window.qualification.closed=true;};
      window.chrome={
        runtime:{getURL:path=>location.origin+'/'+path,async sendMessage(message){
          if(message.type==='snipak.authorize-screenshot') return {approved:true};
          window.qualification.events.push(message.notice);
        }},
        desktopCapture:{
          chooseDesktopMedia(sources,callback){
            window.qualification.sources=sources;
            queueMicrotask(()=>{callback(cancelled?'':'disposable-token');callback('ignored-duplicate');});
            return 7;
          },cancelChooseDesktopMedia(){}
        },
        windows:{async getAll(){return [{id:1,focused:true}];},async update(){}},
        tabs:{async create(details){window.qualification.tabs.push(details);}}
      };
      navigator.mediaDevices.getUserMedia=async constraints=>{
        window.qualification.audio=constraints.audio;
        const source=document.createElement('canvas');source.width=4;source.height=4;
        const drawing=source.getContext('2d');
        const stream=source.captureStream(24);
        const track=stream.getVideoTracks()[0];
        window.qualification.track=track;
        const timer=setInterval(()=>{
          if(track.readyState==='ended'){clearInterval(timer);return;}
          drawing.fillStyle='#6557dc';drawing.fillRect(0,0,4,4);
        },20);
        return stream;
      };
    });
    const page=await context.newPage();
    await page.route(origin+'/**',async route=>{
      const name=new URL(route.request().url()).pathname.slice(1)||'capture.html';
      if(!/^(?:capture\.html|capture-document\.js|style\.css)$/.test(name)) return route.abort();
      const types={'capture.html':'text/html','capture-document.js':'text/javascript','style.css':'text/css'};
      return route.fulfill({contentType:types[name],body:await readFile('dist/unpacked/'+name)});
    });
    await page.goto(origin+'/capture.html?cancel#test');
    await page.waitForFunction(()=>window.qualification.closed);
    const cancelled=await page.evaluate(()=>window.qualification);
    assert.deepEqual(cancelled.tabs,[]);
    assert.deepEqual(cancelled.events,['capture-cancelled']);
    await page.goto(origin+'/capture.html#test');
    await page.waitForFunction(()=>window.qualification.closed);
    const accepted=await page.evaluate(async()=>{
      const {tabs,events,track,sources,audio}=window.qualification;
      const req=indexedDB.open('snipar-local',1);
      const database=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=reject;});
      const q=database.transaction('workspace').objectStore('workspace').get('current');
      const persisted=await new Promise((resolve,reject)=>{q.onsuccess=()=>resolve(q.result);q.onerror=reject;});
      return {tabs,events,sources,audio,ended:track.readyState,stored:persisted.document,
        previous:persisted.additionalProjects.workspace.project.layers.length};
    });
    assert.deepEqual(accepted.sources,['screen','window']);
    assert.equal(accepted.audio,false);
    assert.equal(accepted.ended,'ended');
    assert.deepEqual(accepted.events,['sent']);
    assert.equal(accepted.tabs.length,1);
    assert.equal(new URL(accepted.tabs[0].url).searchParams.get('project'),accepted.stored.id);
    assert.equal(accepted.previous,0);
  } finally {await browser.close();}
});
