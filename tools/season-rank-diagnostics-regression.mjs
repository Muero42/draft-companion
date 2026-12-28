// Optional argument: pinned W17 RankCapture-20261228T053856Z folder.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import worker from '../_worker.js'

const folder=process.argv[2],origin='https://www.fantasypros.com/nfl/rankings/half-point-ppr-'
const route='https://local.invalid/api/weekly-public-evidence?season=2026&week=17'
const url=p=>origin+p.toLowerCase()+'.php?week=17'
const positions=['RB','WR','TE']
function pinned(file,pin){
  const bytes=readFileSync(join(folder,file))
  assert.equal(createHash('sha256').update(bytes).digest('hex'),pin.toLowerCase())
  return bytes.toString()
}
async function check(reply){
  const calls=[]
  globalThis.fetch=async(u,options)=>{
    calls.push(u)
    if(u==='https://api.sleeper.app/projections/nfl/2026/17?season_type=regular')return Response.json([])
    assert.equal(options.redirect,'manual')
    return reply(u)
  }
  const result=await (await worker.fetch(new Request(route),{})).json()
  assert.equal(calls.length,4)
  assert(positions.every(p=>calls.includes(url(p))))
  return result
}
const saved=globalThis.fetch
try{
  if(folder){
    const manifest=JSON.parse(pinned('capture.json','b958720bae6ecf675f4e37c33ff0d59538bfe8c5f7548b7fbab2b7b05b58b259'))
    const data=await check(u=>{
      const m=manifest.find(x=>x.url===u)
      return new Response(pinned(m.pos+'.html',m.sha256))
    })
    assert.deepEqual(data.rankDiagnostics,{})
    assert.deepEqual(positions.map(p=>data.rankingPayloads[p].players.length),[58,70,35])
    assert(positions.every(p=>data.rankingPayloads[p].publicWeeklySource===true))
  }
  const valid={sport:'NFL',ranking_type_name:'weekly',year:2026,week:17,position_id:'RB',scoring:'HALF',players:[{}]}
  for(const [stage,reply] of [
    ['FETCH_EXCEPTION',()=>{throw Error('private')}],
    ['HTTP_403',()=>new Response('private',{status:403})],
    ['REDIRECT_UNVERIFIED',()=>Response.redirect('https://other.invalid/private')],
    ['REDIRECT_SAME_ROUTE',u=>Response.redirect(u)],
    ['PARSE_FAILED',()=>new Response('private')],
    ...Object.entries({SEASON_MISMATCH:{year:2025},WEEK_MISMATCH:{week:16},POSITION_MISMATCH:{position_id:'QB'},
      SCORING_MISMATCH:{scoring:'STD'},NO_PLAYERS:{players:[]}}).map(([key,change])=>
      [key,()=>new Response('var ecrData = '+JSON.stringify({...valid,...change})+';')])
  ]){
    const result=await check(reply)
    assert.equal(result.rankDiagnostics.RB,stage)
    assert.deepEqual(result.rankingPayloads,{})
    assert(!JSON.stringify(result).includes('private'))
  }
  console.log('PASS public rank diagnostics',folder?'W17 RB58 WR70 TE35':'synthetic')
}finally{globalThis.fetch=saved}
