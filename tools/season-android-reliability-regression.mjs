import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const app=fs.readFileSync('app.js','utf8').replace(/\r\n/g,'\n');
const extract=(text,name)=>{const start=text.indexOf('function '+name+'(');assert(start>=0);const end=text.slice(start+1).search(/\n(?:async )?function /);return(text.slice(start-6,start)==='async '?'async ':'')+text.slice(start,end<0?undefined:start+1+end);};
// The fallback remains an actual task, never a microtask-only pseudo-yield.
for(const native of [false,true]){
 let timers=0,yields=0,now=1000;const b={Date:{now:()=>now},performance:{now:()=>now},setTimeout:fn=>{timers++;fn()},scheduler:native?{yield(){assert.equal(this,b.scheduler);yields++;return Promise.resolve()}}:undefined};
 vm.createContext(b);vm.runInContext(extract(app,'seasonUiYield'),b);await b.seasonUiYield();await b.seasonUiYield();assert.equal(timers,native?1:2);assert.equal(yields,native?1:0);
 now+=16;await b.seasonUiYield();assert.equal(timers,native?2:3,'fair timer after elapsed frame budget');
}
// Loading is distinct from a completed domain HOLD; errors never publish results.
{
 const b={console:{error(){}},els:{waiverStatus:{}},seasonRenderPassCurrent:()=>true};vm.createContext(b);vm.runInContext(extract(app,'seasonTradeDiagnostic'),b);vm.runInContext(extract(app,'runSeasonSurface'),b);
 let done;const status={},list={innerHTML:''};const p=b.runSeasonSurface('FA-vs-Roster',()=>new Promise(r=>done=r),status,list);
 assert.match(b.els.waiverStatus.textContent,/wird berechnet/);assert.match(status.textContent,/noch kein Ergebnis/);done();assert((await p).ok);
 await b.runSeasonSurface('Trades',()=>{throw Error('SEASON_RENDER_SUPERSEDED')},status,list);assert.match(status.textContent,/FAIL-CLOSED/);assert.equal(list.innerHTML,'');
 await b.runSeasonSurface('Trades',()=>{status.textContent='DOMAIN HOLD'},status,list);assert.equal(status.textContent,'DOMAIN HOLD');
}
// Reuse the acquisition fixture with real source orchestration and stub providers.
const harness=fs.readFileSync('tools/season-rc4226-runtime-regression.mjs','utf8').split('const a=setup();')[0].replace("'../season-decision-engine-v1.mjs'",JSON.stringify(new URL('../season-decision-engine-v1.mjs',import.meta.url).href));
const parent=execFileSync('git',['show','309430900c32af7f2ae99b855bdd042aaf166bb7:app.js'],{encoding:'utf8'}).replace(/\r\n/g,'\n');
for(const [name,text,expected]of [['rc4235',parent,true],['candidate',app,false]]){
 const code=harness.replace("fs.readFileSync('app.js','utf8')",()=>JSON.stringify(text))+`
 const f=setup();let release,entered;const waiting=new Promise(r=>entered=r);
 f.box.prepareSeasonDecisionEvidence=async()=>{entered();await new Promise(r=>release=r)};
 const flight=f.box.refreshSeasonDecisionSources(f.season);await waiting;
 f.box.lastDraftContext={season:{...f.season}};release();await flight;
 assert.equal(f.events.includes('render'),${expected},'late old-context prepare must not invalidate replacement');
 console.log('${name}: post-prepare replacement render = '+f.events.includes('render'));
 `;
 try{await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));}catch(e){throw new Error(e.message);}
}
console.log('ANDROID_RELIABILITY_PASS scheduler/fallback, truthful progress, domain HOLD, cancellation and reproduced stale-source wakeup');
