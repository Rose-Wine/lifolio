import {journalKey,seal,unseal} from './vault.js'
import {diff,flatten,hydrate,identity} from './journal.js'

const activeKey='lifolio.offline.account'
export function trustedAccount(){
  try{return localStorage.getItem(activeKey)}catch{return null}
}
export function lockOffline(){
  try{localStorage.removeItem(activeKey)}catch{}
}

// One transaction per edit: either both the local view and outbox survive, or neither does.
export async function deviceRecord(id,update){
  const key=journalKey(id)
  const stored=await rawRecord(id)
  const current=stored?.box?await unseal(key,[id,'device'],stored.box):stored
  if(!update)return current
  const next=update(current)
  const token=crypto.randomUUID()
  const box=next&&await seal(key,[id,'device'],next)
  // Crypto runs outside IndexedDB transactions. Compare the token inside the write transaction.
  await rawRecord(id,latest=>{
    if(latest?.token!==stored?.token||latest?.revision!==stored?.revision)
      throw new Error('Offline data changed. Reload before continuing.')
    if(!next)return null
    const {id,email,name,vault,privateProfile,photo,loginVersion}=next.user
    return {token,box,user:{id,email,name,vault,privateProfile,photo,loginVersion}}
  })
  return next
}
function rawRecord(id,update){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('lifolio-offline',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('journals')
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const db=open.result
      const tx=db.transaction('journals',update?'readwrite':'readonly')
      const store=tx.objectStore('journals')
      const request=store.get(id)
      let result
      tx.oncomplete=()=>resolve(result)
      tx.onabort=()=>reject(new Error('Device storage unavailable. Check free space and try again.'))
      request.onsuccess=()=>{
        result=request.result
        if(!update)return
        try{
          result=update(result)
          if(result)store.put(result,id)
          else store.delete(id)
        }catch(error){reject(error);tx.abort()}
      }
      db.close()
    }
  })
}

export async function offlineUser(){
  const id=trustedAccount()
  if(!id)return null
  const record=await rawRecord(id)
  return trustedAccount()===id&&record?.user.id===id?record.user:null
}

export function activate(id){
  localStorage.setItem(activeKey,id)
}

export function checkRevision(record,revision){
  if(!record||record.revision!==revision)throw new Error('Another tab changed this journal. Reload to see the latest changes.')
}

export function snapshot(user,journal){
  return {user,journal,revision:crypto.randomUUID(),queue:[]}
}

// Project the same versions as the transactional API. Keep linked records in one batch.
export function enqueue(record,patch){
  const next={...record.journal,...patch}
  const changes=diff(record.journal,next)
  if(!changes.length)return record
  const versions=new Map(changes.map(change=>[identity(change),change.version+1]))
  const journal=hydrate(flatten(next).map(row=>({...row,version:versions.get(identity(row))??record.journal.versions[identity(row)]})))
  const revision=crypto.randomUUID()
  return {...record,revision,journal,queue:[...record.queue,{id:revision,changes}]}
}

export function acknowledge(record,batch){
  if(record?.queue[0]?.id!==batch.id)return record
  return {...record,queue:record.queue.slice(1)}
}

// A dropped response can follow a committed transaction. Never replay its task credits.
export function alreadySaved(batch,rows){
  const remote=new Map(rows.map(row=>[identity(row),row]))
  return batch.changes.every(change=>{
    const row=remote.get(identity(change))
    if(!change.value)return !row
    if(!row||row.version!==change.version+1)return false
    const {type,version,...fields}=row
    const same=(a,b)=>{
      if(a===b)return true
      if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
      return [...new Set([...Object.keys(a),...Object.keys(b)])].every(key=>same(a[key],b[key]))
    }
    return same(fields,change.value)
  })
}

// Resolve all changes touching the same records together. Unrelated edits stay queued.
export function conflictGroup(record,rows){
  const keys=new Set(record.queue[0].changes.map(identity))
  let size
  do{
    size=keys.size
    for(const batch of record.queue){
      if(batch.changes.some(change=>keys.has(identity(change))))
        for(const change of batch.changes)keys.add(identity(change))
    }
  }while(size!==keys.size)
  const affected=row=>keys.has(identity(row))
  const remaining=record.queue.filter(batch=>!batch.changes.some(affected))
  const local=flatten(record.journal)
  const mine=local.filter(affected)
  const cloud=rows.filter(affected)
  const baseline=hydrate([...local.filter(row=>!affected(row)),...cloud])
  const reset={...record,queue:remaining,revision:crypto.randomUUID(),journal:baseline}
  const versions=new Map(cloud.map(row=>[identity(row),row.version]))
  const desired=hydrate([...local.filter(row=>!affected(row)),...mine.map(row=>({...row,version:versions.get(identity(row))}))])
  return {mine,cloud,reset,retry:()=>enqueue(reset,desired)}
}
