// Offline Chromium timing, not physical Android acceptance or a provider benchmark.
import fs from 'node:fs';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {chromium} from 'playwright';
const candidate=fs.readFileSync('app.js','utf8'),baseline=execFileSync('git',['show','309430900c32af7f2ae99b855bdd042aaf166bb7:app.js'],{encoding:'utf8'});
const source=(s,name)=>{const start=s.indexOf('function '+name+'('),end=s.indexOf('\nfunction ',start+1);return s.slice(start,end);};
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await page.setContent('<button id="nav">Waiver</button><div style="height:6000px">Offline profiling fixture</div>');
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 const results=[];
 for(const [label,text]of [['baseline',baseline],['candidate',candidate]]){
  const result=await page.evaluate(async({label,code})=>{
   const SLEEPER_NON_STARTER_SLOTS=new Set(['BN','IR','TAXI']),lastDraftContext={season:{}};
   const functions=eval('(function(){'+code+';return {seasonUiYield,tradeBestLineup}})()');
   const season={league:{roster_positions:['QB','RB','WR','WR','TE','FLEX','WRRB_FLEX','K','DEF',...Array(6).fill('BN')]}};
   const rows=['QB','RB','RB','RB','WR','WR','WR','WR','WR','TE','TE','RB','WR','K','DEF'].map((pos,i)=>({p:{id:String(i),pos},r:{rank:160+i/10},seasonStatus:'ACTIVE'}));
   let beats=0,maxGap=0,last=performance.now(),navigationAt=null,checksum=0,maxUnit=0;
   const start=performance.now(),timer=setInterval(()=>{const now=performance.now();maxGap=Math.max(maxGap,now-last);last=now;beats++},16);
   const nav=document.getElementById('nav');nav.onclick=()=>{nav.textContent='Trades';window.scrollTo(0,500);navigationAt=performance.now()-start};
   setTimeout(()=>nav.click(),50);
   // Identical real lineup solver work; scheduler is the sole variant.
   for(let i=0;i<300;i++){const t=performance.now();checksum+=functions.tradeBestLineup(rows,null,season).score;maxUnit=Math.max(maxUnit,performance.now()-t);await functions.seasonUiYield();}
   clearInterval(timer);return{label,ms:performance.now()-start,calls:300,checksum,beats,maxGap,maxUnit,navigationAt,scrollY:window.scrollY,schedulerAvailable:typeof globalThis.scheduler?.yield==='function'};
  },{label,code:['seasonUiYield','seasonSlotEligible','tradeStarterSlots','tradeBestLineup'].map(n=>source(text,n)).join('\n')});
  console.log(JSON.stringify(result));assert(result.beats>0);assert(result.navigationAt!==null);assert(result.scrollY>0);results.push(result);
 }
 assert.equal(results[0].checksum,results[1].checksum);
 console.log(JSON.stringify({scope:'LOCAL_CHROMIUM_MOBILE_VIEWPORT_CPU4_REAL_LINEUP_SYNTHETIC_INPUT_NO_ANDROID_CLAIM',results},null,2));
}finally{await browser.close();}
