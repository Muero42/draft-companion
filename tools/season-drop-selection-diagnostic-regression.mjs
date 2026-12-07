import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';
const src=fs.readFileSync('tools/season-p0-advisory-regression.mjs','utf8');
const {b,functionSource}=new Function('fs','vm','assert',src.slice(src.indexOf('const original='),src.indexOf('const decision='))+';return {b,functionSource};')(fs,vm,assert);
for(const f of ['seasonFaWork','seasonDrainWorkSync','seasonWaiverDiagnosticBinding','seasonWaiverDiagnostic'])vm.runInContext(functionSource(f),b);
const parent=execFileSync('git',['show','f249d3ae470bd798ab45800adc891f1ce705da39:app.js'],{encoding:'utf8',maxBuffer:16e6});
vm.runInContext(parent.slice(parent.indexOf('function seasonFaWork('),parent.indexOf('\nfunction seasonTradeOfferWork(')).replace('function seasonFaWork(','function previousFaWork('),b);
const row=(id,capital)=>({p:{id,name:id,pos:'RB'},seasonStatus:'ACTIVE',capital});
const rows=[row('valuable',3),row('bench',2),row('other',1),row('illegal',0)];
b.postDraftRosterCounts=()=>({});b.seasonRosterCapitalScore=x=>x.capital;b.rankFor=()=>({rank:1});b.adpFor=()=>null;b.seasonWaiverRelevance=()=>({available:true});b.seasonLegalDrop=x=>x.p.id!=='illegal';
let decisions,calls=0;
b.postDraftSwapScore=(drop,fa)=>{calls++;const v=decisions[drop.p.id];return {drop,fa,action:v.action,score:v.score,structural:{utility:v.utility,diagnostic:{reason:v.reason||'EVALUATED'},dropValue:{diagnostic:{comparable:true,delta:v.delta??0,values:[]}}}};};
const run=()=>b.seasonDrainWorkSync(b.seasonFaWork(rows,[{id:'fa',name:'Verified FA',pos:'RB'}]));
const cases=[
 [{action:'HOLD',utility:20,score:25,reason:'DROP_VALUE_LOSS',delta:-99},{action:'CLEAR ADD',utility:3,score:4},{action:'WATCH',utility:5,score:6},'bench','ACTION_PRIORITY'],
 [{action:'HOLD',utility:20,score:25},{action:'HOLD',utility:3,score:4},{action:'HOLD',utility:5,score:6},'valuable','STRUCTURAL_UTILITY'],
 [{action:'HOLD',utility:3,score:5},{action:'HOLD',utility:3,score:4},{action:'HOLD',utility:3,score:3},'valuable','COMPOSITE_SCORE'],
 [{action:'HOLD',utility:3,score:5},{action:'HOLD',utility:3,score:5},{action:'HOLD',utility:3,score:5},'valuable','CAPITAL_ORDER_TIE']
];
for(const [a,c,d,winner,key]of cases){decisions={valuable:a,bench:c,other:d};calls=0;const result=run();assert.equal(calls,3,'no duplicate scoring');const prior=b.seasonDrainWorkSync(b.previousFaWork(rows,[{id:'fa',name:'Verified FA',pos:'RB'}]));assert.equal(JSON.stringify(result.pairs),JSON.stringify(prior.pairs),'decision parity');const s=result.pairs[0].selectionDiagnostic;assert.equal(s.winner.dropPlayerId,winner);assert.equal(s.decidingKey,key);assert.equal(s.evaluated,3);assert.equal(s.structurallyExcluded,1);assert.equal(s.addName,'Verified FA');assert(s.runnerUp);}
const prepared=run();prepared.pairs.diagnosticBinding=prepared.diagnosticBinding;b.lastPostDraftPairs=prepared.pairs;assert.equal(b.seasonWaiverDiagnostic().samples[0].selection.decidingKey,'CAPITAL_ORDER_TIE');b.seasonRenderRevision++;assert.equal(b.seasonWaiverDiagnostic().status,'SUPERSEDED');b.seasonRenderRevision--;
const many=b.seasonDrainWorkSync(b.seasonFaWork(rows,Array.from({length:170},(_,i)=>({id:'fa'+i,name:'FA '+i,pos:'RB'}))));assert.equal(many.pairs.length,160);b.lastPostDraftPairs=many.pairs;b.lastPostDraftPairs.diagnosticBinding=many.diagnosticBinding;assert.equal(b.seasonWaiverDiagnostic().samples.length,4);
const work=b.seasonFaWork(rows,[{id:'fa',name:'FA',pos:'RB'}]);work.next();b.seasonRenderRevision++;let step;do{step=work.next();}while(!step.done);b.lastPostDraftPairs=step.value.pairs;b.lastPostDraftPairs.diagnosticBinding=step.value.diagnosticBinding;assert.equal(b.seasonWaiverDiagnostic().status,'SUPERSEDED');
console.log('DROP_SELECTION_DIAGNOSTIC_PASS: parent decision parity, no extra scoring, priority/utility/score/tie, bounded export, revision invalidation');
