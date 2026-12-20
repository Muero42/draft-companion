import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import api from '../game-context-v1.js';

const fixture=fs.readFileSync('tools/season-kicker-horizon-regression.mjs','utf8');
const setup=fixture.slice(fixture.indexOf('const app='),fixture.indexOf('const panel='));
const {s,now,c,season,record,cache}=new Function('fs','vm','assert',setup+';return {s,now,c,season,record,cache}')(fs,vm,assert);
season.current_nfl_week=16;
c.seasonRows.find(x=>x.p.id==='k').p.team=c.players.k.team='IND';
c.players.alt.team='BUF';
c.availableK=s.seasonAvailableSpecialTeams(season,c.players,'K');
s.PittiGameContextV1=api;
cache.set('v190_seasonEvidence',[record('k',16,8),record('alt',16,9),record('k',17,10),record('alt',17,7)]);
const sourceUrl='https://site.api.espn.com/fixture',date=new Date(now+7200000).toISOString();
const events=Array.from({length:13},(_,i)=>({id:String(i+1),date,competitions:[{
  venue:{fullName:'Site '+i,id:String(i+1),indoor:i===0},
  competitors:[{homeAway:'home',team:{abbreviation:i===0?'IND':i===1?'BUF':'H'+i}},{homeAway:'away',team:{abbreviation:'A'+i}}]
}]}));
const forecast={sourceId:'open_meteo',sourceUrl:'https://api.open-meteo.com/v1/forecast?latitude=41&longitude=-75&timezone=GMT',
  coordinateSource:'https://en.wikipedia.org/wiki/Site_1',latitude:41,longitude:-75,status:'VERIFIED',eventId:'2',venueId:'2',
  teams:['A1','BUF'],kickoffAt:date,verifiedAt:now,expiresAt:now+60000,forecastAt:date,temperature:10,temperatureUnit:'C',windKmh:36};
const home=events[0].competitions[0];
home.pittiWeather={...forecast,eventId:'1',venueId:'1',coordinateSource:'https://en.wikipedia.org/wiki/Site_0',teams:['A0','IND'],windKmh:55};
function panel(patch={},week=16){
  events[1].competitions[0].pittiWeather={...forecast,...patch};
  const snapshot=api.buildSnapshot({events,season:2026,week,verifiedAt:now,sourceUrl});
  assert(api.validateSnapshot(snapshot,{season:2026,week},now).ok);
  cache.set(api.CACHE_KEY,snapshot);
  return s.renderSpecialTeamsBoard(now).split('WEEK 16')[0];
}
const valid=panel(),missing=panel({windKmh:null});
assert.match(valid,/Kicker W16.*Kader .*k .*8 Pkt.*Wetter noch nicht bestätigt.*Frei .*alt .*9 Pkt.*Windprognose 36 km\/h.*Kicker W17 \(Vorschau\).*Spieltermin/);
assert.doesNotMatch(valid,/DOME|geschlossen|55 km\/h|ADD|STASH|WATCH|HOLD/);
assert.match(panel({windKmh:0}),/Windprognose 0 km\/h/);
for(const patch of [{expiresAt:now-1},{eventId:'1'},{venueId:'1'},{teams:['A1','IND']},{forecastAt:new Date(now).toISOString()},{coordinateSource:'https://en.wikipedia.org/wiki/Site_0'}])assert.equal(panel(patch),missing);
assert.doesNotMatch(missing,/km\/h/);
home.venue.indoor=false;
assert.match(panel({},17),/Kicker W16.*Spieltermin.*Kicker W17 \(Vorschau\).*10 Pkt.*55 km\/h.*7 Pkt.*36 km\/h/);
console.log('PASS weekly kicker wind, unavailable, zero, expiry, game, venue, teams, kickoff and W17 preview');
if(process.argv.includes('--mobile')){
  const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
  const browser=await chromium.launch({executablePath:process.env.PITTI_CHROME,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1']});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,offline:true,serviceWorkers:'block'});
    await page.setContent('<meta name="viewport" content="width=device-width"><div id="waiverList" class="coach-list"></div>');
    await page.addStyleTag({path:'styles.css'});
    for(const html of [valid,missing,panel({},17)]){
      await page.locator('#waiverList').evaluate((el,h)=>el.innerHTML=h,html);
      const rows=page.locator('#waiverList .notice').filter({hasText:/Kicker W1[67]/});
      assert.equal(await rows.count(),2);
      for(const row of await rows.all()){
        assert(await row.isVisible());
        assert(await row.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth));
      }
      const text=(await rows.allInnerTexts()).join(' ');
      assert.equal(text.includes('36 km/h'),html!==missing);
      assert.equal(text.includes('55 km/h'),html!==valid&&html!==missing);
      if(html===missing)assert.equal(text.match(/Wetter noch nicht bestätigt/g)?.length,2);
      console.log(text);
    }
  }finally{await browser.close()}
}
