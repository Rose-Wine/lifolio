import express from 'express'
import mongoose from 'mongoose'
import { z } from 'zod'
import { records, parseChanges } from './records.js'

const collection=name=>mongoose.connection.db.collection(name)
const files=()=>collection('attachments')
const owner=req=>new mongoose.Types.ObjectId(req.owner)
const conflict='This record changed elsewhere. Reload before saving again.'
function fail(message,status=400){throw Object.assign(new Error(message),{publicStatus:status})}

export async function indexJournal(){
  for(const [type,[name]] of records){
    if(type==='Task'||type==='Event')continue
    await collection(name).createIndex({userId:1,id:1},{unique:true})
    if(!['Budget','Reflection','Preference'].includes(type)){
      await collection(name).createIndex(type==='Monthly goal'?{userId:1,month:1}:{userId:1,date:1})
    }
  }
  await collection('expenses').createIndex({userId:1,belongingId:1},
    {unique:true,partialFilterExpression:{belongingId:{$type:'string'}}})
  await files().createIndex({userId:1,id:1},{unique:true})
  await files().createIndex({expiresAt:1},{expireAfterSeconds:0})
}

export const journal=express.Router()
const projection={_id:0,userId:0,createdAt:0,updatedAt:0}
journal.get('/',async(req,res)=>{
  const userId=owner(req)
  const lists=await Promise.all([...records].map(async([type,[name]])=>{
    const rows=await collection(name).find({userId},{projection}).sort({createdAt:1,_id:1}).toArray()
    return rows.map(row=>({...row,type}))
  }))
  res.json(lists.flat())
})

function fileType(data){
  if(data.subarray(0,8).toString('hex')==='89504e470d0a1a0a')return 'image/png'
  if(data.subarray(0,3).toString('hex')==='ffd8ff')return 'image/jpeg'
  if(data.toString('latin1',0,4)==='RIFF'&&data.toString('latin1',8,12)==='WEBP')return 'image/webp'
  if(data.toString('latin1',0,5)==='%PDF-')return 'application/pdf'
}

// A pending upload expires unless a record claims it in a successful transaction.
journal.post('/files/:id',express.raw({type:'application/octet-stream',limit:'10mb',inflate:false}),async(req,res)=>{
  const {id}=req.params
  const mime=Buffer.isBuffer(req.body)&&fileType(req.body)
  if(!z.uuid().safeParse(id).success||!mime)fail('Choose a JPEG, PNG, WebP or PDF file.')
  const userId=owner(req)
  await files().insertOne({userId,id,mime,data:req.body,expiresAt:new Date(Date.now()+86400000)})
  res.sendStatus(204)
})

journal.get('/files/:id',async(req,res)=>{
  const file=await files().findOne({userId:owner(req),id:req.params.id,expiresAt:{$exists:false}},{promoteBuffers:true})
  if(!file)fail('File not found.',404)
  res.set({'Content-Type':file.mime,'Content-Disposition':'attachment','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; sandbox"}).send(file.data)
})

async function applyChanges(userId,changes,session){
  // Serialize related writes per owner, including concurrent link and unlink requests.
  const account=await collection('users').findOneAndUpdate({_id:userId},{$inc:{journalRevision:1}},
    {session,projection:{vault:1},includeResultMetadata:false})
  if(!account)fail('Please log in again.',401)
  if(!account.vault||changes.some(({value})=>value&&!value.sealed))
    fail('Reload Lifolio to unlock your private journal.',409)
  const items=new Set()
  const targets=[]
  const links=[]
  for(const {type,id,version,value} of changes){
    const model=collection(records.get(type)[0])
    const filter={userId,id,version}
    const old=version?await model.findOne(filter,{session}):null
    if(version&&!old)fail(conflict,409)
    if(type==='Belonging')items.add(id)
    if(value?.belongingId)items.add(value.belongingId)
    if(type==='Task'&&value){
      for(const field of ['goalId','milestoneId']){
        // Previously linked tasks may predate the import of their goal on another device.
        if(value[field]&&(value[field]!==old?.[field]||value.date!==old.date))links.push([field,value])
      }
    }
    if(old?.fileKey!==value?.fileKey){
      if(value?.fileKey){
        const claim={userId,id:value.fileKey,expiresAt:{$gt:new Date()},
          mime:value.pdf?'application/pdf':{$in:['image/jpeg','image/png','image/webp']}}
        const result=await files().updateOne(claim,{$unset:{expiresAt:1}},{session})
        if(!result.matchedCount)fail('Upload the attachment again before saving.')
      }
      if(old?.fileKey)await files().deleteOne({userId,id:old.fileKey},{session})
    }
    if(!value){
      await model.deleteOne(filter,{session})
      if(type==='Monthly goal'||type==='Milestone')targets.push([type==='Milestone'?'milestoneId':'goalId',id])
    }else{
      const now=new Date()
      const doc={...value,userId,version:version+1,createdAt:old?.createdAt??now,updatedAt:now}
      if(old)await model.replaceOne(filter,doc,{session})
      else await model.insertOne(doc,{session})
    }
  }
  for(const id of items){
    const expense=await collection('expenses').findOne({userId,belongingId:id},{session})
    if(!expense)continue
    const item=await collection('belongings').findOne({userId,id},{session})
    if(item?.acquisition!=='Purchased'||item.price!==expense.amount||item.date!==expense.date)
      fail('Linked expenses must match the purchase price and date. Reload and try again.',409)
  }
  for(const [field,id] of targets){
    if(await collection('tasks').findOne({userId,[field]:id},{session}))fail(conflict,409)
  }
  for(const [field,task] of links){
    const goal=field==='goalId'
    const match=goal?{month:task.date.slice(0,7)}:{start:{$lte:task.date}}
    const target=await collection(goal?'monthlygoals':'milestones').findOne({userId,id:task[field],...match},{session})
    if(!target)fail('Choose a goal or milestone available for this date.',409)
  }
}

journal.post('/',express.json({limit:'8mb'}),async(req,res)=>{
  const changes=parseChanges(req.body)
  if(!changes)fail('Check the fields, dates, amounts and progress before saving.')
  await mongoose.connection.transaction(session=>applyChanges(owner(req),changes,session))
  res.json(changes.map(({type,version,value})=>value&&{...value,type,version:version+1}))
})

journal.use((err,req,res,next)=>{
  if(err.publicStatus)return res.status(err.publicStatus).json({error:err.message})
  if(err.code===11000)return res.status(409).json({error:conflict})
  if(err.status===413)return res.status(413).json({error:'This upload is too large. Files can be up to 10 MB.'})
  if(err.status===400)return res.status(400).json({error:'Invalid request.'})
  res.status(503).json({error:'Could not confirm your journal changes. Reload to check before retrying.'})
})
