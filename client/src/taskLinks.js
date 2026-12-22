import {withProgress} from './progress.js'

export function targetsFor(db,date){
  return {
    goals:(db.goals||[]).filter(g=>g.month===date.slice(0,7)),
    milestones:db.rows.filter(r=>r.type==='Milestone'&&r.start<=date)
  }
}

// Store the amount actually applied, so undo never removes someone else's last step.
export function changeTask(db,input,today,remove=false){
  const old=db.rows.find(r=>r.type==='Task'&&r.id===input.id)
  const task={...input,id:input.id??crypto.randomUUID()}
  const {goals,milestones}=targetsFor(db,task.date)
  const patch={rows:db.rows,goals:db.goals||[]}
  for(const [field,options,group] of [['goalId',goals,'goals'],['milestoneId',milestones,'rows']]){
    const target=options.find(r=>String(r.id)===String(task[field]))
    // The task can be opened on a device that does not have its local goal yet.
    if(old?.[field]&&old[field]===task[field]&&!target&&
      !(field==='goalId'?db.goals||[]:db.rows).some(r=>r.id===old[field])&&
      (field!=='goalId'||old.date.slice(0,7)===task.date.slice(0,7))){
      if(task.status!=='Completed')task[field+'Credit']=null
      continue
    }
    task[field]=target?.id
    const credit=field+'Credit'
    const before=old?.status==='Completed'?old[field]:null
    const after=!remove&&task.status==='Completed'?target?.id:null
    task[credit]=null
    if(before!=null&&before===after){
      task[credit]=old[credit]
      continue
    }
    patch[group]=patch[group].map(r=>{
      if(r.id!==before&&r.id!==after)return r
      const counting=!!r.countTotal
      const current=counting?r.count:r.progress
      let delta
      if(r.id===before){
        const applied=old[credit]
        if(!applied||applied.counting!==counting)return r
        delta=-Math.min(current,applied.amount)
      }else{
        delta=Math.min(1,(r.countTotal||100)-current)
        if(r.type==='Milestone'&&r.start>today)return r
        if(delta>0)task[credit]={counting,amount:delta}
      }
      if(!delta)return r
      const next=Math.round((current+delta)*10)/10
      return withProgress(r,counting?{count:next}:{progress:next},today)
    })
  }
  patch.rows=remove?patch.rows.filter(r=>r.id!==task.id):
    old?patch.rows.map(r=>r.id===task.id?task:r):[...patch.rows,task]
  return patch
}

export function clearLinks(rows,field,id){
  return rows.map(r=>r.type==='Task'&&r[field]===id?
    {...r,[field]:undefined,[field+'Credit']:null}:r)
}
