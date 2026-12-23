import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {chromium} from 'playwright-core';
import {browserOptions} from '../tools/browser.mjs';
import {fixture} from '../tools/scenario.mjs';

const origin='http://localhost:47865';
async function open(browser,init) {
  const page=await browser.newPage({viewport:{width:1420,height:1050}});
  page.setDefaultTimeout(4500);
  if (init) await page.addInitScript(init);
  await page.route(origin+'/**',async route=>{
    const name=new URL(route.request().url()).pathname.slice(1)||'index.html';
    if(name==='fixture.png') {
      const data=fixture();
      return route.fulfill({contentType:'image/png',body:data});
    }
    if(name==='invalid.png') return route.fulfill({body:'not an image'});
    const formats={'index.html':'text/html','workspace.js':'text/javascript','boot.js':'text/javascript','style.css':'text/css'};
    if(!formats[name]) return route.abort();
    return route.fulfill({contentType:formats[name],body:await readFile('dist/unpacked/'+name)});
  });
  await page.goto(origin+'/');
  await page.locator('#status').getByText(/Workspace ready/).waitFor();
  return page;
}

async function drag(page,from,to) {
  await page.mouse.move(from.x,from.y);
  await page.mouse.down();
  await page.mouse.move(to.x,to.y,{steps:5});
  await page.mouse.up();
}
const middle=({x,y,width,height})=>({x:x+width/2,y:y+height/2});

test('packaged canvas supports drag, rotated resize, crop, text edit, zoom, pan and undo',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await open(browser);
    await page.locator('#files').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:fixture()});
    await page.locator('#status').getByText('Files imported.').waitFor();
    await page.getByText('Canvas settings',{exact:true}).click();
    const canvas=page.locator('#canvas-form');
    await canvas.getByLabel('Width').fill('12');
    await canvas.getByLabel('Height').fill('12');
    await canvas.getByRole('button',{name:'Apply canvas'}).click();
    await page.locator('#descr').getByText(/12 × 12/).waitFor();
    await page.locator('#status').getByText('Saved locally.').waitFor();
    const property=name=>page.locator('#properties').getByLabel(name,{exact:true});
    const revision=async()=>Number(await page.locator('#descr').getAttribute('data-revision'));
    const board=page.locator('#artboard');
    await page.getByRole('button',{name:'Zoom in'}).click();
    assert.equal(await page.locator('#zoom-level').innerText(),'125%');
    const scale=(await board.boundingBox()).width/12;
    const p=({x,y},box)=>({x:box.x+x*scale,y:box.y+y*scale});
    let box=await board.boundingBox();
    const before=await revision();
    await drag(page,p({x:2,y:2},box),p({x:4,y:3},box));
    await page.locator('#descr[data-revision="'+(before+1)+'"]').waitFor();
    assert.equal(await revision(),before+1);
    await page.locator('#status').getByText('Saved locally.').waitFor();
    assert.ok(Math.abs(Number(await property('X').inputValue())-2)<.05);
    assert.ok(Math.abs(Number(await property('Y').inputValue())-1)<.05);
    await page.keyboard.press('Control+z');
    await page.waitForFunction(()=>document.querySelector('#properties input[name=X]').value==='0');
    await page.locator('#status').getByText('Saved locally.').waitFor();
    await page.keyboard.press('Control+Shift+z');
    await page.waitForFunction(()=>Number(document.querySelector('#properties input[name=X]').value)>1);
    await page.waitForFunction(()=>document.querySelector('#status').textContent==='Saved locally.');
    const turn=middle(await page.locator('[data-editor-handle=turn]').boundingBox());
    box=await board.boundingBox();
    const pivot=p({x:4,y:3},box);
    await drag(page,turn,{x:pivot.x+(pivot.y-turn.y),y:pivot.y});
    await page.locator('#status').getByText('Saved locally.').waitFor();
    assert.ok(Math.abs(Number(await property('Rotation').inputValue())-90)<2);
    await page.waitForFunction(()=>document.querySelector('#status').textContent==='Saved locally.');
    const resize=middle(await page.locator('[data-editor-handle=resize][data-x="1"][data-y="1"]').boundingBox());
    await drag(page,resize,{x:resize.x,y:resize.y+scale});
    await page.locator('#status').getByText('Saved locally.').waitFor();
    assert.ok(Number(await property('Width').inputValue())>4.8);
    await page.waitForFunction(()=>document.querySelector('#status').textContent==='Saved locally.');
    await page.getByRole('button',{name:'Crop image'}).click();
    const beforeCrop=await revision();
    const crop=middle(await page.locator('[data-editor-handle=crop][data-x="-1"]').boundingBox());
    await drag(page,crop,{x:crop.x,y:crop.y+scale});
    await page.locator('#status').getByText('Saved locally.').waitFor();
    assert.ok(Number(await property('Source crop X').inputValue())>.5);
    assert.ok(Number(await property('Source crop width').inputValue())<3.5);
    assert.equal(await revision(),beforeCrop+1);
    await page.keyboard.press('Control+z');
    await page.locator('#status').getByText('Saved locally.').waitFor();
    assert.equal(await property('Source crop width').inputValue(),'4');
    await page.keyboard.press('Control+Shift+z');
    await page.locator('#status').getByText('Saved locally.').waitFor();
    assert.ok(Number(await property('Source crop width').inputValue())<3.5);
    const initial=await board.boundingBox();
    const beforePan=await revision();
    await page.getByRole('button',{name:'Pan',exact:true}).click();
    await drag(page,p({x:6,y:6},initial),p({x:7,y:6},initial));
    assert.ok((await board.boundingBox()).x>initial.x+scale/2);
    assert.equal(await revision(),beforePan);
    await page.getByRole('button',{name:'Pan',exact:true}).click();
    await page.locator('#view-trigger').click();
    await page.getByRole('button',{name:'Fit',exact:true}).click();
    // Add a text layer and move its numeric box into the small fixture canvas.
    await page.getByRole('button',{name:'Add text'}).click();
    await page.locator('#status').getByText('Saved locally.').waitFor();
    await property('Font size').fill('2');
    await property('Font size').press('Tab');
    await page.locator('#status').getByText('Text style saved locally.').waitFor();
    for(const [key,val] of [['X','1'],['Y','1'],['Width','6'],['Height','4']]) await property(key).fill(val);
    await page.locator('#properties').getByRole('button',{name:'Apply changes'}).click();
    await page.waitForFunction(()=>document.querySelector('#status').textContent==='Saved locally.');
    await page.locator('#drop').scrollIntoViewIfNeeded();
    const current=await board.boundingBox();
    const click={x:current.x+current.width/5,y:current.y+current.height/5};
    await page.mouse.dblclick(click.x,click.y);
    const inline=page.getByRole('textbox',{name:'Edit canvas text'});
    await inline.fill('Direct edit');
    await page.keyboard.press('Control+Enter');
    await page.locator('#layers').getByRole('button',{name:'Direct edit'}).waitFor();
    await page.waitForFunction(()=>document.querySelector('#status').textContent==='Saved locally.');
    const beforeText=await revision();
    const textFrom={x:current.x+current.width/4,y:current.y+current.height/4};
    await drag(page,textFrom,{x:textFrom.x+current.width/12,y:textFrom.y});
    await page.locator('#descr[data-revision="'+(beforeText+1)+'"]').waitFor();
    assert.equal(await revision(),beforeText+1);
    assert.ok(Number(await property('X').inputValue())>1.8);
  } finally {await browser.close();}
});

test('Ctrl+V and file drop import images into the packaged workspace',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await open(browser);
    await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin});
    await page.evaluate(async bytes=>{
      const png=new Blob([Uint8Array.from(bytes)],{type:'image/png'});
      await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
    },[...fixture()]);
    await page.locator('#drop').focus();
    await page.keyboard.press('Control+v');
    await page.locator('#status').getByText('Files imported.').waitFor();
    await page.getByText('Local images',{exact:true}).click();
    await page.getByText(/Image 1 · 4 × 4/).waitFor();
    await page.evaluate(bytes=>{
      const data=new DataTransfer();
      const blob=new Uint8Array(bytes.length+1);
      blob.set(bytes);
      data.items.add(new File([blob],'drop.png',{type:'image/png'}));
      document.querySelector('#drop').dispatchEvent(new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true}));
    },[...fixture()]);
    await page.getByText(/Image 2 · 4 × 4/).waitFor();
  } finally {await browser.close();}
});

test('native image menu adapter imports original bytes and reports denied and malformed sources',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await open(browser,()=>{
      const listeners={};
      const event=name=>({addListener(fn){if(name==='message') (listeners.message??=[]).push(fn);else listeners[name]=fn;}});
      window.menuTest={listeners,requests:[]};
      window.chrome={
        action:{onClicked:event('action')},commands:{onCommand:event('command')},
        runtime:{id:'snipar',getURL:path=>location.origin+'/'+path,
          onInstalled:event('install'),onMessage:event('message'),
          async getContexts(){return [{tabId:42,documentUrl:location.origin+'/index.html'}];},
          async sendMessage(data){for(const receive of listeners.message??[]) receive(data,{id:'snipar'});}
        },
        tabs:{async update(){return {windowId:2};}},
        windows:{async update(){}},
        contextMenus:{removeAll(fn){fn();},create(data,fn){window.menuTest.item=data;fn();},onClicked:event('menu')},
        scripting:{async executeScript(request){
          window.menuTest.requests.push({target:request.target,url:request.args[0]});
          if(request.args[0].endsWith('/denied.png')) throw new Error('Permission denied');
          return [{result:await request.func(...request.args)}];
        }}
      };
    });
    await page.addScriptTag({content:await readFile('dist/unpacked/worker.js','utf8')});
    const registration=await page.evaluate(()=>{window.menuTest.listeners.install();return window.menuTest.item;});
    assert.deepEqual(registration,{id:'send-image-to-snipar',title:'Send image to SNAPIK',contexts:['image']});
    const click=path=>page.evaluate(path=>window.menuTest.listeners.menu({
      menuItemId:'send-image-to-snipar',srcUrl:location.origin+path,frameId:5},{id:7}),path);
    await click('/fixture.png');
    await page.locator('#status').getByText(/Image sent to SNAPIK/).waitFor();
    await page.getByText('Local images',{exact:true}).click();
    await page.getByText(/Image 1 · 4 × 4/).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.menuTest.requests[0].target),{tabId:7,frameIds:[5]});
    const downloading=page.waitForEvent('download');
    page.once('dialog',dialog=>dialog.accept());
    await page.getByRole('button',{name:'Download original'}).click();
    assert.deepEqual(await readFile(await (await downloading).path()),fixture());
    await click('/denied.png');
    await page.locator('#status').getByText(/could not read the original/).waitFor();
    await click('/invalid.png');
    await page.locator('#status').getByText(/could not identify/).waitFor();
    assert.equal(await page.getByText(/Image 2 ·/).count(),0);
  } finally {await browser.close();}
});

test('outside artwork stays selectable and canvas top-left expansion is transactional',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await open(browser);
    await page.locator('#files').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:fixture()});
    await page.locator('#status').getByText('Files imported.').waitFor();
    const layers=page.locator('#layers');
    const edit=page.locator('#properties');
    await layers.getByRole('button',{name:'Image',exact:true}).click();
    await edit.getByLabel('X',{exact:true}).fill('-5');
    await edit.getByRole('button',{name:'Apply changes'}).click();
    await page.locator('#status').getByText('Saved locally.').waitFor();
    await page.locator('#view-trigger').click();
    await page.getByRole('button',{name:'Fit all layers'}).click();
    const board=await page.locator('#artboard').boundingBox();
    const scale=board.width/4;
    const outside={x:board.x-3*scale,y:board.y+scale};
    await page.mouse.click(outside.x,outside.y);
    assert.equal(await edit.getByLabel('X',{exact:true}).inputValue(),'-5');
    await page.getByText('Canvas settings',{exact:true}).click();
    await page.getByRole('button',{name:'Canvas Size'}).click();
    const corner=middle(await page.locator('[data-editor-handle=canvas][data-x="-1"][data-y="-1"]').boundingBox());
    await drag(page,corner,{x:corner.x-scale,y:corner.y-scale});
    await page.locator('#descr').getByText(/5 × 5/).waitFor();
    await page.locator('#status').getByText('Saved locally.').waitFor();
    assert.equal(await edit.getByLabel('X',{exact:true}).inputValue(),'-4');
    await page.keyboard.press('Control+z');
    await page.locator('#descr').getByText(/4 × 4/).waitFor();
    await page.locator('#status').getByText('Saved locally.').waitFor();
    assert.equal(await edit.getByLabel('X',{exact:true}).inputValue(),'-5');
    await page.getByRole('button',{name:'Fit canvas to layers'}).click();
    await page.locator('#status').getByText('Saved locally.').waitFor();
    assert.equal(await edit.getByLabel('X',{exact:true}).inputValue(),'0');
    await page.reload();
    await page.locator('#status').getByText(/Workspace ready/).waitFor();
    await page.locator('#descr').getByText(/4 × 4/).waitFor();
    await layers.getByRole('button',{name:'Image',exact:true}).click();
    assert.equal(await edit.getByLabel('X',{exact:true}).inputValue(),'0');
  } finally {await browser.close();}
});

test('brush and non-destructive eraser are independent undoable layers',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await open(browser);
    const canvas=await page.locator('#artboard').boundingBox();
    const start={x:canvas.x+canvas.width*.3,y:canvas.y+canvas.height*.4};
    const end={x:canvas.x+canvas.width*.6,y:start.y+15};
    await page.getByText('Drawing and selection',{exact:true}).click();
    await page.locator('#editor-tool').selectOption('brush');
    await drag(page,start,end);
    await page.locator('#layers').getByRole('button',{name:'Brush',exact:true}).waitFor();
    await page.locator('#status').getByText('Saved locally.').waitFor();
    await page.locator('#editor-tool').selectOption('eraser');
    const before=await page.locator('#descr').getAttribute('data-revision');
    await drag(page,{x:start.x+10,y:start.y},{x:start.x+25,y:start.y+6});
    await page.locator('#status').getByText('Saved locally.').waitFor();
    assert.notEqual(await page.locator('#descr').getAttribute('data-revision'),before);
    assert.equal(await page.locator('#layers .layer-name').count(),1);
    await page.locator('#editor-tool').selectOption('rectangle');
    await page.locator('#draw-fill').check();
    await drag(page,{x:end.x-20,y:end.y-20},{x:end.x+20,y:end.y+20});
    await page.locator('#layers').getByRole('button',{name:'Rectangle',exact:true}).waitFor();
    await page.locator('#status').getByText('Saved locally.').waitFor();
    await page.getByRole('button',{name:'Export',exact:true}).click();
    const saving=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download',exact:true}).click();
    const result=await saving;
    const bytes=await readFile(await result.path());
    const pixel=await page.evaluate(async bytes=>{
      const image=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
      const canvas=new OffscreenCanvas(image.width,image.height);
      const ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0);
      const bounds=[image.width,image.height];
      image.close();
      return {bounds,paint:[...ctx.getImageData(600,300,1,1).data],background:[...ctx.getImageData(10,10,1,1).data]};
    },[...bytes]);
    assert.deepEqual(pixel.bounds,[1000,700]);
    assert.notDeepEqual(pixel.paint,pixel.background);
    await page.locator('#status').getByText(/Downloaded/).waitFor();
    await page.getByRole('button',{name:'Undo',exact:true}).click();
    await page.locator('#layers').getByRole('button',{name:'Rectangle',exact:true}).waitFor({state:'detached'});
  } finally {await browser.close();}
});

test('selection bounds constrain fill and can resize the document',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await open(browser);
    const board=await page.locator('#artboard').boundingBox();
    const a={x:board.x+board.width*.2,y:board.y+board.height*.2};
    const b={x:board.x+board.width*.5,y:board.y+board.height*.5};
    await page.getByText('Drawing and selection',{exact:true}).click();
    await page.locator('#editor-tool').selectOption('ellipse-select');
    await drag(page,a,b);
    await page.locator('.marquee').waitFor();
    await page.locator('#editor-tool').selectOption('fill');
    const c={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    await page.mouse.click(c.x,c.y);
    await page.locator('#status').getByText('Added a fill layer.').waitFor();
    await page.getByRole('button',{name:'Export',exact:true}).click();
    const saved=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download',exact:true}).click();
    const bytes=await readFile(await (await saved).path());
    const colors=await page.evaluate(async bytes=>{
      const image=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
      const canvas=new OffscreenCanvas(image.width,image.height);
      const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);image.close();
      return [[350,245],[201,141],[10,10]].map(([x,y])=>[...ctx.getImageData(x,y,1,1).data]);
    },[...bytes]);
    assert.deepEqual(colors,[[99,80,223,255],[255,255,255,255],[255,255,255,255]]);
    await page.locator('#status').getByText(/Downloaded/).waitFor();
    await page.getByRole('button',{name:'Set canvas to selection'}).click();
    await page.locator('#status').getByText('Saved locally.').waitFor();
    const desc=await page.locator('#descr').innerText();
    const sizes=desc.match(/(\d+) × (\d+)/).slice(1).map(Number);
    assert.ok(Math.abs(sizes[0]-300)<=3&&Math.abs(sizes[1]-210)<=3,desc);
  } finally {await browser.close();}
});
