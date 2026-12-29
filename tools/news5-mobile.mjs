import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const {chromium}=createRequire(new URL('../../PITTI-Codex/package.json',import.meta.url))('playwright');
const root='../PITTI-KickerDirect-Package-20261228T1717Z/';
const source='../PITTI-W17-Scenario-20261228T062350Z/';
const pin=(path,sha)=>{let b=fs.readFileSync(path);assert.equal(createHash('sha256').update(b).digest('hex'),sha.toLowerCase());return JSON.parse(b.toString().replace(/^\uFEFF/,''))};
const a=pin('../PITTI-W17-OwnerAnchor-20261227.json','182012B1EAC25158BC2B9DA51C6ABD66467B323EA81B171D05D4FEE0EE639236');
const files={}; for(const x of pin(source+'capture.json','2D3F59C01173AFF8F900043F9593F82E0B0D33C525AD9F22B21B3EC833CBAB60'))files[x.file]=pin(source+x.file,x.sha256);
files['directory.json']=pin(root+'production-directory.json','ABAF34D43D17EE427F827D811A369D8ECB7AE922CA329AC6E3B30504F5A138BA');
assert.equal(files['rosters.json'].find(r=>r.roster_id===4).owner_id,a.userId);
const origin='https://local.invalid';
import {RUNTIME_FILES as runtime} from './runtime-files.mjs';
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});
const errors=[],requests=[],responses=[],tabs=[],evidence=[],appHashes=[];
try{
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,offline:true,serviceWorkers:'block'});page.setDefaultTimeout(15000);
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(({leagueId,userId})=>{Object.defineProperty(navigator,'onLine',{get:()=>true});localStorage.setItem('v118_seasonLeagueId',leagueId);localStorage.setItem('v118_seasonUserId',userId)},{leagueId:a.leagueId,userId:a.userId});
await page.route('**/*',r=>{
 const u=new URL(r.request().url()),p=u.pathname,f=p==='/'?'index.html':p.slice(1);
 if(r.request().method()!=='GET'){errors.push('unexpected nonGET');return r.abort();}
 if(u.origin===origin&&runtime.includes(f))return r.fulfill({path:f});
 if(u.href==='https://pitti-nfl-news-d44a6e31.tim-muero.workers.dev/news'){syncs++;return r.fulfill({status:syncs===4?503:200,json:syncs===1?feed:second,headers:{'access-control-allow-origin':'*'}});}
 if(p.endsWith('/rosters'))rosters++;
 if(p==='/api/season-players')directories++;
 if(u.origin===origin&&p==='/api/usage-scoreboard'){requests.push(u.href);return r.abort();}
 if(u.hostname==='api.sleeper.app'&&p.includes('/stats/nfl/2026/')){requests.push(u.href);return r.abort();}
 if(u.origin===origin&&['/api/weekly-public-evidence','/api/public-position'].includes(p)){if(p==='/api/weekly-public-evidence')evidence.push(u.href);return r.abort();}
 if(u.origin===origin&&p==='/api/season-players')return r.fulfill({json:files['directory.json']});
 if(u.origin===origin&&p==='/api/nfl-week-context'&&u.searchParams.get('week')==='17')return r.fulfill({json:{events:files['schedule.json'].events,season:2026,week:17,sourceUrl:'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=17'}});
 if(u.origin===origin&&p==='/api/fantasypros')return r.fulfill({json:{players:[]}});
 if(u.hostname==='api.sleeper.app'){
 const j=p.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week:16}:p.endsWith('/rosters')?files['rosters.json']:p.endsWith('/users')?files['users.json']:p.endsWith('/winners_bracket')?files['winners-bracket.json']:p.endsWith('/matchups/16')?files['matchups16.json']:p.endsWith('/'+a.leagueId)?files['league.json']:[];
 return r.fulfill({json:j,headers:{'access-control-allow-origin':'*'}});
 }
 return r.abort();
});
page.on('response',async r=>{if(requests.includes(r.url()))responses.push({url:r.url(),status:r.status()});if(new URL(r.url()).pathname==='/app.js'){appHashes.push(createHash('sha256').update(await r.body()).digest('hex'));}});

const path='../PITTI-Watcher-Pilot-20261205/direct-public-1798478460000-provider/monitor-slot-0-20261228T172306Z';
const feed=pin(path+'-feed.json','DDC14EBD9C1FE0CFB6760E76661FCCD0DC9229882DA06AAE7772C22F07B16AF4');
const identity=pin(path+'-identity.json','3A458570D2A6528C443D03031C0A5F57890D384529A1D4EEE3A30B813AEA216E')[0].results[0];
assert.equal(identity.full_name,'Rashee Rice');
assert.equal(files['directory.json'].players[identity.id].full_name,identity.full_name);
const event=feed.newsEvidence.events[0];
assert.equal(event.playerId,identity.id);
assert.equal(event.articleId,'50897093');

const second=pin(path.replace('slot-0-20261228T172306Z','slot-4-20261228T174306Z')+'-feed.json','126C54A01BA7328258DDC997ED3575DC40E8B7A695A80499D0F964926BDB18C6');
assert.equal(files['directory.json'].players['11562'].full_name,'Spencer Rattler');
let syncs=0,rosters=0,directories=0;
const card=page.locator('#local-news-import article');
const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('v117_researchEvidence')||'[]').filter(x=>x.evidenceType==='WATCHER_NEWS_REPORT'));
await page.addInitScript(()=>{
 let now=1798479790000,hidden=false;
 Date.now=()=>now;
 Object.defineProperty(document,'hidden',{get:()=>hidden});
 const timer=window.setTimeout;
 window.setTimeout=(fn,ms,...args)=>{
   if(fn?.name!=='pollVisibleWatcher')return timer(fn,ms,...args);
   window.tick=()=>{now+=ms;fn()};
   window.delay=ms;window.scheduled=(window.scheduled||0)+1;
   return 0;
 };
 window.visibility=(flag,delta)=>{now+=delta;hidden=flag;document.dispatchEvent(new Event('visibilitychange'))};
});
await page.goto(origin);
await page.locator('[data-workspace-target="live"]').click();
await card.first().waitFor();
assert.equal(syncs,1);
assert.match(await card.innerText(),/Rashee Rice/);
assert.equal(await page.evaluate(()=>window.delay),300000);
await page.evaluate(()=>{visibility(true,299999);visibility(false,0)});
assert.equal(await page.evaluate(()=>window.delay),1);
assert.equal(syncs,1);
await page.evaluate(()=>tick());
await card.nth(1).waitFor();
assert.match((await card.allInnerTexts()).join(' '),/Spencer Rattler/);
assert.equal(syncs,2);
const ids=async()=>(await stored()).map(x=>x.id).sort();
const expected=second.newsEvidence.events.map(x=>'watcher_news_'+x.version).sort();
assert.deepEqual(await ids(),expected);
await page.evaluate(()=>{visibility(true,0);tick()});
await page.waitForTimeout(100);
assert.equal(syncs,2);
await page.evaluate(()=>visibility(false,0));
await page.waitForFunction(()=>window.scheduled===4);
assert.equal(syncs,3);
assert.deepEqual(await ids(),expected);
await page.evaluate(()=>tick());
await page.locator('#local-news-import p').first().filter({hasText:'nicht lesbar'}).waitFor();
assert.equal(syncs,4);
assert.deepEqual(await ids(),expected);
assert.equal(await card.count(),2);
assert.deepEqual(errors,[]);
console.log('NEWS5_390_PASS offline Rice/Rattler, TTL, hidden, resume, dedupe, outage');
} finally {await browser.close()}
