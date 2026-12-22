import React,{useState} from 'react'
import {BookOpen,Plus,ArrowRight} from 'lucide-react'
import {money,pretty,total} from './data'
import './expenses.css'

export function Expenses({monthly,target,day,dayOnly,add,edit,go}){
  const [query,setQuery]=useState('')
  const [category,setCategory]=useState('')
  const dates=[...new Set(monthly.map(r=>r.date))].sort().reverse()
  const categories=[...new Set(monthly.map(r=>r.category))].sort()
  const active=categories.includes(category)?category:''
  const spent=total(monthly)
  const groups=new Map()
  for(const row of monthly){
    if(dayOnly&&row.date!==day)continue
    if(active&&row.category!==active)continue
    if(![row.title,row.notes,row.category].join(' ').toLowerCase().includes(query.trim().toLowerCase()))continue
    if(!groups.has(row.date))groups.set(row.date,[])
    groups.get(row.date).push(row)
  }
  const matches=[...groups.values()].flat()
  const filtered=dayOnly||query||active
  const dateLabel=date=>pretty(date,{weekday:'short',month:'short',day:'numeric'})
  return <section className="ledger">
    <div className="line"><h2><BookOpen/>Expense ledger</h2>
      <button className="primary" onClick={()=>add('Expense',day)}><Plus size={16}/>Add expense</button>
    </div>
    <div className="ledgerTotals">
      <div><small>Month spent</small><strong>{money(spent)}</strong></div>
      <div><small>Monthly budget</small><button className="link" onClick={()=>edit({type:'Spending target'})}>{target?money(target)+' · Edit':'Set budget'}</button></div>
      {!!target&&<div><small>{spent>target?'Over budget':'Remaining'}</small><strong>{money(Math.abs(target-spent))}</strong></div>}
      <button className="link" onClick={()=>go('Reports',day)}>View charts <ArrowRight size={16}/></button>
    </div>
    <div className="ledgerFilters">
      <input type="search" value={query} aria-label="Search expenses" placeholder="Search expenses or notes" onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Expense category" value={active} onChange={e=>setCategory(e.target.value)}>
        <option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}
      </select>
      <select aria-label="Expense day" value={dayOnly?day:''} onChange={e=>go('Expenses',e.target.value||day,!!e.target.value)}>
        <option value="">Whole month</option>
        {dayOnly&&!dates.includes(day)&&<option value={day}>{dateLabel(day)}</option>}
        {dates.map(date=><option value={date} key={date}>{dateLabel(date)}</option>)}
      </select>
    </div>
    {filtered&&<div className="line filteredSum"><strong>{matches.length} {matches.length===1?'entry':'entries'} · {money(total(matches))}</strong>
      <button className="link" onClick={()=>{setCategory('');setQuery('');go('Expenses',day)}}>Clear filters</button>
    </div>}
    {dates.filter(date=>groups.has(date)).map(date=><div key={date}>
      <div className="line ledgerDay"><strong>{dateLabel(date)}</strong><span>{money(total(groups.get(date)))}</span></div>
      {groups.get(date).map(r=><button key={r.id} className="row ledgerEntry" onClick={()=>edit(r)}>
        <span className="fill">{r.title}{r.notes&&<small>{r.notes}</small>}</span>
        <small>{r.category}{r.belongingId!=null?' · Linked item':''}</small>
        <strong>{money(r.amount)}</strong>
      </button>)}
    </div>)}
    {!matches.length&&<p className="empty">{filtered?'No expenses match these filters.':'No expenses for this month yet.'}</p>}
  </section>
}
