import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {normalizedBlob,verifyCurrentRuntime} from './companion-preview-runtime-receipt.mjs';

const FROZEN_HEAD='0543c15f5f47b441681a009d24bc08fa5c5f353d';
const FROZEN_TREE='b0fa32a75dcac541c8314f6569e2cfde30c2e1fd';
// Existing R1/U1 split. This allowlist is only for immutable release bindings;
// current product checks and mixed behavior tests still run on the candidate.
const frozenVersions=[4227,4228,4229,4230,4231,4232,4237,4238,4239,4240,4241,4242,4243,4244,4245,4246,4247,4248,4249,4250];
export const frozenPreviewChecks=new Set([
  // These four explicitly reconstruct named historical Boone/RC4227-4229
  // implementations. The current Boone and source-policy checks remain live.
  'tools/season-boone-production-parity-regression.mjs',
  'tools/season-rc4227-acquisition-audit-regression.mjs',
  'tools/season-rc4228-route-diagnostic-regression.mjs',
  'tools/season-rc4229-shape-diagnostic-regression.mjs',
  ...frozenVersions.map(v=>'tools/season-rc'+v+'-release-binding-regression.mjs'),
  ...['watcher-news','bootstrap-diagnostic','game-refresh','android'].map(v=>'tools/season-'+v+'-binding-regression.mjs')
]);

export function verifiedPreviewHistory(current=process.cwd(),supplied=process.env.PITTI_PREVIEW_TEST_HISTORY){
  verifyCurrentRuntime({root:current});
  const git=(cwd,...args)=>execFileSync('git',['--no-optional-locks','-C',cwd,...args],{encoding:'utf8',maxBuffer:16e6}).trim();
  assert.equal(git(current,'rev-parse',FROZEN_HEAD+'^{tree}'),FROZEN_TREE);
  git(current,'merge-base','--is-ancestor',FROZEN_HEAD,'HEAD');
  let historical;
  if(supplied){
    historical=fs.realpathSync(supplied);
  }else{
    const temp=fs.mkdtempSync(path.join(os.tmpdir(),'pitti-companion-frozen-'));
    historical=path.join(temp,'history');
    git(current,'clone','--quiet','--shared','--no-checkout','--no-tags','--',current,historical);
    git(historical,'-c','core.hooksPath='+path.join(temp,'no-hooks'),'-c','core.autocrlf=false','checkout','--quiet','--detach',FROZEN_HEAD);
  }
  assert.notEqual(fs.realpathSync(current),historical,'history checkout must be separate');
  assert.equal(git(historical,'rev-parse','HEAD'),FROZEN_HEAD);
  assert.equal(git(historical,'rev-parse','HEAD^{tree}'),FROZEN_TREE);
  assert.equal(git(historical,'status','--porcelain','--untracked-files=all'),'');
  const frozenBytes=execFileSync('git',['--no-optional-locks','-C',current,'show',FROZEN_HEAD+':PITTI_PROJECT_STATE.md']);
  assert.deepEqual(fs.readFileSync(path.join(historical,'PITTI_PROJECT_STATE.md')),frozenBytes,'frozen bytes must retain Git line endings');
  return historical;
}

const mixedHistoryChecks=new Set([
  'tools/season-display-research-regression.mjs',
  'tools/season-rc4230-acquisition-contract-regression.mjs',
  'tools/season-source-date-presentation-regression.mjs'
]);

// Only the immutable assertions of mixed tests should use the snapshot;
// their live rendering, acquisition and clipboard behavior still runs locally.
export function checkArchivedPartOfMixedTest(file,current=process.cwd()){
  assert(mixedHistoryChecks.has(file),'mixed history test not allowlisted');
  if(normalizedBlob(fs.readFileSync(path.join(current,'app.js')))!=='f8b9faef561a9e5af34caa14649ce219628ed654')return false;
  const cwd=verifiedPreviewHistory(current);
  execFileSync(process.execPath,[file],{cwd,stdio:'inherit',timeout:45000,
    env:{...process.env,PITTI_R1_U1_HISTORY:'0',PITTI_SKIP_SEAL_INTEGRITY:'0',PITTI_CANDIDATE_PREFLIGHT:'0'}});
  return true;
}
