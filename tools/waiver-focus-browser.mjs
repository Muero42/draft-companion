import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
const app=fs.readFileSync('app.js','utf8');
const section=(a,b)=>app.slice(app.indexOf('function '+a+'('),app.indexOf('function '+b+'('));
const browser=await chromium.launch({executablePath:process.env.PITTI_CHROME,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  page.setDefaultTimeout(4000);
  let requests=0;
  await page.route('**/*',r=>{
    requests++;
    const url=new URL(r.request().url()),path=url.pathname.slice(1)||'index.html';
    if(url.host==='127.0.0.1'&&/^[\w.-]+$/.test(path)&&fs.existsSync(path))return r.fulfill({path});
    return r.fulfill({status:503,json:{}});
  });
  await page.goto('http://127.0.0.1/');
  await page.locator('[data-workspace-target="waiver"]').tap();
  await page.waitForLoadState('networkidle');
  // Exercise the real deferred transaction callback and renderer with synthetic pair outputs.
  await page.addScriptTag({content:`(async()=>{
    const S='fixture',SEASON_LEAGUE_ID_KEY='league',SEASON_USER_ID_KEY='user';
    const els={slot:{value:1},waiverList:document.querySelector('#waiverList'),waiverStatus:document.querySelector('#waiverStatus')};
    const store={text:k=>k==='league'?'fixture':'u1',get:()=>null,set(){},setText(){}};
    let resolveTx,lastDraftContext;
    const jf=async url=>{
      const path=url.split('?')[0];
      if(path==='fixture/league/fixture')return {league_id:'fixture',sport:'nfl',season:'2026',total_rosters:10,settings:{leg:16}};
      if(path.endsWith('/rosters'))return Array.from({length:10},(_,i)=>({roster_id:i+1,owner_id:'u'+(i+1),players:[]}));
      if(path.includes('/transactions/'))return new Promise(r=>resolveTx=r);
      return [];
    };
    ${section('seasonOpeningKey','seasonRosterRows')}
    ${app.match(/^function seasonEvidenceContext.*$/m)[0]}
    ${section('renderWaiverWorkspace','seasonWaiverCurrentPairs')}
    ${section('seasonWaiverAdvisoryHtml','seasonTradeAdvisoryWork')}
    const season=await fetchSeasonLeagueState({});
    if(!season.ok)throw Error(season.reason);
    const drop={p:{id:'d',name:'Fixture Starter',pos:'WR'}};
    const pairs=[1,2,3].map(id=>({drop,fa:{p:{id,name:'Free '+id,pos:'QB'}},action:'HOLD',structural:{legal:true,action:'HOLD',dropValue:{status:'LOSS',reason:'DROP_VALUE_LOSS'}}}));
    lastDraftContext={season,seasonRows:[drop],draftComplete:true,players:{d:{position:'WR'}}};
    for(const x of pairs)lastDraftContext.players[x.fa.p.id]={position:'QB'};
    let evidence='original',calls=0,weekly='w1';
    const seasonTradeInputIdentity=()=>weekly;
    ${section('seasonWaiverDiagnosticBinding','seasonWaiverDiagnostic')}
    ${app.match(/function seasonWaiverDiagnostic\(\)[\s\S]*?\n\}/)[0]}
    const seasonRenderRevision=1,seasonLiveAuthority=()=>true,seasonDecisionDeadline=()=>Infinity,
      seasonWaiverResearchIdentity=()=>evidence,seasonWaiverCurrentPairs=()=>{calls++;return pairs},
      seasonWaiverRelevance=()=>({available:true}),seasonWeeklyMetric=()=>({status:'VERIFIED',value:12,sourceId:'fixture',expiresAt:1900000000000}),
      renderQbOpportunityBoard=()=>'',renderSpecialTeamsBoard=()=>'',esc=String;
    const lastPostDraftPairs=Object.assign(pairs,{advisoryContext:lastDraftContext,diagnosticBinding:seasonWaiverDiagnosticBinding()});
    window.probe={resolveTx,calls:()=>calls,change(kind){
      if(kind==='weekly')weekly='w2';
      if(kind==='group')pairs.pop();
      if(kind==='id'){drop.p.id='other';lastDraftContext.players.other={position:'WR'};}
      if(kind==='evidence')lastPostDraftPairs.diagnosticBinding.research=evidence='updated';
      if(kind==='recommendation')pairs[0].action='WATCH';
      renderWaiverWorkspace(true);
      if(kind==='weekly')weekly='w1';
    }};
    renderWaiverWorkspace(true);
  })().catch(e=>window.failure=e.stack)`});
  await page.waitForFunction(()=>window.probe||window.failure);
  assert.equal(await page.evaluate(()=>window.failure),undefined);
  const group=page.locator('#waiverList .waiver-loss-group'),summary=group.locator(':scope > summary');
  const before=requests;
  await summary.tap();
  const reason=group.locator('article summary').first();
  await reason.focus();await page.keyboard.press('Enter');
  await page.evaluate(()=>probe.resolveTx([]));
  await page.waitForFunction(()=>probe.calls()===2);
  const state=await reason.evaluate(el=>[el.closest('.waiver-loss-group').open,el.parentElement.open,document.activeElement===el]);
  console.log('same transactions: group, reason, focus',state);
  assert.deepEqual(state,[true,true,true]);
  for(const kind of ['id','group','recommendation','weekly','evidence']){
    if(!await group.evaluate(g=>g.open))await summary.tap();
    await page.evaluate(k=>probe.change(k),kind);
    assert.equal(await group.evaluate(g=>g.open),false,kind);
  }
  assert.equal(requests,before);
  console.log('PASS changed ID, evidence, group, recommendation and no additional requests');
}finally{await browser.close()}
