import {mkdir,copyFile,writeFile,readFile,mkdtemp,rename,rm,cp} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {z} from 'zod';
import {audit} from './assets.mjs';

const profile = process.argv[2] ?? 'standard';
if (!['standard','development'].includes(profile) || process.argv.length>3) throw new Error('Unknown build profile');
const development = profile==='development';
const destination = development ? 'dist/unpacked-dev' : 'dist/unpacked';
await mkdir('dist',{recursive:true});
const outdir = await mkdtemp('dist/.extension-');
try {
const developmentModule = fileURLToPath(new URL('../src/dev/workspace-profile.ts',import.meta.url));
for (const file of ['index.html','style.css','boot.js','capture.html']) {
  await copyFile('extension/'+file,outdir+'/'+file);
}
await cp('extension/icons',outdir+'/icons',{recursive:true});
const manifest = JSON.parse(await readFile('extension/manifest.json','utf8'));
if (development) {
  manifest.name = 'SNAPIK Local QA';
  manifest.description = 'Development build with offline premium test controls.';
  manifest.action.default_title = 'Open SNAPIK Local QA';
  manifest.version_name = manifest.version+' Local QA';
}
await writeFile(outdir+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');
const dependency = JSON.parse(await readFile('node_modules/zod/package.json','utf8'));
const fflate=JSON.parse(await readFile('node_modules/fflate/package.json','utf8'));
await writeFile(outdir+'/THIRD_PARTY.txt','Zod '+dependency.version+' (MIT)\n\n'+await readFile('node_modules/zod/LICENSE','utf8')+
  '\nfflate '+fflate.version+' (MIT)\n\n'+await readFile('node_modules/fflate/LICENSE','utf8'));
let localCatalog;
try {localCatalog=JSON.parse(await readFile('dist/presets/catalog.json','utf8'));}
catch(error) {if(error.code!=='ENOENT') throw error;}
const presetPlugin={
  name:'offline-font-catalog',
  setup(builder) {
    builder.onLoad({filter:/[/\\]preset-catalog\.ts$/},()=>localCatalog?
      {loader:'js',contents:'export const presetFamilies='+JSON.stringify(localCatalog.families.map(family=>({
        id:family.id,name:family.name,category:family.category,faces:family.faces.map(face=>({
          path:face.path,style:face.style,weight:face.weight,axes:face.axes
        }))
      })))}:undefined);
  }
};
if(localCatalog) await cp('dist/presets',outdir+'/fonts',{recursive:true});
else {
  manifest.version_name=(manifest.version_name??manifest.version)+' · No offline fonts';
  await writeFile(outdir+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');
  console.warn('Offline presets unavailable. Run npm run fonts:prepare to build the complete catalog.');
}
const workspace = await build({entryPoints:['src/workspace.ts'],outdir,bundle:true,minify:true,format:'esm',target:'chrome140',
  metafile:true,plugins:[presetPlugin,...(development ? [{
    name:'local-qa-profile',
    setup(builder) {
      builder.onResolve({filter:/^\.\/workspace-profile\.js$/},args=>
        resolve(args.importer)===resolve('src/workspace.ts') ? {path:developmentModule} : undefined);
    }
  }] : [])]});
const worker=await build({entryPoints:['src/worker.ts','src/capture-document.ts'],outdir,bundle:true,minify:true,format:'iife',target:'chrome140',metafile:true,plugins:[presetPlugin]});
if (Object.values(worker.metafile.outputs).some(output=>output.imports.length) ||
  Object.keys(worker.metafile.inputs).some(path=>path.startsWith('src/dev/'))) throw new Error('Worker bundle isolation failed');
const inputs = Object.keys(workspace.metafile.inputs);
if (inputs.some(path=>path.startsWith('src/dev/'))!==development ||
    !inputs.some(path=>path.startsWith('node_modules/zod/')) ||
    Object.values(workspace.metafile.outputs).some(output=>output.imports.length>0)) {
  throw new Error('Workspace bundle violates profile or dependency isolation.');
}
const records=await audit(outdir,profile);
const previous=outdir+'-previous';
let replaced=false;
try {
  await rename(destination,previous);
  replaced=true;
} catch(error) {
  if (error.code!=='ENOENT') throw error;
}
try {await rename(outdir,destination);}
catch(error) {
  if(replaced) await rename(previous,destination);
  throw error;
}
if(replaced) await rm(previous,{recursive:true,force:true});
await writeFile(destination+'.inventory.json',JSON.stringify(records,null,2)+'\n');
if (!development) {
  await build({entryPoints:['src/contracts.ts','src/application.ts','src/browser-media.ts','src/indexed-store.ts','src/policy.ts'],
    outdir:'dist/sdk',bundle:true,splitting:true,format:'esm',target:'es2022',plugins:[presetPlugin]});
  const contracts = await import('../dist/sdk/contracts.js');
  for (const name of ['command','archive','project','resource']) {
    const schema = z.toJSONSchema(contracts[name]);
    await writeFile('dist/sdk/'+name+'.schema.json',JSON.stringify(schema,null,2)+'\n');
  }
}

} finally {await rm(outdir,{recursive:true,force:true});}
