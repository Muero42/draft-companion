import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const app=fs.readFileSync('app.js','utf8');
const fixture=fs.readFileSync('tools/season-dst-production-regression.mjs','utf8');
const {s,season,cache,now,source,c,record,roster,p}=vm.runInNewContext(fixture.slice(fixture.indexOf('function source('),fixture.indexOf('let plan=s.seasonDstPlan'))+'\n;({s,season,cache,now,source,c,record,roster,p})',{app,vm,assert,console});
vm.runInContext(fs.readFileSync('game-context-v1.js','utf8'),s);
const api=s.PittiGameContextV1;
season.league.roster_positions.push('BN');
season.current_nfl_week=15;
c.seasonRows.find(x=>x.p.id==='old').p.team='GB';
c.seasonRows.find(x=>x.p.id==='k').p.team='KC';
c.players={k:{position:'K',active:true,status:'Active',team:'KC'}};
s.els.waiverStatus={};
let target=16;
Object.assign(s,{seasonPlanning:()=>({week:target,current:15,preview:true,manual:true,reason:"Manuelle Vorschau."}),
  seasonRenderRevision:1,seasonCurrentInputIdentity:()=>1,seasonDecisionDeadline:()=>now+60000,
  seasonRenderPassCurrent:()=>true,seasonFaWork:()=>[],seasonPlannedWork:x=>x,seasonRunWork:async()=>({pairs:[]})});
for(const name of ['seasonTradeBlocker','seasonMarketPlan','seasonPlanLabel','seasonMarketPreview','renderWaiverWorkspace']){
  vm.runInContext((name==='seasonMarketPreview'?'async ':'')+source(name),s);
}
const teams='GB TB KC BUF SEA SF BAL ATL NYJ NE CIN CLE PIT MIA CHI DET WAS PHI HOU DAL TEN IND MIN LAR LV DEN'.split(' ');
const games=Array.from({length:13},(_,i)=>({eventId:String(i+1),homeTeam:teams[i*2],awayTeam:teams[i*2+1],
  kickoffAt:new Date(now+86400000).toISOString(),status:'VERIFIED',sourceId:'espn_nfl_scoreboard',venue:'Fixture',
  sourceUrl:'https://site.api.espn.com/fixture'}));
const schedule={schema:api.SCHEMA,season:2026,week:16,verifiedAt:now,expiresAt:now+60000,status:'AVAILABLE',
  games,coverage:{sourceEvents:13,acceptedGames:13,teams:26,acceptedTeams:26}};
assert(api.validateSnapshot(schedule,{season:2026,week:16},now).ok);
cache.set('v190_seasonEvidence',[]);
async function board(snapshot){
  cache.set(api.CACHE_KEY,snapshot);
  await s.renderWaiverWorkspace(true);
  assert.match(s.els.waiverStatus.textContent,/Manuelle Vorschau\. Vorschau ohne Freigabe/);
  const html=s.els.waiverList.innerHTML.split('Nur Entscheidungshilfe.')[0];
  assert.doesNotMatch(html,/\b(?:ADD|STASH|WATCH|FAAB)\b/);
  return html;
}
const only=await board(schedule);
assert.match(only,/Kicker W16[^]*?k gegen BUF[^]*?Wochenprojektion fehlt/);
assert.match(only,/WEEK 16[^]*?old gegen TB/);
assert.match(only,/Marktlinie nicht/);
assert.doesNotMatch(only,/Pkt|Implizite Punkte/);
const absent=await board(null),wrong=await board({...schedule,week:14});
for(const html of [absent,wrong,await board({...schedule,expiresAt:now-1})])assert.doesNotMatch(html,/gegen (BUF|TB)/);
target=17;
const otherWeek=await board(schedule);
assert.match(otherWeek,/Kicker W16[^]*?k gegen BUF/);
assert.doesNotMatch(otherWeek.split('Kicker W17')[1],/gegen (BUF|TB)/);
const week17=await board({...schedule,week:17});
assert.match(week17,/Kicker W17 \(Vorschau\)[^]*?k gegen BUF/);
assert.match(week17,/WEEK 17[^]*?old gegen TB/);
const records=[{...record('old',17,8),gameId:'1'},{...record('k',17,9),gameId:'2'}];
cache.set('v190_seasonEvidence',records);
s.PittiWeeklyEvidenceV2={CACHE_KEY:'fixture-weekly',validateSnapshot:(x,ctx)=>({ok:x?.week===ctx.week}),weeklyRecordChronology:()=>true};
cache.set('fixture-weekly',{week:17,records});
games[0].vegas={status:'VERIFIED',sourceId:'espn_current_odds',eventId:'1',sourceUrl:games[0].sourceUrl,
  provider:'fixture',verifiedAt:now,expiresAt:now+60000,homeImpliedTotal:22,awayImpliedTotal:20,homeSpread:-2,total:42};
const complete=await board({...schedule,week:17});
assert.match(complete,/k gegen BUF[^]*?9 Pkt/);
assert.match(complete,/old gegen TB/);
assert.match(complete,/Implizite Punkte: GB 22.0/);
assert.match(complete,/kein Wechsel oder Gebot/);
console.log('PASS Waiver schedule only, missing, mismatched, expired, W17 preview and complete');

roster.players.push('second');
season.ownership.second={roster_id:1,reserve:false,taxi:false};
const second=p('second','DEF');
second.p.team='SEA';
c.seasonRows.push(second);
cache.set('v190_seasonEvidence',[]);
cache.delete('fixture-weekly');
const both=await board({...schedule,week:17});
assert.match(both,/old gegen TB · Es fehlt: verifizierte D\/ST-Projektion[^]*second gegen SF · Es fehlt: verifizierte D\/ST-Projektion/);
assert.match(both,/second gegen SF[^]*Marktlinie nicht verfügbar/);
c.seasonRows.reverse();
assert.equal(await board({...schedule,week:17}),both);
console.log('PASS both owned defenses, explicit missing evidence in either order');
