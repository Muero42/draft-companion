import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {RUNTIME_FILES} from './runtime-files.mjs';
import {loadAuthority,validateAuthority} from './postmerge-authority-contract.mjs';
import {availabilityBinding,availabilityBlob,beforeAvailabilityRuntime,beforeAvailabilityAuthority} from './rc4250-availability-baseline.mjs';
const f=availabilityBinding(),read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');
const git=(commit,p)=>execFileSync('git',['show',commit+':'+p],{encoding:'utf8',maxBuffer:16e6}).replace(/\r\n/g,'\n');
assert.deepEqual(Object.keys(f.runtimeBlobs),[...RUNTIME_FILES]);
assert.equal(f.publishedCommit,'1c9743faaff671cfdc349e9bf94ba9798d7edd22');
const changed=[];
for(const p of RUNTIME_FILES){
 const local=read(p),parent=git(f.parent,p);
 assert.equal(availabilityBlob(local),f.runtimeBlobs[p],p+' current candidate bytes');
 assert.equal(availabilityBlob(parent),f.baselineBlobs[p],p+' local parent bytes');
 assert.equal(availabilityBlob(git(f.publishedCommit,p)),f.publishedRuntimeBlobs[p],p+' immutable deployed rc4249');
 assert.equal(beforeAvailabilityRuntime(local),parent,p+' historical test reconstruction only');
 if(local!==parent)changed.push(p);
}
assert.deepEqual(changed,['index.html','app.js','manifest.webmanifest','sw.js','_worker.js']);
const current=loadAuthority();assert.deepEqual(validateAuthority(current),[]);
const prior=beforeAvailabilityAuthority(current);assert.deepEqual(validateAuthority(prior),[]);
for(const [p,value] of Object.entries(prior))assert.deepEqual(typeof value==='string'?value.replace(/\r\n/g,'\n'):value,p.endsWith('.json')?JSON.parse(git(f.parent,p)):git(f.parent,p),p+' prior authority');
for(const [p,path] of [['PITTI_CURRENT_STATE.json','runtime_candidate'],['PITTI_EXECUTION_LOCK.json','runtimeCandidate'],['PITTI_COMMAND_CONTRACTS.json','currentBoundary.runtimeCandidate'],['PITTI_HANDOFF_SEAL.json','runtime_candidate']]){
 for(const key of ['published','deployed','merged','physical_accepted','publication_authorized','merge_authorized']){
  const bad=structuredClone(current);let target=bad[p];for(const k of path.split('.'))target=target[k];target[key]=true;assert(validateAuthority(bad).length,'false promotion '+key);
 }
}
assert.deepEqual(current['PITTI_CURRENT_STATE.json'].runtime.production_deployment,prior['PITTI_CURRENT_STATE.json'].runtime.production_deployment);
assert.deepEqual(current['PITTI_COMMAND_CONTRACTS.json'].codexBudgetGuard,prior['PITTI_COMMAND_CONTRACTS.json'].codexBudgetGuard);
console.log('RC4250_BINDING_PASS 18 current hashes; immutable rc4249 distinct; 24 false-promotion negatives; acceptance pending');
