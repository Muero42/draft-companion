import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const app=fs.readFileSync('app.js','utf8');
const fixture=fs.readFileSync('tools/season-dst-production-regression.mjs','utf8');
const start=fixture.indexOf('function source('),end=fixture.indexOf('let plan=s.seasonDstPlan');
assert(start>0&&end>start);
const {s,season,cache,games,now,source}=vm.runInNewContext(fixture.slice(start,end)+'\n;({s,season,cache,games,now,source})',{app,vm,assert,console});
season.league.roster_positions.push("BN");
function board(week,records=[]){
  season.current_nfl_week=week;
  cache.set('v190_gameContext',records);
  return s.renderSpecialTeamsBoard(now);
}
const game={...games[0],week:17,gameId:'old-17',opponent:'BUF'};
const html=board(14,[game]);
console.log(html.match(/WEEK \d+/g),html.includes('MONITOR'));
assert.deepEqual(Array.from(html.matchAll(/WEEK (\d+)/g),m=>Number(m[1])),[14,15,16,17]);
const last=html.slice(html.indexOf('WEEK 17')).split('</details>')[0];
assert.match(last,/BUF/);
assert.match(last,/Projektion fehlt/);
assert.doesNotMatch(last,/ADD|STASH|WATCH|Pkt|Ranking/);
for(const records of [[],[{...game,week:16}],[{...game,expiresAt:now-1}],[game,{...game,opponent:'NE'}]]){
  const text=board(14,records).split('WEEK 17')[1];
  assert.match(text,/Spielpaarung nicht bestätigt/);
  assert.doesNotMatch(text,/BUF/);
}
assert.deepEqual(board(18).match(/WEEK \d+/g),['WEEK 18']);
export {html,source};
