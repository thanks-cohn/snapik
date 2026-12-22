import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile,access} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {zipSync} from 'fflate';
import {browserOptions} from '../tools/browser.mjs';

const root='dist/unpacked';
let hasFonts=true;
try {await access(root+'/fonts/catalog.json');} catch {hasFonts=false;}

test('offline presets and paid custom font ZIPs use the original face and central policy',
  {skip:hasFonts?false:'Run npm run fonts:prepare for the owner font catalog'},async()=>{
  const catalog=JSON.parse(await readFile(root+'/fonts/catalog.json','utf8'));
  assert.equal(catalog.families.length,102);
  const candidate=catalog.families.find(family=>family.name==='Inter');
  assert.ok(candidate);
  const font=candidate.faces[0];
  const bytes=await readFile(root+'/'+font.path);
  const zipped=zipSync({'Inter.woff2':bytes});
  const hostile=zipSync({'../Inter.woff2':bytes});
  const browser=await chromium.launch(browserOptions());
  try {
    async function workspace(dir) {
      const page=await browser.newPage({viewport:{width:1250,height:900}});
      page.setDefaultTimeout(12000);
      await page.route('http://localhost:47870/**',async route=>{
        const path=new URL(route.request().url()).pathname.slice(1)||'index.html';
        if(!/^(?:index\.html|boot\.js|style\.css|workspace\.js|fonts\/[a-z0-9/-]+\.woff2)$/.test(path)) return route.abort();
        const type=path.endsWith('.woff2')?'font/woff2':path.endsWith('.js')?'text/javascript':
          path.endsWith('.css')?'text/css':'text/html';
        return route.fulfill({contentType:type,body:await readFile('dist/'+dir+'/'+path)});
      });
      await page.goto('http://localhost:47870/');
      await page.locator('#status').getByText(/Workspace ready/).waitFor();
      return page;
    }
    const standard=await workspace('unpacked');
    await standard.getByRole('button',{name:'Add text',exact:true}).click();
    await standard.locator('#status').getByText('Saved locally.').waitFor();
    await standard.getByLabel('Search offline fonts').fill('Inter');
    await standard.getByLabel('Font family',{exact:true}).selectOption('preset:'+candidate.id);
    await standard.waitForFunction(()=>[...document.fonts].some(face=>
      face.family.startsWith('snipak-preset-inter')&&face.status==='loaded'));
    await standard.locator('#properties').getByRole('button',{name:'Apply changes'}).click();
    await standard.locator('#status').getByText('Saved locally.').waitFor();
    const input={name:'test-fonts.zip',mimeType:'application/zip',buffer:Buffer.from(zipped)};
    await standard.locator('#custom-font-files').setInputFiles(input);
    await standard.locator('#status').getByText(/archives require premium/).waitFor();
    await standard.locator('#custom-font-files').setInputFiles({name:'test.woff2',mimeType:'font/woff2',buffer:bytes});
    await standard.locator('#status').getByText(/new custom font requires premium/).waitFor();

    const qa=await workspace('unpacked-dev');
    await qa.getByText('Snipak Local QA · Premium testing').click();
    const grant=qa.getByRole('checkbox',{name:'Enable test premium'});
    await grant.check();
    await qa.locator('#custom-font-files').setInputFiles({...input,buffer:Buffer.from(hostile)});
    await qa.locator('#status').getByText(/Unsafe or duplicate entry name/).waitFor();
    await qa.locator('#custom-font-files').setInputFiles(input);
    await qa.locator('#status').getByText('Files imported.').waitFor();
    await qa.locator('#fonts').getByText(/Inter.woff2/).waitFor();
    await grant.uncheck();
    await qa.getByRole('button',{name:'Add text',exact:true}).click();
    await qa.locator('#status').getByText('Saved locally.').waitFor();
    await qa.getByLabel('Font family',{exact:true}).selectOption({label:'Inter.woff2'});
    await qa.locator('#properties').getByRole('button',{name:'Apply changes'}).click();
    await qa.locator('#status').getByText('Saved locally.').waitFor();
    await qa.reload();
    await qa.locator('#status').getByText(/Workspace ready/).waitFor();
    await qa.waitForFunction(()=>[...document.fonts].some(face=>face.family.startsWith('snipar-')&&face.status==='loaded'));
  } finally {await browser.close();}
});
