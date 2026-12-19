import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {RUNTIME_FILES} from './runtime-files.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PITTI_PLAYWRIGHT||'playwright');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'pitti-resume-'));
const shell=new Map(RUNTIME_FILES.map(f=>[f,fs.readFileSync(f)]));
const cached=shell.get('app.js'),next=Buffer.concat([cached,Buffer.from('\n// synthetic successor\n')]);
const requests=[];
let down=false,context;
const server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
  if(!shell.has(file))return res.writeHead(503).end();
  requests.push(file);
  if(down)return req.socket.destroy();
  const types={html:'text/html',css:'text/css',svg:'image/svg+xml',webmanifest:'application/manifest+json'};
  res.writeHead(200,{'Cache-Control':'no-store','Content-Type':types[file.split('.').pop()]||'application/javascript'}).end(shell.get(file));
});
async function launch(){
  context=await chromium.launchPersistentContext(profile,{
    executablePath:process.env.PITTI_CHROME,headless:true,serviceWorkers:'allow',
    isMobile:true,hasTouch:true,viewport:{width:390,height:844},
    args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=127.0.0.1']
  });
  context.setDefaultTimeout(6000);
  return context.pages()[0];
}
const button=p=>p.getByRole('button',{name:'App neu laden',exact:true});
// Headless tabs may all stay visible. Simulate only the visibility transition.
const visibility=(p,hidden)=>p.evaluate(value=>{
  Object.defineProperty(document,'hidden',{value,configurable:true});
  document.dispatchEvent(new Event('visibilitychange'));
  delete document.hidden;
},hidden);
try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/';
  const warm=await launch();
  await warm.goto(url);
  await warm.evaluate(async()=>{await navigator.serviceWorker.ready;localStorage.setItem('test254','keep')});
  await visibility(warm,false);
  assert.equal(await button(warm).count(),0);
  await context.close();
  down=true;
  const p=await launch();
  let navigations=0;
  p.on('framenavigated',frame=>{if(frame===p.mainFrame())navigations++});
  const script=()=>p.waitForResponse(r=>r.url().includes('/app.js?')).then(r=>r.body());
  const [bytes,html]=await Promise.all([script(),p.goto(url)]);
  assert(html.fromServiceWorker());
  assert((await html.body()).equals(shell.get('index.html')));
  assert(bytes.equals(cached));
  await p.evaluate(()=>{window.testInput=document.querySelector('input');testInput.value='42'});
  await visibility(p,true);
  assert.equal(await button(p).count(),0);
  requests.length=0;
  shell.set('app.js',next);
  down=false;
  await visibility(p,false);
  await visibility(p,false);
  assert.equal(await button(p).count(),1);
  assert.equal(await p.evaluate(()=>testInput.value),'42');
  assert.equal(navigations,1);
  assert(!requests.some(f=>['index.html','app.js'].includes(f)));
  const [updated]=await Promise.all([script(),button(p).tap()]);
  await p.waitForLoadState('load');
  assert(updated.equals(next));
  assert.equal(await p.evaluate(()=>localStorage.test254),'keep');
  assert.equal(navigations,2);
  await visibility(p,false);
  assert.equal(await button(p).count(),0);
  console.log('PASS 390px online, cached offline navigation, simulated resume, manual update, storage preserved');
}finally{
  await context?.close();
  server.close();
  fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});
}
