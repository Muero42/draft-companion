// Kader mobile regression. No external requests, isolated weekly evidence.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {RUNTIME_FILES} from './runtime-files.mjs';

const src=fs.readFileSync('tools/season-planning258-regression.mjs','utf8');
const fixture=new Function('fs',src.slice(src.indexOf('const src='),src.indexOf('const box='))+';return {players,league,rosters,bracket}');
const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({executablePath:process.env.PITTI_CHROME,args:[
  '--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});
const origin='http://127.0.0.1:39125',week=14;
const url='https://api.sleeper.app/v1/league/fixture/matchups/'+week;
try{
  for(const mode of ['regular','active','bye','disabled','unknown']){
    const {players,league,rosters,bracket}=fixture(fs);
    league.settings.leg=week;
    if(mode!=='unknown')league.settings.max_subs=mode==='disabled'?0:3;
    if(!['active','bye'].includes(mode))league.settings.playoff_week_start=week+1;
    const rows=rosters.map((r,i)=>({...r,matchup_id:1+Math.floor(i/2),players_points:{}}));
    if(mode==='bye')Object.assign(rows[0],{matchup_id:null,starters:rows[0].starters.map(()=>'0')});
    if(mode==='active'){bracket[0].t1=1;bracket[2].t1=5;}
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'});
    const errors=[],now=Date.now();
    await page.clock.setFixedTime(new Date(now));
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(({mode,week})=>{
      Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});
      localStorage.setItem('v118_seasonLeagueId','fixture');
      localStorage.setItem('v118_seasonUserId','u0');
    },{mode,week});
    await page.route('**/*',r=>{
      const u=new URL(r.request().url()),p=u.pathname,f=p==='/'?'index.html':p.slice(1);
      if(r.request().method()!=='GET'){errors.push('unexpected write');return r.abort()}
      if(u.origin===origin&&RUNTIME_FILES.includes(f))return r.fulfill({path:f,contentType:f.endsWith('js')?'text/javascript':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'application/octet-stream'});
      if(u.origin===origin&&p==='/api/season-players')return r.fulfill({json:{schema:'pitti.players.v1',fetchedAt:now,players}});
      if(u.origin===origin&&p==='/api/nfl-week-context')return r.abort();
      if(u.hostname!=='api.sleeper.app')return r.abort();
      const json=p.endsWith('/winners_bracket')?bracket:u.origin+p===url?rows:p.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week}:
        p.endsWith('/rosters')?rosters:p.endsWith('/users')?rosters.map(x=>({user_id:x.owner_id,display_name:x.owner_id})):p.endsWith('/fixture')?league:[];
      return r.fulfill({json,headers:{'access-control-allow-origin':'*'}});
    });
    await page.goto(origin);
    await page.locator('[data-workspace-target="roster"]').click();
    const list=page.locator('#rosterList'),status=page.locator('#rosterBenchStatus');
    await list.locator('article').first().waitFor({timeout:6000});
    await page.waitForFunction(()=>document.querySelector('#rosterBenchList').briefingLineup!==undefined,null,{timeout:6000});
    const notices=list.locator('[data-roster-autosub]');
    const labels=await list.locator('.lineup-section-title,article').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')||n.textContent));
    const bye=mode==='bye';
    assert.equal(labels.indexOf('BENCH'),bye?1:10);
    assert(labels.indexOf('Fixture b')>labels.indexOf('BENCH'));
    assert.equal(labels.indexOf('Fixture q')<labels.indexOf('BENCH'),!bye);
    assert.equal((await list.innerText()).includes('Drop-Risiko'),bye);
    assert.equal((await list.innerText()).includes('Playoff-Freilos'),bye);
    const select=page.locator('[data-compare-week]');
    await page.locator('[data-season-direct-compare] summary').click();
    await select.selectOption('16');
    assert.match(await status.innerText(),/^HOLD .*Entscheidungen berechnen.*Keine Aktion freigegeben/);
    assert.doesNotMatch(await status.innerText(),/abgelaufen/);
    assert.equal(await page.locator('#rosterBenchList').innerHTML(),'');
    assert.equal(await notices.count(),['disabled','unknown'].includes(mode)?0:1);
    if(await notices.count()){
      assert.match(await notices.innerText(),/Zuordnungen.*nicht prüfbar.*Sleeper/);
      assert.doesNotMatch(await notices.innerText(),/Fixture/);
      assert(await notices.evaluate(e=>e.scrollWidth<=e.clientWidth&&e.getBoundingClientRect().right<=390));
    }
    if(mode==='regular'){
      await page.locator('#seasonComputeBtn').click();
      await page.waitForFunction(()=>document.querySelector('#rosterBenchList').briefingLineup!==undefined,null,{timeout:6000});
      assert.match(await status.innerText(),/Start\/Sit/);
      await page.clock.setFixedTime(new Date(now+301000));
      await select.selectOption('14');
      assert.match(await status.innerText(),/^HOLD .*Daten abgelaufen.*Entscheidungen berechnen.*Keine Aktion freigegeben/);
      assert.equal(await page.locator('#rosterBenchList').innerHTML(),'');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',mode);
    await page.close();
  }
}finally{await browser.close()}
