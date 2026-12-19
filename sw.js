const CACHE='draft-companion-v11.8.0-rc4.250-static-v1';
const BACKUP_CACHE='draft-companion-backup-export-v1';
const ASSETS=['./','./index.html','./styles.css','./app.js?v=v11.8.0-rc4.250','./season-decision-engine-v1.mjs','./decision-policy.js','./weekly-evidence-v2.js?v=v11.8.0-rc4.250','./lineup-start-sit-v2.js?v=v11.8.0-rc4.250','./game-context-v1.js?v=v11.8.0-rc4.250','./boone-trade-values-v1.mjs?v=v11.8.0-rc4.250','./manifest.webmanifest','./icon.svg','./live-surface-v3.js?v=v11.8.0-rc4.250','./live-surface-v3.css?v=v11.8.0-rc4.250','./expert-board-export.js?v=20260826e','./expert-v2-board.js?v=20260826e','./expert-v3-board.js?v=20260828a'];
const BASE='v11.8.0-rc4.250',TARGET='v11.8.0-rc4.250';
// Only the bounded app shell belongs in CacheStorage. Live API responses have
// their own freshness rules and may carry a new cache-busting URL on every load.
const SCOPE=new URL(self.registration.scope);
const STATIC_URLS=new Map(ASSETS.map(asset=>{const url=new URL(asset,SCOPE);return[url.pathname,url.href]}));
function staticCacheKey(request){
  const url=new URL(request.url);
  return url.origin===SCOPE.origin?STATIC_URLS.get(url.pathname)||null:null;
}
function patchApp(s){
  // rc4.175+: the canonical runtime already contains the historical pre-draft/full-pool
  // and backup-download fixes. Do not mutate current app.js in the service worker.
  return s.replaceAll(BASE,TARGET);
}
function patchText(path,s){
  if(path.endsWith('/app.js'))return patchApp(s);
  if(path.endsWith('/index.html')||path.endsWith('/manifest.webmanifest')||path.endsWith('/'))return s.replaceAll(BASE,TARGET).replaceAll('11.8.0-rc4.60','11.8.0-rc4.60');
  return s;
}
async function transformed(req){
  const net=await fetch(req,{cache:'no-store'});
  if(!net.ok)return net;
  const u=new URL(req.url),path=u.pathname;
  if(!(path.endsWith('/app.js')||path.endsWith('/index.html')||path.endsWith('/manifest.webmanifest')||path.endsWith('/')))return net;
  const text=patchText(path,await net.text());
  const h=new Headers(net.headers);h.delete('content-length');h.delete('content-encoding');
  return new Response(text,{status:net.status,statusText:net.statusText,headers:h});
}
function proxyTimeoutResponse(code,status=504){return new Response(JSON.stringify({error:code}),{status,headers:{'content-type':'application/json','cache-control':'no-store','x-pitti-proxy-boundary':code}})}
async function boundedFantasyProsAttempt(request,timeoutMs){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
    const retryRequest=new Request(request.url,{method:'GET',headers:request.headers,cache:'no-store',signal:controller.signal});
    const response=await fetch(retryRequest),body=await response.arrayBuffer();
    return new Response(body,{status:response.status,statusText:response.statusText,headers:response.headers});
  }finally{clearTimeout(timer)}
}
async function resilientFantasyPros(request,path){
  const isRank=path.includes('/consensus-rankings?'),isProjection=path.includes('/projections?');
  if(!isRank&&!isProjection)return fetch(request);
  const attempts=isRank?1:2,timeoutMs=isRank?2500:4400;
  let last=null;
  for(let i=0;i<attempts;i++){
    try{
      const response=await boundedFantasyProsAttempt(request,timeoutMs);
      last=response;
      if(response.ok||response.status<500||response.status===429)return response;
    }catch(error){
      if(error?.name!=='AbortError'&&i===attempts-1)return proxyTimeoutResponse('FANTASYPROS_NETWORK');
    }
  }
  if(last)return last;
  return proxyTimeoutResponse(isRank?'FANTASYPROS_RANK_TIMEOUT':'FANTASYPROS_PROJECTION_TIMEOUT');
}
self.addEventListener('message',e=>{
  const d=e.data||{};if(d.type!=='PITTI_BACKUP_STORE')return;
  e.waitUntil((async()=>{try{
    const token=String(d.token||'').replace(/[^a-z0-9_-]/gi,''),name=String(d.name||'draft-companion-backup.json').replace(/[\r\n"\\]/g,'_'),text=String(d.text||'');
    if(!token||!text)throw new Error('Backup-Daten fehlen.');
    const url=new URL('/__backup_download/'+token,self.location.origin).href,cache=await caches.open(BACKUP_CACHE);
    await cache.put(url,new Response(text,{headers:{'content-type':'application/json; charset=utf-8','content-disposition':`attachment; filename="${name}"`,'cache-control':'no-store'}}));
    e.ports?.[0]?.postMessage({ok:true});
  }catch(err){e.ports?.[0]?.postMessage({ok:false,error:err?.message||String(err)})}})());
});
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  // Do not replace a working offline shell with a partially downloaded one.
  for(const asset of ASSETS){
    const url=new URL(asset,SCOPE).href,response=await transformed(new Request(url,{cache:'reload'}));
    if(!response.ok)throw new Error('Runtime asset unavailable: '+asset);
    await cache.put(url,response);
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  // Remove only rebuildable app caches, including the former unbounded API
  // copies. Backup exports and unrelated caches are not part of this migration.
  for(const key of await caches.keys())if(key.startsWith('draft-companion-v')&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);
  if(url.origin===SCOPE.origin&&url.pathname==='/api/fantasypros'){
    const path=url.searchParams.get('path')||'';
    if(path.includes('/consensus-rankings?')||path.includes('/projections?')){
      e.respondWith(resilientFantasyPros(e.request,path));
      return;
    }
  }
  if(url.origin===SCOPE.origin&&url.pathname.startsWith('/__backup_download/')){
    e.respondWith((async()=>{const cache=await caches.open(BACKUP_CACHE);return(await cache.match(e.request))||new Response('Backup nicht mehr verfügbar.',{status:404})})());
    return;
  }
  const key=staticCacheKey(e.request);
  if(!key)return;
  e.respondWith((async()=>{
    try{
      const response=await transformed(e.request);
      if(response.ok){
        // Cache errors must not discard an otherwise usable network response.
        const copy=response.clone();
        e.waitUntil(caches.open(CACHE).then(cache=>cache.put(key,copy)).catch(()=>{}));
      }
      return response;
    }catch{
      const cache=await caches.open(CACHE);
      const hit=await cache.match(key);
      if(!hit)return Response.error();
      if(e.request.mode!=='navigate')return hit;
      // Mark this navigation only. Leave cached bytes and metadata untouched.
      const headers=new Headers(hit.headers);
      headers.append('Server-Timing','pitti-shell-fallback');
      return new Response(hit.body,{status:hit.status,statusText:hit.statusText,headers});
    }
  })());
});
