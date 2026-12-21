import {mkdir,copyFile,writeFile,readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {z} from 'zod';

await mkdir('dist/unpacked',{recursive:true});
for (const file of ['manifest.json','index.html','style.css','worker.js']) {
  await copyFile('extension/'+file,'dist/unpacked/'+file);
}
await writeFile('dist/unpacked/THIRD_PARTY.txt','Zod 4.3.6 (MIT)\n\n'+await readFile('node_modules/zod/LICENSE','utf8'));
await build({entryPoints:['src/workspace.ts'],outdir:'dist/unpacked',bundle:true,minify:true,format:'esm',target:'chrome140'});
await build({entryPoints:['src/contracts.ts','src/application.ts','src/browser-media.ts','src/indexed-store.ts','src/policy.ts'],
  outdir:'dist/sdk',bundle:true,splitting:true,format:'esm',target:'es2022'});
const contracts = await import('../dist/sdk/contracts.js');
for (const name of ['command','archive','project','resource']) {
  const schema = z.toJSONSchema(contracts[name]);
  await writeFile('dist/sdk/'+name+'.schema.json',JSON.stringify(schema,null,2)+'\n');
}
