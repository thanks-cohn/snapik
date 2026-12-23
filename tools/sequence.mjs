import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {z} from 'zod';
import {browserOptions} from './browser.mjs';
import {fixture} from './scenario.mjs';

const recipe=z.strictObject({version:z.literal(1),seed:z.int(),steps:z.array(z.strictObject({
  type:z.string().min(1),payload:z.unknown(),project:z.string().optional(),expect:z.string().default('ok'),
  revision:z.int().nonnegative().optional(),commandId:z.string().optional(),
  accommodateCanvas:z.literal(true).optional(),
  expectCanvas:z.strictObject({width:z.int().positive(),height:z.int().positive()}).optional(),
  effect:z.enum(['cancel','storage-abort','render-fail']).optional(),premium:z.boolean().optional()
})).min(1).max(400)});
export async function sequence(input) {
  const spec=recipe.parse(input);
  const source=fixture();
  const image=createHash('sha256').update(source).digest('hex');
  const font=await readFile('assets/fonts/conventional/AtkinsonHyperlegibleNext/AtkinsonHyperlegibleNext-Variable.ttf');
  const fonts=createHash('sha256').update(font).digest('hex');
  const replacements={$image:image,$imageData:source.toString('base64'),$font:fonts,$fontData:font.toString('base64')};
  const specWithBytes=JSON.parse(JSON.stringify(spec),(key,value)=>Object.hasOwn(replacements,value)?replacements[value]:value);
  const browser=await chromium.launch(browserOptions());
  try {
    const page=await browser.newPage();
    await page.route('http://localhost:47835/**',async route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>SNAPIK synthetic sequence</title>'});
      if(!/^\/sdk\/[\w.-]+\.js$/.test(path)) return route.abort();
      return route.fulfill({contentType:'text/javascript',body:await readFile('dist'+path)});
    });
    await page.goto('http://localhost:47835/');
    return await page.evaluate(async ({spec,image,fonts,profile})=>{
      const {Application,workspaceDestinations}=await import('/sdk/application.js');
      const {command,canonical}=await import('/sdk/contracts.js');
      const {browserMedia,browserQuality}=await import('/sdk/browser-media.js');
      const {IndexedStore}=await import('/sdk/indexed-store.js');
      const {Policy}=await import('/sdk/policy.js');
      const db=new IndexedStore('synthetic-only');
      let effect,premium=false;
      const base={read:()=>db.read(),update:apply=>db.update(s=>{
        const result=apply(s);
        if(effect==='storage-abort') throw new Error('Fixture abort before commit.');
        return result;
      })};
      const media={...browserMedia,render(...args){
        if(effect==='render-fail') throw new Error('Fixture renderer failure.');
        return browserMedia.render(...args);
      }};
      const identity={product:'fixture',issuer:'fixture',environment:'test'};
      const policy=new Policy({read:async()=>({version:1,generation:0,grants:premium?
        ['custom-fonts','fidelity-metrics','compression-optimization','quality-profiles','batch-export']:[],
        status:premium?'verified':'free',provenance:'fixture',identity,expiresAt:2})},{...identity,now:()=>1});
      const root=new Application(base,media,workspaceDestinations(['slot-a','slot-b']),policy,browserQuality);
      const trace=[];
      let random=spec.seed>>>0;
      for(const step of spec.steps){
        random=(Math.imul(1664525,random)+1013904223)>>>0;
        const local=step.project?root.forProject(step.project):root;
        const before=await local.inspect();
        effect=step.effect;
        premium=step.premium??false;
        const request={apiVersion:1,expectedRevision:step.revision??before.revision,
          commandId:step.commandId??'fixture-'+trace.length+'-'+random,type:step.type,payload:step.payload,
          ...(step.accommodateCanvas?{accommodateCanvas:true}:{})};
        if(step.expect!=='INVALID_REQUEST') command.parse(request);
        const signal=effect==='cancel'?AbortSignal.abort():undefined;
        const result=await local.dispatch(request,signal);
        const outcome=result.ok?'ok':result.error.code;
        if(outcome!==step.expect) throw new Error(step.type+' expected '+step.expect+' but got '+outcome);
        const after=await local.inspect();
        if(!result.ok&&canonical(before)!==canonical(after)) throw new Error('Failed command mutated state: '+step.type);
        if(step.expectCanvas&&canonical(after.project.canvas)!==canonical(step.expectCanvas)) {
          throw new Error(step.type+' produced unexpected canvas bounds: '+canonical(after.project.canvas));
        }
        const value=result.ok?JSON.parse(JSON.stringify(result.value,(key,value)=>key==='data'?undefined:
          value instanceof Uint8Array?{bytes:value.byteLength}:value)):undefined;
        trace.push({type:step.type,commandId:request.commandId,project:step.project,revision:after.revision,outcome,value,
          stateDigest:await browserMedia.fingerprint(canonical(after)),effect:step.effect,
          ...(step.expectCanvas?{canvas:after.project.canvas}:{})});
      }
      return {version:1,seed:spec.seed,profile,fixtureDigests:{image,fonts},trace,
        receiptDigest:await browserMedia.fingerprint(canonical(await root.events()))};
    },{spec:specWithBytes,image,fonts,profile:browser.version()});
  } finally {await browser.close();}
}
