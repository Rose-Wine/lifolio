import {shift} from './data.js'
import {activityRows} from './activity.js'

// Phone readings are totals for a day, never increments. A typed total always wins.
export function mergePhoneSteps(rows,totals,from,today){
  const earliest=shift(today,-27)
  let next=rows
  for(const [date,steps] of Object.entries(totals)){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<from||date<earliest||date>today)continue
    if(!Number.isSafeInteger(steps)||steps<0||steps>999999)continue
    const existing=next.find(r=>r.type==='Steps'&&r.date===date)
    if(existing&&(!existing.phoneSteps||existing.steps===steps))continue
    next=activityRows(next,'Steps',date,{steps,phoneSteps:true})
  }
  return next
}
