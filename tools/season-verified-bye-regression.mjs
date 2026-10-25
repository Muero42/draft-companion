import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const api=createRequire(import.meta.url)('../game-context-v1.js'),now=Date.now(),sourceUrl='https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=7&limit=100';
const byeRows=[{id:'2',abbreviation:'BUF'},{id:'24',abbreviation:'LAC'},{id:'28',abbreviation:'WSH'},{id:'30',abbreviation:'JAX'}];
const teams='ARI ATL BAL CAR CHI CIN CLE DAL DEN DET GB HOU IND KC LAR LV MIA MIN NE NO NYG NYJ PHI PIT SEA SF TB TEN'.split(' ');
const events=Array.from({length:14},(_,i)=>({id:String(i+1),date:new Date(now+86400000).toISOString(),competitions:[{venue:{fullName:'Synthetic stadium',indoor:true},competitors:[{homeAway:'home',team:{abbreviation:teams[2*i]}},{homeAway:'away',team:{abbreviation:teams[2*i+1]}}]}]}));
const input={season:2026,week:7,sourceUrl,verifiedAt:now,events,teamsOnBye:byeRows};
const snapshot=api.buildSnapshot(input);assert(api.validateSnapshot(snapshot,{season:2026,week:7},now).ok);
for(const t of ['BUF','LAC','WSH','WAS','JAX'])assert.equal(api.contextForTeam(snapshot,t,now).status,'BYE');
assert.equal(api.contextForTeam(snapshot,'KC',now).status,'VERIFIED');
assert.equal(api.contextForTeam(api.buildSnapshot({...input,teamsOnBye:undefined}),'WAS',now).status,'UNAVAILABLE');
for(const rows of [[...byeRows,byeRows[0]],byeRows.slice(1),[...byeRows.slice(0,3),{id:'99',abbreviation:'KC'}],[...byeRows.slice(0,3),{id:'2',abbreviation:'JAX'}]])assert.equal(api.contextForTeam(api.buildSnapshot({...input,teamsOnBye:rows}),'WAS',now).status,'UNAVAILABLE');
for(const mutate of [s=>s.byes[0].week++,s=>s.byes[0].season++,s=>s.byes[0].sourceUrl='https://invalid.test',s=>s.byes[0].verifiedAt--,s=>s.byes[0].expiresAt++,s=>s.games.pop()]){const bad=structuredClone(snapshot);mutate(bad);assert.equal(api.contextForTeam(bad,'WAS',now).status,'UNAVAILABLE');}
assert.equal(api.contextForTeam(snapshot,'WAS',now+api.TTL_MS).status,'UNAVAILABLE');assert(!api.validateSnapshot(snapshot,{season:2026,week:8},now).ok);
// Real Worker path with synthetic ESPN payload; no external calls or enrichment data.
const worker=fs.readFileSync('_worker.js','utf8').replace("'./boone-trade-values-v1.mjs'",JSON.stringify(new URL('../boone-trade-values-v1.mjs',import.meta.url).href));
const runtime=(await import('data:text/javascript;base64,'+Buffer.from(worker).toString('base64'))).default,native=globalThis.fetch;
try{for(const cdn of [false,true]){let requests=0;globalThis.fetch=async url=>{if(!String(url).includes('/scoreboard?'))return Response.json({});requests++;if(cdn&&!String(url).startsWith('https://cdn.espn.com/'))return new Response('',{status:403});const sb={season:{year:2026,type:2},week:{number:7,teamsOnBye:byeRows},events};return Response.json(cdn?{content:{sbData:sb}}:sb);};const response=await runtime.fetch(new Request('https://local.invalid/api/nfl-week-context?season=2026&week=7'),{ASSETS:{fetch:()=>new Response('asset')}}),payload=await response.json();assert.equal(response.status,200);assert.deepEqual(payload.teamsOnBye,byeRows);assert.equal(api.contextForTeam(api.buildSnapshot({...payload,verifiedAt:now}),'WAS',now).status,'BYE');assert.equal(requests,cdn?4:1);}}finally{globalThis.fetch=native;}
// Actual acquisition/lineup functions; fixed synthetic roster/evidence from established harness.
const src=fs.readFileSync('tools/season-p0-advisory-regression.mjs','utf8');const {b,cache,season,mine,player,record}=new Function('fs','vm','assert',src.slice(src.indexOf('const original='),src.indexOf('const decision='))+';return {b,cache,season,mine,player,record};')(fs,vm,assert);
b.PittiGameContextV1=api;season.transaction_round=7;cache.set(api.CACHE_KEY,snapshot);
const fa=player('free-sim','WR');fa.p.team='KC';mine.forEach(x=>x.p.team='KC');mine[0].p.team='WAS';
cache.set('v190_seasonEvidence',[...mine,fa].flatMap(x=>[record(x,'projected_points',x===fa?16:12,{week:7}),record(x,'trade_value',20,{week:7})]));
let d=b.seasonAcquisitionDecision(mine[2],fa,mine,season);assert.equal(d.utility,4,'bye bench does not poison legal comparison');assert.equal(b.seasonCurrentWeekEligibility(mine[0],season).status,'BYE');assert.equal(b.seasonCurrentWeekEligibility(mine[0],season).eligible,false);
cache.set(api.CACHE_KEY,api.buildSnapshot({...input,teamsOnBye:undefined}));d=b.seasonAcquisitionDecision(mine[2],fa,mine,season);assert.equal(d.diagnostic.reason,'CURRENT_GAME_CONTEXT_UNRESOLVED');assert.equal(d.diagnostic.phase,'BEFORE_LINEUP');
cache.set(api.CACHE_KEY,snapshot);season.ownership[fa.p.id]={roster_id:2};assert.equal(b.seasonAcquisitionDecision(mine[2],fa,mine,season).diagnostic.reason,'OWNERSHIP_UNCONFIRMED');delete season.ownership[fa.p.id];
mine[2].seasonStatus='RESERVE';assert.equal(b.seasonAcquisitionDecision(mine[2],fa,mine,season).diagnostic.reason,'ILLEGAL_DROP');mine[2].seasonStatus='ACTIVE';
const expired=structuredClone(snapshot);expired.expiresAt=now-1;cache.set(api.CACHE_KEY,expired);assert.equal(b.seasonAcquisitionDecision(mine[2],fa,mine,season).diagnostic.status,'UNAVAILABLE');
cache.set(api.CACHE_KEY,snapshot);const futureWeek=structuredClone(snapshot);futureWeek.week=8;cache.set(api.CACHE_KEY,futureWeek);assert.equal(b.seasonAcquisitionDecision(mine[2],fa,mine,season).action,'HOLD');cache.set(api.CACHE_KEY,snapshot);
const locked=structuredClone(snapshot);locked.games.find(g=>[g.homeTeam,g.awayTeam].includes('KC')).kickoffAt=new Date(now-1000).toISOString();cache.set(api.CACHE_KEY,locked);assert.equal(b.seasonAcquisitionDecision(mine[2],fa,mine,season).diagnostic.reason,'CURRENT_WEEK_LOCKED');cache.set(api.CACHE_KEY,snapshot);
cache.set('v190_seasonEvidence',[...mine,fa].flatMap(x=>[record(x,'projected_points',x===fa?1:12,{week:7}),record(x,'trade_value',20,{week:7})]));assert(b.seasonAcquisitionDecision(mine[2],fa,mine,season).utility<0);
console.log('VERIFIED_BYE_PASS: explicit provider byes, aliases, full coverage, duplicates/conflicts/time/context rejection, Worker site/CDN propagation, real acquisition recovery utility +4, ownership/IR/expiry preserved. Synthetic fixture; no real positive recommendation claimed.');
