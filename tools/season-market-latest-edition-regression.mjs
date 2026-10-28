import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {POSITIONS,MIN_COUNTS,parseBooneChartHtml,buildBooneTradeValueSnapshot,adaptBooneTradeEvidence,atomicWriteBooneTradeValues,CACHE_KEY,PEAKED_GATE} from '../boone-trade-values-v1.mjs';

// Synthetic provider fixtures. No real player values or claimed live acquisition.
const now=Date.parse('2026-10-27T12:00:00Z'),context={season:2026,week:8,scoring:'HALF_PPR'};
const players={},labels={QB:'quarterback',RB:'running back',WR:'wide receiver',TE:'tight end'};
function fixture(week,date='2026-10-21T15:00:00Z'){
 const charts={},pages={},urls={};
 for(const p of POSITIONS){
  urls[p]=`https://sports.yahoo.com/fantasy/article/2026-justin-boone-${p}-trade-value-week-${week}.html`;
  const rows=Array.from({length:MIN_COUNTS[p]},(_,i)=>{players[p+i]={full_name:`Test ${p} ${i}`,position:p,team:'FA'};return `<tr><td>${i+1}</td><td>Test ${p} ${i}</td><td>${100-i}</td><td>${150-i}</td></tr>`;}).join('');
  pages[p]=`<script type="application/ld+json">{"datePublished":"${date}","dateModified":"${date}"}</script><h1>2026 Justin Boone ${labels[p]} Trade Value Week ${week}</h1><table><tr><th>Rk</th><th>Player</th><th>${p==='QB'?'1QB':'HALF'}</th><th>${p==='QB'?'2QB':'PPR'}</th></tr>${rows}</table>`;
  charts[p]=parseBooneChartHtml(pages[p],{position:p,season:2026,week:8,sourceUrl:urls[p],now,latestPublished:true});
 }
 return{charts,pages,urls,links:POSITIONS.map(p=>`<a href="${urls[p]}">Justin Boone ${p} trade value Week ${week}</a>`).join('')};
}
const f7=fixture(7),f8=fixture(8,'2026-10-27T10:00:00Z');
const build=f=>buildBooneTradeValueSnapshot({charts:f.charts,sleeperPlayers:players,...context,verifiedAt:now,latestPublished:true});
const s7=build(f7),s8=build(f8),ev=adaptBooneTradeEvidence(s7,context,now);
assert(ev.available);assert.equal(s7.week,7);assert.equal(s7.evaluationWeek,8);assert.equal(ev.values.QB0.value,100);assert.equal(ev.values.RB0.value,100);
assert.equal(ev.values.QB0.sourcePublishedAt,'2026-10-21T15:00:00.000Z');assert.equal(ev.values.QB0.verifiedAt,now);
assert(adaptBooneTradeEvidence(s7,{...context,week:9},now+10*86400000).available,'last verified edition survives missed publication/refresh, without invented check time');
assert.equal(adaptBooneTradeEvidence(s7,{...context,season:2027},now).available,false);
assert.equal(adaptBooneTradeEvidence(s7,{...context,week:6},now).available,false);
assert.equal(adaptBooneTradeEvidence(s7,{...context,scoring:'PPR'},now).available,false);
assert.equal(ev.secondarySourceGate,PEAKED_GATE);assert.equal(adaptBooneTradeEvidence(null,context,now).available,false);
for(const [from,to] of [['2026','2025'],['Week 7','Dynasty Week 7'],['1QB','2QB']])assert.equal(parseBooneChartHtml(f7.pages.QB.replaceAll(from,to),{position:'QB',...context,sourceUrl:f7.urls.QB,now,latestPublished:true}).ok,false);
assert.equal(parseBooneChartHtml(f7.pages.RB.replace('HALF','PPR'),{position:'RB',...context,sourceUrl:f7.urls.RB,now,latestPublished:true}).ok,false);
assert.equal(parseBooneChartHtml(f7.pages.QB.replaceAll('2026-10-21','2026-10-29'),{position:'QB',...context,sourceUrl:f7.urls.QB,now,latestPublished:true}).ok,false);
const missingValue=parseBooneChartHtml(f7.pages.QB.replace('<td>100</td>','<td></td>'),{position:'QB',...context,sourceUrl:f7.urls.QB,now,latestPublished:true});assert.equal(missingValue.ok,false,'missing value must not become zero and satisfy minimum coverage');
assert.equal(build({charts:{...f7.charts,TE:f8.charts.TE}}).status,'UNAVAILABLE','mixed editions rejected');
const collision=buildBooneTradeValueSnapshot({charts:f7.charts,sleeperPlayers:{...players,duplicate:players.QB0},...context,verifiedAt:now,latestPublished:true});assert(!collision.records.some(r=>r.playerId==='QB0'));assert(collision.rejections.some(r=>r.reason==='NAME_POSITION_COLLISION'));
const nativeNow=Date.now;Date.now=()=>now;
const memory=new Map(),storage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)};
try{
 atomicWriteBooneTradeValues(storage,s7);const prior=storage.getItem(CACHE_KEY);
 assert.throws(()=>atomicWriteBooneTradeValues(storage,{...s8,records:[]}));assert.equal(storage.getItem(CACHE_KEY),prior);
 atomicWriteBooneTradeValues(storage,s8);assert.equal(JSON.parse(storage.getItem(CACHE_KEY)).week,8);
 assert.throws(()=>atomicWriteBooneTradeValues(storage,s7),/EDITION_ROLLBACK/);assert.equal(JSON.parse(storage.getItem(CACHE_KEY)).week,8);
 const worker=fs.readFileSync('_worker.js','utf8').replace("'./boone-trade-values-v1.mjs'",JSON.stringify(new URL('../boone-trade-values-v1.mjs',import.meta.url).href));
 const {default:runtime}=await import('data:text/javascript;base64,'+Buffer.from(worker).toString('base64'));
 const nativeFetch=globalThis.fetch;
 try{
  let withNew=false,newsOnly=false,invalidNew=false,failedNews=false;const calls=[];
  const f6=fixture(6,'2026-10-14T15:00:00Z');
  globalThis.fetch=async input=>{const url=String(input);calls.push(url);if(url==='https://api.sleeper.app/v1/players/nfl')return Response.json(players);if(url.endsWith('/justin-boone/'))return new Response((withNew&&!newsOnly?f8.links:'')+f7.links+f6.links);if(url.endsWith('/news/')){if(failedNews)return new Response('unavailable',{status:503});return new Response(withNew?f8.links:'');}for(const f of [f6,f7,f8])for(const p of POSITIONS)if(url===f.urls[p])return new Response(invalidNew&&f===f8&&p==='TE'?'invalid chart':f.pages[p]);throw Error('Unexpected request '+url);};
  let response=await runtime.fetch(new Request('https://fixture.invalid/api/boone-trade-values?season=2026&week=8'),{});assert.equal(response.status,200);assert.equal((await response.json()).sourceWeek,7);
  withNew=true;response=await runtime.fetch(new Request('https://fixture.invalid/api/boone-trade-values?season=2026&week=8'),{});assert.equal(response.status,200);assert.equal((await response.json()).sourceWeek,8);
  newsOnly=true;calls.length=0;response=await runtime.fetch(new Request('https://fixture.invalid/api/boone-trade-values?season=2026&week=8'),{});assert.equal(response.status,200);const newer=await response.json();assert.equal(newer.sourceWeek,8,'newer complete news edition replaces older author-index candidates even when both slots were occupied');assert.equal(calls.filter(u=>u.endsWith('/news/')).length,2);assert(calls.length<=12,'bounded indexes, player directory and two articles per position');assert(!calls.some(u=>Object.values(f6.urls).includes(u)),'older third candidate is not fetched');
  invalidNew=true;response=await runtime.fetch(new Request('https://fixture.invalid/api/boone-trade-values?season=2026&week=8'),{});assert.equal(response.status,200);const retained=await response.json();assert.equal(retained.sourceWeek,7,'invalid newer TE retains complete older edition');assert(retained.records.every(r=>r.week===7),'no mixed editions');
  failedNews=true;response=await runtime.fetch(new Request('https://fixture.invalid/api/boone-trade-values?season=2026&week=8'),{});assert.equal(response.status,200);assert.equal((await response.json()).sourceWeek,7,'news-index outage does not discard validated older charts');
 }finally{globalThis.fetch=nativeFetch;}
 const app=fs.readFileSync('app.js','utf8').replace(/\r\n/g,'\n');
 const source=name=>{const re=new RegExp('(?:async )?function '+name+'\\('),i=app.search(re);assert(i>=0,name);let end=app.indexOf('\nfunction ',i+1),asyncEnd=app.indexOf('\nasync function ',i+1);if(end<0||asyncEnd>=0&&asyncEnd<end)end=asyncEnd;return app.slice(i,end);};
 const box=vm.createContext({Date,console,Map,Set,Number,Math,store:{get:(k,d)=>memory.has(k)?JSON.parse(memory.get(k)):d,set:(k,v)=>memory.set(k,JSON.stringify(v))},localStorage:storage,navigator:{onLine:true},lastDraftContext:{season:{ok:true}},seasonEvidenceContext:()=>context,adaptBooneTradeEvidence,validateBooneTradeValueSnapshot:(s,c,n)=>({ok:adaptBooneTradeEvidence(s,c,n).available}),atomicWriteBooneTradeValues,BOONE_TRADE_VALUE_CACHE_KEY:CACHE_KEY,SEASON_TRADE_VALUE_AUTO_MS:21600000,SEASON_TRADE_VALUE_RETRY_MS:2700000,tradeValueRefreshBusy:false,jf:async()=>{throw Error('PRIVATE_KEY_MUST_NOT_LEAK');},queueSeasonRerender:()=>{},scheduleSeasonDecisionExpiry:()=>{}});
 for(const name of ['seasonEvidenceValue','seasonEvidenceCache','seasonWeeklyMetric','seasonTradeTargetPool','refreshTradeValues'])vm.runInContext(source(name).split('// Do not run derived-panel')[0],box);
 box.postDraftOpportunityProxy=()=>0;box.postDraftUpsideProxy=()=>0;
 const before=storage.getItem(CACHE_KEY);await box.refreshTradeValues({force:true});assert.equal(storage.getItem(CACHE_KEY),before);assert(!storage.getItem('pitti.boone-trade-values.v1.refresh').includes('PRIVATE_KEY'));
 const records=box.seasonEvidenceCache();assert(records.length>0);assert.equal(box.seasonEvidenceValue(records,'QB0','trade_value',context,now).value,100);
 memory.set(CACHE_KEY,JSON.stringify(s7));assert.equal(box.seasonWeeklyMetric({id:'QB0'},'trade_value').value,100,'source week 7 survives actual runtime evidence reader in week 8');
 const target={p:{id:'RB0',pos:'RB'},seasonStatus:'ACTIVE'};box.seasonMarginalTradeValue=()=>0;
 const pool=box.seasonTradeTargetPool([target],[]);assert(pool.length>0,'verified source reaches actual target generator');
 memory.delete(CACHE_KEY);assert.equal(box.seasonTradeTargetPool([target],[]).length,0,'missing source cannot fabricate targets');
 assert.equal(box.seasonEvidenceValue([{...s7.records[0],metric:'projected_points'}],'QB0','projected_points',context,now).status,'STALE_OR_UNVERIFIED','source carry-forward does not extend weekly projections');
}finally{Date.now=nativeNow;}
console.log('MARKET_LATEST_EDITION_PASS: rollover, retained snapshot, atomic replacement/rollback, format/identity/coverage negatives, native Worker and runtime target path; Peaked remains gated');
