import assert from 'node:assert/strict';import {takeoverErrors} from './takeover-authority.mjs';
import {loadAuthority,validateActiveContinuation} from './postmerge-authority-contract.mjs';
const active=loadAuthority();
assert.deepEqual(validateActiveContinuation(active),[],'live continuation fields must agree');
for(const [label,mutate]of [
 ['old active release instruction',d=>{d['PITTI_CURRENT_STATE.json'].handoff.resume='Publish rc4.230 authority branch';}],
 ['conflicting current action',d=>{d['PITTI_COMMAND_CONTRACTS.json'].exactNextAction+=' Deploy now.';}],
 ['stale seasonal gate',d=>{d['PITTI_COMMAND_CONTRACTS.json'].seasonCompanion.nextGate='RC4227_EXACT_HEAD_CLOUD_VALIDATION_PENDING';}],
 ['missing action',d=>{delete d['PITTI_CURRENT_STATE.json'].exactNextAction;}],
 ['coherent stale action',d=>{
  const stale='Publish rc4.230 authority branch';
  for(const p of ['PITTI_CURRENT_STATE.json','PITTI_EXECUTION_LOCK.json']){d[p].exactNextAction=stale;d[p].handoff.resume=stale;}
  const k=d['PITTI_COMMAND_CONTRACTS.json'];k.exactNextAction=k.currentBoundary.exactNextAction=k.currentBoundary.sourceAuthority=stale;
  for(const v of [d['PITTI_CURRENT_STATE.json'].authority_continuation,d['PITTI_EXECUTION_LOCK.json'].authorityContinuation,k.currentBoundary.authorityContinuation,d['PITTI_HANDOFF_SEAL.json'].authority_continuation])v.exact_head_rule=stale;
 }]
]){
 const bad=structuredClone(active);mutate(bad);assert(validateActiveContinuation(bad).length,label);
}
const historical=structuredClone(active);
historical['PITTI_CURRENT_STATE.json'].historical_superseded.continuationRegression={resume:'Publish rc4.230 authority branch',nextGate:'RC4227_EXACT_HEAD_CLOUD_VALIDATION_PENDING'};
assert.deepEqual(validateActiveContinuation(historical),[],'historical references are permitted');
// The consistency rule follows identities, not a permanently hard-coded release.
const future=JSON.parse(JSON.stringify(active).replaceAll('v11.8.0-rc4.240','v11.8.0-rc4.999').replaceAll('RC4240_','RC4999_'));
assert.deepEqual(validateActiveContinuation(future),[],'consistent successor is permitted');
console.log('ACTIVE_CONTINUATION_PASS 3 positives + 5 negatives');
const head='a'.repeat(40),main='b'.repeat(40),now=Date.now(),local={branch:'pitti/example',head,clean:true,origin:'https://github.com/Muero42/draft-companion.git',remoteMain:main};
const e={...local,repo:'Muero42/draft-companion',canonicalBranch:'main',canonicalHead:main,prHead:head,prState:'OPEN',ciHead:head,fresh:true,verifiedAt:now,evidenceSource:'GITHUB_API',authorizedWorkPackage:true,checks:['project_guardrails','release_contract_v2','candidate_package'].map(name=>({name,result:'PASS'}))};
assert.deepEqual(takeoverErrors(e,local,now),[]);
for(const patch of [{verifiedAt:now-300001},{verifiedAt:now+1},{head:main},{canonicalHead:head},{evidenceSource:'CHECKPOINT'},{ciHead:main},{authorizedWorkPackage:false}])assert(takeoverErrors({...e,...patch},local,now).length);
assert(takeoverErrors(e,{...local,clean:false},now).length);assert(takeoverErrors(e,{...local,origin:'https://github.com/other/repo'},now).length);
console.log('TAKEOVER_REGRESSION_PASS positive + 9 negatives');
