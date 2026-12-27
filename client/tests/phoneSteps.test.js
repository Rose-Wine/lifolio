import test from 'node:test'
import assert from 'node:assert/strict'
import {mergePhoneSteps} from '../src/phoneSteps.js'
import {activityRows} from '../src/activity.js'
import {activateKey,lock,protect,reveal} from '../src/vault.js'
import {diff,hydrate} from '../src/journal.js'

const date='2026-03-03'
test('daily totals replace earlier imports without accumulating or changing sleep',()=>{
  const sleep=activityRows([],'Sleep',date,{bedtime:'23:00',wake:'06:30'})
  const first=mergePhoneSteps(sleep,{[date]:100},date,date)
  assert.equal(mergePhoneSteps(first,{[date]:100},date,date),first)
  const next=mergePhoneSteps(first,{[date]:130},date,date)
  assert.deepEqual(next,[...sleep,{type:'Steps',id:date,date,steps:130,phoneSteps:true}])
  const manual=activityRows(next,'Steps',date,{steps:0})
  assert.equal(mergePhoneSteps(manual,{[date]:200},date,date),manual)
})

test('catch-up accepts only valid counts in the last 28 days since opt-in',()=>{
  const totals={'2026-02-03':9,'2026-02-04':8,'2026-02-05':-1,'2026-02-06':0.5,'2026-02-07':null,[date]:12,'2026-03-04':50}
  assert.deepEqual(mergePhoneSteps([],totals,'2026-01-01',date).map(r=>r.steps),[8,12])
  assert.deepEqual(mergePhoneSteps([],totals,date,date).map(r=>r.steps),[12])
})

test('sync preserves the version and encrypts the phone marker and count',async()=>{
  const before=hydrate([{type:'Steps',id:date,date,version:3,steps:100,phoneSteps:true}])
  const rows=mergePhoneSteps(before.rows,{[date]:420},date,date)
  const [change]=diff(before,{rows})
  assert.equal(change.version,3)
  activateKey('test',await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']))
  try{
    const stored=await protect('test','Steps',change.value)
    assert.equal(stored.steps,'*')
    assert.equal('phoneSteps' in stored,false)
    assert.deepEqual(await reveal('test',{type:'Steps',...stored}),rows[0])
  }finally{lock()}
})
