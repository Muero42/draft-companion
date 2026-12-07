import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';
function fixture(onWrite=()=>{}){
const test=fs.readFileSync('tools/season-p0-advisory-regression.mjs','utf8');
const {b,cache,season,mine,opp,records,functionSource}=new Function('fs','vm','assert',test.slice(test.indexOf('const original='),test.indexOf('const decision='))+';return {b,cache,season,mine,opp,records,functionSource};')(fs,vm,assert);
// Actual Weekly validation and atomic writer, with explicitly synthetic source rows.
vm.runInContext(fs.readFileSync('weekly-evidence-v2.js','utf8'),b);
const api=b.PittiWeeklyEvidenceV2,weeklyKey=api.CACHE_KEY;
const projectionRows=records.filter(r=>r.metric==='projected_points').map(r=>({...r,schema:api.SCHEMA,position:[...mine,...opp].find(x=>x.p.id===r.playerId).p.pos,sourceId:'fantasypros',sourceUrl:'https://api.fantasypros.com/synthetic-review-fixture',sourceTimePrecision:'TIMESTAMP',sourcePublishedAt:new Date(r.publishedAt).toISOString(),provenance:{providerScope:'WEEKLY'}}));
const snapshot=(id,rows)=>({schema:api.SCHEMA,snapshotId:id,season:2026,week:2,scoring:'HALF_PPR',lastSuccessAt:Date.now()-1000,lanes:{projections:{status:'PARTIAL'}},records:rows});
const storageRows=new Map(),storage={setItem:(k,v)=>{onWrite(b);storageRows.set(k,v);},getItem:k=>storageRows.get(k)??null,removeItem:k=>storageRows.delete(k)};
const write=s=>{assert(api.validateSnapshot(s,{season:2026,week:2,scoring:'HALF_PPR'}).ok);cache.set(weeklyKey,api.atomicWrite(storage,s));};
cache.set('v190_seasonEvidence',records.filter(r=>r.metric==='trade_value'));
write(snapshot('before',projectionRows));
return {b,cache,season,mine,opp,records,api,weeklyKey,write,snapshot,projectionRows,functionSource};}
const target=f=>({...f.b.seasonDrainWorkSync(f.b.seasonTradeOfferWork(f.mine,f.opp,f.opp[2])),slot:2});
const results=[];
// Exact reviewed-parent reproduction, followed by the same interleaving on current code.
for(const baseline of [true,false]){
 const f=fixture(),{b,write,snapshot,projectionRows}=f,t=target(f);
 if(baseline){const old=execFileSync('git',['show','2cf863a7f4b1739df070fb2fc6776908b5a4a241:app.js'],{encoding:'utf8'}),i=old.indexOf('function renderTradeWorkspace('),j=old.indexOf('\nfunction ',i+1);vm.runInContext(old.slice(i,j),b);}
 b.els.tradeList.innerHTML='pending';let yields=0;
 b.seasonUiYield=async()=>{if(++yields===2)write(snapshot('before',projectionRows.filter(r=>r.playerId!=='target')));};
 const pending=b.renderTradeWorkspace([],{},1,10,true,{targets:[t]});
 if(baseline){await pending;assert.equal((b.els.tradeList.innerHTML.match(/advisory-card/g)||[]).length,1);}
 else{await assert.rejects(pending,/SUPERSEDED/);assert.equal(b.els.tradeList.innerHTML,'pending');}
 results.push({baseline,sameIdReplacement:true,staleCards:baseline?1:0});
}
// Actual queue clears visible Trade and Waiver synchronously before the write.
{
 let observing=false,observations=0,fullCycles=0;
 const f=fixture(b=>{
   if(!observing)return;
   observations++;
   assert.equal(b.els.tradeList.innerHTML,'');
   assert.equal(b.els.waiverList.innerHTML,'');
 }),{b,write,snapshot,projectionRows,functionSource}=f,t=target(f);
 vm.runInContext(functionSource('seasonClearDecisionSurfaces'),b);
 vm.runInContext(functionSource('seasonRenderPassCurrent'),b);
 for(const name of ['seasonSemanticIdentity','seasonCurrentInputIdentity'])vm.runInContext(functionSource(name),b);
 vm.runInContext(functionSource('queueSeasonRerender'),b);
 b.seasonRenderRunning=false;b.seasonRenderQueued=false;
 b.rerenderPostDraftFromContext=async()=>{fullCycles++;};
 vm.runInContext('seasonInputIdentity=seasonCurrentInputIdentity()',b);
 await b.renderTradeWorkspace([],{},1,10,true,{targets:[t]});assert.match(b.els.tradeList.innerHTML,/WATCH/);
 b.els.waiverList.innerHTML='WATCH';const revision=b.seasonRenderRevision;
 const expiry=Date.now()+60000;b.displayedExpiry=expiry;
 vm.runInContext('seasonCompletedDeadline=displayedExpiry',b);
 assert.equal(b.queueSeasonRerender(false,'live'),false);
 assert.equal(vm.runInContext('seasonCompletedDeadline',b),expiry);
 observing=true;
 for(let i=0;i<2;i++){
   b.queueSeasonRerender(true,'weekly');assert.equal(b.els.tradeList.innerHTML,'');assert.equal(b.els.waiverList.innerHTML,'');
   assert.equal(b.seasonRenderRevision,revision+i+1);write(snapshot('replacement-'+i,projectionRows));
 }
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(observations,2);assert.equal(fullCycles,0);assert.equal(b.seasonRenderQueued,false);
 b.seasonUiYield=async()=>{};await b.renderTradeWorkspace([],{},1,10,true,{targets:[t]});assert.match(b.els.tradeList.innerHTML,/WATCH/);
 results.push({synchronousClear:true,repeatedUpdates:2,recovery:true});
}
// Two in-flight consumers cannot publish under a replacement, even without notification.
{
 const f=fixture(),{b,write,snapshot,projectionRows}=f,t=target(f),waiters=[];
 b.els.tradeList.innerHTML='pending';b.seasonUiYield=()=>new Promise(resolve=>waiters.push(resolve));
 const pending=Promise.allSettled([b.renderTradeWorkspace([],{},1,10,true,{targets:[t]}),b.renderTradeWorkspace([],{},1,10,true,{targets:[t]})]);
 write(snapshot('overlap',projectionRows));
 for(let i=0;i<12&&waiters.length;i++){waiters.splice(0).forEach(resolve=>resolve());await new Promise(resolve=>setImmediate(resolve));}
 const settled=await pending;assert(settled.every(x=>x.status==='rejected'&&/SUPERSEDED/.test(x.reason.message)));assert.equal(b.els.tradeList.innerHTML,'pending');
 b.seasonUiYield=async()=>{};await b.renderTradeWorkspace([],{},1,10,true,{targets:[t]});assert.match(b.els.tradeList.innerHTML,/WATCH/);
 results.push({overlappingConsumers:2,rejected:2,recovery:true});
}
// Missing, conflicting and expired per-player evidence never becomes advisory or actionable.
for(const kind of ['missing','conflict','stale']){
 const f=fixture(),{b,cache,weeklyKey,write,snapshot,projectionRows}=f,t=target(f);
 const rows=kind==='missing'?projectionRows.filter(r=>r.playerId!=='target'):kind==='conflict'?[...projectionRows,{...projectionRows.find(r=>r.playerId==='target'),value:25}]:projectionRows.map(r=>({...r,expiresAt:1}));
 const next=snapshot(kind,rows);write(next);b.seasonUiYield=async()=>{};
 await b.renderTradeWorkspace([],{},1,10,true,{targets:[{...t,offers:[]}]});assert.doesNotMatch(b.els.tradeList.innerHTML,/advisory-card/);
 const offer=t.advisories[0];assert.equal(b.seasonTradeDecision(offer.mine,offer.opponent,offer.gives,offer.gets,f.season).actionable,false);
 write(snapshot('recovered',projectionRows));await b.renderTradeWorkspace([],{},1,10,true,{targets:[t]});assert.match(b.els.tradeList.innerHTML,/WATCH/);
 results.push({kind,rejected:true,recovery:true});
}
// Publication continuation must catch a same-ID content replacement after all work resolves.
{
 const f=fixture(),{b,write,snapshot,projectionRows}=f,t=target(f),run=b.seasonRunWork;
 b.els.tradeList.innerHTML='pending';b.seasonRunWork=(...args)=>run(...args).then(value=>{queueMicrotask(()=>write(snapshot('before',projectionRows.filter(r=>r.playerId!=='target'))));return value;});
 await assert.rejects(b.renderTradeWorkspace([],{},1,10,true,{targets:[t]}),/SUPERSEDED/);assert.equal(b.els.tradeList.innerHTML,'pending');
 results.push({finalContinuationFence:true});
}
// Both actual producer writes must be immediately preceded by synchronous invalidation.
const app=fs.readFileSync('app.js','utf8');assert.equal((app.match(/queueSeasonRerender\(true,'weekly'\);\s*(?:persistedProjectionSnapshot=|const persistedSnapshot=)api\.atomicWrite/g)||[]).length,2);
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(results,null,2));
console.log('P0_EVIDENCE_FENCE_PASS '+JSON.stringify(results));
