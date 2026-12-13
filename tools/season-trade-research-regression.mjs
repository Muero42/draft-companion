import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const source=fs.readFileSync('tools/season-p0-advisory-regression.mjs','utf8');
const {b,cache,season,mine,opp,records,functionSource}=new Function('fs','vm','assert',source.slice(source.indexOf('const original='),source.indexOf('const decision='))+';return {b,cache,season,mine,opp,records,functionSource};')(fs,vm,assert);
vm.runInContext(functionSource('sleeperPlayerRow'),b);
for(const row of [...mine,...opp])Object.assign(b.lastDraftContext.players[row.p.id],{full_name:row.p.name,team:'SIM'});
let checks=0;const check=(v)=>{assert(v);checks++;};
const run=()=>b.seasonDrainWorkSync(b.seasonTradeResearchWork());
check(run().eligible===6); // Research remains visible with verified market; package path unchanged.
const verifiedResearch=run();
check(verifiedResearch.rows.every(r=>r.marketStatus==='VERIFIED'));
await b.renderTradeWorkspace([],{},1,10,true,{targets:[],research:verifiedResearch});
check(b.seasonTradeDiagnostic().researchDisplayed===6);
check(b.seasonTradeDiagnostic().watchCandidates===0&&b.seasonTradeDiagnostic().admitted===0);
const noMarket=records.filter(r=>r.metric!=='trade_value');cache.set('v190_seasonEvidence',noMarket);
let result=run();check(result.eligible===6);check(result.rows.length===6);
let shown=b.seasonTradeResearchPresentation(result);check(shown.displayed===6);check(shown.html.includes('Marktwertstatus bei Recherche'));check(!/<button|onclick|class="coach advisory-card"/.test(shown.html));
await b.renderTradeWorkspace([],{},1,10,true,{targets:[],research:result});
check(b.els.tradeList.innerHTML.includes('Opponent WR'));const d=b.seasonTradeDiagnostic();check(d.status==='CURRENT');check(d.evaluations===0&&d.targets===0&&d.watchCandidates===0&&d.admitted===0&&d.researchDisplayed===6);
const owner=season.ownership.target;season.ownership.target={roster_id:1};check(run().eligible===5);check(b.seasonTradeResearchPresentation(result).displayed===5);season.ownership.target=owner;
const pos=b.lastDraftContext.players.target.position;b.lastDraftContext.players.target.position='QB';check(b.seasonTradeResearchPresentation(result).displayed===5);b.lastDraftContext.players.target.position=pos;
const name=b.lastDraftContext.players.target.full_name;delete b.lastDraftContext.players.target.full_name;check(run().eligible===5);b.lastDraftContext.players.target.full_name=name;
cache.set('v190_seasonEvidence',noMarket.map(r=>({...r,expiresAt:1})));check(run().eligible===0);
cache.set('v190_seasonEvidence',[]);check(run().eligible===0);
cache.set('v190_seasonEvidence',[...noMarket,{...noMarket.find(r=>r.playerId==='target'),value:999}]);check(run().eligible===5);
cache.set('v190_seasonEvidence',noMarket);result=run();result.rows[0].points={...result.rows[0].points,expiresAt:1};check(b.seasonTradeResearchPresentation(result).displayed===5);
b.lastDraftContext.players.target.full_name='<img onerror=bad>';result=run();check(!b.seasonTradeResearchPresentation(result).html.includes('<img'));b.lastDraftContext.players.target.full_name=name;
const stamp=season.generated_at;season.generated_at=1;check(run().eligible===0);check(b.seasonTradeResearchPresentation(result).displayed===0);season.generated_at=stamp;
// Real cooperative publication: revision changes during research cannot commit.
const savedRun=b.seasonRunWork;b.seasonRunWork=async(work,c,r)=>{const value=await savedRun(work,c,r);b.seasonRenderRevision++;return value;};
await assert.rejects(()=>b.renderTradeWorkspace([],{},1,10,true,{targets:[],cooperative:true}),/SUPERSEDED/);checks++;b.seasonRunWork=savedRun;
// Compare the untouched market pool and package decision functions byte-for-byte.
const {execFileSync}=await import('node:child_process');
const old=execFileSync('git',['show','c6b49dbe5e99abb6eea1d074970f753ed44f1404:app.js'],{encoding:'utf8',maxBuffer:16*1024*1024}).replace(/\r\n/g,'\n');
// Verify the predecessor against the historical release, then reverse only the pinned January filter.
const {createHash}=await import('node:crypto');
const previous=execFileSync('git',['show','eba9065ca6da2b5129a9c00731834a2b8f21296d:app.js'],{encoding:'utf8',maxBuffer:16*1024*1024}).replace(/\r\n/g,'\n');
function body(src,name){
  const start=src.indexOf('function '+name+'('),end=src.indexOf('\nfunction ',start+1);
  assert(start>=0&&end>start);
  return src.slice(start,end);
}
function verifyJanuary(actual,prior){
  const start=actual.indexOf('  // The transactions endpoint'),end=actual.indexOf("&&t.status==='complete'",start);
  assert(start>=0&&end>start);
  assert.equal(createHash('sha256').update(actual.slice(start,end)).digest('hex'),'c79cdb611c1561b74cd3f193998e6f5d2215242ccb1877766b4e947fe1f62e7e');
  const from=prior.indexOf('  const tx=[...new Map('),to=prior.indexOf("&&t.status==='complete'",from);
  assert(from>=0&&to>from);
  assert.equal(actual.slice(0,start)+prior.slice(from,to)+actual.slice(end),prior);
}
for(const name of ['seasonTradeTargetPool','seasonTradeTargetWork','seasonTradeOfferWork','seasonTradeDecision']){
  const prior=body(previous,name),actual=functionSource(name).replace(/\r\n/g,'\n');
  assert.equal(prior,body(old,name));checks++;
  if(name==='seasonTradeDecision'){
    verifyJanuary(actual,prior);
    for(const token of ['[17,18]','30*86400000','result.ourUtility']){
      assert(actual.includes(token));
      assert.throws(()=>verifyJanuary(actual.replace(token,token+' '),prior),assert.AssertionError);
      checks++;
    }
  }else assert.equal(actual,prior);
  checks++;
}
console.log('TRADE_RESEARCH_PASS '+checks+' assertions; synthetic players, real source/ownership validators and renderer');
