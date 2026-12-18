import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {newsDocument} from './fixtures/watcher-news-dom.mjs';

const app=fs.readFileSync('app.js','utf8');
const document=newsDocument(),now=Date.now();
const ctx=vm.createContext({saved:[],document,URL,setTimeout(){},clearTimeout(){},SEASON_PLAYERS_MAX_AGE_MS:60000});
const start=app.indexOf('async function syncWatcherFeed(');
vm.runInContext(app.match(/^function seasonDirectoryFresh.*$/m)[0]+'\n'+app.slice(start,app.indexOf('\n/*',start)),ctx);
const display=vm.runInContext('watcherNewsPresentation.installAutomaticNewsDisplay({reader:watcherNewsInputs,append:i=>saved.push(i),load:()=>saved})',ctx);
const event={version:'a'.repeat(64),playerId:'42',articleId:'123',headline:'Someone Else',sourceUrl:'https://www.espn.com/nfl/story/_/id/123/fixture',sourcePublishedAt:now,sourceUpdatedAt:now,observedAt:now,classification:'REPORT_REQUIRES_EVALUATION'};
display.accept({newsEvidence:{schema:'pitti.news-evidence.v1',status:'PASS',events:[event]}});
const cards=document.panel.children[1],card=cards.children[0];
function expectTitle(title){
  display.updateNames();
  assert.equal(cards.children.length,1);
  assert.equal(cards.children[0],card);
  assert.equal(card.children[0].textContent,title);
}
expectTitle('Spieler 42');
const row={player_id:'42',full_name:'Alex Fixture'};
ctx.lastDraftContext={season:{ok:true},playersLoadedAt:now,players:{43:{...row,player_id:'43'}}};
expectTitle('Spieler 42');
ctx.lastDraftContext.players[42]=row;
expectTitle('Alex Fixture');
row.player_id='43';
expectTitle('Spieler 42');
row.player_id='42';
ctx.lastDraftContext.playersLoadedAt=now-60000;
expectTitle('Spieler 42');
console.log('NEWS_DIRECTORY_NAME_PASS');
