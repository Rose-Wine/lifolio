import test from 'node:test'
import assert from 'node:assert/strict'
import {changeTask,clearLinks} from '../src/taskLinks.js'
import {timeline} from '../src/timeline.js'

const today='2026-12-22'
const course={title:'Learn MERN',count:111,countTotal:112,progress:99.1,unit:'videos'}
const goal={...course,id:'goal',month:'2026-12',type:'Monthly goal'}
const milestone={...course,id:'course',type:'Milestone',start:'2026-12-01',target:'2027-01-01',date:'2027-01-01'}
const task={type:'Task',id:0,title:'Watch a lesson',date:today,goalId:'goal',milestoneId:'course',status:'Pending'}
const initial={goals:[goal],rows:[milestone,task]}
const check=(db,fields,remove)=>changeTask(db,{...db.rows[1],...fields},today,remove)

test('A task credits both targets once, then reopens them on undo',()=>{
  const done=check(initial,{status:'Completed'})
  assert.equal(done.goals[0].count,112)
  assert.equal(done.rows[0].count,112)
  assert.equal(done.rows[0].completed,today)
  assert.equal(timeline(done,today)[0].title,'Learn MERN')
  const edited=check(done,{title:'Watch a MERN video'})
  const reopened=check(edited,{status:'Pending'})
  assert.equal(reopened.goals[0].count,111)
  assert.equal(reopened.rows[0].count,111)
  assert.equal(reopened.rows[0].completed,'')
  assert.equal(timeline(reopened,today).length,0)
})

test('Changing links transfers progress, deleting reverses it, and moving months unlinks old goal',()=>{
  const db={...initial,goals:[goal,{id:'other',month:goal.month,progress:15}]}
  const done=check(db,{status:'Completed'})
  const moved=check(done,{goalId:'other'})
  assert.deepEqual(moved.goals.map(g=>g.progress),[99.1,16])
  assert.equal(check(moved,{date:'2027-01-01'}).rows[1].goalId,undefined)
  const deleted=check(moved,{},true)
  assert.equal(deleted.rows.length,1)
  assert.equal(deleted.goals[1].progress,15)
  assert.equal(deleted.rows[0].count,111)
  assert.equal(clearLinks(done.rows,'goalId','goal')[1].goalId,undefined)
})

test('Undo cannot subtract a step that was never credited',()=>{
  const done=check(initial,{status:'Completed'})
  const extra=changeTask(done,{...task,id:'extra',status:'Completed'},today)
  const undo=changeTask(extra,{...extra.rows[2],status:'Pending'},today)
  assert.equal(undo.goals[0].count,112)
  assert.equal(undo.rows[0].count,112)
})

test('Timeline orders dated memories, keeps original references and excludes private or unconfirmed entries',()=>{
  const job={type:'Life event',category:'Career',title:'Started a job',date:'2025-08-26'}
  const db={rows:[job,task,milestone,{type:'Event',date:today,status:'Scheduled'},{type:'Expense',date:today}],
    reflections:{[today]:'Course finished','2026-01-01':'Private'},timelineReflections:{[today]:true}}
  const entries=timeline(db,today)
  assert.deepEqual(entries.map(r=>r.title),['Course finished','Started a job'])
  assert.equal(entries[1].record,job)
})
