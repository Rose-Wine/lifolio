import {createVault,activateKey,protectProfile} from '../../client/src/vault.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import mongoose from 'mongoose'
import {readConfig} from '../src/config.js'
import {records,parseChanges} from '../src/records.js'
import {User} from '../src/user.js'
import {hydrate,diff,openJournal,persist,readAttachment,importRows} from '../../client/src/journal.js'
import {saveItem,updateRecord,removeItem} from '../../client/src/inventory.js'
import {changeTask} from '../../client/src/taskLinks.js'
import {reportRange,summarize} from '../../client/src/reportData.js'

const date='2026-12-22', month=date.slice(0,7)
const purchase={type:'Belonging',title:'Book',category:'Study',date,acquisition:'Purchased',price:450000}
const goal={id:randomUUID(),type:'Monthly goal',month,title:'Study',count:0,countTotal:112,unit:'videos',progress:0}
const milestone={id:randomUUID(),type:'Milestone',title:'Course',date,start:date,target:date,progress:0,status:'Planned',completed:''}
const local={goals:[goal],rows:[milestone],targets:{[month]:5000000},reflections:{[date]:'A good day.'},timelineReflections:{[date]:true}}
const weekly=reportRange(date,true)

test('weekly and monthly budget keys from Reports pass validation independently',()=>{
  const budget=id=>parseChanges([{type:'Budget',id,version:0,value:{id,amount:150000}}])
  assert.ok(budget(weekly.budgetKey))
  assert.ok(budget(reportRange('2027-01-01',true).budgetKey))
  assert.ok(budget(month))
  for(const invalid of ['2026-00','week-2026-02-30','week-2026-12-22','week-'])assert.equal(budget(invalid),null)
})

test('import preserves existing cloud data and avoids reapplying task credit',()=>{
  const remote=hydrate([{type:'Budget',id:month,amount:2000,version:2}])
  const done=changeTask(local,{type:'Task',title:'Study',date,status:'Completed',goalId:goal.id},date)
  const next=importRows(remote,{...local,...done},date)
  assert.equal(next.goals[0].count,1)
  assert.equal(next.targets[month],2000)
  const batch=diff(remote,next)
  assert.ok(parseChanges(JSON.parse(JSON.stringify(batch))))
  assert.equal(batch.length,4)
  assert.equal(diff(next,importRows(next,local,date)).length,0)
})

test('journal rejects invalid ownership, duplicate writes, amounts and progress',()=>{
  const empty=hydrate([])
  const changes=diff(empty,{...local,rows:saveItem([],purchase,'add')})
  assert.ok(parseChanges(changes))
  assert.equal(parseChanges([...changes,...changes]),null)
  for(const [type,patch] of [['Expense',{amount:0}],['Budget',{amount:0.5}],['Belonging',{acquisition:'Gift'}],
    ['Monthly goal',{count:113}],['Reflection',{userId:randomUUID()}]]){
    const row=changes.find(r=>r.type===type)
    assert.equal(parseChanges([{...row,value:{...row.value,...patch}}]),null)
  }
})

test('Atlas journal, files, atomic purchases, task credits, stale edits and account separation',
  {skip:process.env.TEST_ATLAS!=='yes',timeout:120000},async t=>{
  await mongoose.connect(readConfig(process.env).uri,{dbName:'lifolio',autoCreate:false,autoIndex:false,serverSelectionTimeoutMS:10000})
  const base='http://127.0.0.1:5174'
  const emails=[],cookies=new Map()
  const http=globalThis.fetch
  t.after(async()=>{
    try{
      for(const email of emails){
        const user=await User.findOne({email})
        if(!user)continue
        const names=[...records.values()].map(([name])=>name).concat('attachments')
        for(const name of names)await mongoose.connection.db.collection(name).deleteMany({userId:user._id})
        await User.deleteOne({_id:user._id,email})
        assert.equal(await User.exists({email}),null)
      }
    }finally{await mongoose.disconnect()}
  })
  const credentials=new Map()
  async function register(){
    const email='journal-test-'+randomUUID()+'@example.invalid'
    emails.push(email)
    const credential=crypto.getRandomValues(new Uint8Array(32))
    const password=Buffer.from(credential).toString('base64')
    const response=await http(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json','X-Lifolio':'1'},
      body:JSON.stringify({name:'Journal test',email,password,remember:false})})
    assert.equal(response.status,201)
    const {user}=await response.json()
    credentials.set(user.id,password)
    cookies.set(user.id,response.headers.get('set-cookie').split(';')[0])
    return user.id
  }
  const a=await register(),b=await register()
  // Use the real client request code with a separate cookie jar per test account.
  t.mock.method(globalThis,'fetch',(path,options)=>http(base+path,{...options,headers:{
    ...options.headers,cookie:cookies.get(options.headers['X-Account'])
  }}))
  const keys=new Map()
  for(const id of [a,b]){
    const {key,vault}=await createVault(id,randomUUID())
    keys.set(id,key)
    const profile=await protectProfile(id,{name:'Journal test'},key)
    const setup=await fetch('/api/vault',{method:'POST',headers:{'Content-Type':'application/json','X-Lifolio':'1','X-Account':id},
      body:JSON.stringify({vault,profile,credential:credentials.get(id),proof:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')})})
    assert.equal(setup.status,200)
  }
  activateKey(a,keys.get(a))
  const before=await openJournal(a,date)
  assert.equal(before.rows.length,0)
  const fileKey=randomUUID()
  const file=new Blob(['%PDF-1.7\n%%EOF'],{type:'application/pdf'})
  const award={id:randomUUID(),type:'Achievement',title:'Certificate',date,category:'Study',fileKey,filename:'test.pdf',pdf:true}
  const gift={...purchase,acquisition:'Gift',title:'Pen',giver:'A friend'}
  const rows=saveItem(saveItem([...local.rows,award,
    {id:randomUUID(),type:'Memory',date,title:'Sunny morning'},
    {id:randomUUID(),type:'Life event',date,title:'Graduation',category:'Education'},
    {id:randomUUID(),type:'Event',date,title:'Exam',status:'Scheduled',important:true}
  ],purchase,'add'),gift,'skip')
  const task={type:'Task',title:'Lesson',date,status:'Completed',goalId:goal.id,milestoneId:milestone.id}
  const patch={...local,targets:{...local.targets,[weekly.budgetKey]:950000},...changeTask({...local,rows},task,date),collapsed:true}
  await persist(a,before,patch,new Map([[fileKey,file]]))
  const db=await openJournal(a,date)
  assert.equal(db.goals[0].count,1)
  assert.equal(db.reflections[date],local.reflections[date])
  assert.equal(db.timelineReflections[date],true)
  assert.equal(db.targets[month],5000000)
  assert.equal(summarize(db,weekly,date).target,950000)
  assert.equal(db.collapsed,true)
  assert.equal(db.rows.filter(r=>r.type==='Expense').length,1)
  assert.equal(db.rows.find(r=>r.type==='Milestone').progress,1)
  assert.equal(await (await readAttachment(a,fileKey)).text(),await file.text())
  activateKey(b,keys.get(b))
  const other=await openJournal(b,date)
  assert.deepEqual(other,hydrate([]))
  await assert.rejects(readAttachment(b,fileKey),/not found/)
  await assert.rejects(persist(b,other,{rows:[{...task,id:randomUUID()}]}),/goal or milestone/)
  activateKey(a,keys.get(a))
  const expense=db.rows.find(r=>r.type==='Expense')
  const changed={...expense,amount:600000}
  await assert.rejects(persist(a,db,{rows:db.rows.map(r=>r===expense?changed:r),targets:{[month]:1}}),/purchase price/)
  assert.equal((await openJournal(a,date)).targets[month],5000000)
  const edit={rows:updateRecord(db.rows,changed),targets:{...db.targets,[month]:9000000}}
  await persist(a,db,edit)
  await assert.rejects(persist(a,db,edit),/changed elsewhere/)
  const updated=await openJournal(a,date)
  const item=updated.rows.find(r=>r.id===expense.belongingId)
  assert.equal(item.price,600000)
  assert.equal(updated.targets[month],9000000)
  assert.equal(updated.targets[weekly.budgetKey],950000)
  const undo=changeTask(updated,updated.rows.find(r=>r.type==='Task'),date,true)
  await persist(a,updated,{...undo,rows:removeItem(undo.rows.filter(r=>r.id!==award.id),item.id)})
  const final=await openJournal(a,date)
  assert.equal(final.goals[0].count,0)
  assert.equal(final.rows.find(r=>r.type==='Milestone').progress,0)
  assert.equal(final.rows.find(r=>r.id===expense.id).belongingId,undefined)
  await assert.rejects(readAttachment(a,fileKey),/not found/)
})
