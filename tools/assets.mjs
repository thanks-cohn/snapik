import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {posix,resolve} from 'node:path';

const roots=new Set(['icons/layer-grabber.png','manifest.json','index.html','style.css','worker.js','workspace.js','THIRD_PARTY.txt','boot.js','capture.html','capture-document.js']);
export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

export async function inventory(root,dir='') {
  const records=[];
  for (const entry of await readdir(resolve(root,dir),{withFileTypes:true})) {
    const path=posix.join(dir,entry.name);
    if (entry.isDirectory() && /^(icons|fonts)(\/[a-zA-Z0-9_-]+)*$/.test(path)) {
      records.push(...await inventory(root,path));
    } else if (entry.isFile() && (roots.has(path) ||
      /^(?:icons\/[\w/-]+\.(?:png|svg)|fonts\/[\w/-]+\.(?:woff2|txt|json))$/.test(path))) {
      const bytes=await readFile(resolve(root,path));
      records.push({path,bytes:bytes.length,sha256:sha256(bytes)});
    } else throw new Error('Unexpected or unsafe extension asset: '+path);
  }
  return records.sort((a,b)=>a.path.localeCompare(b.path,'en'));
}

export async function audit(root,profile,expected) {
  const records=await inventory(root);
  if (expected && JSON.stringify(records)!==JSON.stringify(expected)) throw new Error('Package differs from the build inventory.');
  const paths=new Set(records.map(record=>record.path));
  for (const path of roots) if (!paths.has(path)) throw new Error('Missing required asset: '+path);
  const ref=(owner,raw)=>{
    if (/^(?:data:|#)/i.test(raw)) return;
    if (!/^[a-z0-9_.\/-]+$/i.test(raw) || raw.startsWith('/') || raw.split('/').includes('..')) {
      throw new Error('External or unsafe asset reference: '+owner+' '+raw);
    }
    if (!paths.has(posix.join(posix.dirname(owner),raw))) throw new Error('Missing referenced asset: '+raw);
  };
  const manifest=JSON.parse(await readFile(resolve(root,'manifest.json'),'utf8'));
  const {permissions,name,background,action}=manifest;
  if (manifest.manifest_version!==3 || name!==(profile==='development'?'SNAPIK Local QA':'SNAPIK') ||
    JSON.stringify([...permissions].sort())!==JSON.stringify(['activeTab','contextMenus','desktopCapture','scripting']) ||
    manifest.commands?.['capture-screen']?.global!==true || background?.service_worker!=='worker.js' || !action?.default_title ||
    manifest.content_security_policy?.extension_pages!=="script-src 'self'; object-src 'none'; connect-src 'none'" ||
    ['optional_permissions','host_permissions','optional_host_permissions','externally_connectable','content_scripts',
      'web_accessible_resources','sandbox','offscreen_documents'].some(key=>Object.hasOwn(manifest,key))) {
    throw new Error('Unexpected manifest, privileges or content security policy.');
  }
  for (const path of [background.service_worker,action.default_popup,manifest.options_page,
    ...Object.values(manifest.icons??{}),...Object.values(action.default_icon??{})]) if (path) ref('manifest.json',path);
  for (const {path} of records) {
    if (/\.(?:html|css|js|svg)$/.test(path)) {
      const source=await readFile(resolve(root,path),'utf8');
      if (/\b(?:Snipak|Snipar)\b/.test(source) || /https?:\/\/[^\s"']+\.stripe\.com|PRIVATE_SOURCE_CANARY/i.test(source) ||
        (profile==='standard' && /local-premium-tools|snipar-local-development|offline-fixture/.test(source))) {
        throw new Error('Unexpected test or commerce code in '+path);
      }
      if (/\.(?:html|svg)$/.test(path)) {
        if (/<script\b(?![^>]*\bsrc=)|\son\w+=/i.test(source)) throw new Error('Inline executable content in '+path);
        for (const match of source.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)) ref(path,match[1]);
      }
      if (path.endsWith('.css')) {
        for (const match of source.matchAll(/url\(\s*['"]?([^\s'")]+)['"]?\s*\)/gi)) ref(path,match[1]);
        if (/@import/i.test(source)) throw new Error('Stylesheet imports are not permitted.');
      }
    }
  }
  if(paths.has('fonts/catalog.json')) {
    const catalog=JSON.parse(await readFile(resolve(root,'fonts/catalog.json'),'utf8'));
    if(catalog.version!==1||catalog.families.length<100||
      new Set(catalog.families.map(family=>family.id)).size!==catalog.families.length) throw new Error('Invalid font catalog');
    const listed=new Set(['fonts/catalog.json']);
    for(const family of catalog.families) {
      ref('manifest.json',family.notice);
      listed.add(family.notice);
      for(const face of family.faces) {
        ref('manifest.json',face.path);
        const record=records.find(asset=>asset.path===face.path);
        if(record.sha256!==face.sha256) throw new Error('Font asset checksum mismatch: '+face.path);
        listed.add(face.path);
      }
    }
    for(const path of paths) if(path.startsWith('fonts/')&&!listed.has(path)&&
      !(path.endsWith('/README.txt')&&listed.has(path.replace('/README.txt','/LICENSE.txt')))) {
      throw new Error('Unexpected font asset: '+path);
    }
  }
  const bundle=await readFile(resolve(root,'workspace.js'),'utf8');
  if(bundle.includes('local-premium-tools')!==(profile==='development')) throw new Error('Wrong extension profile.');
  return records;
}
