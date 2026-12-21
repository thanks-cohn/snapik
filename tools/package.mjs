import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile,utimes,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';

const root=resolve('dist/unpacked');
const files=['THIRD_PARTY.txt','index.html','manifest.json','style.css','worker.js','workspace.js'];
if (JSON.stringify((await readdir(root)).sort())!==JSON.stringify(files)) throw new Error('Unexpected unpacked package contents');
const manifest=JSON.parse(await readFile(root+'/manifest.json','utf8'));
if (manifest.manifest_version!==3||manifest.permissions?.length||manifest.host_permissions?.length||
    manifest.externally_connectable||!manifest.content_security_policy.extension_pages.includes("connect-src 'none'")) {
  throw new Error('Unexpected manifest permissions or policy');
}
for (const name of ['index.html','worker.js','workspace.js']) {
  const source=await readFile(root+'/'+name,'utf8');
  if (/https?:\/\/[^\s"']+\.stripe\.com|__SNIPAR_TEST|PRIVATE_SOURCE_CANARY|<script\s+[^>]*src=["']https?:/i.test(source)) {
    throw new Error('Unexpected external code, commerce endpoint or test fixture');
  }
}
for(const file of files) await utimes(root+'/'+file,new Date(0),new Date(0));
const path=resolve('dist/snipar.zip');
const zip=spawnSync('zip',['-X','-q','-FS',path,...files],{cwd:root,stdio:'inherit',env:{...process.env,TZ:'UTC'}});
if(zip.status!==0) throw new Error('ZIP packaging failed');
const check=spawnSync('unzip',['-t',path],{stdio:'inherit'});
if(check.status!==0) throw new Error('ZIP verification failed');
const digest=createHash('sha256').update(await readFile(path)).digest('hex');
await writeFile('dist/snipar.zip.sha256',digest+'  snipar.zip\n');
console.log(digest+'  dist/snipar.zip');
