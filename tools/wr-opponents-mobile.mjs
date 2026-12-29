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
const [rosters,users,players,schedule]=['rosters','users','directory','schedule'].map(k=>read(dir+k+'.json',pins[k+'.json']))
// Simulated Sleeper rollover, original W17 schedule, directory and ownership.
assert.equal(league.league_id,a.leagueId);assert.equal(league.settings.leg,16);assert.equal(a.rosterId,4);assert.equal(rosters.find(x=>x.roster_id===4).owner_id,a.userId)
const origin='http://127.0.0.1:39125',now=Date.parse('2026-12-29T11:02Z')
const folder='../PITTI-W17-Usage-20261228T054252Z/',inputs=new Map()
for(const meta of read(folder+'capture.json','70C470C3A3F1DDA200887FFAC6DD4AB538DCEA15B11223212A229B681DE80EAA')){
  const url=meta.kind==='stats'?meta.url:origin+'/api/usage-scoreboard?season=2026&week='+meta.week
  inputs.set(url,read(folder+meta.kind+meta.week+'.json',meta.sha256))
}
const source=fs.readFileSync('app.js','utf8')
const usage=new Function(source.slice(source.indexOf('function recentWrHistory('),source.indexOf('async function recentUsageSource('))+';return recentUsageWeek')()
function replay(change=()=>{}){
  const [stats,board]=structuredClone([...inputs.values()].slice(0,2))
  change(stats,board)
  const history={teams:['NE','ARI','NYG','HOU'],directory:players.players,lines:[]}
  usage(2026,14,[],board,stats,now,history)
  return history.lines
}
const valid=replay()
console.log(valid)
assert.match(valid[0],/20 Ziele · 11 Fänge · 143 yd · \? TD/)
assert.equal(valid[1],'Bye')
assert.match(valid[2],/190 yd · 4 TD/)
assert.match(valid[3],/52 yd/)
const receiver=r=>r.player_id==='6794'
for(const change of [
  rows=>rows.splice(rows.findIndex(receiver),1),
  rows=>rows.push(rows.find(receiver)),
  rows=>rows.find(receiver).player.team='DAL',
  rows=>rows.find(receiver).week=15,
  rows=>rows.find(receiver).stats.rec_yd=null,
  rows=>rows.find(receiver).stats.rec_tgt=-1
])assert.match(replay(change)[0],/unvollständig/)
assert.equal(replay((_,s)=>s.events.find(e=>e.shortName==='MIN @ NE').status.type.name='STATUS_POSTPONED')[0],'Nicht final')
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
for(const [i,id] of ['6786','8167'].entries()){
  await c.locator('[data-compare-a]').selectOption('12492')
  await c.locator('[data-compare-b]').selectOption(id)
  assert.equal(calls.length,i*6)
  await button.click()
  await page.waitForFunction(()=>document.querySelector('[data-usage-result]').textContent.includes('Pat Bryant'))
  const result=await box.innerText()
  console.log(result)
  assert.match(result,/KC · 10 Ziele · 5 Fänge · 32 yd/)
  assert.match(result,/NYJ · 13 Ziele · 12 Fänge · 210 yd · 3 TD/)
  assert.match(result,/Klubnik 27/)
  if(!i){
    assert.match(result,/NYG gegen:\s*W16 · Nicht final/)
    assert.match(result,/CLE · 9 Ziele · 4 Fänge · 66 yd/)
  }else assert.match(result,/Ewers 23/)
  await button.click()
  assert.equal(calls.length,(i+1)*6)
  assert.equal(new Set(calls.slice(-6)).size,6)
  assert(await box.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.documentElement.scrollWidth<=390))
}
assert.deepEqual(errors,[])
console.log('WR opponent replay PASS')
}finally{await browser.close()}
