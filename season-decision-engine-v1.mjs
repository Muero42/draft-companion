// Weekly decision authority. Draft ranks/weights never enter this module.
export const VERSION='pitti.season-decision.v1';
export const CACHE_KEY='pitti.season-decision.v1.current';
export const POSITIONS=['QB','RB','WR','TE'];
export const CORE={QB:['Justin Boone','Dalton Del Don','Sean Koerner','Pat Fitzmaurice'],RB:['Justin Boone','Dalton Del Don','Kev Wheeler','Ryan Weisse','Sean Koerner','Pat Fitzmaurice'],WR:['Justin Boone','Dalton Del Don','Sean Koerner','Pat Fitzmaurice'],TE:['Dalton Del Don','Justin Boone','Sean Koerner','Pat Fitzmaurice']};
export const POLICY=Object.freeze({priorWeeks:6,movement:.03,maxWeight:.30,minExperts:4,minCoverage:.75,majorWeeks:3,promotionMargin:.08,promotionUpdates:2,maxChallengers:2,nearTie:1,nearTieMethod:'UNCALIBRATED_CONSERVATIVE_FALLBACK',accuracyMethod:'PAIRWISE_ORDERING_HALF_PPR_TOP_CORE',depth:{QB:24,RB:60,WR:70,TE:24}});
const finite=x=>typeof x==='number'&&Number.isFinite(x),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const phaseForWeek=w=>w===0?'PRE_W1':w>=1&&w<=3?'EARLY':w<=8&&w>=4?'MID':w<=14&&w>=9?'LATE':w<=18&&w>=15?'PLAYOFF':'UNAVAILABLE';
export function individualPayloadValid(payload,{season,week,position,expertId,expertName,sourceUpdatedAt,now=Date.now()}={}){
  return individualPayloadReason(payload,{season,week,position,expertId,expertName,sourceUpdatedAt,now})===null;
}
// Diagnose the existing strict contract without accepting any unproven provider shape.
export function individualPayloadReason(payload,{season,week,position,expertId,expertName,sourceUpdatedAt,now=Date.now()}={}){
  const names=payload?.expert_name,ids=names&&typeof names==='object'&&!Array.isArray(names)?Object.keys(names):[];
  if(Number(payload?.season??payload?.year)!==season)return 'WRONG_SEASON';
  if(Number(payload?.week)!==week)return 'WRONG_WEEK';
  if(String(payload?.position??payload?.position_id)!==position)return 'WRONG_POSITION';
  if(payload?.scoring!=='HALF')return 'WRONG_SCORING';
  if(payload?.ranking_type_name!=='weekly')return 'WRONG_RANKING_TYPE';
  if(String(payload.filters)!==String(expertId))return 'FILTER_NOT_HONORED';
  if(ids.length!==1||ids[0]!==String(expertId)||names[expertId]!==expertName)return 'EXPERT_IDENTITY_MISMATCH';
  if(Number(payload.total_experts)!==1)return 'TOTAL_EXPERTS_NOT_ONE';
  if(!finite(sourceUpdatedAt)||sourceUpdatedAt>now||now-sourceUpdatedAt>72*3600000)return 'STALE_SOURCE';
  if(!Array.isArray(payload.players))return 'MISSING_PLAYERS';
  if(payload.players.length<POLICY.depth[position])return 'INSUFFICIENT_DEPTH';
  if(payload.players.some(r=>!r||typeof r!=='object'))return 'UNVERIFIED_RANK_VALUE';
  if(payload.players.some(r=>String(r.position_id??r.player_position_id)!==position))return 'WRONG_POSITION';
  if(!payload.players.every(r=>Number.isInteger(Number(r.rank_ecr))&&Number(r.rank_ecr)>0&&Number(r.rank_min)===Number(r.rank_ecr)&&Number(r.rank_max)===Number(r.rank_ecr)&&Number(r.rank_ave)===Number(r.rank_ecr)))return 'UNVERIFIED_RANK_VALUE';
  return null;
}
const unavailable=(reason='SOURCE_UNAVAILABLE')=>({status:'UNAVAILABLE',grade:'UNKNOWN',confidence:0,signals:[],reason});
export function cappedWeights(raw,cap=POLICY.maxWeight){
  const entries=Object.entries(raw).filter(([,v])=>finite(v)&&v>0);if(entries.length*cap<1-1e-9)return{};
  const result={},free=new Map(entries);let remaining=1;
  while(free.size){const sum=[...free.values()].reduce((a,b)=>a+b,0);let changed=false;for(const [id,w]of free){if(remaining*w/sum>cap){result[id]=cap;remaining-=cap;free.delete(id);changed=true;}}if(!changed){for(const[id,w]of free)result[id]=remaining*w/sum;break;}}
  return result;
}
// A prior is a broad ordinal category, not an invented accuracy percentage.
// Full-season positional rank <=10: .60; <=25: .55; otherwise .50.
export function priorScore(prior){return prior?.channel==='IN_SEASON'&&prior.sourceUrl==='https://www.fantasypros.com/nfl/accuracy/?year='+prior.season&&Number.isInteger(prior?.positionRank)&&prior.positionRank>0?prior.positionRank<=10?.60:prior.positionRank<=25?.55:.50:.50;}
export function scoreSnapshot(snapshot,actual,{season,week,completedWeeks,now=Date.now()}={}){
  if(snapshot?.schema!=='pitti.expert-week-snapshot.v1'||snapshot.season!==season||snapshot.week>=week||snapshot.week<1||!completedWeeks?.includes(snapshot.week)||snapshot.channel!=='WEEKLY'||snapshot.scoring!=='HALF_PPR'||!POSITIONS.includes(snapshot.position)||!/^\d+$/.test(snapshot.expertId||'')||!snapshot.expertName||!Array.isArray(snapshot.ranks)||snapshot.ranks.length>200)return null;
  if(actual?.season!==season||actual.week!==snapshot.week||actual.scoring!=='HALF_PPR'||actual.status!=='VERIFIED'||!Array.isArray(actual.players)||!finite(actual.verifiedAt)||actual.verifiedAt>now)return null;
  if(new Set(actual.players.map(r=>String(r?.playerId))).size!==actual.players.length||new Set(snapshot.ranks.map(r=>String(r?.playerId))).size!==snapshot.ranks.length)return null;
  const depth=POLICY.depth[snapshot.position],universe=snapshot.ranks.filter(x=>Number.isInteger(x.rank)&&x.rank>0&&x.rank<=depth);
  // A pre-lock missing player is unknown, never a hindsight participation exclusion.
  const byId=new Map(actual.players.map(x=>[String(x.playerId),x]));
  const usable=universe.filter(x=>finite(x.rankingLockAt)&&finite(x.capturedAt)&&finite(x.sourceUpdatedAt)&&x.sourceUpdatedAt<=x.capturedAt&&x.capturedAt<x.rankingLockAt&&x.rankingLockAt<=now&&now>=x.capturedAt&&x.rankingLockAt-x.sourceUpdatedAt<=72*3600000&&byId.get(String(x.playerId))?.position===snapshot.position&&finite(byId.get(String(x.playerId))?.points));
  if(usable.length<Math.ceil(depth*.7)||usable.length<universe.length*.9)return null;
  let correct=0,pairs=0;for(let i=0;i<usable.length;i++)for(let j=i+1;j<usable.length;j++){const a=usable[i],b=usable[j],pa=byId.get(String(a.playerId)).points,pb=byId.get(String(b.playerId)).points;if(a.rank===b.rank||pa===pb)continue;pairs++;if((a.rank-b.rank)*(pa-pb)<0)correct++;}
  if(!pairs)return null;
  return{schema:'pitti.season-expert-accuracy.v1',season,week:snapshot.week,completed_week:snapshot.week,position:snapshot.position,expertId:snapshot.expertId,expertName:snapshot.expertName,decisionChannel:'WEEKLY',rankingLockAt:Math.min(...usable.map(x=>x.rankingLockAt)),sourceUpdatedAt:Math.min(...usable.map(x=>x.sourceUpdatedAt)),freshnessState:'VERIFIED_PRELOCK',samplePlayers:usable.length,accuracyMethod:POLICY.accuracyMethod,accuracyValue:correct/pairs,priorAccuracy:snapshot.priorAccuracy??null,current2026Accuracy:correct/pairs,sampleWeeks:1,effectiveWeight:snapshot.effectiveWeight??null,panelState:'SCORED',generatedAt:now};
}
export function captureSnapshot(prior,next,now=Date.now()){
  if(next?.schema!=='pitti.expert-week-snapshot.v1'||next.channel!=='WEEKLY'||next.scoring!=='HALF_PPR'||!POSITIONS.includes(next.position)||!Array.isArray(next.ranks)||next.ranks.length>200)return prior||null;
  const same=prior?.season===next.season&&prior?.week===next.week&&prior?.position===next.position&&prior?.expertId===next.expertId&&prior?.expertName===next.expertName;
  const old=new Map((same?prior.ranks:[]).map(x=>[String(x.playerId),x])),rows=new Map(old);
  for(const row of next.ranks){const id=String(row.playerId),existing=old.get(id);if(existing&&existing.rankingLockAt<=now)continue;if(!id||!finite(row.rankingLockAt)||row.rankingLockAt<=now||!finite(row.sourceUpdatedAt)||row.sourceUpdatedAt>now||now-row.sourceUpdatedAt>72*3600000||!Number.isInteger(row.rank)||row.rank<1)continue;rows.set(id,{playerId:id,rank:row.rank,rankingLockAt:row.rankingLockAt,sourceUpdatedAt:row.sourceUpdatedAt,capturedAt:now});}
  return{schema:next.schema,season:next.season,week:next.week,position:next.position,expertId:String(next.expertId),expertName:next.expertName,channel:'WEEKLY',scoring:'HALF_PPR',sourceUrl:next.sourceUrl,priorAccuracy:next.priorAccuracy??null,effectiveWeight:next.effectiveWeight??null,ranks:[...rows.values()].slice(0,200),generatedAt:now};
}
// Rekey only the confirmed directory identity. A resolved ID alone never verifies a vote.
function restorePanelIdentity(previous,directory,position,season,week){
  const weights={...previous.targetWeights};
  const name='Sean Koerner', id='120', missing='MISSING:'+name;
  if(!Object.hasOwn(weights,missing)||Object.hasOwn(weights,id)||
     previous.activeNames.filter(n=>n===name).length!==1)return weights;
  const matches=e=>e?.name===name||String(e?.id)===id||e?.id===missing;
  const current=directory.filter(matches), prior=previous.experts.filter(matches);
  if(current.length!==1||prior.length!==1)return weights;
  const row=current[0], old=prior[0];
  if(row.name!==name||String(row.id)!==id||old.name!==name||old.membershipState!=='ACTIVE'||
     ![missing,id].includes(old.id)||old.configuredWeight!==(old.id===missing?weights[missing]:0))return weights;
  if((row.position!==undefined&&row.position!==position)||(row.season!==undefined&&row.season!==season)||
     (row.week!==undefined&&row.week!==week))return weights;
  weights[id]=weights[missing];
  delete weights[missing];
  return weights;
}

export function adaptivePanel({season,week,position,directory=[],ledger=[],completedWeeks=[],previous=null,now=Date.now()}={}){
  if(!POSITIONS.includes(position))return{status:'SPECIALIST_CHANNEL',experts:[]};
  if(previous&&(previous.schema!=='pitti.adaptive-weekly-panel.v1'||previous.season!==season||previous.position!==position||previous.week>week||!Array.isArray(previous.activeNames)||previous.activeNames.length>7||!Array.isArray(previous.experts)||!previous.targetWeights||Object.values(previous.targetWeights).some(w=>!finite(w)||w<0||w>POLICY.maxWeight+1e-9)))previous=null;
  const unique=new Map();for(const e of directory)if(/^\d+$/.test(String(e?.id))&&e.name&&!unique.has(String(e.id)))unique.set(String(e.id),e);
  for(const name of previous?.activeNames||CORE[position])if(![...unique.values()].some(e=>e.name===name)){const old=previous?.experts?.find(e=>e.name===name);unique.set(old?.id||'MISSING:'+name,{id:old?.id||'MISSING:'+name,name,priorPositionRank:old?.priorAccuracy?.positionRank??null,priorSourceUrl:old?.priorAccuracy?.sourceUrl??null,sourceUpdatedAt:null});}
  const completed=[...new Set(completedWeeks.filter(w=>Number.isInteger(w)&&w>0&&w<week))].sort((a,b)=>a-b),update=completed.at(-1)||0;
  const expertState=e=>{const records=ledger.filter(r=>r.schema==='pitti.season-expert-accuracy.v1'&&r.season===season&&r.position===position&&r.expertId===String(e.id)&&r.expertName===e.name&&completed.includes(r.week)&&r.decisionChannel==='WEEKLY'&&r.accuracyMethod===POLICY.accuracyMethod&&r.freshnessState==='VERIFIED_PRELOCK'&&finite(r.accuracyValue)&&r.accuracyValue>=0&&r.accuracyValue<=1&&r.rankingLockAt<=now&&r.generatedAt<=now);const weeks=new Map(records.map(r=>[r.week,r]));const n=weeks.size,current=n?[...weeks.values()].reduce((s,r)=>s+r.accuracyValue,0)/n:null,prior={channel:'IN_SEASON',season:season-1,positionRank:e.priorPositionRank??null,sourceUrl:e.priorSourceUrl??null},priorValue=priorScore(prior);return{id:String(e.id),name:e.name,priorAccuracy:prior,current2026Accuracy:current,sampleWeeks:n,shrunkAccuracy:(POLICY.priorWeeks*priorValue+(current??0)*n)/(POLICY.priorWeeks+n),sourceUpdatedAt:e.sourceUpdatedAt??null,panelState:'CHALLENGER'};};
  const all=[...unique.values()].map(expertState),byName=new Map(all.map(e=>[e.name,e]));
  let names=previous?.season===season&&previous?.position===position&&Array.isArray(previous.activeNames)?[...previous.activeNames]:[...CORE[position]];
  const same=previous?.lastUpdate===update&&previous?.season===season&&previous?.position===position;
  const challengers=all.filter(e=>!names.includes(e.name)&&((e.priorAccuracy.positionRank>0&&e.priorAccuracy.positionRank<=25)||e.sampleWeeks>=POLICY.majorWeeks)).sort((a,b)=>b.shrunkAccuracy-a.shrunkAccuracy||a.id.localeCompare(b.id)).slice(0,POLICY.maxChallengers),changes=[],streaks={...(previous?.promotionStreaks||{})};
  let retiring=previous?.retiringName||null;
  if(!same&&retiring&&(previous.targetWeights?.[byName.get(retiring)?.id]||0)<=POLICY.movement+1e-9){names=names.filter(n=>n!==retiring);changes.push({demoted:retiring,reason:'GRADUAL_WEIGHT_TRANSFER_COMPLETE'});retiring=null;}
  if(!same&&!retiring&&completed.length>=POLICY.majorWeeks&&names.length>=4){const weakest=names.map(n=>byName.get(n)).sort((a,b)=>a.shrunkAccuracy-b.shrunkAccuracy)[0];for(const c of challengers){const valid=unique.get(c.id)?.currentRankVerified===true&&c.sampleWeeks>=POLICY.majorWeeks&&c.shrunkAccuracy-weakest.shrunkAccuracy>=POLICY.promotionMargin;streaks[c.id]=valid?(streaks[c.id]||0)+1:0;if(valid&&streaks[c.id]>=POLICY.promotionUpdates){names.push(c.name);retiring=weakest.name;changes.push({promoted:c.name,demoting:weakest.name,reason:'MATERIAL_SHRUNK_ACCURACY_ADVANTAGE_TWO_COMPLETED_UPDATES_GRADUAL_TRANSFER'});break;}}}
  // Stored panel targets update only on a new completed week; freshness affects votes separately.
  const active=names.map(n=>byName.get(n)),targets=cappedWeights(Object.fromEntries(active.map(e=>[e.id,e.name===retiring?0:e.shrunkAccuracy])));for(const e of active)targets[e.id]??=0;
  const old=previous?.season===season&&previous?.position===position?previous.targetWeights:null;
  let weights=targets;
  if(old){if(same)weights=restorePanelIdentity(previous,directory,position,season,week);else{const keys=[...new Set([...Object.keys(targets),...Object.keys(old)])];let maxDelta=0;for(const id of keys)maxDelta=Math.max(maxDelta,Math.abs((targets[id]||0)-(old[id]||0)));const scale=maxDelta?Math.min(1,POLICY.movement/maxDelta):1;weights=Object.fromEntries(keys.map(id=>[id,(old[id]||0)+scale*((targets[id]||0)-(old[id]||0))]));}}
  const freshIds=new Set(active.filter(e=>unique.get(e.id)?.currentRankVerified===true&&finite(e.sourceUpdatedAt)&&e.sourceUpdatedAt<=now&&now-e.sourceUpdatedAt<=72*3600000).map(e=>e.id)),voteWeights=freshIds.size>=POLICY.minExperts&&freshIds.size/names.length>=POLICY.minCoverage?cappedWeights(Object.fromEntries([...freshIds].map(id=>[id,weights[id]||0]))):{};
  return{schema:'pitti.adaptive-weekly-panel.v1',season,week,position,phase:phaseForWeek(week),draftAccuracyWeight:0,completedWeeks:completed,lastUpdate:update,nextEligibleUpdate:week,activeNames:names,targetWeights:weights,retiringName:retiring,coverage:freshIds.size/names.length,experts:all.filter(e=>names.includes(e.name)||challengers.some(c=>c.id===e.id)).map(e=>({...e,configuredWeight:names.includes(e.name)?weights[e.id]||0:0,effectiveWeight:names.includes(e.name)?voteWeights[e.id]||0:0,membershipState:names.includes(e.name)?'ACTIVE':'CHALLENGER',freshnessState:freshIds.has(e.id)?'VERIFIED_CURRENT_INDIVIDUAL':'STALE_OR_MISSING',panelState:names.includes(e.name)?freshIds.has(e.id)?'ACTIVE':'STALE':'CHALLENGER'})),changes:same?previous.changes||[]:changes,promotionStreaks:streaks,currentAccuracyStatus:all.some(e=>e.sampleWeeks>=3)?'AVAILABLE':'CURRENT_2026_ACCURACY_INSUFFICIENT'};
}
export function weightedRank(panel,playerId,snapshots,{season,week,now=Date.now()}={}){
  if(panel?.schema!=='pitti.adaptive-weekly-panel.v1'||panel.season!==season||panel.week!==week||panel.phase!==phaseForWeek(week)||panel.draftAccuracyWeight!==0||!Array.isArray(panel.experts)||!Array.isArray(snapshots))return{...unavailable('WRONG_WEEK_OR_NON_WEEKLY_WEIGHT_AUTHORITY'),rank:null,coverage:0,experts:[],fallback:'UNWEIGHTED_SELECTED_OR_BROAD'};
  const intended=panel?.experts?.filter(e=>e.membershipState==='ACTIVE'||(!e.membershipState&&e.panelState==='ACTIVE'))||[],votes=[];
  for(const e of intended){const s=snapshots.find(x=>x?.schema==='pitti.expert-week-snapshot.v1'&&x.season===season&&x.week===week&&x.position===panel.position&&x.expertId===e.id&&x.expertName===e.name&&x.channel==='WEEKLY'&&x.scoring==='HALF_PPR'&&Array.isArray(x.ranks)),r=s?.ranks?.find(x=>x&&String(x.playerId)===String(playerId));const fresh=r&&finite(r.sourceUpdatedAt)&&r.sourceUpdatedAt<=r.capturedAt&&r.capturedAt<=now&&now-r.sourceUpdatedAt<=72*3600000&&r.capturedAt<r.rankingLockAt&&now<r.rankingLockAt;votes.push({...e,rank:fresh?r.rank:null,effectiveWeight:fresh?e.configuredWeight:0,freshnessState:fresh?'VERIFIED':'STALE_OR_MISSING'});}
  const good=votes.filter(e=>Number.isInteger(e.rank)&&e.rank>0&&e.effectiveWeight>0),coverage=intended.length?good.length/intended.length:0,weights=cappedWeights(Object.fromEntries(good.map(e=>[e.id,e.effectiveWeight])));
  if(good.length<POLICY.minExperts||coverage<POLICY.minCoverage||!Object.keys(weights).length)return{...unavailable('INSUFFICIENT_INDIVIDUAL_COVERAGE'),coverage,experts:votes.map(e=>({...e,effectiveWeight:0})),rank:null,fallback:'UNWEIGHTED_SELECTED_OR_BROAD'};
  for(const e of votes)e.effectiveWeight=weights[e.id]||0;
  const sorted=good.sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id));let sum=0,median=sorted.at(-1).rank;for(const e of sorted){sum+=weights[e.id];if(sum>=.5-1e-9){median=e.rank;break;}}
  const mean=good.reduce((s,e)=>s+e.rank*weights[e.id],0),dispersion=Math.sqrt(good.reduce((s,e)=>s+weights[e.id]*(e.rank-mean)**2,0));
  return{status:'VERIFIED',rank:median,weightedMedian:median,weightedMean:mean,disagreement:dispersion,confidence:Math.abs(mean-median)>5||dispersion>10?.55:.8,coverage,experts:votes,percentile:null,provenance:'EXACT_INDIVIDUAL_WEEKLY_HALF_PPR_ADAPTIVE'};
}
export function usageEvidence(playerId,position,source,{season,week,kickoffAt,now=Date.now()}={}){
  if(source?.schema!=='pitti.current-usage.v1'||source.season!==season||source.status!=='VERIFIED'||!finite(source.verifiedAt)||source.verifiedAt>now||now-source.verifiedAt>36*3600000||!Array.isArray(source.records))return{opportunity:unavailable(),trajectory:unavailable(),floorCeiling:unavailable(),flags:[]};
  const all=source.records.filter(r=>r&&r.playerId===String(playerId)&&r.position===position&&Number.isInteger(r.week)&&r.week>=1&&r.week<week&&r.season===season&&r.completed===true&&finite(r.completedAt)&&r.completedAt<Math.min(now,kickoffAt||now)).sort((a,b)=>a.week-b.week),last=all.slice(-3),latest=last.at(-1);
  if(new Set(all.map(r=>r.week)).size!==all.length)return{opportunity:unavailable('DUPLICATE_COMPLETED_WEEK'),trajectory:unavailable(),floorCeiling:unavailable(),flags:[]};
  if(!latest)return{opportunity:unavailable(),trajectory:unavailable(),floorCeiling:unavailable(),flags:[]};
  const metric=position==='RB'?'carryShare':position==='QB'?'attempts':'targetShare',vals=last.map(r=>r[metric]),valid=vals.every(v=>finite(v)&&v>=0),confidence=last.length>=3?.8:last.length===2?.6:.35;
  const sustained=valid&&vals.length>=3,threshold=position==='QB'?5:.04,up=sustained&&vals[1]>=vals[0]+threshold&&vals[2]>=vals[1]&&vals[2]-vals[0]>=2*threshold,down=sustained&&vals[1]<=vals[0]-threshold&&vals[2]<=vals[1]&&vals[0]-vals[2]>=2*threshold,stable=sustained&&Math.max(...vals)-Math.min(...vals)<threshold;
  const high=position==='QB'?latest.attempts>=30:position==='RB'?latest.carryShare>=.5&&latest.carries>=12:latest.targetShare>=.2&&latest.targets>=6;
  const provenance={sourceId:'nflverse_weekly_player_stats',sourceUrl:source.sourceUrl,verifiedAt:source.verifiedAt,sampleGames:last.length,completedWeeks:last.map(r=>r.week)};
  const opportunity={status:valid?'VERIFIED':'UNAVAILABLE',grade:valid?(high?'HIGH':'NORMAL'):'UNKNOWN',confidence:valid?confidence:0,signals:[],metrics:latest,recent:last,seasonGames:all.length,seasonToDate:Object.fromEntries(['targets','targetShare','receivingAirYards','airYardsShare','carries','carryShare','attempts','receptions'].map(key=>{const values=all.map(r=>r[key]).filter(finite);return[key,{games:values.length,mean:values.length?values.reduce((a,b)=>a+b,0)/values.length:null}];})),...provenance};
  const trajectory={status:'VERIFIED',grade:up?'UP':down?'DOWN':stable?'STABLE':'MIXED',confidence,signals:[(position==='RB'?'Laufanteil':position==='QB'?'Passversuche':'Zielanteil')+' '+vals.map(v=>finite(v)?position==='QB'?v:Math.round(v*100)+'%':'?').join(' → ')],...provenance};
  const ceiling=high&&(position==='RB'?latest.targets>=3:position==='QB'?latest.carries>=4:latest.airYardsShare>=.3&&latest.receivingAirYards>=70),floor=high&&stable;
  const tdDependent=last.length>=3&&last.every(r=>finite(r.fantasyHalf)&&finite(r.tds))&&last.reduce((s,r)=>s+(finite(r.tdPoints)?r.tdPoints:position==='QB'?0:r.tds*6),0)>last.reduce((s,r)=>s+Math.max(0,r.fantasyHalf),0)*.5&&!high;
  return{opportunity,trajectory,floorCeiling:{status:'VERIFIED',grade:'CATEGORICAL',floorGrade:floor?'HIGH':'UNPROVEN',ceilingGrade:ceiling?'HIGH':'UNPROVEN',confidence,basis:[floor?'Stabiles hohes Volumen':null,ceiling?'Hohes Volumen + Air-Yards/Lauf-/Receiving-Rolle':null,tdDependent?'TD-abhängige Ergebnisse bei niedrigem Volumen':null].filter(Boolean),...provenance},flags:[up?'ROLE_UP':down?'ROLE_DOWN':stable&&high?'VOLUME_STABLE':null,up&&high?'BREAKOUT_WATCH':null,ceiling?'HIGH_CEILING':null,tdDependent?'TD_DEPENDENT':null].filter(Boolean)};
}
export function roleNews(reactions,playerId,projectionAt,now=Date.now()){
  const events=(reactions||[]).filter(e=>e.verifiedImpact===true&&!e.conflict&&finite(e.sourcePublishedAt)&&e.sourcePublishedAt<=e.verifiedAt&&e.verifiedAt<=now&&now-e.sourcePublishedAt<=24*3600000&&finite(projectionAt)&&e.sourcePublishedAt>projectionAt&&/^https:\/\//.test(e.sourceUrl||'')&&(e.successors||[]).some(s=>String(s.playerId)===String(playerId)&&s.confidence>=.7&&s.roleEvidenceUrl?.startsWith('https://')));
  return events.length?{status:'VERIFIED',grade:'UP',confidence:.7,signals:events.map(e=>'Aktueller Ausfall · verifizierte Rollenfolge'),sourceUrl:events[0].sourceUrl,sourcePublishedAt:events[0].sourcePublishedAt,correlationGroup:'OPPORTUNITY_ROLE'}:unavailable('NO_FRESH_UNINCORPORATED_VERIFIED_ROLE_NEWS');
}
export function playerDecision({playerId,week,position,eligibility,locked,projection,projectionRank,weightedExpertPanel,usage={},matchup,environment,weather,currentRoleNews}={}){
  const axes={weightedExpertPanel:weightedExpertPanel||unavailable(),opportunity:usage.opportunity||unavailable(),trajectory:usage.trajectory||unavailable(),matchup:matchup||unavailable(),environment:environment||unavailable(),weather:weather||unavailable(),currentRoleNews:currentRoleNews||unavailable(),floorCeiling:usage.floorCeiling||unavailable()};
  for(const [key,axis]of Object.entries(axes)){const direction=axis.status!=='VERIFIED'?'UNKNOWN':axis.grade==='UP'||axis.grade==='POSITIVE'?'POSITIVE':axis.grade==='DOWN'||axis.grade==='NEGATIVE'?'NEGATIVE':axis.grade==='NEUTRAL'||axis.grade==='STABLE'?'NEUTRAL':'COMPARISON_REQUIRED';axes[key]={...axis,direction,strength:axis.status==='VERIFIED'?'QUALITATIVE':'UNAVAILABLE',provenance:axis.provenance||{sourceUrl:axis.sourceUrl||null,sourceId:axis.sourceId||null,verifiedAt:axis.verifiedAt||null,completedWeeks:axis.completedWeeks||[]}};}
  return{schema:VERSION,playerId:String(playerId),week,position,eligibility:eligibility===true,locked:locked===true,baselineProjection:{...projection,direction:'BASELINE',strength:'RAW_PROVIDER_POINTS',confidence:finite(projection?.value)?1:0,provenance:{provider:projection?.provider||null,sourcePublishedAt:projection?.sourcePublishedAt||null}},projectionPositionRank:projectionRank??null,...axes,flags:usage.flags||[],decision:{lean:null,confidence:'LOW',state:axes.weightedExpertPanel.status==='VERIFIED'||axes.opportunity.status==='VERIFIED'?'MULTI_EVIDENCE':'BASELINE_ONLY',reasonsFor:[],reasonsAgainst:[],unresolved:Object.entries(axes).filter(([,v])=>v.status!=='VERIFIED').map(([k])=>k)}};
}
// Pairwise hierarchy, never a fantasy-point bonus. Comparisons require both sides
// of each lane; missing evidence cannot give the observed player a free vote.
export function compare(a,b,{currentId=null}={}){
  const hold=(reason,forReasons=[],against=[])=>({winner:currentId===a?.playerId?a.playerId:currentId===b?.playerId?b.playerId:null,action:'HOLD',confidence:'LOW',reasonsFor:forReasons.slice(0,2),reasonsAgainst:against.slice(0,1),reason,nearTie:POLICY.nearTie,method:POLICY.nearTieMethod});
  if(a?.schema!==VERSION||b?.schema!==VERSION||a.week!==b.week||!a?.eligibility||a.locked||!finite(a.baselineProjection?.value)||!b?.eligibility||b.locked||!finite(b.baselineProjection?.value))return hold('HARD_AVAILABILITY_OR_LOCK');
  const delta=a.baselineProjection.value-b.baselineProjection.value,band=Math.abs(delta)<=POLICY.nearTie,support={a:[],b:[]},groups={a:new Set(),b:new Set()};
  const vote=(direction,label,group)=>{if(!direction)return;const side=direction>0?'a':'b';support[side].push(label);groups[side].add(group);};
  const both=(k,min=.6)=>a[k]?.status==='VERIFIED'&&b[k]?.status==='VERIFIED'&&a[k].confidence>=min&&b[k].confidence>=min;
  if(both('weightedExpertPanel')&&a.position===b.position&&finite(a.projectionPositionRank)&&finite(b.projectionPositionRank)){const diff=b.weightedExpertPanel.rank-a.weightedExpertPanel.rank,base=b.projectionPositionRank-a.projectionPositionRank;if(Math.abs(diff)>=3&&Math.abs(diff-base)>=3)vote(Math.sign(diff),'Adaptives Weekly-Panel weicht von der Projektionsordnung ab','EXPERT');}
  if(both('opportunity')&&a.position===b.position){const k=a.position==='RB'?'carryShare':a.position==='QB'?'attempts':'targetShare',av=a.opportunity.metrics?.[k],bv=b.opportunity.metrics?.[k],t=k==='attempts'?7:.05;if(finite(av)&&finite(bv)&&Math.abs(av-bv)>=t)vote(Math.sign(av-bv),'Verifiziertes aktuelles Chancenvolumen','OPPORTUNITY_ROLE');}
  if(both('trajectory',.75)&&a.position===b.position){const grade={UP:1,DOWN:-1,STABLE:0,MIXED:0};vote(Math.sign((grade[a.trajectory.grade]||0)-(grade[b.trajectory.grade]||0)),'Nachhaltige Rollenentwicklung über drei Spiele','OPPORTUNITY_ROLE');}
  if(both('currentRoleNews'))vote(Math.sign((a.currentRoleNews.grade==='UP')-(b.currentRoleNews.grade==='UP')),'Frische verifizierte Rollenänderung','OPPORTUNITY_ROLE');
  const secondaryGrade={POSITIVE:1,NEGATIVE:-1,NEUTRAL:0,MIXED:0,HIGH:1,UNPROVEN:0};
  if(band){for(const k of ['matchup','environment','weather'])if(both(k))vote(Math.sign((secondaryGrade[a[k].grade]||0)-(secondaryGrade[b[k].grade]||0)),k==='matchup'?'Verifiziertes Team-Matchup':k==='weather'?'Materielles Wetter':'Verifiziertes Spielumfeld',k==='matchup'?'MATCHUP':'ENV_WEATHER');
    if(both('floorCeiling'))vote(Math.sign((secondaryGrade[a.floorCeiling.ceilingGrade]||0)-(secondaryGrade[b.floorCeiling.ceilingGrade]||0)),'Ceiling aus Chancenvolumen','OPPORTUNITY_ROLE');}
  const primary=s=>groups[s].has('EXPERT')||groups[s].has('OPPORTUNITY_ROLE'),valid=s=>primary(s)&&groups[s].size>=2&&!(groups[s].size===2&&groups[s].has('EXPERT')&&groups[s].has('MATCHUP'));
  const ac=valid('a'),bc=valid('b');let side=null;
  if(band){if(ac&&!bc&&support.b.length===0)side='a';else if(bc&&!ac&&support.a.length===0)side='b';else return hold('ZU_KNAPP',support.a,support.b);}
  else{side=delta>0?'a':'b';const contrary=side==='a'?'b':'a';if(groups[contrary].has('EXPERT')&&groups[contrary].has('OPPORTUNITY_ROLE')&&support[side].length===0&&Math.abs(delta)<=2*POLICY.nearTie)side=contrary;}
  if(!primary(side)&&Math.abs(delta)<=2*POLICY.nearTie)return hold('INSUFFICIENT_MULTI_EVIDENCE_FOR_UNCERTAIN_EDGE');
  const candidate=side==='a'?a:b,other=side==='a'?b:a,unknown=candidate.decision.unresolved.length+other.decision.unresolved.length;
  const confidence=groups[side].size>=2&&!unknown&&delta*(side==='a'?1:-1)>=0&&support[side==='a'?'b':'a'].length===0?'HIGH':primary(side)?'MEDIUM':'LOW';
  return{winner:candidate.playerId,action:currentId===candidate.playerId?'HOLD':'LEAN',confidence,state:primary(side)?'MULTI_EVIDENCE':'BASELINE_ONLY',reasonsFor:(support[side].length?support[side]:['Größere rohe Wochenprojektion · Zusatzachsen offen']).slice(0,2),reasonsAgainst:[...support[side==='a'?'b':'a'],delta*(side==='a'?1:-1)<0?'Gegenargument: niedrigere rohe Projektion':null].filter(Boolean).slice(0,1),reason:band?'VERIFIED_MULTI_LANE_CLOSE_CALL':'MATERIAL_BASELINE_OR_STRONG_PRIMARY_OVERRIDE',gap:Math.abs(delta),nearTie:POLICY.nearTie,method:POLICY.nearTieMethod};
}

export function decideLineup({roster,decisions,currentAssignments,legacy,isEligible,playerEvidence,values}={}){
  if(!legacy?.lineup?.complete)return legacy;
  const byId=new Map(roster.map(r=>[String(r.p.id),r])),seed=currentAssignments.map(x=>({slot:x.slot,player:byId.get(String(x.playerId)),evidence:playerEvidence(byId.get(String(x.playerId)),values)}));
  const legal=seed.every(x=>x.player&&isEligible(x.slot,x.player.p.pos)&&(x.evidence.locked||x.evidence.available))&&new Set(seed.map(x=>String(x.player.p.id))).size===seed.length;
  let assignments=(legal?seed:legacy.lineup.assignments).map(x=>({...x})),calls=[],seen=new Set();
  const fingerprint=()=>assignments.map(x=>String(x.player?.p.id)).join('|');seen.add(fingerprint());
  for(let pass=0;pass<roster.length;pass++){
    let changed=false;const used=new Set(assignments.map(x=>String(x.player?.p.id))),bench=roster.filter(r=>!used.has(String(r.p.id))).sort((a,b)=>(decisions[String(b.p.id)]?.baselineProjection?.value??-1)-(decisions[String(a.p.id)]?.baselineProjection?.value??-1)||String(a.p.id).localeCompare(String(b.p.id)));
    for(let i=0;i<assignments.length;i++){const starter=assignments[i];if(starter.evidence?.locked)continue;for(const candidate of bench){if(used.has(String(candidate.p.id))||!isEligible(starter.slot,candidate.p.pos))continue;const a=decisions[String(candidate.p.id)],b=decisions[String(starter.player?.p.id)];if(!a||!b)continue;const verdict=compare(a,b,{currentId:b.playerId});calls.push({startId:a.playerId,sitId:b.playerId,...verdict});if(verdict.action!=='LEAN'||verdict.winner!==a.playerId)continue;const old=assignments[i];assignments[i]={slot:old.slot,player:candidate,evidence:playerEvidence(candidate,values)};if(seen.has(fingerprint())){assignments[i]=old;continue;}seen.add(fingerprint());used.delete(String(old.player.p.id));used.add(String(candidate.p.id));changed=true;break;}}
    if(!changed)break;
  }
  const assignedIds=new Set(assignments.map(x=>String(x.player.p.id))),score=assignments.reduce((s,x)=>s+(x.evidence.locked?0:x.evidence.projection||0),0),currentBySlot=new Map(currentAssignments.map(x=>[x.slotIndex,String(x.playerId)]));
  const changes=assignments.flatMap((x,i)=>{const old=currentBySlot.get(i),after=String(x.player.p.id);if(!old||old===after)return[];const sit=byId.get(old),sitEvidence=playerEvidence(sit,values);if(x.evidence.locked||sitEvidence.locked)return[];return[{slot:x.slot,slotIndex:i,start:x.player,sit,delta:finite(x.evidence.projection)&&finite(sitEvidence.projection)?x.evidence.projection-sitEvidence.projection:null,startEvidence:x.evidence,sitEvidence,decision:calls.findLast(c=>c.startId===after&&c.sitId===old&&c.action==='LEAN')||{reason:'LEGAL_ELIGIBILITY_REPAIR',confidence:'LOW',reasonsFor:['Legale aktuell berechtigte Belegung'],reasonsAgainst:[]}}];});
  const entered=assignments.filter(x=>!currentAssignments.some(c=>String(c.playerId)===String(x.player.p.id))).map(x=>x.player.p.name),exited=currentAssignments.filter(c=>!assignedIds.has(String(c.playerId))).map(c=>byId.get(String(c.playerId))?.p.name).filter(Boolean);
  return{...legacy,lineup:{...legacy.lineup,assignments,assignedIds,score},changes,alternatives:[],decisionCalls:calls,decisionPresentation:{status:entered.length?'LEAN':calls.some(c=>c.reason==='ZU_KNAPP')?'CLOSE_HOLD':'HOLD',entered,exited,confidence:changes.length?changes.every(c=>c.decision.confidence==='HIGH')?'HIGH':changes.some(c=>c.decision.confidence==='MEDIUM')?'MEDIUM':'LOW':'LOW',reasonsFor:changes.flatMap(c=>c.decision.reasonsFor||[]).slice(0,2),reasonsAgainst:changes.flatMap(c=>c.decision.reasonsAgainst||[]).slice(0,1)}};
}
