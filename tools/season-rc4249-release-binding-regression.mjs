import {beforeAvailabilityRuntime,beforeAvailabilityAuthority} from './rc4250-availability-baseline.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {RUNTIME_FILES} from './runtime-files.mjs';
import {loadAuthority,validateAuthority} from './postmerge-authority-contract.mjs';
import {publishedDatePreviewRuntime,datePreviewBinding,datePreviewBlob,beforeDatePreviewRuntime,beforeDatePreviewAuthority} from './rc4249-date-preview-baseline.mjs';
const f=datePreviewBinding(),read=p=>beforeAvailabilityRuntime(fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n'));
const historical=p=>execFileSync('git',['show',f.parent+':'+p],{encoding:'utf8',maxBuffer:16*1024*1024}).replace(/\r\n/g,'\n');
assert.equal(f.parent,'db8ee23f2cc4255b8b69a1fc7b199e28d8e73479');
assert.equal(f.parentTree,'03d6c90781a73b0ff0f84e5e42b5328c9ea25390');
assert.equal(f.version,'v11.8.0-rc4.249');
assert.equal(f.generation,'20261104T1306Z-v326');
assert.deepEqual(Object.keys(f.runtimeBlobs),[...RUNTIME_FILES]);
const changed=[];
const publishedApp=execFileSync('git',['show','1c9743faaff671cfdc349e9bf94ba9798d7edd22:app.js'],{encoding:'utf8',maxBuffer:16e6});
assert.equal(publishedDatePreviewRuntime(read('app.js')),publishedApp,'exact inverse to deployed rc4249');
assert.equal(datePreviewBlob(publishedApp),f.packagedRuntimeBlobs['app.js']);
for(const p of RUNTIME_FILES){
 const actual=read(p),old=historical(p);
 assert.equal(datePreviewBlob(actual),f.runtimeBlobs[p],p+' exact local derivative bytes');
 assert.equal(datePreviewBlob(old),f.baselineBlobs[p],p+' reviewed bytes');
 assert.equal(beforeDatePreviewRuntime(actual),old,p+' reviewed functional parity');
 if(actual!==old)changed.push(p);
}
assert.deepEqual(changed,['index.html','app.js','manifest.webmanifest','sw.js']);
const d=beforeAvailabilityAuthority(loadAuthority());assert.deepEqual(validateAuthority(d),[]);
const old=beforeDatePreviewAuthority(d);assert.deepEqual(validateAuthority(old),[]);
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
console.log(JSON.stringify({status:'PASS',runtimeParity:18,changedFromReviewedParent:changed,localDerivative:'rc4249 local decision-quality repair; exact inverse to deployed bytes; Boone display unchanged',authorityInverse:'exact',falsePromotionChecks:negatives,android:'PENDING'}));
