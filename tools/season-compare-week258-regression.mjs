
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import game from '../game-context-v1.js';
import weekly from '../weekly-evidence-v2.js';
import {RUNTIME_FILES} from './runtime-files.mjs';

const src=fs.readFileSync('tools/season-browser-review.mjs','utf8');
const {players,league,rosters}=new Function(src.slice(src.indexOf('const rows='),src.indexOf('const tradeSnapshot='))+';return {players,league,rosters}')();
const pair=[['12527','Ashton Jeanty','LV',15.12],['9753','Zach Charbonnet','SEA',11.21]];
for(const [i,[id,full_name,team]] of pair.entries()){
  players[id]={...players.r,player_id:id,full_name,team};
  for(const key of ['players','starters'])rosters[0][key]=rosters[0][key].map(p=>p===['r','r2'][i]?id:p);
}
const week=15;
function fixture(week){
  const now=Date.UTC(2026,11,26+(week-16)*7,12),date=new Date(now+7200000).toISOString();
  const events=Array.from({length:13},(_,i)=>({id:String(i+1),date,competitions:[{
    venue:{fullName:'Site '+i,id:String(i+1),indoor:false},
    competitors:[{homeAway:'home',team:{abbreviation:['LV','SEA','BUF'][i]||'H'+i}},{homeAway:'away',team:{abbreviation:['DEN','MIN'][i]||'A'+i}}]
  }]}));
  const snapshot=game.buildSnapshot({events,season:2026,week,verifiedAt:now,sourceUrl:'https://site.api.espn.com/fixture'});
  const context={season:2026,week,scoring:'HALF_PPR'};
  assert(game.validateSnapshot(snapshot,context,now).ok);
  const sleeper={...context,schema:weekly.SCHEMA,playerId:'12527',metric:'projected_points',value:11.8,position:'RB',unit:'HALF_PPR_POINTS',
    status:'VERIFIED',confidence:.95,sourceId:'sleeper_rotowire',sourceUrl:'https://api.sleeper.app/projections/nfl/2026/'+week+'?season_type=regular',
    sourceTimePrecision:'RETRIEVAL',verifiedAt:now,expiresAt:now+60000,provenance:{provider:'Sleeper / Rotowire',providerScope:'WEEKLY',field:'stats.pts_half_ppr',category:'proj',seasonType:'regular',company:'rotowire',providerUpdatedAt:now-60000}};
  return {now,snapshot,records:[sleeper]};
}
if(process.argv.includes('--mobile')){
  const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
  const browser=await chromium.launch({executablePath:process.env.PITTI_CHROME,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});
  try{for(const mode of ['empty','wrong','transport','invalid','wrongRow','missing','http']){
    let fp=0,pub=0;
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
      if(p==='/api/fantasypros'&&u.searchParams.get('path')==='/nfl/2026/projections?week=16&position=RB'){
        fp++;
        if(mode==='transport')return r.abort();
        if(mode==='http')return r.fulfill({status:503,json:{}});
        if(mode==='invalid')return r.fulfill({body:'{'});
        return r.fulfill({json:{season:2026,week:mode==='wrong'?15:16,positions:'RB',players:[]}});
      }
      if(p==='/api/weekly-public-evidence'&&u.searchParams.get('week')==='16'){
        pub++;
        const rows=pair.map(([player_id,,team,value])=>({player_id,team,player:{position:'RB'},stats:{pts_half_ppr:value},category:'proj',sport:'nfl',season:2026,week:16,season_type:'regular',company:'rotowire',updated_at:now-1000}));
        if(mode==='wrongRow')rows[0].week=15;
        if(mode==='missing')rows.pop();
        return r.fulfill({json:{season:2026,week:16,sleeperProjectionPayload:{season:2026,week:16,verifiedAt:now,sourceUrl:'https://api.sleeper.app/projections/nfl/2026/16?season_type=regular',rows}}});
      }
      if(u.hostname!=='api.sleeper.app')return r.abort();
      const json=p.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week}:p.endsWith('/rosters')?rosters:p.endsWith('/users')?rosters.map(r=>({user_id:r.owner_id,display_name:r.owner_id})):p.includes('/transactions/')||p.endsWith('/picks')?[]:p.includes('/draft/')?{draft_id:'1366053132970233856',league_id:'fixture',slot_to_roster_id:{9:1},settings:{teams:10,rounds:15}}:p.includes('/matchups/')?rosters:{...league,settings:{...league.settings,leg:week}};
      return r.fulfill({json,headers:{'access-control-allow-origin':'*'}});
    });
    await page.goto(origin);
    await page.locator('[data-workspace-target="roster"]').click();
    await page.locator('#apiKey').evaluate(el=>el.value='synthetic-only');
    await page.locator('[data-season-direct-compare] summary').click();
    for(const [key,value] of [['a','12527'],['b','9753'],['week','16']])await page.selectOption('[data-compare-'+key+']',value);
    const output=page.locator('[data-compare-output]'),card=page.locator('.roster-decision-card[aria-label="Ashton Jeanty"]:visible').first();
    await page.locator('[data-compare-load]').click();
    await page.locator('[data-compare-load]:enabled').waitFor();
    assert.equal(fp,1);assert.equal(pub,0);
    const before=await output.innerText();
    assert.match(before,/Woche 16: noch keine belastbare Tendenz/);
    assert.match(before,/Kader und Aufstellung bleiben bei W15/);
    assert.match(before,{wrong:/andere Woche/,transport:/Abruf fehlgeschlagen/,http:/HTTP 503/,invalid:/nicht ausreichend/}[mode]||/keine Spieler/);
    assert.match(await card.innerText(),/11\.8[\s\S]*LV vs DEN[\s\S]*Projektion W15 .*Sleeper/);
    if(['empty','wrongRow','missing'].includes(mode)){
      await output.locator('[data-compare-preview]').click();
      await output.locator('[data-compare-load]:enabled').waitFor();
      const text=await output.innerText();
      assert.equal(pub,1);assert.equal(fp,1);
      assert.match(text,/noch keine belastbare Tendenz/);
      assert.doesNotMatch(text,/vorn|LEAN|Vorsprung|Delta/);
      if(mode==='empty'){
        assert.match(text,/W16 .*Sleeper.*vorl.*Half-PPR/);
        assert(text.includes('Ashton Jeanty: 15,12 Punkte')&&text.includes('Zach Charbonnet: 11,21 Punkte'));
        assert(await output.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=390));
        console.log(text);
      }else assert.doesNotMatch(text,/15,12|11,21/);
      await output.locator('[data-compare-load]').click();
      assert.equal(pub,1);assert.equal(fp,1);
      assert.match(await card.innerText(),/Projektion W15/);
    }
    console.log('PASS',mode);
    await page.close();
  }}finally{await browser.close()}
}
// Check the same provider selection and cache boundary in the offline suite.
{
  const {default:vm}=await import('node:vm');
  const app=fs.readFileSync('app.js','utf8');
  const {now}=fixture(15);
  const season={league_id:'fixture',league,current_nfl_week:15,my_roster:rosters[0]};
  const c={season,players},context={week:15,season:2026,scoring:'HALF_PPR'};
  const rows=pair.map(([id,name,team])=>({p:{id,name,team,pos:'RB'},seasonStatus:'ACTIVE'}));
  const calls=[];
  const data={season:2026,week:16,sleeperProjectionPayload:{season:2026,week:16,verifiedAt:now,sourceUrl:'https://api.sleeper.app/projections/nfl/2026/16?season_type=regular',
    rows:pair.map(([player_id,,team,value])=>({player_id,team,player:{position:'RB'},stats:{pts_half_ppr:value},category:'proj',sport:'nfl',season:2026,week:16,season_type:'regular',company:'rotowire',updated_at:now-1000}))}};
  const box=vm.createContext({Date:class extends Date{static now(){return now}},lastDraftContext:c,seasonLiveAuthority:()=>true,
    seasonEvidenceContext:()=>context,seasonDstTeam:t=>t,PittiWeeklyEvidenceV2:weekly,
    fpProxyRequest:async url=>{calls.push(url);return {ok:true,data:{season:2026,week:16,positions:'RB',players:[]}}},
    jf:async url=>{calls.push(url);return data}});
  vm.runInContext(app.slice(app.indexOf('const seasonCompareFutureCache='),app.indexOf('function seasonDirectCompare(')),box);
  const load=preview=>box.seasonCompareFutureLoad(c,...rows,16,preview);
  const model=time=>box.seasonCompareFutureModel({season,context,now:time},...rows,16);
  await load(true);assert.equal(calls.length,0);
  await load(false);assert.equal(model(now).canPreview,true);assert.equal(calls.length,1);
  await load(true);await load(true);await load(false);
  assert.deepEqual(calls,['/nfl/2026/projections?week=16&position=RB','/api/weekly-public-evidence?season=2026&week=16']);
  assert.match(model(now).reasons.join(' '),/15,12.*11,21/);
  assert.doesNotMatch(model(now+600001).reasons.join(' '),/15,12|11,21/);
  assert.equal(model(now).watch,null);
  console.log('PASS explicit provisional request, pair, cooldown and expiry');
}
