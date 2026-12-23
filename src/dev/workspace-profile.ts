import type {Application, Result} from '../application.js';
import type {ExportOptions} from '../contracts.js';
import {Policy, type Entitlements} from '../policy.js';

let enabled = false;
const identity = {product:'snipar-local-development',issuer:'offline-fixture',environment:'development'};
const grants = ['fidelity-metrics','compression-optimization','quality-profiles','custom-fonts','batch-export'] as const;
export const workspacePolicy = new Policy({
  async read():Promise<Entitlements> {
    return enabled
      ? {version:1,generation:1,status:'verified',grants,provenance:'local-development-only',identity,expiresAt:2}
      : {version:1,generation:0,status:'free',grants:[],provenance:'local-development-only'};
  }
},{...identity,now:()=>1});

const operations = ['image.compare','export.optimize','quality.profile.create','quality.profile.apply'] as const;
type Operation = typeof operations[number];

async function example(app:Application, type:Operation) {
  const snapshot = await app.inspect();
  const source = snapshot.resources.find(resource=>resource.kind==='image');
  const base = {size:snapshot.project.canvas,fit:'contain',matte:null,resampling:'smooth',
    colorProfile:'srgb',metadata:'strip'} satisfies Pick<ExportOptions,'size'|'fit'|'matte'|'resampling'|'colorProfile'|'metadata'>;
  const png = {...base,mime:'image/png',quality:1,encoding:'lossless'};
  switch (type) {
    case 'image.compare': return {sourceId:source?.id??'',target:{export:{...png,size:source?.size??base.size}},fidelity:true};
    case 'export.optimize': return {base,candidates:[
      {mime:'image/png',quality:1,encoding:'lossless'},
      {mime:'image/webp',quality:.8,encoding:'lossy'}
    ],objective:'smallest',fidelity:{metric:'ssim',minimum:.95}};
    case 'quality.profile.create': return {id:'local-png',name:'Local PNG',profileVersion:1,options:png};
    case 'quality.profile.apply': return {id:'local-png'};
  }
}

export function mountWorkspaceTools(getApp:()=>Application,onChanged:()=>Promise<void>) {
  const panel = document.createElement('details');
  panel.id = 'local-premium-tools';
  const title = document.createElement('summary');
  title.textContent = 'SNAPIK Local QA · Premium testing';
  const description = document.createElement('p');
  description.textContent = 'Offline test grants start disabled and reset on reload. Import a small image before running fidelity comparisons.';
  const grantLabel = document.createElement('label');
  const toggle = document.createElement('input');
  toggle.type = 'checkbox';
  grantLabel.append(toggle,' Enable test premium');
  toggle.onchange = () => {enabled = toggle.checked;};
  const operationLabel = document.createElement('label');
  const operation = document.createElement('select');
  for (const type of operations) operation.add(new Option(type,type));
  operationLabel.append('Operation ',operation);
  const payloadLabel = document.createElement('label');
  const payload = document.createElement('textarea');
  payload.rows = 12;
  payload.spellcheck = false;
  payloadLabel.append('Command payload',payload);
  const resultLabel = document.createElement('strong');
  resultLabel.textContent = 'Command result';
  const resultView = document.createElement('pre');
  resultView.setAttribute('role','status');
  resultView.setAttribute('aria-label','Command result');
  const load = document.createElement('button');
  load.textContent = 'Load example';
  const dispatch = document.createElement('button');
  dispatch.textContent = 'Run command';
  const save = document.createElement('button');
  save.textContent = 'Download optimized image';
  save.hidden = true;

  const show = (result:Result) => {
    if (!result.ok) {
      resultView.textContent = JSON.stringify(result,null,2);
      return;
    }
    const {output,...value} = result.value;
    resultView.textContent = JSON.stringify({...result,value:{...value,
      ...(output ? {output:{mime:output.mime,width:output.width,height:output.height,digest:output.digest,
        profile:output.profile,actualBytes:output.bytes.byteLength}} : {})}},null,2);
    if (!output) return;
    save.hidden = false;
    save.onclick = () => {
      const url = URL.createObjectURL(new Blob([new Uint8Array(output.bytes)],{type:output.mime}));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'snipar-optimized.'+output.mime.split('/')[1];
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),30_000);
    };
  };
  load.onclick = async () => {
    const type = operation.value as Operation;
    try {
      const next = await example(getApp(),type);
      if (operation.value === type) payload.value = JSON.stringify(next,null,2);
    } catch {
      resultView.textContent = 'Could not read workspace state.';
    }
  };
  operation.onchange = () => {payload.value = ''; load.click();};
  dispatch.onclick = async () => {
    const type = operation.value as Operation;
    if (!operations.includes(type)) return;
    dispatch.disabled = true;
    save.hidden = true;
    save.onclick = null;
    resultView.textContent = 'Running command…';
    try {
      const input:unknown = JSON.parse(payload.value);
      const app=getApp();
      const snapshot = await app.inspect();
      const result = await app.dispatch({apiVersion:1,commandId:crypto.randomUUID(),
        expectedRevision:snapshot.revision,type,payload:input});
      if (result.ok && result.revision !== snapshot.revision) await onChanged();
      show(result);
    } catch (error) {
      resultView.textContent = error instanceof SyntaxError ? 'Enter a valid JSON payload.' : 'Could not run the command.';
    } finally {
      dispatch.disabled = false;
    }
  };
  panel.append(title,description,grantLabel,operationLabel,payloadLabel,load,dispatch,save,resultLabel,resultView);
  document.body.append(panel);
  load.click();
}
