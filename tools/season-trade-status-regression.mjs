import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';
const text=fs.readFileSync('tools/season-p0-advisory-regression.mjs','utf8');
const {b,cache,season,mine,opp,records,functionSource}=new Function('fs','vm','assert',text.slice(text.indexOf('const original='),text.indexOf('const decision='))+';return {b,cache,season,mine,opp,records,functionSource};')(fs,vm,assert);
const base=execFileSync('git',['show','6ce599db7843fcd27ec51a0081a531f0c315c359:app.js'],{encoding:'utf8',maxBuffer:16*1024*1024}),start=base.indexOf('function seasonTradeDecision('),end=base.indexOf('\nfunction ',start+1),oldDecision=vm.runInContext('('+base.slice(start,end)+')',b),current=b.seasonTradeDecision;
let compared=0;b.seasonTradeDecision=(...args)=>{const now=current(...args),old=oldDecision(...args),copy={...now};delete copy.diagnostic;assert.deepEqual(JSON.parse(JSON.stringify(copy)),JSON.parse(JSON.stringify(old)),'original decision semantics');compared++;return now;};
const results=[];
const generate=()=>b.seasonDrainWorkSync(b.seasonTradeOfferWork(mine,opp,opp[2]));
const summary=g=>b.seasonSummarizeTradeFunnel([{...g,slot:2,x:opp[2]}]);
const check=(name)=>{const g=generate(),s=summary(g);assert.equal(Object.values(s.categories).reduce((a,v)=>a+v,0),s.evaluations);assert.equal(s.fullyScored,(s.categories.STRATEGY_HOLD||0)+(s.categories.WATCH||0)+(s.categories.ADMITTED||0));assert(s.blockers.length<=12);results.push({name,evaluations:s.evaluations,legal:s.legal,categories:s.categories,fullyScored:s.fullyScored,blockers:s.blockers});return{g,s};};
const good=check('full evidence');assert(good.s.watchCandidates>0);assert.equal(good.s.evidenceBlocked,0);assert.equal(good.s.categories.LEGALITY_REJECTED,76);
cache.set('v190_seasonEvidence',records.filter(r=>!(r.playerId==='oqb'&&r.metric==='projected_points')));const missing=check('opponent projection missing');assert.equal(missing.s.fullyScored,0);assert.equal(missing.s.evidenceBlocked,50);assert(missing.s.blockers.some(x=>x.playerId==='oqb'&&x.phase==='OPPONENT_BEFORE'));assert.match(b.seasonTradeSummaryHtml(missing.s),/VORAUSSETZUNGEN FEHLEN/);
const weeklyHtml=b.seasonTradeSummaryHtml(missing.s);
const retryHint='Oben mit „Jetzt prüfen“ nach aktuellen Daten suchen. Ob die Quelle passende Werte liefert, ist offen.';
assert(weeklyHtml.split('<details>')[0].includes(retryHint),'missing weekly recovery step');
const retryKey='pitti.weekly-evidence.v2.retryAfterUntil';
cache.set(retryKey,Date.now()+60000);
const waiting=b.seasonTradeSummaryHtml(missing.s).split('<details>')[0];
assert.match(waiting,/Quelle begrenzt Anfragen.*nach der Wartezeit/);
assert(!waiting.includes(retryHint));
cache.set(retryKey,Date.now()-1);
assert(b.seasonTradeSummaryHtml(missing.s).includes(retryHint));
cache.delete(retryKey);
const previousNavigator=b.navigator;
b.navigator={onLine:false};
assert.match(b.seasonTradeSummaryHtml(missing.s),/Erst wieder online gehen/);
b.navigator=previousNavigator;
assert.match(fs.readFileSync('index.html','utf8'),/id="seasonRefreshEvidenceBtn"[^>]*>Jetzt prüfen<\/button>/);
for(const change of [{week:17},{scoring:'STD'}]){
  cache.set('v190_seasonEvidence',records.map(r=>r.playerId==='oqb'&&r.metric==='projected_points'?{...r,...change}:r));
  const blocked=summary(generate());
  assert.equal(blocked.fullyScored,0);
  assert(b.seasonTradeSummaryHtml(blocked).includes(retryHint));
}
cache.set('v190_seasonEvidence',records);
assert.equal(summary(generate()).fullyScored,good.s.fullyScored);
assert(!b.seasonTradeSummaryHtml(good.s).includes(retryHint));
cache.set('v190_seasonEvidence',records);const owner=season.ownership.target.roster_id;season.ownership.target.roster_id=99;const wrong=check('ownership failure');assert.equal(wrong.s.legal,0);assert.equal(wrong.s.ownershipRejected,126);assert.equal(wrong.s.evidenceBlocked,0);season.ownership.target.roster_id=owner;
const api=b.PittiGameContextV1;b.PittiGameContextV1={...api,contextForTeam:(s,t)=>t==='MIN'?{status:'UNAVAILABLE',reason:'TEAM_NOT_MAPPED'}:{status:'VERIFIED',locked:false}};mine[0].p.team='MIN';mine[0].p.bye=season.transaction_round;const game=check('unresolved game and untrusted bye hint');assert.equal(game.s.fullyScored,0);assert(game.s.blockers.some(x=>x.playerId==='qb'&&x.team==='MIN'&&x.phase==='OWN_BEFORE'&&x.reason==='GAME_CONTEXT_UNAVAILABLE'));
// Exercise the real source boundary: a claimed BYE without a valid snapshot remains unavailable.
vm.runInContext(fs.readFileSync('game-context-v1.js','utf8'),b);const actualApi=b.PittiGameContextV1,claimed={games:[],byes:[{team:'MIN',status:'BYE',verified:true,season:2026,week:2,sourceUrl:'https://example.test/claimed-bye'}]};
b.PittiGameContextV1={...api,contextForTeam:()=>actualApi.contextForTeam(claimed,'MIN')};assert.equal(b.seasonCurrentWeekEligibility(mine[0],season).status,'GAME_CONTEXT_UNAVAILABLE');
assert.equal(actualApi.contextForTeam({games:[],byes:[{team:'MIN',status:'VERIFIED'}]},'MIN').status,'UNAVAILABLE');
b.PittiGameContextV1=api;delete mine[0].p.team;
const negative=current(mine,opp,[mine[0]],[opp[0]],season);assert.equal(negative.diagnostic.category,'STRATEGY_HOLD');assert(Number.isFinite(negative.ourUtility));assert.match(b.seasonTradeSummaryHtml({...good.s,watchCandidates:0,strategyHold:1,categories:{STRATEGY_HOLD:1},evidenceBlocked:0,unavailable:0,ownershipRejected:0}),/STRATEGIE-HOLD/);
const target={...good.g,slot:2,manager:{manager_name:'Synthetic'},x:opp[2]};await b.renderTradeWorkspace([],{},1,10,true,{targets:[target]});assert.match(b.els.tradeList.innerHTML,/WATCH/);assert.doesNotMatch(b.els.tradeList.innerHTML,/<button|onclick/);const complete=b.seasonTradeDiagnostic();assert.equal(complete.status,'CURRENT');assert.equal(complete.watchDisplayed,3);
// Previously positive packages can fail display-time identity checks: no false WATCH heading.
const directoryPos=b.lastDraftContext.players.target.position;b.lastDraftContext.players.target.position='QB';await b.renderTradeWorkspace([],{},1,10,true,{targets:[target]});assert.equal(b.seasonTradeDiagnostic().watchDisplayed,0);assert.match(b.els.tradeList.innerHTML,/WATCH NICHT AKTUELL BESTÄTIGT/);b.lastDraftContext.players.target.position=directoryPos;await b.renderTradeWorkspace([],{},1,10,true,{targets:[target]});
for(const key of ['pitti.boone-trade-values.v1.current','verified-future-game-fixture']){const saved=cache.get(key);cache.set(key,{snapshotId:'same',changed:true});assert.equal(b.seasonTradeDiagnostic().status,'SUPERSEDED');assert.equal(b.seasonTradeDiagnostic().evaluations,undefined);cache.set(key,saved);}
const realDate=b.Date;b.Date=class extends Date{static now(){return complete.capturedAt-1;}};assert.equal(b.seasonTradeDiagnostic().status,'SUPERSEDED');b.Date=class extends Date{static now(){return complete.capturedAt+300001;}};assert.equal(b.seasonTradeDiagnostic().status,'SUPERSEDED');b.Date=realDate;
const prior=cache.get('pitti.weekly-evidence.v2.current');cache.set('pitti.weekly-evidence.v2.current',{snapshotId:'same',records:[]});assert.equal(b.seasonTradeDiagnostic().status,'SUPERSEDED');assert.equal(b.seasonTradeDiagnostic().evaluations,undefined);cache.set('pitti.weekly-evidence.v2.current',prior);
vm.runInContext(functionSource('seasonRenderPassCurrent'),b);vm.runInContext(functionSource('seasonClearDecisionSurfaces'),b);for(const name of ['seasonSemanticIdentity','seasonCurrentInputIdentity','queueSeasonRerender'])vm.runInContext(functionSource(name),b);
b.seasonRenderRunning=false;b.queueSeasonRerender(true,'weekly');assert.equal(b.els.tradeList.innerHTML,'');assert.equal(b.seasonTradeDiagnostic().status,'SUPERSEDED');assert.equal(b.seasonTradeDiagnostic().evaluations,undefined);
const run=b.seasonRunWork;b.seasonRunWork=(...args)=>run(...args).then(v=>{b.seasonRenderRevision++;return v;});await assert.rejects(b.renderTradeWorkspace([],{},1,10,true,{targets:[target]}),/SUPERSEDED/);assert.equal(b.els.tradeList.innerHTML,'');assert.equal(b.seasonTradeDiagnostic().status,'SUPERSEDED');b.seasonRunWork=run;
const bad=b.seasonTradeBlocker('PROJECTION_UNAVAILABLE',{p:{id:'x',name:'<img onerror=alert(1)>'.repeat(30),team:'MIN'}},'OWN_BEFORE','projected_points');assert(bad.player.length<=80);assert.doesNotMatch(b.seasonTradeSummaryHtml({...missing.s,blockers:[bad]}),/<img/);
assert.match(b.seasonTradeSummaryHtml(b.seasonSummarizeTradeFunnel([])),/Kein Paket erzeugt/);
assert.match(weeklyHtml,/Keine belastbare Bewertung.*Wochenprojektionen fehlen.*<details>.*Pakete geprüft/s);
const marketHtml=b.seasonTradeSummaryHtml({...missing.s,blockers:[{reason:'TRADE_VALUE_UNAVAILABLE'}]});
assert.match(marketHtml,/Bestätigte Marktwerte fehlen.*<details>/s);
const holdHtml=b.seasonTradeSummaryHtml({...good.s,watchCandidates:0,evaluations:1,fullyScored:1,strategyHold:1,blockers:[],ownershipRejected:0,unavailable:0,evidenceBlocked:0});
assert.match(holdHtml,/Halten.*keinen ausreichenden Vorteil.*<details>/s);
assert.doesNotMatch(holdHtml,/Keine belastbare Bewertung/);
assert(!holdHtml.includes(retryHint)&&!marketHtml.includes(retryHint));
console.log('TRADE_STATUS_PASS '+JSON.stringify({comparedOriginalDecisions:compared,results,bye:'claimed BYE without validated source snapshot remains unavailable',snapshotIsolation:'PASS',domEscaping:'PASS'}));

// Independent closeout counterprobes: terminal status and committed presentation.
function statusFixture(){const f=new Function('fs','vm','assert',text.slice(text.indexOf('const original='),text.indexOf('const decision='))+';return {b,season,mine,opp,functionSource};')(fs,vm,assert);vm.runInContext('async '+f.functionSource('runSeasonSurface'),f.b);return f;}
{
 const {b,season}=statusFixture(),fresh=season.generated_at;
 const render=()=>b.runSeasonSurface('Trades',()=>b.renderTradeWorkspace([],{},1,10,true,{targets:[],cooperative:true}),b.els.tradeStatus,b.els.tradeList);
 season.generated_at=Date.now()-600000;assert.equal((await render()).ok,true);assert.equal(b.seasonTradeDiagnostic().status,'BLOCKED_OWNERSHIP');assert.equal(b.els.tradeList.innerHTML,'');assert.equal(b.seasonTradeDiagnostic().watchDisplayed,undefined);
 season.generated_at=fresh;assert.equal((await render()).ok,true);assert.equal(b.seasonTradeDiagnostic().status,'CURRENT');assert.equal(b.seasonTradeDiagnostic().watchDisplayed,0);
}
for(const failure of ['validation','dom']){
 const {b,mine,opp}=statusFixture(),g=b.seasonDrainWorkSync(b.seasonTradeOfferWork(mine,opp,opp[2])),target={...g,slot:2,x:opp[2]};
 const render=()=>b.runSeasonSurface('Trades',()=>b.renderTradeWorkspace([],{},1,10,true,{targets:[target]}),b.els.tradeStatus,b.els.tradeList);
 assert.equal((await render()).ok,true);assert.equal(b.seasonTradeDiagnostic().watchDisplayed,3);
 assert.match(b.els.tradeList.innerHTML,/Beobachten.*Prüfdetails/s);
 assert.doesNotMatch(b.els.tradeList.innerHTML,/Keine belastbare Bewertung/);
 if(failure==='validation'){const original=b.renderTradeWorkspace;b.renderTradeWorkspace=(...args)=>{if(args[5]?.advisoryValidated)b.validateBooneTradeValueSnapshot=()=>{throw new TypeError('synthetic presentation failure')};return original(...args);};}
 else{let html=b.els.tradeList.innerHTML,once=true;Object.defineProperty(b.els.tradeList,'innerHTML',{get:()=>html,set:v=>{if(once){once=false;throw Error('synthetic DOM failure');}html=v;},configurable:true});}
 assert.equal((await render()).ok,false);assert.equal(b.els.tradeList.innerHTML,'');assert.equal(b.seasonTradeDiagnostic().status,'FAILED');assert.equal(b.seasonTradeDiagnostic().watchDisplayed,undefined);
}
for(const replacement of ['same revision','new revision']){
 const {b,mine,opp}=statusFixture(),g=b.seasonDrainWorkSync(b.seasonTradeOfferWork(mine,opp,opp[2])),target={...g,slot:2,x:opp[2]},run=b.seasonRunWork;let release;
 b.seasonRunWork=(...args)=>new Promise(resolve=>{release=()=>resolve(run(...args));});
 const old=b.runSeasonSurface('Trades',()=>b.renderTradeWorkspace([],{},1,10,true,{targets:[target]}),b.els.tradeStatus,b.els.tradeList);
 b.seasonRunWork=run;if(replacement==='new revision')b.seasonRenderRevision++;
 await b.runSeasonSurface('Trades',()=>b.renderTradeWorkspace([],{},1,10,true,{targets:[target]}),b.els.tradeStatus,b.els.tradeList);
 const html=b.els.tradeList.innerHTML;assert.equal(b.seasonTradeDiagnostic().status,'CURRENT');release();assert.equal((await old).ok,false);assert.equal(b.els.tradeList.innerHTML,html);assert.equal(b.seasonTradeDiagnostic().status,'CURRENT');assert.equal(b.seasonTradeDiagnostic().watchDisplayed,3);
}
console.log('TRADE_TERMINAL_PUBLICATION_PASS ownership expiry/recovery, success, validation/DOM failure, same/new revision overlap');

// Bounded evidence diagnostics: real missing-evidence calculation and synthetic ordering pressure.
{
 const d=missing.s.evidenceBlockerDiagnostics;
 assert.equal(d.totalCalls,50);assert.equal(d.samples.length,4);assert(d.truncated);
 assert.equal(d.representedCalls+d.omittedCalls,d.totalCalls);
 assert(d.samples.every(s=>s.roster==='2'&&s.blockers.some(x=>x.playerId==='oqb'&&x.phase==='OPPONENT_BEFORE')));
 assert(d.samples.every(s=>s.blockers.length<=4&&!('key' in s)));
 assert.equal(good.s.evidenceBlockerDiagnostics.totalCalls,0);
}
{
 const {b,mine,opp}=statusFixture();let calls=0;
 // Collection-only injection: unchanged real package enumeration; no claim of real player evidence.
 b.seasonTradeDecision=()=>{const n=++calls;return {actionable:false,diagnostic:{legal:true,category:n<=12?'LOCKED':'EVIDENCE_BLOCKED',blockers:[b.seasonTradeBlocker(n<=12?'CURRENT_WEEK_LOCKED':'PROJECTION_UNAVAILABLE',{p:{id:n<=12?'locked_'+n:'oqb',name:'Simulation',team:'MIN'}},n<=12?'PACKAGE':'OPPONENT_BEFORE',n<=12?'game_context':'projected_points')]}};};
 const work=b.seasonTradeOfferWork(mine,opp,opp[2]);let step,yields=0;do{step=work.next();if(!step.done)yields++;}while(!step.done);
 const g=step.value,s=b.seasonSummarizeTradeFunnel([{...g,slot:2}]),d=s.evidenceBlockerDiagnostics;
 assert.equal(g.funnel.blockers.length,8);assert(g.funnel.blockers.every(x=>x.reason==='CURRENT_WEEK_LOCKED'));
 assert(yields>0);assert.equal(d.totalCalls,calls-12);assert.equal(d.samples.length,4);
 assert(d.samples.every(x=>x.blockers[0].reason==='PROJECTION_UNAVAILABLE'));
 const twice=b.seasonSummarizeTradeFunnel([{...g,slot:2},{...g,slot:2}]).evidenceBlockerDiagnostics;
 assert.equal(twice.representedCalls,2*d.representedCalls);assert.equal(twice.totalCalls,2*d.totalCalls);
 assert.deepEqual(Array.from(twice.samples,x=>x.occurrences),Array.from(d.samples,x=>2*x.occurrences));
 const distinct={funnel:{categories:{EVIDENCE_BLOCKED:1},evidenceSamples:[{key:'different',roster:'3',give:['a'],get:['b'],occurrences:1,blockers:[]}]},slot:3};
 const overflow=b.seasonSummarizeTradeFunnel([{...g,slot:2},distinct]).evidenceBlockerDiagnostics;
 assert.equal(overflow.samples.length,4);assert.equal(overflow.omittedCalls,d.omittedCalls+1);
 assert.equal(overflow.representedCalls+overflow.omittedCalls,overflow.totalCalls);
 // Export-only whitelist: unknown upstream fields never enter the diagnostic sample.
 b.seasonTradeDecision=()=>({actionable:false,diagnostic:{category:'EVIDENCE_BLOCKED',secret:'DO_NOT_EXPORT',blockers:[{reason:'PROJECTION_UNAVAILABLE',phase:'OPPONENT_BEFORE',evidence:'projected_points',playerId:'oqb',player:'X'.repeat(500),team:'MIN',secret:'DO_NOT_EXPORT'}]}});
 const bounded=b.seasonSummarizeTradeFunnel([{...b.seasonDrainWorkSync(b.seasonTradeOfferWork(mine,opp,opp[2])),slot:2}]).evidenceBlockerDiagnostics;
 assert(!JSON.stringify(bounded).includes('DO_NOT_EXPORT'));assert(bounded.samples.every(x=>x.blockers[0].player.length===80));
 console.log('TRADE_EVIDENCE_SAMPLES_PASS '+JSON.stringify({calls,yields,total:d.totalCalls,represented:d.representedCalls,omitted:d.omittedCalls,samples:d.samples.length}));
}
{
 const {b,mine,opp}=statusFixture();
 b.seasonTradeDecision=()=>({actionable:false,diagnostic:{category:'EVIDENCE_BLOCKED',blockers:[]}});
 const target={...b.seasonDrainWorkSync(b.seasonTradeOfferWork(mine,opp,opp[2])),slot:2,x:opp[2]};
 await b.renderTradeWorkspace([],{},1,10,true,{targets:[target]});
 assert(b.seasonTradeDiagnostic().evidenceBlockerDiagnostics.totalCalls>0);
 b.seasonRenderRevision++;
 assert.equal(b.seasonTradeDiagnostic().evidenceBlockerDiagnostics,undefined);
 console.log('TRADE_EVIDENCE_SNAPSHOT_FENCE_PASS');
}
