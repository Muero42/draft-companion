import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const app=fs.readFileSync('app.js','utf8');
const rosters=Array.from({length:10},(_,i)=>({roster_id:i+1,owner_id:'u'+(i+1),players:[]}));
const final=[
  {m:31,r:1,t1:3,t2:5,week:13},
  {m:42,r:2,p:1,t1:null,t1_from:{w:31},t2:7,week:14}
];
const quarters=[
  {m:11,r:1,t1:1,t2:2},{m:12,r:1,t1:3,t2:4},
  {m:21,r:2,t1:null,t1_from:{w:11},t2:7},{m:22,r:2,t1:6,t2:null,t2_from:{w:12}},
  {m:23,r:2,t1:5,t2:8},{m:24,r:2,t1:9,t2:10},
  {m:31,r:3,t1:null,t1_from:{w:21},t2:null,t2_from:{w:22}},
  {m:32,r:3,t1:null,t1_from:{w:23},t2:null,t2_from:{w:24}},
  {m:41,r:4,p:1,t1:null,t1_from:{w:31},t2:null,t2_from:{w:32}}
];
async function sync(bracket,{id=7,start=13,count=3,match=null,week=start}={}){
  const league={league_id:'fixture',sport:'nfl',season:'2026',total_rosters:10,
    settings:{leg:week,playoff_week_start:start,playoff_teams:count,playoff_round_type:0}};
  const box={S:'fixture',SEASON_LEAGUE_ID_KEY:'league',SEASON_USER_ID_KEY:'user',els:{slot:{value:9}},
    lastDraftContext:null,console,seasonLiveAuthority:()=>true,
    store:{text:k=>k==='league'?'fixture':'u'+id,get:()=>null,set(){},setText(){}},
    jf:async url=>{
      const path=url.split('?')[0];
      if(path==='fixture/league/fixture')return league;
      if(path.endsWith('/rosters'))return rosters;
      if(path.endsWith('/winners_bracket'))return bracket;
      if(path.endsWith('/matchups/'+start))return [{roster_id:id,matchup_id:match}];
      return [];
    }};
  vm.createContext(box);
  vm.runInContext(app.slice(app.indexOf('function seasonOpeningKey'),app.indexOf('function seasonRosterRows'))+
    app.match(/function seasonEvidenceContext.*$/m)[0]+'\n'+app.match(/function seasonCompareFutureWeeks[^]*?\n}/)[0]+
    app.slice(app.indexOf('let seasonDirectCompareSelection='),app.indexOf('function seasonDirectCompareHtml')),box);
  const state=await box.fetchSeasonLeagueState({});
  assert(state.ok);
  const plan=box.seasonPlanning(state);
  box.identity=plan.identity;
  vm.runInContext('seasonDirectCompareSelection={identity,manual:15}',box);
  return {plan,result:state.openingRound?.result,manual:box.seasonPlanning(state)};
}
assert.equal((await sync(final,{week:11})).plan.week,11);
const active=await sync(final,{id:3,match:1});
assert.equal(active.result,'ACTIVE');assert.equal(active.plan.week,13);assert.equal(active.plan.preview,false);
const seeded=await sync(final);
assert.equal(seeded.result,'BYE');assert.equal(seeded.plan.week,14);assert.equal(seeded.plan.current,13);
const quarter=await sync([...quarters].reverse(),{start:12,count:10});
assert.equal(quarter.result,'BYE');assert.equal(quarter.plan.week,13);
for(const [games,options] of [
  [final,{id:9}],[final,{match:1}],[null,{}],
  ...[{l:7},{week:15},{league_id:'foreign'},{t1_from:{w:999}},{t1_from:null},{t2_from:{l:31}}].map(patch=>[[final[0],{...final[1],...patch}],{}]),
  [quarters.map(g=>g.m===22?{...g,t2_from:{w:11}}:g),{count:10}]
]){
  const {result,plan,manual}=await sync(games,options);
  assert.equal(result,'UNKNOWN');assert.equal(plan.week,13);assert.equal(plan.preview,true);
  assert.equal(manual.week,15);assert.equal(manual.preview,true);assert.equal(manual.recommended,13);
}
console.log('PASS live sync fixtures: regular, active, seeded final/quarterfinal, absent, eliminated, conflicting, manual');
