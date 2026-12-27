import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

import {RUNTIME_FILES} from './runtime-files.mjs';
const src=fs.readFileSync('tools/season-planning258-regression.mjs','utf8');
const fixture=new Function('fs',src.slice(src.indexOf('const src='),src.indexOf('const box='))+';return {players,league,rosters,bracket}');
const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({executablePath:process.env.PITTI_CHROME,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});

try{
 for(const mode of ['long','tie','none','unknown','incompatible']){
  const week=16;
  const teams='BAL CLE NYJ NE KC SF MIA BUF SEA ATL GB TB NO CAR LAR DET PHI WAS DAL IND MIN CIN HOU LAC DEN LV ARI NYG PIT TEN CHI JAX'.split(' ');
  const values=mode==='none'?[]:mode==='tie'?[8,10,9,8,7]:[6,10,5,9,8,7,4,3,2,1];
  const {players,league,rosters}=fixture(fs);
  league.settings.leg=week;
  Object.assign(players.d,{team:'SF',full_name:'Fixture SF'});
  Object.assign(players.fd,{team:'NO',full_name:'Fixture NO'});
  const now=Date.now();
  values.forEach((value,i)=>players['alt'+i]={...players.k,full_name:'Alt '+i,team:teams[i*2]});
  const records=[['d',week,4.97],['fd',week,7.09],['k',week,mode==='unknown'?null:8.36],...values.map((v,i)=>['alt'+i,week,v])]
    .filter(([, ,value])=>value!==null).map(([playerId,week,value])=>({
      playerId,week,value,season:2026,metric:'projected_points',status:'VERIFIED',scoring:'HALF_PPR',confidence:.9,
      sourceId:mode==='incompatible'&&playerId.startsWith('alt')?'other':'verified-fixture',sourceUrl:'https://example.test/fixture',publishedAt:now-1000,verifiedAt:now-500,
      expiresAt:now+60000,gameId:String(week*100+(playerId==='d'?2:playerId==='fd'?6:playerId==='k'?3:Number(playerId.slice(3))))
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
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('pitti.game-context.v1.current'))?.games?.length===16);
  await page.locator('#seasonComputeBtn').click();
  await page.locator('[data-workspace-target="waiver"]').click();
  const panel=page.locator('#waiverList .notice').filter({hasText:'Kicker W16'});
  await panel.waitFor({timeout:5000});
  const body=await panel.innerText();
  console.log(mode,body,await panel.evaluate(e=>e.offsetHeight));
  const dst=page.locator('#waiverList details').filter({hasText:'WEEK 16'}).first();
  const baseline=await dst.innerText();
  assert.match(baseline,/HOLD .*Fixture NO/);
  assert.match(baseline,/Einsatzwert von Fixture SF im Vergleich nicht belegt/);
  assert.match(await page.locator('#waiverList .notice').filter({hasText:'Kicker W17'}).innerText(),/Wochenprojektion fehlt/);
  if(mode==='unknown'||mode==='none'||mode==='incompatible'){
    assert.match(body,mode==='unknown'?/Wochenprojektion fehlt/:mode==='none'?/Kein freier/:/Vergleichbare Wochenprojektion/);
    assert.doesNotMatch(body,/Frei |Alt /);
    assert.equal(await panel.locator('details').count(),0);
  }else{
    assert.match(body,/Fixture k .*8.36 Pkt/);
    const summary=panel.locator('summary');
    assert.equal(await summary.count(),1);
    assert.match(await summary.innerText(),new RegExp((values.length-3)+' weitere'));
    assert.equal((await summary.innerText()).includes('punktgleich'),mode==='tie');
    const ids=text=>Array.from(text.matchAll(/Alt (\d+)/g),m=>Number(m[1]));
    assert.deepEqual(ids(body),mode==='tie'?[1,2,0]:[1,3,4]);
    await summary.click();
    const all=await panel.innerText();
    assert.deepEqual(ids(all),mode==='tie'?[1,2,0,3,4]:[1,3,4,5,0,2,6,7,8,9]);
    for(const i of ids(all))assert(all.includes('Alt '+i+' · '+values[i]+' Pkt'));
    assert.equal(all.match(/Wetter noch nicht bestätigt/g)?.length,values.length+1);
    assert(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth&&e.getBoundingClientRect().right<=390));
    await summary.click();
    assert.equal(await panel.innerText(),body);
    assert.equal(await dst.innerText(),baseline);
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close()}
