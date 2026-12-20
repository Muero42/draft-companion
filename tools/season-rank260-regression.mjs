import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app=fs.readFileSync('app.js','utf8').replace(/\r\n/g,'\n');
const now=Date.now(),context={season:2026,week:16,scoring:'HALF_PPR'},detail={};
const season={my_roster:{starters:['1']},league:{roster_positions:['WR','BN']}};
const rows=['1','2'].map(id=>({seasonStatus:'ACTIVE',p:{id,name:'Receiver '+id,pos:'WR',team:'GB'}}));
const records=[],models={},unavailable=()=>({status:'UNAVAILABLE'});
const cache={...context,weeklySnapshotId:'demo',generatedAt:now,models};
const box=vm.createContext({
  seasonDecisionModels:cache,store:{get:()=>({snapshotId:'demo'})},seasonEvidenceContext:()=>context,
  seasonDisplayContext:()=>({context,season,records,now,valid:true,live:true,api:{contextForTeam:()=>({status:'VERIFIED',opponent:'TB'})}}),
  seasonDstTeam:x=>x,seasonActualPoints:unavailable,seasonEnvironmentSignal:unavailable,seasonRoleSignal:unavailable,
  seasonWeatherSignal:unavailable,seasonMatchupSignal:unavailable,seasonRosterGameProvenance:unavailable,
  seasonDirectCompareHtml:()=>'',SLEEPER_NON_STARTER_SLOTS:new Set(['BN']),esc:String,$:()=>detail
});
for(const name of ['seasonEvidenceValue','seasonDecisionCached','seasonRosterDisplayModel','seasonRosterCardHtml',
  'seasonStarterSlotDefs','seasonStarterSlotMap','seasonSlotLabel','seasonLineupHtml']){
  const start=app.indexOf('function '+name+'(');
  assert(start>=0,name);
  const body=app.slice(start).split(/\n(?:async function |function |const |let )/)[0];
  vm.runInContext(body,box);
}
function add(playerId,metric,value,sourceId){
  records.push({...context,playerId,metric,value,sourceId,sourceUrl:'https://fixture.invalid/',publishedAt:now-1,
    verifiedAt:now,expiresAt:now+60000,status:'VERIFIED',confidence:1});
}
for(const {p:{id}} of rows){
  add(id,'projected_points',id==='1'?12:14,'fantasypros');
  models[id]={expiresAt:now+60000,projectionPositionRank:id==='1'?6:5,
    weightedExpertPanel:{status:'VERIFIED',rank:id==='1'?5:6,provenance:'EXACT_INDIVIDUAL_WEEKLY_HALF_PPR_ADAPTIVE'}};
}
const selected='fantasypros_pitti_selected_weekly_panel',broad='fantasypros_weekly_ecr';
add('1','broad_weekly_ecr_rank',10,broad);
add('1','weekly_rank',8,selected);
const render=()=>box.seasonLineupHtml(rows,season);
const weighted=render();
assert.match(weighted,/12\.0.*Panel gewichtet · WR5.*14\.0.*Panel gewichtet · WR6/);
assert.equal(JSON.parse(detail.textContent)[0].rank.sourceId,models['1'].weightedExpertPanel.provenance);
cache.generatedAt=now-3600001;
const panel=render();
assert.match(panel,/Expertenauswahl · WR8/);
assert.doesNotMatch(panel,/WR[56]|WR10/);
assert.equal(JSON.parse(detail.textContent)[0].rank.sourceId,selected);
records.at(-1).expiresAt=now-1;
const fallback=render();
assert.match(fallback,/Breiter Konsens · WR10/);
assert.equal(JSON.parse(detail.textContent)[0].rank.sourceId,broad);
records.at(-2).week=15;
for(const html of [render(),(records.splice(2),render())]){
  assert.match(html,/12\.0.*14\.0/);
  assert.doesNotMatch(html,/WR\d|Konsens|Expertenauswahl|Panel gewichtet/);
}
console.log('PASS roster starter and bench: weighted, selected, broad, expired, wrong week, projection only');
