import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';

const source=fs.readFileSync('app.js','utf8');
const fn=name=>source.match(new RegExp('function '+name+'\\([^]+?\\n}'))[0];
const els={waiverStatus:{},waiverList:{}};
const fa={p:{name:'Fixture Reserve',pos:'RB',team:'A'},value:4};
const drop={p:{name:'Fixture Bench',pos:'WR',team:'B'},value:2};
const pair={fa,drop,score:2,confidence:55,action:'WATCH',freshEvidencePresent:true};
const ctx={els,lastDraftContext:{season:{ok:true,generated_at:Date.now()}},seasonLiveAuthority:()=>true,
  seasonRenderRevision:1,seasonDecisionDeadline:()=>Infinity,seasonWaiverResearchIdentity:()=>'fixture',
  lastPostDraftPairs:Object.assign([pair],{diagnosticBinding:{research:'fixture'}}),seasonWaiverCurrentPairs:p=>p,
  waiverMarketSummary:()=>({opponents:[],evaluated:0}),esc:String,seasonWaiverAdvisoryHtml:()=>'',
  renderQbOpportunityBoard:()=>'',renderSpecialTeamsBoard:()=>'',
  postDraftOpportunityProxy:x=>x,postDraftUpsideProxy:()=>0,seasonWeeklyMetric:()=>({}),clamp:(v,a,b)=>Math.max(a,Math.min(b,v))};
vm.runInNewContext(['freshAcquisitionEvidence','seasonHorizonSplit','renderWaiverWorkspace'].map(fn).join('\n'),ctx);
const browser=process.argv.includes('--mobile')?await createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT).chromium.launch({
  channel:'chrome',headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']}):null;
try {
  const page=await browser?.newPage({viewport:{width:390,height:844},offline:true,serviceWorkers:'block'});
  if(page){
    await page.setContent('<div id="waiverList" class="coach-list"></div>');
    await page.addStyleTag({path:'styles.css'});
  }
  // Even a confirmed absence in research does not bind a successor to that role.
  for(const statuses of [['OUT'],['HEALTHY'],['OUT','OUT'],[],['DROP_ONLY']]){
    ctx.actionableResearchEvents=p=>statuses.filter(s=>(s==='DROP_ONLY')===(p===drop.p)).map((status,i)=>({
      status,starterId:'starter-'+i,week:16,sourcePublishedAt:Date.now()}));
    pair.horizons=ctx.seasonHorizonSplit(drop,fa);
    assert.equal(pair.horizons.roleEvents,statuses.length);
    assert.equal(Number.isFinite(pair.horizons.contingent),statuses.length>0);
    ctx.renderWaiverWorkspace(true);
    const html=els.waiverList.innerHTML;
    assert.match(html,/WATCH: ADD Fixture Reserve/);
    assert.match(html,/Einzelausfall offen: Starterstatus und Ersatzrolle/);
    assert.doesNotMatch(html,/KONTINGENZ|CLEAR ADD|Bellcow|starter-|[0-9]% des Originalbudgets/);
    if(page){
      await page.locator('#waiverList').evaluate((el,value)=>el.innerHTML=value,html);
      const hint=page.getByText(/Einzelausfall offen/);
      assert(await hint.isVisible());
      assert(await hint.evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.scrollWidth<=el.clientWidth));
    }
  }
  fa.p.pos='WR';
  ctx.renderWaiverWorkspace(true);
  assert.match(els.waiverList.innerHTML,/KONTINGENZ \+2\.3/);
  console.log('PASS 5 synthetic RB evidence cases and unchanged WR control',browser?'390px':'renderer');
} finally {await browser?.close();}
