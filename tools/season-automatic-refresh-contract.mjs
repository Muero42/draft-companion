import fs from 'node:fs';import assert from 'node:assert/strict';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8'),html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const v=(app.match(/const APP_VERSION='([^']+)'/)||[])[1];const n=Number((v.match(/rc4\.(\d+)/)||[])[1]);assert.ok(n>=176,'requires rc4.176+');
for(const id of ['seasonRefreshRanksBtn']){assert.ok(!html.includes('id="'+id+'"'));assert.ok(!app.includes("'"+id+"'"));}
assert.ok(app.includes('const rosterResult=await bootstrapSeasonWorkspace();'));
const bootstrap=app.slice(app.indexOf('async function bootstrapSeasonWorkspace('));
const roster=bootstrap.indexOf('await fetchSeasonLeagueState({})');
const directory=bootstrap.indexOf('await seasonDirectoryRefresh()');
const hydration=bootstrap.indexOf('await Promise.allSettled([refreshSeasonRankings({auto:true}),refreshTradeValues({auto:true})])');
assert.ok(roster>=0&&directory>roster&&hydration>directory&&hydration<bootstrap.indexOf("stage='season-surfaces'"),'startup evidence lanes must settle before the initial decision pass');
assert.ok(app.includes('SEASON_RANKING_AUTO_MS=3*60*60*1000'));
assert.ok(html.includes('id="seasonRefreshEvidenceBtn"'),'manual force-refresh for Weekly Evidence missing');
assert.ok(app.includes("refreshSeasonRankings({force:true,trigger:'manual'})"),'manual force must reach upstream Weekly Evidence refresh');
console.log('SEASON_AUTOMATIC_REFRESH_CONTRACT_PASS '+v);
