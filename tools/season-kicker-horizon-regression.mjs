import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const app=fs.readFileSync('app.js','utf8');
const fixture=fs.readFileSync('tools/season-dst-production-regression.mjs','utf8');
const start=fixture.indexOf('function source('),end=fixture.indexOf('let plan=s.seasonDstPlan');
assert(start>0&&end>start);
const {s,season,cache,games,now,source,c,record}=vm.runInNewContext(fixture.slice(start,end)+'\n;({s,season,cache,games,now,source,c,record})',{app,vm,assert,console});
season.league.roster_positions.push("BN");
season.current_nfl_week=14;
c.players=Object.fromEntries(['k','alt','owned','out'].map(id=>[id,{full_name:id,position:'K',active:true,status:'Active',team:id,injury_status:id==='out'?'Out':null}]));
for(const name of ['sleeperPlayerRow','seasonAvailableSpecialTeams'])vm.runInContext(source(name),s);
c.availableK=s.seasonAvailableSpecialTeams(season,c.players,'K');
const panel=()=>s.renderSpecialTeamsBoard(now).split('WEEK 14')[0];
const data=['k','alt','owned','out'].map((id,i)=>record(id,16,8+i));
cache.set('v190_seasonEvidence',data);
assert.match(panel(),/Kicker W16.*Kader .*k .*8 Pkt.*Frei .*alt .*9 Pkt.*Kicker W17.*Wochenprojektion fehlt/);
assert.doesNotMatch(panel(),/owned|out |HOLD|ADD|STASH/);
for(const patch of [{week:15},{expiresAt:now-1},{scoring:'PPR'},{sourceId:'other'}]){
  cache.set('v190_seasonEvidence',[data[0],{...data[1],...patch}]);
  assert.match(panel(),/Vergleichbare Wochenprojektion/);
}
cache.set('v190_seasonEvidence',data.map(r=>({...r,week:17})));
assert.match(panel(),/Kicker W17.*Frei .*alt/);
c.players.alt.active=false;
assert.match(panel(),/Kein freier/);
season.generated_at=now-600000;
assert.match(panel(),/Kicker W17.*nicht bestätigt/);
console.log('Kicker W16/W17 PASS');
