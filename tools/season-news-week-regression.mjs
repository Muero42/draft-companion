import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {roleNews} from '../season-decision-engine-v1.mjs';

const app=fs.readFileSync('app.js','utf8'),now=Date.now();
const season={ok:true,source:'Sleeper direct',generated_at:now,player_directory:{fetchedAt:now},league_rosters:Array(10).fill({}),ownership:{},league:{season:'2026',roster_positions:['RB']},current_nfl_week:16};
const event={playerId:'42',eventKey:'inactive',evidenceType:'INJURY',status:'OUT',eventOccurredAt:now-7200000,sourcePublishedAt:now-7100000,observedAt:now,verifiedAt:now-60000,sourceId:'official',sourceUrl:'https://example.test/fixture',sourceTier:0,sourceOriginality:'primary',verified:true};
const graph={playerId:'42',status:'VERIFIED',verifiedAt:now-500,sourceUrl:'https://example.test/fixture',successors:[{playerId:'77',functionalRole:'early_down',roleEvidenceUrl:'https://example.test/role',confidence:.8}]};
let rows=[];
const c=vm.createContext({Date,lastDraftContext:{season},loadResearchEvents:()=>rows,saveResearchEvents:x=>{rows=x;return {ok:true}},updateResearchCacheStatus(){},norm:String,clamp:v=>v,store:{get:()=>[graph]},esc:String});
const section=(a,b)=>app.slice(app.indexOf('function '+a+'('),app.indexOf('function '+b+'('));
vm.runInContext(section('evidenceIdentity','researchEventsAt')+app.match(/^function seasonEvidenceContext.*$/m)[0]+'\n'+section('seasonLiveAuthority','seasonRosterAuthority')+section('seasonNewsReactions','fpStoreKey'),c);
function assess(){
  const [r]=c.seasonNewsReactions(rows,[graph],season,now);
  return [r.status,roleNews([r],'77',now-8000000,now).status,c.seasonNewsHtml().includes('VERIFIED_IMPACT')];
}
const active=['VERIFIED_IMPACT','VERIFIED',true],inactive=['PROVISIONAL_WATCH','UNAVAILABLE',false];
for(const [fields,want] of [[{week:15},inactive],[{week:16},active],[{},active],[{week:'UNKNOWN'},active],[{payload:{week:'15'}},inactive],[{week:16,payload:{week:15}},inactive]]){
  rows=[];
  c.appendResearchEvidence({...event,...fields});
  assert.equal(rows.length,1);
  assert.match(c.seasonNewsHtml(),/42/);
  assert.deepEqual(assess(),want,JSON.stringify(fields));
}
rows=[];
for(const week of [15,16])c.appendResearchEvidence({...event,week});
assert.deepEqual(assess(),active);
season.current_nfl_week=17;
assert.deepEqual(assess(),inactive);
season.current_nfl_week=15;
assert.deepEqual(assess(),active);
console.log('PASS explicit conflict blocked, matching and unspecified week retain prior behavior');
