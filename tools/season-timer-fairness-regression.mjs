// Actual runtime functions; independent wall and monotonic clocks, explicit task pump.
import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';
const app=fs.readFileSync('app.js','utf8').replace(/\r\n/g,'\n');
const extract=(text,name)=>{const start=text.indexOf('function '+name+'('),end=text.slice(start+1).search(/\n(?:async )?function /);assert(start>=0);return(text.slice(start-6,start)==='async '?'async ':'')+text.slice(start,end<0?undefined:start+1+end);};
function setup(text,{native=true,clock=true}={}){
 const state={wall:100000,mono:0,timers:0,yields:0,tasks:[],hook:null};
 const box={Date:{now:()=>state.wall},performance:clock?{now:()=>state.mono}:undefined,setTimeout:fn=>state.tasks.push(fn),scheduler:native?{yield:async()=>{state.yields++}}:undefined,lastDraftContext:{},seasonRenderRevision:1,seasonDecisionDeadline:()=>Infinity,seasonReadUnit:fn=>fn()};
 vm.createContext(box);vm.runInContext(extract(text,'seasonUiYield')+'\n'+extract(text,'seasonRunWork'),box);
 async function pump(p){let done=false,value,error;p.then(v=>{done=true;value=v},e=>{done=true;error=e});for(let n=0;!done&&n<10000;n++){await Promise.resolve();if(state.tasks.length){state.timers++;state.hook?.();state.tasks.shift()();}}assert(done,'bounded test pump');if(error)throw error;return value;}
 return{state,box,pump};
}
const old=execFileSync('git',['show','2123df204a27709a68129bdae7568c9b8b5cae26:app.js'],{encoding:'utf8'}).replace(/\r\n/g,'\n');
for(const [label,text]of [['blocked parent',old],['candidate',app]]){
 const f=setup(text);await f.pump(f.box.seasonUiYield());f.state.wall-=60000;
 for(let n=0;n<20;n++){f.state.mono+=4;await f.pump(f.box.seasonUiYield());}
 assert.equal(f.state.timers,label==='candidate'?6:1);console.log(label+': backward-clock timer checkpoints='+f.state.timers);
}
let scenarios=0;
for(const native of [false,true])for(const jump of [-60000,60000])for(const change of ['none','revision','context']){
 const f=setup(app,{native});let steps=0,closed=false,delivered=false;
 function* work(){try{for(let n=0;n<30;n++){steps++;f.state.mono+=4;if(n===1)f.state.wall+=jump;yield;}return 465;}finally{closed=true;}}
 f.state.hook=()=>{if(f.state.timers===2){delivered=true;if(change==='revision')f.box.seasonRenderRevision++;if(change==='context')f.box.lastDraftContext={};}};
 const run=f.pump(f.box.seasonRunWork(work()));
 if(change==='none')assert.equal(await run,465);else{await assert.rejects(run,/SEASON_RENDER_SUPERSEDED/);assert(steps<30,'timer cancellation before completion');}
 assert(delivered&&closed);assert(f.state.timers>=2);if(!native)assert.equal(f.state.yields,0);scenarios++;
}
// No monotonic API or invalid clock: conservative real-task fallback, never wall time.
for(const clock of [false,true]){const f=setup(app,{clock});if(clock)f.state.mono=NaN;for(let n=0;n<8;n++)await f.pump(f.box.seasonUiYield());assert.equal(f.state.timers,8);assert.equal(f.state.yields,0);}
// Freshness remains wall-clock based: jumping beyond a deadline still aborts.
{const f=setup(app);f.box.seasonDecisionDeadline=()=>f.state.wall+20;let steps=0;function* work(){steps++;yield;f.state.wall+=100;steps++;yield;steps++;}await assert.rejects(f.pump(f.box.seasonRunWork(work())),/SEASON_RENDER_SUPERSEDED/);assert.equal(steps,2);}
// A synchronous unit is not preemptible, but the next yield must service timers.
{const f=setup(app);await f.pump(f.box.seasonUiYield());f.state.mono+=200;await f.pump(f.box.seasonUiYield());assert.equal(f.state.timers,2);assert.equal(f.state.yields,0);}
console.log(`TIMER_FAIRNESS_PASS ${scenarios} jump/native/context/revision scenarios; missing/invalid clock fallback; deadline abort; long-unit next-yield checkpoint`);
