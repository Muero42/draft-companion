import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import weekly from '../weekly-evidence-v2.js';

const app=fs.readFileSync('app.js','utf8');
const slice=(a,b)=>app.slice(app.indexOf('function '+a+'('),app.indexOf('function '+b+'('));
const box={PittiWeeklyEvidenceV2:weekly};
vm.runInNewContext([slice('seasonRawRosterNote','seasonRosterCardHtml'),slice('seasonEvidenceValue','seasonEvidenceCache'),
  app.match(/^function seasonDstTeam.*$/m)[0]].join('\n'),box);
const now=Date.UTC(2026,11,29,23,30),context={season:2026,week:17,scoring:'HALF_PPR'};
const row={seasonStatus:'ACTIVE',p:{id:'w1',pos:'WR',team:'BUF'}};
const record={...context,schema:weekly.SCHEMA,playerId:'w1',sleeperId:'w1',team:'BUF',mappingMethod:'EXACT_SLEEPER_ID_POSITION_TEAM',
  metric:'projected_points',value:13.6,position:'WR',unit:'HALF_PPR_POINTS',status:'VERIFIED',confidence:.95,sourceId:'sleeper_rotowire',
  sourceUrl:'https://api.sleeper.app/projections/nfl/2026/17?season_type=regular',sourceTimePrecision:'RETRIEVAL',
  verifiedAt:now,expiresAt:now+60000,provenance:{provider:'Sleeper / Rotowire',providerScope:'WEEKLY',field:'stats.pts_half_ppr',
    category:'proj',seasonType:'regular',company:'rotowire',providerUpdatedAt:now-60000}};
const read=(records,player=row)=>box.seasonRawRosterNote(player,records,context,now);
assert.equal(read([record]).value,13.6);
assert.equal(read([{...record,value:0}]).value,0);
assert.equal(read([]),null);
assert.equal(read([record,record]),null);
assert.equal(read([record],{...row,seasonStatus:'RESERVE'}),null);
for(const change of [{week:16},{season:2025},{team:'DET'},{position:'TE'},{sleeperId:'w2'},{playerId:'w2'},
  {scoring:'PPR'},{unit:'STD_POINTS'},{conflict:true},{value:null},{value:NaN},{value:-1},{expiresAt:now},
  {sourceUrl:record.sourceUrl.replace('/17','/16')},{sourceId:'fantasypros'},{provenance:{...record.provenance,field:'stats.pts_ppr'}}])
  assert.equal(read([{...record,...change}]),null,JSON.stringify(change));
console.log('PASS roster fallback evidence');
