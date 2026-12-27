import {test} from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {authRouter} from '../src/auth.js'
import {signIn} from '../../client/src/signIn.js'
import {seal,unseal,recoveryProof,loginCredential} from '../../client/src/vault.js'
import argon2 from 'argon2'

function accounts(initial){
  let row=initial
  function matches(filter){
    return row&&Object.entries(filter).every(([key,value])=>{
      if(key==='sessions')return row.sessions.includes(value)
      const field=key==='_id'?row.id:key.split('.').reduce((obj,name)=>obj?.[name],row)
      if(value?.$exists!==undefined)return (field!==undefined)===value.$exists
      if(value?.$ne!==undefined)return field!==value.$ne
      return field===value
    })
  }
  return {
    create(data){return row={...data,id:randomUUID(),motto:'Welcome'}},
    exists:matches,
    findOne(filter){
      const found=Promise.resolve(matches(filter)?row:null)
      found.select=()=>found
      return found
    },
    findOneAndUpdate(filter,updates){
      if(!matches(filter))return null
      Object.assign(row,updates.$set)
      if(updates.$push)row.sessions.push(...updates.$push.sessions.$each)
      return row
    }
  }
}

async function fixture(t,initial){
  const app=express()
  app.use('/api',await authRouter({secret:randomUUID(),users:accounts(initial)}))
  const server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port
  const realFetch=globalThis.fetch
  let cookie=''
  const payloads=[]
  t.mock.method(globalThis,'fetch',async(path,opts)=>{
    payloads.push(opts.body)
    const response=await realFetch(base+path,{...opts,headers:{...opts.headers,cookie}})
    cookie=response.headers.get('set-cookie')||cookie
    return response
  })
  async function request(path,body){
    const response=await fetch('/api/auth/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Lifolio':'1'},body:JSON.stringify(body)})
    const data=await response.json()
    if(!response.ok)throw new Error(response.status+' '+data.error)
    return data.user
  }
  return {request,payloads,cookie:()=>cookie}
}

test('one password, separate login proof, session duration and single-use recovery preserve writing',async t=>{
  const {request,payloads,cookie}=await fixture(t)
  const email='Read@example.org',password=randomUUID(),next=randomUUID()
  const registered=await signIn(request,'register',{email,password,name:'Reader'},true)
  assert.match(cookie(),/Max-Age=2592000/)
  const box=await seal(registered.key,['journal'],'private text')
  const logged=await signIn(request,'login',{email:email.toLowerCase(),password},false)
  assert.doesNotMatch(cookie(),/Max-Age/)
  assert.equal(await unseal(logged.key,['journal'],box),'private text')
  const proof=await loginCredential(email,password)
  await assert.rejects(signIn(request,'login',{email,password:proof},false))
  const recovery=registered.recovery
  const reset=await signIn(request,'recover',{email,password:next,recovery},false)
  assert.notEqual(recovery,reset.recovery)
  assert.equal(await unseal(reset.key,['journal'],box),'private text')
  await assert.rejects(request('recover',{email,proof:await recoveryProof(recovery)}),/401/)
  await assert.rejects(signIn(request,'login',{email,password},false),/401/)
  const again=await signIn(request,'login',{email,password:next},false)
  assert.equal(await unseal(again.key,['journal'],box),'private text')
  for(const secret of [password,recovery,next,reset.recovery])assert.ok(!payloads.join('').includes(secret))
})

test('legacy accounts verify the previous password once before upgrading',async t=>{
  const email='legacy@example.org',password=randomUUID()
  const {request}=await fixture(t,{email,name:'Reader',id:randomUUID(),sessions:[],passwordHash:await argon2.hash(password)})
  await assert.rejects(signIn(request,'login',{email,password},false),/409/)
  const upgraded=await signIn(request,'login',{email,password},false,true)
  assert.ok(upgraded.recovery)
  const next=await signIn(request,'login',{email,password},false)
  assert.equal(next.user.vault.wrapped,upgraded.user.vault.wrapped)
})
