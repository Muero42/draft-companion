import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

let app=fs.readFileSync('app.js','utf8').replace(/\r\n/g,'\n');
function source(name){
  const start=app.indexOf('function '+name+'(');assert(start>=0,name);
  const end=app.slice(start+1).search(/\n(?:async )?function /);
  return (app.slice(start-6,start)==='async '?'async ':'')+app.slice(start,end<0?undefined:start+1+end);
}
function fixture({warm=false,expiry=false,repeated=false,missing=false,expired=false,completion=null}={}){
  let now=1000000,passes=0,directoryFetches=0,visibleBeforeExpiry=false,completed=false;
  const timers=new Map(),memory=new Map();
  const season={ok:true,source:'Sleeper direct',generated_at:now,player_directory:{fetchedAt:now}};
  const directory={schema:'pitti.players.v1',fetchedAt:now,players:{fixture:{}}};
  const rows=[{p:{id:'drop'},seasonStatus:'ACTIVE'}];
  if(!missing)memory.set('weekly',{snapshotId:'fixture',lastSuccessAt:now,records:[{expiresAt:expired?now-1:expiry?now+10:now+100000}]});
  if(repeated)memory.get('weekly').records=[10,20,30].map(delta=>({expiresAt:now+delta}));
  const els=new Proxy({},{get:(o,k)=>o[k]??={innerHTML:'',textContent:'',style:{},value:'9'}});
  const box={Date:class extends Date{static now(){return now}},console:{error(){}},els,navigator:{onLine:true},
    store:{get:(key,fallback)=>memory.get(key)??fallback},PittiWeeklyEvidenceV2:{CACHE_KEY:'weekly'},BOONE_TRADE_VALUE_CACHE_KEY:'trade',
    SEASON_PLAYERS_MAX_AGE_MS:21600000,SEASON_RANKING_AUTO_MS:3600000,loadResearchEvents:()=>[],seasonDecisionTimer:null,
    setTimeout:(fn,delay)=>{const id=timers.size+1;timers.set(id,{fn,delay});return id},clearTimeout:id=>timers.delete(id),
    seasonBootstrapBusy:false,seasonLiveRefreshPromise:null,lastDraftContext:null,lastPostDraftPairs:[],
    seasonUiYield:async()=>{await Promise.resolve()},seasonBootstrapWatchdogArm:()=>1,seasonBootstrapWatchdogClear:()=>{},
    fetchSeasonLeagueState:async()=>season,seasonDirectoryCached:async()=>warm?directory:null,
    seasonDirectoryRefresh:async()=>{directoryFetches++;return directory},seasonRosterShell:()=>rows,
    seasonRosterRows:()=>rows,seasonAvailablePlayers:()=>[{id:'fa'}],seasonAvailableSpecialTeams:()=>[],
    postDraftRosterCounts:()=>({}),seasonLineupHtml:()=>'<roster>',LIVE_DRAFT_ID_2026:'fixture',SEASON_SPECIAL_TEAMS_MODEL:{},
    refreshSeasonActualScores:()=>{},refreshSeasonWrMatchup:()=>{},renderRosterBenchAudit:()=>{passes++},
    // Domain acquisition/scoring is deliberately stubbed. Only orchestration and
    // actual Waiver rendering are under test; this cannot certify recommendations.
    renderRosterFaAudit:()=>{box.lastPostDraftPairs=[];box.lastPostDraftPairs.diagnosticBinding={research:'[]'}},
    renderTradeWorkspace:()=>{els.tradeStatus.textContent='DOMAIN HOLD';els.tradeList.innerHTML='domain diagnostics';if(completion==='trade'&&!completed){completed=true;box.queueSeasonRerender()}},
    seasonTradeInputIdentity:()=>JSON.stringify([...memory]),seasonWaiverResearchIdentity:()=> '[]',seasonLiveAuthority:()=>true,renderQbOpportunityBoard:()=>'',renderSpecialTeamsBoard:()=>'',esc:String,
    renderSeasonActionBoard:()=>{visibleBeforeExpiry=els.waiverList.innerHTML.includes(' · SKILL-POSITIONEN</div>');if(repeated||(expiry&&now===1000000))now+=10;if(completion==='weekly'&&!completed){completed=true;box.queueSeasonRerender()}},
    updateStatus:()=>{},renderSeasonRankingFreshness:()=>{},renderSeasonLiveStateFreshness:()=>{},localStorage:{setItem:()=>{}}};
  vm.createContext(box);
  vm.runInContext(app.slice(app.indexOf('let seasonRenderQueued='),app.indexOf('\nlet seasonLiveRefreshPromise')),box);
  for(const name of ['seasonDirectoryFresh','seasonDirectoryBind','seasonTradeDiagnostic','runSeasonSurface','blockSeasonDependentSurface','seasonDecisionDeadline','scheduleSeasonDecisionExpiry','bootstrapSeasonWorkspace','rerenderPostDraftFromContext','seasonWaiverCurrentPairs','renderWaiverWorkspace','seasonWaiverAdvisoryHtml'])if(app.includes('function '+name+'('))vm.runInContext(source(name),box);
  return {box,els,memory,timers,stats:()=>({passes,directoryFetches,visibleBeforeExpiry}),setNow:value=>now=value,
    startQueue:()=>{box.lastDraftContext={draftComplete:true,mine:[],rankedAvailable:[],players:directory.players,season,seasonRows:rows,picks:[],teams:10};box.requestSeasonComputation?.()??box.queueSeasonRerender()}};
}
async function settle(f){
  for(let i=0;i<100;i++){await Promise.resolve();if(!vm.runInContext('seasonRenderRunning',f.box))return;}
  const trace=f.box.seasonRenderPassCurrent?.diagnostic?.snapshot();
  console.log('RENDER_SETTLE_DIAGNOSTIC '+JSON.stringify({stats:f.stats(),timers:[...f.timers.values()].map(t=>t.delay),research:f.box.seasonWaiverResearchIdentity(),bound:f.box.lastPostDraftPairs.diagnosticBinding?.research??null,revision:trace?.revision,events:trace?.events.slice(-8).map(({event,trigger,reason,revision})=>({event,trigger,reason,revision}))}));
  assert.fail('render queue did not settle');
}
// Preserve the pinned historical reproduction, then execute the real candidate.
const candidate=app;
app=execFileSync('git',['show','171933ed024525e5c3bb7df864ab07d3bc27bb82:app.js'],{encoding:'utf8'}).replace(/\r\n/g,'\n');
for(const warm of [false,true]){
  const baseline=fixture({warm,expiry:true});await baseline.box.bootstrapSeasonWorkspace();await settle(baseline);
  assert(baseline.stats().visibleBeforeExpiry);
  assert.match(baseline.els.waiverStatus.textContent,/Berechnung ausstehend oder überholt/);
  assert.equal(baseline.els.waiverList.innerHTML,'');
  assert.equal(baseline.stats().passes,1);assert.equal(baseline.timers.size,0);
}
console.log('DIAGNOSIS_REPRODUCED: released cold/warm expiry clears board without replacement pass or expiry timer.');
app=candidate;
// Bootstrap failures must never leave a successful completion marker. Exercise
// the real bootstrap, including failures before PASS_START and after the lanes.
for(const warm of [false,true])for(const failure of ['roster','status','quota','none']){
  const f=fixture({warm}),trace=f.box.seasonRenderPassCurrent.diagnostic;
  const secret='BOOTSTRAP_PRIVATE_MESSAGE_NOT_FOR_TRACE';
  if(failure==='roster')f.box.seasonLineupHtml=()=>{throw new TypeError(secret)};
  if(failure==='status')f.box.updateStatus=()=>{throw new TypeError(secret)};
  f.box.localStorage.setItem=()=>{
    assert(!trace.snapshot().events.some(e=>e.event==='PASS_DONE'&&e.stage==='bootstrap'),'no success before persistence');
    if(failure==='quota')throw Object.assign(new Error(secret),{name:'QuotaExceededError'});
  };
  const result=await f.box.bootstrapSeasonWorkspace();await settle(f);
  const snapshot=trace.snapshot(),events=snapshot.events;
  assert(!JSON.stringify(snapshot).includes(secret),'no raw exception messages');
  assert.equal(snapshot.running,false);assert.equal(f.box.seasonBootstrapBusy,false);
  if(failure==='none'){
    assert.equal(result.ok,true);assert.equal(events.at(-1).event,'PASS_DONE');
    assert.equal(events.filter(e=>e.event==='PASS_DONE'&&e.stage==='bootstrap').length,1);
    assert(!events.some(e=>e.event==='ERROR'));
  }else{
    assert.equal(result.ok,false);assert.equal(f.els.waiverList.innerHTML,'');assert.equal(f.els.tradeList.innerHTML,'');
    assert(!events.some(e=>e.event==='PASS_DONE'&&e.stage==='bootstrap'));
    const error=events.at(-1);assert.equal(error.event,'ERROR');assert.equal(error.stage,'bootstrap');
    assert.equal(error.reason,'UNEXPECTED_ERROR');assert.equal(error.errorType,failure==='quota'?'QuotaExceededError':'TypeError');
  }
}
console.log('BOOTSTRAP_DIAGNOSTIC_PASS: eight cold/warm early, late, quota and success cases; sanitized failure, no premature completion.');
// Manual-first supersedes the former automatic expiry-successor policy.
for(const warm of [false,true])for(const mode of ['fresh','missing','expired','weekly','trade','expiry']){
 const f=fixture({warm,missing:mode==='missing',expired:mode==='expired',expiry:mode==='expiry',completion:mode});
 await f.box.bootstrapSeasonWorkspace();await settle(f);
 assert.equal(f.stats().passes,1,'one necessary initial pass, never automatic successors');
 if(mode==='expiry'){assert.equal(f.els.waiverList.innerHTML,'');assert(!f.box.seasonRenderPassCurrent.diagnostic.snapshot().events.some(e=>e.event==='EXPIRY_RETRY'));}
 else assert.match(f.els.waiverStatus.textContent,/Decision Board/);
}
// Replay live/transaction/source/game/watcher bursts: equivalent inputs preserve revision.
{
 const f=fixture();await f.box.bootstrapSeasonWorkspace();const trace=f.box.seasonRenderPassCurrent.diagnostic;
 const revision=trace.snapshot().revision,passes=f.stats().passes;
 for(const trigger of ['live','live','waiver-research','decision-sources','game','watcher','watcher-news'])f.box.queueSeasonRerender(false,trigger);
 await settle(f);assert.equal(trace.snapshot().revision,revision);assert.equal(f.stats().passes,passes);
 f.box.lastDraftContext.season.generated_at++;f.box.queueSeasonRerender(false,'live');assert.equal(trace.snapshot().revision,revision);
 // Ownership, week, provenance and source changes invalidate without computation.
 for(const change of [()=>f.box.lastDraftContext.season.ownership={newOwner:2},()=>f.box.lastDraftContext.season.current_nfl_week=6,()=>f.memory.set('weekly',{snapshotId:'changed',sourceUrl:'changed'})]){
  change();f.box.queueSeasonRerender(false,'live');assert.equal(f.els.waiverList.innerHTML,'');assert.equal(f.stats().passes,passes);
 }
 await f.box.requestSeasonComputation();assert.equal(f.stats().passes,passes+1);
 f.setNow(99999999);f.box.queueSeasonRerender(false,'expiry');assert.equal(f.els.waiverList.innerHTML,'');assert.equal(f.stats().passes,passes+1);
}
// A real change during running work discards publication, never starts a successor.
{
 const f=fixture({missing:true}),b=f.box;
 await b.bootstrapSeasonWorkspace();
 const passes=f.stats().passes,displayed=f.els.tradeList.innerHTML;
 assert(displayed);
 const deadline=1000000+f.timers.get(b.seasonDecisionTimer).delay;
 assert.equal(deadline,1300001);
 f.setNow(1240000);
 b.fetchSeasonLeagueState=async()=>({...b.lastDraftContext.season,generated_at:1240000});
 b.seasonRosterAuthority=()=>true;
 vm.runInContext(source('refreshSeasonLiveRoster'),b);
 assert.equal((await b.refreshSeasonLiveRoster({force:true})).ok,true);
 const timer=f.timers.get(b.seasonDecisionTimer);
 assert.equal(1240000+timer.delay,deadline,'equivalent roster refresh preserves displayed decision expiry');
 assert.equal(f.els.tradeList.innerHTML,displayed);
 f.setNow(deadline);timer.fn();await settle(f);
 assert.equal(f.els.tradeList.innerHTML,'');
 assert.equal(f.stats().passes,passes,'expiry clears displayed decisions without a full cycle');
}
{
 const f=fixture();await f.box.bootstrapSeasonWorkspace();let release,entered;
 const wait=new Promise(r=>entered=r);f.box.renderRosterFaAudit=async()=>{entered();await new Promise(r=>release=r);};
 const running=f.box.requestSeasonComputation();await wait;f.box.lastDraftContext.season.ownership={changed:1};f.box.queueSeasonRerender(false,'live');release();await running;await settle(f);
 assert.equal(f.stats().passes,2);assert.equal(f.els.waiverList.innerHTML,'');
}
for(const reason of ['context','revision']){
 const f=fixture();await f.box.bootstrapSeasonWorkspace();const old=f.box.lastDraftContext;
 if(reason==='context')f.box.lastDraftContext={...old};else vm.runInContext('seasonRenderRevision++',f.box);
 assert.equal(f.box.seasonRenderPassCurrent(old,0,0),false);assert.equal(f.els.waiverList.innerHTML,'');
}
// Decision cache admission is independent from the shared rendering guard.
const cache=fixture();vm.runInContext(source('seasonDecisionCached'),cache.box);
Object.assign(cache.box,{seasonEvidenceContext:()=>({season:2026,week:5}),seasonDecisionModels:{season:2026,week:5,weeklySnapshotId:'fixture',generatedAt:1000000,models:{fa:{expiresAt:1000010}}}});
assert(cache.box.seasonDecisionCached('fa'));
cache.memory.set('weekly',{snapshotId:'replacement'});assert.equal(cache.box.seasonDecisionCached('fa'),null);
cache.memory.set('weekly',{snapshotId:'fixture'});cache.setNow(1000010);assert.equal(cache.box.seasonDecisionCached('fa'),null);
cache.setNow(999999);assert.equal(cache.box.seasonDecisionCached('fa'),null);
console.log('DECISION_LIFECYCLE_PASS manual-first: cold/warm missing/expired; passive replay zero extra passes; manual one pass; expiry/ownership/week/provenance invalidation; in-flight abort; cache fences.');
