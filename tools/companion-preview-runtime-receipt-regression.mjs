import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {loadAuthority,validateAuthority} from './postmerge-authority-contract.mjs';
import {PUBLIC266_HEAD,PUBLIC266_BASE,verifyCurrentRuntime,TRADE_HEAD,verifyActivePreview,CI_HEAD,STATUS_HEAD,NEWS_HEAD,PLAYOFF_HEAD,STARTUP_HEAD,PAIR_HEAD,DST_KICKER_HEAD,LINEUP_HEAD,RB247_HEAD,PWA248_HEAD,BYE250_HEAD,RECOVERY251_HEAD,NEWSNAME252_HEAD,NEWSWEEK252_HEAD,WAIVER253_HEAD,RESUME254_HEAD,BYE255_HEAD,WINDSCOPE256_HEAD,SOURCE257_HEAD,PLAN258_HEAD,PANEL259_HEAD,RANK260_HEAD,DROP261_HEAD,SCHEDULE262_HEAD,CONTEXT263_HEAD,DST264_HEAD,FOUR264_HEAD,ROSTER265_HEAD,verifyValidationRuntime,historicalAuthorityForPreview} from './companion-preview-runtime-receipt.mjs';

const receipt=verifyValidationRuntime();
if([CI_HEAD,STATUS_HEAD,NEWS_HEAD,PLAYOFF_HEAD,STARTUP_HEAD,PAIR_HEAD,DST_KICKER_HEAD,LINEUP_HEAD,RB247_HEAD,PWA248_HEAD,BYE250_HEAD,RECOVERY251_HEAD,NEWSNAME252_HEAD,NEWSWEEK252_HEAD,WAIVER253_HEAD,RESUME254_HEAD,BYE255_HEAD,WINDSCOPE256_HEAD,SOURCE257_HEAD,PLAN258_HEAD,PANEL259_HEAD,RANK260_HEAD,DROP261_HEAD,SCHEDULE262_HEAD,CONTEXT263_HEAD,DST264_HEAD,FOUR264_HEAD,ROSTER265_HEAD,PUBLIC266_HEAD].includes(receipt.candidateHead)){
  assert.throws(()=>verifyActivePreview(),/runtime blob mismatch/);
  assert.equal(receipt.publicationAuthorized,false);
  if(receipt.candidateHead===PUBLIC266_HEAD){
    assert.equal(receipt.predecessor,ROSTER265_HEAD);
    assert.equal(receipt.release,PUBLIC266_BASE);
    assert.equal(Object.keys(receipt.runtimeBlobs).length,18);
    for(const change of [{candidateHead:ROSTER265_HEAD},{release:ROSTER265_HEAD},{predecessor:FOUR264_HEAD}])
      assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,...change}}),/immutable Git sources/);
    for(const target of ['_worker.js','weekly-evidence-v2.js']){
      assert(receipt.changed.includes(target));
      assert.throws(()=>verifyValidationRuntime({receipt,read:file=>file===target
        ?execFileSync('git',['show',PUBLIC266_BASE+':'+file]):fs.readFileSync(file)}),/runtime blob mismatch/);
    }
  }
  if(receipt.candidateHead===ROSTER265_HEAD){
    assert.equal(receipt.predecessor,FOUR264_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:FOUR264_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:DST264_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt,read:file=>file==='app.js'
      ?execFileSync('git',['show',FOUR264_HEAD+':app.js']):fs.readFileSync(file)}),/runtime blob mismatch: app.js/);
  }
  if(receipt.candidateHead===FOUR264_HEAD){
    assert.equal(receipt.predecessor,DST264_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:DST264_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:CONTEXT263_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt,read:file=>file==='app.js'
      ?execFileSync('git',['show',DST264_HEAD+':app.js']):fs.readFileSync(file)}),/runtime blob mismatch: app.js/);
  }
  if(receipt.candidateHead===DST264_HEAD){
    assert.equal(receipt.predecessor,CONTEXT263_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:CONTEXT263_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:SCHEDULE262_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt,read:file=>file==='app.js'
      ?execFileSync('git',['show',CONTEXT263_HEAD+':app.js']):fs.readFileSync(file)}),/runtime blob mismatch: app.js/);
  }
  if(receipt.candidateHead===CONTEXT263_HEAD){
    assert.equal(receipt.predecessor,SCHEDULE262_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:SCHEDULE262_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:DROP261_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt,read:file=>file==='app.js'
      ?execFileSync('git',['show',SCHEDULE262_HEAD+':app.js']):fs.readFileSync(file)}),/runtime blob mismatch: app.js/);
  }
  if(receipt.candidateHead===SCHEDULE262_HEAD){
    assert.equal(receipt.predecessor,DROP261_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:DROP261_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:RANK260_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt,read:file=>file==='app.js'
      ?execFileSync('git',['show',DROP261_HEAD+':app.js']):fs.readFileSync(file)}),/runtime blob mismatch: app.js/);
  }
  if(receipt.candidateHead===DROP261_HEAD){
    assert.equal(receipt.predecessor,RANK260_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:RANK260_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:PANEL259_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt,read:file=>file==='app.js'
      ?execFileSync('git',['show',RANK260_HEAD+':app.js']):fs.readFileSync(file)}),/runtime blob mismatch: app.js/);
  }
  if(receipt.candidateHead===RANK260_HEAD){
    assert.equal(receipt.predecessor,PANEL259_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:PANEL259_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:PLAN258_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt,read:file=>file==='app.js'
      ?execFileSync('git',['show',PANEL259_HEAD+':app.js']):fs.readFileSync(file)}),/runtime blob mismatch: app.js/);
  }
  if(receipt.candidateHead===PANEL259_HEAD){
    assert.equal(receipt.predecessor,PLAN258_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:PLAN258_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:SOURCE257_HEAD}}),/immutable Git sources/);
    const engine='season-decision-engine-v1.mjs';
    assert.throws(()=>verifyValidationRuntime({read:file=>file===engine
      ?execFileSync('git',['show',PLAN258_HEAD+':'+engine]):fs.readFileSync(file)}),/runtime blob mismatch: season-decision-engine-v1/);
  }
  if(receipt.candidateHead===PLAN258_HEAD){
    assert.equal(receipt.predecessor,SOURCE257_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:SOURCE257_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:WINDSCOPE256_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===SOURCE257_HEAD){
    assert.equal(receipt.predecessor,WINDSCOPE256_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:WINDSCOPE256_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:BYE255_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===WINDSCOPE256_HEAD){
    assert.equal(receipt.predecessor,BYE255_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:BYE255_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:RESUME254_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===BYE255_HEAD){
    assert.equal(receipt.predecessor,RESUME254_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:RESUME254_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:WAIVER253_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===RESUME254_HEAD){
    assert.equal(receipt.predecessor,WAIVER253_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:WAIVER253_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:NEWSWEEK252_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===WAIVER253_HEAD){
    assert.equal(receipt.predecessor,NEWSWEEK252_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:NEWSWEEK252_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:NEWSNAME252_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===NEWSWEEK252_HEAD){
    assert.equal(receipt.predecessor,NEWSNAME252_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:NEWSNAME252_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:RECOVERY251_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===NEWSNAME252_HEAD){
    assert.equal(receipt.predecessor,RECOVERY251_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:RECOVERY251_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:BYE250_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===RECOVERY251_HEAD){
    assert.equal(receipt.predecessor,BYE250_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:BYE250_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:PWA248_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===BYE250_HEAD){
    assert.equal(receipt.predecessor,PWA248_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:PWA248_HEAD}}),/immutable Git sources/);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,predecessor:RB247_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===PWA248_HEAD){
    assert.equal(receipt.predecessor,RB247_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:RB247_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===RB247_HEAD){
    assert.equal(receipt.predecessor,LINEUP_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:LINEUP_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===LINEUP_HEAD){
    assert.equal(receipt.predecessor,DST_KICKER_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:DST_KICKER_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===DST_KICKER_HEAD){
    assert.equal(receipt.predecessor,PAIR_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:PAIR_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===PAIR_HEAD){
    assert.equal(receipt.predecessor,STARTUP_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:STARTUP_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===STARTUP_HEAD){
    assert.equal(receipt.predecessor,PLAYOFF_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:PLAYOFF_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===PLAYOFF_HEAD){
    assert.equal(receipt.predecessor,NEWS_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:NEWS_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===NEWS_HEAD){
    assert.equal(receipt.predecessor,STATUS_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:STATUS_HEAD}}),/immutable Git sources/);
  }
  if(receipt.candidateHead===STATUS_HEAD){
    assert.equal(receipt.predecessor,CI_HEAD);
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,candidateHead:CI_HEAD}}),/immutable Git sources/);
  }
  for(const change of [{browserEvidence:'HTTPS_FIXTURE_SMOKE_ONLY'},{publicationAuthorized:true},{candidateTree:'0'.repeat(40)}])
    assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,...change}}),/immutable Git sources/);
}
if(receipt.previewHead===TRADE_HEAD||[CI_HEAD,STATUS_HEAD,NEWS_HEAD,PLAYOFF_HEAD,STARTUP_HEAD,PAIR_HEAD,DST_KICKER_HEAD,LINEUP_HEAD,RB247_HEAD,PWA248_HEAD,BYE250_HEAD,RECOVERY251_HEAD,NEWSNAME252_HEAD,NEWSWEEK252_HEAD,WAIVER253_HEAD,RESUME254_HEAD,BYE255_HEAD,WINDSCOPE256_HEAD,SOURCE257_HEAD,PLAN258_HEAD,PANEL259_HEAD,RANK260_HEAD,DROP261_HEAD,SCHEDULE262_HEAD,CONTEXT263_HEAD,DST264_HEAD,FOUR264_HEAD,ROSTER265_HEAD,PUBLIC266_HEAD].includes(receipt.candidateHead)){
  assert.throws(()=>verifyCurrentRuntime(),/runtime blob mismatch/);
  assert.throws(()=>verifyValidationRuntime({receipt:{...receipt,previewTree:'0'.repeat(40)}}),/immutable Git sources/);
}
const active=loadAuthority();
const historical=historicalAuthorityForPreview(active);
assert.deepEqual(validateAuthority(historical),[],'unchanged historic authority must pass its own validator');
for (const file of Object.keys(receipt.runtimeBlobs)){
  assert.throws(()=>verifyValidationRuntime({receipt,read:path=>path===file
    ?Buffer.concat([fs.readFileSync(path),Buffer.from('\nchanged')]):fs.readFileSync(path)}),
    /runtime blob mismatch/);
}
const forged={...receipt,productionVerified:true};
assert.throws(()=>verifyValidationRuntime({receipt:forged}),/must match immutable Git sources/);
for (const file of ['PITTI_CURRENT_STATE.json','PITTI_PROJECT_STATE.md']){
  const forgedAuthority={...active,[file]:typeof active[file]==='string'?active[file]+'\nchanged':{...active[file],unexpected:true}};
  assert.throws(()=>historicalAuthorityForPreview(forgedAuthority),/unexpected authority change/);
}
console.log('COMPANION_PREVIEW_RUNTIME_RECEIPT_PASS 18 files, original historical validator unchanged');
