import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises';
import {crc32,deflateSync} from 'node:zlib';
import {browserOptions} from './browser.mjs';

function chunk(name,body) {
  const size = Buffer.alloc(4);
  size.writeUInt32BE(body.length);
  const data = Buffer.concat([Buffer.from(name),body]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(data));
  return Buffer.concat([size,data,crc]);
}
export function fixture() {
  const header=Buffer.from([0,0,0,4,0,0,0,4,8,2,0,0,0]);
  const row=Buffer.from([0,...Array.from({length:4},()=>[255,0,0]).flat()]);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('tEXt',Buffer.from('Comment\0PRIVATE_SOURCE_CANARY')),
    chunk('pHYs',Buffer.from([0,0,46,35,0,0,46,35,1])),
    chunk('IDAT',deflateSync(Buffer.concat([row,row,row,row]))),chunk('IEND',Buffer.alloc(0))]);
}
export async function scenario() {
  const browser = await chromium.launch(browserOptions());
  try {
    const page = await browser.newPage();
    await page.route('http://localhost:47831/**', async route=>{
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({contentType:'text/html',body:'<!doctype html><title>SNAPIK fixture</title>'});
      if (!/^\/sdk\/[\w.-]+\.js$/.test(path)) return route.abort();
      return route.fulfill({contentType:'text/javascript',body:await readFile('dist'+path)});
    });
    await page.goto('http://localhost:47831/');
    return await page.evaluate(async data=>{
      const {Application,workspaceDestinations} = await import('/sdk/application.js');
      const {canonical} = await import('/sdk/contracts.js');
      const {browserMedia,browserQuality} = await import('/sdk/browser-media.js');
      const {IndexedStore} = await import('/sdk/indexed-store.js');
      const {Policy} = await import('/sdk/policy.js');
      const eq = (actual,expected,message)=>{
        if (canonical(actual)!==canonical(expected)) throw new Error(message+' '+JSON.stringify(actual));
      };
      let store = new IndexedStore('scenario');
      const sink = {id:'alternative',kind:'image',placements:['place'],
        apply(s,r,i) {s.inbox[i.placement]=r.id;}};
      let app = new Application(store,browserMedia,[...workspaceDestinations(['a','b','c']),sink],undefined,browserQuality);
      let revision=0, sequence=0, fault=false;
      const trace=[];
      const request = (type,payload,at=revision)=>({apiVersion:1,commandId:'c'+(++sequence),expectedRevision:at,type,payload});
      async function dispatch(c,code,signal) {
        const r=await app.dispatch(c,signal);
        trace.push({id:c.commandId,type:c.type,revision:r.revision??null,outcome:r.ok?'ok':r.error.code});
        eq(r.ok, !code, 'Unexpected dispatch status '+JSON.stringify(r));
        if (code) eq(r.error.code,code,'Unexpected failure');
        if (r.ok) revision=r.revision;
        return r;
      }
      const first = request('resource.import',{name:'fixture.png',data});
      const imported = await dispatch(first);
      eq(await app.dispatch(first),imported,'Deduplication failed');
      await dispatch({...first,payload:{...first.payload,name:'changed'}},'IDEMPOTENCY_CONFLICT');
      const asset=imported.value.resourceId;
      const delivery={resourceId:asset,destination:'workspace-inbox',placement:'c',focus:'background'};
      await dispatch(request('resource.deliver',delivery));
      await dispatch(request('resource.deliver',{...delivery,destination:'alternative',placement:'place'}));
      eq((await app.inspect()).inbox,{c:asset,place:asset},'Destination routing failed');
      await dispatch(request('resource.deliver',{...delivery,destination:'font-library',placement:'library'}),'INVALID_DESTINATION');
      await dispatch(request('canvas.set',{size:{width:4,height:4},background:null},0),'REVISION_CONFLICT');
      await dispatch(request('canvas.set',{size:{width:4,height:4},background:null}));
      const shape={rect:{x:0,y:0,width:4,height:4},rotation:0,flipX:false,flipY:false,visible:true,locked:false,opacity:1};
      await dispatch(request('layer.put',{...shape,id:'image',kind:'image',asset}));
      await dispatch(request('layer.put',{...shape,id:'text',kind:'text',text:'A',fontSize:2,color:'#ffffff',align:'left'}));
      const options={size:{width:8,height:8},mime:'image/png',quality:1,fit:'contain',matte:null};
      const metadata={metadata:'retain-png-density',metadataSourceId:asset};
      const density=await dispatch(request('export.render',{...options,...metadata}));
      const densityBytes=density.value.output.bytes;
      const densityText=new TextDecoder().decode(densityBytes);
      eq(densityText.includes('PRIVATE_SOURCE_CANARY'),false,'Metadata allowlist copied a private field');
      const tag=densityText.indexOf('pHYs');
      eq(tag>=0,true,'Physical density missing');
      // PNG header occupies 33 bytes, then the regenerated pHYs chunk begins.
      eq(new DataView(densityBytes.buffer,densityBytes.byteOffset).getUint32(41),11811,'Wrong physical density');
      await createImageBitmap(new Blob([densityBytes],{type:'image/png'})).then(bitmap=>bitmap.close());
      await dispatch(request('redaction.put',{id:'mask',rect:{x:1.1,y:1.1,width:1.8,height:1.8},color:'#000000'}));
      await dispatch(request('export.render',{...options,...metadata}),'REDACTION_METADATA_UNSAFE');
      await dispatch(request('export.render',{...options,mime:'image/jpeg'}),'REDACTION_REQUIRES_PNG');
      const abort = new AbortController();
      abort.abort();
      await dispatch(request('export.render',options),'CANCELLED',abort.signal);
      const result=await dispatch(request('export.render',options));
      const bytes=result.value.output.bytes;
      const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
      eq([bitmap.width,bitmap.height],[8,8],'Wrong independently decoded dimensions');
      const canvas=new OffscreenCanvas(8,8);
      const ctx=canvas.getContext('2d');
      ctx.drawImage(bitmap,0,0);
      bitmap.close();
      for(let y=2;y<6;y++) for(let x=2;x<6;x++) {
        eq([...ctx.getImageData(x,y,1,1).data],[0,0,0,255],'Wrong opaque mask pixel');
      }
      eq([...ctx.getImageData(7,7,1,1).data],[255,0,0,255],'Original image should show outside the mask');
      eq(new TextDecoder().decode(bytes).includes('PRIVATE_SOURCE_CANARY'),false,'Source metadata leaked');
      const backup=await app.backup();
      const expected=await app.inspect();
      const interrupted=request('history.undo',{});
      const wrapper={read:()=>store.read(),update:apply=>store.update(s=>{
        const result=apply(s);
        if (fault) throw new Error('Synthetic interruption before commit');
        return result;
      })};
      app=new Application(wrapper,browserMedia,workspaceDestinations(['a','b','c']));
      fault=true;
      await dispatch(interrupted,'EFFECT_FAILED');
      eq(await app.inspect(),expected,'Interrupted transaction changed state');
      fault=false;
      await dispatch(interrupted);
      await dispatch(request('history.redo',{}));
      app=new Application(new IndexedStore('scenario'),browserMedia,workspaceDestinations(['a','b','c']));
      eq((await app.inspect()).project,backup.project,'Reload did not recover project');
      const restore=new Application(new IndexedStore('restore'),browserMedia,workspaceDestinations(['a','b']));
      const corrupt=structuredClone(backup);
      corrupt.resources[0].meta.bytes++;
      const envelope={apiVersion:1,commandId:'restore',expectedRevision:0,type:'backup.restore'};
      const rejected=await restore.dispatch({...envelope,payload:corrupt});
      eq(rejected.error?.code,'ARCHIVE_INTEGRITY','Tampered backup accepted');
      const restored=await restore.dispatch({...envelope,payload:backup});
      eq(restored.ok,true,'Backup restore failed');
      eq((await restore.inspect()).project,backup.project,'Restored state differs');
      const snapshot = {version:1,generation:1,status:'verified',grants:['batch-export'],
        provenance:'synthetic',identity:{product:'snipar',issuer:'fixture',environment:'test'},expiresAt:2};
      const trust = {product:'snipar',issuer:'fixture',environment:'test',now:()=>1};
      eq(await new Policy().allows('batch-export'),false,'Default allowed premium');
      eq(await new Policy({read:async()=>snapshot},trust).allows('batch-export'),true,'Authorized policy rejected');
      for (const bad of [{...snapshot,status:'revoked'},{...snapshot,expiresAt:1},
        {...snapshot,identity:{...snapshot.identity,product:'other'}}]) {
        const policy=new Policy({read:async()=>bad},trust);
        eq(await policy.allows('batch-export'),false,'Untrusted premium granted');
        eq(await policy.allows('standard-export'),true,'Free export was gated');
      }
      return {fixtureDigest:asset,stateDigest:await browserMedia.fingerprint(canonical(backup.project)),
        pngDigest:result.value.output.digest,trace,checkedMaskPixels:16,coverage:[...new Set(trace.map(e=>e.type))].sort()};
    },fixture().toString('base64'));
  } finally {await browser.close();}
}
