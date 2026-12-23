import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import test from 'node:test';
import {chromium} from 'playwright-core';
import {browserOptions} from '../tools/browser.mjs';

const origin='http://localhost:48663';
const profiles=['unpacked','unpacked-dev'];
const evidence=process.env.SNAPIK_CANVAS_EVIDENCE;
const packages=process.env.SNAPIK_CANVAS_DIST??'dist';
async function open(context,profile,path='/') {
  const page=await context.newPage();
  page.setDefaultTimeout(3500);
  await page.route(origin+'/**',route=>{
    const name=new URL(route.request().url()).pathname.slice(1)||'index.html';
    const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2'}[name.slice(name.lastIndexOf('.'))];
    return type&&/^[\w./-]+$/.test(name)?route.fulfill({contentType:type,path:packages+'/'+profile+'/'+name}):route.abort();
  });
  await page.goto(origin+path);
  await page.locator('#status').getByText(/Workspace ready/).waitFor();
  return page;
}
async function landscape(page) {
  const data=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=320;
    const context=canvas.getContext('2d');
    context.fillStyle='#ff0000';context.fillRect(0,0,320,320);
    context.fillStyle='#0000ff';context.fillRect(320,0,320,320);
    return canvas.toDataURL().split(',')[1];
  });
  const bytes=Buffer.from(data,'base64');
  await page.locator('#files').setInputFiles({name:'landscape.png',mimeType:'image/png',buffer:bytes});
  await page.locator('#status').getByText('Files imported.').waitFor();
  return bytes;
}
const saved=page=>page.locator('#status').getByText('Saved locally.',{exact:true}).waitFor();
const property=(page,name)=>page.locator('#properties').getByLabel(name,{exact:true});
const bounds=page=>page.locator('#artboard').boundingBox();
const pos=(box,x,y)=>({x:box.x+box.width*x,y:box.y+box.height*y});
async function drag(page,from,to) {
  await page.mouse.move(from.x,from.y);await page.mouse.down();
  await page.mouse.move(to.x,to.y,{steps:6});await page.mouse.up();
}
async function makeComposition(page,name) {
  await page.locator('#file-trigger').click();
  await page.locator('#new-project').click();
  await page.getByLabel('Composition name').fill(name);
  await page.locator('#project-dialog').getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('tab',{name,exact:true,selected:true}).waitFor();
  await saved(page);
}
async function observe(page) {
  await page.evaluate(()=>{
    window.canvasQualification=[];
    for(const type of ['pointerdown','gotpointercapture','pointerup','lostpointercapture','click','dblclick','focusin','keydown','beforeinput','input','compositionstart','compositionend']) {
      document.addEventListener(type,event=>{
        if(!event.target.closest('#drop'))return;
        window.canvasQualification.push({type,target:event.target.id||event.target.dataset.editorHandle||event.target.tagName,
          focus:document.activeElement.id,revision:document.querySelector('#descr').dataset.revision,
          ...(event.key?{key:event.key}:{}),...(event.inputType?{inputType:event.inputType}:{})});
      },true);
    }
  });
}
async function record(page,name) {
  if(!evidence)return;
  await mkdir(evidence,{recursive:true});
  await page.screenshot({path:evidence+'/'+name+'.png'});
  const trace=await page.evaluate(()=>({
    events:window.canvasQualification,
    status:document.querySelector('#status').textContent,
    dimensions:document.querySelector('#descr').textContent,
    revision:Number(document.querySelector('#descr').dataset.revision),
    selected:document.querySelector('#layers [aria-pressed=true]')?.textContent??null,
    activeTab:document.querySelector('#project-tabs [aria-selected=true]')?.textContent??null,
    textEditor:document.querySelector('#direct-text').matches('dialog')?
      document.querySelector('#direct-text').open:!document.querySelector('#direct-text').hidden,
    textValue:(document.querySelector('#direct-text textarea')??document.querySelector('#direct-text')).value,
    focus:document.activeElement.id||document.activeElement.tagName,
    devicePixelRatio
  }));
  await writeFile(evidence+'/'+name+'.json',JSON.stringify(trace,null,2)+'\n');
}

for(const profile of profiles) {
  test(profile+' rotates a directly selected landscape without clipping and writes oriented PNG pixels',async()=>{
    const browser=await chromium.launch(browserOptions());
    try {
      const context=await browser.newContext({viewport:{width:1320,height:900},deviceScaleFactor:2});
      const page=await open(context,profile);
      const input=await landscape(page);
      await observe(page);
      const box=await bounds(page);
      const outside=pos(box,.5,.5);
      await page.mouse.click(box.x+box.width*.2,box.y-18);
      assert.equal(await page.locator('#layers [aria-pressed=true]').count(),0);
      await page.mouse.click(outside.x,outside.y);
      assert.equal(await page.locator('#layers [aria-pressed=true]').textContent(),'Image');
      await page.locator('#turn-right').click();
      await saved(page);
      await record(page,profile+'-rotation');
      assert.equal(await page.locator('#descr').textContent(),'320 × 640 px');
      await page.locator('#undo').click();await saved(page);
      assert.equal(await page.locator('#descr').textContent(),'640 × 320 px');
      await page.locator('#redo').click();await saved(page);
      assert.equal(await page.locator('#descr').textContent(),'320 × 640 px');
      await page.reload();await page.locator('#status').getByText(/Workspace ready/).waitFor();
      await page.getByRole('button',{name:'Export',exact:true}).click();
      const download=page.waitForEvent('download');
      await page.getByRole('button',{name:'Download',exact:true}).click();
      const bytes=await readFile(await (await download).path());
      assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[320,640]);
      const colors=await page.evaluate(async bytes=>{
        const bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
        const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
        const context=canvas.getContext('2d');context.drawImage(bitmap,0,0);bitmap.close();
        return [40,600].map(y=>Array.from(context.getImageData(160,y,1,1).data));
      },[...bytes]);
      assert.deepEqual(colors,[[255,0,0,255],[0,0,255,255]]);
      await page.getByText('Local images',{exact:true}).click();
      const original=page.waitForEvent('download');
      page.once('dialog',dialog=>dialog.accept());
      await page.getByRole('button',{name:'Download original',exact:true}).click();
      const unchanged=await readFile(await (await original).path());
      assert.deepEqual(unchanged,input);
    } finally {await browser.close();}
  });

  test(profile+' starts live text with the keyboard and leaves the next composition interactive',async()=>{
    const browser=await chromium.launch(browserOptions());
    try {
      const context=await browser.newContext({viewport:{width:1440,height:980}});
      const page=await open(context,profile);
      await landscape(page);
      await observe(page);
      await page.getByRole('button',{name:'Add text',exact:true}).click();
      await saved(page);
      await record(page,profile+'-add-text');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'direct-text');
      const edit=page.getByRole('textbox',{name:'Edit canvas text'});
      await page.keyboard.type('Hello');
      await page.keyboard.press('Enter');await page.keyboard.type('world');
      await page.keyboard.press('Home');await page.keyboard.type('canvas ');
      assert.equal(await edit.inputValue(),'Hello\ncanvas world');
      assert.equal(await page.locator('#save').getAttribute('data-dirty'),'');
      await page.keyboard.press('Control+s');await saved(page);
      assert.equal(await edit.isVisible(),false);
      const b=await bounds(page);
      const target=pos(b,.12,.12);
      await page.mouse.dblclick(target.x,target.y);
      await edit.waitFor();
      assert.equal(await edit.inputValue(),'Hello\ncanvas world');
      await page.keyboard.press('Control+a');
      await page.keyboard.insertText('日本語');
      await page.keyboard.press('Escape');
      await page.getByRole('button',{name:'Hello canvas world'}).waitFor();
      await makeComposition(page,'Next canvas');
      await landscape(page);
      const next=await bounds(page);
      await page.getByRole('button',{name:'Zoom in'}).click();
      const zoomed=await bounds(page);
      assert.ok(zoomed.width>next.width);
      await drag(page,pos(zoomed,.55,.55),pos(zoomed,.65,.6));
      await saved(page);
      assert.ok(Number(await property(page,'X').inputValue())>60);
      await record(page,profile+'-text-and-drag');
    } finally {await browser.close();}
  });
}

test('a real drag in an older tab survives another composition’s revision',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext({viewport:{width:1180,height:950}});
    const page=await open(context,'unpacked-dev');
    await landscape(page);
    await makeComposition(page,'Another canvas');
    const anotherUrl=new URL(page.url());
    const other=await open(context,'unpacked-dev',anotherUrl.pathname+anotherUrl.search);
    await page.getByRole('tab',{name:'Untitled'}).click();await saved(page);
    await landscape(other);
    await observe(page);
    const box=await bounds(page);
    await drag(page,pos(box,.4,.4),pos(box,.5,.45));
    await page.waitForFunction(()=>document.querySelector('#status').textContent!=='Working…');
    await record(page,'scoped-drag');
    assert.equal(await page.locator('#status').textContent(),'Saved locally.');
    assert.ok(Number(await property(page,'X').inputValue())>60);
    await other.reload();await other.locator('#status').getByText(/Workspace ready/).waitFor();
    assert.equal(await other.locator('#layers .layer-name').count(),1);
  } finally {await browser.close();}
});

test('the last composition can close, import, reopen and close again without a browser refresh',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext({viewport:{width:1320,height:950}});
    const page=await open(context,'unpacked-dev');
    await landscape(page);
    await observe(page);
    const original=new URL(page.url()).searchParams.get('project');
    await page.getByRole('button',{name:'Close Untitled',exact:true}).click();
    await record(page,'final-close');
    assert.equal(await page.locator('#project-tabs [aria-selected=true]').count(),0);
    assert.equal(await page.locator('#workspace').isVisible(),true);
    await landscape(page);
    const imported=new URL(page.url()).searchParams.get('project');
    assert.notEqual(imported,original);
    assert.equal(await page.locator('#layers .layer-name').count(),1);
    await page.locator('#file-trigger').click();
    await page.locator('#project-picker').selectOption(original);await saved(page);
    assert.equal(await page.locator('#layers .layer-name').count(),1);
    await page.getByRole('button',{name:'Close Untitled',exact:true}).click();
    await saved(page);
    assert.equal(new URL(page.url()).searchParams.get('project'),imported);
    await page.locator('#project-tabs button[aria-label^=Close]').click();
    await page.getByRole('button',{name:'Add text',exact:true}).click();
    await saved(page);
    assert.notEqual(new URL(page.url()).searchParams.get('project'),imported);
    assert.equal(await page.evaluate(()=>document.activeElement.tagName),'TEXTAREA');
    await page.keyboard.type('A fresh view');
    await page.keyboard.press('Control+s');await saved(page);
    await page.getByRole('button',{name:'A fresh view',exact:true}).waitFor();
    for(let cycle=0;cycle<2;cycle++) {
      await page.locator('#project-tabs button[aria-label^=Close]').click();
      await page.locator('#file-trigger').click();
      await page.locator('#project-picker').selectOption(original);await saved(page);
      assert.equal(await page.locator('#layers .layer-name').count(),1);
    }
    await page.locator('#project-tabs button[aria-label^=Close]').click();
    await makeComposition(page,'Created from empty workspace');
    const newId=new URL(page.url()).searchParams.get('project');
    await page.locator('#project-tabs button[aria-label^=Close]').click();
    await page.reload();await page.locator('#status').getByText(/Workspace ready/).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('project'),newId);
    await page.getByRole('tab',{name:'Created from empty workspace',selected:true}).waitFor();
  } finally {await browser.close();}
});

test('typography color updates text directly and survives history, reload and PNG export',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext({viewport:{width:1440,height:980}});
    const page=await open(context,'unpacked-dev');
    await landscape(page);
    await page.getByRole('button',{name:'Add text',exact:true}).click();await saved(page);
    await observe(page);
    // Change the original color swatch with no Properties Apply.
    await property(page,'Color').fill('#00ff00');
    await record(page,'typography-color');
    await page.locator('#status').getByText('Text style saved locally.').waitFor();
    await page.locator('#undo').click();await saved(page);
    assert.equal(await property(page,'Color').inputValue(),'#151925');
    await page.locator('#redo').click();await saved(page);
    assert.equal(await property(page,'Color').inputValue(),'#00ff00');
    await page.reload();await page.locator('#status').getByText(/Workspace ready/).waitFor();
    await page.getByRole('button',{name:'Text',exact:true}).click();
    assert.equal(await property(page,'Color').inputValue(),'#00ff00');
    await page.getByRole('button',{name:'Export',exact:true}).click();
    const pending=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download',exact:true}).click();
    const bytes=await readFile(await (await pending).path());
    const count=await page.evaluate(async content=>{
      const image=await createImageBitmap(new Blob([new Uint8Array(content)],{type:'image/png'}));
      const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
      const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);image.close();
      const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
      let count=0;
      for(let i=0;i<data.length;i+=4)if(data[i]===0&&data[i+1]===255&&data[i+2]===0&&data[i+3]===255)count++;
      return count;
    },[...bytes]);
    assert.ok(count>20,'rendered PNG must contain opaque green text pixels');
  } finally {await browser.close();}
});

test('locked, hidden and overlapping artwork keeps stacking and keyboard handle behavior',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext({viewport:{width:1440,height:980},deviceScaleFactor:1.25});
    const page=await open(context,'unpacked-dev');
    await landscape(page);
    await observe(page);
    await page.getByRole('button',{name:'Add text',exact:true}).click();await saved(page);
    await page.keyboard.press('Escape');
    const box=await bounds(page);
    const overlap=pos(box,.25,.25);
    await page.mouse.click(overlap.x,overlap.y);
    const selected=page.locator('#layers [aria-pressed=true]');
    assert.equal(await selected.textContent(),'Text');
    await property(page,'Locked').check();
    await page.locator('#properties').getByRole('button',{name:'Apply changes'}).click();await saved(page);
    const revision=await page.locator('#descr').getAttribute('data-revision');
    await drag(page,overlap,pos(box,.3,.3));
    assert.equal(await selected.textContent(),'Text · Locked');
    assert.equal(await page.locator('#descr').getAttribute('data-revision'),revision);
    assert.equal(await page.getByRole('button',{name:'Rotate selected artwork'}).count(),0);
    await property(page,'Locked').uncheck();
    await page.locator('#properties').getByRole('button',{name:'Apply changes'}).click();await saved(page);
    await property(page,'Visible').uncheck();
    await page.locator('#properties').getByRole('button',{name:'Apply changes'}).click();await saved(page);
    await page.mouse.click(overlap.x,overlap.y);
    assert.equal(await selected.textContent(),'Image');
    const handle=page.getByRole('button',{name:'Resize selected artwork bottom right'});
    await handle.focus();await page.keyboard.press('Shift+ArrowRight');await saved(page);
    assert.equal(await property(page,'Width').inputValue(),'650');
    assert.equal(await page.locator('#descr').textContent(),'650 × 320 px');
    await page.locator('#undo').click();await saved(page);
    assert.equal(await page.locator('#descr').textContent(),'640 × 320 px');
    await page.getByText('Canvas settings',{exact:true}).click();
    await page.getByRole('button',{name:'Canvas Size',exact:true}).click();
    const canvasEdge=page.getByRole('button',{name:'Resize canvas left',exact:true});
    const edge=await canvasEdge.boundingBox();
    const from=pos(edge,.5,.5);
    await drag(page,from,{x:from.x-20,y:from.y});
    await saved(page);
    assert.ok(parseInt(await page.locator('#descr').textContent(),10)>640);
    assert.ok(Number(await property(page,'X').inputValue())>0);
    await record(page,'stacking-and-manual-canvas');
  } finally {await browser.close();}
});

test('all typography controls save through the live text target without discarding its native input',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext({viewport:{width:1440,height:980}});
    const page=await open(context,'unpacked-dev');
    await landscape(page);
    await page.getByRole('button',{name:'Add text',exact:true}).click();await saved(page);
    const editor=page.getByRole('textbox',{name:'Edit canvas text'});
    await page.keyboard.type('In progress');
    const color=property(page,'Color');
    await color.focus();
    await color.fill('#0055bb');
    await page.locator('#status').getByText('Text style saved locally.').waitFor();
    assert.equal(await editor.inputValue(),'In progress');
    assert.equal(await editor.evaluate(element=>element.style.color),'rgb(0, 85, 187)');
    await editor.focus();
    await page.keyboard.press('End');
    await page.keyboard.type('...');
    await page.keyboard.press('Control+s');await saved(page);
    await page.getByRole('button',{name:'In progress...'}).waitFor();
    for(const [name,value] of [['Font size','42'],['Weight','700'],['Letter spacing','2'],['Line height','1.5']]) {
      const control=property(page,name);
      await control.fill(value);await control.press('Tab');
      await page.locator('#status').getByText('Text style saved locally.').waitFor();
    }
    await property(page,'Alignment').selectOption('center');
    await page.locator('#status').getByText('Text style saved locally.').waitFor();
    for(const name of ['Italic','Outline','Shadow']) {
      await property(page,name).check();
      await page.locator('#status').getByText('Text style saved locally.').waitFor();
    }
    await property(page,'Outline color').fill('#ffffff');
    await property(page,'Shadow color').fill('#222222');
    await page.locator('#status').getByText('Text style saved locally.').waitFor();
    await page.getByLabel('Font family',{exact:true}).selectOption('preset:inter');
    await page.locator('#status').getByText('Font applied and saved locally.').waitFor();
    await page.reload();await page.locator('#status').getByText(/Workspace ready/).waitFor();
    await page.getByRole('button',{name:'In progress...'}).click();
    for(const [name,value] of [['Color','#0055bb'],['Font size','42'],['Weight','700'],['Letter spacing','2'],
      ['Line height','1.5'],['Alignment','center'],['Outline color','#ffffff'],['Shadow color','#222222']]) {
      assert.equal(await property(page,name).inputValue(),value);
    }
    for(const name of ['Italic','Outline','Shadow'])assert.equal(await property(page,name).isChecked(),true);
    assert.equal(await page.getByLabel('Font family',{exact:true}).inputValue(),'preset:inter');
  } finally {await browser.close();}
});

test('an open but untouched text edit cannot block direct interaction after switching compositions',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext({viewport:{width:1440,height:980}});
    const page=await open(context,'unpacked-dev');
    await landscape(page);
    await page.getByRole('button',{name:'Add text',exact:true}).click();await saved(page);
    await page.keyboard.press('Escape');
    await makeComposition(page,'Other artwork');await landscape(page);
    await page.getByRole('tab',{name:'Untitled',exact:true}).click();await saved(page);
    await observe(page);
    const original=await bounds(page);
    const hit=pos(original,.2,.2);
    await page.mouse.dblclick(hit.x,hit.y);
    await page.waitForFunction(()=>document.activeElement.tagName==='TEXTAREA');
    await page.getByRole('tab',{name:'Other artwork',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#status').textContent!=='Working…');
    await record(page,'switch-with-open-editor');
    assert.equal(await page.locator('#status').textContent(),'Saved locally.');
    const box=await bounds(page);
    await drag(page,pos(box,.56,.56),pos(box,.62,.63));
    await page.waitForFunction(()=>document.querySelector('#status').textContent!=='Working…');
    await record(page,'switch-with-open-editor');
    assert.equal(await page.locator('#layers [aria-pressed=true]').textContent(),'Image');
    assert.ok(Number(await property(page,'X').inputValue())>35);
  } finally {await browser.close();}
});

test('a stale gesture on the same composition is rejected and the next gesture can proceed',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext({viewport:{width:1440,height:980}});
    const first=await open(context,'unpacked-dev');await landscape(first);
    const other=await open(context,'unpacked-dev','/?project=workspace');
    let box=await bounds(other);
    await drag(other,pos(box,.5,.5),pos(box,.56,.56));await saved(other);
    box=await bounds(first);
    await drag(first,pos(box,.52,.54),pos(box,.66,.62));
    await first.locator('#status').getByText(/This composition changed in another view/).waitFor();
    const x=Number(await property(first,'X').inputValue());
    assert.ok(x>36&&x<41);
    box=await bounds(first);
    await drag(first,pos(box,.52,.54),pos(box,.66,.62));await saved(first);
    assert.ok(Number(await property(first,'X').inputValue())>120);
  } finally {await browser.close();}
});

test('keyboard activation of existing text does not type a newline',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext({viewport:{width:1440,height:980}});
    const page=await open(context,'unpacked-dev');
    await landscape(page);
    await page.getByRole('button',{name:'Add text',exact:true}).click();await saved(page);
    await page.keyboard.press('Escape');
    await observe(page);
    await page.locator('#drop').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement.tagName==='TEXTAREA');
    await record(page,'keyboard-text-entry');
    assert.equal(await page.evaluate(()=>document.activeElement.value),'Text');
  } finally {await browser.close();}
});
