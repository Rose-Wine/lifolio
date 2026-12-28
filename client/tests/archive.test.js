import test from 'node:test'
import assert from 'node:assert/strict'
import {activateKey,lock} from '../src/vault.js'
import {hydrate,diff} from '../src/journal.js'
import {createBackup,openBackup,restorePlan,restoreBatches,yearReview,diaryEntries} from '../src/archive.js'

const date='2024-02-29'
const records=[
  {id:'a',type:'Achievement',title:'Award',date,fileKey:'attachment'},
  {id:'b',type:'Memory',title:'Morning tea',date},
  {id:'c',type:'Life event',title:'Graduation',date},
  {id:'d',type:'Steps',steps:100,date},
  {id:'e',type:'Sleep',bedtime:'23:00',wake:'07:00',date},
  {id:'f',type:'Expense',amount:12300,date},
  {id:'g',type:'Milestone',date,completed:date,title:'A finish'},
  {id:'h',type:'Milestone',date,title:'Pending'},
  {id:'i',type:'Monthly goal',month:'2024-06',progress:100},
  {id:'j',type:'Memory',title:'Other year',date:'2025-01-01'},
  {id:'2024-03-02',type:'Reflection',text:'My own words',showOnTimeline:true},
  {id:'2024-02',type:'Budget',amount:15000}
]
const journal=hydrate(records)
test('PDF date range includes reflection-only days and skips private profile events and empty dates',()=>{
  const pages=diaryEntries(journal,date,'2024-03-02',date)
  assert.deepEqual(pages.map(x=>x.day),[date,'2024-03-02'])
  assert.equal(pages[1].reflection,'My own words')
  assert.equal(pages[0].memories.length,1)
  assert.ok(!JSON.stringify(pages).includes('Graduation'))
})

test('year review counts leap days once, only completed milestones and measured sleep',()=>{
  const r=yearReview(journal,'2024','2025-01-01')
  assert.deepEqual([r.days,r.memories,r.reflections,r.finished,r.sleep,r.steps,r.spent],[2,1,1,1,480,100,12300])
  assert.equal(r.months[1].days,1)
  assert.equal(r.months[1].items.length,4)
  assert.equal(r.milestones.length,1)
  assert.equal(yearReview(journal,'2023',date).sleep,null)
})

test('encrypted archive restores missing records and binary files, keeping existing entries',async()=>{
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  activateKey('me',key)
  try{
    const file=await createBackup({id:'me',bio:'Private profile'},journal,async()=>new Blob(['secret attachment']))
    const text=await file.text()
    for(const phrase of ['Private profile','secret attachment','Morning tea','My own words'])assert.ok(!text.includes(phrase))
    const archive=await openBackup('me',file)
    assert.equal(archive.profile.bio,'Private profile')
    const before=hydrate([{...records[1],title:'Edited later',version:2}])
    const plan=restorePlan(before,archive)
    const [batch]=restoreBatches(plan)
    const patch=batch.merge(before)
    const writes=diff(before,patch)
    assert.equal(writes.length,records.length-1)
    assert.ok(!writes.some(w=>w.id==='b'))
    assert.equal(patch.timelineReflections['2024-03-02'],true)
    assert.equal(patch.targets['2024-02'],15000)
    const restored=writes.find(w=>w.id==='a').value.fileKey
    assert.notEqual(restored,'attachment')
    assert.equal(await plan.files.get(restored).text(),'secret attachment')
    assert.equal(restorePlan(patch,archive).count,0)
    await assert.rejects(openBackup('me',file.slice(0,-1)),/damaged/)
    activateKey('other',key)
    await assert.rejects(openBackup('other',file),/different account/)
  }finally{lock()}
})

test('large restores keep dependencies first and do not resend committed batches',()=>{
  const rows=Array.from({length:300},(_,i)=>({type:'Task',id:String(i),date}))
  const plan={records:[...rows,{id:'goal',type:'Monthly goal',month:'2024-02'}],files:new Map()}
  const [first,second]=restoreBatches(plan)
  const before=first.merge(hydrate([]))
  assert.equal(before.goals.length,1)
  before.rows.forEach(r=>r.version=1)
  assert.equal(diff(before,second.merge(before)).length,1)
})
