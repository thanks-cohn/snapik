import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile,utimes,readdir,mkdtemp,rename,rm} from 'node:fs/promises';
import {resolve} from 'node:path';

const profile=process.argv[2]??'standard';
if (!['standard','development'].includes(profile) || process.argv.length>3) throw new Error('Unknown package profile');
const development=profile==='development';
const basename=development?'snipar-dev.zip':'snipar.zip';
const root=resolve(development?'dist/unpacked-dev':'dist/unpacked');
const files=['THIRD_PARTY.txt','index.html','manifest.json','style.css','worker.js','workspace.js'];
if (JSON.stringify((await readdir(root)).sort())!==JSON.stringify(files)) throw new Error('Unexpected unpacked package contents');
const manifest=JSON.parse(await readFile(root+'/manifest.json','utf8'));
const forbiddenFields=['optional_permissions','host_permissions','optional_host_permissions',
  'externally_connectable','content_scripts','web_accessible_resources'];
if (manifest.manifest_version!==3 || JSON.stringify(manifest.permissions)!==JSON.stringify(['activeTab','contextMenus','scripting']) || manifest.name!==(development?'Snipar Local QA':'Snipar') ||
    manifest.background?.service_worker!=='worker.js' || !manifest.action?.default_title ||
    Object.hasOwn(manifest.action,'default_popup') || forbiddenFields.some(key=>Object.hasOwn(manifest,key)) ||
    manifest.content_security_policy?.extension_pages!=="script-src 'self'; object-src 'none'; connect-src 'none'") {
  throw new Error('Unexpected manifest, permissions or policy');
}
const html=await readFile(root+'/index.html','utf8');
if (!html.includes('<script type="module" src="workspace.js"></script>') ||
    !html.includes('<link rel="stylesheet" href="style.css">')) throw new Error('Missing workspace assets');
for (const name of ['index.html','worker.js','workspace.js']) {
  const source=await readFile(root+'/'+name,'utf8');
  if (/https?:\/\/[^\s"']+\.stripe\.com|PRIVATE_SOURCE_CANARY|<script\s+[^>]*src=["']https?:/i.test(source) ||
    (!development && /local-premium-tools|snipar-local-development|offline-fixture/.test(source))) {
    throw new Error('Unexpected external code, commerce endpoint or test fixture');
  }
}
const bundle=await readFile(root+'/workspace.js','utf8');
if(bundle.includes('local-premium-tools')!==development ||
  !(await readFile(root+'/THIRD_PARTY.txt','utf8')).includes('MIT')) throw new Error('Invalid bundle profile or notice');
for(const file of files) await utimes(root+'/'+file,new Date(0),new Date(0));
const path=resolve('dist',basename);
const staging=await mkdtemp(resolve('dist','.package-'));
try {
  const archive=resolve(staging,basename);
  const zip=spawnSync('zip',['-X','-q',archive,...files],{cwd:root,stdio:'inherit',env:{...process.env,TZ:'UTC'}});
  if(zip.status!==0) throw new Error('ZIP packaging failed');
  const check=spawnSync('unzip',['-t',archive],{stdio:'inherit'});
  if(check.status!==0) throw new Error('ZIP verification failed');
  const digest=createHash('sha256').update(await readFile(archive)).digest('hex');
  await rename(archive,path);
  await writeFile('dist/'+basename+'.sha256',digest+'  '+basename+'\n');
  console.log(digest+'  dist/'+basename);
} finally {
  await rm(staging,{recursive:true,force:true});
}
