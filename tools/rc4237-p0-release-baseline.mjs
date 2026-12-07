import {beforeStatusPreviewRuntime,beforeStatusPreviewAuthority} from './rc4238-status-preview-baseline.mjs';
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
export const p0ReleaseBinding=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/rc4237/release-binding.json',import.meta.url)));
export const p0ReleaseBlob=text=>{const b=Buffer.from(text.replace(/\r\n/g,'\n'));return crypto.createHash('sha1').update(Buffer.from(`blob ${b.length}\0`)).update(b).digest('hex');};
export function beforeP0ReleaseRuntime(text){text=beforeStatusPreviewRuntime(text);for(const p of [...(p0ReleaseBinding().runtimePatches||[])].reverse()){if(!text.includes(p.value))continue;assert.equal(text.split(p.value).length,2,'unique local Trade diagnostic inverse');text=text.replace(p.value,p.old);}return text.replaceAll('v11.8.0-rc4.237','v11.8.0-rc4.236');}
export function beforeP0ReleaseAuthority(d){
 d=beforeStatusPreviewAuthority(d);
 if(d['PITTI_CURRENT_STATE.json']?.authority?.source_candidate!=='v11.8.0-rc4.237')return d;
 const copy=structuredClone(d),f=p0ReleaseBinding();
 for(const e of [...f.patch].reverse()){
  if(e.documentPrefix){assert(copy[e.file].startsWith(e.documentPrefix));copy[e.file]=copy[e.file].slice(e.documentPrefix.length);continue;}
  const keys=e.path.split('.');let v=copy[e.file];for(const k of keys.slice(0,-1))v=v[k];
  if(e.old===undefined)delete v[keys.at(-1)];else v[keys.at(-1)]=structuredClone(e.old);
 }
 copy['PITTI_HANDOFF_SEAL.json'].integrity=structuredClone(f.previousSeal);
 copy['app.js']=beforeP0ReleaseRuntime(copy['app.js']);return copy;
}
export function validateP0ReleaseAuthority(d,validatePrevious){
 const f=p0ReleaseBinding(),errors=[];
 if(f.version!=='v11.8.0-rc4.237'||f.parent!=='cab53e003dd013b8687096dd024abcc0fd673de5'||f.generation!=='20261015T1756Z-v314'||f.gate!=='RC4237_LOCAL_PACKAGE_PREVIEW_AUTHORIZATION_REQUIRED')errors.push('P0 release identity drift');
 for(const e of f.patch){
  if(e.documentPrefix){if(!d[e.file]?.startsWith(e.documentPrefix))errors.push(e.file+' P0 release prefix drift');continue;}
  let value=d[e.file];for(const k of e.path.split('.'))value=value?.[k];
  if(JSON.stringify(value)!==JSON.stringify(e.value))errors.push(e.file+' '+e.path+' P0 release authority drift');
 }
 if(p0ReleaseBlob(d['app.js']||'')!==f.runtimeBlobs['app.js'])errors.push('P0 release runtime drift');
 if(errors.length)return errors;
 try{return validatePrevious(beforeP0ReleaseAuthority(d));}catch(e){return ['P0 release inverse failed: '+e.message];}
}
