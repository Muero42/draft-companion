import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import game from '../game-context-v1.js';
import weekly from '../weekly-evidence-v2.js';
import {RUNTIME_FILES} from './runtime-files.mjs';

const src=fs.readFileSync('tools/season-browser-review.mjs','utf8');
const {players,league,rosters}=new Function(src.slice(src.indexOf('const rows='),src.indexOf('const tradeSnapshot='))+';return {players,league,rosters}')();
function fixture(week){
  const now=Date.UTC(2026,11,26+(week-16)*7,12),date=new Date(now+7200000).toISOString();
  const events=Array.from({length:13},(_,i)=>({id:String(i+1),date,competitions:[{
    venue:{fullName:'Site '+i,id:String(i+1),indoor:false},
    competitors:[{homeAway:'home',team:{abbreviation:i?'H'+i:'BUF'}},{homeAway:'away',team:{abbreviation:'A'+i}}]
  }]}));
  const snapshot=game.buildSnapshot({events,season:2026,week,verifiedAt:now,sourceUrl:'https://site.api.espn.com/fixture'});
  const context={season:2026,week,scoring:'HALF_PPR'};
  assert(game.validateSnapshot(snapshot,context,now).ok);
  const sleeper={...context,schema:weekly.SCHEMA,playerId:'w1',metric:'projected_points',value:13.6,position:'WR',unit:'HALF_PPR_POINTS',
    status:'VERIFIED',confidence:.95,sourceId:'sleeper_rotowire',sourceUrl:'https://api.sleeper.app/projections/nfl/2026/'+week+'?season_type=regular',
    sourceTimePrecision:'RETRIEVAL',verifiedAt:now,expiresAt:now+60000,provenance:{provider:'Sleeper / Rotowire',providerScope:'WEEKLY',field:'stats.pts_half_ppr',category:'proj',seasonType:'regular',company:'rotowire',providerUpdatedAt:now-60000}};
  const fp={...sleeper,playerId:'w2',value:12.4,sourceId:'fantasypros',sourceUrl:'https://api.fantasypros.com/public/v2/json/nfl/2026/projections?week='+week+'&position=WR',
    sourceTimePrecision:'TIMESTAMP',sourcePublishedAt:new Date(now-30000).toISOString(),provenance:{provider:'FantasyPros',field:'stats.points_half',providerScope:'WEEKLY'}};
  assert(weekly.weeklyRecordChronology(sleeper,context,now)&&weekly.weeklyRecordChronology(fp,context,now));
  const records=[sleeper,fp,{...fp,playerId:'w3',sourceId:'fixture',sourceUrl:'https://fixture.invalid/data',provenance:{}},
    {...fp,playerId:'r',position:'RB',week:week-1},{...fp,playerId:'t',position:'TE',sourceId:''}];
  return {now,snapshot,records};
}
const app=fs.readFileSync('app.js','utf8');
let fixtureNow;
const render=vm.runInNewContext('('+app.slice(app.indexOf('function seasonRosterCardHtml('),app.indexOf('function seasonRosterDecisionHealth(')).trim()+')',
  {esc:String,PittiWeeklyEvidenceV2:weekly,Date:{now:()=>fixtureNow}});
for(const week of [16,17]){
  const {now,records}=fixture(week);fixtureNow=now;
  const html=(p,score=p.value.toFixed(1))=>render({name:'Test',team:'BUF',badges:[],signals:[],score,projection:p.value,provenance:{projection:p}},'WR','WR');
  assert.match(html(records[0]),new RegExp('Projektion W'+week+' .*Sleeper/Rotowire'));
  assert.match(html(records[1]),new RegExp('Projektion W'+week+' .*FantasyPros'));
  for(const p of [records[2],{...records[0],provenance:{}},{...records[1],sourceId:''}]){
    assert.match(html(p),/Quelle offen/);
    assert.doesNotMatch(html(p),/Sleeper|FantasyPros|Experten/);
  }
  assert.doesNotMatch(html(records[0],'-'),/Projektion W/);
}
if(process.argv.includes('--mobile')){
  const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
  const browser=await chromium.launch({executablePath:process.env.PITTI_CHROME,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});
  try{for(const week of [16,17]){
    const {now,snapshot,records}=fixture(week);
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'});
    page.setDefaultTimeout(6000);
    await page.clock.setFixedTime(new Date(now));
    await page.addInitScript(({key,snapshot,records})=>{
      localStorage.setItem('v118_seasonLeagueId','fixture');localStorage.setItem('v118_seasonUserId','u0');
      localStorage.setItem(key,JSON.stringify(snapshot));localStorage.setItem('v190_seasonEvidence',JSON.stringify(records));
    },{key:game.CACHE_KEY,snapshot,records});
    const origin='http://127.0.0.1:39125';
    await page.route('**/*',r=>{
      const u=new URL(r.request().url()),p=u.pathname,f=p==='/'?'index.html':p.slice(1);
      if(u.origin===origin&&RUNTIME_FILES.includes(f))return r.fulfill({path:f,contentType:f.endsWith('js')?'text/javascript':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'application/octet-stream'});
      if(u.origin===origin&&p==='/api/season-players')return r.fulfill({json:{schema:'pitti.players.v1',fetchedAt:now,players}});
      if(u.hostname!=='api.sleeper.app')return r.abort();
      const json=p.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week}:p.endsWith('/rosters')?rosters:p.endsWith('/users')?rosters.map(r=>({user_id:r.owner_id,display_name:r.owner_id})):p.includes('/transactions/')||p.endsWith('/picks')?[]:p.includes('/draft/')?{draft_id:'1366053132970233856',league_id:'fixture',slot_to_roster_id:{9:1},settings:{teams:10,rounds:15}}:p.includes('/matchups/')?rosters:{...league,settings:{...league.settings,leg:week}};
      return r.fulfill({json,headers:{'access-control-allow-origin':'*'}});
    });
    await page.goto(origin);
    await page.locator('[data-workspace-target="roster"]').click();
    for(const id of ['w1','w2','w3','r','t']){
      const row=page.locator('.roster-decision-card[aria-label="Fixture '+id+'"]:visible').first();
      await row.scrollIntoViewIfNeeded();
      const note=row.locator('.roster-projection-source');
      const source={w1:'Sleeper/Rotowire (vorl\u00e4ufig)',w2:'FantasyPros',w3:'Quelle offen'}[id];
      assert.equal(await note.count(),source?1:0);
      assert.equal(await row.locator('.roster-points').innerText(),source?(id==='w1'?'13.6':'12.4'):'\u2014');
      if(source){
        assert.equal(await note.innerText(),'Projektion W'+week+' \u00b7 '+source);
        assert(await note.isVisible()&&await note.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=390));
      }
      console.log(week,id,source||'no verified points');
    }
    await page.close();
  }}finally{await browser.close()}
}else for(const week of [16,17])fixture(week);
