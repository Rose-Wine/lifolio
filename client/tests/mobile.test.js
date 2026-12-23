import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const origin='https://lifolio.example'
function worker(fetch){
  let handle
  const self={location:{origin},addEventListener(type,fn){if(type==='fetch')handle=fn}}
  runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),{fetch,self,URL,Response})
  return (path,mode='navigate',method='GET')=>{
    let result
    handle({request:{url:new URL(path,origin).href,mode,method},respondWith(value){result=value}})
    return result
  }
}

test('the installed app leaves API, attachments and other origins alone',()=>{
  const request=worker(()=>assert.fail('unexpected interception'))
  for(const path of ['/api/auth/me','/api/journal','/api/journal/files/a','/theme.js','https://other.example/']){
    assert.equal(request(path),undefined)
  }
  assert.equal(request('/','cors'),undefined)
  assert.equal(request('/','navigate','POST'),undefined)
})

test('launch always requests the current build and only falls back on network failure',async()=>{
  const response=new Response('maintenance',{status:503})
  assert.equal(await worker(async()=>response)('/'),response)
  const offline=await worker(async()=>{throw new Error('Offline')})('/#my-day')
  assert.match(await offline.text(),/Try again/)
  assert.equal(offline.headers.get('cache-control'),'no-store')
})
