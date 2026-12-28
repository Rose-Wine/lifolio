import {flatten,hydrate,identity,readAttachment} from './journal.js'
import {journalKey,seal,unseal} from './vault.js'
import {activitySummary,sleepMinutes} from './activity.js'
import {summarize} from './reportData.js'

const diaryTypes=new Set(['Task','Event','Expense','Belonging','Steps','Sleep','Memory','Achievement','Milestone'])
export function diaryEntries(db,start,end,today){
  const days=new Map()
  function include(day){
    if(!days.has(day))days.set(day,[])
    return days.get(day)
  }
  for(const row of db.rows){
    if(diaryTypes.has(row.type)&&row.date>=start&&row.date<=end)include(row.date).push(row)
  }
  for(const [date,text] of Object.entries(db.reflections)){
    if(date>=start&&date<=end&&text.trim())include(date)
  }
  return [...days].sort(([a],[b])=>a.localeCompare(b)).map(([day,rows])=>{
    rows.sort((a,b)=>(a.time||'').localeCompare(b.time||''))
    const list=type=>rows.filter(r=>r.type===type)
    return {day,today,reflection:db.reflections[day],tasks:list('Task'),events:list('Event'),
      expenses:list('Expense'),belongings:list('Belonging'),memories:list('Memory'),
      keepsakes:rows.filter(r=>['Achievement','Milestone'].includes(r.type)),
      activity:activitySummary(list('Sleep')[0],list('Steps')[0]?.steps)}
  })
}

export function yearReview(db,year,today){
  const start=year+'-01-01',end=year+'-12-31'
  const summary=summarize(db,{start,end},today)
  const rows=db.rows.filter(r=>r.date>=start&&r.date<=end)
  const nights=rows.filter(r=>r.type==='Sleep').map(r=>sleepMinutes(r.bedtime,r.wake)).filter(Boolean)
  const walks=rows.filter(r=>r.type==='Steps')
  const months=Array.from({length:12},(_,i)=>({month:year+'-'+String(i+1).padStart(2,'0'),items:[],days:0}))
  const dates=new Set(rows.filter(r=>r.type!=='Milestone'||r.completed).map(r=>r.date))
  for(const [day,text] of Object.entries(db.reflections))if(day>=start&&day<=end&&text.trim())dates.add(day)
  for(const date of dates)months[Number(date.slice(5,7))-1].days++
  for(const row of rows){
    if(['Memory','Life event','Achievement'].includes(row.type)||row.type==='Milestone'&&row.completed)
      months[Number(row.date.slice(5,7))-1].items.push(row)
  }
  for(const month of months)month.items.sort((a,b)=>a.date.localeCompare(b.date))
  const goals=db.goals.filter(g=>g.month.slice(0,4)===year)
  return {...summary,months,days:dates.size,goals:goals.length,finished:goals.filter(g=>g.progress===100).length,
    steps:walks.length?walks.reduce((sum,r)=>sum+r.steps,0):null,
    sleep:nights.length?Math.round(nights.reduce((a,b)=>a+b,0)/nights.length):null}
}

const encoder=new TextEncoder()
const profileKeys=['name','photo','motto','bio','location','occupation','interests']
const invalid='This backup is incomplete, damaged or belongs to a different account.'
const context=(id,nonce,file)=>encoder.encode(JSON.stringify(['lifolio-file-v1',id,nonce,file]))
// A sealed manifest describes the following independently authenticated binary attachments.
export async function createBackup(user,journal,read=readAttachment){
  const id=user.id,key=journalKey(id),nonce=crypto.randomUUID()
  const records=flatten(journal)
  const profile=Object.fromEntries(profileKeys.map(k=>[k,user[k]??'']))
  const files=[],parts=[]
  for(const row of records){
    if(!row.fileKey)continue
    const data=await read(id,row.fileKey)
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:context(id,nonce,row.fileKey)},key,await data.arrayBuffer())
    files.push({key:row.fileKey,size:cipher.byteLength,iv:[...iv]})
    parts.push(cipher)
  }
  const manifest=await seal(key,[id,'archive',1],{created:new Date().toISOString(),nonce,records,profile,files})
  return new Blob(['LIFOLIO1',String(manifest.length).padStart(10,'0'),manifest,...parts],{type:'application/octet-stream'})
}

export async function openBackup(id,blob){
  const key=journalKey(id)
  try{
    const header=await blob.slice(0,18).text()
    if(!/^LIFOLIO1\d{10}$/.test(header))throw Error()
    let offset=18+Number(header.slice(8))
    if(offset>blob.size)throw Error()
    const data=await unseal(key,[id,'archive',1],await blob.slice(18,offset).text())
    const files=new Map()
    for(const file of data.files){
      const raw=await blob.slice(offset,offset+file.size).arrayBuffer()
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(file.iv),
        additionalData:context(id,data.nonce,file.key)},key,raw)
      files.set(file.key,new Blob([plain]))
      offset+=file.size
    }
    if(offset!==blob.size||data.records.some(r=>r.fileKey&&!files.has(r.fileKey)))throw Error()
    return {...data,files}
  }catch{throw new Error(invalid)}
}

export function restorePlan(current,archive){
  const existing=flatten(current)
  const known=new Set(existing.map(identity))
  const additions=archive.records.filter(row=>!known.has(identity(row)))
  const files=new Map()
  const records=additions.map(row=>{
    if(!row.fileKey)return row
    const fileKey=crypto.randomUUID()
    files.set(fileKey,archive.files.get(row.fileKey))
    return {...row,fileKey}
  })
  return {count:records.length,skipped:archive.records.length-records.length,files,records}
}

// Insert goals and purchases before their dependent tasks and expenses. Leave room
// for the server's encryption envelope and request limits even for long reflections.
export function* restoreBatches(plan){
  const priority=r=>['Monthly goal','Milestone','Belonging'].includes(r.type)?0:1
  const rows=[...plan.records].sort((a,b)=>priority(a)-priority(b))
  const group=(records,files)=>({files,merge:current=>hydrate([...flatten(current),...records])})
  let size=0,batch=[],files=new Map()
  for(const row of rows){
    const bytes=encoder.encode(JSON.stringify(row)).length
    if(batch.length&&(batch.length>=300||size+bytes>3000000)){
      yield group(batch,files)
      batch=[];size=0;files=new Map()
    }
    size+=bytes
    batch.push(row)
    if(row.fileKey)files.set(row.fileKey,plan.files.get(row.fileKey))
  }
  if(batch.length)yield group(batch,files)
}
