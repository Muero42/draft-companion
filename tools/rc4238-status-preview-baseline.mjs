import {beforeDiagnosticPreviewRuntime,beforeDiagnosticPreviewAuthority} from './rc4239-diagnostic-preview-baseline.mjs';
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
export const statusPreviewBinding=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/rc4238/release-binding.json',import.meta.url)));
export const statusPreviewBlob=text=>{const b=Buffer.from(text.replace(/\r\n/g,'\n'));return crypto.createHash('sha1').update(Buffer.from(`blob ${b.length}\0`)).update(b).digest('hex');};
export function beforeStatusPreviewRuntime(text){text=beforeDiagnosticPreviewRuntime(text);for(const p of [...(statusPreviewBinding().runtimePatches||[])].reverse()){if(!text.includes(p.value))continue;assert.equal(text.split(p.value).length,2,'unique presentation inverse');text=text.replace(p.value,p.old);}return text.replaceAll('v11.8.0-rc4.238','v11.8.0-rc4.237');}
export function beforeStatusPreviewAuthority(d){
 d=beforeDiagnosticPreviewAuthority(d);
 if(d['PITTI_CURRENT_STATE.json']?.authority?.source_candidate!=='v11.8.0-rc4.238')return d;
 const copy=structuredClone(d),f=statusPreviewBinding();
 for(const e of [...f.patch].reverse()){
  if(e.documentPrefix){assert(copy[e.file].startsWith(e.documentPrefix));copy[e.file]=copy[e.file].slice(e.documentPrefix.length);continue;}
  const keys=e.path.split('.');let v=copy[e.file];for(const k of keys.slice(0,-1))v=v[k];v[keys.at(-1)]=structuredClone(e.old);
 }
 copy['PITTI_HANDOFF_SEAL.json'].integrity=structuredClone(f.previousSeal);copy['app.js']=beforeStatusPreviewRuntime(copy['app.js']);return copy;
}
export function validateStatusPreviewAuthority(d,validatePrevious){
 const f=statusPreviewBinding(),errors=[];
 if(f.version!=='v11.8.0-rc4.238'||f.generation!=='20261018T1656Z-v315'||f.parent!=='fc26e0807f8b119665bb38524dfe95f47b4bc524'||f.gate!=='RC4238_LOCAL_PACKAGE_PREVIEW_AUTHORIZATION_REQUIRED')errors.push('status Preview identity drift');
 for(const e of f.patch){if(e.documentPrefix){if(!d[e.file]?.startsWith(e.documentPrefix))errors.push(e.file+' prefix drift');continue;}let value=d[e.file];for(const k of e.path.split('.'))value=value?.[k];if(JSON.stringify(value)!==JSON.stringify(e.value))errors.push(e.file+' '+e.path+' drift');}
 if(statusPreviewBlob(d['app.js']||'')!==f.runtimeBlobs['app.js'])errors.push('status Preview runtime drift');
 if(errors.length)return errors;try{return validatePrevious(beforeStatusPreviewAuthority(d));}catch(e){return ['status Preview inverse failed: '+e.message];}
}
