import {beforeDatePreviewRuntime,beforeDatePreviewAuthority} from './rc4249-date-preview-baseline.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {RUNTIME_FILES} from './runtime-files.mjs';
import {loadAuthority,validateAuthority} from './postmerge-authority-contract.mjs';
import {marketPreviewBinding,marketPreviewBlob,beforeMarketPreviewRuntime,beforeMarketPreviewAuthority} from './rc4248-market-preview-baseline.mjs';
const f=marketPreviewBinding(),read=p=>beforeDatePreviewRuntime(fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n'));
const historical=p=>execFileSync('git',['show',f.parent+':'+p],{encoding:'utf8',maxBuffer:16*1024*1024}).replace(/\r\n/g,'\n');
assert.equal(f.parent,'45354c955de9be4ef81791d87b3b7d6d9ba262a8');
assert.equal(f.parentTree,'fb3098246a5ea065a1ab3cef432326cd37fc110d');
assert.equal(f.version,'v11.8.0-rc4.248');
assert.equal(f.generation,'20261028T1719Z-v325');
assert.deepEqual(Object.keys(f.runtimeBlobs),[...RUNTIME_FILES]);
const changed=[];
const packagedApp=execFileSync('git',['show','cf2ea12489c7c178d6a2e345af9ff0c0f0de1c9b:app.js'],{encoding:'utf8',maxBuffer:16*1024*1024}).replace(/\r\n/g,'\n');
if(f.sourceDatePresentationPatch){const patch=f.sourceDatePresentationPatch;assert.equal(read('app.js').replace(patch.new,patch.old),packagedApp,'exact display-only inverse to immutable rc4248');assert.equal(marketPreviewBlob(packagedApp),f.packagedRuntimeBlobs['app.js']);}
for(const p of RUNTIME_FILES){
 const actual=read(p),old=historical(p);
 assert.equal(marketPreviewBlob(actual),f.runtimeBlobs[p],p+' exact local derivative bytes');
 assert.equal(marketPreviewBlob(old),f.baselineBlobs[p],p+' reviewed bytes');
 assert.equal(beforeMarketPreviewRuntime(actual),old,p+' reviewed functional parity');
 if(actual!==old)changed.push(p);
}
assert.deepEqual(changed,['index.html','app.js','manifest.webmanifest','sw.js']);
const d=beforeDatePreviewAuthority(loadAuthority());assert.deepEqual(validateAuthority(d),[]);
const old=beforeMarketPreviewAuthority(d);assert.deepEqual(validateAuthority(old),[]);
for(const [p,v]of Object.entries(old))assert.deepEqual(typeof v==='string'?v.replace(/\r\n/g,'\n'):v,p.endsWith('.json')?JSON.parse(historical(p)):historical(p),p+' authority reconstruction');
let negatives=0;
for(const [p,path]of [['PITTI_CURRENT_STATE.json','runtime_candidate'],['PITTI_EXECUTION_LOCK.json','runtimeCandidate'],['PITTI_COMMAND_CONTRACTS.json','currentBoundary.runtimeCandidate'],['PITTI_HANDOFF_SEAL.json','runtime_candidate']]){
 for(const key of ['published','deployed','merged','physical_accepted','publication_authorized','merge_authorized','news_source_activated','background_push_proven']){
  const bad=structuredClone(d);let c=bad[p];for(const k of path.split('.'))c=c[k];c[key]=true;assert(validateAuthority(bad).length,p+' false promotion '+key);negatives++;
 }
}
const bad=structuredClone(d);bad['app.js']+='\n// unintended change\n';assert(validateAuthority(bad).length);
assert.deepEqual(d['PITTI_COMMAND_CONTRACTS.json'].codexBudgetGuard,old['PITTI_COMMAND_CONTRACTS.json'].codexBudgetGuard);
assert.deepEqual(d['PITTI_CURRENT_STATE.json'].runtime.production_deployment,old['PITTI_CURRENT_STATE.json'].runtime.production_deployment);
assert.deepEqual(d['PITTI_CURRENT_STATE.json'].runtime.latest_device_evidence,old['PITTI_CURRENT_STATE.json'].runtime.latest_device_evidence);
console.log(JSON.stringify({status:'PASS',runtimeParity:18,changedFromReviewedParent:changed,localDerivative:f.sourceDatePresentationPatch?'rc4248 local source-date display fix; packaged artifact unchanged':'rc4248 packaging only',authorityInverse:'exact',falsePromotionChecks:negatives,android:'PENDING'}));
