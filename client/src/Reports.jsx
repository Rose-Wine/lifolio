import React,{useState} from 'react'
import {activitySeries,duration,stepLabel} from './activity.js'
import {Target,CircleCheck,Footprints,Moon} from 'lucide-react'
import {PieChart,Pie,AreaChart,Area,CartesianGrid,Tooltip,ResponsiveContainer,XAxis,YAxis} from 'recharts'
import {Wallet,ListChecks,ChevronLeft,ChevronRight,BookOpen,ChartNoAxesColumn,ChartLine,Award,Flag} from 'lucide-react'
import {money,pretty} from './data'
import {reportRange,summarize} from './reportData'
import {countLabel} from './progress.js'
import './reports.css'
import Review from './Review.jsx'

const green='var(--chart-green)', gold='var(--chart-gold)', light='var(--chart-track)', red='var(--chart-red)'
const compact=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2})

function DayDetails({active,payload}){
  const point=payload?.[0]?.payload
  if(!active||point?.amount==null)return null
  const {date,amount,change}=point
  return <div className="dayDetails">
    <small>{pretty(date,{weekday:'short',month:'short',day:'numeric'})}</small>
    <strong>{money(amount)}</strong>
    {change!=null&&<small>{change===0?'Same as the day before':money(Math.abs(change))+(change>0?' more':' less')+' than the day before'}</small>}
  </div>
}

function ActivityTrend({points,weekly,metric}){
  const sleep=metric==='sleep'
  const title=sleep?'Sleep':'Steps'
  const color=sleep?gold:green
  const format=sleep?duration:stepLabel
  const logged=points.map(p=>p[metric]).filter(n=>n!=null)
  const sum=logged.reduce((a,b)=>a+b,0)
  return <section className="activityReport">
    <div className="line"><h2>{sleep?<Moon/>:<Footprints/>}{title}</h2>
      {!!logged.length&&<strong>{sleep?duration(Math.round(sum/logged.length))+' average':stepLabel(sum)+' total'}</strong>}
    </div>
    {logged.length?<>
      <div className="trendPlot"><ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{top:10,right:14,bottom:0,left:0}} aria-label={sleep?'Hours asleep by wake date':'Daily steps'}>
          <CartesianGrid vertical={false} stroke="var(--rule)" strokeDasharray="4 5"/>
          <XAxis dataKey="date" tickFormatter={date=>weekly?pretty(date,{weekday:'short'}):Number(date.slice(-2))}
            tickLine={false} axisLine={false} minTickGap={8} tick={{fill:'var(--quiet)',fontSize:11}}/>
          <YAxis width={46} tickLine={false} axisLine={false} allowDecimals={false}
            tickFormatter={n=>sleep?Number((n/60).toFixed(1))+'h':compact.format(n)} tick={{fill:'var(--quiet)',fontSize:11}}/>
          <Tooltip isAnimationActive={false} content={({active,payload})=>{
            const point=payload?.[0]?.payload
            return active&&point?.[metric]!=null?<div className="dayDetails"><small>{pretty(point.date,{month:'short',day:'numeric'})}</small>
              <strong>{format(point[metric])}</strong></div>:null
          }}/>
          <Area dataKey={metric} type="linear" stroke={color} fill={color} fillOpacity={0.13} strokeWidth={2.5}
            dot={({cx,cy,value,index})=>value==null?null:<circle key={index} cx={cx} cy={cy} r={weekly?4:3} fill={color}/>}
            connectNulls={false} isAnimationActive={false}/>
        </AreaChart>
      </ResponsiveContainer></div>
      <small>{logged.length} {logged.length===1?'day':'days'} logged{sleep?' · By wake date':' · '+stepLabel(Math.round(sum/logged.length))+' per logged day'}</small>
    </>:<p>No {metric} recorded this {weekly?'week':'month'}. Add an entry in My Day.</p>}
  </section>
}

function SpendingTrend({daily,weekly,spent}){
  const tick=date=>weekly?pretty(date,{weekday:'short'}):Number(date.slice(-2))
  return <section className="spendingTrend">
    <div className="line"><h2><ChartLine/>Daily spending</h2><strong>{money(spent)} total</strong></div>
    {spent>0?<div className="trendPlot">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={daily} margin={{left:0,right:16,top:12,bottom:0}} aria-label="Daily spending in Myanmar kyat">
          <defs>
            <linearGradient id="spendingWash" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={green} stopOpacity={0.32}/>
              <stop offset="100%" stopColor={green} stopOpacity={0.025}/>
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--rule)" strokeDasharray="4 5"/>
          <XAxis dataKey="date" tickFormatter={tick} tickLine={false} axisLine={false}
            tickMargin={9} minTickGap={10} interval="preserveStartEnd" tick={{fill:'var(--quiet)',fontSize:12}}/>
          <YAxis tickFormatter={value=>compact.format(value/100)} tickLine={false} axisLine={false}
            width={52} tick={{fill:'var(--quiet)',fontSize:12}}/>
          <Tooltip content={<DayDetails/>} cursor={{stroke:gold,strokeDasharray:'4 3'}} isAnimationActive={false}/>
          <Area dataKey="amount" type="linear" stroke={green} strokeWidth={2.5} fill="url(#spendingWash)"
            dot={{r:weekly?4:2.5,strokeWidth:1.5,fill:'var(--paper)'}} activeDot={{r:5,fill:gold,stroke:'var(--paper)'}} isAnimationActive={false}/>
        </AreaChart>
      </ResponsiveContainer>
    </div>:<p>No spending recorded this {weekly?'week':'month'}.</p>}
  </section>
}
function Ring({slices,label,caption}){
  const data=slices.filter(s=>s.value>0)
  return <div className="ringLayout">
    <div className="ring" aria-hidden="true">
      <PieChart width={164} height={164}>
        <Pie data={data.length?data:[{value:1,fill:light}]} dataKey="value" startAngle={90} endAngle={-270}
          innerRadius={60} outerRadius={78} stroke="none" isAnimationActive={false}/>
      </PieChart>
      <div><b>{label}</b><small>{caption}</small></div>
    </div>
    <dl>{slices.map(s=><div key={s.name}><dt><i style={{background:s.fill}}/>{s.name}</dt><dd>{s.display??s.value}</dd></div>)}</dl>
  </div>
}

export default function Reports({db,day,today,go,edit,calendar,diary}){
  const [weekly,setWeekly]=useState(false)
  const [annual,setAnnual]=useState(false)
  if(annual)return <Review {...{db,day,today,go,diary,edit}} back={()=>setAnnual(false)}/>
  const range=reportRange(day,weekly)
  const {start,end,move,budgetKey}=range
  const format=date=>pretty(date,{month:'short',day:'numeric',year:'numeric'})
  const title=weekly?format(start)+' – '+format(end):pretty(start,{month:'long',year:'numeric'})
  const {goalMonths,daily,spent,target,categories,done,undone,postponed,attended,reflections,memories,lifeEvents,milestones,achievements}=summarize(db,range,today)
  const activity=activitySeries(db.rows,daily)
  const count=done+undone
  const over=target&&spent>target
  const period=weekly?'week':'month'
  const percent=(part,whole)=>Math.round(100*part/whole)+'%'
  const budget=[
    {name:over?'Within budget':'Spent',value:over?target:spent,display:money(over?target:spent),fill:green},
    ...(target?[{name:over?'Over budget':'Left',value:Math.abs(target-spent),display:money(Math.abs(target-spent)),fill:over?red:light}]:[])
  ]
  return <div className="reports">
    <div className="reportNav">
      <div className="switch">{['Weekly','Monthly'].map((label,i)=>
        <button key={label} aria-pressed={weekly===(i===0)} onClick={()=>setWeekly(i===0)}>{label}</button>)}
        <button aria-pressed="false" onClick={()=>setAnnual(true)}>Year in Review</button></div>
      <div className="period">
        <button aria-label={'Previous '+period} onClick={()=>go(move(-1))}><ChevronLeft/></button>
        <h2>{title}</h2>
        <button aria-label={'Next '+period} onClick={()=>go(move(1))}><ChevronRight/></button>
      </div>
      <button className="outline" onClick={()=>go(today)}>This {period}</button>
    </div>
    <div className="grid">
      <SpendingTrend key={budgetKey} daily={daily} weekly={weekly} spent={spent}/>
      <ActivityTrend points={activity} weekly={weekly} metric="steps"/>
      <ActivityTrend points={activity} weekly={weekly} metric="sleep"/>
      <section>
        <div className="line"><h2><Wallet/>Budget</h2>
          <button className="link" onClick={()=>edit({type:'Spending target',budgetKey,title})}>{target?'Edit':'Set'} budget</button>
        </div>
        <Ring slices={budget} label={target?percent(spent,target):'—'} caption={target?'used':'No budget'}/>
        <p>{target?money(spent)+' spent out of '+money(target)+'.':'Set a budget for this '+period+' to see how much is left.'}</p>
      </section>
      <section>
        <div className="line"><h2><ListChecks/>Tasks</h2><small>{count} total</small></div>
        <Ring label={count?percent(done,count):'—'} caption={count?'done':'No tasks'} slices={[
          {name:'Done',value:done,fill:green},{name:'Undone',value:undone,fill:gold}
        ]}/>
        <p>{count?done+' of '+count+' done. '+(postponed?postponed+' postponed and counted as undone.':'Undone includes pending and postponed tasks.'):'No tasks planned for this '+period+'.'}</p>
      </section>
      {goalMonths.map(({month,goals,finished,complete})=>
        <section className="goalReport" key={month}>
          <div className="line">
            <h2><Target/>Monthly goals · {pretty(month+'-01',{month:'long',year:'numeric'})}</h2>
            <button className="link" onClick={()=>calendar(month+'-01')}>View calendar<ChevronRight size={16}/></button>
          </div>
          {goals.length===0?<div>No goals set for this month.</div>:<>
            <div className="progress">
              <strong>{complete?'All goals completed':finished+' of '+goals.length+' completed'}</strong>
              <progress aria-label="Monthly goals completed" value={finished} max={goals.length}/>
            </div>
            {goals.map(goal=><div className="row" key={goal.id}>
              <span className="fill">{goal.title}</span>
              <small className={goal.countTotal?'countStatus':''}>
                {goal.countTotal>0&&<span>{countLabel(goal)}</span>}
                <span>{goal.progress===100?<><CircleCheck size={16}/> Done</>:goal.progress?goal.progress+'% complete':'Not started'}</span>
              </small>
            </div>)}
          </>}
        </section>)}
      <section>
        <div className="line"><h2><ChartNoAxesColumn/>Spending by category</h2><strong>{money(spent)}</strong></div>
        {categories.length?categories.map(([name,amount])=><div key={name} className="categoryBar">
          <div className="line"><span>{name}</span><span>{money(amount)}</span></div>
          <progress aria-label={name} max={spent} value={amount}/>
        </div>):<p>No spending recorded this {period}.</p>}
      </section>
      <section>
        <div className="line"><h2><BookOpen/>Your journal</h2></div>
        {[['Events attended',attended],['Days with reflections',reflections],['Little Moments',memories],['Life events',lifeEvents]].map(([name,value])=>
          <div className="row" key={name}><span className="fill">{name}</span>{value}</div>)}
      </section>
      {[[Award,'Achievements',achievements],[Flag,'Completed milestones',milestones]].map(([Icon,label,records])=>
        <section key={label}>
          <div className="line"><h2><Icon/>{label}</h2><strong>{records.length}</strong></div>
          {records.length?records.map(record=>
            <button className="row" key={record.id} onClick={()=>edit(record)}>
              <span className="fill">{record.title}<small>{format(record.completed||record.date)}{record.category&&' · '+record.category}</small></span>
              <ChevronRight size={16}/>
            </button>
          ):<p>No {label.toLowerCase()} this {period}.</p>}
        </section>)}
    </div>
  </div>
}
