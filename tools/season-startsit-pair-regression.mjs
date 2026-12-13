import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as api from '../season-decision-engine-v1.mjs';
import '../lineup-start-sit-v2.js';

const app=fs.readFileSync('app.js','utf8');
const source=app.slice(app.indexOf('function seasonStartSitPresentation('),app.indexOf('\n}',app.indexOf('function renderRosterBenchAudit('))+2);
function exercise(mode){
  const rows=['Alex','Blair'].map(name=>({p:{name,id:name,pos:'RB'}}));
  const values=Object.fromEntries(rows.map(({p:{id}})=>[id,{
    projected_points:id==='Alex'?10:mode==='lean'?15:mode==='optimal'?5:10.5,
    projection_available:id==='Alex'||mode!=='missing',lineup_eligible:true,
    projection_status:id==='Blair'&&mode==='missing'?'UNAVAILABLE':'VERIFIED',
    locked:mode==='locked'&&id==='Alex',projection_source:'fixture'
  }]));
  const season={league:{roster_positions:['RB']},my_roster:{starters:[mode==='identity'?'absent':'Alex']}};
  const els={rosterBenchStatus:{},rosterBenchList:{}};
  const box={lastDraftContext:{season},seasonEvidenceContext:()=>({week:16}),
    store:{get:()=>({lastSuccessAt:Date.now()-(mode==='old'?8:0)*86400000})},
    seasonWeeklyEvidenceValueMap:()=>({values,gameValid:mode!=='context'}),
    seasonDecisionCached:()=>null,seasonDecisionModels:null,seasonCurrentWeekEligibility:()=>({eligible:true}),
    seasonLiveAuthority:()=>true,esc:String,seasonBriefingLineup:()=>{},els,PittiSeasonDecisionV1:api,PittiLineupStartSitV2:globalThis.PittiLineupStartSitV2};
  vm.runInNewContext(source+';renderRosterBenchAudit(rows,{},0,true)',{...box,rows});
  return els.rosterBenchList.innerHTML;
}
const cases={close:/ZU KNAPP.*Start: Alex.*Bank: Blair.*Zusatzsignal/,lean:/PITTI LEAN.*Blair/,optimal:/AKTUELLE AUFSTELLUNG BEHALTEN/,missing:/ohne aktuelle Punkte/,identity:/Startplätze/,locked:/gesperrt/,old:/veraltet/,context:/Spielkontext/};
for(const [mode,expected] of Object.entries(cases)){
  const html=exercise(mode);
  assert.match(html,expected);
  if(mode!=='close')assert.doesNotMatch(html,/ZU KNAPP/);
  if(mode!=='lean')assert.doesNotMatch(html,/PITTI LEAN/);
}
console.log('Start/Sit roster renderer PASS',Object.keys(cases).length);
export {source,cases,exercise};
