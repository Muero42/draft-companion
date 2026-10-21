import {beforeResearchPreviewRuntime,beforeResearchPreviewAuthority} from './rc4241-research-preview-baseline.mjs';
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
export const evidencePreviewBinding=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/rc4240/release-binding.json',import.meta.url)));
export const evidencePreviewBlob=text=>{const b=Buffer.from(text.replace(/\r\n/g,'\n'));return crypto.createHash('sha1').update(Buffer.from(`blob ${b.length}\0`)).update(b).digest('hex');};
export function beforeEvidencePreviewRuntime(text){text=beforeResearchPreviewRuntime(text);for(const p of [...(evidencePreviewBinding().runtimePatches||[])].reverse()){if(!text.includes(p.value))continue;assert.equal(text.split(p.value).length,2,'unique research pool inverse');text=text.replace(p.value,p.old);}return text.replaceAll('v11.8.0-rc4.240','v11.8.0-rc4.239');}
export function beforeEvidencePreviewAuthority(d){
 d=beforeResearchPreviewAuthority(d);
 if(d['PITTI_CURRENT_STATE.json']?.authority?.source_candidate!=='v11.8.0-rc4.240')return d;
 const copy=structuredClone(d),f=evidencePreviewBinding();
 for(const e of [...f.patch].reverse()){
  if(e.documentPrefix){assert(copy[e.file].startsWith(e.documentPrefix));copy[e.file]=copy[e.file].slice(e.documentPrefix.length);continue;}
  const keys=e.path.split('.');let v=copy[e.file];for(const k of keys.slice(0,-1))v=v[k];v[keys.at(-1)]=structuredClone(e.old);
 }
 copy['PITTI_HANDOFF_SEAL.json'].integrity=structuredClone(f.previousSeal);copy['app.js']=beforeEvidencePreviewRuntime(copy['app.js']);return copy;
}
export function validateEvidencePreviewAuthority(d,validatePrevious){
 const f=evidencePreviewBinding(),errors=[];
 if(f.version!=='v11.8.0-rc4.240'||f.generation!=='20261020T0645Z-v317'||f.parent!=='82e2e602412d041ab96e06e9cee216a54b88f589'||f.gate!=='RC4240_LOCAL_PACKAGE_PREVIEW_AUTHORIZATION_REQUIRED')errors.push('status Preview identity drift');
 for(const e of f.patch){if(e.documentPrefix){if(!d[e.file]?.startsWith(e.documentPrefix))errors.push(e.file+' prefix drift');continue;}let value=d[e.file];for(const k of e.path.split('.'))value=value?.[k];if(JSON.stringify(value)!==JSON.stringify(e.value))errors.push(e.file+' '+e.path+' drift');}
 if(evidencePreviewBlob(d['app.js']||'')!==f.runtimeBlobs['app.js'])errors.push('status Preview runtime drift');
 if(errors.length)return errors;try{return validatePrevious(beforeEvidencePreviewAuthority(d));}catch(e){return ['status Preview inverse failed: '+e.message];}
}
