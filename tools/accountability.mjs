import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {operationCatalog} from '../dist/sdk/application.js';

const schema=JSON.parse(await readFile('dist/sdk/command.schema.json','utf8'));
const variants=schema.oneOf??schema.anyOf;
const names=variants.map(shape=>shape.properties.type.const).sort();
const operations=operationCatalog.map(operation=>operation.id).sort();
if(JSON.stringify(names)!==JSON.stringify(operations)||new Set(names).size!==names.length) {
  throw new Error('Command schema and catalog disagree.');
}

const authored={
  workspace:{
    file:['files','restore','backup','capture','shortcut-settings','shortcut-remap','refresh','new-project','rename-project','cancel-project','project-picker','file-trigger','privacy-info'],
    history:['undo','redo','save','close-save','close-discard','close-cancel','delete-layer','edit-trigger'],
    image:['crop-mode','layer-size','turn-left','turn-right','flip-horizontal','flip-vertical','canvas-fit-layers','canvas-fit-image','canvas-mode','canvas-aspect'],
    drawing:['editor-tool','draw-color','draw-width','fill-tolerance','draw-fill','selection-crop','text','mask'],
    view:['zoom-in','zoom-out','zoom-reset','zoom-actual','fit-all','pan-mode','view-trigger','show-outside','drop'],
    export:['export','copy-image','close-export','resolution','compare-source'],
    typography:['custom-font-files','direct-text'],
    quality:['quality-tools','quality-compare','quality-optimize','quality-batch','quality-save','quality-apply','quality-cancel','quality-close']
  },
  dynamic:{
    'selection properties':'layer.put, redaction.put, layer.remove, redaction.remove',
    'object menu and stack arrows':'layer.reorder, layer.move, layer.placeBefore, layer.put, layer.remove, redaction.remove',
    'layer list, transform handles and tools':'view selection or layer.put, redaction.put, canvas.bounds, resource.import',
    'composition strip':'scoped local view or empty workspace, project.create, project.rename; close only hides a view',
    'local images and incoming items':'resource.original, image.inspect, image.analyze, inbox.clear, layer.placeImage',
    'custom font library':'font.importBatch, font.remove, resource.import, resource.deliver',
    'inline artwork text and typography':'native input/selection/IME, shared live paint, layer.put for text groups and typography patches',
    'canvas, filter and export forms':'canvas.bounds, layer.put, export.render',
    'Local QA grants, fixture form and downloads':'development policy and vetted command examples, absent from Standard',
    'global shortcut helper':'Chrome window, desktop picker, one video frame, resource.import and project.create'
  },
  boundaries:{
    'indexed-db':{from:'IndexedStore',effect:'version 1 aggregate holds originals, current and parked compositions, history and receipts',evidence:'tests/usability.test.mjs; tools/sequence.mjs',live:'PASS'},
    'browser-picker':{from:'capture.ts, capture-document.ts',effect:'user consents to screen/window; token stays in chooser context; stop video tracks, no audio',evidence:'tests/extension.test.mjs; tests/toolbar.test.mjs',live:'BLOCKED'},
    'browser-context-menu':{from:'worker.ts, context-image.ts',effect:'explicit click grants activeTab injection, bounded fetch of the clicked image with same-origin credentials; no redirects',evidence:'tests/editor-interaction.test.mjs',live:'BLOCKED'},
    'files-and-clipboard':{from:'workspace.ts',effect:'user-selected file, drop or explicit paste; Copy Image writes flattened PNG and strips source metadata',evidence:'tests/editor-interaction.test.mjs',live:'DEFERRED'},
    'fonts':{from:'browser-media.ts, font-zip.ts',effect:'local FontFace loads; custom bytes hashed, validated and gated; offline presets are packaged',evidence:'tests/fonts.test.mjs',live:'PASS'},
    'browser-renderer':{from:'browser-media.ts, quality.ts',effect:'Canvas2D raster, image codecs, terminal redaction, local download; runtime-dependent font and color output',evidence:'tests/quality.test.mjs; tools/scenario.mjs',live:'PASS'},
    'object-url-downloads':{from:'workspace.ts, dev/workspace-profile.ts',effect:'explicit browser download; delayed object URL revocation; backups and untouched originals can disclose underlying pixels',evidence:'tests/extension.test.mjs; tests/editor-interaction.test.mjs',live:'PASS'},
    'commerce-and-native':{from:'manifest.json, policy.ts',effect:'no live purchase SDK, backend, listener, telemetry, native bridge or host grants',evidence:'tools/assets.mjs',live:'PASS'}
  }
};

const html=await readFile('extension/index.html','utf8');
const ids=[...html.matchAll(/\b(?:button|select|input|textarea|div)\b[^>]*\bid="([^"]+)"/g)].map(match=>match[1]);
const staticControls=[...html.matchAll(/<(?:button|select|input|textarea)\b[^>]*\bid="([^"]+)"/g)].map(match=>match[1]);
const accounted=Object.values(authored.workspace).flat().sort();
const actionable=[...new Set([...staticControls,'drop'])].sort();
if(JSON.stringify(actionable)!==JSON.stringify(accounted)||ids.length!==new Set(ids).size) {
  throw new Error('HTML control map drift. Missing mappings: '+actionable.filter(id=>!accounted.includes(id))+
    '; stale mappings: '+accounted.filter(id=>!actionable.includes(id)));
}
const trace=JSON.parse(await readFile(process.argv[2],'utf8'));
const successes=new Set(trace.trace.filter(step=>step.outcome==='ok').map(step=>step.type));
const negatives=new Set(trace.trace.filter(step=>step.outcome!=='ok').map(step=>step.type));
for(const id of names) if(!successes.has(id)||!negatives.has(id)) throw new Error('Missing conformance evidence for '+id);
const errors=[...new Set(trace.trace.map(step=>step.outcome).filter(outcome=>outcome!=='ok'))].sort();
const forms=[...html.matchAll(/<form(?:\s[^>]*)?>([\s\S]*?)<\/form>/g)].map(([markup,body],index)=>({
  form:markup.match(/<form[^>]+id="([^"]+)"/)?.[1]??'dialog-form-'+index,
  controls:[...body.matchAll(/<(?:button|select|input|textarea)\b([^>]*)>/g)]
    .filter(match=>!/(?:^|\s)id=/.test(match[1]))
    .map(match=>match[1].match(/\bname="([^"]+)"/)?.[1]??match[0].match(/^<\w+/)[0].slice(1))
}));
const report={
  commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  scope:'Synthetic canonical command sequence and named static workspace IDs. Dynamic groups documented separately.',
  environment:{node:process.version,platform:process.platform,chromium:trace.profile,seed:trace.seed},
  operations:operationCatalog.map(operation=>({...operation,
    envelope:variants.find(shape=>shape.properties.type.const===operation.id),
    outcomes:trace.trace.flatMap((step,index)=>step.type===operation.id?[{
      index,outcome:step.outcome,revision:step.revision,returnedFields:Object.keys(step.value??{})
    }]:[]),
    target:'Explicit local view or legacy selected composition. Resources and receipts remain shared within the local profile.',
    source:operation.mode==='effect'?'src/application.ts':'src/application.ts and src/core.ts',
    evidence:'docs/implementation/evidence/ui-conformance-sequence.json',
    positive:'PASS',negative:'PASS'
  })),
  denominator:{catalog:{mapped:names.length,total:variants.length},staticInteractiveIds:{mapped:accounted.length,total:actionable.length},
    conformance:{positive:successes.size,negative:negatives.size,total:names.length,observedErrors:errors},
    dynamicGroups:Object.keys(authored.dynamic).length,effectBoundaries:Object.keys(authored.boundaries).length},
  forms,
  canvasQualification:{
    evidence:'tests/canvas-transform.test.mjs and docs/implementation/CANVAS_INTERACTION_ROOT_CAUSE.md',
    commands:['layer.put','canvas.bounds','project.create','layer.placeImage','history.undo','history.redo','export.render'],
    boundaries:['captured primary pointer to scoped command','native textarea to controlled preview','view-only close to durable reopen'],
    installed:'BLOCKED in the managed Cloud browser'
  },
  ...authored,
  gaps:['Static mapping is not a claim of exhaustive interactive-path coverage.',
    'Schema rejection counts as a negative outcome. Full operation-specific error combinations and all lifecycle fault schedules are deferred.',
    'Managed Chromium blocks installed extension, native menu, Windows global shortcut and platform permission qualification.']
};
const output=JSON.stringify(report,null,2)+'\n';
if(process.argv[3]) await writeFile(process.argv[3],output);
console.log(JSON.stringify(report.denominator,null,2));
