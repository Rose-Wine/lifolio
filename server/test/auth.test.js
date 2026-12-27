import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import mongoose from 'mongoose'
import { createApp } from '../src/app.js'
import { authRouter } from '../src/auth.js'
import { readConfig } from '../src/config.js'
import { User, publicProfile, signup, profile } from '../src/user.js'

test('profile photos are optional, bounded JPEG thumbnails and can be cleared', () => {
  const fields = { name: 'Test', motto: '', bio: '', location: '', interests: '', occupation: '' }
  const prefix = 'data:image/jpeg;base64,'
  const bytes = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9','hex')
  const photo = prefix + bytes.toString('base64')
  assert.deepEqual(profile.parse(fields), fields)
  const account = new User(profile.parse({ ...fields, photo }))
  assert.equal(publicProfile(account).photo, photo)
  account.set(profile.parse({ ...fields, photo: '' }))
  assert.equal(publicProfile(account).photo, '')
  for (const invalid of ['https://example.org/photo', 'data:image/svg+xml;base64,AAAA', prefix+'AAAA', photo+'!', prefix+'A'.repeat(140000)]) {
    assert.equal(profile.safeParse({ ...fields, photo: invalid }).success, false)
  }
})

test('registration normalizes emails, rejects weak input and disallows extra fields', () => {
  const fields = { email: ' A@Example.org ', password: randomUUID(), name: ' Test ' }
  assert.equal(signup.parse(fields).email, 'a@example.org')
  for (const change of [{ name: '  ' }, { password: 'short' }, { email: {} }, { sessions: [] }]) {
    assert.equal(signup.safeParse({ ...fields, ...change }).success, false)
  }
  const output = publicProfile(new User({ ...fields, passwordHash: 'secret', sessions: ['private'] }))
  assert.equal(output.name, ' Test ')
  assert.ok(!('passwordHash' in output || 'sessions' in output))
})

test('unauthenticated requests fail before accessing the database', async t => {
  const auth = await authRouter({ secret: randomUUID(), users: {} })
  const server = createApp(null, auth).listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/api/auth/'
  assert.equal((await fetch(url + 'me')).status, 401)
  assert.equal((await fetch(url + 'me', { headers: { cookie: 'lifolio=invalid' } })).status, 401)
  assert.equal((await fetch(url + 'logout', { method: 'POST' })).status, 403)
  const response = await fetch(url + 'register', { method: 'POST', body: '{}',
    headers: { 'X-Lifolio': '1', 'Content-Type': 'application/json' } })
  assert.equal(response.status, 400)
})

// Explicit opt-in only. Uses the running dev proxy and its local API.
test('Atlas account lifecycle through the client proxy', { skip: process.env.TEST_ATLAS !== 'yes' }, async t => {
  const { uri } = readConfig(process.env)
  await mongoose.connect(uri, { dbName: 'lifolio', autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 10000 })
  const email = 'lifolio-test-' + randomUUID() + '@example.invalid'
  const password = randomUUID()
  t.after(async () => {
    try {
      await User.deleteOne({ email })
      assert.equal(await User.exists({ email }), null)
    } finally {
      await mongoose.disconnect()
    }
  })
  async function call(path, status, body, cookie = '', account = '') {
    const response = await fetch('http://127.0.0.1:5174/api/auth/' + path, {
      method: body ? (path === 'profile' ? 'PUT' : 'POST') : 'GET',
      headers: { 'Content-Type': 'application/json', 'X-Lifolio': '1', 'X-Account': account, cookie },
      body: JSON.stringify(body), redirect: 'error'
    })
    assert.equal(response.status, status, path)
    const header = response.headers.get('set-cookie')
    if (header && status !== 204) {
      assert.ok(header.includes('HttpOnly') && header.includes('SameSite=Lax'))
    }
    const data = status === 204 ? null : await response.json()
    if (data?.user) assert.ok(!('passwordHash' in data.user || 'sessions' in data.user))
    return { user: data?.user, cookie: header?.split(';')[0] }
  }
  const {loginCredential,recoveryProof}=await import('../../client/src/vault.js')
  const credential=await loginCredential(email,password)
  const signupData = { email, password:credential, remember:false, name: 'Test' }
  const first = await call('register', 201, signupData)
  const stored = await User.findOne({ email }).select('+passwordHash')
  assert.ok(stored.passwordHash.startsWith('$argon2id$'))
  await call('register', 409, { ...signupData, email: email.toUpperCase() })
  await call('login', 401, { email, password: await loginCredential(email,randomUUID()),remember:false })
  const { id } = first.user
  const profile = { name: 'Updated', motto: 'Hello', bio: '', location: '', interests: '', occupation: '' }
  await call('profile', 401, profile, first.cookie, 'another-user')
  await call('profile', 400, { ...profile, email }, first.cookie, id)
  await call('profile', 409, profile, first.cookie, id)
  const {createVault,protectProfile}=await import('../../client/src/vault.js')
  const {vault,key,recovery}=await createVault(id,password)
  const encrypted=await protectProfile(id,profile,key)
  const setup=await fetch('http://127.0.0.1:5174/api/vault',{method:'POST',headers:{
    'Content-Type':'application/json','X-Lifolio':'1','X-Account':id,cookie:first.cookie},
    body:JSON.stringify({vault,profile:encrypted,credential,proof:await recoveryProof(recovery)})})
  assert.equal(setup.status,200)
  await call('profile', 200, encrypted, first.cookie, id)
  // Exercise the same profile endpoint with a payload larger than the old 20 KB limit.
  const photo = 'data:image/jpeg;base64,' + Buffer.concat([
    Buffer.from('ffd8ffe000104a46494600010100000100010000','hex'),
    Buffer.alloc(32000), Buffer.from('ffd9','hex')
  ]).toString('base64')
  await call('profile', 413, { ...profile, photo: 'A'.repeat(170000) }, first.cookie, id)
  await call('profile', 200, { ...encrypted, photo }, first.cookie, id)
  assert.equal((await call('me', 200, undefined, first.cookie)).user.photo, photo)
  await call('profile', 200, { ...encrypted, photo: '' }, first.cookie, id)
  assert.equal((await call('me', 200, undefined, first.cookie)).user.photo, '')
  await call('logout', 204, {}, first.cookie)
  await call('me', 401, undefined, first.cookie)
  const second = await call('login', 200, { email, password:credential,remember:false })
  assert.equal((await call('me', 200, undefined, second.cookie)).user.name, 'Updated')
  await call('logout', 204, {}, second.cookie)
})
