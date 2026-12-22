import {changeTask} from './taskLinks.js'

const paths={Task:'tasks',Event:'events'}
export const isPlan=row=>row.type==='Task'||row.type==='Event'

async function request(account,path,method='GET',body,version){
  const headers={'X-Account':account,'X-Lifolio':'1','Content-Type':'application/json'}
  if(version)headers['X-Version']=String(version)
  const response=await fetch('/api/'+path,{method,headers,body:JSON.stringify(body),signal:AbortSignal.timeout(20000)})
    .catch(()=>null)
  if(response?.status===204)return
  const data=response&&await response.json().catch(()=>null)
  if(!response?.ok||!data){
    const error=new Error(data?.error||'Could not confirm the change. Check your connection and reload.')
    error.status=response?.status
    throw error
  }
  return data
}

export async function writePlan(account,row,remove=false){
  const {type,version,...body}=row
  const path=paths[type]+(version?'/'+row.id:'')
  if(remove)return request(account,path,'DELETE',{},version)
  const saved=await request(account,path,version?'PUT':'POST',body,version)
  return {...saved,type}
}

export const unlink=(account,field,id)=>request(account,'tasks/unlink','POST',{field,id})

// Keep only the progress applied to browser-local targets. Never cache planner content.
function credits(rows){
  return rows.filter(r=>r.type==='Task'&&r.status==='Completed'&&(r.goalId||r.milestoneId))
    .map(({id,goalId,milestoneId,goalIdCredit,milestoneIdCredit})=>
      ({type:'Task',id,status:'Completed',goalId,milestoneId,goalIdCredit,milestoneIdCredit}))
}

export function localJournal(journal){
  return {...journal,rows:journal.rows.filter(r=>!isPlan(r)||!r.version),applied:credits(journal.rows)}
}

export function mergePlanner(local,plans,today){
  const previous=new Map((local.applied??credits(local.rows)).map(r=>[r.id,r]))
  const completed=new Map(credits(plans).map(r=>[r.id,r]))
  let db={rows:local.rows.filter(r=>!isPlan(r)),goals:local.goals||[]}
  // Reverse removed links first, so a capped target can accept replacement steps.
  for(const old of previous.values()){
    const current=completed.get(old.id)
    if(current?.goalId===old.goalId&&current?.milestoneId===old.milestoneId)continue
    const removed={...old,date:today}
    for(const field of ['goalId','milestoneId'])if(current?.[field]===old[field])delete removed[field]
    db=changeTask({...db,rows:[...db.rows,removed]},removed,today,true)
  }
  const rows=plans.map(row=>{
    if(!completed.has(row.id))return row
    const old=previous.get(row.id)
    const pending={...row}
    for(const field of ['goalId','milestoneId']){
      if(old?.[field]===row[field])delete pending[field]
    }
    let applied
    if(pending.goalId||pending.milestoneId){
      db=changeTask(db,pending,today)
      applied=db.rows.pop()
    }
    const result={...row}
    for(const field of ['goalId','milestoneId']){
      if(!row[field])continue
      const key=field+'Credit'
      if(old?.[field]===row[field])result[key]=old[key]
      else if(applied?.[field])result[key]=applied[key]
    }
    return result
  })
  return {...local,...db,rows:[...db.rows,...rows]}
}

export async function loadPlanner(account,local,today){
  const plans=(await Promise.all(Object.entries(paths).map(async ([type,path])=>
    (await request(account,path)).map(row=>({...row,type}))))).flat()
  // Only import the current account's pre-sync rows. Stable UUIDs make retries safe.
  const known=new Set(plans.map(row=>row.id))
  for(const row of local.rows.filter(isPlan)){
    if(known.has(row.id))continue
    try{plans.push(await writePlan(account,row))}
    catch(error){
      // Keep an older record editable if it exceeds a new validation limit.
      if(![400,413].includes(error.status))throw error
      plans.push(row)
    }
  }
  return mergePlanner(local,plans,today)
}
