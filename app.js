import {USER_DRAFT_QB_LIMIT,userDraftStrategyExcluded,safetyPromotionEligiblePolicy} from './decision-policy.js';
import * as SeasonDecision from './season-decision-engine-v1.mjs';
import {CACHE_KEY as BOONE_TRADE_VALUE_CACHE_KEY,validateBooneTradeValueSnapshot,adaptBooneTradeEvidence,atomicWriteBooneTradeValues} from './boone-trade-values-v1.mjs';
globalThis.PittiSeasonDecisionV1=SeasonDecision;
const APP_VERSION='v11.8.0-rc4.250';
const $=id=>document.getElementById(id);
const ids=['onlineState','rankingAge','adpCount','qualityMini','seasonLiveStateAge','seasonLiveStateStatus','seasonRankingAge','seasonRankingStatus','apiQuickStatus','qualityStatus','panelSummary','dataSection','draftSection','coachSection','loadExpertsBtn','applyPresetBtn','loadAllRanksBtn','refreshAllBtn','expertDeltaBtn','presetStatus','panelStatus','adpFile','adpStatus','adpHelper','draftInput','slot','topN','snapshotMode','draftMode','replayCutoff','managerMap','stressMode','modeStatus','simulateBtn','simulationStatus','simulationResults','strategyMode','strategyStatus','refreshBtn','copyBtn','shareBtn','autoRefresh','draftStatus','draftSummary','teamSummary','favoritesBlock','coachList','snapshot','emptyCoach','logDecisionBtn','clearLogBtn','mockReview','decisionLog','apiKey','toggleKeyBtn','clearKeyBtn','season','scoring','activePanel','diagnoseBtn','diagnosticCopyBtn','diagnostic','expertSearch','expertsList','savePanelBtn','newPanelBtn','renamePanelBtn','deletePanelBtn','qbPanel','rbPanel','wrPanel','tePanel','backupBtn','restoreFile','decisionEvidenceBtn','decisionEvidenceStatus','clearDraftDataBtn','researchCacheStatus','watcherSyncStatus','rosterStatus','rosterSummary','rosterList','rosterBenchStatus','rosterBenchList','rosterFaStatus','rosterFaList','tradeStatus','tradeList','waiverStatus','waiverList','seasonActionStatus','seasonActionList','fpHandoff','fpOpenBtn','fpSetupBtn','fpImportFile','fpStatus','queueBtn','mockViewBtn','liveViewBtn','livePreviewCutoff','livePreviewBtn','livePreviewExitBtn','livePreviewStatus','liveLockStatus','expertProfile','analysisExpertProfile','analysisExpertAuditStatus','expertV3AuditBtn','expertV3AuditStatus','liveManagerModeControl','liveManagerGrid','liveManagerApply','liveManagerModeStatus'];
const els=Object.fromEntries(ids.map(id=>[id,$(id)]));
els.seasonRefreshEvidenceBtn=$('seasonRefreshEvidenceBtn');
if($('seasonBriefingBtn'))$('seasonBriefingBtn').onclick=toggleSeasonBriefing;
els.rosterList?.addEventListener('change',seasonDirectCompareHandle);
els.rosterList?.addEventListener('input',compareOutsideSearch);
els.rosterList?.addEventListener('click',publicPositionClick);
els.waiverList?.addEventListener('click',publicPositionClick);
els.rosterList?.addEventListener('click',seasonDirectCompareHandle);
els.rosterList?.addEventListener('toggle',seasonDirectCompareHandle,true);
if($('seasonComputeBtn'))$('seasonComputeBtn').onclick=()=>void manualSeasonUpdate(async()=>{});
els.seasonRefreshLiveBtn=$('seasonRefreshLiveBtn');
const store={get(k,f=null){try{const v=localStorage.getItem(k);if(v===null)return f;const value=JSON.parse(v),weekly=globalThis.PittiWeeklyEvidenceV2;return k===weekly?.CACHE_KEY?weekly.decodeStorageSnapshot(value):value}catch{return f}},set(k,v){localStorage.setItem(k,JSON.stringify(v))},text(k,f=''){return localStorage.getItem(k)??f},setText(k,v){localStorage.setItem(k,v)}};
let seasonDecisionTimer=null;
const norm=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\b(jr|sr|ii|iii|iv)\b\.?/g,'').replace(/[^a-z0-9]/g,'');
// User draft strategy: in this 10-team/1QB league, draft exactly one QB. A QB2 has no
// useful pre-Week-1 option-value because it would be dropped for K/DST; unlike late RB
// (and, to a lesser extent, WR/TE), it cannot earn a roster slot through role news.
const DRAFT_ACUTE_STATUS_2026={ashtonjeanty:{label:'AKUTER STATUS: Sprunggelenkverletzung · Raiders zählen für Week 1 auf ihn; Belastbarkeit weiter beobachten',blockRecommendation:false,asOf:'2026-08-28'},wandalerobinson:{label:'AKUTER STATUS: Nach hartem Hit auf Gehirnerschütterung untersucht; aktuell nicht von Concussion ausgegangen, Symptome weiter beobachten',blockRecommendation:false,asOf:'2026-08-28'},joshjacobs:{label:'AKUTER STATUS: Commissioner Exempt List · darf derzeit weder trainieren noch spielen; Dauer unklar',blockRecommendation:true,asOf:'2026-08-30'}};
const esc=v=>String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const LIVE_DRAFT_ID_2026='1366053132970233856';
const WATCHER_BASE_URL='https://pitti-nfl-news-d44a6e31.tim-muero.workers.dev';
const S='https://api.sleeper.app/v1';
const SEASON_LEAGUE_ID_KEY='v118_seasonLeagueId',SEASON_USER_ID_KEY='v118_seasonUserId';
function sleeperPlayerRow(pid,players){const p=players?.[String(pid)]||{};return{id:String(pid),name:p.full_name||[p.first_name,p.last_name].filter(Boolean).join(' ')||String(pid),pos:p.position||'',team:p.team||'FA',searchRank:Number(p.search_rank),injury:p.injury_status||null,availability:{status:p.status,active:p.active,activePresent:Object.hasOwn(p,'active'),injuryStatus:p.injury_status,injuryPresent:Object.hasOwn(p,'injury_status')},bye:p.bye_week||null,yearsExp:Number.isFinite(Number(p.years_exp))?Number(p.years_exp):null};}
// Six teams, one week per round. Never infer a fantasy bye from NFL schedules.
function seasonOpeningKey(s){
  const l=s?.league,a=l?.settings;
  if(!Number.isInteger(a?.playoff_teams)||a.playoff_teams<2||a.playoff_teams>s.league_rosters?.length||a.playoff_round_type!==0||!Number.isInteger(a.playoff_week_start)||a.playoff_week_start<1||a.playoff_week_start>18||![a.playoff_week_start-1,a.playoff_week_start].includes(a.leg)||l.sport!=='nfl'||!/^\d{4}$/.test(l.season)||l.league_id!==s.league_id)return null;
  return JSON.stringify([s.league_id,l.season,s.roster_id,s.user_id,s.generated_at,a.playoff_week_start,a.playoff_teams,a.playoff_round_type]);
}
function seasonOpeningResult(s,bracket,matchups){
  const unknown={result:'UNKNOWN'},settings=s.league.settings,start=settings.playoff_week_start;
  if(!Array.isArray(bracket)||!Array.isArray(matchups)||!bracket.every(g=>Number.isInteger(g?.m)&&g.m>0&&Number.isInteger(g.r)&&g.r>0)||
     new Set(bracket.map(g=>g.m)).size!==bracket.length)return unknown;
  const own=matchups.filter(x=>x?.roster_id===s.roster_id);
  if(own.length!==1)return unknown;
  // Only championship games can prove advancement. Placement games never
  // supply an opponent or a bye. Round type 0 is one week per round.
  const games=bracket.filter(g=>g.p==null||g.p===1);
  const finals=games.filter(g=>g.p===1);
  if(finals.length!==1||games.length!==settings.playoff_teams-1)return unknown;
  const rounds=[...new Set(games.map(g=>g.r))].sort((a,b)=>a-b);
  if(rounds.at(-1)!==rounds.length||finals[0].r!==rounds.at(-1))return unknown;
  const entries=new Map();
  let prior=[];
  for(const [offset,r] of rounds.entries()){
    const group=games.filter(g=>g.r===r),week=start+offset;
    if(r===finals[0].r&&group.length!==1)return unknown;
    const unused=new Set(prior.map(g=>g.m));
    let pending=0;
    for(const game of group){
      if((game.week!=null&&game.week!==week)||(game.league_id!=null&&game.league_id!==s.league_id)||
         (game.season!=null&&String(game.season)!==String(s.league.season)))return unknown;
      for(const side of ['t1','t2']){
        const id=game[side],from=game[side+'_from'];
        if(id===null){
          if(from==null){
            // Some brackets leave reseeded opponents unnamed. Require a
            // complete pool of winners and an explicit path to the title.
            if(game.p===1||game.t1===game.t2)return unknown;
            pending++;
          }else if(from.l!=null||!unused.delete(from.w))return unknown;
        }else{
          if(from!=null||!Number.isInteger(id)||id<=0||entries.has(id)||
             !s.league_rosters.some(row=>row.roster_id===id))return unknown;
          entries.set(id,{week,game});
        }
      }
    }
    if(unused.size!==pending)return unknown;
    prior=group;
  }
  const entry=entries.get(s.roster_id),match=own[0].matchup_id;
  if(!entry||entries.size!==settings.playoff_teams||entry.game.l===s.roster_id)return unknown;
  if(entry.week===start)return Number.isInteger(match)&&match>0?{result:'ACTIVE'}:unknown;
  if(match!==null||entry.week>18||entry.game.w!=null||entry.game.l!=null)return unknown;
  return {result:'BYE',nextWeek:entry.week};
}
function seasonOpeningNotice(s){
  const key=seasonOpeningKey(s),week=s?.league?.settings?.playoff_week_start;
  if(!key||seasonEvidenceContext(s).week!==week)return '';
  const result=s.openingRound?.key===key&&s.my_roster?.roster_id===s.roster_id&&s.my_roster?.owner_id===s.user_id?s.openingRound.result:'UNKNOWN';
  if(result==='ACTIVE')return '';
  return result==='BYE'?((Number.isInteger(s.openingRound.nextWeek)&&s.openingRound.nextWeek>week?'W'+s.openingRound.nextWeek+' zuerst · ':'Nächste Ligapartie nicht bestätigt · ')+'W'+week+' ist dein Playoff-Freilos. Kein Wechsel oder Gebot für W'+week+'.'):'W'+week+' · Playoff-Paarung nicht bestätigt. Kein Wechsel oder Gebot. Kader aktualisieren.';
}
async function fetchSeasonLeagueState(draft){
  let draftMeta=(draft&&draft.draft_id)?draft:null;
  const persistedLeague=String(store.text(SEASON_LEAGUE_ID_KEY,'')||'').trim(),persistedUser=String(store.text(SEASON_USER_ID_KEY,'')||'').trim();
  if(!draftMeta&&(!persistedLeague||!persistedUser)){try{draftMeta=await jf(S+'/draft/'+LIVE_DRAFT_ID_2026+'?_='+Date.now(),'Season-Identität',6000)}catch(e){console.warn('PITTI season identity draft lookup failed',e)}}
  let leagueId=String(store.text(SEASON_LEAGUE_ID_KEY,'')||draftMeta?.league_id||'').trim();
  if(!leagueId)return{ok:false,reason:'NO_LEAGUE_ID'};
  store.setText(SEASON_LEAGUE_ID_KEY,leagueId);
  const bust=Date.now()+'-'+Math.random().toString(36).slice(2);
  const [league,rosters,users]=await Promise.all([
    jf(S+'/league/'+encodeURIComponent(leagueId)+'?_='+bust,'Sleeper Liga',7000),
    jf(S+'/league/'+encodeURIComponent(leagueId)+'/rosters?_='+bust,'Sleeper Kader',7000),
    jf(S+'/league/'+encodeURIComponent(leagueId)+'/users?_='+bust,'Sleeper Manager',7000).catch(()=>[])
  ]);
  if(!Array.isArray(rosters)||!rosters.length)return{ok:false,reason:'LEAGUE_ROSTERS_EMPTY',leagueId};
  const transactionRound=Math.max(1,Number(league?.settings?.leg||1));
  const cachedTx=store.get('v118_seasonTransactions',null);
  let transactions=cachedTx&&String(cachedTx.league_id)===leagueId&&Number(cachedTx.round)===transactionRound&&Array.isArray(cachedTx.transactions)?cachedTx.transactions:[];
  // Transaction-market evidence is optional and must never delay Kader hydration. Refresh it
  // asynchronously; live rosters/ownership remain the synchronous Season authority.
  jf(S+'/league/'+encodeURIComponent(leagueId)+'/transactions/'+transactionRound+'?_='+bust,'Sleeper Transaktionen',5000).then(tx=>{
    if(!Array.isArray(tx))return;store.set('v118_seasonTransactions',{league_id:leagueId,round:transactionRound,updated_at:Date.now(),transactions:tx});
    state.transactions=tx;state.transaction_round=transactionRound;
    if(lastDraftContext?.season===state&&lastDraftContext?.draftComplete){if(typeof seasonRenderPassCurrent==='function')seasonRenderPassCurrent.diagnostic?.record('DIRECT_RENDER',{stage:'waiver',reason:'TRANSACTIONS_UPDATED'});renderWaiverWorkspace(true);}
  }).catch(e=>console.warn('PITTI optional transaction market unavailable',e));
  const slot=Number(els.slot.value||9);
  let userId=String(store.text(SEASON_USER_ID_KEY,'')||'').trim();
  if(userId&&!rosters.some(x=>String(x.owner_id||'')===userId)&&!draftMeta){try{draftMeta=await jf(S+'/draft/'+LIVE_DRAFT_ID_2026+'?_='+Date.now(),'Season-Identität',6000)}catch(e){console.warn('PITTI fallback identity unavailable',e)}}
  const mappedRosterId=Number(draftMeta?.slot_to_roster_id?.[String(slot)]??draftMeta?.slot_to_roster_id?.[slot]);
  let roster=userId?rosters.find(x=>String(x.owner_id||'')===userId):null;
  if(!roster&&Number.isFinite(mappedRosterId))roster=rosters.find(x=>Number(x.roster_id)===mappedRosterId);
  if(!roster){const order=draftMeta?.draft_order||{};const ownerFromSlot=Object.entries(order).find(([,s])=>Number(s)===slot)?.[0]||'';if(ownerFromSlot)roster=rosters.find(x=>String(x.owner_id||'')===String(ownerFromSlot));}
  if(!roster)return{ok:false,reason:'USER_ROSTER_MAPPING_UNRESOLVED',leagueId,userId,slot};
  userId=String(roster.owner_id||'').trim();if(!userId)return{ok:false,reason:'USER_ID_UNRESOLVED',leagueId,slot,rosterId:roster.roster_id};
  store.setText(SEASON_USER_ID_KEY,userId);
  const ownership={};for(const r of rosters){const reserve=new Set((r.reserve||[]).map(String)),taxi=new Set((r.taxi||[]).map(String));for(const pid of new Set([...(r.players||[]),...(r.reserve||[]),...(r.taxi||[])].filter(Boolean).map(String))){ownership[pid]={roster_id:r.roster_id,owner_id:r.owner_id,mine:Number(r.roster_id)===Number(roster.roster_id),reserve:reserve.has(pid),taxi:taxi.has(pid)};}}
  const userById=Object.fromEntries((Array.isArray(users)?users:[]).map(u=>[String(u.user_id||''),u]));
  const draftSlotByOwner=Object.fromEntries(Object.entries(draftMeta?.draft_order||{}).map(([owner,slot])=>[String(owner),Number(slot)]));
  const cachedIdentity=store.get('v118_seasonLeagueState',null);
  const cachedRosters=String(cachedIdentity?.league_id||'')===leagueId&&Array.isArray(cachedIdentity?.rosters)?cachedIdentity.rosters:[];
  const league_rosters=rosters.map(r=>{const ownerId=String(r.owner_id||''),u=userById[ownerId]||{},settings=r.settings||{},cachedMatches=cachedRosters.filter(x=>String(x.owner_id||'')===ownerId&&Number(x.roster_id)===Number(r.roster_id)),cached=cachedMatches.length===1?cachedMatches[0]:null,cachedSlot=Number(cached?.draft_slot),verifiedCachedSlot=Number.isInteger(cachedSlot)&&cachedSlot>=1&&cachedSlot<=10&&cached?.manager_profile_name&&ACTIVE_2026_MANAGER_MAP?.[cachedSlot]===cached.manager_profile_name?cachedSlot:null,draftSlot=draftSlotByOwner[ownerId]||verifiedCachedSlot,profileName=draftSlot?ACTIVE_2026_MANAGER_MAP?.[draftSlot]||null:null;return{roster_id:Number(r.roster_id),owner_id:ownerId,draft_slot:draftSlot,manager_name:u.display_name||u.username||profileName||('Roster '+r.roster_id),manager_profile_name:profileName,players:(r.players||[]).map(String),starters:(r.starters||[]).map(String),reserve:(r.reserve||[]).map(String),taxi:(r.taxi||[]).map(String),waiver_position:Number(settings.waiver_position),waiver_budget_used:Number(settings.waiver_budget_used||0),wins:Number(settings.wins||0),losses:Number(settings.losses||0)};});
  const expectedTeams=Number(league?.total_rosters||league?.settings?.num_teams||draftMeta?.settings?.teams||10);
  if(expectedTeams!==10||rosters.length!==expectedTeams||league_rosters.length!==expectedTeams)return{ok:false,reason:'LEAGUE_ROSTER_COUNT_MISMATCH',leagueId,expectedTeams,actualRosters:rosters.length};
  const rosterIds=league_rosters.map(r=>Number(r.roster_id)),ownerIds=league_rosters.map(r=>String(r.owner_id||'')).filter(Boolean);
  if(new Set(rosterIds).size!==expectedTeams||new Set(ownerIds).size!==expectedTeams)return{ok:false,reason:'LEAGUE_ROSTER_IDENTITY_INCOMPLETE',leagueId,expectedTeams,rosterIds,ownerCount:new Set(ownerIds).size};
  const ownedIds=new Set(Object.keys(ownership));
  const rawOwnedIds=new Set(rosters.flatMap(r=>[...(r.players||[]),...(r.reserve||[]),...(r.taxi||[])].filter(Boolean).map(String)));
  if(ownedIds.size!==rawOwnedIds.size||[...rawOwnedIds].some(pid=>!ownedIds.has(pid)))return{ok:false,reason:'LEAGUE_OWNERSHIP_INDEX_MISMATCH',leagueId,indexed:ownedIds.size,raw:rawOwnedIds.size};
  const faabBudget=Number(league?.settings?.waiver_budget||0);
  for(const rr of league_rosters)rr.faab_remaining=faabBudget>0?Math.max(0,faabBudget-rr.waiver_budget_used):null;
  const state={ok:true,league_id:leagueId,user_id:userId,roster_id:roster.roster_id,generated_at:Date.now(),league,my_roster:roster,rosters,league_rosters,users:Array.isArray(users)?users:[],faab_budget:faabBudget,transaction_round:transactionRound,transactions,my_starters:roster.starters||[],my_players:roster.players||[],my_reserve:roster.reserve||[],ownership,source:'Sleeper direct'};
  // Sleeper league leg can lag NFL week at the playoff transition. Use the actual
  // opening-week matchup and bracket; presentation still requires the opening NFL week.
  const start=league?.settings?.playoff_week_start,key=Number.isInteger(start)&&seasonOpeningKey(state);
  if(key){
    const read=path=>jf(S+'/league/'+encodeURIComponent(leagueId)+'/'+path+'?_='+bust,'Sleeper Playoffs',3000);
    try{
      const [bracket,matchups]=await Promise.all([read('winners_bracket').catch(()=>null),read('matchups/'+start)]);
      const own=Array.isArray(matchups)?matchups.filter(x=>x?.roster_id===state.roster_id):[];
      const row=own.length===1?own[0]:null;
      const bound=row&&[row.week,row.round].every(w=>w==null||Number(w)===start)&&
        (row.league_id==null||row.league_id===leagueId)&&(row.owner_id==null||row.owner_id===userId)&&
        (row.season==null||String(row.season)===String(league.season));
      state.openingRound={key,...(bound?seasonOpeningResult(state,bracket,matchups):{result:'UNKNOWN'})};
      if(bound&&Array.isArray(row.starters)){
        state.openingRound.starters=row.starters.slice();
      }
    }catch{state.openingRound={key,result:'UNKNOWN'};}
  }
  try{store.setText('v118_seasonLeagueState',JSON.stringify({generated_at:state.generated_at,league_id:leagueId,faab_budget:faabBudget,transaction_round:transactionRound,rosters:league_rosters,transactions:transactions.map(t=>({transaction_id:t.transaction_id,type:t.type,status:t.status,roster_ids:t.roster_ids,settings:t.settings,adds:t.adds,drops:t.drops,created:t.created}))}));}catch{}
  return state;
}
function seasonRosterRows(season,players,draftMine){if(!season?.ok||!season.my_roster)return null;const draftById=new Map((draftMine||[]).map(pk=>[String(pk.player_id),pk])),reserve=new Set((season.my_roster.reserve||[]).map(String)),taxi=new Set((season.my_roster.taxi||[]).map(String));return[...new Set((season.my_roster.players||[]).map(String))].map(pid=>{const p=sleeperPlayerRow(pid,players),base=draftById.get(pid);return{pk:base||{player_id:pid,pick_no:999,metadata:{}},p:{...p,injury:reserve.has(pid)?(p.injury||'IR/RESERVE'):p.injury},r:rankFor(p.name,p.pos),a:adpFor(p.name),seasonStatus:reserve.has(pid)?'RESERVE':taxi.has(pid)?'TAXI':'ACTIVE'};});}
const SLEEPER_NON_STARTER_SLOTS=new Set(['BN','IR','TAXI']);
function seasonStarterSlotDefs(season){
  const raw=Array.isArray(season?.league?.roster_positions)?season.league.roster_positions:[];
  const starters=(season?.my_roster?.starters||season?.my_starters||[]).map(String);
  const startSlots=raw.filter(x=>!SLEEPER_NON_STARTER_SLOTS.has(String(x||'').toUpperCase())).slice(0,starters.length);
  return starters.map((pid,i)=>({pid,slot:String(startSlots[i]||'').toUpperCase()||null,index:i}));
}
function seasonSlotLabel(slot,playerPos=''){
  const s=String(slot||'').toUpperCase();
  return ({FLEX:'FLEX',WRRB_FLEX:'W/R',REC_FLEX:'W/T',SUPER_FLEX:'SFLEX',DEF:'DST',DST:'DST'}[s]||s||playerPos||'?');
}
function seasonSlotEligible(slot,pos){
  const s=String(slot||'').toUpperCase(),p=String(pos||'').toUpperCase();
  if(!s)return false;
  if(s===p)return true;
  if(s==='FLEX')return ['RB','WR','TE'].includes(p);
  if(s==='WRRB_FLEX')return ['RB','WR'].includes(p);
  if(s==='REC_FLEX')return ['WR','TE'].includes(p);
  if(s==='SUPER_FLEX')return ['QB','RB','WR','TE'].includes(p);
  if((s==='DEF'||s==='DST')&&(p==='DEF'||p==='DST'))return true;
  return false;
}
function seasonStarterSlotMap(season){return new Map(seasonStarterSlotDefs(season).map(x=>[x.pid,x]));}
// An explicit zero occupies its slot. Never compact the array before assigning FLEX positions.
function seasonOpeningLineup(s,rows){
  const week=s?.league?.settings?.playoff_week_start;if(seasonEvidenceContext(s).week!==week)return null;
  const round=s.openingRound,roster=s.my_roster;
  const unknown={slots:[],message:'W'+week+' · Wochenaufstellung nicht bestätigt. Kader aktualisieren.'};
  if(!seasonLiveAuthority(s)||!round.key||round.key!==seasonOpeningKey(s)||roster?.owner_id!==s.user_id||
     roster.roster_id!==s.roster_id||!s.league_rosters.some(r=>r.roster_id===s.roster_id&&r.owner_id===s.user_id))return unknown;
  const positions=s.league.roster_positions.filter(slot=>!SLEEPER_NON_STARTER_SLOTS.has(slot));
  const slots=round.starters;
  if(!positions.length||!Array.isArray(slots)||slots.length!==positions.length)return unknown;
  const seen=new Set();
  for(const [i,id] of slots.entries()){
    if(id==='0')continue;
    const player=rows.find(x=>String(x.p.id)===id),owner=s.ownership[id];
    if(typeof id!=='string'||!id||seen.has(id)||player?.seasonStatus!=='ACTIVE'||owner?.roster_id!==s.roster_id||
       owner.reserve||owner.taxi||!seasonSlotEligible(positions[i],player.p.pos))return unknown;
    seen.add(id);
  }
  const count=seen.size?seen.size+' von '+slots.length+' Startplätzen belegt':'Keine Starter eingesetzt';
  const bye=round.result==='BYE';
  return {slots,positions,count,bye,message:bye?'W'+week+' · Playoff-Freilos. '+count+'. '+(Number.isInteger(round.nextWeek)&&round.nextWeek>week?'W'+round.nextWeek+' separat vorbereiten.':'Nächste Partie nicht bestätigt.'):
    round.result!=='ACTIVE'?'W'+week+' · Playoff-Paarung nicht bestätigt. Kader aktualisieren.':
    seen.size<slots.length?'W'+week+' · '+count+'. Aufstellung in Sleeper prüfen.':''};
}
function seasonLineupHtml(rows,season){
  const opening=season?.openingRound&&seasonOpeningLineup(season,rows);
  const byId=new Map(rows.map(x=>[String(x.p.id),x])),starters=(opening?.slots||season?.my_roster?.starters||season?.my_starters||[]).map(String).filter(x=>x&&x!=='0');
  const slotMap=opening?new Map(opening.slots.map((id,i)=>[id,{slot:opening.positions[i]}])):seasonStarterSlotMap(season),starterSet=new Set(starters),active=rows.filter(x=>x.seasonStatus!=='RESERVE'&&x.seasonStatus!=='TAXI'),bench=active.filter(x=>!starterSet.has(String(x.p.id))),reserve=rows.filter(x=>x.seasonStatus==='RESERVE');
  const slotClass=(slot,playerPos='')=>{const s=String(slot||'').toUpperCase(),p=String(playerPos||'').toUpperCase();if(s==='FLEX')return'flex-wrt';if(s==='WRRB_FLEX')return'flex-wr';if(s==='REC_FLEX')return'flex-wt';if(s==='SUPER_FLEX')return'flex-super';if(s==='BN'||s==='IR'||s==='TAXI')return s.toLowerCase();if(s==='DEF'||s==='DST')return'dst';if(['QB','RB','WR','TE','K'].includes(s))return s.toLowerCase();return ['QB','RB','WR','TE','K'].includes(p)?p.toLowerCase():'slot-neutral';};
  const display=seasonDisplayContext(season),models=new Map(rows.map(x=>[String(x.p.id),seasonRosterDisplayModel(x,display)]));
  const row=(x,label,alt='',slot='')=>seasonRosterCardHtml(models.get(String(x.p.id)),label||x.p.pos,slotClass(slot||label,x.p.pos));
  const maxSubs=season?.league?.settings?.max_subs;
  const autoSub=Number.isInteger(maxSubs)&&maxSubs>0&&typeof season.league_id==='string'&&season.league_id.trim()&&
    season.league.league_id===season.league_id&&seasonLiveAuthority(season)
    ?'<div class="notice" data-roster-autosub><b>AutoSub</b> · Zuordnungen sind hier nicht prüfbar. Bitte vor Kickoff in Sleeper prüfen.</div>':'';
  let html=seasonDirectCompareHtml(rows,season)+autoSub+'<div class="lineup-section-title">STARTER</div>';
  for(const pid of starters){const x=byId.get(pid),slot=slotMap.get(pid)?.slot;if(x)html+=row(x,seasonSlotLabel(slot,x.p.pos),'',slot);}
  if(opening?.message)html+='<div class="notice">'+esc(opening.message)+'</div>';
  else if(!starters.length)html+='<div class="notice warn">Sleeper-Starter noch nicht verfügbar; Kader ist geladen.</div>';
  // A bye matchup can be empty while the separate roster still lists starters.
  if(opening?.bye&&opening.slots.every(id=>id==='0')&&seasonRosterAuthority(rows,season,season.roster_id)){
    const general=season.my_roster.starters,own=season.league_rosters.filter(r=>r.roster_id===season.roster_id);
    const ids=Array.isArray(general)?general.map(String):[];
    const consistent=own.length===1&&ids.length===opening.positions.length&&Array.isArray(own[0].starters)&&
      own[0].starters.length===ids.length&&ids.every((id,i)=>String(own[0].starters[i])===id&&
        (id==='0'||(ids.indexOf(id)===i&&byId.get(id)?.seasonStatus==='ACTIVE'&&seasonSlotEligible(opening.positions[i],byId.get(id).p.pos))));
    if(consistent&&ids.some(id=>id!=='0')){
      const before=[],after=[],unknown=[];
      for(const id of ids){
        if(id==='0')continue;
        const model=models.get(id),game=model.provenance.game,kickoff=Date.parse(game?.kickoffAt);
        const verified=display.valid&&game?.status==='VERIFIED'&&Number.isFinite(kickoff);
        const group=verified&&game.locked===false&&game.gameState==='PREGAME'&&kickoff>display.now?before:
          verified&&game.locked===true&&kickoff<=display.now?after:unknown;
        group.push(esc(model.name));
      }
      html+='<div class="notice warn"><b>Drop-Risiko trotz Freilos</b> · Matchup leer, aber im Sleeper-Kader als Starter geführt.'+
        (before.length?'<br>Vor Kickoff: '+before.join(', ')+'. Geplante Abgaben vorher in Sleeper auf die Bank setzen.':'')+
        (after.length?'<br>Seit Kickoff: '+after.join(', ')+'. Direkter Drop kann gesperrt sein.':'')+
        (unknown.length?'<br>Kickoff unklar: '+unknown.join(', ')+'. Status in Sleeper prüfen.':'')+
        '<br>Vor Kickoff eingereichte Waiver-Claims separat prüfen.</div>';
    }
  }
  html+='<div class="lineup-section-title">'+(opening&&!opening.positions?'KADER':'BENCH')+'</div>'+bench.map(x=>row(x,'BN','','BN')).join('');
  const taxi=rows.filter(x=>x.seasonStatus==='TAXI');if(taxi.length)html+='<div class="lineup-section-title">TAXI</div>'+taxi.map(x=>row(x,'TAXI','','TAXI')).join('');
  if(reserve.length)html+='<div class="lineup-section-title">RESERVE / IR</div>'+reserve.map(x=>row(x,'IR','','IR')).join('');
  const detail=$('seasonRosterProvenance');if(detail)detail.textContent=JSON.stringify([...models.values()].map(m=>({player:m.name,projection:{sourceId:m.provenance.projection.sourceId,sourceUrl:m.provenance.projection.sourceUrl,verifiedAt:m.provenance.projection.verifiedAt,status:m.provenance.projection.status},rank:{sourceId:m.provenance.rank.sourceId,sourceUrl:m.provenance.rank.sourceUrl,verifiedAt:m.provenance.rank.verifiedAt,status:m.provenance.rank.status},game:seasonRosterGameProvenance(m.provenance.game),matchup:m.provenance.matchup,role:m.provenance.role,actual:m.actual})),null,2);
  return html;
}


const seasonCompareFutureCache=new Map();
let seasonCompareFutureBusy=false,seasonCompareFuturePauseUntil=0;
// Public previews are per live context, in memory only. Neither consumer writes decision evidence.
const seasonFuturePublic=new WeakMap();
function seasonFutureKey(c,week){
  const s=c.season,ctx=seasonEvidenceContext(s);
  return JSON.stringify([s.league_id,s.roster_id,s.user_id,ctx.season,ctx.week,week]);
}
function seasonFutureEntry(c,week,now){
  const entry=seasonFuturePublic.get(c);
  return entry?.key===seasonFutureKey(c,week)&&entry.started<=now&&now<entry.until?entry:null;
}
function seasonFutureRead(c,week){
  const now=Date.now(),existing=seasonFutureEntry(c,week,now);
  if(existing)return existing.promise;
  const context=seasonEvidenceContext(c.season);
  if(!Number.isInteger(context.season)||!Number.isInteger(week)||week<=context.week||
     !seasonCompareFutureWeeks(context.week,c.season).includes(week)||!seasonLiveAuthority(c.season,now))return Promise.resolve([]);
  return readPublicFlexWeek(c,week,context,now,seasonFuturePublic);
}
function readPublicFlexWeek(c,week,context,now,cache){
  const entry={key:seasonFutureKey(c,week),started:now,until:now+60000};
  entry.promise=(async()=>{
    const data=await jf('/api/weekly-public-evidence?season='+context.season+'&week='+week,'Weekly Public Evidence',10000);
    const payload=data?.sleeperProjectionPayload;
    if(data?.season!==context.season||data.week!==week||!payload)throw Error('NO_WEEKLY_RESPONSE');
    const lane=PittiWeeklyEvidenceV2.sleeperProjectionLane(payload,{season:context.season,week,sleeperPlayers:c.players,verifiedAt:Date.now()});
    const rejected=new Set(lane.rejects.map(r=>r.playerId));
    const records=lane.records.filter(r=>!rejected.has(r.playerId));
    const opponents=new Map(payload.rows.map(row=>[String(row.player_id),row.opponent]));
    entry.special=records.filter(r=>['K','DST'].includes(r.position)).map(r=>({...r,opponent:opponents.get(r.playerId)}));
    return records;
  })();
  cache.set(c,entry);
  return entry.promise;
}
function seasonSpecialPreview(c,week,p,game,now){
  const s=c.season,id=String(p.id),team=seasonDstTeam(p.team),context=seasonEvidenceContext(s);
  if(week<=context.week||!game||game.status!=='VERIFIED'||game.gameState!=='PREGAME'||game.locked!==false||
     !(Date.parse(game.kickoffAt)>now)||game.team!==team||!game.opponent||!game.eventId||
     !s.user_id||s.my_roster?.owner_id!==s.user_id||s.my_roster.roster_id!==s.roster_id||
     !seasonLiveAuthority(s,now)||!seasonRosterAuthority(c.seasonRows,s,s.roster_id))return '';
  const pos=p.pos==='DEF'?'DST':p.pos;
  if(pos==='DST'&&id!==team)return '';
  const row=seasonFutureEntry(c,week,now)?.special?.find(r=>r.playerId===id&&r.position===pos&&
    seasonDstTeam(r.team)===team&&seasonDstTeam(r.opponent)===game.opponent&&r.sourceId==='sleeper_rotowire'&&
    PittiWeeklyEvidenceV2.weeklyRecordChronology(r,{...context,week},now));
  return row?row.value.toFixed(2).replace('.',',')+' Pkt · Sleeper/Rotowire vorläufig · Anbieterstandard, keine Liga-Wertung oder Aktion':'';
}
function seasonCompareFutureWeeks(week,season){
  const playoff=season?.league?.settings?.playoff_week_start;
  return [...new Set([week,week+1,week+2,...(season?.openingRound?.result==='BYE'&&Number.isInteger(season.openingRound.nextWeek)?[season.openingRound.nextWeek]:[]),...(Number.isInteger(playoff)&&playoff>=1&&playoff<=18?[playoff,playoff+1,playoff+2]:[])])].filter(w=>w>=week&&w<=18).sort((a,b)=>a-b);
}
function seasonCompareFutureKey(season,context,week,pos){
  return [String(season?.league_id||''),Number(season?.my_roster?.roster_id),context.season,week,pos].join('|');
}
function seasonCompareFutureModel(display,a,b,week){
  const {season,context,now}=display, key=seasonCompareFutureKey(season,context,week,a.p.pos),entry=seasonCompareFutureCache.get(key);
  const out=(title,...reasons)=>({title,reasons,watch:null});
  const load=()=>({...out('Woche '+week+': noch keine belastbare Tendenz.',entry?.message||'Keine verifizierten Half-PPR-Projektionen für beide Spieler in dieser Woche.'),canLoad:true});
  if(!seasonCompareFutureWeeks(context.week,season).includes(week))return out('Diese Woche ist im Vergleich nicht verfügbar.');
  if(entry?.nextTry>now){
    const reasons=[entry.message,'Kader und Aufstellung bleiben bei W'+context.week+'.'];
    if(entry.provisional){
      const pair=[a,b].map(x=>entry.provisional.find(r=>r.playerId===String(x.p.id)&&r.position===x.p.pos&&seasonDstTeam(r.team)===seasonDstTeam(x.p.team)&&
        r.sourceId==='sleeper_rotowire'&&PittiWeeklyEvidenceV2.weeklyRecordChronology(r,{...context,week},now)));
      if(pair.every(Boolean))reasons.push('W'+week+' · Sleeper/Rotowire (vorläufig, Half-PPR)',...pair.map((r,i)=>[a,b][i].p.name+': '+r.value.toLocaleString('de-DE',{maximumFractionDigits:2})+' Punkte'),'Keine Expertenwertung oder Start-/Sit-Empfehlung.');
      else reasons.push('Keine zwei vergleichbaren Sleeper-Prognosen für W'+week+'.');
    }
    const canPreview=entry.allowPreview===true;
    return {...load(),reasons,canPreview,retryAt:entry.nextTry};
  }
  if(!entry||!entry.records?.length||entry.expiresAt<=now)return {...load(),reasons:['FantasyPros für W'+week+' prüfen. Kader und Aufstellung bleiben bei W'+context.week+'.']};
  const version={...context,week}, metric=x=>seasonEvidenceValue(entry.records.filter(r=>r.position===x.p.pos&&seasonDstTeam(r.team)===seasonDstTeam(x.p.team)&&PittiWeeklyEvidenceV2.weeklyRecordChronology(r,version,now)),x.p.id,'projected_points',version,now);
  const pa=metric(a),pb=metric(b);
  if((pa.status==='VERIFIED')!==(pb.status==='VERIFIED')){
    const line=(row,projection)=>row.p.name+': '+(projection.status==='VERIFIED'
      ?projection.value.toLocaleString('de-DE')+' Half-PPR-Punkte (FantasyPros)'
      :'keine verifizierte Projektion für diese Woche');
    return {...load(),reasons:[line(a,pa),line(b,pb)]};
  }
  if(pa.status!=='VERIFIED'||pb.status!=='VERIFIED'||pa.sourceId!==pb.sourceId)return load();
  const diff=Math.abs(pa.value-pb.value), lead=(pa.value>=pb.value?a:b).p.name;
  return {title:'Woche '+week+': '+(diff<1?'Projektionen nah beieinander':lead+' nach Projektion vorn'),reasons:[a.p.name+' '+pa.value.toLocaleString('de-DE')+' · '+b.p.name+' '+pb.value.toLocaleString('de-DE')+' Half-PPR-Punkte (FantasyPros).','Frühe Prognose. Kein Start-/Sit-Urteil für diese Woche.'],watch:'Vor Kickoff Einsatzstatus, Rolle und Matchup prüfen.',canLoad:true};
}
async function seasonCompareFutureLoad(c,a,b,week,preview=false){
  const now=Date.now(),season=c?.season,context=seasonEvidenceContext(season),pos=a?.p?.pos;
  if(seasonCompareFutureBusy||now<seasonCompareFuturePauseUntil||!a||!b||a.p.id===b.p.id||a.seasonStatus!=='ACTIVE'||(b.seasonStatus!=='ACTIVE'&&!(b.seasonStatus==='OUTSIDE'&&compareOutsidePool(c,week).some(x=>x.p.id===b.p.id&&x.p.pos===pos&&x.p.team===b.p.team)))||pos!==b.p.pos||!['QB','RB','WR','TE'].includes(pos)||!seasonLiveAuthority(season,now)||!Number.isInteger(context.season)||!Number.isInteger(context.week)||week<=context.week||!seasonCompareFutureWeeks(context.week,season).includes(week))return;
  const key=seasonCompareFutureKey(season,context,week,pos),old=seasonCompareFutureCache.get(key);
  if(preview&&!(old?.allowPreview&&old.nextTry>now))return;
  if(!preview&&(old?.expiresAt>now&&old.records?.length||old?.nextTry>now))return;
  const remember=value=>{seasonCompareFutureCache.delete(key);seasonCompareFutureCache.set(key,value);while(seasonCompareFutureCache.size>8)seasonCompareFutureCache.delete(seasonCompareFutureCache.keys().next().value);};
  seasonCompareFutureBusy=true;
  const current=()=>lastDraftContext===c&&seasonEvidenceContext(c.season).week===context.week;
  try{
    if(preview){
      const prior={...old,allowPreview:false};
      try{
        const records=await seasonFutureRead(c,week);
        if(!current())return;
        remember({...prior,provisional:records.filter(r=>r.position===pos)});
      }catch{if(current())remember({...prior,message:old.message+' Sleeper-Abruf für W'+week+' nicht bestätigt.'});}
      return;
    }
    const reply=await fpProxyRequest('/nfl/'+context.season+'/projections?week='+week+'&position='+pos,{preserveMalformed:true});
    const stamp=Date.now();
    if(reply.status===429)seasonCompareFuturePauseUntil=stamp+Math.max(600000,reply.retryAfterMs||0);
    if(!current())return;
    if(!reply.ok){remember({nextTry:Math.max(stamp+600000,seasonCompareFuturePauseUntil),message:reply.status===429?'FantasyPros begrenzt Anfragen.':'FantasyPros-Abruf fehlgeschlagen (HTTP '+reply.status+').'});return;}
    const req={season:context.season,week,position:pos,scope:'WEEKLY',queryShape:'EXPLICIT_WEEK_POSITION_ROS_OMITTED'};
    const lane=PittiWeeklyEvidenceV2.projectionLane({[pos]:{providerPayload:reply.data,requestProvenance:req}},{season:context.season,week,scoring:'HALF_PPR',sleeperPlayers:c.players,verifiedAt:stamp,positions:[pos]});
    const records=lane.records.filter(r=>r.status==='VERIFIED'&&r.expiresAt>stamp);
    if(lane.lane.status==='AVAILABLE'&&records.length){
      remember({records,expiresAt:Math.min(stamp+3600000,...records.map(r=>r.expiresAt))});
      return;
    }
    const coverage=lane.lane.coverage.positions[pos];
    const reason=coverage.reason==='WRONG_WEEK'?'Die Antwort betrifft eine andere Woche.':
      coverage.reason==='INSUFFICIENT_SOURCE_COVERAGE'&&coverage.sourceRows===0?'Die Antwort enthielt keine Spieler.':
      'Die Antwort war nicht ausreichend prüfbar.';
    remember({nextTry:stamp+600000,allowPreview:true,message:'FantasyPros W'+week+' ('+pos+'): '+reason});
  }catch(error){if(current())remember({nextTry:Date.now()+600000,message:error?.code==='NO_CREDENTIAL'?'Dafür fehlt der bereits unterstützte FantasyPros-Zugang.':'FantasyPros-Abruf fehlgeschlagen. Datenlage offen.'});}
  finally{seasonCompareFutureBusy=false;}
}

function seasonAvailabilityNote(row,display,game){
  if(!display.live||!display.valid||display.season.current_nfl_week!==display.context.week||
    row.seasonStatus!=='ACTIVE'||!/^(questionable|doubtful|probable)$/i.test(row.p.injury||'')||
    game?.status!=='VERIFIED'||game.gameState!=='PREGAME'||game.locked!==false||
    !(Date.parse(game.kickoffAt)>display.now))return '';
  return 'Rang und Projektion können das Ausfallrisiko enthalten. Eine Prognose nur für den Einsatzfall ist nicht belegt.';
}
// The roster can render before the official NFL week arrives.
function syncAvailabilityNotes(){
  const {season,seasonRows}=lastDraftContext||{};
  if(!season||!seasonRows)return;
  const display=seasonDisplayContext(season);
  // Replace only cards. A kickoff-only patch can leave the previous week's final score and opponent.
  const byId=new Map(seasonRows.map(row=>[String(row.p.id),row]));
  for(const el of els.rosterList.querySelectorAll('[data-kickoff-player]')){
    const card=el.closest('article.roster-decision-card'),chip=card?.querySelector('.pos-chip');
    const row=byId.get(el.dataset.kickoffPlayer);
    if(!card)continue;
    if(!row||!chip){card.remove();continue;}
    const model=seasonRosterDisplayModel(row,display);
    card.outerHTML=seasonRosterCardHtml(model,chip.textContent,chip.classList[1]);
  }
  if(typeof syncRosterRawNotes==='function')syncRosterRawNotes(display);
}
const currentFlexPublic=new WeakMap();
function currentFlexRead(c,week){
  const now=Date.now(),entry=currentFlexPublic.get(c);
  if(entry?.key===seasonFutureKey(c,week)&&entry.started<=now&&now<entry.until)return entry.promise;
  return readPublicFlexWeek(c,week,seasonEvidenceContext(c.season),now,currentFlexPublic);
}
function futureFlexEligible(display,a,b,week,c){
  const {season:s,context,now}=display;
  if(!display.live||c?.season!==s||!Number.isInteger(context.season)||!Number.isInteger(context.week)||
    (week===context.week?!currentFlexUntil(display,[a,b]):week<context.week||!seasonCompareFutureWeeks(context.week,s).includes(week))||
    !['RB','WR'].includes(a.p.pos)||!['RB','WR'].includes(b.p.pos)||a.p.pos===b.p.pos||
    !s.league.roster_positions.some(slot=>['FLEX','WRRB_FLEX'].includes(slot)&&
      seasonSlotEligible(slot,a.p.pos)&&seasonSlotEligible(slot,b.p.pos))||
    !seasonLiveAuthority(s,now)||!seasonRosterAuthority(c.seasonRows,s,s.roster_id))return false;
  return publicPairIdentity(a,b,week,c);
}
function publicPairIdentity(a,b,week,c){
  return [a,b].every(({p,seasonStatus},i)=>{
    const player=c.players?.[p.id];
    if(!player||player.player_id!==p.id||!/^\d+$/.test(p.id)||player.position!==p.pos||
      !player.team||player.team!==p.team||player.full_name!==p.name||
      !player.first_name||!player.last_name||player.full_name!==player.first_name+' '+player.last_name)return false;
    if(i===1&&seasonStatus==='OUTSIDE')return compareOutsidePool(c,week).some(x=>x.p.id===p.id);
    return seasonStatus==='ACTIVE'&&c.seasonRows.some(x=>x.seasonStatus==='ACTIVE'&&x.p.id===p.id);
  });
}
function currentFlexUntil(display,pair){
  const {valid,season,context,snapshot,now}=display;
  if(!valid||season.current_nfl_week!==context.week)return 0;
  let until=Math.min(snapshot.expiresAt,season.player_directory.fetchedAt+6*3600000);
  for(const row of pair){
    const {eligible,game}=seasonCurrentWeekEligibility(row,season,now,snapshot);
    if(!eligible||game?.gameState!=='PREGAME'||game.flexScheduled!==true||game.locked!==false||
      !(Date.parse(game.kickoffAt)>now)||!(game.expiresAt>now))return 0;
    until=Math.min(until,game.expiresAt,Date.parse(game.kickoffAt));
  }
  return until;
}
function futureFlexPoints(records,pair,season,week,now){
  const rows=pair.map(({p})=>{
    const matches=records.filter(r=>r.playerId===p.id),r=matches[0];
    if(matches.length!==1||r.sleeperId!==p.id||r.mappingMethod!=='EXACT_SLEEPER_ID_POSITION_TEAM'||
      r.position!==p.pos||seasonDstTeam(r.team)!==seasonDstTeam(p.team)||r.status!=='VERIFIED'||
      r.metric!=='projected_points'||r.unit!=='HALF_PPR_POINTS'||r.sourceId!=='sleeper_rotowire'||
      r.sourceUrl!=='https://api.sleeper.app/projections/nfl/'+season+'/'+week+'?season_type=regular'||
      r.provenance?.field!=='stats.pts_half_ppr'||!(r.expiresAt>now)||
      !PittiWeeklyEvidenceV2.weeklyRecordChronology(r,{season,week},now))return null;
    return r;
  });
  return rows.every(Boolean)&&rows[0].verifiedAt===rows[1].verifiedAt?rows:null;
}
function kickerWind(game,now){
  const w=game.weather,kickoff=Date.parse(game.kickoffAt);
  if(game.roof!=='OUTDOOR'||w?.status!=='VERIFIED'||w.sourceId!=='open_meteo'||
     !w.venueId||w.coordinateSource!=='https://en.wikipedia.org/wiki/'+encodeURIComponent(game.venue.replaceAll(' ','_'))||
     w.eventId!==game.eventId||w.kickoffAt!==game.kickoffAt||
     JSON.stringify(w.teams)!==JSON.stringify([game.homeTeam,game.awayTeam].sort())||
     !(Math.abs(Date.parse(w.forecastAt)-kickoff)<=1800000)||
     !Number.isFinite(w.verifiedAt)||w.verifiedAt>now||!(w.expiresAt>now&&w.expiresAt<=Math.min(kickoff,w.verifiedAt+3600000))||
     !Number.isFinite(w.windKmh)||w.windKmh<0||w.windKmh>250)return 'Wetter noch nicht best\u00e4tigt';
  const gust=Number.isFinite(w.gustKmh)&&w.gustKmh>=0&&w.gustKmh<=300;
  return 'Windprognose '+String(w.windKmh).replace('.',',')+' km/h'+
    (gust?' \u00b7 B\u00f6en '+String(w.gustKmh).replace('.',',')+' km/h':'');
}
function kickerPairReady(display,a,b,week,c){
  const s=display.season,owner=s?.ownership?.[a?.p.id];
  return c?.season===s&&display.live&&s.current_nfl_week===display.context.week&&
    a?.seasonStatus==='ACTIVE'&&b?.seasonStatus==='OUTSIDE'&&a.p.id!==b.p.id&&
    s.user_id&&s.my_roster?.owner_id===s.user_id&&s.my_roster.roster_id===s.roster_id&&
    owner?.mine===true&&owner.owner_id===s.user_id&&owner.roster_id===s.roster_id&&!owner.reserve&&!owner.taxi&&
    s.my_roster.players?.includes(a.p.id)&&[a,b].every(({p})=>{
      const raw=c.players?.[p.id];
      return p.pos==='K'&&raw?.active===true&&raw.status==='Active'&&raw.injury_status===null;
    })&&publicPairIdentity(a,b,week,c);
}
function defensePairReady(display,a,b,week,c){
  const s=display.season;
  return c?.season===s&&display.live&&s.user_id&&s.my_roster?.owner_id===s.user_id&&
    s.my_roster.roster_id===s.roster_id&&s.current_nfl_week===display.context.week&&
    [a,b].every(row=>rosterDefense(row,s)&&c.players?.[row.p.id]?.active===true&&
      c.players[row.p.id].injury_status===null)&&a.p.id!==b.p.id&&
    !!recentUsageKey(c,a.p.id,b.p.id,week);
}
const defenseSchedules=new WeakMap();
function defenseSchedule(c,season,week){
  const key=seasonFutureKey(c,week),now=Date.now(),old=defenseSchedules.get(c);
  if(old?.key===key&&now>=old.started&&now-old.started<60000)return old.promise;
  const promise=jf('/api/nfl-week-context?season='+season+'&week='+week,'Spielplan')
    .then(data=>{
      const snapshot=PittiGameContextV1.buildSnapshot({...data,verifiedAt:Date.now()});
      for(const game of snapshot.games){
        const e=data.events.find(x=>String(x.id)===game.eventId);
        if([e?.status,e?.competitions?.[0]?.status].every(s=>s?.type?.state==='pre'&&
          s.type.completed===false&&s.type.name==='STATUS_SCHEDULED'))game.flexScheduled=true;
      }
      return snapshot;
    });
  defenseSchedules.set(c,{key,started:now,promise});
  return promise;
}
function defenseGames(display,pair,week,snapshot,kicker=false){
  const {api,context,now}=display;
  if(!api?.validateSnapshot(snapshot,{season:context.season,week},now)?.ok)return;
  const teams=pair.map(x=>kicker?x.p.team:x.p.id);
  const games=teams.map(team=>api.contextForTeam(snapshot,team,now));
  if(games.every((g,i)=>g.status==='VERIFIED'&&g.team===teams[i]&&g.opponent&&
    g.gameState==='PREGAME'&&g.flexScheduled===true&&g.locked===false&&
    Date.parse(g.kickoffAt)>now&&g.expiresAt>now))return games;
}
function defensePairPoints(entry,pair,games,season,week,now,kicker=false){
  if(!entry?.special||now<entry.started||now>=entry.until)return;
  const rows=futureFlexPoints(entry.special,kicker?pair:pair.map(({p})=>({p:{...p,pos:'DST'}})),season,week,now);
  if(rows?.every((r,i)=>r.team===(kicker?pair[i].p.team:pair[i].p.id)&&r.opponent&&seasonDstTeam(r.opponent)===games[i].opponent))return rows;
}
async function compareDefenses(button,c,pair,week){
  const kicker=button.hasAttribute('data-kicker-load');
  const validPair=kicker?kickerPairReady:defensePairReady;
  const box=button.nextElementSibling,s=c.season,{season,week:live}=seasonEvidenceContext(s);
  const ready=()=>button.isConnected&&lastDraftContext===c&&c.season===s&&
    seasonEvidenceContext(s).week===live&&validPair(seasonDisplayContext(s),...pair,week,c);
  if(button.disabled||!ready())return;
  button.disabled=true;
  box.textContent='Spielplan oder Spielbeginn nicht best\u00e4tigt.';
  try{
    const future=week>live,preview=future?await defenseSchedule(c,season,week):null;
    const check=()=>{
      const display=seasonDisplayContext(s);
      return defenseGames(display,pair,week,future?preview:display.snapshot,kicker);
    };
    const games=check();
    if(!ready()||!games)return;
    box.textContent=kicker?'Keine zwei passenden Kicker-Prognosen.':'Keine zwei passenden D/ST-Prognosen.';
    await (future?seasonFutureRead(c,week):currentFlexRead(c,week));
    const current=check(),now=Date.now();
    if(!ready()||!current?.every((g,i)=>g.eventId===games[i].eventId&&g.opponent===games[i].opponent&&g.kickoffAt===games[i].kickoffAt))return;
    const entry=(future?seasonFuturePublic:currentFlexPublic).get(c);
    if(entry?.key!==seasonFutureKey(c,week))return;
    const rows=defensePairPoints(entry,pair,current,season,week,now,kicker);
    if(!rows)return;
    box.style.whiteSpace='pre-line';
    box.textContent='Sleeper/RotoWire W'+week+' \u00b7 vorl\u00e4ufig\n'+rows.map((r,i)=>
      (kicker?pair[i].p.name+' ('+r.team+')':r.team)+' gegen '+current[i].opponent+': '+
      r.value.toFixed(2).replace('.',',')+' Punkte'+(kicker?'\n'+kickerWind(current[i],now):'')).join('\n');
    const windExpiry=kicker?current.map(g=>g.weather?.status==='VERIFIED'&&g.weather.expiresAt>now?g.weather.expiresAt:Infinity):[];
    const until=Math.min(...windExpiry,entry.until,s.generated_at+300000,s.player_directory.fetchedAt+21600000,
      ...current.map(g=>Math.min(g.expiresAt,Date.parse(g.kickoffAt))),...rows.map(r=>r.expiresAt));
    setTimeout(()=>{if(box.isConnected)box.textContent='Datenstand abgelaufen.';},Math.max(0,until-now));
  }catch{/* Keep the explicit missing-context or missing-points label. */}
  finally{button.disabled=false;}
}
function currentPositionPreview(display,a,b,week,model){
  const c=typeof lastDraftContext==='undefined'?null:lastDraftContext;
  if(!c||!display.live||!display.valid||c.season!==display.season||week!==display.context.week||
    !Number.isInteger(display.context.season)||!Number.isInteger(week)||a.p.pos!==b.p.pos||
    !['QB','RB','WR','TE'].includes(a.p.pos)||!seasonRosterAuthority(c.seasonRows,c.season,c.season.roster_id)||
    !publicPairIdentity(a,b,week,c))return model;
  // Search results only carry display fields. Rebuild availability from the same directory.
  const pair=[a,b].map(row=>({...row,p:sleeperPlayerRow(row.p.id,c.players)}));
  const until=currentFlexUntil(display,pair);
  if(!until)return model;
  const reasons=[...model.reasons,'Nur vorläufige Punkte, keine Startempfehlung.'];
  if(a.p.pos==='QB')reasons.push('QB-Startrolle offen. Vor Kickoff prüfen.');
  for(const {p} of pair)if(p.injury)reasons.push(p.name+' ('+p.injury+'): Einsatz prüfen.');
  return {...model,reasons,rawUntil:until};
}
function seasonDirectCompare(display,a,b,week){
  const {season,context,records,now}=display;
  const blocked=(title,...reasons)=>({title,reasons,watch:null});
  if(!a||!b||a.p.id===b.p.id)return blocked('Wähle zwei verschiedene Spieler aus deinem Kader.');
  if(a.p.pos!==b.p.pos&&week>=context.week&&typeof lastDraftContext!=='undefined'&&
    futureFlexEligible(display,a,b,week,lastDraftContext)){
    const reasons=['Kein positionsübergreifender Expertenrang. Keine Startempfehlung.'];
    if(b.seasonStatus==='OUTSIDE')reasons.unshift(b.p.name+' ist nicht im Ligakader. Erwerbbarkeit in Sleeper prüfen.');
    return {title:'FLEX-Vergleich RB/WR für W'+week,reasons,canFlex:true};
  }
  if(a.p.pos!==b.p.pos)return blocked('Vergleiche zwei Spieler derselben Position.');
  if(a.p.pos==='K'){
    if(typeof lastDraftContext==='undefined'||!kickerPairReady(display,a,b,week,lastDraftContext))
      return blocked('Kicker: Kader oder Einsatz nicht best\u00e4tigt.');
    if(week===context.week&&!defenseGames(display,[a,b],week,display.snapshot,true))
      return blocked('Kicker: Spielplan oder Spielbeginn nicht best\u00e4tigt.');
    return {title:'Kicker-Vergleich W'+week,kicker:b.p.name};
  }
  if(a.p.pos==='DEF'&&typeof lastDraftContext!=='undefined'&&defensePairReady(display,a,b,week,lastDraftContext)){
    if(week===context.week&&!defenseGames(display,[a,b],week,display.snapshot))
      return blocked('D/ST: Vorwochen vergleichen','Spielplan oder Spielbeginn nicht bestätigt.');
    return {title:'D/ST-Vergleich W'+week,defense:true};
  }
  if(a.p.pos==='DEF')return blocked('D/ST: Vorwochen vergleichen','Nur Spielstatistiken, keine Fantasy-Wertung.');
  if(b.seasonStatus==='OUTSIDE'&&a.seasonStatus==='ACTIVE'&&display.live){
    const label=b.p.name+' · nicht im Ligakader. Erwerbbarkeit in Sleeper prüfen.';
    if(week!==context.week){
      const preview=seasonCompareFutureModel(display,a,b,week);
      return {...preview,reasons:[label,...preview.reasons]};
    }
    const points=[a,b].map(x=>{
      const rows=records.filter(r=>r.position===x.p.pos&&seasonDstTeam(r.team)===seasonDstTeam(x.p.team));
      return seasonEvidenceValue(rows,x.p.id,'projected_points',context,now);
    });
    const model=blocked(label,...[a,b].map((x,i)=>{
      const point=points[i];
      return x.p.name+': '+(point.status==='VERIFIED'?point.value.toLocaleString('de-DE')+' Punkte ('+point.sourceId+')':'Projektion unbekannt');
    }));
    if(points.every(p=>p.status==='VERIFIED'&&p.sourceId&&p.sourceId===points[0].sourceId))return model;
    return currentPositionPreview(display,a,b,week,model);
  }
  if(!display.live||a.seasonStatus!=='ACTIVE'||b.seasonStatus!=='ACTIVE')return blocked('Keine Tendenz: aktiver Kader nicht bestätigt.');
  if(week!==context.week)return seasonCompareFutureModel(display,a,b,week);
  if(season.openingRound&&seasonOpeningNotice(season))return blocked(seasonOpeningNotice(season));
  const state=[a,b].map(x=>seasonCurrentWeekEligibility(x,season,now));
  if(state.some(s=>!s.eligible))return blocked('Keine Tendenz: Spielstatus oder Einsatz nicht bestätigt.',...state.flatMap((s,i)=>s.eligible?[]:[([a,b][i].p.name)+': '+({LOCKED:'Spiel hat bereits begonnen.',BYE:'Spielfrei.',NOT_STARTABLE:'Nicht einsatzfähig.',RESERVE:'Nicht im aktiven Kader.'}[s.status]||'Einsatz oder Spielkontext offen.')]));
  const metric=(x,k)=>seasonEvidenceValue(records,x.p.id,k,context,now);
  const decimal=n=>n.toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1});
  let pa=metric(a,'projected_points'),pb=metric(b,'projected_points');
  if(pa.status!=='VERIFIED'||pb.status!=='VERIFIED'||!pa.sourceId||pa.sourceId!==pb.sourceId)return currentPositionPreview(display,a,b,week,blocked('Keine Tendenz: vergleichbare Wochenprojektionen fehlen.','Benötigt werden zwei aktuelle Half-PPR-Projektionen aus derselben Quelle.'));
  const gap=Math.abs(pa.value-pb.value),same=(gap<1),first=pa.value>=pb.value?a:b,second=first===a?b:a;
  const rank1=metric(first,'weekly_rank'),rank2=metric(second,'weekly_rank');
  const rankComparable=rank1.status==='VERIFIED'&&rank2.status==='VERIFIED'&&rank1.sourceId&&rank1.sourceId===rank2.sourceId;
  const provider=pa.sourceId==='sleeper_rotowire'?'Sleeper/RotoWire (vorläufig)':pa.sourceId==='fantasypros'?'FantasyPros':'Quelle offen';
  const reasons=[a.p.name+' '+decimal(pa.value)+' · '+b.p.name+' '+decimal(pb.value)+' Half-PPR-Punkte · '+provider,
    rankComparable?'Wochenranking: '+first.p.name+' #'+rank1.value+' · '+second.p.name+' #'+rank2.value+'.':'Spielkontext beider Spieler geprüft; kein vergleichbares Wochenranking.'];
  if(typeof seasonAvailabilityNote==='function'){
    const notes=[a,b].map((row,i)=>seasonAvailabilityNote(row,display,state[i].game));
    if(notes.some(Boolean))reasons.push([a,b].filter((_,i)=>notes[i]).map(row=>row.p.name).join(' / ')+': '+notes.find(Boolean));
  }
  const uncertain=state.findIndex(s=>s.status==='AVAILABILITY_UNCERTAIN');
  return {title:same?'Knapp: kein klarer Vorsprung':first.p.name+(gap<2?' leicht vorn':' vorn'),reasons,
    watch:uncertain>=0?'Einsatzstatus von '+[a,b][uncertain].p.name+' vor Kickoff prüfen.':same?'Schon ein kleines Update der Wochenprojektionen kann die Reihenfolge ändern.':'Sinkt der Vorsprung um '+decimal(gap)+' Punkte, ist der Projektionsvorteil weg.'};
}
let seasonDirectCompareSelection=null;
function seasonPlanning(s){
  const current=seasonEvidenceContext(s).week,opening=s?.league?.settings?.playoff_week_start===current;
  const identity=JSON.stringify([s.league_id,s.league?.season,s.roster_id,s.user_id,current]);
  const notice=opening?seasonOpeningNotice(s):'';
  const round=s.openingRound;
  const bye=opening&&round?.result==='BYE'&&round.key&&round.key===seasonOpeningKey(s)&&
    s.my_roster?.roster_id===s.roster_id&&s.my_roster.owner_id===s.user_id&&seasonLiveAuthority(s);
  const next=bye&&Number.isInteger(round.nextWeek)&&round.nextWeek>current&&round.nextWeek<=18?round.nextWeek:null;
  const recommended=next||current,manual=seasonDirectCompareSelection?.identity===identity?seasonDirectCompareSelection.manual:null;
  const week=seasonCompareFutureWeeks(current,s).includes(manual)?manual:recommended;
  const unknown=opening&&(!s.openingRound||notice&&!next||!seasonOpeningKey(s));
  const reason=unknown?'Playoff-Paarung nicht bestätigt. Kader aktualisieren.':next?'Freilos W'+current+' · nächste Ligapartie W'+next+'.':'';
  return {identity,current,week,recommended,manual,preview:!!(unknown||next||week!==current),reason};
}
function seasonPlanLabel(plan){
  return 'Planung W'+plan.week+' · Kader W'+plan.current+'. '+plan.reason;
}
// Informational only. No writes to season evidence or learning records.
let recentUsageCache=null;
// Read-only public ordinal display. No weekly snapshot, decision or persistence path.
const publicPositionCache=new WeakMap();
function publicPositionRanks(data,season,week,pos,players,now){
  const api=globalThis.PittiWeeklyEvidenceV2,p=data?.payload,ids=p?.experts_available?.included;
  if(!api||data?.lane!=='PUBLIC_POSITION_STD'||!['QB','K','DST'].includes(pos)||
    data.sourceUrl!=='https://www.fantasypros.com/nfl/rankings/'+pos.toLowerCase()+'.php?week='+week||
    !Number.isSafeInteger(data.verifiedAt)||data.verifiedAt>now||now-data.verifiedAt>=900000||
    p?.sport!=='NFL'||p.year!==String(season)||p.week!==String(week)||p.position_id!==pos||
    p.ranking_type_name!=='weekly'||p.scoring!=='STD'||!Number.isSafeInteger(p.last_updated_ts)||
    p.last_updated_ts*1000>data.verifiedAt||now-p.last_updated_ts*1000>=api.EVIDENCE_TTL_MS||
    !Array.isArray(ids)||!ids.length||ids.length!==p.total_experts||new Set(ids).size!==ids.length||
    !ids.every(id=>Number.isSafeInteger(id)&&id>0)||p.filters!==ids.join(',')||
    !Array.isArray(p.players)||p.count!==p.players.length||!p.count||p.count>64)return [];
  const indexes=api.sleeperIndexes(players),seen=new Set(),mapped=new Set(),result=[];
  for(const [i,x] of p.players.entries()){
    if(x?.player_position_id!==pos||!Number.isSafeInteger(x.player_id)||x.player_id<1||seen.has(x.player_id)||
      x.rank_ecr!==i+1||!x.player_name||!x.player_team_id||
      (ids.length===1&&(Number(x.rank_min)!==i+1||Number(x.rank_max)!==i+1)))return [];
    seen.add(x.player_id);
    const match=api.mapFantasyProsPlayer(x,indexes);
    if(!match.ok)continue;
    const {id,name,team}=match.player;
    if(mapped.has(id))return [];
    mapped.add(id);
    if(players[id]?.player_id!==id||match.player.position!==pos||
      (pos==='DST'&&(id!==team||name!==x.player_name||indexes.byDefenseTeam.get(team)?.length!==1))||
      x.player_game_status!=='scheduled'||!Number.isSafeInteger(x.player_game_kickoff_ts)||x.player_game_kickoff_ts*1000<=now)continue;
    result.push({id,name,team,pos,rank:x.rank_ecr,contributors:ids.length,sourceId:x.player_id,
      expires:Math.min(data.verifiedAt+900000,p.last_updated_ts*1000+api.EVIDENCE_TTL_MS,x.player_game_kickoff_ts*1000)});
  }
  return result;
}
async function publicPositionClick(event){
  const button=event.target.closest?.('[data-std-load]'),c=lastDraftContext;
  if(!button||!c?.seasonRows||button.disabled)return;
  const compare=button.closest('[data-season-direct-compare]'),box=button.nextElementSibling;
  const season=Number(c.season.league.season),positions=compare?['QB']:['K','DST'];
  const week=Number(compare?compare.querySelector('[data-compare-week]').value:button.dataset.stdLoad);
  const selected=()=>compare?['a','b'].map(k=>compare.querySelector('[data-compare-'+k+']').value):null;
  const picks=selected();
  const current=()=>lastDraftContext===c&&button.isConnected&&seasonLiveAuthority(c.season,Date.now())&&
    seasonRosterAuthority(c.seasonRows,c.season,c.season.roster_id)&&
    (!compare||(Number(compare.querySelector('[data-compare-week]').value)===week&&JSON.stringify(selected())===JSON.stringify(picks)));
  box.textContent='';
  if(!current()||!navigator.onLine)return;
  button.disabled=true;
  try{
    if(!publicPositionCache.has(c))publicPositionCache.set(c,new Map());
    const cache=publicPositionCache.get(c);
    const results=await Promise.all(positions.map(async pos=>{
      const path='/api/public-position?season='+season+'&week='+week+'&position='+pos;
      if(!(cache.get(path)?.until>Date.now()))cache.set(path,{until:Date.now()+60000,
        promise:jf(path,'Positionsränge',10000).catch(()=>null)});
      try{return publicPositionRanks(await cache.get(path).promise,season,week,pos,c.players,Date.now());}
      catch{return [];}
    }));
    if(!current())return;
    const pool=compare?[...c.seasonRows,...compareOutsidePool(c,week)]:c.seasonRows;
    const rows=results.flat().filter(r=>pool.some(x=>['ACTIVE','OUTSIDE'].includes(x.seasonStatus)&&String(x.p.id)===r.id&&
      seasonDstTeam(x.p.team)===r.team&&(x.p.pos==='DEF'?'DST':x.p.pos)===r.pos)&&(!picks||picks.includes(r.id)));
    if(!rows.length)return;
    box.style.whiteSpace='pre-line';
    box.textContent='FantasyPros W'+week+' · öffentliche Positionsränge (STD)\n'+rows.map(r=>
      r.name+' · '+r.pos+' '+r.rank+' · '+(r.contributors===1?'vorläufig · 1 Experte':r.contributors+' Experten')).join('\n');
    const token=box.textContent;
    setTimeout(()=>{if(box.textContent===token)box.textContent='';},Math.max(0,Math.min(...rows.map(r=>r.expires))-Date.now()));
  }finally{button.disabled=false;}
}

// Reconcile individual production against the same game's team row before reporting a WR total.
function recentWrHistory(season,week,defense,g,stats,directory,now,rbMode=false,qbMode=false){
  if(!g||g.label)return g?.label||'Spiel unklar';
  const offense=g.opponent,missing=offense+' · Daten unvollständig';
  if(!Array.isArray(stats))return missing;
  const keys=qbMode?['pass_att','pass_cmp','pass_yd','pass_td','pass_int','rush_att','rush_yd','rush_td']:rbMode?['rush_att','rush_yd','rush_td','rec_tgt','rec','rec_yd','rec_td']:['rec_tgt','rec','rec_yd','rec_td','pass_att'];
  const teamId='TEAM_'+offense,team=stats.find(r=>r?.player_id===teamId);
  if(!team?.game_id||team.player?.position!=='TEAM')return missing;
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(Date.parse(g.date));
  const involved=stats.filter(r=>r?.team===offense&&keys.some(k=>r.stats?.[k]!=null));
  const wr=[],rb=[],qb=[],ids=new Set();
  for(const r of involved){
    const id=r.player_id,v=r.stats;
    // The fantasy directory omits punters. Their anonymous line only balances team totals.
    const punter=qbMode&&!directory[id]&&r.player?.position==='P'&&r.player.fantasy_positions?.length===1&&
      r.player.fantasy_positions[0]==='P'&&Number.isSafeInteger(v.punts)&&v.punts>0;
    const p=id===teamId||punter?r.player:directory[id];
    if(!p||p.team!==offense||r.player?.team!==offense||r.player.position!==p.position||
      r.game_id!==team.game_id||r.date!==date||r.opponent!==defense||r.week!==week||
      r.season!==String(season)||r.season_type!=='regular'||r.sport!=='nfl'||r.category!=='stat'||
      r.company!=='sportradar'||v.gp!==1||!Number.isSafeInteger(r.updated_at)||r.updated_at<Date.parse(g.date)||r.updated_at>now||
      ids.has(id)||keys.some(k=>v[k]!=null&&(!Number.isSafeInteger(v[k])||(k!=='rec_yd'&&k!=='rush_yd'&&k!=='pass_yd'&&v[k]<0)))||
      (qbMode?(v.pass_cmp>v.pass_att||v.pass_td>v.pass_cmp||v.pass_int>v.pass_att||v.pass_cmp+v.pass_int>v.pass_att):
        (v.rec>v.rec_tgt||v.rec_td>v.rec))||((rbMode||qbMode)&&v.rush_td>v.rush_att))return missing;
    ids.add(id);
    if(id===teamId)continue;
    if(!/^\d+$/.test(id)||(!punter&&p.player_id!==id)||!p.position||!p.first_name||!p.last_name||
      r.player.first_name!==p.first_name||r.player.last_name!==p.last_name)return missing;
    if(rbMode&&p.position==='RB')rb.push({name:p.last_name,stats:v});
    if(p.position==='WR'&&v.rec_tgt>0)wr.push({name:p.last_name,stats:v});
    if(p.position==='QB'&&v.pass_att>0)qb.push(p.last_name+' '+v.pass_att);
  }
  if(!ids.has(teamId)||(!qbMode&&!(rbMode?rb:wr).length)||stats.filter(r=>ids.has(r?.player_id)).length!==ids.size)return missing;
  // Sparse fields are usable only if the reported team total independently balances.
  const people=involved.filter(r=>r!==team);
  const sum=(rows,k)=>rows.reduce((n,r)=>r.stats[k]==null?n:n+r.stats[k],0);
  if(qbMode){
    const passers=people.filter(r=>r.player.position==='QB'&&(r.stats.pass_att>0||r.stats.rush_att>0));
    if(!passers.length)return missing;
    const proven=new Set(keys.filter(k=>team.stats[k]!=null&&sum(people,k)===team.stats[k]));
    for(const [yards,plays] of [['rush_yd','rush_att'],['pass_yd','pass_cmp']]){
      if(people.some(r=>r.stats[plays]>0&&r.stats[yards]==null))proven.delete(yards);
    }
    const lines=passers.map(r=>{
      const val=k=>proven.has(k)?(r.stats[k]??'?'):'?';
      return r.player.last_name+' · '+val('pass_cmp')+'/'+val('pass_att')+' · '+val('pass_yd')+' yd · '+
        val('pass_td')+'/'+val('pass_int')+' TD/INT\nLauf: '+val('rush_att')+' für '+val('rush_yd')+' yd · '+val('rush_td')+' TD';
    });
    if(people.some(r=>r.player.position!=='QB'&&r.stats.pass_att>0))lines.push('Andere Passgeber ausgenommen');
    return offense+' · '+lines.join('\n');
  }
  if(rbMode){
    // Reconcile all positions first. Only backs contribute to the displayed split.
    const balanced=k=>team.stats[k]!=null&&sum(people,k)===team.stats[k];
    const value=k=>balanced(k)&&rb.some(r=>r.stats[k]!=null)?sum(rb,k):'?';
    const active=rb.filter(({stats:v})=>v.rush_att>0||v.rec_tgt>0||v.rec>0);
    if(!active.length)return missing;
    const yards=(k,plays)=>people.some(r=>r.stats[plays]>0&&r.stats[k]==null)?'?':value(k);
    const volume=active.map(({name,stats:v})=>name+' '+(v.rush_att??'?')+'/'+(v.rec??'?')).join(', ');
    return offense+' · '+value('rush_att')+' Läufe · '+yards('rush_yd','rush_att')+' yd · '+value('rush_td')+' TD\n'+
      value('rec_tgt')+' Ziele · '+value('rec')+' Fänge · '+yards('rec_yd','rec')+' yd · '+value('rec_td')+' TD\n'+
      'RB: '+(balanced('rush_att')&&balanced('rec_tgt')&&balanced('rec')?volume:'?');
  }
  const totals=keys.map(k=>team.stats[k]!=null&&sum(people,k)===team.stats[k]?sum(wr,k):null);
  const [targets,catches,yards,td,passes]=totals;
  const reportedTd=wr.some(r=>r.stats.rec_td!=null)?td:null;
  if(targets==null||catches==null||yards==null||wr.some(r=>r.stats.rec>0&&r.stats.rec_yd==null))return missing;
  return offense+' · '+targets+' Ziele · '+catches+' Fänge · '+yards+' yd · '+(reportedTd??'?')+' TD\n'+
    'WR: '+wr.map(r=>r.name+' '+r.stats.rec_tgt).join(', ')+'\nQB: '+(passes!=null&&qb.length?qb.join(', '):'?');
}
function recentUsageWeek(season,week,players,schedule,stats,now,history){
  const unavailable='Quelle fehlt', conflict='Zuordnung unklar';
  const games=new Map(),rows=new Map(),events=new Set();
  const team=t=>t==='WSH'?'WAS':t;
  function check(ok){if(!ok)throw Error('usage context');}
  function add(t,g){check(/^[A-Z]{2,3}$/.test(t)&&!games.has(t));games.set(t,g);}
  try{
    check(schedule.season.year===season&&schedule.season.type===2&&schedule.week.number===week&&schedule.leagues[0].abbreviation==='NFL');
    for(const bye of schedule.week.teamsOnBye??[])add(team(bye.abbreviation),{label:'Bye'});
    for(const e of schedule.events){
      const [c]=e.competitions;
      check(e.id&&!events.has(e.id)&&e.season.year===season&&e.season.type===2&&e.week.number===week);
      events.add(e.id);
      check(e.competitions.length===1&&c.id===e.id&&c.date===e.date&&Number.isFinite(Date.parse(e.date)));
      const teams=c.competitors.map(x=>team(x.team.abbreviation));
      check(teams.length===2);
      const final=[e,c].every(x=>x.status.type.name==='STATUS_FINAL'&&x.status.type.completed===true&&x.status.type.state==='post');
      check(!final||Date.parse(e.date)<now);
      teams.forEach((t,i)=>add(t,{opponent:teams[1-i],date:e.date,label:final?null:'Nicht final'}));
    }
    check(games.size===32);
  }catch{return players.map(()=>unavailable);}
  if(history)for(const t of history.teams)history.lines.push(recentWrHistory(season,week,t,games.get(t),stats,history.directory,now,history.rbMode,history.qbMode));
  if(Array.isArray(stats))for(const r of stats){
    if(players.some(p=>p.player_id===r?.player_id))rows.set(r.player_id,rows.has(r.player_id)?null:r);
  }
  return players.map(p=>{
    const g=games.get(p.team),r=rows.get(p.player_id);
    if(!g)return conflict;
    if(g.label)return g.label;
    if(!Array.isArray(stats)||!stats.length)return unavailable;
    if(r===undefined)return 'Keine Daten';
    if(!r||r.week!==week||r.season!==String(season)||r.season_type!=='regular'||r.sport!=='nfl'||
      r.category!=='stat'||r.company!=='sportradar'||r.team!==p.team||r.opponent!==g.opponent||
      r.player?.team!==p.team||r.player.position!==p.position||r.player.first_name!==p.first_name||
      r.player.last_name!==p.last_name||r.date!==new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(Date.parse(g.date))||
      !Number.isSafeInteger(r.updated_at)||r.updated_at<Date.parse(g.date)||r.updated_at>now)return conflict;
    if(r.stats?.gp!==1)return 'Einsatz unbestätigt';
    if(p.position==='DEF'){
      if(p.player_id!==p.team||r.player.fantasy_positions?.length!==1||r.player.fantasy_positions[0]!=='DEF')return conflict;
      const stat=v=>Number.isSafeInteger(v)&&v>=0?v:'\u2013';
      const {sack,qb_hit,int,fum_rec,pts_allow,yds_allow}=r.stats;
      return g.opponent+' \u00b7 Sacks '+stat(sack)+' \u00b7 QB-Hits '+stat(qb_hit)+
        '\nINT '+stat(int)+' \u00b7 Fumble-Recoveries '+stat(fum_rec)+
        '\nZugelassen: '+stat(pts_allow)+' Pkt \u00b7 '+stat(yds_allow)+' yd';
    }
    const {rush_att:a,rec_tgt:b,rush_rz_att:c,rec_rz_tgt:d,off_snp:n,tm_off_snp:t}=r.stats;
    if(p.position==='QB'){
      if([a,b,c,d,n,t].some(v=>v!=null&&(!Number.isSafeInteger(v)||v<0))||
        (n!=null&&t!=null&&n>t)||(a!=null&&c>a)||(b!=null&&d>b))return conflict;
      const {pass_cmp:cmp,pass_att:att,pass_yd:yd,pass_td:td,pass_int:int,rush_yd:rush}=r.stats;
      if([cmp,att,td,int].some(v=>v!=null&&(!Number.isSafeInteger(v)||v<0))||
        [yd,rush].some(v=>v!=null&&!Number.isSafeInteger(v))||
        (att!=null&&(cmp>att||td>att||int>att))||(cmp!=null&&td>cmp))return conflict;
      return g.opponent+' · Pass '+(cmp??'?')+'/'+(att??'?')+' · '+(yd??'?')+' yd\n'+
        'TD/INT '+(td??'?')+'/'+(int??'?')+' · Lauf '+(a??'?')+' für '+(rush??'?')+' yd';
    }
    // Keep independently reported fields even if another stat is malformed.
    const count=(v,max)=>Number.isSafeInteger(v)&&v>=0&&(max==null||v<=max)?v:null;
    const yards=(v,plays)=>Number.isSafeInteger(v)&&(plays!==0||v===0)?v:null;
    const carries=count(a),targets=count(b),caught=count(r.stats.rec,targets);
    const rushRz=count(c,carries),targetRz=count(d,targets);
    const share=count(n)!=null&&count(t)>0&&n<=t?Math.round(100*n/t)+' %':'\u2013';
    const dash=v=>v??'\u2013';
    const line=(yd,td)=>dash(yd)+' yd \u00b7 '+dash(td)+' TD';
    return g.opponent+' \u00b7 '+dash(carries)+'/'+dash(targets)+' \u00b7 Snaps '+share+
      (rushRz!=null||targetRz!=null?' \u00b7 RZ '+dash(rushRz)+'/'+dash(targetRz):'')+
      (p.position==='RB'?'\nLauf: '+line(yards(r.stats.rush_yd,carries),count(r.stats.rush_td,carries)):'')+
      '\nPassfang: '+dash(caught)+'/'+dash(targets)+' \u00b7 '+
      line(yards(r.stats.rec_yd,caught??targets),count(r.stats.rec_td,caught??targets));
  });
}
async function recentUsageSource(url){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{
    const res=await fetch(url,{signal:controller.signal,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
    return res.ok?await res.json():null;
  }catch{return null;}finally{clearTimeout(timer);}
}
function rosterDefense(row,season){
  if(row?.seasonStatus!=='ACTIVE'||row.p.pos!=='DEF')return false;
  const {id,team,name}=row.p,owner=season?.ownership?.[id];
  return id===team&&/^(ARI|ATL|BAL|BUF|CAR|CHI|CIN|CLE|DAL|DEN|DET|GB|HOU|IND|JAX|KC|LAC|LAR|LV|MIA|MIN|NE|NO|NYG|NYJ|PHI|PIT|SEA|SF|TB|TEN|WAS)$/.test(team)&&
    name&&name!==id&&owner?.mine===true&&owner.roster_id===season.roster_id&&owner.owner_id===season.user_id&&
    !owner.reserve&&!owner.taxi&&season.my_roster?.players?.includes(id);
}
function recentUsageKey(c,a,b,week){
  const season=seasonEvidenceContext(c.season).season;
  if(!Number.isInteger(season)||season<2000||season>2100||!Number.isInteger(week)||week<2||week>18||a===b)return;
  const players=[a,b].map(id=>c.players?.[id]);
  if(players.some(p=>p?.position==='DEF')){
    if(!seasonLiveAuthority(c.season)||!seasonRosterAuthority(c.seasonRows,c.season,c.season.roster_id)||
      !seasonCompareFutureWeeks(seasonEvidenceContext(c.season).week,c.season).includes(week)||
      !players.every((p,i)=>p?.position==='DEF'&&p.player_id===[a,b][i]&&p.team===p.player_id&&
        p.first_name&&p.last_name&&(p.full_name==null||p.full_name===p.first_name+' '+p.last_name)&&
        c.seasonRows.some(x=>x.p.id===p.team&&x.p.name===p.first_name+' '+p.last_name&&rosterDefense(x,c.season))))return;
    const teams=players.map(p=>({...p,full_name:p.first_name+' '+p.last_name}));
    return {season,players:teams,key:JSON.stringify([season,c.season.league_id,c.season.roster_id,c.season.user_id,week,...teams.map(p=>[p.team,p.full_name])])};
  }
  if(!players.every((p,i)=>p&&p.player_id===[a,b][i]&&/^\d+$/.test(p.player_id)&&p.team&&p.first_name&&p.last_name&&
    p.full_name===p.first_name+' '+p.last_name&&['QB','RB','WR','TE'].includes(p.position)&&
    (c.seasonRows.some(x=>String(x.p.id)===p.player_id&&x.p.pos===p.position&&x.p.team===p.team&&x.seasonStatus==='ACTIVE')||
      (i===1&&compareOutsidePool(c,week).some(x=>x.p.id===p.player_id)))))return;
  return {season,players,key:JSON.stringify([season,c.season.league_id,c.season.roster_id,week,...players.map(p=>[p.player_id,p.full_name,p.team,p.position])])};
}
async function recentUsageShow(root,c,a,b,week,load){
  const box=root.querySelector('[data-usage-result]'),btn=root.querySelector('[data-usage-load]');
  if(!box||!btn)return;
  const context=recentUsageKey(c,a,b,week);
  box.textContent='';
  btn.disabled=!context;
  if(!context){box.textContent=week===1?'Keine Vorwoche.':'Zwei Spieler mit eindeutigen Teamdaten wählen.';return;}
  const {season,players}=context;
  let teams=[];
  const rbMode=players.every(p=>p.position==='RB');
  const qbMode=players.every(p=>p.position==='QB');
  if(qbMode||rbMode||players.every(p=>p.position==='WR')){
    const display=seasonDisplayContext(c.season);
    if(display.live&&display.valid&&display.context.week===week){
      const games=defenseGames(display,players.map(p=>({p})),week,display.snapshot,true);
      if(games)teams=[...new Set(games.map(g=>g.opponent))];
    }
  }
  const key=context.key+teams.join(',');
  if(load&&!recentUsageCache?.pending&&(!recentUsageCache||recentUsageCache.key!==key||Date.now()>=recentUsageCache.until)){
    const entry=recentUsageCache={key,pending:true,until:Date.now()+300000};
    btn.disabled=true;
    box.textContent='Einsätze werden geladen …';
    const weeks=Array.from({length:Math.min(week-1,3)},(_,i)=>week-1-i);
    entry.results=await Promise.all(weeks.map(async w=>{
      const [schedule,stats]=await Promise.all([
        recentUsageSource('/api/usage-scoreboard?season='+season+'&week='+w),
        recentUsageSource('https://api.sleeper.app/stats/nfl/'+season+'/'+w+'?season_type=regular')
      ]);
      const history={teams,rbMode,qbMode,directory:c.players,lines:[]};
      return {w,lines:recentUsageWeek(season,w,players,schedule,stats,Date.now(),history),opponents:history.lines};
    }));
    entry.pending=false;
    const current=els.rosterList.querySelector('[data-season-direct-compare]');
    if(current&&lastDraftContext?.seasonRows)return recentUsageShow(current,lastDraftContext,current.querySelector('[data-compare-a]').value,current.querySelector('[data-compare-b]').value,Number(current.querySelector('[data-compare-week]').value),false);
    return;
  }
  const entry=recentUsageCache;
  btn.disabled=!!entry?.pending;
  if(entry?.pending){box.textContent='Einsätze werden geladen …';return;}
  if(entry?.key!==key||Date.now()>=entry.until)return;
  box.style.whiteSpace='pre-line';
  box.textContent='Sleeper/Sportradar · Spielstatus ESPN\n'+
    (players.some(p=>p.position==='QB')?'Pass = komplett/Versuche · ? = unbekannt\n':'')+
    (players[0].position==='DEF'?'D/ST \u00b7 \u2013 = unbekannt\n':players.some(p=>p.position!=='QB')?'Läufe/Ziele · offensive Snaps · RZ = Red Zone · – = unbekannt\n':'')+
    players.map((p,i)=>p.full_name+'\n'+entry.results.map(r=>'W'+r.w+' · '+r.lines[i]).join('\n')).join('\n');
  if(teams.length)box.textContent+=(qbMode?'\n\nGegner · zugelassene QB-Produktion\n':rbMode?'\n\nGegner · zugelassene RB-Produktion\nRB = Läufe/Fänge, ? = unbekannt\n':'\n\nGegner · zugelassene WR-Passfänge\nWR = Ziele, QB = Passversuche, ? = unbekannt\n')+
    teams.map((t,i)=>t+' gegen:\n'+entry.results.map(r=>'W'+r.w+' · '+(r.opponents[i]??'Quelle fehlt')).join('\n')).join('\n');
}

// Read-only comparison. Never add outside players to seasonRows or ownership.
function compareOutsidePool(c,week){
  const s=c?.season,ctx=seasonEvidenceContext(s),rosters=s?.rosters;
  if(!s||!seasonLiveAuthority(s)||!seasonRosterAuthority(c.seasonRows,s,s.roster_id)||
    s.league.league_id!==s.league_id||!Number.isInteger(ctx.season)||ctx.season!==Number(s.league.season)||
    !Number.isInteger(ctx.week)||!seasonCompareFutureWeeks(ctx.week,s).includes(week)||
    !Array.isArray(rosters)||rosters.length!==10||new Set(rosters.map(r=>r?.roster_id)).size!==10||
    !rosters.every(r=>r?.league_id===s.league_id&&r.owner_id&&Array.isArray(r.players)&&r.players.length&&
      [r.players,r.reserve??[],r.taxi??[],r.starters??[]].every(ids=>Array.isArray(ids)&&ids.every(id=>
        id==='0'||(typeof id==='string'&&id&&s.ownership[id]?.roster_id===r.roster_id)))))return [];
  return Object.entries(c.players).filter(([id,p])=>/^\d+$/.test(id)&&!Object.hasOwn(s.ownership,id)&&
    id===p?.player_id&&p.first_name&&p.last_name&&p.full_name===p.first_name+' '+p.last_name&&
    ['QB','RB','WR','TE','K'].includes(p.position)&&/^[A-Z]{2,3}$/.test(p.team||''))
    .map(([id,p])=>({seasonStatus:'OUTSIDE',p:{id,name:p.full_name,pos:p.position,team:p.team}}));
}
function compareOutsideSearch(event){
  const input=event.target;
  if(!input.matches?.('[data-outside-search]'))return;
  const root=input.closest('[data-season-direct-compare]'),select=root.querySelector('[data-compare-b]');
  const fold=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const query=fold(input.value),previous=select.value;
  select.querySelector('optgroup')?.remove();
  const week=Number(root.querySelector('[data-compare-week]').value);
  const kicker=lastDraftContext?.players?.[root.querySelector('[data-compare-a]').value]?.position==='K';
  const matches=query.length>=2?compareOutsidePool(lastDraftContext,week).filter(x=>(x.p.pos==='K')===kicker&&fold(x.p.name).includes(query)):[];
  const group=document.createElement('optgroup');
  group.label='Nicht im Ligakader';
  for(const {p} of matches.slice(0,10))group.append(new Option(p.name+' \u00b7 '+p.pos+' '+p.team+' (ohne Kader)',p.id));
  if(matches.length)select.prepend(group);
  select.value=previous;
  if(!select.value)select.value='';
  input.nextElementSibling.textContent=!query?'':query.length<2?'Mindestens zwei Buchstaben':matches.length>10?'Erste 10 Treffer. Suche eingrenzen.':matches.length?matches.length+' Treffer bei Spieler 2':'Kein best\u00e4tigter Treffer';
  if(select.value!==previous)select.dispatchEvent(new Event('change',{bubbles:true}));
}
function seasonDirectCompareHtml(rows,season){
  const week=seasonEvidenceContext(season).week,league=String(season?.league_id||'');
  if(!league||!Number.isInteger(week)||week<1||week>18)return '';
  const usable=rows.filter(x=>x.seasonStatus==='ACTIVE'&&['QB','RB','WR','TE'].includes(x.p.pos));
  const defenses=rows.filter(x=>rosterDefense(x,season));
  if(defenses.length>=2&&seasonLiveAuthority(season)&&seasonRosterAuthority(rows,season,season.roster_id))usable.push(...defenses);
  if(usable.length<2)return '';
  const plan=seasonPlanning(season),saved=seasonDirectCompareSelection?.identity===plan.identity?seasonDirectCompareSelection:{};
  const picks=[saved.a,saved.b].map(id=>String(id??''));
  const outside=picks[1]&&!usable.some(x=>String(x.p.id)===picks[1])&&typeof lastDraftContext!=='undefined'&&lastDraftContext?.season===season
    ?compareOutsidePool(lastDraftContext,plan.week).find(x=>x.p.id===picks[1]):null;
  const ownK=rows.filter(x=>x.seasonStatus==='ACTIVE'&&x.p.pos==='K');
  const opts=(i)=>'<option value="">Spieler wählen</option>'+(i?usable:usable.concat(ownK)).map(x=>'<option value="'+esc(String(x.p.id))+'"'+(String(x.p.id)===picks[i]?' selected':'')+'>'+esc(x.p.name+' · '+x.p.pos)+'</option>').join('');
  const weeks=seasonCompareFutureWeeks(week,season);
  const extra=outside?'<optgroup label="Nicht im Ligakader"><option selected value="'+outside.p.id+'">'+esc(outside.p.name+' (ohne Kader)')+'</option></optgroup>':'';
  const selectedWeek=plan.week;
  const model=seasonDirectCompare(seasonDisplayContext(season),usable.concat(ownK).find(x=>String(x.p.id)===picks[0]),outside||usable.find(x=>String(x.p.id)===picks[1]),selectedWeek);
  return '<details class="notice" data-season-direct-compare'+(saved.open?' open':'')+'><summary><b>Zwei Spieler vergleichen</b></summary><p data-plan-label>'+esc(seasonPlanLabel(plan))+'</p><label>Planungswoche für Vergleich, Waiver und Trade<select data-compare-week>'+weeks.map(n=>'<option'+(n===selectedWeek?' selected':'')+' value="'+n+'">Woche '+n+'</option>').join('')+'</select></label><small>Nach Wechsel „Entscheidungen berechnen“ wählen.</small><div class="two"><label>Spieler 1<select data-compare-a>'+opts(0)+'</select></label><label>Spieler 2<select data-compare-b>'+opts(1)+extra+'</select></label></div><label>Spieler 2 außerhalb der Ligakader suchen<input type="search" data-outside-search placeholder="Name, z. B. Rattler" autocomplete="off"><small role="status"></small></label><div role="status" data-compare-output>'+seasonDirectCompareResultHtml(model)+'</div><label>FantasyPros · laufende Woche<select data-profile-side><option value="a">Spieler 1</option><option value="b">Spieler 2</option></select></label><button type="button" class="secondary" data-profile-load>Einzelränge prüfen</button><div role="status" data-profile-result></div><button type="button" class="secondary" data-flex-ranks hidden>FLEX-Ränge vergleichen</button><div role="status" data-flex-rank-result></div><button type="button" class="secondary" data-usage-load>Einsätze der Vorwochen laden</button><div role="status" data-usage-result></div><button type="button" class="secondary" data-std-load hidden>QB-Positionsränge (STD) laden</button><div role="status" data-std-result></div></details>';
}
function seasonDirectCompareResultHtml(model){
  if(model.kicker)return '<p><b>'+esc(model.title)+'</b></p><div>'+esc(model.kicker)+' ist nicht im Ligakader. Erwerbbarkeit in Sleeper pr\u00fcfen.</div>'+
    '<div>Anbieterstandard, keine Ligawertung. Keine Start- oder Waiver-Empfehlung.</div>'+
    '<button type="button" class="secondary" data-kicker-load>Spielplan und Kicker-Prognosen pr\u00fcfen</button><div></div>';
  if(model.defense)return '<p><b>'+esc(model.title)+'</b></p><div>Anbieterstandard, keine Ligawertung oder Startempfehlung.</div>'+
    '<button type="button" class="secondary" data-defense-load>Spielplan und D/ST-Prognosen prüfen</button><div></div>';
  if(model.rawUntil)return '<p><b>'+esc(model.title)+'</b></p>'+model.reasons.map(x=>'<div>'+esc(x)+'</div>').join('')+
    '<button type="button" class="secondary" data-position-load>Sleeper-Prognosen vergleichen</button><div></div>';
  if(model.canFlex)return '<p><b>'+esc(model.title)+'</b></p>'+model.reasons.map(x=>'<div>'+esc(x)+'</div>').join('')+
    '<button type="button" class="secondary" data-flex-load>FLEX-Projektionen vergleichen</button><div></div>';
  const retry=model.retryAt?'<div>FantasyPros erneut ab '+new Date(model.retryAt).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',second:'2-digit'})+' Uhr.</div>':'';
  const provisional=model.canPreview?'<button type="button" class="secondary" data-compare-load data-compare-preview>Vorläufige Sleeper-Prognosen prüfen</button>':'';
  return '<p><b>'+esc(model.title)+'</b></p>'+model.reasons.map(x=>'<div>'+esc(x)+'</div>').join('')+(model.watch?'<div><b>Vor Kickoff:</b> '+esc(model.watch)+'</div>':'')+retry+provisional+(model.canLoad&&!model.canPreview?'<button type="button" class="secondary" data-compare-load>Projektionen für diese Woche prüfen</button>':'');
}
// One explicit profile read. No decision evidence or cross-player cache.
async function compareProfile(root,c,week){
  const button=root.querySelector('[data-profile-load]'),out=button.nextElementSibling;
  if(button.disabled)return;
  const selection=()=>root.querySelector(root.querySelector('[data-profile-side]').value==='b'?'[data-compare-b]':'[data-compare-a]').value;
  const id=selection(),p=c.players?.[id],season=c.season;
  const dst=p?.position==='DEF',special=dst||p?.position==='K',position=dst?'DST':p?.position;
  const name=dst?p.first_name+' '+p.last_name:p?.full_name;
  const unavailable='Einzelränge nicht verfügbar. Aktuelle Woche, Spieler und Spiel müssen bestätigt sein.';
  const context=()=>{
    const d=seasonDisplayContext(season),row=c.seasonRows.find(x=>x.p.id===id)||compareOutsidePool(c,week).find(x=>x.p.id===id);
    if(!id||!d.valid||!d.live||d.context.week!==week||season.current_nfl_week!==week||
      !['ACTIVE','OUTSIDE'].includes(row?.seasonStatus)||!p||p.player_id!==id||(!dst&&!/^\d+$/.test(id))||
      !['QB','RB','WR','TE','K','DEF'].includes(p.position)||row.p.pos!==p.position||row.p.team!==p.team||row.p.name!==name||
      (dst&&(!rosterDefense(row,season)||!seasonRosterAuthority(c.seasonRows,season,season.roster_id)||
        p.team!==id||(p.full_name!=null&&p.full_name!==name)))||
      (!dst&&p.full_name!==p.first_name+' '+p.last_name)||!(season.player_directory?.fetchedAt+21600000>d.now)||
      Object.values(c.players).filter(x=>x?.position===p.position&&x.team===p.team&&x.full_name===p.full_name).length!==1)return;
    const g=d.api.contextForTeam(d.snapshot,seasonDstTeam(p.team),d.now);
    if(g.status!=='VERIFIED'||g.flexScheduled!==true||g.locked!==false||g.gameState!=='PREGAME'||!(g.expiresAt>d.now))return;
    const kickoff=new Date(g.kickoffAt),year=d.context.season;
    if(!(kickoff.getTime()>d.now)||kickoff.getUTCFullYear()-(kickoff.getUTCMonth()<2?1:0)!==year)return;
    const et={timeZone:'America/New_York'};
    const time=kickoff.toLocaleString('en-US',{...et,weekday:'short'})+' '+
      kickoff.toLocaleString('en-US',{...et,hour:'numeric',minute:'2-digit',hour12:true}).toLowerCase().replace(/\s/g,'')+' ET';
    const bold='<b>'+seasonDstTeam(p.team)+'</b>',opp=seasonDstTeam(g.opponent);
    return {year,time,teams:g.home?opp+' @ '+bold:bold+' @ '+opp,until:Math.min(d.snapshot.expiresAt,g.expiresAt,+kickoff,season.player_directory.fetchedAt+21600000)};
  };
  const token=out.profileToken={},active=()=>root.isConnected&&lastDraftContext===c&&out.profileToken===token&&selection()===id;
  button.disabled=true;
  try{
    out.textContent=unavailable;
    const initial=context();
    if(!initial)return;
    out.textContent='FantasyPros wird geprüft …';
    const q=new URLSearchParams({name,position,...(dst?{team:id}:{}),season:initial.year,week});
    const res=await fetch('/api/profile-ranks?'+q,{cache:'no-store',credentials:'omit',redirect:'error'});
    if(!active())return;
    const data=res.ok?await res.json():null,check=context();
    if(!active())return;
    if(!data||!check||data.season!==String(check.year)||data.week!==String(week)||data.name!==name||data.position!==position||
      data.teams.replace(/\b[A-Z]{2,3}\b/g,seasonDstTeam)!==check.teams||data.time!==check.time||
      !Number.isSafeInteger(data.observedAt)||Math.abs(Date.now()-data.observedAt)>300000||!data.ranks.length){
      out.textContent=unavailable;return;
    }
    out.textContent='FantasyPros · '+name+' · W'+week+' · '+(special?'Positionsränge (STD), keine Ligawertung oder Projektion':position==='QB'?'QB positionsbezogen':'Half PPR')+
      ' · Belegte Einzelränge der PITTI-Auswahl: '+data.ranks.map(x=>x.expert+' '+position+' #'+x.rank).join(' · ')+
      ' · Quelle beobachtet am '+new Date(data.observedAt).toLocaleString('de-DE')+'. Keine Gewichtung.';
    setTimeout(()=>{if(active())out.textContent=unavailable},Math.max(0,Math.min(check.until-Date.now(),300000)));
  }catch{if(active())out.textContent=unavailable}
  finally{button.disabled=false}
}

async function compareFlexRanks(root,c,a,b,week){
  const btn=root.querySelector('[data-flex-ranks]'),out=btn.nextElementSibling;
  if(btn.disabled)return;
  const token=out.flexToken={},active=()=>root.isConnected&&c===lastDraftContext&&out.flexToken===token;
  const missing='FLEX-Ränge nicht verfügbar. Beide Spieler und ihre Spiele müssen für die laufende Woche bestätigt sein.';
  function context(){
    const d=seasonDisplayContext(c.season),s=c.season;
    const pair=[a,b].map((id,i)=>c.seasonRows.find(x=>x.p.id===id)||(i&&compareOutsidePool(c,week).find(x=>x.p.id===id)));
    if(!d.live||!d.valid||s.current_nfl_week!==week||week!==d.context.week||a===b||!seasonRosterAuthority(c.seasonRows,s,s.roster_id)||
      !pair.every(x=>x&&['RB','WR','TE'].includes(x.p.pos))||!publicPairIdentity(...pair,week,c)||
      !s.league.roster_positions.some(slot=>['FLEX','WRRB_FLEX'].includes(slot)&&pair.every(x=>seasonSlotEligible(slot,x.p.pos))))return;
    let until=Math.min(d.snapshot.expiresAt,s.player_directory.fetchedAt+21600000);
    if(!(until>d.now)||pair.some(({p})=>Object.values(c.players).filter(x=>x?.position===p.pos&&
      x.full_name===p.name&&seasonDstTeam(x.team)===seasonDstTeam(p.team)).length!==1))return;
    const players=pair.map(({p})=>{
      const team=seasonDstTeam(p.team),game=d.api.contextForTeam(d.snapshot,team,d.now);
      if(game.status!=='VERIFIED'||game.gameState!=='PREGAME'||game.flexScheduled!==true||game.locked!==false)return null;
      until=Math.min(until,game.expiresAt,Date.parse(game.kickoffAt));
      return {name:p.name,pos:p.pos,team,home:game.home,opponent:game.opponent,kickoff:game.kickoffAt};
    });
    if(players.every(Boolean)&&until>d.now)return {players,until,season:String(d.context.season)};
  }
  btn.disabled=true;
  try{
    out.textContent=missing;
    const start=context();
    if(!start)return;
    const {season,players}=start;
    const query=new URLSearchParams({season,week,a:players[0].name,b:players[1].name});
    out.textContent='FLEX-Ränge werden geprüft …';
    const res=await fetch('/api/flex-ranks?'+query,{cache:'no-store',credentials:'omit',redirect:'error'});
    const data=res.ok?await res.json():null,end=context();
    if(!active())return;
    if(!end||end.season!==season||JSON.stringify(end.players)!==JSON.stringify(players)||data?.season!==season||
      data.week!==String(week)||!Number.isSafeInteger(data.observedAt)||Math.abs(Date.now()-data.observedAt)>300000){
      out.textContent=missing;return;
    }
    const lines=data.sources.map(({expert,date,rows})=>{
      const ranks=players.map(p=>{
        const hits=rows.filter(x=>x.name===p.name),r=hits[0];
        const valid=hits.length===1&&r.pos===p.pos&&seasonDstTeam(r.team)===p.team&&r.home===p.home&&
          seasonDstTeam(r.opponent)===p.opponent&&Number.isSafeInteger(r.rank)&&r.rank>0;
        return p.name+' '+(valid?'#'+r.rank:'nicht verfügbar');
      });
      return '<p><b>'+esc(expert)+'</b>'+esc(date?' · '+date:'')+'<br>'+ranks.map(esc).join('<br>')+'</p>';
    });
    out.innerHTML='<b>FantasyPros · FLEX Half-PPR · W'+week+'</b>'+lines.join('')+'Keine Einsatzbestätigung, Gewichtung oder Startempfehlung.';
    setTimeout(()=>{if(active())out.textContent=missing},Math.max(0,Math.min(end.until-Date.now(),300000)));
  }catch{if(active())out.textContent=missing}
  finally{btn.disabled=false}
}

async function seasonDirectCompareHandle(event){
  if(event.target.matches?.('[data-outside-search]'))return;
  const root=event.target.closest?.('[data-season-direct-compare]'),c=lastDraftContext;
  if(!root||!c?.seasonRows)return;
  const a=root.querySelector('[data-compare-a]').value,b=root.querySelector('[data-compare-b]').value,week=Number(root.querySelector('[data-compare-week]').value);
  if(event.type==='click'&&event.target.matches?.('[data-flex-ranks]'))return compareFlexRanks(root,c,a,b,week);
  const rankButton=root.querySelector('[data-flex-ranks]');
  if(rankButton&&(event.type==='change'||event.type==='toggle')){
    rankButton.hidden=week!==seasonEvidenceContext(c.season).week||a===b||![a,b].every(id=>['RB','WR','TE'].includes(c.players?.[id]?.position));
    if(event.type==='change'&&!event.target.matches?.('[data-profile-side]')){
      rankButton.nextElementSibling.flexToken=null;
      rankButton.nextElementSibling.textContent='';
    }
  }
  if(event.type==='click'&&event.target.matches?.('[data-profile-load]'))return compareProfile(root,c,week);
  if(event.type==='change'){
    const result=root.querySelector('[data-profile-result]');
    if(result){result.profileToken=null;result.textContent=''}
    if(event.target.matches?.('[data-profile-side]'))return;
  }
  if(event.type==='change'||event.type==='toggle'){
    const std=root.querySelector('[data-std-load]');
    if(std){
      std.hidden=!(a&&b&&a!==b&&[a,b].every(id=>c.players?.[id]?.position==='QB'));
      if(event.type==='change')std.nextElementSibling.textContent='';
    }
  }
  const usageClick=event.type==='click'&&event.target.matches?.('[data-usage-load]');
  if(usageClick||event.type==='change'||event.type==='toggle')recentUsageShow(root,c,a,b,week,!!usageClick);
  if(usageClick)return;
  const changed=event.type==='change'&&event.target===root.querySelector('[data-compare-week]');
  const plan=seasonPlanning(c.season);
  seasonDirectCompareSelection={league:String(c.season.league_id),identity:plan.identity,a,b,week,open:root.open,
    manual:changed?(week===plan.recommended?null:week):plan.manual};
  if(changed){
    root.querySelector('[data-plan-label]').textContent=seasonPlanLabel(seasonPlanning(c.season));
    queueSeasonRerender(true,'planning-week');
  }
  const left=c.seasonRows.find(x=>String(x.p.id)===a),right=c.seasonRows.find(x=>String(x.p.id)===b)||(b&&compareOutsidePool(c,week).find(x=>x.p.id===b)),output=root.querySelector('[data-compare-output]');
  const draw=()=>{output.innerHTML=seasonDirectCompareResultHtml(seasonDirectCompare(seasonDisplayContext(c.season),left,right?.seasonStatus==='OUTSIDE'?compareOutsidePool(c,week).find(x=>x.p.id===b):right,week));};
  if(event.type==='change')draw();
  if(event.type==='click'&&event.target.matches?.('[data-defense-load],[data-kicker-load]'))return compareDefenses(event.target,c,[left,right],week);
  const flex=event.type==='click'&&event.target.matches?.('[data-flex-load],[data-position-load]')&&event.target;
  if(flex){
    const liveWeek=seasonEvidenceContext(c.season).week;
    const same=flex.matches('[data-position-load]');
    const eligible=()=>{
      if(!left||!right||lastDraftContext!==c||liveWeek!==seasonEvidenceContext(c.season).week)return false;
      const display=seasonDisplayContext(c.season);
      return same?seasonDirectCompare(display,left,right,week).rawUntil:futureFlexEligible(display,left,right,week,c);
    };
    const box=flex.nextElementSibling;
    box.textContent='Keine zwei passenden Wochenprognosen.';
    if(!eligible()||flex.disabled)return;
    flex.disabled=true;
    let records=[];
    try{records=await (week===liveWeek?currentFlexRead(c,week):seasonFutureRead(c,week));}catch{}finally{flex.disabled=false;}
    const deadline=flex.isConnected&&eligible();
    if(!deadline)return;
    const now=Date.now(),pair=[left,right],rows=futureFlexPoints(records,pair,seasonEvidenceContext(c.season).season,week,now);
    if(!rows)return;
    box.style.whiteSpace='pre-line';
    box.textContent='Sleeper/RotoWire W'+week+' \u00b7 Half-PPR, vorl\u00e4ufig\n'+
      rows.map((r,i)=>pair[i].p.name+' ('+r.position+'): '+r.value.toLocaleString('de-DE')+' Punkte').join('\n');
    const until=Math.min(c.season.generated_at+300000,...rows.map(r=>r.expiresAt),
      same?deadline:week===liveWeek?currentFlexUntil(seasonDisplayContext(c.season,now),pair):Infinity);
    setTimeout(()=>{if(box.isConnected)box.textContent='Datenstand abgelaufen.';},Math.max(0,until-now));
    return;
  }
  const button=event.type==='click'&&event.target.closest?.('[data-compare-load]');
  const preview=button?.hasAttribute?.('data-compare-preview');
  if(button){button.disabled=true;const label=button.textContent;button.textContent='Projektionen werden geprüft …';await seasonCompareFutureLoad(c,left,right,week,!!preview);if(button.isConnected&&root.querySelector('[data-compare-a]').value===a&&root.querySelector('[data-compare-b]').value===b&&Number(root.querySelector('[data-compare-week]').value)===week){button.textContent=label;draw();}}
}

function seasonRosterGameProvenance(game){
  if(!game)return null;const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>o?.[k]!==undefined).map(k=>[k,o[k]]));return{...pick(game,['status','eventId','team','opponent','home','kickoffAt','venue','roof','gameState','locked','sourceId','sourceUrl','verifiedAt','expiresAt']),weather:pick(game.weather,['status','reason','sourceId','sourceUrl','forecastAt','verifiedAt','expiresAt','temperature','windKmh','gustKmh','precipitationProbability']),vegas:pick(game.vegas,['status','reason','provider','sourceId','sourceUrl','verifiedAt','expiresAt','total','homeSpread','awaySpread','homeImpliedTotal','awayImpliedTotal'])};
}
const SEASON_ACTUAL_CACHE='pitti.season-actual-points.v1',SEASON_ACTUAL_MAX_AGE_MS=120000;
let seasonActualFlight=null,seasonActualTimer=null;
function seasonActualSnapshot(payload,season,now=Date.now()){
  const context=seasonEvidenceContext(season),leagueId=String(season?.league_id||''),rosterId=Number(season?.roster_id),list=Array.isArray(payload)?payload:[],own=list.filter(r=>Number(r.roster_id)===rosterId);
  if(!leagueId||!Number.isInteger(context.week)||context.week<1||context.week>18||list.length!==Number(season?.league?.total_rosters||10)||new Set(list.map(r=>r.roster_id)).size!==list.length||own.length!==1)return null;
  const row=own[0],ids=new Set((row.players||[]).map(String)),owned=new Set((season.my_roster?.players||[]).map(String)),scores={};
  if(!row.players_points||typeof row.players_points!=='object'||Array.isArray(row.players_points))return null;
  for(const [id,value]of Object.entries(row.players_points))if(ids.has(id)&&owned.has(id)&&typeof value==='number'&&Number.isFinite(value))scores[id]=value;
  return{schema:'pitti.season-actual-points.v1',season:context.season,week:context.week,leagueId,rosterId,scores,verifiedAt:now,expiresAt:now+SEASON_ACTUAL_MAX_AGE_MS,sourceId:'sleeper_league_matchups',sourceUrl:'https://api.sleeper.app/v1/league/'+encodeURIComponent(leagueId)+'/matchups/'+context.week};
}
function seasonActualPoints(snapshot,p,season,game,now=Date.now()){
  const c=seasonEvidenceContext(season),expected='https://api.sleeper.app/v1/league/'+encodeURIComponent(String(season?.league_id||''))+'/matchups/'+c.week;
  const valid=snapshot?.schema==='pitti.season-actual-points.v1'&&snapshot.sourceId==='sleeper_league_matchups'&&snapshot.sourceUrl===expected&&snapshot.leagueId===String(season?.league_id||'')&&snapshot.rosterId===Number(season?.roster_id)&&snapshot.season===c.season&&snapshot.week===c.week&&Number.isFinite(snapshot.verifiedAt)&&snapshot.verifiedAt<=now&&now-snapshot.verifiedAt<=SEASON_ACTUAL_MAX_AGE_MS&&snapshot.expiresAt>now&&snapshot.expiresAt-snapshot.verifiedAt<=SEASON_ACTUAL_MAX_AGE_MS&&seasonLiveAuthority(season,now)&&game?.locked===true&&['LIVE','FINAL'].includes(game.gameState)&&Object.hasOwn(snapshot.scores||{},String(p.id))&&typeof snapshot.scores[p.id]==='number'&&Number.isFinite(snapshot.scores[p.id]);
  return valid?{status:'VERIFIED',value:snapshot.scores[p.id],gameState:game.gameState,sourceUrl:snapshot.sourceUrl,verifiedAt:snapshot.verifiedAt}:{status:'UNAVAILABLE'};
}
function seasonActualScoreDiagnostic(season=lastDraftContext?.season){
  const snapshot=store.get(SEASON_ACTUAL_CACHE,null),c=seasonEvidenceContext(season),expected='https://api.sleeper.app/v1/league/'+encodeURIComponent(String(season?.league_id||''))+'/matchups/'+c.week,valid=snapshot?.schema==='pitti.season-actual-points.v1'&&snapshot.leagueId===String(season?.league_id||'')&&snapshot.rosterId===Number(season?.roster_id)&&snapshot.season===c.season&&snapshot.week===c.week&&snapshot.sourceUrl===expected&&snapshot.sourceId==='sleeper_league_matchups',owned=new Set((season?.my_roster?.players||[]).map(String));
  return{status:valid&&snapshot.verifiedAt<=Date.now()&&snapshot.expiresAt>Date.now()&&Date.now()-snapshot.verifiedAt<=SEASON_ACTUAL_MAX_AGE_MS?'AVAILABLE':valid?'STALE':'UNAVAILABLE',season:c.season,week:c.week,sourceId:'sleeper_league_matchups',sourceUrl:valid?expected:null,verifiedAt:valid&&Number.isFinite(snapshot.verifiedAt)?snapshot.verifiedAt:null,expiresAt:valid&&Number.isFinite(snapshot.expiresAt)?snapshot.expiresAt:null,scores:valid?Object.fromEntries(Object.entries(snapshot.scores||{}).filter(([id,value])=>owned.has(id)&&typeof value==='number'&&Number.isFinite(value))):{}};
}
function scheduleSeasonActualRefresh(){
  clearTimeout(seasonActualTimer);seasonActualTimer=setTimeout(()=>{const season=lastDraftContext?.season;if(season&&document.visibilityState!=='hidden')refreshSeasonActualScores(season);else if(season)scheduleSeasonActualRefresh();},60000);
}
async function refreshSeasonActualScores(season){
  const c=seasonEvidenceContext(season),key=[season?.league_id,season?.roster_id,c.season,c.week].join('|');
  if(!seasonLiveAuthority(season)||!Number.isInteger(c.week)||c.week<1||c.week>18||!season.league_id)return{ok:false};
  scheduleSeasonActualRefresh();
  if(!navigator.onLine){if(els.rosterList&&lastDraftContext?.season===season&&lastDraftContext.seasonRows)els.rosterList.innerHTML=seasonLineupHtml(lastDraftContext.seasonRows,season);renderSeasonDataCompactHeader();return{ok:false,reason:'OFFLINE'};}
  refreshSeasonGameContext(c).catch(()=>{});
  const previous=store.get(SEASON_ACTUAL_CACHE,null);if(previous?.leagueId===String(season.league_id)&&previous.week===c.week&&previous.rosterId===Number(season.roster_id)&&previous.season===c.season&&previous.verifiedAt<=Date.now()&&Date.now()-previous.verifiedAt<60000)return{ok:true,cached:true};
  if(seasonActualFlight?.key===key)return seasonActualFlight.promise;
  const flight={key,promise:null};flight.promise=(async()=>{try{const url='https://api.sleeper.app/v1/league/'+encodeURIComponent(season.league_id)+'/matchups/'+c.week,payload=await jf(url,'Aktuelle Spielerpunkte',7000),snapshot=seasonActualSnapshot(payload,season);
    if(!snapshot||lastDraftContext?.season!==season||seasonEvidenceContext(lastDraftContext.season).week!==c.week)return{ok:false,reason:'CONTEXT_OR_RESPONSE'};
    try{store.set(SEASON_ACTUAL_CACHE,snapshot);}catch{return{ok:false,reason:'STORAGE'};}
    // Presentation-only refresh: no trade/waiver work or changed decision revision.
    return{ok:true};
  }catch{return{ok:false,reason:'ACTUAL_POINTS_FETCH_FAILED'};}finally{if(lastDraftContext?.season===season){if(els.rosterList&&lastDraftContext.seasonRows)els.rosterList.innerHTML=seasonLineupHtml(lastDraftContext.seasonRows,season);renderSeasonDataCompactHeader();}}})();seasonActualFlight=flight;
  try{return await flight.promise;}finally{if(seasonActualFlight===flight)seasonActualFlight=null;}
}
function seasonDisplayContext(season,now=Date.now()){
  const context=seasonEvidenceContext(season),api=globalThis.PittiGameContextV1,snapshot=store.get(api?.CACHE_KEY||'pitti.game-context.v1.current',null),valid=api?.validateSnapshot?.(snapshot,context,now)?.ok===true;
  const games=valid?snapshot.games:[],current=games.filter(g=>g.vegas?.status==='VERIFIED'&&g.vegas.expiresAt>now&&Date.parse(g.kickoffAt)>now);
  const totals=current.flatMap(g=>[g.vegas.homeImpliedTotal,g.vegas.awayImpliedTotal]).filter(Number.isFinite).sort((a,b)=>a-b),gameTotals=current.map(g=>g.vegas.total).sort((a,b)=>a-b),scripts=current.flatMap(g=>[-g.vegas.homeSpread,-g.vegas.awaySpread]).sort((a,b)=>a-b);
  return{season,context,now,api,snapshot,valid,live:seasonLiveAuthority(season,now),records:seasonEvidenceCache(),wrMatchup:store.get(SEASON_WR_MATCHUP_CACHE,null),actual:store.get(SEASON_ACTUAL_CACHE,null),totals,gameTotals,scripts};
}
function seasonSignalGrade(score){return score>=.75?'POSITIVE':score<=.25?'NEGATIVE':'NEUTRAL';}
function seasonSignalLabel(grade){return grade==='POSITIVE'?'↑ gut':grade==='NEGATIVE'?'↓ schwierig':'= neutral';}
function seasonPercentile(values,value){return values.length?(values.filter(v=>v<value).length+.5*values.filter(v=>v===value).length)/values.length:.5;}
function seasonEnvironmentSignal(p,game,context){
  if(game?.locked||game?.vegas?.status!=='VERIFIED'||game.vegas.expiresAt<=context.now)return{status:'UNAVAILABLE'};
  const dst=['DST','DEF'].includes(p.pos),teamTotal=dst?(game.home?game.vegas.awayImpliedTotal:game.vegas.homeImpliedTotal):game.impliedTeamTotal,spread=game.spread,total=game.vegas.total;
  if(![teamTotal,spread,total].every(Number.isFinite))return{status:'UNAVAILABLE'};
  const teamPct=seasonPercentile(context.totals,teamTotal),totalPct=seasonPercentile(context.gameTotals,total),scriptPct=seasonPercentile(context.scripts,-spread),score=dst ? .85*(1-teamPct)+.15*scriptPct:p.pos==='RB' ? .8*teamPct+.2*scriptPct:p.pos==='K'?teamPct:.75*teamPct+.25*totalPct,grade=context.totals.length>=16?seasonSignalGrade(score):'NEUTRAL';
  return{status:context.totals.length>=16?'VERIFIED':'PARTIAL',grade,strength:context.totals.length>=16?score:null,shortLabel:grade==='POSITIVE'?'↑':grade==='NEGATIVE'?'↓':'=',detail:(dst?'Gegner ':game.team+' ')+teamTotal.toFixed(1)+' · '+(spread>0?'+':'')+spread+' · O/U '+total,provenance:game.vegas};
}
function seasonWeatherSignal(p,game){
  if(game?.locked||game?.roof==='DOME'||game?.roof!=='OUTDOOR'||game?.weather?.status!=='VERIFIED')return{status:'UNAVAILABLE'};
  const w=game.weather;if(![w.temperature,w.windKmh,w.precipitationProbability].every(Number.isFinite))return{status:'UNAVAILABLE'};
  const passing=['QB','WR','TE','K'].includes(p.pos),strong=w.windKmh>=40||(Number.isFinite(w.gustKmh)&&w.gustKmh>=60),moderate=w.windKmh>=25||(Number.isFinite(w.gustKmh)&&w.gustKmh>=40),extreme=w.temperature>=35||w.temperature<=-10,rain=w.precipitationProbability>=70;
  const grade=strong&&passing?'NEGATIVE':moderate||extreme||rain?'MIXED':'NEUTRAL',shortLabel=grade==='NEGATIVE'?'↓ Passing/Kicking riskant':grade==='MIXED'?'? beachten':'= kein Einfluss';
  return{status:'VERIFIED',grade,shortLabel,detail:Math.round(w.temperature)+'° · '+(rain?'Regenrisiko '+w.precipitationProbability+'%':w.precipitationProbability<30?'trocken':'Regenrisiko '+w.precipitationProbability+'%')+' · '+Math.round(w.windKmh)+' km/h',provenance:w};
}
function seasonMatchupSignal(p,game,context,evidence=null){
  if(!game||game.locked)return{status:'UNAVAILABLE'};
  const snapshot=context.valid&&context.live&&seasonWrMatchupValid(context.wrMatchup,context.context,context.now)?context.wrMatchup:null,record=snapshot?.records.find(r=>r.team===game.team&&r.opponent===game.opponent);
  if(!evidence&&p.pos==='WR'&&record){const grade=record.stars>=4?'POSITIVE':record.stars<=2?'NEGATIVE':'NEUTRAL';return{status:'VERIFIED',scope:'TEAM_POSITION',grade,shortLabel:seasonSignalLabel(grade),detail:game.opponent+' gegen WR · '+record.stars+'/5',defenders:[],provenance:{sourceId:snapshot.sourceId,sourceUrl:snapshot.sourceUrl,verifiedAt:snapshot.verifiedAt,expiresAt:snapshot.expiresAt,season:snapshot.season,week:snapshot.week,scope:'TEAM_POSITION',stars:record.stars}};}
  const e=evidence,valid=e?.schema==='pitti.matchup-presentation.v1'&&e.season===context.context.season&&e.week===context.context.week&&String(e.playerId)===String(p.id)&&e.team===game.team&&e.opponent===game.opponent&&e.status==='VERIFIED'&&e.sourceId==='fantasypros_wr_cb_article'&&/^https:\/\/www\.fantasypros\.com\/\d{4}\/\d{2}\//.test(e.sourceUrl||'')&&e.sourceUrl.includes('/'+context.context.season+'/')&&e.sourceUrl.includes('week-'+context.context.week+'-')&&Number.isFinite(e.verifiedAt)&&e.verifiedAt<=context.now&&context.now-e.verifiedAt<=6*3600000&&e.expiresAt>context.now&&e.expiresAt-e.verifiedAt<=6*3600000&&['POSITIVE','NEUTRAL','NEGATIVE'].includes(e.grade);
  // No runtime feed is currently qualified. This typed boundary supports a future validated feed.
  if(!valid)return{status:'UNAVAILABLE',reason:'NO_VERIFIED_POSITIONAL_MATCHUP'};
  return{status:'VERIFIED',grade:e.grade,strength:e.strength,shortLabel:seasonSignalLabel(e.grade),detail:[['Slot','Outside'].includes(e.alignment)?e.alignment:null,Array.isArray(e.defenders)?e.defenders.filter(x=>typeof x==='string'&&x.length<80).join(' / '):null,e.detail].filter(Boolean).join(' · '),defenders:e.defenders||[],alignment:e.alignment,provenance:e};
}
const SEASON_WR_MATCHUP_CACHE='pitti.team-wr-matchup.v1';
let seasonWrMatchupFlight=null,seasonWrMatchupRetryAt=0;
function seasonWrMatchupValid(s,c,now=Date.now()){
  return s?.schema==='pitti.team-wr-matchup.v1'&&s.status==='VERIFIED'&&s.scope==='TEAM_POSITION'&&s.season===c.season&&s.week===c.week&&s.sourceWeekMarker===c.week&&s.sourceId==='fantasypros_wr_matchup_calendar'&&s.sourceUrl==='https://www.fantasypros.com/nfl/matchups/wr.php'&&Number.isFinite(s.verifiedAt)&&Number.isFinite(s.expiresAt)&&s.verifiedAt<=now&&now-s.verifiedAt<=6*3600000&&s.expiresAt>now&&s.expiresAt-s.verifiedAt<=6*3600000&&Array.isArray(s.records)&&s.records.length>=26&&s.records.length<=32&&s.records.every(r=>r&&typeof r==='object'&&r.scope==='TEAM_POSITION'&&r.position==='WR'&&/^[A-Z]{2,3}$/.test(r.team)&&/^[A-Z]{2,3}$/.test(r.opponent)&&r.team!==r.opponent&&Number.isInteger(r.stars)&&r.stars>=1&&r.stars<=5)&&new Set(s.records.map(r=>r.team)).size===s.records.length;
}
async function refreshSeasonWrMatchup(season){
  const context=seasonEvidenceContext(season),now=Date.now();if(!navigator.onLine||!seasonLiveAuthority(season)||seasonWrMatchupValid(store.get(SEASON_WR_MATCHUP_CACHE,null),context,now)||now<seasonWrMatchupRetryAt)return;
  if(seasonWrMatchupFlight)return seasonWrMatchupFlight;
  const flight=(async()=>{try{const snapshot=await jf('/api/wr-matchup-context?season='+context.season+'&week='+context.week,'WR-Team-Matchup',9000);if(lastDraftContext?.season!==season)return;if(!seasonWrMatchupValid(snapshot,seasonEvidenceContext(season)))throw Error('UNVERIFIED_WR_CALENDAR');store.set(SEASON_WR_MATCHUP_CACHE,snapshot);if(els.rosterList&&lastDraftContext.seasonRows)els.rosterList.innerHTML=seasonLineupHtml(lastDraftContext.seasonRows,season);}catch{seasonWrMatchupRetryAt=Date.now()+15*60000;}})();seasonWrMatchupFlight=flight;try{await flight;}finally{if(seasonWrMatchupFlight===flight)seasonWrMatchupFlight=null;}
}
function seasonRoleSignal(p,context){
  return context.live&&/questionable/i.test(p.injury||'')?{status:'PARTIAL',grade:'MIXED',shortLabel:'? Questionable',detail:'Kickoff prüfen',provenance:{sourceId:'sleeper_live_player_status',verifiedAt:context.season.player_directory?.fetchedAt}}:{status:'UNAVAILABLE'};
}
function seasonRosterDisplayModel(row,context){
  const p=row.p,metric=m=>seasonEvidenceValue(context.records,p.id,m,context.context,context.now),points=metric('projected_points'),selected=metric('weekly_rank'),broad=metric('broad_weekly_ecr_rank'),rank=selected.status==='VERIFIED'?selected:broad,game=context.valid?context.api.contextForTeam(context.snapshot,seasonDstTeam(p.team),context.now):null,actual=seasonActualPoints(context.actual,p,context.season,game,context.now),injury=String(p.injury||''),badges=[];
  if(row.seasonStatus==='RESERVE')badges.push({label:'Reserve/IR',kind:'risk'});
  if(/\b(IR|PUP)\b/i.test(injury))badges.push({label:/PUP/i.test(injury)?'IR/PUP':'IR',kind:'risk'});
  else if(context.live&&/^(out|suspended)$/i.test(injury))badges.push({label:'OUT',kind:'risk'});else if(context.live&&/questionable/i.test(injury))badges.push({label:'Q',kind:'mixed'});
  if(game?.status==='BYE')badges.push({label:'BYE',kind:'game'});
  if(game?.locked)badges.push({label:['LIVE','FINAL'].includes(game.gameState)?game.gameState:'LOCKED',kind:'game'});
  if(game?.roof==='DOME')badges.push({label:'DOME',kind:'dome'});
  const projection=points.status==='VERIFIED'?points.value:null,reserveProjection=row.seasonStatus==='RESERVE'||/\b(IR|PUP)\b/i.test(injury),score=actual.status==='VERIFIED'?(projection!==null?projection.toFixed(1)+' → ':'')+actual.value.toFixed(1):reserveProjection?(projection!==null?projection.toFixed(1):'—'):game?.locked?(projection!==null?projection.toFixed(1):'—'):context.live&&game&&!badges.some(b=>b.kind==='risk')&&projection!==null?projection.toFixed(1):'—';
  const decision=typeof seasonDecisionCached==='function'?seasonDecisionCached(p.id,context.season):null,weighted=decision?.weightedExpertPanel;
  const rankSource=weighted?.status==='VERIFIED'?'Panel gewichtet':selected.status==='VERIFIED'?'Expertenauswahl':broad.status==='VERIFIED'?'Breiter Konsens':null;
  const rankEvidence=weighted?.status==='VERIFIED'?{status:weighted.status,sourceId:weighted.provenance}:rank;
  const rankText=weighted?.status==='VERIFIED'?p.pos+weighted.rank:rank.status==='VERIFIED'?(['DEF','DST'].includes(p.pos)?'DST':p.pos)+rank.value:null;
  const matchup=seasonMatchupSignal(p,game,context),environment=seasonEnvironmentSignal(p,game,context),weather=seasonWeatherSignal(p,game),role=seasonRoleSignal(p,context),signals=[];
  if(context.live&&game?.status==='VERIFIED'&&!game.locked&&!badges.some(b=>b.kind==='risk')&&row.seasonStatus!=='TAXI'){if(matchup.status==='VERIFIED')signals.push({label:'MATCHUP',...matchup});if(environment.status!=='UNAVAILABLE')signals.push({label:'UMFELD',...environment});if(weather.status==='VERIFIED'&&weather.grade!=='NEUTRAL')signals.push({label:'WETTER',...weather});if(role.status!=='UNAVAILABLE'&&signals.length<3)signals.push({label:'STATUS',...role});}
  if(context.live&&!game?.locked&&!badges.some(b=>b.kind==='risk')&&decision?.trajectory?.status==='VERIFIED'&&decision.trajectory.confidence>=.75&&['UP','DOWN'].includes(decision.trajectory.grade))signals.unshift({label:'ROLLE',status:'VERIFIED',grade:decision.trajectory.grade==='UP'?'POSITIVE':'NEGATIVE',shortLabel:decision.trajectory.grade==='UP'?'↑':'↓',detail:decision.trajectory.signals[0],provenance:decision.trajectory});if(signals.length>3&&signals.some(s=>s.label==='WETTER')){const i=signals.findIndex(s=>s.label==='UMFELD');if(i>=0)signals.splice(i,1);}
  let delta=null;if(actual.status==='VERIFIED'&&actual.gameState==='FINAL'&&projection!==null){const value=actual.value-projection,tolerance=Math.max(2,Math.abs(projection)*.2);delta={value,grade:value>tolerance?'POSITIVE':value< -tolerance?'NEGATIVE':'NEUTRAL',tolerance};}
  const uncertainStatus=/^(questionable|doubtful|probable)$/i.test(injury);
  const availabilityNote=uncertainStatus&&(projection!==null||rankText)&&typeof seasonAvailabilityNote==='function'?seasonAvailabilityNote(row,context,game):'';
  let kickoffLabel='Anstoß unbekannt';
  if(context.live&&context.valid&&game?.expiresAt>context.now&&game.team===seasonDstTeam(p.team)){
    const time=Date.parse(game.kickoffAt),past=time<=context.now;
    if(game.status==='BYE')kickoffLabel='Spielfrei';
    else if(game.status==='VERIFIED'&&Number.isFinite(time)&&
      (past||game.gameState==='PREGAME'&&game.flexScheduled===true)){
      const when=new Date(time).toLocaleString('de-DE',{timeZone:'Europe/Berlin',weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
      const state=!past?'geplant':game.gameState==='FINAL'?'beendet':game.gameState==='LIVE'?'läuft':'Anstoßzeit erreicht';
      kickoffLabel='W'+context.context.week+' · '+when+' (Berlin) · '+state;
    }
  }
  return{kickoffLabel,availabilityNote,uncertainStatus,id:String(p.id),name:p.name,position:p.pos,team:p.team,opponent:game?.opponent||null,home:game?.home,score,projection,rank:rankText,rankSource,badges,signals:signals.slice(0,3),delta,locked:game?.locked===true,actual,provenance:{projection:points,rank:rankEvidence,game,matchup,role},missingProspective:!game?.locked&&score==='—'&&!badges.some(b=>b.kind==='risk')};
}
// Weekly acquisition can finish after the roster shell. Update only its missing-data note.
function seasonRawRosterNote(row,records,context,now){
  const p=row.p;
  if(row.seasonStatus!=='ACTIVE'||!['QB','RB','WR','TE'].includes(p.pos)||context.scoring!=='HALF_PPR')return null;
  const candidates=records.filter(r=>r?.metric==='projected_points'&&r.playerId===p.id);
  if(candidates.length!==1)return null;
  const r=seasonEvidenceValue(candidates,p.id,'projected_points',context,now);
  if(r.status!=='VERIFIED'||r.sourceId!=='sleeper_rotowire'||r.sleeperId!==p.id||
    r.position!==p.pos||!p.team||seasonDstTeam(r.team)!==seasonDstTeam(p.team)||
    r.unit!=='HALF_PPR_POINTS'||r.mappingMethod!=='EXACT_SLEEPER_ID_POSITION_TEAM'||
    r.sourceUrl!=='https://api.sleeper.app/projections/nfl/'+context.season+'/'+context.week+'?season_type=regular'||
    r.provenance?.field!=='stats.pts_half_ppr'||!PittiWeeklyEvidenceV2.weeklyRecordChronology(r,context,now))return null;
  return r;
}
function syncRosterRawNotes(display){
  const notes=els.rosterList?.querySelectorAll?.('[data-raw-roster]');
  if(!notes?.length)return;
  const c=lastDraftContext,season=c?.season,now=display?.now??Date.now(),context=seasonEvidenceContext(season);
  const api=globalThis.PittiWeeklyEvidenceV2,weekly=store.get(api?.CACHE_KEY,null);
  const ready=api?.validateSnapshot?.(weekly,context,now)?.ok===true&&seasonLiveAuthority(season,now)&&
    season.current_nfl_week===context.week&&seasonRosterAuthority(c.seasonRows,season,season.my_roster?.roster_id);
  if(ready&&!display)display=seasonDisplayContext(season,now);
  for(const note of notes){
    clearTimeout(note.rawExpiry);
    note.textContent='Punkte / aktueller Spielkontext fehlen';
    if(!ready||!display?.valid)continue;
    const row=c.seasonRows.find(x=>x.p.id===note.dataset.rawRoster);
    if(!row||note.closest('article')?.getAttribute('aria-label')!==row.p.name)continue;
    const r=seasonRawRosterNote(row,weekly.records,context,now);
    if(!r)continue;
    const until=Math.min(currentFlexUntil(display,[row]),r.expiresAt,season.generated_at+300000,
      weekly.lastSuccessAt+PittiWeeklyEvidenceV2.MAX_AGE_MS);
    if(!(until>now))continue;
    note.textContent='W'+context.week+' · '+r.value.toLocaleString('de-DE',{maximumFractionDigits:2})+
      ' Half-PPR-Punkte · Sleeper/RotoWire (vorläufig) · Entscheidung offen';
    note.rawExpiry=setTimeout(()=>{note.textContent='Punkte / aktueller Spielkontext fehlen';},until-now);
  }
}
function seasonRosterCardHtml(model,chip,chipClass){
  const points=model.provenance?.projection;
  let projectionNote='';
  if(points?.status==='VERIFIED'&&points.metric==='projected_points'&&Number.isInteger(points.week)&&points.week>=1&&points.week<=18&&
     model.projection===points.value&&Number.isFinite(model.projection)&&model.score!=='-'){
    const weekly=points.provenance?.providerScope==='WEEKLY'&&globalThis.PittiWeeklyEvidenceV2?.weeklyRecordChronology?.(points,points,Date.now());
    const source=weekly&&points.sourceId==='sleeper_rotowire'?'Sleeper/Rotowire (vorl\u00e4ufig)':
      weekly&&points.sourceId==='fantasypros'&&points.provenance.provider==='FantasyPros'&&points.provenance.field==='stats.points_half'?'FantasyPros':'Quelle offen';
    projectionNote='<div class="roster-card-meta roster-projection-source">Projektion W'+points.week+' \u00b7 '+source+'</div>';
  }
  const signal=s=>'<div class="roster-signal"><span class="roster-row-label">'+esc(s.label)+'</span><span><strong class="signal-'+esc(s.grade.toLowerCase())+'" aria-label="'+esc(seasonSignalLabel(s.grade))+'">'+esc(s.shortLabel)+'</strong> '+esc(s.detail)+'</span></div>';
  const badges=model.badges.map(b=>'<span class="roster-badge badge-'+b.kind+'">'+esc(b.label)+'</span>').join(''),opponent=model.opponent?model.team+(model.home?' vs ':' @ ')+model.opponent:model.team;
  const delta=model.delta?'<div class="roster-final-delta signal-'+model.delta.grade.toLowerCase()+'">'+(model.delta.value>=0?'+':'')+model.delta.value.toFixed(1)+' ggü. Prognose</div>':'';
  return'<article class="lineup-row roster-decision-card" aria-label="'+esc(model.name)+'"><span class="pos-chip '+esc(chipClass)+'">'+esc(chip)+'</span><div class="roster-card-content"><div class="roster-card-heading"><b class="roster-player-name">'+esc(model.name)+'</b><b class="roster-points" aria-label="'+(model.locked?'Pre-Game / aktuelle Punkte':'Erwartete Punkte')+'">'+esc(model.score)+'</b></div><div class="roster-card-meta"><span>'+esc(opponent)+'</span>'+(model.rank?'<b>'+esc(model.rankSource+' · '+model.rank)+'</b>':'')+badges+(model.locked&&model.actual.status!=='VERIFIED'?'<span class="roster-pre-game">Pre-Game</span>':'')+'</div><div class="roster-card-meta roster-kickoff" data-kickoff-player="'+esc(model.id)+'">'+esc(model.kickoffLabel)+'</div>'+projectionNote+(model.uncertainStatus?'<div data-availability-player="'+esc(model.id)+'" class="roster-evidence-warning"'+(model.availabilityNote?'':' hidden')+'>'+esc(model.availabilityNote)+'</div>':'')+'</div>'+delta+model.signals.map(signal).join('')+(model.missingProspective?'<div class="roster-evidence-warning" data-raw-roster="'+esc(model.id)+'">Punkte / aktueller Spielkontext fehlen</div>':'')+'</article>';
}
function seasonRosterDecisionHealth(season,snapshot,now=Date.now()){
  const reasons=[],rows=lastDraftContext?.seasonRows||[],api=globalThis.PittiGameContextV1,actual=store.get(SEASON_ACTUAL_CACHE,null);
  if(!seasonLiveAuthority(season,now))reasons.push({code:'LIVE_ROSTER_UNAVAILABLE_OR_STALE'});
  if(!rows.length)reasons.push({code:'ROSTER_ROWS_MISSING'});
  for(const row of rows){
    if(['RESERVE','IR','TAXI'].includes(row.seasonStatus)||/^(out|ir|pup|suspended)$/i.test(row.p.injury||''))continue;
    const game=api?.contextForTeam?.(snapshot,seasonDstTeam(row.p.team),now),player=row.p.name;
    if(game?.status==='BYE'&&api?.validateSnapshot?.(snapshot,seasonEvidenceContext(season),now)?.ok===true)continue;
    if(game?.status!=='VERIFIED'||typeof game.locked!=='boolean'||!Number.isFinite(Date.parse(game.kickoffAt||''))){reasons.push({player,code:'CURRENT_GAME_CONTEXT_UNRESOLVED'});continue;}
    if(game.locked){if(['LIVE','FINAL'].includes(game.gameState)&&seasonActualPoints(actual,row.p,season,game,now).status!=='VERIFIED')reasons.push({player,code:game.gameState+'_ACTUAL_UNAVAILABLE_OR_STALE'});else if(!['LIVE','FINAL'].includes(game.gameState))reasons.push({player,code:'LOCKED_GAME_STATE_UNRESOLVED'});continue;}
    const projection=seasonWeeklyMetric(row.p,'projected_points',season);
    if(projection.status!=='VERIFIED'||!Number.isFinite(projection.value))reasons.push({player,code:'CURRENT_PROJECTION_UNAVAILABLE_OR_STALE'});
  }
  return{healthy:reasons.length===0,reasons};
}
function seasonRosterContextHealthy(season,snapshot,now=Date.now()){return seasonRosterDecisionHealth(season,snapshot,now).healthy;}
function seasonExpertPanelHealth(season){
  const context=seasonEvidenceContext(season),panels=seasonDecisionReadLearning().panels||{},now=Date.now(),ready=['QB','RB','WR','TE'].filter(position=>{const p=panels[position];return p?.season===context.season&&p.week===context.week&&p.coverage>=.75&&(p.experts||[]).filter(e=>e.freshnessState==='VERIFIED_CURRENT_INDIVIDUAL'&&e.effectiveWeight>0&&Number.isFinite(e.sourceUpdatedAt)&&e.sourceUpdatedAt<=now&&now-e.sourceUpdatedAt<=72*3600000).length>=4;}).length;
  return{status:ready===4?'HEALTHY':ready?'PARTIAL':'OPEN',label:ready===4?'Daten aktuell':ready?'PITTI-Panel teilweise':'PITTI-Panel offen'};
}
function renderSeasonDataCompactHeader(){
  const card=$('seasonDataCard'),strip=$('seasonDataCompact');if(!card||!strip)return;
  const season=lastDraftContext?.season,c=seasonEvidenceContext(season),api=globalThis.PittiWeeklyEvidenceV2,w=store.get(api?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null),gapi=globalThis.PittiGameContextV1,g=store.get(gapi?.CACHE_KEY||'pitti.game-context.v1.current',null),health=seasonRosterDecisionHealth(season,g,Date.now());
  if(api?.validateSnapshot?.(w,c)?.ok!==true)health.reasons.push({code:'WEEKLY_SNAPSHOT_INVALID_OR_STALE'});
  if(gapi?.validateSnapshot?.(g,c)?.ok!==true)health.reasons.push({code:'GAME_SNAPSHOT_INVALID_OR_STALE'});
  const loadingRoster=els.seasonRefreshLiveBtn?.disabled===true,loadingWeekly=els.seasonRefreshEvidenceBtn?.disabled===true;
  const pending=loadingRoster||loadingWeekly,rosterMissing=health.reasons.some(r=>r.code==='LIVE_ROSTER_UNAVAILABLE_OR_STALE');
  const live=els.seasonLiveStateStatus;
  if(season&&rosterMissing&&!loadingRoster){
    const age=Date.now()-season.generated_at;
    if(els.seasonLiveStateAge)els.seasonLiveStateAge.textContent=Number.isFinite(age)&&age>=0?Math.floor(age/60000)+' Min.':'unbekannt';
    if(live){
      const failed=live.textContent.includes('fehlgeschlagen');
      live.className='notice warn';
      live.textContent=(failed?'Aktualisierung fehlgeschlagen. ':'')+(age>300000?'Gespeicherter Kader ist älter als fünf Minuten.':'Kader derzeit nicht bestätigt.')+' Bitte „Kader aktualisieren“ wählen.';
    }
  }
  const healthy=!pending&&health.reasons.length===0,details=$('seasonHealthDetails');if(details)details.textContent=JSON.stringify(health.reasons,null,2);
  const contextStatus=$('seasonContextStatus');if(contextStatus){contextStatus.hidden=healthy||!season;contextStatus.textContent=healthy?'':pending?(loadingRoster&&loadingWeekly?'Kader und Wochenprojektionen werden geprüft.':loadingRoster?'Kader wird aktualisiert.':'Wochenprojektionen werden geprüft.'):rosterMissing?'Kader für Entscheidungen nicht aktuell bestätigt. Bitte „Kader aktualisieren“ wählen.':'Entscheidungsdaten teilweise offen · '+health.reasons.map(r=>r.code+(r.player?' ('+r.player+')':'')).join(' · ')+' · Details unter Erweitert.';}if(els.rosterStatus)els.rosterStatus.hidden=healthy;
  card.classList.toggle('is-healthy',healthy);strip.hidden=!healthy;strip.textContent=healthy?'✓ Kader '+(els.seasonLiveStateAge?.textContent||'')+' · ✓ Weekly '+(els.seasonRankingAge?.textContent||'')+' · '+seasonExpertPanelHealth(season).label:'';
}

const SEASON_SPECIAL_TEAMS_MODEL={
  version:'st-v2.1',updated:'2026-09-01',
  acquisitionPolicy:{dstEarlyAdd:'compare replacement edge vs weakest roster option value and market-loss risk',kEarlyAdd:'allow durable top-tier candidate only when projected edge plus market-loss risk clears weakest roster option value',rbPreWeek1OptionValue:'elevated',defaultTiming:'wait unless K/DST scarcity or durable edge clears roster-option threshold'},
  dst:{panelCandidates:['Ted Chmyz — Fantasy Football Blueprint','Nathan Jahnke — PFF','Marc Shannep — Fantasy Knockout','Sean Koerner — Action Network'],specialist:'Joey Pollizze — RotoBaller',qualityFloor:true,horizonWeeks:4},
  k:{panelCandidates:['Jared Smola / Draft Sharks','Joe Bond — Fantasy Six Pack','Nathan Jahnke — PFF','Sean Koerner — Action Network'],qualityFloor:false,horizonWeeks:1,earlyAddWatch:{name:'Harrison Mevis',week1Projection:8.4,week1ProjectionRank:2,draftSharksWeek1Rank:9,rotoballerWeek1Rank:10,policy:'WATCH_NOT_AUTO_ADD',dropCandidatePolicy:{primary:['Tank Bigsby','Tyjae Spears','Kenneth Gainwell'],protected:['Jadarian Price','Christian Watson','Josh Downs'],orderBasis:'standalone role + contingent ceiling; acquisition recency ignored'},rationale:'Strong Rams scoring environment and potential season-hold value; add only if live ownership/market-loss risk and weakest-roster-slot opportunity cost justify it.'}},
  provenance:'FantasyPros weekly positional accuracy 2023-2025 + current weekly source availability; candidates remain gated until current-week machine-readable rankings are verified.'
};
function seasonAvailableSpecialTeams(season,players,pos){
  if(!season?.ok)return[];
  const owned=new Set(Object.keys(season.ownership||{}).map(String));
  for(const roster of season.rosters||[])for(const pid of [...(roster?.players||[]),...(roster?.reserve||[]),...(roster?.taxi||[])])owned.add(String(pid));
  const wanted=pos==='DST'?new Set(['DEF','DST']):new Set(['K']);
  return Object.entries(players||{}).filter(([pid,p])=>!owned.has(String(pid))&&wanted.has(String(p.position||'').toUpperCase())&&p.active!==false).map(([pid])=>sleeperPlayerRow(pid,players));
}
function seasonAvailablePlayers(season,players){
  if(!season?.ok)return null;
  // Never trust a derived ownership object as the sole FA authority. Build ownership
  // directly from every live Sleeper roster as well; a player is FA only if absent from
  // BOTH sources. This prevents rostered stars (e.g. Bowers) from leaking into FA audit.
  const owned=new Set(Object.keys(season.ownership||{}).map(String));
  for(const roster of season.rosters||[]){
    for(const pid of roster?.players||[])owned.add(String(pid));
    for(const pid of roster?.reserve||[])owned.add(String(pid));
    for(const pid of roster?.taxi||[])owned.add(String(pid));
  }
  // Ownership discovery must be independent from expert-panel hydration. Return the
  // complete live unowned skill-position pool; ranking/filtering happens downstream.
  // This prevents a clean startup with cold rank caches from collapsing a valid FA pool to zero.
  return Object.entries(players||{}).filter(([pid,p])=>!owned.has(String(pid))&&['QB','RB','WR','TE'].includes(String(p.position||'').toUpperCase())&&p.active!==false&&p.full_name).map(([pid])=>sleeperPlayerRow(pid,players)).sort((a,b)=>(a.searchRank||9999)-(b.searchRank||9999));
}

function activeDraftSurface(){return localStorage.getItem('v118_draftSurface')==='live'?'live':'mock'}
function resolveActiveDraftId(){return activeDraftSurface()==='live'?LIVE_DRAFT_ID_2026:draftId(els.draftInput.value)}
function validateCanonicalLiveDraft({id,season,teams,rounds,slot}){const errors=[];if(String(id)!==LIVE_DRAFT_ID_2026)errors.push('Draft-ID');if(String(season)!=='2026')errors.push('Saison');if(Number(teams)!==10)errors.push('Teams');if(Number(rounds)!==15)errors.push('Runden');if(Number(slot)!==9)errors.push('Slot');return{ok:!errors.length,errors}}
function normalCandidateAdmissible(row){
  // Presentation normal-cut is deliberately broader than the Player-Quality Safety gate.
  // The Safety gate constrains who may become the top recommendation; it must not make
  // otherwise useful Top-10 context look like "fallback" this early in a 10-team draft.
  const v=row?.valueSafety;
  if(!row?.r||!Number.isFinite(row.r.rank)||!v)return false;
  const best=Number(v.bestPanelRank);
  if(!Number.isFinite(best))return false;
  const current=Number(lastDraftContext?.current||1);
  const displayGap=current<=70?18:current<=110?22:26;
  return row.r.rank<=best+displayGap;
}
function applyTurnPortfolioOrdering(rows,current,next){
  if(!Array.isArray(rows)||rows.length<2||!Number.isFinite(current)||!Number.isFinite(next))return rows;
  // Portfolio ordering is presentation-only: it never mutates Coach scores or Return-v2.
  // At a 3-pick turn we can use a broad defer window. On a long turn, only a very high-
  // Return WAIT leader may be deferred, and only for a close-quality, genuinely urgent
  // alternative. This closes the "WAIT still shown #1" failure without position forcing.
  const turnGap=next-current,shortTurn=turnGap<=3;
  const leader=rows[0],leaderRet=Number(leader?.ret);
  const leaderRetMin=shortTurn?.85:.90;
  if(leader?.action!=='WAIT'||!Number.isFinite(leaderRet)||leaderRet<leaderRetMin)return rows;
  const leaderPanel=Number(leader?.r?.rank),leaderRaw=Number(leader?.rawScore);
  if(!Number.isFinite(leaderPanel))return rows;
  const maxAltRet=shortTurn?.82:.25;
  const maxPanelGap=shortTurn?25:15;
  const maxRawGap=shortTurn?Infinity:10;
  // rc4.105: a short-turn timing override may defer a high-Return leader only for
  // an alternative that is still materially viable on the normalized Coach scale.
  // This preserves the validated TLaw/Corum case (47) while blocking the rc4.104
  // pick-129 failure where a score-0 WR displaced a score-100 RB solely on Return.
  const minShortTurnCoachScore=40;
  const alternatives=rows.slice(1).filter(x=>{
    const ret=Number(x?.ret),panel=Number(x?.r?.rank),raw=Number(x?.rawScore);
    return !x?.hardExcluded&&!x?.recommendationBlocked&&normalCandidateAdmissible(x)
      &&(!shortTurn||Number(x?.score)>=minShortTurnCoachScore)
      &&Number.isFinite(ret)&&ret<=maxAltRet
      &&Number.isFinite(panel)&&panel<=leaderPanel+maxPanelGap
      &&(!Number.isFinite(leaderRaw)||!Number.isFinite(raw)||leaderRaw-raw<=maxRawGap);
  }).sort((a,b)=>Number(a.ret)-Number(b.ret)||Number(a.r.rank)-Number(b.r.rank)||Number(b.rawScore)-Number(a.rawScore));
  const take=alternatives[0];
  if(!take)return rows;
  const ordered=[take,...rows.filter(x=>x!==take)];
  take.turnPortfolioReason=`Turn-Portfolio: ${leader.p.name} mit ${Math.round(leaderRet*100)}% Return aufschieben`;
  if(Array.isArray(take.reasons)&&!take.reasons.includes(take.turnPortfolioReason))take.reasons.push(take.turnPortfolioReason);
  leader.turnPortfolioDeferred=true;
  const deferReason=`Turn-Portfolio: hoher Return (${Math.round(leaderRet*100)}%) · für Folgepick einplanen`;
  if(Array.isArray(leader.reasons)&&!leader.reasons.includes(deferReason))leader.reasons.push(deferReason);
  return ordered;
}
function visibleCoachCandidates(rows){
  const source=(rows||[]).filter(x=>x?.p&&x?.r);
  if(!source.length)return[];
  const normal=source.filter(normalCandidateAdmissible);
  const visible=normal.slice(0,10);
  // If fewer than ten normal candidates exist, fill remaining slots with the best
  // outside-cut context candidates. Never let fallback rows displace normal-cut peers.
  if(visible.length<10){
    const seen=new Set(visible.map(x=>norm(x.p.name)));
    for(const x of source){
      if(visible.length>=10)break;
      if(seen.has(norm(x.p.name)))continue;
      visible.push(x);seen.add(norm(x.p.name));
    }
  }
  return visible.map(row=>({...row,outsideNormalCut:!normalCandidateAdmissible(row)}));
}

let experts=store.get('v7_experts',[]);
let panels=store.get('v7_panels',{standard:{name:'Standard',members:{}},pat:{name:'Pat einzeln',members:{}}});
let activePanelId=store.text('v7_activePanel','standard');
let positionPanels=store.get('v7_positionPanels',{QB:'qb',RB:'rb',WR:'wr',TE:'te'});
const EXPERT_PROFILE_IDS={incumbent:{QB:'qb',RB:'rb',WR:'wr',TE:'te'},fullv2:{QB:'expert-v2-qb',RB:'expert-v2-rb',WR:'expert-v2-wr',TE:'expert-v2-te'},wrv2:{QB:'qb',RB:'rb',WR:'expert-v2-wr',TE:'te'},expertv3:{QB:'expert-v3-qb',RB:'expert-v3-rb',WR:'expert-v2-wr',TE:'expert-v3-te'},expertv4:{QB:'expert-v4-qb',RB:'expert-v4-rb',WR:'expert-v4-wr',TE:'expert-v4-te'},expertv5:{QB:'expert-v5-qb',RB:'expert-v5-rb',WR:'expert-v5-wr',TE:'expert-v5-te'}};
const EXPERT_V4_BLUEPRINT={
  // v4 is individual-only and position-specific. Weights combine verified multi-year
  // Draft Accuracy with recent signal; Pat is retained only as a small stability anchor
  // where his positional accuracy does not justify primary influence.
  QB:{experts:['Sean Koerner','Todd D Clark','Justin Boone','Dalton Del Don','Nick Mariano','Pat Fitzmaurice'],weights:{'Sean Koerner':30,'Todd D Clark':25,'Justin Boone':15,'Dalton Del Don':10,'Nick Mariano':10,'Pat Fitzmaurice':10},maxSingleWeight:.30},
  RB:{experts:['Ryan Weisse','Kev Wheeler','Dalton Del Don','Nick Mariano','Sean Koerner','Pat Fitzmaurice'],weights:{'Ryan Weisse':25,'Kev Wheeler':25,'Dalton Del Don':15,'Nick Mariano':15,'Sean Koerner':10,'Pat Fitzmaurice':10},maxSingleWeight:.30},
  WR:{experts:['Sean Koerner','Nick Mariano','Justin Boone','Todd D Clark','Dalton Del Don','Pat Fitzmaurice'],weights:{'Sean Koerner':25,'Nick Mariano':25,'Justin Boone':20,'Todd D Clark':10,'Dalton Del Don':10,'Pat Fitzmaurice':10},maxSingleWeight:.30},
  TE:{experts:['Wolf of Roto Street','Ryan Weisse','Sean Koerner','Dalton Del Don','Pat Fitzmaurice','Justin Boone'],weights:{'Wolf of Roto Street':25,'Ryan Weisse':20,'Sean Koerner':15,'Dalton Del Don':15,'Pat Fitzmaurice':15,'Justin Boone':10},maxSingleWeight:.30}
};
const EXPERT_V5_BLUEPRINT={base:'expertv3',add:'Sean Koerner',fundPrimarilyFrom:'Draft Sharks Team',positionSpecific:true,maxSingleWeight:.30};
const EXPERT_DECISION_CORE_MIN={QB:24,RB:60,WR:70,TE:24};
function ensureExpertV2Panels(){const src=globalThis.PITTI_EXPERT_V2;if(!src||src.schema!=='pitti-expert-v2-board.v4')return false;for(const pos of ['QB','RB','WR','TE']){const list=src.rows?.[pos]||[];if(!list.length)return false;const id='expert-v2-'+pos.toLowerCase(),ranks={};for(const row of list){const rank=Number(row.rank);if(row.name&&Number.isFinite(rank)&&rank>0)ranks[norm(row.name)]={name:row.name,pos,rank,mean:rank,median:rank,sd:Number.isFinite(Number(row.sd))?Number(row.sd):null,n:Number.isFinite(Number(row.n))?Number(row.n):null,tier:row.tier??null,individual:Array.isArray(row.individual)?row.individual.map(e=>({expertName:e.expertName,rank:Number(e.rank),effectiveWeight:Number(e.effectiveWeight),reconstructed:!!e.reconstructed,spread:e.spread??null})).filter(e=>e.expertName&&Number.isFinite(e.rank)):[]};}panelRanks[id]=ranks;panels[id]={name:'Expert-v2 '+pos+' · 26.08.',members:{},shadow:true,weights:src.weights?.[pos]||{},source:src.source};}return true;}
function ensureExpertV3Panels(){
  const base=globalThis.PITTI_EXPERT_V2,v3=globalThis.PITTI_EXPERT_V3;
  if(!base||base.schema!=='pitti-expert-v2-board.v4'||!v3||v3.schema!=='pitti-expert-v3-board.v1')return false;
  for(const pos of ['QB','RB','TE']){
    const spec=v3.challengers?.[pos],weights=v3.weights?.[pos],baseRows=base.rows?.[pos]||[];
    if(!spec||!weights||!baseRows.length)return false;
    const challenger=new Map((spec.ranks||[]).map(([name,rank])=>[norm(name),Number(rank)]).filter(([,rank])=>Number.isFinite(rank)&&rank>0));
    const intendedExperts=Object.entries(weights).filter(([,w])=>Number(w)>0).map(([name])=>name);
    const id='expert-v3-'+pos.toLowerCase(),ranks={};
    for(const row of baseRows){
      if(!row?.name||!Number.isFinite(Number(row.rank)))continue;
      const cr=challenger.get(norm(row.name));
      const vals=[];
      for(const e of Array.isArray(row.individual)?row.individual:[]){
        if(!e?.expertName||!Number.isFinite(Number(e.rank)))continue;
        let ew=Number(e.effectiveWeight)||0;
        const oldBase=Number(base.weights?.[pos]?.[e.expertName]);
        const newBase=Number(weights?.[e.expertName]);
        if(Number.isFinite(oldBase)&&oldBase>0&&Number.isFinite(newBase)&&newBase>=0)ew*=newBase/oldBase;
        // Frozen v3 board values are cross-position Overall ranks. Keep them on that
        // common scale; v5 must never mix them with Koerner positional ranks.
        vals.push({expertName:e.expertName,rank:Number(e.rank),posRank:null,overallRank:Number(e.rank),effectiveWeight:ew,reconstructed:!!e.reconstructed,spread:e.spread??null});
      }
      const cw=Number(weights[spec.name]||0);
      if(Number.isFinite(cr)&&cw>0)vals.push({expertName:spec.name,rank:cr,posRank:null,overallRank:cr,effectiveWeight:cw,reconstructed:false,spread:null});
      const present=new Set(vals.map(e=>e.expertName));
      const missing=intendedExperts.filter(name=>!present.has(name));
      const sw=vals.reduce((sum,e)=>sum+e.effectiveWeight,0);
      if(!sw)continue;
      // Coverage semantics: keep historical v3 rank math frozen for control comparability,
      // but never pretend a sparse row is the same ensemble. Missing experts are explicit
      // right-censored/unknown coverage until source metadata proves acquisition failure.
      const mean=vals.reduce((sum,e)=>sum+e.rank*e.effectiveWeight,0)/sw;
      const variance=vals.reduce((sum,e)=>sum+e.effectiveWeight*(e.rank-mean)**2,0)/sw;
      ranks[norm(row.name)]={
        name:row.name,pos,rank:mean,mean,median:mean,sd:Math.sqrt(variance),n:vals.length,tier:row.tier??null,
        intendedN:intendedExperts.length,coverage:vals.length/intendedExperts.length,
        coverageStatus:missing.length?'INCOMPLETE_RIGHT_CENSORED_OR_SOURCE_UNKNOWN':'COMPLETE',
        missingExperts:missing,
        individual:vals.sort((a,b)=>a.rank-b.rank)
      };
    }
    assignTiers(ranks);
    panelRanks[id]=ranks;
    panels[id]={name:'Expert-v3 '+pos+' · 28.08.',members:{},shadow:true,weights,source:v3.source,methodology:v3.methodology,coveragePolicy:'FAIL_CLOSED_EXPLICIT_MISSINGNESS'};
  }
  return true;
}
function normalizeWeights(raw,cap=.30){
  const entries=Object.entries(raw||{}).filter(([,w])=>Number(w)>0).map(([name,w])=>[name,Number(w)]);
  if(!entries.length)return{};
  let weights=Object.fromEntries(entries),free=new Set(entries.map(([n])=>n)),remaining=1;
  while(free.size){
    const base=[...free].reduce((a,n)=>a+weights[n],0);if(!base)break;
    let capped=false;
    for(const n of [...free]){
      const proposed=remaining*weights[n]/base;
      if(proposed>cap){weights[n]=cap;remaining-=cap;free.delete(n);capped=true}
    }
    if(!capped){const denom=[...free].reduce((a,n)=>a+weights[n],0);for(const n of free)weights[n]=remaining*weights[n]/denom;break}
  }
  return weights;
}
function buildPanelFromExpertRows(id,pos,expertRows,rawWeights,meta={}){
  const weights=normalizeWeights(rawWeights,meta.maxSingleWeight??.30);
  const intendedExperts=Object.keys(weights),byName=new Map();
  for(const expertName of intendedExperts){
    for(const row of expertRows[expertName]||[]){
      const k=norm(row.name);if(!k)continue;
      if(!byName.has(k))byName.set(k,{name:row.name,pos,vals:[]});
      const overall=Number(row.overallRank),posRank=Number(row.posRank??row.rank);
      // Cross-position Coach quality must live on one common scale: published Overall.
      // Position rank is aggregated independently for position-specific interpretation/UI.
      byName.get(k).vals.push({expertName,rank:overall,posRank,overallRank:overall,effectiveWeight:weights[expertName],reconstructed:false,spread:null});
    }
  }
  const ranks={};
  for(const [k,item] of byName){
    const vals=item.vals.filter(x=>Number.isFinite(x.rank)&&x.rank>0&&Number.isFinite(x.posRank)&&x.posRank>0),present=new Set(vals.map(x=>x.expertName)),missing=intendedExperts.filter(x=>!present.has(x));
    const sw=vals.reduce((a,x)=>a+x.effectiveWeight,0);if(!sw)continue;
    const mean=vals.reduce((a,x)=>a+x.rank*x.effectiveWeight,0)/sw,variance=vals.reduce((a,x)=>a+x.effectiveWeight*(x.rank-mean)**2,0)/sw;
    const posMean=vals.reduce((a,x)=>a+x.posRank*x.effectiveWeight,0)/sw;
    ranks[k]={name:item.name,pos,rank:mean,overallRank:mean,posRank:posMean,mean,median:mean,sd:Math.sqrt(variance),n:vals.length,intendedN:intendedExperts.length,coverage:vals.length/intendedExperts.length,coverageStatus:missing.length?'INCOMPLETE_RIGHT_CENSORED_OR_SOURCE_UNKNOWN':'COMPLETE',missingExperts:missing,individual:vals.sort((a,b)=>a.rank-b.rank)};
  }
  assignTiers(ranks);panelRanks[id]=ranks;panels[id]={name:meta.name||id,members:{},shadow:true,weights,source:meta.source||'verified-expert-import',coveragePolicy:'FAIL_CLOSED_EXPLICIT_MISSINGNESS'};return ranks;
}
function verifiedRowsForExpert(name,pos){
  const e=findExpert(name),cache=e?rankCache[e.id]:null;if(!cache?.verifiedIndividual||cache?.duplicateOf)return[];
  const rows=Object.values(cache.ranks||{}).filter(x=>x?.pos===pos&&Number.isFinite(Number(x.posRank??x.rank)));
  // v4/v5 aggregate POSITION rank. Provenance must keep the source's published Overall
  // rank separately. Some source adapters store rank=Overall and posRank correctly; others
  // expose no native posRank, in which case only the positional ordering is derived.
  const sorted=rows.slice().sort((a,b)=>Number(a.posRank??a.rank)-Number(b.posRank??b.rank)||Number(a.rank)-Number(b.rank));
  return sorted.map((x,i)=>{
    const pr=Number.isFinite(Number(x.posRank))&&Number(x.posRank)>0?Number(x.posRank):i+1;
    const publishedOverall=Number.isFinite(Number(x.overallRank))&&Number(x.overallRank)>0?Number(x.overallRank):(Number.isFinite(Number(x.rank))&&Number(x.rank)>0?Number(x.rank):null);
    return {name:x.name,pos,rank:publishedOverall,posRank:pr,overallRank:publishedOverall};
  });
}
function ensureExpertV4Panels(){
  let ok=true;
  for(const pos of ['QB','RB','WR','TE']){
    const bp=EXPERT_V4_BLUEPRINT[pos],rows={};
    for(const name of bp.experts)rows[name]=verifiedRowsForExpert(name,pos);
    // Source depth is checked separately from row overlap. A published positional list can
    // legitimately stop before another expert's tail; that is right-censoring, not an
    // acquisition failure and must not be converted into a vote or silently renormalized.
    if(bp.experts.some(name=>rows[name].length<EXPERT_DECISION_CORE_MIN[pos])){ok=false;continue}
    buildPanelFromExpertRows('expert-v4-'+pos.toLowerCase(),pos,rows,bp.weights||Object.fromEntries(bp.experts.map(name=>[name,1])),{name:'Expert-v4 '+pos,source:'live verified individual experts',maxSingleWeight:bp.maxSingleWeight});
  }
  // Source-depth failures remain hard failures. For overlap/readiness, use the shared
  // COMPLETE-row decision-core rule; never let sparse rows define the acceptance sample.
  return ok&&expertProfileReady('expertv4');
}
function ensureExpertV5Panels(){
  // v5 is the controlled v3 challenger: preserve v3 and fund verified Sean Koerner
  // primarily by reducing Draft Sharks Team, never by stacking Koerner onto v4.
  const koerner='Sean Koerner',v3=globalThis.PITTI_EXPERT_V3;let ok=true;
  if(!v3)return false;
  for(const pos of ['QB','RB','WR','TE']){
    // Frozen v3 intentionally reuses the v2 WR panel rather than creating expert-v3-wr.
    // Resolve through the canonical profile map so v5 inherits the actual v3 baseline.
    const v3Id=EXPERT_PROFILE_IDS.expertv3[pos],baseRows=panelRanks[v3Id]||{},kRows=verifiedRowsForExpert(koerner,pos);
    if(kRows.length<EXPERT_DECISION_CORE_MIN[pos]||!Object.keys(baseRows).length){ok=false;continue}
    const kMap=new Map(kRows.map(x=>[norm(x.name),x])),ranks={};
    const baseWeights=v3.weights?.[pos]||panels[v3Id]?.weights||{};
    // Target Koerner share 15%. Take it from DS first; only if DS has less than 15
    // would the remainder be funded proportionally from the other v3 voices.
    const target=.15,raw={...baseWeights};
    const dsKey=Object.keys(raw).find(n=>norm(n)===norm('Draft Sharks Team'));
    let need=target*100;
    if(dsKey){const take=Math.min(Number(raw[dsKey])||0,need);raw[dsKey]=Math.max(0,(Number(raw[dsKey])||0)-take);need-=take}
    if(need>0){const others=Object.keys(raw).filter(n=>n!==dsKey&&Number(raw[n])>0),sum=others.reduce((z,n)=>z+Number(raw[n]),0);for(const n of others)raw[n]=Math.max(0,Number(raw[n])-need*Number(raw[n])/sum)}
    raw[koerner]=target*100;
    // v5 is a controlled v3 perturbation: preserve every frozen v3 share except the
    // explicitly funded Draft-Sharks reduction. Do NOT apply the v4 single-expert cap here,
    // because that would silently rewrite v3 (notably WR Mariano 35%) and move Koerner
    // away from the required exact 15 percentage points.
    const rawTotal=Object.values(raw).reduce((z,w)=>z+(Number(w)||0),0);
    const weights=Object.fromEntries(Object.entries(raw).filter(([,w])=>Number(w)>0).map(([name,w])=>[name,Number(w)/rawTotal]));
    for(const [key,row] of Object.entries(baseRows)){
      const k=kMap.get(key),vals=[];
      for(const x of row.individual||[]){
        const w=Number(weights[x.expertName]);if(!(w>0)||!Number.isFinite(Number(x.rank)))continue;
        // v3/v2 base rows are frozen Overall ranks; v5 stays on that same common scale.
        vals.push({...x,rank:Number(x.rank),overallRank:Number(x.rank),posRank:Number.isFinite(Number(x.posRank))?Number(x.posRank):null,effectiveWeight:w});
      }
      if(k&&Number(weights[koerner])>0)vals.push({expertName:koerner,rank:Number(k.overallRank??k.rank),posRank:Number(k.posRank),overallRank:Number(k.overallRank??k.rank),effectiveWeight:Number(weights[koerner]),reconstructed:false,spread:null});
      const intended=Object.keys(weights).filter(n=>weights[n]>0),present=new Set(vals.map(x=>x.expertName)),missing=intended.filter(n=>!present.has(n)),sw=vals.reduce((z,x)=>z+Number(x.effectiveWeight||0),0);
      if(!sw)continue;
      const mean=vals.reduce((z,x)=>z+Number(x.rank)*Number(x.effectiveWeight||0),0)/sw,variance=vals.reduce((z,x)=>z+Number(x.effectiveWeight||0)*(Number(x.rank)-mean)**2,0)/sw;
      ranks[key]={...row,rank:mean,mean,median:mean,sd:Math.sqrt(variance),n:vals.length,intendedN:intended.length,coverage:vals.length/intended.length,coverageStatus:missing.length?'INCOMPLETE_RIGHT_CENSORED_OR_SOURCE_UNKNOWN':'COMPLETE',missingExperts:missing,individual:vals.sort((x,y)=>x.rank-y.rank)};
    }
    // v5 may contain historically sparse v3 rows. Readiness is therefore based on
    // source depth + a usable decision core, while per-player missingness stays explicit
    // and fail-closed. Do not require impossible COMPLETE overlap across every v3 voice.
    const usableCount=Object.values(ranks).filter(row=>Number.isFinite(Number(row?.rank))).length;
    if(usableCount<EXPERT_DECISION_CORE_MIN[pos])ok=false;
    assignTiers(ranks);panelRanks['expert-v5-'+pos.toLowerCase()]=ranks;panels['expert-v5-'+pos.toLowerCase()]={name:'Expert-v5 '+pos+' · v3 + Koerner',members:{},shadow:true,weights,source:'Expert-v3 plus verified Sean Koerner funded primarily from Draft Sharks Team',coveragePolicy:'FAIL_CLOSED_EXPLICIT_MISSINGNESS'};
  }
  return ok;
}
function expertPanelMembershipAudit(id){
  const weights=panels[id]?.weights||{},allowed=new Set(Object.keys(weights).filter(n=>Number(weights[n])>0).map(norm));
  const bad=[];
  for(const row of Object.values(panelRanks[id]||{})){
    for(const x of row?.individual||[])if(x?.expertName&&!allowed.has(norm(x.expertName)))bad.push({player:row.name,expert:x.expertName});
  }
  return bad;
}
function currentExpertProfile(){for(const [id,map] of Object.entries(EXPERT_PROFILE_IDS))if(['QB','RB','WR','TE'].every(pos=>positionPanels[pos]===map[pos]))return id;return 'custom';}
function expertProfileReady(id){
  const map=EXPERT_PROFILE_IDS[id];if(!map)return false;
  return ['QB','RB','WR','TE'].every(pos=>{
    const pid=map[pos],rows=panelRanks[pid];
    if(!rows||!Object.keys(rows).length)return false;
    if((id==='expertv4'||id==='expertv5')&&expertPanelMembershipAudit(pid).length)return false;
    if(id==='expertv3')return Object.values(rows).every(row=>row?.coverageStatus==='COMPLETE'||!('coverageStatus' in row));
    const need=EXPERT_DECISION_CORE_MIN[pos];
    if(id==='expertv5'){
      // v5 inherits v3's intentionally sparse historical board. Source validity is proved by
      // a successful v5 build plus a usable position core; per-player missingness remains
      // explicit and never becomes an invented vote.
      const usable=Object.values(rows).filter(row=>Number.isFinite(Number(row?.rank))).length;
      return usable>=need;
    }
    // v4 is individual-only and its decision core must have full intended-expert overlap.
    const complete=Object.values(rows).filter(row=>row?.coverageStatus==='COMPLETE').sort((a,b)=>Number(a.rank)-Number(b.rank));
    return complete.length>=need;
  });
}
function expertV45AuditSummary(){
  const parts=[];
  for(const pos of ['QB','RB','WR','TE']){
    const need=EXPERT_DECISION_CORE_MIN[pos],bp=EXPERT_V4_BLUEPRINT[pos];
    const source=bp.experts.map(name=>{
      const e=findExpert(name),cache=e?rankCache[e.id]:null,rows=verifiedRowsForExpert(name,pos);
      let state=String(rows.length);
      if(!e)state='NICHT GEFUNDEN';
      else if(cache?.duplicateOf)state='DUPLIKAT';
      else if(!cache?.verifiedIndividual)state='QUELLE FEHLT'+(cache?.error?': '+String(cache.error).slice(0,90):'');
      else if(cache?.staleFallback)state=rows.length+' STALE';
      return name+' '+state+'/'+need;
    }).join(', ');
    const panel=panelRanks['expert-v4-'+pos.toLowerCase()]||{};
    const complete=Object.values(panel).filter(row=>row?.coverageStatus==='COMPLETE').length;
    parts.push('v4 '+pos+': '+source+' · COMPLETE '+complete+'/'+need);
  }
  const koerner='Sean Koerner';
  for(const pos of ['QB','RB','WR','TE']){
    const need=EXPERT_DECISION_CORE_MIN[pos],e=findExpert(koerner),cache=e?rankCache[e.id]:null,rows=verifiedRowsForExpert(koerner,pos);
    const panel=panelRanks['expert-v5-'+pos.toLowerCase()]||{},complete=Object.values(panel).filter(row=>row?.coverageStatus==='COMPLETE').length;
    let state=String(rows.length);
    if(!e)state='NICHT GEFUNDEN';
    else if(cache?.duplicateOf)state='DUPLIKAT';
    else if(!cache?.verifiedIndividual)state='QUELLE FEHLT'+(cache?.error?': '+String(cache.error).slice(0,90):'');
    else if(cache?.staleFallback)state=rows.length+' STALE';
    parts.push('v5 '+pos+': Koerner '+state+'/'+need+' · COMPLETE '+complete+'/'+need);
  }
  return parts;
}
function renderExpertV45Audit(){
  if(!els.analysisExpertAuditStatus)return;
  const v4=expertProfileReady('expertv4'),v5=expertProfileReady('expertv5');
  els.analysisExpertAuditStatus.className='notice '+(v4&&v5?'ok':'warn');
  els.analysisExpertAuditStatus.textContent=(v4?'v4 BEREIT':'v4 GESPERRT')+' · '+(v5?'v5 BEREIT':'v5 GESPERRT')+' | '+expertV45AuditSummary().join(' | ');
}
function syncAnalysisExpertSelector(){
  if(!els.analysisExpertProfile)return;
  const active=currentExpertProfile();
  for(const opt of els.analysisExpertProfile.options){
    if(opt.value==='expertv3'){opt.disabled=false;continue}
    opt.disabled=!expertProfileReady(opt.value);
  }
  els.analysisExpertProfile.value=['expertv3','expertv4','expertv5'].includes(active)?active:'expertv3';
  renderExpertV45Audit();
}
function applyExpertProfile(id){
  if(!Object.prototype.hasOwnProperty.call(EXPERT_PROFILE_IDS,id))return false;
  if((id==='expertv4'||id==='expertv5')&&!expertProfileReady(id))return false;
  const map=EXPERT_PROFILE_IDS[id];if(!map)return false;
  positionPanels={...map};persist();renderAll();
  // The legacy configuration selector intentionally exposes incumbent/v2/v3 only.
  // Do not blank it when the dedicated v4/v5 analysis switch is active.
  if(els.expertProfile&&[...els.expertProfile.options].some(o=>o.value===id))els.expertProfile.value=id;
  syncAnalysisExpertSelector();return true;
}

function loadRankCacheCompact(){
  const legacy=store.get('v7_rankCache',{}),out={};
  if(legacy&&typeof legacy==='object')Object.assign(out,legacy);
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith('v7_rank_'))continue;const id=k.slice(8);if(id&&!out[id]){const v=store.get(k,null);if(v&&typeof v==='object')out[id]=v}}}catch{}
  return out;
}
function removeLegacyRankingStorage(){
  // v7_rankCache and v7_panelRanks are obsolete full duplicates. Removing them first is
  // safe because panels are rebuilt from the per-expert source caches / sealed boards.
  // Cleanup is best-effort: a storage-policy exception must never abort module startup.
  try{localStorage.removeItem('v7_rankCache')}catch(e){console.warn('Legacy rank-cache cleanup skipped',e)}
  try{localStorage.removeItem('v7_panelRanks')}catch(e){console.warn('Legacy panel-cache cleanup skipped',e)}
}
function pruneNonCriticalStorageForRankWrite(){
  // Rank caches are rebuildable. Research, return validation, decision fixtures and
  // current Season/Weekly evidence are not, so there is nothing else safe to evict.
  removeLegacyRankingStorage();
}
function persistExpertRankCache(expertId,result){
  const key='v7_rank_'+expertId,payload=JSON.stringify(result);
  try{localStorage.setItem(key,payload);return{ok:true,recovered:false}}
  catch(first){
    removeLegacyRankingStorage();
    try{localStorage.setItem(key,payload);return{ok:true,recovered:true}}
    catch(second){pruneNonCriticalStorageForRankWrite();return{ok:false,error:second}}
  }
}
let rankCache=loadRankCacheCompact();
removeLegacyRankingStorage();
let panelRanks={};
let adp=store.get('v7_adp',{});let adpMeta=store.get('v72_adpMeta',{source:'none',updated:0,count:0});
let decisionLog=store.get('v7_decisionLog',[]);
let lastDraftContext=null;
let autoTimer=null;

els.apiKey.value=store.text('v7_apiKey','');
els.season.value=store.text('v7_season','2026');
els.scoring.value=store.text('v7_scoring','HALF');
els.draftInput.value=store.text('v7_draft','');
els.autoRefresh.checked=store.get('v7_autoRefresh',false);
for(let i=1;i<=16;i++)els.slot.add(new Option(i,i));
els.slot.value=store.text('v7_slot','9');
els.topN.value=store.text('v7_topN','35');
els.snapshotMode.value=store.text('v7_snapshotMode','compact');
els.draftMode.value=store.text('v11_draftMode',store.text('v10_draftMode','mock'));
els.replayCutoff.value=store.text('v11_replayCutoff',store.text('v10_replayCutoff',''));
const ACTIVE_2026_MANAGER_MAP_TEXT='1=Michael, 2=Pascal Voerde, 3=Marc Düsseldorf, 4=Thomas, 5=Bjoern, 6=Pascal Gelderner, 7=Giuliano, 8=Basti, 9=Muerotechnik, 10=Dutch Marc';
function canonicalize2026ManagerMap(stored){
  const v=String(stored||'').trim();
  const legacyUserTeam=['Moers','Venom'].join(' '),legacyManager=['Michael','K.'].join(' ');const stale=/5\s*=\s*Basti|8\s*=\s*Pascal Gelderner/i.test(v)||v.includes(legacyUserTeam)||v.includes(legacyManager);
  return !v||stale?ACTIVE_2026_MANAGER_MAP_TEXT:v;
}
els.managerMap.value=canonicalize2026ManagerMap(store.text('v11_managerMap',store.text('v10_managerMap',ACTIVE_2026_MANAGER_MAP_TEXT)));
let pendingLiveManagerModes=null;
function liveManagerModeAtCurrent(slot){
  const current=Number(lastDraftContext?.current||1);
  const seg=explicitManagerModeAt(loadManagerModeSegments(),Number(slot),current);
  return seg||'infer';
}
function populateLiveManagerModeControl(){
  if(!els.liveManagerGrid)return;
  const map=parseManagerMap(ACTIVE_2026_MANAGER_MAP_TEXT);
  els.liveManagerGrid.innerHTML=Object.entries(map).filter(([slot])=>Number(slot)!==9).map(([slot,name])=>{
    const mode=liveManagerModeAtCurrent(Number(slot));
    return `<label class="live-manager-row"><span class="live-manager-name">${esc(slot+' · '+name)}</span><select class="live-manager-mode-select" data-slot="${slot}" aria-label="${esc(name)} Modus"><option value="infer" ${mode==='infer'?'selected':''}>? / erkennen</option><option value="autodraft" ${mode==='autodraft'?'selected':''}>AUTO</option><option value="manual" ${mode==='manual'?'selected':''}>MANUELL</option></select></label>`;
  }).join('');
  els.liveManagerGrid.querySelectorAll('.live-manager-mode-select').forEach(sel=>sel.onchange=()=>{sel.dataset.dirty='1';});
  renderLiveManagerModeStatus();
}
function renderLiveManagerModeStatus(){
  if(!els.liveManagerModeStatus||!els.liveManagerGrid)return;
  let auto=0,manual=0,infer=0;
  els.liveManagerGrid.querySelectorAll('.live-manager-mode-select').forEach(sel=>{
    if(sel.dataset.dirty!=='1')sel.value=liveManagerModeAtCurrent(Number(sel.dataset.slot));
    if(sel.value==='autodraft')auto++;else if(sel.value==='manual')manual++;else infer++;
  });
  const pick=Number(lastDraftContext?.current||1);
  els.liveManagerModeStatus.textContent=`Pick ${pick} · AUTO ${auto} · MANUELL ${manual} · ? ${infer}`;
}
function collectLiveManagerModesFromUi(){
  const out={};
  els.liveManagerGrid?.querySelectorAll('.live-manager-mode-select').forEach(sel=>{out[Number(sel.dataset.slot)]=String(sel.value||'infer');});
  return out;
}
function applyPendingLiveManagerModesAtPick(current){
  if(!pendingLiveManagerModes)return 0;
  const segments=loadManagerModeSegments();let changed=0;
  for(const [slotText,mode] of Object.entries(pendingLiveManagerModes)){
    const slot=Number(slotText);if(!Number.isFinite(slot)||slot===9)continue;
    const effective=explicitManagerModeAt(segments,slot,current)||'infer';
    if(effective===mode)continue;
    const arr=Array.isArray(segments[slot])?segments[slot]:[];
    arr.push({fromPick:current,mode,source:'user-explicit-live-grid',createdAt:Date.now()});
    segments[slot]=arr;changed++;
  }
  saveManagerModeSegments(segments);pendingLiveManagerModes=null;
  els.liveManagerGrid?.querySelectorAll('.live-manager-mode-select').forEach(sel=>delete sel.dataset.dirty);
  return changed;
}
async function applyLiveManagerModesToCoach(){
  if(analysisBusy)return;
  pendingLiveManagerModes=collectLiveManagerModesFromUi();
  if(els.liveManagerApply){els.liveManagerApply.disabled=true;els.liveManagerApply.textContent='Übernehme & aktualisiere Coach …';}
  try{
    await refresh();
    if(els.liveManagerModeStatus)els.liveManagerModeStatus.textContent='Übernommen · '+els.liveManagerModeStatus.textContent;
  }catch(e){
    pendingLiveManagerModes=null;
    if(els.draftStatus){els.draftStatus.className='notice bad';els.draftStatus.textContent=e?.message||String(e);}
  }finally{
    if(els.liveManagerApply){els.liveManagerApply.disabled=false;els.liveManagerApply.textContent='Manager-Modi an Coach übernehmen';}
  }
}
populateLiveManagerModeControl();
els.stressMode.value=store.text('v113_stressMode','baseline');
els.strategyMode.value=store.text('v111_strategyMode','progressive');
if(els.analysisExpertProfile)els.analysisExpertProfile.value=currentExpertProfile();

function persist(){
  store.setText('v7_apiKey',els.apiKey.value.trim());store.setText('v7_season',els.season.value.trim());store.setText('v7_scoring',els.scoring.value);
  store.setText('v7_draft',els.draftInput.value.trim());store.setText('v7_slot',els.slot.value);store.setText('v7_topN',els.topN.value);store.setText('v7_snapshotMode',els.snapshotMode.value);store.setText('v11_draftMode',els.draftMode.value);store.setText('v11_replayCutoff',els.replayCutoff.value);store.setText('v11_managerMap',els.managerMap.value);store.setText('v113_stressMode',els.stressMode.value);store.setText('v111_strategyMode',els.strategyMode.value);
  store.set('v7_autoRefresh',els.autoRefresh.checked);store.set('v7_experts',experts);store.set('v7_panels',panels);store.setText('v7_activePanel',activePanelId);
  store.set('v7_positionPanels',positionPanels);store.set('v7_adp',adp);store.set('v72_adpMeta',adpMeta);store.set('v7_decisionLog',decisionLog);
}

const FP_DIAGNOSTIC_TIMEOUT_MS=10000;
const FP_REQUEST_START_INTERVAL_MS=1100;
let fpRequestStartQueue=Promise.resolve(),fpLastRequestStartedAt=0;
function scheduleFpRequestStart(){
  const scheduled=fpRequestStartQueue.then(async()=>{
    const waitMs=Math.max(0,FP_REQUEST_START_INTERVAL_MS-(Date.now()-fpLastRequestStartedAt));
    if(waitMs>0)await new Promise(resolve=>setTimeout(resolve,waitMs));
    fpLastRequestStartedAt=Date.now();
  });
  fpRequestStartQueue=scheduled.catch(()=>{});
  return scheduled;
}
const WEEKLY_PROJECTION_POSITIONS=['QB','RB','WR','TE'];
const SEASON_PROJECTION_POSITIONS=[...WEEKLY_PROJECTION_POSITIONS,'K','DST'];
const WEEKLY_PROJECTION_MIN_COUNTS={QB:24,RB:60,WR:70,TE:24};
const SEASON_WEEKLY_SELECTED_EXPERTS={QB:['Justin Boone','Dalton Del Don','Sean Koerner','Pat Fitzmaurice'],RB:['Justin Boone','Dalton Del Don','Kev Wheeler','Ryan Weisse','Sean Koerner','Pat Fitzmaurice'],WR:['Justin Boone','Dalton Del Don','Sean Koerner','Pat Fitzmaurice'],TE:['Dalton Del Don','Justin Boone','Sean Koerner','Pat Fitzmaurice']};
function codedError(code,message,status=null){const e=new Error(message);e.code=code;if(status!=null)e.status=status;return e}
function normalizedExpertName(value){return norm(String(value||''));}
function consensusWeeklyExperts(payload){
  const names=payload?.expert_name&&typeof payload.expert_name==='object'&&!Array.isArray(payload.expert_name)?payload.expert_name:{};
  const pubs=payload?.expert_pub&&typeof payload.expert_pub==='object'&&!Array.isArray(payload.expert_pub)?payload.expert_pub:{};
  return Object.entries(names).map(([id,name])=>({id:String(id),name:String(name||'').trim(),site:String(pubs[id]||'')})).filter(expert=>/^\d+$/.test(expert.id)&&expert.name);
}
function exactRankingExpertMap(rows){
  const candidates=new Map(),namesById=new Map();
  for(const row of Array.isArray(rows)?rows:[]){
    const name=String(row?.name||'').trim(),id=String(row?.id??'').trim();
    if(!name||!/^\d+$/.test(id))continue;
    const key=normalizedExpertName(name),byId=candidates.get(key)||new Map();
    const names=namesById.get(id)||new Set();names.add(key);namesById.set(id,names);
    if(!byId.has(id))byId.set(id,{id,name,site:String(row?.site||'')});
    candidates.set(key,byId);
  }
  const exact=new Map();
  for(const [key,byId] of candidates)if(byId.size===1&&namesById.get([...byId.keys()][0]).size===1)exact.set(key,[...byId.values()][0]);
  return exact;
}
async function resolveSeasonWeeklyExpertIds(season,directoryPayloads={},requestedWeek=null){
  const week=requestedWeek??await currentSleeperNflWeek(season),canonical=await acquireSeasonExpertDirectory({season:Number(season),week}),byPosition={},broadByPosition={},canonicalByPosition={};let needsFallback=false;
  for(const position of WEEKLY_PROJECTION_POSITIONS){
    const rows=consensusWeeklyExperts(directoryPayloads[position]),positionMap=exactRankingExpertMap(rows),known=canonicalSeasonExperts(canonical,position,{season:Number(season),week});
    canonicalByPosition[position]=known;
    broadByPosition[position]=positionMap;
    if(SEASON_WEEKLY_SELECTED_EXPERTS[position].some(name=>!known.some(e=>normalizedExpertName(e.name)===normalizedExpertName(name))&&!positionMap.has(normalizedExpertName(name))))needsFallback=true;
  }
  const directoryResults=needsFallback?await Promise.allSettled([fpProxyRequest(`/nfl/${season}/rankings/experts?include_overall=true`,{preserveMalformed:true})]):[],directoryResponse=directoryResults[0]?.status==='fulfilled'?directoryResults[0].value:null,directoryMap=exactRankingExpertMap(directoryResponse?.ok?extractExperts(directoryResponse.data):[]);
  for(const position of WEEKLY_PROJECTION_POSITIONS){
    const configured=SEASON_WEEKLY_SELECTED_EXPERTS[position],requested=[],missing=[],positionMap=broadByPosition[position];
    for(const name of configured){const key=normalizedExpertName(name),known=canonicalByPosition[position].find(e=>normalizedExpertName(e.name)===key),ambiguous=canonical?.directories?.[position]?.experts?.some(e=>normalizedExpertName(e.name)===key)&&!known,expert=ambiguous?null:known||positionMap.get(key)||directoryMap.get(key);if(expert)requested.push({id:String(expert.id),name,site:String(expert.site||'')});else missing.push(name);}
    byPosition[position]={configured:[...configured],requested,missing};
  }
  return{byPosition,directoryResults};
}
async function acquireSelectedWeeklyRankPayloads({season,week,directoryPayloads={}}){
  const resolved=await resolveSeasonWeeklyExpertIds(season,directoryPayloads,week),selectedRankingPayloads={};
  const requests=await Promise.allSettled(WEEKLY_PROJECTION_POSITIONS.map(async position=>{
    const row=resolved.byPosition[position],requested=row.requested,ids=requested.map(expert=>expert.id).sort((a,b)=>Number(a)-Number(b));
    if(!ids.length)return[position,{providerPayload:null,providerResponsePresent:false,providerHttpStatus:null,retryAfterMs:null,requestProvenance:{season,week,position,scoring:'HALF',experts:'show',requestedExpertIds:[]},requestedExperts:[],configuredExpertNames:row.configured,missingDirectoryExperts:row.missing}];
    const path=`/nfl/${season}/consensus-rankings?week=${week}&position=${position}&scoring=HALF&filters=${ids.join(':')}&experts=show`,response=await fpProxyRequest(path);
    if(!response.ok){const error=codedError(response.status===429?'HTTP_429':response.status>=500?'HTTP_5XX':`HTTP_${response.status}`,`FantasyPros selected panel HTTP ${response.status}`,response.status);error.retryAfterMs=response.retryAfterMs;throw Object.assign(error,{position});}
    return[position,{providerPayload:response.data,providerResponsePresent:true,providerHttpStatus:response.status,retryAfterMs:response.retryAfterMs,requestProvenance:{season,week,position,scoring:'HALF',experts:'show',requestedExpertIds:ids},requestedExperts:requested,configuredExpertNames:row.configured,missingDirectoryExperts:row.missing}];
  }));
  for(const result of requests)if(result.status==='fulfilled'){const [position,payload]=result.value;selectedRankingPayloads[position]=payload;}
  return{selectedRankingPayloads,requests,directoryResults:resolved.directoryResults,resolved:resolved.byPosition};
}
async function fpProxyRequest(path,{timeoutMs=FP_DIAGNOSTIC_TIMEOUT_MS,allowMalformed=false,preserveMalformed=false}={}){
  const key=els.apiKey.value.trim();if(!key)throw codedError('NO_CREDENTIAL','API-Key fehlt.');
  await scheduleFpRequestStart();
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
    const r=await fetch(`/api/fantasypros?path=${encodeURIComponent(path)}`,{headers:{'x-fp-key':key},cache:'no-store',signal:controller.signal});
    const status=r.status,retryRaw=r.headers?.get?.('retry-after')||'',retrySeconds=Number(retryRaw),retryDate=Date.parse(retryRaw),retryAfterMs=Number.isFinite(retrySeconds)?Math.max(0,retrySeconds*1000):Number.isFinite(retryDate)?Math.max(0,retryDate-Date.now()):null;
    const text=await r.text();let data,bodyState='JSON';
    try{data=JSON.parse(text)}catch{if(preserveMalformed){data=null;bodyState='INVALID_JSON'}else if(allowMalformed)data={raw:text.slice(0,1200)};else{const error=codedError('MALFORMED_PAYLOAD','FantasyPros lieferte kein gültiges JSON.',status);error.retryAfterMs=retryAfterMs;throw error}}
    return{ok:r.ok,status,data,retryAfterMs,bodyState};
  }catch(e){if(e?.name==='AbortError')throw codedError('TIMEOUT',`FantasyPros Timeout nach ${Math.round(timeoutMs/1000)}s`);if(e?.code)throw e;throw codedError('NETWORK','FantasyPros Netzwerkfehler.');}
  finally{clearTimeout(timer)}
}
async function proxyCall(path){
  const result=await fpProxyRequest(path,{allowMalformed:true});
  if(!result.ok){const e=new Error(result.data?.error||result.data?.message||`HTTP ${result.status}`);e.status=result.status;throw e}return result.data;
}
function deriveSleeperNflWeek(state,season){
  const selected=Number(season),returnedSeason=Number(state?.season),week=Number(state?.week);
  if(!Number.isInteger(selected)||selected<2000)throw codedError('INVALID_SELECTED_SEASON','Ausgewählte Saison ist ungültig.');
  if(!state||String(state.season_type||'').toLowerCase()!=='regular')throw codedError('SLEEPER_NOT_REGULAR_SEASON','Sleeper meldet keine Regular Season.');
  if(returnedSeason!==selected)throw codedError('SLEEPER_SEASON_MISMATCH','Sleeper-Saison stimmt nicht mit der Auswahl überein.');
  if(!Number.isInteger(week)||week<1||week>18)throw codedError('SLEEPER_WEEK_UNAVAILABLE','Sleeper-Woche ist nicht sicher bestimmbar.');
  return week;
}
async function currentSleeperNflWeek(season){
  try{
    const state=await jf(`${S}/state/nfl?_=${Date.now()}`,'Sleeper NFL State',6000);
    return deriveSleeperNflWeek(state,season);
  }catch(error){
    if(!isTransientSleeperNflStateError(error))throw error;
    return deriveSleeperLeagueWeekFallback(lastDraftContext?.season,season,Date.now());
  }
}
function isTransientSleeperNflStateError(error){
  const code=String(error?.code||'').toUpperCase(),name=String(error?.name||''),message=String(error?.message||error||'');
  return code==='TIMEOUT'||code==='NETWORK'||name==='AbortError'||name==='TypeError'||/^Sleeper NFL State: Timeout nach \d+s$/i.test(message)||/\b(?:networkerror|network request failed|failed to fetch|load failed)\b/i.test(message);
}
function deriveSleeperLeagueWeekFallback(state,season,now=Date.now()){
  const selected=Number(season),verifiedAt=Number(state?.generated_at),league=state?.league,leagueSeason=Number(league?.season),week=Number(league?.settings?.leg),transactionRound=Number(state?.transaction_round),age=Number(now)-verifiedAt;
  if(!Number.isInteger(selected)||selected<2000)throw codedError('INVALID_SELECTED_SEASON','Ausgewählte Saison ist ungültig.');
  if(state?.ok!==true||state?.source!=='Sleeper direct'||!Number.isFinite(verifiedAt)||verifiedAt>Number(now)||age>300000)throw codedError('SLEEPER_WEEK_FALLBACK_UNVERIFIED','Kein frischer verifizierter Sleeper-Wochenkontext verfügbar.');
  if(leagueSeason!==selected)throw codedError('SLEEPER_WEEK_FALLBACK_SEASON_MISMATCH','Sleeper-Liga-Saison stimmt nicht mit der Auswahl überein.');
  if(String(league?.status||'').toLowerCase()!=='in_season'||(league?.season_type!=null&&String(league.season_type).toLowerCase()!=='regular'))throw codedError('SLEEPER_WEEK_FALLBACK_NOT_REGULAR_SEASON','Sleeper-Liga meldet keine aktive Regular Season.');
  if(!Number.isInteger(week)||week<1||week>18||!Number.isInteger(transactionRound)||transactionRound!==week)throw codedError('SLEEPER_WEEK_FALLBACK_AMBIGUOUS','Sleeper-Liga-Woche ist nicht eindeutig verifiziert.');
  return week;
}
function weeklyProjectionMetadata(payload){
  const out=[];
  for(const [key,label] of [['source','source'],['updated','updated'],['last_updated','last_updated'],['updated_at','updated_at'],['as_of','as_of'],['date','date']]){
    const value=payload?.[key];if((typeof value==='string'||typeof value==='number')&&String(value).trim())out.push(`${label}=${String(value).trim().slice(0,120)}`);
  }
  return out;
}
function summarizeWeeklyProjectionPayload(payload,{position,season,week,status,retryAfterMs=null}){
  const players=Array.isArray(payload?.players)?payload.players:[];
  const identityCount=players.filter(row=>Number.isFinite(Number(row?.fpid))&&Number(row.fpid)>0).length;
  const pointsHalfCount=players.filter(row=>typeof row?.stats?.points_half==='number'&&Number.isFinite(row.stats.points_half)).length;
  const count=players.length,coverage=count?pointsHalfCount/count:0,identityCoverage=count?identityCount/count:0;
  let reason='';
  if(!payload||typeof payload!=='object'||Array.isArray(payload))reason='MALFORMED_PAYLOAD';
  else if(payload.rankings||payload.ranking_type||payload.ros===true||/\bros\b|rest.of.season/i.test(String(payload.type||payload.projections||'')))reason='NON_WEEKLY_PROJECTION_PAYLOAD';
  else if(Number(payload.season)!==Number(season))reason='WRONG_SEASON';
  else if(Number(payload.week)!==Number(week))reason='WRONG_WEEK';
  else if(!Array.isArray(payload.players))reason='MISSING_PLAYERS';
  else if(players.some(row=>String(row?.position_id||'').toUpperCase()!==position))reason='WRONG_POSITION';
  const minimum=WEEKLY_PROJECTION_MIN_COUNTS[position]??({K:20,DST:20})[position];
  const sufficient=!reason&&count>10&&count>=minimum&&identityCoverage>=.9&&coverage>=.9;
  const result=reason?'FAILED':sufficient?'SUFFICIENT':'PARTIAL';
  const sourceChronology=globalThis.PittiWeeklyEvidenceV2?.sourceTime?.(payload,{season,verifiedAt:Date.now(),allowSeasonDateInference:true})||{sourceTimePrecision:'UNAVAILABLE'};
  return{position,status,retryAfterMs,season:Number(season),week:Number(week),queryShape:'EXPLICIT_WEEK_POSITION_ROS_OMITTED',count,overTen:count>10,identityCount,pointsHalfCount,coveragePct:Math.round(coverage*1000)/10,metadata:weeklyProjectionMetadata(payload),sourceChronology,result,reason:reason||(!sufficient?'INSUFFICIENT_COVERAGE':'')};
}
function weeklyProjectionFailure(position,season,week,error){
  const status=Number(error?.status),explicitCode=['TIMEOUT','MALFORMED_PAYLOAD','NETWORK','NO_CREDENTIAL'].includes(error?.code)?error.code:null;
  const code=explicitCode||(status?[401,403,404,429].includes(status)?`HTTP_${status}`:status>=500&&status<=599?'HTTP_5XX':`HTTP_${status}`:error?.code||'NETWORK');
  return{position,status:Number.isFinite(status)?status:null,retryAfterMs:Number.isFinite(Number(error?.retryAfterMs))?Number(error.retryAfterMs):null,season:Number(season),week:week!=null&&Number.isFinite(Number(week))?Number(week):null,queryShape:'EXPLICIT_WEEK_POSITION_ROS_OMITTED',count:0,overTen:false,identityCount:0,pointsHalfCount:0,coveragePct:0,metadata:[],result:'FAILED',reason:code};
}
function weeklyProjectionConsumerDiagnostic(payloads,{season,week,sleeperPlayers,seasonState,verifiedAt=Date.now()}={}){
  const api=globalThis.PittiWeeklyEvidenceV2;if(!api||!sleeperPlayers)return{available:false,reason:!api?'WEEKLY_EVIDENCE_MODULE_MISSING':'SLEEPER_PLAYERS_UNAVAILABLE',positions:[],roster:{activeSkillCount:0,usableCount:0,unusable:[]}};
  const snapshot=api.buildSnapshot({season,week,scoring:'HALF_PPR',projectionPayloads:payloads,sleeperPlayers,verifiedAt}),positions=WEEKLY_PROJECTION_POSITIONS.map(position=>({position,...snapshot.lanes.projections.coverage.positions[position]}));
  const usableIds=new Set(snapshot.records.filter(record=>record.metric==='projected_points'&&api.weeklyRecordChronology(record,{season,week,scoring:'HALF_PPR'},verifiedAt)).map(record=>String(record.playerId)));
  const reserve=new Set([...(seasonState?.my_roster?.reserve||[]),...(seasonState?.my_roster?.taxi||[])].map(String)),activeIds=[...new Set((seasonState?.my_roster?.players||[]).map(String))].filter(id=>!reserve.has(id)&&WEEKLY_PROJECTION_POSITIONS.includes(String(sleeperPlayers[id]?.position||'').toUpperCase()));
  const unusable=activeIds.filter(id=>!usableIds.has(id)).map(id=>({id,name:sleeperPlayers[id]?.full_name||[sleeperPlayers[id]?.first_name,sleeperPlayers[id]?.last_name].filter(Boolean).join(' ')||'UNKNOWN',position:String(sleeperPlayers[id]?.position||'').toUpperCase()}));
  return{available:true,snapshotStatus:snapshot.status,laneStatus:snapshot.lanes.projections.status,validation:api.validateSnapshot(snapshot,{season,week,scoring:'HALF_PPR'},verifiedAt),positions,roster:{activeSkillCount:activeIds.length,usableCount:activeIds.length-unusable.length,unusable}};
}
async function runAuthenticatedWeeklyProjectionDiagnostic(){
  const season=Number(els.season.value.trim());let week;
  try{week=await currentSleeperNflWeek(season)}catch(error){const rows=WEEKLY_PROJECTION_POSITIONS.map(position=>weeklyProjectionFailure(position,season,null,error));return{rows,classification:'INSUFFICIENT',reason:`CURRENT_WEEK:${rows[0].reason}`}}
  const rows=[],payloads={};
  for(const position of WEEKLY_PROJECTION_POSITIONS){
    const path=`/nfl/${season}/projections?week=${week}&position=${position}`;
    try{
      const response=await fpProxyRequest(path);
      if(!response.ok)rows.push(weeklyProjectionFailure(position,season,week,{status:response.status,retryAfterMs:response.retryAfterMs}));
      else{rows.push(summarizeWeeklyProjectionPayload(response.data,{position,season,week,status:response.status,retryAfterMs:response.retryAfterMs}));payloads[position]={providerPayload:response.data,requestProvenance:{season,week,position,scope:'WEEKLY',queryShape:'EXPLICIT_WEEK_POSITION_ROS_OMITTED'}};}
    }catch(error){rows.push(weeklyProjectionFailure(position,season,week,error))}
  }
  const failed=rows.filter(row=>row.result!=='SUFFICIENT');
  const diagnosticContext=typeof lastDraftContext==='undefined'?null:lastDraftContext,consumer=weeklyProjectionConsumerDiagnostic(payloads,{season,week,sleeperPlayers:diagnosticContext?.players,seasonState:diagnosticContext?.season});
  return{rows,classification:failed.length?'INSUFFICIENT':'SUFFICIENT',reason:failed.map(row=>`${row.position}:${row.reason}`).join(','),consumer};
}
function formatAuthenticatedWeeklyProjectionDiagnostic(report){
  const lines=['AUTHENTICATED WEEKLY PROJECTIONS'];
  for(const row of report.rows){const http=row.status==null?'result':`HTTP ${row.status}`,meta=row.metadata.length?` · ${row.metadata.join(' · ')}`:'',chronology=row.sourceChronology?` · source-time=${row.sourceChronology.sourceTimePrecision}:${row.sourceChronology.sourcePublishedDate||row.sourceChronology.sourcePublishedAt||'none'}`:'';lines.push(`${row.position}: ${http} · season=${row.season} · week=${row.week??'UNAVAILABLE'} · query=week+position · ros=omitted · players=${row.count} · >10=${row.overTen?'yes':'no'} · FP identity=${row.identityCount} · numeric stats.points_half=${row.pointsHalfCount} · coverage=${row.coveragePct}%${meta}${chronology} · ${row.result}${row.reason?` (${row.reason})`:''}`)}
  lines.push(`AUTHENTICATED PROJECTION ACCESS = ${report.classification}${report.reason?` · ${report.reason}`:''}`);
  if(report.consumer?.available){for(const row of report.consumer.positions){const rejects=Object.entries(row.rejectReasonCounts||{}).slice(0,8).map(([reason,count])=>`${reason}=${count}`).join(',')||'none';lines.push(`${row.position} CONSUMER: source=${row.sourceRows} · numeric=${row.numericPointsHalf} · mapped=${row.mappedRows} · mapping=${Math.round(Number(row.mappingCoverage||0)*1000)/10}% · usable=${row.consumerUsableRecords} · lane=${row.finalLaneStatus}${row.finalLaneReason?` (${row.finalLaneReason})`:''} · rejects=${rejects}`)}const roster=report.consumer.roster;lines.push(`CURRENT ROSTER PROJECTIONS: ${roster.usableCount}/${roster.activeSkillCount} usable`);for(const player of roster.unusable)lines.push(`UNUSABLE ACTIVE: ${player.name} · ${player.position} · Sleeper ${player.id}`);lines.push(`END-TO-END CONSUMER = ${report.consumer.validation.ok?'USABLE':`UNAVAILABLE (${report.consumer.validation.reason})`}`)}
  else lines.push(`END-TO-END CONSUMER = UNAVAILABLE (${report.consumer?.reason||'UNKNOWN'})`);
  return lines;
}
function diagnosticRetryAfter(ms){return ms!=null&&Number.isFinite(Number(ms))&&Number(ms)>=0?Math.round(Number(ms)/1000):null}
function sanitizedProjectionDiagnostic(report){
  const byPosition=Object.fromEntries((report?.rows||[]).map(row=>[row.position,{httpStatus:Number.isInteger(row.status)?row.status:null,retryAfterSeconds:diagnosticRetryAfter(row.retryAfterMs),week:row.week,position:row.position,rosPresent:false,scoringParameterPresent:false,queryShape:row.queryShape,sourceRows:row.count,numericStatsPointsHalf:row.pointsHalfCount,chronologyPrecision:row.sourceChronology?.sourceTimePrecision||null,sourcePublishedAt:row.sourceChronology?.sourcePublishedAt||null,sourcePublishedDate:row.sourceChronology?.sourcePublishedDate||null,result:row.result,acquisitionReason:row.reason||null}]));
  for(const row of report?.consumer?.positions||[]){const target=byPosition[row.position]||(byPosition[row.position]={position:row.position});Object.assign(target,{mappedRows:row.mappedRows,mappingCoverage:row.mappingCoverage,consumerUsableRecords:row.consumerUsableRecords,finalLaneStatus:row.finalLaneStatus,finalLaneReason:row.finalLaneReason||null,rejectionCounts:row.rejectReasonCounts||{}})}
  return{status:report?.classification||'UNAVAILABLE',positions:byPosition,activeRoster:report?.consumer?.available?{usable:report.consumer.roster.usableCount,total:report.consumer.roster.activeSkillCount,unusable:report.consumer.roster.unusable.map(player=>({id:player.id,name:player.name,position:player.position}))}:{status:'UNAVAILABLE',reason:report?.consumer?.reason||'UNKNOWN'}};
}
async function runCurrentWeekRankDiagnostic({season,week,sleeperPlayers,directoryPayloadSink}={}){
  const api=globalThis.PittiWeeklyEvidenceV2,payloads={},requests={};
  const settled=await Promise.allSettled(WEEKLY_PROJECTION_POSITIONS.map(async position=>{
    const path=`/nfl/${season}/consensus-rankings?week=${week}&position=${position}&scoring=HALF&experts=show`,response=await fpProxyRequest(path,{preserveMalformed:true});
    requests[position]={httpStatus:response.status,retryAfterSeconds:diagnosticRetryAfter(response.retryAfterMs),week,position,scoring:'HALF',acquisitionReason:response.ok&&response.data?null:response.ok?'MALFORMED_JSON':response.status===429?'HTTP_429':`HTTP_${response.status}`};
    if(!response.ok||!response.data)throw Object.assign(codedError(requests[position].acquisitionReason,`Rank HTTP ${response.status}`,response.status),{position,retryAfterMs:response.retryAfterMs});
    payloads[position]={...response.data,season,week,scoring:'HALF_PPR'};
  }));
  settled.forEach((result,index)=>{if(result.status==='rejected'){const position=result.reason?.position||WEEKLY_PROJECTION_POSITIONS[index];requests[position]??={httpStatus:Number.isInteger(result.reason?.status)?result.reason.status:null,retryAfterSeconds:diagnosticRetryAfter(result.reason?.retryAfterMs),week,position,scoring:'HALF',acquisitionReason:result.reason?.code||'NETWORK'}}});
  if(!api||!sleeperPlayers)return{status:'UNAVAILABLE',reason:!api?'WEEKLY_EVIDENCE_MODULE_MISSING':'SLEEPER_PLAYERS_UNAVAILABLE',positions:requests};
  const snapshot=api.buildSnapshot({season,week,scoring:'HALF_PPR',projectionPayloads:{},rankingPayloads:payloads,sleeperPlayers,verifiedAt:Date.now()});
  for(const position of WEEKLY_PROJECTION_POSITIONS){const coverage=snapshot.lanes.expertWeeklyRanks.coverage.positions[position]||{},time=api.sourceTime(payloads[position]||{},{season,verifiedAt:snapshot.fetchedAt,allowSeasonDateInference:true});requests[position]={...requests[position],providerShape:api.rankingPayloadDiagnostic(payloads[position]),sourceRows:coverage.sourceRows||0,rankedRows:coverage.rankedRows||0,freshRows:coverage.freshRows||0,staleOrAmbiguousChronologyCount:coverage.staleOrAmbiguousTimeCount||0,chronologyPrecision:time.sourceTimePrecision||null,sourcePublishedAt:time.sourcePublishedAt||null,sourcePublishedDate:time.sourcePublishedDate||null,mappedRows:coverage.mappedRows||0,mappingCoverage:coverage.mappingCoverage||0,laneStatus:coverage.status||'UNAVAILABLE',primaryRejectionReason:requests[position].acquisitionReason||coverage.primaryRejectionReason||coverage.reason||null};}
  if(directoryPayloadSink&&typeof directoryPayloadSink==='object')directoryPayloadSink.payloads=payloads;
  return{status:snapshot.lanes.expertWeeklyRanks.status,positions:requests};
}
async function runSelectedPittiPanelDiagnostic({season,week,sleeperPlayers,directoryPayloads={}}={}){
  const api=globalThis.PittiWeeklyEvidenceV2;
  if(!api||!sleeperPlayers)return{status:'UNAVAILABLE',reason:!api?'WEEKLY_EVIDENCE_MODULE_MISSING':'SLEEPER_PLAYERS_UNAVAILABLE',positions:{}};
  const acquired=await acquireSelectedWeeklyRankPayloads({season,week,directoryPayloads}),snapshot=api.buildSnapshot({season,week,scoring:'HALF_PPR',projectionPayloads:{},rankingPayloads:{},selectedRankingPayloads:acquired.selectedRankingPayloads,sleeperPlayers,verifiedAt:Date.now()}),coverage=snapshot.lanes.pittiSelectedWeeklyRanks.coverage.positions||{},settledByPosition={};
  acquired.requests.forEach((result,index)=>{
    const fallback=WEEKLY_PROJECTION_POSITIONS[index];
    if(result.status==='fulfilled'){
      const [position,envelope]=result.value;settledByPosition[position]={httpStatus:Number.isInteger(envelope.providerHttpStatus)?envelope.providerHttpStatus:null,retryAfterSeconds:diagnosticRetryAfter(envelope.retryAfterMs),acquisitionReason:envelope.providerResponsePresent?null:'NO_RESOLVED_EXPERT_IDS'};
    }else{
      const position=result.reason?.position||fallback;settledByPosition[position]={httpStatus:Number.isInteger(result.reason?.status)?result.reason.status:null,retryAfterSeconds:diagnosticRetryAfter(result.reason?.retryAfterMs),acquisitionReason:result.reason?.code||'NETWORK'};
    }
  });
  const positions={};
  for(const position of WEEKLY_PROJECTION_POSITIONS){
    const resolved=acquired.resolved[position]||{configured:SEASON_WEEKLY_SELECTED_EXPERTS[position]||[],requested:[],missing:SEASON_WEEKLY_SELECTED_EXPERTS[position]||[]},lane=coverage[position]||{},request=settledByPosition[position]||{httpStatus:null,retryAfterSeconds:null,acquisitionReason:'REQUEST_NOT_RECORDED'},envelope=acquired.selectedRankingPayloads[position],actual=consensusWeeklyExperts(envelope?.providerPayload).map(expert=>({id:String(expert.id),name:String(expert.name||''),site:String(expert.site||'')})),requested=(resolved.requested||[]).map(expert=>({id:String(expert.id),name:String(expert.name||''),site:String(expert.site||'')})),missing=[...new Set([...(resolved.missing||[]),...(lane.missingExperts||[])].map(String))];
    positions[position]={configuredExpertNames:[...(resolved.configured||[])],resolvedExperts:requested,missingConfiguredExperts:missing,filteredRequestHttpStatus:request.httpStatus,retryAfterSeconds:request.retryAfterSeconds,requestedExpertIds:requested.map(expert=>expert.id),requestedExpertCount:requested.length,providerReturnedExperts:actual,providerReturnedExpertIds:actual.map(expert=>expert.id),providerReturnedExpertNames:actual.map(expert=>expert.name),providerReturnedExpertCount:actual.length,providerShape:api.rankingPayloadDiagnostic(envelope?.providerPayload),sourceRows:lane.sourceRows||0,rankedRows:lane.rankedRows||0,freshRows:lane.freshRows||0,mappedRows:lane.mappedRows||0,mappingCoverage:lane.mappingCoverage||0,finalLaneStatus:lane.status||'UNAVAILABLE',primaryRejectionReason:request.acquisitionReason||lane.primaryRejectionReason||lane.reason||null};
  }
  return{status:snapshot.lanes.pittiSelectedWeeklyRanks.status,positions};
}
function weeklyEvidencePersistenceDiagnostic(){
  const api=globalThis.PittiWeeklyEvidenceV2,key=api?.CACHE_KEY||'pitti.weekly-evidence.v2.current',snapshot=store.get(key,null),records=Array.isArray(snapshot?.records)?snapshot.records:[],metricCounts={projected_points:0,weekly_rank:0,broad_weekly_ecr_rank:0};
  for(const record of records)if(Object.hasOwn(metricCounts,record?.metric))metricCounts[record.metric]++;
  const lane=name=>({status:snapshot?.lanes?.[name]?.status||'UNAVAILABLE',reason:snapshot?.lanes?.[name]?.reason||null});
  let localStorageUsageEstimate={status:'UNAVAILABLE',reason:'LOCAL_STORAGE_UNAVAILABLE'};
  try{if(typeof localStorage!=='undefined'){let characters=0;const sizes=[];for(let i=0;i<localStorage.length;i++){const itemKey=localStorage.key(i),size=String(itemKey||'').length+String(localStorage.getItem(itemKey)||'').length;characters+=size;const safeKey=/^(?:v[0-9]+_|pitti[.])[-a-zA-Z0-9_.:]{1,100}$/.test(itemKey)?itemKey:'[REDACTED_KEY]';sizes.push({key:safeKey,characters:size});}localStorageUsageEstimate={status:'AVAILABLE',itemCount:localStorage.length,characters,upperBoundBytesUtf16:characters*2,topKeys:sizes.sort((a,b)=>b.characters-a.characters).slice(0,10)};}}catch{localStorageUsageEstimate={status:'UNAVAILABLE',reason:'LOCAL_STORAGE_MEASUREMENT_FAILED'}}
  const projectionOnly=snapshot?.persistence?.mode==='LOCAL_STORAGE_PROJECTION_ONLY'||snapshot?.lanes?.expertWeeklyRanks?.reason==='STORAGE_QUOTA_PROJECTION_ONLY'||snapshot?.lanes?.pittiSelectedWeeklyRanks?.reason==='STORAGE_QUOTA_PROJECTION_ONLY';
  return{snapshotPresent:!!snapshot,snapshotId:snapshot?.snapshotId||null,recordCount:records.length,metricCounts,lanes:{projections:lane('projections'),expertWeeklyRanks:lane('expertWeeklyRanks'),pittiSelectedWeeklyRanks:lane('pittiSelectedWeeklyRanks')},persistence:{mode:snapshot?.persistence?.mode||null,reason:snapshot?.persistence?.reason||null},retainedPriorRecords:Number(snapshot?.retainedPriorRecords)||0,localStorageUsageEstimate,quotaEvidence:{projectionOnly,reason:projectionOnly?'STORAGE_QUOTA_PROJECTION_ONLY':null}};
}
function startSitCompletionDiagnostic({season,week}={}){
  const context=typeof lastDraftContext==='undefined'?null:lastDraftContext,seasonState=context?.season,rows=Array.isArray(context?.seasonRows)?context.seasonRows:[],optimizer=globalThis.PittiLineupStartSitV2;
  if(!seasonState||!rows.length||!optimizer)return{status:'UNAVAILABLE',primaryIncompletionReason:!optimizer?'START_SIT_MODULE_MISSING':!seasonState?'SEASON_STATE_UNAVAILABLE':'ROSTER_ROWS_UNAVAILABLE'};
  const opening=seasonState.openingRound&&seasonOpeningLineup(seasonState,rows);
  if(opening?.message)return{status:'UNAVAILABLE',primaryIncompletionReason:opening.bye?'PLAYOFF_BYE':'WEEKLY_LINEUP_UNCONFIRMED'};
  const starterGeometry=(opening?.positions||seasonState.league?.roster_positions||[]).map((slot,index)=>({slot:String(slot).replace('WRRB_FLEX','W/R').replace('REC_FLEX','W/T').replace('DEF','DST'),playerId:String((opening?.slots||seasonState.my_roster?.starters)?.[index]||'')})).filter(row=>['QB','RB','WR','TE','FLEX','W/R','W/T','SUPER_FLEX'].includes(row.slot)),slots=starterGeometry.map(row=>row.slot),active=rows.filter(row=>!['RESERVE','IR','TAXI'].includes(row.seasonStatus)),weeklyValues=seasonWeeklyEvidenceValueMap(active,seasonState,week),values=weeklyValues.values,weekly=store.get(globalThis.PittiWeeklyEvidenceV2?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null),asOf=weekly?.lastSuccessAt?(Number.isFinite(weekly.lastSuccessAt)&&Number.isFinite(new Date(weekly.lastSuccessAt).getTime())?new Date(weekly.lastSuccessAt).toISOString():null):null,evidence=optimizer.adaptEvidence({week,scoring:'HALF_PPR',source:'FantasyPros weekly projection + selected PITTI weekly ranks',as_of:asOf,players:values},{week,now:Date.now()}),result=optimizer.evaluate({roster:active,evidence,week,slots,currentAssignments:starterGeometry.map((row,slotIndex)=>({...row,slotIndex})),now:Date.now()}),skill=active.filter(row=>WEEKLY_PROJECTION_POSITIONS.includes(String(row.p?.pos||'').toUpperCase())),missingProjection=skill.filter(row=>values[String(row.p?.id)]?.lineup_eligible!==false&&values[String(row.p?.id)]?.projection_status!=='VERIFIED'),missingRank=skill.filter(row=>values[String(row.p?.id)]?.lineup_eligible===true&&values[String(row.p?.id)]?.projection_available===true&&values[String(row.p?.id)]?.rank_available!==true),assignments=result?.lineup?.assignments||[],unfilledSlots=assignments.filter(row=>!row.player).map(row=>row.slot),optimizerComplete=result?.lineup?.complete===true,liveAuthority=seasonLiveAuthority(seasonState),consumerComplete=optimizerComplete&&liveAuthority;
  const primaryIncompletionReason=consumerComplete?null:result?.status==='UNAVAILABLE'?result.reason:!optimizerComplete?'UNFILLED_LEGAL_STARTER_SLOTS':!liveAuthority?'LIVE_SEASON_AUTHORITY_UNAVAILABLE':'UNKNOWN_INCOMPLETE_REASON';
  return{status:consumerComplete?'COMPLETE':'INCOMPLETE',optimizerStatus:result?.status||'UNAVAILABLE',optimizerReason:result?.reason||null,optimizerComplete,liveSeasonAuthority:liveAuthority,consumerComplete,primaryIncompletionReason,slots,filledSlotCount:assignments.filter(row=>row.player).length,unfilledSlots,activeSkillCount:skill.length,projectionUsableCount:skill.length-missingProjection.length,missingProjectionCount:missingProjection.length,missingProjectionPositions:Object.fromEntries(WEEKLY_PROJECTION_POSITIONS.map(position=>[position,missingProjection.filter(row=>row.p?.pos===position).length])),missingRankCount:missingRank.length};
}
async function runCanonicalGameContextDiagnostic({season,week}={}){
  const api=globalThis.PittiGameContextV1,path=`/api/nfl-week-context?season=${season}&week=${week}`;let httpStatus=null,upstreamStatus=null,failureType=null,snapshot;
  try{const response=await fetch(path,{cache:'no-store'});httpStatus=response.status;let data=null;try{data=await response.json()}catch{}upstreamStatus=Number.isInteger(data?.upstreamStatus)?data.upstreamStatus:null;failureType=typeof data?.failureType==='string'?data.failureType:null;snapshot=api&&(response.ok&&data)?api.buildSnapshot({...data,verifiedAt:Date.now()}):api?.failureSnapshot({season,week,httpStatus:response.status,reason:response.ok?'MALFORMED_JSON':failureType||'HTTP_ERROR',verifiedAt:Date.now()});}
  catch{snapshot=api?.failureSnapshot({season,week,reason:'FETCH_ERROR',verifiedAt:Date.now()});}
  if(!api||!snapshot)return{request:path,httpStatus,status:'UNAVAILABLE',validation:'GAME_CONTEXT_MODULE_MISSING',coverage:{sourceEvents:0,acceptedGames:0,acceptedTeams:0,storedGames:0},games:[],rejections:[]};
  const validation=api.validateSnapshot(snapshot,{season,week},Date.now()),games=(snapshot.games||[]).slice(0,32).map(game=>({eventId:game.eventId,homeTeam:game.homeTeam,awayTeam:game.awayTeam,opponents:{[game.homeTeam]:game.awayTeam,[game.awayTeam]:game.homeTeam},roof:game.roof,weatherStatus:game.weather?.status||'UNAVAILABLE',weatherReason:game.weather?.reason||null}));
  return{request:path,httpStatus,upstreamStatus,failureType,status:snapshot.status,validation:validation.ok?'PASS':validation.reason,coverage:{sourceEvents:snapshot.coverage?.sourceEvents||0,acceptedGames:snapshot.coverage?.acceptedGames||0,acceptedTeams:snapshot.coverage?.acceptedTeams||0,storedGames:snapshot.games?.length||0},games,rejections:(snapshot.rejections||[]).slice(0,32).map(row=>({eventId:row.eventId??null,reason:row.reason||'UNKNOWN',httpStatus:Number.isInteger(row.httpStatus)?row.httpStatus:null}))};
}
async function runPhysicalEvidenceLaneDiagnostic(){
  const season=Number(els.season.value.trim());let week=null,weekReason=null;
  try{week=await currentSleeperNflWeek(season)}catch(error){weekReason=error?.code||'CURRENT_WEEK_UNAVAILABLE'}
  const rankDirectory={},context={season,week,sleeperPlayers:lastDraftContext?.players},gamePromise=week?runCanonicalGameContextDiagnostic({season,week}):Promise.resolve({request:null,httpStatus:null,status:'UNAVAILABLE',validation:weekReason,coverage:{sourceEvents:0,acceptedGames:0,acceptedTeams:0,storedGames:0},games:[],rejections:[]}),settle=promise=>promise.then(value=>({status:'fulfilled',value}),reason=>({status:'rejected',reason}));
  // Mirror Production FantasyPros pressure by keeping the three four-request groups sequential:
  // projections -> broad ranks/identity metadata -> selected PITTI filters. The diagnostic still
  // continues after a degraded group so one physical run can distinguish rate-limit, storage and
  // selected-identity failures without creating an artificial eight-request burst.
  const projectionResult=await settle(runAuthenticatedWeeklyProjectionDiagnostic());
  const rankResult=week?await settle(runCurrentWeekRankDiagnostic({...context,directoryPayloadSink:rankDirectory})):{status:'fulfilled',value:{status:'UNAVAILABLE',reason:weekReason,positions:{}}};
  const selectedResult=week?await settle(runSelectedPittiPanelDiagnostic({...context,directoryPayloads:rankDirectory.payloads||{}})):{status:'fulfilled',value:{status:'UNAVAILABLE',reason:weekReason,positions:{}}};
  const gameResult=await settle(gamePromise),value=(result,fallback)=>result.status==='fulfilled'?result.value:fallback,weeklyProjections=sanitizedProjectionDiagnostic(value(projectionResult,{classification:'UNAVAILABLE',reason:'COLLECTION_FAILED',rows:[]})),expertRanks=value(rankResult,{status:'UNAVAILABLE',reason:'COLLECTION_FAILED',positions:{}}),selectedPittiPanel=value(selectedResult,{status:'UNAVAILABLE',reason:'COLLECTION_FAILED',positions:{}});
  return{schema:'pitti.physical-evidence-lanes-diagnostic.v2',appVersion:APP_VERSION,season,week,capturedAt:new Date().toISOString(),weeklyProjections,expertRanks,selectedPittiPanel,persistence:weeklyEvidencePersistenceDiagnostic(),requestRateLimit:{projections:Object.fromEntries(Object.entries(weeklyProjections.positions||{}).map(([position,row])=>[position,{httpStatus:row.httpStatus,retryAfterSeconds:row.retryAfterSeconds}])),broadExpertRanks:Object.fromEntries(Object.entries(expertRanks.positions||{}).map(([position,row])=>[position,{httpStatus:row.httpStatus,retryAfterSeconds:row.retryAfterSeconds}])),selectedPittiPanel:Object.fromEntries(Object.entries(selectedPittiPanel.positions||{}).map(([position,row])=>[position,{httpStatus:row.filteredRequestHttpStatus,retryAfterSeconds:row.retryAfterSeconds}]))},startSitCompletion:week?startSitCompletionDiagnostic({season,week}):{status:'UNAVAILABLE',primaryIncompletionReason:weekReason},canonicalGameContext:value(gameResult,{request:null,httpStatus:null,status:'UNAVAILABLE',validation:'COLLECTION_FAILED',coverage:{sourceEvents:0,acceptedGames:0,acceptedTeams:0,storedGames:0},games:[],rejections:[]}),secretSafety:{apiKeyIncluded:false,authorizationHeadersIncluded:false,rawProviderBodiesIncluded:false,cookiesIncluded:false,tokensIncluded:false}};
}
function formatPhysicalEvidenceLaneDiagnostic(report){return`PITTI PHYSICAL EVIDENCE-LANES DIAGNOSTIC\n${JSON.stringify(report,null,2)}`}
// Bounded RC4.227 diagnosis only: no evidence writes, no snapshot creation, no model changes.
let seasonAcquisitionAuditFlight=null,seasonAcquisitionAuditRetryAt=0;
function seasonMissingExpertDiagnostic(entry){
  const name=typeof entry==='string'?entry:entry?.name,id=String(entry?.id??'');
  return{id:/^\d+$/.test(id)?id:null,name:String(name||'UNKNOWN').slice(0,120),reason:typeof entry?.reason==='string'?entry.reason.slice(0,120):'DIRECTORY_ID_UNRESOLVED'};
}
function seasonAcquisitionHttpReason(response,error){
  const status=response?.status??error?.status;
  if(Number.isInteger(status)&&status>=400)return status>=500?'HTTP_5XX':`HTTP_${status}`;
  return ['NO_CREDENTIAL','TIMEOUT','NETWORK','MALFORMED_PAYLOAD'].includes(error?.code)?error.code:response?.bodyState==='INVALID_JSON'?'MALFORMED_PAYLOAD':error?'NETWORK':null;
}
function seasonAcquisitionDirectory(source,position,{season,week,now=Date.now()}){
  const directory=source?.directories?.[position];
  if(source?.schema!=='pitti.season-decision-sources.v1'||source.season!==season||source.week!==week||!Number.isFinite(source.verifiedAt)||source.verifiedAt>now||now-source.verifiedAt>3600000||directory?.position!==position||directory.season!==season||directory.week!==week||!Number.isFinite(directory.verifiedAt)||directory.verifiedAt>now||now-directory.verifiedAt>3600000)return[];
  const rows=(Array.isArray(directory.experts)?directory.experts:[]).filter(e=>/^\d+$/.test(String(e?.id))&&typeof e.name==='string'),names=new Map(),ids=new Map();
  for(const e of rows){const key=normalizedExpertName(e.name);names.set(key,(names.get(key)||0)+1);ids.set(String(e.id),(ids.get(String(e.id))||0)+1);}
  return rows.filter(e=>names.get(normalizedExpertName(e.name))===1&&ids.get(String(e.id))===1);
}
function seasonIndividualShapeDiagnostic(payload,{position,expert,season,week,sleeperPlayers}){
  const rows=Array.isArray(payload?.players)?payload.players:[],api=globalThis.PittiWeeklyEvidenceV2,index=api?.sleeperIndexes?.(sleeperPlayers||{}),names=payload?.expert_name,ids=names&&typeof names==='object'&&!Array.isArray(names)?Object.keys(names).filter(id=>/^\d+$/.test(id)):[];
  const count=predicate=>rows.filter(r=>r&&typeof r==='object'&&predicate(r)).length,rank=r=>Number(r?.rank_ecr),number=v=>v!=null&&String(v).trim()&&Number.isFinite(Number(v))?Number(v):null;
  const sourceTime=api?.sourceTime?.(payload||{},{season,verifiedAt:Date.now(),allowSeasonDateInference:true});
  return{season:number(payload?.season??payload?.year),week:number(payload?.week),position:['QB','RB','WR','TE'].includes(payload?.position??payload?.position_id)?payload.position??payload.position_id:null,scoring:['HALF','HALF_PPR','STD','PPR'].includes(payload?.scoring)?payload.scoring:null,rankingType:['weekly','overall','draft','ros'].includes(payload?.ranking_type_name)?payload.ranking_type_name:null,filters:/^\d+(?::\d+)*$/.test(String(payload?.filters))?String(payload.filters):null,totalExperts:number(payload?.total_experts),expertIds:ids.slice(0,20),exactExpertName:ids.length===1&&names[expert.id]===expert.name,sourceRows:rows.length,rankEcrCount:count(r=>Number.isInteger(rank(r))&&rank(r)>0),collapsedRankMinMaxCount:count(r=>Number(r.rank_min)===rank(r)&&Number(r.rank_max)===rank(r)),collapsedRankAveCount:count(r=>Number(r.rank_ave)===rank(r)),mappedRows:index?count(r=>api.mapFantasyProsPlayer(r,index).ok):0,updateFieldsPresent:['last_updated','updated','updated_at','as_of','date'].filter(k=>payload?.[k]!=null),responseSourcePublishedAt:sourceTime?.sourcePublishedAt||null,responseSourcePublishedDate:sourceTime?.sourcePublishedDate||null,directorySourceUpdatedAt:Number.isFinite(expert.sourceUpdatedAt)?expert.sourceUpdatedAt:null,existingStrictRejection:typeof globalThis.PittiSeasonDecisionV1?.individualPayloadReason==='function'?globalThis.PittiSeasonDecisionV1.individualPayloadReason(payload,{season,week,position,expertId:expert.id,expertName:expert.name,sourceUpdatedAt:expert.sourceUpdatedAt}):'DECISION_ENGINE_MODULE_UNAVAILABLE'};
}
async function runSeasonAcquisitionAudit(){
  if(seasonAcquisitionAuditFlight)return seasonAcquisitionAuditFlight;
  if(Date.now()<seasonAcquisitionAuditRetryAt)return{schema:'pitti.season-acquisition-audit.v1',status:'BACKOFF',retryAt:seasonAcquisitionAuditRetryAt};
  const flight=(async()=>{
    const season=Number(els.season.value.trim()),week=await currentSleeperNflWeek(season),context={season,week},report={schema:'pitti.season-acquisition-audit.v1',appVersion:APP_VERSION,...context,capturedAt:Date.now(),status:'DIAGNOSTIC_ONLY',expertAcquisition:{byPosition:{}},projectionAcquisition:{byPosition:{}},secretSafety:'ALLOWLIST_ONLY_NO_KEYS_HEADERS_TOKENS_OR_RAW_BODIES'};
    if(!els.apiKey?.value?.trim()){report.status='NO_CREDENTIAL';return report;}
    let source=null;try{source=await jf(`/api/season-decision-sources?season=${season}&week=${week}`,'Season Expert-Verzeichnis',12000);}catch{report.directoryFailure='DIRECTORY_ACQUISITION_FAILED';}
    let stopAll=false,stopExperts=false;
    for(const position of WEEKLY_PROJECTION_POSITIONS){
      const directory=seasonAcquisitionDirectory(source,position,context),required=SEASON_WEEKLY_SELECTED_EXPERTS[position],resolved=required.flatMap(name=>{const e=directory.find(e=>normalizedExpertName(e.name)===normalizedExpertName(name));return e?[e]:[];}),entry={identitySource:'QUALIFIED_CURRENT_SEASON_DIRECTORY',activeRequired:required.length,activeResolved:resolved.length,resolvedExperts:resolved.map(e=>({id:String(e.id),name:e.name})),missingExperts:required.filter(name=>!resolved.some(e=>normalizedExpertName(e.name)===normalizedExpertName(name))).map(seasonMissingExpertDiagnostic),requests:[]};report.expertAcquisition.byPosition[position]=entry;
      const expert=resolved[0];if(!expert||stopAll||stopExperts){entry.reason=!expert?'DIRECTORY_ID_UNRESOLVED':'BATCH_STOPPED';continue;}
      const request={expertId:String(expert.id),expertName:expert.name,httpStatus:null,retryAfterSeconds:null,result:'UNAVAILABLE',rejectionReason:null};entry.requests.push(request);
      try{const response=await fpProxyRequest(`/nfl/${season}/consensus-rankings?week=${week}&position=${position}&scoring=HALF&filters=${expert.id}&experts=show`,{timeoutMs:8000,preserveMalformed:true});request.httpStatus=response.status;request.retryAfterSeconds=diagnosticRetryAfter(response.retryAfterMs);request.rejectionReason=seasonAcquisitionHttpReason(response);if(!request.rejectionReason){Object.assign(request,seasonIndividualShapeDiagnostic(response.data,{...context,position,expert,sleeperPlayers:lastDraftContext?.players}));request.rejectionReason=request.existingStrictRejection;request.result=request.rejectionReason?'REJECTED_BY_EXISTING_CONTRACT':'STRICT_SHAPE_ACCEPTED_NOT_SNAPSHOT';}if(response.status===429){stopAll=true;seasonAcquisitionAuditRetryAt=Date.now()+Math.max(response.retryAfterMs||0,15*60000);}if([401,403].includes(response.status)){stopExperts=true;seasonAcquisitionAuditRetryAt=Math.max(seasonAcquisitionAuditRetryAt,Date.now()+3600000);}}
      catch(error){request.rejectionReason=seasonAcquisitionHttpReason(null,error);}await seasonUiYield();
    }
    let stopProjections=stopAll;
    for(const position of SEASON_PROJECTION_POSITIONS){
      const entry={primaryProvider:'FantasyPros',requestShape:'EXPLICIT_WEEK_POSITION_ROS_OMITTED',httpStatus:null,retryAfterSeconds:null,bodyState:null,sourceRows:0,numericRows:0,mappedRows:0,rejectionReason:stopProjections?'BATCH_STOPPED':null};report.projectionAcquisition.byPosition[position]=entry;if(stopProjections)continue;
      try{const response=await fpProxyRequest(`/nfl/${season}/projections?week=${week}&position=${position}`,{timeoutMs:8000,preserveMalformed:true});Object.assign(entry,{httpStatus:response.status,retryAfterSeconds:diagnosticRetryAfter(response.retryAfterMs),bodyState:response.bodyState||null,rejectionReason:seasonAcquisitionHttpReason(response)});if(!entry.rejectionReason){const summary=summarizeWeeklyProjectionPayload(response.data,{...context,position,status:response.status}),rows=Array.isArray(response.data?.players)?response.data.players:[],api=globalThis.PittiWeeklyEvidenceV2,index=api?.sleeperIndexes?.(lastDraftContext?.players||{});Object.assign(entry,{responseClassification:summary.result,sourceRows:summary.count,numericRows:summary.pointsHalfCount,identityRows:summary.identityCount,mappedRows:index?rows.filter(r=>api.mapFantasyProsPlayer(r,index).ok).length:0,rejectionReason:summary.reason||null,sourcePublishedAt:summary.sourceChronology?.sourcePublishedAt||null,sourcePublishedDate:summary.sourceChronology?.sourcePublishedDate||null});}if([401,403,429].includes(response.status)){stopProjections=true;seasonAcquisitionAuditRetryAt=Math.max(seasonAcquisitionAuditRetryAt,Date.now()+(response.status===429?Math.max(response.retryAfterMs||0,15*60000):3600000));}}
      catch(error){entry.rejectionReason=seasonAcquisitionHttpReason(null,error);}await seasonUiYield();
    }
    // RC4228 explicit-only route research; never publishes evidence.
    report.individualRankRouteResearch=await seasonIndividualRankRouteResearch({...context,source,blocked:stopAll||stopExperts||stopProjections});
    report.consensusFilterResearch=await seasonConsensusFilterResearch({...context,source,blocked:stopAll||stopExperts||stopProjections||report.individualRankRouteResearch.requests.some(r=>[401,403,429].includes(r.httpStatus))});
    seasonAcquisitionAuditRetryAt=Math.max(seasonAcquisitionAuditRetryAt,Date.now()+15*60000);
    return report;
  })();seasonAcquisitionAuditFlight=flight;try{return await flight;}finally{if(seasonAcquisitionAuditFlight===flight)seasonAcquisitionAuditFlight=null;}
}
// BEGIN RC4228 DIAGNOSTIC ONLY
// RC4230 consensus contract: https://api.fantasypros.com/public/v2/docs/
// Diagnostic only. Availability requires the documented included/excluded/last_update shape.
let seasonConsensusFilterRetryAt=0;
function seasonConsensusFilterShape(payload,{season,week}){
  const object=x=>x&&typeof x==='object'&&!Array.isArray(x),integer=x=>typeof x==='number'&&Number.isSafeInteger(x)?x:typeof x==='string'&&/^\d+$/.test(x)?Number(x):null;
  const names=payload?.expert_name,ids=object(names)?Object.keys(names):[],namesValid=object(names)&&ids.length<=2000&&ids.every(id=>/^\d+$/.test(id)&&typeof names[id]==='string'&&names[id].trim());
  const exactName=namesValid&&Object.hasOwn(names,'317')&&normalizedExpertName(names['317'])===normalizedExpertName('Justin Boone');
  const identityConflict=namesValid&&ids.some(id=>id==='317'?!exactName:normalizedExpertName(names[id])===normalizedExpertName('Justin Boone'));
  const normalizedPosition=v=>typeof v==='string'?v.trim().toUpperCase():null,canonicalSeason=integer(payload?.season??payload?.year),canonicalPosition=normalizedPosition(payload?.position??payload?.position_id);
  const contextProven=canonicalSeason===season&&integer(payload?.week)===week&&canonicalPosition==='QB'&&payload?.scoring==='HALF'&&payload?.ranking_type_name==='weekly'&&(!Object.hasOwn(payload,'year')||integer(payload.year)===season)&&(!Object.hasOwn(payload,'position_id')||normalizedPosition(payload.position_id)==='QB');
  const api=globalThis.PittiWeeklyEvidenceV2,now=Date.now(),time=api?.sourceTime?.(payload||{},{season,verifiedAt:now,allowSeasonDateInference:true});
  const parsed=time?.sourcePublishedAt?Date.parse(time.sourcePublishedAt):time?.sourcePublishedDate?Date.parse(time.sourcePublishedDate):NaN,stamp=integer(payload?.last_updated_ts),epoch=stamp===null?NaN:stamp*1000;
  const sourceAt=Number.isFinite(parsed)?parsed:Number.isFinite(epoch)&&Math.abs(epoch)<=8640000000000000?epoch:NaN,age=now-sourceAt,chronologyConflict=Number.isFinite(parsed)&&Number.isFinite(epoch)&&(time?.sourcePublishedAt?Math.abs(parsed-epoch)>1000:Math.floor(parsed/86400000)!==Math.floor(epoch/86400000));
  const fresh=Number.isFinite(age)&&age>=0&&age<=36*3600000&&!chronologyConflict;
  const availability=payload?.experts_available,list=x=>Array.isArray(x)&&x.length<=2000&&x.every(n=>Number.isSafeInteger(n)&&n>0)&&new Set(x).size===x.length;
  const availabilityLists=object(availability)&&list(availability.included)&&list(availability.excluded)&&(!Object.hasOwn(availability,'ineligible')||list(availability.ineligible));
  const all=availabilityLists?[...availability.included,...availability.excluded,...(availability.ineligible||[])]:[];
  const availabilityAge=now-integer(availability?.last_update)*1000;
  const availabilityValid=!!availabilityLists&&Number.isSafeInteger(availability.total)&&availability.total===all.length&&new Set(all).size===all.length&&integer(availability.last_update)!==null&&availabilityAge>=0&&availabilityAge<=36*3600000;
  const filters=payload?.filters,filterExact=(typeof filters==='string'||typeof filters==='number')&&String(filters)==='317',filterKnown=filters==null||(typeof filters==='number'&&Number.isSafeInteger(filters)&&filters>0)||(typeof filters==='string'&&/^\d+(?::\d+)*$/.test(filters));
  const rows=Array.isArray(payload?.players)?payload.players:[],index=api?.sleeperIndexes?.(lastDraftContext?.players||{}),mapped=new Set();let numericRows=0;
  for(const row of rows.slice(0,2000)){if(row&&typeof row==='object'&&(row.position_id??row.player_position_id)==='QB'&&Number.isInteger(Number(row.rank_ecr))&&Number(row.rank_ecr)>0){numericRows++;const m=index?api.mapFantasyProsPlayer(row,index):null;if(m?.ok&&m.player.position==='QB')mapped.add(m.player.id);}}
  const sufficient=rows.length<=2000&&numericRows>=24&&mapped.size>=24*.7&&mapped.size>=numericRows*.7;
  const strict=globalThis.PittiSeasonDecisionV1?.individualPayloadReason?.(payload,{season,week,position:'QB',expertId:'317',expertName:'Justin Boone',sourceUpdatedAt:sourceAt,now})??(typeof globalThis.PittiSeasonDecisionV1?.individualPayloadReason==='function'?null:'DECISION_ENGINE_MODULE_UNAVAILABLE');
  return {season:canonicalSeason,week:integer(payload?.week),position:canonicalPosition==='QB'?'QB':null,scoring:payload?.scoring==='HALF'?'HALF':null,rankingType:payload?.ranking_type_name==='weekly'?'weekly':null,metadataValid:(names===undefined||namesValid)&&integer(payload?.total_experts)!==null&&integer(payload?.total_experts)>=0,contextProven,chronologyStatus:chronologyConflict?'CONFLICT':!Number.isFinite(age)?'MISSING_OR_UNPARSABLE':age<0?'FUTURE':fresh?'FRESH':'STALE',sourceDate:Number.isFinite(sourceAt)?new Date(sourceAt).toISOString().slice(0,10):null,filtersEcho:filterExact?'317':filters==null?'ABSENT_OR_NULL':filterKnown?'OTHER_IDS':'UNKNOWN',filterKnown,totalExperts:integer(payload?.total_experts),containsRequestedExpert317:namesValid&&Object.hasOwn(names,'317'),exactNormalizedJustinBoone:!!exactName,individualIdentityBound:!!exactName&&ids.length===1,identityConflict:!!identityConflict,namesValid:!!namesValid,expertPub317Present:object(payload?.expert_pub)&&Object.hasOwn(payload.expert_pub,'317'),availabilityMetadataPresent:payload!=null&&Object.hasOwn(payload,'experts_available'),availabilityValid,availabilityContains317:availabilityValid?availability.included.includes(317):null,availabilityExcluded317:availabilityValid?availability.excluded.includes(317)||(availability.ineligible||[]).includes(317):null,sourceRows:rows.length,numericRows,mappedRows:mapped.size,sufficientDepthAndMapping:sufficient,existingStrictRejection:strict,strictAccepted:false,adapterImplemented:false};
}
async function seasonConsensusFilterResearch({season,week,source,blocked=false}){
  const result={schema:'pitti.consensus-filter-research.v1',status:'DIAGNOSTIC_ONLY',season,week,position:'QB',scoring:'HALF',requestedExpertId:'317',strictAccepted:false,adapterImplemented:false,outcome:'AMBIGUOUS',requests:[]};
  if(blocked||Date.now()<seasonConsensusFilterRetryAt){result.reason='BATCH_STOPPED_OR_BACKOFF';return result;}
  const identity=seasonIndividualDiagnosticDirectoryIdentity(source,{season,week});
  if(identity==='CONFLICT'){result.reason='DIRECTORY_IDENTITY_CONFLICT';return result;}
  seasonConsensusFilterRetryAt=Date.now()+15*60000;
  for(const candidate of ['AVAILABILITY','FILTERED_317']){
    const entry={candidate,httpStatus:null,bodyState:null};result.requests.push(entry);
    try{
      const suffix=candidate==='AVAILABILITY'?'experts=available':'filters=317&experts=show';
      const response=await fpProxyRequest(`/nfl/${season}/consensus-rankings?week=${week}&position=QB&scoring=HALF&${suffix}`,{timeoutMs:8000,preserveMalformed:true});
      entry.httpStatus=Number.isInteger(response.status)?response.status:null;entry.bodyState=['JSON','INVALID_JSON','EMPTY'].includes(response.bodyState)?response.bodyState:'UNKNOWN';
      entry.rejectionReason=seasonAcquisitionHttpReason(response);entry.retryAfterSeconds=diagnosticRetryAfter(response.retryAfterMs);
      if(response.status===200&&entry.bodyState==='JSON')Object.assign(entry,seasonConsensusFilterShape(response.data,{season,week}));
      if([401,403,429].includes(response.status)){seasonConsensusFilterRetryAt=Math.max(seasonConsensusFilterRetryAt,Date.now()+Math.max(response.retryAfterMs||0,response.status===429?15*60000:3600000));break;}
    }catch(error){entry.rejectionReason=seasonAcquisitionHttpReason(null,error);break;}
    await seasonUiYield();
  }
  const [available,filtered]=result.requests,valid=r=>r?.httpStatus===200&&r.bodyState==='JSON'&&!r.rejectionReason&&r.contextProven&&r.metadataValid&&r.chronologyStatus==='FRESH'&&!r.identityConflict;
  if(!valid(available)||!valid(filtered)||!available.availabilityValid)return result;
  if(filtered.availabilityMetadataPresent&&(!filtered.availabilityValid||filtered.availabilityContains317!==available.availabilityContains317))return result;
  const bound=filtered.filtersEcho==='317'&&filtered.totalExperts===1&&filtered.individualIdentityBound;
  if(!available.availabilityContains317){
    if(!filtered.filterKnown)return result;
    if(filtered.containsRequestedExpert317||filtered.filtersEcho==='317'||available.containsRequestedExpert317)return result;
    if(identity==='MATCH')result.outcome='EXPERT_NOT_AVAILABLE_FOR_CONTEXT';
  }else if(bound&&filtered.sufficientDepthAndMapping&&filtered.existingStrictRejection===null)result.outcome='EXACT_INDIVIDUAL_FILTER';
  else if(filtered.filtersEcho!=='317'&&filtered.totalExperts>1&&!filtered.individualIdentityBound&&filtered.sufficientDepthAndMapping)result.outcome='FILTER_NOT_HONORED';
  return result;
}
// RC4229 nested route shape research: no evidence publication or adapter.
// RC4230 configured diagnostic target; directory is corroboration, never an acquisition prerequisite.
function seasonIndividualDiagnosticDirectoryIdentity(source,{season,week,now=Date.now()}){
  const directory=source?.directories?.QB;
  if(source?.schema!=='pitti.season-decision-sources.v1'||source.season!==season||source.week!==week||!Number.isFinite(source.verifiedAt)||source.verifiedAt>now||now-source.verifiedAt>3600000||directory?.position!=='QB'||directory.season!==season||directory.week!==week||!Number.isFinite(directory.verifiedAt)||directory.verifiedAt>now||now-directory.verifiedAt>3600000)return 'UNRESOLVED';
  const targetName=normalizedExpertName('Justin Boone');
  let match=false;
  // Inspect qualified raw rows BEFORE normal directory uniqueness filtering.
  for(const row of Array.isArray(directory.experts)?directory.experts:[]){
    const id=String(row?.id??''),name=typeof row?.name==='string'?row.name.trim():'';
    if(!/^\d+$/.test(id)||!name)continue;
    const normalizedName=normalizedExpertName(name);
    if((id==='317'&&normalizedName!==targetName)||(normalizedName===targetName&&id!=='317'))return 'CONFLICT';
    if(id==='317'&&normalizedName===targetName)match=true;
  }
  return match?'MATCH':'UNRESOLVED';
}
let seasonIndividualRouteRetryAt=0;
async function seasonIndividualRankRouteResearch({season,week,source,blocked=false}){
  const directoryIdentityStatus=seasonIndividualDiagnosticDirectoryIdentity(source,{season,week});
  const result={identityBasis:'CONFIGURED_DIAGNOSTIC_TARGET',directoryIdentityStatus,directoryIdentityProven:directoryIdentityStatus==='MATCH',strictAccepted:false,secretSafety:'ALLOWLIST_ONLY_NO_KEYS_HEADERS_TOKENS_OR_RAW_BODIES',schema:'pitti.individual-rank-route-research.v2',status:'DIAGNOSTIC_ONLY',requestedExpertId:'317',requestedExpertName:'Justin Boone',position:'QB',requests:[],adapterImplemented:false,outcome:'FILTERED_CONTEXT_AMBIGUOUS'};
  if(blocked||Date.now()<seasonIndividualRouteRetryAt){result.reason='BATCH_STOPPED_OR_BACKOFF';return result;}
  if(directoryIdentityStatus==='CONFLICT'){result.reason='DIRECTORY_IDENTITY_CONFLICT';return result;}
  // Reserve backoff before awaiting: even concurrent explicit calls cannot multiply probes.
  seasonIndividualRouteRetryAt=Date.now()+15*60000;
  for(const candidate of ['UNFILTERED_CONTROL','FILTERED_317']){
    const request={candidate,httpStatus:null,retryAfterSeconds:null,bodyState:'NO_RESPONSE',rejectionReason:null};result.requests.push(request);
    try{
      const filter=candidate==='FILTERED_317'?'&filters=317':'';
      const response=await fpProxyRequest(`/nfl/${season}/rankings?week=${week}${filter}&range=true&rankstats=true`,{timeoutMs:8000,preserveMalformed:true});
      request.httpStatus=Number.isInteger(response.status)?response.status:null;request.retryAfterSeconds=diagnosticRetryAfter(response.retryAfterMs);
      request.bodyState=['JSON','INVALID_JSON','EMPTY'].includes(response.bodyState)?response.bodyState:'UNKNOWN';
      Object.assign(request,seasonIndividualRankRouteShape(response.data,{season,week}));
      request.rejectionReason=seasonAcquisitionHttpReason(response)||request.rejectionReason;
      if([401,403,429].includes(response.status)){
        seasonIndividualRouteRetryAt=Math.max(seasonIndividualRouteRetryAt,Date.now()+Math.max(response.retryAfterMs||0,response.status===429?15*60000:3600000));break;
      }
    }catch(error){request.rejectionReason=seasonAcquisitionHttpReason(null,error);break;}
    await seasonUiYield();
  }
  const [control,filtered]=result.requests;
  if(control?.httpStatus===200&&control.bodyState==='JSON'&&control.contextProven&&control.expectedContextAbsent&&filtered?.httpStatus===200&&filtered.bodyState==='JSON')result.outcome='EXPECTED_CONTEXT_NOT_ADVERTISED';
  else if(control?.httpStatus===200&&control.contextProven&&control.metadataUnambiguous&&!control.expert317Present)result.outcome='EXPERT_NOT_ADVERTISED_FOR_CONTEXT';
  else if(control?.httpStatus===200&&control.contextProven&&control.metadataUnambiguous&&control.expert317Present&&filtered?.httpStatus===200&&filtered.bodyState==='JSON'&&filtered.playersArrayPresent&&!['MALFORMED_PAYLOAD','HTTP_200'].includes(filtered.rejectionReason)){
    // Empty canonical responses have no rank rows: use the same-context control only for
    // negative availability proof, never for a positive candidate or row freshness.
    // Missing row chronology remains visible and inconclusive, including empty results.
    const canonicalEmptyProof=result.directoryIdentityProven&&control.bodyState==='JSON'&&control.playersArrayPresent&&control.metadataTopologyComplete&&control.expertCountConsistent&&control.availabilityRankContextProven&&control.canonicalAvailabilityContext&&filtered.canonicalAvailabilityContext&&filtered.expert317Present&&control.relevantExpertCount===filtered.relevantExpertCount&&JSON.stringify(control.expertMetadataPaths)===JSON.stringify(filtered.expertMetadataPaths)&&control.freshChronology;
    if(filtered.playersCount===0&&filtered.contextProven&&filtered.metadataUnambiguous&&filtered.expertCountConsistent&&filtered.metadataTopologyComplete&&filtered.freshChronology&&(filtered.canonicalAvailabilityContext?canonicalEmptyProof:filtered.expert317Only))result.outcome='FILTERED_RESPONSE_EMPTY_OR_UNUSABLE';
    else if(filtered.contextProven&&filtered.metadataUnambiguous&&filtered.expert317Only&&filtered.expertCountConsistent&&filtered.rankContextProven){
      if(filtered.numericRows===0&&filtered.metadataTopologyComplete&&(!filtered.canonicalAvailabilityContext||(filtered.freshChronology&&filtered.rankTopologyComplete&&result.directoryIdentityProven)))result.outcome='FILTERED_RESPONSE_EMPTY_OR_UNUSABLE';
      else if(filtered.sufficientDepthAndMapping&&filtered.freshChronology&&(!filtered.canonicalAvailabilityContext||filtered.availabilityRankContextProven))result.outcome='FILTERED_STRUCTURAL_CANDIDATE';
    }
  }
  if((control?.canonicalAvailabilityContext&&!control.availabilityRankContextProven)||result.requests.some(r=>r.topologyTruncated||(r.canonicalAvailabilityContext&&(!r.metadataTopologyComplete||r.canonicalTopologyConflict))))result.outcome='FILTERED_CONTEXT_AMBIGUOUS';
  return result;
}
function seasonIndividualRankRouteShape(payload,{season,week,position='QB',scoring='HALF'}){
  const integer=v=>typeof v==='number'&&Number.isSafeInteger(v)?v:typeof v==='string'&&/^\d{1,6}$/.test(v)?Number(v):null;
  const target=`WK${week}-${scoring}`,neutralPosition=['QB','K','DST'].includes(position),allowed=k=>/^(WK\d{1,2}-(STD|HALF|PPR)|STD|HALF|PPR|QB|RB|WR|TE|ALL|FLX|OP|K|DST|ECR|ECR_MIN|ECR_MAX|ECR_AVG|ECR_STD)$/.test(k);
  // Observational inventory; numeric wrappers never establish target context.
  function inventory(root,kind){
    const entries=[],profile={knownDimensionKeyCount:0,numericKeyCount:0,otherKeyCount:0,topologyTruncated:false};let nodes=0,malformed=false,numericWrappers=0;
    const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
    function walk(v,path,depth){
      if(++nodes>512||depth>5||entries.length>=64){profile.topologyTruncated=true;return;}
      const keys=object(v)?Object.keys(v):[];
      const numericMap=keys.length>0&&keys.every(k=>/^\d{1,6}$/.test(k))&&keys.every(k=>v[k]===true||v[k]===1);
      if(Array.isArray(v)||numericMap||!object(v)){
        if(!path.length){malformed=true;return;}
        if(kind==='expert'){
          const ids=Array.isArray(v)&&v.length<=2000?v.map(integer):numericMap&&keys.length<=2000?keys.map(integer):null;
          if(numericMap)profile.numericKeyCount+=Math.min(keys.length,2000);
          const valid=ids!==null&&ids.every(id=>id!==null&&id>0)&&new Set(ids).size===ids.length;
          entries.push({path:path.join('.'),validExpertCount:valid?ids.length:null,containsConfiguredExpert317:valid&&ids.includes(317)});if(!valid)malformed=true;
          if((Array.isArray(v)&&v.length>2000)||keys.length>2000)profile.topologyTruncated=true;
        }else{const valid=kind==='count'?integer(v)!==null&&integer(v)>=0:typeof v==='number'&&Number.isFinite(v);entries.push({path:path.join('.'),valid});if(!valid)malformed=true;}
        return;
      }
      if(keys.length>128){profile.topologyTruncated=true;return;}
      if(!keys.length&&path.length)malformed=true;
      for(const key of keys){if(allowed(key)){profile.knownDimensionKeyCount++;walk(v[key],[...path,key],depth+1);}else if(/^\d{1,6}$/.test(key)){profile.numericKeyCount++;numericWrappers++;walk(v[key],path,depth+1);}else profile.otherKeyCount++;}
    }
    if(object(root))walk(root,[],0);else malformed=true;
    return {entries,profile,complete:!malformed&&!profile.topologyTruncated&&profile.otherKeyCount===0&&numericWrappers===0};
  }
  const expertInventory=inventory(payload?.ecr_experts,'expert'),countInventory=inventory(payload?.experts,'count'),rankInventory=new Map();
  let topologyTruncated=expertInventory.profile.topologyTruncated||countInventory.profile.topologyTruncated;
  // Only documented dimension labels are traversed/exported; arbitrary key names never escape.
  function dimensions(root,dimension=target){const found=[];let visited=0,truncated=false;
    function walk(value,path,depth){if(++visited>512||depth>5){truncated=true;return;}if(path.includes(dimension)&&path.includes(position)){if(path.length!==2){truncated=true;return;}found.push({path,value});return;}
      if(!value||typeof value!=='object'||Array.isArray(value))return;const keys=Object.keys(value);if(keys.length>128){truncated=true;return;}for(const key of keys)if(allowed(key))walk(value[key],[...path,key],depth+1);
    }walk(root,[],0);return {found,truncated};
  }
  // Top-level season/week binds plain scoring dimensions. Never merge conflicting aliases.
  function contextualDimensions(root,availability=false){
    const nested=dimensions(root),plain=dimensions(root,scoring);
    const direct={found:[...nested.found,...plain.found],truncated:nested.truncated||plain.truncated};
    if(direct.found.length||!availability||!neutralPosition)return direct;
    const neutral=dimensions(root,'STD');
    return {found:neutral.found,truncated:direct.truncated||neutral.truncated};
  }
  const metadata=contextualDimensions(payload?.ecr_experts,true),counts=contextualDimensions(payload?.experts,true),rows=Array.isArray(payload?.players)?payload.players:[];
  let ids=null;if(metadata.found.length===1){const value=metadata.found[0].value;
    if(Array.isArray(value)&&value.length<=2000){const parsed=value.map(integer);if(parsed.every(v=>v!==null&&v>0)&&new Set(parsed).size===parsed.length)ids=parsed;}
    else if(value&&typeof value==='object'&&!Array.isArray(value)){const keys=Object.keys(value);if(keys.length>0&&keys.length<=2000&&keys.every(k=>integer(k)>0)&&keys.every(k=>value[k]===true||value[k]===1))ids=keys.map(integer);}
  }
  const api=globalThis.PittiWeeklyEvidenceV2,engine=globalThis.PittiSeasonDecisionV1,index=api?.sleeperIndexes?.(lastDraftContext?.players||{}),mapped=new Set(),paths=new Set(),metrics=new Set(),rowKeys=new Set();let numericRows=0,ambiguousRows=0,contextRows=0,rankTopologyComplete=true;
  for(const row of rows.slice(0,2000)){
    const observed=inventory(row?.rank?.ECR,'rank');topologyTruncated||=observed.profile.topologyTruncated;rankTopologyComplete&&=observed.complete&&!observed.entries.some(x=>x.path.split('.').some(k=>/^WK/.test(k)&&!k.startsWith(`WK${week}-`)));
    for(const path of new Set(observed.entries.map(x=>x.path))){if(!rankInventory.has(path)&&rankInventory.size>=64){topologyTruncated=true;continue;}rankInventory.set(path,(rankInventory.get(path)||0)+1);}
    for(const key of ['id','fpid','player_id','player_name','name','position_id','team_id','rank'])if(row&&Object.hasOwn(row,key))rowKeys.add(key);
    for(const key of ['ECR','ECR_MIN','ECR_MAX','ECR_AVG','ECR_STD'])if(row?.rank&&Object.hasOwn(row.rank,key))metrics.add(key);
    const ranks=contextualDimensions(row?.rank?.ECR);for(const x of ranks.found)paths.add(['rank','ECR',...x.path].join('.'));
    if(ranks.truncated||ranks.found.length!==1){if(ranks.found.length>1||ranks.truncated)ambiguousRows++;continue;}
    contextRows++;const rank=ranks.found[0].value;
    if(typeof rank!=='number'||!Number.isFinite(rank)||rank<=0)continue;numericRows++;
    // Diagnostic-only schema bridge; original mapping validator and all consuming lanes stay untouched.
    const m=index?api.mapFantasyProsPlayer({fpid:row.id??row.fpid??row.player_id,name:row.player_name??row.name,position_id:row.position_id,team_id:row.team_id},index):null;
    if(m?.ok&&m.player.position===position)mapped.add(m.player.id);
  }
  const normalizedSeason=integer(payload?.season),normalizedWeek=integer(payload?.week),contextProven=normalizedSeason===season&&normalizedWeek===week;
  const metadataUnambiguous=!metadata.truncated&&metadata.found.length===1&&ids!==null;
  const expertCountConsistent=!counts.truncated&&counts.found.length<=1&&(counts.found.length===0||integer(counts.found[0].value)===ids?.length);
  const chronology=api?.sourceTime?.(payload||{},{season,verifiedAt:Date.now(),allowSeasonDateInference:true});
  const time=chronology?.sourcePublishedAt?Date.parse(chronology.sourcePublishedAt):chronology?.sourcePublishedDate?Date.parse(chronology.sourcePublishedDate):NaN;
  const age=Date.now()-time,freshChronology=Number.isFinite(age)&&age>=0&&age<=36*3600000;
  const chronologyStatus=!Number.isFinite(age)?'MISSING_OR_UNPARSABLE':age<0?'FUTURE':freshChronology?'FRESH':'STALE';
  topologyTruncated||=rows.length>2000;
  const expectedPath=p=>[target,scoring,...(neutralPosition?['STD']:[])].some(d=>p===d+'.'+position||p===position+'.'+d);
  const ordinaryContext=p=>/^(WK\d{1,2}-(STD|HALF|PPR)|STD|HALF|PPR)\.(QB|RB|WR|TE|ALL|FLX|OP|K|DST)$/.test(p)||/^(QB|RB|WR|TE|ALL|FLX|OP|K|DST)\.(WK\d{1,2}-(STD|HALF|PPR)|STD|HALF|PPR)$/.test(p);
  const canonicalTopologyConflict=[...expertInventory.entries,...countInventory.entries].some(x=>!ordinaryContext(x.path)||x.path.split('.').some(k=>/^WK/.test(k)&&!k.startsWith(`WK${week}-`)))||counts.found.length===1&&metadata.found.length===1&&counts.found[0].path.join('.')!==metadata.found[0].path.join('.');
  const expectedContextAbsent=expertInventory.complete&&countInventory.complete&&[...expertInventory.entries,...countInventory.entries].every(x=>ordinaryContext(x.path))&&!expertInventory.entries.some(x=>expectedPath(x.path))&&!countInventory.entries.some(x=>expectedPath(x.path));
  const depth=engine?.POLICY?.depth?.[position],sufficientDepthAndMapping=Number.isInteger(depth)&&rows.length<=2000&&numericRows>=depth&&mapped.size>=depth*.7&&mapped.size>=numericRows*.7&&ambiguousRows===0;
  return {rankTopologyComplete,canonicalTopologyConflict,availabilityRankContextProven:contextProven&&rankTopologyComplete&&numericRows>0&&ambiguousRows===0,canonicalAvailabilityContext:metadata.found.length===1&&metadata.found[0].path.some(k=>['STD','HALF','PPR'].includes(k)),playersArrayPresent:Array.isArray(payload?.players),metadataTopologyComplete:expertInventory.complete&&countInventory.complete,availableExpertDimensionPaths:expertInventory.entries,availableCountDimensionPaths:countInventory.entries,availableRankDimensionPaths:[...rankInventory].map(([path,rows])=>({path,rows})),expertTopologyProfile:expertInventory.profile,countTopologyProfile:countInventory.profile,topologyTruncated,expectedContextAbsent,chronologyStatus,chronologyFields:['last_updated','updated','updated_at','as_of','date'].filter(k=>payload&&Object.hasOwn(payload,k)),season:normalizedSeason,week:normalizedWeek,topLevelKeys:['season','week','experts','players','ecr_experts'].filter(k=>payload&&Object.hasOwn(payload,k)),playersCount:rows.length,ecrExpertsExists:!!payload&&Object.hasOwn(payload,'ecr_experts'),expert317Present:ids?.includes(317)===true,expert317Only:ids?.length===1&&ids[0]===317,relevantExpertCount:ids?.length??null,expertMetadataPaths:metadata.found.slice(0,4).map(x=>['ecr_experts',...x.path].join('.')),playerRowKeys:[...rowKeys],rankMetricNames:[...metrics],rankDimensionPaths:[...paths].slice(0,4),numericRows,mappedRows:mapped.size,contextProven,metadataUnambiguous,expertCountConsistent,rankContextProven:rows.length>0&&contextRows===rows.length&&ambiguousRows===0,sufficientDepthAndMapping,freshChronology,strictAccepted:false,rejectionReason:contextProven?null:'FILTERED_CONTEXT_AMBIGUOUS'};
}
// END RC4228 DIAGNOSTIC ONLY
function slugifyExpert(name){
  return String(name||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}
async function loadPublicExpertDirectory(){
  try{
    const r=await fetch(`/api/fp-expert-directory?season=${encodeURIComponent(els.season.value.trim())}`,{cache:'no-store'});
    const data=await r.json();
    if(!r.ok)throw new Error(data?.error||`HTTP ${r.status}`);
    return Array.isArray(data.experts)?data.experts:[];
  }catch{return []}
}
async function fetchMultiSourceExpertRanking(expert){
  const r=await fetch(`/api/expert-ranking?name=${encodeURIComponent(expert.name)}&site=${encodeURIComponent(expert.site||'')}&season=${encodeURIComponent(els.season.value.trim())}&scoring=${encodeURIComponent(els.scoring.value)}`,{cache:'no-store'});
  const data=await r.json();
  if(!r.ok)throw new Error(data?.error||`HTTP ${r.status}`);
  if(!Array.isArray(data.players)||data.players.length<80)throw new Error(`${expert.name}: ${data.players?.length||0} Overall-Spieler – Quelle nicht vollständig genug.`);
  return data;
}

function arrays(v,d=0){if(d>5||v==null)return[];if(Array.isArray(v))return[v];if(typeof v!=='object')return[];return Object.values(v).flatMap(x=>arrays(x,d+1))}
function field(o,names){const keys=Object.keys(o||{});for(const n of names){const t=n.toLowerCase().replace(/[^a-z0-9]/g,'');const k=keys.find(x=>x.toLowerCase().replace(/[^a-z0-9]/g,'')===t);if(k&&o[k]!==''&&o[k]!=null)return o[k]}return null}
function extractExperts(payload){for(const rows of arrays(payload).sort((a,b)=>b.length-a.length)){const m=rows.map(row=>{const id=field(row,['expert_id','expertid','id']),name=field(row,['expert_name','expertname','name','full_name']),site=field(row,['source','site_name','sitename','site','affiliation','expert_source_name']);const accuracy=Number(field(row,['accuracy_draft_season','accuracy','draft_accuracy','accuracy_overall']));return id&&name?{id:String(id),name:String(name),site:String(site||''),accuracy:Number.isFinite(accuracy)?accuracy:null}:null}).filter(Boolean);if(m.length)return[...new Map(m.map(x=>[x.id,x])).values()]}return[]}

const DRAFT_POOL_LIMITS={QB:30,RB:90,WR:80,TE:30};

function parsePosRank(raw,pos){
  if(raw==null)return null;
  const s=String(raw).trim().toUpperCase();
  const m=s.match(new RegExp(`^${pos}(\\d+(?:\\.\\d+)?)$`))||s.match(/(\d+(?:\.\d+)?)/);
  const v=Number(m?.[1]);
  return Number.isFinite(v)&&v>0?v:null;
}
function confirmedSingleExpert(payload,expertId){
  const eid=String(expertId);
  const filters=String(payload?.filters??'').match(/\d+/g)||[];
  const total=Number(payload?.total_experts);
  const names=payload?.expert_name&&typeof payload.expert_name==='object'?payload.expert_name:{};
  const pubs=payload?.expert_pub&&typeof payload.expert_pub==='object'?payload.expert_pub:{};
  const explicitId=filters.includes(eid)||Object.prototype.hasOwnProperty.call(names,eid)||Object.prototype.hasOwnProperty.call(pubs,eid);
  return total===1&&explicitId;
}
function extractVerifiedOverall(payload,expertId){
  if(!confirmedSingleExpert(payload,expertId))return [];
  const rows=Array.isArray(payload?.players)?payload.players:[];
  return rows.map(row=>{
    const id=String(field(row,['player_id','playerid','id'])||'');
    const name=field(row,['player_name','playername','name','full_name']);
    const pos=String(field(row,['player_position_id','position_id','position','pos'])||'').toUpperCase().replace(/[0-9]/g,'');
    const rank=Number(field(row,['rank_ecr','rank','overall_rank']));
    const posRank=parsePosRank(field(row,['pos_rank','rank_ecr_pos','rank_position','position_rank']),pos);
    return id&&name&&['QB','RB','WR','TE'].includes(pos)&&Number.isFinite(rank)&&rank>0
      ?{id,name:String(name),pos,rank,posRank}
      :null;
  }).filter(Boolean);
}
function compareRanksFor(payload,expertId,scoring){
  const roots=payload?.rankings||{},want=String(scoring||'').toUpperCase();
  const aliases={
    HALF:['HALF','HALF_PPR','HALF-PPR','0.5PPR','0.5_PPR'],
    PPR:['PPR','FULL','FULL_PPR','FULL-PPR'],
    STD:['STD','STANDARD','NON_PPR','NON-PPR']
  };
  const keys=[scoring,want,...(aliases[want]||[])].filter(Boolean);
  let block=null;
  for(const k of keys){if(roots?.[k]&&typeof roots[k]==='object'){block=roots[k];break}}
  // Some Compare Players responses expose the scoring block directly or use a single
  // scoring key. Accept that only when unambiguous; never silently substitute another format.
  if(!block){
    const vals=Object.values(roots).filter(x=>x&&typeof x==='object'&&!Array.isArray(x));
    if(vals.length===1)block=vals[0];
  }
  const out={};
  for(const [pid,rows] of Object.entries(block||{})){
    const hit=(Array.isArray(rows)?rows:[]).find(x=>String(x?.expert_id)===String(expertId));
    const rank=Number(hit?.rank);
    if(Number.isFinite(rank)&&rank>0)out[String(pid)]=rank;
  }
  return out;
}
async function fetchVerifiedExpertOverall(expert){
  const season=els.season.value.trim(),scoring=encodeURIComponent(els.scoring.value),eid=encodeURIComponent(expert.id);
  const attempts=[
    // FantasyPros preseason/draft consensus: week 0, no explicit type is the canonical legacy form.
    `/nfl/${season}/consensus-rankings?position=ALL&scoring=${scoring}&week=0&filters=${eid}&experts=show`,
    `/nfl/${season}/consensus-rankings?position=ALL&scoring=${scoring}&week=0&type=PRESEASON&filters=${eid}&experts=show`,
    `/nfl/${season}/consensus-rankings?position=ALL&scoring=${scoring}&week=0&type=DRAFT&filters=${eid}&experts=show`
  ];
  const failures=[];
  for(const path of attempts){
    try{
      const data=await proxyCall(path);
      const rows=extractVerifiedOverall(data,expert.id);
      const verified=confirmedSingleExpert(data,expert.id);
      if(verified&&rows.length>=80)return {data,rows,path};
      failures.push(`ranking_type=${data?.ranking_type_name||data?.type||'?'} total_experts=${data?.total_experts??'?'} filters=${data?.filters??'leer'} rows=${rows.length}`);
    }catch(e){failures.push(e?.message||String(e))}
  }
  throw new Error(`${expert.name}: kein echter Einzel-Overall-Response. ${failures.join(' | ')}`);
}
async function validateExpertWithCompare(expert,rows){
  // Independent API cross-check: compare-players is positional, so compare against pos_rank.
  const scoring=els.scoring.value;
  const grouped={RB:[],WR:[],QB:[],TE:[]};
  for(const row of rows)if(grouped[row.pos]&&Number.isFinite(row.posRank))grouped[row.pos].push(row);
  const pos=['RB','WR','QB','TE'].find(p=>grouped[p].length>=3);
  if(!pos)return {ok:false,checked:0,reason:'Keine drei Spieler mit Positionsrang für Crosscheck.'};
  const sample=grouped[pos].sort((a,b)=>a.posRank-b.posRank).slice(0,3);
  const players=sample.map(x=>x.id).join(':');
  const path=`/nfl/compare-players?players=${players}&position=${pos}&year=${encodeURIComponent(els.season.value.trim())}&experts=${encodeURIComponent(expert.id)}&ranking_type=draft&details=all`;
  const data=await proxyCall(path);
  if(String(data?.position_id||'').toUpperCase()!==pos)
    return {ok:false,checked:0,reason:`Compare-Players meldete Position ${data?.position_id||'?'}.`};
  if(String(data?.ranking_type||'').toLowerCase()!=='draft')
    return {ok:false,checked:0,reason:`Compare-Players meldete Rankingtyp ${data?.ranking_type||'?'}.`};
  const actual=compareRanksFor(data,expert.id,scoring);
  let matched=0,checked=0;
  for(const row of sample){
    if(actual[row.id]==null)continue;
    checked++;
    if(Number(actual[row.id])===Number(row.posRank))matched++;
  }
  return {
    ok:checked>=2&&matched===checked,
    checked,matched,pos,
    expected:Object.fromEntries(sample.map(x=>[x.id,x.posRank])),
    actual
  };
}
function buildDraftCandidatePool(expertIds){
  const buckets={QB:new Map(),RB:new Map(),WR:new Map(),TE:new Map()};
  for(const eid of expertIds){
    const cache=rankCache[eid];
    if(!cache?.verifiedIndividual)continue;
    for(const [key,row] of Object.entries(cache.ranks||{})){
      if(!buckets[row.pos])continue;
      const cur=buckets[row.pos].get(key)||{key,name:row.name,pos:row.pos,ranks:[]};
      cur.ranks.push(Number(row.rank));
      buckets[row.pos].set(key,cur);
    }
  }
  const keep=new Set(),counts={};
  for(const [pos,limit] of Object.entries(DRAFT_POOL_LIMITS)){
    const list=[...buckets[pos].values()].map(x=>({
      ...x,
      best:Math.min(...x.ranks),
      mean:x.ranks.reduce((a,b)=>a+b,0)/x.ranks.length,
      mentions:x.ranks.length
    })).sort((a,b)=>a.best-b.best||a.mean-b.mean||b.mentions-a.mentions||a.name.localeCompare(b.name));
    const chosen=list.slice(0,limit);
    chosen.forEach(x=>keep.add(x.key));
    counts[pos]=chosen.length;
  }
  return {keep,counts,total:keep.size};
}
function extractRankRows(payload){
  for(const rows of arrays(payload).sort((a,b)=>b.length-a.length)){
    const m=rows.map(row=>{
      const name=field(row,['player_name','playername','name','full_name']);
      const rank=Number(field(row,['rank_ecr','overall_rank','expert_rank','rankexpert','rank']));
      let posRankRaw=field(row,['pos_rank','rank_ecr_pos','rank_position','position_rank','rank_pos','rank_pos_ecr']);
      if(typeof posRankRaw==='string'){const hit=posRankRaw.match(/(\d+(?:\.\d+)?)/);posRankRaw=hit?hit[1]:posRankRaw}
      const posRank=Number(posRankRaw);
      const pos=String(field(row,['player_position_id','position_id','position','pos'])||'').toUpperCase().replace(/[0-9]/g,'');
      return name&&Number.isFinite(rank)&&rank>0?{name:String(name),rank,posRank:Number.isFinite(posRank)&&posRank>0?posRank:null,pos}:null
    }).filter(Boolean);
    if(m.length)return m
  }
  return []
}
function filteredForExpert(payload,expertId){
  const ids=String(payload?.filters??'').match(/\d+/g)||[];
  const total=Number(payload?.total_experts);
  return ids.includes(String(expertId)) && (!Number.isFinite(total)||total===1);
}
function extractSingleExpertRows(payload,expertId){
  const filtered=filteredForExpert(payload,expertId);

  for(const rows of arrays(payload).sort((a,b)=>b.length-a.length)){
    const m=rows.map(row=>{
      const name=field(row,['player_name','playername','name','full_name']);
      if(!name)return null;

      const min=Number(field(row,['rank_min','min_rank','rankmin']));
      const max=Number(field(row,['rank_max','max_rank','rankmax']));
      const hasCollapsedRange=Number.isFinite(min)&&Number.isFinite(max)&&min>0&&Math.abs(min-max)<=.001;

      // Critical v9.0.6 fix:
      // rank_ecr is the consensus/ECR column, not necessarily the selected expert's rank.
      // When FantasyPros confirms a single-expert filter, only trust the collapsed
      // rank_min/rank_max value as the individual expert rank.
      let rank=null;
      if(filtered && hasCollapsedRange)rank=min;
      else if(!filtered && hasCollapsedRange)rank=min;
      else return null;

      let posRankRaw=field(row,['pos_rank','rank_ecr_pos','rank_position','position_rank','rank_pos','rank_pos_ecr']);
      if(typeof posRankRaw==='string'){
        const hit=posRankRaw.match(/(\d+(?:\.\d+)?)/);
        posRankRaw=hit?hit[1]:posRankRaw;
      }
      const posRank=Number(posRankRaw);
      const pos=String(field(row,['player_position_id','position_id','position','pos'])||'').toUpperCase().replace(/[0-9]/g,'');

      return {
        name:String(name),
        rank,
        posRank:Number.isFinite(posRank)&&posRank>0?posRank:null,
        pos,
        source:'expert-range'
      };
    }).filter(Boolean);

    if(m.length>=25)return m;
  }
  return [];
}

function derivePositionRanks(rows){
  const groups={QB:[],RB:[],WR:[],TE:[]};
  for(const row of rows){
    if(groups[row.pos])groups[row.pos].push(row);
  }
  const map={};
  for(const [pos,list] of Object.entries(groups)){
    list.sort((a,b)=>a.rank-b.rank).forEach((row,i)=>{
      map[norm(row.name)]={...row,pos,posRank:row.posRank||i+1};
    });
  }
  return map;
}
async function fetchExpertOverall(expertId){
  const season=els.season.value.trim(),
    scoring=encodeURIComponent(els.scoring.value),
    eid=encodeURIComponent(expertId);

  const attempts=[
    `/nfl/${season}/rankings?week=0&position=ALL&scoring=${scoring}&ranking_type=DRAFT&filters=${eid}&range=true&rankstats=true&experts=show`,
    `/nfl/${season}/rankings?week=0&position=ALL&scoring=${scoring}&type=DRAFT&filters=${eid}&range=true&rankstats=true&experts=show`,
    `/nfl/${season}/rankings?week=0&filters=${eid}&range=true&rankstats=true&experts=show`,
    `/nfl/${season}/consensus-rankings?position=ALL&scoring=${scoring}&type=DRAFT&filters=${eid}&experts=show`
  ];

  let last=null;
  for(const path of attempts){
    try{
      const data=await proxyCall(path);
      const rows=extractSingleExpertRows(data,expertId);
      if(rows.length)return rows;
    }catch(e){last=e}
  }
  if(last)throw last;
  throw new Error('FantasyPros lieferte kein verifizierbares Einzelranking für diesen Experten.');
}
async function fetchExpertPosition(expertId,pos){
  // Position ranks are derived from the verified overall list to avoid mixing in a consensus response.
  const rows=await fetchExpertOverall(expertId);
  return rows.filter(x=>x.pos===pos).sort((a,b)=>a.rank-b.rank).map((x,i)=>({...x,posRank:i+1}));
}

function extractPairwiseInvertedRows(payload,targetExpertId,referenceExpertId,referenceRows){
  const target=String(targetExpertId),ref=String(referenceExpertId);
  const ids=String(payload?.filters??'').match(/\d+/g)||[];
  const names=payload?.expert_name&&typeof payload.expert_name==='object'?payload.expert_name:{};
  const hasBoth=(ids.includes(target)&&ids.includes(ref))||(Object.prototype.hasOwnProperty.call(names,target)&&Object.prototype.hasOwnProperty.call(names,ref));
  if(Number(payload?.total_experts)!==2||!hasBoth)return [];
  const refMap=new Map(referenceRows.map(x=>[norm(x.name),Number(x.rank)]).filter(([,rank])=>Number.isFinite(rank)&&rank>0));
  const out=[];
  for(const row of Array.isArray(payload?.players)?payload.players:[]){
    const name=field(row,['player_name','playername','name','full_name']);
    const pos=String(field(row,['player_position_id','position_id','position','pos'])||'').toUpperCase().replace(/[0-9]/g,'');
    const min=Number(field(row,['rank_min','min_rank','rankmin']));
    const max=Number(field(row,['rank_max','max_rank','rankmax']));
    const rr=refMap.get(norm(name));
    if(!name||!['QB','RB','WR','TE'].includes(pos)||!Number.isFinite(rr)||!Number.isFinite(min)||!Number.isFinite(max)||min<=0||max<=0)continue;
    let rank=null;
    if(Math.abs(min-max)<=.001&&Math.abs(rr-min)<=.001)rank=rr;
    else if(Math.abs(rr-min)<=.001)rank=max;
    else if(Math.abs(rr-max)<=.001)rank=min;
    else continue;
    out.push({name:String(name),pos,rank,posRank:null,source:'pairwise-range-inversion',exact:true});
  }
  return out;
}
async function fetchExpertOverallPairwise(targetExpert,referenceExpert){
  const reference=await fetchVerifiedExpertOverall(referenceExpert);
  const referenceRows=reference.rows;
  const season=els.season.value.trim(),scoring=encodeURIComponent(els.scoring.value);
  const pair=encodeURIComponent(String(targetExpert.id)+':'+String(referenceExpert.id));
  const attempts=[
    `/nfl/${season}/consensus-rankings?position=ALL&scoring=${scoring}&type=DRAFT&filters=${pair}&experts=show`,
    `/nfl/${season}/rankings?week=0&position=ALL&scoring=${scoring}&filters=${pair}&range=true&rankstats=true&experts=show`
  ];
  const failures=[];
  for(const p of attempts){
    try{
      const data=await proxyCall(p);
      const rows=extractPairwiseInvertedRows(data,targetExpert.id,referenceExpert.id,referenceRows);
      if(rows.length<80){failures.push('pair rows '+rows.length);continue}
      // Independent positional cross-check on several target rows. Pairwise inversion is accepted
      // only when compare-players returns the same target expert ranks.
      const derived=derivePositionRanks(rows);
      const finalRows=Object.values(derived);
      const grouped={QB:[],RB:[],WR:[],TE:[]};for(const x of finalRows)grouped[x.pos]?.push(x);
      let checked=0,matched=0;
      for(const pos of ['RB','WR','QB','TE']){
        const sample=grouped[pos].sort((a,b)=>a.posRank-b.posRank).slice(0,Math.min(3,grouped[pos].length));if(!sample.length)continue;
        const idsByName=new Map((reference.data?.players||[]).map(x=>[norm(field(x,['player_name','playername','name','full_name'])),String(field(x,['player_id','playerid','id'])||'')]));
        const playerIds=sample.map(x=>idsByName.get(norm(x.name))).filter(Boolean).slice(0,4);
        if(!playerIds.length)continue;
        const cmp=await proxyCall(`/nfl/compare-players?players=${playerIds.join(':')}&position=${pos}&year=${season}&experts=${encodeURIComponent(String(targetExpert.id)+':'+String(referenceExpert.id))}&ranking_type=draft&details=all`);
        const actual=compareRanksFor(cmp,targetExpert.id,els.scoring.value);
        for(const x of sample){
          const pid=idsByName.get(norm(x.name));if(!pid||actual[pid]==null)continue;
          checked++;
          if(Number(actual[pid])===Number(x.posRank))matched++;
        }
      }
      const crosscheck={checked,matched,ok:checked>=2&&matched===checked};
      if(finalRows.length>=80&&crosscheck.ok)return {rows:finalRows,path:p,method:'PAIRWISE_RANGE_INVERSION',crosscheck};
      failures.push('compare crosscheck '+matched+'/'+checked);
    }catch(e){failures.push(e?.message||String(e))}
  }
  throw new Error(targetExpert.name+': Pairwise-API-Fallback fehlgeschlagen. '+failures.join(' | '));
}

function sourceMentionsSleeper(payload){
  const text=JSON.stringify(payload).toLowerCase();
  return text.includes('"sleeper"')||text.includes('sleeper adp')||text.includes('sleeper_adp');
}
function extractSleeperAdp(payload){
  const out={};
  for(const rows of arrays(payload).sort((a,b)=>b.length-a.length)){
    for(const row of rows){
      const name=field(row,['player_name','playername','name','full_name']);
      if(!name)continue;
      let raw=field(row,['sleeper_adp','adp_sleeper','sleeper']);
      if(raw==null){
        const source=String(field(row,['source','site','provider','platform','adp_source'])||'').toLowerCase();
        if(source.includes('sleeper'))raw=field(row,['adp','average_draft_position','rank_adp','avg_pick']);
      }
      const value=Number(String(raw??'').replace(',','.'));
      if(Number.isFinite(value)&&value>0)out[norm(name)]=value;
    }
    if(Object.keys(out).length>=50)return out;
  }
  return out;
}

function sleeperAdpValue(row){
  const stats=row?.stats||row?.projection||row?.projections||{};
  for(const raw of [
    field(row,['adp_half_ppr','adp_half','half_ppr_adp','adp_hppr','adp']),
    field(stats,['adp_half_ppr','adp_half','half_ppr_adp','adp_hppr','adp'])
  ]){
    const v=Number(String(raw??'').replace(',','.'));
    if(Number.isFinite(v)&&v>0)return v;
  }
  return null;
}
function sleeperProjectionName(row){
  return field(row,['player_name','full_name','name'])||
    [field(row,['first_name']),field(row,['last_name'])].filter(Boolean).join(' ')||
    field(row?.player||{},['full_name','player_name','name']);
}
async function loadSleeperAdpDirect(){
  const season=els.season.value.trim();
  try{
    const r=await fetch(`/api/sleeper-adp?season=${encodeURIComponent(season)}&format=half_ppr`,{cache:'no-store'});
    const data=await r.json();
    if(!r.ok)throw new Error(data?.error||`HTTP ${r.status}`);
    const values={};
    for(const row of data.players||[]){
      const v=Number(row.adp);
      if(row.name&&Number.isFinite(v)&&v>0&&v<999)values[norm(row.name)]=v;
    }
    if(Object.keys(values).length>=50){
      adp=values;
      adpMeta={source:'Sleeper Draft ADP (half-PPR)',updated:Date.now(),count:Object.keys(values).length};
      persist();
      return {ok:true,count:Object.keys(values).length};
    }
    return {ok:false,count:Object.keys(values).length,errors:['Sleeper lieferte zu wenige ADP-Werte.']};
  }catch(e){
    return {ok:false,count:0,errors:[e.message]};
  }
}

async function loadSleeperAdpFromFantasyPros(){
  const season=els.season.value.trim(),scoring=encodeURIComponent(els.scoring.value);
  const attempts=[
    `/nfl/${season}/consensus-rankings?position=ALL&scoring=${scoring}&type=ADP&source=SLEEPER`,
    `/nfl/${season}/consensus-rankings?position=ALL&scoring=${scoring}&ranking_type=ADP&source=SLEEPER`,
    `/nfl/${season}/consensus-rankings?position=ALL&scoring=${scoring}&type=ADP`,
    `/nfl/${season}/rankings?position=ALL&scoring=${scoring}&type=ADP&source=SLEEPER`
  ];
  const errors=[];
  for(const path of attempts){
    try{
      const data=await proxyCall(path);
      const values=extractSleeperAdp(data);
      if(Object.keys(values).length>=50 && (sourceMentionsSleeper(data)||path.includes('source=SLEEPER'))){
        adp=values;
        adpMeta={source:'FantasyPros / Sleeper',updated:Date.now(),count:Object.keys(values).length};
        persist();
        return {ok:true,count:Object.keys(values).length,path};
      }
    }catch(e){errors.push(e.message)}
  }
  return {ok:false,count:0,errors};
}


const PRESETS={
  standard:{name:'Standard',list:[['Pat Fitzmaurice',30],['Justin Boone',25],['Sean Koerner',20],['Andrew Erickson',15],['Derek Brown',10]],max:5},
  rb:{name:'RB',list:[['Pat Fitzmaurice',35],['Justin Boone',30],['Sean Koerner',20],['Andrew Erickson',15],['Derek Brown',10]],max:4},
  wr:{name:'WR',list:[['Matt Harmon',35],['Pat Fitzmaurice',30],['Justin Boone',20],['Andrew Erickson',15],['Derek Brown',10]],max:4},
  qb:{name:'QB',list:[['Pat Fitzmaurice',45],['Justin Boone',30],['Sean Koerner',25],['Andrew Erickson',15]],max:3},
  te:{name:'TE',list:[['Pat Fitzmaurice',40],['Justin Boone',25],['Andrew Erickson',20],['Derek Brown',15],['Sean Koerner',15]],max:4}
};
const DESIRED_EXPERT_POOL=['Pat Fitzmaurice','Justin Boone','Sean Koerner','Andrew Erickson','Derek Brown','Matt Harmon'];

function desiredExpertPoolHealth(){
  const rows=DESIRED_EXPERT_POOL.map(name=>{
    const e=findExpert(name),c=e?rankCache[e.id]:null;
    let status='unavailable';
    if(c?.duplicateOf)status='duplicate';
    else if(c?.verifiedIndividual&&c?.staleFallback)status='stale-fallback';
    else if(c?.verifiedIndividual)status='verified';
    else if(c?.error)status='unavailable';
    const source=c?.source||'none';
    const sourceUpdated=c?.sourceUpdated||'';
    const refreshed=Number(c?.updated||0);
    return{name,id:e?.id||null,status,source,sourceUpdated,refreshed,error:c?.error||'',counts:c?.counts||{}};
  });
  // Strict health semantics: stale fallback is usable computation evidence, but not current verification.
  const verified=rows.filter(x=>x.status==='verified').length;
  const stale=rows.filter(x=>x.status==='stale-fallback').length;
  const usable=verified+stale;
  return{verified,stale,usable,total:rows.length,degraded:verified<rows.length,rows};
}
function expertHealthDetailLine(row){
  const status=row.status==='verified'?'VERIFIED':row.status==='stale-fallback'?'STALE-FALLBACK':row.status==='duplicate'?'DUPLICATE':'UNAVAILABLE';
  const refreshed=row.refreshed?new Date(row.refreshed).toLocaleString('de-DE'):'';
  const times=[row.sourceUpdated?`Quelle ${row.sourceUpdated}`:'',refreshed?`lokal ${refreshed}`:''].filter(Boolean).join(' · ');
  return`${row.name}: ${status} · ${row.source||'keine Quelle'}${times?` · ${times}`:''}${row.error?` · ${row.error}`:''}`;
}
function embeddedPanelExpertNames(pid){
  const panel=panels[pid]||{};
  if(!panel.shadow)return[];
  const names=new Set();
  for(const row of Object.values(panelRanks[pid]||{}))for(const x of (row?.individual||[]))if(x?.expertName&&Number.isFinite(Number(x.rank)))names.add(x.expertName);
  return[...names];
}
function panelIndividualVerificationLine(pid){
  const panel=panels[pid]||{},embedded=embeddedPanelExpertNames(pid);
  if(panel.shadow)return `${panel.name||pid}: ${embedded.length}/${embedded.length} eingebettet`;
  const ids=Object.keys(panel.members||{}).filter(eid=>rankCache[eid]?.verifiedIndividual&&!rankCache[eid]?.duplicateOf);
  return `${panel.name||pid}: ${ids.length}/${Object.keys(panel.members||{}).length}`;
}
function activePanelSourceLines(usedPanelIds){
  const out=[];
  for(const pid of usedPanelIds){
    const panel=panels[pid]||{},embedded=embeddedPanelExpertNames(pid);
    if(panel.shadow&&embedded.length){
      const boardSource=panel.source||globalThis.PITTI_EXPERT_V2?.source||'eingebettetes Expert-Board';
      out.push(...embedded.map(name=>`${name}: ${boardSource} (eingebettet)`));continue;
    }
    for(const eid of Object.keys(panel.members||{})){
      const row=rankCache[eid];if(!row?.verifiedIndividual)continue;
      out.push(`${row.expertName}: ${row.source||'verifiziert'}${row.sourceScoring?` [${row.sourceScoring}${row.sourceContextVerified?' ✓':' ?'}]`:''}${row.sourceUpdated?` (${row.sourceUpdated})`:''}`);
    }
  }
  return[...new Set(out)];
}
function effectivePanelHealthLine(pos){
  const pid=panelFor(pos),panel=panels[pid]||{},embedded=embeddedPanelExpertNames(pid);
  if(panel.shadow)return `${pos}: ${embedded.length?embedded.join(' + '):'keine eingebetteten Einzelränge'} | ${panel.name||'eingebettetes Expert-Board'}`;
  const members=Object.entries(panel.members||{}).filter(([eid])=>rankCache[eid]?.verifiedIndividual&&!rankCache[eid]?.duplicateOf);
  const total=members.reduce((sum,[,w])=>sum+Number(w||0),0);
  const effective=members.map(([eid,w])=>{
    const name=rankCache[eid]?.expertName||experts.find(e=>String(e.id)===String(eid))?.name||eid;
    const pct=total?Math.round(Number(w||0)/total*100):0;
    const stale=rankCache[eid]?.staleFallback?' [STALE]':'';
    return`${name} ${pct}%${stale}`;
  });
  const preset=PRESETS[pid];
  const priority=preset?preset.list.map(([name,w])=>`${name} ${w}`).join(' > '):'';
  return`${pos}: ${effective.join(' + ')||'keine'}${priority?` | Soll-Priorität (max ${preset.max}): ${priority}`:''}`;
}
function activePanelHealthState(){
  const positions=['QB','RB','WR','TE'],details=[],embeddedExperts=new Set(),embeddedPositions=[],livePositions=[];
  let degraded=false;
  for(const pos of positions){
    const pid=panelFor(pos),panel=panels[pid]||{};
    if(panel.shadow){
      const names=embeddedPanelExpertNames(pid);names.forEach(n=>embeddedExperts.add(n));embeddedPositions.push(pos);
      const ok=names.length>0&&Object.keys(panelRanks[pid]||{}).length>0;
      if(!ok)degraded=true;
      details.push({pos,pid,kind:'embedded',ok,count:names.length,target:names.length,stale:false});
      continue;
    }
    livePositions.push(pos);
    const configured=Object.entries(panel.members||{});
    const usable=configured.filter(([eid])=>rankCache[eid]?.verifiedIndividual&&!rankCache[eid]?.duplicateOf);
    const stale=usable.some(([eid])=>rankCache[eid]?.staleFallback);
    const target=PRESETS[pid]?.max??configured.length;
    const ok=usable.length>=target&&target>0&&!stale;
    if(!ok)degraded=true;
    details.push({pos,pid,kind:'live',ok,count:usable.length,target,stale});
  }
  const mode=embeddedPositions.length===4?'embedded':embeddedPositions.length?'hybrid':'live';
  return{degraded,mode,details,embeddedExperts:[...embeddedExperts],embeddedPositions,livePositions};
}
function activePanelHealthSummaryText(){
  const h=activePanelHealthState();
  if(h.mode==='embedded')return`aktive eingebettete Expertenstimmen ${h.embeddedExperts.length}`;
  const bad=h.details.filter(x=>!x.ok).map(x=>`${x.pos} ${x.count}/${x.target}${x.stale?' stale':''}`);
  if(h.mode==='hybrid')return`aktive Panels ${h.degraded?'DEGRADED':'OK'} · v2 ${h.embeddedPositions.join('/')} + live ${h.livePositions.join('/')}${bad.length?` · ${bad.join(', ')}`:''}`;
  return`aktive Live-Panels ${h.degraded?'DEGRADED':'OK'}${bad.length?` · ${bad.join(', ')}`:''}`;
}
function activePanelSourceSummary(){
  const h=activePanelHealthState();
  if(h.mode==='embedded')return'eingebettete positionsspezifische Expert-Boards; Live-Multi-Source-Pipeline nur Refresh/Diagnose';
  if(h.mode==='hybrid')return`Hybrid: Expert-v2 Frozen Board (${h.embeddedPositions.join('/')}) + verifizierte Live-Multi-Source-Pipeline (${h.livePositions.join('/')})`;
  return'automatische Multi-Source-Pipeline (vollständige öffentliche Einzelrankings; Vergleichsseiten nur Kontrolle)';
}
function activePanelWeightSummary(){
  const h=activePanelHealthState();
  if(h.mode==='embedded')return'im gewählten eingebetteten Expert-Board eingefrorene effektive Gewichte; keine Live-Neunormierung';
  if(h.mode==='hybrid')return'Expert-v2-Positionen nutzen eingefrorene effektive Gewichte; Live-Positionen normieren auf tatsächlich verfügbare verifizierte Experten';
  return'pro Spieler automatisch auf die tatsächlich verfügbaren verifizierten Experten normiert';
}

function findExpert(name){const n=norm(name);return experts.find(e=>norm(e.name)===n)||experts.find(e=>name.toLowerCase().split(/\s+/).filter(x=>x.length>2).every(p=>e.name.toLowerCase().includes(p)))}
function presetCandidateIds(){
  return [...new Set(Object.values(PRESETS).flatMap(p=>p.list.map(([name])=>findExpert(name)?.id).filter(Boolean)))];
}
function backfillPresetPanels(){
  const changes=[];
  for(const[id,p]of Object.entries(PRESETS)){
    const before=Object.keys(panels[id]?.members||{});
    const members={};
    for(const[name,w]of p.list){
      const e=findExpert(name);
      if(!e)continue;
      const c=rankCache[e.id];
      if(c?.verifiedIndividual&&!c?.duplicateOf&&Object.keys(members).length<p.max)members[e.id]=w;
    }
    panels[id]={name:p.name,members};
    const after=Object.keys(members);
    if(before.join('|')!==after.join('|'))changes.push(`${p.name}: ${after.map(eid=>rankCache[eid]?.expertName||experts.find(e=>String(e.id)===String(eid))?.name||eid).join(' + ')||'keine'}`);
  }
  const pat=findExpert('Pat Fitzmaurice');
  panels.pat={name:'Pat einzeln',members:pat&&rankCache[pat.id]?.verifiedIndividual&&!rankCache[pat.id]?.duplicateOf?{[pat.id]:100}:{}};
  return changes;
}
function applyPreset(){if(!experts.length)throw new Error('Zuerst Experten laden.');const missing=[];for(const[id,p]of Object.entries(PRESETS)){const members={};for(const[name,w]of p.list){const e=findExpert(name);if(e&&Object.keys(members).length<p.max)members[e.id]=w;else if(!e)missing.push(name)}panels[id]={name:p.name,members}}const pat=findExpert('Pat Fitzmaurice');panels.pat={name:'Pat einzeln',members:pat?{[pat.id]:100}:{}};positionPanels={QB:'qb',RB:'rb',WR:'wr',TE:'te'};activePanelId='standard';panelRanks={};persist();renderAll();els.presetStatus.className='notice ok';els.presetStatus.textContent=`Preset eingerichtet.${missing.length?` Nicht gefunden: ${[...new Set(missing)].join(', ')}.`:''}`}

function panelOptions(el,value){el.innerHTML='';for(const[id,p]of Object.entries(panels)){const o=new Option(p.name,id);o.selected=id===value;el.add(o)}}
function rebuildPanelRanksFromCache(){
  const verifiedIds=Object.keys(rankCache).filter(id=>rankCache[id]?.verifiedIndividual&&!rankCache[id]?.duplicateOf);
  if(!verifiedIds.length)return false;
  const pool=buildDraftCandidatePool(verifiedIds);if(pool.total<120)return false;
  const rebuilt={};for(const id of Object.keys(panels))rebuilt[id]=computePanel(id,pool.keep);
  if(!Object.values(rebuilt).some(r=>Object.keys(r||{}).length))return false;
  panelRanks=rebuilt;ensureExpertV2Panels();ensureExpertV3Panels();return true;
}
if(!Object.keys(panelRanks).length)rebuildPanelRanksFromCache();
ensureExpertV2Panels();ensureExpertV3Panels();
function renderAll(){
  if(!panels[activePanelId])activePanelId='standard';
  if(els.activePanel)panelOptions(els.activePanel,activePanelId);
  for(const[pos,el]of [['QB',els.qbPanel],['RB',els.rbPanel],['WR',els.wrPanel],['TE',els.tePanel]])if(el)panelOptions(el,positionPanels[pos]||activePanelId);
  if(els.expertSearch&&els.expertsList)renderExperts();
  if(els.decisionLog)renderLog();
  updateStatus();
}
function renderExperts(){const q=els.expertSearch.value.trim().toLowerCase(),members=panels[activePanelId]?.members||{},total=Object.values(members).reduce((s,w)=>s+Number(w||0),0);const list=experts.filter(e=>!q||`${e.name} ${e.site}`.toLowerCase().includes(q));els.expertsList.innerHTML=list.length?list.map(e=>{const on=members[e.id]!=null,w=Number(members[e.id]??25),pct=on&&total?Math.round(w/total*100):0;return `<div class="expert"><label><input type="checkbox" data-id="${esc(e.id)}" ${on?'checked':''}> ${esc(e.name)}<small>${esc(e.site||'Quelle unbekannt')}${e.accuracy!=null?` · Accuracy ${e.accuracy}`:''}${on?` · effektiv ${pct}%`:''}</small></label><input type="number" min="0" max="100" value="${w}" data-weight="${esc(e.id)}"></div>`}).join(''):'<div class="notice">Noch keine Experten geladen oder keine Treffer.</div>'}
function saveCurrentPanel(){const p=panels[activePanelId];if(!p)return;const members={};els.expertsList.querySelectorAll('[data-id]').forEach(cb=>{if(cb.checked){const id=cb.dataset.id,w=Number(els.expertsList.querySelector(`[data-weight="${CSS.escape(id)}"]`)?.value||0);if(w>0)members[id]=w}});p.members=members;persist()}

async function loadExperts(){
  if(els.loadExpertsBtn)els.loadExpertsBtn.disabled=true;
  try{
    const season=els.season.value.trim();
    let apiExperts=[];
    try{
      // FantasyPros' documented expert-directory example uses position + include_overall
      // without DRAFT/scoring filters. The previous ALL+DRAFT+HALF combination returned
      // an empty directory on the live key even while public rankings showed 160+ experts.
      const mergedApi=new Map();
      for(const pos of ['QB','RB','WR','TE']){
        try{
          const data=await proxyCall(`/nfl/${season}/rankings/experts?position=${pos}&include_overall=true`);
          for(const e of extractExperts(data))mergedApi.set(String(e.id),e);
        }catch{}
      }
      apiExperts=[...mergedApi.values()];
    }catch{}
    const publicExperts=await loadPublicExpertDirectory();

    const merged=new Map();
    for(const e of publicExperts){
      if(!e?.name)continue;
      merged.set(norm(e.name),{
        id:`pub:${e.slug||slugifyExpert(e.name)}`,
        name:String(e.name),
        site:String(e.site||''),
        accuracy:null,
        publicSlug:e.slug||slugifyExpert(e.name),
        apiId:e.apiId?String(e.apiId):null,
        directPublic:!!e.directPublic,
        comparisonPublic:!!e.comparisonPublic
      });
    }
    for(const e of apiExperts){
      const key=norm(e.name),prev=merged.get(key)||{};
      merged.set(key,{...prev,...e,id:String(e.id),apiId:String(e.id)});
    }

    // Every expert referenced by an active model must remain addressable even when the
    // FantasyPros directory omits that name. Source adapters resolve the ranking itself;
    // directory presence must never decide whether a configured expert exists.
    const configuredNames=new Set([
      ...Object.values(PRESETS).flatMap(p=>p.list.map(([name])=>name)),
      ...Object.values(EXPERT_V4_BLUEPRINT).flatMap(x=>x.experts),
      EXPERT_V5_BLUEPRINT.add
    ]);
    for(const name of configuredNames){
      const key=norm(name);
      if(!merged.has(key))merged.set(key,{id:`pub:${slugifyExpert(name)}`,name,site:'',accuracy:null,publicSlug:slugifyExpert(name),virtual:true});
    }

    experts=[...merged.values()].sort((a,b)=>(b.accuracy??-999)-(a.accuracy??-999)||a.name.localeCompare(b.name));
    if(!experts.length)throw new Error('Keine Experten erkannt.');
    const expertProfileBeforeReload=currentExpertProfile();
    applyPreset();
    ensureExpertV2Panels();ensureExpertV3Panels();
    if(EXPERT_PROFILE_IDS[expertProfileBeforeReload])positionPanels={...EXPERT_PROFILE_IDS[expertProfileBeforeReload]};
    persist();renderAll();

    const wanted=['Pat Fitzmaurice','Justin Boone','Sean Koerner','Andrew Erickson','Derek Brown','Matt Harmon'];
    const found=wanted.filter(n=>findExpert(n)).length;
    els.presetStatus.className='notice ok';
    els.presetStatus.textContent=`${experts.length} Experten verfügbar · Preset ${found}/${wanted.length} auswählbar. Quellen werden pro Experte automatisch geprüft.`;
    return {count:experts.length,found,api:apiExperts.length,public:publicExperts.length};
  }finally{
    if(els.loadExpertsBtn)els.loadExpertsBtn.disabled=false;
  }
}
async function loadExpertRanks(expertId,{force=false}={}){
  const cache=rankCache[expertId];
  if(!force&&cache&&cache.schemaVersion>=13&&cache.season===els.season.value&&cache.scoring===els.scoring.value&&cache.verifiedIndividual&&Object.keys(cache.ranks||{}).length&&Date.now()-cache.updated<12*3600e3)return cache;

  const expert=experts.find(e=>String(e.id)===String(expertId));
  if(!expert)throw new Error(`Experte ${expertId} nicht gefunden.`);

  try{
    let data;
    try{data=await fetchMultiSourceExpertRanking(expert)}
    catch(primaryError){
      if(norm(expert.name)!==norm('Sean Koerner'))throw primaryError;
      const refs=['Pat Fitzmaurice','Justin Boone','Dalton Del Don','Nick Mariano'].map(findExpert).filter(Boolean);
      let recovered=null,last=primaryError;
      for(const ref of refs){try{recovered=await fetchExpertOverallPairwise(expert,ref);if(recovered?.rows?.length>=80)break}catch(e){last=e}}
      if(!recovered?.rows?.length)throw last;
      data={players:recovered.rows,source:'FantasyPros API pairwise exact inversion',sourceUrl:'',updated:new Date().toISOString(),confidence:'pairwise-verified',sourceContextVerified:true,sourceSeason:els.season.value,sourceScoring:els.scoring.value,coverage:1,exactCount:recovered.rows.length,reconstructedCount:0,crosscheck:recovered.crosscheck};
    }
    if(/^FantasyPros/.test(String(data.source||''))&&data.sourceContextVerified!==true)
      throw new Error(`${expert.name}: FantasyPros Scoring/Saison konnte nicht eindeutig verifiziert werden.`);
    const ranks={},counts={QB:0,RB:0,WR:0,TE:0};
    for(const row of data.players){
      const pos=String(row.pos||'').toUpperCase();
      const rank=Number(row.rank),posRank=Number(row.posRank);
      if(!row.name||!['QB','RB','WR','TE'].includes(pos)||!Number.isFinite(rank)||rank<=0)continue;
      ranks[norm(row.name)]={
        rank,
        posRank:Number.isFinite(posRank)&&posRank>0?posRank:null,
        name:row.name,
        pos,
        source:data.source,
        sourceUrl:data.sourceUrl||'',
        sourceUpdated:data.updated||'',
        exact:row.exact!==false,
        reconstructed:row.exact===false,
        reconstructionSpread:Number(row.spread)||0,
        reconstructionAnchors:Number(row.anchors)||0
      };
      counts[pos]++;
    }
    const total=Object.keys(ranks).length;
    if(total<80)throw new Error(`${expert.name}: nur ${total} verwertbare QB/RB/WR/TE-Spieler.`);

    const result={
      schemaVersion:13,season:els.season.value,scoring:els.scoring.value,updated:Date.now(),
      expertId:String(expertId),expertName:expert.name,ranks,
      missing:Object.entries(counts).filter(([,n])=>!n).map(([p])=>p),
      derived:[],overallCount:total,counts,
      verifiedIndividual:true,
      crosscheck:data.crosscheck||{ok:false,optional:true},
      source:data.source,
      sourceUrl:data.sourceUrl||'',
      sourceUpdated:data.updated||'',
      sourceConfidence:data.confidence||'primary',
      exactCount:Number(data.exactCount)||Object.values(ranks).filter(x=>x.exact).length,
      reconstructedCount:Number(data.reconstructedCount)||Object.values(ranks).filter(x=>x.reconstructed).length,
      coverage:Number(data.coverage)||0,
      quality:data.quality||null,
      sourceContextVerified:data.sourceContextVerified===true,
      sourceSeason:data.sourceSeason||'',sourceScoring:data.sourceScoring||'',
      sourceContext:data.sourceContext||null
    };
    // A successful source acquisition remains valid in memory even when the browser cannot
    // persist it. Quota pressure is a storage concern, never a source-verification failure.
    rankCache[expertId]=result;
    const persisted=persistExpertRankCache(expertId,result);
    if(!persisted.ok)result.persistenceWarning='Browser-Speicher voll; Ranking nur für diese Sitzung gehalten.';
    else if(persisted.recovered)result.persistenceRecovered=true;
    return result;
  }catch(e){
    if(cache&&cache.schemaVersion>=13&&cache.verifiedIndividual&&Object.keys(cache.ranks||{}).length){
      const fallback={...cache,staleFallback:true,error:e.message};
      rankCache[expertId]=fallback;
      return fallback;
    }
    const failed={
      schemaVersion:13,season:els.season.value,scoring:els.scoring.value,updated:Date.now(),
      expertId:String(expertId),expertName:expert.name,ranks:{},missing:['SOURCE'],derived:[],
      overallCount:0,counts:{QB:0,RB:0,WR:0,TE:0},verifiedIndividual:false,error:e.message
    };
    rankCache[expertId]=failed;
    return failed;
  }
}

function rankingSignature(cache,limit=80){
  return Object.values(cache?.ranks||{}).filter(x=>Number.isFinite(x.rank)).sort((a,b)=>a.rank-b.rank).slice(0,limit).map(x=>`${norm(x.name)}:${x.rank}`).join('|');
}
function expertDeltaSignature(cache){
  return Object.values(cache?.ranks||{})
    .filter(x=>Number.isFinite(x.rank))
    .sort((a,b)=>a.rank-b.rank||norm(a.name).localeCompare(norm(b.name)))
    .map(x=>`${norm(x.name)}:${x.pos||''}:${x.rank}:${Number.isFinite(Number(x.posRank))?Number(x.posRank):''}`)
    .join('|');
}
function draftDayExpertDateKey(){
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
function draftDayV4ExpertEntries(){
  const names=[...new Set(Object.values(EXPERT_V4_BLUEPRINT).flatMap(x=>x.experts))];
  return names.map(name=>({name,expert:findExpert(name)}));
}
function restoreExpertBaseline(expertId,cache){
  if(cache){
    rankCache[expertId]=cache;
    persistExpertRankCache(expertId,cache);
  }else{
    delete rankCache[expertId];
    try{localStorage.removeItem('v7_rank_'+expertId)}catch{}
  }
}
async function checkExpertDeltas(){
  if(!experts.length)await loadExperts();
  const entries=draftDayV4ExpertEntries(),day=draftDayExpertDateKey();
  if(!entries.length)throw new Error('Keine v4-Experten für Delta-Prüfung gefunden.');
  const priorAudit=store.get('v7_expertDeltaAudit',{}),
    baselineMode=priorAudit.day!==day,
    repairMode=!baselineMode&&priorAudit.complete!==true,
    retryNames=new Set(Array.isArray(priorAudit.failedNames)?priorAudit.failedNames:[]);
  const changed=[],unchanged=[],failed=[],accepted=[];
  const modeLabel=baselineMode?'Tagesbaseline':repairMode?'Baseline-Reparatur':'Delta-Prüfung';
  if(els.expertDeltaBtn){els.expertDeltaBtn.disabled=true;els.expertDeltaBtn.textContent=baselineMode?'Tagesbaseline …':repairMode?'Baseline reparieren …':'Experten-Delta …'}
  try{
    let i=0;
    for(const entry of entries){
      i++;
      if(repairMode&&!retryNames.has(entry.name)){accepted.push(entry.name);continue}
      if(!entry.expert){failed.push(entry.name+' (nicht im Expertenverzeichnis)');continue}
      const id=String(entry.expert.id),before=rankCache[id]||null,beforeSig=expertDeltaSignature(before);
      if(els.panelStatus)els.panelStatus.textContent=`${modeLabel} ${i}/${entries.length}: ${entry.name}`;
      const fresh=await loadExpertRanks(id,{force:true});
      const freshSig=expertDeltaSignature(fresh);
      const usable=!!(fresh?.verifiedIndividual&&!fresh?.staleFallback&&freshSig&&Object.keys(fresh.ranks||{}).length>=80);
      if(!usable){
        restoreExpertBaseline(id,before);
        failed.push(entry.name+(fresh?.error?` (${fresh.error})`:''));
        continue;
      }
      if(baselineMode||repairMode){
        accepted.push(entry.name);
        continue;
      }
      if(beforeSig&&freshSig===beforeSig){
        restoreExpertBaseline(id,before);
        unchanged.push(entry.name);
      }else{
        changed.push(entry.name);
      }
    }
    if(baselineMode||repairMode||changed.length){
      await loadAllRanks({skipFetch:true});
    }
    const failedNames=failed.map(x=>x.replace(/ \(.*/,'')),complete=failed.length===0;
    const priorAccepted=Array.isArray(priorAudit.accepted)?priorAudit.accepted:[];
    const baselineAccepted=[...new Set(baselineMode?accepted:[...priorAccepted,...accepted])];
    store.set('v7_expertDeltaAudit',{
      day,complete,lastChecked:Date.now(),
      baselineCreated:baselineMode?Date.now():(priorAudit.baselineCreated||null),
      accepted:(baselineMode||repairMode)?baselineAccepted:priorAccepted,
      changed,unchanged,failed,failedNames
    });
    if(els.panelStatus){
      els.panelStatus.className=failed.length?'notice warn':'notice ok';
      els.panelStatus.textContent=(baselineMode||repairMode)
        ?`Experten-Tagesbaseline ${baselineAccepted.length}/${entries.length}${failed.length?` · nicht aktualisiert: ${failed.join(', ')}`:' · vollständig'}`
        :`Experten-Delta geprüft · geändert ${changed.length}: ${changed.join(', ')||'keine'} · unverändert ${unchanged.length}${failed.length?` · Baseline beibehalten bei: ${failed.join(', ')}`:''}`;
    }
    updateStatus();
    return{baselineMode,repairMode,complete,changed,unchanged,failed,accepted:baselineAccepted};
  }finally{
    if(els.expertDeltaBtn){els.expertDeltaBtn.disabled=false;els.expertDeltaBtn.textContent='Experten-Delta prüfen'}
  }
}

function flagDuplicateExpertRankings(ids){
  const seen=new Map(),warnings=[];
  for(const id of ids){
    const c=rankCache[id];
    if(!c)continue;
    delete c.duplicateOf;
    const sig=rankingSignature(c);
    if(!sig)continue;
    if(seen.has(sig)){
      c.duplicateOf=seen.get(sig);
      warnings.push(`${c.expertName}: identisch zu ${rankCache[c.duplicateOf]?.expertName||c.duplicateOf} – nicht als eigener Experte gewertet`);
    }else seen.set(sig,id);
  }
  return warnings;
}

function computePanel(panelId,candidateKeys=null){
  const panel=panels[panelId],all={};
  for(const[eid,w0]of Object.entries(panel?.members||{})){
    const cache=rankCache[eid],w=Number(w0);
    if(!cache?.verifiedIndividual)continue;
    if(cache?.duplicateOf)continue;
    for(const[k,v]of Object.entries(cache?.ranks||{})){
      if(candidateKeys&&!candidateKeys.has(k))continue;
      all[k]??={name:v.name,pos:v.pos,values:[]};
      const sourceWeight=v.reconstructed?Math.max(.55,1-Math.min(10,Number(v.reconstructionSpread)||0)/25):1;
      all[k].values.push({
        expertId:eid,expertName:cache.expertName,rank:v.rank,posRank:v.posRank||null,
        w:w*sourceWeight,baseWeight:w,source:v.source||'unknown',
        exact:v.exact!==false,reconstructed:!!v.reconstructed,
        spread:Number(v.reconstructionSpread)||0,anchors:Number(v.reconstructionAnchors)||0
      });
    }
  }
  const out={};
  for(const[k,v]of Object.entries(all)){
    const sw=v.values.reduce((s,x)=>s+x.w,0);if(!sw)continue;
    const mean=v.values.reduce((s,x)=>s+x.rank*x.w,0)/sw;
    const variance=v.values.reduce((s,x)=>s+x.w*(x.rank-mean)**2,0)/sw;
    const posValues=v.values.filter(x=>Number.isFinite(x.posRank));
    const posWeight=posValues.reduce((s,x)=>s+x.w,0);
    const posMean=posWeight?posValues.reduce((s,x)=>s+x.posRank*x.w,0)/posWeight:null;
    out[k]={name:v.name,pos:v.pos,rank:mean,posRank:posMean,sd:Math.sqrt(variance),n:v.values.length,individual:v.values.sort((a,b)=>a.rank-b.rank)};
  }
  assignTiers(out);return out
}
function assignTiers(map){for(const pos of ['QB','RB','WR','TE']){const rows=Object.values(map).filter(x=>x.pos===pos).sort((a,b)=>a.rank-b.rank);let tier=1,prev=null;for(const row of rows){if(prev!=null&&row.rank-prev>=4)tier++;row.tier=tier;prev=row.rank}}}
async function loadAllRanks({skipFetch=false}={}){
  saveCurrentPanel();
  const selectedIds=[...new Set(Object.values(panels).flatMap(p=>Object.keys(p.members||{})))];
  const v45Names=[...new Set(Object.values(EXPERT_V4_BLUEPRINT).flatMap(x=>x.experts).concat(EXPERT_V5_BLUEPRINT.add))];
  const v45Ids=v45Names.map(findExpert).filter(Boolean).map(e=>e.id);
  const ids=[...new Set([...selectedIds,...presetCandidateIds(),...v45Ids])];
  if(!ids.length)throw new Error('Preset oder Expertenauswahl fehlt.');
  if(els.loadAllRanksBtn)els.loadAllRanksBtn.disabled=true;
  const skipped=[];
  const previousPanelRanks=panelRanks;
  try{
    let i=0;
    for(const id of ids){
      i++;
      els.panelStatus.textContent=`${skipFetch?'Verarbeite':'Lade'} ${i}/${ids.length}: ${experts.find(e=>e.id===id)?.name||id}`;
      const c=skipFetch?rankCache[id]:await loadExpertRanks(id);
      if(!c)continue;
      if(c.verifiedIndividual&&c.missing.length)skipped.push(`${c.expertName}: Positionsdaten fehlen ${c.missing.join('/')}`);
      if(c.derived?.length)skipped.push(`${c.expertName}: ${c.derived.join('/')} aus Overall abgeleitet`);
      if(c.staleFallback)skipped.push(`${c.expertName}: Quelle aktuell nicht erreichbar – letztes verifiziertes Ranking beibehalten`);
      if(c.reconstructedCount){
        const q=c.quality;
        skipped.push(`${c.expertName}: ${c.exactCount} exakte + ${c.reconstructedCount} rekonstruierte Overall-Ränge (${Math.round((q?.exactCoverage??c.coverage??0)*100)}% exakte Draft-Abdeckung${q?`, Ø-Spread ${Number(q.avgSpread||0).toFixed(1)}`:''})`);
      }
    }
    skipped.push(...flagDuplicateExpertRankings(ids));
    const backfilled=backfillPresetPanels();
    if(backfilled.length)skipped.push(`Preset-Backfill: ${backfilled.join(' · ')}`);
    const failedExperts=ids.filter(id=>!rankCache[id]?.verifiedIndividual);
    if(failedExperts.length)skipped.push(...failedExperts.map(id=>`${rankCache[id]?.expertName||id}: derzeit nicht automatisch verfügbar – übersprungen${rankCache[id]?.error?` (${rankCache[id].error})`:''}`));
    const verifiedIds=ids.filter(id=>rankCache[id]?.verifiedIndividual&&!rankCache[id]?.duplicateOf);
    if(!verifiedIds.length)throw new Error('Keine verifizierte Expertenquelle verfügbar. Vorhandene Paneldaten bleiben unverändert.');
    const pool=buildDraftCandidatePool(verifiedIds);
    if(pool.total<120)throw new Error(`Verifizierter Experten-Kandidatenpool zu klein (${pool.total}). Vorhandene Paneldaten bleiben unverändert.`);
    const candidate={};
    for(const id of Object.keys(panels))candidate[id]=computePanel(id,pool.keep);
    const usable=Object.values(candidate).reduce((n,r)=>n+Object.keys(r||{}).length,0);
    if(!usable){
      panelRanks=previousPanelRanks;
      persist();
      throw new Error('FantasyPros lieferte keine verwertbaren Spieler-Rankings. Vorhandene Rankings wurden aus Sicherheitsgründen NICHT überschrieben.');
    }
    // Panel ranks are derived deterministically from the verified per-expert caches. Keeping a second full copy
    // in localStorage caused quota exhaustion on Android. Persist only the compact source caches and rebuild panels in memory.
    panelRanks=candidate;
    // Sealed Expert-v2 panels are not derived from live FantasyPros members. Rehydrate them
    // after every live-rank rebuild so a refresh cannot silently erase the selected v2 boards.
    if(!ensureExpertV2Panels())throw new Error('Expert-v2 Board konnte nach Ranking-Refresh nicht wiederhergestellt werden.');
    if(!ensureExpertV3Panels())throw new Error('Expert-v3 Board konnte nach Ranking-Refresh nicht wiederhergestellt werden.');
    const v4Ready=ensureExpertV4Panels(),v5Ready=ensureExpertV5Panels();
    if(v4Ready){const tierStatus=await loadV4ConsensusTiers();skipped.push(...tierStatus.map(x=>'v4 Tier '+x));}
    else {v4ConsensusTierCache={};store.set('v4137_v4ConsensusTiers',{});}
    syncAnalysisExpertSelector();
    if(!v4Ready)skipped.push('Expert-v4 bleibt gesperrt: mindestens eine verifizierte Individualquelle/Position unvollständig.');
    if(!v5Ready)skipped.push('Expert-v5 bleibt gesperrt: Koerner/v3 Coverage nicht vollständig verifiziert.');
    store.set('v7_lastRankingUpdate',Date.now());
    try{localStorage.removeItem('v7_panelRanks');localStorage.removeItem('v7_rankCache')}catch{}
    persist();
    els.panelStatus.className=skipped.length?'notice warn':'notice ok';
    els.panelStatus.textContent=`Panels geladen · Expertenpool ${pool.total} (QB ${pool.counts.QB}, RB ${pool.counts.RB}, WR ${pool.counts.WR}, TE ${pool.counts.TE}) · ${Object.entries(panelRanks).map(([id,r])=>`${panels[id]?.name}: ${Object.keys(r).length}`).join(' · ')}${skipped.length?` · Hinweise: ${skipped.join(', ')}`:''}`;
    updateStatus();
  }finally{if(els.loadAllRanksBtn)els.loadAllRanksBtn.disabled=false}
}


function parseCsv(text){const rows=[];let row=[],cell='',q=false;for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c==='"'&&q&&n==='"'){cell+='"';i++}else if(c==='"')q=!q;else if(c===','&&!q){row.push(cell.trim());cell=''}else if((c==='\n'||c==='\r')&&!q){if(c==='\r'&&n==='\n')i++;row.push(cell.trim());cell='';if(row.some(x=>x!==''))rows.push(row);row=[]}else cell+=c}if(cell||row.length){row.push(cell.trim());rows.push(row)}if(!rows.length)return[];const h=rows[0];return rows.slice(1).map(r=>Object.fromEntries(h.map((x,i)=>[x,r[i]??''])))}
async function parseAdp(file){const text=await file.text();let rows;if(file.name.toLowerCase().endsWith('.json')){const v=JSON.parse(text);rows=Array.isArray(v)?v:(v.players||Object.values(v))}else rows=parseCsv(text);const m={};for(const row of rows){const name=field(row,['player_name','player','name','full_name']),raw=field(row,['sleeper_adp','adp_sleeper','sleeper']);const val=Number(String(raw??'').replace(',','.'));if(name&&Number.isFinite(val)&&val>0)m[norm(name)]=val}if(!Object.keys(m).length)throw new Error('Keine Spalten player_name + sleeper_adp erkannt.');return m}


function renderPanelSummary(){
  if(!els.panelSummary)return;
  const active=panels[activePanelId]?.name||'Standard';
  const expertCount=experts.length;
  const positions=['QB','RB','WR','TE'];
  const posItems=positions.map(pos=>{
    const pid=positionPanels[pos];
    const ready=Boolean(panelRanks[pid]&&Object.keys(panelRanks[pid]).length);
    return `<div class="panel-summary-item"><span>${pos}</span><strong class="${ready?'status-ok':'status-warn'}">${ready?'✓':'Nicht geladen'}</strong></div>`;
  }).join('');
  const activeHealth=activePanelHealthState();
  const healthText=activePanelHealthSummaryText();
  els.panelSummary.innerHTML=`<div class="panel-summary-card">
    <b>Aktives Panel: ${esc(active)}</b>
    <div class="panel-summary-item"><span>Experten verfügbar</span><strong>${expertCount}</strong></div>
    <div class="panel-summary-item"><span>Aktive Panel-Health</span><strong class="${activeHealth.degraded?'status-warn':'status-ok'}">${esc(healthText)}</strong></div>
    <div class="panel-summary-grid">${posItems}</div>
  </div>`;
}

function updateStatus(){const rankTime=Number(store.get('v7_lastRankingUpdate',0)),hours=rankTime?(Date.now()-rankTime)/3600000:null;const hasKey=Boolean(els.apiKey.value.trim());if(els.apiQuickStatus){els.apiQuickStatus.className=`notice ${hasKey?'ok':'bad'}`;els.apiQuickStatus.textContent=hasKey?'FantasyPros API-Key gespeichert. „Alles aktualisieren“ lädt Experten, Preset und Rankings.':'FantasyPros API-Key fehlt. Unter „Erweitert“ einmalig eintragen.';}if(els.onlineState){els.onlineState.textContent=navigator.onLine?'Online':'Offline';els.onlineState.className=navigator.onLine?'ok':'bad';}els.rankingAge.textContent=hours==null?'Wartet auf Draft':hours<1?`${Math.max(1,Math.round(hours*60))} Min.`:hours<24?`${Math.round(hours)} Std.`:`${Math.floor(hours/24)} Tag(e)`;els.rankingAge.className=hours==null?'bad':hours>24?'warn':'ok';els.adpCount.textContent=Object.keys(adp).length?String(Object.keys(adp).length):'Wartet auf Draft';els.adpCount.className=Object.keys(adp).length?'ok':'bad';const ready=experts.length&&Object.keys(panelRanks).length&&Object.keys(adp).length;els.qualityMini.textContent=ready?'Bereit':'Unvollständig';els.qualityMini.className=ready?'ok':'warn';const issues=[];if(!els.apiKey.value.trim())issues.push('API-Key fehlt');if(!experts.length)issues.push('Experten fehlen');if(!Object.keys(panelRanks).length)issues.push('Panel-Rankings fehlen');if(!Object.keys(adp).length)issues.push('Sleeper-ADP fehlt');const poolHealth=desiredExpertPoolHealth();const activeHealth=activePanelHealthState();const healthDegraded=activeHealth.degraded;els.qualityStatus.className=`notice ${issues.length||healthDegraded?'warn':'ok'}`;els.qualityStatus.textContent=issues.length?`Noch nicht draftbereit: ${issues.join(' · ')}`:`Draftbereit${healthDegraded?' (aktive Panels degradiert)':''}: ${experts.length} Experten · ${activePanelHealthSummaryText()} · ${Object.keys(panelRanks).length} Panels · ${Object.keys(adp).length} Sleeper-ADPs.`;if(Object.keys(adp).length){els.adpStatus.className='notice ok';els.adpStatus.textContent=`${Object.keys(adp).length} Sleeper-ADPs aktiv · Quelle: ${adpMeta.source||'verifizierter Import'}.`;if(els.adpHelper)els.adpHelper.textContent=`Sleeper-ADP aktiv (${Object.keys(adp).length}). Reach und Return nutzen diese Marktwerte zusätzlich zum Expertenpanel.`}else{els.adpStatus.className='notice warn';els.adpStatus.textContent='Keine verifizierte Sleeper-ADP vorhanden. Reach und Return werden konservativ behandelt.';if(els.adpHelper)els.adpHelper.textContent='Keine verifizierte Sleeper-ADP vorhanden. Das Expertenpanel bleibt Baseline; Reach und Return werden bewusst konservativ behandelt.'}}

const draftId=v=>(String(v||'').match(/(\d{10,})/)||[])[1]||String(v||'').trim();
async function jf(url,label,timeoutMs=6500,boone=false){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  let httpStatus=null,retryAt=null,upstreamFailure=null;
  try{const r=await fetch(url,{cache:'no-store',signal:controller.signal});
    if(boone){
      httpStatus=r.status;if(typeof boone==='object')boone.httpStatus=httpStatus;
      // Only fixed same-origin error headers; never read an HTTP failure body.
      if(!r.ok&&[422,502].includes(r.status)){
        const kind=r.headers?.get('x-pitti-boone-upstream-error'),status=r.headers?.get('x-pitti-boone-upstream-status');
        if(typeof kind==='string'&&/^HTTP_[45]\d{2}$/.test(kind)&&status===kind.slice(5))upstreamFailure={failureType:kind,upstreamStatus:Number(status)};
        else if(['TIMEOUT','NETWORK_ERROR','HTML_TOO_LARGE','HTML_BODY_MISSING'].includes(kind)&&status===null)upstreamFailure={failureType:kind,upstreamStatus:null};
      }
      if(!r.ok){const raw=r.headers?.get('retry-after'),now=Date.now();let delay=null;
        if(typeof raw==='string'&&/^\d{1,6}$/.test(raw))delay=Number(raw)*1000;
        else if(typeof raw==='string'&&/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(raw)){const date=Date.parse(raw);if(Number.isFinite(date)&&new Date(date).toUTCString()===raw)delay=date-now;}
        if(Number.isFinite(delay)&&delay>=0&&delay<=7*86400000)retryAt=now+delay;
      }
    }
    if(!r.ok){if(boone)throw Object.assign(new Error('BOONE_REQUEST_FAILED'),{booneFailure:{stage:'http',httpStatus,retryAt,...(upstreamFailure?{upstreamFailure}:{})}});throw new Error(`${label}: HTTP ${r.status}`);}
    return await r.json();
  }
  catch(e){if(boone){if(e?.booneFailure)throw e;throw Object.assign(new Error('BOONE_REQUEST_FAILED'),{booneFailure:{stage:e?.name==='AbortError'?'timeout':e?.name==='SyntaxError'?'schema':'network',httpStatus,retryAt}});}if(e?.name==='AbortError')throw new Error(`${label}: Timeout nach ${Math.round(timeoutMs/1000)}s`);throw e}
  finally{clearTimeout(timer)}
}
async function fetchDraft(id){const bust=`${Date.now()}-${Math.random().toString(36).slice(2)}`;const[draft,picks,players]=await Promise.all([jf(`${S}/draft/${id}?_=${bust}`,'Draft'),jf(`${S}/draft/${id}/picks?_=${bust}`,'Picks'),jf(`${S}/players/nfl?_=${bust}`,'Spieler',9000)]);return{draft,picks,players}}
async function runSeasonSurface(label,render,statusEl,listEl){
  const trace=typeof seasonRenderPassCurrent==='function'?seasonRenderPassCurrent.diagnostic:null;
  const stage=({'Aufstellung':'lineup','FA-vs-Roster':'fa','Trades':'trade','Waiver/FA':'waiver','Action Board':'action'})[label];
  trace?.record('STAGE_START',{stage});
  if(statusEl){statusEl.className='notice';statusEl.textContent=label+' wird berechnet · noch kein Ergebnis, keine Aktion freigegeben.';}
  if((stage==='fa'||stage==='trade')&&els.waiverStatus){els.waiverStatus.className='notice';els.waiverStatus.textContent=stage==='fa'?'Waiver/FA wird berechnet · noch kein Ergebnis, keine Aktion freigegeben.':'Trades werden berechnet · Waiver-Prüfung noch nicht abgeschlossen; keine Aktion freigegeben.';}
  let tradeJob;
  try{const pending=render();if(stage==='trade')tradeJob=seasonTradeDiagnostic.active;const value=await pending;trace?.record('STAGE_DONE',{stage});return{ok:true,label,value}}
  catch(e){
    trace?.record('STAGE_ERROR',{stage,reason:e?.message==='SEASON_RENDER_SUPERSEDED'?'SUPERSEDED':'UNEXPECTED_ERROR',errorType:e?.name});
    // An older rejected promise must not clear a newer Trade publication.
    if(stage==='trade'&&tradeJob&&seasonTradeDiagnostic.active!==tradeJob)return{ok:false,label,reason:'SEASON_RENDER_SUPERSEDED'};
    if(stage==='trade'&&typeof seasonTradeDiagnostic==='function'){seasonTradeDiagnostic.state=e?.message==='SEASON_RENDER_SUPERSEDED'?'SUPERSEDED':'FAILED';seasonTradeDiagnostic.binding=null;}
    const reason=e?.message||String(e);console.error('PITTI season surface failed',label,e);
    if(statusEl){statusEl.className='notice bad';statusEl.textContent=label+' FAIL-CLOSED · '+reason+' · keine Aktion freigegeben.';}
    if(listEl)listEl.innerHTML='';
    return{ok:false,label,reason};
  }
}
function blockSeasonDependentSurface(label,reason,statusEl,listEl){
  if(statusEl){statusEl.className='notice bad';statusEl.textContent=label+' FAIL-CLOSED · Abhängigkeit '+reason+' nicht verfügbar · keine Aktion freigegeben.';}
  if(listEl)listEl.innerHTML='';
  return{ok:false,label,reason:'DEPENDENCY_'+reason};
}
const SEASON_LIVE_REFRESH_MS=240000,SEASON_LIVE_RETRY_MS=60000,SEASON_PLAYERS_MAX_AGE_MS=6*60*60*1000;

const SEASON_DIRECTORY_CACHE='pitti-player-directory-v1',SEASON_DIRECTORY_URL='/api/season-players',SEASON_DIRECTORY_BYTES=2*1024*1024;
function seasonUiYield(){
  // Native continuations avoid nested-timer clamping; periodically yield to the
  // timer queue too, so refresh/cancellation and input timers cannot starve.
  const clock=globalThis.performance,now=typeof clock?.now==='function'?clock.now():NaN;
  if(typeof globalThis.scheduler?.yield==='function'&&Number.isFinite(now)&&Number.isFinite(seasonUiYield.timerAt)&&now>=seasonUiYield.timerAt&&now-seasonUiYield.timerAt<16)return globalThis.scheduler.yield();
  return new Promise(resolve=>setTimeout(()=>{seasonUiYield.timerAt=typeof clock?.now==='function'?clock.now():NaN;resolve();},0));
}
function seasonDirectoryFresh(snapshot,now=Date.now()){return snapshot?.schema==='pitti.players.v1'&&Number.isFinite(snapshot.fetchedAt)&&snapshot.fetchedAt<=now&&now-snapshot.fetchedAt<SEASON_PLAYERS_MAX_AGE_MS&&snapshot.players&&typeof snapshot.players==='object'&&!Array.isArray(snapshot.players);}
async function seasonDirectoryDecode(response){
  if(!response?.ok)throw Error('PLAYER_DIRECTORY_HTTP');
  const reader=response.body.getReader(),parts=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>SEASON_DIRECTORY_BYTES)throw Error('PLAYER_DIRECTORY_TOO_LARGE');parts.push(value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  await seasonUiYield();
  const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
  const snapshot=JSON.parse(new TextDecoder().decode(bytes));
  if(snapshot?.schema!=='pitti.players.v1'||!snapshot.players||Array.isArray(snapshot.players)||Object.keys(snapshot.players).length>12000)throw Error('PLAYER_DIRECTORY_SHAPE');
  return snapshot;
}
async function seasonDirectoryCached(){try{const cache=await caches.open(SEASON_DIRECTORY_CACHE),response=await cache.match(SEASON_DIRECTORY_URL);return response?await seasonDirectoryDecode(response):null;}catch{return null;}}
async function seasonDirectoryRefresh(){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
    const snapshot=await seasonDirectoryDecode(await fetch(SEASON_DIRECTORY_URL,{cache:'no-store',signal:controller.signal}));
    if(!seasonDirectoryFresh(snapshot))throw Error('PLAYER_DIRECTORY_STALE');
    // One compact, size-bounded cache entry; never consume localStorage quota.
    try{const cache=await caches.open(SEASON_DIRECTORY_CACHE);await cache.put(SEASON_DIRECTORY_URL,new Response(JSON.stringify(snapshot),{headers:{'content-type':'application/json'}}));}catch{}
    return snapshot;
  }finally{clearTimeout(timer);}
}
function seasonDirectoryBind(season,snapshot){season.player_directory={fetchedAt:seasonDirectoryFresh(snapshot)?snapshot.fetchedAt:0};}
function seasonRosterShell(season,players){
  const rows=seasonRosterRows(season,players,[]);
  els.rosterList.innerHTML=seasonLineupHtml(rows||[],season);
  return rows;
}
let seasonRenderQueued=false,seasonRenderRunning=false,seasonRenderRevision=0;
// Bounded, memory-only diagnostics. Never retain inputs, errors, player IDs or credentials.
seasonRenderPassCurrent.diagnostic=(()=>{
  const events=[],contexts=new WeakMap();let sequence=0,contextSequence=0,pass=0,lastCompletedStage=null;
  const number=v=>Number.isFinite(v)?v:null;
  const choose=(v,allowed)=>allowed.includes(v)?v:null;
  const contextId=c=>{if(!c||typeof c!=='object')return null;if(!contexts.has(c))contexts.set(c,++contextSequence);return contexts.get(c);};
  const record=(event,detail={})=>{try{
    const now=Date.now(),c=typeof lastDraftContext==='undefined'?null:lastDraftContext;
    event=choose(event,['REQUEST','PASS_START','STAGE_START','STAGE_DONE','STAGE_ERROR','ABORT','EXPIRY_RETRY','RETRY_LIMIT','PASS_DONE','DRAIN_END','ERROR','DIRECT_RENDER','NAVIGATION','GAME_UNCHANGED']);if(!event)return;
    const stage=choose(detail.stage,['bootstrap','queue','preflight','roster','lineup','fa','trade','waiver','action']);
    if(event==='PASS_START'){pass++;lastCompletedStage=null;}if(event==='STAGE_DONE')lastCompletedStage=stage;
    events.push({sequence:++sequence,at:now,event,pass,stage,lastCompletedStage,
      trigger:choose(detail.trigger,['live','weekly','game','trade-values','watcher','decision-sources','expiry','bootstrap-handoff','unspecified']),
      reason:choose(detail.reason,['CONTEXT_REPLACED','REVISION_CHANGED','DEADLINE_EXPIRED','CONTEXT_INCOMPLETE','SUPERSEDED','UNEXPECTED_ERROR','TRANSACTIONS_UPDATED']),
      errorType:choose(detail.errorType,['Error','TypeError','RangeError','ReferenceError','SyntaxError','QuotaExceededError']),
      workspace:choose(detail.workspace,['draft','roster','waiver','trade','live']),
      revision:seasonRenderRevision,passRevision:number(detail.revision),contextId:contextId(c),passContextId:contextId(detail.context),
      deadlineAt:number(detail.deadline),liveAgeMs:Number.isFinite(c?.season?.generated_at)?now-c.season.generated_at:null,
      directoryAgeMs:Number.isFinite(c?.season?.player_directory?.fetchedAt)?now-c.season.player_directory.fetchedAt:null,
      queued:seasonRenderQueued,running:seasonRenderRunning});
    if(events.length>64)events.shift();
  }catch{/* Diagnostics must not affect rendering. */}};
  return{record,snapshot:()=>({schema:'pitti.render-lifecycle.v1',scope:'CURRENT_PAGE_MEMORY_ONLY',capacity:64,dropped:Math.max(0,sequence-events.length),
    revision:seasonRenderRevision,queued:seasonRenderQueued,running:seasonRenderRunning,lastCompletedStage,events:events.map(e=>({...e}))})};
})();
function seasonClearDecisionSurfaces(message='HOLD · Berechnung ausstehend oder überholt; keine Aktion freigegeben.',tradeReason){
  if(typeof seasonTradeDiagnostic==='function')seasonTradeDiagnostic.state='SUPERSEDED';
  if(els.rosterBenchList)delete els.rosterBenchList.briefingLineup;
  const briefingPlan=typeof $==='function'&&$('seasonBriefingLineup');
  if(briefingPlan)briefingPlan.textContent='Aufstellungsentscheidung ausstehend.';
  lastPostDraftPairs=[];
  for(const [status,list] of [[els.rosterBenchStatus,els.rosterBenchList],[els.rosterFaStatus,els.rosterFaList],[els.tradeStatus,els.tradeList],[els.waiverStatus,els.waiverList],[els.seasonActionStatus,els.seasonActionList]]){
    if(list)list.innerHTML='';
    if(status){status.className='notice warn';status.textContent=status===els.tradeStatus
      ? 'Trades · '+(tradeReason||'Daten geändert. Nach der Aktualisierung „Entscheidungen berechnen“ wählen.')+' Keine Aktion freigegeben.'
      : status===els.rosterBenchStatus
        ? 'HOLD · '+(tradeReason||'Nach der Aktualisierung „Entscheidungen berechnen“ wählen.')+' Keine Aktion freigegeben.'
        : message;}
  }
}
function seasonRenderPassCurrent(c,revision,deadline){
  if(lastDraftContext===c&&seasonRenderRevision===revision&&Date.now()<deadline)return true;
  seasonRenderPassCurrent.diagnostic?.record('ABORT',{context:c,revision,deadline,reason:lastDraftContext!==c?'CONTEXT_REPLACED':seasonRenderRevision!==revision?'REVISION_CHANGED':'DEADLINE_EXPIRED'});
  seasonClearDecisionSurfaces(undefined,Date.now()>=deadline?'Daten abgelaufen. Kader und Weekly prüfen, dann „Entscheidungen berechnen“ wählen.':undefined);
  return false;
}
// Passive source/render events invalidate decisions, but never schedule full work.
let seasonInputIdentity=null,seasonCompletedDeadline=0,seasonManualPromise=null;
function seasonSemanticIdentity(value){
  const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  return JSON.stringify(canonical(value));
}
function seasonCurrentInputIdentity(){
  const c=lastDraftContext;
  return seasonSemanticIdentity([{...c?.season,generated_at:null},c?.players,c?.seasonRows,c?.rankedAvailable,seasonTradeInputIdentity(),seasonWaiverResearchIdentity(),
    ['v190_seasonEvidence','v190_gameContext','v190_roleGraphs'].map(k=>store.get(k,[]))]);
}
function queueSeasonRerender(beforeWrite=false,trigger='unspecified'){
  const identity=beforeWrite?null:seasonCurrentInputIdentity(),expired=seasonCompletedDeadline>0&&Date.now()>=seasonCompletedDeadline;
  seasonRenderPassCurrent.diagnostic?.record('REQUEST',{trigger});
  if(!beforeWrite&&identity===seasonInputIdentity&&!expired)return false;
  const first=!seasonRenderRunning&&seasonInputIdentity===null&&!seasonCompletedDeadline&&seasonRenderRevision===0&&!els.tradeList?.innerHTML;
  seasonInputIdentity=identity;seasonCompletedDeadline=0;seasonRenderRevision++;
  seasonClearDecisionSurfaces(undefined,expired?'Daten abgelaufen. Kader und Weekly prüfen, dann „Entscheidungen berechnen“ wählen.':
    first?'Noch keine Berechnung. „Entscheidungen berechnen“ wählen.':undefined);
  return true;
}
async function requestSeasonComputation(){
  if(seasonRenderRunning)return false;
  if(!lastDraftContext?.players){seasonClearDecisionSurfaces(undefined,'Berechnung blockiert. „Kader aktualisieren“ wählen.');return false;}
  queueSeasonRerender(false,'manual');
  seasonRenderRunning=true;seasonRenderQueued=false;
  if(els.tradeStatus)els.tradeStatus.textContent='Berechnung läuft. Noch keine Aktion freigegeben.';
  try{return await rerenderPostDraftFromContext();}
  catch(error){seasonClearDecisionSurfaces(undefined,'Berechnung fehlgeschlagen. Daten prüfen und „Entscheidungen berechnen“ erneut wählen.');seasonRenderPassCurrent.diagnostic?.record('ERROR',{reason:'UNEXPECTED_ERROR',errorType:error?.name});return false;}
  finally{seasonRenderRunning=false;seasonRenderPassCurrent.diagnostic?.record('DRAIN_END');}
}
function manualSeasonUpdate(operation){
  if(seasonManualPromise)return seasonManualPromise;
  seasonManualPromise=refreshOpenSeasonBriefingAfter(async()=>{await operation();while(seasonRenderRunning)await seasonUiYield();await requestSeasonComputation();}).finally(()=>{seasonManualPromise=null;});
  return seasonManualPromise;
}

let seasonLiveRefreshPromise=null,seasonLiveRefreshAttempt=0;
function refreshSeasonLiveRoster({force=false,trigger='timer'}={}){
  if(seasonLiveRefreshPromise)return seasonLiveRefreshPromise;
  if(seasonBootstrapBusy)return Promise.resolve({ok:false,busy:true});
  if(!lastDraftContext?.players)return force?bootstrapSeasonWorkspace({force:true}):Promise.resolve({ok:false,skipped:'not-loaded'});
  const c=lastDraftContext,now=Date.now();
  if(!force&&Number.isFinite(c.season?.generated_at)&&c.season.generated_at<=now&&now-c.season.generated_at<SEASON_LIVE_REFRESH_MS)return Promise.resolve({ok:true,skipped:'fresh'});
  if(!force&&seasonLiveRefreshAttempt&&now-seasonLiveRefreshAttempt<SEASON_LIVE_RETRY_MS)return Promise.resolve({ok:false,skipped:'retry-throttle'});
  if(!navigator.onLine)return Promise.resolve({ok:false,offline:true});
  seasonLiveRefreshAttempt=now;
  if(els.seasonRefreshLiveBtn)els.seasonRefreshLiveBtn.disabled=true;
  if(els.seasonLiveStateStatus){els.seasonLiveStateStatus.className='notice';els.seasonLiveStateStatus.textContent='Kader wird aktualisiert.';}
  seasonLiveRefreshPromise=(async()=>{
    try{
    if(typeof renderSeasonDataCompactHeader==='function')renderSeasonDataCompactHeader();
      const season=await fetchSeasonLeagueState({});
      if(!season?.ok)throw new Error(season?.reason||'LIVE_AUTHORITY_UNAVAILABLE');
      let players=c.players,playersLoadedAt=c.playersLoadedAt||0;
      await seasonUiYield();
      if(!Number.isFinite(playersLoadedAt)||playersLoadedAt<=0||playersLoadedAt>now||now-playersLoadedAt>=SEASON_PLAYERS_MAX_AGE_MS){const snapshot=await seasonDirectoryRefresh();players=snapshot.players;playersLoadedAt=snapshot.fetchedAt;}
      seasonDirectoryBind(season,{schema:'pitti.players.v1',players,fetchedAt:playersLoadedAt});
      if(!seasonLiveAuthority(season))throw new Error('LIVE_OR_DIRECTORY_AUTHORITY_UNAVAILABLE');
      await seasonUiYield();
      const rows=seasonRosterRows(season,players,c.mine),available=seasonAvailablePlayers(season,players),availableDST=seasonAvailableSpecialTeams(season,players,'DST'),availableK=seasonAvailableSpecialTeams(season,players,'K');
      if(!rows||!available?.length||!seasonRosterAuthority(rows,season,season.roster_id))throw new Error('LIVE_ROSTER_MODEL_INVALID');
      if(lastDraftContext!==c)return{ok:false,skipped:'context-replaced'};
      if(Number(season.transaction_round)===Number(c.season?.transaction_round)&&c.season?.current_nfl_week)season.current_nfl_week=c.season.current_nfl_week;
      const next={...c,season,players,playersLoadedAt,seasonRows:rows,rankedAvailable:available,availableDST,availableK};
      // Preserve object identity for equivalent live responses; never extend an existing result deadline.
      if(seasonSemanticIdentity([{...c.season,generated_at:null},c.players])===seasonSemanticIdentity([{...season,generated_at:null},players]))Object.assign(c,next);else lastDraftContext=next;
      if(typeof regularNewsDisplay!=='undefined')regularNewsDisplay?.updateNames();
      refreshSeasonActualScores(season);
      void refreshSeasonWrMatchup(season);
      if(typeof refreshSeasonDecisionSources==='function')await refreshSeasonDecisionSources(season);
      queueSeasonRerender(false,'live');scheduleSeasonDecisionExpiry();
      if(els.seasonLiveStateStatus){els.seasonLiveStateStatus.className='notice ok';els.seasonLiveStateStatus.textContent='Live-Kader direkt von Sleeper aktualisiert.';}
      return{ok:true,trigger};
    }catch(error){
      // Keep old data visible; the unchanged five-minute authority guard still expires it.
      if(lastDraftContext===c){queueSeasonRerender(false,'live');scheduleSeasonDecisionExpiry();}
      if(els.seasonLiveStateStatus){els.seasonLiveStateStatus.className='notice warn';els.seasonLiveStateStatus.textContent='Kader-Aktualisierung fehlgeschlagen · letzter Stand bleibt sichtbar; Aktionen nur mit frischer Live-Authority.';}
      return{ok:false,error:error?.message||String(error)};
    }finally{seasonLiveRefreshPromise=null;if(els.seasonRefreshLiveBtn)els.seasonRefreshLiveBtn.disabled=false;renderSeasonLiveStateFreshness(els.seasonLiveStateStatus?.textContent||'');}
  })();
  return seasonLiveRefreshPromise;
}

let seasonBootstrapBusy=false;
const SEASON_BOOTSTRAP_WATCHDOG_MS=26000;
function seasonBootstrapWatchdogArm(){
  const token=String(Date.now())+'-'+Math.random().toString(36).slice(2);store.setText('v118_seasonBootstrapToken',token);
  setTimeout(()=>{
    if(store.text('v118_seasonBootstrapToken','')!==token)return;
    if(els.seasonLiveStateStatus&&els.seasonLiveStateStatus.textContent.includes('geladen')){els.seasonLiveStateStatus.className='notice bad';els.seasonLiveStateStatus.textContent='Kader-Aktualisierung fehlgeschlagen · Startup-Watchdog · keine Aktion freigegeben.';}
    if(els.rosterStatus&&els.rosterStatus.textContent==='Live-Kader wird geladen…'){els.rosterStatus.className='notice warn';els.rosterStatus.textContent='Season Auto-Sync FAIL-CLOSED · Startup-Watchdog · keine FA-Aktion freigegeben.';}
  },SEASON_BOOTSTRAP_WATCHDOG_MS);
  return token;
}
function seasonBootstrapWatchdogClear(token){if(store.text('v118_seasonBootstrapToken','')===token)store.setText('v118_seasonBootstrapToken','');}

function renderSeasonLiveStateFreshness(note=''){
  const season=lastDraftContext?.season,now=Date.now(),bootstrap=Number(localStorage.getItem('v118_seasonBootstrapAt')||0);
  const stamp=season?(season.ok===true&&season.source==='Sleeper direct'?season.generated_at:0):(bootstrap>0&&now-bootstrap<=300000?bootstrap:0);
  const t=Number.isFinite(stamp)&&stamp>0&&stamp<=now?stamp:0,age=t?now-t:Infinity;
  if(els.seasonLiveStateAge)els.seasonLiveStateAge.textContent=!t?'nicht geladen':age<60000?'< 1 Min.':age<3600000?Math.round(age/60000)+' Min.':Math.round(age/3600000)+' Std.';
  if(els.seasonLiveStateStatus&&!seasonBootstrapBusy)els.seasonLiveStateStatus.textContent=note||(!t?'Live-Kader noch nicht geladen.':'Live-Kader direkt von Sleeper · zuletzt erfolgreich aktualisiert.');
  if(typeof renderSeasonDataCompactHeader==='function')renderSeasonDataCompactHeader();
}
async function bootstrapSeasonWorkspace({force=false}={}){
  if(seasonBootstrapBusy||seasonLiveRefreshPromise||seasonRenderRunning){if(force&&els.seasonLiveStateStatus)els.seasonLiveStateStatus.textContent='Kader-Aktualisierung läuft bereits …';return{ok:false,busy:true};}
  if(!navigator.onLine){if(els.seasonLiveStateStatus){els.seasonLiveStateStatus.className='notice warn';els.seasonLiveStateStatus.textContent='Offline · letzter erfolgreicher Live-Kader bleibt sichtbar.';}return{ok:false,offline:true};}
  seasonBootstrapBusy=true;seasonRenderRunning=true;
  const bootstrapWatchdogToken=seasonBootstrapWatchdogArm();
  if(els.seasonRefreshLiveBtn){els.seasonRefreshLiveBtn.disabled=true;els.seasonRefreshLiveBtn.textContent='Kader lädt …';}
  if(els.seasonLiveStateStatus){els.seasonLiveStateStatus.className='notice';els.seasonLiveStateStatus.textContent='Live-Kader wird direkt von Sleeper geladen …';}
  let stage='league-state';
  try{
    if(els.seasonLiveStateStatus)els.seasonLiveStateStatus.textContent='1/3 Sleeper-Liga und Kader werden geladen …';
    const season=await fetchSeasonLeagueState({});
    if(!season?.ok)throw new Error(season?.reason||'SEASON_LEAGUE_STATE_UNAVAILABLE');
    stage='player-directory';
    await seasonUiYield();
    const cached=await seasonDirectoryCached();
    seasonDirectoryBind(season,cached);
    seasonRosterShell(season,cached?.players||{});
    await seasonUiYield();
    if(els.seasonLiveStateStatus)els.seasonLiveStateStatus.textContent='2/3 Sleeper-Spielerverzeichnis wird geprüft …';
    const directory=seasonDirectoryFresh(cached)?cached:await seasonDirectoryRefresh();
    const players=directory.players;
    seasonDirectoryBind(season,directory);
    await seasonUiYield();
    let draft=null,picks=[],mine=[],teams=10,total=150,slot=Number(els.slot.value||9);
    // Completed draft history is loaded only by the explicit Draft archive path.
    // Live ownership/roster identity is already proven; it must not wait for history.
    stage='live-season-model';
    if(els.seasonLiveStateStatus)els.seasonLiveStateStatus.textContent='3/3 Kader und Saisonflächen werden berechnet …';
    const rows=seasonRosterRows(season,players,mine),available=seasonAvailablePlayers(season,players),availableDST=seasonAvailableSpecialTeams(season,players,'DST'),availableK=seasonAvailableSpecialTeams(season,players,'K');
    if(!rows)throw new Error('MY_ROSTER_UNRESOLVED');
    if(!Array.isArray(available)||available.length===0)throw new Error('SEASON_FA_POOL_ZERO_INVALID');
    const counts=postDraftRosterCounts(rows);
    els.rosterStatus.className='notice ok';els.rosterStatus.textContent='LIVE Sleeper · '+rows.length+' Spieler · Reserve/IR '+rows.filter(x=>x.seasonStatus==='RESERVE').length+' · Auto-Sync beim Start.';
    els.rosterSummary.innerHTML='';els.rosterSummary.style.display='none';
    els.rosterList.innerHTML=seasonLineupHtml(rows,season);
    lastDraftContext={id:LIVE_DRAFT_ID_2026,current:total,players,picks,mine,teams,rankedAvailable:available||[],availableDST,availableK,draftComplete:true,season,seasonRows:rows,specialTeamsModel:SEASON_SPECIAL_TEAMS_MODEL,historicalDraftAvailable:!!draft,playersLoadedAt:directory.fetchedAt};
    if(typeof regularNewsDisplay!=='undefined')regularNewsDisplay?.updateNames();
    lastPostDraftPairs=[];
    refreshSeasonActualScores(season);
    void refreshSeasonWrMatchup(season);
    if(typeof refreshSeasonDecisionSources==='function')await refreshSeasonDecisionSources(season);
    // Hydrate the existing startup source lanes before the single initial computation.
    if(typeof refreshSeasonRankings==='function')await Promise.allSettled([refreshSeasonRankings({auto:true}),refreshTradeValues({auto:true})]);
    seasonInputIdentity=seasonCurrentInputIdentity();
    stage='season-surfaces';seasonRenderRunning=true;
    const renderContext=lastDraftContext,renderRevision=seasonRenderRevision,renderDeadline=seasonDecisionDeadline(renderContext,Date.now());
    seasonRenderPassCurrent.diagnostic?.record('PASS_START',{stage:'bootstrap',context:renderContext,revision:renderRevision,deadline:renderDeadline});
    const current=()=>seasonRenderPassCurrent(renderContext,renderRevision,renderDeadline);
    for(const el of [els.waiverList,els.tradeList,els.seasonActionList])if(el)el.innerHTML='';
    await seasonUiYield();
    if(!current())return{ok:false,skipped:'render-superseded'};
    const lineupLane=await runSeasonSurface('Aufstellung',()=>renderRosterBenchAudit(rows,players,total,true),els.rosterBenchStatus,els.rosterBenchList);
    await seasonUiYield();
    if(!current())return{ok:false,skipped:'render-superseded'};
    const faLane=await runSeasonSurface('FA-vs-Roster',()=>renderRosterFaAudit(rows,available||[],true,{render:false,cooperative:true}),els.rosterFaStatus,els.rosterFaList);
    await seasonUiYield();
    if(!current())return{ok:false,skipped:'render-superseded'};
    await runSeasonSurface('Trades',()=>renderTradeWorkspace(picks,players,slot,teams,true,{cooperative:true}),els.tradeStatus,els.tradeList);
    if(!current())return{ok:false,skipped:'render-superseded'};
    if(faLane.ok){
    await seasonUiYield();
      if(!current())return{ok:false,skipped:'render-superseded'};
      await runSeasonSurface('Waiver/FA',()=>renderWaiverWorkspace(true),els.waiverStatus,els.waiverList);
      if(!current())return{ok:false,skipped:'render-superseded'};
      await runSeasonSurface('Action Board',()=>renderSeasonActionBoard(true),els.seasonActionStatus,els.seasonActionList);
    }else{
      blockSeasonDependentSurface('Waiver/FA','FA-vs-Roster',els.waiverStatus,els.waiverList);
      blockSeasonDependentSurface('Action Board','FA-vs-Roster',els.seasonActionStatus,els.seasonActionList);
    }
    if(!current())return{ok:false,skipped:'render-superseded'};
    updateStatus();renderSeasonRankingFreshness();
    seasonCompletedDeadline=renderDeadline;
  if(els.rosterBenchList){
    els.rosterBenchList.briefingLineup=lineupLane?.value?{plan:lineupLane.value,context:renderContext,revision:renderRevision,deadline:renderDeadline}:null;
    const open=typeof $==='function'&&$('seasonBriefingOutput');
    if(open?.hidden===false)renderSeasonBriefing();
  }
    scheduleSeasonDecisionExpiry();
    localStorage.setItem('v118_seasonBootstrapAt',String(Date.now()));
    if(els.seasonLiveStateStatus){els.seasonLiveStateStatus.className='notice ok';els.seasonLiveStateStatus.textContent='Live-Kader direkt von Sleeper aktualisiert.';}
    seasonRenderPassCurrent.diagnostic?.record('PASS_DONE',{stage:'bootstrap',context:renderContext,revision:renderRevision});
    return{ok:true};
  }catch(e){
    seasonRenderPassCurrent.diagnostic?.record('ERROR',{stage:'bootstrap',reason:'UNEXPECTED_ERROR',errorType:e?.name});
    const reason=stage+' · '+(e?.message||String(e));console.error('PITTI season bootstrap failed',stage,e);
    if(els.rosterStatus){els.rosterStatus.className='notice warn';els.rosterStatus.textContent='Season Auto-Sync FAIL-CLOSED · '+esc(reason)+' · keine FA-Aktion freigegeben.';}
    if(els.waiverStatus){els.waiverStatus.className='notice bad';els.waiverStatus.textContent='Season Auto-Sync FAIL-CLOSED · '+reason+' · keine Aktion freigegeben.';els.waiverList.innerHTML='';}
    if(els.tradeStatus){els.tradeStatus.className='notice bad';els.tradeStatus.textContent='Season Auto-Sync FAIL-CLOSED · '+reason+' · keine Aktion freigegeben.';els.tradeList.innerHTML='';}
    if(els.seasonLiveStateStatus){els.seasonLiveStateStatus.className='notice bad';els.seasonLiveStateStatus.textContent='Kader-Aktualisierung fehlgeschlagen · '+reason;}
    return{ok:false,error:reason};
  }finally{
    seasonBootstrapBusy=false;seasonRenderRunning=false;seasonRenderQueued=false;
    if(els.seasonRefreshLiveBtn){els.seasonRefreshLiveBtn.disabled=false;els.seasonRefreshLiveBtn.textContent='Kader aktualisieren';}
    seasonBootstrapWatchdogClear(bootstrapWatchdogToken);
    renderSeasonLiveStateFreshness(els.seasonLiveStateStatus?.textContent||'');
  }
}
/* rc4.176 — no premature Season execution: initialize the full module first. */

async function fetchDraftFresh(id){
  const first=await fetchDraft(id);
  // Die Kontrollabfrage darf nicht erneut den ~NFL-Spielerpool laden: genau dieser doppelte
  // Großrequest konnte den Snapshot-Pfad unnötig blockieren. Nur Draft+Picks werden verifiziert.
  await new Promise(r=>setTimeout(r,220));
  try{
    const bust=`${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const[draft,picks]=await Promise.all([jf(`${S}/draft/${id}?_=${bust}`,'Draft-Kontrolle',3500),jf(`${S}/draft/${id}/picks?_=${bust}`,'Picks-Kontrolle',3500)]);
    return (picks?.length||0)>=(first.picks?.length||0)?{draft,picks,players:first.players}:first;
  }catch{return first}
}

function pinfo(id,m,players){const p=players[id]||{};return{name:m?.first_name&&m?.last_name?`${m.first_name} ${m.last_name}`:(p.full_name||m?.player_name||id),pos:String(m?.position||p.position||'?').toUpperCase(),team:String(m?.team||p.team||'FA').toUpperCase(),searchRank:Number(p.search_rank),injury:p.injury_status||null,bye:p.bye_week||null,yearsExp:Number.isFinite(Number(p.years_exp))?Number(p.years_exp):null}}
function draftSlotAtPick(p,teams){const r=Math.floor((p-1)/teams)+1,w=(p-1)%teams+1;return r%2?w:teams-w+1}
function nextOwn(current,teams,slot,total){for(let p=current;p<=total;p++){if(draftSlotAtPick(p,teams)===slot)return p}return null}
function panelHasVerifiedExperts(id){
  return !!id && Object.keys(panels[id]?.members||{}).some(eid=>rankCache[eid]?.verifiedIndividual&&!rankCache[eid]?.duplicateOf);
}
function panelSelectable(id){
  if(!id||!Object.keys(panelRanks[id]||{}).length)return false;
  if(/^expert-v[2345]-(qb|rb|wr|te)$/.test(id))return true;
  return panelHasVerifiedExperts(id);
}
function panelFor(pos){
  const preferred=positionPanels[pos];
  if(panelSelectable(preferred))return preferred;
  if(panelSelectable(activePanelId))return activePanelId;
  return Object.keys(panelRanks).find(panelSelectable)||preferred||activePanelId;
}
function sanitizeExpertPanelRow(id,row){
  if(!row)return null;
  const weights=panels[id]?.weights||{};
  const intended=Object.keys(weights).filter(name=>Number(weights[name])>0);
  if(!intended.length||!Array.isArray(row.individual))return row;
  const allowed=new Set(intended.map(norm));
  const vals=row.individual.filter(x=>x?.expertName&&allowed.has(norm(x.expertName))&&Number.isFinite(Number(x.rank)));
  if(!vals.length)return row;
  const present=new Set(vals.map(x=>norm(x.expertName))),missing=intended.filter(name=>!present.has(norm(name)));
  const raw=vals.map(x=>({...x,effectiveWeight:Number(weights[x.expertName]??x.effectiveWeight??0)})).filter(x=>x.effectiveWeight>0);
  const sw=raw.reduce((z,x)=>z+x.effectiveWeight,0);
  if(!sw)return {...row,individual:vals,missingExperts:missing,coverageStatus:missing.length?'INCOMPLETE_RIGHT_CENSORED_OR_SOURCE_UNKNOWN':'COMPLETE'};
  const rank=raw.reduce((z,x)=>z+Number(x.rank)*x.effectiveWeight,0)/sw;
  const posVals=raw.filter(x=>Number.isFinite(Number(x.posRank))&&Number(x.posRank)>0);
  const posSw=posVals.reduce((z,x)=>z+x.effectiveWeight,0);
  const posRank=posSw?posVals.reduce((z,x)=>z+Number(x.posRank)*x.effectiveWeight,0)/posSw:row.posRank;
  const variance=raw.reduce((z,x)=>z+x.effectiveWeight*(Number(x.rank)-rank)**2,0)/sw;
  return {...row,rank,mean:rank,overallRank:rank,posRank,sd:Math.sqrt(variance),n:raw.length,intendedN:intended.length,coverage:raw.length/intended.length,coverageStatus:missing.length?'INCOMPLETE_RIGHT_CENSORED_OR_SOURCE_UNKNOWN':'COMPLETE',missingExperts:missing,individual:raw.sort((a,b)=>Number(a.rank)-Number(b.rank))};
}
function rankFor(name,pos){const id=panelFor(pos),r=panelRanks[id]?.[norm(name)],clean=sanitizeExpertPanelRow(id,r);return clean?{...clean,panel:panels[id]?.name||id,panelId:id}:null}
function verifiedIndividualEntries(r){
  const list=Array.isArray(r?.individual)?r.individual:[];
  const panel=panels[r?.panelId]||{};
  // Embedded Expert-v2/v3 boards are already frozen, audited source artifacts. Their
  // individual rows do not depend on the live FantasyPros rankCache verification flags.
  // Live panels still require the per-expert verifiedIndividual flag.
  return panel.shadow
    ? list.filter(v=>v?.expertName&&Number.isFinite(Number(v.rank)))
    : list.filter(v=>rankCache[v?.expertId]?.verifiedIndividual&&!rankCache[v?.expertId]?.duplicateOf);
}
function adpFor(name){const v=Number(adp[norm(name)]);return Number.isFinite(v)&&v>0?v:NaN}
function agreement(sd,n){if(!n||n<2)return'Einzelmeinung';if(sd<=3)return'Sehr hoher Konsens';if(sd<=7)return'Hoher Konsens';if(sd<=12)return'Umstritten';return'Stark umstritten'}
function returnChance(next,a){if(!Number.isFinite(next)||!Number.isFinite(a))return null;/* P(Spieler ist am Folgepick noch da): ADP als Marktmittel, bewusst enger als die alte Kurve. */return clamp(1/(1+Math.exp((next-a)/4)),.01,.99)}
function rosterState(mine,players,current=1){
  const c={QB:0,RB:0,WR:0,TE:0},byes={QB:{},RB:{},WR:{},TE:{}},irEligible=mine.filter(pick=>{const st=String(pinfo(String(pick.player_id),pick.metadata,players).injury||'').toUpperCase();return st==='PUP'||st==='IR'}).length;
  for(const pick of mine){const p=pinfo(String(pick.player_id),pick.metadata,players);if(c[p.pos]!=null){c[p.pos]++;if(p.bye)byes[p.pos][p.bye]=(byes[p.pos][p.bye]||0)+1}}
  // v11: Replacement-Level statt bloßer leerer Startposition. In 10-Team/1QB ist QB1
  // aufschiebbar, QB2 fast immer verschwendeter Bench-Value. TE1 ist sogar bis nach dem
  // Draft aufschiebbar; TE2 wird ähnlich hart wie QB2 behandelt.
  const qbNeed=c.QB===0?(current>=125?13:current>=95?9:current>=65?4:1):(current>=141?-2:current>=121?-10:-24);
  const teNeed=c.TE===0?(current>=130?1.5:current>=80?1:0.5):(current>=141?-4:current>=121?-12:-22);
  const rbNeed=c.RB<2?9:c.RB<4?6:c.RB<6?3.5:c.RB<8?1.5:0;
  const wrNeed=c.WR<3?8:c.WR<5?4:c.WR<6?1.5:c.WR<7?0:-2;
  return{counts:c,need:{QB:qbNeed,RB:rbNeed,WR:wrNeed,TE:teNeed},byes,irEligible,irSlots:1};
}
function rosterExceptionPenalty(pos,state,current,rank,adp){
  if(pos==='QB'&&state.counts.QB>=1){
    // Ausnahme nur bei absurd gefallenem Elite-Value; normale QB12-20 sollen nie RB/WR-Lottery-Tickets verdrängen.
    const elite=rank<=45&&Number.isFinite(adp)&&current-adp>=35;
    if(current>=141)return elite?0:-8;
    if(current>=121)return elite?-4:-24;
    return elite?-8:-42;
  }
  if(pos==='TE'&&state.counts.TE>=1){
    const elite=rank<=35&&Number.isFinite(adp)&&current-adp>=30;
    if(current>=141)return elite?0:-10;
    if(current>=121)return elite?-5:-26;
    return elite?-7:-38;
  }
  return 0;
}
function lateUpsideBonus(p,current,state){
  let b=0;
  if(current>=90&&p.pos==='RB')b+=current>=125?5:3;
  if(current>=120&&p.pos==='WR'&&state.counts.WR>=6)b-=2;
  return b;
}

function strategyLabel(mode){return mode==='balanced'?'Balanced / Anti-Reach (v10)':'Progressive Upside (v11)'}
function progressiveStage(current){
  if(current<81)return 0;      // Starter-Value dominiert
  if(current<101)return 1;     // Übergang: Startertiefe + Ceiling
  if(current<121)return 2;     // Bench-Aufbau: asymmetrischer Upside-Pfad
  return 3;                    // Endgame: Trigger-EV + Opportunity Cost
}
function progressiveUpsideBonus(p,current,state){
  const stage=progressiveStage(current);if(!stage)return 0;
  let b=0;
  // RB-Upside steigt ab Runde 9 graduell. Rookie/Year-2-Profile bekommen einen kleinen
  // Zusatz, weil ihr Rollenwert in der zweiten Saisonhälfte besonders stark springen kann.
  if(p.pos==='RB')b += [0,2.0,4.0,6.5][stage];
  if((p.pos==='RB'||p.pos==='WR')&&p.yearsExp!=null&&p.yearsExp<=1)b += [0,1.0,2.0,3.5][stage];
  // Ein sehr tiefer WR-Room bleibt ein Tiebreaker, wird aber nicht zum harten Ausschluss.
  if(p.pos==='WR'&&state.counts.WR>=6)b -= state.counts.WR>=7?[0,1.5,3,4.5][stage]:[0,.75,1.5,2.5][stage];
  return b;
}
function strategyStatusText(mode){
  return mode==='balanced'
    ? 'BALANCED / ANTI-REACH: eingefrorene Referenzstrategie. Panel/ADP und Warten bleiben auch spät stark gewichtet.'
    : 'PROGRESSIVE UPSIDE: Standard. Ab Runde 9 steigt Ceiling-Gewichtung graduell; späte Reaches werden bei plausiblen Breakout-Pfaden toleranter.';
}
function injuryStashAdjustment(p,current,state){
  // Liga: ein IR-Slot; PUP ist nach den verifizierten aktuellen Einstellungen IR-eligible.
  // Ein freier Slot erzeugt keinen künstlichen Ceiling-Bonus, reduziert aber im Endgame die
  // Opportunity Cost und darf als Tiebreaker wirken, weil direkt nach dem Draft ein FA nachrücken kann.
  const st=String(p.injury||'').toUpperCase(),freeIr=(state.irEligible||0)<(state.irSlots||0);
  if(st==='PUP')return freeIr?(current>=121?2.5:0):-4.0;
  if(st==='IR')return freeIr?-6:-12; // IR bleibt vorsichtig, bis Return/season-ending extern geklärt ist.
  return 0;
}

function marginalRosterUtility(p,current,state){
  // Soft roster economics, never a positional cap. The relevant comparison is marginal
  // championship option value: after WR6, another WR must clear an increasingly meaningful
  // hurdle versus RB contingency/upside, while exceptional panel/value edges remain draftable.
  const c=state.counts||{},n=Number(c[p.pos]||0);let x=0;
  if(p.pos==='RB'&&current>=81){
    if(n>=7)x-=3.5;
    else if(n>=6)x-=2;
    else if(current>=121&&n<=4)x+=3.5;
    else if(current>=101&&n<=4)x+=2;
    else if(n<=3)x+=1;
  }
  if(p.pos==='WR'&&current>=81){
    const rb=Number(c.RB||0);
    if(current>=121&&n>=8)x-=20;
    else if(current>=121&&n>=7)x-=17;
    else if(current>=121&&n>=6)x-=14;
    else if(current>=101&&n>=8)x-=12;
    else if(current>=101&&n>=7)x-=9;
    else if(current>=101&&n>=6)x-=6;
    else if(n>=8)x-=8;
    else if(n>=7)x-=6;
    else if(n>=6)x-=4;
    else if(n<=4)x+=.5;
    // Portfolio imbalance matters independently of raw WR count. It remains a soft
    // opportunity-cost term, never a cap: exceptional WR value may still overcome it.
    if(n>=6&&rb<=4)x-=current>=121?3:1.5;
    // Repeated strict-Coach mocks reached WR9 while carrying only two or three RBs.
    // Once WR7+ and RB<=3 coexist, the next WR must clear an additional meaningful
    // championship-utility hurdle instead of winning on panel rank alone.
    if(n>=7&&rb<=3)x-=6;
  }
  if(p.pos==='QB'&&n===0&&current>=130)x+=7;
  if(p.pos==='TE'&&n===0&&current>=120)x+=4;
  return x;
}


// Opponent Model v1. Evidence-weighted: only tendencies supported by historical review/user observations.
// Candidate-specific traits stay deliberately modest; they modify return pressure, never override the panel.
const MANAGER_PROFILES={
  basti:{label:'Basti',pos:{WR:.10,RB:.05},confidence:'mittel-hoch',history:{years:8,firstQB:6.1,firstTE:7.8,recentQB:7.0,recentTE:8.7},traits:{rookieRB:.18,bears:.06,lateReach:.12,bearsTargets:.08}},
  michael:{label:'Michael',pos:{TE:-.08,RB:.03,WR:.06},confidence:'hoch',history:{years:6,firstQB:6.4,firstTE:8.0,recentQB:7.7,recentTE:12.0},traits:{knownNames:.10,rookie:-.10}},
  'pascal voerde':{label:'Pascal / Voerde',pos:{},confidence:'mittel',history:{years:9,firstQB:5.4,firstTE:5.3,recentQB:7.0,recentTE:3.7},traits:{unconventional:.05}},
  'dutch marc':{label:'Dutch-Marc',pos:{QB:.06,TE:.06},confidence:'mittel-hoch',history:{years:8,firstQB:5.1,firstTE:4.5,recentQB:5.3,recentTE:5.0},traits:{}},
  'pascal geldern':{label:'Pascal / Gelderner',pos:{WR:.05},confidence:'mittel',history:{years:2,firstQB:3.0,firstTE:4.5,recentQB:3.0,recentTE:4.5},traits:{waitQBTE:.07,wrEarly:.05,unconventional:.05}},
  thomas:{label:'Thomas',pos:{QB:.03,TE:.03},confidence:'mittel',traits:{}},
  giuliano:{label:'Giuliano',pos:{QB:.04,TE:.04},confidence:'mittel',history:{years:6,firstQB:5.7,firstTE:5.3,recentQB:6.0,recentTE:5.5},traits:{}},
  // 2021 all-rookie was a confirmed one-season theme and is intentionally excluded from normal Björn tendencies.
  bjorn:{label:'Björn',pos:{RB:.10},confidence:'mittel-hoch',history:{years:7,firstQB:8.2,firstTE:8.4,recentQB:9.0,recentTE:9.0,excludeTheme2021:true},traits:{recentEarlyRB:.08}},
  bjoern:{label:'Björn',pos:{RB:.10},confidence:'mittel-hoch',history:{years:7,firstQB:8.2,firstTE:8.4,recentQB:9.0,recentTE:9.0,excludeTheme2021:true},traits:{recentEarlyRB:.08}},
  'dusseldorf marc':{label:'Düsseldorf-Marc',pos:{},confidence:'niedrig',traits:{}}
};
const MANAGER_PROFILE_DATA={"generated":"2026-08-14","leaguePhaseShares":{"early":{"DEF":0,"K":0,"QB":0.0787,"RB":0.4618,"TE":0.0657,"WR":0.3938},"end":{"DEF":0.1347,"K":0.1281,"QB":0.1043,"RB":0.2084,"TE":0.0888,"WR":0.3357},"late":{"DEF":0.0898,"K":0.0626,"QB":0.1249,"RB":0.2627,"TE":0.1254,"WR":0.3347},"mid1":{"DEF":0.0013,"K":0.0007,"QB":0.1273,"RB":0.2784,"TE":0.1364,"WR":0.4559},"mid2":{"DEF":0.0731,"K":0.0752,"QB":0.0963,"RB":0.2616,"TE":0.1014,"WR":0.3924}},"profiles":{"Basti":{"excludedYears":[],"identity":"Bastian","phaseShares":{"early":{"DEF":0,"K":0,"QB":0.0648,"RB":0.3657,"TE":0.216,"WR":0.3536},"end":{"DEF":0.144,"K":0.2242,"QB":0.0238,"RB":0.3335,"TE":0.0064,"WR":0.2682},"late":{"DEF":0,"K":0,"QB":0.1423,"RB":0.3593,"TE":0.1958,"WR":0.3026},"mid1":{"DEF":0,"K":0,"QB":0.0731,"RB":0.2195,"TE":0.0746,"WR":0.6328},"mid2":{"DEF":0,"K":0,"QB":0.097,"RB":0.0949,"TE":0.0367,"WR":0.7713}},"positions":{"DEF":{"finalCount":0.48,"firstRound":14.49,"firstRoundSd":1.17,"recentTaken":0.481,"takenRate":0.556},"K":{"finalCount":0.75,"firstRound":14.67,"firstRoundSd":0.66,"recentTaken":0.749,"takenRate":0.667},"QB":{"finalCount":1.21,"firstRound":7.92,"firstRoundSd":3.4,"recentTaken":1,"takenRate":1},"RB":{"finalCount":4.23,"firstRound":1.7,"firstRoundSd":0.93,"recentTaken":1,"takenRate":1},"TE":{"finalCount":1.59,"firstRound":6.18,"firstRoundSd":3.67,"recentTaken":1,"takenRate":1},"WR":{"finalCount":7.08,"firstRound":2.48,"firstRoundSd":1.49,"recentTaken":1,"takenRate":1}},"sampleYears":9,"years":[2017,2018,2019,2020,2021,2022,2023,2024,2025]},"Bjoern":{"excludedYears":[2021,2023],"identity":"Bjoern","phaseShares":{"early":{"DEF":0,"K":0,"QB":0.0179,"RB":0.671,"TE":0,"WR":0.3112},"end":{"DEF":0.1483,"K":0.0514,"QB":0.1376,"RB":0.1504,"TE":0.1715,"WR":0.3408},"late":{"DEF":0.1647,"K":0,"QB":0.1495,"RB":0.1231,"TE":0.1283,"WR":0.4345},"mid1":{"DEF":0,"K":0,"QB":0,"RB":0.194,"TE":0.1195,"WR":0.6865},"mid2":{"DEF":0,"K":0.0179,"QB":0.1375,"RB":0.3333,"TE":0.1283,"WR":0.383}},"positions":{"DEF":{"finalCount":0.99,"firstRound":13.34,"firstRoundSd":1.49,"recentTaken":0.961,"takenRate":0.857},"K":{"finalCount":0.23,"firstRound":13.73,"firstRoundSd":3.78,"recentTaken":0.225,"takenRate":0.429},"QB":{"finalCount":1.37,"firstRound":9.53,"firstRoundSd":2.9,"recentTaken":0.961,"takenRate":0.857},"RB":{"finalCount":4.47,"firstRound":2.16,"firstRoundSd":1.77,"recentTaken":1,"takenRate":1},"TE":{"finalCount":1.7,"firstRound":8.66,"firstRoundSd":3.84,"recentTaken":1,"takenRate":1},"WR":{"finalCount":6.58,"firstRound":3.04,"firstRoundSd":1.32,"recentTaken":1,"takenRate":1}},"sampleYears":7,"years":[2017,2018,2019,2020,2022,2024,2025]},"Dutch Marc":{"excludedYears":[],"identity":"Marc_Dutch","phaseShares":{"early":{"DEF":0,"K":0,"QB":0.0985,"RB":0.4744,"TE":0.0455,"WR":0.3816},"end":{"DEF":0.187,"K":0.2324,"QB":0.0089,"RB":0.1602,"TE":0.2301,"WR":0.1813},"late":{"DEF":0.1745,"K":0.0719,"QB":0.2113,"RB":0.2572,"TE":0,"WR":0.2851},"mid1":{"DEF":0,"K":0,"QB":0.2387,"RB":0.2021,"TE":0.2741,"WR":0.2851},"mid2":{"DEF":0.017,"K":0.0236,"QB":0.0099,"RB":0.4438,"TE":0.0909,"WR":0.4148}},"positions":{"DEF":{"finalCount":1.2,"firstRound":11.8,"firstRoundSd":1.42,"recentTaken":1,"takenRate":1},"K":{"finalCount":1.06,"firstRound":13.14,"firstRoundSd":1.41,"recentTaken":1,"takenRate":1},"QB":{"finalCount":1.7,"firstRound":4.43,"firstRoundSd":1.13,"recentTaken":1,"takenRate":1},"RB":{"finalCount":4.67,"firstRound":1.81,"firstRoundSd":0.68,"recentTaken":1,"takenRate":1},"TE":{"finalCount":2,"firstRound":4.52,"firstRoundSd":1.16,"recentTaken":1,"takenRate":1},"WR":{"finalCount":4.71,"firstRound":1.46,"firstRoundSd":0.73,"recentTaken":1,"takenRate":1}},"sampleYears":9,"years":[2017,2018,2019,2020,2021,2022,2023,2024,2025]},"Giuliano":{"excludedYears":[],"identity":"Giuliano","phaseShares":{"early":{"DEF":0,"K":0,"QB":0.0158,"RB":0.493,"TE":0.0816,"WR":0.4096},"end":{"DEF":0.2128,"K":0.1982,"QB":0.2194,"RB":0.1211,"TE":0.0632,"WR":0.1853},"late":{"DEF":0.1121,"K":0.0816,"QB":0.0377,"RB":0.2261,"TE":0.214,"WR":0.3285},"mid1":{"DEF":0,"K":0,"QB":0.1404,"RB":0.3333,"TE":0.0638,"WR":0.4625},"mid2":{"DEF":0.0491,"K":0.0377,"QB":0.1771,"RB":0.1438,"TE":0.3283,"WR":0.2639}},"positions":{"DEF":{"finalCount":1.17,"firstRound":12.67,"firstRoundSd":2.13,"recentTaken":1,"takenRate":1},"K":{"finalCount":1,"firstRound":13.17,"firstRoundSd":2.36,"recentTaken":1,"takenRate":1},"QB":{"finalCount":1.82,"firstRound":6.19,"firstRoundSd":1.8,"recentTaken":1,"takenRate":1},"RB":{"finalCount":3.98,"firstRound":1.38,"firstRoundSd":0.61,"recentTaken":1,"takenRate":1},"TE":{"finalCount":2.27,"firstRound":5.73,"firstRoundSd":1.67,"recentTaken":1,"takenRate":1},"WR":{"finalCount":4.99,"firstRound":1.92,"firstRoundSd":0.91,"recentTaken":1,"takenRate":1}},"sampleYears":7,"years":[2018,2019,2020,2021,2023,2024,2025]},"Marc Düsseldorf":{"excludedYears":[],"identity":"Marc_Duesseldorf","phaseShares":{"early":{"DEF":0,"K":0,"QB":0.3349,"RB":0.1433,"TE":0.0379,"WR":0.4839},"end":{"DEF":0.1777,"K":0.0831,"QB":0.0348,"RB":0,"TE":0.1178,"WR":0.5866},"late":{"DEF":0.0379,"K":0,"QB":0.1543,"RB":0.2427,"TE":0.2954,"WR":0.2696},"mid1":{"DEF":0,"K":0,"QB":0.1395,"RB":0.3333,"TE":0,"WR":0.5271},"mid2":{"DEF":0.1016,"K":0.1016,"QB":0.0527,"RB":0.4613,"TE":0.1543,"WR":0.1285}},"positions":{"DEF":{"finalCount":1,"firstRound":12.51,"firstRoundSd":2.54,"recentTaken":1,"takenRate":1},"K":{"finalCount":0.58,"firstRound":11.3,"firstRoundSd":3.49,"recentTaken":0.577,"takenRate":0.75},"QB":{"finalCount":2.16,"firstRound":3.45,"firstRoundSd":1.8,"recentTaken":1,"takenRate":1},"RB":{"finalCount":3.54,"firstRound":4.45,"firstRoundSd":1.92,"recentTaken":1,"takenRate":1},"TE":{"finalCount":1.85,"firstRound":8.01,"firstRoundSd":3.14,"recentTaken":1,"takenRate":1},"WR":{"finalCount":6.15,"firstRound":1.86,"firstRoundSd":1.5,"recentTaken":1,"takenRate":1}},"sampleYears":4,"years":[2021,2022,2024,2025]},"Michael":{"excludedYears":[],"identity":"Michael_Polk","phaseShares":{"early":{"DEF":0,"K":0,"QB":0,"RB":0.3765,"TE":0,"WR":0.6235},"end":{"DEF":0.2204,"K":0.1644,"QB":0.0803,"RB":0.1115,"TE":0.0655,"WR":0.3578},"late":{"DEF":0,"K":0,"QB":0.06,"RB":0.0911,"TE":0.3022,"WR":0.5467},"mid1":{"DEF":0,"K":0,"QB":0.1576,"RB":0.3225,"TE":0.0311,"WR":0.4887},"mid2":{"DEF":0,"K":0,"QB":0.1157,"RB":0.3752,"TE":0,"WR":0.5091}},"positions":{"DEF":{"finalCount":0.75,"firstRound":15.54,"firstRoundSd":0.5,"recentTaken":0.75,"takenRate":0.8},"K":{"finalCount":0.56,"firstRound":15,"firstRoundSd":0,"recentTaken":0.56,"takenRate":0.6},"QB":{"finalCount":1.27,"firstRound":6.75,"firstRoundSd":2.3,"recentTaken":1,"takenRate":1},"RB":{"finalCount":3.88,"firstRound":1.96,"firstRoundSd":0.63,"recentTaken":1,"takenRate":1},"TE":{"finalCount":1.22,"firstRound":9.78,"firstRoundSd":1.59,"recentTaken":1,"takenRate":1},"WR":{"finalCount":7.72,"firstRound":1.22,"firstRoundSd":0.42,"recentTaken":1,"takenRate":1}},"sampleYears":6,"years":[2020,2021,2022,2023,2024,2025]},"Pascal Gelderner":{"excludedYears":[],"identity":"Pascal_Gelderner","phaseShares":{"early":{"DEF":0,"K":0,"QB":0.1844,"RB":0.3333,"TE":0.0772,"WR":0.4051},"end":{"DEF":0.1489,"K":0,"QB":0.3333,"RB":0.1489,"TE":0,"WR":0.3688},"late":{"DEF":0.1072,"K":0.2261,"QB":0,"RB":0.1072,"TE":0.3333,"WR":0.2261},"mid1":{"DEF":0,"K":0,"QB":0.1489,"RB":0.1844,"TE":0.2561,"WR":0.4105},"mid2":{"DEF":0.0772,"K":0.1072,"QB":0,"RB":0.4051,"TE":0,"WR":0.4105}},"positions":{"DEF":{"finalCount":1,"firstRound":10.88,"firstRoundSd":2.04,"recentTaken":1,"takenRate":1},"K":{"finalCount":1,"firstRound":10.25,"firstRoundSd":1.74,"recentTaken":1,"takenRate":1},"QB":{"finalCount":2,"firstRound":3.45,"firstRoundSd":0.5,"recentTaken":1,"takenRate":1},"RB":{"finalCount":3.54,"firstRound":2.13,"firstRoundSd":0.87,"recentTaken":1,"takenRate":1},"TE":{"finalCount":2,"firstRound":4.84,"firstRoundSd":2.11,"recentTaken":1,"takenRate":1},"WR":{"finalCount":5.46,"firstRound":2.02,"firstRoundSd":1.17,"recentTaken":1,"takenRate":1}},"sampleYears":3,"years":[2023,2024,2025]},"Pascal Voerde":{"excludedYears":[],"identity":"Pascal_Voerde","phaseShares":{"early":{"DEF":0,"K":0,"QB":0.1489,"RB":0.3333,"TE":0.1844,"WR":0.3333},"end":{"DEF":0,"K":0.0772,"QB":0.1489,"RB":0.1072,"TE":0,"WR":0.6667},"late":{"DEF":0.2561,"K":0.2561,"QB":0.1844,"RB":0,"TE":0.2261,"WR":0.0772},"mid1":{"DEF":0,"K":0,"QB":0.1844,"RB":0.3333,"TE":0.1489,"WR":0.3333},"mid2":{"DEF":0.0772,"K":0,"QB":0,"RB":0.2261,"TE":0.1072,"WR":0.5895}},"positions":{"DEF":{"finalCount":1,"firstRound":10.31,"firstRoundSd":1.27,"recentTaken":1,"takenRate":1},"K":{"finalCount":1,"firstRound":12.46,"firstRoundSd":0.84,"recentTaken":1,"takenRate":1},"QB":{"finalCount":2,"firstRound":4.02,"firstRoundSd":1.17,"recentTaken":1,"takenRate":1},"RB":{"finalCount":3,"firstRound":1.68,"firstRoundSd":0.47,"recentTaken":1,"takenRate":1},"TE":{"finalCount":2,"firstRound":4.34,"firstRoundSd":1.49,"recentTaken":1,"takenRate":1},"WR":{"finalCount":6,"firstRound":1.32,"firstRoundSd":0.47,"recentTaken":1,"takenRate":1}},"sampleYears":9,"years":[2017,2018,2019,2020,2021,2022,2023,2024,2025]},"Thomas":{"excludedYears":[],"identity":"Thomas","phaseShares":{"early":{"DEF":0,"K":0,"QB":0.0772,"RB":0.4406,"TE":0,"WR":0.4822},"end":{"DEF":0.2261,"K":0.2261,"QB":0.1072,"RB":0.1844,"TE":0,"WR":0.2561},"late":{"DEF":0.1072,"K":0,"QB":0,"RB":0.4105,"TE":0,"WR":0.4822},"mid1":{"DEF":0,"K":0,"QB":0,"RB":0.3333,"TE":0.3333,"WR":0.3333},"mid2":{"DEF":0,"K":0.1072,"QB":0.2561,"RB":0.4822,"TE":0,"WR":0.1544}},"positions":{"DEF":{"finalCount":1,"firstRound":12.71,"firstRoundSd":1.87,"recentTaken":1,"takenRate":1},"K":{"finalCount":1,"firstRound":12.75,"firstRoundSd":3.27,"recentTaken":1,"takenRate":1},"QB":{"finalCount":1.32,"firstRound":6.07,"firstRoundSd":1.69,"recentTaken":1,"takenRate":1},"RB":{"finalCount":5.55,"firstRound":2.13,"firstRoundSd":0.87,"recentTaken":1,"takenRate":1},"TE":{"finalCount":1,"firstRound":6,"firstRoundSd":0,"recentTaken":1,"takenRate":1},"WR":{"finalCount":5.13,"firstRound":1.32,"firstRoundSd":0.47,"recentTaken":1,"takenRate":1}},"sampleYears":3,"years":[2023,2024,2025]}},"recencyDecay":0.72,"schema":2};
const MANAGER_PROFILE_SOURCE_HASH='c5f601051850185b81801aaaa3efe554d9214f6cfa15999a0beec6cb0b192493';
function parseManagerMap(text){const out={};for(const part of String(text||'').split(',')){const m=part.trim().match(/^(\d+)\s*=\s*(.+)$/);if(m)out[Number(m[1])]=m[2].trim()}return out}
const ACTIVE_2026_MANAGER_MAP=Object.freeze(parseManagerMap(ACTIVE_2026_MANAGER_MAP_TEXT));
function resolvedManagerMap(mode,season,teams,text){
  // The real 2026 league composition/order is confirmed. Never let stale historical/localStorage maps
  // (e.g. Kai) leak into LIVE Return-v2. Replay/mock keep their explicit mapping semantics.
  if((mode==='live'||mode==='mock')&&String(season)==='2026'&&Number(teams)===10)return {...ACTIVE_2026_MANAGER_MAP};
  return parseManagerMap(text);
}
function managerProfile(name){
  const n=norm(name).replace(/oe/g,'o').replace(/ue/g,'u');
  const base=Object.entries(MANAGER_PROFILES).find(([k])=>n.includes(norm(k).replace(/oe/g,'o').replace(/ue/g,'u')))?.[1]||null;
  const histEntry=Object.entries(MANAGER_PROFILE_DATA.profiles).find(([k])=>n.includes(norm(k).replace(/oe/g,'o').replace(/ue/g,'u')))?.[1]||null;
  if(!base&&!histEntry)return null;
  return {...(base||{}),label:base?.label||histEntry?.identity||name,historical:histEntry||null};
}
function managerProfilesActive(mode,season=els.season.value,teams=10){return mode==='live'||(mode==='mock'&&String(season)==='2026'&&Number(teams)===10)}
function managerPhase(round){return round<=3?'early':round<=6?'mid1':round<=9?'mid2':round<=12?'late':'end'}
let LIVE_MANAGER_ADAPTATION_STATE={};
const LIVE_MANAGER_MODE_SEGMENTS_KEY='v118_managerModeSegments';
function parseManagerModeOverrides(text){const out={};for(const part of String(text||'').split(',')){const m=part.trim().match(/^(\d+)\s*=.*?\[(manual|autodraft|infer)\]\s*$/i);if(m){const v=m[2].toLowerCase();out[Number(m[1])]=v==='manual'?'manual':v==='autodraft'?'autodraft':'infer'}}return out}
function loadManagerModeSegments(){try{const v=JSON.parse(localStorage.getItem(LIVE_MANAGER_MODE_SEGMENTS_KEY)||'{}');return v&&typeof v==='object'?v:{}}catch{return {}}}
function saveManagerModeSegments(v){try{localStorage.setItem(LIVE_MANAGER_MODE_SEGMENTS_KEY,JSON.stringify(v))}catch{}}
function syncManagerModeSegments(text,current){const overrides=parseManagerModeOverrides(text),segments=loadManagerModeSegments();for(const [slotText,mode] of Object.entries(overrides)){const slot=Number(slotText),arr=Array.isArray(segments[slot])?segments[slot]:[],last=arr[arr.length-1];if(!last||last.mode!==mode){arr.push({fromPick:Number(current)||1,mode,source:'user-explicit'});segments[slot]=arr}}saveManagerModeSegments(segments);return segments}
function explicitManagerModeAt(segments,slot,pickNo){const arr=Array.isArray(segments?.[slot])?segments[slot]:[];let hit=null;for(const x of arr)if(Number(x.fromPick)<=Number(pickNo))hit=x;return hit?.mode==='infer'?null:(hit?.mode||null)}
function observedManagerMode(pk){const m=pk?.metadata||{};if(m.autodraft===true||m.is_autodraft===true||String(m.pick_mode||'').toLowerCase()==='autodraft')return'autodraft';if(String(m.pick_mode||'').toLowerCase()==='manual')return'manual';return null}
function inferManagerAutodraftProbability(rows,players){const obs=(rows||[]).map(pk=>({pick:Number(pk.pick_no)||999,pos:players?.[String(pk.player_id)]?.position||pk?.metadata?.position||''}));const specials=obs.filter(x=>x.pos==='K'||x.pos==='DEF');let p=0;if(specials.length>=1&&specials[0].pick<=100)p=.18;if(specials.length>=2&&specials[1].pick<=110)p=.42;if(specials.length>=2&&Math.abs(specials[1].pick-specials[0].pick)<=12&&specials[1].pick<=95)p=.82;return clamp(p,0,.90)}
function effectiveManagerMode({explicitMode=null,observedMode=null,inferredAutodraft=0}){if(explicitMode==='manual'||explicitMode==='autodraft')return explicitMode;if(observedMode==='manual'||observedMode==='autodraft')return observedMode;return inferredAutodraft>=.80?'autodraft':'manual'}
function rebuildLiveManagerAdaptation({mode,picks,players,map,current,modeText}){if(mode!=='live'){LIVE_MANAGER_ADAPTATION_STATE={};return LIVE_MANAGER_ADAPTATION_STATE}const segments=syncManagerModeSegments(modeText,current),out={};for(const [slotText,name] of Object.entries(map||{})){const slot=Number(slotText);if(slot===9)continue;const prof=managerProfile(name),key=norm(prof?.label||name),mine=(picks||[]).filter(pk=>Number(pk.draft_slot)===slot).sort((a,b)=>Number(a.pick_no)-Number(b.pick_no)),inferred=inferManagerAutodraftProbability(mine,players);let humanObservations=0;const phaseCounts={QB:0,RB:0,WR:0,TE:0};let latestMode='manual',latestExplicit=null,latestObserved=null;for(const pk of mine){const pos=players?.[String(pk.player_id)]?.position||pk?.metadata?.position||'',explicitMode=explicitManagerModeAt(segments,slot,pk.pick_no),observedMode=observedManagerMode(pk),inferredAtPick=inferManagerAutodraftProbability(mine.filter(q=>Number(q.pick_no)<=Number(pk.pick_no)),players),effective=effectiveManagerMode({explicitMode,observedMode,inferredAutodraft:inferredAtPick});latestMode=effective;if(explicitMode)latestExplicit=explicitMode;if(observedMode)latestObserved=observedMode;if(effective==='autodraft'||!['QB','RB','WR','TE'].includes(pos))continue;const weight=explicitMode==='manual'||observedMode==='manual'?1:Math.max(.15,1-.85*inferredAtPick);humanObservations+=weight;phaseCounts[pos]+=weight}const liveWeight=clamp(humanObservations*.12,0,.72);out[key]={slot,name:prof?.label||name,humanObservations,phaseCounts,currentDraftWeight:liveWeight,autodraftProbability:inferred,currentMode:latestMode,explicitMode:latestExplicit,observedMode:latestObserved,provenance:{pickCount:mine.length,segments:Array.isArray(segments?.[slot])?segments[slot]:[]}}}for(const s of Object.values(out)){const arr=Array.isArray(segments?.[s.slot])?segments[s.slot]:[];let seg=null;for(const x of arr)if(Number(x.fromPick)<=Number(current))seg=x;const explicitNow=explicitManagerModeAt(segments,s.slot,current);if(explicitNow){s.currentMode=explicitNow;s.explicitMode=explicitNow}else if(seg?.mode==='infer'){s.explicitMode=null;s.currentMode=effectiveManagerMode({observedMode:s.observedMode,inferredAutodraft:s.autodraftProbability})}}LIVE_MANAGER_ADAPTATION_STATE=out;return out}
function liveManagerStateForProfile(profile){return LIVE_MANAGER_ADAPTATION_STATE[norm(profile?.label||'')]||null}
function liveManagerDiagnostics(){const rows=Object.values(LIVE_MANAGER_ADAPTATION_STATE);if(!rows.length)return'keine Live-Updates';return rows.map(s=>`${s.name}: ${s.currentMode} · n=${Number(s.humanObservations||0).toFixed(1)} · Live-Gewicht ${Math.round((s.currentDraftWeight||0)*100)}% · Auto-P ${Math.round((s.autodraftProbability||0)*100)}%${s.explicitMode?' · expl. '+s.explicitMode:''}`).join(' | ')}
function managerHistoryPosMult(profile,pos,pickNo){
  const h=profile?.historical;let historical=1;
  if(h){const round=Math.floor((pickNo-1)/10)+1,phase=managerPhase(round),own=h.phaseShares?.[phase]?.[pos]??0,league=MANAGER_PROFILE_DATA.leaguePhaseShares?.[phase]?.[pos]??0;if(league>0){const raw=own/league,shrink=clamp((h.sampleYears||0)/8,.25,.8);historical=clamp(1+(raw-1)*shrink,.55,1.85)}}
  const live=liveManagerStateForProfile(profile);if(!live)return historical;if(live.currentMode==='autodraft')return 1;const n=live.humanObservations||0;if(!n)return historical;const observed=(live.phaseCounts?.[pos]||0)/n,neutral=.25,currentMult=clamp(1+(observed-neutral)*1.2,.70,1.60),w=live.currentDraftWeight||0;return clamp(historical*(1-w)+currentMult*w,.55,1.85);
}
function specialPositionHazard(profile,pos,pickNo,teams=10){
  if(liveManagerStateForProfile(profile)?.currentMode==='autodraft')return 0;
  const d=profile?.historical?.positions?.[pos];if(!d||!Number.isFinite(d.firstRound)||!(d.recentTaken>0))return 0;
  const round=(pickNo-1)/teams+1,sd=Math.max(1.15,Number(d.firstRoundSd)||1.8),scale=Math.max(.8,sd*.72),take=clamp(Number(d.recentTaken),0,1);
  const logistic=x=>1/(1+Math.exp(-x));
  const f=take*logistic((round-d.firstRound)/scale),prev=take*logistic(((round-1)-d.firstRound)/scale);
  let h=clamp((f-prev)/Math.max(.06,1-prev),0,.62);
  // 15-round 2026 draft: managers who historically almost always fill the slot get
  // an endgame urgency floor, while low-take managers remain genuinely likely to skip it.
  if(round>=14){const floor=take>=.9?(round>=15?.78:.38):take>=.7?(round>=15?.42:.16):0;h=Math.max(h,floor)}
  return clamp(h,0,.85);
}
function chooseSpecialTeamPick(profile,roster,pickNo,teams,rng){
  const hk=roster.K===0?specialPositionHazard(profile,'K',pickNo,teams):0,hd=roster.DEF===0?specialPositionHazard(profile,'DEF',pickNo,teams):0;
  const any=1-(1-hk)*(1-hd);if(rng()>=any)return null;
  if(hk<=0)return'DEF';if(hd<=0)return'K';return rng()<hk/(hk+hd)?'K':'DEF';
}
function rosterBySlot(picks,players,teams){const out={};for(let s=1;s<=teams;s++)out[s]={QB:0,RB:0,WR:0,TE:0,K:0,DEF:0};for(const pick of picks){const s=Number(pick.draft_slot),pos=pinfo(String(pick.player_id),pick.metadata,players).pos;if(out[s]&&out[s][pos]!=null)out[s][pos]++}return out}
function slotsBetween(current,next,teams){const a=[];if(!Number.isFinite(next))return a;for(let p=current;p<next;p++){const r=Math.floor((p-1)/teams)+1,w=(p-1)%teams+1,s=r%2?w:teams-w+1;a.push(s)}return a}
function endgameSkillShare(c,current,mode='live'){
  if(current<120)return 1;
  // Opponents with open K/DST slots consume many endgame picks there. Two consecutive
  // natural Sleeper mocks showed 13 K/DEF picks in the final 16-pick window, so MOCK/TEST
  // gets a stronger round-14/15 special-teams hazard. LIVE keeps the prior conservative
  // rate until real-league prospective evidence supports a change.
  const openSpecial=(c.K===0?1:0)+(c.DEF===0?1:0);
  if(mode==='mock'&&current>=130)return openSpecial===2?.20:openSpecial===1?.45:.92;
  return openSpecial===2?.34:openSpecial===1?.62:.92;
}
function basePositionPlausible(pos,c){let v;if(pos==='QB')v=c.QB===0?1:c.QB===1?.18:.03;else if(pos==='TE')v=c.TE===0?1:c.TE===1?.20:.04;else if(pos==='RB')v=c.RB<3?1:c.RB<5?.72:.35;else if(pos==='WR')v=c.WR<4?1:c.WR<6?.78:.40;else v=.2;return v}
function expectedSkillShare(profile,roster,pickNo,teams=10){if(!profile)return null;const hk=roster.K===0?specialPositionHazard(profile,'K',pickNo,teams):0,hd=roster.DEF===0?specialPositionHazard(profile,'DEF',pickNo,teams):0;return clamp((1-hk)*(1-hd),.05,1)}
function plausibleFor(pos,c,current=1,mode='live'){return basePositionPlausible(pos,c)*endgameSkillShare(c,current,mode)}
function candidateManagerMod(prof,p,current){
  if(!prof||!p)return{mult:1,labels:[]};
  const live=liveManagerStateForProfile(prof);if(live?.currentMode==='autodraft')return{mult:1,labels:['Autodraft · persönliche Traits aus']};
  const personalWeight=live?clamp(1-live.autodraftProbability*.75,.35,1):1;
  const t=prof.traits||{},labels=[];let delta=0;
  // Historical position/timing evidence is scored exactly once by managerHistoryPosMult().
  // This layer is reserved for capped qualitative/current-regime evidence so old profile
  // summaries cannot double-count the same historical QB/TE/position signal.
  const rookie=p.yearsExp===0;
  if(t.rookie&&rookie){delta+=t.rookie;labels.push(`Rookie ${t.rookie>0?'+':''}${Math.round(t.rookie*100)}%`)}
  if(t.rookieRB&&rookie&&p.pos==='RB'){delta+=t.rookieRB;labels.push(`Rookie-RB +${Math.round(t.rookieRB*100)}%`)}
  if(t.bears&&p.team==='CHI'){delta+=t.bears;labels.push(`Bears +${Math.round(t.bears*100)}%`)}
  if(t.bearsTargets&&['caleb williams','colston loveland'].includes(norm(p.name))){delta+=t.bearsTargets;labels.push(`Bears-Ziel/Stack-Hypothese +${Math.round(t.bearsTargets*100)}%`)}
  if(t.wrEarly&&p.pos==='WR'&&current<=60){delta+=t.wrEarly;labels.push(`früher WR-Prior +${Math.round(t.wrEarly*100)}%`)}
  if(t.recentEarlyRB&&p.pos==='RB'&&current<=50){delta+=t.recentEarlyRB;labels.push(`2025-RB-Regime +${Math.round(t.recentEarlyRB*100)}%`)}
  if(t.lateReach&&current>=81){delta+=t.lateReach;labels.push(`Late-Reach +${Math.round(t.lateReach*100)}%`)}
  if(t.waitQBTE&&(p.pos==='QB'||p.pos==='TE')&&current<100){delta-=t.waitQBTE;labels.push(`QB/TE warten -${Math.round(t.waitQBTE*100)}%`)}
  // knownNames/unconventional are retained as profile evidence but not auto-scored without a robust player-level proxy.
  // Correlated qualitative signals are capped so fandom, player target and stack narratives cannot double-count without bound.
  delta=clamp(delta,-.25,.25)*personalWeight;
  return{mult:Math.max(.65,1+delta),labels};
}
function stressProfile(mode,p,current){
  if(mode==='rb')return{mult:p.pos==='RB'?1.22:1,label:p.pos==='RB'?'RB-Druck +22%':''};
  if(mode==='te')return{mult:p.pos==='TE'?1.35:1,label:p.pos==='TE'?'TE-Run +35%':''};
  if(mode==='rookie')return{mult:(p.pos==='RB'&&p.yearsExp===0)?1.38:(p.pos==='RB'?1.08:1),label:(p.pos==='RB'&&p.yearsExp===0)?'Rookie-RB-Druck +38%':(p.pos==='RB'?'RB-Druck +8%':'')};
  if(mode==='late'&&current>=81)return{mult:(p.pos==='RB'||p.pos==='WR')?1.18:1.06,label:(p.pos==='RB'||p.pos==='WR')?'Late-Upside-Druck +18%':'Late-Druck +6%'};
  return{mult:1,label:''};
}
function stressLabel(mode){return({baseline:'Baseline',rb:'RB-Run / RB-Druck',te:'TE-Run',rookie:'Rookie-RB-Reach',late:'Late-Round-Upside'})[mode]||'Baseline'}
function liveIntel(p,current,next,picks,players,teams,mode,map,stress='baseline'){
  const pos=p.pos,between=slotsBetween(current+1,next,teams),rosters=rosterBySlot(picks,players,teams);let hazard=0,plausible=0,uncertain=0,mods=[],effectiveSkillPicks=0;
  for(let i=0;i<between.length;i++){const s=between[i],pickNo=current+1+i,roster=rosters[s]||{QB:0,RB:0,WR:0,TE:0,K:0,DEF:0},prof=managerProfilesActive(mode,els.season.value,teams)?managerProfile(map[s]):null;
    const skillShare=prof?(expectedSkillShare(prof,roster,pickNo,teams)??1):endgameSkillShare(roster,pickNo,mode),base=basePositionPlausible(pos,roster)*skillShare;if(base>=.6)plausible++;effectiveSkillPicks+=skillShare;let mult=1;
    if(prof){mult*=managerHistoryPosMult(prof,pos,pickNo);const cm=candidateManagerMod(prof,p,pickNo);mult*=cm.mult;if(cm.labels.length)mods.push(`${prof.label} · ${cm.labels.join(' · ')}`);if(prof.uncertain)uncertain++}
    const sp=stressProfile(stress,p,pickNo);mult*=sp.mult;if(sp.label)mods.push(`Stress: ${sp.label}`);hazard+=base*mult;
  }
  return{between:between.length,effectiveSkillPicks,plausible,hazard,uncertain,mods:[...new Set(mods)]};
}
function adjustedReturn(base,intel){if(base==null)return null;const eff=Math.max(.5,intel.effectiveSkillPicks??intel.between);const pressure=clamp((intel.hazard-eff*.45)*.07,-.12,.15);const endgameRelief=clamp((intel.between-eff)*.035,0,.30);return clamp(base-pressure+endgameRelief,.02,.98)}
function returnConfidence(ret,intel,mode,hasAdp){let score=hasAdp?82:52;score-=Math.min(22,intel.between*1.7);score-=intel.uncertain*5;if(mode==='replay')score+=4;return clamp(Math.round(score),30,94)}
function lossIfGone(x){let loss=0;if(x.sameTier<=2)loss+=2;if(Number.isFinite(x.tierGap))loss+=Math.min(4,x.tierGap/4);if(Number.isFinite(x.alternativeGap))loss+=Math.min(3,x.alternativeGap/6);if((x.nearAlternatives||0)>=2)loss-=1.5;else if((x.nearAlternatives||0)===1)loss-=.5;if(x.p.pos==='RB'&&x.r.rank>=70)loss+=1;return loss>=5?'hoch':loss>=2.5?'mittel':'niedrig'}
function actionLabel(x){
  // Microfix rc4.97: preserve the stable two-state data contract (WAIT / —).
  // The bug was semantic/presentation: WAIT is Return timing, never an automatic pick command.
  if((x.ret??0)>=.72)return'WAIT';
  return'—';
}
function actionDisplayLabel(x){
  if(x.action==='WAIT')return'RETURN GUT';
  if((x.ret??1)<=.25)return'RETURN KRITISCH';
  return'RETURN OFFEN';
}
function modeStatusText(mode,map){if(mode==='live')return `LIVE LEAGUE: Managerhistorie + adaptive 2026-Priors aktiv${Object.keys(map).length?` · ${Object.keys(map).length} Slots zugeordnet`:' · WARNUNG: keine Slot→Manager-Zuordnung'} · Optionaler Modus-Override im Manager-Feld: [manual] / [autodraft] / [infer]`;if(mode==='mock')return `MOCK/TEST: 2026-Managerprofile aktiv · Markt-Prior + Roster-State + Profilvarianz${Object.keys(map).length?` · ${Object.keys(map).length} Slots zugeordnet`:''}`;if(mode==='replay')return 'REPLAY: historische Picks werden nur bis zum gewählten Cutoff sichtbar.';return 'Managerprofil-Status unbekannt.'}



// v11.4 Simulation Lab v1. It is deliberately a counterfactual stress tool, not a new ranking source.
// Opponent selections are sampled from panel rank + ADP + roster need + evidence-weighted manager traits.
function simNeedWeight(pos,c){
  if(pos==='QB')return c.QB===0?1.15:c.QB===1?.18:.03;
  if(pos==='TE')return c.TE===0?1.10:c.TE===1?.20:.04;
  if(pos==='RB')return c.RB<2?1.12:c.RB<4?.92:.58;
  if(pos==='WR')return c.WR<3?1.10:c.WR<5?.94:.62;
  return .2;
}
function seededRng(seed){let x=seed>>>0;return()=>{x=(x+0x6D2B79F5)|0;let t=x;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function weightedChoice(rows,rng=Math.random){let total=rows.reduce((a,x)=>a+x.w,0),r=rng()*total;for(const x of rows){r-=x.w;if(r<=0)return x}return rows[rows.length-1]}
function sleeperLiveAutopickWeight(p,pickNo,roster){
  // Sleeper live CPU auto-pick with an empty queue: roster need + a higher-ranked
  // available player. The exact proprietary tie-break is undocumented, so keep a
  // narrow stochastic band around Sleeper's visible SearchRank instead of claiming
  // a deterministic exact pick. Queue contents are private/unknown and therefore
  // cannot be simulated here.
  const sr=Number(p?.searchRank),a=adpFor(p?.name);
  const board=Number.isFinite(sr)&&sr>0?sr:(Number.isFinite(a)?a:rankFor(p?.name,p?.pos)?.rank);
  if(!Number.isFinite(board))return .00005;
  const need=simNeedWeight(p.pos,roster);
  const distance=Math.max(0,board-pickNo);
  return Math.max(.00005,Math.exp(-distance/2.35)*need);
}
function simCandidateWeight(p,pickNo,roster,profile,stress){
  const r=rankFor(p.name,p.pos);if(!r)return 0;
  const a=adpFor(p.name);
  // Market is a plausibility prior, not the opponent decision model. Sleeper ADP dominates
  // because it is visible in the room; panel rank is only a light stabilizer/fallback.
  const center=Number.isFinite(a)?a*.90+r.rank*.10:r.rank;
  // rc4.91: Early-turn market calibration. The former tau=1.35 made players
  // whose ADP sat only ~7-10 picks after the current pick virtually impossible choices.
  // That produced false ~99% return confidence at short snake turns (e.g. 1.09 -> 2.02).
  // Use a broader early market distribution; manager/roster modifiers still decide WHICH
  // nearby player a specific opponent prefers.
  const tauBase=pickNo<=30?4.25:pickNo<=80?4.5:7.5,tau=tauBase*(stress==='baseline'?1:1.18);
  let w=Math.exp(clamp((pickNo-center)/tau,-9,3.8))*simNeedWeight(p.pos,roster);
  if(profile){
    w*=managerHistoryPosMult(profile,p.pos,pickNo);
    w*=candidateManagerMod(profile,p,pickNo).mult;
  }
  w*=stressProfile(stress,p,pickNo).mult;
  return Math.max(.00005,w);
}
function cloneRosters(x){const o={};for(const[k,v]of Object.entries(x))o[k]={...v};return o}
function returnV2Confidence(ret,runs,mode,hasAdp,mapCoverage,slotCount){
  if(!Number.isFinite(ret))return 30;
  // Monte-Carlo sampling uncertainty + evidence quality. Manager mapping matters only in live mode.
  const se=Math.sqrt(Math.max(.000001,ret*(1-ret))/Math.max(1,runs));
  let score=92-Math.min(24,se*100*5);
  if(!hasAdp)score-=18;
  if(mode==='live')score-=Math.round((1-clamp(mapCoverage,0,1))*18);
  if(slotCount>=12)score-=3;
  return clamp(Math.round(score),35,95);
}
function simulateReturnV2(ctx,stress='baseline',runs=900){
  const {current,next,picks,players,teams,map,rankedAvailable,mode='mock',userSlot}=ctx;
  if(!Number.isFinite(next)||next<=current)return null;
  const targets=rankedAvailable.slice(0,24),targetNames=targets.map(p=>norm(p.name));
  const survive=Object.fromEntries(targetNames.map(n=>[n,0]));
  const takenBy=Object.fromEntries(targetNames.map(n=>[n,{}]));
  // Target Collision Probability: per-manager probability of taking >=1 current target
  // before the user's return. Count once per manager/run even if that manager has
  // two sequential picks and takes two targets.
  const collisionByManager={};
  const collisionTargetCounts={};
  const baseRosters=rosterBySlot(picks,players,teams),firstOpponentPick=(Number(userSlot)>0&&draftSlotAtPick(current,teams)===Number(userSlot))?current+1:current,slots=slotsBetween(firstOpponentPick,next,teams);
  const mappedSlots=new Set(slots.filter(s=>managerProfile(map[s])));
  const mapCoverage=slots.length?mappedSlots.size/new Set(slots).size:0;
  const seedBase=(current*1009+next*9176+stress.split('').reduce((a,c)=>a+c.charCodeAt(0),0)*131+731)>>>0;
  for(let run=0;run<runs;run++){
    const rng=seededRng(seedBase+run*2654435761);
    let pool=rankedAvailable.slice(),rosters=cloneRosters(baseRosters);
    const collidedManagers=new Set();
    for(let i=0;i<slots.length&&pool.length;i++){
      const slot=slots[i],pickNo=firstOpponentPick+i,prof=managerProfilesActive(mode,els.season.value,teams)?managerProfile(map[slot]):null,roster=rosters[slot];
      const special=prof?chooseSpecialTeamPick(prof,roster,pickNo,teams,rng):null;
      if(special){roster[special]++;continue;}
      if(!prof){const skillShare=endgameSkillShare(roster,pickNo,mode);if(pickNo>=120&&rng()>skillShare){if(roster.DEF===0&&roster.K===0){if(rng()<.5)roster.DEF++;else roster.K++;}else if(roster.DEF===0)roster.DEF++;else if(roster.K===0)roster.K++;continue;}}
      const liveAuto=(mode==='live'&&liveManagerStateForProfile(prof)?.currentMode==='autodraft');
      const board=pool.slice(0,70).map(p=>({p,w:liveAuto?sleeperLiveAutopickWeight(p,pickNo,roster):simCandidateWeight(p,pickNo,roster,prof,stress)}));
      const chosen=weightedChoice(board,rng);if(!chosen)break;
      const key=norm(chosen.p.name),idx=pool.indexOf(chosen.p);if(idx>=0)pool.splice(idx,1);
      if(roster[chosen.p.pos]!=null)roster[chosen.p.pos]++;
      if(takenBy[key]){
        const label=prof?.label||`Slot ${slot}`;
        const k=`${label}|${slot}`;
        takenBy[key][k]=(takenBy[key][k]||0)+1;
        collidedManagers.add(k);
        collisionTargetCounts[k]=collisionTargetCounts[k]||{};
        collisionTargetCounts[k][key]=(collisionTargetCounts[k][key]||0)+1;
      }
    }
    for(const k of collidedManagers)collisionByManager[k]=(collisionByManager[k]||0)+1;
    const left=new Set(pool.map(p=>norm(p.name)));for(const n of targetNames)if(left.has(n))survive[n]++;
  }
  const result={};
  for(const p of targets){
    const n=norm(p.name),ret=survive[n]/runs,entries=Object.entries(takenBy[n]||{}).sort((a,b)=>b[1]-a[1]);
    const top=entries[0];
    result[n]={
      ret,
      runs,
      topRisk:top?{label:top[0].split('|')[0],slot:Number(top[0].split('|')[1]),prob:top[1]/runs}:null,
      takers:Object.fromEntries(entries.map(([k,v])=>[k,v/runs])),
      confidence:returnV2Confidence(ret,runs,mode,Number.isFinite(adpFor(p.name)),mapCoverage,slots.length)
    };
  }
  const collisions=Object.fromEntries(
    Object.entries(collisionByManager)
      .sort((a,b)=>b[1]-a[1])
      .map(([k,v])=>{
        const [label,slotText]=k.split('|');
        const collisionTargets=Object.entries(collisionTargetCounts[k]||{})
          .sort((a,b)=>b[1]-a[1])
          .slice(0,8)
          .map(([key,count])=>({key,name:targets.find(p=>norm(p.name)===key)?.name||key,prob:count/runs}));
        return[k,{label,slot:Number(slotText),prob:v/runs,targets:collisionTargets}];
      })
  );
  return{players:result,runs,slots,mapCoverage,collisions};
}
function returnValidationKey(){return 'v118_returnValidation'}
function decisionFixtureKey(){return 'v118_decisionFixtures'}
function loadReturnValidation(){try{return JSON.parse(localStorage.getItem(returnValidationKey())||'[]')}catch{return []}}
function saveReturnValidation(rows){try{localStorage.setItem(returnValidationKey(),JSON.stringify(rows.slice(-500)))}catch{}}
function loadDecisionFixtures(){try{const v=JSON.parse(localStorage.getItem(decisionFixtureKey())||'[]');return Array.isArray(v)?v:[]}catch{return []}}
function compactDecisionFixtureForStorage(f){
  if(!f||typeof f!=='object')return f;
  // Full per-expert rows inside every ranked-pool player dominate localStorage and are
  // redundant for replay: frozen panel/pos/tier/ADP + robust summaries are retained,
  // while detailed expert rows remain on the decision candidates and in Backup rankCache.
  return{...f,rankedPool:Array.isArray(f.rankedPool)?f.rankedPool.map(p=>{if(!p||typeof p!=='object')return p;const{panelIndividuals,robustRankShadow,...rest}=p;return rest}):f.rankedPool};
}
function saveDecisionFixtures(rows){
  const compact=(Array.isArray(rows)?rows:[]).map(compactDecisionFixtureForStorage);
  const currentDraftId=resolveActiveDraftId?.()||draftId(els.draftInput.value);
  const current=compact.filter(f=>String(f?.draftId||'')===String(currentDraftId||''));
  const history=compact.filter(f=>String(f?.draftId||'')!==String(currentDraftId||''));
  // Never degrade the active draft: a 15-round v4/v5 comparison requires all 30 paired
  // fixtures. Quota recovery may trim old drafts only; active evidence is atomic.
  for(const historyKeep of[90,60,30,0]){
    const keptHistory=historyKeep===0?[]:history.slice(-historyKeep);
    const payload=[...keptHistory,...current];
    try{localStorage.setItem(decisionFixtureKey(),JSON.stringify(payload));return true}catch{}
  }
  return false;
}
function resolveReturnValidation(draftId,picks){
  const rows=loadReturnValidation();let changed=false;
  for(const row of rows){
    if(row.draftId!==draftId||row.resolved||!Number.isFinite(row.returnPick))continue;
    const ownPick=picks.find(p=>Number(p.pick_no)===Number(row.current)&&(!Number.isFinite(Number(row.slot))||Number(p.draft_slot)===Number(row.slot)));
    const chosenKey=ownPick?norm(ownPick.metadata?.first_name&&ownPick.metadata?.last_name?`${ownPick.metadata.first_name} ${ownPick.metadata.last_name}`:(ownPick.metadata?.player_name||'')):'';
    if((picks?.length||0)<row.returnPick-1&&!chosenKey)continue;
    // current is the user's own pick only when an ownPick exists. Pre-draft/paused snapshots
    // can point at an opponent pick, which must be included in the resolution window.
    const firstOpponentPick=ownPick?Number(row.current)+1:Number(row.current);
    const window=picks.filter(p=>p.pick_no>=firstOpponentPick&&p.pick_no<row.returnPick);
    let allResolved=(picks?.length||0)>=row.returnPick-1;
    for(const pred of row.predictions){
      if(chosenKey&&pred.key===chosenKey){pred.forecastResolution='censored_user_pick';pred.brier=null;pred.actualSurvived=null;continue}
      if(!allResolved){pred.forecastResolution='pending';continue}
      const hit=window.find(p=>norm(p.metadata?.first_name&&p.metadata?.last_name?`${p.metadata.first_name} ${p.metadata.last_name}`:(p.metadata?.player_name||''))===pred.key);
      pred.actualSurvived=!hit;pred.actualTakenPick=hit?.pick_no??null;pred.actualTakenSlot=hit?.draft_slot??null;
      pred.forecastResolution='resolved';pred.brier=(pred.returnProb-(pred.actualSurvived?1:0))**2;
    }
    if(allResolved){row.resolved=true;row.resolvedAt=Date.now()}changed=true;
  }
  if(changed)saveReturnValidation(rows);
}
function freezeReturnValidation(draftId,current,returnPick,rv2,rankedAvailable,slot){
  if(!rv2||!Number.isFinite(returnPick)||returnPick<=current)return;
  const rows=loadReturnValidation(),id=`${draftId}|${current}|${returnPick}`;
  if(rows.some(r=>r.id===id))return;
  const predictions=rankedAvailable.slice(0,12).map(p=>{const x=rv2.players[norm(p.name)];return x?{key:norm(p.name),name:p.name,pos:p.pos,returnProb:x.ret,confidence:x.confidence,topRisk:x.topRisk,takers:x.takers||{},forecastResolution:'pending',brier:null}:null}).filter(Boolean);
  rows.push({id,draftId,current,returnPick,slot:Number.isFinite(Number(slot))?Number(slot):null,createdAt:Date.now(),resolved:false,predictions});saveReturnValidation(rows);
}
function robustRankShadow(r){
  // Live panels expose weight as `w`; embedded Expert-v2/v3 rows expose
  // `effectiveWeight`. Evidence export must preserve both, otherwise every
  // frozen embedded panel looks like it has zero expert rows.
  const vals=(r?.individual||[]).map(x=>({...x,__w:Number.isFinite(Number(x.w))?Number(x.w):Number(x.effectiveWeight)})).filter(x=>Number.isFinite(Number(x.rank))&&Number.isFinite(x.__w)&&x.__w>0).map(x=>({rank:Number(x.rank),w:x.__w,expertId:String(x.expertId||''),expertName:String(x.expertName||''),source:String(x.source||''),exact:x.exact!==false,reconstructed:!!x.reconstructed,spread:Number(x.spread)||0,anchors:Number(x.anchors)||0})).sort((a,b)=>a.rank-b.rank);
  if(!vals.length)return null;
  const sw=vals.reduce((a,x)=>a+x.w,0);
  let acc=0,median=vals[vals.length-1].rank;
  for(const x of vals){acc+=x.w;if(acc>=sw/2){median=x.rank;break}}
  const ranks=vals.map(x=>x.rank),lo=ranks[Math.floor((ranks.length-1)*.2)],hi=ranks[Math.ceil((ranks.length-1)*.8)];
  const wins=vals.map(x=>({...x,wrank:clamp(x.rank,lo,hi)}));
  const winsMean=wins.reduce((a,x)=>a+x.w*x.wrank,0)/sw;
  return{weightedMedian:median,winsorizedMean:winsMean,experts:vals};
}
function freezeDecisionFixture({draftId,current,returnPick,picks,mine,players,rankedAvailable,scored,rv2,mode,strategy,stress,teams,slot,fingerprint,map}){
  const analysisProfile=currentExpertProfile();
  const rows=loadDecisionFixtures(),id=`${draftId}|${current}|${fingerprint}|${analysisProfile}|${strategy}`;if(rows.some(r=>r.id===id))return;
  const endOfDraft=!Number.isFinite(returnPick)||returnPick<=current;
  const evidenceCutoff=Date.now();
  rows.push({
    id,draftId,current,returnPick:Number.isFinite(returnPick)?returnPick:null,createdAt:evidenceCutoff,fingerprint,analysisProfile,mode,strategy,stress,teams,slot,
    modelVersion:APP_VERSION,researchResidualModel:RESEARCH_RESIDUAL_MODEL_VERSION,managerProfileHash:MANAGER_PROFILE_SOURCE_HASH,managerMapSnapshot:{...(map||{})},managerLiveStateSnapshot:JSON.parse(JSON.stringify(LIVE_MANAGER_ADAPTATION_STATE)),rng:{runs:rv2?.runs??900,seedBasis:`${current}|${returnPick??'end'}|${stress}`},
    picks:picks.map(p=>({pick_no:p.pick_no,draft_slot:p.draft_slot,player_id:String(p.player_id),player_name:p.metadata?.first_name&&p.metadata?.last_name?`${p.metadata.first_name} ${p.metadata.last_name}`:(p.metadata?.player_name||'')})),
    userRoster:mine.map(p=>{const meta=players?.[String(p.player_id)]||p.metadata||{};return{pick_no:p.pick_no,player_id:String(p.player_id),player_name:p.metadata?.first_name&&p.metadata?.last_name?`${p.metadata.first_name} ${p.metadata.last_name}`:(p.metadata?.player_name||''),pos:meta.position||p.metadata?.position||null}}),
    // Full frozen skill-player pool makes post-mock counterfactuals reproducible without
    // later Sleeper metadata. This is validation evidence only; it never changes Coach scoring.
    rankedPool:rankedAvailable.map(p=>{const r=rankFor(p.name,p.pos),a=adpFor(p.name),rob=robustRankShadow(r);return{playerId:String(p.id||''),name:p.name,pos:p.pos,team:p.team||'FA',searchRank:Number.isFinite(p.searchRank)?p.searchRank:null,injury:p.injury||null,bye:p.bye??null,yearsExp:Number.isFinite(p.yearsExp)?p.yearsExp:null,panelRank:r?.rank??null,panelId:r?.panelId??null,posRank:r?.posRank??null,tier:r?.tier??null,adp:Number.isFinite(a)?a:null,panelIndividuals:rob?.experts||[],robustRankShadow:rob?{weightedMedian:rob.weightedMedian,winsorizedMean:rob.winsorizedMean}:null}}),
    candidates:scored.slice(0,16).map(x=>{const v2=rv2?.players?.[norm(x.p.name)],rob=robustRankShadow(x.r);return{playerId:String(x.p.id||''),name:x.p.name,pos:x.p.pos,panelRank:x.r?.rank??null,panelId:x.r?.panelId??null,panelN:Number.isFinite(Number(x.r?.n))?Number(x.r.n):null,panelSd:Number.isFinite(Number(x.r?.sd))?Number(x.r.sd):null,panelIndividuals:rob?.experts||[],robustRankShadow:rob?{weightedMedian:rob.weightedMedian,winsorizedMean:rob.winsorizedMean}:null,adp:Number.isFinite(x.a)?x.a:null,injury:x.p.injury||null,reasons:Array.isArray(x.reasons)?[...x.reasons]:[],confidence:Number.isFinite(Number(x.confidence))?Number(x.confidence):null,outsideNormalCut:!!x.outsideNormalCut,researchEvidence:researchPlayerState(x.p,evidenceCutoff).slice(-4),researchResidual:x.researchResidual||null,shadowCoachScore:x.shadowScore??null,shadowRank:x.shadowRank??null,returnProb:x.ret??null,returnConfidence:x.returnConfidence??null,topRisk:x.topRisk??null,returnTakers:v2?.takers||{},coachScore:x.score??null,action:x.action??null}}),
    targetCollisions:rv2?.collisions||{},
    forecastResolution:endOfDraft?'unresolved_end_of_draft':'pending',chosenPlayer:null,decisionOutcome:null
  });
  if(!saveDecisionFixtures(rows)){
    throw new Error('Decision-Evidence konnte nicht gespeichert werden. Aktiver Draft bleibt geschützt; bitte sofort Backup erstellen und Speicher prüfen.');
  }
}
function resolveDecisionFixtures(draftId,picks){const rows=loadDecisionFixtures();let changed=false;for(const f of rows){if(f.draftId!==draftId)continue;if(f.chosenPlayer){if(!f.decisionOutcome){const coach=f.candidates?.[0]||null,chosenCandidate=(f.candidates||[]).find(x=>norm(x.name)===norm(f.chosenPlayer?.name||''))||null;f.decisionOutcome={coachTop:coach?{name:coach.name,pos:coach.pos,coachScore:coach.coachScore,panelRank:coach.panelRank,adp:coach.adp}:null,chosenInFrozenCandidates:!!chosenCandidate,chosenFrozenRank:chosenCandidate?(f.candidates||[]).indexOf(chosenCandidate)+1:null,followedCoach:!!coach&&norm(coach.name)===norm(f.chosenPlayer?.name||''),chosenVsCoachScoreDelta:chosenCandidate&&coach&&Number.isFinite(chosenCandidate.coachScore)&&Number.isFinite(coach.coachScore)?chosenCandidate.coachScore-coach.coachScore:null,chosenVsCoachPanelDelta:chosenCandidate&&coach&&Number.isFinite(chosenCandidate.panelRank)&&Number.isFinite(coach.panelRank)?chosenCandidate.panelRank-coach.panelRank:null};changed=true}continue;}const hit=picks.find(p=>Number(p.pick_no)===Number(f.current)&&Number(p.draft_slot)===Number(f.slot));if(hit){const chosenName=hit.metadata?.first_name&&hit.metadata?.last_name?`${hit.metadata.first_name} ${hit.metadata.last_name}`:(hit.metadata?.player_name||'');const coach=f.candidates?.[0]||null,chosenCandidate=(f.candidates||[]).find(x=>norm(x.name)===norm(chosenName))||null;f.chosenPlayer={playerId:String(hit.player_id),name:chosenName};f.decisionOutcome={coachTop:coach?{name:coach.name,pos:coach.pos,coachScore:coach.coachScore,panelRank:coach.panelRank,adp:coach.adp}:null,chosenInFrozenCandidates:!!chosenCandidate,chosenFrozenRank:chosenCandidate?(f.candidates||[]).indexOf(chosenCandidate)+1:null,followedCoach:!!coach&&norm(coach.name)===norm(chosenName),chosenVsCoachScoreDelta:chosenCandidate&&coach&&Number.isFinite(chosenCandidate.coachScore)&&Number.isFinite(coach.coachScore)?chosenCandidate.coachScore-coach.coachScore:null,chosenVsCoachPanelDelta:chosenCandidate&&coach&&Number.isFinite(chosenCandidate.panelRank)&&Number.isFinite(coach.panelRank)?chosenCandidate.panelRank-coach.panelRank:null};if(f.forecastResolution==='pending')f.forecastResolution='chosen';changed=true}}if(changed)saveDecisionFixtures(rows)}
function simulateToReturn(ctx,stress='baseline',runs=1200){
  const {current,next,picks,players,teams,map,rankedAvailable,mode='mock'}=ctx;
  if(!Number.isFinite(next)||next<=current)return null;
  const targetNames=rankedAvailable.slice(0,24).map(p=>norm(p.name)),survive=Object.fromEntries(targetNames.map(n=>[n,0]));
  const baseRosters=rosterBySlot(picks,players,teams),slots=slotsBetween(current+1,next,teams),seedBase=(current*1009+next*9176+stress.split('').reduce((a,c)=>a+c.charCodeAt(0),0)*131)>>>0;
  for(let run=0;run<runs;run++){
    const rng=seededRng(seedBase+run*2654435761);
    let pool=rankedAvailable.slice(),rosters=cloneRosters(baseRosters);
    for(let i=0;i<slots.length&&pool.length;i++){
      const slot=slots[i],pickNo=firstOpponentPick+i,prof=managerProfilesActive(mode,els.season.value,teams)?managerProfile(map[slot]):null,roster=rosters[slot];
      // K/DST timing is manager-specific when historical profiles are active.
      // Generic endgame hazard remains only as a fallback for unprofiled/replay contexts.
      const special=prof?chooseSpecialTeamPick(prof,roster,pickNo,teams,rng):null;
      if(special){roster[special]++;continue;}
      if(!prof){const skillShare=endgameSkillShare(roster,pickNo,mode);if(pickNo>=120&&rng()>skillShare){
        if(roster.DEF===0&&roster.K===0){if(rng()<.5)roster.DEF++;else roster.K++;}
        else if(roster.DEF===0)roster.DEF++;else if(roster.K===0)roster.K++;continue;
      }}
      // Evaluate a deep but bounded board; random tail gives late reaches a path without dominating runtime.
      const board=pool.slice(0,70).map(p=>({p,w:simCandidateWeight(p,pickNo,roster,prof,stress)}));
      const chosen=weightedChoice(board,rng);if(!chosen)break;
      const idx=pool.indexOf(chosen.p);if(idx>=0)pool.splice(idx,1);
      if(roster[chosen.p.pos]!=null)roster[chosen.p.pos]++;
    }
    const left=new Set(pool.map(p=>norm(p.name)));for(const n of targetNames)if(left.has(n))survive[n]++;
  }
  return Object.fromEntries(Object.entries(survive).map(([n,v])=>[n,v/runs]));
}
function runSimulationLab(){
  const c=lastDraftContext;if(!c||!c.rankedAvailable||!Number.isFinite(c.next)||c.next<=c.current){els.simulationStatus.className='notice warn';els.simulationStatus.textContent='Kein Folgepick für eine Simulation verfügbar.';return}
  els.simulateBtn.disabled=true;els.simulationStatus.className='notice';els.simulationStatus.textContent='Simuliere 5 Szenarien × 1.200 Läufe …';
  setTimeout(()=>{try{
    const modes=['baseline','rb','te','rookie','late'],out={};for(const m of modes)out[m]=simulateToReturn(c,m,1200);
    const focus=c.scored.slice(0,8);
    const cell=(x,m)=>out[m]?.[norm(x.p.name)];
    const avg=x=>modes.reduce((a,m)=>a+(cell(x,m)??0),0)/modes.length;
    const spread=x=>{const v=modes.map(m=>cell(x,m)).filter(Number.isFinite);return v.length?Math.max(...v)-Math.min(...v):0};
    els.simulationResults.innerHTML=`<div class="tiny" style="overflow-x:auto"><table><thead><tr><th>Spieler</th>${modes.map(m=>`<th>${esc(stressLabel(m))}</th>`).join('')}<th>Ø</th><th>Spanne</th></tr></thead><tbody>${focus.map(x=>`<tr><td><b>${esc(x.p.name)}</b> · ${x.p.pos}</td>${modes.map(m=>`<td>${Number.isFinite(cell(x,m))?Math.round(cell(x,m)*100)+'%':'–'}</td>`).join('')}<td><b>${Math.round(avg(x)*100)}%</b></td><td>${Math.round(spread(x)*100)} Pkt.</td></tr>`).join('')}</tbody></table></div>`;
    const volatile=focus.slice().sort((a,b)=>spread(b)-spread(a))[0];
    els.simulationStatus.className='notice ok';els.simulationStatus.textContent=`Gegenprobe fertig (deterministisch reproduzierbar). Ø = Mittel der fünf Stresswelten; Spanne = Szenario-Sensitivität.${volatile?` Höchste Sensitivität: ${volatile.p.name} (${Math.round(spread(volatile)*100)} Pkt.).`:''} Keine neue Rankingquelle.`;
  }catch(e){els.simulationStatus.className='notice bad';els.simulationStatus.textContent=`Simulation fehlgeschlagen: ${e.message}`}finally{els.simulateBtn.disabled=false}},20);
}

function draftPhaseNeedFactor(current){
  if(current<=20)return .15;
  if(current<=50)return .28;
  if(current<=90)return .42;
  return .58;
}
function normalizeCoachScores(rows){
  if(!rows.length)return rows;
  const bestRaw=Math.max(...rows.map(x=>x.rawScore));
  for(const x of rows)x.score=Math.round(clamp(100-Math.max(0,bestRaw-x.rawScore)*2.15,0,100));
  return rows;
}

/*
 * v11.8-dev: Player-Quality / Value-Safety gate.
 *
 * Canonical invariant:
 * Market price, roster need, upside and Return-v2 may decide WHEN to take a player,
 * but they may not silently make a materially superior selected-panel player disappear.
 *
 * This gate does not replace the selected panel with ADP/ECR and does not remove
 * alternatives. It only prevents the final recommendation from bypassing a clearly
 * stronger panel band without an explicit evidence-based override layer.
 */
function playerQualitySafetyThreshold(current){
  // Slightly wider later because roster construction/upside legitimately matters more,
  // while still preventing large unexplained panel-quality skips.
  if(current<=30)return 7;
  if(current<=70)return 9;
  if(current<=110)return 11;
  return 13;
}
function applyPlayerQualitySafetyGate(rows,current){
  const valid=rows.filter(x=>x?.r&&Number.isFinite(x.r.rank)&&Number.isFinite(x.rawScore)&&!x.hardExcluded&&!x.recommendationBlocked&&!x.userStrategyExcluded);
  if(!valid.length)return{triggered:false,reason:'no-valid-candidates'};

  const naturalLeader=valid.slice().sort((a,b)=>b.rawScore-a.rawScore||a.r.rank-b.r.rank)[0];
  const bestPanelRank=Math.min(...valid.map(x=>x.r.rank));
  const threshold=playerQualitySafetyThreshold(current);
  const gap=naturalLeader.r.rank-bestPanelRank;

  if(gap<threshold){
    for(const x of valid)x.valueSafety={triggered:false,bestPanelRank,threshold,naturalLeaderRank:naturalLeader.r.rank};
    return{triggered:false,bestPanelRank,threshold,naturalLeaderRank:naturalLeader.r.rank};
  }

  // Keep a narrow panel-quality band admissible for the top recommendation.
  // Within that band normal utility/Return logic may still choose among peers.
  const qualityBandMax=bestPanelRank+Math.max(3,Math.floor(threshold/2));
  // rc4.64: Safety must not resurrect a repeated QB/TE after roster scoring demoted it.
  // Existing exceptional-slide thresholds are reused exactly; no new numeric penalty family.
  const safetyPromotionEligible=x=>safetyPromotionEligiblePolicy({
    pos:x.p.pos,counts:x.stateCounts||{},rank:x.r.rank,adp:x.a,current
  });
  const eligible=valid.filter(safetyPromotionEligible);
  const eligibleBestPanelRank=eligible.length?Math.min(...eligible.map(x=>x.r.rank)):bestPanelRank;
  const eligibleBandMax=eligibleBestPanelRank+Math.max(3,Math.floor(threshold/2));
  const qualityBand=eligible.filter(x=>x.r.rank<=eligibleBandMax);
  const safetyLeader=qualityBand.slice().sort((a,b)=>b.rawScore-a.rawScore||a.r.rank-b.r.rank)[0];
  const maxRaw=Math.max(...valid.map(x=>x.rawScore));

  // A future research override can bypass this only by setting an explicit,
  // evidence-backed override object. Current development code has no such
  // validated override path, so the gate is deliberately fail-safe.
  const override=naturalLeader?.qualityOverride;
  const overrideValid=Boolean(
    override?.approved===true &&
    typeof override.reason==='string' &&
    override.reason.trim().length>=12 &&
    Number(override.confidence)>=70
  );

  if(!overrideValid&&safetyLeader){
    safetyLeader.rawScore=Math.max(safetyLeader.rawScore,maxRaw+.25);
    safetyLeader.reasons=safetyLeader.reasons||[];
    safetyLeader.reasons.push(
      `Value-Safety Gate: Panel #${safetyLeader.r.rank.toFixed(1)} vor natürlichem Leader #${naturalLeader.r.rank.toFixed(1)}`
    );
  }else if(overrideValid){
    naturalLeader.reasons=naturalLeader.reasons||[];
    naturalLeader.reasons.push(`Value-Safety Override: ${override.reason}`);
  }

  for(const x of valid)x.valueSafety={
    triggered:true,
    bestPanelRank,
    threshold,
    qualityBandMax,
    naturalLeaderRank:naturalLeader.r.rank,
    safetyLeaderRank:safetyLeader?.r?.rank??null,
    promoted:!overrideValid&&x===safetyLeader,
    overrideValid
  };

  return{
    triggered:true,
    bestPanelRank,
    threshold,
    qualityBandMax,
    naturalLeaderRank:naturalLeader.r.rank,
    safetyLeaderRank:safetyLeader?.r?.rank??null,
    promoted:!overrideValid,
    overrideValid
  };
}
function tierContext(player,rank,available){
  const same=available.map(x=>({p:x,r:rankFor(x.name,x.pos)})).filter(x=>x.r&&x.p.pos===player.pos&&x.r.tier===rank.tier).sort((a,b)=>a.r.rank-b.r.rank);
  const later=available.map(x=>({p:x,r:rankFor(x.name,x.pos)})).filter(x=>x.r&&x.p.pos===player.pos&&x.r.rank>rank.rank).sort((a,b)=>a.r.rank-b.r.rank);
  const nextTier=later.find(x=>x.r.tier>rank.tier);
  return{sameTierCount:same.length,isLastInTier:same.length===1,tierGap:nextTier?Math.max(0,nextTier.r.rank-rank.rank):null};
}
function positionalAlternativeContext(player,rank,available){
  // Opportunity-cost scarcity: a candidate is more urgent when passing him causes a
  // meaningful quality drop at that position. Conversely, several near-equal alternatives
  // reduce urgency even if the candidate's own Return probability is modest.
  const alts=available.map(x=>({p:x,r:rankFor(x.name,x.pos)}))
    .filter(x=>x.r&&x.p.pos===player.pos&&norm(x.p.name)!==norm(player.name))
    .sort((a,b)=>a.r.rank-b.r.rank);
  if(!alts.length)return{bestGap:24,nearEqual:0,qualityAlternatives:0,bonus:4};
  const bestGap=Math.max(0,alts[0].r.rank-rank.rank);
  const nearEqual=alts.filter(x=>x.r.rank<=rank.rank+8).length;
  const qualityAlternatives=alts.filter(x=>x.r.rank<=rank.rank+15).length;
  let bonus=clamp(bestGap*.24,0,4.5);
  if(nearEqual>=2)bonus-=2.0;else if(nearEqual===1)bonus-=1.0;
  else if(qualityAlternatives===0)bonus+=1.0;
  return{bestGap,nearEqual,qualityAlternatives,bonus:clamp(bonus,-2,5)};
}
function valueLabel(current,adp){
  if(!Number.isFinite(adp))return{label:'ADP fehlt',kind:'info',value:null};
  const value=current-adp;
  if(value>=10)return{label:`Starker Value +${Math.round(value)}`,kind:'ok',value};
  if(value>=4)return{label:`Value +${Math.round(value)}`,kind:'ok',value};
  if(value<=-15)return{label:`Großer Reach ${Math.abs(Math.round(value))}`,kind:'bad',value};
  if(value<=-7)return{label:`Reach ${Math.abs(Math.round(value))}`,kind:'bad',value};
  return{label:'Fairer Bereich',kind:'info',value};
}

// No player-specific blacklist. User recommendations remain ranking/utility driven.
// Low-ranked players stay available but naturally sink through selected-panel quality, market timing,
// roster/championship utility and validated evidence.

function buildEmergencyQueueText(scored,state,current,draftId){
  const max=35,out=[];
  let qb=0,te=0;
  for(const x of scored){
    if(out.length>=max)break;
    if(x.p.pos==='QB'){if((state.counts.QB||0)>=1||qb>=1)continue;qb++;}
    if(x.p.pos==='TE'){if((state.counts.TE||0)>=1||te>=1)continue;te++;}
    out.push(x);
  }
  const lines=[
    '===== PITTI EMERGENCY SLEEPER QUEUE =====',
    `App-Version: ${APP_VERSION}`,
    `Draft-ID: ${draftId}`,
    `Stand: Pick ${current}`,
    'Nur manueller Sleeper-Queue-Fallback; keine API-/Import-Automation.',
    'K/DST ausgeschlossen. Maximal ein QB- und ein TE-Kandidat solange QB1/TE1 offen; nach QB1/TE1 keiner mehr.',
    'Reihenfolge = aktueller Draft-Companion-Coach; bei materiellen News/Rollenänderungen neu erzeugen.',
    ''
  ];
  out.forEach((x,i)=>lines.push(`${i+1}. ${x.p.name} — ${x.p.pos}, ${x.p.team}${x.p.injury?` | ${x.p.injury}`:''}`));
  return lines.join('\n');
}

function bestAvailablePanelRank(available){
  const ranks=available.map(x=>rankFor(x.name,x.pos)?.rank).filter(Number.isFinite);
  return ranks.length?Math.min(...ranks):null;
}
function playerQualityBaseScore(panelRank,available){
  const best=bestAvailablePanelRank(available);
  if(!Number.isFinite(panelRank)||!Number.isFinite(best))return null;
  // Player Quality is independent of current pick/ADP. A better selected-panel rank
  // can never reduce this component. Market timing belongs to the separate ADP/Return layers.
  return 100-clamp((panelRank-best)*1.0,0,74);
}
function scoreCandidate(p,current,next,state,available,strategy='progressive'){
  const r=rankFor(p.name,p.pos),a=Number(adp[norm(p.name)]);
  if(!r)return{score:-999,r:null,a,reasons:['Panel-Rang fehlt']};
  if(userDraftStrategyExcluded(p.pos,state.counts,p.name))return{score:-999,rawScore:-999,r,a,reasons:[['Geno Smith','Aaron Rodgers'].some(n=>norm(n)===norm(p.name))?'USER HARD EXCLUSION: nicht draften':'USER STRATEGY: genau 1 QB · QB2 nicht draften'],hardExcluded:true,userStrategyExcluded:true};
  const acuteStatus=DRAFT_ACUTE_STATUS_2026[norm(p.name)];
  if(acuteStatus?.blockRecommendation)return{score:-998,rawScore:-998,r,a,reasons:[acuteStatus.label],acuteStatus,recommendationBlocked:true};
  /* rc4.10: monotonic selected-panel Player Quality, anchored to best available panel rank. */
  const stage=strategy==='progressive'?progressiveStage(current):0;
  let score=playerQualityBaseScore(r.rank,available),reasons=[];
  if(!Number.isFinite(score))return{score:-999,r:null,a,reasons:['Player-Quality-Basis fehlt']};
  const value=valueLabel(current,a);
  if(Number.isFinite(value.value)){
    const reachScale=strategy==='progressive'?[1,.85,.65,.45][stage]:1;
    const valueScale=value.value<0?reachScale:1;
    score+=clamp(value.value*.16*valueScale,-4.5,4.5);
  }
  reasons.push(value.label);
  const rawNeed=state.need[p.pos]||0;
  // Early portfolio guard: after two RBs but only one WR, generic RB roster need is
  // already satisfied enough that it must not overturn a superior WR panel/tier.
  // This is deliberately narrow (through pick 50) and soft: concrete scarcity/value
  // evidence can still make an RB win; only the generic need channel is neutralized.
  const portfolioNeed=(current<=50&&p.pos==='RB'&&state.counts.RB>=2&&state.counts.WR<=1)?Math.min(rawNeed,0):rawNeed;
  const needContribution=clamp(portfolioNeed*draftPhaseNeedFactor(current),-16,7);
  score+=needContribution;
  if((state.need[p.pos]||0)>=7)reasons.push(`${p.pos}-Need (${p.pos==='QB'?'aufschiebbar':'draftphasenabhängig'})`);
  const exceptionPenalty=rosterExceptionPenalty(p.pos,state,current,r.rank,a);
  if(exceptionPenalty){score+=exceptionPenalty;reasons.push(p.pos==='QB'?'QB2 nur Ausnahmefall':'TE2 nur Ausnahmefall')}
  const upside=lateUpsideBonus(p,current,state);if(upside){score+=upside;reasons.push(upside>0?'Late-RB Upside-Bonus':'WR-Sättigung')}
  if(strategy==='progressive'){const prog=progressiveUpsideBonus(p,current,state);if(prog){score+=prog;reasons.push(prog>0?`Progressive-Upside +${prog.toFixed(1)}`:'Progressive WR-Sättigung')}}
  const stash=injuryStashAdjustment(p,current,state);if(stash){score+=stash;reasons.push(stash<0?'Injury-Stash Opportunity Cost':'Injury-Stash')};
  const mru=marginalRosterUtility(p,current,state);if(mru){score+=mru;reasons.push(`Marginal Roster Utility ${mru>0?'+':''}${mru.toFixed(1)}`)}
  const tier=tierContext(p,r,available);
  // Tier geometry is diagnostic only here. Replacement-aware alternative scarcity below
  // is the single scored positional-scarcity channel; scoring both would double-count
  // the same loss-of-access signal (especially around tier boundaries).
  if(tier.isLastInTier)reasons.push(`Letzter Spieler in Tier ${r.tier}`);
  else if(tier.sameTierCount<=2)reasons.push(`Tier fast leer (${tier.sameTierCount})`);
  if(tier.tierGap!=null&&tier.tierGap>=8)reasons.push(`Tier-Drop +${tier.tierGap.toFixed(0)}`);
  const alt=positionalAlternativeContext(p,r,available);
  if(alt.bonus){score+=alt.bonus;reasons.push(`Positions-Alternativen ${alt.nearEqual} nah · Gap ${alt.bestGap.toFixed(1)} (${alt.bonus>0?'+':''}${alt.bonus.toFixed(1)})`)}
  const agree=agreement(r.sd,r.n);
  if(agree==='Sehr hoher Konsens')score+=1.5;
  else if(agree==='Stark umstritten')score-=3;
  // rc4.96: modest continuous dispersion calibration. Expert disagreement is uncertainty,
  // not evidence that a player is bad; keep the adjustment small and symmetric around SD 7.
  // This prevents two optimistic experts from over-promoting a volatile panel while preserving
  // genuine breakout candidates for the research/upside layers.
  if(Number.isFinite(r.sd)){
    const dispersionAdj=clamp((7-r.sd)*.12,-1.25,.75);
    score+=dispersionAdj;
    if(Math.abs(dispersionAdj)>=.5)reasons.push(`Panel-Streuung ${dispersionAdj>0?'Bonus':'Unsicherheit'} ${dispersionAdj>0?'+':''}${dispersionAdj.toFixed(1)}`);
  }
  if(p.injury){const st=String(p.injury).toUpperCase(),freeIr=(state.irEligible||0)<(state.irSlots||0);const pen=st==='PUP'&&freeIr&&current>=121?0:st==='PUP'?3:st==='QUESTIONABLE'?0:st==='DOUBTFUL'?7:st==='IR'&&freeIr?12:st==='IR'?18:8;score-=pen;if(pen>0)reasons.push(`Injury ${p.injury}${st==='PUP'?' · Return-Timetable prüfen':''}${st==='IR'?' · Season-ending prüfen':''}`);else if(st==='QUESTIONABLE')reasons.push('Questionable · kein pauschaler Score-Abzug; aktuelle Evidenz prüfen')}
  if(p.bye&&(state.byes[p.pos]?.[p.bye]||0)>=2){score-=1;reasons.push(`Bye ${p.bye} (nur Tiebreaker)`)}
  // Return is scored only after Return-v2 / fallback resolution in the coach loop.
  // Keeping the legacy ADP curve here as a score input would double-count return pressure
  // and could make the displayed Return-v2 probability disagree with the actual ranking.
  const ret=returnChance(next,a);
  // Sparse-panel guard: 1-2 embedded voices are not a normal consensus panel.
  // Penalize recommendation score as well as confidence; otherwise scarcity/return can still
  // turn a partial panel into a misleading LOSS-HIGH recommendation (e.g. Dobbins).
  const sparsePanelPenalty=r.n>=4?0:r.n===3?2:r.n===2?7:14;
  if(sparsePanelPenalty){score-=sparsePanelPenalty;reasons.push(`Panel unvollständig (${r.n||0} Stimmen) · Confidence begrenzt`);}
  const expertBase=r.n>=5?4:r.n>=4?1:r.n===3?-4:r.n===2?-14:-22;
  const confidenceCap=r.n>=4?96:r.n===3?78:r.n===2?62:50;
  const confidence=clamp(Math.min(confidenceCap,Math.round(88-r.sd*2+(Number.isFinite(a)?4:-10)+expertBase)),35,96);
  const researchResidual=researchResidualShadow(p,r,a,current);
  return{score:0,rawScore:score,r,a,ret,reasons,agree,sameTier:tier.sameTierCount,tierGap:tier.tierGap,alternativeGap:alt.bestGap,nearAlternatives:alt.nearEqual,confidence,valueKind:value.kind,researchResidual};
}
function applyResolvedReturnScore(x,current,strategy){
  if(x.ret==null)return;
  const stage=progressiveStage(current);
  // Return is a timing signal, not a second Player-Quality model. Early drafts previously
  // let a high Return probability erase too much of a strong panel edge (Chase Brown canary).
  // Cap the early WAIT discount tightly; relative board urgency below remains available.
  const returnWeight=strategy==='progressive'?[8,8,6,4][stage]:8;
  const returnCap=stage===0?3.5:stage===1?4.5:6;
  x.rawScore+=clamp((.50-x.ret)*returnWeight,-returnCap,returnCap);
  // Reasons must describe the same resolved probability that the UI displays.
  if(x.ret>=.80)x.reasons.push(`Warten attraktiv (${Math.round(x.ret*100)}% Return)`);
  else if(x.ret<=.25)x.reasons.push(`Jetzt-Pick dringlich (${Math.round(x.ret*100)}% Return)`);
  else if(x.ret>=.65)x.reasons.push(`Gute Return-Chance (${Math.round(x.ret*100)}%)`);
}

const EXPERT_DISPLAY_ROWS_2026=[
  ['Sean Koerner','Dalton Del Don','Pat Fitzmaurice'],
  ['Nick Mariano','Justin Boone','Ryan Weisse'],
  ['Todd D Clark','Wolf of Roto Street','Kev Wheeler']
];
const NON_V4_EXPERT_DISPLAY_PRIORITY_2026=[
  'Sean Koerner','Dalton Del Don','Pat Fitzmaurice',
  'Nick Mariano','Justin Boone','Todd D Clark','Ryan Weisse',
  'Kev Wheeler','Wolf of Roto Street'
];
const NON_V4_EXPERT_DISPLAY_PRIORITY_MAP_2026=new Map(NON_V4_EXPERT_DISPLAY_PRIORITY_2026.map((name,i)=>[norm(name),i]));
function nonV4ExpertDisplayOrder(names){
  return [...names].sort((a,b)=>(NON_V4_EXPERT_DISPLAY_PRIORITY_MAP_2026.get(norm(a))??999)-(NON_V4_EXPERT_DISPLAY_PRIORITY_MAP_2026.get(norm(b))??999)||String(a).localeCompare(String(b)));
}
function expertRankInlineHtml(name,r,byExpert){
  const x=byExpert.get(norm(name)),overall=Number(x?.overallRank??x?.rank);
  const rank=!x||!Number.isFinite(overall)||overall<=0?'–':String(Math.round(overall));
  return `<span class="expert-inline"><b>${esc(name)}</b> #${rank}</span>`;
}
function expertRanksHtml(r){
  const rows=Array.isArray(r?.individual)?r.individual:[];
  const byExpert=new Map(rows.filter(x=>x?.expertName).map(x=>[norm(x.expertName),x]));
  const panelId=String(r?.panelId||'');
  if(panelId.startsWith('expert-v4-')){
    // Fixed three-line v4 matrix. Position is taken from the panel id itself because
    // sanitizeExpertPanelRow historically does not expose row.pos through rankFor().
    // This was the rc4.155 root cause: pos became empty, so the matrix had no members
    // and the card fell back to the legacy one-line expert prose.
    const pos=panelId.slice('expert-v4-'.length).toUpperCase();
    const members=new Set((EXPERT_V4_BLUEPRINT[pos]?.experts||[]).map(norm));
    const matrix=EXPERT_DISPLAY_ROWS_2026.map(displayRow=>{
      let last=-1;
      for(let i=0;i<displayRow.length;i++)if(members.has(norm(displayRow[i])))last=i;
      if(last<0)return '';
      return `<div class="expert-display-row">${displayRow.slice(0,last+1).map(name=>{
        if(!members.has(norm(name)))return `<span class="expert-inline expert-inline-placeholder" aria-hidden="true">${esc(name)} #000</span>`;
        return expertRankInlineHtml(name,r,byExpert);
      }).join('')}</div>`;
    }).join('');
    return `<div class="expert-grid expert-grid-fixed">${matrix}</div>`;
  }
  const panelWeights=panels[r?.panelId]?.weights||{};
  const intended=nonV4ExpertDisplayOrder(Object.keys(panelWeights).filter(name=>Number(panelWeights[name])>0));
  const names=intended.length?intended:nonV4ExpertDisplayOrder(rows.map(x=>x.expertName).filter(Boolean));
  return `<div class="expert-grid expert-grid-inline">${names.map(name=>expertRankInlineHtml(name,r,byExpert)).join('')}</div>`;
}
function researchBadgesHtml(x){
  const rr=x?.researchResidual;if(!rr?.active||!Array.isArray(rr.components)||!rr.components.length)return '';
  const pos=rr.components.filter(c=>Number(c.dir)>0),neg=rr.components.filter(c=>Number(c.dir)<0);
  const peak=a=>a.length?Math.max(...a.map(c=>Number(c.strength||0)*Number(c.confidence||0))):0;
  const arrows=(v,dir=1)=>v>=.58?(dir<0?'↓↓':'↑↑'):v>=.30?(dir<0?'↓':'↑'):'';
  const priced=a=>a.some(c=>c.pricing==='POSSIBLY_UNPRICED')?'EDGE OFFEN':a.some(c=>c.pricing==='PARTLY_PRICED')?'TEILW. EINGEPREIST':'WEITG. EINGEPREIST';
  const out=[];
  if(pos.length){const a=arrows(peak(pos));if(a)out.push(`<span class="tag research-up">BREAKOUT ${a}</span>`);}
  if(neg.length){const a=arrows(peak(neg),-1);if(a)out.push(`<span class="tag research-down">DECLINE/RISK ${a}</span>`);}
  out.push(`<span class="tag research-price">${priced(rr.components)}</span>`);
  out.push(`<span class="tag research-shadow">Research ${rr.delta>0?'+':''}${Number(rr.delta).toFixed(2)} · Shadow</span>`);
  return `<div class="research-badges">${out.join('')}</div>`;
}
function pittiVisibleEvidence(x){
  const rr=x?.researchResidual;if(!rr||!Array.isArray(rr.components))return[];
  const rows=[];
  for(const c of rr.components){
    if(c?.display!==true&&c?.displayRisk!==true)continue;
    const causal=String(c?.causal||'').trim();if(!causal)continue;
    // displayRisk is a visibility flag, not a polarity override. Neutral context
    // (dir===0) must stay neutral; only signed evidence may render as +/−.
    const dir=Number(c.dir);
    rows.push({dir:dir>0?1:dir<0?-1:0,causal});
  }
  return rows.slice(0,3);
}
function pittiVisibleEvidenceHtml(x){
  const rows=pittiVisibleEvidence(x);if(!rows.length)return'';
  return '<div class="research-evidence">'+rows.map(e=>'<div class="'+(e.dir<0?'research-evidence-risk':e.dir>0?'research-evidence-up':'research-evidence-neutral')+'">'+(e.dir<0?'− ':e.dir>0?'+ ':'• ')+esc(e.causal)+'</div>').join('')+'</div>';
}
function pittiFantasyRole(p,players){
 const pos=String(p?.pos||'').toUpperCase(),team=String(p?.team||'').toUpperCase();if(!['QB','RB','WR','TE'].includes(pos))return pos||'?';const same=[];for(const q of Object.values(players||{})){if(String(q?.team||'').toUpperCase()!==team||String(q?.position||'').toUpperCase()!==pos)continue;const name=q?.full_name||[q?.first_name,q?.last_name].filter(Boolean).join(' ');if(!name)continue;const r=rankFor(name,pos),sr=Number(q?.search_rank);if(r&&Number.isFinite(r.rank))same.push({name,rank:r.rank,sr});}same.sort((a,b)=>a.rank-b.rank||(a.sr||9999)-(b.sr||9999));const i=same.findIndex(q=>norm(q.name)===norm(p?.name));if(i>=0)return pos+(i+1);const d=Number(p?.depthOrder);return Number.isFinite(d)&&d>=1&&d<=6?pos+Math.round(d):pos;}
function pittiResearchArrows(x){const rr=x?.researchResidual;if(!rr?.active||!Array.isArray(rr.components))return'';const eligible=c=>{const k=String(c?.kind||'').toLowerCase();return /(ascension|upside|ceiling|talent|efficiency|role_environment|elite_rookie_role|elite_role|decline_tail|decline_risk|regression)/.test(k)&&!/(injury|ankle|achilles|recurrence)/.test(k)};const c=rr.components.filter(c=>Number(c.dir)!==0&&eligible(c)).sort((a,b)=>Number(b.strength||0)*Number(b.confidence||0)-Number(a.strength||0)*Number(a.confidence||0))[0];if(!c)return'';const s=Number(c.strength||0)*Number(c.confidence||0),up=Number(c.dir)>0;return s>=.58?(up?'↑↑':'↓↓'):s>=.30?(up?'↑':'↓'):'';}
function pittiDecisionAuditRow(x,c){if(!x)return null;const panelId=x.r.panelId||null,intendedExperts=Object.keys(panels[panelId]?.weights||{}).filter(name=>Number(panels[panelId]?.weights?.[name])>0);return{name:x.p.name,pos:x.p.pos,team:x.p.team,injury:x.p.injury||null,panel:x.r.rank,panelId,panelName:x.r.panel||null,expertCount:Number.isFinite(Number(x.r.n))?Number(x.r.n):null,intendedExperts,panelSd:Number.isFinite(Number(x.r.sd))?Number(x.r.sd):null,individual:x.r.individual||[],adp:Number.isFinite(x.a)?x.a:null,ret:x.ret,returnConfidence:x.returnConfidence,confidence:x.confidence,score:x.score,rawScore:x.rawScore,action:x.action,loss:x.loss,outsideNormalCut:!normalCandidateAdmissible(x),role:pittiFantasyRole(x.p,c.players),arrows:pittiResearchArrows(x),expertTier:externalExpertTierContext(x),reasons:Array.isArray(x.reasons)?x.reasons.slice():[],researchResidual:x.researchResidual||null,valueSafety:x.valueSafety||null,nearAlternatives:x.nearAlternatives??null,alternativeGap:x.alternativeGap??null,valueKind:x.valueKind??null};}
window.PITTI_LIVE_DECISION_STATE=()=>{const c=lastDraftContext;if(!c?.scored)return null;const rows=visibleCoachCandidates(c.scored).filter(x=>!x.hardExcluded&&!x.recommendationBlocked).slice(0,10);return{version:APP_VERSION,current:c.current,next:c.next,profile:currentExpertProfile(),positionPanels:{...positionPanels},rows:rows.map(x=>pittiDecisionAuditRow(x,c))};};
window.PITTI_CANDIDATE_AUDIT=(query='Kenneth Walker')=>{const c=lastDraftContext;if(!c?.scored)return null;const q=norm(query),x=c.scored.find(z=>norm(z?.p?.name)===q)||c.scored.find(z=>norm(z?.p?.name).includes(q)||q.includes(norm(z?.p?.name)));if(!x)return{version:APP_VERSION,query,found:false,scoredCount:c.scored.length};const rank=c.scored.indexOf(x)+1,cut=c.scored[9]||null;return{version:APP_VERSION,query,found:true,coachRank:rank,visible:rank<=10,candidate:pittiDecisionAuditRow(x,c),visibleCut:cut?{rank:10,name:cut.p.name,pos:cut.p.pos,score:cut.score,rawScore:cut.rawScore,panel:cut.r.rank,adp:Number.isFinite(cut.a)?cut.a:null,ret:cut.ret,reasons:cut.reasons||[]}:null,scoreGapToVisibleCut:cut?Number((x.rawScore-cut.rawScore).toFixed(3)):null};};

// rc4.148: v4 tier display is derived from the exact same six verified individual
// v4 expert rows that drive the v4 position panel. FantasyPros' public consensus API does
// not expose a documented player tier field; requiring one caused the rc4.137-147 dead end.
// Display-only: never feeds Coach score, Return-v2, opponent model, roster logic or history.
let v4ConsensusTierCache=store.get('v4148_v4ConsensusTiers',{});
function v4TierFromPanelRank(posRank){
  const r=Number(posRank);
  if(!Number.isFinite(r)||r<=0)return null;
  // Stable position-relative bands; expert membership/ranks come from sealed v4.
  const size={QB:4,RB:8,WR:8,TE:4};
  return size;
}
function buildV4PanelTiers(){
  const next={},status=[];
  for(const pos of ['QB','RB','WR','TE']){
    const panelId=EXPERT_PROFILE_IDS.expertv4[pos],rows=panelRanks[panelId]||{};
    const expected=EXPERT_V4_BLUEPRINT[pos].experts;
    const out={};let shown=0,partial=0;
    for(const [key,row] of Object.entries(rows)){
      const individual=Array.isArray(row.individual)?row.individual:[];
      const names=new Set(individual.map(x=>norm(x.expertName)));
      const present=expected.filter(name=>names.has(norm(name)));
      const missing=expected.filter(name=>!names.has(norm(name)));
      // Cross-position comparable overall tier for this 10-team league:
      // T1 = Overall-v4 1-10, T2 = 11-20, ... . Use the same common-scale
      // Overall panel rank that already drives Coach quality. Keep sparse coverage visible.
      if(present.length<2)continue;
      const overall=Number(row.rank);
      if(!Number.isFinite(overall)||overall<=0)continue;
      const tier=Math.max(1,Math.ceil(overall/10));
      out[key]={name:row.name,tier,present,missing,coverage:present.length/expected.length,overallRank:overall,posRank:Number(row.posRank)||null};
      shown++;if(missing.length)partial++;
    }
    next[pos]={rows:out,selected:[...expected],updated:Date.now(),source:'Expert-v4 global overall tiers · 10-team bands'};
    status.push(shown?pos+' '+shown+' Spieler · globale v4-Tiers aus Overall-Panelrang'+(partial?' · Coverage sichtbar':''):pos+' KEINE TIER-FREIGABE · weniger als 2/6 v4-Einzelränge');
  }
  v4ConsensusTierCache=next;store.set('v4148_v4ConsensusTiers',next);return status;
}
async function loadV4ConsensusTiers(){return buildV4PanelTiers()}
function v4ConsensusTierContext(x){
  const pos=String(x?.p?.pos||'').toUpperCase(),block=v4ConsensusTierCache?.[pos],row=block?.rows?.[norm(x?.p?.name||'')];
  if(!row||!Number.isFinite(Number(row.tier)))return null;
  const n=Array.isArray(row.present)?row.present.length:0;
  const missing=Array.isArray(row.missing)?row.missing:[];
  return{label:'T '+Number(row.tier)+(n&&n<6?' · '+n+'/6':''),details:'Globales v4-Overall-Tier · '+Number(row.overallRank).toFixed(1)+' Overall · '+n+'/6 vorgesehene Individual-Experten'+(missing.length?' · fehlen: '+missing.join(', '):''),tier:Number(row.tier),selected:row.present||[],unavailable:missing,source:block.source};
}
function externalExpertTierContext(x){return v4ConsensusTierContext(x)}
function externalTierHtml(x){const t=v4ConsensusTierContext(x);return t?` · <span class="expert-tier" title="${esc(t.details)}">${esc(t.label)}</span>`:'';}

function renderCoach(rows,state,current,next){
  const top=visibleCoachCandidates(rows);
  els.favoritesBlock.innerHTML=top.length?`<div class="favorite-box"><b>${esc(top[0].p.name)} · ${top[0].p.pos}</b><div class="tiny">Bis zu 10 nützliche Kandidaten sichtbar · Normalbereich und Fallbacks klar getrennt.</div></div>`:'';
  els.coachList.innerHTML=`<div class="coach-section-title">Empfehlung + Alternativen</div>`+top.map((x,i)=>`${x.outsideNormalCut&&(i===0||!top[i-1]?.outsideNormalCut)?'<div class="coach-section-title">Weitere sichtbare Kandidaten · außerhalb Normal-Cut</div>':''}<article class="coach"><div class="coach-head"><div><h3>${i+1}. ${esc(x.p.name)}${externalTierHtml(x)} · ${x.p.pos}</h3><div class="tiny">${x.outsideNormalCut?'FALLBACK · AUSSERHALB NORMAL-CUT · ':i===0?'EMPFEHLUNG · ':''}Tier ${x.r.tier||'–'} · Loss ${x.loss}</div></div><div class="score">${x.score}${Number.isFinite(x.balancedScore)?`<small class="strategy-compare">v10 ${x.balancedScore}</small>`:''}</div></div><div class="metrics"><div class="metric"><b>${x.r.rank.toFixed(1)}</b><span>Overall-Panel</span></div><div class="metric"><b>${Number.isFinite(x.a)?x.a.toFixed(1):'–'}</b><span>ADP</span></div><div class="metric"><b>${x.ret!=null?Math.round(x.ret*100)+'%':'–'}</b><span>Return</span></div><div class="metric"><b>${x.returnConfidence}%</b><span>Return-Conf.</span></div><div class="metric"><b>${x.intel.plausible}</b><span>Abnehmer</span></div></div>${researchBadgesHtml(x)}${pittiVisibleEvidenceHtml(x)}${expertRanksHtml(x.r)}<div class="tags">${x.reasons.slice(-7).map(reason=>`<span class="tag info">${esc(reason)}</span>`).join('')}</div><button class="secondary live-only live-detail-toggle" type="button" data-live-detail-toggle>${i===0?'Details ausblenden':'Details anzeigen'}</button></article>`).join('');
  els.teamSummary.innerHTML=Object.entries(state.counts).map(([p,n])=>`<div class="summary-item"><b>${n}</b><span>${p}</span></div>`).join('')+`<div class="summary-item"><b>${current}</b><span>Pick</span></div><div class="summary-item"><b>${next??'–'}</b><span>Nächster</span></div>`;
  els.coachList.querySelectorAll('[data-live-detail-toggle]').forEach(btn=>btn.onclick=()=>{const card=btn.closest('.coach');card.classList.toggle('live-detail-open');btn.textContent=card.classList.contains('live-detail-open')?'Details ausblenden':'Details anzeigen';});
}

const FP_ANALYZER_URL='https://dw.fantasypros.com/football/draft-analyzer/';
const FP_CAPTURE_BOOKMARKLET=`javascript:(()=>{try{let t=[...document.scripts].map(s=>s.textContent||'').find(t=>t.includes('const modelJS'));if(!t)throw Error('Full Analysis öffnen');let i=t.indexOf('const modelJS'),s=t.indexOf('{',i),d=0,q='',e=0,j=s;for(;j<t.length;j++){let c=t[j];if(q){if(e)e=0;else if(c=='\\')e=1;else if(c==q)q='';continue}if(c=='"'||c=="'"){q=c;continue}if(c=='{')d++;else if(c=='}'&&!--d)break}let m=JSON.parse(t.slice(s,j+1));if(!m.isLogged)throw Error('Bei FantasyPros anmelden');let u=m.userTeamId,r=a=>(a||[]).find(x=>x&&x.id===u)||null,o={schema:'draft-companion.external-benchmark.fantasypros.v1',source:{provider:'FantasyPros',capturedAt:new Date().toISOString(),draftKey:m.draftKey||null},draft:{title:m.draft?.title||null,scoring:m.scoring||null,teams:(m.draft?.teams||[]).length,userTeamName:m.userTeamName||null,userTeamId:u??null},result:{overall:{grade:m.grade||null,scoreExact:typeof m.perc=='number'?m.perc:null,scoreRounded:typeof m.perc=='number'?Math.round(m.perc):null},projectedStanding:r(m.completeRankingJSON),starters:r(m.startersRankingJSON),bench:r(m.benchRankingJSON)},pickAnalysis:m.pickAnalysis||[],expertsPositive:m.expertsPositive||[],expertsNegative:m.expertsNegative||[],startingLineup:m.startingLineup||{}};let x=document.getElementById('pitti-fp-export');if(x)x.remove();x=document.createElement('div');x.id='pitti-fp-export';x.style='position:fixed;z-index:2147483647;left:12px;right:12px;bottom:12px;padding:14px;background:#fff;color:#111;border:2px solid #1677d2;border-radius:12px;box-shadow:0 4px 24px #0008;font:16px sans-serif';let h=document.createElement('b');h.textContent='PITTI: FantasyPros-Daten bereit';let a=document.createElement('a');a.textContent='JSON herunterladen';a.download='PITTI-FantasyPros.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(o)],{type:'application/json'}));a.style='display:block;margin-top:12px;padding:12px;background:#1677d2;color:#fff;text-align:center;text-decoration:none;border-radius:8px;font-weight:700';let c=document.createElement('button');c.textContent='Schließen';c.style='display:block;margin-top:8px;padding:8px;width:100%';c.onclick=()=>{URL.revokeObjectURL(a.href);x.remove()};x.append(h,a,c);document.body.append(x)}catch(e){let x=document.getElementById('pitti-fp-export');if(x)x.remove();x=document.createElement('div');x.id='pitti-fp-export';x.style='position:fixed;z-index:2147483647;left:12px;right:12px;bottom:12px;padding:14px;background:#fff;color:#900;border:2px solid #900;border-radius:12px;font:16px sans-serif';x.textContent='PITTI-Fehler: '+e.message;document.body.append(x)}})()`;

function renderRosterWorkspace(mine,players,current,draftComplete){
  if(!els.rosterStatus||!els.rosterSummary||!els.rosterList)return;
  if(!mine?.length){els.rosterStatus.className='notice warn';els.rosterStatus.textContent='Noch kein eigener Kader aus dem geladenen Sleeper-Draft verfügbar.';els.rosterSummary.innerHTML='';els.rosterList.innerHTML='';return;}
  const rows=mine.map(pk=>{const p=pinfo(String(pk.player_id),pk.metadata,players),r=rankFor(p.name,p.pos),a=adpFor(p.name);return{pk,p,r,a}});
  const counts={QB:0,RB:0,WR:0,TE:0,K:0,DEF:0};for(const x of rows)if(counts[x.p.pos]!=null)counts[x.p.pos]++;
  const ranked=rows.filter(x=>x.r).sort((a,b)=>a.r.rank-b.r.rank);
  const avg=ranked.length?ranked.reduce((z,x)=>z+x.r.rank,0)/ranked.length:null;
  els.rosterStatus.className='notice ok';els.rosterStatus.textContent=`${draftComplete?'Abgeschlossener':'Laufender'} Draftkader · ${rows.length} Spieler · Panel-first Baseline${avg!=null?` · Ø Panel ${avg.toFixed(1)}`:''}. Keine automatische Add/Drop-Transaktion.`;
  els.rosterSummary.innerHTML=Object.entries(counts).filter(([,n])=>n).map(([pos,n])=>`<div class="summary-item"><b>${n}</b><span>${pos}</span></div>`).join('');
  els.rosterList.innerHTML=rows.map(({pk,p,r,a})=>{
    const pick=Number(pk.pick_no),round=Math.ceil(pick/10),gap=(r&&Number.isFinite(a))?a-r.rank:null;
    let protect='HOLD';
    if(pick<=80||r?.rank<=90)protect='CORE / PROTECT';
    else if(pick<=120||r?.rank<=140)protect='HOLD / REVIEW';
    else protect='BENCH CAPITAL';
    const market=gap==null?'':gap>=12?' · Panel > Markt':gap<=-12?' · Markt > Panel':'';
    return `<div class="coach-row"><div><b>${p.name}</b> <span class="tiny">${p.pos} · ${p.team}</span><div class="tiny">Pick ${pick} · Rd ${round}${r?` · Panel ${r.rank.toFixed(1)}`:' · Panel –'}${Number.isFinite(a)?` · ADP ${a.toFixed(1)}`:''}${p.injury?` · Injury ${p.injury}`:''}</div></div><div><b>${protect}</b><div class="tiny">${market||'Baseline unverändert'}</div></div></div>`;
  }).join('');
  renderRosterBenchAudit(rows,players,current,draftComplete);
}

function rosterBenchCapitalScore(x){
  const pick=Number(x.pk?.pick_no)||999, rank=Number(x.r?.rank), adp=Number(x.a);
  let score=0;
  if(Number.isFinite(rank))score+=clamp((rank-95)/12,-4,7);else score+=5;
  if(pick>=120)score+=2.5;else if(pick>=90)score+=1;else score-=3;
  if(Number.isFinite(adp)&&Number.isFinite(rank))score+=clamp((rank-adp)/22,-2,2);
  if(x.p?.injury)score+=String(x.p.injury).toUpperCase()==='IR'?4:2;
  if(x.p?.pos==='RB')score-=1.25; // preserve contingent RB upside unless a clearly better path appears
  return score;
}
const WEEK1_HALF_PPR_RB26=new Map([
  ['Bucky Irving',37],['J.K. Dobbins',53],['Jadarian Price',70],['Rico Dowdle',57],['Jacory Croskey-Merritt',84],['Blake Corum',88]
]);
const WEEK1_HALF_PPR_WR26=new Map([
  ['George Pickens',28],['Justin Jefferson',30],['Christian Watson',49],['Rome Odunze',55],['Chris Godwin',66],['Chris Godwin Jr.',66],['Josh Downs',69],['Courtland Sutton',77],['Deebo Samuel',87],['Deebo Samuel Sr.',87]
]);
const WEEK1_HALF_PPR_TE26=new Map([['Isaiah Likely',86]]);
function week1ExternalRank(p){
  const m=p?.pos==='RB'?WEEK1_HALF_PPR_RB26:p?.pos==='WR'?WEEK1_HALF_PPR_WR26:p?.pos==='TE'?WEEK1_HALF_PPR_TE26:null;
  return m?.get(p?.name)||null;
}
const WEEK1_RANKS_2026={
  QB:{'Joe Burrow':1,'Lamar Jackson':2,'Josh Allen':3,'Justin Herbert':4,'Jalen Hurts':5,'Trevor Lawrence':6,'Jayden Daniels':7,'Baker Mayfield':8,'Dak Prescott':9,'Jared Goff':10,'Drake Maye':11,'Caleb Williams':12,'Jaxson Dart':13,'Matthew Stafford':14,'Brock Purdy':15,'Tyler Shough':16,'Patrick Mahomes II':17,'Bo Nix':18,'Kyler Murray':19,'Malik Willis':20,'Jordan Love':21,'C.J. Stroud':22},
  RB:{'Jahmyr Gibbs':1,'Bijan Robinson':2,'Christian McCaffrey':3,'Ashton Jeanty':4,'Jonathan Taylor':5,'Derrick Henry':6,'Chase Brown':7,'Saquon Barkley':8,'Omarion Hampton':9,"De'Von Achane":10,'Javonte Williams':11,'James Cook III':12,'Kenneth Walker III':13,'Josh Jacobs':14,'Kyren Williams':15,'Breece Hall':16,"D'Andre Swift":17,'Cam Skattebo':18,'Travis Etienne Jr.':19,'David Montgomery':20,'Bucky Irving':21,'Quinshon Judkins':22,'Jaylen Warren':23,'Rhamondre Stevenson':24,'Tony Pollard':25,'J.K. Dobbins':26,'Bhayshul Tuten':27,'Rico Dowdle':28,'Jeremiyah Love':29,'Jordan Mason':30,'Jonathon Brooks':31,'Jadarian Price':32,'Chuba Hubbard':33,'Rachaad White':34,'Kyle Monangai':35,'Jacory Croskey-Merritt':36,'Blake Corum':37,'Kenny Gainwell':38,'Chris Rodriguez Jr.':39,'TreVeyon Henderson':40,'Tyler Allgeier':41,'Aaron Jones Sr.':42,'RJ Harvey':43,'Tyjae Spears':44,'Tyrone Tracy Jr.':45,'Keaton Mitchell':46,'Dylan Sampson':47,'Alvin Kamara':48,'Tank Bigsby':49}
};
function week1Rank(p){return WEEK1_RANKS_2026[p?.pos]?.[p?.name]??null}
const WEEK1_PITTI_PROJECTIONS_2026=new Map([
  [norm('Kenny Gainwell'),{points:7.2,source:'FantasyPros Week 1 projection',asOf:'2026-09-01'}],
  [norm('Tyjae Spears'),{points:5.9,source:'FantasyPros Week 1 projection',asOf:'2026-09-02'}],
  [norm('Christian Watson'),{points:8.5,source:'FantasyPros Week 1 projection',asOf:'2026-08-27'}],
  [norm('Jadarian Price'),{points:9.7,source:'FantasyPros Week 1 projection',asOf:'2026-08-31'}],
  [norm('Blake Corum'),{points:8.1,source:'FantasyPros Week 1 projection',asOf:'2026-09-01'}],
  [norm('Isaiah Likely'),{points:5.7,source:'FantasyPros Week 1 projection',asOf:'2026-08-28'}]
]);
const WEEK1_PITTI_MATCHUP_2026=new Map([
  [norm('Kenny Gainwell'),{grade:'TBD',detail:'kein verifiziertes PITTI-Matchup-Rating geladen'}],
  [norm('Tyjae Spears'),{grade:'SCHWIERIG',detail:'NYJ · negatives RB-Matchup; vor Lock neu bewerten'}],
  [norm('Christian Watson'),{grade:'NEUTRAL',detail:'Matchup-Edge nicht stark genug für alleinige Startentscheidung'}],
  [norm('Jadarian Price'),{grade:'GÜNSTIG',detail:'NE · aktuelles externes W1-Matchup-Signal positiv'}],
  [norm('Blake Corum'),{grade:'NEUTRAL',detail:'SF · kein klarer Matchup-Boost'}],
  [norm('Isaiah Likely'),{grade:'GÜNSTIG',detail:'DAL · aktuelles externes W1-Matchup-Signal positiv'}]
]);
function seasonEvidenceTimeLabel(record){
  const safeIso=value=>{if(value===null||value===undefined||value==='')return null;const date=new Date(value);return Number.isFinite(date.getTime())?date.toISOString():null;};
  if(record?.sourceTimePrecision==='RETRIEVAL')return Number.isFinite(record.verifiedAt)&&safeIso(record.verifiedAt)?'Abgerufen/verifiziert: '+safeIso(record.verifiedAt):'Zeit nicht verfügbar';
  if(record?.sourceTimePrecision==='DATE'){const date=record.sourcePublishedDate;return /^\d{4}-\d{2}-\d{2}$/.test(date||'')&&safeIso(date)?.slice(0,10)===date?'Quelldatum: '+date:'Zeit nicht verfügbar';}
  const stamp=safeIso(record?.sourcePublishedAt??record?.publishedAt);
  return stamp?'Quellzeit: '+stamp:'Zeit nicht verfügbar';
}
function weeklyLineupEvidence(p){
  const rank=seasonWeeklyMetric(p,'weekly_rank'),projection=seasonWeeklyMetric(p,'projected_points');
  const x={rank:rank.value,external:null,consensus:rank.value,fresh:freshAcquisitionEvidence({p}),opp:postDraftOpportunityProxy({p})};
  x.projection=projection.status==='VERIFIED'?{points:projection.value,source:projection.sourceId,asOf:seasonEvidenceTimeLabel(projection)}:null;
  x.matchup=null;x.freshEnough=projection.status==='VERIFIED';x.rankFresh=rank.status==='VERIFIED';return x;
}
function seasonStartSitCompatible(starter,bench,slot){
  if(!starter?.p||!bench?.p)return false;
  return seasonSlotEligible(slot,bench.p.pos);
}
function seasonWeeklyEvidenceValueMap(rows,season,week,now=Date.now()){
  const contextApi=globalThis.PittiGameContextV1,values={},gameSnapshot=store.get(contextApi?.CACHE_KEY||'pitti.game-context.v1.current',null),gameValid=contextApi?.validateSnapshot?.(gameSnapshot,{season:Number(season?.league?.season),week},now)?.ok===true;
  for(const row of rows.filter(x=>!['RESERVE','IR','TAXI'].includes(x.seasonStatus))){
    const selected=seasonWeeklyMetric(row.p,'weekly_rank',season),rank=selected.status==='VERIFIED'?selected:seasonWeeklyMetric(row.p,'broad_weekly_ecr_rank',season),projection=seasonWeeklyMetric(row.p,'projected_points',season),eligibility=seasonCurrentWeekEligibility(row,season,now),game=eligibility.game||{status:'UNAVAILABLE'};
    const rankAvailable=rank.status==='VERIFIED'&&Number.isFinite(rank.value);
    values[String(row.p.id)]={lineup_eligible:eligibility.eligible,eligibility_status:eligibility.status,projected_points:projection.status==='VERIFIED'?projection.value:null,projection_status:projection.status,projection_available:projection.status==='VERIFIED',projection_source:projection.sourceId||null,positional_rank:rankAvailable?rank.value:null,rank_status:rankAvailable?'VERIFIED':'UNAVAILABLE',rank_available:rankAvailable,rank_source:rankAvailable?(rank.sourceId||null):null,opponent:game.status==='VERIFIED'?(game.opponent||''):'',locked:game.status==='VERIFIED'&&game.locked,provenance:{rank:rankAvailable?(rank.sourceId||null):null,projection:projection.sourceId||null,game:game.status==='VERIFIED'?game.sourceId:null},team_context:game.status==='VERIFIED'?{source:game.sourceId,as_of:(Number.isFinite(game.verifiedAt)&&Number.isFinite(new Date(game.verifiedAt).getTime())?new Date(game.verifiedAt).toISOString():null),opponent:game.opponent,kickoffAt:game.kickoffAt,venue:game.venue,roof:game.roof,weather:game.weather}:null};
  }
  return{values,gameValid};
}
function weeklyEvidenceHtml(e,p){
  const rank=Number.isFinite(e?.consensus)?'#'+e.consensus.toFixed(1):'–';
  const pts=Number.isFinite(e?.projection?.points)?e.projection.points.toFixed(1)+' Pkt':'–';
  const matchup=e?.matchup?e.matchup.grade+' · '+e.matchup.detail:'– · kein verifiziertes PITTI-Matchup-Rating';
  const source=e?.projection?.source?e.projection.source+' · '+e.projection.asOf:'keine verifizierte Projection geladen';
  return 'Weekly W'+(seasonEvidenceContext().week||'?')+' '+rank+' · PITTI-Proj. '+pts+' · Matchup '+esc(matchup)+' · '+esc(source);
}
function seasonStartSitPresentation(result,currentAssignments,rows){
  const assignments=result?.lineup?.assignments||[],before=currentAssignments.map(x=>String(x.playerId)),after=assignments.map(x=>String(x.player?.p?.id||'')),byId=new Map(rows.map(r=>[String(r.p.id),r]));
  const open=reason=>({status:'OPEN',reason,entered:[],exited:[],delta:null});
  if(!result?.lineup?.complete||before.length!==after.length||after.some(id=>!id)||new Set(after).size!==after.length||new Set(before).size!==before.length||before.some(id=>!byId.has(id)))return open('INCOMPLETE_LINEUP_IDENTITY');
  for(const current of currentAssignments){const row=byId.get(String(current.playerId)),ev=globalThis.PittiLineupStartSitV2.playerEvidence(row,result.evidence);if(ev.locked&&after[current.slotIndex]!==String(current.playerId))return open('LOCKED_PLAYER_MOVED');}
  const currentSet=new Set(before),optimalSet=new Set(after),entered=after.filter(id=>!currentSet.has(id)),exited=before.filter(id=>!optimalSet.has(id)),slotMoves=assignments.flatMap((x,i)=>before[i]===after[i]?[]:[{player:byId.get(after[i]).p.name,slot:x.slot}]);
  if(!entered.length&&!exited.length)return{status:'OPTIMAL',entered,exited,delta:0,slotMoves};
  let baseline=0;
  for(const id of before){const ev=globalThis.PittiLineupStartSitV2.playerEvidence(byId.get(id),result.evidence);if(ev.locked)continue;if(!ev.lineupEligible)continue;if(!ev.projectionAvailable)return open('CURRENT_BASELINE_UNAVAILABLE');baseline+=ev.projection;}
  const delta=result.lineup.score-baseline;
  if(!Number.isFinite(delta)||delta<=.05)return open('NO_POSITIVE_VERIFIED_DELTA');
  return{status:'CHANGE',entered:entered.map(id=>byId.get(id).p.name),exited:exited.map(id=>byId.get(id).p.name),delta,slotMoves};
}
function seasonDecisionPresentationHtml(presentation,context){
  if(presentation?.status!=='LEAN'){
    const open=reason=>'<div class="notice warn"><b>START/SIT OFFEN</b> · '+reason+'</div>';
    if(!context||!presentation)return open('Geprüfter Spielervergleich fehlt.');
    const {result,currentAssignments,active,optimizer,gameValid,slotsView}=context;
    if(!gameValid)return open('Aktueller Spielkontext fehlt.');
    const rows=new Map(active.map(row=>[String(row.p.id),row]));
    const starters=new Map(currentAssignments.map(x=>[x.playerId,x.slot]));
    const evidence=row=>optimizer.playerEvidence(row,result.evidence);
    if(slotsView.status!=='OPTIMAL'||!starters.size||rows.size!==active.length||
      currentAssignments.some(({playerId,slot})=>!rows.has(playerId)||!optimizer.eligible(slot,rows.get(playerId).p.pos)))
      return open('Aktuelle Startplätze nicht eindeutig bestätigt.');
    const pairs=(result.decisionCalls||[]).flatMap(call=>{
      const bench=rows.get(call.startId),starter=rows.get(call.sitId),slot=starters.get(call.sitId);
      if(!bench||!starter||!slot||starters.has(call.startId)||!optimizer.eligible(slot,bench.p.pos)||
        !starter.p.name||!bench.p.name||!evidence(bench).available||!evidence(starter).available||
        call.action!=='HOLD'||call.winner!==call.sitId)return [];
      return [{bench,starter,slot,call,edge:evidence(bench).projection-evidence(starter).projection}];
    });
    if(presentation.status==='CLOSE_HOLD'){
      const pair=pairs.filter(x=>x.call.reason==='ZU_KNAPP'&&Math.abs(x.edge)<=x.call.nearTie)
        .sort((a,b)=>b.edge-a.edge)[0];
      if(pair){
        const {starter,bench,slot,call}=pair;
        const reason=call.reasonsFor.length&&call.reasonsAgainst.length?'Die Zusatzsignale sprechen für unterschiedliche Spieler.':
          call.reasonsFor.length||call.reasonsAgainst.length?'Die Zusatzsignale reichen für einen Wechsel nicht aus.':
          'Kein bestätigtes Zusatzsignal gibt den Ausschlag.';
        return '<div class="notice"><b>ZU KNAPP</b> · '+esc(slot)+' · Start: '+esc(starter.p.name)+' · Bank: '+esc(bench.p.name)+
          '<br>Projektionen liegen eng zusammen. '+reason+'</div>';
      }
    }else if(presentation.status==='HOLD'&&pairs.length)return '<div class="notice"><b>AKTUELLE AUFSTELLUNG BEHALTEN</b> · Zusatzachsen und Unsicherheit unter Erweitert.</div>';
    return open(active.some(row=>evidence(row).locked)?'Spieler gesperrt. Kein freier Vergleich bestätigt.':'Kein gültiges Start-/Bank-Paar bestätigt.');
  }
  const label=presentation.confidence==='HIGH'?'HOCH':presentation.confidence==='MEDIUM'?'MITTEL':'NIEDRIG';
  return'<article class="start-sit-action"><b>PITTI LEAN · '+esc(presentation.entered.join(' · '))+'</b><span>Konfidenz '+label+' · '+esc(presentation.exited.join(' · '))+' Bank</span>'+presentation.reasonsFor.slice(0,2).map(r=>'<span>+ '+esc(r)+'</span>').join('')+presentation.reasonsAgainst.slice(0,1).map(r=>'<span>− '+esc(r)+'</span>').join('')+'</article>';
}
function renderRosterBenchAudit(rows,players,current,draftComplete){
  if(!els.rosterBenchStatus||!els.rosterBenchList)return;
  if(!draftComplete){els.rosterBenchStatus.className='notice';els.rosterBenchStatus.textContent='Aufstellungsanalyse wird nach Draftabschluss aktiv.';els.rosterBenchList.innerHTML='';return;}
  const season=lastDraftContext?.season,week=seasonEvidenceContext(season).week,optimizer=globalThis.PittiLineupStartSitV2,contextApi=globalThis.PittiGameContextV1;
  const opening=season?.openingRound&&seasonOpeningLineup(season,rows);
  if(opening?.message){
    els.rosterBenchStatus.className='notice';
    els.rosterBenchStatus.textContent='Start/Sit · '+opening.message;
    els.rosterBenchList.innerHTML='';
    const details=typeof $==='function'?$('seasonOptimizerDetails'):null;
    if(details)details.textContent='';
    return;
  }
  const starterGeometry=(season?.league?.roster_positions||[]).filter(slot=>!opening||!SLEEPER_NON_STARTER_SLOTS.has(slot)).map((slot,index)=>({slot:String(slot).replace('WRRB_FLEX','W/R').replace('REC_FLEX','W/T').replace('DEF','DST'),playerId:String(opening?opening.slots[index]:season?.my_roster?.starters?.[index]||'')})).filter(x=>['QB','RB','WR','TE','FLEX','W/R','W/T','SUPER_FLEX'].includes(x.slot)),slots=starterGeometry.map(x=>x.slot);
  const active=rows.filter(x=>!['RESERVE','IR','TAXI'].includes(x.seasonStatus)),weeklyValues=seasonWeeklyEvidenceValueMap(active,season,week),values=weeklyValues.values,gameValid=weeklyValues.gameValid;
  const weekly=store.get(globalThis.PittiWeeklyEvidenceV2?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null),asOf=weekly?.lastSuccessAt?(Number.isFinite(weekly.lastSuccessAt)&&Number.isFinite(new Date(weekly.lastSuccessAt).getTime())?new Date(weekly.lastSuccessAt).toISOString():null):null;
  const evidence=optimizer?.adaptEvidence?.({week,scoring:'HALF_PPR',source:'FantasyPros weekly projection + current-week Half-PPR ECR',as_of:asOf,players:values},{week,now:Date.now()}),currentAssignments=starterGeometry.map((x,slotIndex)=>({...x,slotIndex}));
  let result=optimizer?.evaluate?.({roster:active,evidence,week,slots,currentAssignments,now:Date.now()});
  const projected=result;
  const decisionApi=globalThis.PittiSeasonDecisionV1,decisions={};if(decisionApi&&result?.lineup?.complete){
    for(const row of active){const id=String(row.p.id),v=values[id]||{},cached=seasonDecisionCached(id,season);decisions[id]=cached&&cached.baselineProjection.value===v.projected_points?{...cached,eligibility:v.lineup_eligible===true&&v.projection_available===true,locked:v.locked===true}:decisionApi.playerDecision({playerId:id,week,position:row.p.pos,eligibility:v.lineup_eligible===true&&v.projection_available===true,locked:v.locked===true,projection:{value:v.projection_available===true?v.projected_points:null,provider:v.projection_source||null}});}
    result=decisionApi.decideLineup({roster:active,decisions,currentAssignments,legacy:result,isEligible:optimizer.eligible,playerEvidence:optimizer.playerEvidence,values:evidence});
    for(const id of Object.keys(decisions)){const call=(result.changes||[]).find(c=>String(c.start?.p.id)===id||String(c.sit?.p.id)===id)?.decision||(result.decisionCalls||[]).findLast(c=>c.startId===id||c.sitId===id);decisions[id].decision={...decisions[id].decision,lean:result.lineup.assignedIds.has(id)?'START':'BENCH',confidence:call?.confidence||'LOW',reasonsFor:call?.reasonsFor||[],reasonsAgainst:call?.reasonsAgainst||[]};if(seasonDecisionModels?.models?.[id])seasonDecisionModels.models[id].decision=decisions[id].decision;}
  }
  const missingProjection=active.filter(x=>['QB','RB','WR','TE'].includes(x.p.pos)&&seasonCurrentWeekEligibility(x,season).eligible&&values[String(x.p.id)]?.projection_available!==true),missingRank=active.filter(x=>['QB','RB','WR','TE'].includes(x.p.pos)&&values[String(x.p.id)]?.lineup_eligible===true&&values[String(x.p.id)]?.projection_available===true&&values[String(x.p.id)]?.rank_available!==true),complete=result?.lineup?.complete&&seasonLiveAuthority(season),changes=result?.changes||[],presentation=seasonStartSitPresentation(result,currentAssignments,active);
  els.rosterBenchStatus.className=complete&&!missingProjection.length?'notice ok':'notice warn';
  els.rosterBenchStatus.textContent=complete?'Start/Sit · aktuelle Aufstellung geprüft':'Start/Sit · Daten oder legale Belegung offen';
  const lean=result?.decisionPresentation,unverifiedSlots=['INCOMPLETE_LINEUP_IDENTITY','LOCKED_PLAYER_MOVED'].includes(presentation.reason);
  const byId=new Map(active.map(row=>[String(row.p.id),row]));
  function comparable(candidate,allSlots){
    if(!complete||!gameValid||!evidence?.available||!candidate?.lineup?.complete||
      byId.size!==active.length||!slots.length||candidate.lineup.assignments.length!==slots.length)return false;
    const seen=new Set(),sources=new Set();
    for(const {slot,slotIndex,playerId} of currentAssignments){
      const next=candidate.lineup.assignments[slotIndex],id=String(next?.player?.p?.id||'');
      if(!id||seen.has(id)||next.slot!==slot)return false;
      seen.add(id);
      for(const key of [playerId,id]){
        const row=byId.get(key),value=values[key];
        if(!row||!optimizer.eligible(slot,row.p.pos))return false;
        if(id===playerId&&(!allSlots||value?.locked===true))continue;
        if(!row.p.name||value?.projection_available!==true||value.projection_status!=='VERIFIED'||
          !value.projection_source||value.lineup_eligible!==true||value.locked!==false||
          !optimizer.playerEvidence(row,evidence).available)return false;
        sources.add(value.projection_source);
      }
    }
    return sources.size===1;
  }
  const leanReady=lean?.status==='LEAN'&&!unverifiedSlots&&comparable(result,false);
  const cards=leanReady?seasonDecisionPresentationHtml(lean):
    complete&&lean?.status==='LEAN'&&!unverifiedSlots&&!missingProjection.length?'<div class="notice warn">START/SIT OFFEN · Einsatzstatus oder vergleichbare Wochenprojektion fehlt.</div>':'';
  let projectionCard='';
  if(comparable(projected,true)){
    const view=seasonStartSitPresentation(projected,currentAssignments,active);
    if(view.status==='CHANGE'&&view.entered.length>=2&&view.entered.length===view.exited.length){
      const differs=projected.lineup.assignments.some(x=>!result.lineup.assignedIds.has(String(x.player.p.id)));
      projectionCard='<div class="notice"><b>W'+esc(String(week))+' · Aufstellung nach Projektion</b>'+
        '<div>Rein: '+esc(view.entered.join(', '))+'</div><div>Raus: '+esc(view.exited.join(', '))+'</div>'+
        '<div>Belegung: '+esc(view.slotMoves.map(x=>x.slot+' '+x.player).join(' · '))+'</div>'+
        '<div>Offensive Starter ohne K/DST · Half-PPR-Projektion des Anbieters. Individuelle Ligawertung nicht geprüft.</div>'+
        '<div>Zusammen +'+view.delta.toFixed(2)+' projizierte Punkte gegenüber der aktuellen Aufstellung.</div>'+
        (differs?'Die Paarbewertung weicht ab. Ihre Konfidenz gilt nur für die Paarentscheidung.':'')+'</div>';
    }
  }
  const hold=complete&&!missingProjection.length&&unverifiedSlots?'<div class="notice warn"><b>START/SIT OFFEN</b> · Aktuelle Startplätze nicht bestätigt oder gesperrt.</div>':complete&&!missingProjection.length&&lean?.status!=='LEAN'?seasonDecisionPresentationHtml(lean,{result,currentAssignments,active,optimizer,gameValid,slotsView:presentation}):'';
  const unavailable=missingProjection.length?'<div class="notice warn"><b>START/SIT OFFEN</b> · '+missingProjection.length+' berechtigte Spieler ohne aktuelle Punkte.</div>':evidence?.reason==='STALE_WEEKLY_EVIDENCE'?'<div class="notice warn"><b>START/SIT OFFEN</b> · Wochenwerte veraltet.</div>':!complete?'<div class="notice warn"><b>AUFSTELLUNG OFFEN</b> · Aktueller Kader / Spielkontext oder legale Belegung fehlt.</div>':'';

  const advanced=typeof $==='function'?$('seasonOptimizerDetails'):null;if(advanced)advanced.textContent=JSON.stringify({decisionEngine:decisionApi?seasonDecisionDiagnostic(active):null,decisionEvidence:decisions,decisionCalls:result?.decisionCalls,week,gameValid,complete,presentation:lean||presentation,currentAssignments,optimalAssignments:result?.lineup?.assignments?.map(x=>({slot:x.slot,player:x.player?.p?.name})),alternatives:result?.alternatives,missingProjection:missingProjection.map(x=>x.p.name),missingRank:missingRank.map(x=>x.p.name),changes:changes.map(m=>({slot:m.slot,start:m.start.p.name,sit:m.sit.p.name,delta:m.delta,startEvidence:m.startEvidence,sitEvidence:m.sitEvidence}))},null,2);
  els.rosterBenchList.innerHTML=unavailable+hold+projectionCard+(cards||(!hold&&!unavailable?'<div class="notice">Entscheidungsevidence offen · aktuelle Aufstellung prüfen.</div>':''));
  if(complete&&gameValid&&!missingProjection.length&&lean&&(lean.status!=='LEAN'||leanReady)&&presentation.status!=='OPEN')return seasonBriefingLineup(result,active);
}
function seasonBriefingLineup(result,active){
  const assignments=result.lineup.assignments,starters=new Set(),slots=[];
  for(const {slot,player,evidence} of assignments){
    const id=String(player?.p?.id||'');
    if(!id||!player.p.name||starters.has(id)||!evidence||evidence.locked||evidence.available!==true)return null;
    starters.add(id);slots.push({slot,name:player.p.name});
  }
  if(!slots.length)return null;
  const bench=active.filter(x=>['QB','RB','WR','TE'].includes(x.p.pos)&&!starters.has(String(x.p.id)));
  const names=new Map(active.map(x=>[String(x.p.id),x.p.name])),holds=new Map();
  for(const call of result.decisionCalls||[]){
    if(call.action!=='HOLD'||call.reason!=='ZU_KNAPP'||call.winner!==call.sitId||!starters.has(call.sitId)||!bench.some(x=>String(x.p.id)===call.startId))continue;
    holds.set(JSON.stringify([call.sitId,call.startId]),{starter:names.get(call.sitId),alternative:names.get(call.startId),margin:call.nearTie,forAlternative:call.reasonsFor,forStarter:call.reasonsAgainst});
  }
  return{slots,bench:bench.map(x=>x.p.name),holds:[...holds.values()]};
}
function postDraftRosterCounts(rows){
  const c={QB:0,RB:0,WR:0,TE:0};for(const x of rows)if(c[x.p?.pos]!=null)c[x.p.pos]++;return c;
}
function seasonRosterCapitalScore(x){
  let score=0;const rank=Number(x.r?.rank),adp=Number(x.a);
  if(Number.isFinite(rank))score+=clamp((rank-95)/12,-4,7);else score+=5;
  if(Number.isFinite(adp)&&Number.isFinite(rank))score+=clamp((rank-adp)/22,-2,2);
  if(x.seasonStatus==='RESERVE'||x.p?.injury)score+=String(x.p?.injury||'').toUpperCase()==='IR'?4:2;
  if(x.p?.pos==='RB')score-=1.25;
  return score;
}
function postDraftOpportunityProxy(x){
  let v=0;
  const ev=actionableResearchEvents(x.p),all=researchPlayerState(x.p);
  const flags=[...new Set(ev.flatMap(e=>e.flags||[]).map(x=>String(x).toLowerCase()))];
  if(flags.some(f=>/starter|lead|workload|goal|receiv|role up|depth up/.test(f)))v+=3;
  if(flags.some(f=>/backup|committee|role down|limited|pup|ir|injur/.test(f)))v-=3;
  if(x.p?.injury)v-=String(x.p.injury).toUpperCase()==='IR'?4:2;
  return {value:clamp(v,-6,6),events:ev.length,rejected:Math.max(0,all.length-ev.length),hint:researchHint(x.p)};
}
function postDraftUpsideProxy(x){
  let v=x.p?.pos==='RB'?2:x.p?.pos==='WR'?1:0;
  if(Number.isFinite(x.r?.rank)&&x.r.rank<=130)v+=1;
  if(Number.isFinite(x.a)&&Number.isFinite(x.r?.rank)&&x.a-x.r.rank>=18)v+=1;
  return clamp(v,0,5);
}
function freshAcquisitionEvidence(x,maxAgeMs=7*86400000){
  const now=Date.now(),ev=actionableResearchEvents(x.p).filter(e=>{const t=Number(e.sourcePublishedAt||e.eventOccurredAt||e.observedAt||0);return t&&t<=now+3600000&&now-t<=maxAgeMs;});
  return {events:ev.length,latestAt:ev.length?Math.max(...ev.map(e=>Number(e.sourcePublishedAt||e.eventOccurredAt||e.observedAt||0))):0};
}
function seasonHorizonSplit(drop,fa,structural=null){
  const d=postDraftOpportunityProxy(drop),f=postDraftOpportunityProxy(fa);
  const upside=postDraftUpsideProxy(fa)-postDraftUpsideProxy(drop);
  const weeklyEvidence=freshAcquisitionEvidence(fa),dropWeeklyEvidence=freshAcquisitionEvidence(drop),roleEvents=weeklyEvidence.events+dropWeeklyEvidence.events;
  // THIS WEEK is the verified legal-lineup projection delta already computed by the
  // structural engine. Draft/panel ranks and generic news scores may never substitute.
  const weekly=Number.isFinite(structural?.lineupGain)?Number(structural.lineupGain):null;
  const dropRos=seasonWeeklyMetric(drop.p,'trade_value'),faRos=seasonWeeklyMetric(fa.p,'trade_value');
  const comparableRos=dropRos.status==='VERIFIED'&&faRos.status==='VERIFIED'&&tradeValueEdition(dropRos)===tradeValueEdition(faRos);
  const ros=comparableRos?faRos.value-dropRos.value:null;
  const contingent=roleEvents>0?clamp((f.value-d.value)*1.15+upside*.65,-10,10):null;
  return{weekly,ros,contingent,weeklyFresh:Number.isFinite(weekly),rosFresh:comparableRos,contingentFresh:Number.isFinite(contingent),roleEvents,rosSource:comparableRos?faRos:null};
}
const WEEK1_WAIVER_MARKET_2026={
  asOf:'2026-08-31',expiresAt:Date.parse('2026-09-08T12:00:00Z'),source:'RotoBaller · Nick Mariano · Before Week 1 waiver rankings',
  ranks:{
    [norm('MarShawn Lloyd')]:{rank:1,move:'ALL'},[norm('Matthew Golden')]:{rank:2,move:'ALL'},[norm('Chris Rodriguez Jr.')]:{rank:3,move:'ALL'},[norm('Mike Washington Jr.')]:{rank:4,move:'ALL'},[norm('Tyler Allgeier')]:{rank:5,move:'ALL'},
    [norm("Wan'Dale Robinson")]:{rank:6,move:'10+'},[norm('Xavier Worthy')]:{rank:7,move:'10+'},[norm('Keaton Mitchell')]:{rank:8,move:'10+'},[norm('Tyjae Spears')]:{rank:9,move:'10+'},[norm('Jalen Coker')]:{rank:10,move:'10+'},[norm('KC Concepcion')]:{rank:11,move:'10+'},[norm('Tank Bigsby')]:{rank:12,move:'10+'}
  }
};
function week1WaiverMarketSignal(p){
  const x=WEEK1_WAIVER_MARKET_2026.ranks[norm(p?.name)];if(!x||Date.now()>WEEK1_WAIVER_MARKET_2026.expiresAt)return null;
  const bonus=x.rank<=5?4:x.rank<=8?3:x.rank<=12?2:0;
  return{...x,bonus,source:WEEK1_WAIVER_MARKET_2026.source,asOf:WEEK1_WAIVER_MARKET_2026.asOf};
}
function seasonWaiverRelevance(fa,drop,season){
  const now=Date.now(),selected=seasonWeeklyMetric(fa.p,'weekly_rank',season),broad=seasonWeeklyMetric(fa.p,'broad_weekly_ecr_rank',season),value=seasonWeeklyMetric(fa.p,'trade_value',season),other=drop?seasonWeeklyMetric(drop.p,'trade_value',season):null;
  const ranked=selected.status==='VERIFIED'||broad.status==='VERIFIED',ros=value.status==='VERIFIED'&&(!drop||(other?.status==='VERIFIED'&&tradeValueEdition(value)===tradeValueEdition(other)));
  const role=actionableResearchEvents(fa.p).some(e=>{const t=Number(e.sourcePublishedAt),verified=Number(e.verifiedAt),flags=(e.flags||[]).map(x=>String(x).toLowerCase());return e.verified===true&&e.status==='VERIFIED'&&!e.conflict&&e.confidence>=.7&&e.confidence<=1&&/^https:\/\//.test(e.sourceUrl||'')&&e.sourceId&&t>0&&t<=verified&&verified<=now&&now-t<=7*86400000&&flags.some(f=>/^(?:role up|depth up|workload increase|lead role|goal[ -]line increase|receiving[ -]role increase)$/.test(f))&&!flags.some(f=>/role down|limited|negative|neutral|\b(?:no|not|without)\b/.test(f));});
  return{available:ranked||ros||role,ranked,ros,role,reason:ranked||ros||role?null:'PROJECTION_ONLY_NO_CURRENT_RELEVANCE'};
}
function postDraftSwapScore(drop,fa,ctx){
  const dr=Number(drop.r?.rank),fr=Number(fa.r?.rank);
  const panelDelta=(Number.isFinite(dr)?dr:230)-(Number.isFinite(fr)?fr:230);
  const dOpp=postDraftOpportunityProxy(drop),fOpp=postDraftOpportunityProxy(fa);
  const opportunityDelta=fOpp.value-dOpp.value;
  const upsideDelta=postDraftUpsideProxy(fa)-postDraftUpsideProxy(drop);
  const structural=seasonAcquisitionDecision(drop,fa,ctx.rows||[],ctx.season);
  const rosterUtility=Number.isFinite(structural.utility)?structural.utility:0;
  const waiverMarket=week1WaiverMarketSignal(fa.p),waiverMarketBonus=Number(waiverMarket?.bonus||0);
  const score=clamp(panelDelta*.22,-6,6)+clamp(opportunityDelta,-6,6)+clamp(upsideDelta*.5,-3,3)+rosterUtility+waiverMarketBonus;
  const evidencePresent=(fOpp.events+dOpp.events)>0||!!waiverMarket,faFresh=freshAcquisitionEvidence(fa),dropFresh=freshAcquisitionEvidence(drop);
  let freshEvidencePresent=(faFresh.events+dropFresh.events)>0||!!waiverMarket;
  const relevance=seasonWaiverRelevance(fa,drop,ctx.season);freshEvidencePresent=relevance.available;
  let action='HOLD';
  // In-season acquisition labels must not turn a stale/draft-only comparison into an
  // apparent drop recommendation. WATCH/CLEAR ADD both require fresh player-specific or
  // current-week market evidence; otherwise the pair is informational HOLD only.
  if(structural.legal&&structural.action==='CLEAR ADD')action='CLEAR ADD';
  else if(structural.legal&&structural.action==='WATCH')action='WATCH';
  if(!relevance.available||score<=0)action='HOLD';
  const suppressionReason=!relevance.available?relevance.reason:score<=0?'NON_POSITIVE_COMPOSITE_SCORE':null;
  const confidence=clamp(Math.round(55+(Number.isFinite(fr)&&Number.isFinite(dr)?15:0)+(freshEvidencePresent?12:evidencePresent?4:0)-(fOpp.rejected+dOpp.rejected)*4),35,88);
  const horizons=seasonHorizonSplit(drop,fa,structural);
  return {drop,fa,structural,score,relevance,suppressionReason,panelDelta,opportunityDelta,upsideDelta,rosterUtility,waiverMarketBonus,waiverMarket,action,confidence,dOpp,fOpp,evidencePresent,freshEvidencePresent,faFresh,dropFresh,horizons};
}
// Every cooperative step is synchronous and sees a fresh storage snapshot. Reuse
// parsed evidence only inside that step; never carry authority across a UI yield.
let seasonUnitEvidence=null;
function seasonReadUnit(work){
  seasonUnitEvidence={};
  const read=store.get,cache=new Map();store.get=(key,fallback=null)=>{if(!cache.has(key))cache.set(key,read.call(store,key,null));return cache.get(key)??fallback;};
  try{return work();}finally{store.get=read;seasonUnitEvidence=null;}
}
function seasonDrainWorkSync(work){let step;do{step=work.next();}while(!step.done);return step.value;}
async function seasonRunWork(work,c=lastDraftContext,revision=seasonRenderRevision){
  const deadline=seasonDecisionDeadline(c,Date.now());
  try{for(;;){if(lastDraftContext!==c||seasonRenderRevision!==revision||Date.now()>=deadline)throw Error('SEASON_RENDER_SUPERSEDED');const step=seasonReadUnit(()=>work.next());if(Date.now()>=deadline)throw Error('SEASON_RENDER_SUPERSEDED');if(step.done)return step.value;await seasonUiYield();}}
  finally{work.return?.();}
}
function seasonFaWork(rows,rankedAvailable){return(function*(){
  const diagnosticBinding=typeof seasonWaiverDiagnosticBinding==='function'?seasonWaiverDiagnosticBinding():null;
  const counts={...postDraftRosterCounts(rows.filter(x=>x.seasonStatus==='ACTIVE')),rows,season:lastDraftContext?.season};
  const liveSeason=rows.some(x=>x?.seasonStatus);
  const drops=rows.filter(x=>['QB','RB','WR','TE'].includes(x.p?.pos)).filter(x=>!liveSeason||x.seasonStatus==='ACTIVE').filter(x=>liveSeason||((Number(x.pk?.pick_no)||999)>80&&(!x.r||Number(x.r?.rank)>90))).map(x=>({...x,capitalScore:liveSeason?seasonRosterCapitalScore(x):rosterBenchCapitalScore(x)})).sort((a,b)=>b.capitalScore-a.capitalScore);
  const hasQB=counts.QB>=1;
  const candidates=[];let scanned=0;
  for(const p of rankedAvailable){const x={p,r:rankFor(p.name,p.pos),a:adpFor(p.name)};if(['QB','RB','WR','TE'].includes(x.p.pos)&&seasonWaiverRelevance(x,null,lastDraftContext?.season).available)candidates.push(x);if(++scanned%32===0)yield;}
  const fas=candidates.sort((a,b)=>(a.r?.rank??999)-(b.r?.rank??999)).slice(0,160);yield;

  const pairs=[];
  const priority=x=>x.action==='CLEAR ADD'?2:x.action==='WATCH'?1:0;
  const compare=(a,b)=>priority(b)-priority(a)||(b.structural.utility??-Infinity)-(a.structural.utility??-Infinity)||b.score-a.score;
  let units=0;
  // Observe existing comparisons only: no extra scoring, provider reads or admission effect.
  const text=v=>typeof v==='string'?v.replace(/[\u0000-\u001f]/g,'').slice(0,100):null;
  const id=v=>/^[A-Za-z0-9_-]{1,80}$/.test(String(v??''))?String(v):null;
  const number=v=>Number.isFinite(v)?v:null;
  const summary=z=>z?{dropPlayerId:id(z.drop.p.id),dropName:text(z.drop.p.name),action:text(z.action),utility:number(z.structural?.utility),score:number(z.score),capitalOrder:drops.indexOf(z.drop),capitalScore:number(z.drop.capitalScore),blocker:text(z.structural?.diagnostic?.reason),dropValue:z.structural?.dropValue?.diagnostic??null}:null;
  const decidingKey=(a,b)=>!b?'ONLY_EVALUATED_PAIR':priority(a)!==priority(b)?'ACTION_PRIORITY':(a.structural.utility??-Infinity)!==(b.structural.utility??-Infinity)?'STRUCTURAL_UTILITY':a.score!==b.score?'COMPOSITE_SCORE':'CAPITAL_ORDER_TIE';
  let faIndex=0;
  for(const fa of fas){let best=null,runner=null,bestPositive=null,bestHold=null,evaluated=0,illegal=0;const reasons={};
    for(const drop of drops){if(!seasonLegalDrop(drop,fa,rows)){illegal++;continue;}const z=postDraftSwapScore(drop,fa,counts);evaluated++;
      const reason=text(z.structural?.diagnostic?.reason)||'UNKNOWN';reasons[reason]=(reasons[reason]||0)+1;
      if(z.action==='HOLD'){if(!bestHold||compare(z,bestHold)<0)bestHold=z;}else if(!bestPositive||compare(z,bestPositive)<0)bestPositive=z;
      if(!best||compare(z,best)<0){runner=best;best=z;}else if(!runner||compare(z,runner)<0)runner=z;
      if(++units%4===0)yield;
    }
    if(best){Object.defineProperty(best,'selectionDiagnostic',{value:{addPlayerId:id(fa.p.id),addName:text(fa.p.name),addPosition:text(fa.p.pos),faOrder:faIndex,evaluated,structurallyExcluded:illegal,reasons,winner:summary(best),runnerUp:summary(runner),bestPositive:summary(bestPositive),bestHold:summary(bestHold),decidingKey:decidingKey(best,runner)}});pairs.push(best);}faIndex++;
  }
  pairs.sort(compare);

  return{fas,pairs,drops,diagnosticBinding};
})();}
function seasonTradeOfferWork(mine,opponent,target){return(function*(){
  // Six live skill assets per side before expansion: at most 126 evaluations per target.
  const pool=rows=>rows.filter(x=>x.seasonStatus==='ACTIVE'&&['QB','RB','WR','TE'].includes(x.p.pos)).sort((a,b)=>opponent.filter(x=>x.seasonStatus==='ACTIVE'&&x.p.pos===a.p.pos).length-opponent.filter(x=>x.seasonStatus==='ACTIVE'&&x.p.pos===b.p.pos).length||mine.filter(x=>x.seasonStatus==='ACTIVE'&&x.p.pos===b.p.pos).length-mine.filter(x=>x.seasonStatus==='ACTIVE'&&x.p.pos===a.p.pos).length).slice(0,6);
  const sells=pool(mine),seconds=pool(opponent).filter(x=>String(x.p.id)!==String(target.p.id)).slice(0,5),offers=[],advisories=[];
  const funnel={categories:{},blockers:[],evaluations:0,legal:0,scored:0,evidence:0,utility:0,acceptance:0,credible:0,combined:0,admitted:0,withoutCredible:0,rankingOnly:0,packages:[],topSuppressed:[]};
  const oppNeeds=['RB','WR','TE','QB'].map(pos=>({pos,count:opponent.filter(x=>x.seasonStatus==='ACTIVE'&&x.p.pos===pos).length}));
  let units=0;
  for(let i=0;i<sells.length;i++){
    const giving=[[sells[i]],...sells.slice(i+1).map(x=>[sells[i],x])];
    for(const gives of giving)for(const gets of [[target],...seconds.map(x=>[target,x])]){
      const decision=seasonTradeDecision(mine,opponent,gives,gets,lastDraftContext?.season);
      funnel.evaluations++;funnel.packages.push(gives.map(x=>x.p.id).sort().join(',')+'>'+gets.map(x=>x.p.id).sort().join(','));
      if(decision.diagnostic?.legal===true)funnel.legal++;
      const category=decision.diagnostic?.category||'UNAVAILABLE';funnel.categories[category]=(funnel.categories[category]||0)+1;
      // Dedicated bounded evidence samples cannot be crowded out by lock/legality examples.
      if(category==='EVIDENCE_BLOCKED'){
        const id=x=>/^[A-Za-z0-9_-]{1,80}$/.test(String(x??''))?String(x):null;
        const sample={roster:id(lastDraftContext?.season?.ownership?.[String(gets[0]?.p?.id)]?.roster_id),give:gives.map(x=>id(x.p.id)).sort(),get:gets.map(x=>id(x.p.id)).sort()};
        const key=JSON.stringify(sample),samples=funnel.evidenceSamples||(funnel.evidenceSamples=[]),prior=samples.find(x=>x.key===key);
        if(prior)prior.occurrences++;
        else if(samples.length<4)samples.push({...sample,key,occurrences:1,blockers:(decision.diagnostic.blockers||[]).slice(0,4).map(x=>seasonTradeBlocker(x.reason,{p:{id:x.playerId,name:x.player,team:x.team}},x.phase,x.evidence))});
      }
      for(const blocker of decision.diagnostic?.blockers||[])if(funnel.blockers.length<8&&!funnel.blockers.some(x=>JSON.stringify(x)===JSON.stringify(blocker)))funnel.blockers.push(blocker);
      if(Number.isFinite(decision.ourUtility)){funnel.scored++;const utility=decision.ourUtility>.5,acceptance=decision.acceptance?.score>=18,credible=decision.credible===true;funnel.utility+=!utility;funnel.acceptance+=!acceptance;funnel.credible+=!credible;funnel.combined+=!utility||!acceptance||!credible;funnel.admitted+=decision.actionable;funnel.withoutCredible+=utility&&acceptance;funnel.rankingOnly+=utility;if(utility&&!decision.actionable)funnel.topSuppressed.push({give:gives.map(x=>x.p.id),get:gets.map(x=>x.p.id),utility:decision.ourUtility,acceptance:decision.acceptance?.score,credible,reason:decision.status});}else if(category==='EVIDENCE_BLOCKED')funnel.evidence++;
      if(decision.actionable)offers.push({give:gives[0],gives,gets,fairness:decision.fairnessPct,opponentUtility:decision.opponentGain,ourCost:decision.ourGain,acceptance:decision.acceptance,decision});
      else if(decision.status==='ACCEPTANCE_UNSUPPORTED'&&decision.ourUtility>.5){advisories.push({gives,gets,decision,mine,opponent,context:lastDraftContext});advisories.sort((a,b)=>b.decision.ourUtility-a.decision.ourUtility);advisories.length=Math.min(advisories.length,3);}
      if(++units%4===0)yield;
    }
  }
  offers.sort((a,b)=>(b.acceptance?.score??0)-(a.acceptance?.score??0)||(b.decision.ourUtility??0)-(a.decision.ourUtility??0)||a.fairness-b.fairness||a.gives.map(x=>x.p.id).join().localeCompare(b.gives.map(x=>x.p.id).join()));
  funnel.topSuppressed.sort((a,b)=>b.utility-a.utility);funnel.topSuppressed=funnel.topSuppressed.slice(0,3);return{oppNeeds,offers:offers.slice(0,12),advisories,evaluated:units,funnel};
})();}
function seasonTradeTargetPool(roster,mine,live){
  // Six targets: current market leaders plus evidence-backed position coverage.
  // Own positional abundance is a tie-breaker, never a primary admission gate.
  const candidates=roster.filter(x=>x.seasonStatus==='ACTIVE'&&['QB','RB','WR','TE'].includes(x.p.pos)).map(x=>({x,market:seasonWeeklyMetric(x.p,'trade_value',live),weekly:seasonWeeklyMetric(x.p,'projected_points',live)})).filter(x=>x.market.status==='VERIFIED'&&x.market.value>0);
  const count=pos=>mine.filter(x=>x.seasonStatus==='ACTIVE'&&x.p.pos===pos).length;
  candidates.sort((a,b)=>b.market.value-a.market.value||(b.weekly.status==='VERIFIED'?b.weekly.value:0)-(a.weekly.status==='VERIFIED'?a.weekly.value:0)||count(a.x.p.pos)-count(b.x.p.pos)||String(a.x.p.id).localeCompare(String(b.x.p.id)));
  const chosen=candidates.slice(0,2),positions=new Set(chosen.map(x=>x.x.p.pos));
  // Coverage is a search heuristic: do not displace the marginal top-six asset
  // for a representative worth less than half its verified market value.
  const coverageFloor=(candidates[Math.min(5,candidates.length-1)]?.market.value??0)/2;
  for(const row of candidates)if(row.market.value>=coverageFloor&&!positions.has(row.x.p.pos)&&chosen.length<6){chosen.push(row);positions.add(row.x.p.pos);}
  for(const row of candidates)if(chosen.length<6&&!chosen.includes(row))chosen.push(row);
  return chosen.map(row=>row.x);
}
function seasonTradeTargetWork(picks,players,userSlot,teams){return(function*(){
  const bySlot={};for(let slot=1;slot<=teams;slot++)bySlot[slot]=[];
  const live=lastDraftContext?.season;
  const myLiveRosterId=Number(live?.my_roster?.roster_id);
  if(live?.ok&&Array.isArray(live.rosters)){
    // Sleeper roster_id is a league roster identifier, NOT the historical draft slot.
    for(const rr of live.rosters){const slot=Number(rr.roster_id);if(!bySlot[slot])bySlot[slot]=[];for(const pid of rr.players||[]){if((rr.reserve||[]).map(String).includes(String(pid))||(rr.taxi||[]).map(String).includes(String(pid)))continue;const p=sleeperPlayerRow(pid,players),r=rankFor(p.name,p.pos),a=adpFor(p.name);bySlot[slot].push({pk:picks.find(pk=>String(pk.player_id)===String(pid))||{player_id:pid,pick_no:999},p,r,a,seasonStatus:'ACTIVE'});}}
  }else for(const pk of picks){const slot=Number(pk.draft_slot);if(!bySlot[slot])continue;const p=pinfo(String(pk.player_id),pk.metadata,players),r=rankFor(p.name,p.pos),a=adpFor(p.name);if(['QB','RB','WR','TE'].includes(p.pos))bySlot[slot].push({pk,p,r,a});}
  const mine=Array.isArray(lastDraftContext?.seasonRows)&&lastDraftContext.seasonRows.length?lastDraftContext.seasonRows:(bySlot[userSlot]||[]);
  const liveRosterMeta=new Map((live?.league_rosters||[]).map(rr=>[Number(rr.roster_id),rr]));
  const targets=[];
  for(const [slotS,roster] of Object.entries(bySlot)){
    const slot=Number(slotS);if(live?.ok?slot===myLiveRosterId:slot===userSlot)continue;
    const targetPool=seasonTradeTargetPool(roster,mine,live);
    for(const x of targetPool){yield;const currentValue=seasonWeeklyMetric(x.p,'trade_value',live);if(currentValue.status!=='VERIFIED')continue;
      const offerModel=yield* seasonTradeOfferWork(mine,roster,x),manager=liveRosterMeta.get(slot)||null;
      targets.push({slot,manager,x,lineupEdge:offerModel.offers[0]?.decision.ourGain??0,marginal:{},desirability:offerModel.offers[0]?.decision.ourUtility??0,research:researchHint(x.p),...offerModel});
    }
  }
  targets.sort((a,b)=>b.desirability-a.desirability||b.lineupEdge-a.lineupEdge||(a.x.r?.rank??999)-(b.x.r?.rank??999));
  return targets;
})();}


function seasonMarketPlan(c){
  if(!c?.season?.ok)return null;
  const plan=seasonPlanning(c.season);
  if(!plan.preview)return null;
  const context={...seasonEvidenceContext(c.season),week:plan.week},now=Date.now();
  const weekly=globalThis.PittiWeeklyEvidenceV2,game=globalThis.PittiGameContextV1;
  const snapshot=weekly&&store.get(weekly.CACHE_KEY,null),schedule=game&&store.get(game.CACHE_KEY,null);
  const missing=[];
  if(!seasonLiveAuthority(c.season,now))missing.push('aktueller Kader');
  if(plan.week===plan.current)missing.push('bestätigte Ligapartie');
  if(!weekly?.validateSnapshot?.(snapshot,context,now)?.ok||!snapshot.records.some(r=>r.metric==='projected_points'&&r.week===plan.week&&r.status==='VERIFIED'))missing.push('Wochenprojektionen');
  const needsSchedule=!game?.validateSnapshot?.(schedule,context,now)?.ok;
  if(needsSchedule)missing.push('Spiel- und Sperrzeiten');
  return {...plan,missing,needsSchedule};
}
// Scope the evidence week to one synchronous evaluation step. Neither the
// roster nor the UI sees that override while the cooperative work yields.
function* seasonPlannedWork(work,season,week){
  try{
    for(;;){
      let step;
      seasonUnitEvidence.planning={season,week};
      try{step=work.next();}finally{delete seasonUnitEvidence.planning;}
      if(step.done)return step.value;
      yield step.value;
    }
  }finally{work.return?.();}
}
// Bootstrap and an immediate manual pass share only the public schedule, never the live cache.
let seasonPreviewRequest;
async function seasonMarketPreview(c,plan,trade){
  const status=trade?els.tradeStatus:els.waiverStatus,list=trade?els.tradeList:els.waiverList;
  const revision=seasonRenderRevision,inputs=seasonCurrentInputIdentity(),deadline=seasonDecisionDeadline(c,Date.now());
  list.innerHTML='';
  status.className='notice';
  status.textContent=seasonPlanLabel(plan)+' Vorschau ohne Freigabe.';
  if(trade){seasonTradeDiagnostic.state='PREVIEW';seasonTradeDiagnostic.binding=null;}
  // A future schedule is local to this Waiver render. Never replace live locks or enable a decision.
  let text='',previewSchedule;
  if(!trade&&plan.needsSchedule&&plan.week>plan.current&&globalThis.navigator?.onLine&&seasonLiveAuthority(c.season)){
    const api=globalThis.PittiGameContextV1,{season}=seasonEvidenceContext(c.season),week=plan.week;
    try{
      const path='/api/nfl-week-context?season='+season+'&week='+week;
      if(seasonPreviewRequest?.path!==path||Date.now()-seasonPreviewRequest.started>=60000){
        seasonPreviewRequest={path,started:Date.now(),promise:jf(path,'Spielplan')
          .then(data=>api.buildSnapshot({...data,verifiedAt:Date.now()}))};
      }
      const snapshot=await seasonPreviewRequest.promise;
      if(api.validateSnapshot(snapshot,{season,week},Date.now()).ok)previewSchedule=snapshot;
    }catch{/* Keep the missing schedule notice. */}
    if(!seasonRenderPassCurrent(c,revision,deadline)||inputs!==seasonCurrentInputIdentity()||seasonMarketPlan(c)?.week!==week)return;
  }
  if(plan.missing.length){
    const missing=previewSchedule?plan.missing.filter(x=>x!=='Spiel- und Sperrzeiten'):plan.missing;
    text=missing.length?'Für W'+plan.week+' fehlen: '+missing.join(', ')+'.':'Spielplan W'+plan.week+' nur zur Vorschau. Kein freigegebener Vergleich.';
  }
  else {
    // Reuse the legal package and lineup checks. A future comparison never
    // enters the live action board or grants a bid, add or trade.
    const work=trade?seasonTradeTargetWork(c.picks,c.players,Number(els.slot.value),c.teams):seasonFaWork(c.seasonRows,c.rankedAvailable);
    const result=await seasonRunWork(seasonPlannedWork(work,c.season,plan.week),c,revision);
    if(!seasonRenderPassCurrent(c,revision,deadline)||inputs!==seasonCurrentInputIdentity()||seasonMarketPlan(c)?.week!==plan.week)return;
    const pair=trade?result.flatMap(t=>t.offers).find(o=>Number.isFinite(o.decision.ourGain)):
      result.pairs.find(x=>x.structural?.legal&&Number.isFinite(x.structural.lineupGain));
    if(pair){
      const names=rows=>rows.map(x=>x.p.name).join(' + ');
      text=names(trade?pair.gives:[pair.drop])+' ↔ '+names(trade?pair.gets:[pair.fa])+
        ' · Startaufstellung W'+plan.week+' · Differenz '+(trade?pair.decision.ourGain:pair.structural.lineupGain).toFixed(1)+' Punkte.';
    }else text='Kein vollständig belegter, zulässiger Vergleich für W'+plan.week+'.';
  }
  const draw=()=>{list.innerHTML='<div class="notice">'+esc(text)+'</div>'+(trade?'':renderSpecialTeamsBoard(Date.now(),previewSchedule));};
  draw();
  const button=list.querySelector?.('[data-special-preview]');
  if(button)button.onclick=async()=>{
    if(c!==lastDraftContext||seasonMarketPlan(c)?.week!==plan.week||!navigator.onLine)return;
    button.disabled=true;
    try{await seasonFutureRead(c,plan.week);}catch{/* No provider evidence. */}
    if(button.isConnected&&seasonRenderPassCurrent(c,revision,deadline)&&inputs===seasonCurrentInputIdentity()&&seasonMarketPlan(c)?.week===plan.week)draw();
  };
}

function renderRosterFaAudit(rows,rankedAvailable,draftComplete,opts={render:true}){
  if(draftComplete&&lastDraftContext?.season?.ok&&typeof seasonMarketPlan==='function'){const plan=seasonMarketPlan(lastDraftContext);if(plan){lastPostDraftPairs=[];return;}}
  if(opts.cooperative&&draftComplete){lastPostDraftPairs=[];return seasonRunWork(seasonFaWork(rows,rankedAvailable)).then(prepared=>renderRosterFaAudit(rows,rankedAvailable,draftComplete,{...opts,cooperative:false,prepared}));}
  if(opts.render&&(!els.rosterFaStatus||!els.rosterFaList))return;
  if(!draftComplete){els.rosterFaStatus.className='notice';els.rosterFaStatus.textContent='FA-Vergleich wird nach Draftabschluss aktiv.';els.rosterFaList.innerHTML='';return;}
  const {fas,pairs,drops,diagnosticBinding}=opts.prepared||seasonDrainWorkSync(seasonFaWork(rows,rankedAvailable));
  if(rankedAvailable.length>0&&fas.length===0){
    lastPostDraftPairs=[];
    lastPostDraftPairs.advisoryContext=lastDraftContext;
    lastPostDraftPairs.diagnosticBinding=diagnosticBinding;
    if(!opts.render)return;
    els.rosterFaStatus.className='notice warn';
    els.rosterFaStatus.textContent=`FA-vs-Roster v2 · Live FA-Pool ${rankedAvailable.length} Spieler erkannt · Expertenrankings für den FA-Vergleich noch nicht verfügbar · kein HOLD/ADD-Urteil.`;
    els.rosterFaList.innerHTML='<div class="notice warn"><b>FA-POOL LIVE, RANKINGS NOCH NICHT BEREIT</b> · Ownership-Sync ist gültig; Bewertung wird nach Ranking-Hydration automatisch neu gerechnet.</div>';
    return;
  }
  const surfaced=pairs.filter(x=>x.action!=='HOLD').slice(0,5);lastPostDraftPairs=pairs.slice(0,20);lastPostDraftPairs.advisoryContext=lastDraftContext;lastPostDraftPairs.diagnosticBinding=diagnosticBinding;
  if(!opts.render){if(els.rosterFaStatus){els.rosterFaStatus.style.display='none';}if(els.rosterFaList){els.rosterFaList.style.display='none';els.rosterFaList.innerHTML='';}return;}
  const opening=lastDraftContext?.season?.openingRound&&seasonOpeningNotice(lastDraftContext?.season);
  if(opening){els.rosterFaStatus.className='notice';els.rosterFaStatus.textContent=opening;els.rosterFaList.innerHTML='';return;}
  const panelAge=Number(store.get('v7_lastRankingUpdate',0)),adpAge=Number(adpMeta.updated||0);
  const provenance=`Panel ${panelAge?new Date(panelAge).toLocaleString('de-DE'):'Zeit unbekannt'} · Sleeper-ADP ${adpAge?new Date(adpAge).toLocaleString('de-DE'):'Zeit unbekannt'} · Research Cache append-only`;
  els.rosterFaStatus.className=`notice ${surfaced.some(x=>x.action==='CLEAR ADD')?'warn':'ok'}`;
  els.rosterFaStatus.textContent=`FA-vs-Roster v2 · ${fas.length} gerankte Free Agents geprüft · ${drops.length} Drop-Kandidaten · Ownership live aus allen Sleeper-Rostern gegengeprüft · ${provenance}. CLEAR ADD erfordert zusätzlich verifizierte Evidence aus den letzten 7 Tagen; ältere Cache-Evidence kann höchstens WATCH auslösen.`;
  if(!surfaced.length){els.rosterFaList.innerHTML='<div class="notice ok"><b>HOLD</b> · Kein materiell positiver Add/Drop-Swap aus der aktuell geladenen Baseline.</div>';return;}
  els.rosterFaList.innerHTML=`<div class="coach-section-title">Konkrete Add/Drop-Paare</div>`+surfaced.map((x,i)=>{
    const why=[`THIS WEEK ${Number.isFinite(x.horizons.weekly)?`${x.horizons.weekly>=0?'+':''}${x.horizons.weekly.toFixed(1)} Pkt`:'– (verifizierte Weekly-Projektionen fehlen)'}`,`ROS ${Number.isFinite(x.horizons.ros)?`${x.horizons.ros>=0?'+':''}${x.horizons.ros.toFixed(1)} Value`:'– (aktueller vergleichbarer Trade-Value fehlt)'}`,x.fa.p.pos==='RB'?'Einzelausfall offen: Starterstatus und Ersatzrolle bei genau diesem Ausfall sind in dieser Woche nicht gemeinsam belegt.':`Kontingenz ${Number.isFinite(x.horizons.contingent)?`${x.horizons.contingent>=0?'+':''}${x.horizons.contingent.toFixed(1)}`:'– (frische Rollen-Evidence fehlt)'}`,`Panel Δ ${x.panelDelta>=0?'+':''}${x.panelDelta.toFixed(1)}`,`Roster ${x.rosterUtility>=0?'+':''}${x.rosterUtility.toFixed(1)}`];
    const fresh=x.waiverMarket?`${x.waiverMarket.source} · Rank ${x.waiverMarket.rank} · ${x.waiverMarket.move}`:(x.fOpp.hint||x.dOpp.hint||'keine aktuelle Research-Cache-Evidence');
    const invalidator=x.action==='CLEAR ADD'?'Rollen-/Health-News oder Panel-Update kippt den materiellen Vorteil':'Neue verifizierte Rollen-/Health-Evidence kann WATCH zu ADD oder HOLD auflösen';
    return `<article class="coach"><div class="coach-head"><div><h3>${i+1}. ${x.action}: ${esc(x.fa.p.name)} → für ${esc(x.drop.p.name)}</h3><div class="tiny">ADD ${x.fa.p.pos} ${x.fa.p.team} · DROP ${x.drop.p.pos} ${x.drop.p.team} · Confidence ${x.confidence}% · ${x.action==='CLEAR ADD'?'sofort prüfen':'monitor / kein Rush'}</div></div><div class="score">${x.score.toFixed(1)}</div></div><div class="tiny">Player Quality: FA Panel ${(Number.isFinite(x.fa.r?.rank)?x.fa.r.rank.toFixed(1):'–')} vs Roster ${Number.isFinite(x.drop.r?.rank)?x.drop.r.rank.toFixed(1):'–'} · ${why.join(' · ')}</div><div class="tiny">Freshness: ${esc(fresh)} · Provenance: ${esc(provenance)}</div><div class="tiny">Invalidator/Recheck: ${esc(invalidator)}</div></article>`;
  }).join('');
}



function seasonDstTeam(value){const t=String(value||'').trim().toUpperCase();return({JAC:'JAX',WSH:'WAS',LA:'LAR'}[t]||t);}
// Shipped D/ST planner: existing evidence contracts, no optional weather/total scoring.
function seasonDstEvidence(p,season,week,now,previewSchedule){
  const context={...seasonEvidenceContext(season),week},projection=seasonEvidenceValue(seasonEvidenceCache(context),p.id,'projected_points',context,now);
  const api=globalThis.PittiGameContextV1,snapshot=previewSchedule??store.get(api?.CACHE_KEY||'pitti.game-context.v1.current',null),team=seasonDstTeam(p.team);
  if(snapshot){
    const valid=api?.validateSnapshot?.(snapshot,context,now)?.ok===true&&now-snapshot.verifiedAt<=21600000;
    const matches=valid?snapshot.games.filter(g=>[g.homeTeam,g.awayTeam].some(t=>seasonDstTeam(t)===team)):[],g=matches.length===1?matches[0]:null;
    const game=g?api.contextForTeam(snapshot,team,now):null;
    const dst=store.get('pitti.weekly-dst.v1.current',null),records=dst?.season===context.season&&dst.week===week&&dst.status==='AVAILABLE'?(dst.records||[]).filter(r=>seasonDstTeam(r.team)===team):[];
    const mapped=projection.status==='VERIFIED'?projection:records.length===1&&globalThis.PittiWeeklyEvidenceV2?.weeklyRecordChronology?.(records[0],context,now)?seasonEvidenceValue(records,records[0].playerId,'projected_points',context,now):projection;
    const missing=[];if(game?.locked)missing.push('LOCKED / Spiel bereits begonnen');if(mapped.status!=='VERIFIED')missing.push('verifizierte D/ST-Projektion');if(!game)missing.push('frischer kanonischer Gegner-/Spielkontext');if(game&&mapped.gameId&&String(mapped.gameId)!==String(game.eventId))missing.push('übereinstimmende Spiel-ID');
    const odds=game?.vegas,own=game?.impliedTeamTotal,opponent=game?.home?odds?.awayImpliedTotal:odds?.homeImpliedTotal,spread=game?.spread;
    const verifiedLine=odds?.status==='VERIFIED'&&!game.locked&&odds.sourceId==='espn_current_odds'&&odds.eventId===game.eventId&&
      odds.sourceUrl===game.sourceUrl&&odds.provider&&Number.isFinite(odds.verifiedAt)&&odds.verifiedAt<=now&&Number.isFinite(odds.expiresAt)&&
      odds.expiresAt>now&&odds.expiresAt<=odds.verifiedAt+1800000&&[own,opponent,spread,odds.total].every(Number.isFinite)&&
      own>=0&&opponent>=0&&own+opponent===odds.total&&opponent-own===spread;
    const formatTotal=value=>Number.isInteger(value)?value.toFixed(1):String(value);
    const marketContext=verifiedLine?'Implizite Punkte: '+team+' '+formatTotal(own)+' · Gegner '+game.opponent+' '+formatTotal(opponent)+' · Spread '+team+' '+(spread>0?'+':'')+spread+' · O/U '+odds.total:null;
    return{marketContext,available:missing.length===0,projection:mapped.value,opponent:game?.opponent||null,missing,source:mapped.sourceId||null,verifiedAt:mapped.verifiedAt||null,optional:'Team Total / Wetter nicht bewertet; kein Einfluss auf den Projektionsvergleich'};
  }
  const games=store.get('v190_gameContext',[]),matching=(Array.isArray(games)?games:[]).filter(g=>String(g.playerId)===String(p.id)&&g.season===context.season&&g.week===week);
  const valid=matching.filter(g=>g.status==='VERIFIED'&&g.sourceId&&/^https:\/\//.test(g.sourceUrl||'')&&g.gameId&&g.opponent&&Number.isFinite(g.publishedAt)&&g.publishedAt<=g.verifiedAt&&g.verifiedAt<=now&&now-g.publishedAt<=21600000&&g.expiresAt>now&&g.expiresAt-g.publishedAt<=21600000);
  const conflict=matching.some(g=>g.conflict&&g.expiresAt>now)||new Set(valid.map(g=>JSON.stringify([g.gameId,g.opponent]))).size>1;
  const game=conflict?null:valid.sort((a,b)=>b.verifiedAt-a.verifiedAt)[0],missing=[];
  if(projection.status!=='VERIFIED')missing.push('verifizierte D/ST-Projektion');
  if(!game)missing.push(conflict?'widerspruchsfreier Spielkontext':'frischer Gegner-/Spielkontext');
  if(game&&!Number.isFinite(Date.parse(game.kickoffAt||'')))missing.push('verifizierter Kickoff-/Lock-Kontext');else if(game&&Date.parse(game.kickoffAt)<=now)missing.push('LOCKED / Spiel bereits begonnen');
  if(game&&projection.status==='VERIFIED'&&String(projection.gameId||'')!==String(game.gameId))missing.push('übereinstimmende Spiel-ID');
  return{available:missing.length===0,projection:projection.value,opponent:game?.opponent||null,missing,source:projection.sourceId||null,verifiedAt:projection.verifiedAt||null,optional:'Team Total / Wetter nicht bewertet; kein Einfluss auf den Projektionsvergleich'};
}
function seasonDstPlan(c,now=Date.now()){
  const season=c?.season,week=seasonEvidenceContext(season).week,rows=c?.seasonRows||[],active=rows.filter(x=>x.seasonStatus==='ACTIVE');
  const live=seasonLiveAuthority(season,now)&&seasonRosterAuthority(rows,season,season.my_roster?.roster_id);
  const owned=new Set(Object.keys(season?.ownership||{}));
  for(const r of season?.league_rosters||[])for(const id of [...(r.players||[]),...(r.reserve||[]),...(r.taxi||[])])owned.add(String(id));
  const defenses=active.filter(x=>['DST','DEF'].includes(x.p?.pos)).sort((a,b)=>String(a.p.id).localeCompare(String(b.p.id)));
  const current=defenses[0]||null,kicker=active.find(x=>x.p?.pos==='K')||null;
  const candidates=live?(c.availableDST||[]).filter(p=>p.id!=null&&['DST','DEF'].includes(p.pos)&&!owned.has(String(p.id))):[];
  const ownedTeams=new Set(Object.entries(c.players||{}).filter(([id,p])=>owned.has(id)&&['DEF','DST'].includes(p.position)).map(([,p])=>seasonDstTeam(p.team)));for(const row of defenses)ownedTeams.add(seasonDstTeam(row.p.team));
  const unique=[...new Map(candidates.filter(p=>!ownedTeams.has(seasonDstTeam(p.team))).map(p=>[seasonDstTeam(p.team),p])).values()];
  const limit=(season?.league?.roster_positions||[]).filter(x=>!['IR','TAXI'].includes(x)).length;
  const protectedRow=x=>[x,x?.p].some(v=>v&&(v.nonDroppable||v.protected||v.structurallyProtected||v.dropProtected));
  const capacity=(offset,swap)=>{
    if(!live||active.length>limit)return{legal:false,reason:'Live-Kader/Kapazität nicht bestätigt'};
    if(offset===0&&swap){if(protectedRow(swap))return{legal:false,reason:'Roster-D/ST ist geschützt'};return{legal:true,drop:swap,cost:0,reason:'D/ST gegen D/ST'};}
    // Explicit policy opportunity cost, not fabricated player valuation.
    const slotCost=offset*.5;
    if(active.length<limit)return{legal:true,drop:null,cost:slotCost,reason:'Freier aktiver Platz'};
    const before=seasonProjectionLineup(active,season);
    if(before.status!=='VERIFIED')return{legal:false,reason:'Drop-Kosten: aktuelle Skill-Projektionen fehlen'};
    const filled=before.assignments.filter(x=>x.player).length;
    const drops=seasonStructurallyDroppable(active).map(drop=>({drop,after:seasonProjectionLineup(active.filter(x=>x!==drop),season)})).filter(x=>x.after.status==='VERIFIED'&&x.after.assignments.filter(a=>a.player).length>=filled).map(x=>({drop:x.drop,cost:Math.max(0,before.score-x.after.score)+slotCost})).sort((a,b)=>a.cost-b.cost);
    return drops[0]?{legal:true,...drops[0],reason:'Zusätzlicher aktiver Platz: Skill-Drop nötig'}:{legal:false,reason:'Kein legaler aktiver Drop ohne Starterverlust'};
  };
  const horizons=Number.isInteger(week)&&week>=1&&week<=18?[week,week+1,week+2].filter(w=>w<=18).map(w=>{
    const own=live?defenses.map(row=>({row,evidence:seasonDstEvidence(row.p,season,w,now)})):[];
    const complete=own.length&&own.every(x=>x.evidence.available)&&new Set(own.map(x=>seasonDstTeam(x.row.p.team))).size===own.length;
    const sorted=complete?[...own].sort((a,b)=>b.evidence.projection-a.evidence.projection):[];
    const baseline=complete?sorted[0].evidence:own.length===1?own[0].evidence:null;
    const offset=w-week,plan=capacity(offset,sorted.at(-1)?.row||current),threshold=offset?1.25:.75;
    const pool=unique.map(p=>({p,evidence:seasonDstEvidence(p,season,w,now)}));
    const decisions=pool.map(x=>{
      const alternative=current?baseline:pool.filter(y=>y.p.id!==x.p.id&&y.evidence.available).sort((a,b)=>b.evidence.projection-a.evidence.projection)[0]?.evidence;
      const missing=[...x.evidence.missing];if(!alternative?.available)missing.push(current?'verifizierte Roster-D/ST-Vergleichsevidenz':'verifizierte freie Vergleichsalternative');
      if(!plan.legal)missing.push(plan.reason);
      const edge=!missing.length?x.evidence.projection-alternative.projection:null,net=edge===null?null:edge-plan.cost;
      const status=missing.length?'MONITOR':net>=threshold?(offset?'STASH':'ADD'):'HOLD';
      return{...x,week:w,status,edge,net,threshold,capacity:plan,missing};
    }).sort((a,b)=>(b.net??-Infinity)-(a.net??-Infinity)||String(a.p.name).localeCompare(String(b.p.name)));
    return{week:w,own,baseline,decisions};
  }):[];
  // Charge only the next starter points actually lost by this specific swap.
  // A possible future gain cannot promote a marginal current-week add.
  const [today,next]=horizons;
  if(next){
    const start=season.league?.settings?.playoff_week_start;
    const playoffs=Number.isInteger(start)&&start>=1&&week>=start;
    for(const d of today.decisions){
      const drop=d.capacity.drop;
      if(!drop||!Number.isFinite(d.net))continue;
      const replacement=next.decisions.find(x=>x.p===d.p)?.evidence;
      const kept=next.own.filter(x=>x.row!==drop);
      const before=next.baseline?.projection;
      if(!next.baseline?.available||!replacement?.available){
        d.nextLoss=null;
        d.followUp='W'+next.week+' · Einsatzwert von '+drop.p.name+' im Vergleich nicht belegt.';
        if(playoffs)d.status='HOLD';
        continue;
      }
      const after=Math.max(replacement.projection,...kept.map(x=>x.evidence.projection));
      const loss=Math.max(0,before-after);
      d.nextLoss=loss;
      d.net-=loss;
      if(d.net<d.threshold)d.status='HOLD';
      d.followUp='W'+next.week+' · Verlust bei Abgabe von '+drop.p.name+': '+loss.toFixed(2)+' Pkt (beste D/ST '+before.toFixed(2)+' → '+after.toFixed(2)+').';
    }
    today.decisions.sort((a,b)=>(b.net??-Infinity)-(a.net??-Infinity)||String(a.p.name).localeCompare(String(b.p.name)));
  }
  return{live,week,current:live?(horizons[0]?.own.find(x=>x.evidence===horizons[0].baseline)?.row||current):null,kicker:live?kicker:null,horizons};
}
function renderSeasonDstPlanner(c,now=Date.now(),previewSchedule){
  const forWeek=week=>previewSchedule?.week===week?previewSchedule:undefined;
  const plan=seasonDstPlan(c,now),name=plan.horizons[0]?.own.map(x=>x.row.p.name).join(' / ')||'kein aktiver D/ST',kicker=plan.kicker?.p?.name||'nicht bestätigt';
  const preview=typeof seasonMarketPlan==='function'&&seasonMarketPlan(c);
  const target=plan.live&&preview?.week>plan.week&&c.season.user_id&&c.season.my_roster?.owner_id===c.season.user_id&&
    c.season.my_roster.roster_id===c.season.roster_id?preview.week:null;
  const entry=target&&seasonFutureEntry(c,target,now);
  function kickerWeek(week){
    const line=text=>'<div class="notice"><b>Kicker W'+week+(week>plan.week?' (Vorschau)':'')+'</b> · '+text+'</div>';
    if(!plan.live)return line('Frischer Kader und freie Spieler nicht bestätigt.');
    const roster=c.seasonRows.filter(x=>x.seasonStatus==='ACTIVE'&&x.p.pos==='K');
    if(roster.length!==1)return line('Kaderkicker nicht eindeutig bestätigt.');
    const owned=new Set(Object.keys(c.season.ownership));
    for(const r of c.season.league_rosters)for(const id of [...(r.players||[]),...(r.reserve||[]),...(r.taxi||[])])owned.add(String(id));
    const context={...seasonEvidenceContext(c.season),week},records=seasonEvidenceCache();
    const projection=p=>seasonEvidenceValue(records,p.id,'projected_points',context,now);
    // Only the validated outdoor forecast carries a wind measurement bound to this venue.
    const wind=game=>{
      const w=game.weather,kickoff=Date.parse(game.kickoffAt);
      if(game.roof!=='OUTDOOR'||w?.status!=='VERIFIED'||w.sourceId!=='open_meteo'||
         !w.venueId||w.coordinateSource!=='https://en.wikipedia.org/wiki/'+encodeURIComponent(game.venue.replaceAll(' ','_'))||
         w.eventId!==game.eventId||w.kickoffAt!==game.kickoffAt||
         JSON.stringify(w.teams)!==JSON.stringify([game.homeTeam,game.awayTeam].sort())||
         !(Math.abs(Date.parse(w.forecastAt)-kickoff)<=1800000)||
         !Number.isFinite(w.verifiedAt)||w.verifiedAt>now||!(w.expiresAt>now&&w.expiresAt<=Math.min(kickoff,w.verifiedAt+3600000))||
         !Number.isFinite(w.windKmh)||w.windKmh<0||w.windKmh>250)return 'Wetter noch nicht best\u00e4tigt';
      return 'Windprognose '+String(w.windKmh).replace('.',',')+' km/h';
    };
    const readyGame=p=>{
      const raw=c.players?.[p.id];
      if(raw?.position!=='K'||raw.active!==true||raw.status!=='Active'||!raw.team||raw.team!==p.team||raw.injury_status)return false;
      const check=seasonCurrentWeekEligibility({...p,injury_status:raw.injury_status},{...c.season,current_nfl_week:week},now,forWeek(week));
      return check.eligible&&check.game?.status==='VERIFIED'&&check.game.locked===false?check.game:null;
    };
    const own=roster[0].p,ownGame=readyGame(own),base=projection(own),missing=[];
    if(base.status!=='VERIFIED')missing.push('verifizierte Wochenprojektion fehlt');
    if(!ownGame)missing.push('Einsatz oder Spieltermin nicht bestätigt');
    const ownLabel=esc(own.name)+(ownGame?.opponent?' gegen '+esc(ownGame.opponent):'');
    if(week===target&&base.status!=='VERIFIED'){
      const raw=seasonSpecialPreview(c,week,own,ownGame,now);
      if(raw)return line(ownLabel+' · '+raw);
    }
    if(missing.length)return line(ownLabel+' · '+missing.join(' · '));
    const free=(c.availableK||[]).filter(p=>p.pos==='K'&&p.id&&!owned.has(String(p.id))).map(p=>({p,game:readyGame(p)})).filter(x=>x.game);
    const matches=free.map(({p,game})=>({p,game,v:projection(p)})).filter(({v})=>v.status==='VERIFIED'&&v.sourceId===base.sourceId);
    // Display only: preserve the input order for equal verified projections.
    matches.sort((a,b)=>b.v.value-a.v.value);
    const rows=matches.map(({p,v,game})=>'<div>Frei · '+esc(p.name)+' · '+v.value+' Pkt<br>'+wind(game)+'</div>');
    const limit=3;
    const more=rows.length>limit?'<details><summary>'+(rows.length-limit)+' weitere Kicker'+
      (matches[limit].v.value===matches[limit-1].v.value?' · auch punktgleiche':'')+'</summary>'+rows.slice(limit).join('')+'</details>':'';
    const detail=rows.length?rows.slice(0,limit).join('')+more:
      free.length?'Vergleichbare Wochenprojektion für freie Kicker fehlt.':'Kein freier, einsatzfähiger Kicker bestätigt.';
    return line('Kader · '+ownLabel+' · '+base.value+' Pkt · Projektion<br>'+wind(ownGame)+'<br>'+detail);
  }
  const kickerPanel=[...new Set([16,17,...(target?[target]:[])])].sort((a,b)=>a-b).filter(w=>w>=plan.week&&plan.week>=1).map(kickerWeek).join('');
  const header='<div class="coach-section-title">D/ST · Saisonplanung</div><div class="notice"><b>Aktueller D/ST: '+esc(name)+'</b> · Aktueller Kicker: '+esc(kicker)+'</div>'+kickerPanel;
  if(!plan.live)return header+'<div class="notice warn">MONITOR · Frische vollständige Live-Sleeper-Ownership und aktiver Kader fehlen.</div>';
  if(!plan.horizons.length)return header+'<div class="notice warn">MONITOR · Verifizierte Sleeper-Woche fehlt.</div>';
  const league=c.season.league, settings=league.settings;
  const start=settings?.playoff_week_start, teams=settings?.playoff_teams;
  const playoffStart=typeof c.season.league_id==='string'&&c.season.league_id.trim()!==''&&league.league_id===c.season.league_id&&
    league.sport==='nfl'&&/^\d{4}$/.test(league.season)&&Number.isInteger(start)&&start>=1&&start<=18&&
    (teams===undefined||(Number.isInteger(teams)&&teams>=2&&teams<=c.season.league_rosters.length))?start:null;
  function schedule(week,baseline,label=name){
    if(!baseline)return plan.current?'Kein vollständiger Vergleich der eigenen D/ST.':'Kein aktiver D/ST für den Spielplan.';
    const opponent=baseline.opponent&&!baseline.missing.some(x=>/Spiel-ID|Kickoff|LOCKED/.test(x));
    const matchup=opponent?esc(label)+' gegen '+esc(baseline.opponent):'Spielpaarung nicht bestätigt – aktueller Spielkontext für W'+week+' fehlt oder ist unklar.';
    return matchup+(baseline.missing.includes('verifizierte D/ST-Projektion')?' · Verifizierte D/ST-Projektion fehlt.':'');
  }
  const opening=c.season?.openingRound&&seasonOpeningNotice(c.season);
  const third=plan.week+3;
  const kickoffNote=!opening&&third<=18?'<details class="notice" open><summary><b>WEEK '+third+' · VORAUSPLANUNG 3'+(third===playoffStart?' · Playoff-Auftakt':'')+'</b></summary>'+
    '<div>Nur Spielplan · '+(plan.current?plan.horizons[0].own.map(({row})=>schedule(third,seasonDstEvidence(row.p,c.season,third,now,forWeek(third)),row.p.name)).join('<br>'):schedule(third,null))+'</div></details>':'';
  const load=target&&!entry&&(!preview.needsSchedule||forWeek(target))?
    '<button type="button" class="secondary" data-special-preview>Vorläufige K/DST-Punkte für W'+target+' prüfen</button>':'';
  const ownedLine=h=>{
    const display=({row,evidence})=>forWeek(h.week)?seasonDstEvidence(row.p,c.season,h.week,now,previewSchedule):evidence;
    const provisional=(item,e)=>{
      if(h.week!==target||!e.opponent||!e.missing.includes('verifizierte D/ST-Projektion'))return '';
      const p=item.row.p,check=seasonCurrentWeekEligibility(p,{...c.season,current_nfl_week:h.week},now,forWeek(h.week));
      const raw=check.eligible&&check.game?.opponent===e.opponent&&seasonSpecialPreview(c,h.week,p,check.game,now);
      return raw?'<div>'+esc(p.name)+' gegen '+esc(e.opponent)+' · '+raw+'</div>':'';
    };
    if(h.own.length===1&&h.week===target){
      const item=h.own[0],e=display(item);
      return provisional(item,e)||'<div>'+schedule(h.week,e,item.row.p.name)+'</div>';
    }
    if(h.own.length<2)return preview&&h.baseline?'<div>'+schedule(h.week,display(h.own[0]))+'</div>':'';
    return h.own.map(item=>{
      const {row}=item,e=display(item);
      const raw=provisional(item,e);
      if(raw)return raw;
      const opponent=preview&&e.opponent&&!e.missing.some(x=>/Spiel-ID|Kickoff|LOCKED/.test(x))?' gegen '+esc(e.opponent):'';
      return '<div>'+esc(row.p.name)+(!e.available?opponent:'')+' · '+(e.available?esc(e.opponent)+' · '+e.projection+' Pkt':'Es fehlt: '+esc(e.missing.join(', ')))+(preview&&!h.baseline?'<div class="tiny">'+esc(e.marketContext||'Marktlinie nicht verfügbar')+'</div>':'')+'</div>';
    }).join('');
  };
  const windows=preview?plan.horizons.filter(h=>h.week===preview.week):plan.horizons.filter(h=>!opening||h.week!==plan.week);
  const extra=preview&&!windows.length&&preview.week===third?kickoffNote:preview&&!windows.length?'<div>W'+preview.week+' · außerhalb des D/ST-Bewertungshorizonts.</div>':'';
  const rankWeek=target||plan.week;
  const publicRanks='<button class="secondary" type="button" data-std-load="'+rankWeek+'">K/DST-Positionsränge (STD) für W'+rankWeek+' laden</button><div role="status" data-std-result></div>';
  return header+load+publicRanks+windows.map(h=>'<details class="notice" open><summary><b>WEEK '+h.week+' · '+(h.week===plan.week?'JETZT':'VORAUSPLANUNG')+(h.week===playoffStart?' · Playoff-Auftakt':'')+'</b></summary>'+ownedLine(h)+(h.baseline?'<div class="tiny">Roster-D/ST · '+esc(h.baseline.marketContext||'Marktlinie nicht verfügbar')+'</div>':'')+(preview?'<div>Vorschau · kein Wechsel oder Gebot.</div>':h.decisions.some(d=>Number.isFinite(d.net))?h.decisions.filter(d=>Number.isFinite(d.net)).slice(0,8).map(d=>'<article class="coach trade-offer-card"><b>'+esc(d.status)+' · '+esc(d.p.name)+'</b><div>W'+h.week+' · '+(d.evidence.available?esc(d.evidence.opponent)+' · '+d.evidence.projection+' Pkt · '+esc(d.evidence.source)+' · '+esc(new Date(d.evidence.verifiedAt).toISOString()):'Evidence fehlt: '+esc(d.evidence.missing.join(', ')))+'</div><div>'+(d.followUp?esc('W'+h.week+' · Differenz '+d.edge.toFixed(2)+' Pkt')+'<br>'+esc(d.followUp)+'<br>':'')+esc(d.missing.length?d.missing.join(' · '):d.nextLoss===null?'Nur Wochenvergleich':'Netto-Vorteil '+d.net.toFixed(2)+' Pkt; Schwelle '+d.threshold)+'</div><div>'+esc(d.capacity.legal?(d.capacity.drop?(d.followUp&&d.status==='HOLD'?'Behalten: ':'Erforderlicher DROP: ')+d.capacity.drop.p.name:'Kein DROP; freier aktiver Platz')+' · Kapazitätskosten '+d.capacity.cost.toFixed(2)+' Pkt':d.capacity.reason)+'</div><div class="tiny">'+esc(d.evidence.marketContext||'Marktlinie nicht verfügbar')+' · '+esc(d.evidence.optional)+'</div></article>').join(''):'<div>MONITOR · '+schedule(h.week,h.baseline,h.own.find(x=>x.evidence===h.baseline)?.row.p.name)+' · Kein vollständiger legaler D/ST-Vergleich.</div>')+'</details>').join('')+(preview?extra:kickoffNote)+'<div class="tiny">Nur Entscheidungshilfe. Vor Erwerb erneut prüfen; keine automatische Transaktion. STASH hält den aktuellen D/ST und kostet einen zusätzlichen aktiven Platz (0,5 Pkt pro Vorlaufwoche plus verifizierter Lineup-Verlust).</div>';
}
const SPECIAL_TEAMS_W1_BASELINE_EXPIRES_AT=Date.parse('2026-09-08T12:00:00Z');
function historicalSpecialTeamsBaselineAllowed({week,now}={}){
  return typeof week==='number'&&Number.isInteger(week)&&week===1&&typeof now==='number'&&Number.isFinite(now)&&now<=SPECIAL_TEAMS_W1_BASELINE_EXPIRES_AT;
}
function renderSpecialTeamsBoard(now=Date.now(),previewSchedule){
  const c=lastDraftContext;if(!c?.draftComplete||!els.waiverList)return'';
  const dst=c.availableDST||[],ks=c.availableK||[];
  const week=seasonEvidenceContext(c.season).week,validWeek=Number.isInteger(week)&&week>=1;
  if(!historicalSpecialTeamsBaselineAllowed({week,now})){
    if(previewSchedule)return renderSeasonDstPlanner(c,now,previewSchedule);
    return renderSeasonDstPlanner(c,now);
  }
  // Current pre-Week-1 waiver priority (RotoBaller, Sep 1 2026), intersected with
  // LIVE Sleeper ownership below. This supersedes the older embedded DST draft board.
  // In a 10-team league, 12+/14+-team labels are context rather than an automatic add.
  const rb26=[
    ['LAC',1,2,'ARI','12+'],['BAL',2,2,'IND','12+'],['GB',3,2,'MIN','12+'],['TEN',4,2,'NYJ','12+'],
    ['BUF',5,3,'HOU','12+'],['LV',6,3,'MIA','12+'],['CHI',7,4,'CAR','14+'],['NYJ',8,4,'TEN','14+']
  ];
  const aliases={JAC:'JAX',LA:'LAR',LAC:'LAC',WSH:'WAS',WAS:'WAS',LV:'LV'};
  const rbMap=new Map(rb26.map(x=>[x[0],{rank:x[1],tier:x[2],opp:x[3]}]));
  const normTeam=t=>aliases[String(t||'').toUpperCase()]||String(t||'').toUpperCase();
  const d=dst.map(p=>({p,rb:rbMap.get(normTeam(p.team||p.name))})).filter(x=>x.rb&&x.rb.tier<=4).sort((a,b)=>a.rb.rank-b.rb.rank);
  const kProj=new Map([['Cameron Dicker',8.7],['Harrison Mevis',8.4],['Brandon Aubrey',8.3],['Jake Bates',8.2],['Jason Myers',8.0],["Ka'imi Fairbairn",8.0],['Cam Little',7.9],['Tyler Loop',7.9],['Evan McPherson',7.7],['Chris Boswell',7.6]]);
  const rosterK=(c.seasonRows||[]).find(x=>x?.p?.pos==='K')?.p||null,rosterKProj=rosterK?kProj.get(rosterK.name):null;
  const k=ks.map(p=>({p,proj:kProj.get(p.name)})).filter(x=>Number.isFinite(x.proj)).map(x=>({...x,edge:Number.isFinite(rosterKProj)?x.proj-rosterKProj:null})).sort((a,b)=>b.proj-a.proj);
  const dHtml=d.length?d.slice(0,7).map((x,i)=>{const label=x.rb.tier<=2?'TARGET':x.rb.tier===3?'WATCH':'EMERGENCY';return '<div class="coach-row"><div><b>'+(i+1)+'. '+esc(x.p.name)+'</b><div class="tiny">D/ST · RotoBaller pre-W1 waiver #'+x.rb.rank+' · '+esc(x.rb.move)+' · vs '+esc(x.rb.opp)+' · Sleeper frei</div></div><div><b>'+label+'</b></div></div>'}).join(''):'<div class="notice">Keine RotoBaller-Top-18-D/ST ist aktuell im Sleeper-FA-Pool.</div>';
  const kHtml=k.length?k.slice(0,7).map((x,i)=>{const edge=Number.isFinite(x.edge)?' · Edge ggü. '+esc(rosterK?.name||'Roster-K')+' '+(x.edge>=0?'+':'')+x.edge.toFixed(1):'';const label=Number.isFinite(x.edge)&&x.edge>=1.5?'UPGRADE PRÜFEN':Number.isFinite(x.edge)&&x.edge>0?'KLEINER EDGE':'HOLD';return '<div class="coach-row"><div><b>'+(i+1)+'. '+esc(x.p.name)+'</b><div class="tiny">K · FantasyPros W1 Consensus-Projektion · Sleeper frei'+edge+'</div></div><div><b>'+x.proj.toFixed(1)+' proj. · '+label+'</b></div></div>'}).join(''):'<div class="notice">Keiner der aktuell verifizierten Week-1-Kicker ist im LIVE Sleeper-FA-Pool; keine statische Liste darf Ownership überschreiben.</div>';
  const kBase=rosterK?'<div class="notice ok"><b>AKTUELLER KICKER: '+esc(rosterK.name)+'</b> · '+(Number.isFinite(rosterKProj)?rosterKProj.toFixed(1)+' proj.':'Projection noch nicht verifiziert')+' · Kicker werden ausschließlich hier gegen verfügbare Kicker verglichen; niemals gegen RB/WR/TE.</div>':'<div class="notice warn">Kein aktueller Roster-Kicker erkannt.</div>';
  return '<div class="coach-section-title">WEEK 1 · D/ST STREAMING</div><div class="notice ok">Special Teams v2.2 · aktuelles RotoBaller Pre-W1-Waiver-Ranking × LIVE Sleeper-Ownership. 10-Team-Kontext: 12+/14+-Team-Empfehlungen sind Vergleichssignale, kein automatischer Add. Early-Add-Gate: Vorteil gegenüber nächstbestem freien Stream × Verlust-/Marktrisiko muss den Optionswert des besten Drop-Kandidaten übersteigen. Pre-W1-RB-Optionswert wird erhöht. Weeks 1–4 wird vor finalem Add als Hold-Horizon gegengeprüft.</div>'+dHtml+'<div class="coach-section-title">WEEK 1 · KICKER</div>'+kBase+kHtml;
}

function waiverMarketSummary(pair,players){
  const season=lastDraftContext?.season,opponents=waiverOpponentMarket(pair.fa,players),budget=Number(season?.faab_budget),mine=(season?.league_rosters||[]).find(r=>Number(r.roster_id)===Number(season?.roster_id));
  const allNine=opponents.length===9,evaluated=opponents.filter(x=>x.evaluation_status==='VERIFIED'),budgetsVerified=Number.isFinite(budget)&&budget>0&&opponents.every(x=>Number.isFinite(x.faab_remaining));
  const sufficient=allNine&&evaluated.length===9&&budgetsVerified;
  const marketHigh=sufficient?Math.max(0,...opponents.map(x=>x.bid_high_pct)):null;
  const valueCap=Number.isFinite(pair.structural?.utility)?clamp(Math.round(pair.structural.utility*2.5+4),1,25):null;
  const high=sufficient&&Number.isFinite(valueCap)?Math.min(valueCap,Math.max(1,marketHigh+1)):null,low=Number.isFinite(high)?Math.max(0,high-3):null;
  const remaining=Number.isFinite(Number(mine?.faab_remaining))?Number(mine.faab_remaining):null;
  // Every percentage is based on the league's original FAAB budget. Absolute units
  // use that same basis and are then capped by the manager's actual remaining FAAB.
  const units=pct=>Number.isFinite(pct)&&Number.isFinite(remaining)&&Number.isFinite(budget)?Math.min(remaining,Math.round(budget*pct/100)):null;
  return{opponents,evaluated:evaluated.length,sufficient,marketHigh,valueCap,bidBasis:'ORIGINAL_FAAB_BUDGET',originalBudget:budget,bidLowPct:low,bidHighPct:high,bidLow:units(low),bidHigh:units(high),ownRemaining:remaining,overMarket:sufficient&&Number.isFinite(valueCap)&&valueCap<marketHigh};
}
function renderWaiverWorkspace(draftComplete){
  if(!els.waiverStatus||!els.waiverList)return;
  if(draftComplete&&lastDraftContext?.season?.ok&&typeof seasonMarketPlan==='function'){const plan=seasonMarketPlan(lastDraftContext);if(plan){return seasonMarketPreview(lastDraftContext,plan,false);}}
  if(lastDraftContext?.season?.ok&&!seasonLiveAuthority(lastDraftContext.season)){els.waiverStatus.className='notice warn';els.waiverStatus.textContent='HOLD · Live-Ownership abgelaufen; Kader neu verifizieren';els.waiverList.innerHTML='';return;}
  if(!draftComplete){els.waiverStatus.className='notice';els.waiverStatus.textContent='Waiver-Priorität wird nach Draftabschluss aktiv.';els.waiverList.innerHTML='';return;}
  const research=seasonWaiverResearchIdentity(),boundResearch=lastPostDraftPairs.diagnosticBinding?.research;
  if(typeof research!=='string'||research!==boundResearch){
    els.waiverStatus.className='notice warn';
    els.waiverStatus.textContent='HOLD · Research-Evidenz geändert oder nicht verifizierbar; vollständige Kandidatenauswahl ausstehend.';
    els.waiverList.innerHTML='';
    if(typeof research==='string')queueSeasonRerender(false,'waiver-research');
    return;
  }
  const c=lastDraftContext,revision=seasonRenderRevision,deadline=seasonDecisionDeadline(c,Date.now()),storedCount=lastPostDraftPairs.length,currentPairs=seasonWaiverCurrentPairs(lastPostDraftPairs);
  const opening=c?.season?.openingRound&&seasonOpeningNotice(c?.season);
  if(opening){
    const planning=renderSpecialTeamsBoard();
    if(c!==lastDraftContext||revision!==seasonRenderRevision||Date.now()>=deadline||research!==seasonWaiverResearchIdentity()){els.waiverList.innerHTML='';els.waiverStatus.textContent='Bewertung überholt.';return;}
    els.waiverStatus.className='notice';
    els.waiverStatus.textContent=opening;
    els.waiverList.innerHTML=planning;
    return;
  }
  const candidates=currentPairs.filter(x=>x.action!=='HOLD'&&x.freshEvidencePresent&&x.score>0).slice(0,8).map(x=>({...x,market:waiverMarketSummary(x,lastDraftContext?.players)}));
  const q=candidates.map(x=>({...x,displayAction:x.action==='CLEAR ADD'&&x.market.sufficient&&!x.market.overMarket?'CLEAR ADD':'WATCH'}));
  els.waiverStatus.className=`notice ${q.some(x=>x.displayAction==='CLEAR ADD')?'warn':'ok'}`;
  els.waiverStatus.textContent='Waiver/FA Decision Board v3 · tatsächliche freie Sleeper-Spieler × aktueller PITTI-Kader × verifizierte Weekly Evidence × alle 9 Gegnerkader und deren verbleibendes FAAB. Fehlt eine dieser Evidenzen, bleibt die Entscheidung WATCH/HOLD und ein Gebot wird nicht erfunden.';
  // Starter lists do not establish either side of an AutoSub pairing.
  const season=c?.season,league=season?.league;
  const maxSubs=typeof season?.league_id==='string'&&season.league_id.trim()&&league?.league_id===season.league_id&&
    seasonLiveAuthority(season)?league.settings?.max_subs:null;
  const dropNotice=maxSubs===0?'':'<div class="notice warn"><b>Drop prüfen</b> · '+
    (Number.isInteger(maxSubs)&&maxSubs>0?'AutoSub-Zuordnung nicht aus Sleeper-Daten prüfbar':'AutoSub-Konfiguration unbekannt')+
    ' – vor Drop in Sleeper prüfen.</div>';
  const cards=q.map((x,i)=>{
    const h=x.horizons,market=x.market,action=x.displayAction,urgency=action==='CLEAR ADD'?(dropNotice?'P1 · DROP PRÜFEN':'P1 · ACTIONABLE'):x.score>=4?'P2 · WATCH':'P3 · MONITOR';
    const faab=market.sufficient&&!market.overMarket?`${market.bidLowPct}–${market.bidHighPct}% des Originalbudgets${Number.isFinite(market.bidLow)?` · ${market.bidLow}–${market.bidHigh} Einheiten, Rest ${market.ownRemaining}`:''}`:market.overMarket?'PASS ÜBER VALUE-CAP':`– · Markt-Evidence ${market.evaluated}/9`;
    const horizon=`THIS WEEK ${Number.isFinite(h.weekly)?`${h.weekly>=0?'+':''}${h.weekly.toFixed(1)} Pkt`:'–'} · ROS ${Number.isFinite(h.ros)?`${h.ros>=0?'+':''}${h.ros.toFixed(1)} Value`:'–'} · ${x.fa.p.pos==='RB'?'Einzelausfall offen: Starterstatus und Ersatzrolle bei genau diesem Ausfall sind in dieser Woche nicht gemeinsam belegt.':`KONTINGENZ ${Number.isFinite(h.contingent)?`${h.contingent>=0?'+':''}${h.contingent.toFixed(1)}`:'–'}`}`;
    const rivals=market.opponents.slice(0,3).map(m=>`${esc(m.manager_name)} (${m.need_label}; Rest ${Number.isFinite(m.faab_remaining)?m.faab_remaining:'–'}; ${m.evaluation_status==='VERIFIED'?`${m.bid_low_pct}–${m.bid_high_pct}%`:'Bedarf nicht verifizierbar'})`).join(' · ');
    const invalidator=Number.isFinite(h.weekly)?'Neue Verletzungs-/Rollenmeldung, geänderte Weekly-Projektion, Ownership oder Kaderkapazität':'Weekly-Projektion oder Rollen-Evidence muss verifiziert werden';
    const provenance=[x.structural?.reason,h.rosSource?`ROS ${h.rosSource.sourceId} · ${new Date(h.rosSource.publishedAt).toLocaleString('de-DE')}`:'ROS nicht verfügbar',`Live-State ${new Date(lastDraftContext.season.generated_at).toLocaleTimeString('de-DE')}`].filter(Boolean).join(' · ');
    return `<article class="coach waiver-decision-card"><div class="coach-head"><div><h3>${i+1}. ${action}: ADD ${esc(x.fa.p.name)} / DROP ${esc(x.drop.p.name)}</h3><div class="tiny">${x.fa.p.pos} ${x.fa.p.team} für ${x.drop.p.pos} ${x.drop.p.team} · ${urgency} · Confidence ${x.confidence}%</div></div><div class="score">${x.score.toFixed(1)}</div></div>${dropNotice}<div class="tiny"><b>Horizont:</b> ${horizon}</div><div class="tiny"><b>FAAB:</b> ${faab}</div><div class="tiny"><b>Stärkste Konkurrenz:</b> ${rivals||'nicht belastbar verfügbar'}</div><div class="tiny"><b>Warum:</b> ${esc(provenance)}</div><div class="tiny"><b>Invalidator:</b> ${esc(invalidator)}</div><div class="tiny">Keine automatische Transaktion.</div></article>`;
  }).join('');
  const advisory=seasonWaiverAdvisoryHtml(currentPairs,true),scored=currentPairs.filter(x=>Number.isFinite(x.structural?.utility)).length;
  els.waiverStatus.textContent+=` Gespeicherte Vergleichsauswahl: ${storedCount} Paare; ${currentPairs.length} aktuell geprüft, ${scored} mit berechnetem strukturellem Nutzen; keine vollständige Marktsuche.`;
  const nonpositive=currentPairs.filter(x=>x.structural?.legal&&Number.isFinite(x.structural.utility)&&x.structural.utility<=0).length;
  const emptyTitle=!storedCount?'KEINE VERGLEICHE ERZEUGT':nonpositive&&nonpositive===scored?'STRATEGIE-HOLD · KEIN POSITIVER NUTZEN':scored?'HOLD · KEINE AKTUELL BESTÄTIGTE WATCH-OPTION':'KEINE BEURTEILBARE OPTION';
  const emptyReason=!storedCount?'Kein Vergleichspaar vorhanden: Live-FA-Pool, aktuelle Relevanzbelege und legale aktive Drop-Optionen prüfen.':`${nonpositive} legale Vergleiche mit berechnetem Nutzen ≤ 0; ${scored-nonpositive} weitere berechnete Vergleiche ohne aktuell bestätigte Freigabe oder WATCH-Ausgabe; ${storedCount-scored} Vergleiche mangels erforderlicher Evidenz oder Legalität nicht beurteilbar. Neue Evidenz oder geänderten Kader erneut prüfen. Keine Aktion freigegeben.`;
  const skill=(cards||'')+advisory||`<div class="notice warn"><b>${emptyTitle}</b> · ${emptyReason}</div>`;
  const heading=q.some(x=>x.displayAction==='CLEAR ADD')?'JETZT ENTSCHEIDEN':q.length?'BEOBACHTEN':advisory?'RECHERCHE · HOLD':'HOLD';
  const completeHtml='<div class="coach-section-title">'+heading+' · SKILL-POSITIONEN</div>'+skill+renderQbOpportunityBoard()+renderSpecialTeamsBoard();
  if(c!==lastDraftContext||revision!==seasonRenderRevision||Date.now()>=deadline||research!==seasonWaiverResearchIdentity()){els.waiverStatus.textContent='HOLD · Bewertung überholt; keine Aktion freigegeben.';els.waiverList.innerHTML='';return;}
  // A late transaction response can redraw the same board while a summary has focus.
  const list=els.waiverList,selector='.waiver-loss-group';
  const key=advisory.includes('waiver-loss-group')?JSON.stringify([
    research,seasonEvidenceContext(c.season),c.season.transactions,
    currentPairs.map(x=>[x.drop.p.id,x.fa.p.id,x.action,x.structural.action,x.structural.dropValue?.reason])
  ]):null;
  const previous=key&&list.querySelector?.(selector)?.waiverRender;
  if(previous&&previous.key===key&&previous.html===completeHtml&&
     previous.binding===lastPostDraftPairs.diagnosticBinding&&
     list.querySelector('.waiver-loss-group[open], .waiver-loss-group:focus-within')&&
     seasonWaiverDiagnostic().status==='CURRENT')return;
  list.innerHTML=completeHtml;
  const group=key&&list.querySelector?.(selector);
  if(group)group.waiverRender={key,html:completeHtml,binding:lastPostDraftPairs.diagnosticBinding};
}

// Advisory presentation never changes the original action or admission result.
// Revalidate the bounded shortlist through the existing decision gates at display time.
function seasonAdvisoryIdentity(rows,context){
  return context===lastDraftContext&&seasonLiveAuthority(context?.season)&&rows.length>0&&new Set(rows.map(x=>String(x?.p?.id))).size===rows.length&&rows.every(x=>x?.p?.id&&x.p.name&&context.players?.[String(x.p.id)]?.position===x.p.pos);
}
function seasonAdvisoryEvidenceHtml(records){
  const date=value=>{
    if(value==null||typeof value==='boolean'||(typeof value==='string'&&!value.trim()))return 'unbekannt';
    const time=typeof value==='number'?value:typeof value==='string'?Date.parse(value):NaN;
    return Number.isFinite(time)&&Number.isFinite(new Date(time).getTime())?new Date(time).toLocaleString('de-DE'):'unbekannt';
  };
  return records.map(r=>{
    const source=`${esc(r.sourceId||'Quelle unbekannt')} · ${esc(r.sourceUrl||'')}`;
    if(r.sourceId==='yahoo_justin_boone_trade_values'&&r.freshnessPolicy==='LATEST_VERIFIED_REDAFT_EDITION')return `${source} · veröffentlicht ${esc(date(r.sourcePublishedAt))} · zuletzt geprüft ${esc(date(r.verifiedAt))} · Aufbewahrung: neueste verifizierte Ausgabe`;
    return `${source} · gültig bis ${esc(date(r.expiresAt))}`;
  }).join('<br>');
}
function seasonWaiverCurrentPairs(pairs){
  const c=lastDraftContext,rows=c?.seasonRows;
  if(pairs.advisoryContext!==c||!Array.isArray(rows))return [];
  const current=pairs.slice(0,20).filter(x=>seasonAdvisoryIdentity([x.fa,x.drop],c)).map(x=>seasonReadUnit(()=>postDraftSwapScore(x.drop,x.fa,{rows,season:c.season})));
  current.advisoryContext=c;return current;
}
function seasonWaiverAdvisoryHtml(pairs,evaluated=false){
  if(!evaluated)pairs=seasonWaiverCurrentPairs(pairs);
  const c=lastDraftContext,rows=c?.seasonRows;
  if(pairs.advisoryContext!==c||!Array.isArray(rows))return '';
  const cards=[],seenResearch=new Set(),researchSources=new Map(),researchGroups=new Map();
  // Retention-blocked pairs may expose the FA's verified facts, never a positive swap.
  for(const x of pairs.slice(0,20)){
    if(seenResearch.size>=5||seenResearch.has(String(x.fa?.p?.id))||!seasonAdvisoryIdentity([x.fa,x.drop],c))continue;
    const d=x.structural,points=seasonWeeklyMetric(x.fa.p,'projected_points',c.season);
    if(!d.legal||d.action!=='HOLD'||!d.dropValue||d.dropValue.status==='PRESERVED'||!seasonWaiverRelevance(x.fa,x.drop,c.season).available||points.status!=='VERIFIED')continue;
    seenResearch.add(String(x.fa.p.id));
    const sourceKey=JSON.stringify([points.sourceId,points.sourceUrl,points.expiresAt]);
    if(!researchSources.has(sourceKey))researchSources.set(sourceKey,points);
    const projected=points.value.toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1});
    // Only confirmed retention losses share a disclosure. Unknown values stay individual.
    const loss=d.dropValue.status==='LOSS'&&d.dropValue.reason==='DROP_VALUE_LOSS';
    const key=loss?String(x.drop.p.id):x;
    if(!researchGroups.has(key))researchGroups.set(key,{name:x.drop.p.name,cards:[]});
    const group=researchGroups.get(key);
    group.cards.push(`<article class="coach research-card"><h3>RECHERCHE · ${esc(x.fa.p.name)}</h3><div>Wochenprojektion: ${projected} Pkt. · ${esc(x.fa.p.pos)} · ${esc(x.fa.p.team||'')}</div><div><b>Kein Wechsel empfohlen.</b> ${esc(x.drop.p.name)} ist in diesem Vergleich kein Abgabekandidat.</div><details class="tiny"><summary>Warum kein Wechsel?</summary>Langfristiger Kaderwert nicht als erhalten bestätigt (${esc(d.dropValue.reason)}). Kein ADD/DROP- oder WATCH-Vorschlag.</details></article>`);
  }
  for(const group of researchGroups.values()){
    if(group.cards.length===1)cards.push(group.cards[0]);
    else cards.push(`<details class="coach waiver-loss-group"><summary>${group.cards.length} Vergleiche ohne Wechselvorschlag · Die Abgabe von ${esc(group.name)} würde den Kaderwert senken.</summary>${group.cards.join('')}</details>`);
  }
  if(researchSources.size)cards.push(`<details class="tiny season-source-details"><summary>Projektionsquellen für diese Recherche (${researchSources.size})</summary>${seasonAdvisoryEvidenceHtml([...researchSources.values()])}</details>`);
  for(const x of pairs.filter(x=>x.action==='HOLD'&&x.suppressionReason==='NON_POSITIVE_COMPOSITE_SCORE'&&x.structural?.utility>0).slice(0,3)){
    if(!seasonAdvisoryIdentity([x.fa,x.drop],c))continue;
    const d=x.structural,relevance=x.relevance;
    const evidence=[x.fa,x.drop].map(y=>seasonWeeklyMetric(y.p,'projected_points',c.season));
    if(!d.legal||d.action==='HOLD'||!Number.isFinite(d.utility)||d.utility<=0||!relevance.available||evidence.some(r=>r.status!=='VERIFIED'))continue;
    cards.push(`<article class="coach advisory-card"><h3>WATCH · ${esc(x.fa.p.name)} im Vergleich zu ${esc(x.drop.p.name)}</h3><div class="tiny"><b>Evidenz:</b> aktuelle Wochenprojektionen; Einzel-Expertenabdeckung daraus nicht ableitbar.</div><div class="tiny"><b>Beratungsnutzen:</b> +${d.utility.toFixed(1)} nach Kapazitäts-/Bye-Kosten · ${esc(d.reason)}</div><div class="tiny"><b>Freigabe: HOLD · nicht ausführbar.</b> Der zusätzliche Gesamtscore hat diesen Tausch nicht zugelassen (${esc(x.suppressionReason||'ADMISSION_HOLD')}). Kein ADD/DROP-Auftrag, kein FAAB-Gebot.</div><div class="tiny"><b>Nächster Prüfpunkt:</b> aktuelle Rollen-/Ranking-Evidenz und Wochenprojektionen erneut vergleichen; Gegner-FAAB und Gesamtbewertung müssen eine Freigabe separat tragen.</div><div class="tiny">${seasonAdvisoryEvidenceHtml(evidence)}</div></article>`);
  }
  return cards.join('');
}
function seasonTradeAdvisoryWork(targets){return(function*(){
  const c=lastDraftContext,cards=[],seen=new Set(),sources=new Map();let inspected=0;
  const format=value=>value.toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1,signDisplay:'exceptZero'});
  const week=Number(seasonEvidenceContext(c?.season).week);
  const horizon=Number.isInteger(week)&&week>=1&&week<=18?`Woche ${week}`:'Aktuelle Woche';
  const render=()=>cards.join('')+(sources.size?`<details class="tiny season-source-details"><summary>Marktwertquellen für diese Vergleiche (${sources.size})</summary>${seasonAdvisoryEvidenceHtml([...sources.values()])}</details>`:'');
  for(const t of targets)for(const offer of t.advisories||[]){
    if(cards.length>=3||inspected>=6)return render();
    const rows=[...offer.gives,...offer.gets],key=offer.gives.map(x=>x.p.id).sort().join(',')+'>'+offer.gets.map(x=>x.p.id).sort().join(',');
    if(seen.has(key)||offer.context!==c||!seasonAdvisoryIdentity(rows,c))continue;seen.add(key);inspected++;
    // One complete decision per cached work unit; no evidence cache crosses a yield.
    yield;
    if(offer.context!==lastDraftContext||!seasonAdvisoryIdentity(rows,c))continue;
    const d=seasonTradeDecision(offer.mine,offer.opponent,offer.gives,offer.gets,c.season);
    if(d.actionable||d.status!=='ACCEPTANCE_UNSUPPORTED'||!Number.isFinite(d.ourUtility)||d.ourUtility<=.5)continue;
    const evidence=rows.map(x=>seasonWeeklyMetric(x.p,'trade_value',c.season));
    if(evidence.some(r=>r.status!=='VERIFIED'))continue;
    for(const r of evidence){
      const key=JSON.stringify([r.sourceId,r.sourceUrl,r.freshnessPolicy,r.sourcePublishedAt,r.verifiedAt,r.expiresAt]);
      if(!sources.has(key))sources.set(key,r);
    }
    const reason=!d.credible?'Kein ausreichender Vorteil für das andere Team belegt.':'Das Gesamtpaket passt für das andere Team nicht gut genug.';
    const detail=[!d.credible?'Gegner-Nutzen nicht ausreichend belegt':null,d.acceptance?.score<18?'Gegner-Plausibilität unter der Zulassungsschwelle':null].filter(Boolean).join(' · ');
    cards.push(`<article class="coach advisory-card"><h3>Beobachten · ${esc(offer.gets.map(x=>x.p.name).join(' + '))}</h3><div>Du gibst ${esc(offer.gives.map(x=>x.p.name).join(' + '))} an ${esc(t.manager?.manager_name||'Roster '+t.slot)}.</div><div><b>${horizon}, erwartete Startaufstellung:</b> Dein Team ${format(d.ourGain)} Pkt. · anderes Team ${format(d.opponentGain)} Pkt.</div><div><b>Derzeit kein Trade-Vorschlag.</b> ${reason}</div><details class="tiny"><summary>Bewertungsdetails</summary><div>Basis: Wochenprojektionen und Marktwerte derselben Ausgabe. Keine Prognose für den Rest der Saison oder Annahmewahrscheinlichkeit.</div><div>PITTI-Nutzenindex inkl. Banktiefe: ${format(d.ourUtility)}.</div><div>WATCH · HOLD, nicht ausführbar (ACCEPTANCE_UNSUPPORTED). ${esc(detail)}. Kein Versand.</div></details></article>`);
  }
  return render();
})();}
function renderSeasonActionBoard(draftComplete){
  if(!els.seasonActionStatus||!els.seasonActionList)return;
  if(!draftComplete){els.seasonActionStatus.className='notice';els.seasonActionStatus.textContent='Action Board wird nach Draftabschluss aktiv.';els.seasonActionList.innerHTML='';return;}
  els.seasonActionStatus.className='notice';els.seasonActionStatus.textContent='Live / News · verifizierte Ereignisse und vorbereitete Rollenfolgen · keine automatische Transaktion';
  els.seasonActionList.innerHTML=seasonNewsHtml();
}

async function rerenderPostDraftFromContext(){
  seasonRenderPassCurrent.diagnostic?.record('PASS_START',{stage:'queue'});
  const c=lastDraftContext,revision=seasonRenderRevision,deadline=seasonDecisionDeadline(c,Date.now());
  const current=()=>seasonRenderPassCurrent(c,revision,deadline);
  for(const el of [els.waiverList,els.tradeList,els.seasonActionList])if(el)el.innerHTML='';
  if(!c?.draftComplete||!Array.isArray(c.mine)||!Array.isArray(c.rankedAvailable)||!c.players){seasonClearDecisionSurfaces(undefined,'Berechnung blockiert. Draftabschluss prüfen und „Kader aktualisieren“ wählen.');seasonRenderPassCurrent.diagnostic?.record('ABORT',{stage:'preflight',reason:'CONTEXT_INCOMPLETE',context:c,revision,deadline});return false;}
  const rows=Array.isArray(c.seasonRows)&&c.seasonRows.length?c.seasonRows:c.mine.map(pk=>{const p=pinfo(String(pk.player_id),pk.metadata,c.players),r=rankFor(p.name,p.pos),a=adpFor(p.name);return{pk,p,r,a}});
  seasonRenderPassCurrent.diagnostic?.record('STAGE_START',{stage:'roster',context:c,revision,deadline});
  if(els.rosterList&&c.season?.ok)els.rosterList.innerHTML=seasonLineupHtml(rows,c.season);
  seasonRenderPassCurrent.diagnostic?.record('STAGE_DONE',{stage:'roster'});
  await seasonUiYield();
  if(!current())return false;
  const lineupLane=await runSeasonSurface('Aufstellung',()=>renderRosterBenchAudit(rows,c.players,Number(c.current||150),true),els.rosterBenchStatus,els.rosterBenchList);
  await seasonUiYield();
  if(!current())return false;
  const faLane=await runSeasonSurface('FA-vs-Roster',()=>renderRosterFaAudit(rows,c.rankedAvailable,true,{render:false,cooperative:true}),els.rosterFaStatus,els.rosterFaList);
  await seasonUiYield();
  if(!current())return false;
  await runSeasonSurface('Trades',()=>renderTradeWorkspace(c.picks,c.players,Number(els.slot.value),c.teams,true,{cooperative:true}),els.tradeStatus,els.tradeList);
  if(!current())return false;
  if(faLane.ok){
  await seasonUiYield();
  if(!current())return false;
    await runSeasonSurface('Waiver/FA',()=>renderWaiverWorkspace(true),els.waiverStatus,els.waiverList);
    if(!current())return false;
    await runSeasonSurface('Action Board',()=>renderSeasonActionBoard(true),els.seasonActionStatus,els.seasonActionList);
  }else{
    blockSeasonDependentSurface('Waiver/FA','FA-vs-Roster',els.waiverStatus,els.waiverList);
    blockSeasonDependentSurface('Action Board','FA-vs-Roster',els.seasonActionStatus,els.seasonActionList);
  }
  if(!current())return false;
  seasonCompletedDeadline=deadline;
  if(els.rosterBenchList){
    els.rosterBenchList.briefingLineup=lineupLane?.value?{plan:lineupLane.value,context:c,revision:revision,deadline:deadline}:null;
    const open=typeof $==='function'&&$('seasonBriefingOutput');
    if(open?.hidden===false)renderSeasonBriefing();
  }
  scheduleSeasonDecisionExpiry();
  seasonRenderPassCurrent.diagnostic?.record('PASS_DONE',{stage:'queue',context:c,revision,deadline});
  return true;
}
function seasonRosterPlayerRows(rr,players){
  const reserve=new Set((rr?.reserve||[]).map(String)),taxi=new Set((rr?.taxi||[]).map(String));
  return [...new Set([...(rr?.players||[]),...reserve,...taxi].map(String))].map(pid=>{const p=sleeperPlayerRow(pid,players),r=rankFor(p.name,p.pos),weekly=weeklyLineupEvidence(p),currentRank=weekly?.freshEnough&&Number.isFinite(weekly?.consensus)?Number(weekly.consensus):null;return{p,r,currentRank,seasonStatus:reserve.has(pid)?'RESERVE':taxi.has(pid)?'TAXI':'ACTIVE'};});
}
function waiverOpponentMarket(target,players){
  const season=lastDraftContext?.season;if(!season?.ok||!target)return[];
  const mine=Number(season.roster_id),budget=Number(season.faab_budget||0);
  return (season.league_rosters||season.rosters||[]).filter(rr=>Number(rr.roster_id)!==mine).map(rr=>{
    const rows=seasonRosterPlayerRows(rr,players),active=rows.filter(x=>x.seasonStatus==='ACTIVE'),targetPlayer=target.p||target,targetPos=String(targetPlayer?.pos||'').toUpperCase();
    const positional=active.filter(x=>String(x.p.pos).toUpperCase()===targetPos).sort((a,b)=>(a.currentRank??999)-(b.currentRank??999));
    const targetWeekly=weeklyLineupEvidence(targetPlayer);
    const targetRank=targetWeekly?.freshEnough&&Number.isFinite(targetWeekly?.consensus)?Number(targetWeekly.consensus):null;
    const best=positional[0]?.currentRank,rankUpgrade=Number.isFinite(best)&&Number.isFinite(targetRank)?Math.max(0,best-targetRank):0,before=seasonProjectionLineup(active,season),after=seasonProjectionLineup(active.concat({...target,p:targetPlayer,seasonStatus:'ACTIVE'}),season);
    const lineupGain=before.status==='VERIFIED'&&after.status==='VERIFIED'?Math.max(0,after.score-before.score):null;
    const activeCount=active.length,capacity=season.league.roster_positions.filter(x=>!['IR','TAXI'].includes(String(x).toUpperCase())).length,benchCost=Math.max(0,activeCount-capacity+1);
    const remaining=Number.isFinite(Number(rr.faab_remaining))?Number(rr.faab_remaining):Math.max(0,budget-Number(rr.settings?.waiver_budget_used||rr.waiver_budget_used||0));
    const managerName=rr.manager_name||('Roster '+rr.roster_id),profileName=rr.manager_profile_name||null,profile=profileName?managerProfile(profileName):null,histCount=Number(profile?.historical?.positions?.[targetPos]?.finalCount);
    const historyPrior=Number.isFinite(histCount)?clamp((histCount-Math.max(1,positional.length))*.25,-.25,.75):0;
    const txBids=(season.transactions||[]).filter(t=>(t.roster_ids||[]).map(Number).includes(Number(rr.roster_id))&&String(t.type||'').toLowerCase()==='waiver'&&String(t.status||'').toLowerCase()==='complete').map(t=>Number(t.settings?.waiver_bid)).filter(Number.isFinite);
    const txPrior=txBids.length?clamp((Math.max(...txBids)/Math.max(1,budget))*2,0,1):0;
    const compatible=tradeStarterSlots(season).filter(slot=>seasonSlotEligible(slot,targetPos)).length;
    const scarcity=Math.max(0,compatible-positional.length);
    const liveNeed=Number.isFinite(lineupGain)?lineupGain*.65+rankUpgrade/14+(positional.length===0?2.5:0)+scarcity*.45-benchCost*.35:null;
    const evaluationStatus=Number.isFinite(lineupGain)&&Number.isFinite(remaining)?'VERIFIED':'UNAVAILABLE';
    const need=evaluationStatus==='VERIFIED'?clamp(liveNeed+historyPrior+txPrior,0,10):0;
    const claimProbability=evaluationStatus==='VERIFIED'?clamp(Math.round(5+need*5),5,55):null;
    const bidMid=evaluationStatus==='VERIFIED'?clamp(need*.9,0,12):null,bidLow=Number.isFinite(bidMid)?Math.max(0,Math.floor(bidMid-1.5)):null,bidHigh=Number.isFinite(bidMid)?Math.min(15,Math.ceil(bidMid+2)):null;
    const needLabel=evaluationStatus!=='VERIFIED'?'Bedarf unbekannt':need>=6?'hoher Bedarf':need>=3?'mittlerer Bedarf':'geringer Bedarf';
    return{roster_id:Number(rr.roster_id),manager_name:managerName,position:targetPos,position_players:positional.map(x=>x.p.name),need,need_label:needLabel,live_need:liveNeed,lineup_gain:lineupGain,manager_history_prior:historyPrior,current_season_bid_prior:txPrior,faab_remaining:remaining,claim_probability:claimProbability,bid_low_pct:bidLow,bid_high_pct:bidHigh,evaluation_status:evaluationStatus};
  }).sort((a,b)=>b.need-a.need);
}
function seasonStructurallyDroppable(rows,excludedPlayerId=null){
  const active=(rows||[]).filter(x=>x?.seasonStatus==='ACTIVE');
  const counts=active.reduce((out,x)=>(out[x.p?.pos]=(out[x.p?.pos]||0)+1,out),{});
  return active.filter(x=>{
    if(!x?.p||String(x.p.id)===String(excludedPlayerId))return false;
    if(!['RB','WR','TE','QB'].includes(x.p.pos))return false;
    if(x.nonDroppable||x.protected||x.structurallyProtected||x.dropProtected||x.p.nonDroppable||x.p.protected||x.p.structurallyProtected||x.p.dropProtected)return false;
    return !['QB','TE'].includes(x.p.pos)||counts[x.p.pos]>1;
  });
}
function seasonActiveDropOrder(){
  const rows=lastDraftContext?.seasonRows||[];
  return seasonStructurallyDroppable(rows)
    .map(x=>({...x,capitalScore:seasonRosterCapitalScore(x)}))
    .sort((a,b)=>b.capitalScore-a.capitalScore);
}
function renderQbOpportunityBoard(){
  const ctx=lastDraftContext,season=ctx?.season;if(!ctx?.draftComplete||!season?.ok||!Array.isArray(ctx.rankedAvailable))return'';
  const currentWeek=seasonEvidenceContext(season).week,weeklyRankLabel=Number.isInteger(currentWeek)&&currentWeek>=1?'FantasyPros W'+currentWeek:'FantasyPros Weekly';
  const ownQbs=(ctx.seasonRows||[]).filter(x=>x?.seasonStatus==='ACTIVE'&&x.p?.pos==='QB');
  if(!ownQbs.length)return'';
  const ownBest=Math.min(...ownQbs.map(x=>Number(x.r?.rank)).filter(Number.isFinite),999);
  const qbs=ctx.rankedAvailable.map(p=>({p,r:rankFor(p.name,p.pos)})).filter(x=>x.p?.pos==='QB'&&x.r&&Number.isFinite(x.r.rank))
    .filter(x=>x.r.rank<=Math.max(18,ownBest+8)).sort((a,b)=>a.r.rank-b.r.rank).slice(0,8);
  for(const x of qbs){const weekly=seasonWeeklyMetric(x.p,'weekly_rank',season);x.weeklyRank=weekly.status==='VERIFIED'?weekly.value:null;}
  if(!qbs.length)return'';
  const rosterHasDst=(ctx.seasonRows||[]).some(x=>['DEF','DST'].includes(String(x.p?.pos||'').toUpperCase())&&x.seasonStatus==='ACTIVE');
  const rows=qbs.map(x=>{
    const eligibility=seasonCurrentWeekEligibility({p:x.p,seasonStatus:'ACTIVE'},season),statusVerified=seasonLiveAuthority(season);
    const statusLabel=eligibility.status==='NOT_STARTABLE'?' · Status '+esc(x.p.injury||eligibility.reason||'nicht verfügbar')+' · derzeit nicht startfähig':!statusVerified||eligibility.status==='AVAILABILITY_UNKNOWN'?' · Status unbekannt / unverifiziert':eligibility.status==='AVAILABILITY_UNCERTAIN'?' · Status '+esc(x.p.injury)+' · Einsatz unsicher; Bewertung bedingt':eligibility.status==='NO_KNOWN_AVAILABILITY_BLOCK'?' · Kein bekannter Verfügbarkeitsblock; Bewertung bedingt':'';
    const alternatives=(ctx.seasonRows||[]).map(drop=>({drop,...seasonAcquisitionDecision(drop,x,ctx.seasonRows,season)})).filter(d=>d.legal&&d.action!=='HOLD'&&Number.isFinite(d.utility)&&d.utility>0).sort((a,b)=>b.utility-a.utility);
    const structural=alternatives[0],drop1=structural?.drop,drop2=structural?.secondDrop;
    const marketSummary=waiverMarketSummary({fa:x,structural},ctx.players),market=marketSummary.opponents,sameBye=ownQbs.some(q=>q.p?.bye&&x.p?.bye&&Number(q.p.bye)===Number(x.p.bye));
    const maxComp=marketSummary.marketHigh,marketClear=marketSummary.sufficient?Math.min(8,Math.max(1,maxComp+1)):null;
    const secondDropProtected=!rosterHasDst&&drop2&&Number(drop2.capitalScore)<2.5;
    const noVerifiedWeeklyEdge=!eligibility.eligible||!structural||!Number.isFinite(x.weeklyRank);
    const opportunityPenalty=(!rosterHasDst?1:0)+(sameBye?1:0)+(secondDropProtected?1:0)+(noVerifiedWeeklyEdge?2:0);
    const bidAvailable=!noVerifiedWeeklyEdge&&marketSummary.sufficient;
    const ourBandHigh=bidAvailable?Math.max(1,marketClear-opportunityPenalty):null,ourBandLow=bidAvailable?Math.max(0,ourBandHigh-2):null;
    const decision=noVerifiedWeeklyEdge?'Wochenvorteil nicht bestätigt':!marketSummary.sufficient?'Marktdaten unvollständig':ourBandHigh>=maxComp?'BID WINDOW · bedingt, Einsatz vor Gebot prüfen':'PASS ABOVE CAP';
    const opponents=market.slice(0,3).map(m=>`${esc(m.manager_name)}: ${m.position_players.length?esc(m.position_players.join('/')):'kein aktiver QB'} · ${m.evaluation_status==='VERIFIED'?`Claim (heuristisch) ~${m.claim_probability}% · ${m.bid_low_pct}–${m.bid_high_pct}% FAAB`:'Bedarf nicht verifizierbar'} · Restbudget ${Number.isFinite(m.faab_remaining)?m.faab_remaining:'–'}`).join('<br>');
    const start=({LOCKED:'Spiel bereits gesperrt',BYE:'Bye Week',GAME_CONTEXT_UNAVAILABLE:'Spielstatus unbekannt'}[eligibility.status])||statusLabel.replace(/^ · /,'')||(eligibility.eligible?'bedingt verfügbar':'nicht bestätigt');
    const place=structural?`möglicher Platz durch Abgabe von ${esc(drop1.p.name)}${drop2?' · 2-Slot-Kosten: spätere D/ST erfordert zusätzlich '+esc(drop2.p.name):''}`:'legaler Platz nicht bestätigt';
    return `<div class="coach-row"><div><b>${esc(x.p.name)}</b><div class="tiny">Beobachtung · QB · Panel ${x.r.rank.toFixed(1)}${Number.isFinite(x.weeklyRank)?' · '+weeklyRankLabel+' #'+x.weeklyRank:''}${sameBye?' · gleiche Bye wie aktueller QB':''}</div><div class="tiny">Start diese Woche: ${start}</div><div class="tiny">Kaderplatz: ${place}</div><div class="tiny">Stärkste Konkurrenz: ${opponents||'keine belastbare Konkurrenz aus Live-Kadern'}</div></div><div><b>Gebot: ${bidAvailable?ourBandLow+'–'+ourBandHigh+'%':'KEIN GEBOT'}</b><div class="tiny">${decision}${bidAvailable?' · Markt-Clear ~'+marketClear+'% · Opportunity-Cost-Abzug '+opportunityPenalty:' · Markt verifiziert '+marketSummary.evaluated+'/9'} · kein Autoclaim</div></div></div>`;
  }).join('');
  return '<div class="coach-section-title">QB-OPTIONEN · LIVE WAIVER-KONKURRENZ</div><div class="notice">Alle neun gegnerischen Sleeper-Kader + verbleibendes FAAB werden beim Season-Sync berücksichtigt. Aktuelle QB-Situation dominiert; bereits beobachtete 2026-Waiver-Gebote und historische QB-Rosterneigung wirken nur als begrenzte Priors. Gebotsbänder sind Schätzungen, keine Gewissheit.</div>'+rows;
}
function tradeStarterSlots(season=lastDraftContext?.season){
  const slots=Array.isArray(season?.league?.roster_positions)?season.league.roster_positions.map(x=>String(x||'').toUpperCase()).filter(x=>!SLEEPER_NON_STARTER_SLOTS.has(x)):[];
  return slots.length?slots:['QB','WR','WR','RB','TE','WRRB_FLEX','FLEX','K','DEF'];
}
function tradeBestLineup(roster,extra=null,season=lastDraftContext?.season,options=null){
  const fixed=options?.fixed||new Map();
  const pool=[...(roster||[]),...(extra?[extra]:[])].filter(x=>x&&x.seasonStatus!=='RESERVE'&&x.seasonStatus!=='TAXI');
  const slots=tradeStarterSlots(season);if(slots.length>16)throw new Error('INVALID_STARTER_GEOMETRY');
  // Exact assignment by slot-mask dynamic programming; no greedy FLEX starvation.
  let states=new Map([[Array.from(fixed.keys()).reduce((mask,index)=>mask|(1<<index),0),{score:0,choices:[]}]]);
  pool.forEach((x,i)=>{if(!x?.r||!Number.isFinite(x.r.rank))return;const next=new Map(states);
    for(const [mask,state] of states)slots.forEach((slot,index)=>{if(mask&(1<<index)||!seasonSlotEligible(slot,x.p.pos))return;
      const key=mask|(1<<index),score=state.score+Math.max(0,180-x.r.rank),old=next.get(key);
      if(!old||score>old.score)next.set(key,{score,choices:state.choices.concat({index,i})});});states=next;});
  const best=[...states.values()].sort((a,b)=>b.score-a.score||b.choices.length-a.choices.length)[0];
  const assignments=slots.map((slot,index)=>({slot,index,player:fixed.get(index)||pool[best.choices.find(c=>c.index===index)?.i]||null}));
  return{slots,assignments,score:best.score,used:new Set(best.choices.map(c=>c.i))};
}
function tradeMarginalLineupValue(roster,target){
  const before=tradeBestLineup(roster),after=tradeBestLineup(roster,target);
  const delta=after.score-before.score;
  const assigned=after.assignments.find(a=>a.player===target);
  return{delta,before,after,slot:assigned?.slot||null,starts:!!assigned};
}
function tradeRosterNeed(roster,pos){
  const synthetic={p:{pos},r:{rank:75}};
  const m=tradeMarginalLineupValue(roster,synthetic);
  const compatible=tradeStarterSlots().filter(s=>seasonSlotEligible(s,pos));
  const occupied=m.before.assignments.filter(a=>a.player&&seasonSlotEligible(a.slot,pos)).length;
  return{depth:compatible.length,filled:occupied,edge:m.delta,need:clamp(m.delta/10,0,8)};
}
function renderTradeWorkspace(picks,players,userSlot,teams,draftComplete,opts={}){
  if(draftComplete&&lastDraftContext?.season?.ok&&typeof seasonMarketPlan==='function'){const plan=seasonMarketPlan(lastDraftContext);if(plan){return seasonMarketPreview(lastDraftContext,plan,true);}}
  if(draftComplete&&!opts.advisoryValidated&&(opts.cooperative||!opts.targets||opts.targets.some(t=>t.advisories?.length))){
    const c=lastDraftContext,revision=seasonRenderRevision,deadline=seasonDecisionDeadline(c,Date.now());
    // IDs can repeat within one millisecond. Bind the exact decoded snapshot,
    // including missing/conflicting records, rather than trusting its label alone.
    const weeklyKey=globalThis.PittiWeeklyEvidenceV2?.CACHE_KEY||'pitti.weekly-evidence.v2.current',weekly=JSON.stringify(store.get(weeklyKey,null)),inputs=seasonTradeInputIdentity();
    seasonTradeDiagnostic.state='RUNNING';seasonTradeDiagnostic.active={context:c,revision,deadline};
    const job=seasonTradeDiagnostic.active;
    if(els.tradeStatus)els.tradeStatus.textContent='Trades werden berechnet · noch kein aktuelles Ergebnis.';
    const current=()=>{if(seasonTradeDiagnostic.active!==job||lastDraftContext!==c||seasonRenderRevision!==revision||Date.now()>=deadline||JSON.stringify(store.get(weeklyKey,null))!==weekly||seasonTradeInputIdentity()!==inputs)throw Error('SEASON_RENDER_SUPERSEDED');};
    return (async()=>{
      const targets=opts.targets||await seasonRunWork(seasonTradeTargetWork(picks,players,userSlot,teams),c,revision);
      current();
      const research=await seasonRunWork(seasonTradeResearchWork(),c,revision);
      current();
      const advisoryHtml=await seasonRunWork(seasonTradeAdvisoryWork(targets),c,revision);
      // A newer render may run between promise resolution and this continuation.
      current();
      seasonTradeDiagnostic.binding={context:c,revision,deadline,inputs};
      return renderTradeWorkspace(picks,players,userSlot,teams,draftComplete,{targets,advisoryHtml,research,advisoryValidated:true});
    })();
  }
  // Sleeper roster_id is a league roster identifier, NOT the historical draft slot.
  if(!els.tradeStatus||!els.tradeList){seasonTradeDiagnostic.state='FAILED';seasonTradeDiagnostic.binding=null;return;}
  if(lastDraftContext?.season?.ok&&!seasonLiveAuthority(lastDraftContext.season)){seasonTradeDiagnostic.state='BLOCKED_OWNERSHIP';seasonTradeDiagnostic.binding=null;els.tradeStatus.textContent='HOLD · Live-Ownership abgelaufen; Kader neu verifizieren';els.tradeList.innerHTML='';return;}
  if(!draftComplete){els.tradeStatus.className='notice';els.tradeStatus.textContent='Trade Target Board wird nach Draftabschluss aktiv.';els.tradeList.innerHTML='';return;}
  const live=lastDraftContext?.season,targets=opts.targets||seasonDrainWorkSync(seasonTradeTargetWork(picks,players,userSlot,teams));
  const research=seasonTradeResearchPresentation(opts.research);
  const completedFunnel={...seasonSummarizeTradeFunnel(targets),researchEligible:research.eligible,researchDisplayed:research.displayed,researchOpponents:research.opponents,revision:seasonRenderRevision,gameSnapshotId:store.get(globalThis.PittiGameContextV1?.CACHE_KEY||'pitti.game-context.v1.current',null)?.snapshotId??null,watchDisplayed:(opts.advisoryHtml?.match(/class="coach advisory-card"/g)||[]).length,...seasonEvidenceContext(live),seasonGeneratedAt:live?.generated_at??null,weeklySnapshotId:store.get(globalThis.PittiWeeklyEvidenceV2?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null)?.snapshotId??null,booneSnapshotId:store.get(BOONE_TRADE_VALUE_CACHE_KEY,null)?.snapshotId??null,capturedAt:Date.now()};

  if(!opts.advisoryValidated)seasonTradeDiagnostic.binding={context:lastDraftContext,revision:seasonRenderRevision,deadline:seasonDecisionDeadline(lastDraftContext,Date.now()),inputs:seasonTradeInputIdentity()};
  els.tradeStatus.className='notice warn';
  const tradeSnapshot=store.get(BOONE_TRADE_VALUE_CACHE_KEY,null),tradeContext=seasonEvidenceContext(live),tradeValid=validateBooneTradeValueSnapshot(tradeSnapshot,tradeContext,Date.now()).ok,tradeCoverage=tradeValid?`${tradeSnapshot.coverage.mappedRows}/${tradeSnapshot.coverage.sourceRows} gemappt`:'nicht aktuell verfügbar';
  els.tradeStatus.textContent=`Trade Offer Board v9 · LIVE Sleeper-Rosters · Justin Boone via Yahoo (${tradeCoverage}${tradeValid?'; Ausgabe '+tradeSnapshot.sourceEdition+'; Quelle '+new Date(Math.max(...tradeSnapshot.records.map(r=>r.publishedAt))).toISOString()+'; geprüft '+new Date(tradeSnapshot.lastSuccessAt).toISOString()+(store.get('pitti.boone-trade-values.v1.refresh',null)?.status==='FAILED_PREVIOUS_RETAINED'?'; Aktualisierung fehlgeschlagen – letzte verifizierte Ausgabe':Date.now()-tradeSnapshot.lastSuccessAt>86400000?'; erneute Quellenprüfung ausstehend':''):''}). PITTI-Nutzen, Marktpreis und Gegner-Plausibilität separat; keine kalibrierten Annahme-Prozente. Review vor Versand.`;
  const seen=new Set(),all=[];
  for(const t of targets)for(const offer of t.offers||[]){const key=offer.gives.map(x=>x.p.id).sort().join(',')+'>'+offer.gets.map(x=>x.p.id).sort().join(',');if(!seen.has(key)){seen.add(key);all.push({t,offer});}}
  all.sort((a,b)=>b.offer.acceptance.score-a.offer.acceptance.score||b.offer.decision.ourUtility-a.offer.decision.ourUtility);
  const shortlist=[],chosen=new Set();
  for(const [category,match] of [['BEST REVIEW OFFER',d=>!d.exploratory],['BUY-LOW OPPORTUNITY',d=>d.opportunities.some(o=>o.kind==='BUY LOW')],['SELL-HIGH OPPORTUNITY',d=>d.opportunities.some(o=>o.kind==='SELL HIGH')],['EXPLORATORY / AGGRESSIVE OFFER',d=>d.exploratory]]){
    const row=all.find(x=>!chosen.has(x)&&match(x.offer.decision));if(row){chosen.add(row);shortlist.push({...row,category});}
  }
  els.tradeList.innerHTML=shortlist.length?'<div class="coach-section-title">KONKRETE ANGEBOTE · REVIEW VOR SENDEN</div><p>Handelsfrist ungeprüft. Prüfe die Frist vor einem Angebot in den Ligaregeln.</p>'+shortlist.map(({t,offer,category},i)=>{
    const d=offer.decision;
    const managerLabel=t.manager?.manager_name||('Roster '+t.slot),faab=t.manager?.faab_remaining!==null&&t.manager?.faab_remaining!==undefined&&typeof t.manager.faab_remaining!=='boolean'&&String(t.manager.faab_remaining).trim()!==''&&Number.isFinite(Number(t.manager.faab_remaining))?'Restbudget Gegner: '+Number(t.manager.faab_remaining)+' FAAB':'';
    const sign=n=>(n>=0?'+':'')+n.toFixed(1);
    const needs=d.opponentFit.needs.filter(n=>n.after>n.before).map(n=>n.position+' '+n.before+' → '+n.after).join(', ');
    const divergence=d.opportunities.map(o=>o.kind+' '+o.player+': '+o.reason).join(' · ');
    const invalidator='Neue Weekly-/Rollen-Evidence, Boone-Ausgabe, Ownership, Bye oder Kapazität; vor Versand vollständig neu verifizieren.';
    return `<article class="coach trade-offer-card"><div class="coach-head"><div><h3>${i+1}. ${esc(category)} · GET ${esc(offer.gets.map(x=>x.p.name).join(' + '))}</h3><div class="tiny">GIVE ${esc(offer.gives.map(x=>x.p.name).join(' + '))} · an ${esc(managerLabel)}</div><div class="tiny">${esc(faab)}</div></div><div class="score">${esc(d.acceptance.label)}</div></div><div class="tiny"><b>PITTI BENEFIT:</b> Weekly ${sign(d.ourGain)} Pkt · Bench-Replacement ${sign(d.benchGain)} Pkt · Nutzenindex ${d.ourUtility.toFixed(1)} (Bench-Gewicht 0,25; keine ROS-Projektion erfunden)</div><div class="tiny"><b>MARKET PRICE:</b> GIVE ${d.giveValue.toFixed(1)} / GET ${d.getValue.toFixed(1)} Boone · ${esc(d.marketClass)} · Abweichung ${d.fairnessPct.toFixed(1)}%</div><div class="tiny"><b>OPPONENT FIT:</b> Weekly ${sign(d.opponentGain)} Pkt · ${esc(needs||'keine zusätzliche Positionstiefe')}${d.opponentGain<=0?' · PITTI bewertet seine Startaufstellung als gleich oder schwächer; explorativ.':''}</div><div class="tiny"><b>ACCEPTANCE PLAUSIBILITY:</b> ${esc(d.acceptance.label)} · ausdrücklich heuristisch, unkalibriert · Confidence ${esc(d.managerEvidence.confidence)}</div><div class="tiny"><b>WHY THEY MIGHT ACCEPT:</b> ${esc(d.acceptance.reason)} Verifizierte Positionszugänge: ${d.managerEvidence.currentAcquisitions} im partiellen Transaktions-Snapshot W${esc(d.managerEvidence.transactionRound)}; keine vollständige Saisonhistorie. Draft-Evidence ${esc(d.managerEvidence.historicalMapping)}; nur bei exakter Owner-Zuordnung geschrumpft, kein Beweis für Bereitschaft.</div><div class="tiny"><b>WHY WE WANT IT:</b> Verifizierter Lineup-/Bench-Nutzen · ${esc(divergence||'keine verifizierte Buy-low/Sell-high-Divergenz')}</div><div class="tiny"><b>Fallback:</b> Weitere Pakete erst nach erneuter Evidenzprüfung.</div><div class="tiny"><b>INVALIDATOR:</b> ${esc(invalidator)}</div><div class="tiny">Kein Angebot automatisch senden.</div></article>`;
  }).join(''):seasonTradeSummaryHtml(completedFunnel);
  els.tradeList.innerHTML+=(opts.advisoryHtml||'')+research.html;
  // Commit diagnostics only after both DOM writes succeeded.
  lastSeasonTradeFunnel=completedFunnel;seasonTradeDiagnostic.state='COMPLETED';
}

// Season evidence boundary: only explicitly verified, time-bounded observations.
function seasonEvidenceContext(season=lastDraftContext?.season){const plan=typeof seasonUnitEvidence!=='undefined'&&seasonUnitEvidence?.planning;return{season:Number(season?.league?.season),week:plan&&plan.season===season?plan.week:Number(season?.current_nfl_week??season?.transaction_round??season?.league?.settings?.leg),scoring:'HALF_PPR'};}
function seasonTemporalPhase(season,now=Date.now()){
  const rawWeek=season?.transaction_round??season?.league?.settings?.leg;
  const week=Number(rawWeek);
  if(rawWeek!==null&&rawWeek!==undefined&&rawWeek!==''&&Number.isInteger(week)&&week>=1)return'IN_SEASON';
  if(rawWeek!==null&&rawWeek!==undefined&&rawWeek!==''&&Number.isInteger(week)&&week===0)return'PRE_WEEK_1';
  const startsAt=Date.parse(season?.league?.season_start_date||season?.league?.start_date||season?.season_start_date||'');
  if(Number.isFinite(startsAt))return now<startsAt?'PRE_WEEK_1':'IN_SEASON';
  return'AMBIGUOUS';
}
function seasonEvidenceValue(records,playerId,metric,context,now=Date.now()){
  let candidates;
  if(typeof seasonUnitEvidence!=='undefined'&&seasonUnitEvidence?.records===records){if(!seasonUnitEvidence.index){const index=new Map();for(const r of records){if(!r||typeof r!=='object')continue;const k=String(r.playerId)+'|'+r.metric,rows=index.get(k)||[];rows.push(r);index.set(k,rows);}seasonUnitEvidence.index=index;}candidates=seasonUnitEvidence.index.get(String(playerId)+'|'+metric)||[];}
  else candidates=(Array.isArray(records)?records:[]).filter(x=>x&&typeof x==='object'&&String(x.playerId)===String(playerId)&&x.metric===metric);
  const retained=x=>metric==='trade_value'&&x.freshnessPolicy==='LATEST_VERIFIED_REDAFT_EDITION'&&x.sourceId==='yahoo_justin_boone_trade_values'&&x.sourceWeek===x.week&&x.sourceEdition===`boone-yahoo-${context.season}-week-${x.week}`&&Number.isInteger(x.week)&&x.week>=1&&x.week<=context.week&&x.expiresAt===null;
  const matchingWeek=x=>x.week===context.week||retained(x);
  const unexpired=x=>x.expiresAt>now||retained(x);
  const maxSourceAge=metric==='trade_value'?8*86400000:86400000;
  const timing=x=>{const exact=Number.isFinite(x.publishedAt)?Number(x.publishedAt):x.sourceTimePrecision==='TIMESTAMP'?Date.parse(x.sourcePublishedAt||''):NaN,dateOnly=x.sourceTimePrecision==='DATE'&&/^\d{4}-\d{2}-\d{2}$/.test(x.sourcePublishedDate||''),weekly=globalThis.PittiWeeklyEvidenceV2?.weeklyRecordChronology?.(x,context,now)===true;const verified=Number(x.verifiedAt);return{exact,dateOnly,verified,chronology:Number.isFinite(verified)&&verified<=now&&(weekly||(Number.isFinite(exact)&&exact<=verified&&(now-exact<=maxSourceAge||retained(x)&&new Date(exact).getUTCFullYear()===context.season))||(dateOnly&&Number.isFinite(new Date(verified).getTime())&&x.sourcePublishedDate<=new Date(verified).toISOString().slice(0,10)&&now-verified<=86400000))};};
  if(candidates.some(x=>{const t=timing(x);return x.conflict&&x.season===context.season&&matchingWeek(x)&&x.scoring===context.scoring&&t.chronology&&unexpired(x);}))return{status:'CONFLICT',value:null};
  const valid=candidates.filter(x=>{const t=timing(x);return x.status==='VERIFIED'&&x.confidence>=.7&&x.confidence<=1&&x.season===context.season&&matchingWeek(x)&&x.scoring===context.scoring&&typeof x.value==='number'&&Number.isFinite(x.value)&&x.value>=0&&/^https:\/\//.test(x.sourceUrl||'')&&x.sourceId&&t.chronology&&(retained(x)||(Number.isFinite(x.expiresAt)&&unexpired(x)&&x.expiresAt-t.verified<=86400000))&&!x.conflict;});
  if(!valid.length)return{status:candidates.length?'STALE_OR_UNVERIFIED':'UNAVAILABLE',value:null};
  if(new Set(valid.map(x=>x.value)).size>1)return{status:'CONFLICT',value:null};
  return{...valid.sort((a,b)=>b.verifiedAt-a.verifiedAt)[0],status:'VERIFIED'};
}
function seasonEvidenceCache(context=seasonEvidenceContext()){
  if(typeof seasonUnitEvidence!=='undefined'&&seasonUnitEvidence?.records)return seasonUnitEvidence.records;
  const legacy=store.get('v190_seasonEvidence',[]),weekly=store.get(globalThis.PittiWeeklyEvidenceV2?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null),trade=store.get(BOONE_TRADE_VALUE_CACHE_KEY,null);
  const usable=globalThis.PittiWeeklyEvidenceV2?.validateSnapshot?.(weekly,context,Date.now())?.ok===true?weekly.records:[];
  const tradeEvidence=adaptBooneTradeEvidence(trade,context,Date.now());
  const tradeUsable=tradeEvidence.available?Object.values(tradeEvidence.values):[];
  // Only the central Boone boundary can admit market values; preserve other evidence lanes.
  const currentKeys=new Set(usable.filter(x=>x?.status==='VERIFIED'&&Number.isFinite(x.value)&&globalThis.PittiWeeklyEvidenceV2.weeklyRecordChronology(x,context,Date.now())).map(x=>`${x.metric}|${x.playerId}`));
  const records=[...usable.filter(x=>x?.metric!=='trade_value'),...tradeUsable,...(Array.isArray(legacy)?legacy:[]).filter(x=>x?.metric!=='trade_value'&&!currentKeys.has(`${x.metric}|${x.playerId}`))];
  if(typeof seasonUnitEvidence!=='undefined'&&seasonUnitEvidence)seasonUnitEvidence.records=records;return records;
}
function seasonDecisionDeadline(c,now){
  const deadlines=[Number(c?.season?.generated_at)+300001,Number(c?.season?.player_directory?.fetchedAt)+SEASON_PLAYERS_MAX_AGE_MS];
  const weekly=store.get(globalThis.PittiWeeklyEvidenceV2?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null);
  if(Number.isFinite(weekly?.lastSuccessAt))deadlines.push(Number(weekly.lastSuccessAt)+SEASON_RANKING_AUTO_MS+1);
  for(const e of weekly?.records||[])deadlines.push(e.expiresAt);
  const game=store.get(globalThis.PittiGameContextV1?.CACHE_KEY||'pitti.game-context.v1.current',null);if(game){deadlines.push(game.expiresAt,Number(game.verifiedAt)+21600000);for(const g of game.games||[])deadlines.push(g.weather?.expiresAt,g.vegas?.expiresAt,Date.parse(g.kickoffAt));}
  const trade=store.get(BOONE_TRADE_VALUE_CACHE_KEY,null);if(Number.isFinite(trade?.expiresAt))deadlines.push(Number(trade.expiresAt)+1);
  for(const [key,ttl] of [['v190_seasonEvidence',86400000],['v190_gameContext',21600000],['v190_roleGraphs',86400000]]){
    const rows=store.get(key,[]);for(const e of Array.isArray(rows)?rows:[])if(e)deadlines.push(e.expiresAt,Number(e.publishedAt??e.verifiedAt)+ttl+1);
  }
  for(const e of loadResearchEvents())deadlines.push(Number(e.sourcePublishedAt)+86400001,Number(e.eventOccurredAt)+86400001);
  return Math.min(...deadlines.filter(t=>Number.isFinite(t)&&t>now));
}
function scheduleSeasonDecisionExpiry(){
  if(seasonDecisionTimer)clearTimeout(seasonDecisionTimer);seasonDecisionTimer=null;
  const c=lastDraftContext,now=Date.now();
  const next=Math.min(seasonDecisionDeadline(c,now),seasonCompletedDeadline||Infinity);
  if(Number.isFinite(next))seasonDecisionTimer=setTimeout(()=>{if(lastDraftContext===c)queueSeasonRerender(false,'expiry');},Math.min(next-now,2147483647));
}
function seasonBriefingModel(input,now=Date.now()){
  const s=input.season,context=seasonEvidenceContext(s),api=globalThis.PittiWeeklyEvidenceV2;
  const lane=fn=>{try{return fn();}catch{return null;}};
  const records=lane(()=>Array.isArray(input.weekly?.records)?input.weekly.records.filter(r=>api?.weeklyRecordChronology?.(r,context,now)):[])||[];
  const market=lane(()=>adaptBooneTradeEvidence(input.market,context,now)),values=market?.available?Object.values(market.values):[];
  const acquisition=input.acquisition?.season===context.season&&input.acquisition?.week===context.week?input.acquisition:null;
  const roster=Array.isArray(s?.my_roster?.players)?[...new Set(s.my_roster.players.map(String))].slice(0,24):[];
  const rows=roster.map(id=>{
    const raw=input.players?.[id],p=raw?{id,name:raw.full_name||[raw.first_name,raw.last_name].filter(Boolean).join(' '),pos:raw.position,team:raw.team}:null;
    if(!p?.name)return null;
    const metric=(key,rs=records)=>lane(()=>seasonEvidenceValue(rs,id,key,context,now))||{status:'UNAVAILABLE',value:null};
    const panel=input.learning?.panels?.[p.pos],samePanel=panel?.season===context.season&&panel?.week===context.week;
    const requests=acquisition?.expertAcquisition?.byPosition?.[p.pos]?.requests||[];
    const filterFailed=requests.some(r=>r.rejectionReason==='FILTER_NOT_HONORED');
    const coverage=samePanel&&Number.isFinite(panel.coverage)?panel.coverage:0;
    const news=(Array.isArray(input.news)?input.news:[]).filter(e=>String(e.playerId)===id&&e.verified===true&&e.status==='VERIFIED'&&!e.conflict&&e.sourceOriginality==='primary'&&e.sourceTier===0&&e.sourcePublishedAt>0&&e.eventOccurredAt>0&&e.eventOccurredAt<=e.sourcePublishedAt&&e.sourcePublishedAt<=e.verifiedAt&&e.verifiedAt<=now&&now-e.sourcePublishedAt<=86400000&&now-e.eventOccurredAt<=86400000&&String(e.sourceUrl||'').startsWith('https://')).slice(-2);
    return{p,reserve:(s.my_roster.reserve||[]).map(String).includes(id),points:metric('projected_points'),ecr:metric('broad_weekly_ecr_rank'),market:metric('trade_value',values),expertMissing:filterFailed||coverage===0,expertReason:filterFailed?'FILTER_NOT_HONORED':'effectiveCoverage=0',coverage,news};
  }).filter(Boolean);
  return{context,capturedAt:now,rosterCurrent:seasonLiveAuthority(s,now),rows};
}
function seasonBriefingHtml(model){
  const stamp=t=>Number.isFinite(t)&&t>0?new Date(t).toLocaleString('de-DE'):'Zeitpunkt unbekannt';
  const evidence=(label,r)=>r?.status==='VERIFIED'?'<div><b>'+esc(label)+': '+esc(r.value)+'</b><div class="tiny">Quelle '+esc(r.sourceId)+' · '+esc(r.sourceUrl)+' · Quelle: '+esc(r.sourcePublishedDate||r.sourcePublishedAt||stamp(r.publishedAt))+' · geprüft '+esc(stamp(r.verifiedAt))+(r.expiresAt?' · gültig bis '+esc(stamp(r.expiresAt)):' · letzte verifizierte Edition')+'</div></div>':'<div>'+esc(label)+': fehlt / nicht aktuell verifiziert.</div>';
  const plan=model.plan;
  const lineup='<section id="seasonBriefingLineup"><h3>Start/Sit und FLEX</h3>'+(plan?
    '<ul>'+plan.slots.map(x=>'<li>'+esc(x.slot)+' · '+esc(x.name)+'</li>').join('')+'</ul><p>Bank: '+(plan.bench.map(esc).join(', ')||'keine')+'</p>'+plan.holds.map(h=>'<p><b>Knapper HOLD: '+esc(h.starter)+' bleibt vor '+esc(h.alternative)+'</b> · Innerhalb der Entscheidungsschwelle ('+esc(h.margin)+(h.margin===1?' Punkt':' Punkte')+'). Die Evidenz reicht für einen Wechsel nicht aus.'+[ [h.alternative,h.forAlternative],[h.starter,h.forStarter] ].filter(([,reasons])=>reasons?.length).map(([name,reasons])=>' Für '+esc(name)+': '+esc(reasons.join(', '))+'.').join('')+'</p>').join(''):
    '<p>Aufstellungsentscheidung ausstehend.</p>')+'</section>';
  return lineup+'<p>Woche '+esc(model.context.week)+' / '+esc(model.context.season)+' · Half-PPR · Abruf '+esc(stamp(model.capturedAt))+'. Gespeicherter Abrufmoment; zum Aktualisieren erneut öffnen.</p><p>'+ (model.rosterCurrent?'Kader zum Abruf aktuell.':'Kaderstand nicht aktuell bestätigt; Spieler nur aus dem zuletzt gespeicherten Sleeper-Kader.')+' Keine Start-, Add/Drop- oder Trade-Freigabe.</p>'+ (model.rows.length?model.rows.map(r=>{
    const compare=r.reserve?'Reserve/IR: kein gewöhnlicher Drop-Kandidat.':'Einzelnachweise zur Wochenplanung.';
    return '<article class="coach"><h3>'+esc(r.p.name)+' · '+esc(r.p.pos)+' · '+esc(r.p.team||'Team unbekannt')+'</h3><p>'+esc(compare)+'</p>'+evidence('Wochenprojektion',r.points)+evidence('Breite ECR (keine Einzel-Expertenmeinung)',r.ecr)+evidence('Boone-Marktwert (ROS, keine Wochenprojektion)',r.market)+'<p>FantasyPros Einzel-Expertenrankings: '+(r.expertMissing?'fehlen · '+esc(r.expertReason)+' · effectiveCoverage='+esc(r.coverage)+' · keine Ersetzung durch breite ECR.':'separater Panel-Nachweis erforderlich; keine Einzelmeinung aus breiter ECR abgeleitet.')+'</p><p>'+(r.market.status==='VERIFIED'?'Trade-Recherche: Marktwert zum Vergleich vorhanden; Gegenkader und gemeinsame Edition im Trade-Bereich prüfen.':'Trade-Recherche: ohne verifizierten Marktwert keine belastbare Trade-Bewertung.')+' Waiver-Bewertung bleibt im Waiver-Bereich.</p><div>'+ (r.news.length?r.news.map(e=>'<p>Primärquellen-Hinweis: '+esc(e.evidenceType)+' · '+esc(e.sourceId)+' · '+esc(e.sourceUrl)+' · veröffentlicht '+esc(stamp(e.sourcePublishedAt))+' · geprüft '+esc(stamp(e.verifiedAt))+'. Bedeutung für Einsatz/Rolle gesondert prüfen.</p>').join(''):'News: keine aktuelle verifizierte Primärquellen-Evidenz im lokalen Bestand; das bedeutet nicht verletzungsfrei.')+'</div></article>';
  }).join(''):'<p>Noch kein gespeicherter Sleeper-Kader verfügbar. Zuerst Kader aktualisieren.</p>');
}
function refreshOpenSeasonBriefingAfter(operation){
  return Promise.resolve().then(operation).finally(()=>{
    const target=$('seasonBriefingOutput');
    if(target&&!target.hidden)renderSeasonBriefing();
  });
}
function toggleSeasonBriefing(){
  const target=$('seasonBriefingOutput'),button=$('seasonBriefingBtn');if(!target||!button)return;
  if(target.hidden)renderSeasonBriefing();else target.hidden=true;
  button.setAttribute('aria-expanded',String(!target.hidden));
}
function renderSeasonBriefing(){
  const target=$('seasonBriefingOutput');if(!target)return;
  const read=(key,fallback)=>{try{return store.get(key,fallback);}catch{return fallback;}};
  const model=seasonBriefingModel({season:lastDraftContext?.season,players:lastDraftContext?.players,weekly:read(globalThis.PittiWeeklyEvidenceV2?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null),market:read(BOONE_TRADE_VALUE_CACHE_KEY,null),acquisition:read('pitti.season-acquisition.v1',null),learning:read('pitti.season-expert-learning.v1',null),news:read(researchCacheKey(),[])});
  const snapshot=typeof els!=='undefined'&&els.rosterBenchList?.briefingLineup;
  if(model.rosterCurrent&&snapshot&&snapshot.context===lastDraftContext&&snapshot.revision===seasonRenderRevision&&model.capturedAt<Math.min(snapshot.deadline,seasonCompletedDeadline))model.plan=snapshot.plan;
  target.innerHTML=seasonBriefingHtml(model);target.hidden=false;
  $('seasonBriefingBtn')?.setAttribute('aria-expanded','true');
}
function seasonWeeklyMetric(p,metric,season=lastDraftContext?.season){return seasonEvidenceValue(seasonEvidenceCache(),p?.id,metric,seasonEvidenceContext(season));}
function tradeValueEdition(record){return record?.sourceEdition||JSON.stringify([record?.sourceId,record?.sourceUrl,record?.publishedAt]);}
let lastSeasonTradeFunnel=null;
function seasonSummarizeTradeFunnel(targets){
 const evidenceSamples=[];let evidenceCalls=0;
 for(const t of targets){const f=t.funnel||{};evidenceCalls+=f.categories?.EVIDENCE_BLOCKED||0;for(const x of f.evidenceSamples||[]){const previous=evidenceSamples.find(v=>v.key===x.key);if(previous)previous.occurrences+=x.occurrences;else if(evidenceSamples.length<4)evidenceSamples.push({...x,blockers:x.blockers.map(b=>({...b}))});}}
 const representedCalls=evidenceSamples.reduce((n,x)=>n+x.occurrences,0),evidenceBlockerDiagnostics={scope:'CURRENT_RESULT_BOUNDED_SAMPLES; occurrences exclude omitted calls',totalCalls:evidenceCalls,representedCalls,omittedCalls:evidenceCalls-representedCalls,truncated:evidenceCalls>representedCalls,samples:evidenceSamples.map(({key,...x})=>x)};
 const totals={opponents:new Set(targets.map(t=>t.slot)).size,targets:targets.length,evaluations:0,legal:0,scored:0,evidence:0,utility:0,acceptance:0,credible:0,combined:0,admitted:0,withoutCredible:0,rankingOnly:0},packages=new Set(),top=[],perOpponent=new Map(),categories={UNAVAILABLE:0,OWNERSHIP_REJECTED:0,LEGALITY_REJECTED:0,EVIDENCE_BLOCKED:0,LOCKED:0,STRATEGY_HOLD:0,WATCH:0,ADMITTED:0},blockers=[];for(const t of targets){const f=t.funnel||{};for(const [key,n]of Object.entries(f.categories||{}))categories[key]=(categories[key]||0)+n;for(const v of f.blockers||[])if(blockers.length<12&&!blockers.some(x=>JSON.stringify(x)===JSON.stringify({...v,roster:t.slot})))blockers.push({...v,roster:t.slot});const opponent=perOpponent.get(t.slot)||{roster:t.slot,targets:0,positions:[],evaluations:0};opponent.targets++;opponent.evaluations+=f.evaluations||0;if(t.x?.p?.pos&&!opponent.positions.includes(t.x.p.pos))opponent.positions.push(t.x.p.pos);perOpponent.set(t.slot,opponent);for(const k of Object.keys(totals))if(k in f&&typeof f[k]==='number')totals[k]+=f[k];for(const k of f.packages||[])packages.add(k);top.push(...(f.topSuppressed||[]));}return{...totals,categories,blockers,evidenceBlockerDiagnostics,blockersBounded:true,countScope:'PACKAGE_EVALUATIONS_NOT_UNIQUE_TRADES; legal overlaps terminal categories; bounded blocker examples',fullyScored:totals.scored,watchCandidates:categories.WATCH||0,strategyHold:categories.STRATEGY_HOLD||0,ownershipRejected:categories.OWNERSHIP_REJECTED||0,unavailable:categories.UNAVAILABLE||0,evidenceBlocked:categories.EVIDENCE_BLOCKED||0,uniquePackages:packages.size,perOpponent:[...perOpponent.values()],topSuppressed:top.sort((a,b)=>b.utility-a.utility).slice(0,4)};}
function seasonTradeBlocker(reason,row,phase,evidence){
  const text=v=>String(v??'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,80);
  return{reason,phase,evidence,requiredSource:evidence==='trade_value'?'VERIFIED_COMMON_MARKET_EDITION':evidence==='projected_points'?'CURRENT_WEEKLY_PROJECTION':evidence==='game_context'?'CURRENT_VERIFIED_GAME_CONTEXT':null,playerId:row?.p?.id==null?null:text(row.p.id),player:row?.p?.name==null?null:text(row.p.name),team:row?.p?.team==null?null:text(row.p.team)};
}
function seasonTradeDiagnostic(){
  const binding=seasonTradeDiagnostic.binding,active=seasonTradeDiagnostic.active,c=lastDraftContext;
  let state=seasonTradeDiagnostic.state||'PENDING';
  if(state==='RUNNING'&&active&&(active.context!==c||active.revision!==seasonRenderRevision||Date.now()>=active.deadline))state='SUPERSEDED';
  const f=lastSeasonTradeFunnel,context=seasonEvidenceContext(c?.season),now=Date.now();
  const current=f&&f.season===context.season&&f.week===context.week&&f.seasonGeneratedAt===c?.season?.generated_at&&now>=f.capturedAt&&now-f.capturedAt<300000&&binding&&binding.context===c&&binding.revision===seasonRenderRevision&&now<binding.deadline&&binding.inputs===seasonTradeInputIdentity();
  if(state==='COMPLETED'&&current&&lastSeasonTradeFunnel)return{...lastSeasonTradeFunnel,status:'CURRENT',calculationState:'COMPLETED'};
  return{status:state==='COMPLETED'?'SUPERSEDED':state,calculationState:state==='COMPLETED'?'SUPERSEDED':state,revision:seasonRenderRevision,previousResult:lastSeasonTradeFunnel?{status:'SUPERSEDED',revision:lastSeasonTradeFunnel.revision,capturedAt:lastSeasonTradeFunnel.capturedAt}:null};
}
function seasonTradeResearchIdentity(row,c){
 const s=c?.season,id=String(row?.p?.id||''),owner=s?.ownership?.[id],rosters=s?.league_rosters||[],directory=c?.players?.[id];
 return c===lastDraftContext&&seasonLiveAuthority(s)&&directory&&directory.position===row.p.pos&&!!(directory.full_name||directory.first_name)&&['QB','RB','WR','TE'].includes(row.p.pos)&&Number.isInteger(Number(s.my_roster?.roster_id))&&Number(s.my_roster.roster_id)>0&&row.p.name===(directory.full_name||[directory.first_name,directory.last_name].filter(Boolean).join(' '))&&row.p.team===(directory.team||'Team unbekannt')&&Number(row.slot)!==Number(s.my_roster.roster_id)&&Number(owner?.roster_id)===Number(row.slot)&&!owner?.reserve&&!owner?.taxi&&rosters.filter(r=>(r.players||[]).map(String).includes(id)).length===1&&rosters.some(r=>Number(r.roster_id)===Number(row.slot)&&(r.players||[]).map(String).includes(id)&&![...(r.reserve||[]),...(r.taxi||[])].map(String).includes(id));
}
function seasonTradeResearchWork(){return(function*(){
 const c=lastDraftContext,s=c?.season,rows=[],seen=new Set();let eligible=0;
 if(!seasonLiveAuthority(s))return {rows,eligible};
 // Preserve every evidenced opponent candidate; presentation groups by roster/position.
 for(const roster of s.league_rosters)for(const id of roster.players||[]){
  yield;
  const player=c.players?.[String(id)]||{},row={p:{id:String(id),name:player.full_name||[player.first_name,player.last_name].filter(Boolean).join(' '),pos:player.position,team:player.team||'Team unbekannt'},slot:Number(roster.roster_id)};
  if(seen.has(String(id))||!seasonTradeResearchIdentity(row,c))continue;seen.add(String(id));
  const market=seasonWeeklyMetric(row.p,'trade_value',s),points=seasonWeeklyMetric(row.p,'projected_points',s);
  if(points.status!=='VERIFIED')continue;
  eligible++;rows.push({...row,points,marketStatus:market.status});
 }
 return {rows,eligible};
})();}
function seasonTradeResearchOpenState(c){
 const league=String(c?.season?.league_id||''),key=league?encodeURIComponent(league+'|'+c.season.my_roster?.roster_id):null;
 let state=seasonTradeResearchOpenState.current;
 if(!key||state?.key!==key)state=seasonTradeResearchOpenState.current={key,open:new Set()};
 const list=els.tradeList;
 if(list?.addEventListener&&!list.pittiResearchToggleBound){
  list.pittiResearchToggleBound=true;
  list.addEventListener('toggle',event=>{
   const node=event.target,state=seasonTradeResearchOpenState.current;
   if(!state?.key||!node?.isConnected||!list.contains(node)||node.dataset?.researchContext!==state.key||!node.dataset?.researchRoster)return;
   if(node.open)state.open.add(node.dataset.researchRoster);else state.open.delete(node.dataset.researchRoster);
  },true);
 }
 return state;
}
function seasonTradeResearchOwner(slot,s){
 const rosters=(s?.league_rosters||[]).filter(r=>Number(r.roster_id)===Number(slot));
 if(rosters.length!==1)return 'Roster '+slot;
 const owner=String(rosters[0].owner_id||''),users=(s.users||[]).filter(u=>String(u.user_id||'')===owner);
 if(!owner||users.length!==1||(s.league_rosters||[]).filter(r=>String(r.owner_id||'')===owner).length!==1)return 'Roster '+slot;
 const u=users[0],team=typeof u.metadata?.team_name==='string'?u.metadata.team_name.trim().slice(0,120):'',manager=typeof u.display_name==='string'?u.display_name.trim().slice(0,120):typeof u.username==='string'?u.username.trim().slice(0,120):'';
 return [team,manager].filter((v,i,a)=>v&&a.indexOf(v)===i).join(' · ')||('Roster '+slot);
}
function seasonTradeResearchPresentation(research){
 const c=lastDraftContext,now=Date.now(),rows=(research?.rows||[]).filter(r=>seasonTradeResearchIdentity(r,c)&&r.points.expiresAt>now),state=seasonTradeResearchOpenState(c),groups=new Map();
 for(const row of rows){if(!groups.has(row.slot))groups.set(row.slot,[]);groups.get(row.slot).push(row);}
 const html='<div class="notice"><b>Trade-Recherche · Gegnerübersicht</b><br>'+rows.length+' belegte Spieler erreichbar · '+groups.size+' Gegner. Rechercheverfügbarkeit und Paketbewertung sind getrennt. Ein Marktwert allein bestätigt keine bewertbare oder freigegebene Transaktion. Rechercheeinträge sind keine Trade-Empfehlungen.</div>'+
 (rows.length?'':'<div class="tiny">Keine aktuell belegten Recherchekandidaten mit verifizierter Wochenprojektion verfügbar.</div>')+
 [...groups].map(([slot,players])=>'<details class="coach" data-research-context="'+esc(state.key||'')+'" data-research-roster="'+esc(slot)+'"'+(state.open.has(String(slot))?' open':'')+'><summary><b>'+esc(seasonTradeResearchOwner(slot,c.season))+'</b> · Roster-ID '+esc(slot)+' · '+players.length+' Kandidaten</summary>'+['QB','RB','WR','TE'].map(pos=>{
  const position=players.filter(r=>r.p.pos===pos);if(!position.length)return '';
  return '<h4>'+pos+'</h4>'+position.map(r=>'<article class="coach research-card"><h3>'+esc(r.p.name)+' · '+esc(r.p.pos)+' · '+esc(r.p.team)+'</h3><div>Wochenprojektion '+esc(r.points.value)+' Half-PPR'+(r.points.value===0?' · Nullprojektion; Ursache nicht automatisch bestimmt, kein Urteil über langfristigen Wert.':'')+'</div><div class="tiny">Quelle '+esc(r.points.sourceId)+' · gültig bis '+esc(new Date(r.points.expiresAt).toLocaleString('de-DE'))+'</div>'+(r.marketStatus==='VERIFIED'?'':'<p>Für diesen Spieler fehlt ein bestätigter Marktwert. Ein Paketvergleich braucht Marktwerte aus derselben Ausgabe.</p>')+'<details><summary>Quellendetails</summary><div>'+esc(r.points.sourceUrl)+' · Ablauf (UTC) '+esc(new Date(r.points.expiresAt).toISOString())+' · Marktwertstatus bei Recherche: '+esc(r.marketStatus)+'. Keine individuelle Expertenstimme.</div></details></article>').join('');
 }).join('')+'</details>').join('');
 return {html,displayed:rows.length,eligible:research?.eligible||0,opponents:groups.size};
}
function seasonTradeInputIdentity(){
  return JSON.stringify([store.get(globalThis.PittiWeeklyEvidenceV2?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null),store.get(BOONE_TRADE_VALUE_CACHE_KEY,null),store.get(globalThis.PittiGameContextV1?.CACHE_KEY||'pitti.game-context.v1.current',null)]);
}
function seasonTradeSummaryHtml(f){
  const title=!f.evaluations?'KEINE BEWERTBAREN ZIELKANDIDATEN':f.watchDisplayed?'WATCH · UNTERSTÜTZTE BERATUNGSOPTIONEN':f.watchCandidates?'TRADE HOLD · WATCH NICHT AKTUELL BESTÄTIGT':f.evidenceBlocked||f.unavailable||f.ownershipRejected?'TRADE HOLD · VORAUSSETZUNGEN FEHLEN':f.strategyHold?'STRATEGIE-HOLD · KEIN POSITIVER NUTZEN':'TRADE HOLD · LEGALITÄT ODER SPIELSPERRE';
  const reasons=[];
  const has=reason=>f.blockers.some(x=>x.reason===reason);
  if(has('TRADE_VALUE_UNAVAILABLE'))reasons.push('Bestätigte Marktwerte fehlen.');
  if(has('TRADE_VALUE_EDITION_CONFLICT'))reasons.push('Die Marktwerte stammen aus verschiedenen Ausgaben.');
  if(has('PROJECTION_UNAVAILABLE')){
    const retryAt=Number(store.get('pitti.weekly-evidence.v2.retryAfterUntil',0));
    const hint=globalThis.navigator?.onLine===false?'Erst wieder online gehen, dann oben „Jetzt prüfen“ wählen.'
      :retryAt>Date.now()?'Die Quelle begrenzt Anfragen. Erst nach der Wartezeit oben „Jetzt prüfen“ wählen.'
      :'Oben mit „Jetzt prüfen“ nach aktuellen Daten suchen. Ob die Quelle passende Werte liefert, ist offen.';
    reasons.push('Wochenprojektionen fehlen. '+hint);
  }
  if(f.ownershipRejected)reasons.push('Die Kaderzuordnung ist nicht bestätigt.');
  if(has('GAME_CONTEXT_UNAVAILABLE'))reasons.push('Der Spielkontext ist ungeklärt.');
  if(has('LIVE_STATUS_UNAVAILABLE'))reasons.push('Der Spielstatus ist ungeklärt.');
  if(has('DRAFT_PREFERENCE_UNRESOLVED'))reasons.push('Die Draft-Präferenz ist ungeklärt.');
  let summary;
  if(!f.evaluations)summary='Keine belastbare Bewertung. Kein Paket erzeugt. Prüfe Live-Kader und Marktwerte für die Zielauswahl.';
  else if(f.watchDisplayed)summary='Beobachten. Die angezeigten Optionen sind nur zur Prüfung vorgemerkt.';
  else if(f.watchCandidates)summary='Abwarten. Aktuell ist kein Angebot bestätigt.';
  else if(f.evidenceBlocked||f.unavailable||f.ownershipRejected){
    const why=reasons.slice(0,2).join(' ')||'Für einzelne Pakete fehlen bestätigte Voraussetzungen.';
    summary=(f.strategyHold?'Kein ausreichender Vorteil bei den bewerteten Paketen. Weitere Pakete sind offen. ':'Keine belastbare Bewertung. ')+why;
  }else if(f.strategyHold)summary='Halten. Die bewerteten Pakete bieten keinen ausreichenden Vorteil.';
  else summary='Abwarten. Kaderregeln oder Spielsperren verhindern einen Vergleich.';
  return '<div class="notice warn"><b>'+summary+'</b><details><summary>Prüfdetails</summary><div>'+title+' · '+f.evaluations+' Pakete geprüft (Prüfaufrufe, keine eindeutigen Trades); '+f.legal+' strukturell legal mit bestätigter Ownership; '+f.fullyScored+' vollständig bewertet; '+f.strategyHold+' ohne ausreichenden Nutzen; '+f.evidenceBlocked+' evidenzblockiert; '+f.ownershipRejected+' Ownership abgelehnt; '+f.unavailable+' nicht prüfbar. '+f.watchCandidates+' positive WATCH-Kandidaten vor begrenzter Anzeigeprüfung; '+(f.watchDisplayed||0)+' angezeigt. Keine vollständige Marktsuche, keine Aktion aus WATCH freigegeben.</div>'+f.blockers.map(x=>'<div class="tiny">'+esc([x.phase,x.player||x.playerId,x.team,x.reason,x.evidence].filter(Boolean).join(' · '))+'</div>').join('')+(f.blockers.length?'<div class="tiny">Begrenzte Fehlerbeispiele; Voraussetzungen aktualisieren und erneut prüfen.</div>':'')+'</details></div>';
}
function seasonProjectionMissingReason(p,season){const api=globalThis.PittiWeeklyEvidenceV2,weekly=store.get(api?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null),reject=weekly?.rejections?.find(r=>String(r.playerId||'')===String(p.id)||r.name===p.name),reason=reject?.reason;if(reason&&/MATCH|MAPPING|IDENTITY|COLLISION/.test(reason))return'Mapping offen';if(p.injury&&/OUT|PUP|IR|SUSPEND/i.test(p.injury))return p.injury+' / keine aktuelle Projektion';return'keine aktuelle Provider-Projektion';}
function seasonWeeklyStrip(p,season=lastDraftContext?.season){
  const rank=seasonWeeklyMetric(p,'weekly_rank',season),points=seasonWeeklyMetric(p,'projected_points',season);
  const label=(e,suffix)=>e.status==='VERIFIED'?e.value+suffix:'nicht verfügbar';
  const broad=seasonWeeklyMetric(p,'broad_weekly_ecr_rank',season),availableRank=rank.status==='VERIFIED'?rank:broad,context=seasonEvidenceContext(season),api=globalThis.PittiGameContextV1,snapshot=store.get(api?.CACHE_KEY||'pitti.game-context.v1.current',null),game=api?.validateSnapshot?.(snapshot,context)?.ok?api.contextForTeam(snapshot,seasonDstTeam(p.team)):null;
  const projected=points.status==='VERIFIED'?points.value.toFixed(2)+' Half-PPR · '+(points.sourceId==='sleeper_rotowire'?'Sleeper/Rotowire':'FantasyPros'):seasonProjectionMissingReason(p,season);
  const odds=game?.vegas?.status==='VERIFIED'?'Team-Total '+game.impliedTeamTotal.toFixed(2)+' · O/U '+game.vegas.total+' · Spread '+game.spread+' · '+game.vegas.provider+' · '+Math.floor((Date.now()-game.vegas.verifiedAt)/60000)+' Min.':'Team-Total nicht verfügbar';
  const eligibility=seasonCurrentWeekEligibility({p,seasonStatus:'ACTIVE'},season);
  return (eligibility.locked?'LOCKED / Spiel bereits begonnen · Pre-Game-Proj.: ':eligibility.status==='BYE'?'BYE · diese Woche spielfrei · Provider-Proj.: ':eligibility.status==='NOT_STARTABLE'?'Nicht Start/Sit-berechtigt · Provider-Proj.: ':eligibility.eligible?'Proj.: ':'Spiel-/Status-Kontext nicht verfügbar · Provider-Proj.: ')+projected+' · W'+(context.week||'?')+' Pos.-Rang: '+(availableRank.status==='VERIFIED'?'#'+availableRank.value+(rank.status==='VERIFIED'?' PITTI':' Broad ECR'):'nicht verfügbar')+(p.injury?' · Status '+p.injury:'')+' · '+odds+' · Gegner/Wetter: '+seasonGameContext(p,season);
}
function seasonGameContext(p,season=lastDraftContext?.season){
  const context=seasonEvidenceContext(season),now=Date.now(),contextApi=globalThis.PittiGameContextV1,gameSnapshot=store.get(contextApi?.CACHE_KEY||'pitti.game-context.v1.current',null);
  if(contextApi?.validateSnapshot?.(gameSnapshot,context,now)?.ok===true){
    const game=contextApi.contextForTeam(gameSnapshot,p?.team,now);
    if(game?.status==='BYE')return 'BYE · diese Woche spielfrei';
    if(game?.status==='VERIFIED')return[game.opponent||'Gegner unbekannt',game.roof==='DOME'?'DOME':game.weather?.status==='VERIFIED'?((game.weather.summary||'Wetter verfügbar')+' · '+(game.weather.sourceId==='open_meteo'?'Open-Meteo':'ESPN')):'Wetter nicht verfügbar'].join(' · ');
  }
  const rows=store.get('v190_gameContext',[]);
  const current=(Array.isArray(rows)?rows:[]).filter(x=>x&&String(x.playerId)===String(p.id)&&x.season===context.season&&x.week===context.week&&Number.isFinite(x.publishedAt)&&x.publishedAt<=now&&now-x.publishedAt<=21600000&&Number.isFinite(x.expiresAt)&&x.expiresAt>now&&x.expiresAt-x.publishedAt<=21600000);
  const valid=current.filter(x=>x.status==='VERIFIED'&&Number.isFinite(x.verifiedAt)&&x.publishedAt<=x.verifiedAt&&x.verifiedAt<=now&&/^https:\/\//.test(x.sourceUrl||''));
  const conflict=current.some(x=>x.conflict)||new Set(valid.map(x=>JSON.stringify([x.opponent,x.dome,x.weatherSummary]))).size>1;
  const e=conflict?null:valid.sort((a,b)=>b.verifiedAt-a.verifiedAt)[0];
  return e?[e.opponent||'Gegner unbekannt',e.dome===true?'DOME':e.weatherSummary||'Wetter nicht verfügbar'].join(' · '):'nicht verfügbar';
}
function seasonLiveAuthority(season,now=Date.now()){
  return (Number.isFinite(season?.player_directory?.fetchedAt)&&season.player_directory.fetchedAt>0&&season.player_directory.fetchedAt<=now&&now-season.player_directory.fetchedAt<6*60*60*1000)&&season?.ok===true&&season.source==='Sleeper direct'&&Number.isFinite(season.generated_at)&&season.generated_at<=now&&now-season.generated_at<=300000&&Array.isArray(season.league_rosters)&&season.league_rosters.length===10&&season.ownership&&Array.isArray(season.league?.roster_positions);
}
function seasonRosterAuthority(rows,season,rosterId){
  const roster=season?.league_rosters?.find(r=>Number(r.roster_id)===Number(rosterId));
  if(!roster||!Array.isArray(roster.players)||!Array.isArray(rows))return false;
  const inactive=new Set([...(roster.reserve||[]),...(roster.taxi||[])].map(String));
  const expected=roster.players.map(String).filter(id=>!inactive.has(id)),active=rows.filter(x=>x?.seasonStatus==='ACTIVE').map(x=>String(x.p?.id));
  return new Set(active).size===active.length&&new Set(expected).size===expected.length&&expected.length===active.length&&expected.every(id=>active.includes(id)&&Number(season.ownership?.[id]?.roster_id)===Number(rosterId)&&!season.ownership[id].reserve&&!season.ownership[id].taxi);
}
function seasonLegalDrop(drop,fa,rows){
  if(drop?.seasonStatus!=='ACTIVE'||!drop?.p||!fa?.p||String(drop.p.id)===String(fa.p.id))return false;
  const d=drop.p.pos,f=fa.p.pos;
  if(d==='K'||f==='K')return d==='K'&&f==='K';
  if(['DEF','DST'].includes(d)||['DEF','DST'].includes(f))return ['DEF','DST'].includes(d)&&['DEF','DST'].includes(f);
  if(['QB','TE'].includes(d)&&d!==f&&rows.filter(x=>x.seasonStatus==='ACTIVE'&&x.p?.pos===d).length<=1)return false;
  return ['QB','RB','WR','TE'].includes(d)&&['QB','RB','WR','TE'].includes(f);
}
function seasonQbAvailability(p){
  const evidence=p?.availability,status=typeof evidence?.status==='string'?evidence.status.toUpperCase():'',injury=typeof evidence?.injuryStatus==='string'?evidence.injuryStatus.toUpperCase():evidence?.injuryStatus;
  if(/^(OUT|IR|INJURED RESERVE|PUP|SUSPENDED|INACTIVE)$/.test(status)||/^(OUT|IR|PUP|SUSPENDED|INACTIVE)$/.test(injury)||evidence?.active===false)return{eligible:false,status:'NOT_STARTABLE',reason:status==='ACTIVE'?'Inaktiver Verzeichniseintrag':status||injury};
  if(evidence?.activePresent&&typeof evidence.active!=='boolean')return{eligible:false,status:'AVAILABILITY_UNKNOWN',reason:'INVALID_ACTIVE_FIELD'};
  if(status!=='ACTIVE'||!evidence?.injuryPresent)return{eligible:false,status:'AVAILABILITY_UNKNOWN'};
  if(injury===null)return{eligible:true,status:'NO_KNOWN_AVAILABILITY_BLOCK'};
  if(['QUESTIONABLE','DOUBTFUL','PROBABLE'].includes(injury))return{eligible:true,status:'AVAILABILITY_UNCERTAIN'};
  return{eligible:false,status:'AVAILABILITY_UNKNOWN'};
}
function seasonCurrentWeekEligibility(row,season,now=Date.now(),previewSchedule){
  if(['RESERVE','IR','TAXI'].includes(row?.seasonStatus))return{eligible:false,locked:false,status:'RESERVE'};
  const p=row?.p||row,injury=String(p?.injury||p?.injury_status||'').toUpperCase();
  const api=globalThis.PittiGameContextV1,context=seasonEvidenceContext(season),snapshot=previewSchedule??store.get(api?.CACHE_KEY||'pitti.game-context.v1.current',null);
  const game=api?.validateSnapshot?.(snapshot,context,now)?.ok===true?api.contextForTeam(snapshot,seasonDstTeam(p?.team),now):null;
  if(game?.status==='VERIFIED'&&game.locked)return{eligible:false,locked:true,status:'LOCKED',game};
  if(!seasonLiveAuthority(season,now))return{eligible:false,locked:false,status:'LIVE_STATUS_UNAVAILABLE',game};
  if(/^(OUT|PUP|IR|SUSPENDED)$/.test(injury))return{eligible:false,locked:false,status:'NOT_STARTABLE',game};
  const qb=p?.pos==='QB'?seasonQbAvailability(p):null;
  if(qb&&!qb.eligible)return{...qb,locked:false,game};
  if(game?.status==='BYE')return{eligible:false,locked:false,status:'BYE',game};
  if(game?.status!=='VERIFIED')return{eligible:false,locked:false,status:'GAME_CONTEXT_UNAVAILABLE',game};
  if(qb)return{...qb,locked:false,game};
  return{eligible:true,locked:false,status:'ELIGIBLE',game};
}
function seasonProjectionLineup(rows,season){
  const context=seasonEvidenceContext(season),memo=typeof seasonUnitEvidence!=='undefined'&&seasonUnitEvidence?seasonUnitEvidence:null,key=JSON.stringify([context.season,context.week,rows.map(x=>[x.p?.id,x.p?.pos,x.p?.injury,x.seasonStatus])]);
  if(memo?.lineups?.has(key))return memo.lineups.get(key);
  const active=rows.filter(x=>x.seasonStatus==='ACTIVE'&&['QB','RB','WR','TE'].includes(x.p?.pos)),states=new Map(active.map(x=>[String(x.p.id),seasonCurrentWeekEligibility(x,season)]));
  if(active.some(x=>['GAME_CONTEXT_UNAVAILABLE','LIVE_STATUS_UNAVAILABLE'].includes(states.get(String(x.p.id)).status)))return{status:'UNAVAILABLE',score:null,blockers:active.filter(x=>['GAME_CONTEXT_UNAVAILABLE','LIVE_STATUS_UNAVAILABLE'].includes(states.get(String(x.p.id)).status)).slice(0,3).map(x=>seasonTradeBlocker(states.get(String(x.p.id)).status,x,'LINEUP','game_context'))};
  const rosters=season?.league_rosters||[],roster=rosters.map(r=>({r,overlap:(r.players||[]).filter(id=>active.some(x=>String(x.p.id)===String(id))).length})).sort((a,b)=>b.overlap-a.overlap)[0]?.r;
  const geometry=(season?.league?.roster_positions||[]).map((slot,index)=>({slot:String(slot).replace('WRRB_FLEX','W/R').replace('REC_FLEX','W/T').replace('DEF','DST'),playerId:String(roster?.starters?.[index]||'')})).filter(x=>['QB','RB','WR','TE','FLEX','W/R','W/T','SUPER_FLEX'].includes(x.slot));
  const fixed=new Map();geometry.forEach((slot,index)=>{const row=active.find(x=>String(x.p.id)===slot.playerId);if(row&&states.get(slot.playerId).locked)fixed.set(index,row)});
  const pool=active.filter(x=>states.get(String(x.p.id)).eligible),valued=pool.map(x=>({...x,r:{rank:180-(seasonWeeklyMetric(x.p,'projected_points',season).value??0)}}));
  if(pool.some(x=>seasonWeeklyMetric(x.p,'projected_points',season).status!=='VERIFIED'))return{status:'UNAVAILABLE',score:null,blockers:pool.filter(x=>seasonWeeklyMetric(x.p,'projected_points',season).status!=='VERIFIED').slice(0,3).map(x=>seasonTradeBlocker('PROJECTION_UNAVAILABLE',x,'LINEUP','projected_points'))};
  const result={status:'VERIFIED',...tradeBestLineup(valued,null,season,{fixed})};if(memo){if(!memo.lineups)memo.lineups=new Map();memo.lineups.set(key,result);}return result;
}

function seasonAcquisitionDecision(drop,fa,rows,season){
  const result={legal:seasonLegalDrop(drop,fa,rows),action:'HOLD',lineupGain:null,secondDrop:null,sameBye:false,reason:'Aktuelle verifizierte Weekly-/Rollen-Evidence fehlt'};
  const stop=(reason,status,phase,playerId=null,cause=reason)=>{Object.defineProperty(result,'diagnostic',{value:{reason,status,phase,playerId,cause}});return result;};
  if(!result.legal){result.reason='Strukturell ungültiger Drop';return stop('ILLEGAL_DROP','BLOCKED','LEGALITY',drop?.p?.id);}
  if(!seasonLiveAuthority(season)||!seasonRosterAuthority(rows,season,season.my_roster?.roster_id)||!rows.some(x=>x.seasonStatus==='ACTIVE'&&String(x.p.id)===String(drop.p.id))||Object.hasOwn(season.ownership,String(fa.p.id))){result.reason='Live-Ownership nicht bestätigt';return stop('OWNERSHIP_UNCONFIRMED','BLOCKED','OWNERSHIP');}
  const locked=[drop,fa].find(x=>seasonCurrentWeekEligibility(x,season).locked);
  if(locked){result.reason='LOCKED · keine nachträgliche aktuelle Wochen-Utility';return stop('CURRENT_WEEK_LOCKED','LOCKED','PACKAGE',locked.p.id);}
  const active=rows.filter(x=>x.seasonStatus==='ACTIVE'),next=active.filter(x=>String(x.p.id)!==String(drop.p.id)).concat({...fa,seasonStatus:'ACTIVE'});
  const before=seasonProjectionLineup(active,season),after=seasonProjectionLineup(next,season);
  result.sameBye=fa.p.pos==='QB'&&active.some(x=>x.p.pos==='QB'&&x.p.bye&&fa.p.bye&&Number(x.p.bye)===Number(fa.p.bye));
  if(before.status!=='VERIFIED'||after.status!=='VERIFIED'){
    const failed=before.status!=='VERIFIED'?before:after,first=failed.blockers?.[0],cause=first?.reason||'UNKNOWN';
    return stop(cause==='GAME_CONTEXT_UNAVAILABLE'?'CURRENT_GAME_CONTEXT_UNRESOLVED':cause,failed.status||'UNKNOWN',before.status!=='VERIFIED'?'BEFORE_LINEUP':'AFTER_LINEUP',first?.playerId??null,cause);
  }
  if(after.assignments.filter(x=>x.player).length<before.assignments.filter(x=>x.player).length){result.reason='Tausch würde einen belegten Starter-Slot verlieren';return stop('STARTER_SLOT_LOSS','BLOCKED','AFTER_LINEUP');}
  const capacity=season.league.roster_positions.filter(x=>!SLEEPER_NON_STARTER_SLOTS.has(String(x).toUpperCase())||String(x).toUpperCase()==='BN').length;
  if(next.length>capacity){result.reason='Aktive Kaderkapazität überschritten';return stop('CAPACITY_EXCEEDED','BLOCKED','CAPACITY');}
  const missingDst=season.league.roster_positions.some(x=>['DST','DEF'].includes(String(x).toUpperCase()))&&!next.some(x=>['DST','DEF'].includes(x.p.pos));
  let futureCost=0;
  if(missingDst&&next.length>=capacity){
    const filled=after.assignments.filter(x=>x.player).length;
    // Use the exact structural protection boundary shared with the D/ST capacity planner.
    // Reserve/IR, sole active QB/TE, special teams and explicitly protected assets can
    // never be used to manufacture capacity for a preceding waiver acquisition.
    const options=seasonStructurallyDroppable(next,fa.p.id).map(x=>({x,lineup:seasonProjectionLineup(next.filter(y=>y!==x),season)})).filter(x=>x.lineup.status==='VERIFIED'&&x.lineup.assignments.filter(a=>a.player).length>=filled).map(x=>({...x,cost:after.score-x.lineup.score})).sort((a,b)=>a.cost-b.cost);
    result.secondDrop=options[0]?.x||null;
    if(!result.secondDrop){result.reason='Künftiger D/ST-Drop würde einen Starter-Slot verlieren';return stop('FUTURE_CAPACITY_UNAVAILABLE','BLOCKED','FUTURE_LINEUP');}
    futureCost=options[0].cost;
  }
  result.lineupGain=after.score-before.score;
  result.utility=result.lineupGain-futureCost-(result.sameBye?2:0);
  // Permanent roster removal requires non-loss on the same verified market scale.
  // This is an admission constraint, never an additive utility/weekly projection.
  const retained=[drop,...(result.secondDrop?[result.secondDrop]:[])],values=[...retained,fa].map(x=>seasonWeeklyMetric(x.p,'trade_value',season));
  const comparable=values.every(x=>x.status==='VERIFIED'&&Number.isFinite(x.value)&&x.value>=0)&&new Set(values.map(x=>JSON.stringify([x.sourceId,tradeValueEdition(x)]))).size===1;
  const delta=comparable?values.at(-1).value-values.slice(0,-1).reduce((n,x)=>n+x.value,0):null;
  const valueDiagnostic={comparable,delta,values:values.map((v,i)=>({playerId:String([...retained,fa][i].p.id),value:v.status==='VERIFIED'&&Number.isFinite(v.value)?v.value:null,status:v.status,sourceId:typeof v.sourceId==='string'?v.sourceId.slice(0,100):null,edition:typeof tradeValueEdition(v)==='string'?tradeValueEdition(v).slice(0,100):null}))};
  Object.defineProperty(result,'dropValue',{value:{status:!comparable?'UNAVAILABLE':delta<0?'LOSS':'PRESERVED',delta,reason:!comparable?'DROP_VALUE_UNVERIFIED':delta<0?'DROP_VALUE_LOSS':null,diagnostic:valueDiagnostic}});
  if(result.dropValue.status!=='PRESERVED'){
    result.reason='Drop-HOLD · '+result.dropValue.reason+' · Wochen-Lineup-Gewinn ist kein Nachweis langfristigen Werterhalts';
    return stop(result.dropValue.reason,'HOLD','DROP_VALUE',drop.p.id);
  }
  result.action=result.utility>=2?'CLEAR ADD':result.utility>0?'WATCH':'HOLD';
  result.reason='Legaler Lineup-Gewinn '+result.lineupGain.toFixed(1)+' · künftige Kapazitätskosten '+futureCost.toFixed(1)+(result.sameBye?' · gleiche Bye':'');
  Object.defineProperty(result,'diagnostic',{value:{reason:null,status:'EVALUATED',phase:'COMPLETE',playerId:null,cause:null}});
  return result;
}
function seasonTradeDecision(mine,opponent,gives,gets,season){
  const result={actionable:false,status:'UNAVAILABLE',ourGain:null,opponentGain:null,acceptance:null,giveValue:null,getValue:null,fairnessPct:null,valueSource:null,revealedPreferencePenalty:0};
  result.diagnostic={legal:false,category:'UNAVAILABLE',blockers:[]};
  const blocked=(category,reason,rows=[],phase='PACKAGE',evidence=null)=>{result.diagnostic.category=category;result.diagnostic.blockers=rows.length?rows.slice(0,3).map(x=>seasonTradeBlocker(reason,x,phase,evidence)):[seasonTradeBlocker(reason,null,phase,evidence)];return result;};
  if(!seasonLiveAuthority(season))return blocked('UNAVAILABLE','LIVE_AUTHORITY_UNAVAILABLE',[],'LIVE_ROSTERS');
  if(!gives.length||!gets.length||gives.length>2||gets.length>2)return blocked('UNAVAILABLE','PACKAGE_SHAPE');
  if([...gives,...gets].some(x=>x.seasonStatus!=='ACTIVE'))return blocked('OWNERSHIP_REJECTED','INACTIVE_PLAYER',[...gives,...gets].filter(x=>x.seasonStatus!=='ACTIVE'));
  if(new Set([...gives,...gets].map(x=>String(x.p?.id))).size!==gives.length+gets.length)return blocked('OWNERSHIP_REJECTED','DUPLICATE_IDENTITY');
  if(gives.some(x=>!mine.includes(x))||gets.some(x=>!opponent.includes(x)))return blocked('OWNERSHIP_REJECTED','PACKAGE_MEMBERSHIP');
  const ourId=season.my_roster?.roster_id,oppId=season.ownership?.[String(gets[0].p.id)]?.roster_id;
  if(Number(ourId)===Number(oppId)||!seasonRosterAuthority(mine,season,ourId)||!seasonRosterAuthority(opponent,season,oppId))return blocked('OWNERSHIP_REJECTED','ROSTER_OWNERSHIP_MISMATCH',[],'LIVE_ROSTERS');
  const nextMine=mine.filter(x=>!gives.includes(x)).concat(gets),nextOpp=opponent.filter(x=>!gets.includes(x)).concat(gives);
  const capacity=season.league.roster_positions.filter(x=>!['IR','TAXI'].includes(x)).length;
  if([nextMine,nextOpp].some(r=>r.filter(x=>x.seasonStatus==='ACTIVE').length>capacity))return{...blocked('LEGALITY_REJECTED','CAPACITY_BLOCKED'),status:'CAPACITY_BLOCKED'};
  for(const [before,after] of [[mine,nextMine],[opponent,nextOpp]])for(const pos of ['QB','TE'])if(before.some(x=>x.seasonStatus==='ACTIVE'&&x.p.pos===pos)&&!after.some(x=>x.seasonStatus==='ACTIVE'&&x.p.pos===pos))return{...blocked('LEGALITY_REJECTED','STRUCTURAL_BLOCKED'),status:'STRUCTURAL_BLOCKED'};
  const temporalPhase=seasonTemporalPhase(season);
  if(temporalPhase==='AMBIGUOUS')return{...blocked('UNAVAILABLE','TEMPORAL_STATE_UNVERIFIED'),status:'TEMPORAL_STATE_UNVERIFIED'};
  result.diagnostic.legal=true;
  const all=[...gives,...gets],values=all.map(x=>seasonWeeklyMetric(x.p,'trade_value',season));
  if(values.some(v=>v.status!=='VERIFIED'))return blocked('EVIDENCE_BLOCKED','TRADE_VALUE_UNAVAILABLE',all.filter((x,i)=>values[i].status!=='VERIFIED'),'PACKAGE','trade_value');
  if(new Set(values.map(tradeValueEdition)).size!==1)return blocked('EVIDENCE_BLOCKED','TRADE_VALUE_EDITION_CONFLICT',all,'PACKAGE','trade_value');
  const giveValue=values.slice(0,gives.length).reduce((n,x)=>n+x.value,0),getValue=values.slice(gives.length).reduce((n,x)=>n+x.value,0),valueSource=values[0];
  const givePicks=gives.map(x=>Number(x.pk?.pick_no)),getPicks=gets.map(x=>Number(x.pk?.pick_no)),draftPicks=[...givePicks,...getPicks];
  if(temporalPhase==='PRE_WEEK_1'&&draftPicks.some(n=>!Number.isInteger(n)||n<=0||n>=999))return{...blocked('EVIDENCE_BLOCKED','DRAFT_PREFERENCE_UNRESOLVED',all,'PACKAGE','draft_preference'),status:'DRAFT_PREFERENCE_UNRESOLVED',giveValue,getValue,valueSource};
  const opponentReversal=Math.min(...givePicks)-Math.min(...getPicks)>=6&&giveValue<getValue*1.1;
  if(temporalPhase==='PRE_WEEK_1'&&(opponentReversal||Math.max(...draftPicks)-Math.min(...draftPicks)>24))return{...blocked('EVIDENCE_BLOCKED','DRAFT_PREFERENCE_UNRESOLVED',all,'PACKAGE','draft_preference'),status:'DRAFT_PREFERENCE_UNRESOLVED',giveValue,getValue,valueSource};
  if(all.some(x=>seasonCurrentWeekEligibility(x,season).locked))return{...blocked('LOCKED','CURRENT_WEEK_LOCKED',all.filter(x=>seasonCurrentWeekEligibility(x,season).locked),'PACKAGE','game_context'),status:'CURRENT_WEEK_LOCKED',giveValue,getValue,valueSource};
  const [a,b,c,d]=[mine,nextMine,opponent,nextOpp].map(r=>seasonProjectionLineup(r,season));
  if([a,b,c,d].some(x=>x.status!=='VERIFIED')){
    result.diagnostic.category='EVIDENCE_BLOCKED';result.diagnostic.blockers=[a,b,c,d].flatMap((x,i)=>(x.blockers||[]).map(v=>({...v,phase:['OWN_BEFORE','OWN_AFTER','OPPONENT_BEFORE','OPPONENT_AFTER'][i]}))).slice(0,4);return result;
  }
  result.ourGain=b.score-a.score;result.opponentGain=d.score-c.score;result.giveValue=giveValue;result.getValue=getValue;result.valueSource=valueSource;
  result.fairnessPct=Math.max(giveValue,getValue)>0?Math.abs(giveValue-getValue)/Math.max(giveValue,getValue)*100:100;
  const currentWeek=Number(seasonEvidenceContext(season).week),earlySeason=Number.isInteger(currentWeek)&&currentWeek<=2;
  const opponentOwner=season.league_rosters.find(r=>Number(r.roster_id)===Number(oppId))?.owner_id;
  // Draft-slot/name aliases never establish manager identity. Missing or ambiguous owner mapping is neutral.
  const historicalMapped=!!opponentOwner&&season.league_rosters.filter(r=>String(r.owner_id||'')===String(opponentOwner)).length===1&&gets.every(x=>String(x.pk?.picked_by||'')===String(opponentOwner)&&String(x.pk?.player_id||'')===String(x.p.id));
  result.revealedPreferencePenalty=earlySeason&&opponentReversal&&historicalMapped?12:0;
  // Weekly points and bench replacement share one scale; Boone remains a separate market axis.
  // No speculative role/news bonus: unavailable forward evidence contributes nothing.
  const points=x=>seasonCurrentWeekEligibility(x,season).eligible?seasonWeeklyMetric(x.p,'projected_points',season).value:null;
  const bench=(rows,lineup)=>{
    const used=new Set((lineup.assignments||[]).map(x=>String(x.player?.p?.id)));
    return ['QB','RB','WR','TE'].reduce((sum,pos)=>sum+rows.filter(x=>x.seasonStatus==='ACTIVE'&&x.p.pos===pos&&!used.has(String(x.p.id))).map(points).filter(Number.isFinite).sort((a,b)=>b-a).slice(0,2).reduce((n,v)=>n+v,0),0);
  };
  result.benchGain=bench(nextMine,b)-bench(mine,a);
  result.ourUtility=result.ourGain+result.benchGain*.25;
  const counts=(rows,pos)=>rows.filter(x=>x.seasonStatus==='ACTIVE'&&x.p.pos===pos).length;
  const needs=gives.map(x=>({position:x.p.pos,before:counts(opponent,x.p.pos),after:counts(nextOpp,x.p.pos)}));
  result.opponentFit={needs,severe:needs.some(n=>n.before===0&&n.after>0),depthRepair:needs.some(n=>n.before===1&&n.after>=2),lineupDelta:result.opponentGain};
  const strongNeed=result.opponentFit.severe||result.opponentFit.depthRepair;
  // The transactions endpoint and its cache are scoped by league ID and round.
  // January playoff transactions can belong to the preceding NFL season.
  const inSeason=t=>{
    const year=Number(season.league.season),created=new Date(t.created);
    if(t.season!=null&&String(t.season)!==String(season.league.season))return false;
    if(t.league_id!=null&&String(t.league_id)!==String(season.league_id))return false;
    if(t.leg!=null&&Number(t.leg)!==Number(season.transaction_round))return false;
    return created.getUTCFullYear()===year||
      (created.getUTCFullYear()===year+1&&created.getUTCMonth()===0&&
       Boolean(season.league_id)&&String(season.league.league_id)===String(season.league_id)&&
       Number(season.league.settings?.leg)===Number(season.transaction_round)&&
       [17,18].includes(Number(season.transaction_round)));
  };
  const tx=[...new Map((Array.isArray(season.transactions)?season.transactions:[]).slice(0,128).filter(t=>t?.transaction_id).map(t=>[String(t.transaction_id),t])).values()].filter(t=>inSeason(t)&&t.status==='complete'&&Number.isFinite(t.created)&&t.created<=Date.now()&&Date.now()-t.created<=30*86400000&&(t.roster_ids||[]).map(Number).includes(Number(oppId)));
  const acquired=tx.filter(t=>Object.keys(t.adds||{}).some(id=>Number(t.adds[id])===Number(oppId)&&gives.some(x=>x.p.pos===(lastDraftContext?.players?.[id]?.position)))).length;
  result.managerEvidence={currentAcquisitions:acquired,transactionScope:'CURRENT_ROUND_PARTIAL',transactionRound:season.transaction_round,historicalWeight:historicalMapped?.25:0,historicalMapping:historicalMapped?'EXACT_UNIQUE_OWNER_AND_PLAYER':'UNKNOWN_NEUTRAL',confidence:strongNeed?'LIVE_ROSTER_VERIFIED':acquired?'CURRENT_ROUND_PARTIAL_MODERATE':'UNKNOWN'};
  const deviation=(getValue-giveValue)/Math.max(1,giveValue,getValue);
  result.marketClass=result.fairnessPct<=15?'MARKET_CLOSE':result.fairnessPct<=30?'MODEST_PREMIUM_DISCOUNT':result.fairnessPct<=50?'AGGRESSIVE':'IMPLAUSIBLY_LOPSIDED';
  // score is a heuristic ordering index, never a calibrated probability.
  const multi=(gives.length+gets.length-2)*3;
  const score=Math.max(5,Math.min(55,Math.round(22+Math.min(12,Math.max(0,result.opponentGain)*2)+(result.opponentFit.severe?14:result.opponentFit.depthRepair?9:0)+Math.min(4,acquired*2)-Math.abs(deviation)*40-Math.min(10,Math.max(0,-result.opponentGain)*.5)-multi-result.revealedPreferencePenalty*.25)));
  result.acceptance={score,label:score>=42?'HIGH':score>=30?'MEDIUM':score>=18?'LOW':'VERY LOW',heuristic:true,calibrated:false,reason:strongNeed?'Verifizierte aktuelle Positionslücke/Tiefenbedarf; Projektion und Marktpreis bleiben separat.':result.opponentGain>0?'Verifizierter Lineup-Fit; Manager-Willen unbekannt.':'Marktpreisvorteil; Manager-Willen unbekannt.'};
  result.opportunities=[];
  // Comparable percentile divergence in the same verified positional pool, not points=value.
  const known=new Map([...mine,...opponent].map(x=>[String(x.p.id),x.p]));
  const evidence=seasonEvidenceCache(),byId=new Map();for(const r of evidence){if(!r?.playerId)continue;const id=String(r.playerId),rows=byId.get(id)||[];rows.push(r);byId.set(id,rows);}
  const ids=[...new Set(evidence.filter(r=>r?.metric==='projected_points').map(r=>String(r.playerId)))].sort().slice(0,512),divergencePools=new Map();
  const divergence=x=>{
    let candidates=divergencePools.get(x.p.pos);if(!candidates){const context=seasonEvidenceContext(season);candidates=ids.map(id=>known.get(id)||{id,pos:lastDraftContext?.players?.[id]?.position}).filter(p=>p.pos===x.p.pos).map(p=>({id:String(p.id),weekly:seasonEvidenceValue(byId.get(String(p.id))||[],p.id,'projected_points',context),market:seasonEvidenceValue(byId.get(String(p.id))||[],p.id,'trade_value',context)})).filter(v=>v.weekly.status==='VERIFIED'&&v.market.status==='VERIFIED');divergencePools.set(x.p.pos,candidates);}
    if(candidates.length<4)return null;
    const row=candidates.find(r=>r.id===String(x.p.id));if(!row)return null;
    // Evidence ranks must have material separation; floating-point noise is a tie.
    const weeklyMargin=Math.max(.5,Math.abs(row.weekly.value)*.02),marketMargin=Math.max(1,Math.abs(row.market.value)*.02);
    return (candidates.filter(r=>row.weekly.value-r.weekly.value>=weeklyMargin).length-candidates.filter(r=>row.market.value-r.market.value>=marketMargin).length)/(candidates.length-1);
  };
  for(const x of gets){const delta=divergence(x);if(delta!==null&&delta>=.34)result.opportunities.push({kind:'BUY LOW',player:x.p.name,divergence:delta,reason:'Verifizierter Weekly-Perzentilrang über aktuellem Boone-Perzentilrang; kein ROS-Versprechen.'});}
  for(const x of gives){const delta=divergence(x);if(delta!==null&&delta<=-.34)result.opportunities.push({kind:'SELL HIGH',player:x.p.name,divergence:delta,reason:'Aktueller Boone-Perzentilrang über verifiziertem Weekly-Perzentilrang; kein erfundener Rollenwechsel.'});}
  result.exploratory=result.opponentGain<=0||result.marketClass==='AGGRESSIVE'||result.marketClass==='IMPLAUSIBLY_LOPSIDED';
  const credible=strongNeed||result.opponentGain>0||giveValue>getValue*1.1;
  result.credible=credible;
  result.actionable=result.ourUtility>.5&&score>=18&&credible;
  result.status=result.actionable?'REVIEW_ONLY':result.ourUtility<=.5?'NO_PITTI_UTILITY':'ACCEPTANCE_UNSUPPORTED';result.diagnostic.category=result.actionable?'ADMITTED':result.ourUtility<=.5?'STRATEGY_HOLD':'WATCH';return result;
}
function seasonNewsReactions(events,graphs,season,now=Date.now()){
  // A fresh report can refer to last week's game. Never infer a week from its date.
  const target=seasonEvidenceContext(season).week;
  const conflicts=week=>Number.isInteger(target)&&target>=1&&target<=18&&
    /^(?:[1-9]|1[0-8])$/.test(String(week))&&Number(week)!==target;
  const groups=new Map();
  for(const e of Array.isArray(events)?events:[]){
    if(!e?.playerId||!e.eventKey||!Number.isFinite(e.eventOccurredAt))continue;
    const key=[e.playerId,e.eventKey].join('|'),group=groups.get(key)||[];group.push(e);groups.set(key,group);
  }
  return [...groups].map(([key,group])=>{
    const current=group.filter(e=>!conflicts(e.week)&&!conflicts(e.payload?.week)&&e.sourcePublishedAt>0&&e.sourcePublishedAt<=now&&now-e.sourcePublishedAt<=86400000&&e.eventOccurredAt<=e.sourcePublishedAt&&now-e.eventOccurredAt<=86400000&&/^https:\/\//.test(e.sourceUrl||''));
    const confirmed=current.filter(e=>e.verified===true&&e.sourceTier===0&&e.sourceOriginality==='primary'&&e.verifiedAt>=e.sourcePublishedAt&&e.verifiedAt<=now);
    const e=confirmed[0]||current[0]||group[0],roles=(Array.isArray(graphs)?graphs:[]).filter(g=>g&&String(g.playerId)===String(e.playerId)&&Number.isFinite(g.verifiedAt)&&g.verifiedAt<=now&&now-g.verifiedAt<=86400000),validRoles=roles.filter(g=>g.status==='VERIFIED'&&/^https:\/\//.test(g.sourceUrl||''));
    const conflict=current.some(e=>e.conflict)||new Set(confirmed.map(e=>e.status)).size>1||roles.some(g=>g.conflict)||new Set(validRoles.map(g=>JSON.stringify(g.successors))).size>1;
    const graph=validRoles.sort((a,b)=>b.verifiedAt-a.verifiedAt)[0];
    const verified=!!confirmed.length&&['OUT','INACTIVE','IR','PUP','SUSPENDED','RELEASED'].includes(e.status)&&!conflict&&!!graph&&seasonLiveAuthority(season,now);
    const successors=verified?(Array.isArray(graph.successors)?graph.successors:[]).filter(s=>s?.playerId&&s.functionalRole&&/^https:\/\//.test(s.roleEvidenceUrl||'')&&s.confidence>=.7&&s.confidence<=1).map(s=>({...s,availability:Object.hasOwn(season.ownership,String(s.playerId))?'OWNED':'FREE_AGENT'})):[];
    return{key,playerId:e.playerId,status:conflict?'CONFLICT':verified?'VERIFIED_IMPACT':'PROVISIONAL_WATCH',verifiedImpact:verified,sourceUrl:verified?e.sourceUrl:null,sourcePublishedAt:e.sourcePublishedAt||null,successors,actionable:false,firstSeen:Math.min(...group.map(x=>x.observedAt||now)),publishedAt:e.sourcePublishedAt||null,ingestedAt:e.ingestedAt||now,verifiedAt:verified?e.verifiedAt:null,decisionAt:now,invalidator:graph?.invalidator||'Primärquelle, Rollenwechsel oder Ownership neu prüfen'};
  });
}
function seasonNewsHtml(){
  const reactions=seasonNewsReactions(loadResearchEvents(),store.get('v190_roleGraphs',[]),lastDraftContext?.season);
  return reactions.length?reactions.slice(-12).map(e=>{
    const c=lastDraftContext,actions=e.successors.map(s=>{
      const raw=c?.players?.[String(s.playerId)];if(!raw)return 'Spielerzuordnung unbekannt';
      const p=sleeperPlayerRow(s.playerId,c.players);
      if(s.availability==='OWNED')return p.name+' · Roster/Trade-Auswirkung prüfen; kein FA-Add';
      const decisions=(c.seasonRows||[]).map(drop=>({drop,...seasonAcquisitionDecision(drop,{p},c.seasonRows,c.season)})).filter(x=>x.action!=='HOLD').sort((a,b)=>b.utility-a.utility);
      return decisions.length?decisions[0].action+': '+p.name+' / DROP '+decisions[0].drop.p.name+' · '+decisions[0].reason:p.name+' · WATCH; Add/Drop-Evidence nicht ausreichend';
    });
    return '<div class="coach-row"><div><b>'+esc(e.status)+'</b><div class="tiny">Spieler '+esc(e.playerId)+' · '+esc(actions.join(' / ')||'Rollenfolge nicht verifiziert')+'</div><div class="tiny">'+esc(e.invalidator)+'</div></div></div>';
  }).join(''):'<div class="notice">Keine verifizierte aktuelle News-Aktivierung. Research-Seeds sind keine Handlungsempfehlung.</div>';
}

function fpStoreKey(draftId){return `v118_fpBenchmark_${draftId}`}
function allFpBenchmarks(){const out={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith('v118_fpBenchmark_')){const id=k.slice('v118_fpBenchmark_'.length),v=store.get(k,null);if(v)out[id]=v}}return out}
function restoreFpBenchmarks(v){const keys=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith('v118_fpBenchmark_'))keys.push(k)}for(const k of keys)localStorage.removeItem(k);for(const[id,b]of Object.entries(v||{}))if(b?.schema==='draft-companion.external-benchmark.fantasypros.v1')store.set(fpStoreKey(id),b)}
function getFpBenchmark(draftId){return draftId?store.get(fpStoreKey(draftId),null):null}
function fpRosterNames(v){
  const line=v?.pickAnalysis?.[0]?.current_lineup;
  if(Array.isArray(line)&&line.length)return line.map(x=>x?.name).filter(Boolean);
  return (v?.startingLineup?.starters||[]).map(x=>x?.name).filter(Boolean);
}
function validateFpBenchmark(v,ctx){
  if(v?.schema!=='draft-companion.external-benchmark.fantasypros.v1')throw new Error('FantasyPros-Datei hat nicht das erwartete PITTI-Schema.');
  if(v?.source?.provider!=='FantasyPros')throw new Error('FantasyPros-Quelle nicht bestätigt.');
  if(Number(v?.draft?.teams)!==Number(ctx.teams))throw new Error(`FantasyPros-Teamzahl ${v?.draft?.teams??'–'} passt nicht zu Sleeper ${ctx.teams}.`);
  const fpNames=[...new Set(fpRosterNames(v).map(norm).filter(Boolean))], mineNames=new Set((ctx.mine||[]).map(x=>norm(ctx.players?.[x.player_id]?.full_name||`${ctx.players?.[x.player_id]?.first_name||''} ${ctx.players?.[x.player_id]?.last_name||''}`)).filter(Boolean));
  const overlap=fpNames.filter(n=>mineNames.has(n)).length,needed=Math.min(fpNames.length,Math.max(4,Math.ceil(fpNames.length*.6)));
  if(fpNames.length>=4&&overlap<needed)throw new Error(`FantasyPros-Kader passt nicht sicher zu diesem Draft (${overlap}/${fpNames.length} Treffer).`);
  return{overlap,total:fpNames.length};
}
function fpSummary(v){
  if(!v)return 'Noch kein FantasyPros-Benchmark für diesen Draft importiert.';
  const o=v.result?.overall||{},p=v.result?.projectedStanding||{},st=v.result?.starters||{},bn=v.result?.bench||{};
  return `Importiert: ${o.grade||'–'} / ${o.scoreRounded??'–'} · Projected #${p.rank??'–'} (${p.score??'–'}) · Starter #${st.rank??'–'} · Bench #${bn.rank??'–'}.`;
}
function renderFpHandoff(draftId,complete){
  if(!els.fpHandoff)return;els.fpHandoff.hidden=!complete;if(!complete)return;
  const v=getFpBenchmark(draftId);els.fpStatus.className=`notice ${v?'ok':'warn'}`;els.fpStatus.textContent=fpSummary(v);
}
let lastPostDraftPairs=[];
let analysisBusy=false,lastEmergencyQueueText='',lastSnapshotFingerprint=store.text('v116_lastSnapshotFingerprint',''),lastAnalysisFingerprint=store.text('v124_lastAnalysisFingerprint',''),lastSnapshotPickCount=Number(store.text('v116_lastSnapshotPickCount','-1'));
function snapshotFingerprint(id,picks,slot){
  const tail=picks.slice(-8).map(p=>`${p.pick_no}:${p.player_id}:${p.draft_slot}`).join('|');
  return `${id}|${slot}|${picks.length}|${tail}`;
}
function setAnalysisBusy(busy){
  analysisBusy=busy;
  els.refreshBtn.disabled=busy;
  els.copyBtn.disabled=busy || !els.snapshot.value;
  els.shareBtn.disabled=busy || !els.snapshot.value;
  if(els.queueBtn)els.queueBtn.disabled=busy || !lastEmergencyQueueText;
  els.refreshBtn.textContent=busy?'Analysiere …':'Analysieren & Snapshot kopieren';
}
function speedTier(current,next){
  if(next==null)return {key:'complete',label:'Draft abgeschlossen',budget:0};
  const picks=Math.max(0,next-current);
  if(picks<=1)return {key:'emergency',label:'EMERGENCY',budget:8};
  if(picks<=4)return {key:'focused',label:'FOCUSED',budget:20};
  return {key:'full',label:'FULL',budget:45};
}
function researchCacheKey(){return 'v117_researchEvidence';}
const RESEARCH_CACHE_MAX_EVENTS=320;
function sanitizeResearchEvents(v){return Array.isArray(v)?v.filter(e=>e&&typeof e==='object'&&!Array.isArray(e)):[]}
function loadResearchEvents(){
  const unit=typeof seasonUnitEvidence==='undefined'?null:seasonUnitEvidence;
  if(unit&&Object.prototype.hasOwnProperty.call(unit,'researchEvents'))return unit.researchEvents;
  try{
    const events=sanitizeResearchEvents(JSON.parse(localStorage.getItem(researchCacheKey())||'[]'));
    if(unit){
      // Reuse decoded evidence only within the current synchronous read unit.
      // Freeze nested JSON too: one consumer must not alter another's evidence.
      const pending=[events];while(pending.length){const value=pending.pop();if(value&&typeof value==='object'&&!Object.isFrozen(value)){for(const child of Object.values(value))pending.push(child);Object.freeze(value);}}
      unit.researchEvents=events;
    }
    return events;
  }catch{return[]}
}
function compactResearchEvents(events){
  const rows=Array.isArray(events)?events:[],seen=new Set(),out=[];
  for(let i=rows.length-1;i>=0;i--){const e=rows[i],id=evidenceIdentity(e);if(seen.has(id))continue;seen.add(id);out.push(e);if(out.length>=RESEARCH_CACHE_MAX_EVENTS)break}
  return out.reverse();
}
function saveResearchEvents(events){
  if(typeof seasonUnitEvidence!=='undefined'&&seasonUnitEvidence)delete seasonUnitEvidence.researchEvents;
  const key=researchCacheKey(),previous=localStorage.getItem(key),compact=compactResearchEvents(events);
  try{localStorage.setItem(key,JSON.stringify(compact));return{ok:true,count:compact.length,compacted:compact.length<(events?.length||0)}}
  catch(err){
    // Quota recovery is fail-safe: never delete the existing evidence cache. Retry with progressively smaller tails.
    for(const limit of [240,180,120,80]){try{const smaller=compact.slice(-limit);localStorage.setItem(key,JSON.stringify(smaller));return{ok:true,count:smaller.length,compacted:true,quotaRecovered:true}}catch{}}
    // Best effort restore if a browser partially disturbed the key; normally setItem is atomic and previous remains intact.
    if(previous!==null&&localStorage.getItem(key)!==previous){try{localStorage.setItem(key,previous)}catch{}}
    return{ok:false,error:err,count:loadResearchEvents().length};
  }
}
function evidenceIdentity(e){return [e.sourceId||'',e.playerId||e.playerKey||'',e.evidenceType||'',e.sourcePublishedAt||e.observedAt||'',e.thesisPath||'',...(e.eventKey?[e.eventKey,e.status,e.verified,e.verifiedAt,e.conflict,e.week,e.payload?.week]:[])].join('|')}
function appendResearchEvidence(input){
  const now=Date.now(),published=Number(input.sourcePublishedAt||0),eventAt=Number(input.eventOccurredAt||input.payload?.eventOccurredAt||0),corroboratedAt=Number(input.currentStatusCorroboratedAt||input.payload?.currentStatusCorroboratedAt||0),critical=/injury|ir|pup|suspension|inactive/i.test(String(input.evidenceType||''));
  // Critical status is actionable only when chronology is explicit AND temporal relevance is current.
  // A legacy injury page can be freshly crawled/embedded today while describing an old event; crawl/observedAt never proves recency.
  // Reports older than 45d require a separate current-status corroboration no older than 14d. Fail closed if either date is unavailable.
  const chronologyValid=Boolean(published&&eventAt&&eventAt<=published+7*86400000&&published<=now+3600000&&eventAt<=now+3600000);
  const publicationRecent=Boolean(chronologyValid&&now-published<=45*86400000);
  const currentCorroboration=Boolean(corroboratedAt&&corroboratedAt<=now+3600000&&now-corroboratedAt<=14*86400000);
  const freshnessVerified=Boolean(chronologyValid&&(publicationRecent||currentCorroboration));
  const e={id:input.id||`ev_${now}_${Math.random().toString(36).slice(2,8)}`,observedAt:Number(input.observedAt||now),sourcePublishedAt:critical?(published||0):(published||Number(input.observedAt||now)),eventOccurredAt:eventAt||null,currentStatusCorroboratedAt:corroboratedAt||null,ingestedAt:Number(input.ingestedAt||now),playerId:String(input.playerId||''),playerKey:norm(input.playerName||input.playerKey||''),evidenceType:String(input.evidenceType||'unknown'),thesisPath:String(input.thesisPath||''),sourceId:String(input.sourceId||''),sourceOriginality:String(input.sourceOriginality||'unknown'),confidence:clamp(Number(input.confidence??.5),0,1),flags:Array.isArray(input.flags)?input.flags.slice(0,8):[],payload:input.payload||{},freshnessVerified:critical?freshnessVerified:true,critical};
  Object.assign(e,{eventKey:String(input.eventKey||''),status:String(input.status||'UNKNOWN'),sourceUrl:String(input.sourceUrl||''),sourceTier:Number.isInteger(input.sourceTier)?input.sourceTier:null,verified:input.verified===true,verifiedAt:Number(input.verifiedAt||0),conflict:input.conflict===true});
  if(e.eventKey&&input.week!=null)e.week=input.week;
  const events=loadResearchEvents().slice();if(events.some(x=>evidenceIdentity(x)===evidenceIdentity(e)))return {added:false,event:e};events.push(e);const saved=saveResearchEvents(events);if(!saved.ok)return {added:false,event:e,storageFull:true,error:saved.error};updateResearchCacheStatus();return {added:true,event:e,compacted:saved.compacted,quotaRecovered:saved.quotaRecovered};
}
function researchEventsAt(cutoff=Infinity){return loadResearchEvents().filter(e=>Number(e.sourcePublishedAt||e.observedAt||0)<=cutoff&&(!e.payload?.watcherNews||(Number(e.observedAt)<=cutoff&&Number(e.payload.sourceUpdatedAt)<=cutoff)))}
function researchPlayerState(p,cutoff=Infinity){const key=norm(p.name),pid=String(p.id||'');return researchEventsAt(cutoff).filter(e=>(pid&&e.playerId===pid)||e.playerKey===key).sort((a,b)=>a.sourcePublishedAt-b.sourcePublishedAt)}
function actionableResearchEvents(p,cutoff=Infinity){return researchPlayerState(p,cutoff).filter(e=>!e.payload?.requiresEvaluation&&(!e.critical||e.freshnessVerified===true))}
function researchHint(p,cutoff=Infinity){const all=researchPlayerState(p,cutoff),ev=actionableResearchEvents(p,cutoff);if(!all.length)return '';const pending=all.filter(e=>e.payload?.requiresEvaluation).length;if(pending)return `${pending} Nachrichtenhinweis(e) zur Bewertung vorhanden`;const rejected=all.length-ev.length;if(!ev.length)return rejected?`${rejected} kritische Meldung(en) wegen ungeprüfter Ereignis-Aktualität ignoriert`:'';const latest=ev[ev.length-1],age=Math.round((Date.now()-Number(latest.sourcePublishedAt||latest.observedAt))/3600000),flags=[...new Set(ev.flatMap(x=>x.flags||[]))].slice(-4).join(', '),suffix=rejected?` · ${rejected} stale/unverifiziert ignoriert`:'';return flags?`${flags}${age<48?` · Cache ${age}h`:' · Cache veraltet'}${suffix}`:`${ev.length} Evidence-Event(s)${suffix}`}
function updateResearchCacheStatus(){if(!els.researchCacheStatus)return;const e=loadResearchEvents();const players=new Set(e.map(x=>x.playerId||x.playerKey).filter(Boolean));els.researchCacheStatus.textContent=e.length?`${e.length} Evidence-Events · ${players.size} Spieler · append-only`:'Noch keine versionierte Evidence gespeichert.'}
const WATCHER_FEED_URL=WATCHER_BASE_URL+'/news';
const WATCHER_SYNC_META_KEY='v118_watcherFeedMeta';
function watcherPayload(row){try{return JSON.parse(row?.payload_json||'{}')}catch{return{}}}
function watcherEvidenceInput(row){
  const payload=watcherPayload(row),diffs=payload?.diffs||{},observed=Number(row?.first_seen_at||row?.occurred_at||Date.now());
  if(String(row?.fundamental_or_market)==='market')return{id:`watcher_${row.id}`,playerId:String(row.player_id||''),evidenceType:String(row.event_type||'WATCHER_MARKET'),sourceId:String(row.original_source||row.source||'Sleeper Trending'),observedAt:observed,sourcePublishedAt:Number(row.occurred_at||observed),eventOccurredAt:Number(row.occurred_at||observed),thesisPath:String(row.thesis_link||'market_recognition'),sourceOriginality:'primary_platform_measurement',confidence:Number(row.confidence??.5),payload:{...payload,watcherEventId:row.id,watcherFeed:true}};
  const critical=Boolean(diffs.injury_status||diffs.practice_participation||diffs.status);
  return{id:`watcher_${row.id}`,playerId:String(row.player_id||''),evidenceType:critical?'WATCHER_INJURY_STATE_CHANGE':'WATCHER_ROLE_STATE_CHANGE',sourceId:String(row.original_source||row.source||'Sleeper Player Data'),observedAt:observed,sourcePublishedAt:0,eventOccurredAt:critical?0:Number(row.occurred_at||0),currentStatusCorroboratedAt:critical?observed:0,thesisPath:String(row.thesis_link||'player_state'),sourceOriginality:'primary_platform_state',confidence:Number(row.confidence??.5),payload:{...payload,watcherEventId:row.id,watcherFeed:true,chronologyNote:critical?'Sleeper state observation only; not a source publication timestamp':null}};
}
async function syncWatcherFeed(){
  if(!watcherFeedFlight)watcherFeedFlight=performWatcherFeedSync().finally(()=>{
    watcherFeedFlight=null;
    watcherNextAttempt=Date.now()+60000;
    if(watcherReady&&!document.hidden)watcherPollTimer=setTimeout(pollVisibleWatcher,WATCHER_POLL_MS);
  });
  return watcherFeedFlight;
}
let watcherFeedFlight,regularNewsDisplay,watcherNextAttempt=0;
const WATCHER_POLL_MS=5*60*1000;
let watcherPollTimer,watcherReady=false;
function pollVisibleWatcher(){
  clearTimeout(watcherPollTimer);
  if(!watcherReady||document.hidden||watcherFeedFlight)return;
  const last=regularNewsDisplay?.lastChecked;
  const wait=Math.max(watcherNextAttempt,last==null?0:last+WATCHER_POLL_MS)-Date.now();
  if(wait>0){
    watcherPollTimer=setTimeout(pollVisibleWatcher,Math.min(wait,WATCHER_POLL_MS));
    return;
  }
  void syncWatcherFeed();
}
const watcherNewsPresentation=(()=>{
const MAX_BYTES=1024*1024;
const signature=e=>JSON.stringify([e.id,e.playerId,e.sourceId,e.sourceUrl,e.sourcePublishedAt,e.payload?.sourceUpdatedAt,e.payload?.headline]);
const text=v=>typeof v==='string'?v.slice(0,1000):'';
const labels={injury:'Verletzung / Verfügbarkeit prüfen',absence:'Möglichen Ausfall prüfen',return:'Mögliche Rückkehr prüfen',role:'Rolle / Einsatz prüfen',personnel:'Personalwechsel prüfen',offensive_line:'Auswirkung der Offensive Line prüfen'};
function selectSnapshot(data,reader,now){
 const feed=data?.newsEvidence;
 if(feed?.schema!=='pitti.news-evidence.v1'||feed.status!=='PASS'||!Array.isArray(feed.events)||feed.events.length>50)throw Error('FEED_UNAVAILABLE');
 const seen=new Map(),inputs=reader(feed,now),groups=new Map();
 for(const input of inputs){
  if(seen.has(input.id)){if(seen.get(input.id)!==signature(input))throw Error('IDENTITY_CONFLICT');continue;}
  seen.set(input.id,signature(input));
  const event=feed.events.find(e=>'watcher_news_'+e.version===input.id);
  const key=JSON.stringify([event.articleId,event.headline,event.sourceUrl,event.sourcePublishedAt,event.sourceUpdatedAt]);
  let g=groups.get(key);
  if(!g){g={key,title:event.headline,url:event.sourceUrl,publishedAt:event.sourcePublishedAt,updatedAt:event.sourceUpdatedAt,players:[],reasons:[],conditional:false,reassuring:false};groups.set(key,g);}
  const meta=event.displayMetadata;
  const d=meta?.version===event.version&&meta.playerId===event.playerId?meta:null;
  if(!g.players.some(p=>p.id===input.playerId))g.players.push({id:input.playerId,name:text(d?.name)});
  for(const signal of Array.isArray(d?.relevance?.signals)?d.relevance.signals:[]){const label=labels[signal?.type];if(label&&!g.reasons.includes(label))g.reasons.push(label);}
  g.conditional||=d?.relevance?.qualifiers?.conditional===true;
  g.reassuring||=d?.relevance?.qualifiers?.negatedOrReassuring===true;
 }
 return {inputs:[...new Map(inputs.map(i=>[i.id,i])).values()],groups:[...groups.values()].sort((a,b)=>b.publishedAt-a.publishedAt),excluded:feed.events.length-inputs.length,duplicates:inputs.length-seen.size};
}
function createFeedController({reader,append,load,render,clock=Date.now}){
 let lastGood=null,lastChecked=null,error=null;
 function draw(){
  const snapshot=lastGood?selectSnapshot(lastGood,reader,clock()):{groups:[],inputs:[],excluded:0,duplicates:0};
  render({...snapshot,lastChecked,error});
 }
 function accept(data){
  try{
   const snapshot=selectSnapshot(data,reader,clock());
   const prior=new Map(load().map(e=>[e.id,e]));
   for(const input of snapshot.inputs){const old=prior.get(input.id);if(old&&signature(old)!==signature(input))throw Error('IDENTITY_CONFLICT');}
   for(const input of snapshot.inputs){
    if(prior.has(input.id))continue;
    const result=append(input);if(result?.storageFull)throw Error('STORAGE_FAILED');
   }
   const saved=new Map(load().map(e=>[e.id,e]));
   if(snapshot.inputs.some(i=>!saved.has(i.id)||signature(saved.get(i.id))!==signature(i)))throw Error('STORAGE_FAILED');
   lastGood=data;lastChecked=clock();error=null;
  }catch(e){error=['FEED_UNAVAILABLE','IDENTITY_CONFLICT','STORAGE_FAILED','TIMEOUT','BYTE_LIMIT'].includes(e.message)?e.message:'FETCH_FAILED';}
  draw();
 }
 return {accept,get lastChecked(){return error?null:lastChecked;},unavailable(){error='FETCH_FAILED';draw();},draw};
}
async function fetchLocalFeed(fetcher,url){
 const abort=new AbortController();let timer;
 try{return await Promise.race([(async()=>{
  const response=await fetcher(url,{cache:'no-store',redirect:'error',signal:abort.signal});
  if(!response.ok)throw Error('FETCH_FAILED');
  if(Number(response.headers.get('content-length'))>MAX_BYTES)throw Error('BYTE_LIMIT');
  const reader=response.body.getReader(),chunks=[];let total=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BYTES)throw Error('BYTE_LIMIT');chunks.push(value);}}
  finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 })(),new Promise((_,reject)=>{timer=setTimeout(()=>{abort.abort();reject(Error('TIMEOUT'));},4500);})]);}
 finally{clearTimeout(timer);abort.abort();}
}
function newsDirectoryName(id){
 const c=typeof lastDraftContext==='undefined'?null:lastDraftContext;
 if(!c?.season?.ok||!seasonDirectoryFresh({schema:'pitti.players.v1',players:c.players,fetchedAt:c.playersLoadedAt}))return '';
 const row=c.players[id];
 if(!row||(row.player_id!=null&&String(row.player_id)!==String(id)))return '';
 const first=text(row.first_name).trim(),last=text(row.last_name).trim();
 return text(row.full_name).trim()||(first&&last?first+' '+last:'');
}
function installAutomaticNewsDisplay({reader,append,load}){
 const headings=new Map();
 function updateNames(){
  for(const [heading,players] of headings){
   const title=players.map(p=>p.name||newsDirectoryName(p.id)||'Spieler '+p.id).join(' · ');
   if(heading.textContent!==title)heading.textContent=title;
  }
 }
 let expiryTimer;
 const area=document.createElement('section');area.id='local-news-import';
 const status=document.createElement('p'),cards=document.createElement('div');area.append(status,cards);
 document.getElementById('researchCacheStatus').parentElement.after(area);
 const add=(parent,tag,value)=>{const e=document.createElement(tag);e.textContent=value;parent.append(e);return e;};
 const messages={FEED_UNAVAILABLE:'Feed derzeit nicht freigegeben',IDENTITY_CONFLICT:'Widersprüchliche Meldungsidentität',STORAGE_FAILED:'Speichern nicht bestätigt',TIMEOUT:'Lokaler Feed antwortet nicht rechtzeitig',BYTE_LIMIT:'Lokaler Feed zu groß',FETCH_FAILED:'Lokaler Feed nicht lesbar'};
 const controller=createFeedController({reader,append,load,render:s=>{
  clearTimeout(expiryTimer);
  if(s.inputs.length)expiryTimer=setTimeout(()=>controller.draw(),Math.max(1,Math.min(...s.inputs.map(i=>i.sourcePublishedAt+48*3600000-Date.now()+1))));
  headings.clear();
  cards.replaceChildren();
  if(s.error && s.lastChecked===null){
   status.textContent=messages[s.error]+'. Der Feed konnte in dieser Sitzung noch nicht gelesen werden.';
   return;
  }
  status.textContent=(s.error?messages[s.error]+' – letzter erfolgreich gelesener Stand, erneut auf Frische geprüft. ':'Lokaler Feed automatisch gelesen. ')+s.groups.length+' Meldungen · '+s.inputs.length+' Spielerhinweise · '+s.excluded+' ausgeschlossen'+(s.lastChecked?' · Letzte erfolgreiche Prüfung: '+new Date(s.lastChecked).toLocaleString('de-DE'):'');
  if(!s.groups.length)add(cards,'p','Keine zulässigen Meldungen innerhalb von 48 Stunden verfügbar.');
  for(const g of s.groups){
   const card=add(cards,'article','');card.className='notice';card.style.margin='10px 0';
   headings.set(add(card,'h3',''),g.players);
   add(card,'strong',s.error?'Unbestätigt · gespeicherter Stand':'Unbestätigter Bericht · Bewertung offen');
   add(card,'p',g.title);
   const source=add(card,'p','Quelle: '),link=add(source,'a','ESPN ↗');link.href=g.url;link.target='_blank';link.rel='noopener noreferrer';
   source.append(document.createTextNode(' · Veröffentlicht '+new Date(g.publishedAt).toLocaleString('de-DE')));
   add(card,'p',(g.reasons.join(' · ')||'Fantasy-Bedeutung noch offen')+'. Signale gelten für den Artikel, nicht automatisch für jeden genannten Spieler.');
   add(card,'p',(g.conditional?'Bedingte Aussage. ':'')+(g.reassuring?'Verneinende oder beruhigende Aussage beachten. ':'')+'Nicht unabhängig bestätigt. Keine Handlungs- oder Aufstellungsempfehlung.');
   const technical=add(card,'details','');add(technical,'summary','Zuordnung und technische Details');
   add(technical,'p','REPORT_REQUIRES_EVALUATION · '+g.players.map(p=>p.name+': Sleeper '+p.id).join('; ')+'. Namensbasierte Zuordnung; Quellen-ID-Abgleich nicht für alle Spieler belegt.');
   add(technical,'p','Quellenaktualisierung: '+new Date(g.updatedAt).toLocaleString('de-DE')+' · Frischegrenze 48 Stunden.');
  }
  updateNames();
 }});
 return Object.assign(controller,{updateNames});
}

return {installAutomaticNewsDisplay,fetchLocalFeed};
})();
function getRegularNewsDisplay(){
  return regularNewsDisplay ||= watcherNewsPresentation.installAutomaticNewsDisplay({reader:watcherNewsInputs,append:appendResearchEvidence,load:loadResearchEvents});
}
async function performWatcherFeedSync(){
  if(els.watcherSyncStatus){els.watcherSyncStatus.className='notice';els.watcherSyncStatus.textContent='Pitti Watcher: prüfe öffentlichen read-only Feed …'}
  try{
    const v=await watcherNewsPresentation.fetchLocalFeed(fetch,WATCHER_FEED_URL);
    if(!['draft-companion.watcher-feed.v1','draft-companion.watcher-feed.v2'].includes(v?.schema))throw new Error('Feed-Schema nicht verfügbar');
    const beforeNews=new Set(loadResearchEvents().map(event=>event.id));
    getRegularNewsDisplay().accept({newsEvidence:v.newsEvidence});
    const newsAdded=loadResearchEvents().filter(event=>event.evidenceType==='WATCHER_NEWS_REPORT'&&!beforeNews.has(event.id)).length;
    if(newsAdded)queueSeasonRerender(false,'watcher-news');
    const gate=String(v?.gate?.overall||'UNKNOWN'),isV2=v.schema==='draft-companion.watcher-feed.v2';
    const market=String(v?.gate?.market||'UNKNOWN'),playerState=String(v?.gate?.player_state_status||'UNKNOWN');
    const healthyMarket=!isV2||market==='PASS',healthyPlayerState=!isV2||playerState==='PASS';
    if(isV2&&gate==='PASS'&&!healthyMarket&&!healthyPlayerState)throw new Error('Watcher v2 Gate inkonsistent: overall PASS ohne gesunde Sub-Lane');
    if(gate!=='PASS'){
      store.set(WATCHER_SYNC_META_KEY,{at:Date.now(),gate,watcherVersion:v?.watcherVersion||null,added:0});
      if(els.watcherSyncStatus){els.watcherSyncStatus.className=gate==='FAIL'?'notice bad':'notice warn';els.watcherSyncStatus.textContent=`Pitti Watcher: ${gate} · Markt/Spielerstatus pausiert · Nachrichten ${v.newsEvidence?.status||'DISABLED'}: ${newsAdded} neue Prüfhinweise.`}
      return{ok:false,gate,added:0,newsAdded};
    }
    if(v.seasonEvidence?.schema==='pitti.season-evidence.v1'){
      if(healthyPlayerState){
        const context=seasonEvidenceContext(),records=Array.isArray(v.seasonEvidence.records)?v.seasonEvidence.records:[];
        const valid=records.filter(x=>x&&['VERIFIED','CONFLICT'].includes(seasonEvidenceValue([x],x.playerId,x.metric,context).status)).slice(0,4096);
        try{store.set('v190_seasonEvidence',valid);}catch{}
        const roleGraphs=v.seasonEvidence.roleGraphs;if(Array.isArray(roleGraphs))try{store.set('v190_roleGraphs',roleGraphs.slice(0,512));}catch{}
        for(const event of Array.isArray(v.seasonEvidence.events)?v.seasonEvidence.events:[])appendResearchEvidence(event);
      }
      if(healthyMarket){
        const gameContext=v.seasonEvidence.gameContext;if(Array.isArray(gameContext))try{store.set('v190_gameContext',gameContext.slice(0,512));}catch{}
      }
      queueSeasonRerender(false,'watcher');
    }
    let added=0,rejectedCritical=0,storageFull=false,quotaRecovered=false;
    for(const row of Array.isArray(v.events)?v.events:[]){
      const eventLane=String(row?.fundamental_or_market||'fundamental');
      if(isV2&&((eventLane==='market'&&!healthyMarket)||(eventLane!=='market'&&!healthyPlayerState)))continue;
      const input=watcherEvidenceInput(row),out=appendResearchEvidence(input);
      if(out.added)added++;
      if(out.storageFull)storageFull=true;
      if(out.quotaRecovered)quotaRecovered=true;
      if(out.event?.critical&&!out.event?.freshnessVerified)rejectedCritical++;
    }
    try{store.set(WATCHER_SYNC_META_KEY,{at:Date.now(),gate,market:isV2?market:null,playerState:isV2?playerState:null,watcherVersion:v.watcherVersion||null,generatedAt:v.generatedAt||null,added,rejectedCritical,storageFull,quotaRecovered})}catch{};
    if(added>0){updateResearchCacheStatus();queueSeasonRerender(false,'watcher');}
    const health=isV2&&(!healthyMarket||!healthyPlayerState)?`TEILWEISE VERFÜGBAR · Markt ${market} · Player-State ${playerState}`:'PASS';
    if(els.watcherSyncStatus){els.watcherSyncStatus.className=storageFull||health!=='PASS'?'notice warn':'notice ok';els.watcherSyncStatus.textContent=storageFull?`Pitti Watcher: ${health} · lokaler Evidence-Speicher voll; bestehender Cache bleibt erhalten, neue Events werden nicht persistiert.`:`Pitti Watcher: ${health} · ${added} neue Evidence-Events${quotaRecovered?' · Cache automatisch kompaktiert':''} · kritische State-Deltas ohne Quellenchronologie bleiben nicht-actionable (${rejectedCritical}).`}
    if(els.watcherSyncStatus&&v.newsEvidence?.status)els.watcherSyncStatus.textContent+=` · Nachrichten ${v.newsEvidence.status}: ${newsAdded} neue Prüfhinweise`;
    return{ok:true,gate,added,rejectedCritical,storageFull,quotaRecovered,newsAdded};
  }catch(e){
    if(els.watcherSyncStatus){els.watcherSyncStatus.className='notice warn';els.watcherSyncStatus.textContent=`Pitti Watcher nicht automatisch verfügbar (${e?.name==='AbortError'?'Timeout':e.message}). Bestehender Cache bleibt unverändert.`}
    getRegularNewsDisplay().unavailable();
    return{ok:false,gate:'UNAVAILABLE',added:0};
  }
}
function watcherNewsInputs(news,now=Date.now()){
  if(news?.schema!=='pitti.news-evidence.v1'||news.status!=='PASS'||!Array.isArray(news.events)||news.events.length>50)return [];
  const result=[];
  for(const e of news.events){
    if(!e||!/^\d+$/.test(e.playerId)||!/^\d+$/.test(e.articleId)||!/^[a-f0-9]{64}$/.test(e.version)||e.classification!=='REPORT_REQUIRES_EVALUATION')continue;
    if(typeof e.headline!=='string'||!e.headline.trim()||e.headline.length>300)continue;
    const times=[e.sourcePublishedAt,e.sourceUpdatedAt,e.observedAt];
    if(times.some(t=>!Number.isSafeInteger(t)||t<=0||t>now)||e.sourcePublishedAt>e.sourceUpdatedAt||e.sourceUpdatedAt>e.observedAt||now-e.sourcePublishedAt>2*86400000)continue;
    let url;try{url=new URL(e.sourceUrl);}catch{continue;}
    if(url.protocol!=='https:'||url.hostname!=='www.espn.com'||url.username||url.password)continue;
    result.push({id:`watcher_news_${e.version}`,playerId:e.playerId,evidenceType:'WATCHER_NEWS_REPORT',sourceId:`ESPN:${e.articleId}:${e.version}`,sourceUrl:url.href,
      observedAt:e.observedAt,sourcePublishedAt:e.sourcePublishedAt,eventOccurredAt:0,sourceOriginality:'publisher_report',confidence:0,verified:false,status:'REQUIRES_EVALUATION',
      flags:['Nachrichtenhinweis – Bewertung offen'],payload:{watcherNews:true,requiresEvaluation:true,headline:e.headline,sourceUpdatedAt:e.sourceUpdatedAt,articleId:e.articleId}});
  }
  return result;
}
/*
 * rc4.18 — Research Residual Shadow v2.
 *
 * This is deliberately orthogonal to Player Quality, Market Price, Return-v2 and
 * roster utility. It computes a counterfactual SHADOW score only; the live Coach
 * rawScore is untouched. The purpose is to collect prospective decision-time
 * evidence before any residual modifier is promoted to live weighting.
 *
 * Static 2026 priors below are short-lived research hypotheses, not timeless
 * player rankings. They expire before the draft freeze unless refreshed by the
 * versioned Research Cache. Structured cache events can supersede/extend them.
 */
const RESEARCH_RESIDUAL_MODEL_VERSION='shadow-v2.0';
const RESEARCH_PRIOR_EXPIRY=Date.parse('2026-08-24T00:00:00Z');
const RESEARCH_RESIDUAL_PRIORS={
  [norm('Jahmyr Gibbs')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'consistency',dir:0,strength:1,confidence:.95,display:true,causal:'Einziger RB mit mindestens 21 PPR-Punkten/Spiel in beiden letzten Saisons; dazu 500+ Receiving-Yards im Zweijahresfenster',invalidator:'Rollen- oder Effizienzbruch'}]},
  [norm('Bijan Robinson')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'dual_threat_elite',dir:0,strength:1,confidence:.95,display:true,causal:'Elite Dual-Threat-Profil: 2025 Top-3 bei Target Share, YPRR, Missed Tackles und Yards after Contact; zusätzlicher Goal-Line-Pfad 2026',invalidator:'unerwartete Rollenbegrenzung'}]},
  [norm("Ja'Marr Chase")]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_target_qb',dir:0,strength:1,confidence:.95,display:true,causal:'Bewährte WR-Elite mit Joe Burrow: 185 Targets sowie 125-1.412-8 in 2025',invalidator:'Knieproblem verschärft sich'},{kind:'current_knee_context',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Aktuell Knie-Hyperextension; Chase bezeichnete sie als gering und wäre nach eigener Aussage spielbereit',invalidator:'Schwellung oder erneute Einschränkung'}]},
  [norm('Puka Nacua')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_volume',dir:0,strength:1,confidence:.95,display:true,causal:'Extremes Volumen/Floor: 129 Receptions und 1.715 Receiving-Yards in 2025',invalidator:'gesundheitliche Einschränkung oder deutlicher Rollenverlust'},{kind:'current_psoas_context',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Psoas-Soreness: am 24.8. weiter ohne Teamtraining; zusätzlich mögliche NFL-Disziplinarmaßnahme noch ungeklärt. Atwell-Trade laut McVay ausdrücklich nur WR-Tiefe',invalidator:'volle Trainingsrückkehr plus geklärter Disziplinarstatus'}]},
  [norm('Jonathan Taylor')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'workhorse_volume',dir:0,strength:1,confidence:.95,display:true,causal:'Bewährtes Workhorse: 2025 #1 Snap Share, #2 Opportunity Share und #2 Red-Zone-Touches unter RBs',invalidator:'Colts-Offense/Quarterback limitiert Effizienz deutlich'},{kind:'qb_environment',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Ceiling hängt stark an Daniel Jones’ Achilles-Rückkehr; 2025 fiel Taylors Produktion ohne Jones deutlich ab',invalidator:'Jones kehrt effizient und stabil zurück'}]},
  [norm('Jaxon Smith-Njigba')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_target_share',dir:0,strength:1,confidence:.95,display:true,causal:'2025 Elite-Volumen: 119-1.793-10, 32,6% Target Share und 44,6% First-Read Share',invalidator:'deutlich geringere Nutzung nach Coordinator-Wechsel'}]},
  [norm('Amon-Ra St. Brown')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'consistency',dir:0,strength:1,confidence:.97,display:true,causal:'Elite-Konstanz: drei Jahre in Folge mindestens 1.250 Yards und 141 Targets; 172 Targets in 2025',invalidator:'unerwarteter Rollen- oder QB-Einbruch'}]},
  [norm('James Cook')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'workhorse_efficiency',dir:0,strength:1,confidence:.94,display:true,causal:'2025 NFL-Rushing-Leader mit 1.621 Yards, RB6 in Punkten/Spiel und weiter starker Explosivität/Yards after Contact; zusätzlicher Receiving-Ceiling bleibt vorhanden',invalidator:'Effizienz oder Lead-Rolle fällt deutlich zurück'},{kind:'receiving_ceiling_not_bankable',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Passing-Game-Nutzung blieb 2025 bei nur 40 Targets; RB1-overall-Ceiling setzt echte Third-Down-/Receiving-Ausweitung voraus',invalidator:'klar erweiterte Route-/Target-Rolle'}]},
  [norm('CeeDee Lamb')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_alpha_efficiency',dir:0,strength:1,confidence:.94,display:true,causal:'Bereinigt um zwei verkürzte Spiele: 2025 rund 24,8% Target Share, 89,4 Yards/Spiel und 2,51 YPRR; mit Dak weiterhin stabiler WR1-Unterbau',invalidator:'Target-Command oder Effizienz fällt trotz gesunder Rolle weiter'},{kind:'target_competition',dir:0,strength:1,confidence:.88,displayRisk:true,causal:'George Pickens nahm 2025 Zielvolumen und TD-Ceiling weg; Lambs wöchentliche Dominanz war geringer als 2023/24',invalidator:'Lamb gewinnt wieder klar dominante First-Read-/Red-Zone-Rolle'}]},
  [norm('Justin Jefferson')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_target_share',dir:0,strength:1,confidence:.94,display:true,causal:'Trotz schwachem 2025 weiterhin 28,5% Target Share und 35,1% First-Read Share; klarer Alpha mit Rebound-Potenzial bei besserem QB-Spiel',invalidator:'Target-Command oder Trennung bleibt unter früherem Elite-Niveau'},{kind:'qb_efficiency_risk',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'2025 fielen Separation/Route-Win deutlich ab und die QB-Situation bleibt mit Murray/McCarthy nicht risikofrei',invalidator:'QB1 stabilisiert sich und Jeffersons per-route Effizienz normalisiert sich'}]},
  [norm('Brock Bowers')]:{pos:'TE',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_target_ceiling',dir:0,strength:1,confidence:.96,display:true,causal:'Als Rookie 112-1.194-5 auf 153 Targets; trotz 2025-PCL-Verletzung weiterhin starke per-route Effizienz und 2026 kaum echte WR1-Konkurrenz — realer TE1-overall-Pfad',invalidator:'Target-Volumen oder Beweglichkeit bleibt klar unter Rookie-Niveau'},{kind:'knee_recovery_context',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'2025 PCL-Verletzung/Bone Bruise beeinträchtigte fast die ganze Saison; Health ist der zentrale Gegenpfad zum Elite-Ceiling',invalidator:'voll belastbare Rolle ohne erkennbare Einschränkung'}]},

  [norm('David Montgomery')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{display:true,kind:'workhorse_volume',dir:1,strength:.74,confidence:.90,pricing:'PARTLY_PRICED',causal:'Houston behandelt Montgomery 2026 als klaren Lead-/Three-Down-Back; aktueller FantasyPros-Outlook erwartet eine Mixon-ähnliche Workload und sieht ihn als volumengetriebenen RB2 mit RB1-Ausreißerpfad',invalidator:'Woody Marks übernimmt deutlich mehr Early-Down- oder Goal-Line-Arbeit als aktuell erwartet'},{displayRisk:true,kind:'age_role_risk',dir:-1,strength:.46,confidence:.84,pricing:'PARTLY_PRICED',causal:'2025 fiel Montgomery in Detroit spät auf 32,1% Snap Rate und 8,2 Touches/Spiel zurück; mit 29 bleibt Rollen- und Altersrisiko trotz besserer Houston-Chance real',invalidator:'Houston bestätigt früh eine stabile 18+-Touch-/Goal-Line-Rolle'}]},
  [norm("D'Andre Swift")]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'lead_back_receiving_floor',dir:0,strength:1,confidence:.90,display:true,causal:'Chicago-Leadback mit belastbarem Receiving-Floor: 2025 trotz wechselnder Effizienz weiter klare Touch-/Route-Beteiligung; der Fantasy-Pfad kommt über Volumen plus Targets statt über einen sicheren Effizienzsprung',invalidator:'Monangai oder ein anderer Back übernimmt klar Early-Down-/Route-Anteile'},{kind:'efficiency_ceiling',dir:0,strength:1,confidence:.84,displayRisk:true,causal:'Der Ceiling-Pfad bleibt volumenabhängig: Swifts Rushing-Effizienz und Goal-Line-Dominanz waren zuletzt nicht stabil genug für einen sicheren High-End-RB2-Ausreißer',invalidator:'klar verbesserte Effizienz plus dominante Red-Zone-Nutzung'}]},
  [norm('Lamar Jackson')]:{pos:'QB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_dual_threat_qb',dir:0,strength:1,confidence:.97,display:true,causal:'Elite Dual-Threat-Ceiling: Jackson verbindet effizientes Passing mit ligaweit seltenem QB-Rushing und bleibt dadurch ein realer Overall-QB1-Kandidat',invalidator:'Designed-Rushing oder Explosivität fällt deutlich'},{kind:'qb_opportunity_cost',dir:0,strength:1,confidence:.86,displayRisk:true,causal:'In 1-QB ist der Preis der zentrale Gegenpfad: ein früher Jackson-Pick kostet einen RB/WR-Starter, während mehrere spielbare QBs später verfügbar bleiben',invalidator:'Jackson fällt deutlich unter seinen normalen Draftpreis'}]},
  [norm('Kyler Murray')]:{pos:'QB',expiresAt:Date.parse('2026-09-01T12:00:00Z'),components:[{display:true,kind:'expert_qualitative_upside',dir:1,strength:.62,confidence:.90,pricing:'PARTLY_PRICED',causal:'Fitzmaurice 27.08.: bevorzugter Mid/Late-QB; Karrierehistorie als QB1-Punkte/Spiel-Profil, Rushing-Floor und Jefferson/Addison unter Kevin O’Connell stützen Rebound-Ceiling',invalidator:'Rushing/gesundheitliche Rolle oder Passing-Effizienz bleibt klar unter früherem QB1-Niveau'}]},
  [norm('Malik Willis')]:{pos:'QB',expiresAt:Date.parse('2026-09-01T12:00:00Z'),components:[{display:true,kind:'expert_qualitative_upside',dir:1,strength:.72,confidence:.90,pricing:'POSSIBLY_UNPRICED',causal:'Fitzmaurice 27.08.: einer seiner drei Lieblings-QBs; außergewöhnlicher Rushing-Hebel plus verbesserter Passer. Miami behandelt ihn aktuell als Starter; Markt bleibt spät. Week-1-Fantasy-Floor bleibt wegen kleinem Starter-Sample und Passing-Translation unbewiesen',invalidator:'QB1-Status kippt, designed/read-option/red-zone rushing bleibt niedrig, Sack/Turnover- oder Passing-Effizienz verhindert spielbaren Floor'}]},
  [norm('Jared Goff')]:{pos:'QB',expiresAt:Date.parse('2026-09-01T12:00:00Z'),components:[{display:true,kind:'expert_qualitative_floor',dir:1,strength:.48,confidence:.88,pricing:'LIKELY_PRICED',causal:'Fitzmaurice 27.08.: Waffen, mögliche Shootouts, indoor-lastiger Schedule und mehrjährige Passing-Produktion ergeben stabilen Late-QB-Floor',invalidator:'Passvolumen/TD-Effizienz sinkt deutlich oder Offense/Spielumfeld liefert weniger Shootouts als erwartet'}]},

  [norm('Parker Washington')]:{pos:'WR',expiresAt:Date.parse('2026-09-01T12:00:00Z'),components:[{display:true,kind:'ascension',dir:1,strength:.82,confidence:.78,pricing:'PARTLY_PRICED',causal:'WR2 mit WR1-Upside · 2025 Effizienz + Vollzeit-Slot/Target-Pfad',invalidator:'route share falls behind healthy target competition'}]},
  [norm('Jalen Coker')]:{expiresAt:Date.parse('2026-09-02T12:00:00Z'),pos:'WR',components:[{display:true,kind:'ascension',dir:1,strength:.72,confidence:.72,pricing:'PARTLY_PRICED',causal:'strong healthy-sample production + established Carolina WR2 role + Year-3 breakout window',invalidator:'route share falls materially or Bryce Young/pass-volume ceiling persists'}]},
  [norm('Zay Flowers')]:{expiresAt:Date.parse('2026-09-02T12:00:00Z'),pos:'WR',components:[{display:true,kind:'ascension',dir:1,strength:.68,confidence:.78,pricing:'LIKELY_PRICED',causal:'career-high efficiency/target share + vacated targets + explicit expanded-usage plan',invalidator:'red-zone role and pass volume remain capped'}]},
  [norm('DeVonta Smith')]:{expiresAt:Date.parse('2026-09-02T12:00:00Z'),pos:'WR',components:[{display:true,kind:'ascension',dir:1,strength:.78,confidence:.82,pricing:'PARTLY_PRICED',causal:'clear Philadelphia WR1 target path + strong prior efficiency without A.J. Brown',invalidator:'target tree stays diffuse or new scheme suppresses pass volume'}]},
  [norm('Malik Nabers')]:{expiresAt:Date.parse('2026-09-02T12:00:00Z'),pos:'WR',components:[{display:true,kind:'elite_ceiling',dir:1,strength:.86,confidence:.86,pricing:'LIKELY_PRICED',causal:'elite pre-injury target/first-read/YPRR profile + improved QB ceiling',invalidator:'post-ACL explosiveness/target command does not return'},{displayRisk:true,kind:'injury_recurrence',dir:-1,strength:.82,confidence:.88,pricing:'PARTLY_PRICED',causal:'complex ACL/meniscus recovery with second procedure and possible early-season ramp',invalidator:'full team-work return with sustained pre-injury movement/usage'}]},
  [norm('Jeremiyah Love')]:{expiresAt:Date.parse('2026-09-02T12:00:00Z'),pos:'RB',components:[{display:true,kind:'elite_rookie_role',dir:1,strength:.88,confidence:.86,pricing:'LIKELY_PRICED',causal:'No. 3 overall draft capital + starter usage + 11-58 preseason efficiency; Trey Benson waived/injured removes one backfield competitor',invalidator:'role becomes committee-heavy behind Conner/Allgeier or efficiency/receiving role disappoints'},{displayRisk:true,kind:'current_ankle',dir:-1,strength:.58,confidence:.90,pricing:'PARTLY_PRICED',causal:'High-Ankle-Sprain; restliche Preseason verpasst, Week-1-Verfügbarkeit bleibt bis zur vollen Trainingsrückkehr unsicher',invalidator:'full practice return without limitation before Week 1'}]},
  [norm('George Kittle')]:{expiresAt:Date.parse('2026-09-02T12:00:00Z'),pos:'TE',components:[{display:true,kind:'elite_role',dir:1,strength:.74,confidence:.86,pricing:'LIKELY_PRICED',causal:'established elite TE receiving role if physically restored',invalidator:'route/target share materially reduced after return'},{displayRisk:true,kind:'achilles_recovery',dir:-1,strength:.86,confidence:.92,pricing:'PARTLY_PRICED',causal:'January Achilles tear creates early-season availability and post-injury efficiency uncertainty despite encouraging rehab',invalidator:'full-pads return plus sustained pre-injury movement/route usage'}]},
  [norm('Matthew Golden')]:{expiresAt:Date.parse('2026-09-02T12:00:00Z'),pos:'WR',components:[{display:true,kind:'ascension',dir:1,strength:.70,confidence:.70,pricing:'POSSIBLY_UNPRICED',causal:'first-round talent + clearer Year-2 route path',invalidator:'remains rotational'}]},
  [norm('Quinshon Judkins')]:{expiresAt:Date.parse('2026-09-02T12:00:00Z'),pos:'RB',components:[{display:true,kind:'role_environment',dir:1,strength:.58,confidence:.66,pricing:'PARTLY_PRICED',causal:'larger workload + improved blocking environment',invalidator:'committee/receiving cap persists'}]},
  [norm('Bhayshul Tuten')]:{expiresAt:Date.parse('2026-09-02T12:00:00Z'),pos:'RB',components:[{display:true,kind:'efficiency',dir:1,strength:.55,confidence:.63,pricing:'POSSIBLY_UNPRICED',causal:'per-touch efficiency',invalidator:'efficiency fails with volume'},{displayRisk:true,kind:'role_uncertainty',dir:-1,strength:.52,confidence:.66,pricing:'PARTLY_PRICED',causal:'contested early-down/goal-line role',invalidator:'clear lead role emerges'}]},
  [norm('Jonathon Brooks')]:{expiresAt:Date.parse('2026-09-02T12:00:00Z'),pos:'RB',components:[{display:true,kind:'ascension',dir:1,strength:.67,confidence:.68,pricing:'PARTLY_PRICED',causal:'healthy role expansion / Hubbard opportunity delta',invalidator:'Hubbard retains dominant role'},{displayRisk:true,kind:'injury_recurrence',dir:-1,strength:.58,confidence:.78,pricing:'PARTLY_PRICED',causal:'second ACL recovery risk',invalidator:'sustained healthy efficiency/availability'}]},
  [norm('Colston Loveland')]:{expiresAt:Date.parse('2026-09-02T12:00:00Z'),pos:'TE',components:[{display:true,kind:'ascension',dir:1,strength:.78,confidence:.82,pricing:'LIKELY_PRICED',causal:'strong rookie receiving efficiency + route/target growth',invalidator:'late-season role does not persist'}]},
  [norm('Harold Fannin Jr.')]:{expiresAt:Date.parse('2026-09-02T12:00:00Z'),pos:'TE',components:[{display:true,kind:'talent',dir:1,strength:.66,confidence:.74,pricing:'LIKELY_PRICED',causal:'rookie target/YPRR profile',invalidator:'target share falls'},{displayRisk:true,kind:'competition',dir:-1,strength:.38,confidence:.62,pricing:'PARTLY_PRICED',causal:'added target competition',invalidator:'target command remains elite'}]},
  [norm('Christian McCaffrey')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_dual_threat_role',dir:0,strength:1,confidence:.95,display:true,causal:'Weiterhin seltenes Rushing-/Receiving-Ceiling: bei voller Gesundheit bleibt McCaffrey durch hohe Touch- und Target-Beteiligung ein realer RB1-overall-Kandidat',invalidator:'Rolle oder Receiving-Anteil fällt deutlich'},{kind:'decline_tail',dir:-1,strength:.55,confidence:.78,pricing:'LIKELY_PRICED',displayRisk:true,causal:'Age 30, extreme kumulierte NFL-Workload und wiederholte Verletzungshistorie erhöhen das Risiko eines abrupten Effizienz-/Availability-Rückgangs gegenüber jüngeren Elite-RBs',invalidator:'volle Gesundheit plus stabile Explosivität und Workload'},{kind:'current_camp_context',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Camp-Tightness zuletzt gemanagt; seit 24.8 wieder in Team-Drills, Auszeit laut McCaffrey Teil des Plans',invalidator:'erneute Trainingspause oder Belastungsrückschritt'}]},
  [norm('Derrick Henry')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_workhorse_td',dir:0,strength:1,confidence:.94,display:true,causal:'Weiterhin klarer Baltimore-Workhorse mit ligaweit seltenem Goal-Line-/TD-Ceiling; bei stabiler Effizienz bleibt ein Top-5-RB-Pfad trotz geringerem Receiving-Anteil realistisch',invalidator:'Goal-Line-Anteil oder Early-Down-Workload fällt deutlich'},{kind:'decline_tail',dir:-1,strength:.55,confidence:.78,pricing:'LIKELY_PRICED',displayRisk:true,causal:'Alter und extreme kumulierte NFL-Workload erhöhen das Risiko eines abrupten Effizienzrückgangs; Receiving-Floor ist niedriger als bei den Dual-Threat-RBs im gleichen Draftbereich',invalidator:'Explosivität und Yards after Contact bleiben bei voller Workload stabil'}]},
  [norm('Josh Jacobs')]:{pos:'RB',expiresAt:Date.parse('2026-09-08T12:00:00Z'),components:[{kind:'availability',dir:-1,strength:3,confidence:.98,displayRisk:true,causal:'Commissioner’s Exempt List: Jacobs darf derzeit weder trainieren noch spielen; Verfügbarkeit für Week 1 und darüber hinaus ist ungeklärt',invalidator:'NFL hebt Exempt-Status auf und Green Bay bestätigt aktive Spielberechtigung'}]},
  [norm('Saquon Barkley')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'workhorse_td_ceiling',dir:0,strength:1,confidence:.91,display:true,causal:'Trotz 2025-Regressionsjahr weiter ca. 300-Touch-Pfad plus zweistellige TD-Upside in Philadelphia; damit belastbarer Top-15-Floor und Top-5/7-Ceiling bei besserer Offense',invalidator:'Touch-Anteil oder Goal-Line-Rolle sinkt deutlich'},{kind:'decline_tail',dir:-1,strength:.48,confidence:.72,pricing:'LIKELY_PRICED',displayRisk:true,causal:'2025 fielen Explosive-Run-Rate und Yards after Contact deutlich; Alter und extreme Mehrjahres-Workload erhöhen das Effizienz-/Decline-Risiko',invalidator:'Effizienz reboundet bei stabiler Gesundheit und O-Line'}]},
  [norm('Chase Brown')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'workhorse_receiving',dir:0,strength:1,confidence:.94,display:true,causal:'Ab Week 7 2025 RB7 in Punkten/Spiel; mit Burrow zurück Weeks 13-17 sogar RB3. Dazu 69 Receptions und 437 Receiving-Yards — echter Dual-Threat-RB1-Pfad',invalidator:'Lead-/Receiving-Anteil fällt deutlich'},{kind:'role_competition',dir:0,strength:1,confidence:.86,displayRisk:true,causal:'Samaje Perine kann Third-Down-/Receiving-Arbeit abschneiden; Browns Ceiling hängt an stabil hohem Passspiel-Anteil',invalidator:'Brown dominiert Routes/Targets klar'}]},
  [norm("De'Von Achane")]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_efficiency_receiving',dir:0,strength:1,confidence:.95,display:true,causal:'2025 RB5 in Punkten/Spiel mit 1.838 Total-Yards; #1 Explosive-Run-Rate und 18,7% Target Share zeigen seltene Rushing- plus Receiving-Effizienz',invalidator:'Explosivität oder Lead-Rolle fällt deutlich'},{kind:'qb_target_suppression',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Malik Willis’ Rushing kann Checkdowns und RB-Targets deutlich reduzieren; Top-3/5-Ceiling ist stärker vom Receiving-Volumen abhängig als der RB1-Floor',invalidator:'Achane behält annähernd 2025-Target-Anteil'}]},
  [norm('Kenneth Walker III')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_efficiency_role',dir:0,strength:1,confidence:.94,display:true,causal:'2025 trotz Seattle-Nutzung #2 Explosive-Run-Rate und #1 Missed-Tackle-Rate; Kansas City gibt ihm einen klareren Lead-/Red-Zone-Pfad als 2025',invalidator:'Kansas City bleibt echte Committee-Nutzung oder Effizienz übersetzt nicht'},{kind:'current_foot',dir:0,strength:1,confidence:.94,displayRisk:true,causal:'Ende August wegen Fuß/Knöchel-Schwellung (laut Bericht durch Cleats ausgelöst) aus dem Training; kurzfristige Verfügbarkeit weiter prüfen, solange keine volle Trainingsfreigabe vorliegt',invalidator:'volle Trainingsfreigabe ohne Einschränkung'}]},
  [norm('Omarion Hampton')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'bellcow_ascension',dir:1,strength:.82,confidence:.91,pricing:'PARTLY_PRICED',display:true,causal:'Vor der 2025-Knöchelverletzung Weeks 1-4: 17 Touches und 95 Total-Yards/Spiel plus 10,1% Target Share; McDaniel-System eröffnet echten Three-Down-/Bellcow-Ceiling',invalidator:'Workload split oder Gesundheit limitiert Snap-/Route-Anteil'}]},
  [norm('Drake London')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_target_share',dir:0,strength:1,confidence:.95,display:true,causal:'Weeks 1-10 2025 WR6 in Punkten/Spiel bei 30,3% Target Share, 2,74 YPRR und 37,6% First-Read Share — klarer Alpha mit Top-5-Ceiling',invalidator:'Target-Command fällt trotz voller Gesundheit deutlich'},{kind:'qb_uncertainty',dir:0,strength:1,confidence:.88,displayRisk:true,causal:'QB-Situation mit Penix-Reha/Tua begrenzt Effizienz-Sicherheit; Londons Volumen schützt den Floor, aber Top-5-Ceiling braucht stabiles QB-Spiel',invalidator:'QB1 liefert stabile überdurchschnittliche Effizienz'}]},
  [norm('Nico Collins')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_alpha_efficiency',dir:0,strength:1,confidence:.94,display:true,causal:'Drei WR1-Saisons in Folge nach Punkten/Spiel; 2025 23,1% Target Share, 74,5 Yards/Spiel und 24 Deep Targets — klarer Houston-Alpha mit Top-5-Ceiling bei Stroud-Rebound',invalidator:'Target-Command oder Downfield-Effizienz fällt deutlich'},{kind:'qb_environment',dir:0,strength:1,confidence:.84,displayRisk:true,causal:'Ceiling hängt teilweise an C.J. Strouds Rebound; die letzten zwei Jahre war QB-Effizienz unter Rookie-Niveau',invalidator:'Stroud kehrt stabil zu überdurchschnittlicher Effizienz zurück'}]},
  [norm('George Pickens')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'spike_week_elite',dir:0,strength:1,confidence:.93,display:true,causal:'2025 WR5 in Punkten/Spiel; selbst mit CeeDee Lamb aktiv 15,0 Punkte/Spiel, 2,24 YPRR und 77,1 Yards/Spiel — echte WR1- und Spike-Week-Upside',invalidator:'Dak-Chemie oder Downfield-Rolle fällt zurück'},{kind:'weekly_volatility',dir:0,strength:1,confidence:.82,displayRisk:true,causal:'Big-Play-Profil bleibt volatiler als reine Target-Hogs; Lamb begrenzt den absoluten Target-Ceiling',invalidator:'First-Read-/Target-Anteil steigt klar'}]},
  [norm('Chris Olave')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_target_share',dir:0,strength:1,confidence:.95,display:true,causal:'2025 WR7 in Punkten/Spiel bei 27,2% Target Share und 33,8% First-Read Share; unumstrittener Saints-WR1 mit zusätzlichem Shough-Entwicklungspfad',invalidator:'Target-Dominanz oder Downfield-Rolle fällt deutlich'},{kind:'td_regression',dir:0,strength:1,confidence:.8,displayRisk:true,causal:'Neun TDs waren Karrierehoch; ein Teil der 2025-Spitze kann über Touchdown-Regression zurückkommen',invalidator:'Red-Zone-/End-Zone-Nutzung bleibt auf 2025-Niveau'}]},
  [norm('Kyren Williams')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'red_zone_lead_role',dir:0,strength:1,confidence:.93,display:true,causal:'Drei Jahre in Folge RB1-Niveau nach Punkten/Spiel; trotz Corum behielt er Weeks 7-18 rund 63% der Red-Zone-Rushing-Attempts in einer starken Rams-Offense',invalidator:'Corum übernimmt Red-Zone- oder klare Lead-Arbeit'},{kind:'committee_ceiling',dir:0,strength:1,confidence:.84,displayRisk:true,causal:'Corum nahm mehr Early-Down-Arbeit; Williams’ Ceiling ist stärker TD-/Red-Zone-getrieben als bei einem echten Bellcow',invalidator:'Snap-/Route-Anteil steigt wieder klar'}]},
  [norm('Trey McBride')]:{pos:'TE',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_target_ceiling',dir:0,strength:1,confidence:.98,display:true,causal:'2025 TE1 mit 169 Targets, 126 Receptions, 1.239 Yards und 11 TDs; 25,4% Target Share und 33,8% First-Read Share — echter TE1-overall-Anker',invalidator:'Passvolumen oder Target-Anteil fällt deutlich'},{kind:'volume_regression',dir:0,strength:1,confidence:.88,displayRisk:true,causal:'Arizona führte 2025 die Liga bei Passrate an; mehr Jeremiyah Love und Marvin-Harrison-Involvement können das historische Volumen drücken',invalidator:'Offense bleibt ähnlich passlastig und McBride hält First-Read-Anteil'}]},
  [norm('Ashton Jeanty')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'workhorse_environment_rebound',dir:0,strength:1,confidence:.92,display:true,causal:'2025 trotz schwachem Umfeld 321 Touches, #1 Opportunity Share und RB15 in Punkten/Spiel; bessere Line/Kubiak-Offense eröffnet klaren RB1-Rebound',invalidator:'Opportunity Share sinkt oder Offense bleibt Bottom-5'},{kind:'current_ankle',dir:0,strength:1,confidence:.98,displayRisk:true,causal:'Aktuelle Sprunggelenkverletzung ist vor Draft ein harter Freshness-Gate; Belastbarkeit und Week-1-Rolle müssen bestätigt sein',invalidator:'volle Trainingsfreigabe ohne Einschränkung'}]},
  [norm('Javonte Williams')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'efficiency_volume',dir:0,strength:1,confidence:.91,display:true,causal:'2025 RB11 in Punkten/Spiel mit 1.201 Rushing-Yards und 13 TDs; #3 Yards after Contact/Attempt stützt mehr als nur volumengetriebene Produktion',invalidator:'Effizienz oder Lead-Rolle sinkt deutlich'},{kind:'second_half_td_variance',dir:0,strength:1,confidence:.82,displayRisk:true,causal:'Weeks 9-17 nur RB25 durch deutlich weniger TDs; Floor ist eher Low-End-RB1 als sichere Top-5-Produktion',invalidator:'Red-Zone-Volumen bleibt hoch und TD-Rate normalisiert nach oben'}]},
  [norm('Josh Allen')]:{pos:'QB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_rushing_qb',dir:0,strength:1,confidence:.98,display:true,causal:'Viermal QB1 in Punkten/Spiel in sechs Jahren; drei Jahre in Folge mindestens 524 Rushing-Yards und 12 Rushing-TDs — einzigartiger Floor plus Overall-QB1-Ceiling',invalidator:'Designed-/Red-Zone-Rushing wird klar reduziert'},{kind:'passing_ceiling',dir:0,strength:1,confidence:.84,displayRisk:true,causal:'2025 Sechsjahrestief bei Passing-Yards/Spiel und Pass-TDs; fehlende Elite-WR-Produktion begrenzt den reinen Passing-Ceiling',invalidator:'D.J. Moore hebt Passing-Effizienz/Explosivität deutlich'}]},
  [norm('Tee Higgins')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'efficient_wr2_ceiling',dir:0,strength:1,confidence:.93,display:true,causal:'2025 WR12 overall; mit Burrow Weeks 14-18 2,20 YPRR und 67,8 Yards/Spiel — High-End-WR2 mit WR1-Upside in Elite-Passoffense',invalidator:'Burrow-Verfügbarkeit oder per-route Effizienz fällt'},{kind:'target_cap',dir:0,strength:1,confidence:.88,displayRisk:true,causal:'Ja’Marr Chase begrenzt den absoluten Target-Anteil; Higgins’ Top-Ceiling braucht Effizienz/TDs oder Chase-Ausfall',invalidator:'Target Share steigt trotz Chase deutlich'}]},
  [norm('Rashee Rice')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_target_efficiency',dir:0,strength:1,confidence:.92,display:true,causal:'2025 in gesunden Spielen 26,2% Target Share, 71,4 Yards/Spiel, 2,28 YPRR und 31,9% First-Read Share — klarer Mahomes-Target-Hog mit WR1/2-Ceiling',invalidator:'Target-Hierarchie oder Explosivität fällt'},{kind:'availability_risk',dir:0,strength:1,confidence:.94,displayRisk:true,causal:'Knie-Scope und keine volle Saison seit 2023 erhöhen aktuelle Availability-Risiken; Ceiling ist stark, Bankability geringer',invalidator:'volle Belastbarkeit und stabiler Trainingsstatus'}]},
  [norm('Garrett Wilson')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'target_monster_rebound',dir:1,strength:.72,confidence:.9,pricing:'PARTLY_PRICED',display:true,causal:'Vor der 2025-Knieverletzung WR10 in Punkten/Spiel bei 31,2% Target Share und 45,9% First-Read Share — klarer Jets-Alpha mit WR1-Rebound-Pfad',invalidator:'Knie/Target-Command kehrt nicht zurück'} ,{kind:'target_competition',dir:0,strength:1,confidence:.82,displayRisk:true,causal:'Neue Waffen können den extremen 2025-First-Read-Anteil reduzieren; Geno hebt Floor, garantiert aber keinen Elite-Pass-Ceiling',invalidator:'Wilson hält >28% Targets bei verbesserter QB-Effizienz'}]},
  [norm('Jaylen Waddle')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'volume_environment_ascension',dir:1,strength:.76,confidence:.91,pricing:'PARTLY_PRICED',display:true,causal:'Wechsel nach Denver bringt ihn aus #29 Neutral-Passrate in eine 2025 Top-4-Passvolumen-Offense; zugleich Top-12 in TPRR/YPRR/Separation — WR1-Upside bei WR2-Preis',invalidator:'Sutton/Verteilung verhindert klare Featured-Receiver-Rolle'}]},
  [norm('Breece Hall')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'efficiency_environment_rebound',dir:1,strength:.62,confidence:.88,pricing:'PARTLY_PRICED',display:true,causal:'2025 trotz Jets-Offense #4 Explosive-Run-Rate und #10 Missed-Tackle-Rate; stabile starke Line plus besseres Umfeld eröffnet RB1-Rebound',invalidator:'Receiving-Anteil bleibt bei Karriere-Tief oder Offense stagniert'},{kind:'receiving_role',dir:0,strength:1,confidence:.84,displayRisk:true,causal:'2025 nur 10,9% Target Share; ohne Receiving-Rebound bleibt der Ceiling unter früheren Elite-Saisons',invalidator:'Routes/Targets steigen wieder klar'}]},
  [norm('Ladd McConkey')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'scheme_efficiency_rebound',dir:1,strength:.55,confidence:.8,pricing:'LIKELY_PRICED',display:true,causal:'Mike McDaniel plus weniger Keenan-Allen-Zielkonkurrenz eröffnen Rückkehr Richtung Rookie-Effizienz von 2,6 YPRR',invalidator:'Target Share bleibt um 20% und YPRR nahe 2025-Niveau'},{kind:'target_ceiling',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'2025 nur 19,8% Target Share, 1,47 YPRR und 20,4% First-Read Share; aktueller Preis verlangt einen klaren WR1-Näherungspfad, der noch nicht bewiesen ist',invalidator:'Camp/Start zeigt deutliche First-Read-/Target-Ascension'}]},
  [norm('A.J. Brown')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'alpha_role_rebound',dir:1,strength:.35,confidence:.90,display:true,causal:'New England hat Brown als primären Perimeter-/Red-Zone-Receiver neben Drake Maye aufgebaut; etablierte Elite-Effizienz und Alpha-Target-Historie geben weiterhin WR1/2-Ceiling',invalidator:'Target-/First-Read-Anteil oder Separation fällt klar unter frühere Alpha-Werte'},{kind:'decline_risk',dir:-1,strength:.45,confidence:.88,displayRisk:true,causal:'Mit 29 und wiederkehrender Soft-Tissue-Historie ist Availability/Separation weniger bankable als beim Peak; das erhöht Varianz, ohne den Alpha-Ceiling zu entfernen',invalidator:'volle Trainings-/Spielbelastung bei stabiler Separation'}]},
  [norm('Blake Corum')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'contingent_workhorse',dir:1,strength:.55,confidence:.82,pricing:'PARTLY_PRICED',display:true,causal:'2025 zeigte Corum in begrenzter Rolle brauchbare Effizienz; als klarer Rams-RB2 besitzt er bei Williams-Ausfall unmittelbaren Workhorse-/Red-Zone-Upside in einer starken Offense',invalidator:'Rams verteilen Ausfall-Workload auf mehrere Backs oder Corum verliert RB2-Rolle'}]},
  [norm('Rachaad White')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'receiving_role_upside',dir:1,strength:.52,confidence:.78,pricing:'PARTLY_PRICED',display:true,causal:'Drei Saisons mit mindestens 50 Catches plus Washington-Backfield ohne unumstrittenen Every-Down-Leader geben White einen realen Receiving-/RB2-Pfad bei Late-Round-Preis',invalidator:'Croskey-Merritt dominiert Early Downs und White verliert Routes/Targets'}]},
  [norm('Jordan Mason')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'contingent_rushing_upside',dir:1,strength:.46,confidence:.76,pricing:'PARTLY_PRICED',display:true,causal:'Masons physisches Early-Down-Profil bietet bei zusätzlicher Backfield-Arbeit touchdowngetriebenen RB2-Upside; der Wert kommt primär aus Rollenwachstum, nicht aus sicherem Receiving-Volumen',invalidator:'Rolle bleibt klarer Backup ohne Goal-Line-Zuwachs'}]},
  [norm('Jake Ferguson')]:{pos:'TE',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'volume_insurance_ceiling',dir:1,strength:.55,confidence:.86,pricing:'PARTLY_PRICED',display:true,causal:'2025 war Ferguson bei Lamb-Ausfall zeitweise TE1; selbst mit Lamb und Pickens hatte er häufig fünf-plus Catches. Dallas gibt ihm einen belastbaren Volumen-Floor plus Top-5-Ceiling bei WR-Ausfall',invalidator:'Route-/Target-Anteil sinkt deutlich bei voller Dallas-WR-Besetzung'}]},
  [norm('Juwan Johnson')]:{pos:'TE',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'target_role_upside',dir:1,strength:.48,confidence:.8,pricing:'POSSIBLY_UNPRICED',display:true,causal:'Nach TE10-Finish 2025 und Shaheed-Abgang ist Johnson ein plausibler früher Second Read hinter Olave; Tysons Hamstring-Probleme erhöhen den kurzfristigen Target-Pfad',invalidator:'Tyson kehrt sofort voll zurück oder Johnson verliert Route-/Target-Anteil'}]},
  [norm('Malachi Fields')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'deep_sleeper_role',dir:1,strength:.5,confidence:.72,pricing:'POSSIBLY_UNPRICED',display:true,causal:'6-foot-5 Deep-/Red-Zone-Profil plus starke Camp-Berichte und offene Giants-Zielhierarchie hinter Nabers schaffen einen echten Last-Pick-TD-/Starter-Pfad',invalidator:'Mooney/Slayton halten Fields klar in Rotationsrolle'}]},
  [norm('Romeo Doubs')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'pass_environment_upside',dir:1,strength:.46,confidence:.77,pricing:'PARTLY_PRICED',display:true,causal:'New England bietet Doubs einen plausiblen WR2-Pfad hinter A.J. Brown und deutlich höheres neutrales Passvolumen als sein 2025-Green-Bay-Umfeld; Maye schafft Effizienz-Upside',invalidator:'Doubs verliert klare WR2-Rolle oder Patriots-Passrate fällt deutlich'}]},
  [norm('Denzel Boston')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'rookie_alpha_path',dir:1,strength:.62,confidence:.84,pricing:'POSSIBLY_UNPRICED',display:true,causal:'Second-round rookie has moved into Cleveland first-team work; size/contested-catch profile gives him a plausible perimeter/red-zone WR1 path at a near-free draft cost',invalidator:'Concepcion clearly commands targets while Boston remains rotational'}]},
  [norm("Ja'Kobi Lane")]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'rookie_redzone_path',dir:1,strength:.52,confidence:.76,pricing:'POSSIBLY_UNPRICED',display:true,causal:'Baltimore has an unsettled WR2 role behind Flowers; Lane’s 6-foot-4 frame and vertical profile create a final-round red-zone/breakout path in Lamar Jackson’s offense',invalidator:'Lane remains rotational and fails to earn meaningful red-zone/routes share'}]},
  [norm('Keaton Mitchell')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'explosive_contingent_role',dir:1,strength:.57,confidence:.82,pricing:'POSSIBLY_UNPRICED',display:true,causal:'Elite-speed back in Mike McDaniel’s Chargers scheme has space-touch spike-week upside plus contingent value if Hampton misses time',invalidator:'Mitchell remains a low-volume gadget back even when backfield opportunity opens'}]},
  [norm("De'Zhaun Stribling")]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'open_target_path',dir:1,strength:.58,confidence:.78,pricing:'POSSIBLY_UNPRICED',display:true,causal:'Multiple late-August analyst discussions flag an unusually open runway relative to price; the value case is a cheap route/target-share breakout rather than a safe floor',invalidator:'Stribling fails to secure a starting route share before Week 1'}]},
  [norm('Terrance Ferguson')]:{pos:'TE',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'year2_te_breakout',dir:1,strength:.59,confidence:.8,pricing:'POSSIBLY_UNPRICED',display:true,causal:'Year-2 athletic TE has drawn positive Rams camp reports and offers a cheap route/target breakout path in a productive passing environment',invalidator:'Ferguson remains in a low-route committee role'}]},
  [norm('Isaiah Likely')]:{pos:'TE',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'featured_te_role',dir:1,strength:.55,confidence:.8,pricing:'PARTLY_PRICED',display:true,causal:'Move to the Giants removes the long-standing Mark Andrews target block; prior big-play efficiency gives Likely a plausible featured-TE breakout path around a late-middle-round price',invalidator:'Giants usage keeps Likely in a part-time route role'}]},
  [norm('Tre Tucker')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'deep_value_projection',dir:1,strength:.48,confidence:.7,pricing:'POSSIBLY_UNPRICED',display:true,causal:'Fresh projection-based sleeper work identifies Tucker as a player whose late cost can be beaten materially if his route/volume assumptions rise even modestly',invalidator:'Route share or target rate remains replacement-level'}]},
  [norm('Luther Burden')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'slot_breakout',dir:1,strength:.62,confidence:.84,pricing:'PARTLY_PRICED',display:true,causal:'Starker 2025-Schlussspurt plus Ben-Johnson-Slotrolle geben Burden einen echten Year-2-Breakout-Pfad',invalidator:'Odunze/Loveland begrenzen Targets klar oder Burden bleibt nur Teilzeit'},{kind:'current_groin',dir:0,strength:1,confidence:.92,displayRisk:true,causal:'Leistenverletzung kostete fast drei Camp-Wochen; inzwischen zurück in Individual-Drills, Week-1-Ramp bleibt aber zu prüfen',invalidator:'volle Team-Teilnahme ohne Einschränkung'}]},
  [norm('Davante Adams')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'td_role_ceiling',dir:0,strength:1,confidence:.9,display:true,causal:'2025 ligaweit 14 Receiving-TDs in nur 14 Spielen; McVay/Stafford halten den Red-Zone-Ceiling weiterhin hoch',invalidator:'Red-Zone-Rolle oder Stafford-Effizienz fällt deutlich'},{kind:'age_td_regression',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Mit 33 und nur 60 Catches/789 Yards war 2025 stark TD-getrieben; ohne erneute zweistellige TD-Zahl sinkt der Wochenfloor klar',invalidator:'Target-/Yardage-Volumen steigt deutlich'}]},
  [norm('Terry McLaurin')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'bounceback_alpha',dir:1,strength:.58,confidence:.88,pricing:'PARTLY_PRICED',display:true,causal:'Trotz verletzungsgeprägtem 2025 blieben Target-per-route, YPRR und First-Down-per-route stark; klarer Bounceback-WR2-Pfad',invalidator:'Target-Anteil fällt durch neue Konkurrenz deutlich'},{kind:'target_competition',dir:0,strength:1,confidence:.82,displayRisk:true,causal:'Stefon Diggs und weitere neue Targets reduzieren die Chance auf einen 2024-artigen Target-Hog-Ausreißer',invalidator:'McLaurin dominiert First Reads klar'}]},
  [norm('Christian Watson')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'alpha_deep_redzone',dir:1,strength:.68,confidence:.86,pricing:'PARTLY_PRICED',display:true,causal:'Nach Rückkehr 2025 Green Bays bevorzugtes Deep-/Red-Zone-Ziel mit 34% Air-Yard-Share; vacated targets erhöhen 2026 den Volumenpfad',invalidator:'Love verteilt Targets wieder breit oder Watson verliert Red-Zone-Rolle'},{kind:'durability_variance',dir:0,strength:1,confidence:.86,displayRisk:true,causal:'Mehrjährige Soft-Tissue-/Kniehistorie macht Availability und Wochenfloor volatiler als der Ceiling',invalidator:'volle Saison bei stabiler Snap- und Route-Rate'}]},
  [norm('Mike Evans')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'td_ceiling',dir:0,strength:1,confidence:.84,display:true,causal:'Weiter echter End-Zone-/TD-Pfad; in Shanahan-Offense kann Evans auch mit moderatem Volumen Spike-Weeks liefern',invalidator:'Red-Zone-Target-Anteil bleibt niedrig'},{kind:'age_health_volume',dir:0,strength:1,confidence:.92,displayRisk:true,causal:'33 Jahre, 12 verpasste Spiele in zwei Jahren und zuletzt Karriere-Tief bei Yards/Spiel/Yards pro Target; zudem verteilt SF Targets stark auf TE/RB',invalidator:'volle Gesundheit plus klarer WR1-Target-Anteil'}]},
  [norm('DJ Moore')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'qb_environment_rebound',dir:1,strength:.55,confidence:.82,pricing:'PARTLY_PRICED',display:true,causal:'Josh Allen ist ein klarer QB-Upgrade und Buffalo sucht wieder einen verlässlichen Perimeter-WR1; Moores Separation bleibt brauchbar',invalidator:'Buffalo verteilt Targets weiter stark und Moore bleibt unter ~20% Share'},{kind:'volume_uncertainty',dir:0,strength:1,confidence:.88,displayRisk:true,causal:'2025 nur 14,3% Target Share; Bills bleiben run-first und verteilen Targets, daher ist ein echter Target-Hog-Rebound nicht garantiert',invalidator:'Camp/Season zeigt klaren First-Read-Anstieg'}]},
  [norm('Travis Etienne')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'lead_role_efficiency',dir:0,strength:1,confidence:.9,display:true,causal:'Nach 2025-Karrierehoch bei TDs und effizientem Rushing geht Etienne als Saints-Leadback in eine Rolle mit möglichem Snap-Zuwachs',invalidator:'Early-Down-/Goal-Line-Anteil wird klar geteilt'},{kind:'receiving_committee',dir:0,strength:1,confidence:.86,displayRisk:true,causal:'Passing-Game-Ceiling hängt daran, wie viel Kamara auf Third Downs/Targets behält; Etienne blieb zuletzt unter 40 Catches',invalidator:'Etienne übernimmt klare Passing-Down-Rolle'}]},
  [norm('Jameson Williams')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'established_explosive_wr2',dir:0,strength:1,confidence:.92,display:true,causal:'2025 mit 1.182 Yards, knapp 18 Yards/Catch und 16 Red-Zone-Targets längst mehr als nur Deep Threat; echte week-winning WR2-Upside',invalidator:'Intermediate-/Red-Zone-Nutzung fällt zurück'},{kind:'target_ceiling',dir:0,strength:1,confidence:.86,displayRisk:true,causal:'Amon-Ra bleibt Detroits primärer Target-Anker; Williams braucht Effizienz und Big Plays für WR1-Wochen statt sicheren Target-Hog-Floor',invalidator:'First-Read-/Target-Anteil steigt klar'}]},
  [norm('J.K. Dobbins')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'early_down_efficiency',dir:0,strength:1,confidence:.9,display:true,causal:'Vor der 2025-Fußverletzung rund 16,4 Touches und 80,6 Total-Yards/Spiel; explosive Early-Down-Effizienz hält einen RB2-/Flex-Pfad offen',invalidator:'Denver reduziert Early-Down-/Goal-Line-Anteil klar'},{kind:'durability_receiving_cap',dir:0,strength:1,confidence:.94,displayRisk:true,causal:'Wiederholte schwere Verletzungen plus 2025 kaum Receiving-Arbeit machen Saison-Floor und PPR-Ceiling deutlich fragiler',invalidator:'volle Gesundheit plus klar erweiterte Passing-Down-Rolle'}]},
  [norm('Jayden Reed')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'post_hype_slot',dir:0,strength:1,confidence:.9,display:true,causal:'Green Bay verlängerte mit Reed und räumte Veteran-Targets frei; Effizienz und Slot-Explosivität geben echten Post-Hype-Rebound-Pfad',invalidator:'Route Participation bleibt klar unter Vollzeitniveau'},{kind:'route_uncertainty',dir:0,strength:1,confidence:.88,displayRisk:true,causal:'2025 war stark verletzungsgeprägt und seine Fantasy-Decke hängt weiterhin daran, ob Green Bay ihm dauerhaft mehr Routes statt nur schematische Touches gibt',invalidator:'stabile Vollzeit-Route-Rate etabliert sich'}]},
  [norm('Jordan Addison')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'qb_bounceback',dir:0,strength:1,confidence:.88,display:true,causal:'2025 produzierte Addison bei kompetentem QB-Spiel deutlich besser; verbesserte Vikings-QB-Situation erhält seinen Downfield-/Splash-Play-Rebound',invalidator:'QB-Effizienz bleibt schwach oder Target-Anteil sinkt'},{kind:'volume_variance',dir:0,strength:1,confidence:.86,displayRisk:true,causal:'Downfield-Profil erzeugt Wochenvolatilität und begrenzte Catch-Volumina; zusätzlicher Red-Zone-Wettbewerb deckelt den sicheren Floor',invalidator:'First-Read- und Short/Intermediate-Targets steigen klar'}]},
  [norm('Quentin Johnston')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'downfield_redzone_role',dir:0,strength:1,confidence:.88,display:true,causal:'2025 Karrierebestwert und WR25-Punkte/Spiel-Phasen zeigen echten Downfield-/Red-Zone-Ceiling in Herberts Offense',invalidator:'Vollzeitrolle oder Red-Zone-Nutzung fällt zurück'},{kind:'weekly_volatility',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Produktion brach nach stärkerer Target-Konkurrenz erneut ein; drei Jahre ohne stabiles Top-30-Finish halten den Wochenfloor unsicher',invalidator:'Target Share stabilisiert sich klar über früherem Niveau'}]},
  [norm('Jacory Croskey-Merritt')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'rushing_efficiency',dir:0,strength:1,confidence:.84,display:true,causal:'2025 zeigte brauchbare Zone-/Yards-after-contact-Effizienz und mehrere RB2-Wochen; Early-Down-Starterpfad bleibt vorhanden',invalidator:'Early-Down-Anteil fällt hinter Konkurrenz zurück'},{kind:'committee_receiving_cap',dir:0,strength:1,confidence:.92,displayRisk:true,causal:'Washington-Backfield ist tief und Croskey-Merritt war 2025 kaum vertrauenswürdige Passing-Down-Option; Goal-Line/Third-Down-Rolle kann geteilt bleiben',invalidator:'klare Three-Down- und Goal-Line-Nutzung etabliert sich'}]},
  [norm('Michael Pittman')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'possession_volume',dir:0,strength:1,confidence:.88,display:true,causal:'Mehrjährige 111+-Target-Historie und starke Catch-Rate geben Pittman in Pittsburgh weiterhin einen belastbaren Possession-/WR3-Floor',invalidator:'DK Metcalf und weitere Targets drücken ihn klar unter stabile WR2-Route-Rate'},{kind:'ceiling_environment',dir:0,strength:1,confidence:.86,displayRisk:true,causal:'Yards/Spiel sind zwei Jahre gefallen; hinter Metcalf und mit alterndem QB ist der explosive Ceiling deutlich begrenzter als der Name vermuten lässt',invalidator:'Pittman führt Team bei Targets/Receptions klar'}]},
  [norm('Josh Downs')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'target_separation',dir:0,strength:1,confidence:.9,display:true,causal:'2025 erneut rund 24% Targets pro Route und starke Separation; mehr Routes könnten Downs zum stabilen PPR-WR3 machen',invalidator:'Route Participation bleibt begrenzt'},{kind:'target_competition',dir:0,strength:1,confidence:.88,displayRisk:true,causal:'Keenan Allen, Tyler Warren und Alec Pierce konkurrieren um dieselben Targets; Downs braucht mehr Vollzeit-Routes für echten Ceiling-Sprung',invalidator:'Downs wird klarer Full-Time-Slot/First-Read'}]},
  [norm('Stefon Diggs')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'veteran_floor',dir:0,strength:1,confidence:.88,display:true,causal:'2025 trotz Alter zehn Spiele mit zweistelligem PPR-Output; kurze/mittlere Targets von Jayden Daniels stützen einen brauchbaren Bench-Floor',invalidator:'Route-Rate oder Targets fallen deutlich'},{kind:'age_target_ceiling',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Mit fast 33 und McLaurin als primärem Alpha ist Diggs eher Floor- als League-Winner-Profil; Volumen- und YAC-Ceiling sind begrenzt',invalidator:'Diggs übernimmt klaren 1A-Target-Anteil'}]},
  [norm('Kenny Gainwell')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'receiving_standalone',dir:0,strength:1,confidence:.9,display:true,causal:'Starker 2025-Schlussspurt mit hoher Target Share und Receiving-Effizienz gibt Gainwell auch hinter Bucky Irving einen eigenständigen PPR-Pfad',invalidator:'Passing-Down-Rolle fällt an andere Backs'},{kind:'lead_role_dependency',dir:0,strength:1,confidence:.86,displayRisk:true,causal:'Für echtes RB2-Ceiling braucht Gainwell zusätzliche Carries oder Irving-Ausfälle; als reiner Third-Down-Back bleibt Half-PPR begrenzt',invalidator:'Early-Down-Anteil steigt klar'}]},
  [norm('Xavier Worthy')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'post_hype_breakout',dir:0,strength:1,confidence:.86,display:true,causal:'Age-23-Speedprofil plus frei gewordene Veteran-Targets lassen nach enttäuschendem 2025 einen echten Post-Hype-Breakout mit Mahomes zu',invalidator:'Target-Anteil bleibt klar hinter Rice/Kelce'},{kind:'shoulder_target_hierarchy',dir:0,strength:1,confidence:.92,displayRisk:true,causal:'Erneute Schulterprobleme im August und Rashee Rice als klarer Target-Hog erhöhen Availability-/Volumenrisiko; Worthy bleibt eher Ceiling-Stash als Floor-Pick',invalidator:'volle Gesundheit plus klarer Target-Share-Anstieg'}]},
  [norm('Woody Marks')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'passing_handcuff',dir:0,strength:1,confidence:.86,display:true,causal:'2025 als Starter rund 17,5 Touches/Spiel und brauchbare Receiving-Effizienz; hinter Montgomery realer Contingent-/Passing-Down-Pfad',invalidator:'Backup-/Route-Rolle fällt zurück'},{kind:'standalone_ceiling',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Per-touch-Effizienz war nur mittelmäßig und Montgomery dürfte Early Downs/Goal Line führen; ohne Ausfall ist Marks eher Bench-Handcuff als Starter',invalidator:'Committee kippt deutlich Richtung Marks'}]},
  [norm('Tyjae Spears')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'receiving_role',dir:0,strength:1,confidence:.82,display:true,causal:'Passing-Down-Erfahrung erhält einen flexiblen Receiving-Floor, falls Tennessee ihn weiter als Third-Down-Back nutzt',invalidator:'Passing-Down-Rolle geht an Konkurrenz'},{kind:'contingent_role_dilution',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Pollard plus Nicholas Singleton reduzieren selbst bei Ausfall die Garantie auf Workhorse-Volumen; 2025 Rushing-/Receiving-Effizienz war schwach',invalidator:'Spears sichert klare RB2- und Ausfall-Lead-Rolle'}]},
  [norm('Tank Bigsby')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_handcuff_efficiency',dir:0,strength:1,confidence:.92,display:true,causal:'2025 Topwerte bei Explosive-Run-, Missed-Tackle- und Yards-after-contact-Metriken; bei Barkley-Ausfall unmittelbarer Start-RB-Pfad in starker Eagles-Offense',invalidator:'verliert klare Backup-Rolle'},{kind:'standalone_volume',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Bei gesundem Saquon ist die wöchentliche Touch-Basis sehr klein; Wert ist stark ereignis-/Ausfallabhängig',invalidator:'regelmäßige 8-10+ Touches/Goal-Line-Rolle ohne Barkley-Ausfall'}]},
  [norm('Mike Washington')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'contingent_three_down',dir:0,strength:1,confidence:.92,display:true,causal:'Fourth-round Rookie mit 4.3-Speed, Größe und starkem Preseason-Output; bei Jeanty-Ausfall unmittelbarer volumengetriebener RB2-Pfad',invalidator:'verliert klare RB2-Rolle'},{kind:'standalone_volume',dir:0,strength:1,confidence:.88,displayRisk:true,causal:'Bei gesundem Jeanty ist eher niedrige einstellige Touch-Zahl zu erwarten; primär Lottery-Ticket statt Wochenstarter',invalidator:'Kubiak etabliert echte Committee-Nutzung'}]},
  [norm('James Conner')]:{pos:'RB',expiresAt:Date.parse('2026-09-08T12:00:00Z'),components:[{kind:'ir_return',dir:-1,strength:2.4,confidence:.99,displayRisk:true,causal:'Arizona hat Conner beim finalen Cut auf IR/designated to return gesetzt; er verpasst damit mindestens die ersten vier Spiele',invalidator:'Aktivierung nach der Mindestpause plus volle Trainingsfreigabe'}]},
  [norm('Zach Charbonnet')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'preinjury_efficiency',dir:0,strength:1,confidence:.86,display:true,causal:'2025 vor der Playoff-ACL-Verletzung RB27-Punkte/Spiel mit starken Tackle-/YAC-Werten; gesund wäre ein brauchbarer Flex-Pfad vorhanden',invalidator:'Explosivität kehrt nicht zurück'},{kind:'acl_timeline',dir:0,strength:1,confidence:.96,displayRisk:true,causal:'Nach Playoff-ACL jetzt auf Reserve/PUP; damit verpasst er mindestens die ersten vier Spiele der Saison',invalidator:'Aktivierung nach Mindestpause plus volle Trainingsfreigabe und normale Explosivität'}]},
  [norm('Rashid Shaheed')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'big_play_role',dir:0,strength:1,confidence:.84,display:true,causal:'Explosives Deep-Play-Profil kann einzelne Spike-Weeks erzeugen und Seattle investierte langfristig in ihn',invalidator:'verliert WR2-/Deep-Route-Rolle'},{kind:'route_target_floor',dir:0,strength:1,confidence:.94,displayRisk:true,causal:'Nach Seattle-Trade 2025 nur geringe Route-/Target-Anteile in run-lastiger Offense; Half-PPR-Wochenfloor bleibt sehr niedrig',invalidator:'Route Share steigt dauerhaft Richtung 75%+'}]},
  [norm('Khalil Shakir')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'short_area_floor',dir:0,strength:1,confidence:.9,display:true,causal:'Josh-Allen-Vertrauen und kurze Targets ergeben weiterhin brauchbaren Catch-Floor als Bye-/Injury-Fill-in',invalidator:'Snap-/Target-Anteil fällt'},{kind:'ceiling_cap',dir:0,strength:1,confidence:.94,displayRisk:true,causal:'DJ Moore nimmt Target Ceiling weg; Shakir war bereits WR39/WR33 nach Punkten/Spiel und bietet wenig Downfield-/TD-Upside',invalidator:'Shakir gewinnt klaren First-Read-/Red-Zone-Anteil'}]},
  [norm('Jalen Coker')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'wr2_route_path',dir:0,strength:1,confidence:.84,display:true,causal:'Starker 2025-Schlussspurt und gute Produktion bei 80%+ Snap Share geben einen günstigen Carolina-WR2-/Year-3-Pfad',invalidator:'Chris Brazzell oder andere Konkurrenz nimmt Vollzeit-Routes'},{kind:'offense_ceiling',dir:0,strength:1,confidence:.84,displayRisk:true,causal:'Carolina-Passvolumen/QB-Effizienz begrenzen selbst bei WR2-Rolle den sicheren Ceiling; Coker braucht Bryce-Young-Schritt nach vorn',invalidator:'Offense wird klar überdurchschnittlich effizient'}]},
  [norm('Drake Maye')]:{pos:'QB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_dual_threat_qb',dir:0,strength:1,confidence:.95,display:true,causal:'2025 etablierte Maye sich als High-End-QB1 mit starkem Passing plus rund 450 Rushing-Yards; der Boden bleibt durch Rushing deutlich höher als bei reinen Pocket-QBs',invalidator:'Designed-/Scramble-Rushing oder Passing-Effizienz fällt klar'},{kind:'price_opportunity_cost',dir:0,strength:1,confidence:.86,displayRisk:true,causal:'In 1QB ist der Positions-Opportunity-Cost hoch; Maye muss gegenüber späteren Rushing-QBs einen echten Wochenvorteil liefern',invalidator:'spätere QB-Tiers brechen deutlich weg'}]},
  [norm('Joe Burrow')]:{pos:'QB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_passing_qb',dir:0,strength:1,confidence:.96,display:true,causal:'Bei Gesundheit bleibt Burrow ein Elite-Passer in schneller, passlastiger Bengals-Offense mit Chase und Higgins; echter Top-3-Passing-Ceiling',invalidator:'Passing-Effizienz oder Waffenverfügbarkeit sinkt deutlich'},{kind:'injury_rushing_floor',dir:0,strength:1,confidence:.93,displayRisk:true,causal:'Mehrere schwere Ausfalljahre und wenig Rushing-Wert machen seinen Fantasy-Floor verletzungs- und TD-abhängiger als bei Dual-Threat-QBs',invalidator:'volle Saison plus stabiler Passing-TD-Output'}]},
  [norm('Rome Odunze')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'year3_alpha_path',dir:0,strength:1,confidence:.91,display:true,causal:'Vor dem 2025-Fußbruch WR21 in Punkten/Spiel mit 22,4% Target Share und 27,2% First-Read Share; frei gewordene Targets halten den Year-3-WR2-Upside-Pfad offen',invalidator:'Burden/Loveland drücken ihn klar aus der Target-Spitze'},{kind:'foot_recurrence',dir:0,strength:1,confidence:.94,displayRisk:true,causal:'Der Fußbruch bleibt ein echter Risikofaktor, weil Odunze selbst von einer neuen Normalität beim Pflanzen/Laufen gesprochen hat',invalidator:'dauerhaft volle Trainings-/Spielbelastung ohne Einschränkung'}]},
  [norm('Tucker Kraft')]:{pos:'TE',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'elite_per_route_te',dir:0,strength:1,confidence:.96,display:true,causal:'Vor dem ACL-Riss war Kraft TE1/TE2 nach Punkten pro Spiel mit 18,3% Target Share, 67 Yards/Spiel und Elite-YAC/2,71 YPRR; Top-5-TE-Ceiling bleibt real',invalidator:'per-route Effizienz oder Target-Rate fällt deutlich'},{kind:'acl_snap_ramp',dir:0,strength:1,confidence:.95,displayRisk:true,causal:'ACL-/Meniskus-Rückkehr kann die Route-/Snap-Zahl in der ersten Saisonhälfte begrenzen, auch wenn Week 1 aktuell auf Kurs ist',invalidator:'volle Route-Rate ohne Belastungsmanagement'}]},
  [norm('Sam LaPorta')]:{pos:'TE',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'efficient_te1',dir:0,strength:1,confidence:.93,display:true,causal:'Vor dem 2025-Rücken-Aus war LaPorta TE7 in Punkten/Spiel und blieb per Route effizient; Petzing-System bietet weiterhin Top-8- mit Top-5-Ceiling',invalidator:'Target-Rate bleibt dauerhaft niedrig oder Effizienz fällt'},{kind:'current_health_target_volume',dir:0,strength:1,confidence:.94,displayRisk:true,causal:'Camp-Hüftproblem hatte Week-1-Fragezeichen erzeugt; LaPorta kehrte am 26.8. in Team-Drills zurück. Gesundheit weiter prüfen; Target-Volumen lag zwei Jahre klar unter der Rookie-Saison',invalidator:'volle Gesundheit plus deutlicher Target-Anstieg'}]},
  [norm('Marvin Harrison Jr.')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'post_hype_volume',dir:0,strength:1,confidence:.9,display:true,causal:'Trotz chaotischem 2025 hielt Harrison vor den Ausfällen rund 22% Targets und 27% First Reads; als Year-3-Post-Hype-Pick bleibt ein volumengetriebener WR2-Pfad',invalidator:'Target-Command oder per-route Effizienz bleibt mittelmäßig'},{kind:'efficiency_qb_uncertainty',dir:0,strength:1,confidence:.88,displayRisk:true,causal:'2025 war die per-route Effizienz trotz hoher Passrate nur durchschnittlich; QB-Spiel und Michael Wilson verhindern einen sicheren Alpha-Ceiling',invalidator:'Harrison gewinnt klaren First-Read-/End-Zone-Anteil'}]},
  [norm('Jaylen Warren')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'efficient_dual_role',dir:0,strength:1,confidence:.93,display:true,causal:'2025 RB18 in Punkten/Spiel mit starken Missed-Tackle-, YAC- und Receiving-Metriken; eigenständiger RB2-Pfad bleibt vorhanden',invalidator:'Snap-/Route-Anteil fällt deutlich'},{kind:'committee_role_risk',dir:0,strength:1,confidence:.91,displayRisk:true,causal:'Rico Dowdle und neuer Coaching-Staff machen die Workload-Verteilung unsicherer als 2025; Lead-Back-Status ist nicht garantiert',invalidator:'Warren übernimmt klar die Mehrheit der High-Value-Touches'}]},
  [norm('Brian Thomas Jr.')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'big_play_rebound',dir:0,strength:1,confidence:.87,display:true,causal:'Rookie-Talent und Downfield-Profil lassen trotz enttäuschendem 2025 weiterhin einen großen Big-Play-/TD-Rebound zu',invalidator:'Route-/First-Read-Rolle bleibt dauerhaft sekundär'},{kind:'target_role_volatility',dir:0,strength:1,confidence:.94,displayRisk:true,causal:'Nach Verletzungen fiel BTJ mit Meyers/Washington auf nur 14,9% Target Share und volatile Field-Stretcher-Nutzung; Alpha-Rückkehr ist unbewiesen',invalidator:'Target Share und First Reads steigen klar'}]},
  [norm('Harold Fannin Jr.')]:{pos:'TE',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'year2_te_volume',dir:0,strength:1,confidence:.93,display:true,causal:'Rookie-Saison mit 72-731-6 und Top-5-TE Target-/First-Read-Anteilen gibt Fannin einen belastbaren Year-2-TE1-Pfad',invalidator:'Route-/Target-Anteil fällt klar'},{kind:'target_qb_competition',dir:0,strength:1,confidence:.88,displayRisk:true,causal:'Denzel Boston/KC Concepcion erhöhen Konkurrenz und Clevelands QB-Situation begrenzt den absoluten Ceiling',invalidator:'Fannin bleibt klarer First-Read-Anker'}]},
  [norm('DK Metcalf')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'redzone_wr1_role',dir:0,strength:1,confidence:.88,display:true,causal:'Metcalf bleibt wahrscheinlich Pittsburghs primärer Perimeter-/Red-Zone-WR und besitzt damit WR2-Spike-Week-Ceiling',invalidator:'Pittman übernimmt klaren Target-/Red-Zone-Anteil'},{kind:'weekly_volume_volatility',dir:0,strength:1,confidence:.93,displayRisk:true,causal:'2025 lag er in neun von 15 Spielen außerhalb der Top 24; zusätzliche Target-Konkurrenz macht ihn eher volatilen WR3 als sicheren Alpha',invalidator:'Target Share stabilisiert sich deutlich über 2025'}]},
  [norm('Rico Dowdle')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'committee_lead_upside',dir:0,strength:1,confidence:.9,display:true,causal:'2025 als Carolina-Starter 18,6 Touches und 87,7 Total-Yards/Spiel; effiziente Rushing-/Receiving-Metriken geben ihm realen Pittsburgh-RB1-Committee-Pfad',invalidator:'Warren dominiert High-Value-Touches klar'},{kind:'committee_uncertainty',dir:0,strength:1,confidence:.92,displayRisk:true,causal:'Warren und Dowdle teilen aktuell First-Team-Reps; Wochenvolumen ist ohne klare Rollenentscheidung unsicher',invalidator:'Dowdle übernimmt klare Mehrheit der Early-/Goal-Line-Touches'}]},
  [norm('Tony Pollard')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'leadback_volume_rebound',dir:0,strength:1,confidence:.92,display:true,causal:'2025 trotz miesem Umfeld Top-20 bei Snap-/Opportunity-Share; Daboll hat historisch einen Leadback genutzt und bessere Offense eröffnet starken RB2-Rebound',invalidator:'Backfield wird echtes Committee oder Offense bleibt Bottom-5'},{kind:'td_offense_dependency',dir:0,strength:1,confidence:.86,displayRisk:true,causal:'Nur fünf TDs und wenig Red-Zone-Arbeit machten ihn 2025 RB29; der Ceiling hängt stark an einem realen Titans-Offense-Sprung',invalidator:'Red-Zone-Touches steigen klar'}]},
  [norm('Courtland Sutton')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'pass_offense_redzone',dir:0,strength:1,confidence:.9,display:true,causal:'Sutton bleibt ein bewährtes Red-Zone-Ziel in einer passfreudigen Denver-Offense und kann als WR2/3 weiter stabile Wochen liefern',invalidator:'Red-Zone-Targets oder Route-Rate fallen klar'},{kind:'waddle_target_ceiling',dir:0,strength:1,confidence:.94,displayRisk:true,causal:'Jaylen Waddle dürfte Target-Alpha werden; Suttons 2025-Fantasyfinish übertraf seine per-route Nutzung und reduziert den sicheren Ceiling',invalidator:'Sutton hält First-Read-/Target-Anteil trotz Waddle'}]},
  [norm('Chris Godwin')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'late2025_efficiency',dir:0,strength:1,confidence:.89,display:true,causal:'Nach voller Rückkehr Weeks 13-18 wieder 1,88 YPRR und WR32-Punkte/Spiel; bei gesunder Rolle besitzt Godwin noch brauchbaren WR3/Flex-Wert',invalidator:'Route-/Target-Effizienz fällt trotz Gesundheit'},{kind:'age_injury_ceiling',dir:0,strength:1,confidence:.93,displayRisk:true,causal:'Zwei verletzungsgeprägte Jahre und Age-30 reduzieren Bankability und früheren Elite-Ceiling erheblich',invalidator:'volle Saison plus Rückkehr zu hohem Target-Anteil'}]},
  [norm('Jakobi Meyers')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'possession_target_floor',dir:0,strength:1,confidence:.92,display:true,causal:'Nach Jacksonville-Wechsel hielt Meyers selbst mit BTJ/Washington rund 23% Targets und 27% First Reads; verlässlicher WR3/Flex-Floor',invalidator:'Target Share fällt deutlich'},{kind:'qb_ceiling_dependency',dir:0,strength:1,confidence:.84,displayRisk:true,causal:'Sein Ceiling hängt daran, dass Trevor Lawrence den späten 2025-Effizienzsprung bestätigt; Big-Play-Profil bleibt begrenzter',invalidator:'Lawrence bleibt überdurchschnittlich und Meyers gewinnt Red-Zone-Volumen'}]},
  [norm('Chris Rodriguez Jr.')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'early_down_efficiency',dir:0,strength:1,confidence:.9,display:true,causal:'2025 als Starter 12,7 Touches/57,7 Yards und starke Missed-Tackle/YAC-Werte; als Coen-vertrauter Early-Down-Back realer Late-Round-Pfad',invalidator:'Tuten dominiert Early Downs klar'},{kind:'receiving_health_cap',dir:0,strength:1,confidence:.92,displayRisk:true,causal:'Nur vier Targets 2025 und aktueller Foot-Ramp begrenzen Half-PPR-Ceiling und sofortige Einsatzsicherheit',invalidator:'volle Gesundheit plus Passing-Down-Arbeit'}]},
  [norm('Aaron Jones')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'receiving_flex_role',dir:0,strength:1,confidence:.88,display:true,causal:'Jones bleibt als Receiving-Back effizient genug für PPR/Flex-Nutzen und dürfte Passing Downs vor Jordan Mason behalten',invalidator:'Route-/Target-Anteil fällt klar'},{kind:'age_durability_efficiency',dir:0,strength:1,confidence:.95,displayRisk:true,causal:'Age 32, fünf verpasste Spiele 2025 und schwache Early-Down-Effizienz machen Workhorse-/Saison-Ceiling fragil',invalidator:'volle Saison plus Effizienz-Rebound'}]},
  [norm("Wan'Dale Robinson")]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'target_earner_wr2',dir:0,strength:1,confidence:.92,display:true,causal:'2025 WR14-Punkte/Spiel mit 26,8% Targets/32,9% First Reads und mehr Downfield-Nutzung; Daboll-Verbindung erhält WR2/3-Pfad',invalidator:'Target Share fällt durch Tate/Ridley deutlich'},{kind:'qb_competition_ceiling',dir:0,strength:1,confidence:.86,displayRisk:true,causal:'Mehr Target-Konkurrenz und Cam-Ward-Entwicklung bestimmen, ob der 2025-Volumenpeak wiederholbar ist',invalidator:'Robinson bleibt klarer Top-2-Target-Earner bei gutem QB-Spiel'}]},
  [norm('Tyler Allgeier')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'touchdown_handcuff',dir:0,strength:1,confidence:.9,display:true,causal:'Acht TDs 2025 und klare Early-/Goal-Line-Fähigkeit geben Allgeier eigenständige Spike-Weeks plus starken Love-Handcuff-Pfad',invalidator:'Goal-Line-/RB2-Rolle fällt zurück'},{kind:'standalone_efficiency_cap',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Per-touch-Effizienz war 2025 unterdurchschnittlich; ohne TDs oder Love-Ausfall bleibt der Wochenfloor niedrig',invalidator:'Touch-Volumen steigt dauerhaft'}]},
  [norm('Deebo Samuel')]:{pos:'WR',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'yac_early_role',dir:0,strength:1,confidence:.88,display:true,causal:'Rückkehr nach San Francisco plus weiterhin starke YAC/Forced-Missed-Tackle-Werte geben einen frühen WR3-/Spike-Week-Pfad',invalidator:'WR2-Rolle fällt an Stribling oder Target Share sinkt'},{kind:'efficiency_decline',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'2025 fielen YPRR/First-Down-per-route trotz hoher Target Share ab; Mike Evans und Konkurrenz begrenzen den sicheren Ceiling',invalidator:'per-route Effizienz und Downfield-Rolle erholen sich klar'}]},
  [norm('Kaleb Johnson')]:{pos:'RB',expiresAt:Date.parse('2026-09-08T12:00:00Z'),components:[{kind:'gb_opportunity',dir:1,strength:1.6,confidence:.96,display:true,causal:'Green Bay hat Johnson nach Jacobs’ Exempt-List-Platzierung per Trade geholt; hinter Jacobs stehen aktuell Lloyd, Johnson und Chris Brooks, wodurch Johnson einen realen frühen Rollen-/Contingent-Pfad erhält',invalidator:'Jacobs kehrt sofort zurück und Johnson bleibt klar hinter Lloyd/Brooks ohne relevante Touches'}]},
  [norm('MarShawn Lloyd')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'explosive_contingent_back',dir:0,strength:1,confidence:.91,display:true,causal:'Starker Camp/Preseason und explosives Collegeprofil geben Standalone- plus unmittelbaren RB2-Upside-Pfad bei Jacobs-Ausfall',invalidator:'verliert klare RB2-/Change-of-pace-Rolle'},{kind:'durability_role',dir:0,strength:1,confidence:.9,displayRisk:true,causal:'Bisherige Availability bleibt die zentrale Unsicherheit; ohne Jacobs-Ausfall muss eigenständiges Volumen erst bewiesen werden',invalidator:'mehrwöchig stabile Rolle und Gesundheit'}]},
  [norm('Ray Davis')]:{pos:'RB',expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'cook_handcuff_efficiency',dir:0,strength:1,confidence:.9,display:true,causal:'In vier Spielen mit zweistelligen Carries im NFL-Sample rund 94 Rushing-Yards/Spiel bei 5,6 YPC; bei Cook-Ausfall unmittelbarer Volumen-/RB2-Pfad',invalidator:'verliert klare Early-Down-Backup-Rolle'},{kind:'standalone_passing_cap',dir:0,strength:1,confidence:.86,displayRisk:true,causal:'Bei gesundem Cook ist die Wochenrolle klein und Ty Johnson kann Passing Downs abziehen; primär Contingent-Stash',invalidator:'regelmäßige eigenständige 8-10+ Touch-Rolle'}]},
  [norm("Tyler Warren")]:{pos:"TE",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Rookie-TE mit unmittelbarem Receiving-Ceiling; Draftkapital und projizierte Route-Beteiligung geben ihm einen realen TE1-Pfad",invalidator:"Rookie-Anpassung oder geringere Route-Beteiligung"}]},
  [norm("Emeka Egbuka")]:{pos:"WR",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Polierter Rookie-Receiver mit Inside/Outside-Flexibilität und frühem Target-Pfad; Profil trägt sowohl Floor als auch Year-1-Upside",invalidator:"Target-Konkurrenz begrenzt frühes Volumen"}]},
  [norm("Tetairoa McMillan")]:{pos:"WR",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Großes Alpha-Profil mit starker Contested-Catch- und Downfield-Upside; kann früh eine dominante Team-Target-Rolle übernehmen",invalidator:"Rookie-Effizienz oder Quarterback-Spiel begrenzt Ceiling"}]},
  [norm("Cam Skattebo")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Kontaktstarker Rookie mit Three-Down-Fähigkeiten und Receiving-Nutzen; bei wachsender Rolle klarer Upside-Pfad",invalidator:"Backfield-Aufteilung hält Touch-Volumen niedrig"}]},
  [norm("Jayden Daniels")]:{pos:"QB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Elite-Fantasyprofil durch Rushing-Floor plus explosives Passing; besitzt wöchentliches Overall-QB1-Ceiling",invalidator:"Rushing-Volumen oder Passing-Effizienz fällt zurück"}]},
  [norm("TreVeyon Henderson")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Explosiver Rookie mit Receiving-Fähigkeit und Big-Play-Ceiling; zusätzliche Rolle kann schnell Fantasy-Wert freisetzen",invalidator:"Backfield-Split begrenzt frühe Touches"}]},
  [norm("Jadarian Price")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Athletischer Upside-Back mit Wert über Explosivität und möglicher Rollenexpansion; interessant sobald Touch-Anteil steigt",invalidator:"Depth-Chart-Rolle bleibt zu klein"}]},
  [norm("Jalen Hurts")]:{pos:"QB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Elite-Fantasy-Floor durch Goal-Line- und Rushing-Nutzung bei gleichzeitig starkem Passing-Umfeld",invalidator:"Rushing-TD-Anteil oder Designed Runs sinken deutlich"}]},
  [norm("Rhamondre Stevenson")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Bewährter NFL-Back mit Receiving-Kompetenz und möglichem volumenbasiertem RB2-Pfad",invalidator:"Backfield-Konkurrenz reduziert Early-Down- oder Passing-Down-Anteil"}]},
  [norm("Justin Herbert")]:{pos:"QB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Elite-Arm-Talent mit hohem Effizienz-Ceiling; zusätzliche Passlautstärke eröffnet klaren QB1-Upside-Pfad",invalidator:"Offense bleibt volumenarm"}]},
  [norm("Trevor Lawrence")]:{pos:"QB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Athletisches QB-Profil mit Rushing-Zusatz und Rebound-Potenzial bei stabilerer Offensive",invalidator:"Effizienz und Sack-/Turnover-Probleme bleiben bestehen"}]},
  [norm("Dak Prescott")]:{pos:"QB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Bewährter High-Volume-Passer mit starkem wöchentlichem Ceiling in einer passfreundlichen Offense",invalidator:"Gesundheit oder Passing-Volumen fällt zurück"}]},
  [norm("Brock Purdy")]:{pos:"QB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Effizienter Distributor in einer YAC-starken Offense; Umfeld ermöglicht hohe TD- und Effizienzwochen",invalidator:"Volumen oder Supporting Cast limitiert Ceiling"}]},
  [norm("Chuba Hubbard")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Bewährter Volumen-Back mit brauchbarer Receiving-Rolle; stabile Touches tragen einen RB2-Floor",invalidator:"Backfield-Konkurrenz reduziert Snap- und Goal-Line-Anteil"}]},
  [norm("Jaxson Dart")]:{pos:"QB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Mobiler junger Quarterback mit Fantasy-Upside über Rushing und vertikale Aggressivität",invalidator:"Startstatus oder Passing-Konstanz begrenzt Nutzbarkeit"}]},
  [norm("RJ Harvey")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Explosiver Rookie mit Receiving-Profil und Raumgewinn-Upside; Rollenwachstum kann schnell Fantasy-Wert schaffen",invalidator:"Committee begrenzt Touches"}]},
  [norm("Patrick Mahomes")]:{pos:"QB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Elite-Passer mit hohem TD- und Playmaking-Ceiling; Talent hält Overall-QB1-Ausreißer jederzeit offen",invalidator:"Rushing-Floor und reguläres Saisonvolumen begrenzen Fantasy-Abstand"}]},
  [norm("Bo Nix")]:{pos:"QB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Dual-Threat-Floor durch Rushing plus strukturierte Passing-Offense; Entwicklung kann weiteres QB1-Ceiling öffnen",invalidator:"Passing-Effizienz stagniert oder Rushing sinkt"}]},
  [norm("Alec Pierce")]:{pos:"WR",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Vertikaler Big-Play-Receiver mit hoher Air-Yard-Upside; wenige Treffer können Wochen entscheiden",invalidator:"Target-Volumen bleibt volatil"}]},
  [norm("Michael Wilson")]:{pos:"WR",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Großer Outside-Receiver mit Red-Zone- und Downfield-Pfad; zusätzliche Targets geben flex-relevante Upside",invalidator:"Target-Konkurrenz hält Volumen niedrig"}]},
  [norm("KC Concepcion")]:{pos:"WR",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Dynamisches Rookie-YAC-Profil mit vielseitiger Nutzung; schematische Touches eröffnen Breakout-Upside",invalidator:"Rookie-Rolle bleibt gadgetlastig oder volumenarm"}]},
  [norm("Makai Lemon")]:{pos:"WR",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Produktiver junger Receiver mit Separation- und YAC-Potenzial; wachsender Target-Anteil bietet späte Upside",invalidator:"NFL-Rolle entwickelt sich langsamer als erwartet"}]},
  [norm("Jonah Coleman")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Kompakter Runner mit Kontaktbalance und Receiving-Nutzen; kann bei Rollenöffnung mehrere Downs spielen",invalidator:"Depth Chart verhindert ausreichendes Volumen"}]},
  [norm("Dylan Sampson")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Explosiver Speed-Back mit Big-Play- und Receiving-Potenzial; zusätzliche Touches haben überproportionales Ceiling",invalidator:"kleine Rolle und Passprotection begrenzen Einsatz"}]},
  [norm("Hunter Henry")]:{pos:"TE",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Bewährter Route-Running-TE mit Red-Zone-Nutzen; stabile Beteiligung bietet streambaren TE1-Pfad",invalidator:"Target-Konkurrenz drückt Wochenvolumen"}]},
  [norm("Brian Robinson")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Bewährter Early-Down-Runner mit Goal-Line-Pfad; Volumen kann einen stabilen RB2/3-Floor tragen",invalidator:"Passing-Down-Anteil und Backfield-Konkurrenz deckeln Ceiling"}]},
  [norm("Braelon Allen")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Power-Back mit Goal-Line-Profil und erheblichem Contingent-Ceiling bei größerer Rolle",invalidator:"eigenständige Wochenrolle bleibt klein"}]},
  [norm("Alvin Kamara")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Elite-Receiving-Historie gibt weiterhin Half-PPR-Floor und volumenbasierten Starter-Pfad",invalidator:"Alter, Effizienz oder reduzierte Touches drücken Ceiling"}]},
  [norm("Tyrone Tracy")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Explosiver ehemaliger Receiver mit natürlichem Passing-Game-Nutzen und Big-Play-Potenzial",invalidator:"Backfield-Konkurrenz begrenzt Early-Down-Volumen"}]},
  [norm("Emmett Johnson")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Vielseitiger Rookie-Back mit Receiving-Fähigkeit und möglichem Three-Down-Entwicklungspfad",invalidator:"Depth Chart verhindert frühe Rolle"}]},
  [norm("Kaelon Black")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Athletischer Upside-Back mit möglichem Contingent-Wert; bei klarer Rollenöffnung interessant",invalidator:"geringe gesicherte Wochenrolle"}]},
  [norm("Nicholas Singleton")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Explosives Power-Speed-Profil mit Receiving-Fähigkeit und hohem Touch-Ceiling",invalidator:"Rookie-Rotation oder inkonstante Vision begrenzt Volumen"}]},
  [norm("Kaleb Johnson")]:{pos:"RB",expiresAt:Date.parse('2026-09-02T12:00:00Z'),components:[{kind:'individual_context',dir:0,strength:1,confidence:.82,display:true,causal:"Produktiver Zone-Runner mit Größe und Workhorse-Profil; bei Lead-Rolle klarer volumenbasierter Upside-Pfad",invalidator:"Depth Chart oder Passing-Down-Rolle begrenzt Touches"}]},
};
function researchResidualCap(current){if(current<=30)return 1.5;if(current<=70)return 2.0;if(current<=110)return 2.6;return 3.2}
function researchPricingFactor(state){return state==='POSSIBLY_UNPRICED'?1:state==='PARTLY_PRICED'?.62:state==='LIKELY_PRICED'?.28:.45}
function structuredResidualComponents(p,cutoff=Infinity){
  const now=Date.now(),out=[];
  for(const e of actionableResearchEvents(p,cutoff)){
    const q=e?.payload?.residual||e?.payload?.residualSignal;
    if(!q||typeof q!=='object')continue;
    const expires=Number(q.expiresAt||e?.payload?.expiresAt||0);if(expires&&expires<now)continue;
    const dir=String(q.direction||'').toLowerCase();
    const d=dir==='up'||dir==='positive'||Number(q.direction)>0?1:dir==='down'||dir==='negative'||Number(q.direction)<0?-1:0;
    const strength=clamp(Number(q.strength??q.magnitude??0),0,1),confidence=clamp(Number(q.confidence??e.confidence??0),0,1);
    if(!d||strength<=0||confidence<.55||!String(q.causalPath||e.thesisPath||'').trim()||!String(q.invalidator||'').trim())continue;
    out.push({kind:String(q.kind||e.evidenceType||'structured'),dir:d,strength,confidence,pricing:String(q.pricing||'PARTLY_PRICED').toUpperCase(),causal:String(q.causalPath||e.thesisPath),invalidator:String(q.invalidator),source:'cache'});
  }
  return out;
}
function researchResidualShadow(p,r,a,current,cutoff=Infinity){
  const now=Date.now(),prior=RESEARCH_RESIDUAL_PRIORS[norm(p.name)],priorExpiry=Number(prior?.expiresAt||RESEARCH_PRIOR_EXPIRY);
  const components=[];
  if(prior&&prior.pos===p.pos&&now<priorExpiry)components.push(...prior.components.map(x=>({...x,source:'2026-prior'})));
  components.push(...structuredResidualComponents(p,cutoff));
  if(!components.length)return{model:RESEARCH_RESIDUAL_MODEL_VERSION,delta:0,active:false,displayActive:false,components:[],expired:Boolean(prior&&now>=priorExpiry)};
  let raw=0;const used=[];
  for(const c of components){
    let pricing=researchPricingFactor(c.pricing);
    if(Number.isFinite(a)&&Number.isFinite(r?.rank)){
      const gap=a-r.rank; // +gap: market is cheaper/later than selected panel.
      const marketAdj=clamp(gap/50,-.20,.20);
      pricing=clamp(pricing+(c.dir>0?marketAdj:-marketAdj),.12,1.10);
    }
    // Current Sleeper injury status can reinforce downside and suppress bullish priors,
    // but never manufacture an injury thesis on its own.
    let statusAdj=1;
    if(p.injury&&c.dir>0)statusAdj=.70;
    if(p.injury&&c.dir<0&&/injury|decline|recurrence/i.test(c.kind))statusAdj=1.12;
    const contribution=c.dir*c.strength*c.confidence*pricing*statusAdj;
    raw+=contribution;used.push({...c,pricingFactor:Number(pricing.toFixed(3)),contribution:Number(contribution.toFixed(3))});
  }
  const cap=researchResidualCap(current),delta=clamp(raw*3.0,-cap,cap);
  return{model:RESEARCH_RESIDUAL_MODEL_VERSION,delta:Number(delta.toFixed(2)),raw:Number(raw.toFixed(3)),cap,active:Math.abs(delta)>=.05,displayActive:used.some(x=>x.display===true),components:used,expiresAt:prior?priorExpiry:null};
}
function assignResearchShadowScores(rows,current){
  const clones=rows.map(x=>({...x,reasons:[...(x.reasons||[])],rawScore:x.rawScore+Number(x.researchResidual?.delta||0)}));
  applyPlayerQualitySafetyGate(clones,current);normalizeCoachScores(clones);
  clones.sort((a,b)=>b.score-a.score||b.rawScore-a.rawScore||a.r.rank-b.r.rank);
  const map=new Map(clones.map((x,i)=>[norm(x.p.name),{score:x.score,rawScore:x.rawScore,rank:i+1}]));
  for(const x of rows){const z=map.get(norm(x.p.name));x.shadowScore=z?.score??x.score;x.shadowRawScore=z?.rawScore??x.rawScore;x.shadowRank=z?.rank??null}
}
function positionPathCandidates(scored,pos,limit){
  // Position paths are availability/quality ladders, not a second Coach ranking.
  // Do not let late-QB/TE need penalties, Return timing or roster utility promote
  // deep positional options over materially better panel-ranked starters.
  return scored.filter(x=>x.p.pos===pos).slice().sort((a,b)=>{
    const ap=Number.isFinite(a.r?.posRank)?a.r.posRank:Infinity;
    const bp=Number.isFinite(b.r?.posRank)?b.r.posRank:Infinity;
    if(ap!==bp)return ap-bp;
    const ar=Number.isFinite(a.r?.rank)?a.r.rank:Infinity;
    const br=Number.isFinite(b.r?.rank)?b.r.rank:Infinity;
    if(ar!==br)return ar-br;
    const aa=Number.isFinite(a.a)?a.a:Infinity;
    const ba=Number.isFinite(b.a)?b.a:Infinity;
    if(aa!==ba)return aa-ba;
    return (b.score??-999)-(a.score??-999);
  }).slice(0,limit);
}
function positionDecisionPath(state,scored,current,next){
  const out=[];
  if(state.counts.QB===0){
    const q=positionPathCandidates(scored,'QB',4);
    if(q.length)out.push(`QB-Pfad: ${q.map(x=>`${x.p.name} (${actionDisplayLabel(x)})`).join(' → ')}`);
  }
  if(state.counts.TE===0){
    const t=positionPathCandidates(scored,'TE',3);
    if(t.length)out.push(`TE-Pfad: ${t.map(x=>`${x.p.name} (${actionDisplayLabel(x)})`).join(' → ')}`);
  }
  const r=scored.filter(x=>x.p.pos==='RB').slice(0,5);
  if(current>=81&&r.length)out.push(`Late-RB-Pfad: ${r.map(x=>x.p.name).join(' / ')}`);
  return out;
}

async function refresh(){
  persist();
  const surface=activeDraftSurface(),id=resolveActiveDraftId();
  if(!id)throw new Error(surface==='live'?'LIVE-Draft-ID fehlt.':'Draft-ID fehlt.');
  setAnalysisBusy(true);
  els.draftStatus.textContent='Aktualisiere Sleeper … Snapshot-Kopie ist bis zum Abschluss gesperrt.';
  try{
    const fetched=await fetchDraftFresh(id),draft=fetched.draft,players=fetched.players,mode=surface==='live'?'live':els.draftMode.value,strategy=els.strategyMode.value,stress=els.stressMode.value,cutoff=Number(els.replayCutoff.value),preview=livePreviewActive&&mode==='live',previewCutoff=Number(els.livePreviewCutoff?.value),picks=(preview&&Number.isFinite(previewCutoff)&&previewCutoff>=0?fetched.picks.filter(p=>Number(p.pick_no)<=previewCutoff):(mode==='replay'&&Number.isFinite(cutoff)&&cutoff>=0?fetched.picks.filter(p=>Number(p.pick_no)<=cutoff):fetched.picks)),
      teams=Number(draft.settings?.teams||10),
      rounds=Number(draft.settings?.rounds||15),
      map=resolvedManagerMap(mode,els.season.value,teams,els.managerMap.value),
      slot=Number(els.slot.value),
      liveGuard=surface==='live'?validateCanonicalLiveDraft({id,season:els.season.value,teams,rounds,slot}):{ok:true,errors:[]},
      total=teams*rounds,
      current=Math.min(picks.length+1,total),
      next=nextOwn(current,teams,slot,total),
      liveGuardMessage=!liveGuard.ok?`LIVE-Draft blockiert: ${liveGuard.errors.join(', ')} stimmen nicht mit 2026/10 Teams/15 Runden/Slot 9 überein.`:'',
      returnPick=next===current?nextOwn(current+1,teams,slot,total):next,
      mine=picks.filter(p=>Number(p.draft_slot)===slot).sort((a,b)=>a.pick_no-b.pick_no),
      drafted=new Set(picks.map(p=>String(p.player_id))),
      fingerprint=snapshotFingerprint(id,picks,slot),
      analysisFingerprint=`${fingerprint}|${currentExpertProfile()}|${strategy}|${APP_VERSION}`,
      duplicateSnapshot=analysisFingerprint===lastAnalysisFingerprint,
      tier=speedTier(current,next);

    const allAvailable=Object.entries(players)
      .filter(([pid,p])=>!drafted.has(pid)&&['QB','RB','WR','TE'].includes(p.position)&&p.active!==false&&p.full_name)
      .map(([pid,p])=>({id:pid,name:p.full_name,pos:p.position,team:p.team||'FA',searchRank:Number(p.search_rank),injury:p.injury_status||null,bye:p.bye_week||null,yearsExp:Number.isFinite(Number(p.years_exp))?Number(p.years_exp):null}));

    const rankedAvailable=allAvailable
      .map(p=>({p,r:rankFor(p.name,p.pos)}))
      .filter(x=>x.r&&panelSelectable(x.r.panelId))
      .sort((a,b)=>a.r.rank-b.r.rank||(a.p.searchRank||9999)-(b.p.searchRank||9999))
      .map(x=>x.p);

    const diagnosticAvailable=allAvailable
      .slice()
      .sort((a,b)=>(a.searchRank||9999)-(b.searchRank||9999))
      .slice(0,25);

    if(liveGuardMessage)throw new Error(liveGuardMessage);
    if(mode==='live')applyPendingLiveManagerModesAtPick(current);
    rebuildLiveManagerAdaptation({mode,picks,players,map,current,modeText:els.managerMap.value});
    if(mode==='live')renderLiveManagerModeStatus();

    const state=rosterState(mine,players,current);
    // No player-specific blacklist: all selected-panel candidates remain eligible.
    let scored=rankedAvailable.map(p=>({p,...scoreCandidate(p,current,returnPick,state,rankedAvailable,strategy),stateCounts:{...state.counts}})).filter(x=>x.r&&!x.userStrategyExcluded);
    const referenceBalanced=(mode!=='live'&&strategy==='progressive')?rankedAvailable.map(p=>({p,...scoreCandidate(p,current,returnPick,state,rankedAvailable,'balanced'),stateCounts:{...state.counts}})).filter(x=>x.r&&!x.userStrategyExcluded):null;
    const returnCtx={current,next:returnPick,picks,players,teams,map,rankedAvailable,mode,userSlot:slot};
    const returnRuns=mode==='live'?300:900;
    const rv2=Number.isFinite(returnPick)&&returnPick>current?simulateReturnV2(returnCtx,stress,returnRuns):null;
    for(const x of scored){
      x.intel=liveIntel(x.p,current,returnPick,picks,players,teams,mode,map,stress);
      const v2=rv2?.players?.[norm(x.p.name)];
      if(v2){x.ret=v2.ret;x.returnConfidence=v2.confidence;x.topRisk=v2.topRisk;if(v2.topRisk)x.reasons.push(`Top-Risiko: ${v2.topRisk.label} ${Math.round(v2.topRisk.prob*100)}%`);}
      else{x.ret=adjustedReturn(x.ret,x.intel);x.returnConfidence=returnConfidence(x.ret,x.intel,mode,Number.isFinite(x.a));}
      applyResolvedReturnScore(x,current,strategy);
      x.loss=lossIfGone(x);x.action=actionLabel(x);
      if(mode==='live'&&x.intel.mods.length)x.reasons.push(`Manager-Kontext: ${x.intel.mods.join(', ')}`);
      x.reasons.push(`Loss if gone: ${x.loss}`);
    }
    if(referenceBalanced){for(const x of referenceBalanced){const v2=rv2?.players?.[norm(x.p.name)];x.ret=v2?v2.ret:adjustedReturn(x.ret,liveIntel(x.p,current,returnPick,picks,players,teams,mode,map,stress));applyResolvedReturnScore(x,current,'balanced');}}
    if(!preview){resolveReturnValidation(id,picks);resolveDecisionFixtures(id,picks);freezeReturnValidation(id,current,returnPick,rv2,rankedAvailable,slot);}
    els.modeStatus.className=`notice ${mode==='live'&&!Object.keys(map).length?'warn':'ok'}`;els.modeStatus.textContent=modeStatusText(mode,map);
    const boardTop=scored.slice().sort((x,y)=>x.r.rank-y.r.rank).slice(0,12).filter(x=>x.ret!=null);
    const sortedReturns=boardTop.map(x=>x.ret).sort((x,y)=>x-y);
    const medianReturn=sortedReturns.length?sortedReturns[Math.floor(sortedReturns.length/2)]:null;
    if(medianReturn!=null)for(const x of scored){
      if(x.ret==null)continue;
      const rel=clamp((medianReturn-x.ret)*4,-2,2);
      x.rawScore+=rel;
      if(Math.abs(rel)>=1.5)x.reasons.push(rel>0?'Dringlicher als Board':'Mehr Wartepotenzial als Board');
    }
    if(referenceBalanced){
      const refBoard=referenceBalanced.slice().sort((x,y)=>x.r.rank-y.r.rank).slice(0,12).filter(x=>x.ret!=null);
      const refReturns=refBoard.map(x=>x.ret).sort((x,y)=>x-y),refMedian=refReturns.length?refReturns[Math.floor(refReturns.length/2)]:null;
      if(refMedian!=null)for(const x of referenceBalanced){if(x.ret==null)continue;x.rawScore+=clamp((refMedian-x.ret)*4,-2,2);}
    }
    // Counterfactual Research Residual v2 is computed in parallel and never mutates
    // the live Coach score in rc4.18. This preserves a clean prospective baseline.
    assignResearchShadowScores(scored,current);
    const valueSafety=applyPlayerQualitySafetyGate(scored,current);
    normalizeCoachScores(scored);
    if(referenceBalanced){
      applyPlayerQualitySafetyGate(referenceBalanced,current);
      normalizeCoachScores(referenceBalanced);
      const bm=new Map(referenceBalanced.map(x=>[norm(x.p.name),x.score]));
      for(const x of scored)x.balancedScore=bm.get(norm(x.p.name));
    }
    els.strategyStatus.className='notice ok';els.strategyStatus.textContent=strategyStatusText(strategy);
    scored.sort((x,y)=>y.score-x.score||y.rawScore-x.rawScore||x.r.rank-y.r.rank);
    scored=applyTurnPortfolioOrdering(scored,current,returnPick);

    const draftComplete=(!preview&&String(draft.status||'').toLowerCase()==='complete')||picks.length>=total;
    lastEmergencyQueueText=draftComplete?'':buildEmergencyQueueText(scored,state,current,id);
    if(els.queueBtn)els.queueBtn.disabled=!lastEmergencyQueueText;
    if(draftComplete){
      els.favoritesBlock.innerHTML='<div class="favorite-box"><b>Draft abgeschlossen</b><div class="tiny">Keine Live-Empfehlungen mehr. Mock Review und Snapshot bleiben verfügbar.</div></div>';
      els.coachList.innerHTML='';
      els.teamSummary.innerHTML=Object.entries(state.counts).map(([p,n])=>`<div class="summary-item"><b>${n}</b><span>${p}</span></div>`).join('')+`<div class="summary-item"><b>✓</b><span>Fertig</span></div>`;
    }else renderCoach(scored,state,current,returnPick);
    renderFpHandoff(id,draftComplete);
    let season=null,seasonRows=null,seasonAvailable=null;
    if(draftComplete){try{
      season=await fetchSeasonLeagueState(draft);seasonRows=seasonRosterRows(season,players,mine);seasonAvailable=seasonAvailablePlayers(season,players);
      // Season FA is a live ownership surface. A zero result is not a valid quiet baseline:
      // it usually means ownership/player-id mapping failed or the panel join collapsed.
      // Fail closed instead of rendering “0 gerankte Free Agents” as HOLD.
      if(season?.ok&&Array.isArray(seasonAvailable)&&seasonAvailable.length===0){
        season={...season,ok:false,reason:'SEASON_FA_POOL_ZERO_INVALID'};seasonRows=null;seasonAvailable=null;
      }
    }catch(e){season={ok:false,reason:e?.message||String(e)};}}
    if(seasonRows){
      renderRosterWorkspace(mine,players,current,draftComplete);
      const counts=postDraftRosterCounts(seasonRows);els.rosterStatus.className='notice ok';els.rosterStatus.textContent='LIVE Sleeper-Kader · '+seasonRows.length+' Spieler · Source of Truth: League-State · Reserve/IR '+seasonRows.filter(x=>x.seasonStatus==='RESERVE').length+' · keine automatische Transaktion.';
      els.rosterSummary.innerHTML=Object.entries(counts).filter(([,n])=>n).map(([pos,n])=>'<div class="summary-item"><b>'+n+'</b><span>'+pos+'</span></div>').join('');
      els.rosterList.innerHTML=seasonLineupHtml(seasonRows,season);
      renderRosterBenchAudit(seasonRows,players,current,draftComplete);renderRosterFaAudit(seasonRows,seasonAvailable||[],draftComplete);
    }else{renderRosterWorkspace(mine,players,current,draftComplete);if(draftComplete){lastPostDraftPairs=[];if(els.rosterFaStatus){els.rosterFaStatus.className='notice bad';els.rosterFaStatus.textContent='Season FA Sync FAIL-CLOSED · '+esc(season?.reason||'League-State nicht verfügbar')+' · kein FA/HOLD-Urteil aus Draft-Verfügbarkeit.';}if(els.rosterFaList)els.rosterFaList.innerHTML='<div class="notice bad"><b>FA-POOL NICHT VALIDIERT</b> · Live Sleeper Ownership/FA-Pool muss erfolgreich geladen werden, bevor Add/Drop bewertet wird.</div>';}else renderRosterFaAudit(mine.map(pk=>{const p=pinfo(String(pk.player_id),pk.metadata,players),r=rankFor(p.name,p.pos),a=adpFor(p.name);return{pk,p,r,a}}),rankedAvailable,draftComplete);if(draftComplete&&els.rosterStatus){els.rosterStatus.className='notice warn';els.rosterStatus.textContent='Season Sync FAIL-CLOSED · '+esc(season?.reason||'League-State nicht verfügbar')+' · Draftkader nur historische Baseline; keine FA-Aktion freigegeben.';}}
    await renderTradeWorkspace(picks,players,slot,teams,draftComplete);
    renderWaiverWorkspace(draftComplete);
    renderSeasonActionBoard(draftComplete);
    renderMockReview(mine,players);

    const best=scored[0]?.score??0,
      favorites=scored.slice(0,5),
      snapshotCandidates=visibleCoachCandidates(scored),
      snapshotLimit=els.snapshotMode.value==='full'?40:25,
      availableSnapshot=scored.slice().sort((a,b)=>a.r.rank-b.r.rank).slice(0,snapshotLimit),
      usedPanelIds=[...new Set(['QB','RB','WR','TE'].map(panelFor).filter(Boolean))],
      rankedCounts=usedPanelIds.map(pid=>`${panels[pid]?.name||pid}: ${Object.keys(panelRanks[pid]||{}).length}`).join(' · '),
      rankingUpdated=Number(store.get('v7_lastRankingUpdate',0)),
      rankingStamp=rankingUpdated?new Date(rankingUpdated).toLocaleString('de-DE'):'unbekannt',
      adpStamp=adpMeta.updated?new Date(adpMeta.updated).toLocaleString('de-DE'):'nicht geladen';

    const researchCandidates=scored.filter((x,i)=>{
      const marketGap=Number.isFinite(x.a)?Math.abs(x.a-x.r.rank):0;
      const lateRb=x.p.pos==='RB'&&x.r.rank>=45&&x.r.rank<=140;
      return i<12&&(x.p.injury||x.r.sd>=8||marketGap>=8)||lateRb&&i<45;
    }).slice(0,12).map(x=>{
      const flags=[];
      if(x.p.injury)flags.push(`Injury ${x.p.injury}`);
      if(x.r.sd>=8)flags.push(`Expertenstreuung ${x.r.sd.toFixed(1)}`);
      if(Number.isFinite(x.a)&&Math.abs(x.a-x.r.rank)>=8)flags.push(`Panel/ADP Gap ${Math.round(x.a-x.r.rank)}`);
      if(x.p.pos==='RB'&&x.r.rank>=45)flags.push('Late-RB/Upside prüfen');
      return{x,flags};
    });

    const expertHealth=desiredExpertPoolHealth();
    const expertMissing=expertHealth.rows.filter(x=>x.status!=='verified'&&x.status!=='stale-fallback');
    const expertDegraded=expertHealth.rows.filter(x=>x.status==='stale-fallback');
    const expertHealthSummary=`Gewünschter Expertenpool: ${expertHealth.verified}/${expertHealth.total} aktuell verifiziert${expertHealth.stale?` · ${expertHealth.stale} stale fallback`:''}${expertMissing.length?` · fehlt: ${expertMissing.map(x=>`${x.name}${x.error?` (${x.error})`:''}`).join(', ')}`:''}`;
    const expertHealthDetails=expertHealth.rows.map(expertHealthDetailLine);
    const panelHealthLines=['QB','RB','WR','TE'].map(effectivePanelHealthLine);
    const activeHealth=activePanelHealthState();

    const lines=[
      '===== SLEEPER DRAFT SNAPSHOT =====',
      `App-Version: ${APP_VERSION}`,
      `Draft-ID: ${id}`,
      `Status: ${draft.status}`,
      `Teams: ${teams} | Runden: ${rounds} | Mein Slot: ${slot}`,
      `Aktueller Pick: ${current}`,
      `Mein nächster Pick: ${next??'keiner'} | Picks bis dahin: ${next==null?'–':next-current}`,
      `Return-Modell: Folgepick ${returnPick??'keiner'}${returnPick!=null?` | ${rv2?.slots?.length??Math.max(0,returnPick-current-1)} gegnerische Picks bis dahin`:''}`,
      `Snapshot-Fingerprint: ${fingerprint} | Analyse-Profil: ${currentExpertProfile()} | ${duplicateSnapshot?'DUPLIKAT/UNVERÄNDERT':'NEU'}`,
      `Live-Speed: ${tier.label} | Analysebudget ${tier.budget}s`,
      ...(preview?[`LIVE-PREVIEW: READ-ONLY · Cutoff ${previewCutoff} · keine Validierungs-Fixtures geschrieben`]:[]), 
      '',
      'DATENSTATUS',
      `Verwendete Panels: ${usedPanelIds.map(pid=>panels[pid]?.name||pid).join(' / ')||'FEHLT'}`,
      `Geladene Panel-Spieler: ${rankedCounts||'FEHLT'}`,
      `Verifizierte Einzelrankings: ${usedPanelIds.map(panelIndividualVerificationLine).join(' · ')||'FEHLT'}`,
      expertHealthSummary,
      `Expertenpool-Details: ${expertHealthDetails.join(' | ')}`,
      `Panel-Health: ${activeHealth.degraded?'DEGRADED':'OK'} · ${panelHealthLines.join(' · ')}`,
      `Expertenquelle: ${activePanelSourceSummary()}`,
      `Kandidatenpool: max. 230 ohne K/DST · QB 30 · RB 90 · WR 80 · TE 30 · Auswahl ausschließlich aus Expertenrankings`,
      `Overall-Ränge: Originalwerte inkl. K/DST-Einfluss; K/DST werden erst NACH der Ranking-Rekonstruktion aus dem Draftpool entfernt`,
      `Panel-Gewichte: ${activePanelWeightSummary()}`,
      `Coach-Modell: ${APP_VERSION} Return-v2 · Strategie ${strategyLabel(strategy)} · Modus ${mode} · Stress ${stressLabel(stress)} · Panel-first · Return + Gegnerroster + plausible Abnehmer${managerProfilesActive(mode,els.season.value,teams)?' + Manager-Layer':''} · Loss-if-Gone`,
      ...(mode==='live'?[`Manager-Live-Adaption: ${liveManagerDiagnostics()}`]:[]),
      ...(mode==='live'&&rv2?.collisions?(()=>{
        const b=Object.values(rv2.collisions).find(x=>norm(x.label)==='basti');
        return b?[`Basti Target Collision: ${Math.round(b.prob*100)}% · ${b.targets.slice(0,4).map(x=>`${x.name} ${Math.round(x.prob*100)}%`).join(' · ')}`]:[];
      })():[]),
      `Aktive Expertenquellen: ${activePanelSourceLines(usedPanelIds).join(' · ')||'KEINE'}`,
      `Panel-Stand: ${rankingStamp}`,
      `Sleeper-ADP: ${Object.keys(adp).length} | Quelle: ${adpMeta.source||'none'} | Stand: ${adpStamp}`,
      `Bewertbare verfügbare Spieler: ${scored.length}`,
      `Roster-Regel: max. 4 WR / 3 RB / 2 TE gleichzeitig startbar; das sind KEINE Draft-/Roster-Caps. Bench-Spieler dieser Positionen bleiben legal und können Value/Upside sein.`,
      `Ranking-Prinzip: keine spielerspezifische Blacklist; Panel-Qualität, Markt/Timing, Roster-/Championship-Utility und valide Evidenz entscheiden.`,
      `Snapshot-Guard: ${duplicateSnapshot?'DUPLIKAT/UNVERÄNDERT — wenn dieser Pick/Fingerprint im Chat bereits ausgewertet wurde, NICHT erneut analysieren; sofort einen aktuellen/neuen Snapshot anfordern.':'NEU — normal analysieren.'}`,
      '',
      `RESEARCH RESIDUAL SHADOW: ${RESEARCH_RESIDUAL_MODEL_VERSION} · NICHT live im Coach · statische Priors verfallen ${new Date(RESEARCH_PRIOR_EXPIRY).toLocaleDateString('de-DE')}`,
      ...scored.filter(x=>x.researchResidual?.active).slice().sort((a,b)=>Math.abs(b.researchResidual.delta)-Math.abs(a.researchResidual.delta)).slice(0,10).map(x=>`${x.p.name} — ${x.p.pos} | Shadow ${x.researchResidual.delta>0?'+':''}${x.researchResidual.delta.toFixed(2)} | Coach ${x.score} -> Shadow ${x.shadowScore} | Shadow-Rang ${x.shadowRank??'–'} | ${x.researchResidual.components.slice(0,2).map(c=>`${c.kind}:${c.contribution>0?'+':''}${c.contribution}`).join(' · ')}`),
      '',
      'BISHERIGE PICKS'
    ];

    if(picks.length){
      for(const pick of picks.slice().sort((a,b)=>a.pick_no-b.pick_no)){
        const p=pinfo(String(pick.player_id),pick.metadata,players);
        lines.push(`${pick.pick_no}. ${p.name} — ${p.pos}, ${p.team}${Number(pick.draft_slot)===slot?' [MEIN PICK]':''}`);
      }
    }else lines.push('Noch keine Picks.');

    lines.push('','MEIN TEAM');
    for(const pick of mine){
      const p=pinfo(String(pick.player_id),pick.metadata,players);
      lines.push(`${pick.pick_no}. ${p.name} — ${p.pos}, ${p.team}`);
    }
    if(!mine.length)lines.push('Noch keine Picks.');

    if(draftComplete){
      lines.push('', 'POST-DRAFT STATUS', 'DRAFT ABGESCHLOSSEN — keine Live-Pick-Entscheidung, keine Return-Prognose und keine Live-Research-Aufgabe mehr.', 'Der Snapshot dient nur noch der abgeschlossenen Board-/Roster-Dokumentation. Für Retrospektive/FA-Analyse den separaten Post-Draft-Workflow verwenden.');
    }else{
    lines.push('','LIVE-ENTSCHEIDUNG · BIS ZU 10 NÜTZLICHE KANDIDATEN');
    if(draftComplete){
      lines.push('DRAFT ABGESCHLOSSEN — keine Pick-Entscheidung und keine Return-Prognose mehr.');
    }else if(snapshotCandidates.length){
      snapshotCandidates.forEach((x,i)=>lines.push(`${i+1}. ${x.p.name} — ${x.p.pos}, ${x.p.team} | Coach ${x.score}${Number.isFinite(x.balancedScore)?` | v10-Ref ${x.balancedScore}`:''} | Panel ${x.r.rank.toFixed(1)} | ADP ${Number.isFinite(x.a)?x.a.toFixed(1):'FEHLT'} | Return ${x.ret!=null?Math.round(x.ret*100)+'%':'FEHLT'} | Return-Confidence ${x.returnConfidence}% | ${x.outsideNormalCut?'FALLBACK AUSSERHALB NORMAL-CUT · '+actionDisplayLabel(x)+' NUR KONTEXT':actionDisplayLabel(x)} | Loss ${x.loss}`));
    }else lines.push('KEINE — Panel-Zuordnung/Rankings prüfen.');

    lines.push('','DRAFT COACH TOP 8');
    if(draftComplete){
      lines.push('NICHT ANWENDBAR — Draft abgeschlossen. Verfügbare Spieler unten sind nur noch Post-Draft/FA-Kontext.');
    }else if(scored.length){
      scored.slice(0,8).forEach((x,i)=>{
        lines.push(`${i+1}. ${x.p.name} — ${x.p.pos}, ${x.p.team} | Coach ${x.score}${Number.isFinite(x.balancedScore)?` | v10-Ref ${x.balancedScore}`:''} | ${x.r.panel} ${x.r.rank.toFixed(1)} Tier ${x.r.tier||'–'} | ADP ${Number.isFinite(x.a)?x.a.toFixed(1):'FEHLT'} | Return ${x.ret!=null?Math.round(x.ret*100)+'%':'FEHLT'} | Confidence ${x.confidence}% | ${x.agree}`);
        lines.push(`   Einzelrankings: ${verifiedIndividualEntries(x.r).map(v=>`${v.expertName} ${v.reconstructed?'≈':'#'}${Math.round(v.rank)}${Number.isFinite(v.posRank)?` (${x.p.pos}${Math.round(v.posRank)})`:''}${v.reconstructed?` [rekonstr., ${v.anchors} Anker]`:''}`).join(' · ')||'KEINE VERIFIZIERT'}`);
      });
    }else lines.push('KEINE — keine verfügbaren Spieler konnten einem geladenen Panel-Ranking zugeordnet werden.');

    if(!scored.length){
      lines.push('','DIAGNOSE OHNE EXPERTENPANEL');
      lines.push('Kein verifiziertes Einzelranking verfügbar. Folgende Sleeper-Reihenfolge dient nur zur technischen Kontrolle, NICHT als Expertenbaseline:');
      diagnosticAvailable.forEach((p,i)=>lines.push(`${i+1}. ${p.name} — ${p.pos}, ${p.team} | Sleeper SearchRank ${Number.isFinite(p.searchRank)?p.searchRank:'–'} | ADP ${Number.isFinite(adp[norm(p.name)])?Number(adp[norm(p.name)]).toFixed(1):'FEHLT'}`));
    }

    lines.push('','RESEARCH-KANDIDATEN FÜR LIVE-ANALYSE');
    lines.push('Diese Spieler gezielt auf aktuelle Sleeper-/Breakout-/League-Winner-/Bust-Artikel, Camp-News, Rollenänderungen, Verletzungen und Depth Chart prüfen. Artikel sind Kontext; Expertenpanel bleibt Baseline.');
    if(researchCandidates.length){
      researchCandidates.forEach(({x,flags},i)=>{const replayEvidenceCutoff=(mode==='replay'&&Number.isFinite(cutoff)&&cutoff>1000000000000)?cutoff:Infinity;const rh=researchHint(x.p,replayEvidenceCutoff);lines.push(`${i+1}. ${x.p.name} — ${x.p.pos}, ${x.p.team} | Panel ${x.r.rank.toFixed(1)} | ADP ${Number.isFinite(x.a)?x.a.toFixed(1):'FEHLT'} | ${flags.join(' · ')}${rh?` · PRE-CACHE: ${rh}`:''}`)});
    }else lines.push('Keine besonderen Research-Signale im aktuellen Kandidatenfeld.');

    const decisionPaths=positionDecisionPath(state,scored,current,returnPick);
    lines.push('','VORAB-ENTSCHEIDUNGSPFADE');
    if(decisionPaths.length)decisionPaths.forEach(x=>lines.push(x));else lines.push('Keine besondere QB/TE/Late-RB-Weiche.');
    lines.push('Live-Regel: vorhandenen Pre-Draft-Cache nutzen; Web nur für entscheidungsändernde neue Verletzung/PUP/IR/Depth-Chart-News oder echten Gleichstand.');
    lines.push('','VERFÜGBARE SPIELER NACH PANEL');
    if(availableSnapshot.length){
      availableSnapshot.forEach((x,i)=>{
        lines.push(`${i+1}. ${x.p.name} — ${x.p.pos}, ${x.p.team} | Panel ${x.r.rank.toFixed(1)} (${x.r.panel}) | Pos ${Number.isFinite(x.r.posRank)?x.p.pos+x.r.posRank.toFixed(1):'–'} | ADP ${Number.isFinite(x.a)?x.a.toFixed(1):'FEHLT'} | Sleeper SearchRank ${Number.isFinite(x.p.searchRank)?x.p.searchRank:'–'}${x.p.injury?` | Injury ${x.p.injury}`:''}`);
        if(els.snapshotMode.value==='full'){const orderedIndividuals=[...(x.r.individual||[])].sort((a,b)=>expertDisplayIndex(a.expertName)-expertDisplayIndex(b.expertName)||String(a.expertName).localeCompare(String(b.expertName)));lines.push(`   Einzelrankings: ${orderedIndividuals.map(v=>`${v.expertName} ${v.reconstructed?'≈':'#'}${Math.round(Number.isFinite(Number(v.overallRank))?Number(v.overallRank):Number(v.rank))}${Number.isFinite(Number(v.posRank))?` (${x.p.pos}${Math.round(Number(v.posRank))})`:''}${v.reconstructed?' [rekonstr.]':''}`).join(' · ')||'FEHLT'}`);}
      });
    }else lines.push('KEINE.');

    lines.push(
      '',
      'HARTE REGEL',
      strategy==='balanced'?'Kein großer Reach ohne konkrete aktuelle Begründung. Fehlende Panel- oder ADP-Daten ausdrücklich als Unsicherheit behandeln. K und DST werden nicht gedraftet. Bye Weeks sind nur ein kleiner Tiebreaker.':'Panel bleibt Baseline. Ab Runde 9 graduell mehr Ceiling/Breakout-EV und höhere Reach-Toleranz; ein Reach braucht weiterhin einen plausiblen Upside-Pfad. K und DST werden nicht gedraftet. Bye Weeks sind nur ein kleiner Tiebreaker.',
      '',
      'AUFGABE',
      'Prüfe aktuelle Verletzungen, Depth Charts und News, einschließlich angekündigter/geplanter IR- oder PUP-Moves und ob IR season-ending ist, sowie gezielt die Research-Kandidaten auf aktuelle Sleeper-, Breakout-, League-Winner- und Bust-Analysen. Artikel dienen als begründungspflichtiger Kontext; das Expertenpanel bleibt Baseline. Nutze das Expertenpanel als Baseline und Sleeper-ADP als Marktindikator, sofern vorhanden. Nenne alle nahezu gleichwertigen Favoriten, danach 2–3 Alternativen, Return-Chancen und Confidence. Erzwinge keine Einzelentscheidung, wenn mehrere Spieler nahezu gleichauf liegen. Abweichungen vom Expertenpanel oder der Sleeper-ADP ausdrücklich begründen. In dieser 10-Team-1QB-Liga QB2 und TE2 nur in absoluten Ausnahmefällen empfehlen; TE1 darf bei einem Run bis nach dem Draft aufgeschoben werden. Bei ähnlich guten QB1-Kandidaten Rushing-Upside bevorzugen. Späte Bench-Picks primär auf RB-Upside optimieren. Override-Guard: Behandle den Coach-Topfavoriten als Board-Leader, nicht als automatischen Pick-Befehl. Return-Labels beschreiben Timing und sind kein Pick-Befehl. Am Turn darf die Reihenfolge zwischen plausiblen Kandidaten angepasst werden, wenn Portfolio, Opportunity Cost und unterschiedliche Return-/Loss-Risiken dies konkret stützen; allgemeine Positions-/Upside-Präferenz allein reicht weiterhin nicht. Snapshot-Freshness-Guard: Wenn dieser Snapshot als DUPLIKAT/UNVERÄNDERT markiert ist UND derselbe Pick/Fingerprint im Chat bereits ausgewertet wurde, keine zweite Analyse liefern; nur den aktuellen/neuen Snapshot anfordern. Voranalyse-Regel: gleiche Player-Quality-, Roster-, Injury-, Return-Timing- und Championship-Utility-Regeln wie in der Live-Analyse verwenden; Starter-Maxima niemals als Roster-Caps behandeln.'
    );
    }

    if(draftComplete){
      const fp=getFpBenchmark(id);
      lines.push('','===== FANTASYPROS POST-DRAFT BENCHMARK =====');
      if(fp){
        const o=fp.result?.overall||{},p=fp.result?.projectedStanding||{},st=fp.result?.starters||{},bn=fp.result?.bench||{};
        lines.push(`FantasyPros: ${o.grade||'–'} / ${o.scoreRounded??'–'} | Projected #${p.rank??'–'} (${p.score??'–'}) | Starter #${st.rank??'–'} | Bench #${bn.rank??'–'}`,'Benchmark-Rolle: externe Post-hoc-Diagnose; NICHT als Live-Scoring-/Trainingslabel verwenden.');
      }else lines.push('FantasyPros: NOCH NICHT IMPORTIERT. Companion kennt Draft/Picks/Kader bereits; nur externe Analyzer-Daten fehlen.','Handoff: FantasyPros Full Analysis öffnen → PITTI-FP-Capture einmal ausführen → erzeugte PITTI-FantasyPros.json hier importieren. Keine Picks manuell rekonstruieren.');
    }

    els.snapshot.value=lines.join('\n');
    if(!preview){lastSnapshotFingerprint=fingerprint;lastAnalysisFingerprint=analysisFingerprint;lastSnapshotPickCount=picks.length;store.setText('v116_lastSnapshotFingerprint',fingerprint);store.setText('v124_lastAnalysisFingerprint',analysisFingerprint);store.setText('v116_lastSnapshotPickCount',String(picks.length));}
    els.draftStatus.className=scored.length?'notice ok':'notice warn';
    const dataState=scored.length?(navigator.onLine?'LIVE':'VERALTET'):'FALLBACK';
    const nextText=draftComplete?'DRAFT ABGESCHLOSSEN':`NÄCHSTER EIGENER PICK: ${next??'keiner'}${next===current?' · DU BIST DRAN':''}`;
    els.draftStatus.textContent=`${nextText} · ${dataState} · Sleeper-Picks ${picks.length}/${total} · ${scored.length} Kandidaten bewertet · Modus ${mode.toUpperCase()}.`;
    els.draftSummary.hidden=false;
    els.emptyCoach.hidden=true;
    els.copyBtn.disabled=false;
    els.shareBtn.disabled=false;
    // Evidence retention must follow the actual user decision geometry, not whether a future return pick exists.
    // The final own pick has no return window but still needs a frozen fixture for post-draft retrospective.
    const userDecisionNow=!draftComplete&&next===current;
    if(userDecisionNow)if(!preview)freezeDecisionFixture({draftId:id,current,returnPick,picks,mine,players,rankedAvailable,scored,rv2,mode,strategy,stress,teams,slot,fingerprint,map});
    lastDraftContext={id,current,next:returnPick,favorites,scored,picks,mine,mode,strategy,stress,map,dataState,players,teams,rankedAvailable,draftComplete,season,seasonRows,availableDST:season?.ok?seasonAvailableSpecialTeams(season,players,'DST'):[],availableK:season?.ok?seasonAvailableSpecialTeams(season,players,'K'):[]};
    if(els.simulateBtn)els.simulateBtn.disabled=!(Number.isFinite(returnPick)&&returnPick>current);
  }finally{
    setAnalysisBusy(false);
  }
}


function renderMockReview(mine,players){
  if(!els.mockReview)return;
  if(!mine.length){els.mockReview.innerHTML='<div class="notice">Noch keine eigenen Picks für eine Auswertung.</div>';return}
  const rows=mine.map(pick=>{
    const p=pinfo(String(pick.player_id),pick.metadata,players),r=rankFor(p.name,p.pos),a=Number(adp[norm(p.name)]);
    const value=Number.isFinite(a)?pick.pick_no-a:null;
    let label='Neutral',score=70;
    if(value!=null&&value>=8){label='Starker Value';score=92}
    else if(value!=null&&value>=3){label='Value';score=84}
    else if(value!=null&&value<=-12){label='Großer Reach';score=45}
    else if(value!=null&&value<=-6){label='Reach';score=58}
    else if(r&&pick.pick_no<=r.rank+4){label='Board-konform';score=78}
    return{pick:pick.pick_no,p,label,score,r,a};
  });
  const best=rows.slice().sort((a,b)=>b.score-a.score)[0],worst=rows.slice().sort((a,b)=>a.score-b.score)[0];
  els.mockReview.innerHTML=`<div class="review-row"><div><b>⭐ Bester Pick bisher</b><small>${esc(best.p.name)} · Pick ${best.pick} · ${best.label}</small></div><div class="review-score">${best.score}</div></div><div class="review-row"><div><b>⚠ Größter Reach / Risiko</b><small>${esc(worst.p.name)} · Pick ${worst.pick} · ${worst.label}</small></div><div class="review-score">${worst.score}</div></div>${rows.map(x=>`<div class="review-row"><div><b>Pick ${x.pick}: ${esc(x.p.name)}</b><small>${x.label}${Number.isFinite(x.a)?` · ADP ${x.a.toFixed(1)}`:''}${x.r?` · Panel ${x.r.rank.toFixed(1)}`:''}</small></div><div class="review-score">${x.score}</div></div>`).join('')}`;
}

function renderLog(){els.decisionLog.innerHTML=decisionLog.length?decisionLog.slice().reverse().map(x=>`<div class="log-item"><b>Pick ${x.pick}: ${esc(x.chosen)}</b><div class="tiny">Coach: ${esc(x.coach)} · Grund: ${esc(x.reason)} · ${new Date(x.at).toLocaleString('de-DE')}</div></div>`).join(''):'<div class="notice">Noch keine Entscheidungen protokolliert.</div>'}
function logDecision(){if(!lastDraftContext)return alert('Zuerst Draft analysieren.');const coach=lastDraftContext.favorites.map(x=>x.p.name).join(' / ')||'–',chosen=prompt('Welchen Spieler hast du gewählt?',lastDraftContext.favorites[0]?.p.name||'');if(!chosen)return;const reason=prompt('Grund (Coach gefolgt, Upside, Value, Stack, Positionsbedarf, Bauchgefühl):','Coach gefolgt')||'ohne Angabe';decisionLog.push({draftId:lastDraftContext.id,pick:lastDraftContext.current,mode:lastDraftContext.mode,dataState:lastDraftContext.dataState,coach,chosen,reason,top5:lastDraftContext.scored.slice(0,5).map(x=>({name:x.p.name,pos:x.p.pos,score:x.score,return:x.ret,returnConfidence:x.returnConfidence,loss:x.loss,action:x.action,plausible:x.intel?.plausible||0})),at:Date.now()});persist();renderLog()}

function backup(){return{format:'draft-companion-v7',version:APP_VERSION.replace(/^v/,''),createdAt:new Date().toISOString(),season:els.season.value,scoring:els.scoring.value,experts,panels,activePanelId,positionPanels,rankCache,panelRanks,adp,adpMeta,decisionLog,returnValidation:loadReturnValidation(),decisionFixtures:loadDecisionFixtures(),fpBenchmarks:allFpBenchmarks(),draft:els.draftInput.value,slot:els.slot.value,draftMode:els.draftMode.value,strategyMode:els.strategyMode.value,stressMode:els.stressMode.value,managerMap:els.managerMap.value,managerModeSegments:loadManagerModeSegments(),managerProfileHash:MANAGER_PROFILE_SOURCE_HASH}}
function decisionEvidenceExport(){
  const id=draftId(els.draftInput.value),all=loadDecisionFixtures(),rawRows=all.filter(f=>String(f.draftId||'')===String(id||''));
  // Preserve model-comparison variants (v4/v5) for the same Sleeper decision state.
  // Canonical summaries remain one newest fixture per own pick for backward compatibility.
  const byPick=new Map();
  for(const f of rawRows){const k=Number(f.current);const prev=byPick.get(k);if(!prev||Number(f.createdAt||0)>=Number(prev.createdAt||0))byPick.set(k,f);}
  const rows=[...byPick.values()].sort((a,b)=>Number(a.current)-Number(b.current));
  const byPickProfile=new Map();
  for(const f of rawRows){const profile=String(f.analysisProfile||'legacy'),k=`${Number(f.current)}|${profile}`;const prev=byPickProfile.get(k);if(!prev||Number(f.createdAt||0)>=Number(prev.createdAt||0))byPickProfile.set(k,f);}
  const comparisonFixtures=[...byPickProfile.values()].sort((a,b)=>Number(a.current)-Number(b.current)||String(a.analysisProfile||'').localeCompare(String(b.analysisProfile||'')));
  const supersededFixtureCount=Math.max(0,rawRows.length-comparisonFixtures.length);
  const summaries=rows.map(f=>{const counts={QB:0,RB:0,WR:0,TE:0};for(const p of f.userRoster||[]){const pos=p.pos||(f.rankedPool||[]).find(x=>String(x.playerId)===String(p.player_id))?.pos;if(pos&&counts[pos]!=null)counts[pos]++}const d=f.decisionOutcome||{},top=d.coachTop||f.candidates?.[0]||null,chosen=(f.candidates||[]).find(x=>norm(x.name)===norm(f.chosenPlayer?.name||''))||null;return{pick:f.current,returnPick:f.returnPick,modelVersion:f.modelVersion||null,rosterCounts:counts,coachTop:top?{name:top.name,pos:top.pos,score:top.coachScore??null,panelRank:top.panelRank??null,adp:top.adp??null}:null,chosen:f.chosenPlayer?{name:f.chosenPlayer.name,pos:chosen?.pos||null,frozenRank:d.chosenFrozenRank??null,score:chosen?.coachScore??null,panelRank:chosen?.panelRank??null,adp:chosen?.adp??null}:null,followedCoach:d.followedCoach??null,override:!!d&&d.followedCoach===false,chosenInFrozenCandidates:d.chosenInFrozenCandidates??null,scoreDelta:d.chosenVsCoachScoreDelta??null,panelDelta:d.chosenVsCoachPanelDelta??null,wrSaturationFlag:top?.pos==='WR'&&counts.WR>=6,wr7PlusFlag:top?.pos==='WR'&&counts.WR>=7,qb2Violation:top?.pos==='QB'&&counts.QB>=1};});
  const modelVersions=[...new Set(rows.map(f=>String(f.modelVersion||'unknown')))];
  return{format:'pitti-decision-evidence-v3',appVersion:APP_VERSION,createdAt:new Date().toISOString(),draftId:id||null,slot:Number(els.slot.value),mode:els.draftMode.value,fixtureCount:rows.length,rawFixtureCount:rawRows.length,comparisonFixtureCount:comparisonFixtures.length,supersededFixtureCount,modelVersions,mixedModelVersions:modelVersions.length>1,resolvedCount:rows.filter(f=>f.chosenPlayer).length,overrideCount:summaries.filter(x=>x.override).length,wrSaturationRecommendationCount:summaries.filter(x=>x.wrSaturationFlag).length,qb2ViolationCount:summaries.filter(x=>x.qb2Violation).length,summaries,fixtures:rows,comparisonFixtures};
}
async function downloadJson(name,v){
  const text=JSON.stringify(v,null,2),file=new File([text],name,{type:'application/json'});
  // Android/PWA: Web Share with a real File is more reliable than navigating to a blob URL.
  // It also lets the backup be shared directly to ChatGPT or saved with Android's file picker.
  try{
    if(navigator.share&&navigator.canShare?.({files:[file]})){
      await navigator.share({files:[file],title:'Draft Companion Sicherung'});
      return;
    }
  }catch(e){
    if(e?.name==='AbortError')return;
    console.warn('File share failed; falling back to download',e);
  }
  const u=URL.createObjectURL(file),a=document.createElement('a');
  a.href=u;a.download=name;a.rel='noopener';a.style.display='none';document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),10000);
}
function applyBackup(v){if(v?.format!=='draft-companion-v7')throw new Error('Ungültige Sicherung.');experts=v.experts||[];panels=v.panels||panels;activePanelId=v.activePanelId||'standard';positionPanels=v.positionPanels||positionPanels;rankCache=v.rankCache||{};panelRanks=v.panelRanks||{};for(const[id,c]of Object.entries(rankCache)){try{store.set('v7_rank_'+id,c)}catch{}}try{localStorage.removeItem('v7_rankCache');localStorage.removeItem('v7_panelRanks')}catch{};adp=v.adp||{};adpMeta=v.adpMeta||{source:'Backup',updated:Date.now(),count:Object.keys(adp).length};decisionLog=Array.isArray(v.decisionLog)?v.decisionLog:[];saveReturnValidation(Array.isArray(v.returnValidation)?v.returnValidation:[]);saveDecisionFixtures(Array.isArray(v.decisionFixtures)?v.decisionFixtures:[]);restoreFpBenchmarks(v.fpBenchmarks);els.season.value=v.season||'2026';els.scoring.value=v.scoring||'HALF';els.draftInput.value=v.draft||'';els.slot.value=String(v.slot||9);if(['mock','live','replay'].includes(v.draftMode))els.draftMode.value=v.draftMode;if(['progressive','balanced'].includes(v.strategyMode))els.strategyMode.value=v.strategyMode;if(['baseline','rb','te','rookie','late'].includes(v.stressMode))els.stressMode.value=v.stressMode;if(typeof v.managerMap==='string')els.managerMap.value=canonicalize2026ManagerMap(v.managerMap);if(v.managerModeSegments&&typeof v.managerModeSegments==='object')saveManagerModeSegments(v.managerModeSegments);persist();renderAll()}
function setAuto(){if(autoTimer)clearInterval(autoTimer);autoTimer=null;persist();if(els.autoRefresh?.checked)autoTimer=setInterval(()=>{if(!document.hidden&&els.draftInput?.value.trim())refresh().catch(()=>{})},10000)}

// The rc4.158 worker can serve cached Draft HTML with the current module.
const shellVersion=document.querySelector?.('header.hero .version')?.textContent?.trim();
const legacyDraftShell=Boolean(shellVersion&&shellVersion!==APP_VERSION&&document.querySelector?.('header.hero h1')?.textContent?.trim()==='Draft Companion');
if(legacyDraftShell){
  const note=document.createElement('aside');
  note.className='notice';
  note.setAttribute('role','alert');
  note.textContent='Veraltete Draft-Ansicht. Die Saisonansicht ist noch nicht geladen. Bei stabiler Verbindung neu laden. Ungespeicherte Eingaben gehen beim Neuladen verloren. ';
  const retry=document.createElement('button');
  retry.type='button';
  retry.textContent='Saisonansicht neu laden';
  retry.onclick=()=>location.reload();
  note.append(retry);
  document.body.prepend(note);
}
if(!legacyDraftShell){
if(globalThis.performance?.getEntriesByType?.('navigation')?.[0]?.serverTiming?.some(t=>t.name==='pitti-shell-fallback')){
  const offerReload=()=>{
    if(document.hidden||navigator.onLine===false)return;
    document.removeEventListener('visibilitychange',offerReload);
    window.removeEventListener('online',offerReload);
    const note=document.createElement('aside');
    note.className='notice';
    note.setAttribute('role','status');
    note.textContent='Gespeicherte App geladen. Bei stabiler Verbindung kannst du neu laden. Ungespeicherte Eingaben gehen dabei verloren. ';
    const retry=document.createElement('button');
    retry.type='button';
    retry.textContent='App neu laden';
    retry.onclick=()=>location.reload();
    note.append(retry);
    document.body.prepend(note);
  };
  document.addEventListener('visibilitychange',offerReload);
  window.addEventListener('online',offerReload);
}
if(els.loadExpertsBtn)els.loadExpertsBtn.onclick=()=>loadExperts().catch(e=>{els.presetStatus.className='notice bad';els.presetStatus.textContent=e.message});
if(els.expertDeltaBtn)els.expertDeltaBtn.onclick=()=>checkExpertDeltas().catch(e=>{els.panelStatus.className='notice bad';els.panelStatus.textContent=e.message});
if(els.applyPresetBtn)els.applyPresetBtn.onclick=()=>{try{applyPreset()}catch(e){els.presetStatus.className='notice bad';els.presetStatus.textContent=e.message}};
if(els.loadAllRanksBtn)els.loadAllRanksBtn.onclick=()=>loadAllRanks().catch(e=>{els.panelStatus.className='notice bad';els.panelStatus.textContent=e.message});
els.refreshAllBtn.onclick=async()=>{els.refreshAllBtn.disabled=true;els.refreshAllBtn.textContent='Aktualisiere …';els.qualityStatus.className='notice';els.qualityStatus.textContent='Datenupdate gestartet …';await new Promise(requestAnimationFrame);try{
  await proxyCall('/nfl/'+els.season.value.trim()+'/rankings/experts');
  await loadExperts();
  if(!Object.values(panels).some(p=>Object.keys(p.members||{}).length))applyPreset();
  await loadAllRanks();
  let adpResult=await loadSleeperAdpDirect();
  if(!adpResult.ok)adpResult=await loadSleeperAdpFromFantasyPros();
  const sleeperPlayers=await fetch('https://api.sleeper.app/v1/players/nfl',{cache:'no-store'});
  if(!sleeperPlayers.ok)throw new Error('Sleeper-Spielerdaten nicht erreichbar.');
  store.set('v7_lastFullUpdate',Date.now());
  updateStatus();
  els.qualityStatus.className=Object.keys(adp).length?'notice ok':'notice warn';
  els.qualityStatus.textContent=Object.keys(adp).length
    ?`Alles aktuell: Experten, Panels, Rankings, Sleeper-Spielerdaten und ${Object.keys(adp).length} Sleeper-ADPs (${adpMeta.source}).`
    :'Experten, Panels, Rankings und Sleeper-Spielerdaten aktuell. Weder Sleeper noch FantasyPros lieferten eine verifizierbare Sleeper-ADP; Reach und Return bleiben deshalb bewusst unsicher.';
}catch(e){els.qualityStatus.className='notice bad';els.qualityStatus.textContent=e.message}finally{els.refreshAllBtn.disabled=false;els.refreshAllBtn.textContent='Alles aktualisieren'}};
if(els.adpFile)els.adpFile.onchange=async()=>{try{adp=await parseAdp(els.adpFile.files[0]);adpMeta={source:'verifizierter Datei-Import',updated:Date.now(),count:Object.keys(adp).length};persist();updateStatus()}catch(e){els.adpStatus.className='notice bad';els.adpStatus.textContent=e.message}};
for(const section of [els.dataSection,els.draftSection]){
  const heading=section?.querySelector('.section-heading');
  if(heading)heading.addEventListener('click',()=>section.classList.toggle('section-collapsed'));
}

els.queueBtn.onclick=async()=>{if(analysisBusy||!lastEmergencyQueueText)return;await navigator.clipboard.writeText(lastEmergencyQueueText);els.queueBtn.textContent='Queue kopiert ✓';setTimeout(()=>els.queueBtn.textContent='Emergency Queue kopieren',1200)};
els.refreshBtn.onclick=async()=>{try{await refresh();if(!els.snapshot.value)throw new Error('Kein frischer Snapshot erzeugt.');await navigator.clipboard.writeText(els.snapshot.value);els.draftStatus.className='notice ok';els.draftStatus.textContent+=' · Frischer Snapshot kopiert ✓';}catch(e){els.draftStatus.className='notice bad';els.draftStatus.textContent=e.message}};
els.copyBtn.onclick=async()=>{if(analysisBusy)return;await navigator.clipboard.writeText(els.snapshot.value);els.copyBtn.textContent='Kopiert ✓';setTimeout(()=>els.copyBtn.textContent='Snapshot erneut kopieren',1200)};
els.shareBtn.onclick=()=>{if(analysisBusy)return;return navigator.share?navigator.share({title:'Sleeper Draft Snapshot',text:els.snapshot.value}):navigator.clipboard.writeText(els.snapshot.value)};
if(els.fpOpenBtn)els.fpOpenBtn.onclick=()=>window.open(FP_ANALYZER_URL,'_blank','noopener');
if(els.fpSetupBtn)els.fpSetupBtn.onclick=async()=>{try{await navigator.clipboard.writeText(FP_CAPTURE_BOOKMARKLET);els.fpStatus.className='notice ok';els.fpStatus.textContent='PITTI-FP-Capture kopiert. Einmalig als Chrome-Lesezeichen-URL „PITTI FP“ speichern.'}catch(e){els.fpStatus.className='notice bad';els.fpStatus.textContent='Capture-Code konnte nicht kopiert werden: '+e.message}};
if(els.fpImportFile)els.fpImportFile.onchange=async()=>{try{
  if(!lastDraftContext)throw new Error('Zuerst den abgeschlossenen Sleeper-Draft analysieren.');
  const v=JSON.parse(await els.fpImportFile.files[0].text()),check=validateFpBenchmark(v,lastDraftContext);
  store.set(fpStoreKey(lastDraftContext.id),v);renderFpHandoff(lastDraftContext.id,true);
  els.fpStatus.textContent=fpSummary(v)+` Kader-Match ${check.overlap}/${check.total}. Snapshot erneut erzeugen, um den Benchmark einzubetten.`;
}catch(e){els.fpStatus.className='notice bad';els.fpStatus.textContent=e.message}finally{els.fpImportFile.value=''}};
els.autoRefresh.onchange=setAuto;
els.logDecisionBtn.onclick=logDecision;
els.clearLogBtn.onclick=()=>{if(confirm('Decision Log löschen?')){decisionLog=[];persist();renderLog()}};
els.expertSearch.oninput=renderExperts;
els.activePanel.onchange=()=>{saveCurrentPanel();activePanelId=els.activePanel.value;persist();renderAll()};
els.savePanelBtn.onclick=()=>{saveCurrentPanel();renderExperts();els.panelStatus.className='notice ok';els.panelStatus.textContent=`${panels[activePanelId].name}: ${Object.keys(panels[activePanelId].members).length} Experten gespeichert.`};
els.newPanelBtn.onclick=()=>{const name=prompt('Name des Panels:','Custom');if(!name)return;let id=norm(name)||`panel${Date.now()}`;while(panels[id])id+='x';panels[id]={name,members:{}};activePanelId=id;persist();renderAll()};
els.renamePanelBtn.onclick=()=>{const p=panels[activePanelId],name=prompt('Neuer Name:',p.name);if(name){p.name=name;persist();renderAll()}};
els.deletePanelBtn.onclick=()=>{if(['standard','pat'].includes(activePanelId))return alert('Standard und Pat bleiben erhalten.');if(confirm('Panel löschen?')){delete panels[activePanelId];delete panelRanks[activePanelId];activePanelId='standard';persist();renderAll()}};
for(const[pos,el]of [['QB',els.qbPanel],['RB',els.rbPanel],['WR',els.wrPanel],['TE',els.tePanel]])if(el)el.onchange=()=>{positionPanels[pos]=el.value;persist()};
if(els.expertProfile){els.expertProfile.value=currentExpertProfile();els.expertProfile.onchange=()=>applyExpertProfile(els.expertProfile.value);}
if(els.liveManagerApply)els.liveManagerApply.onclick=applyLiveManagerModesToCoach;
if(els.analysisExpertProfile){
  syncAnalysisExpertSelector();
  els.analysisExpertProfile.onchange=()=>{
    const requested=els.analysisExpertProfile.value;
    if(!applyExpertProfile(requested)){
      els.analysisExpertProfile.value=currentExpertProfile()==='expertv3'?'expertv3':'expertv3';
      els.draftStatus.className='notice warn';
      els.draftStatus.textContent=requested+' ist noch nicht vollständig verifiziert und bleibt gesperrt.';
    }
  };
}

async function exportExpertV3Challengers(){
  const status=els.expertV3AuditStatus;
  if(!els.apiKey.value.trim())throw new Error('FantasyPros-Zugang fehlt. Zuerst Alles aktualisieren.');
  const targets=[
    {name:'Ryan Weisse',pos:'RB'},
    {name:'Wolf of Roto Street',pos:'TE'},
    {name:'Todd D Clark',pos:'QB'},
    {name:'Joey Wright',pos:'WR'}
  ];
  status.textContent='Lade Expert-v3 Challenger …';
  await loadExperts();
  const found=[];
  for(const target of targets){
    const {name,pos}=target,e=findExpert(name);
    if(!e){found.push({name,pos,status:'missing'});continue}
    try{
      status.textContent='Lade '+name+' · '+pos+' …';
      const row=await loadExpertRanks(e.id);
      if(!row?.verifiedIndividual)throw new Error(row?.error||'Kein verifiziertes Einzelranking verfügbar.');
      const ranks=Object.values(row.ranks||{})
        .filter(v=>String(v.pos||'').toUpperCase()===pos&&Number.isFinite(Number(v.rank)))
        .sort((a,b)=>Number(a.rank)-Number(b.rank))
        .map(v=>[v.name,Number(v.rank)]);
      if(!ranks.length)throw new Error('Kein verifiziertes '+pos+'-Ranking verfügbar.');
      found.push({name,pos,id:String(e.id),status:'ok',updated:row.sourceUpdated||row.updated||null,source:row.source||null,staleFallback:!!row.staleFallback,ranks});
    }catch(err){found.push({name,pos,id:String(e.id),status:'error',error:err?.message||String(err)})}
  }
  const out={schema:'pitti-expert-v3-compact.v1',appVersion:APP_VERSION,createdAt:new Date().toISOString(),season:els.season.value,scoring:els.scoring.value,containsCredential:false,experts:found};
  const text=JSON.stringify(out);
  try{
    await navigator.clipboard.writeText(text);
  }catch(e){
    await downloadJson('pitti-expert-v3-compact-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json',out);
  }
  const ok=found.filter(x=>x.status==='ok');
  status.className='notice '+(ok.length?'ok':'warn');
  status.textContent='v3 Kompakt-Export: '+ok.length+'/'+targets.length+' Positionsrankings · '+text.length+' Zeichen · '+(navigator.clipboard?'in Zwischenablage kopiert':'als Datei exportiert')+' · '+found.map(x=>x.name+' '+x.pos+': '+x.status).join(' · ');
}

if(els.expertV3AuditBtn)els.expertV3AuditBtn.onclick=()=>exportExpertV3Challengers().catch(e=>{els.expertV3AuditStatus.className='notice bad';els.expertV3AuditStatus.textContent='v3 Audit fehlgeschlagen: '+e.message});
els.diagnoseBtn.onclick=async()=>{els.diagnostic.textContent='Teste Projektionen, aktuelle Expert-Ranks und Spielkontext …';els.diagnosticCopyBtn.disabled=true;try{const report=await runPhysicalEvidenceLaneDiagnostic();els.diagnostic.textContent=formatPhysicalEvidenceLaneDiagnostic(report);els.diagnosticCopyBtn.disabled=false}catch{els.diagnostic.textContent='Diagnose konnte nicht vollständig initialisiert werden. Keine Geheimnisse wurden ausgegeben.'}};
els.diagnosticCopyBtn.onclick=async()=>{const text=els.diagnostic.textContent;if(!text||els.diagnosticCopyBtn.disabled)return;try{await navigator.clipboard.writeText(text);els.diagnosticCopyBtn.textContent='Diagnose kopiert ✓';setTimeout(()=>els.diagnosticCopyBtn.textContent='Diagnose kopieren',1200)}catch{els.diagnosticCopyBtn.textContent='Markiere Bericht unten';els.diagnostic.setAttribute('tabindex','0');els.diagnostic.focus();const selection=globalThis.getSelection?.();selection?.removeAllRanges();const range=document.createRange();range.selectNodeContents(els.diagnostic);selection?.addRange(range)}};
els.toggleKeyBtn.onclick=()=>{const show=els.apiKey.type==='password';els.apiKey.type=show?'text':'password';els.toggleKeyBtn.textContent=show?'Key verbergen':'Key anzeigen'};
els.clearKeyBtn.onclick=()=>{if(confirm('API-Key löschen?')){els.apiKey.value='';persist();updateStatus()}};
els.backupBtn.onclick=async()=>{try{await downloadJson(`draft-companion-v7-backup-${new Date().toISOString().replace(/[:.]/g,'-')}.json`,backup())}catch(e){alert('Sicherung konnte nicht exportiert werden: '+e.message)}};
if(els.decisionEvidenceBtn)els.decisionEvidenceBtn.onclick=async()=>{try{const v=decisionEvidenceExport();if(!v.draftId)throw new Error('Draft-ID fehlt.');await downloadJson(`PITTI-Decision-Evidence-${v.draftId}-${new Date().toISOString().replace(/[:.]/g,'-')}.json`,v);if(els.decisionEvidenceStatus)els.decisionEvidenceStatus.textContent=`${v.fixtureCount} Picks exportiert · ${v.resolvedCount} aufgelöst · ${v.overrideCount} Overrides.`;}catch(e){if(els.decisionEvidenceStatus)els.decisionEvidenceStatus.textContent='Export fehlgeschlagen: '+e.message;}};
els.restoreFile.onchange=async()=>{try{applyBackup(JSON.parse(await els.restoreFile.files[0].text()))}catch(e){alert(e.message)}finally{els.restoreFile.value=''}};

if(els.simulateBtn)els.simulateBtn.onclick=runSimulationLab;
if(els.strategyMode)els.strategyMode.onchange=()=>{persist();els.strategyStatus.className='notice ok';els.strategyStatus.textContent=strategyStatusText(els.strategyMode.value);};
if(els.strategyStatus){els.strategyStatus.className='notice ok';els.strategyStatus.textContent=strategyStatusText(els.strategyMode.value);}
els.clearDraftDataBtn.onclick=()=>{if(confirm('Draft-Verbindung zurücksetzen?')){els.draftInput.value='';els.draftSummary.hidden=true;els.emptyCoach.hidden=false;persist()}};
if(els.draftInput)els.draftInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();els.draftInput.blur();}});
for(const el of [els.apiKey,els.season,els.scoring,els.draftInput,els.slot,els.topN,els.snapshotMode,els.draftMode,els.replayCutoff,els.managerMap,els.stressMode])el.addEventListener('change',()=>{persist();updateStatus()});
addEventListener('online',updateStatus);addEventListener('offline',updateStatus);
addEventListener('online',()=>{void refreshSeasonLiveRoster({trigger:'online'});if(lastDraftContext?.players){void refreshSeasonRankings({auto:true,trigger:'online'});void refreshTradeValues({auto:true,trigger:'online'});}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&lastDraftContext?.season)void refreshSeasonActualScores(lastDraftContext.season);if(!document.hidden)void refreshSeasonLiveRoster({trigger:'resume'});if(!document.hidden&&lastDraftContext?.players){void refreshSeasonRankings({auto:true,trigger:'resume'});void refreshTradeValues({auto:true,trigger:'resume'});}});
if(els.seasonRefreshLiveBtn)els.seasonRefreshLiveBtn.onclick=()=>void manualSeasonUpdate(()=>refreshSeasonLiveRoster({force:true,trigger:'manual'}));
}

let seasonDecisionSources=null,seasonDecisionSourceFlight=null,seasonDecisionRetryAt=0,seasonDecisionModels=null,seasonDecisionLearning=null;
let seasonExpertDirectoryFlight=null,seasonAcquisitionState=null;
const SEASON_ACQUISITION_KEY='pitti.season-acquisition.v1';
function currentSeasonDirectory(source,{season,week},now=Date.now()){
  return source?.schema==='pitti.season-decision-sources.v1'&&source.season===season&&source.week===week&&Number.isFinite(source.verifiedAt)&&source.verifiedAt<=now&&now-source.verifiedAt<3600000;
}
function canonicalSeasonExperts(source,position,context){
  if(!currentSeasonDirectory(source,context))return[];
  const d=source.directories?.[position];if(d?.position!==position||d.season!==context.season||d.week!==context.week)return[];
  const rows=Array.isArray(d.experts)?d.experts:[],exact=exactRankingExpertMap(rows);
  return rows.filter(e=>/^\d+$/.test(String(e?.id))&&exact.get(normalizedExpertName(e.name))?.id===String(e.id)&&rows.filter(x=>normalizedExpertName(x?.name)===normalizedExpertName(e.name)).length===1);
}
async function acquireSeasonExpertDirectory(context){
  if(currentSeasonDirectory(seasonDecisionSources,context))return seasonDecisionSources;
  if(seasonExpertDirectoryFlight?.season===context.season&&seasonExpertDirectoryFlight?.week===context.week)return seasonExpertDirectoryFlight.promise;
  const bound=typeof lastDraftContext==='undefined'?null:lastDraftContext?.season;
  const promise=(async()=>{try{const source=await jf(`/api/season-decision-sources?season=${context.season}&week=${context.week}`,'Season Expert-Verzeichnis',12000);if(bound&&lastDraftContext?.season!==bound)return null;if(!currentSeasonDirectory(source,context))return null;seasonDecisionSources=source;return source;}catch{return null;}})();
  const flight={...context,promise};seasonExpertDirectoryFlight=flight;try{return await promise;}finally{if(seasonExpertDirectoryFlight===flight)seasonExpertDirectoryFlight=null;}
}
const SEASON_ACQUISITION_REASONS=["HTTP_5XX","NO_CREDENTIAL","TIMEOUT","NETWORK","MALFORMED_PAYLOAD","WRONG_SEASON","WRONG_WEEK","WRONG_POSITION","WRONG_SCORING","WRONG_RANKING_TYPE","EXPERT_IDENTITY_MISMATCH","TOTAL_EXPERTS_NOT_ONE","FILTER_NOT_HONORED","STALE_SOURCE","MISSING_PLAYERS","INSUFFICIENT_DEPTH","UNVERIFIED_RANK_VALUE","PLAYER_MAPPING_INSUFFICIENT","GAME_LOCK_CONTEXT_UNAVAILABLE","CURRENT_PLAYER_ROWS_LOCKED","DIRECTORY_ID_UNRESOLVED","VALIDATION_REJECTED","INVALID_REQUEST_PROVENANCE","NO_CURRENT_PROVIDER_RESPONSE","MALFORMED_PROVIDER_RESPONSE","NON_WEEKLY_PROJECTION_PAYLOAD","CONTRADICTORY_PROVIDER_ROS_SCOPE","WRONG_PROVIDER_POSITION","INVALID_PROVIDER_CHRONOLOGY","WEEKLY_PROJECTION_SEMANTIC_SCOPE_MISMATCH","ALL_ZERO_WEEKLY_PROJECTION_DISTRIBUTION","NO_NUMERIC_PROVIDER_PROJECTION","INSUFFICIENT_SOURCE_COVERAGE","INSUFFICIENT_MAPPING_COVERAGE","FP_ID_COLLISION","DST_TEAM_AMBIGUOUS_OR_UNMAPPED","NAME_POSITION_COLLISION","NO_MATCH","TEAM_MISMATCH"];
function seasonAcquisitionSafeReason(reason){return !reason?null:SEASON_ACQUISITION_REASONS.includes(reason)||/^HTTP_[45][0-9]{2}$/.test(reason)?reason:'VALIDATION_REJECTED';}
const SEASON_ACQUISITION_FIELDS=['players','data','response','results','rankings','projections','season','year','week','position','position_id','positions','scoring','ranking_type_name','filters','total_experts','expert_name','expert_pub','updated','updated_at','last_updated','date','as_of'];
function seasonAcquisitionShape(payload){
  const type=payload===null?'NULL':Array.isArray(payload)?'ARRAY':typeof payload==='object'?'OBJECT':typeof payload==='string'?'STRING':'OTHER',keys=type==='OBJECT'?Object.keys(payload):[],arrays=[];
  for(const key of ['players','data','response','results','rankings','projections']){const v=payload?.[key];if(Array.isArray(v))arrays.push({path:key,count:v.length});else if(v&&typeof v==='object')for(const nested of ['players','data','results','rankings','projections'])if(Array.isArray(v[nested]))arrays.push({path:key+'.'+nested,count:v[nested].length});}
  return{topLevelType:type,topLevelKeys:keys.filter(k=>SEASON_ACQUISITION_FIELDS.includes(k)).slice(0,24),otherKeyCount:keys.filter(k=>!SEASON_ACQUISITION_FIELDS.includes(k)).length,candidateArrays:arrays.slice(0,12)};
}
function seasonAcquisitionSafeEntry(e,context){
  e=e&&typeof e==='object'?e:{};
  const cacheHit=e.lastRefresh==='FRESH_CACHE'&&Number.isFinite(e.cacheHitAt)?{
    lastRefresh:'FRESH_CACHE',cacheHitAt:e.cacheHitAt,
    cachedSources:['fantasypros','sleeper_rotowire'].filter(id=>Array.isArray(e.cachedSources)&&e.cachedSources.includes(id))
  }:{};
  if(cacheHit.lastRefresh&&!Number.isFinite(e.capturedAt))return{...cacheHit,position:['QB','RB','WR','TE','K','DST'].includes(e.position)?e.position:null};
  return({...cacheHit,kind:e.kind==='INDIVIDUAL_EXPERT'?'INDIVIDUAL_EXPERT':'PRIMARY_PROJECTION',season:context.season,week:context.week,position:['QB','RB','WR','TE','K','DST'].includes(e.position)?e.position:null,requestedExpertId:/^\d+$/.test(String(e.requestedExpertId))?String(e.requestedExpertId):null,requestedExpertName:typeof e.requestedExpertName==='string'&&/^[A-Za-z .'-]{1,120}$/.test(e.requestedExpertName)?canonicalSeasonExperts(seasonDecisionSources,e.position,context).find(x=>String(x.id)===e.requestedExpertId&&x.name===e.requestedExpertName)?.name||null:null,httpStatus:Number.isInteger(e.httpStatus)?e.httpStatus:null,retryAfterSeconds:typeof e.retryAfterSeconds==='number'?e.retryAfterSeconds:null,bodyState:['JSON','INVALID_JSON','EMPTY','UNKNOWN','NO_RESPONSE'].includes(e.bodyState)?e.bodyState:'UNKNOWN',topLevelType:['OBJECT','ARRAY','NULL','STRING','OTHER'].includes(e.topLevelType)?e.topLevelType:'OTHER',otherKeyCount:Number.isInteger(e.otherKeyCount)?e.otherKeyCount:0,topLevelKeys:(Array.isArray(e.topLevelKeys)?e.topLevelKeys:[]).filter(k=>SEASON_ACQUISITION_FIELDS.includes(k)).slice(0,24),candidateArrays:(Array.isArray(e.candidateArrays)?e.candidateArrays:[]).filter(a=>a&&/^(players|data|response|results|rankings|projections)(\.(players|data|results|rankings|projections))?$/.test(a.path)).slice(0,12).map(a=>({path:a.path,count:Number.isInteger(a.count)?a.count:0})),sourceRows:Number.isInteger(e.sourceRows)?e.sourceRows:0,numericRows:Number.isInteger(e.numericRows)?e.numericRows:0,mappedRows:Number.isInteger(e.mappedRows)?e.mappedRows:0,mappingRejected:Number.isInteger(e.mappingRejected)?e.mappingRejected:0,lockRejected:Number.isInteger(e.lockRejected)?e.lockRejected:0,rejectionReason:seasonAcquisitionSafeReason(e.rejectionReason),capturedAt:Number.isFinite(e.capturedAt)?e.capturedAt:null,retryAt:Number.isFinite(e.retryAt)?e.retryAt:null});
}
function seasonAcquisitionStore(context){
  if(!seasonAcquisitionState){const raw=store.get(SEASON_ACQUISITION_KEY,null);if(raw?.schema==='pitti.season-acquisition.v1'&&raw.season===context.season&&raw.week===context.week){seasonAcquisitionState={schema:raw.schema,season:context.season,week:context.week,expertAcquisition:{byPosition:{}},projectionAcquisition:{byPosition:{}}};for(const position of ['QB','RB','WR','TE','K','DST']){const r=raw.expertAcquisition?.byPosition?.[position]?.requests;if(Array.isArray(r))seasonAcquisitionState.expertAcquisition.byPosition[position]={requests:r.slice(-10).map(e=>seasonAcquisitionSafeEntry(e,context))};const p=raw.projectionAcquisition?.byPosition?.[position];if(p&&typeof p==='object')seasonAcquisitionState.projectionAcquisition.byPosition[position]=seasonAcquisitionSafeEntry(p,context);}};}
  if(seasonAcquisitionState?.season!==context.season||seasonAcquisitionState.week!==context.week)seasonAcquisitionState={schema:'pitti.season-acquisition.v1',season:context.season,week:context.week,expertAcquisition:{byPosition:{}},projectionAcquisition:{byPosition:{}}};
  return seasonAcquisitionState;
}
function seasonAcquisitionRecord(kind,context,{expert=null,response=null,error=null,rejectionReason=null,mappedRows=0,mappingRejected=0,lockRejected=0}={}){
  const state=seasonAcquisitionStore(context),payload=response?.data,rows=Array.isArray(payload?.players)?payload.players:[],shape=seasonAcquisitionShape(payload),reason=rejectionReason||seasonAcquisitionHttpReason(response,error),allowed=seasonAcquisitionSafeReason(reason);
  const entry={kind,season:context.season,week:context.week,position:context.position,requestedExpertId:expert&&/^\d+$/.test(String(expert.id))?String(expert.id):null,requestedExpertName:expert?.name||null,capturedAt:Date.now(),httpStatus:Number.isInteger(response?.status??error?.status)?response?.status??error.status:null,retryAfterSeconds:diagnosticRetryAfter(response?.retryAfterMs??error?.retryAfterMs),bodyState:['JSON','INVALID_JSON','EMPTY'].includes(response?.bodyState)?response.bodyState:response?'UNKNOWN':'NO_RESPONSE',...shape,sourceRows:rows.length,numericRows:rows.filter(r=>typeof r?.stats?.points_half==='number'&&Number.isFinite(r.stats.points_half)).length,mappedRows,mappingRejected,lockRejected,rejectionReason:allowed,result:allowed?'UNAVAILABLE':'VERIFIED',retryAt:allowed?Date.now()+(['HTTP_401','HTTP_403'].includes(allowed)?3600000:allowed==='HTTP_429'?Math.max(response?.retryAfterMs||error?.retryAfterMs||0,15*60000):15*60000):null};
  if(kind==='INDIVIDUAL_EXPERT'){const p=state.expertAcquisition.byPosition[context.position]||{identitySource:'CANONICAL_CURRENT_SEASON_DIRECTORY',requests:[]};p.requests=p.requests.filter(r=>r.requestedExpertId!==entry.requestedExpertId);p.requests.push(entry);p.requests=p.requests.slice(-10);state.expertAcquisition.byPosition[context.position]=p;}else state.projectionAcquisition.byPosition[context.position]=entry;
  return entry;
}
function seasonAcquisitionPersist(context){
  const encoded=JSON.stringify(seasonAcquisitionStore(context));if(encoded.length>24000)return;try{localStorage.setItem(SEASON_ACQUISITION_KEY,encoded);}catch{/* Diagnostics cannot interrupt valid evidence. */}
}
function seasonAcquisitionDiagnostic(context){
  const state=seasonAcquisitionStore(context),safe=e=>seasonAcquisitionSafeEntry(e,context);
  return{schema:state.schema,season:context.season,week:context.week,expertAcquisition:{byPosition:Object.fromEntries(['QB','RB','WR','TE'].map(p=>{const rawPanel=seasonDecisionReadLearning().panels[p],panel=rawPanel?.season===context.season&&rawPanel.week===context.week?rawPanel:null;return[p,{identitySource:'CANONICAL_CURRENT_SEASON_DIRECTORY',activeRequired:panel?.activeNames?.length||SEASON_WEEKLY_SELECTED_EXPERTS[p].length,activeResolved:canonicalSeasonExperts(seasonDecisionSources,p,context).filter(e=>(panel?.activeNames||SEASON_WEEKLY_SELECTED_EXPERTS[p]).includes(e.name)).length,effectiveCoverage:panel?.coverage||0,requests:(state.expertAcquisition?.byPosition?.[p]?.requests||[]).slice(-10).map(safe)}];}))},projectionAcquisition:{byPosition:Object.fromEntries(['QB','RB','WR','TE','K','DST'].filter(p=>state.projectionAcquisition?.byPosition?.[p]).map(p=>[p,safe(state.projectionAcquisition.byPosition[p])]))}};
}
function seasonDecisionReadLearning(){
  if(seasonDecisionLearning)return seasonDecisionLearning;const raw=store.get('pitti.season-expert-learning.v1',null);
  seasonDecisionLearning={schema:'pitti.season-expert-learning.v1',ledger:[],snapshots:[],panels:{}};
  if(raw?.schema===seasonDecisionLearning.schema&&Array.isArray(raw.ledger)&&raw.ledger.length<=2000&&Array.isArray(raw.snapshots)&&raw.snapshots.length<=100&&raw.panels&&typeof raw.panels==='object'){
    seasonDecisionLearning.ledger=raw.ledger.filter(r=>r&&(Array.isArray(r)?r.length>=10:r.schema==='pitti.season-expert-accuracy.v1')).map(r=>Array.isArray(r)?{schema:'pitti.season-expert-accuracy.v1',season:r[0],week:r[1],completed_week:r[1],position:r[2],expertId:r[3],expertName:r[4],rankingLockAt:r[5],sourceUpdatedAt:r[6],samplePlayers:r[7],accuracyValue:r[8],generatedAt:r[9],decisionChannel:'WEEKLY',accuracyMethod:'PAIRWISE_ORDERING_HALF_PPR_TOP_CORE',freshnessState:'VERIFIED_PRELOCK',priorAccuracy:r[10]??null,current2026Accuracy:r[8],sampleWeeks:1,effectiveWeight:r[11]??null,panelState:'SCORED'}:r);seasonDecisionLearning.panels=raw.panels;
    seasonDecisionLearning.snapshots=raw.snapshots.filter(s=>s&&Array.isArray(s.ranks)&&s.ranks.length<=200).map(s=>({...s,ranks:s.ranks.filter(r=>Array.isArray(r)&&r.length===5).map(r=>({playerId:r[0],rank:r[1],rankingLockAt:r[2]+(s.deltaTimes?s.generatedAt:0),sourceUpdatedAt:r[3]+(s.deltaTimes?s.generatedAt:0),capturedAt:r[4]+(s.deltaTimes?s.generatedAt:0)}))}));
  }return seasonDecisionLearning;
}
function seasonDecisionPersistLearning(){
  const data=seasonDecisionLearning;if(!data)return;const compact={...data,ledger:data.ledger.map(r=>[r.season,r.week,r.position,r.expertId,r.expertName,r.rankingLockAt,r.sourceUpdatedAt,r.samplePlayers,r.accuracyValue,r.generatedAt,r.priorAccuracy,r.effectiveWeight]),snapshots:data.snapshots.map(s=>({...s,deltaTimes:true,ranks:s.ranks.map(r=>[r.playerId,r.rank,r.rankingLockAt-s.generatedAt,r.sourceUpdatedAt-s.generatedAt,r.capturedAt-s.generatedAt])}))},encoded=JSON.stringify(compact);
  if(encoded.length>250000)return;try{localStorage.setItem('pitti.season-expert-learning.v1',encoded);}catch{/* Optional learning storage cannot fail the live roster. */}
}
async function refreshSeasonDecisionSources(season,{force=false}={}){
  const api=globalThis.PittiSeasonDecisionV1;if(!api||!navigator.onLine||!seasonLiveAuthority(season))return;
  if(seasonDecisionSourceFlight)return seasonDecisionSourceFlight;const context=seasonEvidenceContext(season);
  if(Date.now()<seasonDecisionRetryAt)return;
  const flight=(async()=>{try{const source=await acquireSeasonExpertDirectory(context);if(lastDraftContext?.season!==season)return;
    if(!currentSeasonDirectory(source,context))throw Error('DECISION_SOURCE_CONTEXT');
    const learning=seasonDecisionReadLearning(),completed=source.usage?.completedWeeks||[],oldPanels={...learning.panels};
    for(const snapshot of learning.snapshots.filter(s=>s.season===context.season&&completed.includes(s.week))){const actual={season:context.season,week:snapshot.week,scoring:'HALF_PPR',status:'VERIFIED',verifiedAt:source.usage?.verifiedAt,players:(source.usage?.records||[]).filter(r=>r.week===snapshot.week&&r.completed).map(r=>({playerId:r.playerId,position:r.position,points:r.fantasyHalf}))},record=api.scoreSnapshot(snapshot,actual,{...context,completedWeeks:completed});if(record&&!learning.ledger.some(r=>r.season===record.season&&r.week===record.week&&r.position===record.position&&r.expertId===record.expertId))learning.ledger.push(record);await seasonUiYield();}
    for(const position of api.POSITIONS)learning.panels[position]=api.adaptivePanel({...context,position,directory:canonicalSeasonExperts(source,position,context),ledger:learning.ledger,completedWeeks:completed,previous:learning.panels[position]});
    const index=globalThis.PittiWeeklyEvidenceV2?.sleeperIndexes(lastDraftContext.players),gameApi=globalThis.PittiGameContextV1,game=store.get(gameApi?.CACHE_KEY||'pitti.game-context.v1.current',null);
    const snapshotFresh=(s,position)=>s&&s.ranks.length>=api.POLICY.depth[position]*.7&&s.ranks.every(r=>Number.isFinite(r.sourceUpdatedAt)&&r.sourceUpdatedAt<=Date.now()&&Date.now()-r.sourceUpdatedAt<=72*3600000);
    const work=api.POSITIONS.flatMap(position=>learning.panels[position].experts.map(expert=>({position,expert}))).sort((a,b)=>(a.expert.membershipState==='ACTIVE'?0:1)-(b.expert.membershipState==='ACTIVE'?0:1));
    for(const {position,expert}of work){if(lastDraftContext?.season!==season)return;if(Date.now()<seasonDecisionRetryAt)break;
      const ctx={...context,position},cached=learning.snapshots.find(s=>s.season===context.season&&s.week===context.week&&s.position===position&&s.expertId===expert.id&&s.expertName===expert.name),prior=seasonAcquisitionStore(context).expertAcquisition.byPosition[position]?.requests?.find(r=>r.requestedExpertId===expert.id);
      if(snapshotFresh(cached,position)&&cached.generatedAt<=Date.now()&&Date.now()-cached.generatedAt<6*3600000)continue;
      if(prior?.retryAt>Date.now()&&(!force||['HTTP_401','HTTP_403','HTTP_429'].includes(prior.rejectionReason)))continue;
      if(!/^\d+$/.test(expert.id)){seasonAcquisitionRecord('INDIVIDUAL_EXPERT',ctx,{expert,rejectionReason:'DIRECTORY_ID_UNRESOLVED'});continue;}
      if(!Number.isFinite(expert.sourceUpdatedAt)||expert.sourceUpdatedAt>Date.now()||Date.now()-expert.sourceUpdatedAt>72*3600000){seasonAcquisitionRecord('INDIVIDUAL_EXPERT',ctx,{expert,rejectionReason:'STALE_SOURCE'});continue;}
      let response=null;
      try{
        response=await fpProxyRequest(`/nfl/${context.season}/consensus-rankings?week=${context.week}&position=${position}&scoring=HALF&filters=${expert.id}&experts=show`,{timeoutMs:8000,preserveMalformed:true});
        if(lastDraftContext?.season!==season)return;
        const rejection=seasonAcquisitionHttpReason(response)||api.individualPayloadReason(response.data,{...ctx,expertId:expert.id,expertName:expert.name,sourceUpdatedAt:expert.sourceUpdatedAt});
        if(rejection){const record=seasonAcquisitionRecord('INDIVIDUAL_EXPERT',ctx,{expert,response,rejectionReason:rejection});if(['HTTP_401','HTTP_403','HTTP_429'].includes(rejection))seasonDecisionRetryAt=record.retryAt;continue;}
        let mappingRejected=0,lockRejected=0;
        const ranks=response.data.players.filter(r=>Number(r.rank_ecr)<=api.POLICY.depth[position]).flatMap(r=>{const mapped=globalThis.PittiWeeklyEvidenceV2.mapFantasyProsPlayer(r,index);if(!mapped.ok){mappingRejected++;return[];}const teamGame=gameApi?.validateSnapshot(game,context,Date.now()).ok?gameApi.contextForTeam(game,seasonDstTeam(mapped.player.team)):null;if(teamGame?.status!=='VERIFIED'||!Number.isFinite(Date.parse(teamGame.kickoffAt))){lockRejected++;return[];}return[{playerId:mapped.player.id,rank:Number(r.rank_ecr),rankingLockAt:Date.parse(teamGame.kickoffAt),sourceUpdatedAt:expert.sourceUpdatedAt}];});
        const next=api.captureSnapshot(cached,{schema:'pitti.expert-week-snapshot.v1',...context,position,expertId:expert.id,expertName:expert.name,priorAccuracy:expert.priorAccuracy,effectiveWeight:expert.effectiveWeight,channel:'WEEKLY',sourceUrl:'https://api.fantasypros.com/public/v2/json/nfl/'+context.season+'/consensus-rankings',ranks},Date.now());
        const reason=lockRejected?'GAME_LOCK_CONTEXT_UNAVAILABLE':mappingRejected&&ranks.length<api.POLICY.depth[position]*.7?'PLAYER_MAPPING_INSUFFICIENT':!snapshotFresh(next,position)?'CURRENT_PLAYER_ROWS_LOCKED':null;
        seasonAcquisitionRecord('INDIVIDUAL_EXPERT',ctx,{expert,response,rejectionReason:reason,mappedRows:ranks.length,mappingRejected,lockRejected});
        learning.snapshots=learning.snapshots.filter(s=>!(s.season===context.season&&s.week===context.week&&s.position===position&&s.expertId===expert.id));if(next)learning.snapshots.push(next);
      }catch(error){if(lastDraftContext?.season!==season)return;const record=seasonAcquisitionRecord('INDIVIDUAL_EXPERT',ctx,{expert,response,error});if(['HTTP_401','HTTP_403','HTTP_429'].includes(record.rejectionReason))seasonDecisionRetryAt=record.retryAt;}finally{await seasonUiYield();}
    }
    if(lastDraftContext?.season!==season)return;
    for(const position of api.POSITIONS){const directory=canonicalSeasonExperts(source,position,context).map(e=>({...e,currentRankVerified:learning.snapshots.some(s=>s.season===context.season&&s.week===context.week&&s.position===position&&s.expertId===String(e.id)&&s.expertName===e.name&&snapshotFresh(s,position))}));learning.panels[position]=api.adaptivePanel({...context,position,directory,ledger:learning.ledger,completedWeeks:completed,previous:oldPanels[position]});}
    learning.snapshots=learning.snapshots.filter(s=>s.season===context.season&&s.week>=context.week-2);learning.ledger=learning.ledger.filter(r=>r.season===context.season).slice(-2000);seasonDecisionPersistLearning();seasonAcquisitionPersist(context);await prepareSeasonDecisionEvidence(season);if(lastDraftContext?.season!==season)return;queueSeasonRerender(false,'decision-sources');
  }catch{seasonDecisionRetryAt=Date.now()+15*60000;}})();seasonDecisionSourceFlight=flight;try{await flight;}finally{if(seasonDecisionSourceFlight===flight)seasonDecisionSourceFlight=null;}
}
async function prepareSeasonDecisionEvidence(season){
  const api=globalThis.PittiSeasonDecisionV1,c=lastDraftContext;if(!api||c?.season!==season)return;const context=seasonDisplayContext(season),weekly=store.get(globalThis.PittiWeeklyEvidenceV2?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null),source=seasonDecisionSources,learning=seasonDecisionReadLearning(),records=context.records,models={},projectionRanks=new Map(),usageById=new Map(),recordsById=new Map();
  for(const r of records){const key=String(r.playerId),list=recordsById.get(key)||[];list.push(r);recordsById.set(key,list);}
  for(const r of source?.usage?.records||[]){const list=usageById.get(r.playerId)||[];list.push(r);usageById.set(r.playerId,list);}
  for(const position of api.POSITIONS){const list=[];let count=0;for(const [id,rs]of recordsById){if(!rs.some(r=>r.position===position&&r.metric==='projected_points'))continue;const metric=seasonEvidenceValue(rs,id,'projected_points',context.context,context.now);if(metric.status==='VERIFIED')list.push({playerId:id,value:metric.value});if(++count%40===0)await seasonUiYield();}list.sort((a,b)=>b.value-a.value||a.playerId.localeCompare(b.playerId));list.forEach((r,i)=>projectionRanks.set(r.playerId,i+1));}
  const rows=[...(c.seasonRows||[]),...(c.rankedAvailable||[]).map(p=>p.p?p:{p,seasonStatus:'ACTIVE'})],reactions=seasonNewsReactions(loadResearchEvents(),store.get('v190_roleGraphs',[]),season),all=new Map(rows.filter(r=>api.POSITIONS.includes(r.p?.pos)).map(r=>[String(r.p.id),r]));let n=0;
  for(const [id,row]of all){if(lastDraftContext!==c)return;const p=row.p,projection=seasonEvidenceValue(recordsById.get(id)||[],id,'projected_points',context.context,context.now),game=context.valid?context.api.contextForTeam(context.snapshot,seasonDstTeam(p.team),context.now):null,eligible=seasonCurrentWeekEligibility(row,season,context.now).eligible;
    const usage=api.usageEvidence(id,p.pos,source?.usage?{...source.usage,records:usageById.get(id)||[]}:null,{...context.context,kickoffAt:Date.parse(game?.kickoffAt),now:context.now}),weighted=api.weightedRank(learning.panels[p.pos],id,learning.snapshots,{...context.context,now:context.now}),axis=v=>v?.status==='VERIFIED'?{...v,confidence:.65}:{status:'UNAVAILABLE',grade:'UNKNOWN',confidence:0},news=api.roleNews(reactions,id,Date.parse(projection.sourcePublishedAt||''),context.now);
    models[id]=api.playerDecision({playerId:id,week:context.context.week,position:p.pos,eligibility:eligible&&projection.status==='VERIFIED',locked:game?.locked===true,projection:{value:projection.status==='VERIFIED'?projection.value:null,provider:projection.sourceId||null,sourcePublishedAt:projection.sourcePublishedAt||null},projectionRank:projectionRanks.get(id)||null,weightedExpertPanel:weighted,usage,matchup:axis(seasonMatchupSignal(p,game,context)),environment:axis(seasonEnvironmentSignal(p,game,context)),weather:game?.roof==='DOME'&&!game.locked?{status:'VERIFIED',grade:'NEUTRAL',confidence:1,detail:'DOME',provenance:{sourceId:game.sourceId,roof:'DOME'}}:axis(seasonWeatherSignal(p,game)),currentRoleNews:news});
    models[id].expiresAt=Math.min(context.now+3600000,...[projection.expiresAt,models[id].matchup.status==='VERIFIED'?context.wrMatchup?.expiresAt:null,news.sourcePublishedAt?news.sourcePublishedAt+24*3600000:null,game?.expiresAt,game?.vegas?.expiresAt,game?.weather?.expiresAt,source?.usage?.verifiedAt?source.usage.verifiedAt+36*3600000:null,...(weighted.experts||[]).filter(e=>e.freshnessState==='VERIFIED').map(e=>e.sourceUpdatedAt+72*3600000)].filter(t=>Number.isFinite(t)&&t>context.now));
    if(++n%40===0)await seasonUiYield();
  }
  if(lastDraftContext===c)seasonDecisionModels={schema:api.VERSION,...context.context,weeklySnapshotId:weekly?.snapshotId,generatedAt:Date.now(),models};
}
function seasonDecisionCached(playerId,season=lastDraftContext?.season){
  const context=seasonEvidenceContext(season),cache=seasonDecisionModels,weekly=store.get(globalThis.PittiWeeklyEvidenceV2?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null),now=Date.now();if(cache?.season!==context.season||cache.week!==context.week||cache.weeklySnapshotId!==weekly?.snapshotId||now<cache.generatedAt||now-cache.generatedAt>3600000)return null;const model=cache.models[String(playerId)];return model&&model.expiresAt>now?model:null;
}
function seasonDecisionDiagnostic(rows){
  const api=globalThis.PittiSeasonDecisionV1,learning=seasonDecisionReadLearning(),context=seasonEvidenceContext();return{version:api.VERSION,nearTie:api.POLICY.nearTie,nearTieMethod:api.POLICY.nearTieMethod,historicalCalibration:'INSUFFICIENT_REPRODUCIBLE_SAME_PROVIDER_PRELOCK_HISTORY',expertEngine:{phase:api.phaseForWeek(context.week),completedWeeks:seasonDecisionSources?.usage?.completedWeeks||[],accuracyMethod:api.POLICY.accuracyMethod,priorMethod:'2025_IN_SEASON_POSITIONAL_ORDINAL_CATEGORIES',shrinkageMethod:'SIX_EQUIVALENT_PRIOR_WEEKS',weightMovementBound:api.POLICY.movement,maxWeight:api.POLICY.maxWeight,panelsByPosition:learning.panels,lastUpdate:Math.max(0,...Object.values(learning.panels).map(p=>p.lastUpdate||0))},sourceHealth:seasonDecisionSources?.failures||{source:'NOT_ACQUIRED'},players:rows.filter(r=>api.POSITIONS.includes(r.p.pos)).map(r=>{const m=seasonDecisionCached(r.p.id);return m?{id:m.playerId,name:r.p.name,projection:m.baselineProjection,projectionRank:m.projectionPositionRank,weightedExpertRank:m.weightedExpertPanel.rank??null,expertCoverage:m.weightedExpertPanel.coverage??0,opportunityGrade:m.opportunity.grade,trajectoryGrade:m.trajectory.grade,matchupGrade:m.matchup.grade,environmentGrade:m.environment.grade,ceilingGrade:m.floorCeiling.ceilingGrade??null,decisionLean:m.decision.lean,decisionConfidence:m.decision.confidence,reasons:m.decision.reasonsFor,unresolved:m.decision.unresolved}:{id:String(r.p.id),name:r.p.name,status:'CURRENT_DECISION_EVIDENCE_UNAVAILABLE'};})};
}

function seasonWaiverResearchIdentity(){
 try{
  const events=JSON.parse(localStorage.getItem(researchCacheKey())||'[]'),c=lastDraftContext,now=Date.now();
  if(!Array.isArray(events)||!Array.isArray(c?.rankedAvailable)||!Array.isArray(c?.seasonRows))return null;
  const players=[...c.rankedAvailable.map(p=>p.p||p),...c.seasonRows.map(r=>r.p)];
  if(players.some(p=>!p?.id||!p.name))return null;
  const rows=[];
  for(const e of events){
   if(!e||typeof e!=='object'||Array.isArray(e)||!Array.isArray(e.flags))return null;
   if(!players.some(p=>(e.playerId&&String(p.id)===e.playerId)||norm(p.name)===e.playerKey))continue;
   const published=Number(e.sourcePublishedAt||0),freshAt=Number(e.sourcePublishedAt||e.eventOccurredAt||e.observedAt||0);
   // Bind decision fields and effective time gates; ingestion/display metadata is immaterial.
   rows.push(JSON.stringify([e.playerId,e.playerKey,[...new Set(e.flags.map(String))].sort(),e.critical,e.freshnessVerified,!!e.payload?.requiresEvaluation,e.verified,e.status,e.conflict,e.confidence,e.sourceId,e.sourceUrl,published,e.verifiedAt,
    published>0&&published<=e.verifiedAt&&e.verifiedAt<=now&&now-published<=7*86400000,
    !!freshAt&&freshAt<=now+3600000&&now-freshAt<=7*86400000]));
  }
  return JSON.stringify(rows.sort());
 }catch{return null;}
}
function seasonWaiverDiagnosticBinding(){
 const c=lastDraftContext,s=c?.season;
 return{context:c,revision:seasonRenderRevision,research:seasonWaiverResearchIdentity(),deadline:seasonDecisionDeadline(c,Date.now()),inputs:JSON.stringify([seasonTradeInputIdentity(),store.get('v190_seasonEvidence',null)]),ownership:JSON.stringify([s?.ownership,s?.league_rosters,s?.my_roster?.roster_id,s?.league_id,s?.generated_at,s?.league]),capturedAt:Date.now()};
}
function seasonWaiverDiagnostic(){
 const pairs=lastPostDraftPairs,b=pairs?.diagnosticBinding;
 if(!b)return{status:'UNAVAILABLE',reason:'NO_BOUND_COMPARISON_SNAPSHOT',samples:[]};
 const now=Date.now(),live=seasonWaiverDiagnosticBinding();
 if(typeof b.research!=='string'||b.research!==live.research||b.context!==live.context||b.revision!==live.revision||now<b.capturedAt||now>=b.deadline||b.inputs!==live.inputs||b.ownership!==live.ownership)return{status:'SUPERSEDED',revision:b.revision,currentRevision:live.revision,samples:[]};
 const id=v=>/^[A-Za-z0-9_-]{1,80}$/.test(String(v??''))?String(v):null;
 const code=v=>/^[A-Z][A-Z0-9_]{0,79}$/.test(String(v??''))?v:'UNKNOWN';
 const selected=pairs.slice(0,4),samples=selected.map(x=>{const d=x.structural?.diagnostic;return{addPlayerId:id(x.fa?.p?.id),dropPlayerId:id(x.drop?.p?.id),status:code(d?.status),firstBlocker:d?.status==='EVALUATED'?null:code(d?.reason),affectedPlayerId:id(d?.playerId),cause:d?.status==='EVALUATED'?null:code(d?.cause),phase:code(d?.phase),selection:x.selectionDiagnostic??null};});
 return{status:'CURRENT',revision:b.revision,capturedAt:b.capturedAt,scope:'BOUNDED_STORED_PAIR_SELECTION_NOT_ALL_EVALUATIONS',storedPairs:pairs.length,omittedPairs:Math.max(0,pairs.length-selected.length),samples};
}
function seasonDataDiagnostic(){
 const c=lastDraftContext,context=seasonEvidenceContext(c?.season),api=globalThis.PittiWeeklyEvidenceV2,w=store.get(api?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null),gapi=globalThis.PittiGameContextV1,g=store.get(gapi?.CACHE_KEY||'pitti.game-context.v1.current',null),b=store.get(BOONE_TRADE_VALUE_CACHE_KEY,null),now=Date.now(),valid=api?.validateSnapshot?.(w,context,now)?.ok===true;
 const active=(c?.seasonRows||[]).filter(r=>r.seasonStatus==='ACTIVE'),records=valid?w.records:[],gamesValid=gapi?.validateSnapshot?.(g,context,now)?.ok===true;
 const roster=active.map(r=>{const p=r.p,m=seasonEvidenceValue(records,p.id,'projected_points',context,now),rejection=w?.rejections?.find(x=>String(x.playerId||'')===String(p.id)||x.name===p.name);return{id:String(p.id),name:p.name,position:p.pos,status:p.injury||null,projection:m.status==='VERIFIED'?m.value:null,provider:m.status==='VERIFIED'?m.sourceId:null,reason:m.status==='VERIFIED'?null:rejection?.reason||(!valid?'CURRENT_SNAPSHOT_UNAVAILABLE':'NO_PROVIDER_ROW_FOR_PLAYER')};});
 const positions=Object.fromEntries(SEASON_PROJECTION_POSITIONS.map(p=>{const v=w?.lanes?.projections?.coverage?.positions?.[p]||{},f=w?.lanes?.projections?.fallback?.coverage?.[p]||{};return[p,{status:v.status||'UNAVAILABLE',reason:v.reason||null,sourceRows:v.sourceRows||0,numericRows:v.numericPointsHalf||0,mappedRows:v.mappedRows||0,consumerUsable:records.filter(r=>r.metric==='projected_points'&&r.position===p&&api.weeklyRecordChronology(r,context,now)).length,fallbackSource:f.sourceRows||0,fallbackMapped:f.mappedRows||0,fallbackRejected:f.rejectedRows||0,rejects:v.rejectReasonCounts||{}}]}));
 const relevant=new Set(active.map(r=>seasonDstTeam(r.p.team))),games=gamesValid?(g.games||[]).filter(x=>relevant.has(x.homeTeam)||relevant.has(x.awayTeam)).map(x=>{const game=gapi.contextForTeam(g,x.homeTeam,now);return{event:x.eventId,teams:[x.homeTeam,x.awayTeam],kickoff:x.kickoffAt,venue:x.venue,roof:x.roof,weather:{status:game.weather?.status,reason:game.weather?.reason||null,provider:game.weather?.sourceId||null,forecastAt:game.weather?.forecastAt||null},odds:{status:game.vegas?.status,reason:game.vegas?.reason||null,provider:game.vegas?.provider||null,total:game.vegas?.total??null,homeSpread:game.vegas?.homeSpread??null,homeTotal:game.vegas?.homeImpliedTotal??null,awayTotal:game.vegas?.awayImpliedTotal??null}}}):[];
 const ranks={};for(const lane of ['expertWeeklyRanks','pittiSelectedWeeklyRanks']){const v=w?.lanes?.[lane];ranks[lane]={status:v?.status||'UNAVAILABLE',positions:Object.fromEntries(WEEKLY_PROJECTION_POSITIONS.map(p=>{const x=v?.coverage?.positions?.[p]||{};return[p,{status:x.status||'UNAVAILABLE',reason:x.primaryRejectionReason||x.reason||null,sourceRows:x.sourceRows||0,mappedRows:x.mappedRows||0,requestedExperts:(x.requestedExperts||[]).map(e=>({id:e.id,name:e.name})),actualExperts:(x.actualExperts||[]).map(e=>({id:e.id,name:e.name})),missingExperts:(x.missingExperts||[]).map(seasonMissingExpertDiagnostic)}]}))};}
 // Read the mounted DOM in the same synchronous export; never export raw status/error text.
 const mounted=typeof document!=='undefined'&&typeof document.getElementById==='function',statusNode=mounted?document.getElementById('tradeStatus'):els.tradeStatus,listNode=mounted?document.getElementById('tradeList'):els.tradeList;
 const text=String(statusNode?.textContent||''),statusKind=/^Trades · Neuberechnung ausstehend/.test(text)?'PENDING':/^Trades (werden|wird) berechnet/.test(text)?'RUNNING':/^Trades FAIL-CLOSED/.test(text)?'FAILED':/^HOLD · Live-Ownership abgelaufen/.test(text)?'BLOCKED_OWNERSHIP':/^Trade Offer Board/.test(text)?'RESULT_BOARD':/^HOLD/.test(text)?'HOLD':text?'OTHER':'EMPTY';
 const tradePresentation={capturedAt:now,revision:typeof seasonRenderRevision==='number'?seasonRenderRevision:null,statusKind,statusPresent:!!statusNode,listPresent:!!listNode,statusReferenceMatches:statusNode===els.tradeStatus,listReferenceMatches:listNode===els.tradeList,statusConnected:typeof statusNode?.isConnected==='boolean'?statusNode.isConnected:null,visible:typeof statusNode?.getClientRects==='function'?statusNode.getClientRects().length>0:null,listNonempty:!!String(listNode?.textContent||'').trim(),watchCards:typeof listNode?.querySelectorAll==='function'?Math.min(99,listNode.querySelectorAll('.advisory-card').length):null};
 return{...seasonAcquisitionDiagnostic(context),tradePresentation,renderLifecycle:typeof seasonRenderPassCurrent==='function'?seasonRenderPassCurrent.diagnostic?.snapshot()??null:null,decisionEngine:typeof seasonDecisionDiagnostic==='function'?seasonDecisionDiagnostic(active):null,actualScores:seasonActualScoreDiagnostic(c?.season),schema:'pitti.season-data-diagnostic.v1',version:APP_VERSION,...context,capturedAt:now,weekly:{id:w?.snapshotId||null,fetchedAt:w?.fetchedAt||null,lastSuccessAt:w?.lastSuccessAt||null,valid,positions,ranks,totalPersistedRecords:w?.records?.length||0,metricCounts:api?.metricCounts?.(w)||{},persistence:api?.persistenceDiagnostic?.(w)||null,serializedCharacters:typeof localStorage==='undefined'?null:String(localStorage.getItem(api?.CACHE_KEY||'pitti.weekly-evidence.v2.current')||'').length,storage:typeof localStorage==='undefined'?null:api?.storageDiagnostics?.(localStorage)||null},rosterCoverage:[roster.filter(r=>r.projection!==null).length,roster.length],roster,gameContext:{id:g?.snapshotId||null,valid:gamesValid,games},boone:{status:validateBooneTradeValueSnapshot(b,context,now).ok?'AVAILABLE':'UNAVAILABLE',mapped:b?.coverage?.mappedRows||0,rows:b?.coverage?.sourceRows||0,edition:b?.sourceEdition||null,sourceWeek:b?.week??null,evaluationWeek:context.week,lastCheckedAt:b?.lastCheckedAt??b?.lastSuccessAt??null,sourcePublishedAt:b?.records?.[0]?.sourcePublishedAt??null,freshnessPolicy:b?.freshnessPolicy??'WEEK_BOUND_TTL',refresh:store.get('pitti.boone-trade-values.v1.refresh',null),secondarySourceGate:'PEAKED_SOURCE_CONTRACT_NOT_VERIFIED'},trade:seasonTradeDiagnostic(),waiver:seasonWaiverDiagnostic(),secretSafety:'ALLOWLIST_ONLY_NO_KEYS_HEADERS_TOKENS_OR_RAW_BODIES'};
}
async function copySeasonDataDiagnostic(){const output=JSON.stringify(seasonDataDiagnostic()),area=$('seasonDiagnosticOutput'),status=$('seasonDiagnosticStatus');try{await navigator.clipboard.writeText(output);if(status)status.textContent='Diagnose kopiert · keine Schlüssel oder Zugangsdaten.';}catch{if(area){area.hidden=false;area.value=output;area.select();}if(status)status.textContent='Diagnose markieren und kopieren · keine Zugangsdaten.';}}
const seasonDiagnosticButton=$('seasonDiagnosticCopyBtn');if(seasonDiagnosticButton)seasonDiagnosticButton.onclick=copySeasonDataDiagnostic;
// RC4230 separate copy of the already-produced acquisition report; never acquire on copy.
let lastSeasonAcquisitionReportText=null;
async function copySeasonAcquisitionDiagnostic(){
  if(lastSeasonAcquisitionReportText===null)return;
  const output=lastSeasonAcquisitionReportText,area=$('seasonDiagnosticOutput'),status=$('seasonDiagnosticStatus');
  try{await navigator.clipboard.writeText(output);if(output!==lastSeasonAcquisitionReportText)return;if(status)status.textContent='Akquisitionsdiagnose kopiert · keine Zugangsdaten.';}
  catch{if(output!==lastSeasonAcquisitionReportText)return;if(area){area.hidden=false;area.value=output;area.select();}if(status)status.textContent='Akquisitionsdiagnose markieren und kopieren · keine Zugangsdaten.';}
}
const seasonAcquisitionCopyButton=$('seasonAcquisitionCopyBtn');if(seasonAcquisitionCopyButton)seasonAcquisitionCopyButton.onclick=copySeasonAcquisitionDiagnostic;
const seasonAcquisitionAuditButton=$('seasonAcquisitionAuditBtn');if(seasonAcquisitionAuditButton)seasonAcquisitionAuditButton.onclick=async()=>{const status=$('seasonDiagnosticStatus'),area=$('seasonDiagnosticOutput');seasonAcquisitionAuditButton.disabled=true;lastSeasonAcquisitionReportText=null;if(seasonAcquisitionCopyButton)seasonAcquisitionCopyButton.disabled=true;if(area){area.value='';area.hidden=true;}try{if(status)status.textContent='Begrenzte Akquisitionsdiagnose läuft …';const report=await runSeasonAcquisitionAudit();if(report?.schema!=='pitti.season-acquisition-audit.v1')throw new Error('INVALID_ACQUISITION_REPORT');lastSeasonAcquisitionReportText=JSON.stringify(report);if(seasonAcquisitionCopyButton)seasonAcquisitionCopyButton.disabled=false;if(area){area.hidden=false;area.value=lastSeasonAcquisitionReportText;}if(status)status.textContent='Akquisitionsdiagnose bereit · keine Zugangsdaten oder Rohantworten.';}catch{if(status)status.textContent='Akquisitionsdiagnose nicht verfügbar · keine Zugangsdaten ausgegeben.';}finally{seasonAcquisitionAuditButton.disabled=false;}};

if(els.seasonRefreshEvidenceBtn)if(!legacyDraftShell)els.seasonRefreshEvidenceBtn.onclick=()=>void manualSeasonUpdate(()=>Promise.allSettled([refreshSeasonRankings({force:true,trigger:'manual'}),refreshTradeValues({force:true,trigger:'manual'})]));
if(!legacyDraftShell){
for(const el of [els.season,els.scoring])el?.addEventListener('change',()=>{renderSeasonRankingFreshness('Saison-/Scoring-Kontext geändert · alter Weekly-Evidence-Snapshot ist für diesen Kontext ungültig.');if(lastDraftContext?.players)void refreshSeasonRankings({force:true,trigger:'context-change'});});
setInterval(updateStatus,60000);
}
let livePreviewActive=false;
function populateLivePreviewPoints(){
  if(!els.livePreviewCutoff)return;
  const fixtures=loadDecisionFixtures().filter(f=>Number.isFinite(Number(f.current))&&String(f.draftId||'')===draftId(els.draftInput.value));
  const points=[...new Map(fixtures.map(f=>[Number(f.current),f])).values()].sort((a,b)=>Number(a.current)-Number(b.current));
  els.livePreviewCutoff.innerHTML='';
  if(points.length){for(const f of points){const current=Number(f.current),cut=Math.max(0,current-1);els.livePreviewCutoff.add(new Option(`Pick ${current} · Cutoff ${cut}`,String(cut)));}}
  else{for(const current of [9,12,29,32,49,52,69,72,89,92,109,112,129,132,149])els.livePreviewCutoff.add(new Option(`Pick ${current} · Cutoff ${current-1}`,String(current-1)));}
}
function setDraftSurface(name){
  if(name!=='live')name='mock';
  document.body.classList.toggle('draft-live-view',name==='live');if(name!=='live')document.body.classList.remove('live-coach-active');
  els.mockViewBtn?.classList.toggle('active',name==='mock');els.liveViewBtn?.classList.toggle('active',name==='live');
  localStorage.setItem('v118_draftSurface',name);
  if(name==='live'){
    els.draftMode.value='live';
    if(els.autoRefresh.checked){els.autoRefresh.checked=false;setAuto();}
    populateLivePreviewPoints();
    renderLiveManagerModeStatus();
    if(els.liveLockStatus){els.liveLockStatus.className='notice ok';els.liveLockStatus.textContent=`LIVE-Engine aktiv · Slot ${els.slot.value} · Progressive/Panel-/Manager-State unverändert.`;}
  }else{
    livePreviewActive=false;if(els.livePreviewExitBtn)els.livePreviewExitBtn.hidden=true;
    if(els.livePreviewStatus)els.livePreviewStatus.textContent='Vorschau inaktiv.';
    if(els.draftMode.value==='live')els.draftMode.value='mock';
  }
  persist();updateStatus();
}
if(!legacyDraftShell){
if(els.mockViewBtn)els.mockViewBtn.onclick=()=>setDraftSurface('mock');
if(els.liveViewBtn)els.liveViewBtn.onclick=()=>setDraftSurface('live');
if(els.livePreviewBtn)els.livePreviewBtn.onclick=async()=>{try{livePreviewActive=true;els.draftMode.value='live';els.livePreviewExitBtn.hidden=false;els.livePreviewStatus.className='notice warn';els.livePreviewStatus.textContent='Read-only Vorschau aktiv …';await refresh();document.body.classList.add('live-coach-active');els.livePreviewStatus.className='notice ok';els.livePreviewStatus.textContent=`Read-only LIVE-Vorschau bei Pick ${Number(els.livePreviewCutoff.value)+1}. Keine Forecast-/Decision-Fixtures geschrieben.`;}catch(e){livePreviewActive=false;els.livePreviewStatus.className='notice bad';els.livePreviewStatus.textContent=e.message;}};
if(els.livePreviewExitBtn)els.livePreviewExitBtn.onclick=()=>{livePreviewActive=false;document.body.classList.remove('live-coach-active');els.livePreviewExitBtn.hidden=true;els.livePreviewStatus.className='notice';els.livePreviewStatus.textContent='Vorschau inaktiv. Nächste Analyse verwendet den echten Draftzustand.';};
}
function setWorkspace(name){
  const valid=['draft','roster','waiver','trade','live'];if(!valid.includes(name))name='roster';
  if(typeof seasonRenderPassCurrent==='function')seasonRenderPassCurrent.diagnostic?.record('NAVIGATION',{workspace:name});
  if(document.body?.dataset)document.body.dataset.workspace=name;
  localStorage.setItem('v117_workspace',name);
  document.querySelectorAll('[data-workspace]').forEach(el=>{el.hidden=el.dataset.workspace!==name});
  document.querySelectorAll('[data-season-only]').forEach(el=>{el.hidden=name==='draft'});
  document.querySelectorAll('[data-workspace-target]').forEach(btn=>{btn.classList.toggle('active',btn.dataset.workspaceTarget===name);btn.setAttribute('aria-pressed',btn.dataset.workspaceTarget===name?'true':'false')});
  renderSeasonRankingFreshness();
}
// Startup-critical workspace restoration must be best-effort. Android storage/UI edge cases
// must not prevent the physical Season startup marker below from executing.
if(!legacyDraftShell){
try{document.querySelectorAll('[data-workspace-target]').forEach(btn=>btn.addEventListener('click',()=>setWorkspace(btn.dataset.workspaceTarget)))}catch(e){console.warn('Workspace control binding skipped',e)}
try{setDraftSurface(store.text('v118_draftSurface','mock')||'mock')}catch(e){console.warn('Draft surface restore skipped',e)}
try{setWorkspace(store.text('v117_workspace','roster')||'roster')}catch(e){console.warn('Workspace restore skipped',e)}
// Optional research-cache UI must never be allowed to abort Season control wiring.
try{updateResearchCacheStatus()}catch(e){console.warn('Research cache status startup recovery',e)}
}

// Derived v2/v3/v4/v5 panels are intentionally not persisted as a second full localStorage
// copy. Rebuild them deterministically from the persisted per-expert caches on every app
// startup; otherwise a clean reopen leaves v4/v5 source counts present but COMPLETE=0 and
// disables both selectors until "Alles aktualisieren" is run again.
function rehydrateDerivedExpertPanelsOnStartup(){
  try{
    ensureExpertV2Panels();
    ensureExpertV3Panels();
    ensureExpertV4Panels();
    ensureExpertV5Panels();
    syncAnalysisExpertSelector();
  }catch(e){
    console.warn('Derived expert-panel startup rehydration failed',e);
  }
}
const SEASON_RANKING_AUTO_MS=3*60*60*1000,SEASON_RANKING_RETRY_MS=45*60*1000;
let seasonRankingRefreshBusy=false;
function persistSeasonProjectionRetryAfter(results,observedAt=Date.now()){
  const delays=(Array.isArray(results)?results:[]).filter(result=>result?.status==='rejected').map(result=>Number(result.reason?.retryAfterMs)).filter(delay=>Number.isFinite(delay)&&delay>0);
  if(!delays.length)return Number(store.get('pitti.weekly-evidence.v2.retryAfterUntil',0))||0;
  const key='pitti.weekly-evidence.v2.retryAfterUntil',current=Number(store.get(key,0))||0,next=observedAt+Math.max(...delays),until=Math.max(current,next);
  try{store.set(key,until)}catch(error){console.warn('Weekly Evidence Retry-After metadata could not be persisted; verified projection publication continues',error)}
  return until;
}
function persistSeasonWeeklyMetadata(key,value){
  try{store.set(key,value);return true}catch(error){console.warn('Weekly Evidence auxiliary metadata could not be persisted; committed snapshot remains authoritative',key,error);return false}
}
function seasonProjectionCoverage(snapshot){
  const positions=snapshot?.lanes?.projections?.coverage?.positions||{},statuses=Object.fromEntries(SEASON_PROJECTION_POSITIONS.map(position=>[position,String(positions[position]?.status||'UNAVAILABLE')]));
  const lane=String(snapshot?.lanes?.projections?.status||'UNAVAILABLE'),complete=lane==='AVAILABLE'&&SEASON_PROJECTION_POSITIONS.every(position=>statuses[position]==='AVAILABLE');
  const fallback=SEASON_PROJECTION_POSITIONS.filter(position=>positions[position]?.reason==='LABELED_SLEEPER_FALLBACK').length,sourceLabel=fallback===SEASON_PROJECTION_POSITIONS.length?'Sleeper/Rotowire-Fallback-Projektionen verifiziert':fallback?'Weekly Projections aus mehreren Quellen verifiziert':'Weekly Projections verifiziert';
  return{lane,statuses,complete,sourceLabel,label:`Projections ${lane} · ${SEASON_PROJECTION_POSITIONS.map(position=>`${position} ${statuses[position]}`).join(' · ')}`};
}
function renderSeasonRankingFreshness(note=''){
  if(!els.seasonRankingAge&&!els.seasonRankingStatus)return;
  const api=globalThis.PittiWeeklyEvidenceV2,snapshot=store.get(api?.CACHE_KEY||'pitti.weekly-evidence.v2.current',null),now=Date.now(),validation=api?.validateSnapshot?.(snapshot,seasonEvidenceContext(),now)||{ok:false,reason:'WEEKLY_EVIDENCE_MODULE_MISSING'},valid=validation.ok===true,t=valid?Number(snapshot.lastSuccessAt||0):0,age=t?now-t:Infinity;
  const coverage=valid?seasonProjectionCoverage(snapshot):seasonProjectionCoverage(null),refreshFailed=/fehlgeschlagen|fail/i.test(note),retained=refreshFailed&&valid;
  const label=!t?'nicht geladen':age<60*60*1000?Math.max(1,Math.round(age/60000))+' Min.':age<24*60*60*1000?Math.round(age/3600000)+' Std.':Math.floor(age/86400000)+' Tag(e)';
  if(els.seasonRankingAge){els.seasonRankingAge.textContent=label;els.seasonRankingAge.className=!t?'bad':age>SEASON_RANKING_AUTO_MS||!coverage.complete?'warn':'ok';}
  if(els.seasonRankingStatus&&!seasonRankingRefreshBusy){
    const base=!valid?(refreshFailed?`${note} · kein gültiger aktueller Projection-Snapshot verfügbar`:`Keine gültige aktuelle Weekly Evidence (${validation.reason}). Automatische Prüfung wird versucht.`):retained?`${note} · letzter verifizierter gültiger Snapshot wird unverändert beibehalten`:(note||(age>SEASON_RANKING_AUTO_MS?'Weekly Evidence älter als 3 Std. · automatische Prüfung wird versucht.':coverage.complete?coverage.sourceLabel+' · Expert-Ranks/Matchup-Lanes bleiben separat fail-closed.':'Weekly Projections nur teilweise aktualisiert · nicht verfügbare Positionen können unveränderte ältere Evidenz enthalten.'));
    els.seasonRankingStatus.className='notice '+(!t?'bad':age>SEASON_RANKING_AUTO_MS||!coverage.complete?'warn':'ok');
    els.seasonRankingStatus.textContent=`${base} · ${coverage.label}.`;
  }
  if(typeof syncRosterRawNotes==='function')syncRosterRawNotes();
  renderSeasonDataCompactHeader();
}
let seasonGameContextFlight=null;
function seasonGameContextEquivalent(previous,next,context,now=Date.now()){
 const api=globalThis.PittiGameContextV1;
 // Ignore only locally generated acquisition identity, never nested source
 // timestamps/provenance. Retain the old bytes and deadlines on equivalence.
 const fresh=s=>api?.validateSnapshot?.(s,context,now)?.ok===true&&(s.byes===undefined||Array.isArray(s.byes)&&s.byes.every(b=>api?.contextForTeam?.(s,b?.team,now)?.status==='BYE'))&&s.games.every(g=>
  Number.isFinite(g.verifiedAt)&&g.verifiedAt<=now&&Number.isFinite(g.expiresAt)&&g.expiresAt>now&&
  !(g.gameState==='PREGAME'&&Date.parse(g.kickoffAt)<=now)&&
  [g.weather,g.vegas].every(e=>e?.status!=='VERIFIED'||Number.isFinite(e.verifiedAt)&&e.verifiedAt<=now&&Number.isFinite(e.expiresAt)&&e.expiresAt>now));
 if(!fresh(previous)||!fresh(next)||next.verifiedAt<previous.verifiedAt||next.expiresAt<previous.expiresAt)return false;
 const content=s=>JSON.stringify({...s,snapshotId:null,verifiedAt:null,expiresAt:null,byes:Array.isArray(s.byes)?s.byes.map(b=>({...b,verifiedAt:null,expiresAt:null})):s.byes,games:s.games.map(g=>({...g,verifiedAt:null,expiresAt:null}))});
 return content(previous)===content(next)&&next.games.every((g,i)=>g.verifiedAt>=previous.games[i].verifiedAt&&g.expiresAt>=previous.games[i].expiresAt);
}
async function refreshSeasonGameContext({season,week}){
 const api=globalThis.PittiGameContextV1;if(!api)return;const previous=store.get(api.CACHE_KEY,null);const statusRefresh=previous?.games?.some(g=>!g.gameState||g.gameState==='LIVE'||g.gameState==='PREGAME'&&Date.now()>=Date.parse(g.kickoffAt));if(api.validateSnapshot(previous,{season,week})?.ok&&previous.games.every(g=>g.gameState)&&Date.now()-previous.verifiedAt<(statusRefresh?60000:15*60000))return previous;
 const key=season+'|'+week,context=lastDraftContext,current=()=>lastDraftContext===context&&seasonEvidenceContext().season===season&&seasonEvidenceContext().week===week;
 if(seasonGameContextFlight?.key===key&&seasonGameContextFlight.context===context)return seasonGameContextFlight.promise;
 const flight={key,context,promise:null};flight.promise=(async()=>{
 try{const r=await fetch('/api/nfl-week-context?season='+season+'&week='+week,{cache:'no-store'}),p=await r.json();if(!current())return;
  const snapshot=r.ok?api.buildSnapshot({...p,verifiedAt:Date.now()}):api.failureSnapshot({season,week,reason:p.failureType||'UPSTREAM_UNAVAILABLE'}),retained=store.get(api.CACHE_KEY,null);
  // The general snapshot defaults unknown states to PREGAME. FLEX needs explicit evidence.
  if(snapshot.status==='AVAILABLE'){
    const scheduled=t=>t?.state==='pre'&&t.completed===false&&t.name==='STATUS_SCHEDULED';
    for(const game of snapshot.games){
      const event=p.events.find(e=>String(e.id)===game.eventId);
      if(scheduled(event?.status?.type)&&scheduled(event?.competitions?.[0]?.status?.type))game.flexScheduled=true;
    }
  }
  if(seasonGameContextEquivalent(retained,snapshot,{season,week})){seasonRenderPassCurrent.diagnostic?.record('GAME_UNCHANGED',{trigger:'game'});return retained;}
  persistSeasonWeeklyMetadata(api.CACHE_KEY,snapshot);queueSeasonRerender(false,'game');return snapshot;
 }catch{if(current()){persistSeasonWeeklyMetadata(api.CACHE_KEY,api.failureSnapshot({season,week,reason:'CONTEXT_FETCH_FAILED'}));queueSeasonRerender(false,'game');}}
 })();seasonGameContextFlight=flight;try{return await flight.promise;}finally{if(seasonGameContextFlight===flight)seasonGameContextFlight=null;}
}
async function refreshSeasonDstProjections({season,week}){
  const api=globalThis.PittiWeeklyEvidenceV2,key='pitti.weekly-dst.v1.current';
  try{
    const response=await fpProxyRequest('/nfl/'+season+'/projections?week='+week+'&position=DST',{preserveMalformed:true});
    if(!response.ok)throw Error('DST_HTTP_'+response.status);
    const result=api.projectionLane({DST:{providerPayload:response.data,requestProvenance:{season,week,position:'DST',scope:'WEEKLY',queryShape:'EXPLICIT_WEEK_POSITION_ROS_OMITTED'}}},{season,week,scoring:'HALF_PPR',sleeperPlayers:lastDraftContext.players,verifiedAt:Date.now(),positions:['DST']});
    const snapshot={season,week,status:result.lane.status,records:result.records,coverage:result.lane.coverage,verifiedAt:Date.now()};persistSeasonWeeklyMetadata(key,snapshot);return snapshot;
  }catch(error){const snapshot={season,week,status:'UNAVAILABLE',records:[],reason:String(error?.message||error)};persistSeasonWeeklyMetadata(key,snapshot);return snapshot;}
}
async function refreshSeasonRankings({force=false,auto=false,trigger='startup'}={}){
  if(seasonRankingRefreshBusy){if(els.seasonRankingStatus)els.seasonRankingStatus.textContent='Weekly-Evidence-Prüfung läuft bereits …';return{ok:false,busy:true};}
  const api=globalThis.PittiWeeklyEvidenceV2;
  if(!api){renderSeasonRankingFreshness('Weekly-Evidence-v2-Modul fehlt · keine Saisonentscheidung freigegeben.');return{ok:false,error:'WEEKLY_EVIDENCE_MODULE_MISSING'};}
  const now=Date.now(),previous=store.get(api.CACHE_KEY,null),last=Number(previous?.lastSuccessAt||0),attempt=Number(store.get('pitti.weekly-evidence.v2.lastAttempt',0)),retryAfterUntil=Number(store.get('pitti.weekly-evidence.v2.retryAfterUntil',0));
  if(!navigator.onLine){renderSeasonRankingFreshness('Offline · letzter verifizierter Ranking-Stand bleibt aktiv.');return{ok:false,offline:true};}
  if(!lastDraftContext?.players){renderSeasonRankingFreshness('Weekly Evidence wartet auf das Sleeper-Spielerverzeichnis.');return{ok:false,skipped:'players-unavailable'};}
  seasonRankingRefreshBusy=true;
  let superseded=()=>false;
  const obsolete={ok:false,skipped:'week-superseded'};
  let completionNote='',persistedProjectionSnapshot=null,persistedAuthoritativeSnapshot=null;
  
  if(els.seasonRefreshEvidenceBtn)els.seasonRefreshEvidenceBtn.disabled=true;
  if(els.seasonRankingStatus){els.seasonRankingStatus.className='notice';els.seasonRankingStatus.textContent='Weekly Projections QB/RB/WR/TE/K/DST werden atomar geprüft …';}
  try{
    if(typeof renderSeasonDataCompactHeader==='function')renderSeasonDataCompactHeader();
    const season=Number(els.season.value.trim()),week=await currentSleeperNflWeek(season),payloads={},rankingPayloads={};
    // Another tab can advance the shared snapshot during either acquisition stage.
    superseded=()=>{
      const saved=store.get(api.CACHE_KEY,null),savedWeek=Number(saved?.week);
      return Number(saved?.season)===season&&Number.isInteger(savedWeek)&&savedWeek>week&&savedWeek<=18
        &&(persistedProjectionSnapshot!==null||saved.snapshotId!==previous?.snapshotId);
    };
    if(superseded())return obsolete;
    // Sleeper week authority precedes cache freshness and optional provider gates.
    // Preserve old snapshot bytes on failure, but immediately stop consuming them.
    const priorWeek=Number(lastDraftContext?.season?.current_nfl_week??lastDraftContext?.season?.transaction_round??lastDraftContext?.season?.league?.settings?.leg);
    if(lastDraftContext?.season)lastDraftContext.season.current_nfl_week=week;
    if(Number.isInteger(priorWeek)&&priorWeek!==week){
      // Retire the old cards immediately, even if the new schedule stalls or fails.
      if(typeof syncAvailabilityNotes==='function')syncAvailabilityNotes();
      queueSeasonRerender(false,'weekly');
    }
    const gamePromise=refreshSeasonGameContext({season,week});
    if(typeof syncAvailabilityNotes==='function')gamePromise.then(syncAvailabilityNotes).catch(()=>{});
    const sameContext=Number(previous?.season)===season&&Number(previous?.week)===week;
    const valid=api.validateSnapshot?.(previous,{season,week,scoring:els.scoring.value},now)?.ok===true;
    if(!force&&valid&&last&&now-last<SEASON_RANKING_AUTO_MS){
      const byPosition=seasonAcquisitionStore({season,week}).projectionAcquisition.byPosition;
      for(const position of SEASON_PROJECTION_POSITIONS){
        const cachedSources=['fantasypros','sleeper_rotowire'].filter(id=>previous.records.some(r=>r.position===position&&r.metric==='projected_points'&&r.sourceId===id));
        byPosition[position]={...byPosition[position],position,lastRefresh:'FRESH_CACHE',cacheHitAt:now,cachedSources};
      }
      seasonAcquisitionPersist({season,week});
      return{ok:true,skipped:'fresh'};
    }
    if(retryAfterUntil>now){completionNote='FantasyPros Rate Limit · erneuter Versuch nach Retry-After.';return{ok:false,skipped:'retry-after'};}
    if(auto&&sameContext&&attempt&&now-attempt<SEASON_RANKING_RETRY_MS){completionNote='Automatischer Ranking-Refresh nach letztem Versuch vorübergehend gedrosselt.';return{ok:false,skipped:'retry-throttle'};}
    // Bound the optional feed through JSON body completion so a stalled stream
    // cannot keep both manual refresh buttons waiting on this Weekly run.
    const publicPromise=(async()=>{
      try{return await jf('/api/weekly-public-evidence?season='+season+'&week='+week,'Weekly Public Evidence',10000);}
      catch{return null;}
    })();
        persistSeasonWeeklyMetadata('pitti.weekly-evidence.v2.lastAttempt',now);
    const responses=await Promise.allSettled(SEASON_PROJECTION_POSITIONS.map(async position=>{
      // FantasyPros documents `week` as the projections endpoint's weekly selector.
      // The weekly request explicitly selects week/position and omits ROS and scoring.
      const bound=lastDraftContext.season,path=`/nfl/${season}/projections?week=${week}&position=${position}`;let response;try{response=await fpProxyRequest(path,{preserveMalformed:true});}catch(error){if(lastDraftContext?.season===bound)seasonAcquisitionRecord('PRIMARY_PROJECTION',{season,week,position},{error});throw error;}
      if(lastDraftContext?.season===bound)seasonAcquisitionRecord('PRIMARY_PROJECTION',{season,week,position},{response});
      if(!response.ok){const error=codedError(response.status===429?'HTTP_429':response.status>=500?'HTTP_5XX':`HTTP_${response.status}`,`FantasyPros HTTP ${response.status}`,response.status);error.retryAfterMs=response.retryAfterMs;throw error;}
      // Request provenance is deliberately outside the provider payload. The
      // evidence validator must prove scope from response.data itself.
      return[position,{providerPayload:response.data,providerResponse:{present:true,bodyState:response.bodyState},requestProvenance:{season,week,position,scope:'WEEKLY',queryShape:'EXPLICIT_WEEK_POSITION_ROS_OMITTED'}}];
    }));
    seasonAcquisitionPersist({season,week});
    persistSeasonProjectionRetryAfter(responses,Date.now());
    for(const response of responses)if(response.status==='fulfilled'){const [position,payload]=response.value;payloads[position]=payload;}
    const publicEvidence=await publicPromise;
    const projectionSnapshot=api.buildSnapshot({season,week,scoring:els.scoring.value,projectionPayloads:payloads,projectionPositions:SEASON_PROJECTION_POSITIONS,sleeperProjectionPayload:publicEvidence?.sleeperProjectionPayload,sleeperPlayers:lastDraftContext.players,priorSnapshot:previous,verifiedAt:Date.now()});
    for(const position of SEASON_PROJECTION_POSITIONS){const entry=seasonAcquisitionStore({season,week}).projectionAcquisition.byPosition[position],coverage=projectionSnapshot.lanes?.projections?.coverage?.positions?.[position];if(entry&&coverage){entry.mappedRows=coverage.mappedRows||0;entry.numericRows=coverage.numericPointsHalf||0;entry.mappingRejected=coverage.rejectReasonCounts?.PLAYER_MAPPING_FAILED||0;if(!entry.rejectionReason)entry.rejectionReason=seasonAcquisitionSafeReason(coverage.primaryRejectionReason||coverage.reason);}}seasonAcquisitionPersist({season,week});
    const freshUsable=projectionSnapshot.records.filter(record=>record.metric==='projected_points'&&api.weeklyRecordChronology(record,{season,week},Date.now())&&(record.sourceId==='sleeper_rotowire'||Number(record.verifiedAt)===Number(projectionSnapshot.fetchedAt)));
    const projectionValidation=api.validateSnapshot?.(projectionSnapshot,{season,week,scoring:els.scoring.value},Date.now())||{ok:true};
    if(!freshUsable.length||!projectionValidation.ok)throw codedError('PROJECTION_LANE_UNAVAILABLE','Keine frischen verbrauchbaren Weekly Projection Records verfügbar.');
    // Fence displayed and in-flight decisions before the storage adapter can expose new evidence.
    if(superseded())return obsolete;
    queueSeasonRerender(true,'weekly');
    persistedProjectionSnapshot=api.atomicWrite(localStorage,{...projectionSnapshot,refreshTrigger:trigger,refreshStage:'PROJECTIONS'});
    persistedAuthoritativeSnapshot=persistedProjectionSnapshot;
    const rankResponses=await Promise.allSettled(WEEKLY_PROJECTION_POSITIONS.map(async position=>{
      const path=`/nfl/${season}/consensus-rankings?week=${week}&position=${position}&scoring=HALF&experts=show`,response=await fpProxyRequest(path);
      if(!response.ok){const error=codedError(response.status===429?'HTTP_429':response.status>=500?'HTTP_5XX':`HTTP_${response.status}`,`FantasyPros broad ECR HTTP ${response.status}`,response.status);error.retryAfterMs=response.retryAfterMs;throw Object.assign(error,{position});}return[position,response.data];
    }));
    for(const response of rankResponses)if(response.status==='fulfilled'){const [position,payload]=response.value;if(payload)rankingPayloads[position]=payload;}
    for(const [position,payload] of Object.entries(publicEvidence?.rankingPayloads||{}))if(!rankingPayloads[position])rankingPayloads[position]=payload;
    const selectedAcquisition=typeof acquireSelectedWeeklyRankPayloads==='function'
      ?await acquireSelectedWeeklyRankPayloads({season,week,directoryPayloads:rankingPayloads}).catch(error=>({selectedRankingPayloads:{},requests:[{status:'rejected',reason:error}],directoryResults:[],resolved:{}}))
      :{selectedRankingPayloads:{},requests:[],directoryResults:[],resolved:{}};
    persistSeasonProjectionRetryAfter([...rankResponses,...selectedAcquisition.requests,...selectedAcquisition.directoryResults],Date.now());
    const snapshot=api.buildSnapshot({season,week,scoring:els.scoring.value,projectionPayloads:payloads,sleeperProjectionPayload:publicEvidence?.sleeperProjectionPayload,rankingPayloads,selectedRankingPayloads:selectedAcquisition.selectedRankingPayloads,sleeperPlayers:lastDraftContext.players,priorSnapshot:persistedProjectionSnapshot,verifiedAt:Date.now()});
    if(superseded())return obsolete;
    queueSeasonRerender(true,'weekly');
    const persistedSnapshot=api.atomicWrite(localStorage,{...snapshot,refreshTrigger:trigger});
    persistedAuthoritativeSnapshot=persistedSnapshot;
    await gamePromise;
    if(superseded())return obsolete;
    persistSeasonWeeklyMetadata('pitti.weekly-evidence.v2.lastSuccess',persistedSnapshot.lastSuccessAt);
    completionNote=`Weekly Evidence · W${week} · ${persistedSnapshot.records.length} Records · Broad ECR ${persistedSnapshot.lanes.expertWeeklyRanks.status} · PITTI-Panel ${persistedSnapshot.lanes.pittiSelectedWeeklyRanks.status}`;
    if(typeof refreshSeasonDecisionSources==='function'&&lastDraftContext?.season)await refreshSeasonDecisionSources(lastDraftContext.season,{force});
    return{ok:true,snapshotId:persistedSnapshot.snapshotId,count:persistedSnapshot.records.length,status:persistedSnapshot.status,projectionStatus:persistedSnapshot.lanes.projections.status,rankStatus:persistedSnapshot.lanes.expertWeeklyRanks.status};
  }catch(e){
    if(superseded())return obsolete;
    if(e?.status===429&&Number.isFinite(e.retryAfterMs))persistSeasonProjectionRetryAfter([{status:'rejected',reason:e}],Date.now());
    if(persistedAuthoritativeSnapshot){
      persistSeasonWeeklyMetadata('pitti.weekly-evidence.v2.lastSuccess',persistedAuthoritativeSnapshot.lastSuccessAt);
      completionNote=`Weekly Evidence · Projektionen gespeichert · spätere Rank-Persistenz fehlgeschlagen (${e?.code||e?.message||String(e)}) · ${persistedAuthoritativeSnapshot.records.length} Records · Ranks ${persistedAuthoritativeSnapshot.lanes.expertWeeklyRanks.status}`;
      queueSeasonRerender(false,'weekly');
      return{ok:true,degraded:true,snapshotId:persistedAuthoritativeSnapshot.snapshotId,count:persistedAuthoritativeSnapshot.records.length,status:persistedAuthoritativeSnapshot.status,projectionStatus:persistedAuthoritativeSnapshot.lanes.projections.status,rankStatus:persistedAuthoritativeSnapshot.lanes.expertWeeklyRanks.status,rankPersistenceError:e?.code||e?.message||String(e)};
    }
    completionNote='Weekly-Evidence-Prüfung fehlgeschlagen · letzter verifizierter Stand bleibt unverändert · '+(e?.code||e?.message||String(e));
    return{ok:false,error:e?.message||String(e)};
  }finally{
    seasonRankingRefreshBusy=false;
    if(els.seasonRefreshEvidenceBtn)els.seasonRefreshEvidenceBtn.disabled=false;
    renderSeasonRankingFreshness(completionNote);
  }
}
const SEASON_TRADE_VALUE_AUTO_MS=6*60*60*1000,SEASON_TRADE_VALUE_RETRY_MS=45*60*1000;
let tradeValueRefreshBusy=false;
async function refreshTradeValues({force=false,auto=false,trigger='startup'}={}){
  if(tradeValueRefreshBusy)return{ok:false,busy:true};
  const now=Date.now(),season=lastDraftContext?.season,context=seasonEvidenceContext(season),previous=store.get(BOONE_TRADE_VALUE_CACHE_KEY,null),valid=validateBooneTradeValueSnapshot(previous,context,now).ok,attempt=Number(store.get('pitti.boone-trade-values.v1.lastAttempt',0));
  if(!force&&valid&&now-Number(previous.lastSuccessAt)<SEASON_TRADE_VALUE_AUTO_MS)return{ok:true,skipped:'fresh',count:previous.records.length};
  const storedRetryAt=store.get('pitti.boone-trade-values.v1.retryAt',null),serverRetryAt=Number.isFinite(storedRetryAt)&&storedRetryAt<=now+7*86400000?storedRetryAt:null;
  if(Number.isFinite(serverRetryAt)&&serverRetryAt>now&&serverRetryAt<=now+7*86400000)return{ok:false,skipped:'retry-after',retryAt:auto?Math.max(serverRetryAt,attempt+SEASON_TRADE_VALUE_RETRY_MS):serverRetryAt};
  if(auto&&attempt&&now-attempt<SEASON_TRADE_VALUE_RETRY_MS)return{ok:false,skipped:'retry-throttle'};
  if(!navigator.onLine||!season?.ok||!Number.isInteger(context.season)||!Number.isInteger(context.week))return{ok:false,skipped:'context-unavailable'};
  tradeValueRefreshBusy=true;store.set('pitti.boone-trade-values.v1.lastAttempt',now);const requestMeta={};
  try{
    const snapshot=await jf(`/api/boone-trade-values?season=${context.season}&week=${context.week}`,'Justin-Boone-Trade-Values',20000,requestMeta);
    const checked=adaptBooneTradeEvidence(snapshot,context,Date.now());if(!checked.available){
      const reason=['CONTEXT_MISMATCH','INVALID_RECORDS','SCHEMA_OR_STATUS','STALE','PARTIAL_POSITION_COVERAGE','MIXED_PUBLICATION_EDITION','INVALID_SOURCE','DUPLICATE_PLAYER_RECORD','INVALID_PROVENANCE','PLAYER_VALUE_UNAVAILABLE'].includes(checked.reason)?checked.reason:'INVALID_SNAPSHOT';
      const stage=snapshot?.schema!=='pitti.boone-trade-values.v1'?'schema':snapshot.status!=='AVAILABLE'?'provider_status':reason==='CONTEXT_MISMATCH'&&snapshot.week!==context.week?'current_week':['PARTIAL_POSITION_COVERAGE','DUPLICATE_PLAYER_RECORD','PLAYER_VALUE_UNAVAILABLE'].includes(reason)?'mapping':'source_validation';
      throw Object.assign(new Error('BOONE_TRADE_VALUE_'+reason),{booneFailure:{stage,httpStatus:requestMeta.httpStatus??null,retryAt:null}});
    }
    const latestContext=seasonEvidenceContext();if(latestContext.season!==context.season||latestContext.week!==context.week||latestContext.scoring!==context.scoring)return{ok:false,skipped:'context-superseded'};
    atomicWriteBooneTradeValues(localStorage,{...snapshot,refreshTrigger:trigger});
    store.set('pitti.boone-trade-values.v1.refresh',{status:'VERIFIED',checkedAt:Date.now(),snapshotId:snapshot.snapshotId,error:null});
    queueSeasonRerender(false,'trade-values');scheduleSeasonDecisionExpiry();
    return{ok:true,snapshotId:snapshot.snapshotId,count:snapshot.records.length,coverage:snapshot.coverage};
  }catch(error){
    const reasons=['CONTEXT_MISMATCH','INVALID_RECORDS','SCHEMA_OR_STATUS','STALE','PARTIAL_POSITION_COVERAGE','MIXED_PUBLICATION_EDITION','INVALID_SOURCE','DUPLICATE_PLAYER_RECORD','INVALID_PROVENANCE','PLAYER_VALUE_UNAVAILABLE','INVALID_SNAPSHOT','EDITION_ROLLBACK','ATOMIC_VERIFY_FAILED'];
    const reason=reasons.map(r=>'BOONE_TRADE_VALUE_'+r).includes(error?.message)?error.message:'ACQUISITION_FAILED',raw=error?.booneFailure;
    const failure={stage:['network','timeout','http','schema','provider_status','source_validation','mapping','current_week'].includes(raw?.stage)?raw.stage:reason==='ACQUISITION_FAILED'?'unknown':'source_validation',httpStatus:Number.isInteger(raw?.httpStatus)&&raw.httpStatus>=100&&raw.httpStatus<=599?raw.httpStatus:null,retryAt:Number.isFinite(raw?.retryAt)&&raw.retryAt>=Date.now()&&raw.retryAt<=Date.now()+7*86400000?raw.retryAt:null};
    const upstream=raw?.upstreamFailure;
    if([422,502].includes(failure.httpStatus)&&upstream&&((/^HTTP_[45]\d{2}$/.test(upstream.failureType)&&upstream.upstreamStatus===Number(upstream.failureType.slice(5)))||(['TIMEOUT','NETWORK_ERROR','HTML_TOO_LARGE','HTML_BODY_MISSING'].includes(upstream.failureType)&&upstream.upstreamStatus===null)))failure.upstreamFailure={failureType:upstream.failureType,upstreamStatus:upstream.upstreamStatus};
    if(failure.retryAt!==null)store.set('pitti.boone-trade-values.v1.retryAt',Math.max(Number.isFinite(serverRetryAt)?serverRetryAt:0,failure.retryAt));
    store.set('pitti.boone-trade-values.v1.refresh',{status:'FAILED_PREVIOUS_RETAINED',checkedAt:Date.now(),snapshotId:previous?.snapshotId??null,error:reason,failure});queueSeasonRerender(false,'trade-values');return{ok:false,error:reason};
  }
  finally{tradeValueRefreshBusy=false;}
}
// Do not run derived-panel rehydration before the physical startup marker. The Season shell
// must prove module execution first; expert-panel migration is secondary and fail-closed.

// rc4.178: prove that the module reached this exact startup tail, independent of any earlier
// renderer. Do not let freshness rendering overwrite the execution marker before the first
// network request.
if(!legacyDraftShell){
if(els.seasonLiveStateAge)els.seasonLiveStateAge.textContent='JS gestartet';
if(els.seasonLiveStateStatus){els.seasonLiveStateStatus.className='notice';els.seasonLiveStateStatus.textContent='Season-Modul gestartet · Live-Kader wird vorbereitet …';}
if(els.rosterStatus)els.rosterStatus.textContent='Season-Modul gestartet · Live-Kader wird vorbereitet …';
rehydrateDerivedExpertPanelsOnStartup();
// Freshness is rendered after bootstrap settles; preserving this marker makes the physical canary diagnostic.
document.addEventListener('visibilitychange',()=>{if(!document.hidden)regularNewsDisplay?.draw();pollVisibleWatcher();});
setInterval(()=>{if(!document.hidden)void refreshSeasonLiveRoster({trigger:'timer'});},SEASON_LIVE_RETRY_MS);
setInterval(()=>{if(!document.hidden&&lastDraftContext?.players)void refreshSeasonRankings({auto:true,trigger:'timer'});},SEASON_RANKING_AUTO_MS);
setInterval(()=>{if(!document.hidden&&lastDraftContext?.players)void refreshTradeValues({auto:true,trigger:'timer'});},SEASON_TRADE_VALUE_AUTO_MS);

try{
  renderAll();setAuto();updateStatus();
  // renderAll/updateStatus touch shared draft UI and may replace Season status text.
  // Re-assert the physical execution marker immediately before any Season network work.
  if(els.seasonLiveStateAge)els.seasonLiveStateAge.textContent='JS gestartet';
  if(els.seasonLiveStateStatus){els.seasonLiveStateStatus.className='notice';els.seasonLiveStateStatus.textContent='Season-Modul gestartet · Live-Kader wird vorbereitet …';}
  if(els.rosterStatus)els.rosterStatus.textContent='Season-Modul gestartet · Live-Kader wird vorbereitet …';
  void (async()=>{
    const rosterResult=await bootstrapSeasonWorkspace();
    // Roster authority always gets first network priority. Ranking/Watcher work starts only
    // after roster bootstrap has either succeeded or failed closed, avoiding mobile connection starvation.
    // Startup source lanes were awaited by bootstrap before its initial computation.
    watcherReady=true;
    if(!document.hidden)void syncWatcherFeed();
    return rosterResult;
  })();
}catch(e){
  console.error('PITTI startup tail failed',e);
  const q=document.getElementById('qualityStatus');
  if(q){q.className='notice bad';q.textContent='Startfehler nach UI-Bindung: '+(e?.message||String(e));}
}
}
