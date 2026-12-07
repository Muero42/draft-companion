import {beforeWaiverPreviewRuntime,beforeWaiverPreviewAuthority} from './rc4243-waiver-preview-baseline.mjs';
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
export const overviewPreviewBinding=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/rc4242/release-binding.json',import.meta.url)));
export const overviewPreviewBlob=text=>{const b=Buffer.from(text.replace(/\r\n/g,'\n'));return crypto.createHash('sha1').update(Buffer.from(`blob ${b.length}\0`)).update(b).digest('hex');};
export function beforeOverviewPreviewRuntime(text){text=beforeWaiverPreviewRuntime(text);for(const p of [...(overviewPreviewBinding().runtimePatches||[])].reverse()){if(!text.includes(p.value))continue;assert.equal(text.split(p.value).length,2,'unique Waiver diagnostic inverse');text=text.replace(p.value,p.old);}return text.replaceAll('v11.8.0-rc4.242','v11.8.0-rc4.241');}
export function beforeOverviewPreviewAuthority(d){
 d=beforeWaiverPreviewAuthority(d);
 if(d['PITTI_CURRENT_STATE.json']?.authority?.source_candidate!=='v11.8.0-rc4.242')return d;
 const copy=structuredClone(d),f=overviewPreviewBinding();
 for(const e of [...f.patch].reverse()){
  if(e.documentPrefix){assert(copy[e.file].startsWith(e.documentPrefix));copy[e.file]=copy[e.file].slice(e.documentPrefix.length);continue;}
  const keys=e.path.split('.');let v=copy[e.file];for(const k of keys.slice(0,-1))v=v[k];v[keys.at(-1)]=structuredClone(e.old);
 }
 copy['PITTI_HANDOFF_SEAL.json'].integrity=structuredClone(f.previousSeal);copy['app.js']=beforeOverviewPreviewRuntime(copy['app.js']);return copy;
}
export function validateOverviewPreviewAuthority(d,validatePrevious){
 const f=overviewPreviewBinding(),errors=[];
 if(f.version!=='v11.8.0-rc4.242'||f.generation!=='20261021T1049Z-v319'||f.parent!=='5289885d15ff3fab46d8921023fe48b481191285'||f.gate!=='RC4242_LOCAL_PACKAGE_PREVIEW_AUTHORIZATION_REQUIRED')errors.push('status Preview identity drift');
 for(const e of f.patch){if(e.documentPrefix){if(!d[e.file]?.startsWith(e.documentPrefix))errors.push(e.file+' prefix drift');continue;}let value=d[e.file];for(const k of e.path.split('.'))value=value?.[k];if(JSON.stringify(value)!==JSON.stringify(e.value))errors.push(e.file+' '+e.path+' drift');}
 if(overviewPreviewBlob(d['app.js']||'')!==f.runtimeBlobs['app.js'])errors.push('status Preview runtime drift');
 if(errors.length)return errors;try{return validatePrevious(beforeOverviewPreviewAuthority(d));}catch(e){return ['status Preview inverse failed: '+e.message];}
}
