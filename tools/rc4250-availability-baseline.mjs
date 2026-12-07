import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
export const availabilityBinding=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/rc4250/release-binding.json',import.meta.url)));
export const availabilityBlob=text=>{const bytes=Buffer.from(text.replace(/\r\n/g,'\n'));return crypto.createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');};
// Historical regression adapter only. Current functionality is tested directly.
export function beforeAvailabilityRuntime(text){
 for(const patch of [...availabilityBinding().runtimePatches].reverse()){
  if(text.includes(patch.value)){assert.equal(text.split(patch.value).length,2);text=text.replace(patch.value,patch.old);}
 }
 return text.replaceAll('v11.8.0-rc4.250','v11.8.0-rc4.249');
}
export function beforeAvailabilityAuthority(d){
 if(d['PITTI_CURRENT_STATE.json']?.authority?.source_candidate!=='v11.8.0-rc4.250')return d;
 const copy=structuredClone(d),f=availabilityBinding();
 for(const e of [...f.patch].reverse()){
  if(e.documentPrefix){assert(copy[e.file].startsWith(e.documentPrefix));copy[e.file]=copy[e.file].slice(e.documentPrefix.length);continue;}
  const keys=e.path.split('.');let target=copy[e.file];for(const key of keys.slice(0,-1))target=target[key];target[keys.at(-1)]=structuredClone(e.old);
 }
 copy['PITTI_HANDOFF_SEAL.json'].integrity=structuredClone(f.previousSeal);
 copy['app.js']=beforeAvailabilityRuntime(copy['app.js']);
 return copy;
}
export function validateAvailabilityAuthority(d,validatePrevious){
 const f=availabilityBinding(),errors=[];
 if(f.version!=='v11.8.0-rc4.250'||f.generation!=='20261105T1055Z-v327'||f.gate!=='RC4250_LOCAL_FUNCTIONAL_REVIEW_REQUIRED'||f.parent!=='ef0fd8450f66b8415ae99eac721bf4f495c8080c')errors.push('functional candidate identity drift');
 for(const e of f.patch){
  if(e.documentPrefix){if(!d[e.file]?.startsWith(e.documentPrefix))errors.push(e.file+' prefix drift');continue;}
  let value=d[e.file];for(const key of e.path.split('.'))value=value?.[key];
  if(JSON.stringify(value)!==JSON.stringify(e.value))errors.push(e.file+' '+e.path+' drift');
 }
 if(availabilityBlob(d['app.js']||'')!==f.runtimeBlobs['app.js'])errors.push('functional app drift');
 if(errors.length)return errors;
 try{return validatePrevious(beforeAvailabilityAuthority(d));}catch(e){return ['historical authority reconstruction failed: '+e.message];}
}
