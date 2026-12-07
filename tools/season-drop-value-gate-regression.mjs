import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const src=fs.readFileSync('tools/season-p0-advisory-regression.mjs','utf8');
const {b,cache,season,mine,player,record,functionSource}=new Function('fs','vm','assert',src.slice(src.indexOf('const original='),src.indexOf('const decision='))+';return {b,cache,season,mine,player,record,functionSource};')(fs,vm,assert);
b.norm=s=>String(s).toLowerCase();
for(const n of ['postDraftOpportunityProxy','postDraftUpsideProxy','freshAcquisitionEvidence','seasonHorizonSplit','postDraftSwapScore','waiverMarketSummary'])vm.runInContext(functionSource(n).replace('let seasonUnitEvidence=null;',''),b);
b.clamp=(v,l,h)=>Math.max(l,Math.min(h,v));b.researchPlayerState=()=>[];b.researchHint=()=>'';b.week1WaiverMarketSignal=()=>null;b.waiverOpponentMarket=()=>[];
const fa=player('free-retention-sim','WR',100);fa.p.team='FA';mine.forEach(x=>x.p.team=x.p.id==='qb'?'QB':'OK');mine[2].r.rank=1;b.lastDraftContext.players[fa.p.id]={position:'WR'};
const good=()=>({status:'VERIFIED',locked:false});b.PittiGameContextV1.contextForTeam=good;
const setup=(values,patch={})=>cache.set('v190_seasonEvidence',[...mine.map(x=>record(x,'projected_points',x===mine[2]?0:12)),record(fa,'projected_points',10),record(fa,'broad_weekly_ecr_rank',20),...(values?[record(mine[2],'trade_value',values[0]),record(fa,'trade_value',values[1],patch)]:[])]);
const score=()=>b.postDraftSwapScore(mine[2],fa,{rows:mine,season});
let checks=0;const hold=reason=>{const x=score();assert.equal(x.action,'HOLD');assert.equal(x.structural.dropValue.reason,reason);assert.equal(x.structural.utility,10);checks++;return x;};
setup([100,1]);hold('DROP_VALUE_LOSS');
setup(null);let x=hold('DROP_VALUE_UNVERIFIED');b.lastPostDraftPairs=[x];b.lastPostDraftPairs.diagnosticBinding=b.seasonWaiverDiagnosticBinding();b.lastPostDraftPairs.advisoryContext=b.lastDraftContext;b.renderWaiverWorkspace(true);assert.match(b.els.waiverList.innerHTML,/RECHERCHE/);assert.doesNotMatch(b.els.waiverList.innerHTML,/WATCH: ADD|CLEAR ADD:|WATCH ·|Beratungsnutzen/);checks++;
for(const patch of [{expiresAt:1},{sourceEdition:'different'},{sourceId:'different'},{conflict:true},{playerId:'wrong'},{week:99},{sourceUrl:''}]){setup([1,10],patch);hold('DROP_VALUE_UNVERIFIED');}
setup([1,10]);x=score();assert.equal(x.action,'CLEAR ADD');assert.equal(x.structural.dropValue.delta,9);assert.equal(x.structural.utility,10);checks++;
b.lastPostDraftPairs=[x];b.lastPostDraftPairs.diagnosticBinding=b.seasonWaiverDiagnosticBinding();b.lastPostDraftPairs.advisoryContext=b.lastDraftContext;
setup(null);b.renderWaiverWorkspace(true);assert.match(b.els.waiverList.innerHTML,/RECHERCHE/);assert.doesNotMatch(b.els.waiverList.innerHTML,/WATCH: ADD|CLEAR ADD:/);checks++;
// Both original positive-card and P0 composite-HOLD advisory routes revalidate retention.
b.lastPostDraftPairs=[{...x,action:'HOLD',suppressionReason:'NON_POSITIVE_COMPOSITE_SCORE'}];b.lastPostDraftPairs.diagnosticBinding=b.seasonWaiverDiagnosticBinding();b.lastPostDraftPairs.advisoryContext=b.lastDraftContext;assert.doesNotMatch(b.seasonWaiverAdvisoryHtml(b.lastPostDraftPairs),/WATCH ·|Beratungsnutzen/);checks++;
setup([10,10]);assert.equal(score().action,'CLEAR ADD');checks++;
setup([100,1]);mine[2].p.bye=season.transaction_round;hold('DROP_VALUE_LOSS');mine[2].p.injury='OUT';hold('DROP_VALUE_LOSS');delete mine[2].p.injury;
// No new BYE exception: unavailable authoritative game context remains unavailable.
b.PittiGameContextV1.contextForTeam=()=>null;assert.equal(score().structural.diagnostic.reason,'CURRENT_GAME_CONTEXT_UNRESOLVED');b.PittiGameContextV1.contextForTeam=good;checks++;
setup([1,10]);season.ownership[fa.p.id]={roster_id:2};assert.equal(score().structural.diagnostic.reason,'OWNERSHIP_UNCONFIRMED');delete season.ownership[fa.p.id];checks++;
b.PittiGameContextV1.contextForTeam=(s,t)=>t==='FA'?{status:'VERIFIED',locked:true}:good();assert.equal(score().structural.diagnostic.reason,'CURRENT_WEEK_LOCKED');b.PittiGameContextV1.contextForTeam=good;checks++;
const slots=season.league.roster_positions;season.league.roster_positions=['QB','RB','WR','TE'];assert.equal(score().structural.diagnostic.reason,'CAPACITY_EXCEEDED');season.league.roster_positions=slots;checks++;
const app=fs.readFileSync('app.js','utf8');assert(app.includes("filter(d=>d.legal&&d.action!=='HOLD'"));assert(app.includes("filter(x=>x.action!=='HOLD').sort"));checks++;
console.log(JSON.stringify({status:'DROP_VALUE_GATE_FOCUSED_PASS',checks,simulation:true,retention:'same verified source/edition, total required outgoing values <= incoming; no additive scoring',research:'visible without positive drop verdict'}));
