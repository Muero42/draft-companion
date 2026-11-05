import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const app=fs.readFileSync('app.js','utf8');
const source=name=>{const start=app.indexOf('function '+name+'(');assert(start>=0,name);return app.slice(start,app.indexOf('\n}',start)+2);};
const now=Date.now(),season={ok:true,source:'Sleeper direct',generated_at:now,player_directory:{fetchedAt:now},league_rosters:Array.from({length:10},(_,i)=>({roster_id:i+1})),ownership:{},league:{roster_positions:['QB','BN']}};
const b={Date,seasonEvidenceContext:()=>({season:2026,week:9}),seasonDstTeam:x=>x,store:{get:()=>({})},PittiGameContextV1:{CACHE_KEY:'fixture',validateSnapshot:()=>({ok:true}),contextForTeam:()=>({status:'VERIFIED',locked:false})},lastDraftContext:{draftComplete:true,season,seasonRows:[{p:{id:'own',name:'Own QB',pos:'QB'},r:{rank:60},seasonStatus:'ACTIVE'}],rankedAvailable:[]},esc:String,rankFor:()=>({rank:65}),seasonWeeklyMetric:()=>({status:'VERIFIED',value:1}),seasonAcquisitionDecision:()=>({legal:true,action:'WATCH',utility:2,drop:{p:{name:'Drop'}}}),waiverMarketSummary:()=>({opponents:[],sufficient:true,evaluated:9,marketHigh:1})};
vm.createContext(b);
vm.runInContext(app.split('\n').find(s=>s.startsWith('function sleeperPlayerRow(')),b);
for(const name of ['seasonQbAvailability','seasonLiveAuthority','seasonCurrentWeekEligibility','renderQbOpportunityBoard'])if(app.includes('function '+name+'('))vm.runInContext(source(name),b);
const cases=[
 ['missing',{},false],['UNKNOWN',{status:'UNKNOWN',active:true,injury_status:'UNKNOWN'},false],
 ['IR',{status:'Active',active:true,injury_status:'IR'},false],['Out',{status:'Active',active:true,injury_status:'Out'},false],['PUP',{status:'Active',active:true,injury_status:'PUP'},false],['Suspended',{status:'Active',active:true,injury_status:'Suspended'},false],
 ['normal',{status:'Active',active:true,injury_status:null},true],['documented optional active',{status:'Active',injury_status:null},true],
 ['conflict',{status:'Active',active:false,injury_status:null},false],['empty injury',{status:'Active',active:true,injury_status:''},false],['missing injury',{status:'Active',active:true},false],['malformed active',{status:'Active',active:'true',injury_status:null},false],
 ['Questionable',{status:'Active',active:true,injury_status:'Questionable'},true],['Doubtful',{status:'Active',active:true,injury_status:'Doubtful'},true]
];
const failures=[];
for(const [name,fields,allowed] of cases){
 const p=b.sleeperPlayerRow('fixture',{fixture:{full_name:'Fixture QB',position:'QB',team:'PHI',...fields}});b.lastDraftContext.rankedAvailable=[p];
 const e=b.seasonCurrentWeekEligibility({p,seasonStatus:'ACTIVE'},season),html=b.renderQbOpportunityBoard();
 try{assert.equal(e.eligible,allowed);assert.equal(html.includes('BID WINDOW'),allowed);assert(html.includes('Panel 65.0'));assert(!/healthy|gesund|garantiert/i.test(html));if(!allowed)assert(html.includes('KEIN GEBOT'));if(allowed)assert(html.includes('bedingt'));if(['Questionable','Doubtful'].includes(name))assert(html.includes(name)&&html.includes('unsicher'));}catch(err){failures.push({name,status:e.status,message:err.message});}
}
season.player_directory.fetchedAt=now-7*3600000;assert.equal(b.seasonCurrentWeekEligibility({p:b.lastDraftContext.rankedAvailable[0]},season).eligible,false);
season.player_directory.fetchedAt=now;
const valid=b.sleeperPlayerRow('fixture',{fixture:{full_name:'Fixture QB',position:'QB',team:'PHI',status:'Active',active:true,injury_status:null}});
assert.equal(b.seasonCurrentWeekEligibility({p:{id:'rb',pos:'RB'},seasonStatus:'ACTIVE'},season).status,'ELIGIBLE','non-QB semantics retained');
b.PittiGameContextV1.contextForTeam=()=>({status:'VERIFIED',locked:true});assert.equal(b.seasonCurrentWeekEligibility({p:valid},season).status,'LOCKED');
b.PittiGameContextV1.contextForTeam=()=>({status:'BYE'});assert.equal(b.seasonCurrentWeekEligibility({p:valid},season).status,'BYE');
assert.equal(b.seasonCurrentWeekEligibility({p:valid,seasonStatus:'RESERVE'},season).status,'RESERVE');
const worker=fs.readFileSync('_worker.js','utf8'),start=worker.indexOf('async function handleSeasonPlayers('),end=worker.indexOf('\n}',start)+2;
const raw={fixture:{full_name:'Fixture QB',position:'QB',team:'PHI',status:'Active',active:true,injury_status:null},missing:{full_name:'Missing',position:'QB'}};
const w={Date,JSON,TextEncoder,Response,AbortSignal,fetch:async()=>({ok:true}),boundedText:async()=>JSON.stringify(raw),cors:()=>({}),json:(body,status)=>new Response(JSON.stringify(body),{status})};vm.createContext(w);vm.runInContext(worker.slice(start,end),w);
const response=await w.handleSeasonPlayers({method:'GET'}),directory=await response.json();
assert.equal(response.status,200);assert.equal(directory.players.fixture.status,'Active');assert.equal(directory.players.fixture.active,true);assert.equal(directory.players.fixture.injury_status,null);assert(!Object.hasOwn(directory.players.missing,'injury_status'));
console.log(JSON.stringify({cases:cases.length,failures}));assert.deepEqual(failures,[]);
