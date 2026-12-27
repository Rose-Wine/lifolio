import {clock,shift} from './data.js'

const minutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3))
const valid=time=>/^([01]\d|2[0-3]):[0-5]\d$/.test(time)

export function sleepMinutes(bedtime,wake){
  if(!valid(bedtime)||!valid(wake)||bedtime===wake)return null
  return (minutes(wake)-minutes(bedtime)+1440)%1440
}
export function sleepStartDate(wakeDate,bedtime,wake){
  if(!sleepMinutes(bedtime,wake))return null
  return bedtime>wake?shift(wakeDate,-1):wakeDate
}
export const duration=n=>[n>=60?Math.floor(n/60)+'h':'',n%60?n%60+'m':''].filter(Boolean).join(' ')
export const stepLabel=n=>n.toLocaleString('en-US')+(n===1?' step':' steps')

export function activitySummary(sleep,steps){
  const length=sleepMinutes(sleep?.bedtime,sleep?.wake)
  return [length?'I slept for '+duration(length)+', from '+clock(sleep.bedtime)+(sleep.bedtime>sleep.wake?' last night':'')+' to '+clock(sleep.wake)+'.':'',
    steps!=null?'I walked '+stepLabel(steps)+'.':''].filter(Boolean).join(' ')
}

export function activityRows(rows,type,date,fields){
  const other=rows.filter(row=>row.type!==type||row.id!==date)
  if(!fields)return other
  if(type==='Sleep'&&!sleepMinutes(fields.bedtime,fields.wake))throw new Error('Choose different times for bedtime and waking up.')
  if(type==='Steps'&&(!Number.isInteger(fields.steps)||fields.steps<0||fields.steps>999999))
    throw new Error('Use a whole number from 0 to 999,999.')
  return [...other,{type,id:date,date,...fields}]
}

export function activitySeries(rows,daily){
  const byDate=new Map(daily.map(({date})=>[date,{date,sleep:null,steps:null}]))
  for(const row of rows){
    const point=byDate.get(row.date)
    if(!point)continue
    if(row.type==='Sleep')point.sleep=sleepMinutes(row.bedtime,row.wake)
    if(row.type==='Steps')point.steps=row.steps
  }
  return [...byDate.values()]
}

// Estimate strides from acceleration peaks. Re-arm only after a trough, with a short debounce.
export function stepDetector(){
  let baseline,armed=true,last=-Infinity
  return (sample,time)=>{
    const {x,y,z}=sample||{}
    if(![x,y,z].every(Number.isFinite))return null
    const magnitude=Math.hypot(x,y,z)
    baseline=baseline==null?magnitude:baseline*0.9+magnitude*0.1
    const swing=magnitude-baseline
    if(swing<0.35)armed=true
    if(!armed||swing<1.35)return false
    armed=false
    if(time-last<280)return false
    last=time
    return true
  }
}
