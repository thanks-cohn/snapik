import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises';
import {browserOptions} from './browser.mjs';

const file=process.argv[2];
if(!file) throw new Error('Usage: node tools/benchmark.mjs <local PNG/JPEG/WebP>');
const bytes=await readFile(file);
const browser=await chromium.launch(browserOptions());
try {
  const page=await browser.newPage();
  await page.route('http://localhost:47834/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Snipar benchmark</title>'});
    if(!/^\/sdk\/[\w.-]+\.js$/.test(path)) return route.abort();
    return route.fulfill({contentType:'text/javascript',body:await readFile('dist'+path)});
  });
  await page.goto('http://localhost:47834/');
  const measurements=await page.evaluate(async data=>{
    const {Application,workspaceDestinations}=await import('/sdk/application.js');
    const {browserMedia,browserQuality}=await import('/sdk/browser-media.js');
    const {IndexedStore}=await import('/sdk/indexed-store.js');
    const app=new Application(new IndexedStore('benchmark'),browserMedia,workspaceDestinations(['a']),undefined,browserQuality);
    let expectedRevision=0,sequence=0;
    const run=async(type,payload)=>{
      const start=performance.now();
      const result=await app.dispatch({apiVersion:1,commandId:'bench-'+(++sequence),expectedRevision,type,payload});
      if(!result.ok) throw new Error(JSON.stringify(result.error));
      expectedRevision=result.revision;
      return {ms:Math.round(performance.now()-start),value:result.value};
    };
    const imported=await run('resource.import',{data,name:'local image'});
    const resourceId=imported.value.resourceId;
    const measured=await run('image.inspect',{resourceId});
    const info=measured.value.inspection;
    const analysis=await run('image.analyze',{resourceId});
    const size={width:info.width,height:info.height};
    const raster={...size,x:0,y:0};
    await run('canvas.set',{size,background:null});
    await run('layer.put',{id:'source',kind:'image',asset:resourceId,rect:raster,
      rotation:0,opacity:1,visible:true,locked:false,flipX:false,flipY:false});
    const exports=[];
    for(const mime of ['image/png','image/jpeg','image/webp']) {
      const shot=await run('export.render',{size,mime,quality:1,fit:'contain',matte:null,compareSourceId:resourceId});
      const output=shot.value.output;
      exports.push({mime,encoding:browserQuality.inspect(output.bytes,mime,size.width,size.height).encoding,ms:shot.ms,bytes:output.bytes.length,changedPixels:shot.value.comparison.changedPixels});
    }
    return {info,importMs:imported.ms,inspectMs:measured.ms,analyzeMs:analysis.ms,exports};
  },bytes.toString('base64'));
  console.log(JSON.stringify({browser:browser.version(),...measurements},null,2));
} finally {await browser.close();}
