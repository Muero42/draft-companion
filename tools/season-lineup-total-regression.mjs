import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as api from '../season-decision-engine-v1.mjs';
import '../lineup-start-sit-v2.js';

const app=fs.readFileSync('app.js','utf8');
const source=app.slice(app.indexOf('function seasonStartSitPresentation('),app.indexOf('\n}',app.indexOf('function renderRosterBenchAudit('))+2);
function exercise(mode){
  const rows=['A','B','E','C','D','F'].map((id,i)=>({p:{id,name:id,pos:['RB','RB','TE','WR','TE','WR'][i]}}));
  const season={league:{season:'2026',roster_positions:['RB','FLEX','FLEX']},my_roster:{starters:['A','B','E']}};
  const values={};
  rows.forEach(({p},i)=>{
    const ok=!(mode==='missing'&&i===0||mode==='bench'&&i===5);
    values[p.id]={projected_points:ok?[10,mode==='double'?8:20,6,19,18,1][i]:null,
      projection_available:ok,projection_status:ok?'VERIFIED':'UNAVAILABLE',
      projection_source:mode==='mixed'&&i===3?'other':'fixture',
      lineup_eligible:!(mode==='status'&&i===2),locked:mode==='locked'&&i===0};
  });
  const els={rosterBenchStatus:{},rosterBenchList:{}};
  const box={lastDraftContext:{season},seasonEvidenceContext:()=>({week:16}),
    store:{get:()=>({lastSuccessAt:Date.now()-(mode==="stale"?9*86400000:0)-(mode==='old'?8:0)*86400000})},
    seasonWeeklyEvidenceValueMap:()=>({values,gameValid:mode!=='context'}),
    seasonDecisionCached:()=>null,seasonDecisionModels:null,seasonCurrentWeekEligibility:()=>({eligible:true}),
    seasonLiveAuthority:()=>true,esc:String,seasonBriefingLineup:()=>{},els,PittiSeasonDecisionV1:api,PittiLineupStartSitV2:globalThis.PittiLineupStartSitV2};
  vm.runInNewContext(source+';renderRosterBenchAudit(rows,{},0,true)',{...box,rows});
  return els.rosterBenchList.innerHTML;
}
const cases={double:/Rein: C, D.*Raus: B, E.*[+]23.00/,moves:/Rein: C, D.*Raus: A, E.*RB B.*[+]21.00.*weicht ab.*PITTI LEAN.*C/,locked:/PITTI LEAN.*C/,missing:/ohne aktuelle Punkte/,bench:/PITTI LEAN.*C/,mixed:/OFFEN/,status:/OFFEN/,stale:/veraltet/};
for(const [mode,re] of Object.entries(cases)){
  const html=exercise(mode);
  assert.match(html,re);
  if(['missing','mixed','status','stale'].includes(mode))assert.doesNotMatch(html,/PITTI LEAN|nach Projektion/);
  if(mode==='locked')assert.doesNotMatch(html,/nach Projektion/);
}
export {cases,exercise,source};
