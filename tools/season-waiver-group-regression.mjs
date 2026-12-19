import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const template=fs.readFileSync('tools/season-waiver-render-consistency-regression.mjs','utf8');
const {b,stored}=new Function('fs','vm','assert',template.slice(template.indexOf('const s='),template.indexOf('let calls='))+';return {b,stored};')(fs,vm,assert);
const drop={p:{id:'protected',name:'Test Starter',pos:'WR'}};
const blocked=Array.from({length:5},(_,i)=>({
  fa:{p:{id:'free'+i,name:'Test QB '+i,pos:'QB',team:'FA'}},drop,action:'HOLD',
  structural:{legal:true,action:'HOLD',dropValue:{status:'LOSS',reason:'DROP_VALUE_LOSS'}}
}));
for(const x of [drop,...blocked.map(x=>x.fa)])b.lastDraftContext.players[x.p.id]={position:x.p.pos};
b.seasonWaiverRelevance=()=>({available:true});
b.seasonWeeklyMetric=p=>({status:'VERIFIED',value:12,sourceId:'Source-'+p.id,expiresAt:Date.now()+60000});
function render(pairs){
  b.seasonWaiverCurrentPairs=()=>Object.assign(pairs,{advisoryContext:b.lastDraftContext});
  b.renderWaiverWorkspace(true);
  return b.els.waiverList.innerHTML;
}
const html=render(blocked);
assert.match(html,/<details class="coach waiver-loss-group"><summary>5 Vergleiche/);
assert.equal(html.match(/class="coach research-card"/g).length,5);
for(const {fa} of blocked){
  assert(html.includes(fa.p.name));
  assert(html.includes('Source-'+fa.p.id));
}
assert.equal(html.match(/DROP_VALUE_LOSS/g).length,5);
assert.doesNotMatch(html,/ACTIONABLE|CLEAR ADD:|FAAB/);
const unknown={...blocked[2],structural:{legal:true,action:'HOLD',dropValue:{status:'UNAVAILABLE',reason:'DROP_VALUE_UNVERIFIED'}}};
const other={...blocked[3],drop:{p:{...drop.p,id:'another'}}};
b.lastDraftContext.players.another={position:'WR'};
const mixed=render([stored,...blocked.slice(0,2),unknown,other]);
assert.match(mixed,/CLEAR ADD: ADD/);
assert.match(mixed,/2 Vergleiche/);
assert.equal(mixed.match(/waiver-loss-group/g).length,1);
assert.match(mixed,/<\/details><\/article><\/details><article class="coach research-card"><h3>RECHERCHE .*Test QB 2.*DROP_VALUE_UNVERIFIED.*Test QB 3/);
assert.doesNotMatch(render([blocked[0],blocked[0]]),/waiver-loss-group/);
console.log('PASS waiver research groups, evidence, identity, dedupe and actionable card');
