import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const src=fs.readFileSync('tools/season-drop-value-gate-regression.mjs','utf8');
const week=16,points=22;
for(const [max_subs,locked] of [[3,false],[0,false],[3,true]]){
  const {b,cache,season,mine,fa,setup,score}=new Function('fs','vm','assert',src.slice(src.indexOf('const src='),src.indexOf('let checks='))+';return {b,cache,season,mine,fa,setup,score}')(fs,vm,assert);
  b.waiverOpponentMarket=()=>Array.from({length:9},()=>({evaluation_status:'VERIFIED',faab_remaining:50,bid_high_pct:1,bid_low_pct:0,manager_name:'fixture',need_label:'fixture'}));
  season.faab_budget=100;season.roster_id=1;season.league_rosters[0].faab_remaining=50;
  season.current_nfl_week=season.transaction_round=week;
  season.league_id=season.league.league_id='fixture';
  season.league.settings={max_subs,bench_lock:0,sub_start_time_eligibility:0,sub_lock_if_starter_active:0,waiver_type:2,waiver_clear_days:2,daily_waivers:0};
  season.league.roster_positions=['QB','RB','WR','TE','FLEX','BN','BN'];
  const drop=mine[2];drop.p.name='Early reserve';drop.p.team='EARLY';drop.p.pos='RB';fa.p.pos='RB';fa.p.name='Later reserve';
  for(const x of [fa,drop])b.lastDraftContext.players[x.p.id].position='RB';
  season.my_roster.starters=['qb','rb','wr2','te','rb2'];
  if(locked)season.my_roster.starters[4]=drop.p.id;
  b.PittiGameContextV1.contextForTeam=(_,team)=>({status:'VERIFIED',locked:locked&&team==='EARLY',kickoffAt:new Date(Date.now()+(team==='EARLY'?(locked?-1:1):5)*3600000).toISOString()});
  setup([1,10]);cache.set('v190_seasonEvidence',cache.get('v190_seasonEvidence').map(r=>({...r,week,value:r.metric==='projected_points'?(r.playerId===fa.p.id?points:r.playerId==='rb'?18:r.playerId===drop.p.id?4:r.value):r.value})));
  const x=score();b.lastPostDraftPairs=[x];b.lastPostDraftPairs.diagnosticBinding=b.seasonWaiverDiagnosticBinding();b.lastPostDraftPairs.advisoryContext=b.lastDraftContext;
  b.renderWaiverWorkspace(true);const html=b.els.waiverList.innerHTML.replace(/<[^>]+>/g,' ');
  if(locked){
    assert.equal(x.structural.diagnostic.reason,'CURRENT_WEEK_LOCKED');
    assert.equal(x.action,'HOLD');
    assert.doesNotMatch(html,/CLEAR ADD:|ACTIONABLE|AutoSub/);
    continue;
  }
  assert.equal(x.action,'CLEAR ADD');
  assert.equal(x.structural.lineupGain,10);
  assert.match(html,/CLEAR ADD: ADD Later reserve \/ DROP Early reserve/);
  assert.match(html,/THIS WEEK \+10\.0 Pkt/);
  if(max_subs===0){
    assert.doesNotMatch(html,/AutoSub/);
    assert.match(html,/P1 .*ACTIONABLE/);
    // Removing the evidence must not leave the disabled state behind.
    delete season.league.settings.max_subs;
    b.renderWaiverWorkspace(true);
    assert.match(b.els.waiverList.innerHTML,/AutoSub-Konfiguration unbekannt/);
  }else{
    assert.match(html,/AutoSub-Zuordnung nicht aus Sleeper-Daten prüfbar.*vor Drop in Sleeper prüfen/);
    assert.doesNotMatch(html,/ACTIONABLE/);
  }
}
console.log('PASS Waiver AutoSub: unknown binding, verified disabled and config loss, locked starter');
