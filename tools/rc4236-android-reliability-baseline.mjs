import {beforeP0ReleaseRuntime,beforeP0ReleaseAuthority} from './rc4237-p0-release-baseline.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
export const reliabilityBinding=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/rc4236/release-binding.json',import.meta.url)));
export const reliabilityBlob=text=>{const b=Buffer.from(text.replace(/\r\n/g,'\n'));return crypto.createHash('sha1').update(Buffer.from(`blob ${b.length}\0`)).update(b).digest('hex')};
export function beforeReliabilityRuntime(text){
  text=beforeP0ReleaseRuntime(text);
  const f=reliabilityBinding();
  // Other files and already reconstructed historical layers remain unchanged.
  for(const p of [...f.runtimePatches].reverse()){
    if(!text.includes(p.value))continue;
    assert.equal(text.split(p.value).length,2,'unique reliability inverse '+p.name);
    text=text.replace(p.value,p.old);
  }
  return text.replaceAll(f.version,'v11.8.0-rc4.235');
}
export function beforeReliabilityAuthority(d){
  d=beforeP0ReleaseAuthority(d);
  if(d['PITTI_CURRENT_STATE.json']?.authority?.source_candidate!=='v11.8.0-rc4.236')return d;
  const copy=structuredClone(d),f=reliabilityBinding();
  for(const e of [...f.patch].reverse()){
    if(e.documentPrefix){assert(copy[e.file].startsWith(e.documentPrefix));copy[e.file]=copy[e.file].slice(e.documentPrefix.length);continue;}
    const keys=e.path.split('.');let x=copy[e.file];for(const k of keys.slice(0,-1))x=x[k];
    if(e.old===undefined)delete x[keys.at(-1)];else x[keys.at(-1)]=structuredClone(e.old);
  }
  copy['PITTI_HANDOFF_SEAL.json'].integrity=structuredClone(f.previousSeal);
  copy['app.js']=beforeReliabilityRuntime(copy['app.js']);return copy;
}
export function validateReliabilityAuthority(d,validatePrevious){
  const f=reliabilityBinding(),errors=[];
  if(f.version!=='v11.8.0-rc4.236'||f.parent!=='309430900c32af7f2ae99b855bdd042aaf166bb7'||f.gate!=='RC4236_LOCAL_ANDROID_RELIABILITY_PUBLICATION_NOT_AUTHORIZED')errors.push('reliability candidate identity drift');
  for(const e of f.patch){
    if(e.documentPrefix){if(!d[e.file]?.startsWith(e.documentPrefix))errors.push(e.file+' reliability prefix drift');continue;}
    let actual=d[e.file];for(const k of e.path.split('.'))actual=actual?.[k];
    if(JSON.stringify(actual)!==JSON.stringify(e.value))errors.push(e.file+' '+e.path+' reliability authority drift');
  }
  if(reliabilityBlob(d['app.js']||'')!==f.runtimeBlobs['app.js'])errors.push('reliability app bytes drift');
  if(errors.length)return errors;
  try{return validatePrevious(beforeReliabilityAuthority(d));}catch(e){return ['reliability inverse failed: '+e.message];}
}
