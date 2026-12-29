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
const normal=read('../PITTI-W17-UsageCandidate-Package-20261228T061308Z/preview-existing-context16.json','D2480D3924A779BB262F0C9F95E11946E9A7432896F5419BED485F8A7B446D84')
let liveWeek=17,offline=false
const {chromium}=createRequire(resolve('../PITTI-Codex/package.json'))('playwright')
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']})
const pkg='../PITTI-RosterKickoff-Package-20261229T1213Z/'
const current=read(pkg+'league-current.json','F457F7F6DC5B1666368EF1E805486195EA0070BF0047F9C85D0187AF94CFBEB8')
const directory=read(pkg+'preview-directory-current.json','A4AE40FA19EB23AC1A36661B021A81A083F4DC529E3A5AF8C2A2B24575EF0591')
const preview=read(pkg+'preview-game-real17.json','AE7B24B11F1C25262B496DAF36E713DF48EBE9ABE4D75485543A3F1E8BE3044F')
assert.equal(current.league_id,a.leagueId)
assert.equal(current.settings.leg,16)
let delayed=false,release
const pending=new Promise(resolve=>{release=resolve})
const errors=[],calls=[]
try{
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,serviceWorkers:'block'})
page.setDefaultTimeout(7500)
page.on('pageerror',e=>errors.push(e.message))
await page.clock.setFixedTime(new Date(now))
await page.addInitScript(({leagueId,userId})=>{Object.defineProperty(navigator,'onLine',{get:()=>true});localStorage.setItem('v118_seasonLeagueId',leagueId);localStorage.setItem('v118_seasonUserId',userId)},{leagueId:a.leagueId,userId:a.userId})
await page.route('**/*',async r=>{
 const u=new URL(r.request().url()),p=u.pathname,f=p==='/'?'index.html':p.slice(1)
 if(u.origin===origin&&RUNTIME_FILES.includes(f))return r.fulfill({path:base+f,contentType:f.endsWith('js')?'text/javascript':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'application/octet-stream'})
 if(u.origin===origin){
 calls.push(decodeURIComponent(p+u.search))
 if(delayed&&p==='/api/season-players')return r.fulfill({json:directory})
 if(delayed&&p==='/api/nfl-week-context'){
   if(u.searchParams.get('week')!=='17')return r.abort()
   await pending
   return r.fulfill({json:preview})
 }
 if(p==='/api/season-players')return r.fulfill({json:players})
 if(p==='/api/nfl-week-context'&&offline)return r.abort()
 if(p==='/api/nfl-week-context'&&u.searchParams.get('week')==='16')return r.fulfill({json:normal})
 if(p==='/api/nfl-week-context'&&u.searchParams.get('week')==='17')return r.fulfill({json:{events:schedule.events,season:2026,week:17,sourceUrl:'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=17'}})
 if(p==='/api/fantasypros')return r.fulfill({json:{players:[]}})
 }
 if(u.hostname==='api.sleeper.app'){
 if(delayed&&p.endsWith('/'+a.leagueId))return r.fulfill({json:current,headers:{'access-control-allow-origin':'*'}})
 const json=p.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week:liveWeek}:p.endsWith('/rosters')?rosters:p.endsWith('/users')?users:p.endsWith('/'+a.leagueId)?{...league,settings:{...league.settings,leg:liveWeek}}:[]
 return r.fulfill({json,headers:{'access-control-allow-origin':'*'}})}
 return r.abort()
})
await page.goto(origin)
const l=s=>page.locator(s),tab=x=>l('[data-workspace-target="'+x+'"]').click()
await tab('roster')
await page.waitForFunction(()=>JSON.parse(localStorage.getItem('pitti.game-context.v1.current'))?.games?.length===16)
const card=name=>l('article.roster-decision-card[aria-label="'+name+'"] .roster-kickoff')
await page.waitForFunction(()=>document.querySelector('.roster-kickoff')?.textContent.includes('Berlin'))
for(const [name,date] of [['Pat Bryant',/Mo.*04.01.*02:20/],['Christian Watson',/Di.*05.01.*02:15/],['Matthew Golden',/Di.*05.01.*02:15/]]){
 const label=await card(name).innerText()
 console.log(name,label)
 assert.match(label,date)
 assert.match(label,/W17.*Berlin.*geplant/)
}
assert(await page.evaluate(()=>document.documentElement.scrollWidth<=390))
const key='pitti.game-context.v1.current'
const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
async function reopen(snapshot){
 await page.evaluate(([k,s])=>{localStorage.clear();if(s)localStorage.setItem(k,JSON.stringify(s))},[key,snapshot])
 await page.reload()
 await tab('roster')
 await card('Pat Bryant').waitFor()
}
offline=true
for(const invalid of [{...saved,week:16},{...saved,expiresAt:now-1}]){
 await reopen(invalid)
 assert.equal(await card('Pat Bryant').innerText(),'Anstoß unbekannt')
}
offline=false
liveWeek=16
await reopen(null)
await page.waitForFunction(()=>[...document.querySelectorAll('.roster-kickoff')].some(e=>e.textContent.includes('beendet')))
assert.match(await card('Pat Bryant').innerText(),/W16.*beendet/)
// Isolate in-progress status on the same already-started W16 kickoffs.
for(const event of normal.events){
 if(event.status.type.completed)for(const obj of [event,event.competitions[0]])obj.status.type={name:'STATUS_IN_PROGRESS',state:'in',completed:false}
}
await reopen(null)
await page.waitForFunction(()=>[...document.querySelectorAll('.roster-kickoff')].some(e=>e.textContent.includes('läuft')))
assert.match(await card('Pat Bryant').innerText(),/W16.*läuft/)
console.log('390px W17, wrong week, expired, W16 final and simulated live PASS')
// Real preview payloads. Simulate NFL week 17 arriving before the schedule.
liveWeek=17
delayed=true
await page.clock.setFixedTime(new Date('2026-12-29T12:24:00Z'))
await reopen(null)
const compare=l('[data-season-direct-compare]')
await compare.locator('summary').click()
assert.equal(await card('Pat Bryant').innerText(),'Anstoß unbekannt')
release()
await page.waitForFunction(()=>document.querySelectorAll('.roster-kickoff').length===16&&
 [...document.querySelectorAll('.roster-kickoff')].every(e=>e.textContent.includes('W17')))
assert.match(await card('Pat Bryant').innerText(),/Mo.*02:20/)
assert.match(await card('Christian Watson').innerText(),/Di.*02:15/)
assert(await compare.evaluate(el=>el.open))
console.log('Delayed preview schedule, 16/16 W17, comparison stays open PASS')
assert.deepEqual(errors,[])
}finally{await browser.close()}
