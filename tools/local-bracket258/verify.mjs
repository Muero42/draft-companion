import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync,spawnSync} from 'node:child_process';
import {normalizedBlob,verifyValidationRuntime} from '../companion-preview-runtime-receipt.mjs';
import {verifiedPreviewHistory,frozenPreviewChecks} from '../companion-preview-frozen-history.mjs';

const base='fe7222704b9c20d23e88ca1483f675f7e8119f7c';
const anchor='828258ccd251c349aec01ffb8f9c661f4a2e8f3e';
const tree='75b9bc00f2ead803d7f7c6564c251281d3b08371';
assertPredecessor();
function assertPredecessor(){
  assert.equal(execFileSync('git',['rev-parse',base+'^'],{encoding:'utf8'}).trim(),'968ad96d5397ffa59d16d4b0b27aa27658557f2a');
  assert.equal(execFileSync('git',['rev-parse',base+':tools/local-planning258/verify.mjs'],{encoding:'utf8'}).trim(),'a8a7ad681340ec56121aeaf1cadbf1cc4cae32f3');
  assert.equal(execFileSync('git',['rev-parse',base+'^^'],{encoding:'utf8'}).trim(),anchor);
  assert.equal(execFileSync('git',['rev-parse',base+':tools/local-compare-week258/verify.mjs'],{encoding:'utf8'}).trim(),'e84c8e1dff074b84005661b9550a634dba6ea1f5');
  assert.equal(execFileSync('git',['rev-parse',base+':tools/season-p0-repair-regression.mjs'],{encoding:'utf8'}).trim(),'b5641a3214374ab11a15a3711018f587d169c876');
}
const pins={
  "app.js": "40063ff4fb81d414da2d8e41ccb1ee541e327325",
  "tools/season-bracket258-regression.mjs": "e231d6fac77e88b359b12c3d205019e52c506740"
};
const runner='tools/local-bracket258/verify.mjs';
const git=(cwd,...args)=>execFileSync('git',['--no-optional-locks','-C',cwd,...args],{encoding:'utf8',maxBuffer:16e6}).trim();
const paths=s=>s.split('\n').filter(Boolean);
function check(head,purpose,changes){
  assert.equal(head,base,'wrong base');
  assert.equal(purpose,'local-only','wrong purpose');
  assert.deepEqual(changes,pins,'unexpected changes');
}
const [purpose,mode,out,...extra]=process.argv.slice(2);
assert(!extra.length&&((mode==='focus'&&!out)||(mode==='strict'&&out&&!fs.existsSync(out))));
function verify(dir,local){
  const head=git(dir,'rev-parse','HEAD');
  if(head!==base){
    assert(local);
    assert.equal(git(dir,'show','-s','--format=%P',head),base);
    assert.equal(git(dir,'status','--porcelain'),'');
  }
  assert.equal(git(dir,'rev-parse',base+'^{tree}'),tree);
  const files=[...paths(git(dir,'diff','--name-only',base)),...paths(git(dir,'ls-files','--others','--exclude-standard'))];
  if(local){assert(files.includes(runner));assert(fs.lstatSync(runner).isFile());}
  check(head===base?head:git(dir,'rev-parse','HEAD^'),purpose,Object.fromEntries(files.filter(f=>!local||f!==runner).map(f=>{
    const file=path.join(dir,f);
    assert(fs.lstatSync(file).isFile());
    return [f,normalizedBlob(fs.readFileSync(file))];
  })));
  const summary=git(dir,'diff','--summary',base);const allowed=['tools/season-bracket258-regression.mjs',...(local?[runner]:[])];
  for(const line of paths(summary))assert(allowed.some(file=>line.trim()==='create mode 100644 '+file));
}
assert.equal(git('.','rev-parse',base+':app.js'),'7344d4f9f09ebd4001bc30e783cf5b03795cbf60');
verify('.',true);
assert.throws(()=>check(tree,purpose,pins),/wrong base/);
assert.throws(()=>check(base,'production',pins),/wrong purpose/);
assert.throws(()=>check(base,purpose,{...pins,'_worker.js':'extra'}),/unexpected changes/);
assert.throws(()=>check(base,purpose,{...pins,'app.js':'changed'}),/unexpected changes/);
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'pitti-partial-'));
function checkout(name){
  const dir=path.join(temp,name);
  const gitDir=git('.','rev-parse','--path-format=absolute','--git-common-dir');
  fs.mkdirSync(dir);
  git(dir,'init','--quiet');
  fs.writeFileSync(path.join(dir,'.git','objects','info','alternates'),path.join(gitDir,'objects').replaceAll('\\','/')+'\n');
  git(dir,'-c','core.autocrlf=false','checkout','--quiet','--detach',name==='main'?anchor:base);
  assert.equal(git(dir,'status','--porcelain'),'');
  return dir;
}
const main=checkout('main'),candidate=checkout('candidate');
const original=verifyValidationRuntime({root:main});
for(const f of Object.keys(pins)){
  fs.writeFileSync(path.join(candidate,f),fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n'));
}
verify(candidate,false);
assert.throws(()=>verifyValidationRuntime({root:candidate}),/runtime blob mismatch: app.js/);
for(const [file,blob] of Object.entries(original.runtimeBlobs)){
  assert.equal(normalizedBlob(fs.readFileSync(path.join(candidate,file))),pins[file]??blob,file);
}
const history=verifiedPreviewHistory(main);
const env={...process.env,PITTI_PREVIEW_TEST_HISTORY:history,PITTI_SKIP_SEAL_INTEGRITY:'0',PITTI_CANDIDATE_PREFLIGHT:'0'};
const guard='tools/pitti_guardrail_check.mjs';
const run=(cwd,args)=>spawnSync(process.execPath,args,{cwd,env,encoding:'utf8',timeout:args[0]==='tools/companion-preview-runtime-receipt-regression.mjs'?420000:120000,maxBuffer:8*1024*1024});
const rejection=run(candidate,[guard]);
assert.equal(rejection.status,1);
assert.match(rejection.stdout+rejection.stderr,/functional app drift/);
console.log('Local-only delta verified, original receipt accepts Main and rejects candidate. No publication authority.');
if(mode==='focus'){
  for(const f of [guard,'tools/postmerge-authority-regression.mjs','tools/companion-preview-runtime-receipt-regression.mjs']){
    const result=run(main,[f]);
    assert.equal(result.status,0,(result.stdout+result.stderr).slice(0,500));
  }
  for(const test of Object.keys(pins).filter(file=>file.startsWith('tools/'))){
    const result=run(candidate,[test]);
    assert.equal(result.status,0,result.stdout+result.stderr);
    console.log(result.stdout);
  }
  console.log('PASS original guard and receipt regression, 18 runtime files, 4 negative controls');
  process.exit(0);
}

// Mirror only the test inventory. Fail on any divergence from the sealed runner.
function inventory(){
const tests=new Map();
for(const f of ['release-contract-v2.yml','release-contract-v2-package.yml','pitti-project-guardrails.yml'])for(const m of fs.readFileSync('.github/workflows/'+f,'utf8').matchAll(/node (tools\/[\w.-]+\.mjs|Draft_Companion_[\w.-]+\.js)/g))if(!/rc4115|rc4122|rc497-microfix|strict-suite|audit-v45-backup/.test(m[1]))tests.set(m[1],[m[1]]);
for(const f of fs.readdirSync('tools'))if(/^(season-.*(?:regression|contract|gate|e2e)|week1-.*regression|live-(league-state|trade-manager-faab)-regression|postmerge-authority-(contract|regression)|permission-contract-regression|takeover-authority-regression)\.mjs$/.test(f))tests.set('tools/'+f,['tools/'+f]);
for(const f of ['season-parallel-contract-regression.mjs','tools/emergency-queue-contract.mjs','Draft_Companion_IR_Stash_And_Fetch_Regression_2026-08-13.js'])tests.set(f,[f]);
tests.set('tools/weekly-evidence-v2-regression.mjs',['tools/weekly-evidence-v2-regression.mjs']);
tests.set('backup self-test',['tools/audit-v45-backup.mjs','--self-test']);
tests.set('cloud foundation regression',['tools/cloud-foundation-regression.mjs']);
tests.set('cloud security regression',['tools/cloud-security-regression.mjs']);
tests.set('cloud workflow contract',['tools/cloud-workflow-check.mjs']);
for(const f of [...fs.readdirSync('.').filter(f=>f.endsWith('.js')),...fs.readdirSync('tools').filter(f=>f.endsWith('.mjs')).map(f=>'tools/'+f)])tests.set('--check '+f,['--check',f]);
return tests;
}
const stock=fs.readFileSync(path.join(main,'tools/strict-suite.mjs'),'utf8');
assert.equal(normalizedBlob(stock),'15cfef7041a5a37b95ed6c532403cf69ab790d4f');
assert.equal(inventory.toString().replace(/\r\n/g,'\n').split('\n').slice(1,-2).join('\n'),stock.slice(stock.indexOf('const tests='),stock.indexOf('const results=')).trim());
const tests=inventory();
const yaml=path.resolve('node_modules/yaml');
assert.equal(JSON.parse(fs.readFileSync(path.join(yaml,'package.json'))).version,JSON.parse(fs.readFileSync('package-lock.json')).packages['node_modules/yaml'].version);
fs.cpSync(yaml,path.join(candidate,'node_modules/yaml'),{recursive:true});
const authority=new Set([guard,'tools/postmerge-authority-contract.mjs','tools/postmerge-authority-regression.mjs']);
const mixed=new Set(['tools/season-display-research-regression.mjs','tools/season-rc4230-acquisition-contract-regression.mjs','tools/season-source-date-presentation-regression.mjs']);
const results=[];
for(const [name,args] of tests){
  const cwd=frozenPreviewChecks.has(name)?history:authority.has(name)?main:candidate;
  let entry;
  // The archived assertion needs the original preview as its history anchor.
  // Only its explicit current-directory argument varies in the transient copy.
  if(mixed.has(name)){
    const source=fs.readFileSync(path.join(candidate,name),'utf8');
    const call="checkArchivedPartOfMixedTest('"+name+"')";
    assert.equal(source.split(call).length,2);
    entry=path.join(candidate,'tools','local-mixed-'+path.basename(name));
    fs.writeFileSync(entry,source.replace(call,()=>call.slice(0,-1)+','+JSON.stringify(main)+')'),{flag:'wx'});
  }
  const r=run(cwd,entry?[entry]:args);
  if(entry)fs.unlinkSync(entry);
  const status=r.status===0?'PASS':'FAIL';
  const output=r.error?.message??(r.stdout+r.stderr);
  results.push({name,status,source:cwd===main?'original Main authority':cwd===history?'frozen':mixed.has(name)?'candidate + archived assertions':'candidate',output});
  if(status==='FAIL')console.error(name,output.slice(0,240));
}
verify(candidate,false);
verify('.',true);
assert.equal(git(main,'status','--porcelain'),'');
assert.equal(git(history,'status','--porcelain'),'');
fs.writeFileSync(out,JSON.stringify({purpose,anchor,base,tree,pins,publicationAuthorized:false,results},null,2),{flag:'wx'});
console.log('LOCAL BRACKET258 STRICT',results.filter(r=>r.status==='PASS').length,results.length);
assert(results.every(r=>r.status==='PASS'));
