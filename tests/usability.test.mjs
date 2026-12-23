import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import test from 'node:test';
import {chromium} from 'playwright-core';
import {browserOptions} from '../tools/browser.mjs';
import {fixture} from '../tools/scenario.mjs';

const site='http://localhost:47839';
async function pageFor(context,profile='unpacked') {
  const page=await context.newPage();
  await page.route(site+'/**',async route=>{
    const path=new URL(route.request().url()).pathname.slice(1)||'index.html';
    if(!/^(?:index\.html|workspace\.js|boot\.js|style\.css|icons\/layer-grabber\.png|fonts\/[\w/-]+\.woff2)$/.test(path)) return route.abort();
    const mime=path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.png')?'image/png':
      path.endsWith('woff2')?'font/woff2':'text/html';
    return route.fulfill({contentType:mime,body:await readFile('dist/'+profile+'/'+path)});
  });
  await page.goto(site);
  await page.locator('#status').getByText(/Workspace ready/).waitFor();
  return page;
}
async function importImage(page) {
  await page.locator('#files').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:fixture()});
  await page.locator('#status').getByText(/Files imported/).waitFor();
}
async function newComposition(page,name) {
  await page.locator('#file-trigger').click();
  await page.locator('#new-project').click();
  await page.getByLabel('Composition name').fill(name);
  await page.locator('#project-dialog').getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('tab',{name,exact:true}).waitFor();
}
const saved=page=>page.locator('#status').getByText('Saved locally.').waitFor();

test('both profiles have coherent controls across responsive breakpoints and themes',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const root=process.env.SNAPIK_SCREENSHOTS;
    if(root) await mkdir(root,{recursive:true});
    for(const profile of ['unpacked','unpacked-dev']) {
      const context=await browser.newContext();
      const page=await pageFor(context,profile);
      await page.getByText('Custom fonts',{exact:true}).click();
      await page.evaluate(()=>{
        document.querySelector('.font-import').firstChild.textContent='Import custom fonts with long file names · Premium';
      });
      for(const colorScheme of ['light','dark']) {
        await page.emulateMedia({colorScheme});
        for(const width of [1920,1440,1024,900,899,768,550,549,375]) {
          await page.setViewportSize({width,height:880});
          const result=await page.evaluate(()=>{
            const label=document.querySelector('.font-import');
            const importImage=document.querySelector('.import-action');
            const save=document.querySelector('#save');
            const ids=Array.from(document.querySelectorAll('[id]')).map(element=>element.id);
            return {fragment:label.getClientRects().length,wide:document.documentElement.scrollWidth>innerWidth,
              minRight:innerWidth-Math.max(importImage.getBoundingClientRect().right,save.getBoundingClientRect().right),
              duplicate:ids.length!==new Set(ids).size};
          });
          assert.equal(result.wide,false,profile+' '+colorScheme+' width '+width);
          assert.equal(result.fragment,1);
          assert.equal(result.duplicate,false);
          assert.ok(result.minRight>=-1);
          await page.locator('#file-trigger').click();
          await page.locator('#file-menu').waitFor();
          await page.waitForFunction(()=>{
            const b=document.querySelector('#file-menu').getBoundingClientRect();
            return b.width>0&&b.x>=0&&b.right<=innerWidth+.5&&b.y>=0&&b.bottom<=innerHeight+.5;
          });
          await page.keyboard.press('Escape');
          assert.equal(await page.locator('#file-menu').isVisible(),false);
          if(root&&profile==='unpacked'&&colorScheme==='light'&&[1440,768,375].includes(width)) {
            await page.screenshot({path:root+'/after-'+width+'.png',fullPage:true});
          }
        }
      }
      await context.close();
    }
  } finally {await browser.close();}
});

test('scoped views keep history and Save isolated across two live browser tabs',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext();
    const first=await pageFor(context);
    await importImage(first);
    const original=new URL(first.url()).searchParams.get('project');
    assert.equal(original,'workspace');
    await newComposition(first,'Second composition');
    const secondId=new URL(first.url()).searchParams.get('project');
    const second=await pageFor(context);
    await second.goto(site+'/?project='+secondId);
    await second.locator('#status').getByText(/Workspace ready/).waitFor();
    await first.getByRole('tab',{name:'Untitled'}).click();
    await saved(first);
    await first.locator('#layers .layer-name').first().click();
    await first.locator('#properties input[name=X]').fill('6');
    await second.getByRole('button',{name:'Add text',exact:true}).click();
    await saved(second);
    await first.locator('#save').click();
    await first.locator('#status').getByText(/workspace changed/i).waitFor();
    assert.equal(await first.locator('#properties input[name=X]').inputValue(),'6');
    await first.locator('#file-trigger').click();
    await first.locator('#refresh').click();
    await first.locator('#status').getByText('Workspace refreshed.').waitFor();
    await first.locator('#drop').focus();
    await first.keyboard.press('Control+s');
    await saved(first);
    assert.equal(await first.locator('#properties input[name=X]').inputValue(),'6');
    await first.getByRole('button',{name:'Close Untitled',exact:true}).click();
    await first.getByRole('tab',{name:'Second composition'}).waitFor();
    await first.locator('#file-trigger').click();
    await first.locator('#project-picker').selectOption('workspace');
    await first.getByRole('tab',{name:'Untitled'}).waitFor();
    await saved(first);
    await first.locator('#layers .layer-name').first().click();
    assert.equal(await first.locator('#properties input[name=X]').inputValue(),'6');
    await second.reload();
    await second.locator('#status').getByText(/Workspace ready/).waitFor();
    await second.getByRole('button',{name:'Undo',exact:true}).click();
    await second.locator('#layers .layer-name').waitFor({state:'detached'});
    assert.equal(await first.locator('#layers .layer-name').count(),1);
  } finally {await browser.close();}
});

test('layer arrows, Delete, text focus and unsaved close use durable existing commands',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext();
    const page=await pageFor(context);
    await importImage(page);
    await page.getByRole('button',{name:'Add text',exact:true}).click();
    await saved(page);
    const stack=page.locator('#layers .layer-name');
    assert.deepEqual(await stack.allTextContents(),['Text','Image']);
    assert.equal(await page.getByRole('button',{name:'Move layer up',exact:true}).first().isEnabled(),false);
    const imageUp=page.locator('.layer-row').filter({has:page.getByRole('button',{name:'Image',exact:true})})
      .getByRole('button',{name:'Move layer up'});
    await imageUp.focus();
    await page.keyboard.press('Enter');
    await saved(page);
    assert.deepEqual(await stack.allTextContents(),['Image','Text']);
    await page.getByRole('button',{name:'Image',exact:true}).click();
    await page.keyboard.press('Delete');
    await saved(page);
    assert.deepEqual(await stack.allTextContents(),['Text']);
    await page.locator('#drop').focus();
    await page.keyboard.press('Control+z');
    await saved(page);
    assert.deepEqual(await stack.allTextContents(),['Image','Text']);
    await page.keyboard.press('Control+y');
    await saved(page);
    assert.deepEqual(await stack.allTextContents(),['Text']);
    await page.keyboard.press('Control+z');
    await saved(page);
    assert.deepEqual(await stack.allTextContents(),['Image','Text']);
    await page.getByRole('button',{name:'Text',exact:true}).click();
    const input=page.locator('#properties textarea');
    await input.fill('Unsaved writing');
    await input.press('Delete');
    assert.equal(await stack.count(),2);
    await page.getByRole('button',{name:'Close Untitled',exact:true}).click();
    await page.getByRole('dialog',{name:'Save your work?'}).waitFor();
    await page.locator('#close-cancel').click();
    assert.equal(await input.inputValue(),'Unsaved writing');
    await page.getByRole('button',{name:'Close Untitled',exact:true}).click();
    await page.locator('#close-save').click();
    await page.locator('#workspace[data-no-composition]').waitFor();
    await page.locator('#file-trigger').click();
    await page.locator('#project-picker').selectOption({value:'workspace'});
    await page.getByRole('button',{name:'Unsaved writing',exact:true}).waitFor();
    await page.reload();
    await page.getByRole('button',{name:'Unsaved writing',exact:true}).waitFor();
  } finally {await browser.close();}
});

test('dragged redaction exposes only the deliberately uncovered original area in final PNG',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:1000}});
    const page=await pageFor(context);
    await importImage(page);
    await page.getByRole('button',{name:'Add opaque block'}).click();
    await page.locator('#status').getByText(/Position the block/).waitFor();
    const board=await page.locator('#artboard').boundingBox();
    const unit=board.width/4;
    let confirmations=0;
    page.on('dialog',dialog=>{confirmations++;void dialog.dismiss();});
    await page.mouse.move(board.x+2*unit,board.y+1.5*unit);
    await page.mouse.down();
    await page.mouse.move(board.x+2*unit,board.y+2.5*unit,{steps:6});
    await page.mouse.up();
    await page.locator('#status').getByText(/Redaction coverage saved/).waitFor();
    assert.equal(confirmations,0);
    await page.locator('#export').click();
    const download=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download',exact:true}).click();
    const bytes=await readFile(await (await download).path());
    const colors=await page.evaluate(async data=>{
      const bmp=await createImageBitmap(new Blob([new Uint8Array(data)],{type:'image/png'}));
      const c=new OffscreenCanvas(bmp.width,bmp.height);const ctx=c.getContext('2d');
      ctx.drawImage(bmp,0,0);bmp.close();
      return [[...ctx.getImageData(1,1,1,1).data],[...ctx.getImageData(1,2,1,1).data]];
    },[...bytes]);
    assert.deepEqual(colors,[[255,0,0,255],[0,0,0,255]]);
    assert.ok(!bytes.includes(Buffer.from('PRIVATE_SOURCE_CANARY')));
  } finally {await browser.close();}
});

test('rapid font changes use the latest choice and preserve pending text on that layer',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext();
    const page=await pageFor(context);
    await page.getByRole('button',{name:'Add text',exact:true}).click();
    await saved(page);
    const text=page.locator('#properties textarea');
    await text.fill('Keep this draft');
    await page.route(/inter\/.+\.woff2$/,async route=>{
      await new Promise(resolve=>setTimeout(resolve,350));
      await route.fallback();
    });
    const font=page.getByLabel('Font family',{exact:true});
    await font.selectOption('preset:inter');
    await font.selectOption('preset:sourceserif4');
    await page.locator('#status').getByText('Font applied and saved locally.').waitFor();
    assert.equal(await font.inputValue(),'preset:sourceserif4');
    assert.equal(await text.inputValue(),'Keep this draft');
    await page.locator('#save').click();
    await saved(page);
    await page.reload();
    await page.getByRole('button',{name:'Keep this draft',exact:true}).click();
    assert.equal(await font.inputValue(),'preset:sourceserif4');
  } finally {await browser.close();}
});

test('Save failure keeps draft and view open; discard leaves persisted artwork intact',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const context=await browser.newContext();
    const page=await pageFor(context);
    await importImage(page);
    await page.locator('#properties input[name=X]').fill('8');
    await page.evaluate(()=>{
      const original=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(...args){
        if(this.name==='workspace') throw new DOMException('Synthetic quota', 'QuotaExceededError');
        return original.apply(this,args);
      };
    });
    await page.getByRole('button',{name:'Close Untitled',exact:true}).click();
    await page.locator('#close-save').click();
    await page.locator('#close-status').getByText(/storage is full/i).waitFor();
    assert.equal(await page.locator('#close-project-dialog').isVisible(),true);
    assert.equal(await page.locator('#properties input[name=X]').inputValue(),'8');
    await page.locator('#close-discard').click();
    await page.locator('#workspace[data-no-composition]').waitFor();
    await page.locator('#file-trigger').click();
    await page.locator('#project-picker').selectOption('workspace');
    await page.getByRole('button',{name:'Image',exact:true}).click();
    assert.equal(await page.locator('#properties input[name=X]').inputValue(),'0');
    assert.equal(await page.locator('#layers .layer-name').count(),1);
  } finally {await browser.close();}
});
