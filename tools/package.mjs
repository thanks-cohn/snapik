import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile,utimes,mkdtemp,rename,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {audit,sha256} from './assets.mjs';

const profile=process.argv[2]??'standard';
if (!['standard','development'].includes(profile) || process.argv.length>3) throw new Error('Unknown package profile');
const development=profile==='development';
const basename=development?'snipar-dev.zip':'snipar.zip';
const root=resolve(development?'dist/unpacked-dev':'dist/unpacked');
const inventory=await audit(root,profile,JSON.parse(await readFile(root+'.inventory.json','utf8')));
const files=inventory.map(entry=>entry.path);
for(const file of files) await utimes(root+'/'+file,new Date(0),new Date(0));
const path=resolve('dist',basename);
const staging=await mkdtemp(resolve('dist','.package-'));
try {
  const archive=resolve(staging,basename);
  const zip=spawnSync('zip',['-X','-q',archive,...files],{cwd:root,stdio:'inherit',env:{...process.env,TZ:'UTC'}});
  if(zip.status!==0) throw new Error('ZIP packaging failed');
  const check=spawnSync('unzip',['-t',archive],{stdio:'inherit'});
  if(check.status!==0) throw new Error('ZIP verification failed');
  const list=spawnSync('unzip',['-Z1',archive],{encoding:'utf8'});
  if(list.status!==0 || list.stdout.trim().split('\n').sort().join('\n')!==[...files].sort().join('\n')) {
    throw new Error('ZIP member inventory mismatch.');
  }
  for(const asset of inventory) {
    const member=spawnSync('unzip',['-p',archive,asset.path],{maxBuffer:asset.bytes+65536});
    if (member.status!==0 || sha256(member.stdout)!==asset.sha256) throw new Error('ZIP member mismatch: '+asset.path);
  }
  const digest=createHash('sha256').update(await readFile(archive)).digest('hex');
  await rename(archive,path);
  await writeFile('dist/'+basename+'.sha256',digest+'  '+basename+'\n');
  const sums=[];
  for(const name of ['snipar.zip','snipar-dev.zip']) {
    try {sums.push((await readFile('dist/'+name+'.sha256','utf8')).trim());}
    catch(error) {if(error.code!=='ENOENT') throw error;}
  }
  await writeFile('dist/SHA256SUMS.txt',sums.join('\n')+'\n');
  console.log(digest+'  dist/'+basename);
} finally {
  await rm(staging,{recursive:true,force:true});
}
