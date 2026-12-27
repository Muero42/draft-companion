import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const app=fs.readFileSync('app.js','utf8');
const fixture=fs.readFileSync('tools/season-dst-production-regression.mjs','utf8');
const {s,c,now,cache,season,record,rows,p,roster,source}=vm.runInNewContext(
  fixture.slice(fixture.indexOf('function source('),fixture.indexOf('let plan=s.seasonDstPlan'))+
  '\n;({s,c,now,cache,season,record,rows,p,roster,source})',{app,vm,assert,console});
// Keep unrelated skill and QB lanes empty. Use the shipped Waiver entry and D/ST planner.
s.els.waiverStatus={};
Object.assign(s,{lastPostDraftPairs:Object.assign([],{diagnosticBinding:{research:'fixture'}}),
  seasonWaiverResearchIdentity:()=> 'fixture',seasonWaiverCurrentPairs:()=>[],
  seasonRenderRevision:1,seasonDecisionDeadline:()=>now+60000,
  seasonWaiverAdvisoryHtml:()=>'',renderQbOpportunityBoard:()=>''});
vm.runInContext(source('renderWaiverWorkspace'),s);
season.league_id='fixture';
Object.assign(season.league,{league_id:'fixture',sport:'nfl',settings:{playoff_week_start:15}});
season.league.roster_positions.push('BN','BN');
rows.find(x=>x.p.id==='old').p.name='SF';
c.availableDST[0].name='NO';
function compare(week,next,add=7.09){
  season.current_nfl_week=week;
  const values=[record('old',week,4.97),record('free',week,add),...next.map(([id,v])=>record(id,week+1,v))];
  if(season.ownership.other)values.push(record('other',week,5));
  cache.set('v190_seasonEvidence',values);
  cache.set('v190_gameContext',values.map(r=>({...r,opponent:'OPP',kickoffAt:new Date(now+(r.week-week+1)*86400000).toISOString()})));
  const d=s.seasonDstPlan(c,now).horizons[0].decisions[0];
  s.renderWaiverWorkspace(true);
  const html=s.els.waiverList.innerHTML.split('</details>')[0];
  assert(html.includes(d.status+' · NO'));
  return {d,html};
}
let {d,html}=compare(16,[['old',10],['free',6]]);
assert.equal(d.status,'HOLD');
assert.equal(d.net.toFixed(2),'-1.88');
assert.match(html,/W17.*SF.*4.00/);
({d,html}=compare(16,[]));
assert.equal(d.status,'HOLD');
assert.match(html,/W17.*nicht belegt/);
assert.doesNotMatch(html,/Erforderlicher DROP/);
assert.equal(compare(16,[['old',9]]).d.status,'HOLD');
assert.equal(compare(16,[['old',9],['free',8]]).d.status,'ADD');
assert.equal(compare(4,[['old',6],['free',10]]).d.net.toFixed(2),'2.12');
assert.equal(compare(4,[]).d.status,'ADD');
assert.equal(compare(18,[]).d.status,'ADD');
rows.push(p('other','DEF'));roster.players.push('other');season.ownership.other={roster_id:1};
const covered=[['old',10],['free',6],['other',11]];
for(let i=0;i<2;i++){
  rows.reverse();
  const coveredSwap=compare(16,covered).d;
  assert.equal(coveredSwap.status,'ADD');
  assert.equal(coveredSwap.net.toFixed(2),'2.09');
  assert.equal(coveredSwap.capacity.drop.p.id,'old');
}
console.log('PASS D/ST swap: next starter loss, missing/partial, clear gain, regular, W18, retained starter in either order');
