import test from 'node:test'
import assert from 'node:assert/strict'
import {loadPlanner,localJournal,mergePlanner} from '../src/planner.js'
import {changeTask} from '../src/taskLinks.js'
import {highlights} from '../src/data.js'

const date='2026-12-22'
const goal={id:'g',month:'2026-12',countTotal:112,count:5,progress:4.5}
const milestone={id:'m',type:'Milestone',start:date,target:date,progress:10}
const task={type:'Task',id:'t',title:'Lesson',status:'Completed',date,goalId:'g',milestoneId:'m',version:1}
const event={type:'Event',id:'e',date,title:'Exam',important:true,status:'Scheduled',version:1}
const local={goals:[goal],rows:[milestone],reflections:{[date]:'Private'}}

test('remote completions, reloads, edits and deletions apply exactly one local step',()=>{
  const first=mergePlanner(local,[task,event],date)
  assert.equal(first.goals[0].count,6)
  assert.equal(first.rows[0].progress,11)
  const snapshot=localJournal(first)
  assert.deepEqual(snapshot.rows,[first.rows[0]])
  assert.ok(!JSON.stringify(snapshot).includes('Lesson'))
  assert.equal(snapshot.reflections[date],'Private')
  const second=mergePlanner(snapshot,[{...task,title:'Renamed'},event],date)
  assert.equal(second.goals[0].count,6)
  assert.equal(second.rows[0].progress,11)
  assert.deepEqual(highlights(second.rows,date),[event])
  const removed=mergePlanner(localJournal(second),[],date)
  assert.equal(removed.goals[0].count,5)
  assert.equal(removed.rows[0].progress,10)
})

test('a second device can edit a task without erasing its external links',()=>{
  const other={rows:[task],goals:[]}
  const edited=changeTask(other,{...task,title:'Changed'},date)
  assert.equal(edited.rows[0].goalId,'g')
  assert.equal(edited.rows[0].milestoneId,'m')
})

test('resuming a partially completed import keeps server changes and skips unrelated records',async t=>{
  const done=changeTask(local,{...task,version:undefined},date)
  const saved={...done.rows[1],version:2,title:'New title'}
  const requests=[]
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(init.headers['X-Account'],'account')
    requests.push(init.method+' '+url)
    if(init.method==='POST'){
      const body=JSON.parse(init.body)
      assert.equal(body.id,event.id)
      return Response.json({...body,version:1})
    }
    return Response.json(url==='/api/tasks'?[saved]:[])
  })
  const result=await loadPlanner('account',{...done,rows:[...done.rows,{...event,version:undefined}]},date)
  assert.deepEqual(requests,['GET /api/tasks','GET /api/events','POST /api/events'])
  assert.equal(result.goals[0].count,6)
  assert.equal(result.rows[1].title,'New title')
  assert.equal(result.rows[2].version,1)
})

test('legacy validation errors leave the original entry available locally',async t=>{
  const legacy={...event,version:undefined,notes:'X'.repeat(3001)}
  t.mock.method(globalThis,'fetch',async (url,init)=>init.method==='POST'
    ?Response.json({error:'Check notes'},{status:400}):Response.json([]))
  const result=await loadPlanner('account',{...local,rows:[legacy]},date)
  assert.deepEqual(localJournal(result).rows,[legacy])
})
