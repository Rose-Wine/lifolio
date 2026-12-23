// Only handle the app's entry page. Never cache accounts, API responses or attachments.
self.addEventListener('fetch', event => {
  const {request} = event
  if (request.method !== 'GET' || request.mode !== 'navigate') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname !== '/') return
  event.respondWith(fetch(request).catch(() => new Response(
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
  )))
})
