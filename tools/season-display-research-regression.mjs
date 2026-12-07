import {checkArchivedPartOfMixedTest} from './companion-preview-frozen-history.mjs';
import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
import {beforeVerifiedByeRuntime} from './rc4245-display-preview-baseline.mjs';
import {beforeByePreviewRuntime} from './rc4246-bye-preview-baseline.mjs';
const app=fs.readFileSync('app.js','utf8');const start=app.indexOf('function seasonRosterDisplayModel('),end=app.indexOf('\nfunction ',start+1);let value=7.5,game={status:'VERIFIED',locked:false};const unavailable=()=>({status:'UNAVAILABLE'});
const box={seasonEvidenceValue:(r,id,m)=>m==='projected_points'?{status:value===null?'UNAVAILABLE':'VERIFIED',value}:{status:'VERIFIED',value:33},seasonDstTeam:x=>x,seasonActualPoints:unavailable,seasonMatchupSignal:unavailable,seasonEnvironmentSignal:unavailable,seasonWeatherSignal:unavailable,seasonRoleSignal:unavailable};vm.createContext(box);vm.runInContext(app.slice(start,end),box);
const context={records:[],context:{},now:1,valid:true,live:true,api:{contextForTeam:()=>game},season:{}};const row={p:{id:'synthetic-reserve',name:'Simulated RB',pos:'RB',team:'SEA'},seasonStatus:'ACTIVE'};const results=[];
for(const [label,status,points,locked,expected]of [['active','ACTIVE',7.5,false,'7.5'],['reserve valid','RESERVE',7.5,false,'7.5'],['reserve zero','RESERVE',0,false,'0.0'],['reserve missing','RESERVE',null,false,'—'],['reserve locked','RESERVE',7.5,true,'7.5']]){row.seasonStatus=status;value=points;game.locked=locked;const m=box.seasonRosterDisplayModel(row,context);assert.equal(m.score,expected);results.push({label,projection:m.projection,score:m.score,rank:m.rank});}
// Actual lineup/acquisition functions, synthetic source boundaries from existing fixture.
const src=fs.readFileSync('tools/season-p0-advisory-regression.mjs','utf8');const {b,cache,season,mine,player,record}=new Function('fs','vm','assert',src.slice(src.indexOf('const original='),src.indexOf('const decision='))+';return {b,cache,season,mine,player,record};')(fs,vm,assert);
const fa=player('free-sim','WR');fa.p.team='OK';mine.forEach((x,i)=>x.p.team=i===4?'UNKNOWN':'OK');season.my_roster.starters=mine.slice(0,4).map(x=>x.p.id);
cache.set('v190_seasonEvidence',[...mine,fa].flatMap(x=>[record(x,'projected_points',x===fa?16:12),record(x,'trade_value',20)]));b.PittiGameContextV1.contextForTeam=(s,t)=>t==='UNKNOWN'?null:{status:'VERIFIED',locked:false};
const blocked=b.seasonAcquisitionDecision(mine[2],fa,mine,season);assert.equal(blocked.diagnostic.playerId,mine[4].p.id);assert.equal(blocked.diagnostic.phase,'BEFORE_LINEUP');assert.equal(blocked.diagnostic.reason,'CURRENT_GAME_CONTEXT_UNRESOLVED');
b.PittiGameContextV1.contextForTeam=()=>({status:'VERIFIED',locked:false});const recovered=b.seasonAcquisitionDecision(mine[2],fa,mine,season);assert.equal(recovered.utility,4);
const out={simulation:true,realCharbonnetProjection:'UNKNOWN_NO_CURRENT_EXPORT',renderer:results,benchBlocker:blocked.diagnostic,recoveredUtility:recovered.utility};console.log(JSON.stringify(out));
for(const status of ['STALE','CONFLICT','UNAVAILABLE']){box.seasonEvidenceValue=(r,id,m)=>({status,value:7.5});assert.equal(box.seasonRosterDisplayModel(row,context).projection,null);assert.equal(box.seasonRosterDisplayModel(row,context).score,'—');}
console.log('DISPLAY_RESEARCH_REGRESSION_PASS');

if(!checkArchivedPartOfMixedTest('tools/season-display-research-regression.mjs')){
// All decision functions remain byte-identical to the authorized baseline.
const {execFileSync}=await import('node:child_process');
const baseline=execFileSync('git',['show','5d28be1c92046ddf4593c9374f69fb6e3d1ad8c0:app.js'],{encoding:'utf8',maxBuffer:16000000}).replace(/\r\n/g,'\n');
const normalized=beforeVerifiedByeRuntime(beforeByePreviewRuntime(app)),fn=(s,n)=>{const i=s.indexOf('function '+n+'(');assert(i>=0,n);return s.slice(i,s.indexOf('\nfunction ',i+1));};
for(const name of ['seasonAcquisitionDecision','seasonProjectionLineup','seasonCurrentWeekEligibility','seasonTradeTargetPool','seasonTradeTargetWork','seasonTradeOfferWork','seasonTradeDecision'])assert.equal(fn(normalized,name),fn(baseline,name),name+' unchanged');
}
box.seasonEvidenceValue=(r,id,m)=>({status:'VERIFIED',value:0,sourceId:'synthetic',expiresAt:100});row.seasonStatus='RESERVE';row.p.injury='IR';game.locked=false;
const reserved=box.seasonRosterDisplayModel(row,context);assert.equal(reserved.score,'0.0');assert(reserved.badges.some(b=>b.label==='Reserve/IR'));assert(reserved.badges.some(b=>b.label==='IR'));assert.equal(reserved.provenance.projection.sourceId,'synthetic');
console.log('DECISION_FUNCTION_PARITY_PASS');
