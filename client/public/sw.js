// The build supplies a fixed allowlist of public files. No API data enters Cache Storage.
const {version,assets}=self.shell || {version:'dev',assets:[]}
const name='lifolio-shell-'+version
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(name)
    await cache.addAll(assets.map(path=>new Request(path,{cache:'reload'})))
    await self.skipWaiting()
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if(key.startsWith('lifolio-shell-')&&key!==name)await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const {request} = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return
  if (request.mode !== 'navigate'){
    if(url.pathname!=='/'&&assets.includes(url.pathname)&&!url.search)
      event.respondWith(caches.match(url.pathname,{cacheName:name}).then(hit=>hit||fetch(request)))
    return
  }
  if (url.pathname !== '/') return
  event.respondWith(fetch(request).catch(async() => {
    const page=await caches.match('/',{cacheName:name})
    return page || new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Lifolio · Offline</title>
    <style>
      body{margin:0;display:grid;place-items:center;min-height:100svh;background:#393a21;color:#fff1d3;font:18px/1.5 Georgia,serif;text-align:center}
      main{max-width:22em;padding:2em}a{display:inline-block;color:#393a21;background:#edc88a;border-radius:8px;padding:12px 24px;text-decoration:none}
    </style></head><body><main><h1>Lifolio</h1>
    <p>You're offline. Reconnect to the internet to open your journal.</p>
    <a href="/">Try again</a></main></body></html>`,
    {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
    )
  }))
})
