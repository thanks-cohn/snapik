import {chromium} from 'playwright-core';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {browserOptions} from './browser.mjs';

const [directory,output,stage='after']=process.argv.slice(2);
if(!directory||!output||!['before','after'].includes(stage)) throw new Error('Pass a built directory, output directory and before or after.');
const root=resolve(directory);
const browser=await chromium.launch(browserOptions());
await mkdir(output,{recursive:true});
try {
  const context=await browser.newContext({deviceScaleFactor:1});
  const page=await context.newPage();
  await page.route('http://localhost:47843/**',async route=>{
    const file=new URL(route.request().url()).pathname.slice(1)||'index.html';
    const types={'index.html':'text/html','style.css':'text/css','workspace.js':'text/javascript',
      'boot.js':'text/javascript','icons/layer-grabber.png':'image/png'};
    if(!Object.hasOwn(types,file)) return route.abort();
    return route.fulfill({contentType:types[file],body:await readFile(resolve(root,file))});
  });
  await page.goto('http://localhost:47843/');
  await page.locator('#status').getByText(/Workspace ready/).waitFor();
  await page.evaluate(()=>{
    const file=document.querySelector('#custom-font-files');
    const section=file.closest('details');if(section)section.open=true;
  });
  const measurements=[];
  for(const colorScheme of ['light','dark']) {
    await page.emulateMedia({colorScheme});
    for(const width of [1440,768,720,375]){
      await page.setViewportSize({width,height:900});
      const measure=await page.evaluate(()=>{
        const label=document.querySelector('#custom-font-files').closest('label');
        const bounds=label.getBoundingClientRect();
        return {fontLabelFragments:label.getClientRects().length,width:bounds.width,height:bounds.height,
          viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth};
      });
      const name=stage+'-'+colorScheme+'-'+width+'.png';
      await page.screenshot({path:resolve(output,name),fullPage:true});
      measurements.push({name,...measure,observation:width===720?'Reduced CSS viewport equivalent to 1440 CSS px at 200% zoom':'CSS viewport'});
    }
  }
  await writeFile(resolve(output,stage+'-layout.json'),JSON.stringify({chromium:browser.version(),measurements},null,2)+'\n');
} finally {await browser.close();}
