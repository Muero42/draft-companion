import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

import {RUNTIME_FILES} from './runtime-files.mjs';
const src=fs.readFileSync('tools/season-planning258-regression.mjs','utf8');
const fixture=new Function('fs',src.slice(src.indexOf('const src='),src.indexOf('const box='))+';return {players,league,rosters,bracket}');
const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({executablePath:process.env.PITTI_CHROME,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});

try{
 for(const [mode,week,nextSF,nextNO,action] of [
   ['missing',16,null,null,'HOLD'],['partial',16,10,null,'HOLD'],
   ['loss',16,10,6,'HOLD'],['gain',16,9,8,'ADD'],['regular',4,null,null,'ADD']
 ]){
  const {players,league,rosters}=fixture(fs);
  league.settings.leg=week;
  Object.assign(players.d,{team:'SF',full_name:'Fixture SF'});
  Object.assign(players.fd,{team:'NO',full_name:'Fixture NO'});
  const now=Date.now();
  const records=[['d',week,4.97],['fd',week,7.09],['d',week+1,nextSF],['fd',week+1,nextNO]]
    .filter(([, ,value])=>value!==null).map(([playerId,week,value])=>({
      playerId,week,value,season:2026,metric:'projected_points',status:'VERIFIED',scoring:'HALF_PPR',confidence:.9,
      sourceId:'verified-fixture',sourceUrl:'https://example.test/fixture',publishedAt:now-1000,verifiedAt:now-500,
      expiresAt:now+60000,gameId:String(week*100+(playerId==='d'?2:6))
    }));
  const games=records.map(r=>({...r,opponent:'OPP',kickoffAt:new Date(now+86400000*(1+r.week-week)).toISOString()}));
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const origin='http://127.0.0.1:39125';
  await page.addInitScript(({games,records})=>{
    Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});
    localStorage.setItem('v118_seasonLeagueId','fixture');
    localStorage.setItem('v118_seasonUserId','u0');
    localStorage.setItem('v190_seasonEvidence',JSON.stringify(records));
    localStorage.setItem('v190_gameContext',JSON.stringify(games));
  },{games,records});
  await page.route('**/*',r=>{
    const u=new URL(r.request().url()),path=u.pathname,f=path==='/'?'index.html':path.slice(1);
    if(r.request().method()!=='GET')return r.abort();
    if(u.origin===origin&&RUNTIME_FILES.includes(f))return r.fulfill({path:f,contentType:f.endsWith('js')?'text/javascript':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'application/octet-stream'});
    if(u.origin===origin&&path==='/api/season-players')return r.fulfill({json:{schema:'pitti.players.v1',fetchedAt:Date.now(),players}});
    if(u.origin===origin&&path==='/api/nfl-week-context'){
      // Keep the single-week refresh pending for synthetic multi-week store fixtures.
      if(mode!=='missing')return;
      const teams='BAL CLE NYJ NE KC SF MIA BUF SEA ATL GB TB NO CAR LAR DET PHI WAS DAL IND MIN CIN HOU LAC DEN LV ARI NYG PIT TEN CHI JAX'.split(' ');
      const events=Array.from({length:16},(_,i)=>({id:String(week*100+i),date:new Date(now+86400000).toISOString(),competitions:[{venue:{fullName:'Site '+i,id:String(i+1),indoor:false},competitors:['home','away'].map((homeAway,j)=>({homeAway,team:{abbreviation:teams[i*2+j]}}))}]}));
      return r.fulfill({json:{events,week,season:2026,sourceUrl:'https://site.api.espn.com/fixture'}});
    }
    if(u.hostname!=='api.sleeper.app')return r.abort();
    const json=path.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week}:path.endsWith('/rosters')?rosters:
      path.endsWith('/users')?rosters.map(r=>({user_id:r.owner_id,display_name:r.owner_id})):path.endsWith('/fixture')?league:[];
    return r.fulfill({json,headers:{'access-control-allow-origin':'*'}});
  });
  await page.goto(origin);
  await page.locator('[data-workspace-target="roster"]').click();
  await page.locator('#rosterList').filter({hasText:'Fixture SF'}).waitFor({timeout:10000});
  if(mode==='missing')await page.waitForFunction(()=>JSON.parse(localStorage.getItem('pitti.game-context.v1.current'))?.games?.length===16);
  await page.locator('#seasonComputeBtn').click();
  await page.locator('[data-workspace-target="waiver"]').click();
  const section=page.locator('#waiverList details').first();
  await section.waitFor({timeout:10000});
  const body=await section.innerText();
  console.log(mode,body.slice(0,500));
  assert(body.includes('WEEK '+week));
  assert(body.includes(action+' · Fixture NO'));
  assert(body.includes('Differenz 2.12'));
  if(nextNO===null){
    assert(body.includes('W'+(week+1)+' · Einsatzwert von Fixture SF im Vergleich nicht belegt'));
    assert.doesNotMatch(body,/Netto-Vorteil|Verlust bei Abgabe/);
  }else{
    assert(body.includes('W17 · Verlust bei Abgabe von Fixture SF: '+(nextSF-nextNO).toFixed(2)));
    assert(body.includes('Netto-Vorteil '+(2.12-(nextSF-nextNO)).toFixed(2)));
  }
  if(action==='HOLD')assert.doesNotMatch(body,/Erforderlicher DROP|ADD ·/);
  assert(await section.evaluate(e=>e.scrollWidth<=e.clientWidth&&e.getBoundingClientRect().right<=390));
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close()}
