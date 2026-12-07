import {beforeAvailabilityRuntime,beforeAvailabilityAuthority} from './rc4250-availability-baseline.mjs';
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
export const datePreviewBinding=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/rc4249/release-binding.json',import.meta.url)));
export const datePreviewBlob=text=>{const b=Buffer.from(text.replace(/\r\n/g,'\n'));return crypto.createHash('sha1').update(Buffer.from(`blob ${b.length}\0`)).update(b).digest('hex');};
export function publishedDatePreviewRuntime(text){
 text=beforeAvailabilityRuntime(text);
 if(!text.includes('function seasonWaiverResearchIdentity('))return text;
 for(const patch of [...datePreviewBinding().decisionQualityRepair.patches].reverse()){
  assert.equal(text.split(patch.new).length,2,'unique decision-quality inverse');
  text=text.replace(patch.new,patch.old);
 }
 return text;
}
export const beforeDatePreviewRuntime=text=>publishedDatePreviewRuntime(text).replaceAll('v11.8.0-rc4.249','v11.8.0-rc4.248');
export function beforeDatePreviewAuthority(d){
 d=beforeAvailabilityAuthority(d);
 if(d['PITTI_CURRENT_STATE.json']?.authority?.source_candidate!=='v11.8.0-rc4.249')return d;
 const copy=structuredClone(d),f=datePreviewBinding();
 for(const e of [...f.patch].reverse()){
  if(e.documentPrefix){assert(copy[e.file].startsWith(e.documentPrefix));copy[e.file]=copy[e.file].slice(e.documentPrefix.length);continue;}
  const keys=e.path.split('.');let v=copy[e.file];for(const k of keys.slice(0,-1))v=v[k];v[keys.at(-1)]=structuredClone(e.old);
 }
 copy['PITTI_HANDOFF_SEAL.json'].integrity=structuredClone(f.previousSeal);copy['app.js']=beforeDatePreviewRuntime(copy['app.js']);return copy;
}
export function validateDatePreviewAuthority(d,validatePrevious){
 const f=datePreviewBinding(),errors=[];
 if(f.version!=='v11.8.0-rc4.249'||f.generation!=='20261104T1306Z-v326'||f.parent!=='db8ee23f2cc4255b8b69a1fc7b199e28d8e73479'||f.gate!=='RC4249_LOCAL_PACKAGE_PREVIEW_AUTHORIZATION_REQUIRED')errors.push('status Preview identity drift');
 for(const e of f.patch){if(e.documentPrefix){if(!d[e.file]?.startsWith(e.documentPrefix))errors.push(e.file+' prefix drift');continue;}let value=d[e.file];for(const k of e.path.split('.'))value=value?.[k];if(JSON.stringify(value)!==JSON.stringify(e.value))errors.push(e.file+' '+e.path+' drift');}
 if(datePreviewBlob(d['app.js']||'')!==f.runtimeBlobs['app.js'])errors.push('status Preview runtime drift');
 if(errors.length)return errors;try{return validatePrevious(beforeDatePreviewAuthority(d));}catch(e){return ['status Preview inverse failed: '+e.message];}
}
