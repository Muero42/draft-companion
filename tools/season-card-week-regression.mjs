import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app=fs.readFileSync('app.js','utf8');
function source(name){
  const start=app.indexOf('function '+name+'(');
  assert.ok(start>=0,name);
  const line=app.slice(start,app.indexOf('\n',start)).trimEnd();
  return line.endsWith('}')?line:app.slice(start,app.indexOf('\n}',start)+2);
}
const now=Date.now(),id='13269',season={league:{season:2026},league_id:'L',roster_id:4,current_nfl_week:16};
const row={p:{id,name:'Fernando Mendoza',team:'LV',pos:'QB'}};
const actual={schema:'pitti.season-actual-points.v1',sourceId:'sleeper_league_matchups',
  sourceUrl:'https://api.sleeper.app/v1/league/L/matchups/16',leagueId:'L',rosterId:4,
  season:2026,week:16,verifiedAt:now,expiresAt:now+60000,scores:{[id]:11.2}};
const records=[['projected_points',30.7],['weekly_rank',3]].map(([metric,value])=>({
  playerId:id,metric,value,position:'QB',season:2026,week:16,scoring:'HALF_PPR',status:'VERIFIED',
  confidence:.95,sourceId:'fantasypros',sourceUrl:'https://example.org/',verifiedAt:now,
  expiresAt:now+60000,publishedAt:now-1000
}));
const game={status:'VERIFIED',team:'LV',opponent:'TEN',home:true,gameState:'LIVE',locked:true,
  roof:'DOME',expiresAt:now+60000,kickoffAt:new Date(now-3600000).toISOString()};
const old={games:[game],season:2026,week:16};
let snapshot=old;
const card={querySelector:()=>({textContent:'QB',classList:['pos-chip','qb']})};
const list={querySelectorAll:selector=>{
  assert.equal(selector,'[data-kickoff-player]');
  return [{dataset:{kickoffPlayer:id},closest:()=>card}];
},set innerHTML(_){assert.fail('Do not replace the open manual comparison');}};
const unavailable=()=>({status:'UNAVAILABLE'});
const box={lastDraftContext:{season,seasonRows:[row]},els:{rosterList:list},esc:String,
  SEASON_ACTUAL_MAX_AGE_MS:300000,SEASON_ACTUAL_CACHE:'actual',SEASON_WR_MATCHUP_CACHE:'wr',
  store:{get:key=>key==='actual'?actual:key==='games'?snapshot:null},
  PittiGameContextV1:{CACHE_KEY:'games',validateSnapshot:(s,c)=>({ok:s?.week===c.week&&s?.season===c.season}),
    contextForTeam:s=>s.games[0]},
  seasonLiveAuthority:()=>true,seasonEvidenceCache:()=>records,seasonDecisionModels:null,
  seasonMatchupSignal:unavailable,seasonWeatherSignal:unavailable,seasonRoleSignal:unavailable,seasonEnvironmentSignal:unavailable};
vm.runInNewContext(['seasonEvidenceContext','seasonDstTeam','seasonEvidenceValue','seasonDecisionCached',
  'seasonActualPoints','seasonDisplayContext','seasonRosterDisplayModel','seasonRosterCardHtml',
  'syncAvailabilityNotes'].map(source).join('\n'),box);
function refresh(){
  card.outerHTML=null;
  box.syncAvailabilityNotes();
  assert.match(card.outerHTML,/pos-chip qb">QB/);
  return card.outerHTML;
}
for(const state of ['LIVE','FINAL']){
  game.gameState=state;
  const html=refresh();
  for(const label of [state,'11.2','30.7','QB3','LV vs TEN','W16','DOME'])assert.ok(html.includes(label),label);
}
season.current_nfl_week=17;
const stale=/TEN|DOME|LIVE|FINAL|LOCKED|11\.2|30\.7|QB3|W16|aktuelle Punkte/;
for(snapshot of [null,old,{...old,week:17,season:2025}]){
  const html=refresh();
  assert.doesNotMatch(html,stale);
  assert.match(html,/Anstoß unbekannt/);
}
snapshot={season:2026,week:17,games:[{...game,home:false,opponent:'ARI',locked:false,roof:'OPEN',
  gameState:'PREGAME',kickoffAt:new Date(now+3600000).toISOString(),flexScheduled:true}]};
const html=refresh();
assert.doesNotMatch(html,stale);
assert.match(html,/LV @ ARI.*W17.*geplant/);
for(const r of records)r.week=17;
assert.match(refresh(),/30\.7.*QB3.*Projektion W17/);
assert.match(app,/lastDraftContext\.season\.current_nfl_week=week;[^]*?priorWeek!==week\)\{[^{}]*syncAvailabilityNotes\(\);[^{}]*queueSeasonRerender\(false,'weekly'\);\s*\}\s*const gamePromise=refreshSeasonGameContext[^;]*;[^;]*gamePromise\.then\(syncAvailabilityNotes\)/);
console.log('PASS roster card week transition');
