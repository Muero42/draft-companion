import {beforeDatePreviewRuntime,beforeDatePreviewAuthority} from './rc4249-date-preview-baseline.mjs';
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
export const marketPreviewBinding=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/rc4248/release-binding.json',import.meta.url)));
export const marketPreviewBlob=text=>{const b=Buffer.from(text.replace(/\r\n/g,'\n'));return crypto.createHash('sha1').update(Buffer.from(`blob ${b.length}\0`)).update(b).digest('hex');};
export const beforeMarketPreviewRuntime=text=>{text=beforeDatePreviewRuntime(text);const patch=marketPreviewBinding().sourceDatePresentationPatch;if(patch)text=text.replace(patch.new,patch.old);return text.replaceAll('v11.8.0-rc4.248','v11.8.0-rc4.247');};
export function beforeMarketPreviewAuthority(d){
 d=beforeDatePreviewAuthority(d);
 if(d['PITTI_CURRENT_STATE.json']?.authority?.source_candidate!=='v11.8.0-rc4.248')return d;
 const copy=structuredClone(d),f=marketPreviewBinding();
 for(const e of [...f.patch].reverse()){
  if(e.documentPrefix){assert(copy[e.file].startsWith(e.documentPrefix));copy[e.file]=copy[e.file].slice(e.documentPrefix.length);continue;}
  const keys=e.path.split('.');let v=copy[e.file];for(const k of keys.slice(0,-1))v=v[k];v[keys.at(-1)]=structuredClone(e.old);
 }
 copy['PITTI_HANDOFF_SEAL.json'].integrity=structuredClone(f.previousSeal);copy['app.js']=beforeMarketPreviewRuntime(copy['app.js']);return copy;
}
export function validateMarketPreviewAuthority(d,validatePrevious){
 const f=marketPreviewBinding(),errors=[];
 if(f.version!=='v11.8.0-rc4.248'||f.generation!=='20261028T1719Z-v325'||f.parent!=='45354c955de9be4ef81791d87b3b7d6d9ba262a8'||f.gate!=='RC4248_LOCAL_PACKAGE_PREVIEW_AUTHORIZATION_REQUIRED')errors.push('status Preview identity drift');
 for(const e of f.patch){if(e.documentPrefix){if(!d[e.file]?.startsWith(e.documentPrefix))errors.push(e.file+' prefix drift');continue;}let value=d[e.file];for(const k of e.path.split('.'))value=value?.[k];if(JSON.stringify(value)!==JSON.stringify(e.value))errors.push(e.file+' '+e.path+' drift');}
 if(marketPreviewBlob(d['app.js']||'')!==f.runtimeBlobs['app.js'])errors.push('status Preview runtime drift');
 if(errors.length)return errors;try{return validatePrevious(beforeMarketPreviewAuthority(d));}catch(e){return ['status Preview inverse failed: '+e.message];}
}
