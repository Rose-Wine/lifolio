import React from 'react'
import {Link2} from 'lucide-react'
import {targetsFor} from './taskLinks.js'
import {countLabel} from './progress.js'

const label=r=>r.title+' · '+(r.countTotal?countLabel(r):r.progress+'%')

export function TaskLinks({db,item,date}){
  const {goals,milestones}=targetsFor(db,date)
  return <fieldset className="taskLinks">
    <legend>Linked progress (optional)</legend>
    {[[goals,'Monthly goal','goalId'],[milestones,'Milestone','milestoneId']].map(([options,name,field])=>
      <label key={field}>{name}
        <select name={field} defaultValue={item[field]??''}>
          <option value="">{options.length?'None':field==='goalId'?'No goals for this month':'No milestones started by this date'}</option>
          {item[field]&&!(field==='goalId'?db.goals||[]:db.rows).some(r=>r.id===item[field])&&
            (field!=='goalId'||item.date.slice(0,7)===date.slice(0,7))&&
            <option value={item[field]}>Linked on another device</option>}
          {options.map(r=><option value={r.id} key={r.id}>{label(r)}</option>)}
        </select>
      </label>)}
    <small>Checking off this task adds one unit or one percentage point to each link. Undoing it reverses that step.</small>
    {item.goalId&&item.date.slice(0,7)!==date.slice(0,7)&&<p>Choose a goal for the new month. The previous goal will be unlinked.</p>}
    {item.milestoneId&&!milestones.some(r=>r.id===item.milestoneId)&&<p>This date is before the milestone starts. Saving will remove its link.</p>}
  </fieldset>
}

export function LinkSummary({db,task}){
  const linked=[db.goals?.find(g=>g.id===task.goalId),db.rows.find(r=>r.type==='Milestone'&&r.id===task.milestoneId)].filter(Boolean)
  return linked.map(r=><small key={r.id}><Link2 size={14}/>{r.type} · {label(r)}</small>)
}
