const CACHE='arte-net-cash-offline-v1';
const APP_SHELL=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png'];
const CDN=['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'];

self.addEventListener('install',event=>{
  event.waitUntil(
    caches.open(CACHE).then(async cache=>{
      for(const url of APP_SHELL){
        try{
          const response=await fetch(url);
          if(response.ok) await cache.put(url,response.clone());
        }catch(e){}
      }
      for(const url of CDN){
        try{const response=await fetch(url);if(response.ok)await cache.put(url,response.clone())}catch(e){}
      }
    }).then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate',event=>{
  event.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key))))
      .then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET') return;
  const url=new URL(request.url);

  if(url.origin===self.location.origin){
    // For page navigations, check GitHub Pages first.
    // If the site returns its custom 404 page (for example, index.html was removed),
    // show that response instead of an old cached copy of index.html.
    if(request.mode==='navigate'){
      event.respondWith((async()=>{
        try{
          const response=await fetch(request);
          if(response.ok){
            const copy=response.clone();
            caches.open(CACHE).then(cache=>cache.put(request,copy));
          }
          return response;
        }catch(error){
          // Only use the cached app when the network is actually unavailable.
          const cached=await caches.match(request) || await caches.match('./index.html') || await caches.match('./');
          if(cached) return cached;
          return new Response('أنت غير متصل بالإنترنت ولا توجد نسخة محفوظة من الموقع على هذا الجهاز.',{
            status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}
          });
        }
      })());
      return;
    }

    // Other same-origin resources remain cache-first for offline support.
    event.respondWith(
      caches.match(request).then(cached=>cached || fetch(request).then(response=>{
        if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}
        return response;
      }))
    );
    return;
  }

  if(CDN.includes(request.url)){
    event.respondWith(caches.match(request).then(cached=>cached || fetch(request).then(response=>{
      if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}
      return response;
    })));
  }
});
