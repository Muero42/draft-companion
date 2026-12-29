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
const files={},raw={}
for(const x of read(proof+'capture.json','2D3F59C01173AFF8F900043F9593F82E0B0D33C525AD9F22B21B3EC833CBAB60'))if(['league.json','rosters.json','directory.json','schedule.json'].includes(x.file))files[x.file]=read(proof+x.file,x.sha256)
const league=files['league.json'],rosters=files['rosters.json'],directory=files['directory.json'],schedule=files['schedule.json']
assert.equal(league.league_id,a.leagueId);assert.equal(league.settings.leg,16);assert.equal(a.rosterId,4);assert.equal(rosters.find(x=>x.roster_id===4).owner_id,a.userId)
const origin='http://127.0.0.1:39125',now=Date.parse('2026-12-29T10:30Z')
const {default:worker}=await import('../_worker.js')
const run=(path,method='GET')=>worker.fetch(new Request(origin+path,{method}),{})

const dir='../PITTI-W17-PlayerRank-20261229T0850Z/'
read(dir+'W17-player-rank-comparison.json','68847338AF0D9FFC394B4DDEBA2F53E5B662893C552E3369A52BDC5A188ABF48')
const players=read('../PITTI-W17-CloudEvidence-20261229T0431Z/directory.json','c588b42778fa07d9df706a2731ccbbeb0fe11d9474a374cb8938f80f0d3f4f71')
const pages=new Map(read(dir+'capture.json','8B0B4857F346761EEDFE5B1FDE228B68C3EFFC31591F557CC4B0CF3D5722C797')
  .map(r=>[r.url,{...r,body:read(dir+r.name+'.html',r.bodySha256)}]))
const kd='../PITTI-W17-PlayerRank-Additional-20261229T0930Z/',dd='../PITTI-W17-DefenseProfiles-20261229T1004Z/',cd='../PITTI-W17-ExpertCoverage-20261229T1000Z/'
const cov=read(cd+'coverage17.json','720D52B8C7D396DF391A2ACC70C047C6CF4B56D066472E3E54439805E5B222C2')
const src=cov.sources.find(x=>x.file==='dalton-del-don-DST.html')
const links=read(cd+src.file,src.sha256).toString()
const ds=read(dd+'capture.json','5342AC2229954F538C85C4AF72DB484A29EE2D4281EB866FB7705F13C714CCE6')
const ks=read(kd+'capture-corrected.json','9AC4B94E3A1A74A4F3ECD47BB242770D60CFCB5DB8D8C85888C298C9D375DB88').filter(x=>['jason-sanders','tyler-bass','jason-myers','tyler-loop'].includes(x.name))
for(const r of [...ds,...ks]){
 assert.equal(r.result,'200 '+r.url)
 pages.set(r.url,{...r,body:read((ds.includes(r)?dd:kd)+r.name+'.html',r.bodySha256)})
}
const teams=cov.direct.filter(x=>x.file===src.file)
assert.equal(teams.length,32)
const workerSource=fs.readFileSync('_worker.js','utf8')
for(const t of teams){
 const slug=links.match(new RegExp('href="/nfl/teams/([a-z-]+-defense)[.]php">'+t.name+'</a>'))[1]
 assert(workerSource.includes(t.team+": ['"+t.name+"','"+slug+"']"))
}
const flexDir='../PITTI-W17-Flex-20261229T1028Z/'
const reference=read(flexDir+'flex17.json','DA496EF657558D2207807B5CC1C2AC50EE7FAD313582D115AF6D2E54601083F7')
const fixture=read(flexDir+'capture.json','AD55680359C7C38AB6263BA51E86B5FF4BDAA0F1404BC04C2F609D2142C611BA').slice(0,3)
for(const r of fixture)pages.set(r.url,{...r,body:read(flexDir+r.file,r.sha256)})
const flexURLs=[]
let browserFlex=0
let callsFP=0,transform=x=>x
globalThis.fetch=async(url,options)=>{
  callsFP++
  if(url.includes('position=FLX'))flexURLs.push(url)
  assert.equal(options.redirect,'manual')
  const r=pages.get(url)
  assert(r)
  return Object.defineProperty(new Response(transform(r.body.toString())),'url',{value:r.result.slice(4)})
}
const endpoint='/api/profile-ranks?season=2026&week=17&position=QB&name='
const query=endpoint+'Trevor+Lawrence'
assert.equal((await run(query,'POST')).status,405)
assert.equal((await run(query+'&url=x')).status,400)
assert.equal(callsFP,0)
assert.equal((await run(query)).status,200)
for(const bad of [query.replace('2026','2025'),query.replace('17','16'),query.replace('QB','RB'),endpoint+'Tyrone+Tracy'])assert.equal((await run(bad)).status,502)
for(const [old,value] of [['fp-player-name="Trevor','fp-player-name="Other'],['QB #6</td><td>','RB #6</td><td>'],['Half PPR</option>','PPR</option>']]){
  transform=x=>x.replaceAll(old,value)
  assert.equal((await run(old.startsWith('Half')?endpoint.replace('QB','WR')+'Christian+Watson':query)).status,502)
}
transform=x=>x
const defense=endpoint.replace('QB','DST')+'San+Francisco+49ers&team=SF'
const beforeBad=callsFP
assert.equal((await run(defense.replace('team=SF','team=NO'))).status,400)
assert.equal(callsFP,beforeBad)
assert.equal((await run(defense.replace('17','16'))).status,502)
for(const [name,team] of [['Buffalo+Bills','BUF'],['Cleveland+Browns','CLE']]){
 assert.equal((await run(endpoint.replace('QB','DST')+name+'&team='+team)).status,200)
}
transform=x=>x.replace("scoring:'STD'","scoring:'HALF'")
assert.equal((await run(endpoint.replace('QB','K')+'Jason+Sanders')).status,502)
transform=x=>x
callsFP=0
// Simulated current week and transport clock. No publication times inferred.
const liveWeek=17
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

 if(u.origin===origin&&['/api/profile-ranks','/api/flex-ranks'].includes(p)){
   if(p==='/api/flex-ranks')browserFlex++
   const clock=Date.now
   let reply
   try{Date.now=()=>now;reply=await run(p+u.search)}finally{Date.now=clock}
   return r.fulfill({status:reply.status,json:await reply.json()})
 }
 if(u.origin===origin&&RUNTIME_FILES.includes(f))return r.fulfill({path:base+f,contentType:f.endsWith('js')?'text/javascript':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css':'application/octet-stream'})
 if(u.origin===origin){
 calls.push(decodeURIComponent(p+u.search))
 if(p==='/api/season-players')return r.fulfill({json:players})
 if(p==='/api/nfl-week-context'&&u.searchParams.get('week')==='17')return r.fulfill({json:{events:schedule.events,season:2026,week:17,sourceUrl:'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=17'}})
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

await page.waitForFunction(()=>JSON.parse(localStorage.getItem('pitti.game-context.v1.current'))?.games?.length===16)
const btn=c.locator('[data-profile-load]'),result=c.locator('[data-profile-result]')
assert.equal(await btn.count(),1)
for(const [id,ranks] of [['7523',[6,5,10]],['13269',[9,11,14]],['8167',[6,8,5]],['12501',[5,5,6]],['4147',[29,34,36]],['6786',[38,3,null]]]){
 const before=callsFP
 await c.locator('[data-compare-a]').selectOption(id)
 assert.equal(await result.innerText(),'')
 assert.equal(callsFP,before)
 await btn.click()
 await page.waitForFunction(()=>!document.querySelector('[data-profile-load]').disabled)
 const text=await result.innerText()
 console.log(text)
 assert.equal(callsFP,before+1)
 const player=players.players[id]
 assert(text.includes(player.full_name))
 for(const [i,name] of ['Dalton Del Don','Ryan Weisse','Pat Fitzmaurice'].entries()){
   if(ranks[i])assert(text.includes(name+' '+player.position+' #'+ranks[i]))
   else assert(!text.includes(name))
 }
 assert(await result.evaluate(e=>e.scrollWidth<=e.clientWidth&&e.getBoundingClientRect().right<=390))
}

const side=c.locator('[data-profile-side]'),first=c.locator('[data-compare-a]'),second=c.locator('[data-compare-b]')
async function verifySpecial(id,ranks){
 const before=callsFP
 await btn.click()
 await page.waitForFunction(()=>!document.querySelector('[data-profile-load]').disabled)
 const text=await result.innerText(),p=players.players[id],pos=p.position==='DEF'?'DST':'K'
 console.log(text)
 assert.equal(callsFP,before+1)
 assert(text.includes(p.first_name+' '+p.last_name)&&text.includes('Positionsränge (STD), keine Ligawertung oder Projektion'))
 for(const [i,name] of ['Dalton Del Don','Ryan Weisse','Pat Fitzmaurice'].entries())assert(text.includes(name+' '+pos+' #'+ranks[i]+' ·'))
 assert(await result.evaluate(e=>e.scrollWidth<=e.clientWidth&&e.getBoundingClientRect().right<=390))
}
const beforeSpecial=callsFP
await first.selectOption('5119')
await c.locator('[data-outside-search]').fill('Bass')
await second.selectOption('7042')
assert.equal(callsFP,beforeSpecial)
await verifySpecial('5119',[20,12,5])
await side.selectOption('b')
await verifySpecial('7042',[2,1,3])
await first.selectOption('SF')
await second.selectOption('NO')
await verifySpecial('NO',[9,9,3])
await side.selectOption('a')
await verifySpecial('SF',[2,4,2])
transform=x=>x.replace('PHI @ <b>SF</b>','MIN @ <b>SF</b>')
await btn.click()
await page.waitForFunction(()=>!document.querySelector('[data-profile-load]').disabled)
assert.match(await result.innerText(),/nicht verfügbar/)
assert.equal(callsFP,beforeSpecial+5)
const flexButton=c.locator('[data-flex-ranks]'),flexResult=c.locator('[data-flex-rank-result]')
assert.equal(browserFlex,0)
assert.equal(flexURLs.length,0)
assert(await flexButton.isHidden())
async function clickFlex(){
 const before=browserFlex,fp=callsFP
 await flexButton.click()
 await page.waitForFunction(()=>!document.querySelector('[data-flex-ranks]').disabled)
 assert.equal(browserFlex,before+1)
 assert.equal(callsFP,fp+3)
 assert.deepEqual(flexURLs.splice(0).sort(),fixture.map(x=>x.url).sort())
 return flexResult.innerText()
}
transform=x=>x
for(const [a,b] of [['9753','8167'],['12527','12501'],['9753','5844'],['12527','6786']]){
 const before=callsFP
 await first.selectOption(a)
 await second.selectOption(b)
 assert.equal(await flexResult.innerText(),'')
 assert.equal(callsFP,before)
 const text=await clickFlex()
 console.log(text)
 assert.match(text,/FLEX Half-PPR/)
 assert.doesNotMatch(text,/Erickson/)
 for(const [i,expert] of reference.columns.slice(0,3).entries()){
   const line=await flexResult.locator('p').nth(i).innerText()
   assert(line.includes(expert))
   for(const id of [a,b]){
     const ref=reference.summary.find(x=>x.sleeperId===id)
     const rank=ref.ranks[i]
     assert(line.split('\n').includes(ref.name+' '+(rank?'#'+rank:'nicht verfügbar')),line)
   }
 }
 assert(await flexResult.evaluate(e=>e.scrollWidth<=e.clientWidth&&e.getBoundingClientRect().right<=390))
}
await second.selectOption('12501')
for(const [old,bad] of [['Week 17</option>','Week 16</option>'],['2026 FLEX','2025 FLEX'],['Half PPR Scoring','PPR Scoring'],['Ashton Jeanty','Other Player'],[' at  ARI',' at  MIN'],['>Rank</th>','>ECR</th>']]){
 transform=x=>x.replaceAll(old,bad)
 const text=await clickFlex()
 assert(!text.includes('Ashton Jeanty #')&&text.includes('nicht verfügbar'),old+' '+text)
}
assert.deepEqual(errors,[])
console.log('390px offline profile ranks PASS')
}finally{await browser.close()}
