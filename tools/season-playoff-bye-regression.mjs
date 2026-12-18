import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app=fs.readFileSync('app.js','utf8');
const league={league_id:'fixture',sport:'nfl',season:'2026',total_rosters:10,
  settings:{leg:15,playoff_week_start:15,playoff_teams:6,playoff_round_type:0}};
const rosters=Array.from({length:10},(_,i)=>({roster_id:i+1,owner_id:'u'+(i+1),players:[]}));
const bracket=[{m:1,r:1,t1:5,t2:1},{m:2,r:1,t1:8,t2:9},{m:3,r:2,t1:4,t2:null},{m:4,r:2,t1:2,t2:null},
  {m:5,r:2,t1:null,t2:null,p:5},{m:6,r:3,t1:null,t2:null,p:1,t1_from:{w:3},t2_from:{w:4}},
  {m:7,r:3,t1:null,t2:null,p:3,t1_from:{l:3},t2_from:{l:4}}];
const bye=[{roster_id:4,matchup_id:null}];
async function sync(games=bracket,rows=bye,id=4,week=15){
  const calls=[],b={S:'fixture',SEASON_LEAGUE_ID_KEY:'league',SEASON_USER_ID_KEY:'user',
    els:{slot:{value:9}},lastDraftContext:null,console,
    store:{text:k=>k==='league'?'fixture':'u'+id,get:()=>null,set(){},setText(){}},
    jf:async url=>{
      const path=url.split('?')[0];calls.push(path);
      if(path==='fixture/league/fixture')return {...league,settings:{...league.settings,leg:week}};
      if(path.endsWith('/rosters'))return rosters;
      if(path.endsWith('/winners_bracket')){if(!games)throw Error('offline');return games;}
      if(path.endsWith('/matchups/15'))return rows;
      return [];
    }};
  vm.runInNewContext(app.slice(app.indexOf('function seasonOpeningKey'),app.indexOf('function seasonRosterRows'))+
    app.match(/function seasonEvidenceContext.*$/m)[0],b);
  const state=await b.fetchSeasonLeagueState({});
  assert.equal(state.ok,true);
  assert.deepEqual(calls.filter(p=>/matchups|bracket/.test(p)),[14,15].includes(week)?
    ['fixture/league/fixture/winners_bracket','fixture/league/fixture/matchups/15']:[]);
  return {state,notice:b.seasonOpeningNotice};
}
const {state,notice}=await sync();
const lagging=(await sync(bracket,bye,4,14)).state;
assert.equal(notice(lagging),'');
assert.match(notice({...lagging,current_nfl_week:15}),/W16 zuerst.*Freilos/);
assert.match(notice(state),/W16 zuerst.*Freilos.*Kein Wechsel oder Gebot/);
assert.equal(notice({...state,current_nfl_week:16}),'');
assert.match(notice({...state,roster_id:2}),/nicht bestätigt/);
for(const [games,rows] of [[null,bye],[bracket,[]],[bracket,[{roster_id:4}]],[bracket,[...bye,...bye]],
  [bracket,[{roster_id:4,matchup_id:1}]],[bracket.slice(1),bye],[[...bracket,{...bracket[5],m:8}],bye],
  [bracket.map(g=>g.m===1?{...g,t1:4}:g),bye],[bracket.map(g=>g.m===6?{...g,t1_from:{w:4}}:g),bye]]){
  assert.match(notice((await sync(games,rows)).state),/nicht bestätigt/);
}
assert.equal(notice((await sync(bracket,[{roster_id:5,matchup_id:1}],5)).state),'');
assert.equal(notice((await sync(bracket,bye,4,16)).state),'');
console.log('PASS Sleeper sync, explicit bye, active opponent, unknown sources, identity and week boundaries');
