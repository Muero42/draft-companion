import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadAuthority,validateAuthority} from './postmerge-authority-contract.mjs';
import {verifyCurrentRuntime,TRADE_HEAD,verifyActivePreview,historicalAuthorityForPreview} from './companion-preview-runtime-receipt.mjs';

const receipt=verifyActivePreview();
if(receipt.previewHead===TRADE_HEAD){
  assert.throws(()=>verifyCurrentRuntime(),/runtime blob mismatch/);
  assert.throws(()=>verifyActivePreview({receipt:{...receipt,previewTree:'0'.repeat(40)}}),/immutable Git sources/);
}
const active=loadAuthority();
const historical=historicalAuthorityForPreview(active);
assert.deepEqual(validateAuthority(historical),[],'unchanged historic authority must pass its own validator');
for (const file of Object.keys(receipt.runtimeBlobs)){
  assert.throws(()=>verifyActivePreview({receipt,read:path=>path===file
    ?Buffer.concat([fs.readFileSync(path),Buffer.from('\nchanged')]):fs.readFileSync(path)}),
    /runtime blob mismatch/);
}
const forged={...receipt,productionVerified:true};
assert.throws(()=>verifyActivePreview({receipt:forged}),/must match immutable Git sources/);
for (const file of ['PITTI_CURRENT_STATE.json','PITTI_PROJECT_STATE.md']){
  const forgedAuthority={...active,[file]:typeof active[file]==='string'?active[file]+'\nchanged':{...active[file],unexpected:true}};
  assert.throws(()=>historicalAuthorityForPreview(forgedAuthority),/unexpected authority change/);
}
console.log('COMPANION_PREVIEW_RUNTIME_RECEIPT_PASS 18 files, original historical validator unchanged');
