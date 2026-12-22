export function countPercent(count,total){
  if(!total||!count)return 0
  if(count===total)return 100
  return Math.min(99.9,Math.max(0.1,Math.round(count*1000/total)/10))
}

export function withProgress(item,values,date){
  const result={...item,...values}
  if(result.countTotal)result.progress=countPercent(result.count,result.countTotal)
  if(result.type==='Milestone'){
    const finished=result.progress===100
    result.status=finished?'Completed':result.progress?'In progress':'Planned'
    result.completed=finished?date:''
    result.date=result.completed||result.target
  }
  return result
}

export function stepCount(item,delta,today){
  const count=item.count+delta
  if(count<0||count>item.countTotal)return item
  if(item.type==='Milestone'&&count===item.countTotal&&item.start>today)return item
  return withProgress(item,{count},today)
}

export function countLabel(item){
  return item.count+' / '+item.countTotal+(item.unit?' '+item.unit:'')
}
