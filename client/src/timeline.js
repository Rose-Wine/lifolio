export function timeline(db,today){
  const entries=[]
  for(const row of db.rows){
    let date=row.date, category
    switch(row.type){
      case 'Life event': category=row.category||'Life events';break
      case 'Achievement': category='Achievements';break
      case 'Milestone':
        if(!row.completed)continue
        date=row.completed
        category='Milestones'
        break
      case 'Event':
        if(row.important===false||row.status!=='Attended')continue
        category='Events'
        break
      case 'Belonging': category=row.acquisition==='Purchased'?'Purchases':'Belongings';break
      default:continue
    }
    if(date<=today)entries.push({date,category,title:row.title,record:row})
  }
  for(const [date,enabled] of Object.entries(db.timelineReflections||{})){
    const text=db.reflections[date]?.trim()
    if(enabled&&text&&date<=today)entries.push({date,category:'Diary',title:text.split('\n')[0].slice(0,120)})
  }
  return entries.sort((a,b)=>b.date.localeCompare(a.date))
}
