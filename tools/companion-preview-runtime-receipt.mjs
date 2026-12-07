import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {RUNTIME_FILES} from './runtime-files.mjs';

export const PREVIEW_HEAD='7091c4367f78778c7104ad55eeac87594660d291';
export const PREVIEW_TREE='abb812929f03bb421b062f259423ce5cd411995e';
export const HISTORICAL_HEAD='0543c15f5f47b441681a009d24bc08fa5c5f353d';
const expectedChanged=['_worker.js','app.js','index.html','styles.css'];
const git=(root,...args)=>execFileSync('git',['--no-optional-locks','-C',root,...args],{maxBuffer:16e6});
const ref=(root,name)=>git(root,'rev-parse','--verify',name).toString().trim();

export const normalizedBlob=input=>{
  const bytes=Buffer.from(input.toString('utf8').replace(/\r\n/g,'\n'));
  return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
};

export function buildPreviewReceipt(root='.'){
  assert.equal(ref(root,PREVIEW_HEAD+'^{tree}'),PREVIEW_TREE);
  git(root,'merge-base','--is-ancestor',HISTORICAL_HEAD,PREVIEW_HEAD);
  assert.equal(RUNTIME_FILES.length,18);
  const readBlobs=commit=>{
    const rows=git(root,'ls-tree','-z',commit,'--',...RUNTIME_FILES).toString('utf8').split('\0').filter(Boolean);
    const entries=Object.fromEntries(rows.map(row=>{
      const parsed=row.match(/^100644 blob ([0-9a-f]{40})\t(.+)$/);
      assert(parsed,'unexpected runtime tree entry');
      return [parsed[2],parsed[1]];
    }));
    assert.equal(Object.keys(entries).length,RUNTIME_FILES.length);
    return Object.fromEntries(RUNTIME_FILES.map(file=>[file,entries[file]]));
  };
  const runtimeBlobs=readBlobs(PREVIEW_HEAD),previous=readBlobs(HISTORICAL_HEAD);
  const changed=RUNTIME_FILES.filter(file=>runtimeBlobs[file]!==previous[file]).sort();
  assert.deepEqual(changed,expectedChanged);
  return {schema:'pitti.verified-preview-runtime.v1',previewHead:PREVIEW_HEAD,previewTree:PREVIEW_TREE,
    historicalHead:HISTORICAL_HEAD,runtimeBlobs,changed,
    browserEvidence:'HTTPS_FIXTURE_SMOKE_ONLY',productionVerified:false,androidAcceptance:'PENDING'};
}

export function verifyCurrentRuntime({root='.',receipt=buildPreviewReceipt(root),read=file=>fs.readFileSync(root+'/'+file)}={}){
  assert.deepEqual(receipt,buildPreviewReceipt(root),'preview receipt must match immutable Git sources, without promotion claims');
  for(const [file,expected] of Object.entries(receipt.runtimeBlobs)){
    assert.equal(normalizedBlob(read(file)),expected,'runtime blob mismatch: '+file);
  }
  return receipt;
}

export function historicalAuthorityForPreview(authority,root='.'){
  const out={};
  for(const [file,active] of Object.entries(authority)){
    const frozen=git(root,'show',HISTORICAL_HEAD+':'+file).toString('utf8');
    const historical=file.endsWith('.json')?JSON.parse(frozen):frozen;
    if(file!=='app.js'){
      assert.deepEqual(typeof active==='string'?active.replace(/\r\n/g,'\n'):active,historical,
        'unexpected authority change: '+file);
    }
    out[file]=historical;
  }
  return out;
}

export function previewAuthorityContext(authority,root='.',historyRoot=root){
  const appBlob=normalizedBlob(authority['app.js']);
  // Literal is the already-served preview blob; it is rechecked against Git below.
  const previewBlob='f8b9faef561a9e5af34caa14649ce219628ed654';
  // Only the specifically reviewed successor can enter the two-layer check.
  // Unknown candidates still go through their normal release-authority path.
  if(appBlob!==previewBlob)
    return {authority:Object.fromEntries(Object.entries(authority).map(([k,v])=>[k,typeof v==='string'?v.replace(/\r\n/g,'\n'):v])),receipt:null};
  const receipt=verifyCurrentRuntime({root:historyRoot,read:file=>fs.readFileSync(root+'/'+file)});
  return {authority:historicalAuthorityForPreview(authority,historyRoot),receipt};
}

export function previewHistoricalFile(receipt,file,root='.',historyRoot=root){
  if(receipt&&receipt.changed.includes(file))
    return git(historyRoot,'show',HISTORICAL_HEAD+':'+file).toString('utf8');
  return fs.readFileSync(root+'/'+file,'utf8');
}
