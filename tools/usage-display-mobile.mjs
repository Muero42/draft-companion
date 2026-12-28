import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const {RUNTIME_FILES}=await import(pathToFileURL(resolve('tools/runtime-files.mjs')))
const base='./',proof='../PITTI-W17-Scenario-20261228T062350Z/'
function read(p,pin){const b=fs.readFileSync(p);assert.equal(createHash('sha256').update(b).digest('hex'),pin.toLowerCase());return p.endsWith('.json')?JSON.parse(b):b}
const a=read('../PITTI-W17-OwnerAnchor-20261227.json','182012B1EAC25158BC2B9DA51C6ABD66467B323EA81B171D05D4FEE0EE639236')
const files={},raw={}
for(const x of read(proof+'capture.json','2D3F59C01173AFF8F900043F9593F82E0B0D33C525AD9F22B21B3EC833CBAB60'))if(['league.json','rosters.json','directory.json','schedule.json'].includes(x.file))files[x.file]=read(proof+x.file,x.sha256)
const league=files['league.json'],rosters=files['rosters.json'],directory=files['directory.json'],schedule=files['schedule.json']
assert.equal(league.league_id,a.leagueId);assert.equal(league.settings.leg,16);assert.equal(a.rosterId,4);assert.equal(rosters.find(x=>x.roster_id===4).owner_id,a.userId)
const origin='http://127.0.0.1:39125',now=Date.parse('2026-12-28T07:15Z')
const folder='../PITTI-W17-Usage-20261228T054252Z/',inputs=new Map(),requests=[]
const reference=read(folder+'research-only-usage17.json','749B63650D4CAE6C23678CFFAA6347E514CAB778D406D24468369CABC9422AC3')
for(const meta of read(folder+'capture.json','70C470C3A3F1DDA200887FFAC6DD4AB538DCEA15B11223212A229B681DE80EAA')){
  if(meta.kind==='stats')inputs.set(meta.url,read(folder+meta.kind+meta.week+'.json',meta.sha256))
}

const cdnWeek=w=>'https://cdn.espn.com/core/nfl/scoreboard?xhr=1&year=2026&seasontype=2&week='+w
const cdnDir='../PITTI-W17-UsageCandidate-Package-20261228T061308Z/'
for(const [i,pin] of [
  '84E34F67C58A3924DAB1105A4A0CB86644FDB67C15F9517D74D1082CBC0E9300',
  'EF8A20EE0F869831B11B5BEA60145527A09210EE6CD3511D9F739010A3A184AB',
  '096D571B954E4B1ADDA6F31C24CA43A4DF4C6B58C5C612C89C8AC0140B9E5EDF'
].entries())inputs.set(cdnWeek(i+14),read(cdnDir+'cdn-espn-'+(i+14)+'.json',pin))
const {default:worker}=await import('../_worker.js')
const upstream=[]
globalThis.fetch=async(url,options)=>{
  upstream.push(url)
  assert.deepEqual(options,{headers:{accept:'application/json','accept-language':'en-US,en;q=0.9',
    'user-agent':'Mozilla/5.0 (compatible; PITTI-Companion/11.8; +https://pages.dev)'},cf:{cacheTtl:900,cacheEverything:true}})
  assert(inputs.has(url))
  return Object.defineProperty(Response.json(inputs.get(url)),'url',{value:url})
}
const endpoint='/api/usage-scoreboard?season=2026&week=16'
const run=(path,method='GET')=>worker.fetch(new Request(origin+path,{method}),{})
assert.equal((await run(endpoint,'POST')).status,405)
assert.equal((await run(endpoint+'&week=15')).status,400)
assert.equal(upstream.length,0)
const key16=cdnWeek(16)
const original=inputs.get(key16)
for(const change of [s=>s.week.number=15,s=>s.season.year=2025,s=>s.leagues[0].abbreviation='NBA',s=>s.events[0].week.number=15]){
  const bad=structuredClone(original)
  change(bad.content.sbData)
  inputs.set(key16,bad)
  const failed=await run(endpoint)
  assert.equal(failed.status,502)
  assert.equal((await failed.json()).phase,bad.content.sbData.events[0].week.number===15?'EVENT':'CONTEXT')
}
assert.equal(upstream.length,4)
inputs.set(key16,original)
const pending=await (await run(endpoint)).json()
assert.equal(pending.events.filter(e=>!e.status.type.completed).length,1)
assert.equal(upstream.length,5)
assert.deepEqual(pending.events.find(e=>!e.status.type.completed).competitions[0].competitors.map(x=>x.team.abbreviation).sort(),['DET','NYG'])
const bye=await (await run(endpoint.replace('week=16','week=14'))).json()
assert.equal(bye.events.length,15)
assert.deepEqual(bye.week.teamsOnBye.map(x=>x.abbreviation).sort(),['ARI','DAL'])
assert.equal(upstream.length,6)
const live=read(cdnDir+'preview-existing-context16.json','D2480D3924A779BB262F0C9F95E11946E9A7432896F5419BED485F8A7B446D84')
const signature=events=>events.map(e=>[e.id,e.date,e.week.number,e.season.year,e.status.type.name,
  e.competitions[0].status.type.completed,e.competitions[0].competitors.map(t=>t.team.abbreviation).sort()]).sort()
assert.equal(live.sourceUrl,key16)
assert.deepEqual(signature(pending.events),signature(live.events))
const fixtureFetch=globalThis.fetch
for(const [phase,status,url,headers] of [
  ['FETCH',null],['HTTP',503],['ORIGIN',200,'https://foreign.invalid/private'],
  ['SIZE',200,key16,{'content-length':'6000000'}],['JSON',200,key16]]){
  globalThis.fetch=async()=>{
    if(!status)throw Error('private')
    return Object.defineProperty(new Response('private',{status,headers}),'url',{value:url})
  }
  const res=await run(endpoint)
  assert.equal(res.status,502)
  assert.deepEqual(await res.json(),{error:'USAGE_SCOREBOARD_UNAVAILABLE',phase,upstreamStatus:status})
}
globalThis.fetch=fixtureFetch
upstream.length=0
const {chromium}=createRequire(resolve('../PITTI-Codex/package.json'))('playwright')
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']})
const errors=[],calls=[]
try{
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'})
page.setDefaultTimeout(7500)
page.on('pageerror',e=>errors.push(e.message))
await page.clock.setFixedTime(new Date(now))
await page.addInitScript(({leagueId,userId})=>{Object.defineProperty(navigator,'onLine',{get:()=>true});localStorage.setItem('v118_seasonLeagueId',leagueId);localStorage.setItem('v118_seasonUserId',userId)},{leagueId:a.leagueId,userId:a.userId})
// Offline transport replay. Preserve provider values, forecast times and the captured NYJ response.
const wxDir='../PITTI-W17-KickerWeather-20261228T1724Z/'
const receipt=read(wxDir+'capture.json','F2D4CB3833E40F4508738A59BAC2E8D7651418110FBB4AE4599129A64CF334B3')
const wxSchedule=read(wxDir+'schedule17.json',receipt.scheduleSha256)
const forecast=read(wxDir+'hard-rock-forecast.json',receipt.forecastSha256)
const replayTime=Date.parse(receipt.capturedAt)
const stadium=id=>wxSchedule.events.find(e=>e.competitions[0].venue.id===id)
const miami=stadium('3948'),jets=stadium('3839')
assert.equal(miami.competitions[0].pittiWeather.sourceId,'espn_event_summary_weather')
assert.equal(jets.competitions[0].pittiWeather.gustKmh,23.4)
const workerSource=fs.readFileSync('_worker.js','utf8')
async function replayWeather(modify){
  const event=structuredClone(miami),competition=event.competitions[0],calls=[]
  delete competition.pittiWeather
  modify?.(competition)
  const transport=async url=>{
    calls.push(url)
    if(url===receipt.forecastUrl)return Response.json(forecast)
    if(url==='https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event='+event.id)return new Response(null,{status:503})
    throw Error('Unexpected offline request')
  }
  const enrich=new Function('fetch','Date',workerSource.slice(workerSource.indexOf('const WEATHER_VENUES='),workerSource.indexOf('// Standalone display only. Never merge STD'))+';return enrichWeekEvents')(transport,class extends Date{static now(){return replayTime}})
  await enrich([event],wxSchedule.sourceUrl)
  return {event,weather:competition.pittiWeather,meteo:calls.filter(u=>u.includes('open-meteo.com'))}
}
const replay=await replayWeather()
assert.deepEqual(replay.meteo,[receipt.forecastUrl])
assert.deepEqual([replay.weather.status,replay.weather.forecastAt,replay.weather.windKmh,replay.weather.gustKmh],['VERIFIED','2027-01-03T18:00Z',15.9,15.8])
for(const modify of [c=>c.venue.id='0000',c=>c.venue.fullName='Wrong Stadium',c=>c.venue.indoor=true]){
  const bad=await replayWeather(modify)
  assert.equal(bad.meteo.length,0)
  assert.equal(bad.weather?.windKmh,undefined)
}
wxSchedule.events[wxSchedule.events.indexOf(miami)]=replay.event
const wxDirectory=read('../PITTI-KickerDirect-Package-20261228T1717Z/production-directory.json','ABAF34D43D17EE427F827D811A369D8ECB7AE922CA329AC6E3B30504F5A138BA')
let weatherMode=false
let liveWeek=16
await page.route('**/*',async r=>{
 const u=new URL(r.request().url()),p=u.pathname,f=p==='/'?'index.html':p.slice(1)
 if(r.request().method()!=='GET'){errors.push('unexpected write');return r.abort()}
 if(u.hostname.endsWith('.espn.com')){errors.push('direct ESPN');return r.abort()}
 if(u.origin===origin&&p==='/api/usage-scoreboard'){
   requests.push(u.href)
   const reply=await run(p+u.search)
   return r.fulfill({status:reply.status,json:await reply.json()})
 }
 if(inputs.has(u.href)){
   requests.push(u.href)
   const json=inputs.get(u.href)
   return json?r.fulfill({json,headers:{'access-control-allow-origin':'*'}}):r.abort()
 }
 if(u.origin===origin&&RUNTIME_FILES.includes(f))return r.fulfill({path:base+f,contentType:f.endsWith('js')?'text/javascript':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'application/octet-stream'})
 if(u.origin===origin){
 calls.push(decodeURIComponent(p+u.search))
 if(p==='/api/season-players')return r.fulfill({json:weatherMode?wxDirectory:directory})
 if(weatherMode&&u.search==='?season=2026&week=17'){
   if(p==='/api/nfl-week-context')return r.fulfill({json:wxSchedule})
   if(p==='/api/weekly-public-evidence')return r.fulfill({json:{season:2026,week:17,sleeperProjectionPayload:{...sleeperProjectionPayload,verifiedAt:replayTime}}})
 }
 if(p==='/api/nfl-week-context'&&u.searchParams.get('week')==='17')return r.fulfill({json:{events:schedule.events,season:2026,week:17,sourceUrl:'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=17'}})
 if(p==='/api/weekly-public-evidence'&&u.search==='?season=2026&week=17')return r.fulfill({json:read('../PITTI-W17-UsageCandidate-Package-20261228T070205Z/production-public-evidence17.json','2d5627e43cf879abb12e565ce03672dff6794247c8dfe4a1267065c6b5b0fab2')})
 if(p==='/api/fantasypros')return r.fulfill({json:{players:[]}})
 }
 if(u.hostname==='api.sleeper.app'){
 const json=p.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week:liveWeek}:p.endsWith('/rosters')?rosters:p.endsWith('/users')?rosters.map(x=>({user_id:x.owner_id,display_name:x.owner_id===a.userId?a.displayName:'Fixture '+x.roster_id})):p.endsWith('/'+a.leagueId)?{...league,settings:{...league.settings,leg:liveWeek}}:[]
 return r.fulfill({json,headers:{'access-control-allow-origin':'*'}})}
 return r.abort()
})
await page.goto(origin)
const l=s=>page.locator(s),tab=x=>l('[data-workspace-target="'+x+'"]').click()
await tab('roster')
const c=l('[data-season-direct-compare]'),w=c.locator('[data-compare-week]'),out=c.locator('[data-compare-output]')
await c.locator('summary').click()
await c.locator('[data-compare-a]').selectOption('12527')
await c.locator('[data-compare-b]').selectOption('9753')
const initial=await out.innerText()
assert.equal(await w.inputValue(),'16')
await w.selectOption('17')
await page.waitForTimeout(600)
const button=c.locator('[data-usage-load]'),box=c.locator('[data-usage-result]')
assert.equal(requests.length,0)
const before=await out.innerText()
await button.click()
await box.getByText(/Ashton Jeanty/).waitFor()
const actual=await box.innerText()
console.log(actual)
assert.equal(upstream.length,3)
assert.equal(new Set(upstream).size,3)
assert.equal(requests.length,6)
assert.equal(new Set(requests).size,6)
assert.equal(await out.innerText(),before)
assert.equal(await box.evaluate(el=>el.scrollWidth<=el.clientWidth),true)
assert.match(actual,/W14 .*NYG .*18\/2 .*\nLauf: 65 yd .*\nPassfang: 2\/2 .*24 yd .*1 TD/)
for(const id of ['12527','9753']){
  const p=reference.players.find(x=>x.sleeperId===id)
  const block=actual.split(p.name)[1].split('Zach')[0]
  for(const g of p.games){
    assert(block.includes('W'+g.week+' · '+(g.state==='NO_ROW'?'Keine Daten':g.opponent+' · '+g.rush_att+'/'+g.rec_tgt+' · Snaps '+(g.snapShare==null?'–':Math.round(100*g.snapShare)+' %'))))
  }
}
await button.click()
assert.equal(requests.length,6)
await c.locator('[data-compare-b]').selectOption('4147')
assert.equal(await box.innerText(),'')
assert.equal(requests.length,6)
// Deliberate failures on the second pair. No data from these mutations is retained.
for(const [url,rows] of inputs){
  if(url.includes('/2026/14?'))inputs.set(url,null)
  if(url.includes('/2026/15?')){
    rows.push(rows.find(x=>x.player_id==='12527'))
    rows.find(x=>x.player_id==='4147').stats.rec_tgt=0
  }
  if(url.includes('/2026/16?'))rows.find(x=>x.player_id==='12527').team='SEA'
}
await button.click()
await box.getByText(/Samaje Perine/).waitFor()
const check=await box.innerText()
assert.equal(check.match(/Zuordnung unklar/g)?.length,2)
assert.equal(check.match(/Quelle fehlt/g)?.length,2)
assert.match(check,/CAR · 3\/0/)
assert.match(check,/IND · 20\/4 · Snaps 72 % · RZ 8\/1/)
await w.selectOption('16')
await page.waitForTimeout(500)
assert.doesNotMatch(await box.innerText(),/W16|Samaje/)
assert.equal(requests.length,12)
assert.equal(upstream.length,6)
// Replay the real QB pair after the negative RB checks.
for(const meta of read(folder+'capture.json','70C470C3A3F1DDA200887FFAC6DD4AB538DCEA15B11223212A229B681DE80EAA')){
  if(meta.kind==='stats')inputs.set(meta.url,read(folder+meta.kind+meta.week+'.json',meta.sha256))
}
const recorded=read('../PITTI-W17-UsageCandidate-Package-20261228T070205Z/production-usage16.json','36866E50EB5E7F95EBB1AA6B769EE7B7929A7274E4C8F7BD4403613A51B04EBE')
assert.deepEqual(signature(recorded.events),signature(pending.events))
await w.selectOption('17')
await c.locator('[data-compare-a]').selectOption('7523')
await c.locator('[data-compare-b]').selectOption('13269')
assert.equal(requests.length,12)
const qbBefore=await out.innerText()
await button.click()
await box.getByText(/Trevor Lawrence/).waitFor()
const qb=await box.innerText()
console.log(qb)
assert.match(qb,/DAL .*Pass 12\/24 .*141 yd\nTD\/INT 2\/1 .*Lauf 4 .*20 yd/)
assert.match(qb,/TEN .*Pass 29\/35 .*241 yd\nTD\/INT \?\/\? .*Lauf 6 .*16 yd/)
assert.match(qb,/W15 .*Keine Daten/)
assert.equal(await box.evaluate(el=>el.scrollWidth<=el.clientWidth),true)
assert.equal(await out.innerText(),qbBefore)
assert.equal(requests.length,18)
assert.equal(upstream.length,9)
assert.equal(await c.locator('[data-compare-a] option[value="11562"]').count(),0)
const search=c.locator('[data-outside-search]'),second=c.locator('[data-compare-b]')
await l('#apiKey').evaluate(el=>el.value='offline-fixture')
async function findOutside(name,id){
  await search.fill(name)
  assert.equal(await second.locator('optgroup option[value="'+id+'"]').count(),1,await c.innerText())
  await second.selectOption(id)
  assert.match(await out.innerText(),/nicht im Ligakader/)
}
async function preview(){
  await out.locator('[data-compare-load]').click()
  await out.locator('[data-compare-load]:enabled').waitFor()
  assert.equal(await out.locator('[data-compare-preview]').count(),1,(await out.innerText())+calls.slice(-3)+errors)
  await out.locator('[data-compare-preview]').click()
  await out.getByText(/Sleeper\/Rotowire/).waitFor()
  console.log(await out.innerText())
}
const first=c.locator('[data-compare-a]'),flex=out.locator('[data-flex-load]')
const publicCalls=()=>calls.filter(x=>x.startsWith('/api/weekly-public-evidence?season=2026&week=17')).length
const fpCalls=()=>calls.filter(x=>x.startsWith('/api/fantasypros')).length
const fpBefore=fpCalls()
await first.selectOption('12492')
await second.selectOption('5844')
assert.equal(await flex.count(),0)
await second.selectOption('12527')
assert.equal(publicCalls(),0)
await flex.click()
await out.getByText(/Pat Bryant \(WR\): 10,93 Punkte/).waitFor()
assert.match(await out.innerText(),/Ashton Jeanty \(RB\): 13,18 Punkte/)
assert.equal(publicCalls(),1)
await findOutside('Estime','11579')
assert.doesNotMatch(await out.innerText(),/13,18 Punkte/)
await flex.click()
await out.getByText(/Audric Estime \(RB\): 6,03 Punkte/).waitFor()
assert.match(await out.innerText(),/Pat Bryant \(WR\): 10,93 Punkte/)
assert.equal(await c.evaluate(el=>el.scrollWidth<=el.clientWidth),true)
assert.equal(fpCalls(),fpBefore)
assert.equal(publicCalls(),1)
console.log(await out.innerText())
assert.equal(rosters.find(r=>r.players.includes('6804')).roster_id,10)
await search.fill('Love')
assert.equal(await second.locator('optgroup option[value="6804"]').count(),0)
await c.locator('[data-compare-a]').selectOption('13269')
await findOutside('Rattler','11562')
assert.equal(requests.length,18)
await preview()
assert.match(await out.innerText(),/Fernando Mendoza: 21,45 Punkte/)
assert.match(await out.innerText(),/Spencer Rattler: 16,21 Punkte/)
await button.click()
await box.getByText(/Spencer Rattler/).waitFor()
assert.match(await box.innerText(),/ARI .*Pass 18\/27 .*293 yd\nTD\/INT 3\/\? .*Lauf 1 .*8 yd/)
await c.locator('[data-compare-a]').selectOption('7523')
assert.match(await out.innerText(),/Trevor Lawrence: 19,28 Punkte/)
assert.equal(await c.evaluate(el=>el.scrollWidth<=el.clientWidth),true)
await c.locator('[data-compare-a]').selectOption('12527')
await findOutside('Estim\u00e9','11579')
await preview()
assert.match(await out.innerText(),/Ashton Jeanty: 13,18 Punkte/)
assert.match(await out.innerText(),/Audric Estime: 6,03 Punkte/)
await findOutside('Love','13287')
assert.match(await out.innerText(),/Jeremiyah Love: 8,92 Punkte/)
assert.equal(calls.filter(x=>x.startsWith('/api/weekly-public-evidence?season=2026&week=17')).length,1)
assert.equal(requests.length,24)
// Reuse the same six requests per manual comparison, including outside players.
async function production(left,right){
  await c.locator('[data-compare-a]').selectOption(left)
  if(right==='11579')await findOutside('Estime',right)
  else await second.selectOption(right)
  const old=requests.length,comparison=await out.innerText()
  await button.click()
  await box.getByText(new RegExp(directory.players[left].last_name)).waitFor()
  assert.equal(requests.length,old+6)
  assert.equal(await out.innerText(),comparison)
  assert.equal(await box.evaluate(el=>el.scrollWidth<=el.clientWidth),true)
  const text=await box.innerText()
  console.log(text)
  return text
}
const wr=await production('12492','6786')
assert.match(wr,/W16 .*BUF .*\nPassfang: 10\/11 .*131 yd .*1 TD/)
assert.match(wr,/W15 .*LV .*\nPassfang: 7\/9 .*84 yd .*1 TD/)
assert.match(wr,/W16 .*JAX .*\nPassfang: 4\/8 .*72 yd .*\u2013 TD/)
assert.match(wr,/W14 .*Bye/)
const rb=await production('12527','11579')
assert.match(rb,/W16 .*TEN .*19\/7 .*\nLauf: 101 yd .*1 TD\nPassfang: 6\/7 .*56 yd .*\u2013 TD/)
assert.match(rb,/W16 .*ARI .*\nLauf: 79 yd .*2 TD\nPassfang: 3\/3 .*8 yd/)
const te=await production('5844','6786')
assert.match(te,/W16 .*WAS .*\nPassfang: 6\/9 .*54 yd .*\u2013 TD/)
// Synthetic corrupt fields must not hide valid values in the same verified game.
const stats16=inputs.get('https://api.sleeper.app/stats/nfl/2026/16?season_type=regular')
Object.assign(stats16.find(x=>x.player_id==='12527').stats,{rec:8,rec_yd:2.5,rec_td:-1,rush_yd:-3,rush_td:20})
Object.assign(stats16.find(x=>x.player_id==='11579').stats,{rec:0,rec_yd:0,rec_td:1,rush_td:'2'})
const invalid=await production('12527','11579')
assert.match(invalid,/19\/7 .*\nLauf: -3 yd .* \u2013 TD\nPassfang: \u2013\/7 .* \u2013 yd .* \u2013 TD/)
assert.match(invalid,/Lauf: 79 yd .* \u2013 TD\nPassfang: 0\/3 .* 0 yd .* \u2013 TD/)
const defDirectory=read('../PITTI-W17-SkillForm-Package-20261228T1213Z/production-directory.json','ABAF34D43D17EE427F827D811A369D8ECB7AE922CA329AC6E3B30504F5A138BA')
const defs=['NO','SF'].map(id=>{
  assert.deepEqual(directory.players[id],defDirectory.players[id])
  return directory.players[id]
})
assert.deepEqual(await c.locator('[data-compare-a] option').evaluateAll(opts=>opts.map(o=>o.value).filter(id=>/^[A-Z]+$/.test(id)).sort()),['NO','SF'])
const scheduleCalls=()=>calls.filter(p=>p==='/api/nfl-week-context?season=2026&week=17').length
const schedulesBefore=scheduleCalls(),defButton=out.locator('[data-defense-load]')
const dst=await production('NO','SF')
assert.equal(scheduleCalls(),schedulesBefore)
async function checkDstPreview(){
  await defButton.click({timeout:3000})
  await out.getByText(/NO gegen ATL: 7,57 Punkte/).waitFor({timeout:3000})
  const result=await out.innerText()
  assert.match(result,/SF gegen PHI: 12,85 Punkte/)
  assert.match(result,/Sleeper[/]RotoWire W17/)
  assert.match(result,/Anbieterstandard, keine Ligawertung oder Startempfehlung/)
  assert.doesNotMatch(result,/Half-PPR| vorn/)
}
await checkDstPreview()
await checkDstPreview()
assert.equal(scheduleCalls(),schedulesBefore+1)
assert.equal(publicCalls(),1)
assert.match(dst,/New Orleans Saints\nW16 .*ARI .*Sacks 2 .*QB-Hits 6\nINT 3 .*Fumble-Recoveries 1\nZugelassen: 16 Pkt .*298 yd/)
assert.match(dst,/San Francisco 49ers\nW16 .*KC .*Sacks 1 .*QB-Hits 6\nINT 1 .*Fumble-Recoveries \u2013\nZugelassen: 20 Pkt .*299 yd/)
assert.match(dst,/W14 .*CAR .*Sacks 2 .*QB-Hits 5/)
assert.match(dst,/W15 .*LAC .*Sacks 4 .*QB-Hits 9/)
assert.doesNotMatch(dst,/Snaps|TD|Passfang/)
assert.equal(await out.locator('[data-compare-load]').count(),0)
await button.click()
assert.equal(requests.length,54)
assert.equal(await box.innerText(),dst)
const kickerButton=out.locator('[data-kicker-load]')
assert.equal(rosters.length,10)
assert.deepEqual(rosters.filter(r=>r.players.includes('5119')).map(r=>r.roster_id),[4])
assert.ok(rosters.every(r=>![...r.players,...(r.reserve||[]),...(r.taxi||[])].includes('7042')))
async function checkKickers(){
  const previous=[publicCalls(),scheduleCalls()]
  await first.selectOption('5119')
  await search.fill('Aubrey')
  assert.equal(await second.locator('[value="11533"]').count(),0)
  await findOutside('Bass','7042')
  assert.equal(await button.isDisabled(),true)
  assert.doesNotMatch(await out.innerText(),/9,44 Punkte/)
  await kickerButton.click({timeout:3000})
  await out.getByText(/Tyler Bass .BUF. gegen MIA: 9,44 Punkte/).waitFor({timeout:3000})
  const value=await out.innerText()
  assert.match(value,/Jason Sanders .NYJ. gegen MIN: 6,71 Punkte/)
  assert.match(value,/Sleeper[/]RotoWire W17/)
  assert.match(value,/Anbieterstandard, keine Ligawertung. Keine Start- oder Waiver-Empfehlung/)
  assert.equal(value.match(/Wetter noch nicht best.tigt/g)?.length,2)
  assert.doesNotMatch(value,/Half-PPR| vorn/)
  assert.deepEqual([publicCalls(),scheduleCalls()],previous)
  assert.ok(await out.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
}
await checkKickers()
const source=fs.readFileSync('app.js','utf8')
const wind=new Function(source.slice(source.indexOf('function kickerWind('),source.indexOf('function kickerPairReady('))+';return kickerWind')()
// Synthetic weather provenance only. The captured W17 schedule contains no forecast.
const kickoffAt=new Date(now+7200000).toISOString()
const wx={roof:'OUTDOOR',venue:'Test Field',homeTeam:'NYJ',awayTeam:'MIN',eventId:'123',kickoffAt,
  weather:{status:'VERIFIED',sourceId:'open_meteo',venueId:'1',coordinateSource:'https://en.wikipedia.org/wiki/Test_Field',
    teams:['MIN','NYJ'],eventId:'123',kickoffAt,forecastAt:kickoffAt,verifiedAt:now,expiresAt:now+3600000,windKmh:32}}
assert.equal(wind(wx,now),'Windprognose 32 km/h')
for(const bad of [{teams:['BUF','MIA']},{eventId:'321'},{expiresAt:now},{windKmh:null}])
  assert.doesNotMatch(wind({...wx,weather:{...wx.weather,...bad}},now),/km[/]h/)
const weekly=(await import('../weekly-evidence-v2.js')).default
const points=new Function('PittiWeeklyEvidenceV2','seasonDstTeam',source.slice(source.indexOf('function futureFlexPoints('),source.indexOf('function seasonDirectCompare('))+';return futureFlexPoints')(weekly,t=>t)
const {sleeperProjectionPayload}=read('../PITTI-W17-UsageCandidate-Package-20261228T070205Z/production-public-evidence17.json','2d5627e43cf879abb12e565ce03672dff6794247c8dfe4a1267065c6b5b0fab2')
const lane=weekly.sleeperProjectionLane(sleeperProjectionPayload,{season:2026,week:17,sleeperPlayers:directory.players,verifiedAt:now})
const verifyDefense=new Function('futureFlexPoints','seasonDstTeam',source.slice(source.indexOf('function defensePairPoints('),source.indexOf('async function compareDefenses('))+';return defensePairPoints')(points,t=>t)
const kickPair=['5119','7042'].map(id=>({p:{id,team:directory.players[id].team,pos:'K'}}))
const kicks=kickPair.map(({p})=>({...lane.records.find(r=>r.playerId===p.id),opponent:sleeperProjectionPayload.rows.find(r=>r.player_id===p.id).opponent}))
const kickCheck=special=>verifyDefense({special,started:now,until:now+60000},kickPair,[{opponent:'MIN'},{opponent:'MIA'}],2026,17,now,true)
assert.deepEqual(kickCheck(kicks),kicks)
for(const change of [{opponent:'ATL'},{playerId:'7042'},{team:'BUF'},{week:16},{sourceId:'other'}])
  assert.equal(kickCheck([{...kicks[0],...change},kicks[1]]),undefined)
const dp=defs.map(p=>({p:{id:p.team,team:p.team,pos:'DEF'}}))
const dr=dp.map(({p})=>({...lane.records.find(r=>r.playerId===p.id),opponent:sleeperProjectionPayload.rows.find(r=>r.player_id===p.id).opponent}))
const validateDefense=(special,time=now)=>verifyDefense({special,started:now,until:now+60000},dp,[{opponent:'ATL'},{opponent:'PHI'}],2026,17,time)
assert.deepEqual(validateDefense(dr),dr)
for(const change of [{playerId:'ATL'},{sleeperId:'SF'},{team:'SF'},{opponent:'PHI'},{opponent:null},{week:16},{position:'K'}])
  assert.equal(validateDefense([{...dr[0],...change},dr[1]]),undefined)
for(const rows of [[dr[0]],[...dr,dr[0]]])assert.equal(validateDefense(rows),undefined)
assert.equal(validateDefense(dr,now+60000),undefined)
const pair=['12492','12527'].map(id=>({p:{id,pos:directory.players[id].position,team:directory.players[id].team}}))
const [wrRow,rbRow]=pair.map(({p})=>lane.records.find(r=>r.playerId===p.id))
const checkPair=(records,time=now)=>points(records,pair,2026,17,time)
assert.deepEqual(checkPair([wrRow,rbRow]),[wrRow,rbRow])
assert.equal(checkPair([wrRow]),null)
assert.equal(checkPair([wrRow,rbRow],rbRow.expiresAt),null)
for(const change of [{playerId:'999'},{sleeperId:'999'},{team:'DEN'},{position:'WR'},{week:16},{season:2025},{sourceId:'fantasypros'},{verifiedAt:now-1}])
  assert.equal(checkPair([wrRow,{...rbRow,...change}]),null)
const eligible=new Function('seasonSlotEligible','seasonCompareFutureWeeks','seasonLiveAuthority','seasonRosterAuthority',
  source.slice(source.indexOf('function futureFlexEligible('),source.indexOf('function futureFlexPoints('))+';return futureFlexEligible')(
  ()=>true,()=>[16,17],()=>true,()=>true)
const own=pair.map(({p})=>({p:{...p,name:directory.players[p.id].full_name},seasonStatus:'ACTIVE'}))
function slots(roster_positions,week=17,players=directory.players){
  const season={league:{roster_positions}}
  return eligible({season,context:{season:2026,week:16},now,live:true},...own,week,{season,players,seasonRows:own})
}
assert.equal(slots(['WRRB_FLEX']),true)
assert.equal(slots(['FLEX']),true)
assert.equal(slots(['RB','WR','REC_FLEX','SUPER_FLEX']),false)
assert.equal(slots(['FLEX'],16),false)
assert.equal(slots(['FLEX'],17,{...directory.players,'12492':directory.players['12527']}),false)
const weekRows=new Function(source.slice(source.indexOf('function recentUsageWeek('),source.indexOf('async function recentUsageSource('))+';return recentUsageWeek')()
const no=stats16.find(r=>r.player_id==='NO')
const checkDefense=(rows,schedule=pending)=>weekRows(2026,16,defs,schedule,rows,now)[0]
for(const bad of [{team:'SF'},{player:null},{player:{...no.player,last_name:'49ers'}},{week:15},{opponent:'KC'}])
  assert.equal(checkDefense([{...no,...bad}]),'Zuordnung unklar')
assert.equal(checkDefense([no,no]),'Zuordnung unklar')
const ambiguous=structuredClone(pending)
ambiguous.events.find(e=>e.competitions[0].competitors.some(x=>x.team.abbreviation==='NO')).competitions[0].status.type.completed=false
assert.equal(checkDefense([no],ambiguous),'Nicht final')
const missing=checkDefense([{...no,stats:{gp:1,sack:0,int:-1,qb_hit:2.5,pts_allow_0:1,td:8}}])
assert.match(missing,/Sacks 0 .*QB-Hits \u2013\nINT \u2013 .*Fumble-Recoveries \u2013\nZugelassen: \u2013 Pkt .* \u2013 yd/)
await c.locator('[data-compare-a]').selectOption('12527')
await findOutside('Love','13287')
await page.clock.setFixedTime(new Date(now+301000))
await search.fill('Rattler')
assert.equal(await second.locator('optgroup').count(),0)
assert.doesNotMatch(await out.innerText(),/Jeremiyah Love|8,92 Punkte/)
assert.equal(requests.length,54)
assert.deepEqual(errors,[])
{
// Simulate rollover only. Same captured schedule, roster and provider response.
liveWeek=17
await page.clock.setFixedTime(new Date(now))
await page.evaluate(()=>localStorage.clear())
await page.reload()
await tab('roster')
await page.waitForFunction(()=>JSON.parse(localStorage.getItem('pitti.game-context.v1.current'))?.games?.length===16)
if(!(await c.evaluate(e=>e.open)))await c.locator('summary').click()
assert.equal(await w.inputValue(),'17')
const before=publicCalls()
await first.selectOption('12492')
await second.selectOption('12527')
assert.equal(publicCalls(),before)
await flex.click({timeout:3000})
await out.getByText(/Pat Bryant \(WR\): 10,93 Punkte/).waitFor({timeout:3000})
assert.match(await out.innerText(),/Ashton Jeanty \(RB\): 13,18 Punkte/)
await flex.click()
assert.equal(publicCalls(),before+1)
const raw=out.locator('[data-position-load]')
await first.selectOption('13269')
await findOutside('Rattler','11562')
assert.match(await out.innerText(),/Spencer Rattler: 16,21 Punkte/)
assert.equal(await raw.count(),0)
await second.selectOption('7523')
assert.equal(await raw.count(),0)
assert.match(await out.innerText(),/Fernando Mendoza vorn/)
// Remove decision evidence only in this isolated replay. Keep the FLEX response.
await page.evaluate(()=>{localStorage.removeItem('pitti.weekly-evidence.v2.current');localStorage.removeItem('v190_seasonEvidence')})
await second.dispatchEvent('change')
await raw.click({timeout:3000})
assert.match(await out.innerText(),/Trevor Lawrence .QB.: 19,28 Punkte/)
await findOutside('Rattler','11562')
assert.doesNotMatch(await out.innerText(),/19,28 Punkte/)
await raw.click({timeout:3000})
const text=await out.innerText()
assert.match(text,/Spencer Rattler .QB.: 16,21 Punkte/)
assert.match(text,/Fernando Mendoza .QB.: 21,45 Punkte/)
assert.match(text,/Sleeper[/]RotoWire W17 .*Half-PPR, vorl.ufig/)
assert.match(text,/QB-Startrolle offen/)
assert.doesNotMatch(text,/ vorn|Tendenz zu/)
assert.equal(publicCalls(),before+1)
assert.equal(await page.evaluate(()=>localStorage.getItem('pitti.weekly-evidence.v2.current')),null)
await search.fill('Love')
assert.equal(await second.locator('optgroup option[value="6804"]').count(),0)
await first.selectOption('12492')
await second.selectOption('12527')
const cacheKey='pitti.game-context.v1.current'
const snap=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),cacheKey)
await checkKickers()
for(const team of ['NYJ','BUF'])for(const change of [{gameState:'LIVE'},{gameState:'FINAL'},{flexScheduled:undefined},{kickoffAt:new Date(now).toISOString()}]){
  const copy=structuredClone(snap)
  Object.assign(copy.games.find(g=>[g.homeTeam,g.awayTeam].includes(team)),change)
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[cacheKey,copy])
  await second.dispatchEvent('change')
  assert.equal(await kickerButton.count(),0)
  assert.doesNotMatch(await out.innerText(),/6,71 Punkte|9,44 Punkte/)
}
await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[cacheKey,snap])
const scheduledBefore=scheduleCalls()
await first.selectOption('NO')
await second.selectOption('SF')
await checkDstPreview()
assert.equal(scheduleCalls(),scheduledBefore)
assert.equal(publicCalls(),before+1)
for(const team of ['NO','SF'])for(const change of [{gameState:'LIVE'},{gameState:'FINAL'},{flexScheduled:undefined},{kickoffAt:new Date(now).toISOString()}]){
  const copy=structuredClone(snap)
  Object.assign(copy.games.find(g=>[g.homeTeam,g.awayTeam].includes(team)),change)
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[cacheKey,copy])
  await second.dispatchEvent('change')
  assert.equal(await defButton.count(),0)
  assert.doesNotMatch(await out.innerText(),/7,57 Punkte|12,85 Punkte/)
}
await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[cacheKey,snap])
await first.selectOption('12492')
await second.selectOption('12527')
await import(pathToFileURL(resolve('game-context-v1.js')))
const equivalent=new Function(source.slice(source.indexOf('function seasonGameContextEquivalent('),source.indexOf('async function refreshSeasonGameContext('))+';return seasonGameContextEquivalent')()
const later=structuredClone(snap)
for(const item of [later,...later.games]){item.verifiedAt+=1000;item.expiresAt+=1000}
const same=(a,b)=>equivalent(a,b,{season:2026,week:17},now+1000)
assert.equal(same(snap,later),true)
const unknown=structuredClone(snap)
assert.equal(later.games[0].flexScheduled,true)
delete later.games[0].flexScheduled
assert.equal(same(snap,later),false)
delete unknown.games[0].flexScheduled
assert.equal(same(unknown,later),true)
for(const team of ['DEN','LV'])for(const change of [{gameState:'LIVE'},{gameState:'FINAL'},{flexScheduled:false},{flexScheduled:undefined},{gameState:null},{kickoffAt:new Date(now).toISOString()}]){
  const copy=structuredClone(snap)
  Object.assign(copy.games.find(g=>[g.homeTeam,g.awayTeam].includes(team)),change)
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[cacheKey,copy])
  await second.dispatchEvent('change')
  assert.equal(await flex.count(),0)
  assert.doesNotMatch(await out.innerText(),/10,93 Punkte|13,18 Punkte/)
}
assert.equal(publicCalls(),before+1)
await first.selectOption('13269')
await findOutside('Rattler','11562')
for(const team of ['LV','NO'])for(const change of [{gameState:'LIVE'},{gameState:'FINAL'},{flexScheduled:undefined},{kickoffAt:new Date(now).toISOString()}]){
  const copy=structuredClone(snap)
  Object.assign(copy.games.find(g=>[g.homeTeam,g.awayTeam].includes(team)),change)
  await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[cacheKey,copy])
  await second.dispatchEvent('change')
  assert.equal(await raw.count(),0)
}
await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[cacheKey,snap])
await page.clock.setFixedTime(new Date(now+61000))
await second.dispatchEvent('change')
assert.equal(publicCalls(),before+1)
await raw.click({timeout:3000})
await out.getByText(/Spencer Rattler .QB.: 16,21 Punkte/).waitFor({timeout:3000})
assert.equal(publicCalls(),before+2)
await page.clock.setFixedTime(new Date(now+301000))
await second.dispatchEvent('change')
assert.equal(await raw.count(),0)
// Simulated OUT in the canonical directory, even though search rows omit availability.
directory.players['11562'].injury_status='Out'
await page.evaluate(()=>caches.delete('pitti-player-directory-v1'))
await page.clock.setFixedTime(new Date(now))
await page.evaluate(()=>localStorage.clear())
await page.reload()
await tab('roster')
await page.waitForFunction(()=>JSON.parse(localStorage.getItem('pitti.game-context.v1.current'))?.games?.length===16)
if(!(await c.evaluate(e=>e.open)))await c.locator('summary').click()
await first.selectOption('13269')
await second.selectOption('7523')
await page.evaluate(()=>{localStorage.removeItem('pitti.weekly-evidence.v2.current');localStorage.removeItem('v190_seasonEvidence')})
await second.dispatchEvent('change')
assert.equal(await raw.count(),1)
await findOutside('Rattler','11562')
assert.equal(await raw.count(),0)
}
assert.deepEqual(errors,[])
// Only the local delivery of the earlier projection rows is simulated, never their provider revision.
weatherMode=true
await page.clock.setFixedTime(new Date(replayTime))
await page.evaluate(async()=>{localStorage.clear();await caches.delete('pitti-player-directory-v1')})
await page.reload()
await tab('roster')
await page.waitForFunction(()=>JSON.parse(localStorage.getItem('pitti.game-context.v1.current'))?.games?.length===16)
if(!(await c.evaluate(e=>e.open)))await c.locator('summary').click()
await first.selectOption('5119')
await findOutside('Bass','7042')
await kickerButton.click({timeout:3000})
await out.getByText(/Tyler Bass .BUF. gegen MIA/).waitFor({timeout:3000})
const renderedWind=await out.innerText()
console.log('Offline weather, simulated projection transport',renderedWind)
assert.match(renderedWind,/Jason Sanders .NYJ. gegen MIN: [^\n]+\nWindprognose 13,7 km\/h .*B\u00f6en 23,4 km\/h/)
assert.match(renderedWind,/Tyler Bass .BUF. gegen MIA: [^\n]+\nWindprognose 15,9 km\/h .*B\u00f6en 15,8 km\/h/)
assert.ok(await out.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
for(const change of [{kickoffAt:'2027-01-03T19:00Z'},{forecastAt:'2027-01-03T20:00Z'}]){
  assert.doesNotMatch(wind({roof:'OUTDOOR',venue:'Hard Rock Stadium',...replay.weather,homeTeam:'MIA',awayTeam:'BUF',weather:{...replay.weather,...change}},replayTime),/km\/h/)
}
assert.deepEqual(errors,[])
console.log('PASS 390px')
}finally{await browser.close()}
