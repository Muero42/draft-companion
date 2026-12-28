import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import worker from '../_worker.js';
import evidence from '../weekly-evidence-v2.js';

const [capture,proof]=process.argv.slice(2);
function pinned(dir,file,pin){
  const b=readFileSync(join(dir,file));
  assert.equal(createHash('sha256').update(b).digest('hex'),pin);
  return file.endsWith('.json')?JSON.parse(b):b.toString();
}
const positions=['RB','WR','TE'],html={},ctx={season:2026,week:17,scoring:'HALF_PPR'};
let players={},rows=[],now=Date.parse('2026-12-28T00:34:28Z'),original;
if(capture){
  const manifest=pinned(capture,'capture.json','f940a364956294546d2f68ec619dfcd0e3f3341be7f1bb2c32c81e5a3957c8d6');
  for(const {pos,sha256} of manifest)if(positions.includes(pos))html[pos]=pinned(capture,pos+'.html',sha256);
  const live=pinned(proof,'companion-public-w17.json','b4ecbc814b33794d803d4f54f72b5de49d08841fd320c97943ae8cd401d85bd9');
  for(const p of positions)assert.equal(live.failures[p],'PUBLIC_RANK_CONTEXT_OR_FETCH_FAILED');
  now=live.verifiedAt;
  rows=live.sleeperProjectionPayload.rows;
  players=pinned(proof,'directory.json','6b868310432a3b3b4649d12fb8fc6a724137153377251f8dab1e28d2fa6be7d2').players;
  original=evidence.buildSnapshot({...live,...ctx,sleeperPlayers:players});
  assert(evidence.validateSnapshot(original,ctx,now).ok);
  assert.equal(original.records.length,528);
  assert.equal(original.records.find(r=>r.playerId==='9753').value,13.95);
}else for(const p of positions){
  const list=Array.from({length:evidence.RANK_MIN_COUNTS[p]},(_,i)=>{
    const id=String(1000+Object.keys(players).length),name=p+' Player '+i;
    players[id]={player_id:id,team:'SEA',position:p,full_name:name};
    return {player_id:id,player_name:name,player_team_id:'SEA',player_position_id:p,rank_ecr:i+1};
  });
  html[p]='var ecrData = '+JSON.stringify({sport:'NFL',ranking_type_name:'weekly',year:'2026',week:'17',
    scoring:'HALF',position_id:p,players:list,last_updated:'12/27'})+';';
}
const url=p=>'https://www.fantasypros.com/nfl/rankings/half-point-ppr-'+p.toLowerCase()+'.php';
const route='https://local.invalid/api/weekly-public-evidence?season=2026&week=17';
const upstream='https://api.sleeper.app/projections/nfl/2026/17?season_type=regular';
const saved=globalThis.fetch,clock=Date.now;
async function run(pages){
  const urls=[];
  globalThis.fetch=async u=>{
    urls.push(u);
    if(u===upstream)return Response.json(rows);
    const p=positions.find(p=>u===url(p)+'?week=17');
    return new Response(p?pages[p]:'',{status:p?200:404});
  };
  Date.now=()=>now;
  try{
    const result=await worker.fetch(new Request(route),{});
    assert.equal(result.status,200);
    assert.deepEqual(urls.sort(),[upstream,...positions.map(p=>url(p)+'?week=17')].sort());
    return await result.json();
  }finally{globalThis.fetch=saved;Date.now=clock;}
}
let unexpected=0;
globalThis.fetch=async()=>{unexpected++;throw Error('unexpected fetch');};
try{
  for(const suffix of ['&week=16','&week=17','&extra=1','&season=2025']){
    assert.equal((await worker.fetch(new Request(route+suffix),{})).status,400);
  }
  assert.equal(unexpected,0);
}finally{globalThis.fetch=saved;}
const data=await run(html);
assert.deepEqual(Object.keys(data.rankingPayloads).sort(),[...positions].sort());
assert.deepEqual(data.failures,{QB:'PUBLIC_QB_PAGE_STD_ONLY_NOT_HALF_PPR'});
const options={...ctx,sleeperPlayers:players,verifiedAt:now};
const snapshot=evidence.buildSnapshot({...data,...options});
if(original)assert.deepEqual(snapshot.records.filter(r=>r.metric==='projected_points'),original.records);
assert.equal(snapshot.lanes.pittiSelectedWeeklyRanks.status,'UNAVAILABLE');
assert(!snapshot.records.some(r=>r.metric==='weekly_rank'));
for(const p of positions){
  const ranks=snapshot.records.filter(r=>r.metric==='broad_weekly_ecr_rank'&&r.position===p);
  assert(ranks.length>0,p+' missing '+JSON.stringify(snapshot.lanes.expertWeeklyRanks.coverage.positions[p]));
  const r=ranks[0];
  assert.equal(r.expert,null);
  assert.deepEqual(r.provenance.panelMembership,[]);
  assert.equal(r.sourceUrl,url(p)+'?week=17');
  const valid=u=>evidence.weeklyRecordChronology({...r,sourceUrl:u},ctx,now);
  assert(valid(r.sourceUrl)&&valid(url(p)));
  assert(!evidence.weeklyRecordChronology({...r,sourceUrl:url(p)},ctx,now+evidence.EVIDENCE_TTL_MS+1));
  for(const u of [url(p)+'?week=16',url(p)+'?week=017',r.sourceUrl+'&week=16',r.sourceUrl+'&x=1',url('QB'),url(p==='RB'?'TE':'RB')+'?week=17']){
    assert(!valid(u),u);
    assert.equal(evidence.weeklyRankLane({[p]:{...data.rankingPayloads[p],sourceUrl:u}},options).records.length,0);
  }
  console.log(p,ranks.length);
}
for(const change of [{week:16},{year:2025},{scoring:'STD'},{position_id:'QB'},{ranking_type_name:'ros'},{players:null}]){
  const bad=await run(Object.fromEntries(positions.map(p=>[p,'var ecrData = '+JSON.stringify({...data.rankingPayloads[p],...change})+';'])));
  assert.deepEqual(bad.rankingPayloads,{});
}
console.log('PASS public rank week',capture?'pinned replay':'synthetic');
