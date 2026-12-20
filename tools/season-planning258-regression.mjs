import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {RUNTIME_FILES} from './runtime-files.mjs';
const app=fs.readFileSync('app.js','utf8');
const fixture=fs.readFileSync('tools/season-dst-production-regression.mjs','utf8');
const {s,c,rows,roster,season,now,p,record,evidence,games,cache}=vm.runInNewContext(
  fixture.slice(fixture.indexOf('function source('),fixture.indexOf('let plan=s.seasonDstPlan'))+
  '\n;({s,c,rows,roster,season,now,p,record,evidence,games,cache})',{app,vm,assert,console});
season.league.roster_positions.push('BN');
roster.players.push('second');season.ownership.second={roster_id:1,reserve:false,taxi:false};
rows.push(p('second','DEF'));
for(const week of [4,5]){
  const r=record('second',week,week===4?10:6);
  evidence.push(r);games.push({...r,opponent:'XYZ',kickoffAt:new Date(now+1e5).toISOString()});
}
for(let i=0;i<2;i++){
  rows.reverse();
  const [first,next,missing]=s.seasonDstPlan(c,now).horizons;
  assert.equal(first.baseline.projection,10);
  assert.equal(first.decisions[0].capacity.drop.p.id,'old');
  assert.equal(next.baseline.projection,7);
  assert.equal(missing.baseline,null);
  assert.equal(missing.decisions[0].status,'MONITOR');
  assert.match(s.renderSeasonDstPlanner(c,now),/old.*7 Pkt.*second.*10 Pkt/);
}
rows.find(x=>x.p.id==='old').protected=true;
assert.equal(s.seasonDstPlan(c,now).horizons[0].decisions[0].capacity.legal,false);
console.log('PASS two owned defenses, reversal, missing week and protection');

const src=fs.readFileSync('tools/season-browser-review.mjs','utf8');
const {players,league,rosters}=new Function(src.slice(src.indexOf('const rows='),src.indexOf('const tradeSnapshot='))+';return {players,league,rosters}')();
league.sport='nfl';
Object.assign(league.settings,{playoff_week_start:14,playoff_teams:6,playoff_round_type:0});
const bracket=[{m:1,r:1,t1:5,t2:4},{m:2,r:1,t1:8,t2:9},{m:3,r:2,t1:1,t2:null},{m:4,r:2,t1:2,t2:null},{m:6,r:3,t1:null,t2:null,p:1,t1_from:{w:3},t2_from:{w:4}}];
const box={console,seasonLiveAuthority:()=>true,lastDraftContext:null};
vm.runInNewContext(app.slice(app.indexOf('function seasonOpeningKey'),app.indexOf('async function fetchSeasonLeagueState'))+
  app.match(/function seasonEvidenceContext.*$/m)[0]+app.match(/function seasonCompareFutureWeeks[^]*?\n}/)[0]+
  app.slice(app.indexOf('let seasonDirectCompareSelection='),app.indexOf('function seasonDirectCompareHtml')),box);
const state={league,league_id:'fixture',roster_id:1,user_id:'u0',league_rosters:rosters,my_roster:rosters[0],current_nfl_week:13};
league.settings.leg=14;
assert.equal(box.seasonPlanning(state).week,13);
state.current_nfl_week=14;
state.openingRound={key:box.seasonOpeningKey(state),result:'ACTIVE'};
assert.equal(box.seasonPlanning(state).preview,false);
state.openingRound.result='BYE';
assert.equal(box.seasonPlanning(state).week,14);
assert.equal(box.seasonPlanning(state).preview,true);
state.openingRound.nextWeek=15;
assert.equal(box.seasonPlanning(state).week,15);
state.openingRound.key='other';
assert.equal(box.seasonPlanning(state).week,14);
assert.equal(box.seasonPlanning(state).preview,true);
console.log('PASS regular, active, unknown, seeded, foreign identity');
// Exercise the real market context boundary with isolated, exact-week snapshots.
const schedule={season:2026,week:15},snap={...schedule,records:[{week:15,status:'VERIFIED',metric:'projected_points'}]};
const validateSnapshot=(snapshot,context)=>({ok:snapshot?.season===context.season&&snapshot.week===context.week&&context.scoring==='HALF_PPR'});
Object.assign(box,{PittiWeeklyEvidenceV2:{validateSnapshot,CACHE_KEY:'weekly'},PittiGameContextV1:{validateSnapshot,CACHE_KEY:'game'},
  store:{get:k=>k==='weekly'?snap:schedule}});
vm.runInNewContext(app.match(/function seasonMarketPlan[^]*?\n}/)[0],box);
state.ok=true;state.openingRound.key=box.seasonOpeningKey(state);
const plan=()=>box.seasonMarketPlan({season:state});
assert.equal(plan().week,15);
vm.runInNewContext(app.match(/function\* seasonPlannedWork[^]*?\n}/)[0],box);
box.seasonUnitEvidence={};
const scope=box.seasonPlannedWork((function*(){yield box.seasonEvidenceContext(state).week;return box.seasonEvidenceContext(state).week;})(),state,15);
assert.equal(scope.next().value,15);
assert.equal(box.seasonEvidenceContext(state).week,14);
assert.equal(scope.next().value,15);
assert.equal(box.seasonEvidenceContext(state).week,14);
assert.equal(state.current_nfl_week,14);
assert.equal(plan().missing.length,0);
snap.week=14;assert.match(plan().missing.join(),/Wochenprojektionen/);
snap.week=15;snap.records[0].week=14;assert.equal(plan().missing.length,1);
snap.records=[];schedule.week=14;assert.equal(plan().missing.length,2);
console.log('PASS target week, wrong snapshot, wrong row, missing projections and schedule');
if(process.argv.includes('--mobile')){
  const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
  const browser=await chromium.launch({executablePath:process.env.PITTI_CHROME,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'});
    page.setDefaultTimeout(10000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const origin='http://127.0.0.1:39125';
    players.d2={...players.d,team:'MIA',full_name:'Second Defense'};rosters[0].players.push('d2');
    await page.addInitScript(()=>{
      localStorage.setItem('v118_seasonLeagueId','fixture');localStorage.setItem('v118_seasonUserId','u0');
      localStorage.setItem('pitti.weekly-evidence.v2.current',JSON.stringify({week:14,season:2026,records:[]}));
    });
    await page.route('**/*',r=>{
      const u=new URL(r.request().url()),path=u.pathname,f=path==='/'?'index.html':path.slice(1);
      if(u.origin===origin&&RUNTIME_FILES.includes(f))return r.fulfill({path:f,contentType:f.endsWith('js')?'text/javascript':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'application/octet-stream'});
      if(u.origin===origin&&path==='/api/season-players')return r.fulfill({json:{schema:'pitti.players.v1',fetchedAt:Date.now(),players}});
      if(u.hostname!=='api.sleeper.app')return r.abort();
      const json=path.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week:14}:path.endsWith('/rosters')?rosters:path.endsWith('/users')?rosters.map(r=>({user_id:r.owner_id,display_name:r.owner_id})):path.includes('/transactions/')||path.endsWith('/picks')?[]:path.endsWith('/winners_bracket')?bracket:path.endsWith('/matchups/14')?[{roster_id:1,matchup_id:null,starters:[]}]:league;
      return r.fulfill({json,headers:{'access-control-allow-origin':'*'}});
    });
    await page.goto(origin);
    const tab=name=>page.locator('[data-workspace-target="'+name+'"]').click();
    await tab('roster');
    const select=page.locator('[data-compare-week]');
    await page.locator('#tradeStatus').filter({hasText:'Planung W15'}).waitFor({state:'attached'});
    await page.locator('[data-season-direct-compare] summary').click();
    assert.equal(await select.inputValue(),'15');
    await select.selectOption('16');
    assert.equal(await page.locator('#tradeList').innerText(),'');
    await page.locator('#seasonComputeBtn').click();
    for(const name of ['trade','waiver']){
      await tab(name);
      await page.locator('#'+name+'Status').filter({hasText:'Planung W16'}).waitFor();
      const text=await page.locator('#'+name+'List').innerText();
      assert.match(text,/W16 fehlen.*Wochenprojektionen/);
      assert.doesNotMatch(text,/WATCH|CLEAR ADD|FAAB|Netto-Vorteil/);
      if(name==='waiver')assert.match(text,/Fixture d.*Second Defense/s);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS Chromium 390px, W14 bye, W15 default, W16 manual, no wrong-week cards');
  }finally{await browser.close();}
}
