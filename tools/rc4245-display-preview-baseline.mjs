import {beforeByePreviewRuntime,beforeByePreviewAuthority} from './rc4246-bye-preview-baseline.mjs';
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
export const displayPreviewBinding=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/rc4245/release-binding.json',import.meta.url)));
export const displayPreviewBlob=text=>{const b=Buffer.from(text.replace(/\r\n/g,'\n'));return crypto.createHash('sha1').update(Buffer.from(`blob ${b.length}\0`)).update(b).digest('hex');};
export function beforeVerifiedByeRuntime(text){text=text.replace(/\r\n/g,'\n');for(const p of [...(displayPreviewBinding().runtimePatches||[])].reverse()){if(!text.includes(p.value))continue;assert.equal(text.split(p.value).length,2,'unique verified-bye inverse');text=text.replace(p.value,p.old);}return text;}
export const beforeDisplayPreviewRuntime=text=>beforeVerifiedByeRuntime(beforeByePreviewRuntime(text)).replaceAll('v11.8.0-rc4.245','v11.8.0-rc4.244');
export function beforeDisplayPreviewAuthority(d){
 d=beforeByePreviewAuthority(d);
 if(d['PITTI_CURRENT_STATE.json']?.authority?.source_candidate!=='v11.8.0-rc4.245')return d;
 const copy=structuredClone(d),f=displayPreviewBinding();
 for(const e of [...f.patch].reverse()){
  if(e.documentPrefix){assert(copy[e.file].startsWith(e.documentPrefix));copy[e.file]=copy[e.file].slice(e.documentPrefix.length);continue;}
  const keys=e.path.split('.');let v=copy[e.file];for(const k of keys.slice(0,-1))v=v[k];v[keys.at(-1)]=structuredClone(e.old);
 }
 copy['PITTI_HANDOFF_SEAL.json'].integrity=structuredClone(f.previousSeal);copy['app.js']=beforeDisplayPreviewRuntime(copy['app.js']);return copy;
}
export function validateDisplayPreviewAuthority(d,validatePrevious){
 const f=displayPreviewBinding(),errors=[];
 if(f.version!=='v11.8.0-rc4.245'||f.generation!=='20261024T1048Z-v322'||f.parent!=='8c31f14ab21848206296fc0522cde465b836e594'||f.gate!=='RC4245_LOCAL_PACKAGE_PREVIEW_AUTHORIZATION_REQUIRED')errors.push('status Preview identity drift');
 for(const e of f.patch){if(e.documentPrefix){if(!d[e.file]?.startsWith(e.documentPrefix))errors.push(e.file+' prefix drift');continue;}let value=d[e.file];for(const k of e.path.split('.'))value=value?.[k];if(JSON.stringify(value)!==JSON.stringify(e.value))errors.push(e.file+' '+e.path+' drift');}
 if(displayPreviewBlob(d['app.js']||'')!==f.runtimeBlobs['app.js'])errors.push('status Preview runtime drift');
 if(errors.length)return errors;try{return validatePrevious(beforeDisplayPreviewAuthority(d));}catch(e){return ['status Preview inverse failed: '+e.message];}
}
