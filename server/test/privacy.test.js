import test from 'node:test'
import assert from 'node:assert/strict'
import {createVault,unlock,activateKey,lock,protect,reveal,protectProfile,revealProfile,seal,unseal} from '../../client/src/vault.js'
import {fetchRows,sendChanges} from '../../client/src/journal.js'
import {parseChanges} from '../src/records.js'
import {vaultSetup,protectedProfile} from '../src/user.js'

const id='owner',pass='a long and unique test phrase',date='2026-12-27'
const secret='Private diary စာအုပ်'
const {vault,key,recovery}=await createVault(id,pass)

test('passphrase and backup independently open the same journal and reject wrong credentials',async()=>{
  assert.ok(vaultSetup.safeParse(vault).success)
  for(const value of [pass,recovery])assert.ok(!JSON.stringify(vault).includes(value))
  const data=await seal(key,[id,'device'],{queue:[secret]})
  for(const [input,backup] of [[pass,false],[recovery,true]]){
    const opened=await unlock(id,vault,input,backup)
    assert.deepEqual(await unseal(opened,[id,'device'],data),{queue:[secret]})
  }
  await assert.rejects(unlock(id,vault,pass+'x'))
  await assert.rejects(unlock('other',vault,recovery,true))
  await assert.rejects(unseal(key,[id,'device'],data.slice(0,17)+(data[17]==='A'?'B':'A')+data.slice(18)))
})

test('profile notes and every journal type round trip through server validation without readable private text',async()=>{
  activateKey(id,key)
  const profile=await protectProfile(id,{name:'Reader',bio:secret,motto:secret,interests:secret,location:secret,occupation:secret})
  assert.ok(!JSON.stringify(profile).includes(secret))
  assert.equal((await revealProfile({id,...protectedProfile.parse(profile)},key)).bio,secret)
  for(const [type,fields] of Object.entries({
    Task:{status:'Pending'},Event:{status:'Scheduled'},Expense:{category:secret,amount:500},
    Belonging:{acquisition:'Gift',price:null,category:secret,giver:secret},
    Memory:{},'Life event':{category:secret},Achievement:{category:secret,fileKey:crypto.randomUUID(),filename:secret},
    Milestone:{status:'Planned',start:date,target:date,progress:0,unit:secret},
    'Monthly goal':{month:date.slice(0,7),progress:0,unit:secret}
  })){
    const value={id:crypto.randomUUID(),title:secret,notes:secret,...fields}
    if(!fields.month)value.date=date
    const stored=await protect(id,type,value)
    assert.ok(!JSON.stringify(stored).includes(secret))
    const change={id:value.id,type,value:stored,version:0}
    const parsed=parseChanges([change])
    assert.ok(parsed,type)
    assert.equal((await reveal(id,{type,...parsed[0].value})).title,secret)
    assert.equal(parseChanges([{...change,value:{...stored,title:secret}}]),null)
    await assert.rejects(reveal(id,{type,...stored,id:'another'}))
  }
})

test('sleep and step measurements remain encrypted through validation',async()=>{
  activateKey(id,key)
  for(const [type,fields] of [['Steps',{steps:54321}],['Sleep',{bedtime:'23:01',wake:'06:05'}]]){
    const value={id:date,date,...fields}
    const stored=await protect(id,type,value)
    for(const field in fields)assert.equal(stored[field],'*')
    const [parsed]=parseChanges([{type,id:date,version:0,value:stored}])
    assert.deepEqual(await reveal(id,{type,...parsed.value}),{type,...value})
    assert.equal(parseChanges([{type,id:date,version:0,value:{...stored,...fields}}]),null)
  }
})

test('legacy reflection migrates once, edits are encrypted before upload, locked writes fail closed',async t=>{
  activateKey(id,key)
  let rows=[{id:date,type:'Reflection',text:secret,showOnTimeline:false,version:1}]
  let posts=0
  t.mock.method(globalThis,'fetch',async(path,{body})=>{
    if(body){
      posts++
      assert.ok(!body.includes(secret))
      const [change]=parseChanges(JSON.parse(body))
      assert.equal(change.version,rows[0].version)
      rows=[{...change.value,type:change.type,version:change.version+1}]
    }
    return Response.json(rows)
  })
  assert.equal((await fetchRows(id))[0].text,secret)
  assert.equal((await fetchRows(id))[0].version,2)
  assert.equal(posts,1)
  const previous=rows[0].sealed
  const update=[{type:'Reflection',id:date,version:2,value:{id:date,text:secret,showOnTimeline:false}}]
  await sendChanges(id,update)
  assert.notEqual(rows[0].sealed,previous)
  lock()
  await assert.rejects(sendChanges(id,update),/Unlock/)
  assert.equal(posts,2)
})
