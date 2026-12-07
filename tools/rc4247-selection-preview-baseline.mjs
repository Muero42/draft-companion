import {beforeMarketPreviewRuntime,beforeMarketPreviewAuthority} from './rc4248-market-preview-baseline.mjs';
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';
export const selectionPreviewBinding=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/rc4247/release-binding.json',import.meta.url)));
export const selectionPreviewBlob=text=>{const b=Buffer.from(text.replace(/\r\n/g,'\n'));return crypto.createHash('sha1').update(Buffer.from(`blob ${b.length}\0`)).update(b).digest('hex');};
export const beforeMarketSourcesRuntime=text=>{text=beforeMarketPreviewRuntime(text);text=text.replace(/\r\n/g,'\n');for(const p of [...(selectionPreviewBinding().runtimePatches||[])].reverse()){if(!text.includes(p.value))continue;assert.equal(text.split(p.value).length,2,'unique market-source inverse');text=text.replace(p.value,p.old);}return text;};
export const beforeSelectionPreviewRuntime=text=>beforeMarketSourcesRuntime(text).replaceAll('v11.8.0-rc4.247','v11.8.0-rc4.246');
export function beforeSelectionPreviewAuthority(d){
 d=beforeMarketPreviewAuthority(d);
 if(d['PITTI_CURRENT_STATE.json']?.authority?.source_candidate!=='v11.8.0-rc4.247')return d;
 const copy=structuredClone(d),f=selectionPreviewBinding();
 for(const e of [...f.patch].reverse()){
  if(e.documentPrefix){assert(copy[e.file].startsWith(e.documentPrefix));copy[e.file]=copy[e.file].slice(e.documentPrefix.length);continue;}
  const keys=e.path.split('.');let v=copy[e.file];for(const k of keys.slice(0,-1))v=v[k];v[keys.at(-1)]=structuredClone(e.old);
 }
 copy['PITTI_HANDOFF_SEAL.json'].integrity=structuredClone(f.previousSeal);copy['app.js']=beforeSelectionPreviewRuntime(copy['app.js']);return copy;
}
export function validateSelectionPreviewAuthority(d,validatePrevious){
 const f=selectionPreviewBinding(),errors=[];
 if(f.version!=='v11.8.0-rc4.247'||f.generation!=='20261026T0651Z-v324'||f.parent!=='d6f8b152009353c4ec1a2ac712c04cac7148de09'||f.gate!=='RC4247_LOCAL_PACKAGE_PREVIEW_AUTHORIZATION_REQUIRED')errors.push('status Preview identity drift');
 for(const e of f.patch){if(e.documentPrefix){if(!d[e.file]?.startsWith(e.documentPrefix))errors.push(e.file+' prefix drift');continue;}let value=d[e.file];for(const k of e.path.split('.'))value=value?.[k];if(JSON.stringify(value)!==JSON.stringify(e.value))errors.push(e.file+' '+e.path+' drift');}
 if(selectionPreviewBlob(d['app.js']||'')!==f.runtimeBlobs['app.js'])errors.push('status Preview runtime drift');
 if(errors.length)return errors;try{return validatePrevious(beforeSelectionPreviewAuthority(d));}catch(e){return ['status Preview inverse failed: '+e.message];}
}
