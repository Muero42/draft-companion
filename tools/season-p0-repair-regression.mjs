import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import {performance} from 'node:perf_hooks';import {execFileSync} from 'node:child_process';
const test=fs.readFileSync('tools/season-p0-advisory-regression.mjs','utf8');
const make=()=>new Function('fs','vm','assert',test.slice(test.indexOf('const original='),test.indexOf('const decision='))+';return {b,cache,season,player,record,liveRosters,functionSource,mine,opp,records};')(fs,vm,assert);
const f=make(),{b,cache,season,mine,opp,records,functionSource}=f;
const generated=b.seasonDrainWorkSync(b.seasonTradeOfferWork(mine,opp,opp[2]));
const target={...generated,slot:2,manager:{manager_name:'<img src=x onerror=alert(1)>'},x:opp[2]};
const advisory=targets=>b.seasonRunWork(b.seasonTradeAdvisoryWork(targets));
let html=await advisory([target]);assert(html.includes('WATCH'));assert(!html.includes('<img'));assert(html.includes('&lt;img'));
assert.equal((await advisory([target,target])).match(/advisory-card/g).length,3);
const game=b.PittiGameContextV1.contextForTeam;b.PittiGameContextV1.contextForTeam=()=>({status:'VERIFIED',locked:true});assert.equal(await advisory([target]),'');b.PittiGameContextV1.contextForTeam=game;
const geom=season.league.roster_positions;season.league.roster_positions=['QB'];assert.equal(await advisory([target]),'');season.league.roster_positions=geom;
const owner=season.ownership.target;season.ownership.target={roster_id:9};assert.equal(await advisory([target]),'');season.ownership.target=owner;
const filler=Array.from({length:1400},(_,i)=>({...records[0],playerId:'unrelated-'+i,metric:'weekly_rank',value:100}));
cache.set('v190_seasonEvidence',[...records,...filler]);
const encoded=new Map([...cache].map(([k,v])=>[k,JSON.stringify(v)]));let reads=0,parses=0;
b.store.get=(k,def)=>{reads++;if(!encoded.has(k))return def;parses++;return JSON.parse(encoded.get(k));};
const base=execFileSync('git',['show','0e3608cadbfa4377ead687db29367272b5676ee7:app.js'],{encoding:'utf8'});
const from=base.indexOf('function seasonTradeAdvisoryHtml('),to=base.indexOf('\nfunction ',from+1);
vm.runInContext(base.slice(from,to),b);
let started=performance.now();const beforeHtml=b.seasonTradeAdvisoryHtml([target]);
const before={ms:performance.now()-started,reads,parses};reads=0;parses=0;
const units=[],realUnit=b.seasonReadUnit,realDecision=b.seasonTradeDecision;
let inUnit=0,totalDecisions=0,sentinels=0;
b.seasonTradeDecision=(...args)=>{inUnit++;totalDecisions++;return realDecision(...args);};
b.seasonReadUnit=work=>{inUnit=0;const t=performance.now();try{return realUnit(work);}finally{units.push({ms:performance.now()-t,decisions:inUnit});}};
// A real task queue sentinel between each work unit; output must remain unpublished.
b.els.tradeList.innerHTML='sentinel';
const normalYield=b.seasonUiYield;
b.seasonUiYield=()=>new Promise(resolve=>setTimeout(()=>{sentinels++;assert.equal(b.els.tradeList.innerHTML,'sentinel');resolve();},0));
const watchInputs=()=>JSON.stringify([mine,opp,b.lastDraftContext.players,records,[...cache],target]);
const watchBefore=watchInputs();
started=performance.now();await b.renderTradeWorkspace([],{},1,10,true,{targets:[{...target,offers:[]}]});
const after={ms:performance.now()-started,reads,parses,units,sentinels,totalDecisions,maxUnitMs:Math.max(...units.map(x=>x.ms))};
assert(totalDecisions===3&&sentinels>=3);assert(units.every(x=>x.decisions<=1));
const researchSuffix=b.seasonTradeResearchPresentation({rows:[],eligible:0}).html;
// Exact historical fixture and its display-only successor. Keep the suffix boundary.
import {createHash} from 'node:crypto';
// Only the exact fixture expiry varies with the clock. Require it in every source row.
const expiry=new Date(records[0].expiresAt).toLocaleString('de-DE');
function watchDigest(value,count){
  assert.equal(value.split(expiry).length,count+1);
  return createHash('sha256').update(value.replaceAll(expiry,'[expiry]')).digest('hex');
}
assert.equal(watchDigest(beforeHtml,9),'cf2f17d4efde48667a75921ed1579165d671da67cc8e638ee5bfc2ee8853f121');
function verifyWatch(markup){
  assert.equal(watchDigest(markup,1),'f68b8884b94b42665f489a91cd1db9c21dfdc4f782d4685d8f6a77cd82e3592d');
  assert.equal((markup.match(/WATCH \u00b7 HOLD, nicht ausf\u00fchrbar \(ACCEPTANCE_UNSUPPORTED\)/gu)||[]).length,3);
  assert.equal((markup.match(/Kein Versand\./g)||[]).length,3);
  assert.doesNotMatch(markup,/<(?:button|form|input)\b/i);
}
verifyWatch(html);
assert.throws(()=>verifyWatch(html.replace('Kein Versand','Versand')),assert.AssertionError);
assert.throws(()=>verifyWatch(html.replace(expiry,'unknown')),assert.AssertionError);
assert.equal(watchInputs(),watchBefore);
assert.equal(generated.offers.length,0);
assert.equal(generated.advisories.length,3);
for(const {decision} of generated.advisories){
  assert.equal(decision.actionable,false);
  assert.equal(decision.status,'ACCEPTANCE_UNSUPPORTED');
}
assert(b.els.tradeList.innerHTML.endsWith(html+researchSuffix),'exact successor WATCH followed only by empty research section');
assert(parses<before.parses,'per-unit parsing replaces repeated storage parsing');
b.seasonReadUnit=realUnit;b.seasonTradeDecision=realDecision;b.store.get=(k,def)=>cache.get(k)??def;
// Every cancellation must leave the newer surface untouched, never publish partial cards.
const context=b.lastDraftContext,revision=b.seasonRenderRevision,positions=context.players.target.position;
const originalDate=b.Date;
for(const kind of ['revision','context','expiry','ownership','game-lock','identity']){
  b.lastDraftContext=context;b.seasonRenderRevision=revision;b.els.tradeList.innerHTML='newer surface';
  let yielded=0;const owner=season.ownership.target,game=b.PittiGameContextV1.contextForTeam;
  b.seasonUiYield=async()=>{if(++yielded!==2)return;
    if(kind==='context')b.lastDraftContext={...context};
    else if(kind==='expiry')b.Date={now:()=>originalDate.now()+600000};
    else{b.seasonRenderRevision++;if(kind==='ownership')season.ownership.target={roster_id:9};if(kind==='game-lock')b.PittiGameContextV1.contextForTeam=()=>({status:'VERIFIED',locked:true});if(kind==='identity')context.players.target.position='QB';}
  };
  await assert.rejects(b.renderTradeWorkspace([],{},1,10,true,{targets:[target]}),/SUPERSEDED/,kind);
  assert.equal(b.els.tradeList.innerHTML,'newer surface',kind);
  b.Date=originalDate;season.ownership.target=owner;b.PittiGameContextV1.contextForTeam=game;context.players.target.position=positions;
}
b.lastDraftContext=context;b.seasonRenderRevision=revision;b.seasonUiYield=normalYield;
// Context replacement after work resolves, before the renderer's promise continuation.
const run=b.seasonRunWork;b.seasonRunWork=(...args)=>run(...args).then(value=>{queueMicrotask(()=>b.lastDraftContext={...context});return value;});
await assert.rejects(b.renderTradeWorkspace([],{},1,10,true,{targets:[target]}),/SUPERSEDED/);
assert.equal(b.els.tradeList.innerHTML,'newer surface');b.lastDraftContext=context;b.seasonRunWork=run;
// Cooperative scheduling cannot preempt a single synchronous solver invocation.
let slowCalls=0,slowSentinel=0;
b.seasonTradeDecision=(...args)=>{slowCalls++;const until=performance.now()+30;while(performance.now()<until){}return realDecision(...args);};
b.seasonUiYield=async()=>{await new Promise(resolve=>setTimeout(resolve,0));slowSentinel++;};
await advisory([target]);assert.equal(slowCalls,3);assert(slowSentinel>=slowCalls);
b.seasonTradeDecision=realDecision;b.seasonUiYield=normalYield;
// Missing evidence and empty generation remain distinct from a negative utility verdict.
b.lastPostDraftPairs=[{action:'HOLD',structural:{legal:true,reason:'MISSING_PROJECTION'}}];b.lastPostDraftPairs.diagnosticBinding=b.seasonWaiverDiagnosticBinding();
b.renderWaiverWorkspace(true);assert.match(b.els.waiverList.innerHTML,/KEINE BEURTEILBARE OPTION/);
b.lastPostDraftPairs=[];b.lastPostDraftPairs.diagnosticBinding=b.seasonWaiverDiagnosticBinding();b.renderWaiverWorkspace(true);assert.match(b.els.waiverList.innerHTML,/KEINE VERGLEICHE ERZEUGT/);
b.lastPostDraftPairs=[{action:'HOLD',structural:{legal:true,utility:-13}},{action:'HOLD',structural:{legal:true,utility:2}}];b.lastPostDraftPairs.diagnosticBinding=b.seasonWaiverDiagnosticBinding();
b.renderWaiverWorkspace(true);assert.doesNotMatch(b.els.waiverList.innerHTML,/KEIN POSITIVER NUTZEN/,'mixed results must not claim all utilities are nonpositive');

// Build actual FA scoring/generation with no research bonuses; no hand-written HOLD.
const fa=f.player('freeWR','WR');fa.p.name='Available WR (Simulation)';fa.r={rank:200};mine[2].r={rank:10};
b.lastDraftContext.players.freeWR={position:'WR'};
cache.set('v190_seasonEvidence',[...records.filter(r=>!mine.some(x=>x.p.id===r.playerId)||r.metric!=='projected_points'),...mine.map(x=>f.record(x,'projected_points',18)),f.record(fa,'projected_points',20),f.record(fa,'trade_value',20),f.record(fa,'broad_weekly_ecr_rank',10)]);
b.store.get=(k,def)=>cache.get(k)??def;
b.norm=s=>String(s).toLowerCase();b.clamp=(n,a,z)=>Math.min(z,Math.max(a,n));b.researchPlayerState=()=>[];b.researchHint=()=>'';b.week1WaiverMarketSignal=()=>null;b.rankFor=n=>n===fa.p.name?fa.r:{rank:10};b.adpFor=()=>null;
for(const name of ['postDraftRosterCounts','seasonRosterCapitalScore','postDraftOpportunityProxy','postDraftUpsideProxy','freshAcquisitionEvidence','seasonHorizonSplit','postDraftSwapScore','seasonFaWork','renderRosterFaAudit'])vm.runInContext(functionSource(name).replace('let seasonUnitEvidence=null;',''),b);
const computed=b.postDraftSwapScore(mine[2],fa,{rows:mine,season});
assert(computed.structural.utility>0);assert.equal(computed.action,'HOLD');assert.equal(computed.suppressionReason,'NON_POSITIVE_COMPOSITE_SCORE');
b.renderRosterFaAudit(mine,[fa.p],true,{render:false});b.renderWaiverWorkspace(true);const actualFaHtml=b.els.waiverList.innerHTML;assert(actualFaHtml.includes('WATCH'));assert(actualFaHtml.includes('NON_POSITIVE_COMPOSITE_SCORE'));
cache.set('v190_seasonEvidence',cache.get('v190_seasonEvidence').map(r=>r.playerId==='freeWR'&&r.metric==='projected_points'?{...r,value:5}:r));
b.renderRosterFaAudit(mine,[fa.p],true,{render:false});b.renderWaiverWorkspace(true);const realNegative={utilities:b.lastPostDraftPairs.map(p=>p.structural.utility),html:b.els.waiverList.innerHTML};assert(realNegative.utilities.every(v=>Number.isFinite(v)&&v<0));assert(realNegative.utilities.includes(-13));assert(realNegative.html.includes('STRATEGIE-HOLD'));assert(!realNegative.html.includes('KEINE BEURTEILBARE OPTION'));
const result={simulation:true,before,after,negativeUtilities:realNegative.utilities,positiveUtility:computed.structural.utility,positiveComposite:computed.score,cancellation:'revision/context/expiry/ownership/game-lock/identity/final continuation PASS',htmlParity:true};
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(result,null,2));
console.log('P0_REPAIR_PASS '+JSON.stringify(result));
