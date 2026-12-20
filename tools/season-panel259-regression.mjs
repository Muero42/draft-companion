import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as api from '../season-decision-engine-v1.mjs';

const name='Sean Koerner', id='120', key='MISSING:'+name;
const context={season:2026,week:15}, now=Date.now(), completedWeeks=[14];
const panels={},directories={},snapshots=[];
for(const position of api.POSITIONS){
  const directory=api.CORE[position].map((n,i)=>({name:n,id:n===name?id:String(i+1),sourceUpdatedAt:now}));
  const input={...context,position,completedWeeks,now};
  const previous=api.adaptivePanel({...input,directory:directory.filter(e=>e.id!==id)});
  const before=structuredClone(previous), weight=previous.targetWeights[key];
  assert(weight>0);
  const resolve=(rows,prior=previous)=>api.adaptivePanel({...input,directory:rows,previous:prior});
  const fixed=resolve(directory);
  assert.equal(fixed.targetWeights[id],weight,position+' missing canonical weight');
  assert.deepEqual(fixed,api.adaptivePanel({...input,directory}));
  assert.deepEqual(resolve(directory,fixed),fixed);
  assert.deepEqual(previous,before);
  assert.equal(fixed.coverage,0);
  assert.equal(fixed.experts.find(e=>e.id===id).effectiveWeight,0);
  const trained=structuredClone(previous);
  const donor=directory[0].id;
  trained.targetWeights[donor]-=.01;
  trained.targetWeights[key]+=.01;
  for(const e of trained.experts)e.configuredWeight=trained.targetWeights[e.id];
  const { [key]:stored,...others }=trained.targetWeights;
  assert.deepEqual(resolve(directory,trained).targetWeights,{...others,[id]:stored});
  const stuck=structuredClone(fixed);
  stuck.targetWeights=before.targetWeights;
  stuck.experts.find(e=>e.id===id).configuredWeight=0;
  assert.deepEqual(resolve(directory,stuck),fixed);
  const row=directory.find(e=>e.id===id);
  for(const rows of [[],[...directory,row],[...directory,{...row,id:'999'}],[...directory,{...row,name:'Different'}],
    directory.map(e=>e===row?{...row,position:'K'}:e),directory.map(e=>e===row?{...row,week:14}:e)]){
    assert.deepEqual(resolve(rows).targetWeights,before.targetWeights);
  }
  for(const change of [{id:'999'},{name:'Different'},{membershipState:'CHALLENGER'}]){
    const altered=structuredClone(previous);
    Object.assign(altered.experts.find(e=>e.id===key),change);
    assert.deepEqual(resolve(directory,altered).targetWeights,before.targetWeights);
  }
  const swapped=directory.map(e=>e===row?{...row,id:'999'}:e);
  assert.deepEqual(resolve(swapped).targetWeights,before.targetWeights);
  assert.deepEqual(resolve(swapped,stuck).targetWeights,before.targetWeights);
  const conflict={...previous,targetWeights:{...before.targetWeights,[id]:0}};
  assert.deepEqual(resolve(directory,conflict).targetWeights,conflict.targetWeights);
  panels[position]=previous;
  directories[position]={...context,position,experts:directory};
  for(const expert of directory)snapshots.push({...context,position,expertId:expert.id,expertName:expert.name,generatedAt:now,
    ranks:Array.from({length:api.POLICY.depth[position]},(_,i)=>[String(i+1),i+1,now+3600000,now,now])});
}

// Run both panel passes through the Companion's cached source and learning store.
const app=fs.readFileSync('app.js','utf8');
const section=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const code=[section('const norm=', '\n'),section('function normalizedExpertName(', '\n'),
  section('function exactRankingExpertMap(', 'async function resolveSeasonWeeklyExpertIds'),
  section('let seasonDecisionSources=', 'const SEASON_ACQUISITION_REASONS'),
  section('function seasonDecisionReadLearning(', 'async function prepareSeasonDecisionEvidence('),
  'seasonDecisionSources=source;refreshSeasonDecisionSources(lastDraftContext.season)'].join('\n');
const season={},source={schema:'pitti.season-decision-sources.v1',...context,verifiedAt:now,directories,usage:{completedWeeks}};
let saved,rendered=false;
await vm.runInNewContext(code,{source,PittiSeasonDecisionV1:api,lastDraftContext:{season},navigator:{onLine:true},
  seasonLiveAuthority:()=>true,seasonEvidenceContext:()=>context,seasonAcquisitionStore:()=>({expertAcquisition:{byPosition:{}}}),
  store:{get:k=>k==='pitti.season-expert-learning.v1'?{schema:k,panels:structuredClone(panels),ledger:[],snapshots}:null},
  localStorage:{setItem:(k,v)=>{saved=JSON.parse(v)}},seasonAcquisitionPersist(){},prepareSeasonDecisionEvidence(){},
  queueSeasonRerender(){rendered=true}});
assert(rendered);
for(const position of api.POSITIONS){
  const panel=saved.panels[position], expert=panel.experts.find(e=>e.id===id);
  assert.equal(panel.targetWeights[id],panels[position].targetWeights[key]);
  assert(!Object.hasOwn(panel.targetWeights,key));
  assert.equal(panel.coverage,1);
  assert(expert.effectiveWeight>0);
}
console.log('PASS QB/RB/WR/TE identity, ambiguity, unchanged training, Companion refresh and persistence');
