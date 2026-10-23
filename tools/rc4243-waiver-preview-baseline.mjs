import {beforeExpiryPreviewRuntime,beforeExpiryPreviewAuthority} from './rc4244-expiry-preview-baseline.mjs';
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
export const waiverPreviewBinding=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/rc4243/release-binding.json',import.meta.url)));
export const waiverPreviewBlob=text=>{const b=Buffer.from(text.replace(/\r\n/g,'\n'));return crypto.createHash('sha1').update(Buffer.from(`blob ${b.length}\0`)).update(b).digest('hex');};
export function beforeWaiverPreviewRuntime(text){text=beforeExpiryPreviewRuntime(text);text=text.replace(/\r\n/g,'\n');for(const p of [...(waiverPreviewBinding().runtimePatches||[])].reverse()){if(!text.includes(p.value))continue;assert.equal(text.split(p.value).length,2,'unique drop-value inverse');text=text.replace(p.value,p.old);}return text.replaceAll('v11.8.0-rc4.243','v11.8.0-rc4.242');}
export function beforeWaiverPreviewAuthority(d){
 d=beforeExpiryPreviewAuthority(d);
 if(d['PITTI_CURRENT_STATE.json']?.authority?.source_candidate!=='v11.8.0-rc4.243')return d;
 const copy=structuredClone(d),f=waiverPreviewBinding();
 for(const e of [...f.patch].reverse()){
  if(e.documentPrefix){assert(copy[e.file].startsWith(e.documentPrefix));copy[e.file]=copy[e.file].slice(e.documentPrefix.length);continue;}
  const keys=e.path.split('.');let v=copy[e.file];for(const k of keys.slice(0,-1))v=v[k];v[keys.at(-1)]=structuredClone(e.old);
 }
 copy['PITTI_HANDOFF_SEAL.json'].integrity=structuredClone(f.previousSeal);copy['app.js']=beforeWaiverPreviewRuntime(copy['app.js']);return copy;
}
export function validateWaiverPreviewAuthority(d,validatePrevious){
 const f=waiverPreviewBinding(),errors=[];
 if(f.version!=='v11.8.0-rc4.243'||f.generation!=='20261022T0635Z-v320'||f.parent!=='89ced585ec398fad310d756b93fe7056b0142f3d'||f.gate!=='RC4243_LOCAL_PACKAGE_PREVIEW_AUTHORIZATION_REQUIRED')errors.push('status Preview identity drift');
 for(const e of f.patch){if(e.documentPrefix){if(!d[e.file]?.startsWith(e.documentPrefix))errors.push(e.file+' prefix drift');continue;}let value=d[e.file];for(const k of e.path.split('.'))value=value?.[k];if(JSON.stringify(value)!==JSON.stringify(e.value))errors.push(e.file+' '+e.path+' drift');}
 if(waiverPreviewBlob(d['app.js']||'')!==f.runtimeBlobs['app.js'])errors.push('status Preview runtime drift');
 if(errors.length)return errors;try{return validatePrevious(beforeWaiverPreviewAuthority(d));}catch(e){return ['status Preview inverse failed: '+e.message];}
}
