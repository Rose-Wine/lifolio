import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { readConfig } from '../src/config.js'
import { User } from '../src/user.js'
import { Task, Event, taskFields, eventFields } from '../src/planner.js'

const date='2026-12-22'
const task={id:randomUUID(),title:'Read a chapter',date,time:'15:30',status:'Pending'}
const event={id:randomUUID(),title:'Exam',date,status:'Scheduled',important:true}

test('planner validates dates, statuses, ownership and credit fields',()=>{
  assert.ok(taskFields.safeParse(task).success)
  assert.ok(eventFields.safeParse(event).success)
  for(const change of [{date:'2026-02-29'},{time:'24:10'},{status:'Scheduled'},{userId:randomUUID()},
    {title:'  '},{goalIdCredit:{amount:1,counting:true}},{goalId:'bad'}]){
    assert.ok(!taskFields.safeParse({...task,...change}).success)
  }
  assert.ok(!eventFields.safeParse({...event,important:'false'}).success)
})

test('Atlas rejects obsolete plaintext planner endpoints and mismatched accounts', {skip:process.env.TEST_ATLAS!=='yes'},async t=>{
  const {uri}=readConfig(process.env)
  await mongoose.connect(uri,{dbName:'lifolio',autoCreate:false,autoIndex:false,serverSelectionTimeoutMS:10000})
  const emails=[]
  t.after(async()=>{
    try{
      for(const email of emails){
        const user=await User.findOne({email})
        if(!user)continue
        await Task.deleteOne({userId:user._id,id:task.id})
        await Event.deleteOne({userId:user._id,id:event.id})
        await User.deleteOne({_id:user._id,email})
        assert.equal(await User.exists({email}),null)
      }
    } finally { await mongoose.disconnect() }
  })
  const base='http://127.0.0.1:5174/api/'
  async function account(){
    const email=randomUUID()+'@example.invalid'
    emails.push(email)
    const response=await fetch(base+'auth/register',{method:'POST',headers:{'Content-Type':'application/json','X-Lifolio':'1'},
      body:JSON.stringify({email,name:'Planner test',password:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'),remember:false})})
    assert.equal(response.status,201)
    const {user}=await response.json()
    return {cookie:response.headers.get('set-cookie').split(';')[0],'X-Account':user.id}
  }
  async function call(auth,path,status,method='GET',body,version=1){
    const res=await fetch(base+path,{method,headers:{...auth,'Content-Type':'application/json','X-Lifolio':'1','X-Version':String(version)},
      body:JSON.stringify(body)})
    assert.equal(res.status,status,method+' '+path)
    if(status!==204)return res.json()
  }
  const a=await account(), b=await account()
  await call({},'tasks',401)
  await call({...a,'X-Account':b['X-Account']},'events',401)
  await call(a,'tasks',409,'POST',task)
  await call(a,'events',409,'POST',event)
  await call(a,'tasks/'+task.id,409,'PUT',task)
  await call(a,'auth/logout',204,'POST',{})
  await call(a,'events',401)
})
