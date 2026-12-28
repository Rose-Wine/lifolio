import React from 'react'
import {Award,BookOpen,ChevronLeft,ChevronRight} from 'lucide-react'
import {yearReview} from './archive.js'
import {money,pretty} from './data.js'
import {duration} from './activity.js'

export default function Review({db,day,today,go,diary,edit,back}){
  const year=day.slice(0,4)
  const r=React.useMemo(()=>yearReview(db,year,today),[db,year,today])
  const highlights=r.months.filter(m=>m.items.length)
  const stats=[
    ['Days recorded',r.days],['Little moments',r.memories],['Reflections',r.reflections],
    ['Achievements',r.achievements.length],['Milestones reached',r.milestones.length],
    ['Monthly goals met',r.finished+' / '+r.goals],['Tasks done',r.done+' / '+(r.done+r.undone)],
    ['Events attended',r.attended],['Life events',r.lifeEvents],['Total spent',money(r.spent)],
    ['Steps',r.steps?.toLocaleString()??'—'],['Average sleep',r.sleep?duration(r.sleep):'—']
  ]
  return <div className="reports yearReview">
    <div className="reportNav">
      <button className="link" onClick={back}><ChevronLeft size={16}/>Weekly &amp; monthly</button>
      <div className="period">
        <button aria-label="Previous year" onClick={()=>go((Number(year)-1)+'-01-01')}><ChevronLeft/></button>
        <h2>{year} in Review</h2>
        <button aria-label="Next year" onClick={()=>go((Number(year)+1)+'-01-01')}><ChevronRight/></button>
      </div>
      <button className="outline" onClick={()=>go(today)}>This year</button>
    </div>
    <section>
      <h2><BookOpen/>My year in numbers</h2>
      <dl className="yearStats">{stats.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className="yearBars" aria-label="Days recorded by month">{r.months.map(({month,days})=>
        <div key={month}><strong>{days}</strong><i style={{height:Math.max(2,days*2.6)}}/>{pretty(month+'-01',{month:'short'})}</div>
      )}</div>
      <small>Days recorded each month · Average sleep uses only nights with a sleep entry.</small>
    </section>
    <section>
      <h2><Award/>Moments to remember</h2>
      {!highlights.length&&<p>Little moments, life events, achievements and completed milestones will appear here.</p>}
      {highlights.map(({month,items})=><div key={month}>
        <h3>{pretty(month+'-01',{month:'long'})}</h3>
        {items.map(item=><button key={item.type+item.id} className="row" onClick={()=>item.type==='Life event'?edit(item):diary(item.date)}>
          <strong>{item.date.slice(-2)}</strong><span className="fill">{item.title}
            <small>{item.type==='Memory'?'Little moment':item.type==='Milestone'?'Milestone reached':item.type}</small>
          </span><ChevronRight size={16}/></button>)}
      </div>)}
    </section>
  </div>
}
