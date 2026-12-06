const cacheName="fasli-shell-045dcc390b6fb2",assets=["/offline.html","/fasli-shell.js","/fasli-shell.css","/manifest.webmanifest","/desk.svg","/favicon.svg","/fasli-192.png","/fasli-512.png","/NotoSansArabic-Regular.ttf","/NotoSansArabic-Bold.ttf"];
self.addEventListener("install",e=>e.waitUntil((async()=>{const cache=await caches.open(cacheName);await cache.addAll(assets.map(url=>new Request(url,{cache:"reload"})));await self.skipWaiting()})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith("fasli-shell-")&&key!==cacheName)await caches.delete(key);await self.clients.claim()})()));
async function serveCached(request, path) {
 const cache = await caches.open(cacheName);
 const response = await cache.match(path);
 if (!response) return fetch(request);
 if (!response.redirected) return response;
 // A cached redirect chain cannot satisfy a manual-mode navigation.
 return new Response(response.body, {
  status: response.status,
  statusText: response.statusText,
  headers: response.headers
 });
}
self.addEventListener("fetch",e=>{
 const request=e.request,url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==self.location.origin)return;
 if(request.mode==="navigate"&&["/", "/demo", "/demo/"].includes(url.pathname)){
  e.respondWith(fetch(request).catch(() => serveCached(request, "/offline.html")));
 }else if(assets.includes(url.pathname))e.respondWith(serveCached(request,url.pathname));
});
