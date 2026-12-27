import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const origin='https://lifolio.example'
test('light is the default even on dark devices, and an explicit theme is preserved',()=>{
  const script=readFileSync(new URL('../public/theme.js',import.meta.url),'utf8')
  for(const saved of [null,'light','dark','invalid']){
    const document={documentElement:{dataset:{}}}
    runInNewContext(script,{document,localStorage:{getItem:()=>saved},matchMedia:()=>({matches:true})})
    assert.equal(document.documentElement.dataset.theme,saved==='dark'?'dark':'light')
  }
})
test('public assets finish downloading before the offline worker takes control',async()=>{
  const events={}
  const order=[]
  const self={
    shell:{version:'current',assets:['/','/theme.js']},
    addEventListener(type,handle){events[type]=handle},
    skipWaiting(){order.push('ready')},clients:{claim(){order.push('claim')}}
  }
  const caches={
    open:async name=>({addAll:async paths=>order.push([name,...paths.map(p=>p.path)])}),
    keys:async()=>['other','lifolio-shell-old','lifolio-shell-current'],
    delete:async key=>order.push(key)
  }
  class Request{constructor(path){this.path=path}}
  runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),{self,caches,Request})
  for(const event of ['install','activate']){
    let pending
    events[event]({waitUntil(value){pending=value}})
    await pending
  }
  assert.deepEqual(order,[['lifolio-shell-current','/','/theme.js'],'ready','lifolio-shell-old','claim'])
})

function worker(fetch,page){
  let handle
  const self={location:{origin},addEventListener(type,fn){if(type==='fetch')handle=fn}}
  self.shell={version:'test',assets:['/','/theme.js']}
  const caches={match:async()=>page}
  runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),{fetch,self,URL,Response,caches})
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
  assert.equal(request('/api/journal','cors'),undefined)
  assert.equal(request('/api/auth/me','cors'),undefined)
})

test('launch always requests the current build and only falls back on network failure',async()=>{
  const response=new Response('maintenance',{status:503})
  assert.equal(await worker(async()=>response)('/'),response)
  const offline=await worker(async()=>{throw new Error('Offline')})('/#my-day')
  assert.match(await offline.text(),/Try again/)
  assert.equal(offline.headers.get('cache-control'),'no-store')
  const shell=new Response('Lifolio')
  const cached=worker(async()=>{throw new Error('Offline')},shell)
  assert.equal(await cached('/#my-day'),shell)
  assert.equal(await cached('/theme.js','cors'),shell)
})
