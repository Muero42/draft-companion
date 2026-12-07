import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const fixture=fs.readFileSync('tools/season-decision-engine-regression.mjs','utf8');
const boot=fixture.slice(fixture.indexOf('const app='),fixture.indexOf('let assertions='));
const {sandbox:b,cache,season,player,record,liveRosters,functionSource}=new Function('fs','vm','assert',boot+';return {sandbox,cache,season,player,record,liveRosters,functionSource};')(fs,vm,assert);
const app=fs.readFileSync('app.js','utf8'),worker=fs.readFileSync('_worker.js','utf8');
vm.runInContext(app.split('\n').find(s=>s.startsWith('function sleeperPlayerRow(')),b);
vm.runInContext(functionSource('renderQbOpportunityBoard'),b);
const rows=[player('qb','QB',60),player('rb','RB'),player('wr','WR'),player('te','TE'),player('drop','WR')];
season.league.roster_positions=['QB','RB','WR','TE','BN','BN'];liveRosters(rows);
b.lastDraftContext.seasonRows=rows;b.lastDraftContext.draftComplete=true;b.rankFor=()=>({rank:65});
b.waiverMarketSummary=()=>({opponents:[],sufficient:true,evaluated:9,marketHigh:1});
const start=worker.indexOf('async function handleSeasonPlayers('),end=worker.indexOf('\n}',start)+2;
let raw;
const w={Date,JSON,TextEncoder,Response,AbortSignal,fetch:async()=>({ok:true}),boundedText:async()=>JSON.stringify(raw),cors:()=>({}),json:(body,status)=>new Response(JSON.stringify(body),{status})};
vm.createContext(w);vm.runInContext(worker.slice(start,end),w);
const cases=[['object',{active:{value:false}},false],['array',{active:[]},false],['absent',{},true],['true',{active:true},true],['false',{active:false},false],['string',{active:'true'},false],['null',{active:null},false],['number',{active:1},false],['UNKNOWN',{active:true,status:'UNKNOWN'},false],['IR',{active:true,injury_status:'IR'},false]];
const results=[],failures=[];
for(const [name,patch,allowed] of cases){
 raw={free:{full_name:'Boundary QB',position:'QB',team:'PHI',status:'Active',injury_status:null,...patch}};
 const response=await w.handleSeasonPlayers({method:'GET'});assert.equal(response.status,200,'record retained; no failed-refresh fallback');
 const directory=JSON.parse(JSON.stringify(await response.json()));assert(directory.players.free,'identity retained through cache serialization');
 season.player_directory.fetchedAt=directory.fetchedAt;
 const fa={p:b.sleeperPlayerRow('free',directory.players),r:{rank:65}};
 b.lastDraftContext.rankedAvailable=[fa.p];
 cache.set('v190_seasonEvidence',[...rows,fa].flatMap(x=>[record(x,'projected_points',x===fa?30:10),record(x,'trade_value',x===fa?100:20),record(x,'weekly_rank',1)]));
 const eligibility=b.seasonCurrentWeekEligibility(fa,season),decision=b.seasonAcquisitionDecision(rows[4],fa,rows,season),html=b.renderQbOpportunityBoard();
 results.push({name,status:eligibility.status,reason:eligibility.reason,action:decision.action,utility:decision.utility,bid:html.includes('BID WINDOW')});
 try{
  assert.equal(eligibility.eligible,allowed);assert.equal(html.includes('BID WINDOW'),allowed);
  if(allowed){assert.equal(decision.action,'CLEAR ADD');assert(decision.utility>0);}
  else{assert.equal(decision.action,'HOLD');assert(html.includes('KEIN GEBOT'));assert(!html.includes('ADD Boundary QB'));}
  if(['object','array'].includes(name)){assert(Object.hasOwn(directory.players.free,'active'));assert.equal(directory.players.free.active,null);assert.equal(eligibility.reason,'INVALID_ACTIVE_FIELD');}
  if(name!=='IR')assert.equal(directory.players.free.injury_status,null);
  if(name==='absent')assert(!Object.hasOwn(directory.players.free,'active'));
 }catch(e){failures.push({name,message:e.message});}
}
console.log(JSON.stringify({cases:cases.length,results,failures}));assert.deepEqual(failures,[]);
