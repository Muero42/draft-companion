// Browser counterprobe: actual runtime yield, real task queues; no system clock changes.
import fs from 'node:fs';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';import {chromium} from 'playwright';
const candidate=fs.readFileSync('app.js','utf8'),old=execFileSync('git',['show','2123df204a27709a68129bdae7568c9b8b5cae26:app.js'],{encoding:'utf8'});
const source=text=>{const s=text.indexOf('function seasonUiYield(');return text.slice(s,text.indexOf('\nfunction ',s+1));};
const browser=await chromium.launch({headless:true});try{
 for(const [label,text,jump,native]of [['blocked-parent',old,-60000,true],['candidate-back',candidate,-60000,true],['candidate-forward',candidate,60000,true],['candidate-fallback',candidate,-60000,false]]){
  const page=await browser.newPage();const result=await page.evaluate(async({code,jump,native})=>{
   if(!native)Object.defineProperty(globalThis,'scheduler',{value:undefined,configurable:true});
   const real=Date.now;let offset=0;Date.now=()=>real()+offset;const yieldUi=eval('('+code+')');await yieldUi();offset=jump;
   let timerAt=null,steps=0;const start=performance.now();setTimeout(()=>{timerAt=performance.now()-start},0);
   while(performance.now()-start<180){await yieldUi();steps++;}
   const during=timerAt;Date.now=real;await new Promise(r=>setTimeout(r,0));return{steps,timerDuringLoopMs:during,totalMs:performance.now()-start};
  },{code:source(text),jump,native});
  assert.equal(result.timerDuringLoopMs!==null,label!=='blocked-parent');console.log(JSON.stringify({label,...result}));await page.close();
 }
 // Demonstrate the explicit limit: no cooperative scheduler can preempt one JS unit.
 const page=await browser.newPage();const long=await page.evaluate(async code=>{const yieldUi=eval('('+code+')');await yieldUi();let fired=false;setTimeout(()=>{fired=true},0);const start=performance.now();while(performance.now()-start<100){}const during=fired;await yieldUi();return{firedDuringSynchronousUnit:during,firedAfterYield:fired,elapsedMs:performance.now()-start};},source(candidate));assert.equal(long.firedDuringSynchronousUnit,false);assert.equal(long.firedAfterYield,true);console.log(JSON.stringify({label:'long-unit-limit',...long}));
 console.log('TIMER_BROWSER_COUNTERPROBE_PASS');
}finally{await browser.close()}
