import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const app=fs.readFileSync('app.js','utf8');
function source(name){const start=app.indexOf('function '+name+'(');assert(start>=0,name);return app.slice(start,app.indexOf('\n}',start)+2);}
let now=1800000000000,raw='[]';
const player={id:'fixture-qb',name:'Fixture QB',pos:'QB',injury:'IR'};
const b={Date:class extends Date{static now(){return now;}},localStorage:{getItem:()=>raw},researchCacheKey:()=> 'research',norm:s=>String(s).toLowerCase(),lastDraftContext:{draftComplete:true,season:{ok:true},seasonRows:[{p:{id:'own',name:'Own QB',pos:'QB'},seasonStatus:'ACTIVE',r:{rank:60}}],rankedAvailable:[player]},seasonRenderRevision:5,seasonDecisionDeadline:()=>now+1000000,seasonTradeInputIdentity:()=>'',store:{get:()=>null},lastPostDraftPairs:[],seasonEvidenceContext:()=>({week:9}),rankFor:()=>({rank:65}),seasonWeeklyMetric:()=>({status:'VERIFIED',value:1}),seasonAcquisitionDecision:()=>({legal:true,action:'WATCH',utility:2,drop:{p:{name:'Drop'}}}),seasonLiveAuthority:()=>true,seasonCurrentWeekEligibility:r=>({eligible:r.p.injury!=='IR',status:r.p.injury==='IR'?'NOT_STARTABLE':'ELIGIBLE'}),waiverMarketSummary:()=>({opponents:[],sufficient:true,evaluated:9,marketHigh:1}),esc:String};
vm.createContext(b);
for(const name of ['seasonWaiverResearchIdentity','seasonWaiverDiagnosticBinding','seasonWaiverDiagnostic','renderQbOpportunityBoard'])if(app.includes('function '+name+'('))vm.runInContext(source(name),b);
let checks=0,failures=[];
function check(name,fn){try{fn();checks++;}catch(e){failures.push(name+': '+e.message);}}
function bind(){b.lastPostDraftPairs=[];b.lastPostDraftPairs.diagnosticBinding=b.seasonWaiverDiagnosticBinding();}
const event={playerId:player.id,playerKey:'fixture qb',flags:['role up'],verified:true,status:'VERIFIED',sourceId:'fixture',sourceUrl:'https://example.test',confidence:1,sourcePublishedAt:now-1,verifiedAt:now-1};
check('new research invalidates same revision',()=>{bind();raw=JSON.stringify([event]);assert.equal(b.seasonWaiverDiagnostic().status,'SUPERSEDED');});
check('unchanged remains current',()=>{bind();assert.equal(b.seasonWaiverDiagnostic().status,'CURRENT');assert.equal(b.seasonWaiverDiagnostic().status,'CURRENT');});
check('irrelevant metadata stable',()=>{raw=JSON.stringify([{...event,ingestedAt:now+100,displayColor:'red'}]);assert.equal(b.seasonWaiverDiagnostic().status,'CURRENT');});
check('expiry invalidates before snapshot deadline',()=>{bind();b.lastPostDraftPairs.diagnosticBinding.deadline=now+8*86400000;now+=7*86400000+2;assert.equal(b.seasonWaiverDiagnostic().status,'SUPERSEDED');now-=7*86400000+2;});
check('malformed unavailable',()=>{bind();raw='{';assert.notEqual(b.seasonWaiverDiagnostic().status,'CURRENT');raw='[]';});
check('event material change and identity change',()=>{
 raw=JSON.stringify([event]);bind();raw=JSON.stringify([{...event,flags:['role down']}]);assert.equal(b.seasonWaiverDiagnostic().status,'SUPERSEDED');
 bind();raw=JSON.stringify([{...event,playerId:'other',playerKey:'other'}]);assert.equal(b.seasonWaiverDiagnostic().status,'SUPERSEDED');
 raw='[]';bind();const pool=b.lastDraftContext.rankedAvailable;b.lastDraftContext.rankedAvailable=null;assert.notEqual(b.seasonWaiverDiagnostic().status,'CURRENT');b.lastDraftContext.rankedAvailable=pool;
});
check('revision remains guarded',()=>{bind();b.seasonRenderRevision++;assert.equal(b.seasonWaiverDiagnostic().status,'SUPERSEDED');b.seasonRenderRevision--;});
check('IR blocks bid and shows reason',()=>{const html=b.renderQbOpportunityBoard();assert.match(html,/IR/);assert.match(html,/nicht.*start/i);assert.match(html,/KEIN GEBOT/);assert(!html.includes('BID WINDOW'));assert(!html.includes('ADD Fixture QB'));});
check('FAAB separate metadata',()=>{assert(app.includes('Restbudget Gegner'));assert(!app.includes('${esc(managerLabel)}${faab}'));});
check('unknown status and normal eligible QB',()=>{
 player.injury=null;b.seasonLiveAuthority=()=>false;
 assert.match(b.renderQbOpportunityBoard(),/Status unbekannt/);
 b.seasonLiveAuthority=()=>true;
 assert.match(b.renderQbOpportunityBoard(),/BID WINDOW/);
 assert(!b.renderQbOpportunityBoard().includes('Status IR'));
});
const fixture=fs.readFileSync('tools/season-p0-advisory-regression.mjs','utf8');
const f=new Function('fs','vm','assert',fixture.slice(fixture.indexOf('const original='),fixture.indexOf('const decision='))+';return {b,mine,player,functionSource};')(fs,vm,assert);
for(const name of ['seasonFaWork','seasonDrainWorkSync','renderRosterFaAudit'])vm.runInContext(f.functionSource(name),f.b);
const newcomer=f.player('new-role-player','WR');let events='[]',queues=0;
f.b.lastDraftContext.rankedAvailable=[newcomer.p];f.b.localStorage.getItem=()=>events;
f.b.rankFor=()=>({rank:65});f.b.adpFor=()=>null;f.b.postDraftRosterCounts=()=>({});f.b.seasonRosterCapitalScore=()=>0;
f.b.actionableResearchEvents=()=>JSON.parse(events);f.b.seasonWeeklyMetric=()=>({status:'UNAVAILABLE'});
f.b.postDraftSwapScore=(drop,fa)=>({drop,fa,action:'HOLD',score:0,structural:{utility:0}});
f.b.queueSeasonRerender=()=>{queues++;};
check('changed research queues full candidate work',()=>{
 const first=f.b.seasonDrainWorkSync(f.b.seasonFaWork(f.mine,[newcomer.p]));assert.equal(first.pairs.length,0);
 f.b.renderRosterFaAudit(f.mine,[newcomer.p],true,{render:false,prepared:first});
 const time=Date.now();events=JSON.stringify([{...event,playerId:newcomer.p.id,sourcePublishedAt:time-1,verifiedAt:time-1}]);
 assert.equal(f.b.seasonWaiverDiagnostic().status,'SUPERSEDED');f.b.renderWaiverWorkspace(true);
 assert.equal(queues,1);assert.equal(f.b.els.waiverList.innerHTML,'');
 const next=f.b.seasonDrainWorkSync(f.b.seasonFaWork(f.mine,[newcomer.p]));assert.equal(next.pairs.length,1);assert.equal(next.pairs[0].fa.p.id,newcomer.p.id);
 f.b.renderRosterFaAudit(f.mine,[newcomer.p],true,{render:false,prepared:next});assert.equal(f.b.seasonWaiverDiagnostic().status,'CURRENT');
 f.b.renderWaiverWorkspace(true);assert.equal(queues,1);
});
check('FAAB values never alter offered players',()=>{
 const gives=[f.mine[1]],gets=[newcomer],decision={exploratory:false,opportunities:[],acceptance:{score:20,label:'review',reason:'fixture'},ourUtility:1,ourGain:1,benchGain:0,giveValue:20,getValue:20,marketClass:'fixture',fairnessPct:0,opponentGain:1,opponentFit:{needs:[]},managerEvidence:{}};
 const offer={gives,gets,decision,acceptance:decision.acceptance};const original=JSON.stringify(offer);
 for(const [name,budget] of [['RhenishBear',30],['Schumi1705',96],['Zero',0],['Unknown',null],['Missing',undefined],['Empty',''],['Invalid','unknown'],['Boolean',false]]){
  f.b.renderTradeWorkspace([],{},1,10,true,{targets:[{slot:2,manager:{manager_name:name,faab_remaining:budget},offers:[offer]}]});
  const html=f.b.els.tradeList.innerHTML;assert(html.includes(name));
  if(typeof budget!=='number')assert(!html.includes('Restbudget Gegner'));else assert(html.includes('Restbudget Gegner: '+budget+' FAAB'));
  assert.equal(JSON.stringify(offer),original);
 }
});
console.log(JSON.stringify({checks,failures}));
assert.deepEqual(failures,[]);
