import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const s=fs.readFileSync('tools/season-drop-value-gate-regression.mjs','utf8');
const {b,cache,season,mine,fa,setup,score}=new Function('fs','vm','assert',s.slice(s.indexOf('const src='),s.indexOf('let checks='))+';return {b,cache,season,mine,fa,setup,score};')(fs,vm,assert);
b.waiverOpponentMarket=()=>Array.from({length:9},()=>({evaluation_status:'VERIFIED',faab_remaining:50,bid_high_pct:1,bid_low_pct:0,manager_name:'fixture',need_label:'fixture'}));season.faab_budget=100;season.roster_id=1;season.league_rosters[0].faab_remaining=50;
setup([1,10]);const stored=score();assert.equal(stored.action,'CLEAR ADD');assert.equal(stored.score,4);b.lastPostDraftPairs=[stored];b.lastPostDraftPairs.diagnosticBinding=b.seasonWaiverDiagnosticBinding();b.lastPostDraftPairs.advisoryContext=b.lastDraftContext;
let calls=0;const original=b.postDraftSwapScore;b.postDraftSwapScore=(...args)=>{calls++;return original(...args);};
const render=()=>{calls=0;b.renderWaiverWorkspace(true);assert(calls<=1,'one full evaluation per pair, reused across cards');return b.els.waiverList.innerHTML;};
assert.match(render(),/CLEAR ADD: ADD/);assert.match(b.els.waiverList.innerHTML,/class="score">4.0/);
cache.set('v190_seasonEvidence',cache.get('v190_seasonEvidence').map(r=>r.playerId===fa.p.id&&r.metric==='projected_points'?{...r,value:1}:r));const current=score();assert.equal(current.structural.action,'WATCH');assert.equal(current.action,'HOLD');assert.equal(current.score,-5);
let html=render();assert.doesNotMatch(html,/ACTIONABLE|CLEAR ADD:|class="score">4.0|\+10.0/);assert.match(html,/Freigabe: HOLD/);assert.match(html,/\+1.0/);assert.equal(stored.score,4,'stored diagnosis remains historical');
setup(null);html=render();assert.match(html,/RECHERCHE/);assert.doesNotMatch(html,/ACTIONABLE|CLEAR ADD:|WATCH ·/);
setup([100,1]);assert.match(render(),/DROP_VALUE_LOSS/);assert.doesNotMatch(b.els.waiverList.innerHTML,/ACTIONABLE|CLEAR ADD:/);
assert.match(b.els.waiverList.innerHTML,/Kein Wechsel empfohlen/);
assert.match(b.els.waiverList.innerHTML,/ist in diesem Vergleich kein Abgabekandidat/);
assert.match(b.els.waiverList.innerHTML,/Projektionsquellen für diese Recherche \(1\)/);
assert.doesNotMatch(b.els.waiverList.innerHTML,/Prüf-Drop|Einzelprojektionen|Differenz/);
setup([1,10]);cache.set('v190_seasonEvidence',cache.get('v190_seasonEvidence').map(r=>({...r,expiresAt:1})));assert.doesNotMatch(render(),/ACTIONABLE|CLEAR ADD:|WATCH ·/);assert.match(b.els.waiverList.innerHTML,/KEINE BEURTEILBARE OPTION/);
setup([1,10]);const context=b.lastDraftContext;b.lastDraftContext={...context};assert.doesNotMatch(render(),/ACTIONABLE|CLEAR ADD:/);b.lastDraftContext=context;
// Simulate revision replacement in downstream market presentation; final publish must fence.
const market=b.waiverOpponentMarket;b.waiverOpponentMarket=(...args)=>{b.seasonRenderRevision++;return market(...args);};render();assert.equal(b.els.waiverList.innerHTML,'');assert.match(b.els.waiverStatus.textContent,/überholt/);b.waiverOpponentMarket=market;
setup([1,10]);assert.match(render(),/CLEAR ADD:/);
// Final composition must finish before the deadline/context/revision fence.
const realDate=b.Date,board=b.renderQbOpportunityBoard,special=b.renderSpecialTeamsBoard;
const expiry=Math.min(...cache.get('v190_seasonEvidence').map(r=>r.expiresAt));
let clock=expiry-1;b.Date=class extends realDate{static now(){return clock;}};
for(const name of ['renderQbOpportunityBoard','renderSpecialTeamsBoard']){
  clock=expiry-1;b[name]=()=>{clock+=2;return '<div>auxiliary</div>';};
  assert.equal(render(),'','expired during '+name+' must clear all cards');
  assert.match(b.els.waiverStatus.textContent,/HOLD.*überholt/);assert.equal(score().action,'HOLD');
  b.renderQbOpportunityBoard=board;b.renderSpecialTeamsBoard=special;
}
b.Date=realDate;setup([1,10]);assert.match(render(),/CLEAR ADD:/);
b.renderSpecialTeamsBoard=()=>{b.seasonRenderRevision++;return '';};assert.equal(render(),'');b.renderSpecialTeamsBoard=special;
b.renderQbOpportunityBoard=()=>{b.lastDraftContext={...context};return '';};assert.equal(render(),'');b.lastDraftContext=context;b.renderQbOpportunityBoard=board;
assert.match(render(),/CLEAR ADD:/);
console.log(JSON.stringify({status:'RENDER_CONSISTENCY_FOCUSED_PASS',simulation:true,storedScore:4,currentHoldScore:-5,currentAdvisoryUtility:1,positiveRecovery:true,retentionInvalidExpiryContextRevision:'PASS',evaluationsPerPair:1}));
