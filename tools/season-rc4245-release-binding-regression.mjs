import {beforeByePreviewRuntime,beforeByePreviewAuthority} from './rc4246-bye-preview-baseline.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {RUNTIME_FILES} from './runtime-files.mjs';
import {loadAuthority,validateAuthority} from './postmerge-authority-contract.mjs';
import {displayPreviewBinding,displayPreviewBlob,beforeDisplayPreviewRuntime,beforeDisplayPreviewAuthority} from './rc4245-display-preview-baseline.mjs';
const f=displayPreviewBinding(),read=p=>beforeByePreviewRuntime(fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n'));
const historical=p=>execFileSync('git',['show',f.parent+':'+p],{encoding:'utf8',maxBuffer:16*1024*1024}).replace(/\r\n/g,'\n');
assert.equal(f.parent,'8c31f14ab21848206296fc0522cde465b836e594');
assert.equal(f.parentTree,'742572aeb28b4641303c8c4a94c0af76be2c2731');
assert.equal(f.version,'v11.8.0-rc4.245');
assert.equal(f.generation,'20261024T1048Z-v322');
assert.deepEqual(Object.keys(f.runtimeBlobs),[...RUNTIME_FILES]);
const changed=[];
for(const p of RUNTIME_FILES){
 const actual=read(p),old=historical(p);
 assert.equal(displayPreviewBlob(actual),f.runtimeBlobs[p],p+' release bytes');
 assert.equal(displayPreviewBlob(old),f.baselineBlobs[p],p+' reviewed bytes');
 assert.equal(beforeDisplayPreviewRuntime(actual),old,p+' reviewed functional parity');
 if(actual!==old)changed.push(p);
}
assert.deepEqual(changed,['index.html','app.js','game-context-v1.js','manifest.webmanifest','sw.js','_worker.js']);
const d=beforeByePreviewAuthority(loadAuthority());assert.deepEqual(validateAuthority(d),[]);
const old=beforeDisplayPreviewAuthority(d);assert.deepEqual(validateAuthority(old),[]);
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
console.log(JSON.stringify({status:'PASS',runtimeParity:18,changedFromReviewedParent:changed,localDerivative:'verified-bye repair; original rc4245 ZIP unchanged',authorityInverse:'exact',falsePromotionChecks:negatives,android:'PENDING'}));
