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
for(const x of read(proof+'capture.json','2D3F59C01173AFF8F900043F9593F82E0B0D33C525AD9F22B21B3EC833CBAB60'))if(['league.json','directory.json','rosters.json','schedule.json'].includes(x.file))files[x.file]=read(proof+x.file,x.sha256)
const league=files['league.json'],rosters=files['rosters.json'],directory=files['directory.json'],schedule=files['schedule.json']
assert.equal(league.league_id,a.leagueId);assert.equal(league.settings.leg,16);assert.equal(a.rosterId,4);assert.equal(rosters.find(x=>x.roster_id===4).owner_id,a.userId)
const origin='http://127.0.0.1:39125'
const folder='../PITTI-W17-STD-RankEvidence-20261228T0724Z/'
const captures=[
  read(folder+'qb.json','14B12F8EA8B3E1B2DA4545816600525292CD1039EECCE326D33BA70BD70133FA'),
  read(folder+'k.json','825B9AD336609F361A725930518C92A3D52CBCF778AC03ED486223EE2B492EC7'),
  read(folder+'dst.json','E2EB0BD3A73C66767C7A10ADC6DC128AA18DFB2782C5BD1E89AEC93F00A0F27A')
]
const now=Math.max(...captures.map(c=>c.verifiedAt))
const {default:worker}=await import('../_worker.js')
const api=createRequire(import.meta.url)('../weekly-evidence-v2.js')
const src=fs.readFileSync('app.js','utf8')
const ranks=(await import('node:vm')).runInNewContext(src.slice(src.indexOf('function publicPositionRanks('),src.indexOf('async function publicPositionClick('))+';publicPositionRanks',{PittiWeeklyEvidenceV2:api})
for(const x of captures){
  const check=(v,players=directory.players)=>ranks({lane:'PUBLIC_POSITION_STD',...v},2026,17,x.payload.position_id,players,now)
  const good=check(x)
  console.log(x.payload.position_id,good.length,good.filter(r=>['7523','13269','5119','NO','SF'].includes(r.id)).map(r=>[r.name,r.rank]))
  assert.equal(good.length,32)
  for(const change of [{week:'16'},{year:'2025'},{scoring:'HALF'},{position_id:'RB'},{last_updated_ts:1},{total_experts:3}]){
    assert.equal(check({...x,payload:{...x.payload,...change}}).length,0)
  }
  assert.equal(check({...x,verifiedAt:now-900001}).length,0)
  assert.equal(check({...x,sourceUrl:x.sourceUrl+'&week=16'}).length,0)
  const bad=structuredClone(x)
  bad.payload.players[1].player_id=bad.payload.players[0].player_id
  assert.equal(check(bad).length,0)
  const id=good[0].id
  assert(!check(x,{...directory.players,duplicate:{...directory.players[id],player_id:'duplicate'}}).some(r=>r.id===id))
}
const requests=[]
globalThis.fetch=async u=>{
  requests.push(u)
  const x=captures.find(x=>x.sourceUrl===u)
  assert(x)
  return Object.defineProperty(new Response('var ecrData = '+JSON.stringify(x.payload)+';'), 'url',{value:u})
}
Date.now=()=>now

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
 if(r.request().method()!=='GET'){errors.push('unexpected write');return r.abort()}
 if(u.origin===origin&&p==='/api/public-position'){
   const reply=await worker.fetch(new Request(u.href),{})
   return r.fulfill({status:reply.status,json:await reply.json()})
 }
 if(u.origin===origin&&RUNTIME_FILES.includes(f))return r.fulfill({path:base+f,contentType:f.endsWith('js')?'text/javascript':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'application/octet-stream'})
 if(u.origin===origin){
 calls.push(decodeURIComponent(p+u.search))
 if(p==='/api/season-players')return r.fulfill({json:directory})
 if(p==='/api/nfl-week-context'&&u.searchParams.get('week')==='17')return r.fulfill({json:{events:schedule.events,season:2026,week:17,sourceUrl:'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=17'}})
 if(p==='/api/fantasypros')return r.fulfill({json:{players:[]}})
 }
 if(u.hostname==='api.sleeper.app'){
 const json=p.endsWith('/state/nfl')?{season:'2026',season_type:'regular',week:16}:p.endsWith('/rosters')?rosters:p.endsWith('/users')?rosters.map(x=>({user_id:x.owner_id,display_name:x.owner_id===a.userId?a.displayName:'Fixture '+x.roster_id})):p.endsWith('/'+a.leagueId)?league:[]
 return r.fulfill({json,headers:{'access-control-allow-origin':'*'}})}
 return r.abort()
})
await page.goto(origin)
const l=s=>page.locator(s),tab=x=>l('[data-workspace-target="'+x+'"]').click()
await tab('roster')
const c=l('[data-season-direct-compare]'),w=c.locator('[data-compare-week]'),out=c.locator('[data-compare-output]')
await c.locator('summary').click()
await c.locator('[data-compare-a]').selectOption('7523')
await c.locator('[data-compare-b]').selectOption('13269')
const initial=await out.innerText()
assert.equal(await w.inputValue(),'16')
await w.selectOption('17')
await page.waitForTimeout(600)
const qb=c.locator('[data-std-load]'),ranksBox=c.locator('[data-std-result]')
assert.equal(requests.length,0)
const before=await out.innerText()
await qb.click()
await ranksBox.getByText(/Lawrence/).waitFor()
const text=await ranksBox.innerText()
console.log(text)
assert.match(text,/Lawrence · QB 5 · 2 Experten/)
assert.match(text,/Mendoza · QB 7 · 2 Experten/)
assert.equal(before,await out.innerText())
await qb.click()
assert.equal(requests.length,1)
await c.locator('[data-compare-b]').selectOption('12527')
assert.equal(await ranksBox.innerText(),'')
await l('#seasonComputeBtn').click()
await tab('waiver')
const list=l('#waiverList')
await list.locator('[data-std-load="17"]').click()
const special=list.locator('[data-std-result]')
await special.getByText(/Sanders/).waitFor()
const shown=await special.innerText()
console.log(shown)
assert.match(shown,/Sanders · K 8 · vorläufig · 1 Experte/)
assert.match(shown,/Saints · DST 2 · vorläufig · 1 Experte/)
assert.match(shown,/49ers · DST 4 · vorläufig · 1 Experte/)
assert.equal(requests.length,3)
assert.deepEqual(errors,[])
console.log('PASS 390px')
}finally{console.log(errors);await browser.close()}
