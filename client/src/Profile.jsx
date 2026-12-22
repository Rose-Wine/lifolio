import React,{useState} from 'react'
import {PenLine,Plus,ChevronRight,BookOpen,Feather} from 'lucide-react'
import {timeline} from './timeline'
import {pretty} from './data'
import './profile.css'

export function Profile({db,today,settings,edit,go}){
  const [query,setQuery]=useState('')
  const [year,setYear]=useState('')
  const [category,setCategory]=useState('')
  const entries=timeline(db,today)
  const years=[...new Set(entries.map(e=>e.date.slice(0,4)))]
  const categories=[...new Set(entries.map(e=>e.category))].sort()
  const activeYear=years.includes(year)?year:''
  const activeCategory=categories.includes(category)?category:''
  const filtered=entries.filter(e=>e.date.startsWith(activeYear)&&(!activeCategory||e.category===activeCategory)&&
    [e.title,e.date,e.category,e.record?.notes].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const facts=[['Based in',db.location],['Occupation',db.occupation],['Interests',db.interests]]
  return <section className="biography">
    <div className="bioIntro">
      <div className="line"><h1>{db.name}</h1><button className="link" onClick={settings}><PenLine size={16}/>Edit profile</button></div>
      {db.bio?<p>{db.bio}</p>:<button className="link" onClick={settings}>Add a short biography</button>}
    </div>
    <div className="factBox">
      <div className="portrait"><BookOpen/><span>{Array.from(db.name)[0].toUpperCase()}</span></div>
      <h2>{db.name}</h2>
      {db.motto!==''&&<p>“{db.motto??'One day at a time.'}”</p>}
      <dl>{facts.map(([key,value])=>value&&<div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
        <div><dt>Achievements</dt><dd>{entries.filter(e=>e.record?.type==='Achievement').length}</dd></div>
        <div><dt>Completed milestones</dt><dd>{entries.filter(e=>e.record?.type==='Milestone').length}</dd></div>
      </dl>
    </div>
    <div className="history">
      <div className="line"><h2><Feather/>Life timeline</h2>
        <button className="primary" onClick={()=>edit({type:'Life event',date:today,category:'Personal'})}><Plus size={16}/>Add life event</button>
      </div>
      <div className="historyFilters">
        <input type="search" aria-label="Search timeline" placeholder="Search timeline" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="Timeline year" value={activeYear} onChange={e=>setYear(e.target.value)}><option value="">All years</option>{years.map(y=><option key={y}>{y}</option>)}</select>
        <select aria-label="Timeline category" value={activeCategory} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select>
      </div>
      {!filtered.length&&<p>{entries.length?'No matching entries.':'Start with a date you remember, like your graduation or your first day at a job.'}</p>}
      {filtered.map(({record,date,title,category},i)=><React.Fragment key={record?.id??date}>
        {date.slice(0,4)!==filtered[i-1]?.date.slice(0,4)&&<h3>{date.slice(0,4)}</h3>}
        <button className="historyItem" onClick={()=>record?edit(record):go('My diary',date)}>
          <time dateTime={date}>{pretty(date,{month:'short',day:'numeric'})}</time>
          <span><small>{category}</small><strong>{title}</strong>
            {record?.notes&&['Life event','Achievement','Milestone'].includes(record.type)&&<p>{record.notes}</p>}
          </span><ChevronRight size={16}/>
        </button>
      </React.Fragment>)}
      <small>Life events, achievements and completed milestones appear here. Little Moments stay in your diary.</small>
    </div>
  </section>
}
