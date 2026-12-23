import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createApp } from '../src/app.js'
import { readConfig } from '../src/config.js'
import { existsSync } from 'node:fs'

test('uses the Lifolio database and listens locally by default', () => {
  const uri = 'mongodb+srv://cluster.example/lifolio?retryWrites=true'
  assert.deepEqual(readConfig({ MONGODB_URI: uri }), { uri, port: 5000, host: '127.0.0.1' })
})

test('rejects missing, invalid or unrelated database URLs without exposing secrets', () => {
  for (const uri of [undefined, 'private', 'https://private/lifolio', 'mongodb://private/other']) {
    assert.throws(() => readConfig({ MONGODB_URI: uri }), error =>
      error.message.includes('MONGODB_URI') && !error.message.includes('private'))
  }
  assert.throws(() => readConfig({ PORT: '65536' }), /PORT/)
})

test('health checks the database every time and hides driver errors', async t => {
  let online = true
  const server = createApp(async () => {
    if (!online) throw new Error('private connection details')
  }).listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/api/health'
  const response = await fetch(url)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok', database: 'connected' })
  online = false
  const outage = await fetch(url)
  assert.equal(outage.status, 503)
  assert.deepEqual(await outage.json(), { status: 'unavailable', database: 'unavailable' })
})

test('production serves the built journal and its assets alongside the API', {
  skip: !existsSync(new URL('../../client/dist/index.html',import.meta.url))
}, async t => {
  const app=createApp(async()=>{},null,{production:true,proxyHops:1})
  const server=app.listen(0,'127.0.0.1')
  t.after(()=>server.close())
  await once(server,'listening')
  const base='http://127.0.0.1:'+server.address().port
  const res=await fetch(base)
  const html=await res.text()
  assert.equal(res.status,200)
  assert.match(res.headers.get('content-security-policy'),/frame-ancestors 'none'/)
  assert.equal(res.headers.get('cache-control'),'no-cache')
  const assets=Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g),match=>match[1])
  assert.ok(assets.some(path=>path.endsWith('.js')))
  assert.ok(assets.some(path=>path.endsWith('.css')))
  for(const path of assets)assert.equal((await fetch(base+path)).status,200)
  assert.match(html,/rel="manifest" href="\/manifest.webmanifest"/)
  assert.match(html,/rel="apple-touch-icon" href="\/lifolio-180.png"/)
  const manifest=await fetch(base+'/manifest.webmanifest')
  assert.match(manifest.headers.get('content-type'),/application\/manifest\+json/)
  const {icons,display,start_url}=await manifest.json()
  assert.equal(display,'standalone')
  assert.equal(start_url,'/#my-day')
  for(const size of [180,192,512]){
    const path='/lifolio-'+size+'.png'
    if(size!==180)assert.ok(icons.some(icon=>icon.src===path&&icon.sizes===size+'x'+size))
    const icon=await fetch(base+path)
    assert.equal(icon.headers.get('content-type'),'image/png')
    const png=Buffer.from(await icon.arrayBuffer())
    assert.equal(png.readUInt32BE(16),size)
    assert.equal(png.readUInt32BE(20),size)
  }
  assert.match((await fetch(base+'/sw.js')).headers.get('content-type'),/javascript/)
  assert.equal((await fetch(base+'/api/health')).status,200)
  assert.equal((await fetch(base+'/missing.js')).status,404)
})
