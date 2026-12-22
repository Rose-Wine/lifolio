import {key,local,shift,total} from './data.js'

export function reportRange(day,weekly){
  const date=local(day)
  const start=weekly?shift(day,-((date.getDay()+6)%7)):day.slice(0,7)+'-01'
  const move=n=>weekly?shift(start,7*n):key(new Date(date.getFullYear(),date.getMonth()+n,1))
  const end=shift(move(1),-1)
  return {start,end,move,budgetKey:weekly?'week-'+start:start.slice(0,7)}
}

export function summarize(db,range,today=key()){
  const within=date=>date>=range.start && date<=range.end
  const rows=db.rows.filter(r=>within(r.date))
  const tasks=rows.filter(r=>r.type==='Task')
  const expenses=rows.filter(r=>r.type==='Expense')
  const done=tasks.filter(r=>r.status==='Completed').length
  const categories=new Map()
  const amounts=new Map()
  for(const r of expenses){
    amounts.set(r.date,(amounts.get(r.date)||0)+r.amount)
    const name=r.category||'Other'
    categories.set(name,(categories.get(name)||0)+r.amount)
  }
  const daily=[]
  for(let date=range.start;date<=range.end;date=shift(date,1)){
    // Leave future dates blank unless an expense was explicitly entered.
    const amount=amounts.get(date)??(date<=today?0:null)
    const previous=daily.at(-1)?.amount
    daily.push({date,amount,change:amount!=null&&previous!=null?amount-previous:null})
  }
  return {
    daily,
    goalMonths:[...new Set([range.start.slice(0,7),range.end.slice(0,7)])].map(month=>{
      const goals=(db.goals||[]).filter(goal=>goal.month===month)
      const finished=goals.filter(goal=>goal.progress===100).length
      return {month,goals,finished,complete:goals.length>0&&finished===goals.length}
    }),
    spent:total(expenses),target:db.targets[range.budgetKey],
    categories:[...categories].sort((a,b)=>b[1]-a[1]),
    done,undone:tasks.length-done,
    postponed:tasks.filter(r=>r.status==='Postponed').length,
    attended:rows.filter(r=>r.type==='Event'&&r.status==='Attended').length,
    milestones:db.rows.filter(r=>r.type==='Milestone'&&r.completed&&within(r.completed))
      .sort((a,b)=>b.completed.localeCompare(a.completed)),
    achievements:rows.filter(r=>r.type==='Achievement').sort((a,b)=>b.date.localeCompare(a.date)),
    reflections:Object.entries(db.reflections).filter(([date,text])=>within(date)&&text.trim()).length,
    memories:rows.filter(r=>r.type==='Memory').length,
    lifeEvents:rows.filter(r=>r.type==='Life event').length
  }
}
