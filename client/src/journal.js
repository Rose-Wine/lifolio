import {protect,reveal,journalKey} from './vault.js'
import {isPlan,mergePlanner} from './planner.js'

export const identity=row=>row.type+':'+row.id
const index=rows=>new Map(rows.map(row=>[identity(row),row]))
const headers=account=>({'X-Lifolio':'1','X-Account':account})

async function api(account,path='',body){
  const file=body instanceof Blob
  const response=await fetch('/api/journal'+path,{
    method:body?'POST':'GET',
    headers:{...headers(account),'Content-Type':file?'application/octet-stream':'application/json'},
    body:file?body:JSON.stringify(body),signal:AbortSignal.timeout(60000)
  }).catch(()=>null)
  if(response?.status===204)return
  if(response?.ok&&path)return response.blob()
  const result=response&&await response.json().catch(()=>null)
  if(!response?.ok||!result)throw Object.assign(new Error(result?.error||'Could not reach your journal. Reload to check your changes.'),{status:response?.status||0})
  return result
}

export const readAttachment=(account,id)=>api(account,'/files/'+id)
export async function sendChanges(account,changes){
  journalKey(account)
  const encrypted=await Promise.all(changes.map(async change=>({...change,
    value:change.value&&await protect(account,change.type,change.value)})))
  const saved=await api(account,'',encrypted)
  return Promise.all(saved.map(row=>row&&reveal(account,row)))
}

export async function fetchRows(account){
  journalKey(account)
  const rows=await api(account)
  const result=[]
  let batch=[],size=0
  async function flush(){
    if(batch.length)result.push(...await sendChanges(account,batch))
    batch=[]
    size=0
  }
  // Existing entries are converted on the user's device. Each batch can resume after interruption.
  for(const row of rows){
    if(row.sealed){
      result.push(await reveal(account,row))
      continue
    }
    const {type,version,...value}=row
    const length=JSON.stringify(value).length
    if(size+length>1000000||batch.length>=250)await flush()
    batch.push({type,id:row.id,version,value})
    size+=length
  }
  await flush()
  return result
}

function legacyFile(account,id){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('lifolio-keepsakes-'+account)
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const db=open.result
      if(!db.objectStoreNames.contains('files')){db.close();resolve(null);return}
      const request=db.transaction('files').objectStore('files').get(id)
      request.onsuccess=()=>resolve(request.result)
      request.onerror=()=>reject(request.error)
      db.close()
    }
  })
}

// Convert between the UI's date-keyed maps and individually versioned records.
export function hydrate(records){
  const state={rows:[],goals:[],targets:{},reflections:{},timelineReflections:{},versions:{},currency:'MMK'}
  for(const row of records){
    const {type,id,version}=row
    if(type==='Monthly goal')state.goals.push(row)
    else if(type==='Budget')state.targets[id]=row.amount
    else if(type==='Preference')state.collapsed=row.collapsed
    else if(type==='Reflection'){
      state.reflections[id]=row.text
      state.timelineReflections[id]=row.showOnTimeline
    }else state.rows.push(row)
    state.versions[identity(row)]=version
  }
  return state
}

export function flatten(state){
  const rows=[...state.rows,...(state.goals||[])]
  for(const [id,amount] of Object.entries(state.targets||{}))rows.push({type:'Budget',id,amount})
  for(const [id,text] of Object.entries(state.reflections||{}))
    rows.push({type:'Reflection',id,text,showOnTimeline:!!state.timelineReflections?.[id]})
  if(state.collapsed!=null)rows.push({type:'Preference',id:'sidebar',collapsed:state.collapsed})
  return rows
}

export function diff(before,after){
  const previous=index(flatten(before))
  const changes=[]
  for(const row of flatten(after)){
    const key=identity(row)
    const old=previous.get(key)
    previous.delete(key)
    if(old===row||old&&JSON.stringify(old)===JSON.stringify(row))continue
    const {type,version,...value}=row
    changes.push({type,id:row.id,version:before.versions[key]??0,value})
  }
  for(const [key,{type,id}] of previous)changes.push({type,id,version:before.versions[key],value:null})
  return changes
}

export async function persist(account,before,patch,files=new Map()){
  const next={...before,...patch}
  const changes=diff(before,next)
  if(!changes.length)return before
  for(const [id,file] of files){
    if(file.size>10*1024*1024)throw new Error('Choose an attachment of 10 MB or less.')
    await api(account,'/files/'+id,file)
  }
  const saved=await sendChanges(account,changes)
  const versions=index(saved.filter(Boolean))
  return hydrate(flatten(next).map(row=>versions.get(identity(row))??{...row,version:before.versions[identity(row)]}))
}

export function importRows(remote,local,today){
  const known=index(flatten(remote))
  const missing=local.rows.filter(r=>isPlan(r)&&!known.has(identity(r)))
  const reconciled=mergePlanner(local,[...remote.rows.filter(isPlan),...missing],today)
  // Old local credits may have been applied while goals lived in one browser.
  const additions=flatten(reconciled).filter(r=>!known.has(identity(r)))
  const rows=flatten(remote).map(row=>{
    if(row.type!=='Task')return row
    const task=reconciled.rows.find(r=>r.type==='Task'&&r.id===row.id)
    let result=row
    for(const field of ['goalId','milestoneId']){
      if(row[field]&&additions.some(r=>r.id===row[field]))result={...result,[field+'Credit']:task[field+'Credit']}
    }
    return result
  })
  return hydrate([...rows,...additions])
}

export async function openJournal(account,today){
  const remote=hydrate(await fetchRows(account))
  const key='lifolio.journal.'+account
  let source
  try{
    if(localStorage.getItem(key+'.imported'))return remote
    source=localStorage.getItem(key)
  }catch{return remote}
  if(!source)return remote
  try{
    const next=importRows(remote,JSON.parse(source),today)
    const files=new Map()
    for(const {value} of diff(remote,next)){
      if(!value?.fileKey)continue
      const file=await legacyFile(account,value.fileKey)
      if(!file)throw new Error('A local attachment is missing.')
      // Use a fresh upload ID so an interrupted migration can be retried.
      const row=next.rows.find(r=>r.fileKey===value.fileKey)
      row.fileKey=crypto.randomUUID()
      files.set(row.fileKey,file)
    }
    const result=await persist(account,remote,next,files)
    localStorage.setItem(key+'.imported','yes')
    localStorage.removeItem(key)
    return result
  }catch(error){
    return {...remote,importWarning:'Browser import incomplete. Your originals are still in this browser. '+error.message}
  }
}
