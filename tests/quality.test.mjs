import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises';
import {browserOptions} from '../tools/browser.mjs';

test('quality pipeline verifies real encoded output, cancellation, budgets and capability gates',async()=>{
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await browser.newPage();
    await page.route('http://localhost:47833/**',async route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Quality fixtures</title>'});
      if(!/^\/sdk\/[\w.-]+\.js$/.test(path)) return route.abort();
      return route.fulfill({contentType:'text/javascript',body:await readFile('dist'+path)});
    });
    await page.goto('http://localhost:47833/');
    const results=await page.evaluate(async()=>{
      const {Application,workspaceDestinations}=await import('/sdk/application.js');
      const {browserMedia,browserQuality,createBrowserMedia,encode}=await import('/sdk/browser-media.js');
      const {IndexedStore}=await import('/sdk/indexed-store.js');
      const {Policy}=await import('/sdk/policy.js');
      const slots=workspaceDestinations(['a','b']);
      const storage=new IndexedStore('quality');
      const free=new Application(storage,browserMedia,slots,undefined,browserQuality);
      const grant={version:1,generation:1,status:'verified',
        grants:['fidelity-metrics','compression-optimization','quality-profiles'],provenance:'fixture',
        identity:{product:'snipar',issuer:'fixture',environment:'test'},expiresAt:2};
      const policy=new Policy({read:async()=>grant},{...grant.identity,now:()=>1});
      const paid=new Application(storage,browserMedia,slots,policy,browserQuality);
      const limited=new Application(storage,createBrowserMedia(1024),slots,policy,browserQuality);
      let revision=0,sequence=0;
      const cmd=async(app,type,payload,signal)=>{
        const r=await app.dispatch({apiVersion:1,commandId:'quality-'+(++sequence),expectedRevision:revision,
          type,payload},signal);
        if(r.ok) revision=r.revision;
        return r;
      };
      function expect(r) {
        if(!r.ok) throw new Error(JSON.stringify(r));
        return r.value;
      }
      const size={width:128,height:128};
      const source=new OffscreenCanvas(size.width,size.height);
      const g=source.getContext('2d');
      const image=g.createImageData(size.width,size.height);
      let rng=104729;
      for(let y=0;y<size.height;y++) for(let x=0;x<size.width;x++) {
        rng=(Math.imul(1664525,rng)+1013904223)>>>0;
        const i=(y*size.width+x)*4;
        image.data.set([x*2,y*2,((x^y)*7+(rng>>>28))%256,(x<4&&y<4)?0:255],i);
      }
      g.putImageData(image,0,0);
      const png=await source.convertToBlob();
      const imported=expect(await cmd(free,'resource.import',{data:encode(new Uint8Array(await png.arrayBuffer())),name:'quality fixture'}));
      const sourceId=imported.resourceId;
      const meta=expect(await cmd(free,'image.inspect',{resourceId:sourceId})).inspection;
      const sharp=expect(await cmd(free,'image.analyze',{resourceId:sourceId})).analysis;
      const small=new OffscreenCanvas(16,16);
      small.getContext('2d').drawImage(source,0,0,16,16);
      const blurred=new OffscreenCanvas(128,128);
      blurred.getContext('2d').drawImage(small,0,0,128,128);
      const soft=expect(await cmd(free,'resource.import',{
        data:encode(new Uint8Array(await (await blurred.convertToBlob()).arrayBuffer())),name:'blurred fixture'}));
      const blur=expect(await cmd(free,'image.analyze',{resourceId:soft.resourceId})).analysis;
      expect(await cmd(free,'canvas.set',{size,background:null}));
      expect(await cmd(free,'layer.put',{id:'base',kind:'image',asset:sourceId,rect:{x:0,y:0,...size},
        opacity:1,rotation:0,flipX:false,flipY:false,visible:true,locked:false}));
      const base={size,fit:'contain',matte:null};
      const pngOptions={...base,mime:'image/png',quality:1};
      const exact=expect(await cmd(free,'export.render',{...pngOptions,compareSourceId:sourceId}));
      const decoded=await browserQuality.decode(exact.output.bytes,exact.output.mime);
      const pixelAlpha=decoded.rgba[3];
      const estimate=expect(await cmd(free,'export.estimate',pngOptions));
      const losslessWebp=expect(await cmd(free,'export.render',
        {...pngOptions,mime:'image/webp',encoding:'lossless',compareSourceId:sourceId}));
      const webpEncoding=browserQuality.inspect(losslessWebp.output.bytes,'image/webp',size.width,size.height).encoding;
      const compared={sourceId,target:{export:pngOptions},fidelity:true};
      const denied=(await cmd(free,'image.compare',compared)).error?.code;
      const exactMetrics=expect(await cmd(paid,'image.compare',compared)).comparison;
      const jpeg=await Promise.all([1,.7,.25].map(async quality=>{
        const options={...base,mime:'image/jpeg',quality};
        const result=expect(await cmd(paid,'image.compare',{sourceId,target:{export:options},fidelity:true}));
        const measured=expect(await cmd(free,'export.estimate',options));
        return {quality,psnr:result.comparison.psnr,size:measured.estimate.actualBytes,format:measured.inspection.format};
      }));
      const firstJpeg=expect(await cmd(free,'export.render',{...base,mime:'image/jpeg',quality:.25})).output;
      const second=expect(await cmd(free,'resource.import',{name:'generation 1',data:encode(firstJpeg.bytes)})).resourceId;
      expect(await cmd(free,'layer.put',{id:'base',kind:'image',asset:second,rect:{x:0,y:0,...size},
        opacity:1,rotation:0,flipX:false,flipY:false,visible:true,locked:false}));
      const repeated=expect(await cmd(paid,'image.compare',{sourceId,target:{export:{...base,mime:'image/jpeg',quality:.25}},fidelity:true})).comparison;
      expect(await cmd(free,'history.undo',{}));
      const request={base,candidates:[{mime:'image/jpeg',quality:.25},{mime:'image/webp',quality:.65},{mime:'image/png',quality:1}],
        objective:'smallest',fidelity:{metric:'ssim',minimum:.1}};
      const deniedOptimization=(await cmd(free,'export.optimize',request)).error?.code;
      const optimum=expect(await cmd(paid,'export.optimize',request));
      const impossible=(await cmd(paid,'export.optimize',{...request,byteBudget:1})).error?.code;
      const profile={id:'proof',name:'Proof',profileVersion:1,options:pngOptions};
      const deniedProfile=(await cmd(free,'quality.profile.create',profile)).error?.code;
      expect(await cmd(paid,'quality.profile.create',profile));
      const applied=expect(await cmd(paid,'quality.profile.apply',{id:'proof'})).qualityProfile;
      grant.status='revoked';
      const afterDowngrade=(await cmd(paid,'quality.profile.apply',{id:'proof'})).error?.code;
      const freeAfterDowngrade=(await cmd(paid,'export.render',pngOptions)).ok;
      const tooLarge=(await cmd(limited,'export.estimate',pngOptions)).error?.code;
      const controller=new AbortController();
      const cancel=cmd(free,'image.analyze',{resourceId:sourceId},controller.signal);
      controller.abort();
      return {meta,sharp,blur,pixelAlpha,exact:exact.comparison,exactMetrics,estimate:estimate.estimate.actualBytes,
        actual:exact.output.bytes.length,webpEncoding,webpChanged:losslessWebp.comparison.changedPixels,jpeg,repeated,denied,deniedOptimization,deniedProfile,
        optimum:{size:optimum.output.bytes.length,trials:optimum.optimization.trials.map(t=>t.bytes)},
        impossible,applied,afterDowngrade,freeAfterDowngrade,tooLarge,cancelled:(await cancel).error?.code};
    });
    assert.equal(results.meta.transparency,'possible');
    assert.equal(results.meta.channelDepth,8);
    assert.equal(results.pixelAlpha,0);
    assert.equal(results.exact.changedPixels,0);
    assert.equal(results.exactMetrics.identical,true);
    assert.equal(results.exactMetrics.ssim,1);
    assert.equal(results.estimate,results.actual);
    assert.equal(results.webpEncoding,'VP8L lossless');
    assert.equal(results.webpChanged,0);
    assert.ok(results.sharp.highFrequencyResidual > results.blur.highFrequencyResidual);
    assert.ok(results.jpeg[0].size>results.jpeg[1].size && results.jpeg[1].size>results.jpeg[2].size);
    assert.ok(results.jpeg[0].psnr>results.jpeg[2].psnr);
    assert.ok(results.repeated.changedPixels>0);
    assert.equal(results.optimum.size,Math.min(...results.optimum.trials));
    assert.equal(results.impossible,'CONSTRAINT_UNSATISFIABLE');
    assert.equal(results.applied.options.quality,1);
    for(const name of ['denied','deniedOptimization','deniedProfile','afterDowngrade']) {
      assert.equal(results[name],'ENTITLEMENT_REQUIRED');
    }
    assert.equal(results.freeAfterDowngrade,true);
    assert.equal(results.tooLarge,'RESOURCE_LIMIT');
    assert.equal(results.cancelled,'CANCELLED');
  } finally {await browser.close();}
});
