import fs from 'node:fs';import assert from 'node:assert/strict';
// Source assertions must inspect identical logical lines on Windows and Linux.
const a=fs.readFileSync('app.js','utf8').replace(/\r\n/g,'\n'),h=fs.readFileSync('index.html','utf8');
const v=(a.match(/const APP_VERSION='([^']+)'/)||[])[1];const n=Number((v.match(/rc4\.(\d+)/)||[])[1]);assert.ok(n>=176,'requires rc4.176+');
for(const id of ['seasonRefreshRanksBtn']){assert.ok(!h.includes('id="'+id+'"'),'manual Season refresh control resurrected: '+id);assert.ok(!a.includes("'"+id+"'"),'manual Season refresh wiring resurrected: '+id);}
assert.ok(h.includes('id="seasonLiveStateStatus"')&&h.includes('id="seasonRankingStatus"'),'Season status surfaces missing');
assert.ok(a.includes('const rosterResult=await bootstrapSeasonWorkspace();'),'automatic roster bootstrap missing');
assert.ok(a.includes("if(els.expertSearch&&els.expertsList)renderExperts();"),'Season startup must not require removed Draft expert DOM');
assert.ok(a.includes("if(els.decisionLog)renderLog();"),'Season startup must not require removed Draft decision-log DOM');
assert.ok(a.includes("if(els.autoRefresh?.checked)"),'Season startup must tolerate absent legacy auto-refresh control');
assert.ok(a.includes("['TE',els.tePanel]])if(el)el.onchange"),'Season startup must tolerate removed Draft position-panel DOM');
await import('./season-automatic-refresh-contract.mjs');
const rosterBoot=a.indexOf('const rosterResult=await bootstrapSeasonWorkspace();');
const watcherBoot=a.indexOf('watcherReady=true;\n    if(!document.hidden)void syncWatcherFeed();',rosterBoot);
assert.ok(rosterBoot>=0&&watcherBoot>rosterBoot,'roster must receive startup network priority before ranking/watcher work');
assert.ok(a.includes('SEASON_RANKING_AUTO_MS=3*60*60*1000'),'3h ranking freshness policy missing');
assert.ok(a.includes("const WATCHER_POLL_MS=5*60*1000;"),'watcher cadence missing');
assert.ok(a.includes('if(!watcherReady||document.hidden||watcherFeedFlight)return;'));
assert.ok(a.includes('if(watcherReady&&!document.hidden)watcherPollTimer=setTimeout(pollVisibleWatcher,WATCHER_POLL_MS);'));
assert.match(a,/function pollVisibleWatcher\(\)\{[\s\S]*?void syncWatcherFeed\(\);\n\}/);
for(const t of ["'Season-Identität',6000","'Sleeper Kader',7000",'setTimeout(()=>controller.abort(),15000)'])assert(a.includes(t),'timeout missing '+t);
assert(a.includes("e?.name==='AbortError'")&&a.includes('clearTimeout(timer)'),'abort cleanup missing');
const ss=a.indexOf('function sanitizeResearchEvents('),se=a.indexOf('\nfunction loadResearchEvents',ss);assert(ss>=0&&se>ss);
const sanitize=new Function('return ('+a.slice(ss,se).replace('function sanitizeResearchEvents','function')+')')();
assert.equal(sanitize([null,7,'bad',[],{}, {playerId:'ok'}]).length,2);

// Startup-tail dependency audit: every unguarded els.<id> used before the async Season bootstrap must exist in HTML.
const tailStart=a.indexOf('try{\n  renderAll();setAuto();updateStatus();');
const bootAt=a.indexOf('const rosterResult=await bootstrapSeasonWorkspace();',tailStart);
assert.ok(tailStart>=0&&bootAt>tailStart,'Season startup tail not found');
const tail=a.slice(tailStart,bootAt);
const htmlIds=new Set([...h.matchAll(/id="([^"]+)"/g)].map(m=>m[1]));
for(const m of tail.matchAll(/els\.([A-Za-z0-9_]+)/g)){
  const id=m[1], before=tail.slice(Math.max(0,m.index-80),m.index);
  if(/if\s*\(\s*els\.[A-Za-z0-9_]+/.test(before)||before.includes('els.'+id+'?'))continue;
  assert.ok(htmlIds.has(id),'unguarded missing DOM before Season bootstrap: '+id);
}
console.log('SEASON_INTERACTION_E2E_GATE_PASS '+v+' automatic-only');
