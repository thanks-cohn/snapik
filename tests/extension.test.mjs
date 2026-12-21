import assert from 'node:assert/strict';
import test from 'node:test';
import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises';
import {browserOptions} from '../tools/browser.mjs';
import {fixture} from '../tools/scenario.mjs';

test('packaged workspace imports, edits, exports and reloads in Chromium',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await browser.newPage({acceptDownloads:true});
    page.setDefaultTimeout(8000);
    await page.route('http://localhost:47832/**',async route=>{
      const file=new URL(route.request().url()).pathname.slice(1)||'index.html';
      const types={'index.html':'text/html','workspace.js':'text/javascript','style.css':'text/css'};
      if(!types[file]) return route.abort();
      return route.fulfill({contentType:types[file],body:await readFile('dist/unpacked/'+file)});
    });
    await page.goto('http://localhost:47832/');
    await page.getByRole('status').getByText(/Workspace ready/).waitFor();
    await page.locator('#files').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:fixture()});
    await page.getByRole('status').getByText('Files imported.').waitFor();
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
