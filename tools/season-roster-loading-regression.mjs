import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const app=fs.readFileSync('app.js','utf8');
const els={seasonRefreshLiveBtn:{},seasonRefreshEvidenceBtn:{},seasonLiveStateStatus:{textContent:'Live',className:'notice ok'},seasonLiveStateAge:{}};
const nodes={seasonDataCard:{classList:{toggle(){}}},seasonDataCompact:{},seasonContextStatus:{},seasonHealthDetails:{}};
const season={generated_at:Date.now()-35*60000};
let reasons=[{player:'Fixture',code:'CURRENT_PROJECTION_UNAVAILABLE_OR_STALE'}];
const box={els,$:id=>nodes[id],lastDraftContext:{season},seasonEvidenceContext:()=>({}),store:{get:()=>null},
  seasonRosterDecisionHealth:()=>({reasons:[...reasons]}),seasonExpertPanelHealth:()=>({label:'fixture'}),
  PittiWeeklyEvidenceV2:{validateSnapshot:()=>({ok:true})},PittiGameContextV1:{validateSnapshot:()=>({ok:true})}};
vm.runInNewContext(app.match(/function renderSeasonDataCompactHeader\(\)\{[^]+?\n\}/)[0],box);
const render=()=>{box.renderSeasonDataCompactHeader();return nodes.seasonContextStatus.textContent};
for(const [roster,weekly] of [[true,true],[true,false],[false,true]]){
  els.seasonRefreshLiveBtn.disabled=roster;
  els.seasonRefreshEvidenceBtn.disabled=weekly;
  assert.doesNotMatch(render(),/Fixture|CURRENT_PROJECTION/);
  assert.equal(nodes.seasonDataCompact.hidden,true);
}
els.seasonRefreshEvidenceBtn.disabled=false;
assert.match(render(),/CURRENT_PROJECTION.*Fixture/);
reasons.push({code:'LIVE_ROSTER_UNAVAILABLE_OR_STALE'});
assert.match(render(),/Kader aktualisieren/);
assert.equal(els.seasonLiveStateAge.textContent,'35 Min.');
assert.equal(els.seasonLiveStateStatus.className,'notice warn');
els.seasonLiveStateStatus.textContent='Aktualisierung fehlgeschlagen';
render();
assert.match(els.seasonLiveStateStatus.textContent,/fehlgeschlagen/);
assert.deepEqual(JSON.parse(nodes.seasonHealthDetails.textContent),reasons);
console.log('PASS pending, settled, expired and failed roster display');
