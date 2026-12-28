import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import weekly from '../weekly-evidence-v2.js';

const app=fs.readFileSync('app.js','utf8');
const now=Date.parse('2026-10-03T12:00Z');
const box=vm.createContext({Date:{now:()=>now,parse:Date.parse},PittiWeeklyEvidenceV2:weekly,
  seasonEvidenceContext:s=>({season:2026,week:s.current_nfl_week}),seasonDstTeam:t=>t,
  seasonLiveAuthority:s=>s.live,seasonRosterAuthority:()=>true});
vm.runInContext(app.slice(app.indexOf('const seasonCompareFutureCache='),app.indexOf('function seasonCompareFutureKey(')),box);
for(const [live,week,bye] of [[4,5,false],[15,16,true]]){
  const season={current_nfl_week:live,user_id:'owner',roster_id:4,league_id:'fixture',live:true,
    my_roster:{owner_id:'owner',roster_id:4},openingRound:bye?{result:'BYE',nextWeek:week}:null};
  const c={season,players:{k:{position:'K',team:'GB'},GB:{position:'DEF',team:'GB'}}};
  const row={player_id:'k',player:{position:'K'},category:'proj',sport:'nfl',season_type:'regular',season:'2026',week,
    team:'GB',opponent:'CHI',stats:{pts_half_ppr:0},updated_at:now-10000,company:'rotowire'};
  const game={team:'GB',opponent:'CHI',eventId:'fixture',kickoffAt:new Date(now+3600000).toISOString(),
    status:'VERIFIED',locked:false,gameState:'PREGAME'};
  let calls=0;
  const read=(o=c)=>box.seasonFutureRead(o,week);
  const show=(o=c,g=game,time=now,p={id:'k',pos:'K',team:'GB'})=>box.seasonSpecialPreview(o,week,p,g,time);
  let rows=[row,{...row,player_id:'GB',player:{position:'DEF'},stats:{pts_half_ppr:7.25}}];
  box.jf=async url=>{
    calls++;
    assert.equal(url,'/api/weekly-public-evidence?season=2026&week='+week);
    return {season:2026,week,sleeperProjectionPayload:{season:2026,week,verifiedAt:now,rows,
      sourceUrl:'https://api.sleeper.app/projections/nfl/2026/'+week+'?season_type=regular'}};
  };
  await Promise.all([read(),read()]);
  assert.equal(calls,1);
  assert.match(show(),/0,00 Pkt.*vorläufig.*Anbieterstandard/);
  assert.match(show(c,game,now,{id:'GB',pos:'DST',team:'GB'}),/7,25 Pkt/);
  for(const patch of [{locked:true},{gameState:'FINAL'},{opponent:'KC'},{team:'CHI'},{status:'BYE'},{eventId:null}])
    assert.equal(show(c,{...game,...patch}),'');
  assert.equal(show(c,game,now+60000),'');
  for(const patch of [{user_id:'other'},{roster_id:5},{live:false},{current_nfl_week:week},{league_id:'other'}]){
    Object.assign(season,patch);
    assert.equal(show(),'');
    Object.assign(season,{user_id:'owner',roster_id:4,live:true,current_nfl_week:live,league_id:'fixture'});
  }
  for(rows of [[row,row],[{...row,week:live}],[{...row,team:'CHI'}],[{...row,company:'other'}],[{...row,opponent:'NE'}],[]]){
    const next={...c};
    await read(next);
    assert.equal(show(next),'');
  }
}
console.log('PASS provisional K/DST shared read, normal/bye targets, identity, chronology and game isolation');
