import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({executablePath:process.env.PITTI_CHROME,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  page.setDefaultTimeout(6000);
  const positions=['QB','RB','WR','WR','TE','RB','WR','K','DEF','RB','RB','WR'];
  const players=Object.fromEntries(positions.map((position,i)=>[String(i+1),{position,full_name:'Fixture '+(i+1),team:'BUF',active:true,status:'Active',search_rank:50}]));
  const ids=Object.keys(players);
  const rosters=Array.from({length:10},(_,i)=>({roster_id:i+1,owner_id:'u'+(i+1),players:i?[]:ids.slice(0,11),starters:i?[]:ids.slice(0,8),reserve:i?[]:['11'],taxi:[],settings:{}}));
  const league={league_id:'fixture',sport:'nfl',season:'2026',total_rosters:10,settings:{leg:15,playoff_week_start:15,playoff_teams:6,playoff_round_type:0},roster_positions:['QB','RB','WR','WR','TE','FLEX','WRRB_FLEX','K','DEF','BN','IR']};
  const bracket=[{m:1,r:1,t1:5,t2:4},{m:2,r:1,t1:8,t2:9},{m:3,r:2,t1:1,t2:null},{m:4,r:2,t1:2,t2:null},{m:6,r:3,t1:null,t2:null,p:1,t1_from:{w:3},t2_from:{w:4}}];
  const hook=`
  window.checkLineup=async kind=>{
    const c=lastDraftContext;
    if(kind){
      const season=await fetchSeasonLeagueState({});
      season.player_directory=c.season.player_directory;
      if(kind==='stale')season.generated_at-=600000;
      if(kind==='owner')season.my_roster.owner_id='other';
      if(kind==='week16')season.current_nfl_week=16;
      c.season=season;
      c.seasonRows=seasonRosterRows(season,c.players,[]);
      els.rosterList.innerHTML=seasonLineupHtml(c.seasonRows,season);
    }
    renderRosterBenchAudit(c.seasonRows,c.players,150,true);
    return [c.season.openingRound?.result,c.season.player_directory?.fetchedAt];
  };`;
  let fixture='bye';
  await page.route('**/*',r=>{
    const u=new URL(r.request().url()),f=u.pathname.slice(1)||'index.html';
    const send=json=>r.fulfill({json});
    if(u.host==='127.0.0.1'&&/^[\w.-]+$/.test(f)&&fs.existsSync(f))return r.fulfill(f==='app.js'?{contentType:'application/javascript',body:fs.readFileSync(f,'utf8')+hook}:{path:f});
    if(f==='api/season-players')return send({schema:'pitti.players.v1',fetchedAt:Date.now(),players});
    if(f.endsWith('/state/nfl'))return send({season:'2026',season_type:'regular',week:15});
    if(f.endsWith('/matchups/15')){
      const slots=Array(9).fill('0');
      if(fixture==='partial')slots[5]='6';
      if(fixture==='ir')slots[1]='11';
      if(fixture==='invalid')slots.pop();
      if(fixture==='missing')return send([]);
      return send(rosters.map(x=>({...x,players_points:{},matchup_id:fixture==='active'?1:null,
        week:fixture==='wrongWeek'?16:15,starters:fixture==='active'?ids.slice(0,9):slots})));
    }
    if(f.endsWith('/winners_bracket'))return send(fixture==='active'?bracket.map(x=>x.m===1?{...x,t2:1}:x.m===3?{...x,t1:4}:x):bracket);
    if(f.endsWith('/rosters'))return send(rosters);
    if(f.endsWith('/users'))return send(rosters.map(r=>({user_id:r.owner_id,display_name:r.owner_id})));
    if(f.endsWith('/fixture'))return send(league);
    if(f.includes('/transactions/')||f.endsWith('/picks'))return send([]);
    if(f.includes('/draft/'))return send({league_id:'fixture',slot_to_roster_id:{9:1},settings:{teams:10,rounds:15}});
    return r.fulfill({status:503,json:{}});
  });
  await page.addInitScript(()=>{localStorage.setItem('v118_seasonLeagueId','fixture');localStorage.setItem('v118_seasonUserId','u1')});
  await page.goto('http://127.0.0.1/');
  await page.locator('[data-workspace-target="roster"]').tap();
  await page.waitForFunction(()=>document.querySelector('#rosterList').innerText.includes('Fixture'));
  for(fixture of ['bye','partial','active','missing','invalid','wrongWeek','stale','owner','ir','week16']){
    const [result]=await page.evaluate(kind=>window.checkLineup(kind),fixture==='bye'?null:fixture);
    const roster=await page.locator('#rosterList').innerText(),status=await page.locator('#rosterBenchStatus').innerText(),list=await page.locator('#rosterBenchList').innerText();
    const starters=roster.split('STARTER').pop().split(/BENCH|KADER/)[0];
    const names=starters.match(/Fixture \d+/g)||[];
    console.log(fixture,result,names.length,status);
    assert.match(roster,/RESERVE \/ IR[\s\S]*Fixture 11/);
    if(fixture==='week16'){assert.doesNotMatch(status,/Freilos/);continue}
    if(fixture==='active'){
      assert.equal(result,'ACTIVE');assert.deepEqual(names,ids.slice(0,9).map(id=>'Fixture '+id));
      assert.doesNotMatch(status,/Freilos/);continue;
    }
    assert.equal(list.trim(),'');
    assert.doesNotMatch(status,/AUFSTELLUNG OFFEN|LEAN|DROP/);
    if(fixture==='partial'){assert.deepEqual(names,['Fixture 6']);assert.match(starters,/FLEX/);assert.match(status,/Freilos.*1 von 9/);continue}
    assert.deepEqual(names,[]);
    if(fixture==='bye'){
      assert.equal(result,'BYE');assert.match(status,/W15.*Freilos.*Keine Starter.*W16/);assert.match(starters,/Keine Starter/);
    }else assert.match(status,/nicht bestätigt/);
  }
}finally{await browser.close()}
