import {beforeDisplayPreviewRuntime,beforeDisplayPreviewAuthority} from './rc4245-display-preview-baseline.mjs';
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
export const expiryPreviewBinding=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/rc4244/release-binding.json',import.meta.url)));
export const expiryPreviewBlob=text=>{const b=Buffer.from(text.replace(/\r\n/g,'\n'));return crypto.createHash('sha1').update(Buffer.from(`blob ${b.length}\0`)).update(b).digest('hex');};
export function beforeExpiryPreviewRuntime(text){text=beforeDisplayPreviewRuntime(text);text=text.replace(/\r\n/g,'\n');for(const p of [...(expiryPreviewBinding().runtimePatches||[])].reverse()){if(!text.includes(p.value))continue;assert.equal(text.split(p.value).length,2,'unique display/research inverse');text=text.replace(p.value,p.old);}return text.replaceAll('v11.8.0-rc4.244','v11.8.0-rc4.243');}
export function beforeExpiryPreviewAuthority(d){
 d=beforeDisplayPreviewAuthority(d);
 if(d['PITTI_CURRENT_STATE.json']?.authority?.source_candidate!=='v11.8.0-rc4.244')return d;
 const copy=structuredClone(d),f=expiryPreviewBinding();
 for(const e of [...f.patch].reverse()){
  if(e.documentPrefix){assert(copy[e.file].startsWith(e.documentPrefix));copy[e.file]=copy[e.file].slice(e.documentPrefix.length);continue;}
  const keys=e.path.split('.');let v=copy[e.file];for(const k of keys.slice(0,-1))v=v[k];v[keys.at(-1)]=structuredClone(e.old);
 }
 copy['PITTI_HANDOFF_SEAL.json'].integrity=structuredClone(f.previousSeal);copy['app.js']=beforeExpiryPreviewRuntime(copy['app.js']);return copy;
}
export function validateExpiryPreviewAuthority(d,validatePrevious){
 const f=expiryPreviewBinding(),errors=[];
 if(f.version!=='v11.8.0-rc4.244'||f.generation!=='20261023T1800Z-v321'||f.parent!=='6af956fa040f6fe529e96f0b84c52b3acaf44854'||f.gate!=='RC4244_LOCAL_PACKAGE_PREVIEW_AUTHORIZATION_REQUIRED')errors.push('status Preview identity drift');
 for(const e of f.patch){if(e.documentPrefix){if(!d[e.file]?.startsWith(e.documentPrefix))errors.push(e.file+' prefix drift');continue;}let value=d[e.file];for(const k of e.path.split('.'))value=value?.[k];if(JSON.stringify(value)!==JSON.stringify(e.value))errors.push(e.file+' '+e.path+' drift');}
 if(expiryPreviewBlob(d['app.js']||'')!==f.runtimeBlobs['app.js'])errors.push('status Preview runtime drift');
 if(errors.length)return errors;try{return validatePrevious(beforeExpiryPreviewAuthority(d));}catch(e){return ['status Preview inverse failed: '+e.message];}
}
