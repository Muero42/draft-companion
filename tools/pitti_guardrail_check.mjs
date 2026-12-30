import fs from 'node:fs';
import {PUBLIC266_HEAD,PUBLIC266_BASE,ROSTER265_HEAD,FOUR264_HEAD,DST264_HEAD,CONTEXT263_HEAD,SCHEDULE262_HEAD,DROP261_HEAD,RANK260_HEAD,PANEL259_HEAD,PLAN258_HEAD,SOURCE257_HEAD,WINDSCOPE256_HEAD,BYE255_HEAD,RESUME254_HEAD,WAIVER253_HEAD,NEWSWEEK252_HEAD,NEWSNAME252_HEAD,RECOVERY251_HEAD,BYE250_HEAD,PWA248_HEAD,RB247_HEAD,LINEUP_HEAD,DST_KICKER_HEAD,PAIR_HEAD,STARTUP_HEAD,PLAYOFF_HEAD,NEWS_HEAD,STATUS_HEAD,CI_HEAD,TRADE_HEAD,previewAuthorityContext,previewHistoricalFile} from './companion-preview-runtime-receipt.mjs';
import crypto from 'node:crypto';
import {AUTHORITY_GATE,loadAuthority,validateAuthority,validateActiveContinuation} from './postmerge-authority-contract.mjs';

const fail=(msg)=>{console.error(`PITTI_GUARDRAIL_FAIL: ${msg}`);process.exitCode=1};
const must=(cond,msg)=>{if(!cond)fail(msg)};
const text=p=>fs.readFileSync(p,'utf8');

const lock=JSON.parse(text('PITTI_EXECUTION_LOCK.json'));
const state=text('PITTI_PROJECT_STATE.md');
const preflight=text('PITTI_AUTO_PREFLIGHT.md');
const app=text('app.js');
const worker=text('_worker.js');
const booneTradeValues=text('boone-trade-values-v1.mjs');
const rc484=text('tools/rc484-draft-critical.mjs');
const policy=text('decision-policy.js');
const readme=text('README.md');
const commandContract=JSON.parse(text('PITTI_COMMAND_CONTRACTS.json'));
const bootstrap=text('PITTI_NEW_CHAT_BOOTSTRAP.md');
const handoffMatrix=text('HANDOFF_COMPLETENESS_MATRIX.md');
const currentHandoff=text('NEW_CHAT_HANDOFF_CURRENT.md');
const evidenceAnalyzer=text('tools/analyze-decision-evidence.mjs');
const releaseContract=text('PITTI_RELEASE_CONTRACT_V2.md');
const releaseWorkflow=text('.github/workflows/release-contract-v2.yml');
const packageWorkflow=text('.github/workflows/release-contract-v2-package.yml');
const preDraftFreshnessGate=text('tools/pre-draft-freshness-gate.mjs');
const emergencyQueueContract=text('tools/emergency-queue-contract.mjs');
const current=JSON.parse(text('PITTI_CURRENT_STATE.json'));
const seal=JSON.parse(text('PITTI_HANDOFF_SEAL.json'));
const historyRoot=process.env.PITTI_RELEASE_HISTORY_ROOT||'.';
let previewContext;
try{
  previewContext=previewAuthorityContext(loadAuthority(),'.',historyRoot);
  for(const error of validateAuthority(previewContext.authority)) fail(error);
}catch(error){fail('preview authority check: '+error.message);}
for(const error of validateActiveContinuation(loadAuthority())) fail(error);

const candidatePreflight=process.env.PITTI_CANDIDATE_PREFLIGHT==='1';
const candidateVersion=(app.match(/const APP_VERSION='([^']+)'/)||[])[1]||'';
const handoffGeneration=(currentHandoff.match(/Handoff generation:\s*`([^`]+)`/)||[])[1];
const gitBlobSha=(p)=>{
  // Seal-listed files are UTF-8 text. Hash canonical LF Git content so a Windows
  // CRLF checkout and a Linux CI checkout validate the same committed bytes.
  const b=Buffer.from(fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n'),'utf8');
  const h=crypto.createHash('sha1');
  h.update(Buffer.from(`blob ${b.length}\0`));
  h.update(b);
  return h.digest('hex');
};

must(lock.schema==='pitti.execution-lock.v1','execution lock schema');
if(!candidatePreflight) must(lock.runtime?.appVersion===((app.match(/const APP_VERSION='([^']+)'/)||[])[1]),'runtime version lock drift');
must(lock.runtime?.productionPanelMustRemainSelectable===true,'incumbent selectable invariant missing');
must(lock.auto?.continueWhileAutonomousWorkExists===true,'AUTO continuity invariant missing');
must(lock.auto?.parallelizeIndependentLanesWhileWaiting===true,'AUTO parallel-lane invariant missing');
must(lock.auto?.statusOnlyOutputWhileUsefulWorkExists===false,'status-only prohibition missing');
must(lock.auto?.checkpointWriteThroughAfterMaterialChange===true,'checkpoint write-through invariant missing');
must(lock.auto?.retryRejectedPathWithoutNewEvidence===false,'rejected-path retry invariant missing');
must(lock.auto?.longBlocksByDefault===true,'long-block AUTO invariant missing');
must(lock.auto?.userReminderRequired===false,'AUTO must never require repeated user reminder');
must(lock.auto?.blockedGateStopsOnlyDependentLane===true,'blocked-gate lane isolation missing');
must(lock.auto?.reinventoryAfterEveryWorkPackage===true,'post-package re-inventory invariant missing');
must(lock.auto?.oneInventoryPerAutoTurnIsInsufficient===true,'single-inventory AUTO regression guard missing');
must(lock.auto?.promiseOnlyAutoResponseForbidden===true,'promise-only AUTO response prohibition missing');
must(lock.auto?.externalGateValidStopOnlyAfterIndependentLaneExhaustion===true,'external gate exhaustion invariant missing');
must(lock.auto?.noVisibleResponseWhileReadyWorkExists===true,'AUTO no-output guard missing');
must(lock.auto?.stopRequiresMachineReadableEvaluation===true,'AUTO machine-readable stop evaluation missing');
must(lock.auto?.stateMachine?.version==='pitti-auto-state.v1','AUTO state-machine version missing');
must(lock.auto?.stateMachine?.persistedIn==='PITTI_CURRENT_STATE.json:auto_execution_state','AUTO state path drift');
must(lock.auto?.stateMachine?.waitingExternalRule?.includes('never a global stop condition'),'AUTO waiting-external lane isolation missing');
const autoState=current.auto_execution_state;
must(autoState?.schema==='pitti.auto-state.v1','CURRENT AUTO queue schema missing');
for(const bucket of ['active','ready','waiting_external','blocked_user','completed_recent']) must(Array.isArray(autoState?.[bucket]),`CURRENT AUTO queue bucket missing: ${bucket}`);
const allowedAutoStops=new Set(['USER_ACTION_REQUIRED','DECISION_REQUIRED','PROJECT_MILESTONE_REACHED','NO_EXECUTABLE_WORK_REMAINS','SAFETY_OR_IRREVERSIBLE_CONFIRMATION']);
const executableAutoWork=(autoState?.active?.length||0)+(autoState?.ready?.length||0);
if(executableAutoWork>0){
  must(autoState?.status==='RUNNING','AUTO must remain RUNNING while active/ready work exists');
  must(autoState?.stop_evaluation?.allowed===false,'AUTO stop cannot be allowed while active/ready work exists');
}else if(autoState?.stop_evaluation?.allowed===true){
  must(allowedAutoStops.has(autoState?.stop_evaluation?.code),'AUTO stop code invalid');
}


for(const token of [
  'Source of Truth for PITTI/Draft Companion execution',
  'AUTO means end-to-end autonomous execution',
  'Never silently revive a rejected/obsolete approach',
  'Material decisions, implementations, verifications, failures, rejected approaches, artifact state and next gates must be written here promptly',
  'New-chat recovery: read this file first',
  'Built/prepared != deployed != Android verified',
  'Regression prevention is technical where possible',
  'three selectable profiles',
  'Expert-v2 ALL positions',
  'Expert-v2 WR-only'
]) must(state.includes(token),`project-state invariant missing: ${token}`);

for(const token of [
  'Use before every PITTI AUTO execution and after any chat handoff',
  'ANTI-REGRESSION',
  'END-TO-END ROUTE',
  'AUTO CONTINUITY',
  'CHECKPOINT WRITE-THROUGH',
  'USER INTERRUPTION TEST',
  'PITTI-SPECIFIC CANARIES',
  'AUTO is a repeated work loop, not a one-package action',
  'Re-inventory after **EVERY** completed work package',
  'Promise-only AUTO responses are invalid',
  'external/device/OOS gate is a valid interruption only after all independent',
  'AUTO STATE MACHINE / NO-OUTPUT GUARD',
  'NO-OUTPUT GUARD',
  'waiting_external',
  'stop_evaluation.allowed=true'
]) must(preflight.includes(token),`preflight gate missing: ${token}`);

must(readme.includes('v11.8.0-rc4.64'),'README production/control baseline drift');
if(!candidatePreflight) must(readme.includes(current.runtime?.test_challenger||'v11.8.0-rc4.86'),'README current candidate missing');
else must(candidateVersion&&readme.includes(candidateVersion),'README candidate version missing');
must(policy.includes("USER_DRAFT_HARD_EXCLUSIONS=new Set(['geno smith','aaron rodgers'])"),'explicit Geno/Rodgers hard exclusions missing');
must(app.includes("userDraftStrategyExcluded(p.pos,state.counts,p.name)"),'named user exclusion wiring missing');
must(app.includes('USER HARD EXCLUSION: nicht draften'),'hard-exclusion Coach reason missing');
must(app.includes("function normalCandidateAdmissible(row)"),'normal candidate admissibility guard missing');
must(app.includes("const normal=source.filter(normalCandidateAdmissible)"),'normal-cut rows must precede fallback in visible Top-10');
must(app.includes("if(visible.length<10)"),'fallback fill must only occur after normal-cut selection');
must(policy.includes('USER_DRAFT_QB_LIMIT=1'),'user one-QB runtime invariant missing');
must(app.includes("from './decision-policy.js'"),'decision policy wiring missing');
must(app.includes("Progressive WR-Sättigung")||app.includes('WR-Sättigung'),'WR saturation canary missing');
must(app.includes('function simulateReturnV2('),'Return-v2 kernel missing');
must(app.includes('function seasonHorizonSplit('),'Season waiver horizon split missing');
must(app.includes("const weekly=Number.isFinite(structural?.lineupGain)?Number(structural.lineupGain):null"),'THIS WEEK waiver horizon must use verified legal-lineup projection gain');
must(app.includes('Draft/panel ranks and generic news scores may never substitute'),'THIS WEEK stale-evidence fail-closed path missing');
must(app.includes("FA-vs-Roster v2"),'Waiver v2 surface missing');
must(app.includes("verifizierte Weekly-Projektionen fehlen")&&app.includes('Waiver/FA Decision Board v3'),'Waiver v3 stale weekly explanation missing');
must(app.includes('Trade Offer Board v9')&&app.includes('function seasonTradeDecision('),'Trade Offer Board v9 bilateral evidence surface missing');
must(worker.includes("url.pathname==='/api/boone-trade-values'")&&worker.includes('buildBooneTradeValueSnapshot'),'Boone production Worker ingestion path missing');
must(booneTradeValues.includes("metric:'trade_value'")&&booneTradeValues.includes("selectedColumn:chart.column")&&booneTradeValues.includes("sourceEdition:editionId"),'Boone provenance-preserving trade-value records missing');
must((app.includes('void refreshTradeValues({auto:true})')||app.includes('await Promise.allSettled([refreshSeasonRankings({auto:true}),refreshTradeValues({auto:true})])'))&&app.includes("atomicWriteBooneTradeValues(localStorage"),'Boone automatic app refresh/storage path missing');
must(app.includes("bidBasis:'ORIGINAL_FAAB_BUDGET'")&&app.includes('Math.min(remaining,Math.round(budget*pct/100))'),'FAAB original-budget basis/cap invariant missing');
must(app.includes('function seasonTradeOfferWork(')&&app.includes('yield* seasonTradeOfferWork(mine,roster,x)'),'Production cooperative Trade offer construction missing');
must(app.includes('acceptance:null')&&app.includes('result.ourUtility>.5&&score>=18&&credible')&&!app.includes('result.ourGain>0&&result.opponentGain>0')&&app.includes('heuristic:true')&&app.includes("Math.min(55"),'Trade acceptance must require verified PITTI utility and credible acceptance and remain conservative/explicitly heuristic');
must(app.includes('Start/Sit · aktuelle Aufstellung geprüft'),'Start/Sit canonical-slot surface missing');
must(app.includes('function weeklyLineupEvidence('),'weekly lineup evidence helper missing');
must(app.includes('let result=optimizer?.evaluate?.({roster:active,evidence,week,slots,currentAssignments,now:Date.now()})'),'PITTI weekly-panel baseline invariant missing');
must(app.includes('result=decisionApi.decideLineup({roster:active,decisions,currentAssignments,legacy:result'), 'adaptive Start/Sit must preserve legal baseline');
must(app.includes("const SPECIAL_TEAMS_W1_BASELINE_EXPIRES_AT=Date.parse('2026-09-08T12:00:00Z')"),'Special Teams Week-1 expiry boundary missing');
must(app.includes('function historicalSpecialTeamsBaselineAllowed({week,now}={})')&&app.includes("typeof week==='number'&&Number.isInteger(week)&&week===1")&&app.includes('now<=SPECIAL_TEAMS_W1_BASELINE_EXPIRES_AT'),'Special Teams historical baseline temporal guard missing');
must(app.includes('if(!historicalSpecialTeamsBaselineAllowed({week,now}))'),'Special Teams historical baseline must not be unconditional');
must(app.includes('return renderSeasonDstPlanner(c,now)')&&app.includes("const status=missing.length?'MONITOR':net>=threshold?(offset?'STASH':'ADD'):'HOLD'"),'Special Teams shipped evidence/capacity-gated planner missing');
must(app.includes('week+1,week+2')&&app.includes('seasonStructurallyDroppable(active)')&&fs.existsSync('tools/season-dst-production-regression.mjs'),'Special Teams forward-horizon/capacity regression missing');
must(app.includes("x.weeklyRank=weekly.status==='VERIFIED'?weekly.value:null")&&app.includes("'FantasyPros W'+currentWeek:'FantasyPros Weekly'"),'QB current-week rank label contract missing');
must(app.includes("dropCandidatePolicy:{primary:['Tank Bigsby','Tyjae Spears','Kenneth Gainwell'],protected:['Jadarian Price','Christian Watson','Josh Downs']"),'Mevis drop gate must protect Price/Watson/Downs and compare Bigsby/Spears/Gainwell');
must(app.includes("find(x=>x?.p?.pos==='K')")&&app.includes('const k=ks.map('),'Waiver comparison must use the roster K and live K candidates only');
must(app.includes('SEASON_FA_POOL_ZERO_INVALID'),'zero live season FA pool must fail closed');
must((app.match(/SEASON_FA_POOL_ZERO_INVALID/g)||[]).length>=2,'zero FA fail-closed gate must cover both startup bootstrap and analyze path');
must(app.includes('FA-POOL NICHT VALIDIERT'),'invalid season FA pool must be visible');
must(app.includes('kein FA/HOLD-Urteil aus Draft-Verfügbarkeit'),'post-draft FA must never fall back to draft availability');

must(app.includes('filter(x=>x.rb&&x.rb.tier<=4)'),'valid historical Week-1 D/ST baseline quality floor missing');
const runtimeFiles=text('tools/runtime-files.mjs');
must(!runtimeFiles.includes("'dst-k-season-stream.js'")&&!runtimeFiles.includes("'season-evidence-layer.js'"),'retired dynamic Special Teams modules must remain outside runtime manifest');
for(const file of ['index.html','sw.js'])for(const module of ['dst-k-season-stream.js','season-evidence-layer.js'])must(!text(file).includes(module),file+' must not reactivate '+module);
must((runtimeFiles.match(/^\s*'[^']+',?$/gm)||[]).length===18,'canonical runtime manifest must contain all 18 files including adaptive Season engine');


must(app.includes('function applyPlayerQualitySafetyGate('),'Value-Safety gate missing');

for(const name of ['Guilherme Gianni','Michael Bobal']) must(!app.includes(name),`temporary availability-only expert leaked into runtime: ${name}`);
must(!text('expert-v2-board.js').includes('Ryan Weisse'),'Weisse must not leak into frozen Expert-v2 board');
must(text('expert-v3-board.js').includes("schema:'pitti-expert-v3-board.v1'"),'Expert-v3 board missing');
for(const token of ["{name:'Ryan Weisse',pos:'RB'}","{name:'Wolf of Roto Street',pos:'TE'}","{name:'Todd D Clark',pos:'QB'}","{name:'Joey Wright',pos:'WR'}"]) must(app.includes(token),`Expert-v3 acquisition target missing: ${token}`);

const e=lock.expertV2||{};
must(['THREE_SELECTABLE_PROFILES_CURRENT_AUTHORITY_NO_FINAL_WINNER','LEGACY_PRESERVED_SUPERSEDED_FOR_NEW_V4_V5_COMPARISON'].includes(e.status),'three-profile Expert-v2 preservation drift');
must(['SELECTABLE_ABC_COMPARISON','LEGACY_SELECTABLE_ONLY_UNTIL_V4_V5_VALIDATED'].includes(e.integration),'legacy profile selectability invariant missing');
must(e.control==='incumbent/control','incumbent control identity drift');
must(e.controlRemainsSelectable===true,'incumbent must remain selectable');
must(e.fullV2RemainsSelectable===true,'Expert-v2 ALL must remain selectable');
must(e.wrOnlyRemainsSelectable===true,'Expert-v2 WR-only must remain selectable');
must(e.historicalFullV2Regression==='RETAIN_AS_EVIDENCE_NOT_AS_PROFILE_DELETION','historical full-v2 evidence semantics drift');
must(JSON.stringify(e.profiles)===JSON.stringify(['incumbent/control','Expert-v2 ALL positions','Expert-v2 WR-only']),'profile set/order drift');
must(JSON.stringify(e.displayOrder)===JSON.stringify(['Draft Sharks Team','Dalton Del Don','Pat Fitzmaurice','Nick Mariano','Justin Boone']),'expert display order drift');
must(e.displayValues==='INDIVIDUAL_PLAYER_RANKS_NOT_WEIGHTS','expert display value semantics drift');
must(e.sourceLocks?.['Derek Brown']==='EXCLUDED_FROM_NEW_V2','Brown exclusion missing');
must(e.sourceLocks?.['Andrew Erickson']==='CHALLENGER_ONLY_NO_CURRENT_NUMERIC_VOTE','Erickson challenger invariant missing');
must(String(e.sourceLocks?.['Sean Koerner']||'').includes('IMPORT/COVERAGE STILL MUST BE VERIFIED')||e.sourceLocks?.['Sean Koerner']==='NO_CURRENT_DRAFT_ACQUISITION_PAYWALL_WATCHLIST_ONLY','Koerner acquisition lock drift');
must(['COUNT_EXACTLY_ONCE_AS_CORRELATED_FAMILY','ORGANIZATION_ACCURACY_STRONG_BUT_TEAM_FEED_ATTRIBUTION_NOT_EQUIVALENT_TO_IDENTIFIED_INDIVIDUAL_ACCURACY; KEEP_V3_ONLY; EXCLUDE_FROM_V4_INDIVIDUAL_ONLY'].includes(e.sourceLocks?.['Draft Sharks Team']),'Draft Sharks family-count/v4 exclusion invariant missing');
must(['NO_AUTO_RESTORE_AVAILABILITY_ONLY; FRESH_INDIVIDUAL_QUALIFICATION_ALLOWED','OLD_AVAILABILITY_REJECTION_SUPERSEDED; FRESH_INDIVIDUAL_QUALIFICATION_ALLOWED'].includes(e.sourceLocks?.Weisse_Gianni_Bobal),'temporary pool qualification semantics drift');
must(e.weightsAreFinalWinner===false,'no Expert-v2 profile may be mislabeled final winner');
must(e.oldWrOnlyRejectionSemanticsAreAuthority===false,'obsolete WR-only authority resurrected');
must(lock.league?.userDraftQbLimit===1,'user one-QB strategy lock drift');
must(lock.league?.userQb2Policy==='DRAFT_ONLY_EXCLUSION_AFTER_QB1','user QB2 policy drift');
must(/^\d+\.\d+\.\d+$/.test(String(commandContract.version||'')),'repo command contract version malformed');
must(commandContract.sourceOrder?.includes('PITTI_CURRENT_STATE.json'),'CURRENT missing from takeover source order');
must(commandContract.sourceOrder?.includes('PITTI_HANDOFF_SEAL.json'),'SEAL missing from takeover source order');
must(commandContract.auto?.longestSafeBlocks===true,'repo command contract long-block drift');
must(commandContract.auto?.userReminderRequired===false,'repo command contract reminder drift');
must(commandContract.auto?.reinventoryAfterEveryWorkPackage===true,'repo command contract post-package inventory drift');
must(commandContract.auto?.blockedGateStopsOnlyDependentLane===true,'repo command contract lane isolation drift');
must(commandContract.auto?.promiseOnlyResponseForbidden===true,'repo command contract promise-only guard drift');
must(commandContract.auto?.externalGateValidStopOnlyAfterIndependentLaneExhaustion===true,'repo command contract external-gate guard drift');
must(commandContract.auto?.persistentStateMachine?.mustLoadBeforeAuto===true,'command contract persistent AUTO state machine missing');
must(commandContract.auto?.persistentStateMachine?.waitingExternalGlobalStop===false,'command contract waiting-external global-stop regression');
must(commandContract.auto?.persistentStateMachine?.blockedUserGlobalStop===false,'command contract blocked-user global-stop regression');
must(commandContract.auto?.persistentStateMachine?.stopRequires?.activeEmpty===true&&commandContract.auto?.persistentStateMachine?.stopRequires?.readyEmpty===true&&commandContract.auto?.persistentStateMachine?.stopRequires?.stopEvaluationAllowed===true,'command contract AUTO stop requirements drift');
if(!candidatePreflight) must(bootstrap.includes('AUTO queue takeover'),'new-chat AUTO queue takeover missing');
if(current.mode==='POST_DRAFT_SEASON_COMPANION'){
  must(/^20\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3])[0-5]\dZ-v\d+$/.test(String(current.handoff_generation||'')),'Season Companion CURRENT generation malformed');
  must(lock.handoff_generation===current.handoff_generation,'Season Companion LOCK generation drift');
  must(commandContract.handoff_generation===current.handoff_generation,'Season Companion COMMAND generation drift');
  must(bootstrap.includes(current.handoff_generation),'Season Companion BOOTSTRAP generation drift');
  must(handoffMatrix.includes(current.handoff_generation),'Season Companion MATRIX generation drift');
  must(currentHandoff.includes(current.handoff_generation),'Season Companion HANDOFF generation drift');
  must(['v11.8.0-rc4.192','v11.8.0-rc4.193','v11.8.0-rc4.194','v11.8.0-rc4.195','v11.8.0-rc4.196','v11.8.0-rc4.197','v11.8.0-rc4.198','v11.8.0-rc4.200','v11.8.0-rc4.201','v11.8.0-rc4.202','v11.8.0-rc4.203','v11.8.0-rc4.204','v11.8.0-rc4.205','v11.8.0-rc4.206','v11.8.0-rc4.207','v11.8.0-rc4.210','v11.8.0-rc4.211','v11.8.0-rc4.213','v11.8.0-rc4.214','v11.8.0-rc4.215','v11.8.0-rc4.216','v11.8.0-rc4.217','v11.8.0-rc4.218','v11.8.0-rc4.219','v11.8.0-rc4.220','v11.8.0-rc4.221','v11.8.0-rc4.222','v11.8.0-rc4.223','v11.8.0-rc4.224','v11.8.0-rc4.225','v11.8.0-rc4.226','v11.8.0-rc4.227','v11.8.0-rc4.228','v11.8.0-rc4.229','v11.8.0-rc4.230','v11.8.0-rc4.231','v11.8.0-rc4.232','v11.8.0-rc4.233','v11.8.0-rc4.234','v11.8.0-rc4.235','v11.8.0-rc4.236','v11.8.0-rc4.237','v11.8.0-rc4.238','v11.8.0-rc4.239','v11.8.0-rc4.240','v11.8.0-rc4.241','v11.8.0-rc4.242','v11.8.0-rc4.243','v11.8.0-rc4.244','v11.8.0-rc4.245','v11.8.0-rc4.246','v11.8.0-rc4.247','v11.8.0-rc4.248','v11.8.0-rc4.249','v11.8.0-rc4.250'].includes(current.authority?.source_candidate),'Season Companion source candidate regression');
  must(commandContract.currentGate===AUTHORITY_GATE,'Season Companion command gate regression');
  must(lock.gate===AUTHORITY_GATE,'Season Companion lock gate regression');
  must(current.currentWork?.nextGate===AUTHORITY_GATE,'Season Companion CURRENT next gate regression');
  if(!candidatePreflight) must(String(current.live_roster_canary?.observed||'').includes('Tank Bigsby absent'),'Season Companion transaction canary regression');
  if(!candidatePreflight) must(!String(current.live_roster_canary?.observed||'').includes('Tank Bigsby added'),'stale Bigsby-added canary resurrected');
  if(!candidatePreflight) must(bootstrap.includes('No device-side trial-and-error'),'device trial-and-error prohibition missing');
  if(!candidatePreflight) must(handoffMatrix.includes('Empty assistant response after tool work is forbidden'),'AUTO empty-response handoff guard missing');
  if(!candidatePreflight) must(currentHandoff.includes('Never send status/progress/acknowledgement messages'),'AUTO progress-response handoff guard missing');
}


must(commandContract.auto?.autoBlockCorrectionTrigger?.trigger==='AUTO BLOCK','AUTO BLOCK command contract missing');

if(current.runtime?.latest_device_evidence?.acceptance==='FAIL'){
  must(current.runtime?.installed_android===current.runtime?.latest_device_evidence?.version,'device evidence not checkpointed to installed_android');
  must(current.runtime?.latest_android_observed===current.runtime?.latest_device_evidence?.version,'device evidence not checkpointed to latest_android_observed');
  const failedDeviceIsSource=String(current.authority?.source_candidate||'')===String(current.runtime?.latest_device_evidence?.version||'');
  if(failedDeviceIsSource) must(current.runtime?.source_candidate_status==='DEVICE_REJECTED','failed current source device evidence must mark source status DEVICE_REJECTED');
  else if(current.runtime?.source_candidate_status==='MERGED_CANONICAL_PRODUCTION_DEPLOYED_PHYSICAL_PENDING') must(current.runtime_candidate?.merged===true&&current.runtime_candidate?.production_proven===true&&current.runtime_candidate?.physical_accepted===false&&current.runtime?.production_deployment?.status==='DEPLOYED_SUCCESS'&&current.runtime?.current_physical_acceptance?.acceptance==='PENDING','merged/deployed source status requires separate Production and pending physical evidence');
  else must(['RELEASE_CANDIDATE_UNMERGED','RELEASE_CANDIDATE_VALIDATING','DEVICE_REJECTED'].includes(current.runtime?.source_candidate_status),'newer source candidate status inconsistent with failed older device evidence');
  must(commandContract.auto?.candidateWordingRequiresDeviceReconciliation===true,'candidate wording/device reconciliation guard missing');
}
must(commandContract.auto?.deviceEvidenceMustCheckpointBeforeFurtherWork===true,'device evidence checkpoint guard missing');
must(commandContract.auto?.externalWaitPolicy?.maxImmediatePolls===1,'AUTO external wait bounded-poll guard missing');

if(!candidatePreflight) must(commandContract.currentBoundary?.androidAuthority===current.runtime?.android_authority,'command contract Android authority drift');
if(!candidatePreflight) must(commandContract.currentBoundary?.latestPackageSha256===current.runtime?.latest_package_sha256,'command contract package reference hash drift');
if(!candidatePreflight) must(commandContract.currentBoundary?.packageReferenceRun===current.runtime?.package_reference_run,'package reference run drift');
if(!candidatePreflight) must(commandContract.currentBoundary?.deployedPagesAppByteParityWithMain===current.runtime?.deployed_pages_app_byte_parity_with_main,'main/pages parity state drift');
if(!candidatePreflight){
  must(current.handoff_generation===seal.handoff_generation,'CURRENT/SEAL generation mismatch');
  must(current.handoff_generation===handoffGeneration,'CURRENT/Handoff generation mismatch');
}
const sealPending=seal.status==='SUPERSEDED_PENDING_RESEAL'&&seal.handoff_ready===false&&seal.second_pass_pass===false;
must(seal.integrity_normalization==='UTF8_LF_TEXT','seal canonical text normalization missing');
must((seal.status==='PASS'&&seal.handoff_ready===true&&seal.second_pass_pass===true)||sealPending,'handoff seal state invalid');
const integrityBypass=process.env.PITTI_SKIP_SEAL_INTEGRITY==='1'||sealPending;
const requiredSealFiles=['PITTI_CURRENT_STATE.json','NEW_CHAT_HANDOFF_CURRENT.md','PITTI_COMMAND_CONTRACTS.json','PITTI_NEW_CHAT_BOOTSTRAP.md','HANDOFF_COMPLETENESS_MATRIX.md','PITTI_EXECUTION_LOCK.json','PITTI_PROJECT_STATE.md','PITTI_AUTO_PREFLIGHT.md','app.js','live-surface-v3.js'];
if(!integrityBypass){
  must(Object.keys(seal.integrity||{}).length>=requiredSealFiles.length,'handoff seal integrity set unexpectedly empty/incomplete');
  for(const p of requiredSealFiles) must(Object.prototype.hasOwnProperty.call(seal.integrity||{},p),`handoff seal missing required integrity entry: ${p}`);
}
if(integrityBypass) console.log('PITTI_GUARDRAIL_INFO: seal-integrity checks bypassed for explicit pre-seal candidate validation only');
if(!integrityBypass){
const released=previewContext?.receipt;
const previousRoot=historyRoot;
let overlay={};
if(released){
  const overlayReceipt=JSON.parse(text('tools/fixtures/companion-preview-control-seal.json'));
  must(overlayReceipt.previewHead===(released.parentPreview??released.previewHead)&&overlayReceipt.historicalHead===released.historicalHead,'preview control seal anchor mismatch');
  overlay=overlayReceipt.files;
  const public266Candidate=released.candidateHead===PUBLIC266_HEAD&&released.predecessor===ROSTER265_HEAD&&released.release===PUBLIC266_BASE;
  const roster265Candidate=public266Candidate||released.candidateHead===ROSTER265_HEAD&&released.predecessor===FOUR264_HEAD;
  const four264Candidate=roster265Candidate||released.candidateHead===FOUR264_HEAD&&released.predecessor===DST264_HEAD;
  const dst264Candidate=four264Candidate||released.candidateHead===DST264_HEAD&&released.predecessor===CONTEXT263_HEAD;
  const context263Candidate=dst264Candidate||released.candidateHead===CONTEXT263_HEAD&&released.predecessor===SCHEDULE262_HEAD;
  const schedule262Candidate=context263Candidate||released.candidateHead===SCHEDULE262_HEAD&&released.predecessor===DROP261_HEAD;
  const drop261Candidate=schedule262Candidate||released.candidateHead===DROP261_HEAD&&released.predecessor===RANK260_HEAD;
  const rank260Candidate=drop261Candidate||released.candidateHead===RANK260_HEAD&&released.predecessor===PANEL259_HEAD;
  const panel259Candidate=rank260Candidate||released.candidateHead===PANEL259_HEAD&&released.predecessor===PLAN258_HEAD;
  const plan258Candidate=panel259Candidate||released.candidateHead===PLAN258_HEAD&&released.predecessor===SOURCE257_HEAD;
  const source257Candidate=plan258Candidate||released.candidateHead===SOURCE257_HEAD&&released.predecessor===WINDSCOPE256_HEAD;
  const windscope256Candidate=source257Candidate||released.candidateHead===WINDSCOPE256_HEAD&&released.predecessor===BYE255_HEAD;
  const bye255Candidate=windscope256Candidate||released.candidateHead===BYE255_HEAD&&released.predecessor===RESUME254_HEAD;
  const resume254Candidate=bye255Candidate||released.candidateHead===RESUME254_HEAD&&released.predecessor===WAIVER253_HEAD;
  const waiver253Candidate=resume254Candidate||released.candidateHead===WAIVER253_HEAD&&released.predecessor===NEWSWEEK252_HEAD;
  const newsWeek252Candidate=waiver253Candidate||released.candidateHead===NEWSWEEK252_HEAD&&released.predecessor===NEWSNAME252_HEAD;
  const newsName252Candidate=newsWeek252Candidate||released.candidateHead===NEWSNAME252_HEAD&&released.predecessor===RECOVERY251_HEAD;
  const recovery251Candidate=newsName252Candidate||released.candidateHead===RECOVERY251_HEAD&&released.predecessor===BYE250_HEAD;
  const bye250Candidate=recovery251Candidate||released.candidateHead===BYE250_HEAD&&released.predecessor===PWA248_HEAD;
  const pwa248Candidate=bye250Candidate||released.candidateHead===PWA248_HEAD&&released.predecessor===RB247_HEAD;
  const rb247Candidate=pwa248Candidate||released.candidateHead===RB247_HEAD&&released.predecessor===LINEUP_HEAD;
  const lineupCandidate=rb247Candidate||released.candidateHead===LINEUP_HEAD&&released.predecessor===DST_KICKER_HEAD;
  const dstKickerCandidate=lineupCandidate||released.candidateHead===DST_KICKER_HEAD&&released.predecessor===PAIR_HEAD;
  const pairCandidate=dstKickerCandidate||released.candidateHead===PAIR_HEAD&&released.predecessor===STARTUP_HEAD;
  const startup=pairCandidate||released.candidateHead===STARTUP_HEAD&&released.predecessor===PLAYOFF_HEAD;
  const playoff=startup||released.candidateHead===PLAYOFF_HEAD&&released.predecessor===NEWS_HEAD;
  const news=playoff||released.candidateHead===NEWS_HEAD&&released.predecessor===STATUS_HEAD;
  const tradeStatusCandidate=news||released.candidateHead===STATUS_HEAD&&released.predecessor===CI_HEAD;
  const ci=tradeStatusCandidate||released.candidateHead===CI_HEAD&&released.predecessor===TRADE_HEAD;
  if(released.previewHead===TRADE_HEAD||ci){
    must(gitBlobSha('tools/fixtures/companion-preview-control-seal.json')==='e869f09cbf6f4e93aff8f78923342da4eb1d98e5','historical preview overlay drift');
    const next=JSON.parse(text('tools/fixtures/trade-boone-control-seal.json'));
    must(next.previewHead===TRADE_HEAD&&next.parentPreview===released.parentPreview,'successor control anchor mismatch');
    const controls=['companion-preview-runtime-receipt','companion-preview-runtime-receipt-regression',
      'companion-preview-frozen-history','strict-suite','pitti_guardrail_check','season-trade-status-regression'].map(n=>'tools/'+n+'.mjs');
    must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.sort()),'successor control scope mismatch');
    for(const file of controls){
      must(overlay[file].current===next.files[file].previous,'successor predecessor mismatch: '+file);
      overlay[file]={...overlay[file],current:next.files[file].current};
    }
    // Browser contract successor. Keep both historical control manifests pinned.
    must(gitBlobSha('tools/fixtures/trade-boone-control-seal.json')==='b0f66fc195e18674100fd258b071806823ca486e','trade control seal drift');
    const browserSeal=JSON.parse(text('tools/fixtures/trade-browser-control-seal.json'));
    must(browserSeal.parent==='3437176afe41fec80fc68cb0acfb18b2cca248ce','browser control anchor mismatch');
    const browserFiles=['tools/pitti_guardrail_check.mjs','tools/season-browser-review.mjs'];
    must(JSON.stringify(Object.keys(browserSeal.files).sort())===JSON.stringify(browserFiles),'browser control scope mismatch');
    for(const file of browserFiles){
      const entry=browserSeal.files[file];
      must(overlay[file].current===entry.previous,'browser control predecessor mismatch: '+file);
      overlay[file]={...overlay[file],current:entry.current};
    }
    must(gitBlobSha('tools/season-boone-week-discovery-regression.mjs')==='0c71b1d928c0d49bbee016e994a6daf622d591f2','Boone test drift');
    if(ci){
      must(gitBlobSha('tools/fixtures/trade-browser-control-seal.json')==='79a3da7af468c81bc6f997a9990f8ee1737a1f0d','browser seal drift');
      const control=JSON.parse(text('tools/fixtures/partial-ci-control-seal.json'));
      must(control.candidate===CI_HEAD&&control.purpose==='ci-only','CI anchor mismatch');
      must(JSON.stringify(Object.keys(control.files).sort())===JSON.stringify([...controls].sort()),'CI scope mismatch');
      for(const file of controls){
        const entry=control.files[file];
        must(overlay[file].current===entry.previous,'CI predecessor mismatch: '+file);
        overlay[file]={...overlay[file],current:entry.current};
      }
      for(const [file,pin] of Object.entries({
        'tools/season-trade-status-regression.mjs':'904abb477c08376dc625a442c870681b4222da78',
        'tools/season-compare-partial-regression.mjs':'841d0039202531907a32a6801b2ad287857495be',
        'tools/local-recovery/verify.mjs':'e40754676ea7a014bd7b6ab4c4ece8a266ff0289',
        'tools/local-partial/verify.mjs':'3e7c92e55823a1cf74a9e1951a15e696d3ada1c9'
      }))must(gitBlobSha(file)===pin,'CI candidate drift: '+file);
      if(tradeStatusCandidate){
        must(gitBlobSha('tools/fixtures/partial-ci-control-seal.json')==='e7bdcff8cdf6bf927a81507e25f309f1223a0fe7','partial control drift');
        const binding=JSON.parse(text('tools/fixtures/trade-status-ci-control-seal.json'));
        must(binding.candidate===STATUS_HEAD&&binding.parent===CI_HEAD&&binding.purpose==='ci-only','STATUS anchor mismatch');
        const paths=['tools/companion-preview-runtime-receipt-regression.mjs','tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs','tools/season-game-refresh-revision-regression.mjs'];
        must(JSON.stringify(Object.keys(binding.files).sort())===JSON.stringify(paths),'STATUS control scope mismatch');
        for(const file of paths){
          must(overlay[file].current===binding.files[file].previous,'STATUS predecessor mismatch: '+file);
          overlay[file]={...overlay[file],current:binding.files[file].current};
        }
        must(gitBlobSha('tools/season-game-refresh-revision-regression.mjs')==='53bae0e94b4509f3aec323ee99e34bfbc281d8cd','STATUS test drift');
        if(news){
          must(gitBlobSha('tools/fixtures/trade-status-ci-control-seal.json')==='2924df9619dde9b6bfb382a11f6cee99639107b3','status control drift');
          const next=JSON.parse(text('tools/fixtures/news-ci-control-seal.json'));
          must(next.candidate===NEWS_HEAD&&next.parent===STATUS_HEAD&&next.purpose==='ci-only','news anchor mismatch');
          const scope=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs","tools/season-interaction-e2e-gate.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(scope),'news control scope mismatch');
          for(const file of scope){
            must(overlay[file].current===next.files[file].previous,'news predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must((released?.news5?overlay['tools/season-interaction-e2e-gate.mjs'].current:gitBlobSha('tools/season-interaction-e2e-gate.mjs'))==='25789e798f0eaa896ac000639f6c5e1338b0bd41','news gate drift');
          must(gitBlobSha('tools/local-news/verify.mjs')==='be7d83e0e76925078f5a733249fc717a2b939462','news verifier drift');
          const testBindingFile='tools/fixtures/news-browser-test-control-seal.json';
          const originalGuard=overlay['tools/pitti_guardrail_check.mjs'].current;
          if(fs.existsSync(testBindingFile)){
            must(gitBlobSha('tools/fixtures/news-ci-control-seal.json')==='be87be9ab4ba444466c924831f41d4f1fce37d4a','news CI seal drift');
            const receipt=JSON.parse(text(testBindingFile));
            must(receipt.candidate===NEWS_HEAD&&receipt.parent==='77e78ed3f139eb9366b5d1f84a16e7c49ef51dbe'&&receipt.purpose==='ci-only','news browser test anchor mismatch');
            const testScope=['tools/pitti_guardrail_check.mjs','tools/season-browser-review.mjs'];
            must(JSON.stringify(Object.keys(receipt.files).sort())===JSON.stringify(testScope),'news browser test control scope mismatch');
            must(receipt.files['tools/season-browser-review.mjs'].current==='5f92ad1bcb51efb293a2890406a6adcfb6dbf41d','news browser test target mismatch');
            for(const file of testScope){
              must(overlay[file].current===receipt.files[file].previous,'news browser test predecessor mismatch: '+file);
              overlay[file]={...overlay[file],current:receipt.files[file].current};
            }
          }
        if(playoff){
          must(gitBlobSha('tools/fixtures/news-ci-control-seal.json')==='be87be9ab4ba444466c924831f41d4f1fce37d4a','news control drift');
          const next=JSON.parse(text('tools/fixtures/playoff-ci-control-seal.json'));
          must(next.candidate===PLAYOFF_HEAD&&next.parent===NEWS_HEAD&&next.purpose==='ci-only','playoff anchor mismatch');
          must(gitBlobSha(testBindingFile)==='fc20c36ac67b53ce8e2b8902778bcf5055b79a9f','browser seal drift');
          must(gitBlobSha('tools/fixtures/playoff-ci-control-seal.json')==='b0b3828b3cb71db45c6b9f45edc72f6392216b2e','playoff seal drift');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          const regressionPins={
            'tools/season-rc4220-trade-model-regression.mjs':{"previous":"b5503cf7e8cc53cd911b2a89736442df75caea5f","current":"e44baaa7650c0984ca77d3ab30bbd2c71b0fb53f"},
            'tools/season-trade-research-regression.mjs':{"previous":"3e3de291ee4a6866ad1ab2c42ae0c078fbec76e7","current":"3ad30c93961401a8a1e506392a66ab765898437e"},
            'tools/season-weekly-persisted-snapshot-regression.mjs':{"previous":"ea6a160195c7ee7a0b7be1fc66eaeded82398fe6","current":"66b291fc681b30de8a99104b62aacb2038979689"}
          };
          const scope=[...controls,...Object.keys(regressionPins)].sort();
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(scope),'playoff control scope mismatch');
          for(const file of controls){
            must((file==='tools/pitti_guardrail_check.mjs'?originalGuard:overlay[file].current)===next.files[file].previous,'playoff predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          const bridge=JSON.parse(text('tools/fixtures/playoff-browser-control-seal.json'));
          const guardFile='tools/pitti_guardrail_check.mjs';
          must(bridge.purpose==='ci-only'&&bridge.playoff==='95b6079c07f99f12d3e512017de712b65aff9bf5'&&bridge.browser==='18a1539a27dd206508349ed6e55542d7bb3b97c2','integration anchor mismatch');
          must(bridge.playoffGuard===overlay[guardFile].current&&bridge.browserGuard===JSON.parse(text(testBindingFile)).files[guardFile].current,'integration predecessor mismatch');
          overlay[guardFile].current=bridge.current;
          for(const [file,pair] of Object.entries(regressionPins)){
            const entry=next.files[file];
            must(entry.previous===pair.previous&&entry.current===pair.current,'playoff regression pin mismatch: '+file);
            must(gitBlobSha(file)===pair.current,'playoff regression drift: '+file);
            if(Object.hasOwn(seal.integrity,file))overlay[file]=pair;
          }
          must(gitBlobSha('tools/local-playoff/verify.mjs')==='1c0558189da1e157435e766482c43542deeabe8e','playoff verifier drift');
        }
        }
        if(startup){
          must(gitBlobSha('tools/fixtures/playoff-browser-control-seal.json')==='48dc743ddfcc58769dc504efc5fd726004c7ee75','playoff browser control drift');
          const next=JSON.parse(text('tools/fixtures/startup-ci-control-seal.json'));
          must(next.candidate===STARTUP_HEAD&&next.parent===PLAYOFF_HEAD&&next.purpose==='ci-only','startup anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          const regressionPins={
            'tools/season-p0-advisory-regression.mjs':{"previous":"820349a1f475e6f865975e1a11f7d8c112d167af","current":"a98482adf55f3b9998f5e21c9b23ebb353df1e9a"},
            'tools/season-p0-repair-regression.mjs':{"previous":"ab81f59c0dc63eb589e3d244f33d8fa3c81d4e5a","current":"b5641a3214374ab11a15a3711018f587d169c876"},
            'tools/season-shell-158-regression.mjs':{"previous":null,"current":"32094450db0f18b153da9250e9efb830ed77a2d7"},
            'tools/season-waiver-render-consistency-regression.mjs':{"previous":"e02c60eacfaa9426024c8cc46a5393fbe8abaace","current":"8087f30c75d070c1fc45d6648c226383e5f74211"}
          };
          const scope=[...controls,...Object.keys(regressionPins)].sort();
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(scope),'startup control scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'startup predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          for(const [file,pair] of Object.entries(regressionPins)){
            const entry=next.files[file];
            must(entry.previous===pair.previous&&entry.current===pair.current,'startup regression pin mismatch: '+file);
            must(gitBlobSha(file)===pair.current,'startup regression drift: '+file);
            if(Object.hasOwn(seal.integrity,file))overlay[file]=pair;
          }
          must(gitBlobSha('tools/local-shell-158/verify.mjs')==='2a77a1c3f33412800f757b8e5e7cc41beafb9b9a','startup verifier drift');
        }
        if(pairCandidate){
          must(gitBlobSha('tools/fixtures/startup-ci-control-seal.json')==='7eb6b47235c07fc331a027c02ffce86ce9e563bb','startup control drift');
          const next=JSON.parse(text('tools/fixtures/startsit-pair-ci-control-seal.json'));
          must(next.candidate===PAIR_HEAD&&next.parent===STARTUP_HEAD&&next.release==='afed96b18ed7346642322d478f05800a124443fa'&&next.purpose==='ci-only','pair anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'pair scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'pair predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/season-startsit-pair-regression.mjs')==='188b37b2efd16f2a2a2d84a783812e45987db460','pair regression drift');
          must(gitBlobSha('tools/local-startsit-pair/verify.mjs')==='f72f4c5be0dffdb257163fd267a07bf86441cfef','pair verifier drift');
        }
        if(dstKickerCandidate){
          must(gitBlobSha('tools/fixtures/startsit-pair-ci-control-seal.json')==='422d630bb5d7e0ee801719c2bbb68b24ca4963ca','dst control drift');
          const next=JSON.parse(text('tools/fixtures/dst-kicker17-ci-control-seal.json'));
          must(next.candidate===DST_KICKER_HEAD&&next.parent===PAIR_HEAD&&next.release==='f996a3750d9877cf240a16b6f53fa98ad6465840'&&next.purpose==='ci-only','dst anchor mismatch');
          const browserTest='tools/season-browser-review.mjs';
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs",browserTest];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'dst scope mismatch');
          must(next.files[browserTest].previous==='5f92ad1bcb51efb293a2890406a6adcfb6dbf41d'&&next.files[browserTest].current==='bfbf1e28fe8c83c72b22eb146ab72bd9398d29d3','dst browser test binding mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'dst predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/season-dst-third-regression.mjs')==='d95c90411488bfce6848ded98ef9823e4b0da454','dst regression drift');
          must(gitBlobSha('tools/season-kicker-horizon-regression.mjs')==='ea748340dc2e5b634296e3997925c4be793bf92c','kicker drift: tools/season-kicker-horizon-regression.mjs');
          must(gitBlobSha('tools/local-kicker17/verify.mjs')==='40f7a9780eb394c91b4a10b5648a585b479af5d2','kicker drift: tools/local-kicker17/verify.mjs');
          must(gitBlobSha('tools/local-dst17/verify.mjs')==='96473948c8e83512b0ac500b19e597b8b1547f59','dst verifier drift');
        }
        if(lineupCandidate){
          must(gitBlobSha('tools/fixtures/dst-kicker17-ci-control-seal.json')==='c8f990710c6cbfdccbf159b4de8240c7d95d2446','dst kicker control drift');
          const next=JSON.parse(text('tools/fixtures/lineup246-ci-control-seal.json'));
          must(next.candidate===LINEUP_HEAD&&next.parent===DST_KICKER_HEAD&&next.release==='90f15a2a8ffb19edf4a500e54254063b57714114'&&next.purpose==='ci-only','lineup anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'lineup scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'lineup predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/season-lineup-total-regression.mjs')==='0c6458c9a3266937e01ba4f2b45933029f9c9e36','lineup regression drift');
          must(gitBlobSha('tools/local-lineup246/verify.mjs')==='882b1172e4eec633cbfe74c6856e1d97f003d986','lineup verifier drift');
        }
        if(rb247Candidate){
          must(gitBlobSha('tools/fixtures/lineup246-ci-control-seal.json')==='f8630d944f258b618818353f174cfc3b168189c3','rb247 control drift');
          const next=JSON.parse(text('tools/fixtures/rb247-ci-control-seal.json'));
          must(next.candidate===RB247_HEAD&&next.parent===LINEUP_HEAD&&next.release==='21df400866608671d6a76dfa0c63e5c599580f4f'&&next.purpose==='ci-only','rb247 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'rb247 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'rb247 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/season-rb-contingency-regression.mjs')==='b8c35fd51005e7e528652342c1232d92bcfcb327','rb247 regression drift');
          must(gitBlobSha('tools/local-rb247/verify.mjs')==='f01434b433e4b67a05a21c90a5c831060cb81512','rb247 verifier drift');
        }
        if(pwa248Candidate){
          must(gitBlobSha('tools/fixtures/rb247-ci-control-seal.json')==='4274ba0983cd46d18991ac6023e5796dabc0d2d8','pwa248 control drift');
          const next=JSON.parse(text('tools/fixtures/pwa248-ci-control-seal.json'));
          must(next.candidate===PWA248_HEAD&&next.parent===RB247_HEAD&&next.release==='754fef290bd0f04ac5bba49d3b846c1cd3f1c5d5'&&next.purpose==='ci-only','pwa248 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'pwa248 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'pwa248 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/season-roster-loading-regression.mjs')==='d6b099a469939c38c5b849095f7528aa88629c84','pwa248 regression drift');
          must(gitBlobSha('tools/local-pwa248/verify.mjs')==='08b45b679af50bccb0f75be59c2f166472ecb20e','pwa248 verifier drift');
        }
        if(bye250Candidate){
          must(gitBlobSha('tools/fixtures/pwa248-ci-control-seal.json')==='4c66baeb90fa1c8a3f6685860482317d896013d7','bye250 control drift');
          const next=JSON.parse(text('tools/fixtures/bye250-ci-control-seal.json'));
          must(next.candidate===BYE250_HEAD&&next.parent===PWA248_HEAD&&next.release==='e55219dcc7bf3277d0da58e5762f6545f429d973'&&next.purpose==='ci-only','bye250 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'bye250 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'bye250 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/season-playoff-bye-regression.mjs')==='b2f93c2b5f8d948546bcf2ba713ba444e656a527','bye250 regression drift');
          must(gitBlobSha('tools/local-bye250/verify.mjs')==='5409dfa3933e9d3fd92b8ab046880028f3fcd8a3','bye250 verifier drift');
        }
        if(recovery251Candidate){
          must(gitBlobSha('tools/fixtures/bye250-ci-control-seal.json')==='8fb46738bc18fd2a4a95bbeef18f94d1ff947647','recovery251 control drift');
          const next=JSON.parse(text('tools/fixtures/recovery251-ci-control-seal.json'));
          must(next.candidate===RECOVERY251_HEAD&&next.parent===BYE250_HEAD&&next.release==='4f7f87743d14b707fe021213ed917f9266107dc4'&&next.purpose==='ci-only','recovery251 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'recovery251 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'recovery251 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/season-weekly-body-timeout-regression.mjs')==='b8f83a7d2a16f226746158899ca3394ebd355454','recovery251 regression drift');
          must(gitBlobSha('tools/local-recovery251/verify.mjs')==='4bd527058ef7fdfc5d679f7bcf641c7a2af2dd5d','recovery251 verifier drift');
        }
        if(newsName252Candidate){
          must(gitBlobSha('tools/fixtures/recovery251-ci-control-seal.json')==='02872225f9172a82337b4f7e299abc86900d92ef','newsName252 control drift');
          const next=JSON.parse(text('tools/fixtures/news-name252-ci-control-seal.json'));
          must(next.candidate===NEWSNAME252_HEAD&&next.parent===RECOVERY251_HEAD&&next.release==='bcbe83c76103ff4b3dfcb5da9df7c0d8c454e4b0'&&next.purpose==='ci-only','newsName252 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'newsName252 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'newsName252 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/season-news-directory-name-regression.mjs')==='6b2bb7a2d3b7891ad86a387034fad27640547ec8','newsName252 regression drift');
          must(gitBlobSha('tools/local-news-name252/verify.mjs')==='1421121685881348f8485e205ab9b1c705651ecc','newsName252 verifier drift');
        }
        if(newsWeek252Candidate){
          must(gitBlobSha('tools/fixtures/news-name252-ci-control-seal.json')==='8cf24884cc00a6c69c241755b521a378a903d3c1','newsWeek252 control drift');
          const next=JSON.parse(text('tools/fixtures/news-week252-ci-control-seal.json'));
          must(next.candidate===NEWSWEEK252_HEAD&&next.parent===NEWSNAME252_HEAD&&next.release==='1084e8f6651c55d4455cd7527beccb62791a83aa'&&next.purpose==='ci-only','newsWeek252 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'newsWeek252 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'newsWeek252 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/season-news-week-regression.mjs')==='a6f6fd2f51464d1912977397def12872c5b96889','newsWeek252 regression drift');
          must(gitBlobSha('tools/local-news-week252/verify.mjs')==='48ef8e7ac6fd7599861b7d4e71ea4b7cb58ed343','newsWeek252 verifier drift');
        }
        if(waiver253Candidate){
          must(gitBlobSha('tools/fixtures/news-week252-ci-control-seal.json')==='64980cdea8880b0647a0a6d264f58d6e4d11001f','waiver253 control drift');
          const next=JSON.parse(text('tools/fixtures/waiver253-ci-control-seal.json'));
          must(next.candidate===WAIVER253_HEAD&&next.parent===NEWSWEEK252_HEAD&&next.release==='e7a8bf4ce292e9ff85371792d675d24c6c514503'&&next.purpose==='ci-only','waiver253 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'waiver253 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'waiver253 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/season-waiver-group-regression.mjs')==='8f613b14b0c5aa8df93ecbcd89574422f9a1c762','waiver253 regression drift');
          must(gitBlobSha('tools/waiver-focus-browser.mjs')==='a5b4e7b68a91b417b577249bcb4e0f71d51c4c31','waiver253 browser drift');
        }
        if(resume254Candidate){
          must(gitBlobSha('tools/fixtures/waiver253-ci-control-seal.json')==='5e55b4d46c067644d8e5fb3420902ad61b48bdd3','resume254 control drift');
          const next=JSON.parse(text('tools/fixtures/resume254-ci-control-seal.json'));
          must(next.candidate===RESUME254_HEAD&&next.parent===WAIVER253_HEAD&&next.release==='808ea645ac1e0c32383943241d95600a27ec2eb1'&&next.purpose==='ci-only','resume254 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'resume254 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'resume254 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/local-resume254/verify.mjs')==='6830371769d5f1da8aa4e3086c3f844a9511f2c0','resume254 verifier drift');
          must(gitBlobSha('tools/shell-resume-browser.mjs')==='f2ba1966c1dcc3b35bd6bad3771d3f1b66964ce7','resume254 browser drift');
        }
        if(bye255Candidate){
          must(gitBlobSha('tools/fixtures/resume254-ci-control-seal.json')==='268215c2a1cbfedd9748ad61e7800ade608e284e','bye255 control drift');
          const next=JSON.parse(text('tools/fixtures/bye255-ci-control-seal.json'));
          must(next.candidate===BYE255_HEAD&&next.parent===RESUME254_HEAD&&next.release==='d2260d92b80dfd6f4c06f07e686db327958a1d61'&&next.purpose==='ci-only','bye255 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'bye255 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'bye255 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/local-bye255/verify.mjs')==='84a177bfda1a6d819458aacd48b5e5370a4b54a4','bye255 verifier drift');
          must(gitBlobSha('tools/bye-lineup-browser.mjs')==='673aba74abf3fca4ca97553dcc944449be750745','bye255 browser drift');
        }
        if(windscope256Candidate){
          must(gitBlobSha('tools/fixtures/bye255-ci-control-seal.json')==='1ee72eb9444c4f160097e8e28ad589282cdc3568','windscope256 control drift');
          const next=JSON.parse(text('tools/fixtures/windscope256-ci-control-seal.json'));
          must(next.candidate===WINDSCOPE256_HEAD&&next.parent===BYE255_HEAD&&next.release==='3454090c11fdb6838997ed1c35b2a3852959c05e'&&next.purpose==='ci-only','windscope256 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'windscope256 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'windscope256 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/local-windscope256/verify.mjs')==='815a4907405b6b27bc5755c1134ea2b9acd8240c','windscope256 verifier drift');
          must(gitBlobSha('tools/season-kicker-wind-regression.mjs')==='c868f06d914d55821ad74d326b6787cd4af18272','windscope256 regression drift');
        }
        if(source257Candidate){
          must(gitBlobSha('tools/fixtures/windscope256-ci-control-seal.json')==='5aaf9a7fc591c1b712901fd3e9fb583220f1e68e','source257 control drift');
          const next=JSON.parse(text('tools/fixtures/source257-ci-control-seal.json'));
          must(next.candidate===SOURCE257_HEAD&&next.parent===WINDSCOPE256_HEAD&&next.release==='eba474c579c9f0f50d2e7866e83c76e2ad8c8b26'&&next.purpose==='ci-only','source257 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'source257 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'source257 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/local-projection-source257/verify.mjs')==='4821894594e58f8754f95f59cb2059faee6b2cee','source257 verifier drift');
          must(gitBlobSha('tools/season-projection-label-regression.mjs')==='77003779cbf05812e0bb651c9e01768f41418920','source257 regression drift');
        }
        if(plan258Candidate){
          must(gitBlobSha('tools/fixtures/source257-ci-control-seal.json')==='0e44468df729e69e4c07171dbb63a46d810d245c','plan258 control drift');
          const next=JSON.parse(text('tools/fixtures/plan258-ci-control-seal.json'));
          must(next.candidate===PLAN258_HEAD&&next.parent===SOURCE257_HEAD&&next.release==='f3f7f26b1d0d7ef3985648e11d125232ee1feaa5'&&next.purpose==='ci-only','plan258 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'plan258 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'plan258 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/local-bracket258/verify.mjs')==='c982055813033dbe0cb8b8dc804dbab0b60ae78e','plan258 drift: tools/local-bracket258/verify.mjs');
          must(gitBlobSha('tools/local-compare-week258/verify.mjs')==='e84c8e1dff074b84005661b9550a634dba6ea1f5','plan258 drift: tools/local-compare-week258/verify.mjs');
          must(gitBlobSha('tools/local-planning258/verify.mjs')==='a8a7ad681340ec56121aeaf1cadbf1cc4cae32f3','plan258 drift: tools/local-planning258/verify.mjs');
          must(gitBlobSha('tools/season-bracket258-regression.mjs')==='e231d6fac77e88b359b12c3d205019e52c506740','plan258 drift: tools/season-bracket258-regression.mjs');
          must(gitBlobSha('tools/season-compare-week258-regression.mjs')==='17d5cc73bfded88f6a01996e64bc96388fd0f7c2','plan258 drift: tools/season-compare-week258-regression.mjs');
          must(gitBlobSha('tools/season-planning258-regression.mjs')==='4db402a81fa2bf5ecabf288dd23be48f65ecc2d6','plan258 drift: tools/season-planning258-regression.mjs');
        }
        if(panel259Candidate){
          must(gitBlobSha('tools/fixtures/plan258-ci-control-seal.json')==='9e5c4af9ea5988506484891f90c9163e92e2efc7','panel259 control drift');
          const next=JSON.parse(text('tools/fixtures/panel259-ci-control-seal.json'));
          must(next.candidate===PANEL259_HEAD&&next.parent===PLAN258_HEAD&&next.release==='9c08b349377f3fb9cb00497962f9af092dcb1906'&&next.purpose==='ci-only','panel259 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'panel259 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'panel259 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/local-panel259/verify.mjs')==='7354fa409c57c27d972d7e33f90f9a2735a1638d','panel259 verifier drift');
          must(gitBlobSha('tools/season-panel259-regression.mjs')==='ab213f6926283521adedd5a0a9b2d111fcaa986d','panel259 regression drift');
        }
        if(rank260Candidate){
          must(gitBlobSha('tools/fixtures/panel259-ci-control-seal.json')==='5dd598d3550b079a57889560b0a7c197a9dbcf5a','rank260 control drift');
          const next=JSON.parse(text('tools/fixtures/rank260-ci-control-seal.json'));
          must(next.candidate===RANK260_HEAD&&next.parent===PANEL259_HEAD&&next.release==='edb19cdf56bc02a8e68895dbc05db786b0ca8588'&&next.purpose==='ci-only','rank260 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'rank260 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'rank260 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/local-rank260/verify.mjs')==='ba4e9bfa80a6d155585a857b1ef2f2ced7b9a66a','rank260 verifier drift');
          must(gitBlobSha('tools/season-rank260-regression.mjs')==='51339cf699063590f1383a24ac1298ef3cd18ab9','rank260 regression drift');
        }
        if(drop261Candidate){
          must(gitBlobSha('tools/fixtures/rank260-ci-control-seal.json')==='bc7528e7c77eec68c7d2419a63b8232f54f261d7','drop261 control drift');
          const next=JSON.parse(text('tools/fixtures/drop261-ci-control-seal.json'));
          must(next.candidate===DROP261_HEAD&&next.parent===RANK260_HEAD&&next.release==='76131b05df6de9bfbad32e9095afa9470385bf5c'&&next.purpose==='ci-only','drop261 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'drop261 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'drop261 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/local-drop261/verify.mjs')==='1d781a9887e8fe0b8824ffdfc4c15a82786ba54a','drop261 verifier drift');
          must(gitBlobSha('tools/season-drop261-regression.mjs')==='83d6d95e37637d078bedcf5ac6d5c234306e4825','drop261 regression drift');
        }
        if(schedule262Candidate){
          must(gitBlobSha('tools/fixtures/drop261-ci-control-seal.json')==='74b842047558f8240db274095ff3a871532f2a87','schedule262 control drift');
          const next=JSON.parse(text('tools/fixtures/schedule262-ci-control-seal.json'));
          must(next.candidate===SCHEDULE262_HEAD&&next.parent===DROP261_HEAD&&next.release==='913c2b42824991e9b2c56158fb6576c99434bc8c'&&next.purpose==='ci-only','schedule262 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'schedule262 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'schedule262 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/local-schedule262/verify.mjs')==='844720fb11e79c920307c7911ed91a21cde1d9ce','schedule262 verifier drift');
          must(gitBlobSha('tools/season-schedule261-regression.mjs')==='ebc68da73167b4b7f5f46a96600c6155e288175e','schedule262 regression drift');
        }
        if(context263Candidate){
          must(gitBlobSha('tools/fixtures/schedule262-ci-control-seal.json')==='218c4eee51424ca15fc79cb4d4180df71b785791','context263 control drift');
          const next=JSON.parse(text('tools/fixtures/context263-ci-control-seal.json'));
          must(next.candidate===CONTEXT263_HEAD&&next.parent===SCHEDULE262_HEAD&&next.release==='c94c2e407b7c22e8fe442f0c45629be5ab2dfa0c'&&next.purpose==='ci-only','context263 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs","tools/season-browser-review.mjs"];
          must(next.files['tools/season-browser-review.mjs'].previous==='bfbf1e28fe8c83c72b22eb146ab72bd9398d29d3'&&next.files['tools/season-browser-review.mjs'].current==='83330092b1c9b40235d3362d95e1893b5534ff53','context263 browser test binding mismatch');
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'context263 scope mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'context263 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/local-context263/verify.mjs')==='26db056e82e32df73e448159dadd7c0dc12a9265','context263 verifier drift');
          must(gitBlobSha('tools/fixtures/context263-ci-control-seal.json')==='6b121fa846d706ef8e2744f05d8494356d070067','context263 control drift');
          const isolated=JSON.parse(text('tools/fixtures/context263-isolated-browser-control-seal.json'));
          const guard='tools/pitti_guardrail_check.mjs',mobile='tools/season-context263-mobile.mjs';
          must(isolated.candidate===CONTEXT263_HEAD&&isolated.parent==='d2e446a7bde2dbb767d62e37e9835e93e7c23008'&&isolated.purpose==='ci-only','context263 isolated test anchor mismatch');
          must(JSON.stringify(Object.keys(isolated.files).sort())===JSON.stringify([guard,mobile]),'context263 isolated test scope mismatch');
          must(isolated.files[mobile].previous==='44353c17fc528e6b1b977a57998deedd26969406'&&isolated.files[mobile].current==='7fb150e107e8687974aec4bcd40306612a111aeb'&&gitBlobSha(mobile)===isolated.files[mobile].current,'context263 regression drift');
          must(overlay[guard].current===isolated.files[guard].previous,'context263 isolated guard predecessor mismatch');
          overlay[guard]={...overlay[guard],current:isolated.files[guard].current};
        }
        if(dst264Candidate){
          must(gitBlobSha('tools/fixtures/context263-isolated-browser-control-seal.json')==='805a4971c6f1d20423a89474adc5c2503076bcf8','dst264 predecessor drift');
          const next=JSON.parse(text('tools/fixtures/dst264-ci-control-seal.json'));
          must(next.candidate===DST264_HEAD&&next.parent===CONTEXT263_HEAD&&next.release==='5e781c6b185213e369daadf73db38c5b5dacaaff'&&next.purpose==='ci-only','dst264 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs","tools/season-browser-review.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'dst264 scope mismatch');
          must(next.files['tools/season-browser-review.mjs'].previous==='83330092b1c9b40235d3362d95e1893b5534ff53'&&next.files['tools/season-browser-review.mjs'].current==='586e6f0f238f276c7e95ac4f36e30dcd94f6d190','dst264 browser binding mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'dst264 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/local-dst264/verify.mjs')==='a41c0f78f52bee504220dc374b4f3f89a5af6d1b','dst264 verifier drift');
          must(gitBlobSha('tools/season-dst264-regression.mjs')==='5b31881dd9be2d523c804dbc739c7a4f9d9c00d1','dst264 regression drift');
          must(gitBlobSha('tools/season-dst264-mobile.mjs')==='68dbe7a7847d88b6ef195276342ce4e92842417e','dst264 mobile drift');
        }
        if(four264Candidate){
          must(gitBlobSha('tools/fixtures/dst264-ci-control-seal.json')==='81062ee5b681e12fe6df53f1d6bd1d87a5014d39','four264 predecessor drift');
          const next=JSON.parse(text('tools/fixtures/four264-ci-control-seal.json'));
          must(next.candidate===FOUR264_HEAD&&next.parent===DST264_HEAD&&next.release==='5e781c6b185213e369daadf73db38c5b5dacaaff'&&next.purpose==='ci-only','four264 anchor mismatch');
          const controls=["tools/companion-preview-runtime-receipt-regression.mjs","tools/companion-preview-runtime-receipt.mjs","tools/pitti_guardrail_check.mjs","tools/season-browser-review.mjs"];
          must(JSON.stringify(Object.keys(next.files).sort())===JSON.stringify(controls.slice().sort()),'four264 scope mismatch');
          must(next.files['tools/season-browser-review.mjs'].previous==='586e6f0f238f276c7e95ac4f36e30dcd94f6d190'&&next.files['tools/season-browser-review.mjs'].current==='c25adf47de02d96072f8f54be6cc1f5a4cbeddaf','four264 browser mismatch');
          for(const file of controls){
            must(overlay[file].current===next.files[file].previous,'four264 predecessor mismatch: '+file);
            overlay[file]={...overlay[file],current:next.files[file].current};
          }
          must(gitBlobSha('tools/local-kcompact264/verify.mjs')==='117462a7ced013532288c11f7a16016880a15814','four264 drift: tools/local-kcompact264/verify.mjs');
          must(gitBlobSha('tools/season-kcompact264-mobile.mjs')==='9490c26eae25812069c5bf6474d1e0094e708117','four264 drift: tools/season-kcompact264-mobile.mjs');
          must(gitBlobSha('tools/season-autosub264-regression.mjs')==='f858bf1a17c02116d0da36599b89acefe73408bc','four264 drift: tools/season-autosub264-regression.mjs');
          must(gitBlobSha('tools/fixtures/four264-ci-control-seal.json')==='1e89e05279d41ec15607148ec9b96a4e2cb1871a','four264 control drift');
          const transport=JSON.parse(text('tools/fixtures/four264-isolated-browser-control-seal.json'));
          const guard='tools/pitti_guardrail_check.mjs',mobile='tools/availability264-mobile.mjs';
          must(transport.candidate===FOUR264_HEAD&&transport.parent==='e9ba4fbd4f3ae34dfad2134e21a3f2ce977bf6e2'&&transport.purpose==='ci-only','four264 isolated test anchor mismatch');
          must(JSON.stringify(Object.keys(transport.files).sort())===JSON.stringify([mobile,guard]),'four264 isolated test scope mismatch');
          must(transport.files[mobile].previous==='c4a0ee27d2b6aafe788f3cfb00cfa9368ab4fae9'&&transport.files[mobile].current==='1b1c00f2560f88b915483c9aab80288627bce04f'&&gitBlobSha(mobile)===transport.files[mobile].current,'four264 drift: '+mobile);
          must(overlay[guard].current===transport.files[guard].previous,'four264 isolated guard predecessor mismatch');
          overlay[guard]={...overlay[guard],current:transport.files[guard].current};
          if(roster265Candidate){
            must(gitBlobSha('tools/fixtures/four264-isolated-browser-control-seal.json')==='6a1810c42062cd4992b01269686bbdff85079540','roster265 predecessor drift');
            must(gitBlobSha('tools/roster265-mobile.mjs')==='ab4a3254542c7e7b356bd8fa5a7070a564d30bb3','roster265 mobile drift');
            const roster=JSON.parse(text('tools/fixtures/roster265-ci-control-seal.json'));
            must(roster.candidate===ROSTER265_HEAD&&roster.parent===FOUR264_HEAD&&roster.release==='8228ff971f3eae3a159238068a97858cfb95ba12'&&roster.purpose==='ci-only','roster265 anchor mismatch');
            must(JSON.stringify(Object.keys(roster.files).sort())===JSON.stringify(controls.slice().sort()),'roster265 scope mismatch');
            must(roster.files['tools/season-browser-review.mjs'].current==='59aaf56da326c890c7725eaaf14e89d0ffa96733','roster265 browser mismatch');
            for(const file of controls){
              must(overlay[file].current===roster.files[file].previous,'roster265 predecessor mismatch: '+file);
              overlay[file]={...overlay[file],current:roster.files[file].current};
            }
            if(public266Candidate){
              const regression='tools/season-rc4222-data-completeness-regression.mjs';
              must(seal.integrity[regression]==='96f2e42740b2678852e59bd605820725b101d615'&&!Object.hasOwn(overlay,regression),'public266 RC4222 predecessor mismatch');
              must(gitBlobSha('tools/fixtures/rc4222/fp-public-rb.json')==='063bc1ca1ea5da49f99e2e76a40161ea43133429','public266 RC4222 original fixture drift');
              overlay[regression]={previous:seal.integrity[regression],current:'bab4f13fe086031141a7b3bacf855ba6a8e5edaa'};
              must(gitBlobSha('tools/fixtures/roster265-ci-control-seal.json')==='e7c7e4c0a4d793f3cfeb66a91cdcdd2261f1e0c9','public266 predecessor drift');
              must(gitBlobSha('tools/season-public-rank-week-regression.mjs')==='edcae4909c238e34b9bf5368d3d85077b246c3a4','public266 regression drift');
              must(gitBlobSha('tools/strict-suite.mjs')==='15cfef7041a5a37b95ed6c532403cf69ab790d4f','public266 strict runner drift');
              const route=JSON.parse(text('tools/fixtures/public266-ci-control-seal.json'));
              const scope=controls.filter(file=>file!=='tools/season-browser-review.mjs').sort();
              must(route.candidate===PUBLIC266_HEAD&&route.parent===ROSTER265_HEAD&&route.release===PUBLIC266_BASE&&route.purpose==='ci-only','public266 anchor mismatch');
              must(JSON.stringify(Object.keys(route.files).sort())===JSON.stringify(scope),'public266 scope mismatch');
              for(const file of scope){
                must(overlay[file].current===route.files[file].previous,'public266 predecessor mismatch: '+file);
                overlay[file]={...overlay[file],current:route.files[file].current};
              }
              must(gitBlobSha('tools/fixtures/public266-ci-control-seal.json')==='d71ad248daaeac9d1671e1e6acba67abbacf7b29','public266 original CI seal drift');
              const identity=JSON.parse(text('tools/fixtures/public266-identity-seal.json'));
              must(identity.base===released.identityCorrection.base&&identity.runtime===released.identityCorrection.current,'identity anchor mismatch');
              for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                const pin=identity.controls[file];
                must(overlay[file].current===pin.previous,'identity predecessor drift: '+file);
                overlay[file]={...overlay[file],current:pin.current};
              }
              if(released.specialPreview){
                must(gitBlobSha('tools/fixtures/public266-identity-seal.json')==='22ddf5e57a24467c1f94621770f33fd3d94f4cd6','identity seal drift');
                const special=JSON.parse(text('tools/fixtures/special-preview-ci-seal.json'));
                must(special.parent===released.specialPreview.parent&&JSON.stringify(special.delta)===JSON.stringify(released.specialPreview.delta),'special preview anchor mismatch');
                must(gitBlobSha('tools/season-special-preview-regression.mjs')==='d04c0209eca847964449a2206668f61fff8b222b','special preview test drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=special.controls[file];
                  must(overlay[file].current===pin.previous,'special preview predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.usageDisplay){
                must(gitBlobSha('tools/fixtures/special-preview-ci-seal.json')==='e36739a1fcac40d1ac04e268695982978a0918c4','special preview seal drift');
                const usage=JSON.parse(text('tools/fixtures/usage-display-ci-seal.json'));
                must(usage.parent===released.usageDisplay.parent&&usage.app===released.usageDisplay.app,'usage display anchor mismatch');
                if(!released.usageScoreboard)must(gitBlobSha('tools/usage-display-mobile.mjs')==='985c1d3b6a4f54c42ba2e3f3d7b1d28b8582bff3','usage replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=usage.controls[file];
                  must(overlay[file].current===pin.previous,'usage predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.usageScoreboard){
                must(gitBlobSha('tools/fixtures/usage-display-ci-seal.json')==='3664eb815993744ad1ca4cb6429913da4733fb28','usage display seal drift');
                const board=JSON.parse(text('tools/fixtures/usage-scoreboard-ci-seal.json'));
                must(board.parent===released.usageScoreboard.parent&&JSON.stringify(board.delta)===JSON.stringify(released.usageScoreboard.delta),'scoreboard anchor mismatch');
                if(!released.cdnScoreboard)must(gitBlobSha('tools/usage-display-mobile.mjs')==='78b5338e928aa90e36ed7246ef437f5056b54764','scoreboard replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=board.controls[file];
                  must(overlay[file].current===pin.previous,'scoreboard predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.cdnScoreboard){
                must(gitBlobSha('tools/fixtures/usage-scoreboard-ci-seal.json')==='2af2bc8ce06f4854c91ccd7d36e852cfe33c2c80','scoreboard seal drift');
                const cdn=JSON.parse(text('tools/fixtures/usage-cdn-ci-seal.json'));
                must(cdn.parent===released.cdnScoreboard.parent&&cdn.worker===released.cdnScoreboard.worker,'CDN worker mismatch');
                if(!released.usageTransport)must(gitBlobSha('tools/usage-display-mobile.mjs')==='67fd0ac61b430eab8c2397dd0c75f6963f4cca8b','CDN replay drift');
                must(gitBlobSha('tools/season-rank-diagnostics-regression.mjs')==='edbaaff5c238ca5407bc7a968fc43510f6bcf8ca','diagnostic test drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=cdn.controls[file];
                  must(overlay[file].current===pin.previous,'CDN predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.usageTransport){
                must(gitBlobSha('tools/fixtures/usage-cdn-ci-seal.json')==='229584f1a4598a77027c65791b66670a7a017a18','CDN seal drift');
                const transport=JSON.parse(text('tools/fixtures/usage-transport-ci-seal.json'));
                must(transport.parent===released.usageTransport.parent&&transport.worker===released.usageTransport.worker,'usage transport mismatch');
                if(!released.qbForm)must(gitBlobSha('tools/usage-display-mobile.mjs')==='dd546a0e2829e878512d5fdcccb760fd9862026c','usage transport replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=transport.controls[file];
                  must(overlay[file].current===pin.previous,'transport predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.publicPosition){
                must(gitBlobSha('tools/fixtures/usage-transport-ci-seal.json')==='e65d05b1d60e058d330da23d10e2f54a84464692','usage transport seal drift');
                const position=JSON.parse(text('tools/fixtures/position-std-ci-seal.json'));
                must(position.parent===released.publicPosition.parent&&JSON.stringify(position.delta)===JSON.stringify(released.publicPosition.delta),'public position anchor mismatch');
                must(gitBlobSha('tools/position-std-mobile.mjs')==='b2db5186aca7f80537e2bab6c0482c58e1613d77','public position replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=position.controls[file];
                  must(overlay[file].current===pin.previous,'public position predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.qbForm){
                must(gitBlobSha('tools/fixtures/position-std-ci-seal.json')==='e4b3fadbad00abcf8b64afb8b562504595565ea1','position seal drift');
                const form=JSON.parse(text('tools/fixtures/qb-form-ci-seal.json'));
                must(form.parent===released.qbForm.parent&&JSON.stringify(form.delta)===JSON.stringify(released.qbForm.delta),'QB form anchor mismatch');
                if(!released.outsideCompare)must(gitBlobSha('tools/usage-display-mobile.mjs')==='94c956d38e814b70200842c87e63cc9609a78cab','QB replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=form.controls[file];
                  must(overlay[file].current===pin.previous,'QB form predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.outsideCompare){
                must(gitBlobSha('tools/fixtures/qb-form-ci-seal.json')==='1956a36da7572a3fd2f98fac904291427acada49','QB form seal drift');
                const outside=JSON.parse(text('tools/fixtures/outside-compare-ci-seal.json'));
                must(outside.parent===released.outsideCompare.parent&&JSON.stringify(outside.delta)===JSON.stringify(released.outsideCompare.delta),'outside compare anchor mismatch');
                if(!released.skillForm)must(gitBlobSha('tools/usage-display-mobile.mjs')==='1ba622a8c2a9c001a6ca7150549b6583084cd88d','outside compare replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=outside.controls[file];
                  must(overlay[file].current===pin.previous,'outside compare predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.skillForm){
                must(gitBlobSha('tools/fixtures/outside-compare-ci-seal.json')==='feda8f62e0a481e28f50cacdb60f62523da0fc95','outside compare seal drift');
                const form=JSON.parse(text('tools/fixtures/skill-form-ci-seal.json'));
                must(form.parent===released.skillForm.parent&&JSON.stringify(form.delta)===JSON.stringify(released.skillForm.delta),'skill form anchor mismatch');
                if(!released.dstForm)must(gitBlobSha('tools/usage-display-mobile.mjs')==='e8ac5f84ae2218a8bccb16551fca94ff35e91175','skill form replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=form.controls[file];
                  must(overlay[file].current===pin.previous,'skill form predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.dstForm){
                must(gitBlobSha('tools/fixtures/skill-form-ci-seal.json')==='09a6397dd12f85c6640a805dd8247a18b6115f47','skill form seal drift');
                const form=JSON.parse(text('tools/fixtures/dst-form-ci-seal.json'));
                must(form.parent===released.dstForm.parent&&JSON.stringify(form.delta)===JSON.stringify(released.dstForm.delta),'DST form anchor mismatch');
                if(!released.flexCompare)must(gitBlobSha('tools/usage-display-mobile.mjs')==='8c93d249a5a451a79e3c9f5f1475f9b2c1eeb2fb','DST form replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=form.controls[file];
                  must(overlay[file].current===pin.previous,'DST form predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.flexCompare){
                must(gitBlobSha('tools/fixtures/dst-form-ci-seal.json')==='d96090d5e6c4a8be51479a669fb2ccc5a10d3f24','DST form seal drift');
                const flex=JSON.parse(text('tools/fixtures/flex-compare-ci-seal.json'));
                must(flex.parent===released.flexCompare.parent&&JSON.stringify(flex.delta)===JSON.stringify(released.flexCompare.delta),'FLEX compare anchor mismatch');
                if(!released.currentFlex)must(gitBlobSha('tools/usage-display-mobile.mjs')==='21fd8365915b354dafccbf07d77ee3302c8786ec','FLEX compare replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=flex.controls[file];
                  must(overlay[file].current===pin.previous,'FLEX compare predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.currentFlex){
                must(gitBlobSha('tools/fixtures/flex-compare-ci-seal.json')==='391dc20c87a9ea957b3dabbd94add8dae19c24c5','FLEX compare seal drift');
                const flex=JSON.parse(text('tools/fixtures/current-flex-ci-seal.json'));
                must(flex.parent===released.currentFlex.parent&&JSON.stringify(flex.delta)===JSON.stringify(released.currentFlex.delta),'current FLEX anchor mismatch');
                if(!released.positionPreview)must(gitBlobSha('tools/usage-display-mobile.mjs')==='e4d3690e50b1d0fffd0ed087e98953f307717965','current FLEX replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=flex.controls[file];
                  must(overlay[file].current===pin.previous,'current FLEX predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.positionPreview){
                must(gitBlobSha('tools/fixtures/current-flex-ci-seal.json')==='b24604f71168706b516b62f6ccde1fdaea67af65','current FLEX seal drift');
                const preview=JSON.parse(text('tools/fixtures/current-position-ci-seal.json'));
                must(preview.parent===released.positionPreview.parent&&JSON.stringify(preview.delta)===JSON.stringify(released.positionPreview.delta),'position preview anchor mismatch');
                if(!released.ownedDefense)must(gitBlobSha('tools/usage-display-mobile.mjs')==='1f80547c7e5d460a52985cfadcc668c6cd4391d7','position preview replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=preview.controls[file];
                  must(overlay[file].current===pin.previous,'position preview predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.ownedDefense){
                must(gitBlobSha('tools/fixtures/current-position-ci-seal.json')==='2051ffecde561ab25d2068150f832b4a704f1fb0','position preview seal drift');
                const defense=JSON.parse(text('tools/fixtures/owned-defense-ci-seal.json'));
                must(defense.parent===released.ownedDefense.parent&&JSON.stringify(defense.delta)===JSON.stringify(released.ownedDefense.delta),'defense preview anchor mismatch');
                if(!released.kickerDirect)must(gitBlobSha('tools/usage-display-mobile.mjs')==='e5ffb257b90224c623018954e41e7c4522035191','defense preview replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=defense.controls[file];
                  must(overlay[file].current===pin.previous,'defense preview predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.kickerDirect){
                must(gitBlobSha('tools/fixtures/owned-defense-ci-seal.json')==='8e2380c39642e7448fec6d5e644ef3085e627003','defense preview seal drift');
                const kicker=JSON.parse(text('tools/fixtures/kicker-direct-ci-seal.json'));
                must(kicker.parent===released.kickerDirect.parent&&JSON.stringify(kicker.delta)===JSON.stringify(released.kickerDirect.delta),'kicker comparison anchor mismatch');
                if(!released.hardRock)must(gitBlobSha('tools/usage-display-mobile.mjs')==='fda1ca175137b060178233f0ced08ad93c8623fd','kicker comparison replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=kicker.controls[file];
                  must(overlay[file].current===pin.previous,'kicker comparison predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.hardRock){
                must(gitBlobSha('tools/fixtures/kicker-direct-ci-seal.json')==='e01e7b6ade58f5057a6f3276ee906a3f47b06b43','kicker comparison seal drift');
                const weather=JSON.parse(text('tools/fixtures/hard-rock-ci-seal.json'));
                must(weather.parent===released.hardRock.parent&&JSON.stringify(weather.delta)===JSON.stringify(released.hardRock.delta),'weather anchor mismatch');
                must(gitBlobSha('tools/usage-display-mobile.mjs')==='5a985f1c5775f1b6ca48c99d83efd4e56fa9dc8f','weather replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=weather.controls[file];
                  must(overlay[file].current===pin.previous,'weather predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.news5){
                must(gitBlobSha('tools/fixtures/hard-rock-ci-seal.json')==='12a7763fe90369a491bfd6f010c4ad76e2104fba','weather seal drift');
                const news=JSON.parse(text('tools/fixtures/news5-ci-seal.json'));
                must(news.parent===released.news5.parent&&JSON.stringify(news.delta)===JSON.stringify(released.news5.delta),'news anchor mismatch');
                must(gitBlobSha('tools/news5-mobile.mjs')==='a4920a657b7bb15d449fd067a4f9fb4901d879a0','news replay drift');
                must(gitBlobSha('tools/season-interaction-e2e-gate.mjs')==='bb53be2d2a243dd80aaef1ffdae51f4b4f8c855c','poll gate drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs','tools/season-interaction-e2e-gate.mjs']){
                  const pin=news.controls[file];
                  must(overlay[file].current===pin.previous,'news predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.profileRanks){
                must(gitBlobSha('tools/fixtures/news5-ci-seal.json')==='67a68a5b7ba295d6d7082dfe1ee8935b49c91bb0','news seal drift');
                const profile=JSON.parse(text('tools/fixtures/profile-ranks-ci-seal.json'));
                must(profile.parent===released.profileRanks.parent&&JSON.stringify(profile.delta)===JSON.stringify(released.profileRanks.delta),'profile anchor mismatch');
                must((released.kdstRanks?.previousReplay??gitBlobSha('tools/profile-ranks-mobile.mjs'))==='0b4e4f55eefc32e762e43469d43d5eb0779aa67e','profile replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=profile.controls[file];
                  must(overlay[file].current===pin.previous,'profile predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.kdstRanks){
                must(gitBlobSha('tools/fixtures/profile-ranks-ci-seal.json')==='6f96d89fd9645887a571e7de0a65b76d233575d7','profile seal drift');
                const kdst=JSON.parse(text('tools/fixtures/kdst-ranks-ci-seal.json'));
                must(kdst.parent===released.kdstRanks.parent&&JSON.stringify(kdst.delta)===JSON.stringify(released.kdstRanks.delta),'kdst anchor mismatch');
                must((released.flexRanks?.previousReplay??gitBlobSha('tools/profile-ranks-mobile.mjs'))==='c262b9c0a8d8d14120972cadd2866a70ff8d3d6d','kdst replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=kdst.controls[file];
                  must(overlay[file].current===pin.previous,'kdst predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.flexRanks){
                must(gitBlobSha('tools/fixtures/kdst-ranks-ci-seal.json')==='c9c8ed082b1c089a293688d760d1e10590232819','kdst seal drift');
                const flex=JSON.parse(text('tools/fixtures/flex-ranks-ci-seal.json'));
                must(flex.parent===released.flexRanks.parent&&JSON.stringify(flex.delta)===JSON.stringify(released.flexRanks.delta),'flex ranks anchor mismatch');
                must(gitBlobSha('tools/profile-ranks-mobile.mjs')==='4dc4b2b3cf18b69511d93e1ff1e9b07742113056','flex ranks replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=flex.controls[file];
                  must(overlay[file].current===pin.previous,'flex ranks predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.rosterKickoff){
                must(gitBlobSha('tools/fixtures/flex-ranks-ci-seal.json')==='99087e2794361433d16877c840bae03f8c029cdb','flex ranks seal drift');
                const kickoff=JSON.parse(text('tools/fixtures/roster-kickoff-ci-seal.json'));
                must(kickoff.parent===released.rosterKickoff.parent&&JSON.stringify(kickoff.delta)===JSON.stringify(released.rosterKickoff.delta),'roster kickoff anchor mismatch');
                must((released.kickoffSync?.previousReplay??gitBlobSha('tools/roster-kickoff-mobile.mjs'))==='6ee3aac2b8e2d8f133ccef285abc86c33b0221f7','kickoff replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=kickoff.controls[file];
                  must(overlay[file].current===pin.previous,'kickoff predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.kickoffSync){
                must(gitBlobSha('tools/fixtures/roster-kickoff-ci-seal.json')==='510031f6d42a7d3c95a72800bca9c56d2b2bebef','roster kickoff seal drift');
                const sync=JSON.parse(text('tools/fixtures/kickoff-sync-ci-seal.json'));
                must(sync.parent===released.kickoffSync.parent&&JSON.stringify(sync.delta)===JSON.stringify(released.kickoffSync.delta),'kickoff sync anchor mismatch');
                must(gitBlobSha('tools/roster-kickoff-mobile.mjs')==='c429fced2bf3c5e720ec18c0683584c3f6c955ef','kickoff sync replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=sync.controls[file];
                  must(overlay[file].current===pin.previous,'kickoff sync predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.wrHistory){
                must(gitBlobSha('tools/fixtures/kickoff-sync-ci-seal.json')==='de1fb4cbf477c740aea063b949e305ba4c8eb7c0','kickoff sync seal drift');
                const wr=JSON.parse(text('tools/fixtures/wr-opponents-ci-seal.json'));
                must(wr.parent===released.wrHistory.parent&&JSON.stringify(wr.delta)===JSON.stringify(released.wrHistory.delta),'WR history anchor mismatch');
                must(gitBlobSha('tools/wr-opponents-mobile.mjs')==='5ce967ff39cd085db4107127219ef169db74e6b4','WR history replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=wr.controls[file];
                  must(overlay[file].current===pin.previous,'WR history predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.rbHistory){
                must(gitBlobSha('tools/fixtures/wr-opponents-ci-seal.json')==='7c6a564618dac4b7619ca94df8ce57f21bb208c5','WR seal drift');
                const rb=JSON.parse(text('tools/fixtures/rb-opponents-ci-seal.json'));
                must(rb.parent===released.rbHistory.parent&&JSON.stringify(rb.delta)===JSON.stringify(released.rbHistory.delta),'RB history anchor mismatch');
                must(gitBlobSha('tools/rb-opponents-mobile.mjs')==='471ad411c409b8348b700364f0b09fd3e32ebadc','RB history replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=rb.controls[file];
                  must(overlay[file].current===pin.previous,'RB history predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.qbHistory){
                must(gitBlobSha('tools/fixtures/rb-opponents-ci-seal.json')==='070c7f7d69893a9b8bd8fe919122aabe6062cd53','RB seal drift');
                const qb=JSON.parse(text('tools/fixtures/qb-opponents-ci-seal.json'));
                must(qb.parent===released.qbHistory.parent&&JSON.stringify(qb.delta)===JSON.stringify(released.qbHistory.delta),'QB history anchor mismatch');
                must(gitBlobSha('tools/qb-opponents-mobile.mjs')==='5e66cc59255c520ebe1492a9214650f4926c2d2b','QB history replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=qb.controls[file];
                  must(overlay[file].current===pin.previous,'QB history predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.fallbackDisplay){
                must(gitBlobSha('tools/fixtures/qb-opponents-ci-seal.json')==='68b1d0b3c2979d86879b6a7a1c4b94342a04163b','QB seal drift');
                const fallback=JSON.parse(text('tools/fixtures/fallback-display-ci-seal.json'));
                must(fallback.parent===released.fallbackDisplay.parent&&JSON.stringify(fallback.delta)===JSON.stringify(released.fallbackDisplay.delta),'Fallback display anchor mismatch');
                must(gitBlobSha('tools/season-fallback-display-regression.mjs')==='f75a2bfdc609b3ed407329060300d4ad47b9ff36','Fallback display replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=fallback.controls[file];
                  must(overlay[file].current===pin.previous,'Fallback display predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              if(released.cardWeek){
                must(gitBlobSha('tools/fixtures/fallback-display-ci-seal.json')==='d276cac3513c804d71cf4cced5213ef576bf355c','Fallback seal drift');
                const cardWeek=JSON.parse(text('tools/fixtures/card-week-ci-seal.json'));
                must(cardWeek.parent===released.cardWeek.parent&&JSON.stringify(cardWeek.delta)===JSON.stringify(released.cardWeek.delta),'Card week anchor mismatch');
                must(gitBlobSha('tools/season-card-week-regression.mjs')==='ce7e3b7037077e2888fbca3c99fd4555d12fef6e','Card week replay drift');
                for(const file of ['tools/companion-preview-runtime-receipt.mjs','tools/pitti_guardrail_check.mjs']){
                  const pin=cardWeek.controls[file];
                  must(overlay[file].current===pin.previous,'Card week predecessor drift: '+file);
                  overlay[file]={...overlay[file],current:pin.current};
                }
              }
              // Only the synthetic inputs change. Preserve the original test pins.
              must(seal.integrity['tools/season-rc4223-persistence-lock-regression.mjs']==='52227a1e35ad3c88e50433fb11d7d4683f7a5533'&&!Object.hasOwn(overlay,'tools/season-rc4223-persistence-lock-regression.mjs'),'identity fixture predecessor drift');
              overlay['tools/season-rc4223-persistence-lock-regression.mjs']={previous:seal.integrity['tools/season-rc4223-persistence-lock-regression.mjs'],current:'89bed0d8a6b854e1969a603ea6e5d589d8126c08'};
              must(seal.integrity['tools/fixtures/rc4223/physical-shape.mjs']==='067345776a039dadbf81f8c8ff34dfa0f3fedf86'&&!Object.hasOwn(overlay,'tools/fixtures/rc4223/physical-shape.mjs'),'identity fixture predecessor drift');
              overlay['tools/fixtures/rc4223/physical-shape.mjs']={previous:seal.integrity['tools/fixtures/rc4223/physical-shape.mjs'],current:'3ed572232222bd64198b2e98902db91b536ceb6f'};
              must(gitBlobSha('tools/season-selected-weekly-acquisition-regression.mjs')==='36920520b2e93b3ad93901736909b83524e04b77','identity synthetic team fixture drift');
              must(seal.integrity['tools/season-weekly-projection-diagnostic-regression.mjs']==='7c49977d22be61bfb05fb86be93e62effa00c1a3'&&!Object.hasOwn(overlay,'tools/season-weekly-projection-diagnostic-regression.mjs'),'identity fixture predecessor drift');
              overlay['tools/season-weekly-projection-diagnostic-regression.mjs']={previous:seal.integrity['tools/season-weekly-projection-diagnostic-regression.mjs'],current:'eb30a7533ff7de1d305d9079bc6669b0e5019aa8'};
              must(gitBlobSha('tools/season-public-identity-regression.mjs')==='6bba093ad03d49789e9f35139bce3aa042adf396','identity regression drift');
            }
          }
        }
        must(gitBlobSha('tools/local-status/verify.mjs')==='be503a52074a5189b2bc172881ebab9a3559fb61','STATUS verifier drift');
      }
    }else must(gitBlobSha('tools/season-trade-status-regression.mjs')==='6336bac222b3483dda9730f9d797a748011ed0c5','Trade test drift');
  }
  const requiredControl=['tools/companion-preview-runtime-receipt.mjs','tools/companion-preview-runtime-receipt-regression.mjs','tools/companion-preview-frozen-history.mjs'];
  for(const p of requiredControl) must(Object.hasOwn(overlay,p),'preview control seal missing: '+p);
  for(const [p,entry] of Object.entries(overlay)){
    const sealed=Object.hasOwn(seal.integrity,p);
    must(sealed?entry.previous===seal.integrity[p]:entry.previous===null&&requiredControl.includes(p),'unexpected preview control path or historical seal mismatch: '+p);
    if(!(sealed||requiredControl.includes(p)))continue;
    must(fs.existsSync(p)&&gitBlobSha(p)===entry.current,'preview control seal blob mismatch: '+p);
  }
}
for(const [p,expected] of Object.entries(seal.integrity||{})){
  must(fs.existsSync(p),'seal-listed file missing: '+p);
  if(!fs.existsSync(p)) continue;
  if(released&&released.changed.includes(p)){
    must(gitBlobSha(p)===released.runtimeBlobs[p],'preview runtime seal mismatch: '+p);
    const previous=previewHistoricalFile(released,p,'.',previousRoot);
    const b=Buffer.from(previous.replace(/\r\n/g,'\n'),'utf8');
    must(crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')===expected,'historical runtime seal mismatch: '+p);
  }else if(!Object.hasOwn(overlay,p)){
    must(gitBlobSha(p)===expected,'seal blob mismatch: '+p);
  }
}
}
if(!candidatePreflight) must(current.handoff?.transaction_in_progress===false,'sealed takeover still marked transaction_in_progress');
const generationVersion=(current.handoff_generation.match(/-v(\d+)$/)||[])[1];
must(generationVersion,'CURRENT generation version missing');
if(!candidatePreflight) must(handoffMatrix.includes(`REPO v${generationVersion}`)||handoffMatrix.includes(`— v${generationVersion}`)||handoffMatrix.includes(`Generation: \`${current.handoff_generation}\``),'handoff matrix generation label drift');
must(preflight.includes('HANDOFF TRANSACTION STATE'),'preflight handoff transaction gate missing');
must(releaseWorkflow.includes('node tools/rc483-draft-critical.mjs'),'release workflow missing rc4.83 gate');
must(releaseWorkflow.includes('node tools/rc485-draft-critical.mjs'),'release workflow missing rc4.85 gate');
must(releaseWorkflow.includes('node tools/rc486-draft-critical.mjs'),'release workflow missing rc4.86 gate');
must(releaseWorkflow.includes('node tools/rc487-draft-critical.mjs'),'release workflow missing rc4.87 gate');
must(releaseWorkflow.includes('node tools/rc488-draft-critical.mjs'),'release workflow missing rc4.88 gate');
must(releaseWorkflow.includes('node tools/rc489-draft-critical.mjs'),'release workflow missing rc4.89 gate');
must(releaseWorkflow.includes('node tools/rc490-draft-critical.mjs'),'release workflow missing rc4.90 gate');
must(releaseWorkflow.includes('node tools/rc491-return-calibration.mjs'),'release workflow missing rc4.91 gate');
must(releaseWorkflow.includes('node tools/rc496-draft-critical.mjs'),'release workflow missing rc4.96 gate');
must(packageWorkflow.includes('node tools/rc483-draft-critical.mjs'),'package workflow missing rc4.83 gate');
must(packageWorkflow.includes('node tools/rc485-draft-critical.mjs'),'package workflow missing rc4.85 gate');
must(packageWorkflow.includes('node tools/rc486-draft-critical.mjs'),'package workflow missing rc4.86 gate');
must(packageWorkflow.includes('node tools/rc487-draft-critical.mjs'),'package workflow missing rc4.87 gate');
must(packageWorkflow.includes('node tools/rc488-draft-critical.mjs'),'package workflow missing rc4.88 gate');
must(packageWorkflow.includes('node tools/rc489-draft-critical.mjs'),'package workflow missing rc4.89 gate');
must(packageWorkflow.includes('node tools/rc490-draft-critical.mjs'),'package workflow missing rc4.90 gate');
must(packageWorkflow.includes('node tools/rc491-return-calibration.mjs'),'package workflow missing rc4.91 gate');
must(packageWorkflow.includes('node tools/rc496-draft-critical.mjs'),'package workflow missing rc4.96 gate');
must(packageWorkflow.includes('VERSION="$(sed -n'),'package version must derive from APP_VERSION');
must(!packageWorkflow.includes('Draft_Companion_v11.8.0-rc4.82_PREINSTALL.zip'),'stale hard-coded rc4.82 package path resurrected');
must(releaseContract.includes('Exact v2 weights:'),'release contract expert-weight lock missing');
must(preDraftFreshnessGate.includes('PRE_DRAFT_FRESHNESS_FAIL'),'pre-draft freshness fail-closed gate missing');
must(preDraftFreshnessGate.includes("--max-age-days"),'pre-draft freshness age control missing');
must(emergencyQueueContract.includes('EMERGENCY_QUEUE_CONTRACT_PASS'),'emergency queue contract missing');
must(emergencyQueueContract.includes('only one QB while QB1 open'),'emergency queue one-QB canary missing');
must(emergencyQueueContract.includes('only one TE while TE1 open'),'emergency queue one-TE canary missing');

const currentSourceRc=(String(current.source_authority||'').match(/rc4\.\d+/)||[])[0];
must(currentSourceRc,'CURRENT source authority missing RC version');
// Legacy handoff documents are historical recovery aids after a verified takeover; they must not
// block an isolated candidate merely because their prose still names an older generation.
// Current machine-readable lock/CURRENT + runtime regressions remain authoritative candidate gates.
must(lock.authority?.libraryMirrorStatus?.includes('STALE_'),'stale Library mirror status must remain explicit until persistence is proven');
must(lock.authority?.failClosedRecovery?.includes('never claim a newer Library generation persisted unless files.list proves it'),'Library persistence fail-closed rule missing');

for(const token of ['pitti-decision-evidence-v2','QB2_VIOLATION','WR6_PLUS_COACH','WR7_PLUS_COACH','TE2_COACH','USER_OVERRIDE','CHOSEN_OUTSIDE_TOP16','telemetryComplete','hardQb2Pass','OOS promotion evidence must come from the realistic mock gate','OOS promotion evidence must use user slot 9','ACUTE_STATUS_CONFOUND','acuteStatusConfoundCount','cleanDecisionCount','cleanHardQb2Pass','cleanSaturatedWrCount','cleanWr7PlusCount'])
  must(evidenceAnalyzer.includes(token),`Evidence-v2 analyzer invariant missing: ${token}`);

const digest=crypto.createHash('sha256').update(JSON.stringify(lock)).digest('hex');
if(!process.exitCode)console.log(`PITTI_GUARDRAILS_PASS lock_sha256=${digest} app=${lock.runtime.appVersion} gate=${commandContract.currentGate}`);
if(current.currentWork?.nextGate==='AUTOMATED_SEASON_E2E_BEFORE_ANY_DEVICE_UPDATE'){
  must(commandContract.auto?.devicePromotionRequiresAutomatedSeasonE2E===true,'device promotion E2E guard missing');
  must(commandContract.auto?.manualDeviceCanaryIsFinalConfirmationOnly===true,'device canary final-only guard missing');
  must(commandContract.auto?.manualTrialAndErrorForbidden===true,'manual trial-and-error prohibition missing');
  must(current.runtime?.device_update_policy==='FORBIDDEN_UNTIL_AUTOMATED_SEASON_E2E_PASS','device update policy drift');
}
