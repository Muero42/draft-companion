import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Reuse the production Weekly entry point and the quota regression's synthetic lanes.
const fixture=fs.readFileSync(new URL('./season-weekly-persisted-snapshot-regression.mjs',import.meta.url),'utf8');
const prelude=fixture.slice(fixture.indexOf('const app='),fixture.indexOf('const result=await context.refreshSeasonRankings'));
const {context:b,sourceOf}=new Function('assert','fs','vm','url',prelude.replaceAll('import.meta.url','url')+';return {context,sourceOf}')(assert,fs,vm,import.meta.url);
let expire,requests=0,aborted=false,cleared=0;
b.els.seasonRefreshEvidenceBtn={disabled:false};
Object.assign(b,{AbortController,seasonManualPromise:null,seasonRenderRunning:false,
  refreshOpenSeasonBriefingAfter:run=>run(),requestSeasonComputation:async()=>{},
  setTimeout(fn,ms){assert.equal(ms,10000);expire=fn;return 1},
  clearTimeout(id){assert.equal(id,1);cleared++},
  fetch:async(url,{signal})=>{
    assert.match(url,/^\/api\/weekly-public-evidence\?season=2026&week=7$/);
    requests++;
    return {ok:true,status:200,json:()=>requests===1?new Promise((resolve,reject)=>{
      signal.addEventListener('abort',()=>{aborted=true;reject(signal.reason)},{once:true});
    }):Promise.resolve({})};
  }});
vm.runInContext(sourceOf('jf',{async:true})+'\n'+sourceOf('manualSeasonUpdate'),b);
const check=()=>b.manualSeasonUpdate(()=>b.refreshSeasonRankings({force:true}));
const first=check();
await new Promise(setImmediate);
assert.equal(requests,1);
assert.equal(b.els.seasonRefreshEvidenceBtn.disabled,true);
assert.equal(check(),first);
expire();
await first;
assert(aborted);
assert.equal(b.seasonManualPromise,null);
assert.equal(b.seasonRankingRefreshBusy,false);
assert.equal(b.els.seasonRefreshEvidenceBtn.disabled,false);
assert.equal(requests,1);
await check();
assert.equal(requests,2);
assert.equal(cleared,2);
assert.equal(b.seasonManualPromise,null);
console.log('PASS stalled public body aborted, concurrent click coalesced, manual retry unlocked');
