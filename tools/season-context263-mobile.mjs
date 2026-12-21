import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import game from '../game-context-v1.js';
import {RUNTIME_FILES} from './runtime-files.mjs';
const src=fs.readFileSync('tools/season-planning258-regression.mjs','utf8');
const fixture=new Function('fs',src.slice(src.indexOf('const src='),src.indexOf('const box='))+';return {players,league,rosters,bracket}');
const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({executablePath:process.env.PITTI_CHROME,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});
try{
for(const mode of ['bye','absent','wrong','normal']){
 const {players,league,rosters,bracket}=fixture(fs);
 Object.assign(league.settings,{leg:15,playoff_week_start:mode==='normal'?16:15});
 players.d.team='CLE';players.k.team='MIA';
 for(const id of ['NYJ','SF']){players[id]={...players.d,team:id,full_name:'Fixture '+id};rosters[0].players.push(id)}
 const teams='BAL CLE NYJ NE KC SF MIA BUF SEA ATL GB TB NO CAR LAR DET PHI WAS DAL IND MIN CIN HOU LAC DEN LV ARI NYG PIT TEN CHI JAX'.split(' ');
 const payload=week=>{
 const order=week===16?teams:teams.slice(1).concat(teams[0]);
 const events=Array.from({length:16},(_,i)=>({id:String(week*100+i),date:new Date(Date.now()+(week===15?1:7)*86400000).toISOString(),competitions:[{venue:{fullName:'Site '+i,id:String(i+1),indoor:false},competitors:['home','away'].map((homeAway,j)=>({homeAway,team:{abbreviation:order[i*2+j]}}))}]}));
 return {events,week,season:2026,sourceUrl:'https://site.api.espn.com/fixture'};
 };
 const now=Date.now(),sample=game.buildSnapshot({...payload(16),verifiedAt:now});
 assert(game.validateSnapshot(sample,{week:16,season:2026},now).ok);
 const requests=[];
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'});
    page.setDefaultTimeout(10000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const origin='http://127.0.0.1:39125';
    await page.addInitScript(()=>{
      // Model the intercepted online responses even in a network-isolated browser.
      Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});
      localStorage.setItem('v118_seasonLeagueId','fixture');localStorage.setItem('v118_seasonUserId','u0');
    });
    await page.route('**/*',r=>{
      const u=new URL(r.request().url()),path=u.pathname,f=path==='/'?'index.html':path.slice(1);
      if(u.origin===origin&&RUNTIME_FILES.includes(f))return r.fulfill({path:f,contentType:f.endsWith('js')?'text/javascript':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'application/octet-stream'});
      if(u.origin===origin&&path==='/api/season-players')return r.fulfill({json:{schema:'pitti.players.v1',fetchedAt:Date.now(),players}});
      if(u.origin===origin&&path==='/api/nfl-week-context'){
        const week=Number(u.searchParams.get('week'));requests.push(week);
        if(week===16&&mode==='absent')return r.abort();
        return r.fulfill({json:payload(week===16&&mode==='wrong'?17:week)});
      }
      if(u.hostname!=='api.sleeper.app')return r.abort();
      const json=path.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week:15}:path.endsWith('/rosters')?rosters:path.endsWith('/users')?rosters.map(r=>({user_id:r.owner_id,display_name:r.owner_id})):path.includes('/transactions/')||path.endsWith('/picks')?[]:path.endsWith('/winners_bracket')?bracket:path.endsWith('/matchups/15')?[{roster_id:1,matchup_id:null,starters:rosters[0].starters.map(()=>"0")}]:league;
      return r.fulfill({json,headers:{'access-control-allow-origin':'*'}});
    });
    await page.goto(origin);
    const tab=name=>page.locator('[data-workspace-target="'+name+'"]').click();
    await tab('roster');

 await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.week===15,game.CACHE_KEY);
 const live=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),game.CACHE_KEY);
 assert.equal((await live()).games.length,16);
 await page.locator('#seasonComputeBtn').click();await tab('waiver');
 const list=page.locator('#waiverList');
 await list.locator('details').first().waitFor();
 const body=(await list.innerText()).split('Nur Entscheidungshilfe')[0];
 console.log(mode,requests);
 assert.equal((await live()).week,15);assert.deepEqual(errors,[]);
 if(mode==='normal')assert.deepEqual(requests,[15]);
 else{
 assert.match(await page.locator('#waiverStatus').innerText(),/Planung W16.*Vorschau ohne Freigabe/);
 assert.match(body,/Wochenprojektionen/);
 assert.equal(requests.filter(w=>w===16).length,1);
 if(mode==='bye'){
 for(const pair of ['d gegen BAL','NYJ gegen NE','SF gegen KC','k gegen BUF'])assert(body.includes('Fixture '+pair),pair);
 assert.equal(body.match(/Es fehlt: verifizierte D\/ST-Projektion/g)?.length,3);
 assert.doesNotMatch(body,/FAAB|WATCH|STASH|CLEAR ADD|Netto-Vorteil/);
 assert.doesNotMatch(body,/Spiel- und Sperrzeiten/);
 }else{assert.match(body,/Spiel- und Sperrzeiten/);assert.doesNotMatch(body,/gegen (BAL|NE|KC|BUF)/)}
 }
 await page.close();
}
}finally{await browser.close()}
