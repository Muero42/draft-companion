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
const dir='../PITTI-W17-Decision-20261229T1900Z/'
const league=read(dir+'league.json','f457f7f6dc5b1666368ef1e805486195ea0070bf0047f9c85d0187af94cfbeb8')
const rosters=read(dir+'rosters.json','52a568815a41c20edf16b449be5e0f3612ccf9c6b7d44407c64ca4278c2f6f95')
const users=read(dir+'users.json','f08cb0ec7e844040f67f2745bb68304a2e1b2f4e3039c8dab69307696ac88bb8')
const finalDir='../PITTI-W17-WROpponents-Proof-20261229/'
const [players,schedule]=read(finalDir+'context.json','805E83E46FC82DF42B81EE68A810D54172F66B7141DC9C7FC5A9C6CFE6F7658D').map(m=>read(finalDir+m.file,m.sha256))
// Simulated Sleeper rollover, original W17 schedule, directory and ownership.
assert.equal(league.league_id,a.leagueId);assert.equal(league.settings.leg,16);assert.equal(a.rosterId,4);assert.equal(rosters.find(x=>x.roster_id===4).owner_id,a.userId)
const origin='http://127.0.0.1:39125',now=Date.parse('2026-12-29T19:02Z')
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
  const history={teams:['ARI'],qbMode:true,directory:players.players,lines:[]}
  usage(2026,16,[],board,stats,now,history)
  return history.lines[0]
}
const passer=rows=>rows.find(r=>r.player_id==='11562')
for(const change of [
  rows=>rows.push(passer(rows)),
  rows=>passer(rows).player.team='DAL',
  rows=>passer(rows).week=15,
  rows=>passer(rows).stats.rush_att=-1
])assert.match(replay(change),/unvollständig/)
assert.match(replay(rows=>delete passer(rows).stats.pass_td),/293 yd · [?]\/[?] TD/)
assert.match(replay(rows=>rows.find(r=>r.player_id==='TEAM_NO').stats.pass_yd++),/18\/27 · [?] yd · 3\/[?]/)
assert.equal(replay((_,s)=>s.events.find(e=>e.competitions[0].competitors.some(c=>c.team.abbreviation==='ARI')).status.type.name='STATUS_POSTPONED'),'Nicht final')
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
await c.locator('[data-compare-a]').selectOption('7523')
await c.locator('[data-compare-b]').selectOption('13269')
assert.equal(calls.length,0)
await button.click()
await page.waitForFunction(()=>document.querySelector('[data-usage-result]').textContent.includes('QB-Produktion'))
const result=await box.innerText()
for(const line of [
  'Trevor Lawrence','Fernando Mendoza','WAS gegen:', 'Cousins · 27/36 · 231 yd · ?/1 TD/INT',
  'Lauf: 1 für 1 yd · 1 TD','Dalton · 24/37 · 309 yd · 3/1 TD/INT',
  'Stroud · 32/50 · 254 yd · 1/1 TD/INT','Andere Passgeber ausgenommen',
  'ARI gegen:', 'Rattler · 18/27 · 293 yd · 3/? TD/INT','Lauf: 1 für 8 yd · ? TD',
  'Smith · 18/23 · 261 yd · 2/1 TD/INT','Klubnik · 2/2 · 42 yd · 1/? TD/INT','W14 · Bye'
])assert(result.includes(line),line)
assert(!result.includes('Kroeger'))
await button.click()
assert.equal(calls.length,6)
assert.equal(new Set(calls).size,6)
assert(await box.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=390))
assert.deepEqual(errors,[])
console.log('QB opponent replay PASS')
}finally{await browser.close()}
