import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import evidence from '../weekly-evidence-v2.js';

const app=fs.readFileSync('app.js','utf8').replaceAll('\r\n','\n');
const section=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
const source=[
  section('const seasonCompareFutureCache=', 'function seasonCompareFutureWeeks'),
  section('function seasonCompareFutureWeeks','async function seasonDirectCompareHandle'),
  app.match(/async function seasonDirectCompareHandle[^]*?\n}/)[0],
  app.match(/^function seasonEvidenceContext.*$/m)[0],
  app.match(/^function seasonDstTeam.*$/m)[0],
  section('function seasonEvidenceValue(', 'function seasonEvidenceCache(')
].join('\n');

// Synthetic weekly-evidence fixture. Only one selected WR appears in each response.
const season={league_id:'fixture',my_roster:{roster_id:1},league:{season:'2026',settings:{playoff_week_start:15}},current_nfl_week:14};
const players={},seasonRows=[];
for(let i=0;i<71;i++){
  const id=String(i+1),name='WR Player '+i;
  players[id]={full_name:name,position:'WR',team:'AAA',fantasy_data_id:10000+i};
  seasonRows.push({p:{id,name,pos:'WR',team:'AAA'},seasonStatus:'ACTIVE'});
}
for(const [week,missing,responseWeek] of [[16,1,16],[17,0,17],[17,1,16]]){
  const rows=seasonRows.flatMap(({p},i)=>i===missing?[]:[{fpid:10000+i,name:p.name,position_id:'WR',team_id:'AAA',stats:{points:999,points_half:20-i/100}}]);
  const calls=[],box=vm.createContext({
    lastDraftContext:{season,players,seasonRows},PittiWeeklyEvidenceV2:evidence,
    seasonLiveAuthority:()=>true,esc:String,
    seasonDisplayContext:s=>({season:s,context:box.seasonEvidenceContext(s),live:true,now:Date.now()}),
    fpProxyRequest:async url=>{
      calls.push(url);
      return {ok:true,data:{season:2026,week:responseWeek,scoring:'STD',positions:'WR',updated:new Date().toISOString().slice(0,10),players:rows}};
    }
  });
  vm.runInContext(source,box);
  const output={},button={isConnected:true},fields={'a':{value:'1'},'b':{value:'2'},week:{value:String(week)},output};
  const root={querySelector:key=>fields[key.slice(14,-1)]};
  const target={closest:key=>key==='[data-compare-load]'?button:root};
  await box.seasonDirectCompareHandle({type:'click',target});
  assert.deepEqual(calls,['/nfl/2026/projections?week='+week+'&position=WR']);
  const cached=vm.runInContext('[...seasonCompareFutureCache.values()][0]',box);
  if(week===responseWeek)assert.equal(cached.records.filter(r=>['1','2'].includes(r.playerId)).length,1);
  const html=output.innerHTML;
  console.log(week,responseWeek,html);
  assert(html.includes('Woche '+week+': noch keine belastbare Tendenz.'));
  assert.doesNotMatch(html,/vorn|Start|Sit|Delta|999/);
  assert(html.includes('data-compare-load'));
  if(week!==responseWeek)assert.doesNotMatch(html,/WR Player|Half-PPR-Punkte/);
  else{
    const left=missing===1?'WR Player 0: 20 Half-PPR-Punkte':'WR Player 0: keine verifizierte Projektion';
    const right=missing===0?'WR Player 1: 19,99 Half-PPR-Punkte':'WR Player 1: keine verifizierte Projektion';
    assert(html.includes(left)&&html.indexOf(right)>html.indexOf(left));
  }
}
