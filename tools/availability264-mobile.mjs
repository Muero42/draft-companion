// Kader mobile regression. No external requests, isolated weekly evidence.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {RUNTIME_FILES} from './runtime-files.mjs';

const src=fs.readFileSync('tools/season-planning258-regression.mjs','utf8');
const fixture=new Function('fs',src.slice(src.indexOf('const src='),src.indexOf('const box='))+';return {players,league,rosters}');
const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({executablePath:process.env.PITTI_CHROME,args:[
  '--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});
const origin='http://127.0.0.1:39125',week=16;
const url='https://api.sleeper.app/v1/league/fixture/matchups/'+week;
const teams='BAL CLE NYJ NE KC SF MIA BUF SEA ATL GB TB NO CAR LAR DET PHI WAS DAL IND MIN CIN HOU LAC DEN LV ARI NYG PIT TEN CHI JAX'.split(' ');
try{
  for(const mode of ['questionable','no tag','wrong week','expired','kickoff','rank only']){
    const {players,league,rosters}=fixture(fs);
    league.settings.leg=week;
    if(mode!=='no tag')players.w1.injury_status='Questionable';
    const rows=rosters.map((r,i)=>({...r,matchup_id:1+Math.floor(i/2),players_points:{}}));
    const kickoff=new Date(Date.now()+(mode==='kickoff'?-1:1)*3600000).toISOString();
    const events=Array.from({length:16},(_,i)=>({id:String(1600+i),date:kickoff,competitions:[{
      venue:{fullName:'Site '+i,id:String(i+1),indoor:false},
      competitors:['home','away'].map((homeAway,j)=>({homeAway,team:{abbreviation:teams[2*i+j]}}))
    }]}));
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(({mode,week})=>{
      Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});
      localStorage.setItem('v118_seasonLeagueId','fixture');
      localStorage.setItem('v118_seasonUserId','u0');
      const now=Date.now();
      const records=['w1','w2'].flatMap((playerId,i)=>['weekly_rank','projected_points'].map((metric,j)=>({
        playerId,metric,position:'WR',value:j?14-i:9+i,status:'VERIFIED',confidence:1,
        sourceUrl:'https://fixture.invalid/',sourceId:'fantasypros',scoring:'HALF_PPR',
        season:2026,week:mode==='wrong week'?week-1:week,verifiedAt:now-1000,publishedAt:now-2000,
        expiresAt:mode==='expired'?now-1:now+60000
      }))).filter(r=>mode!=='rank only'||r.metric==='weekly_rank');
      localStorage.setItem('v190_seasonEvidence',JSON.stringify(records));
    },{mode,week});
    await page.route('**/*',r=>{
      const u=new URL(r.request().url()),p=u.pathname,f=p==='/'?'index.html':p.slice(1);
      if(r.request().method()!=='GET'){errors.push('unexpected write');return r.abort()}
      if(u.origin===origin&&RUNTIME_FILES.includes(f))return r.fulfill({path:f,contentType:f.endsWith('js')?'text/javascript':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'application/octet-stream'});
      if(u.origin===origin&&p==='/api/season-players')return r.fulfill({json:{schema:'pitti.players.v1',fetchedAt:Date.now(),players}});
      if(u.origin===origin&&p==='/api/nfl-week-context')return r.fulfill({json:{events,week,season:2026,sourceUrl:'https://site.api.espn.com/fixture'}});
      if(u.hostname!=='api.sleeper.app')return r.abort();
      const json=u.href===url?rows:p.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week}:
        p.endsWith('/rosters')?rosters:p.endsWith('/users')?rosters.map(x=>({user_id:x.owner_id,display_name:x.owner_id})):p.endsWith('/fixture')?league:[];
      return r.fulfill({json,headers:{'access-control-allow-origin':'*'}});
    });
    await page.goto(origin);
    await page.locator('[data-workspace-target="roster"]').click();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('pitti.game-context.v1.current'))?.games?.length===16,null,{timeout:10000});
    const card=page.locator('article[aria-label="Fixture w1"]'),compare=page.locator('[data-season-direct-compare]');
    await card.filter({hasText:'MIA'}).waitFor({timeout:5000});
    await compare.locator('summary').click();
    await compare.locator('[data-compare-a]').selectOption('w1');
    await compare.locator('[data-compare-b]').selectOption('w2');
    const output=compare.locator('[data-compare-output]');
    const text=await card.innerText(),result=await output.innerText();
    const label='Ausfallrisiko';
    assert.equal(text.includes(label),['questionable','rank only'].includes(mode),text);
    assert.equal(result.includes(label),mode==='questionable',result);
    assert(!(await page.locator('article[aria-label="Fixture w2"]').innerText()).includes(label));
    if(mode==='questionable'){
      assert.match(text,/WR9/);
      assert.match(result,/14,0.*13,0/);
      await compare.locator('[data-compare-week]').selectOption('17');
      assert(!(await output.innerText()).includes(label));
    }
    assert.deepEqual(errors,[]);
    console.log(mode,'PASS');
    await page.close();
  }
}finally{await browser.close()}
