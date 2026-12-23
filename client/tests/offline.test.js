import test from 'node:test'
import assert from 'node:assert/strict'
import {hydrate} from '../src/journal.js'
import {changeTask} from '../src/taskLinks.js'
import {snapshot,enqueue,acknowledge,alreadySaved,conflictGroup,checkRevision} from '../src/offline.js'

const user={id:'a'}
const date='2026-12-23'
const task={id:'task',type:'Task',title:'Watch lesson',date,status:'Pending'}
const empty=()=>snapshot(user,hydrate([]))

test('a saved task can be changed and deleted offline before its first sync',()=>{
  const first=enqueue(empty(),{rows:[task]})
  const edit=enqueue(first,{rows:[{...task,status:'Completed'}]})
  const last=enqueue(edit,{rows:[]})
  assert.deepEqual(last.queue.map(b=>b.changes[0].version),[0,1,2])
  assert.equal(last.queue[2].changes[0].value,null)
  const ack=acknowledge(last,first.queue[0])
  assert.equal(ack.queue.length,2)
  assert.equal(acknowledge(ack,first.queue[0]),ack)
  assert.throws(()=>checkRevision(last,first.revision))
})

test('offline reflection changes survive serialization including timeline privacy',()=>{
  const first=enqueue(empty(),{reflections:{[date]:'first'}})
  const edit=enqueue(structuredClone(first),{reflections:{[date]:'second'},timelineReflections:{[date]:true}})
  assert.deepEqual(edit.queue[0].changes[0].value,{id:date,text:'first',showOnTimeline:false})
  assert.equal(edit.queue[1].changes[0].version,1)
  assert.equal(edit.queue[1].changes[0].value.showOnTimeline,true)
  assert.equal(edit.journal.reflections[date],'second')
})

test('linked task and progress stay atomic and lost acknowledgements are recognized',()=>{
  const goal={id:'g',type:'Monthly goal',month:'2026-12',version:4,count:1,countTotal:10,progress:10}
  const initial=snapshot(user,hydrate([goal]))
  const edit=enqueue(initial,changeTask(initial.journal,{...task,status:'Completed',goalId:'g'},date))
  const [batch]=edit.queue
  assert.equal(batch.changes.length,2)
  assert.equal(edit.journal.goals[0].count,2)
  const server=JSON.parse(JSON.stringify([...edit.journal.rows,...edit.journal.goals]))
  assert.ok(alreadySaved(batch,server))
  assert.equal(alreadySaved(batch,[server[0],goal]),false)
})

test('review keeps unrelated offline tasks and retries a reflection against the reviewed version only',()=>{
  const first=enqueue(empty(),{reflections:{[date]:'private'}})
  const local=enqueue(first,{rows:[task]})
  const remote=[{type:'Reflection',id:date,text:'elsewhere',version:3,showOnTimeline:false}]
  const review=conflictGroup(local,remote)
  assert.equal(review.reset.journal.reflections[date],'elsewhere')
  assert.equal(review.reset.queue.length,1)
  const retry=review.retry()
  assert.equal(retry.queue[1].changes[0].version,3)
  assert.equal(retry.journal.reflections[date],'private')
  assert.equal(retry.journal.rows[0].title,task.title)
})
