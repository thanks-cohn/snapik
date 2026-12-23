import assert from 'node:assert/strict';
import test from 'node:test';
import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises';
import {browserOptions} from '../tools/browser.mjs';
import {fixture} from '../tools/scenario.mjs';

test('packaged workspace imports, edits, exports and reloads in Chromium',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await visitWorkspace(browser,'unpacked');
    assert.equal(await page.locator('#local-premium-tools').count(),0);
    await importFixture(page);
    await page.getByRole('button',{name:'Add text'}).click();
    await page.getByRole('status').getByText('Saved locally.').waitFor();
    await page.getByRole('button',{name:'Add opaque block'}).click();
    await page.getByRole('status').getByText(/Position the block/).waitFor();
    await page.getByRole('button',{name:'Export',exact:true}).click();
    const saving=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download',exact:true}).click();
    const download=await saving;
    assert.equal(download.suggestedFilename(),'snipar.png');
    const bytes=await readFile(await download.path());
    assert.equal(bytes.readUInt32BE(16),4);
    assert.equal(bytes.readUInt32BE(20),4);
    await page.getByRole('status').getByText(/Downloaded 4 × 4/).waitFor();
    await page.reload();
    await page.getByRole('status').getByText(/Workspace ready/).waitFor();
    await page.getByRole('button',{name:'Block 1',exact:true}).waitFor();
    await page.getByRole('button',{name:'Text',exact:true}).waitFor();
  } finally {await browser.close();}
});

test('QA package requires an opt-in and reaches premium operations through the dispatcher',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await visitWorkspace(browser,'unpacked-dev');
    await importFixture(page);
    await page.getByText('SNAPIK Local QA · Premium testing').click();
    const panel=page.locator('#local-premium-tools');
    const result=panel.getByRole('status',{name:'Command result'});
    const operation=panel.getByLabel('Operation');
    const payload=panel.getByLabel('Command payload');
    const run=()=>panel.getByRole('button',{name:'Run command'}).click();
    const choose=async (type,key)=>{
      await operation.selectOption(type);
      await page.waitForFunction(key=>document.querySelector('#local-premium-tools textarea').value.includes(key),key);
    };
    const read=async pattern=>{
      await result.getByText(pattern).waitFor();
      return JSON.parse(await result.innerText());
    };
    const grant=panel.getByRole('checkbox',{name:'Enable test premium'});
    await panel.getByRole('button',{name:'Load example'}).click();
    await page.waitForFunction(()=>document.querySelector('#local-premium-tools textarea').value.includes('"sourceId"'));
    await run();
    assert.equal((await read(/ENTITLEMENT_REQUIRED/)).ok,false);
    await grant.check();
    await run();
    const comparison=(await read(/"ssim"/)).value.comparison;
    assert.equal(typeof comparison.ssim,'number');
    assert.ok(Object.hasOwn(comparison,'psnr'));
    await choose('export.optimize','candidates');
    await run();
    const optimized=(await read(/"actualBytes"/)).value.output;
    const saving=page.waitForEvent('download');
    await panel.getByRole('button',{name:'Download optimized image'}).click();
    const download=await saving;
    assert.equal((await readFile(await download.path())).length,optimized.actualBytes);
    const input=JSON.parse(await payload.inputValue());
    await payload.fill(JSON.stringify({...input,byteBudget:1}));
    await run();
    assert.equal((await read(/CONSTRAINT_UNSATISFIABLE/)).ok,false);
    await choose('quality.profile.create','profileVersion');
    await run();
    assert.equal((await read(/"qualityProfile"/)).value.qualityProfile.id,'local-png');
    await choose('quality.profile.apply','local-png');
    await run();
    assert.equal((await read(/"qualityProfile"/)).value.qualityProfile.options.mime,'image/png');
    await page.reload();
    await page.getByRole('status').getByText(/Workspace ready/).waitFor();
    await page.getByText('SNAPIK Local QA · Premium testing').click();
    assert.equal(await grant.isChecked(),false);
    await choose('quality.profile.apply','local-png');
    await run();
    assert.equal((await read(/ENTITLEMENT_REQUIRED/)).ok,false);
    await grant.check();
    await run();
    assert.equal((await read(/"qualityProfile"/)).value.qualityProfile.id,'local-png');
  } finally {await browser.close();}
});

test('capture requests video only, preserves cancellation and stops the sampled stream',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await visitWorkspace(browser,'unpacked');
    await page.evaluate(()=>{
      let cancelled=false;
      navigator.mediaDevices.getDisplayMedia=async options=>{
        window.lastCaptureOptions=options;
        if (!cancelled) {
          cancelled=true;
          throw new DOMException('Cancelled','NotAllowedError');
        }
        const canvas=document.createElement('canvas');
        canvas.width=12;canvas.height=10;
        const context=canvas.getContext('2d');
        const stream=canvas.captureStream(12);
        window.testCaptureTrack=stream.getVideoTracks()[0];
        const producing=setInterval(()=>{
          context.fillStyle='#6b358a';
          context.fillRect(0,0,12,10);
          if(window.testCaptureTrack.readyState==='ended') clearInterval(producing);
        },30);
        return stream;
      };
    });
    const capture=page.locator('#capture');
    await capture.click();
    await page.getByRole('status').getByText(/Capture cancelled or permission denied/).waitFor();
    await capture.click();
    await page.getByRole('status').getByText(/Captured one frame/).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.lastCaptureOptions),{video:{frameRate:5},audio:false});
    assert.equal(await page.evaluate(()=>window.testCaptureTrack.readyState),'ended');
    await page.getByText(/12 × 10 px/).first().waitFor();
  } finally {await browser.close();}
});

async function visitWorkspace(browser,dir) {
  const page=await browser.newPage({acceptDownloads:true});
  page.setDefaultTimeout(8000);
  await page.route('http://localhost:47832/**',async route=>{
    const file=new URL(route.request().url()).pathname.slice(1)||'index.html';
    const types={'index.html':'text/html','workspace.js':'text/javascript','boot.js':'text/javascript','style.css':'text/css'};
    if(!types[file]) return route.abort();
    return route.fulfill({contentType:types[file],body:await readFile('dist/'+dir+'/'+file)});
  });
  await page.goto('http://localhost:47832/');
  await page.getByRole('status').getByText(/Workspace ready/).waitFor();
  return page;
}

async function importFixture(page) {
  await page.locator('#files').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:fixture()});
  await page.getByRole('status').getByText('Files imported.').waitFor();
}

test('premium format batch exposes verified downloads through the consumer dialog',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await visitWorkspace(browser,'unpacked-dev');
    await importFixture(page);
    await page.locator('#edit-trigger').click();
    await page.locator('#quality-tools').click();
    const status=page.locator('#quality-status');
    await page.getByRole('button',{name:'Prepare batch'}).click();
    await status.getByText(/Use the free single-project/).waitFor();
    await page.locator('#quality-close').click();
    await page.getByText('SNAPIK Local QA · Premium testing').click();
    await page.getByRole('checkbox',{name:'Enable test premium'}).check();
    await page.locator('#edit-trigger').click();
    await page.locator('#quality-tools').click();
    await page.getByRole('button',{name:'Prepare batch'}).click();
    await status.getByText('Ready to download.').waitFor();
    const jpeg=page.waitForEvent('download');
    await page.locator('#quality-results').getByRole('button',{name:/JPEG/}).click();
    const bytes=await readFile(await (await jpeg).path());
    assert.deepEqual([...bytes.subarray(0,2)],[255,216]);
    await page.getByRole('button',{name:'Compare PSNR and SSIM'}).click();
    await status.getByText(/PSNR ∞.*SSIM 1\.0000/).waitFor();
    await page.getByRole('button',{name:'Save PNG profile'}).click();
    await status.getByText('Profile saved.').waitFor();
    await page.getByRole('button',{name:'Open profile in Export'}).click();
    await page.getByRole('dialog').getByRole('heading',{name:'Export image'}).waitFor();
    assert.equal(await page.locator('#export-form [name=mime]').inputValue(),'image/png:lossless');
  } finally {await browser.close();}
});

test('named compositions retain edits and undo state across switches and reload',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await visitWorkspace(browser,'unpacked');
    await importFixture(page);
    const status=page.locator('#status');
    await page.locator('#file-trigger').click();
    await page.locator('#rename-project').click();
    await page.getByLabel('Composition name').fill('First edit');
    await page.locator('#project-dialog').getByRole('button',{name:'Save',exact:true}).click();
    await status.getByText('Saved locally.').waitFor();
    await page.locator('#file-trigger').click();
    await page.locator('#new-project').click();
    await page.getByLabel('Composition name').fill('Second edit');
    await page.locator('#project-dialog').getByRole('button',{name:'Save',exact:true}).click();
    await status.getByText('Saved locally.').waitFor();
    assert.equal(await page.locator('#layers .layer-name').count(),0);
    await page.getByRole('button',{name:'Add text',exact:true}).click();
    await status.getByText('Saved locally.').waitFor();
    await page.getByRole('tab',{name:'First edit',exact:true}).click();
    await status.getByText('Saved locally.').waitFor();
    await page.locator('#layers').getByRole('button',{name:'Image',exact:true}).waitFor();
    await page.reload();
    await status.getByText(/Workspace ready/).waitFor();
    await page.locator('#layers').getByRole('button',{name:'Image',exact:true}).waitFor();
    await page.getByRole('tab',{name:'Second edit',exact:true}).click();
    await status.getByText('Saved locally.').waitFor();
    await page.locator('#layers').getByRole('button',{name:'Text',exact:true}).waitFor();
    await page.getByRole('button',{name:'Undo',exact:true}).click();
    await page.locator('#layers').getByRole('button',{name:'Text',exact:true}).waitFor({state:'detached'});
  } finally {await browser.close();}
});
