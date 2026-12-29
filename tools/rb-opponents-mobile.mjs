import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const {RUNTIME_FILES}=await import(pathToFileURL(resolve('tools/runtime-files.mjs')))
const base='./',proof='../PITTI-W17-Scenario-20261228T062350Z/'
function read(p,pin){const b=fs.readFileSync(p);assert.equal(createHash('sha256').update(b).digest('hex'),pin.toLowerCase());return p.endsWith('.json')?JSON.parse(b.toString().replace(/^\uFEFF/,'')):b}
const a=read('../PITTI-W17-OwnerAnchor-20261227.json','182012B1EAC25158BC2B9DA51C6ABD66467B323EA81B171D05D4FEE0EE639236')
const dir='../PITTI-W17-ProjectionDelta-20261229T1100Z/'
const {pins}=read(dir+'delta17.json','12BEF667DCBACFAF94EE45EE150A90A4483EC12ECCECF3FB8ACF9E8E5560F631')
const league=read(proof+'league.json','8E6D2D26D6EC1D3FCF61642358FFC77624B87EC829D70EBE28821E4DE20FC983')
const [rosters,users]=['rosters','users'].map(k=>read(dir+k+'.json',pins[k+'.json']))
const finalDir='../PITTI-W17-WROpponents-Proof-20261229/'
const [players,schedule]=read(finalDir+'context.json','805E83E46FC82DF42B81EE68A810D54172F66B7141DC9C7FC5A9C6CFE6F7658D').map(m=>read(finalDir+m.file,m.sha256))
// Simulated Sleeper rollover, original W17 schedule, directory and ownership.
assert.equal(league.league_id,a.leagueId);assert.equal(league.settings.leg,16);assert.equal(a.rosterId,4);assert.equal(rosters.find(x=>x.roster_id===4).owner_id,a.userId)
const origin='http://127.0.0.1:39125',now=Date.parse('2026-12-29T17:50Z')
const folder='../PITTI-W17-Usage-20261228T054252Z/',inputs=new Map()
for(const meta of read(folder+'capture.json','70C470C3A3F1DDA200887FFAC6DD4AB538DCEA15B11223212A229B681DE80EAA')){
  const url=meta.kind==='stats'?meta.url:origin+'/api/usage-scoreboard?season=2026&week='+meta.week
  inputs.set(url,read(folder+meta.kind+meta.week+'.json',meta.sha256))
}
for(const meta of read(finalDir+'capture.json','BC29E5775BC251C6078DFE5B96362343E96E3A37DC157823479E1FA4BB99B3AB')){
  const url=meta.kind==='stats'?meta.url:origin+'/api/usage-scoreboard?season=2026&week=16'
  inputs.set(url,read(finalDir+meta.file,meta.sha256))
}
const source=fs.readFileSync('app.js','utf8')
const usage=new Function(source.slice(source.indexOf('function recentWrHistory('),source.indexOf('async function recentUsageSource('))+';return recentUsageWeek')()
function replay(change=()=>{}){
  const stats=structuredClone(inputs.get('https://api.sleeper.app/stats/nfl/2026/16?season_type=regular'))
  const board=structuredClone(inputs.get(origin+'/api/usage-scoreboard?season=2026&week=16'))
  change(stats,board)
  const history={teams:['DAL'],rbMode:true,directory:players.players,lines:[]}
  usage(2026,16,[],board,stats,now,history)
  return history.lines[0]
}
const back=rows=>rows.find(r=>r.player_id==='12490')
for(const change of [
  rows=>rows.push(back(rows)),
  rows=>back(rows).player.team='DAL',
  rows=>back(rows).week=15,
  rows=>back(rows).stats.rush_att=-1
])assert.match(replay(change),/unvollständig/)
assert.match(replay(rows=>rows.splice(rows.indexOf(back(rows)),1)),/JAX · [?] Läufe · [?] yd · [?] TD/)
assert.match(replay(rows=>delete back(rows).stats.rush_td),/29 Läufe · 137 yd · [?] TD/)
assert.match(replay(rows=>rows.find(r=>r.player_id==='TEAM_JAX').stats.rec_yd++),/3 Ziele · 2 Fänge · [?] yd · 1 TD/)
assert.equal(replay((_,s)=>s.events.find(e=>e.competitions[0].competitors.some(c=>c.team.abbreviation==='JAX')).status.type.name='STATUS_POSTPONED'),'Nicht final')
const {chromium}=createRequire(resolve('../PITTI-Codex/package.json'))('playwright')
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']})
const errors=[],calls=[]
try{
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'})
page.setDefaultTimeout(7500)
page.on('pageerror',e=>errors.push(e.message))
await page.clock.setFixedTime(new Date(now))
await page.addInitScript(({leagueId,userId})=>{Object.defineProperty(navigator,'onLine',{get:()=>true});localStorage.setItem('v118_seasonLeagueId',leagueId);localStorage.setItem('v118_seasonUserId',userId)},{leagueId:a.leagueId,userId:a.userId})
await page.route('**/*',async r=>{
 const u=new URL(r.request().url()),p=u.pathname,f=p==='/'?'index.html':p.slice(1)
 if(inputs.has(u.href)){calls.push(u.href);return r.fulfill({json:inputs.get(u.href),headers:{'access-control-allow-origin':'*'}})}
 if(u.origin===origin&&RUNTIME_FILES.includes(f))return r.fulfill({path:base+f,contentType:f.endsWith('js')?'text/javascript':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'application/octet-stream'})
 if(u.origin===origin){
 if(p==='/api/season-players')return r.fulfill({json:players})
 if(p==='/api/nfl-week-context'&&u.searchParams.get('week')==='17')return r.fulfill({json:{events:schedule.events,season:2026,week:17,sourceUrl:'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=17'}})
 if(p==='/api/fantasypros')return r.fulfill({json:{players:[]}})
 }
 if(u.hostname==='api.sleeper.app'){
 const json=p.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week:17}:p.endsWith('/rosters')?rosters:p.endsWith('/users')?users:p.endsWith('/'+a.leagueId)?{...league,settings:{...league.settings,leg:17}}:[]
 return r.fulfill({json,headers:{'access-control-allow-origin':'*'}})}
 return r.abort()
})
await page.goto(origin)
const l=s=>page.locator(s),tab=x=>l('[data-workspace-target="'+x+'"]').click()
await tab('roster')
await page.waitForFunction(()=>JSON.parse(localStorage.getItem('pitti.game-context.v1.current'))?.games?.length===16)
await page.waitForFunction(()=>document.querySelector('.roster-kickoff')?.textContent.includes('Berlin'))
const c=l('[data-season-direct-compare]'),button=c.locator('[data-usage-load]'),box=c.locator('[data-usage-result]')
await c.locator('summary').click()
await c.locator('[data-compare-a]').selectOption('4147')
await c.locator('[data-compare-b]').selectOption('11655')
assert.equal(calls.length,0)
await button.click()
await page.waitForFunction(()=>document.querySelector('[data-usage-result]').textContent.includes('RB-Produktion'))
const result=await box.innerText()
assert.match(result,/Samaje Perine[\s\S]*Tyrone Tracy/)
for(const line of [
  'BAL gegen:', 'CLE · 18 Läufe · 67 yd · ? TD', '7 Ziele · 6 Fänge · 23 yd · ? TD',
  'PIT · 25 Läufe · 57 yd · ? TD', 'TB · 21 Läufe · 72 yd · ? TD',
  'DAL gegen:', 'JAX · 29 Läufe · 137 yd · 1 TD', '3 Ziele · 2 Fänge · 17 yd · 1 TD',
  'Dobbins 13/1', 'LAR · 33 Läufe · 183 yd · 1 TD', 'W14 · Bye'
])assert(result.includes(line),line)
assert(!result.includes('Lawrence'))
await button.click()
assert.equal(calls.length,6)
assert.equal(new Set(calls).size,6)
assert(await box.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=390))
assert.deepEqual(errors,[])
console.log('RB opponent replay PASS')
}finally{await browser.close()}
