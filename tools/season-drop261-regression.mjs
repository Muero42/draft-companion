import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {RUNTIME_FILES} from './runtime-files.mjs';
import game from '../game-context-v1.js';

const app=fs.readFileSync('app.js','utf8');
const src=fs.readFileSync('tools/season-browser-review.mjs','utf8');
const {players,league,rosters}=new Function(src.slice(src.indexOf('const rows='),src.indexOf('const tradeSnapshot='))+';return {players,league,rosters}')();
const week=14,now=Date.UTC(2026,11,10,12),own=rosters[0];
league.sport='nfl';
Object.assign(league.settings,{leg:week,playoff_week_start:week,playoff_teams:6,playoff_round_type:0});
const bracket=[{m:1,r:1,t1:5,t2:4},{m:2,r:1,t1:8,t2:9},{m:3,r:2,t1:1,t2:null},{m:4,r:2,t1:2,t2:null},{m:6,r:3,t1:null,t2:null,p:1,t1_from:{w:3},t2_from:{w:4}}];
const empty=own.starters.map(()=>'0');
own.starters[0]='0';
players.d.team='SEA';
players.r.team='LV';
const matchups=[{roster_id:1,matchup_id:null,starters:empty}];
const season={ok:true,league,league_id:'fixture',roster_id:1,user_id:'u0',league_rosters:rosters,my_roster:own,
  current_nfl_week:week,player_directory:{fetchedAt:now},generated_at:now,source:'Sleeper direct',
  ownership:Object.fromEntries(own.players.map(id=>[id,{roster_id:1,reserve:id==='ir'}]))};
const rows=own.players.map(id=>({p:{id,name:players[id].full_name,pos:players[id].position,team:players[id].team},seasonStatus:id==='ir'?'RESERVE':'ACTIVE'}));
const events=Array.from({length:13},(_,i)=>({id:String(i+1),date:new Date(now+(i===1?-1:1)*7200000).toISOString(),
  competitions:[{venue:{fullName:'Site '+i,id:String(i+1),indoor:false},
    competitors:[{homeAway:'home',team:{abbreviation:['SEA','LV','BUF'][i]||'H'+i}},{homeAway:'away',team:{abbreviation:'A'+i}}]}]}));
const snapshot=game.buildSnapshot({events,season:2026,week,verifiedAt:now,sourceUrl:'https://site.api.espn.com/fixture'});
assert(game.validateSnapshot(snapshot,{season:2026,week},now).ok);
const display={valid:true,live:true,now};
const box=vm.createContext({Date:class extends Date{static now(){return now}},esc:String,$:()=>null,
  seasonDisplayContext:()=>display,seasonDirectCompareHtml:()=>'',seasonRosterCardHtml:m=>m.name,
  seasonRosterDisplayModel:({p})=>({...p,provenance:{game:display.valid?game.contextForTeam(snapshot,p.team,now):null}})});
vm.runInContext(app.slice(app.indexOf('function seasonOpeningKey'),app.indexOf('async function fetchSeasonLeagueState'))+
  app.match(/function seasonEvidenceContext.*$/m)[0]+app.slice(app.indexOf('function seasonLiveAuthority'),app.indexOf('function seasonLegalDrop'))+
  app.slice(app.indexOf('const SLEEPER_NON_STARTER_SLOTS='),app.indexOf('const seasonCompareFutureCache=')),box);
season.openingRound={key:box.seasonOpeningKey(season),...box.seasonOpeningResult(season,bracket,matchups),starters:empty};
assert.equal(season.openingRound.result,'BYE');
const html=(patch={})=>box.seasonLineupHtml(rows,{...season,...patch});
const warning=()=>html().split('Drop-Risiko')[1]?.split('</div>')[0]||'';
assert.match(warning(),/Vor Kickoff[^<]*Fixture d/);
assert.match(warning(),/Seit Kickoff[^<]*Fixture r/);
assert.doesNotMatch(warning(),/Fixture (q|b|ir)|AutoSub|garantiert/);
for(const patch of [{current_nfl_week:week-1},{generated_at:now-600000},
  ...[{result:'ACTIVE'},{result:'UNKNOWN'},{key:'other'},{starters:own.starters},{starters:[]}].map(x=>({openingRound:{...season.openingRound,...x}})),
  ...[empty,null,['0','r','r',...empty.slice(3)],['q']].map(starters=>({my_roster:{...own,starters}}))])
  assert.doesNotMatch(html(patch),/Drop-Risiko/);
display.valid=false;
assert.match(warning(),/Kickoff unklar/);
assert.doesNotMatch(warning(),/Vor Kickoff:|Seit Kickoff:|auf die Bank setzen/);
console.log('PASS empty matchup, roster starters, bench, pre/post, unknown, active, normal and invalid');

if(process.argv.includes('--mobile')){
  const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
  const browser=await chromium.launch({executablePath:process.env.PITTI_CHROME,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'});
    page.setDefaultTimeout(6000);
    await page.clock.setFixedTime(new Date(now));
    await page.addInitScript(({key,snapshot})=>{
      localStorage.setItem('v118_seasonLeagueId','fixture');localStorage.setItem('v118_seasonUserId','u0');
      localStorage.setItem(key,JSON.stringify(snapshot));
    },{key:game.CACHE_KEY,snapshot});
    const origin='http://127.0.0.1:39125';
    await page.route('**/*',r=>{
      const u=new URL(r.request().url()),p=u.pathname,f=p==='/'?'index.html':p.slice(1);
      if(r.request().method()!=='GET')return r.abort();
      if(u.origin===origin&&RUNTIME_FILES.includes(f))return r.fulfill({path:f,contentType:f.endsWith('js')?'text/javascript':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'application/octet-stream'});
      if(u.origin===origin&&p==='/api/season-players')return r.fulfill({json:{schema:'pitti.players.v1',fetchedAt:now,players}});
      if(u.hostname!=='api.sleeper.app')return r.abort();
      const json=p.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week}:p.endsWith('/rosters')?rosters:p.endsWith('/users')?rosters.map(r=>({user_id:r.owner_id,display_name:r.owner_id})):p.includes('/transactions/')||p.endsWith('/picks')?[]:p.includes('/draft/')?{draft_id:'1366053132970233856',league_id:'fixture',slot_to_roster_id:{9:1},settings:{teams:10,rounds:15}}:p.includes('/matchups/')?matchups:p.endsWith('/winners_bracket')?bracket:league;
      return r.fulfill({json,headers:{'access-control-allow-origin':'*'}});
    });
    await page.goto(origin);
    await page.locator('[data-workspace-target="roster"]').click();
    const card=page.locator('#rosterList .notice').filter({hasText:'Drop-Risiko'});
    await card.waitFor();
    const text=await card.innerText();
    console.log(text);
    assert.match(text,/Vor Kickoff.*Fixture d/);
    assert.match(text,/Seit Kickoff.*Fixture r/);
    assert(await card.evaluate(e=>e.scrollWidth<=e.clientWidth&&e.getBoundingClientRect().right<=390));
  }finally{await browser.close()}
}
