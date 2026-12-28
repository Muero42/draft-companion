import assert from 'node:assert/strict';
import evidence from '../weekly-evidence-v2.js';

// Deliberate cross-namespace numeric collisions, including within one position.
const players={
  one:{full_name:'First Runner',position:'RB',team:'LV',fantasy_data_id:12},
  two:{full_name:'Other Runner',position:'RB',team:'NE',fantasy_data_id:11}
};
const row={player_id:11,player_name:'First Runner',player_team_id:'LV',player_position_id:'RB'};
const map=(patch={},directory=players)=>evidence.mapFantasyProsPlayer({...row,...patch},evidence.sleeperIndexes(directory));
assert.equal(map().player.id,'one');
assert.equal(map().sourcePlayerId,'11');
assert.equal(map().method,'EXACT_NAME_POSITION_TEAM');
for(const patch of [{player_name:''},{player_team_id:null},{player_team_id:'NE'},{player_position_id:'WR'},
  {team_id:'NE'},{name:'Other Runner'},{fpid:12}])assert.equal(map(patch).ok,false);
assert.equal(map({},{...players,three:players.one}).reason,'NAME_POSITION_COLLISION');
const context={season:2026,week:17,scoring:'HALF_PPR',verifiedAt:Date.parse('2026-12-30T10:00:00Z')};
const rows=Array.from({length:evidence.RANK_MIN_COUNTS.RB},(_,i)=>{
  const name='Fixture Runner '+i;
  players['r'+i]={full_name:name,position:'RB',team:'NE'};
  return {...row,player_id:100+i,player_name:name,player_team_id:'NE',rank_ecr:i+1};
});
const lane=list=>evidence.weeklyRankLane({RB:{season:2026,week:17,scoring:'HALF',last_updated:'12/30',players:list}},
  {...context,sleeperPlayers:players}).records;
const valid=lane(rows);
assert.equal(valid.length,rows.length);
assert(evidence.weeklyRecordChronology(valid[0],context,context.verifiedAt));
assert(!evidence.weeklyRecordChronology({...valid[0],mappingMethod:'FANTASY_DATA_ID'},context,context.verifiedAt));
for(const duplicate of [{...rows[1],player_id:100},{...rows[0],player_id:101}])
  assert.deepEqual(lane([rows[0],duplicate,...rows.slice(2)]).map(r=>r.playerId),valid.slice(2).map(r=>r.playerId));
console.log('PASS weekly evidence namespace, collisions and stale mapping');
