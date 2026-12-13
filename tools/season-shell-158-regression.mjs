import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync('app.js','utf8');
const guard=src.slice(src.indexOf('const shellVersion='),src.indexOf('if(!legacyDraftShell)'));
for(const version of ['v11.8.0-rc4.158','v11.8.0-rc4.250',null]){
  let button,reloads=0;
  const document={querySelector:q=>version&&{textContent:q.endsWith('h1')?'Draft Companion':version},createElement:()=>({setAttribute(){},append(el){button=el;}}),body:{prepend(){}}};
  vm.runInNewContext(guard,{APP_VERSION:"v11.8.0-rc4.250",document,location:{reload(){reloads++;}}});
  assert.equal(reloads,0);
  assert.equal(Boolean(button),version==='v11.8.0-rc4.158');
  if(button){button.onclick();assert.equal(reloads,1);}
}
console.log('LEGACY_SHELL_PASS');
