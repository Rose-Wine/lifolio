import React,{useState,useEffect,useRef} from 'react'
import {PanelLeftClose,PanelLeftOpen,Target,Mountain,Award,Flag,LogOut,ChevronDown,Sun,MoonStar} from 'lucide-react'
import {Activity,ActivityEditor} from './Activity.jsx'
import {activityRows,activitySummary} from './activity.js'
import {Journey,JourneyEditor} from './Journey'
import {Counter,useProgress} from './Progress.jsx'
import {Package} from 'lucide-react'
import {UserRound} from 'lucide-react'
import {Profile,Avatar,PhotoPicker} from './Profile'
import {Expenses} from './Expenses'
import {TaskLinks,LinkSummary} from './TaskLinks.jsx'
import {changeTask,clearLinks} from './taskLinks.js'
import {isPlan} from './planner.js'
import {useOffline} from './useOffline'
import {usePhoneSteps} from './usePhoneSteps'
import {Cloud,CloudOff} from 'lucide-react'
import {Belongings,ItemEditor} from './Belongings'
import {updateRecord} from './inventory'
import {createRoot} from 'react-dom/client'
import {BookOpen, House, ListChecks, CalendarDays, Wallet, NotebookPen, Search, Plus, ArrowRight, ChevronRight, ChevronLeft, Check, X, Menu, Settings, ChartNoAxesColumn, PenLine, CalendarPlus, CircleCheck, Clock3, Leaf, Sprout, Trash2, Pencil, CalendarCheck, Coffee, Bus, ShoppingBag, Utensils, Bookmark, Feather} from 'lucide-react'
import '@fontsource-variable/dm-sans'
import '@fontsource/lora/500.css'
import './style.css'
import './navigation.css'
import './journal.css'
import './diary.css'
const Reports=React.lazy(()=>import('./Reports'))
import {key,local,shift,pretty,money,clock,total,highlights} from './data'
import {Auth} from './Auth'
import {ThemeButton} from './ThemeButton'
import './theme.css'
import {InstallButton} from './Install'
import './mobile.css'
import {FileOwner} from './Journey'

const pages = {'My Day':House,'My diary':BookOpen,Calendar:CalendarDays,Expenses:Wallet,'Life events':NotebookPen,'My Belongings':Package,'My Journey':Mountain,'My profile':UserRound,Reports:ChartNoAxesColumn,Search}
const types = {Task:CircleCheck,Event:CalendarPlus,Expense:Wallet,Memory:Feather,'Life event':NotebookPen,Belonging:Package,Milestone:Flag,Achievement:Award}
const byTime = (a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||''))
const reverse = (a,b)=>b.date.localeCompare(a.date)
const short = date=>pretty(date,{month:'short',day:'numeric'})
const empty = <p className="empty">Nothing recorded here yet.</p>
const typeLabel=type=>type==='Memory'?'Little moment':type

function MomentInput({date,update}){
  async function submit(e){
    e.preventDefault()
    const input=e.currentTarget.elements.moment
    const title=input.value.trim()
    if(!title)return
    if(await update({type:'Memory',date,title})){
      input.value=''
      requestAnimationFrame(()=>input.focus())
    }
  }
  return <form className="momentInput" onSubmit={submit}>
    <input name="moment" aria-label="Little moment" placeholder="A little moment… Press Enter" enterKeyHint="done" required maxLength={240}
      onKeyDown={e=>{if(e.key==='Enter'&&(e.repeat||e.nativeEvent.isComposing||e.nativeEvent.keyCode===229))e.preventDefault()}}/>
    <button className="primary" type="submit" aria-label="Add little moment"><Plus/></button>
  </form>
}

function Modal({title,close,children}){
  const ref=useRef()
  useEffect(()=>{ref.current.showModal()},[])
  useEffect(()=>{
    ref.current.querySelector('form input:not([type=checkbox]):not([type=file]),form textarea')?.focus()
  },[title])
  function enter(e){
    if(e.key!=='Enter'||e.shiftKey||e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return
    const field=e.target
    // Native buttons, date pickers, lists and file controls handle Enter themselves.
    if(!field.form||!field.matches('textarea,input:not([type]):not([list]),input[type=text]:not([list]),input[type=number]'))return
    e.preventDefault()
    const submit=field.form.querySelector('button.primary')
    if(!e.repeat&&submit&&!submit.disabled)field.form.requestSubmit(submit)
  }
  return <dialog ref={ref} onKeyDown={enter} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="dialogBody"><div className="line"><h2>{title}</h2><button aria-label="Close" onClick={close}><X/></button></div>{children}</div>
  </dialog>
}

function ProfileMenu({name,photo,email,settings,profile,logout,lockJournal,offline,enabled}){
  const [open,setOpen]=useState(false)
  const wrap=useRef(null)
  const toggle=useRef(null)
  useEffect(()=>{
    if(!open)return
    const outside=e=>{if(!wrap.current.contains(e.target))setOpen(false)}
    const escape=e=>{if(e.key==='Escape'&&!wrap.current.querySelector('dialog[open]')){setOpen(false);toggle.current.focus()}}
    document.addEventListener('pointerdown',outside)
    document.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('keydown',escape)
    }
  },[open])
  return <div ref={wrap} className="profileMenu" onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
    <button ref={toggle} aria-label="Profile menu" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Avatar name={name} photo={photo}/><ChevronDown size={16}/>
    </button>
    {open&&<div className="profileDrop">
      <strong>{name}</strong><small>{email}</small>
      <button onClick={()=>{setOpen(false);profile()}}><UserRound size={16}/>View profile</button>
      <button onClick={()=>{setOpen(false);settings()}}><Settings size={16}/>Profile settings</button>
      <ThemeButton/>
      <button onClick={()=>{setOpen(false);offline()}}><CloudOff size={16}/>Offline access{enabled?' · On':''}</button>
      <InstallButton/>
      <button onClick={lockJournal}><BookOpen size={16}/>Lock journal</button>
      <button onClick={logout}><LogOut size={16}/>Log out</button>
    </div>}
  </div>
}

function App({user,logout,saveProfile,lockJournal}){
  const [today,setToday]=useState(()=>key())
  useEffect(()=>{
    const refresh=()=>setToday(key())
    const interval=setInterval(refresh,15000)
    window.addEventListener('focus',refresh)
    return ()=>{clearInterval(interval);window.removeEventListener('focus',refresh)}
  },[])
  const [journal,setJournal]=useState({rows:[],goals:[],targets:{},reflections:{},currency:'MMK'})
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const [problem,setProblem]=useState('')
  const locked=useRef(false)
  const device=useOffline(user,today,setJournal,setReady,setProblem)
  const db={...journal,...user}
  const [route,setRoute]=useState(location.hash)
  const [modal,setModal]=useState(null)
  const [drawer,setDrawer]=useState(false)
  const [journeyTab,setJourneyTab]=useState(0)
  const [query,setQuery]=useState('')
  const [drafts,setDrafts]=useState({})
  const [path,stamp,filter]=route.slice(1).split('/')
  const page=path==='life-notes'?'Life events':Object.keys(pages).find(p=>p.replaceAll(' ','-').toLowerCase()===path)||'My Day'
  const day=path!=='dashboard' && stamp && /^\d{4}-\d\d-\d\d$/.test(stamp) && key(local(stamp))===stamp ? stamp : today
  const isToday=day===today
  const month=day.slice(0,7)
  function go(name,date=today,dayOnly=false){
    location.hash=name.replaceAll(' ','-').toLowerCase()+(name==='My Day' && date===today?'':'/'+date)+(dayOnly?'/day':'')
    setDrawer(false);setModal(null)
    if(page!=='My diary'||name!==page)window.scrollTo(0,0)
  }
  useEffect(()=>{
    const change=()=>{setRoute(location.hash);setModal(null);setDrawer(false)}
    window.addEventListener('hashchange',change)
    return ()=>window.removeEventListener('hashchange',change)
  },[])
  async function save(patch,files){
    if(locked.current)return false
    locked.current=true
    setBusy(true)
    setProblem('')
    try{
      await device.save(journal,patch,files)
      if(patch.reflections)setDrafts(prev=>{
        const next={...prev}
        delete next[modal.date]
        return next
      })
      close()
      return true
    }catch(error){setProblem(error.message);return false}
    finally{locked.current=false;setBusy(false)}
  }
  const rows=db.rows
  const phone=usePhoneSteps(user.id,today,ready,!!modal||busy||!!device.review||!!problem,rows,next=>save({rows:next}))
  const dated=rows.filter(r=>r.date===day).sort(byTime)
  const list=type=>dated.filter(r=>r.type===type)
  const tasks=list('Task'), done=tasks.filter(r=>r.status==='Completed').length
  const keepsakes=dated.filter(r=>r.type==='Achievement'||r.type==='Milestone')
  const events=list('Event'), expenses=list('Expense')
  const monthly=rows.filter(r=>r.type==='Expense' && r.date.startsWith(month))
  const target=db.targets[month]
  const lifeEvents=rows.filter(r=>r.type==='Life event').sort(reverse)
  const olderNotes=rows.filter(r=>r.needsReview)
  const important=highlights(events,day)
  const edit=r=>{setProblem('');setModal(isPlan(r)&&!r.id?{...r,draftId:crypto.randomUUID()}:r)}
  const add=(type,date=day)=>edit({type,date:type==='Life event'&&date>today?today:date})
  const close=()=>setModal(null)
  async function deviceAction(action){
    if(locked.current)return
    locked.current=true
    setBusy(true)
    setProblem('')
    try{await action();close()}
    catch(error){setProblem(error.message)}
    finally{locked.current=false;setBusy(false)}
  }
  const signOut=()=>deviceAction(async()=>{
    if(!navigator.onLine)throw new Error('Reconnect before signing out.')
    if(device.enabled)await device.disable()
    await logout()
  })
  function update(record,remove=false,files){
    if(isPlan(record)){
      const {draftId,...row}=record
      if(row.type==='Task')return save(changeTask(db,{...row,id:row.id??draftId},today,remove))
      if(remove)return save({rows:rows.filter(r=>r.id!==row.id)})
      if(!row.id)return save({rows:[...rows,{...row,id:draftId??crypto.randomUUID()}]})
    }
    return save({rows:updateRecord(rows,record)},files)
  }
  const jump=(name,text)=> <button className="link" onClick={()=>go(name,day)}>{text}<ArrowRight size={15}/></button>
  const newBtn=type=><button className="link" onClick={()=>add(type)}><Plus size={16}/>Add {type.toLowerCase()}</button>
  function renderRow(r){
    const Icon=types[r.type]
    const completed=r.status==='Completed'
    if(r.type==='Task') return <div className="row" key={r.id}>
      <button className={'tick '+(completed?'checked':'')} aria-label={'Toggle '+r.title} aria-pressed={completed} onClick={()=>update({...r,status:completed?'Pending':'Completed'})}>{completed&&<Check size={14} strokeWidth={3}/>}</button>
      <button className="fill taskTitle" onClick={()=>edit(r)}><span className={completed?'done':''}>{r.title}</span><LinkSummary db={db} task={r}/></button>
      <small>{r.status==='Postponed'?'Postponed':r.time&&clock(r.time)}</small>
    </div>
    if(r.type==='Event') return <button className="row" key={r.id} onClick={()=>edit(r)}>
      <span className="tile">{pretty(r.date,{month:'short'})}<b>{Number(r.date.slice(-2))}</b></span>
      <span className="fill">{r.title}<small><Clock3 size={13}/>{clock(r.time)} · {r.status}</small></span><ChevronRight size={16}/>
    </button>
    const Badge=({Transport:Bus,Food:r.title.includes('coffee')?Coffee:Utensils,Shopping:ShoppingBag})[r.category]||Icon
    return <button className="row" key={r.id} onClick={()=>edit(r)}>
      <span className="badge"><Badge size={18}/></span><span className="fill">{r.title}
      <small>{r.category&&r.category+' · '}{r.type==='Life event'||r.needsReview?pretty(r.date,{day:'numeric',month:'short',year:'numeric'}):short(r.date)}{r.belongingId!=null&&' · Linked item'}</small></span>
      {r.type==='Expense'?money(r.amount):<ChevronRight size={16}/>}</button>
  }
  const show=items=>items.length?items.map(renderRow):empty
  const card=(Icon,title,action,body)=><section><div className="line"><h2><Icon/>{title}</h2>{action}</div>{body}</section>
  const heading=word=>isToday?"Today's "+word:word[0].toUpperCase()+word.slice(1)
  const taskCard=card(ListChecks,heading('tasks'),null,<>
    <div className="progress"><progress value={done} max={tasks.length||1}/><small>{done} of {tasks.length} done</small></div>
    {show(tasks)}{newBtn('Task')}</>)
  const hour=new Date().getHours()
  const GreetingIcon=hour<6||hour>=17?MoonStar:Sun
  const sleep=list('Sleep')[0],steps=list('Steps')[0]
  const myDay=<>
    {nav()}
    {important.length>0&&<section className="highlights">
      <h2><Bookmark/>{isToday?'Important today':'Important on '+short(day)}</h2>
      <div>{important.map(r=><button key={r.id} onClick={()=>edit(r)}>
        <span>{clock(r.time)}</span><strong>{r.title}</strong><ChevronRight size={16}/>
      </button>)}</div>
    </section>}
    <div className="hero">
      <h1>{isToday&&<GreetingIcon className="greetingIcon" aria-hidden="true"/>}{isToday?'Good '+(hour<12?'morning':hour<17?'afternoon':'evening')+', '+db.name+'.':day>today?'Plan your day':'A look back'}</h1>
      <p>{day>today?'What would you like to make time for?':'What would you like to remember about '+(isToday?'today':'this day')+'?'}</p>
      <div className="heroActions">
        <button className="primary" onClick={()=>go('My diary',day)}><BookOpen size={17}/>Open diary</button>
        <button className="outline" onClick={()=>edit({type:'Personal reflection',date:day})}><PenLine size={17}/>{db.reflections[day]?'Edit':'Write'} reflection</button>
      </div>
    </div>
    <div className="grid dayGrid">
      {day<=today&&<Activity day={day} steps={steps} sleep={sleep} edit={edit}/>}
      {taskCard}
      {card(CalendarDays,heading('events'),jump('Calendar','Calendar'),<>{show(events)}{newBtn('Event')}</>)}
      {card(Wallet,heading('spending'),<button className="link" onClick={()=>go('Expenses',day,true)}>View entries<ArrowRight size={15}/></button>,<>
        <div className="dailyAmount"><h1>{money(total(expenses))}</h1><small>{expenses.length} {expenses.length===1?'expense':'expenses'}</small></div>
        {newBtn('Expense')}</>)}
      {card(Feather,'Little Moments',jump('My diary','Read diary'),<>
        <MomentInput key={day} date={day} update={update}/>
        <div aria-live="polite">{list('Memory').map(r=><button key={r.id} className="row" onClick={()=>edit(r)}>
          <Leaf size={16}/><span className="fill">{r.title}</span><Pencil size={16}/>
        </button>)}</div>
      </>)}
    </div>
  </>
  const stepMonth=n=>key(new Date(local(day).getFullYear(),local(day).getMonth()+n,1))
  const monthTitle=pretty(day,{month:'long',year:'numeric'})
  function nav(monthly=false){
    return <div className="dateNav">
      <button aria-label="Previous" onClick={()=>go(page,monthly?stepMonth(-1):shift(day,-1))}><ChevronLeft/></button>
      <h2>{monthly?monthTitle:pretty(day)}</h2>
      <button aria-label="Next" onClick={()=>go(page,monthly?stepMonth(1):shift(day,1))}><ChevronRight/></button>
      <button className="outline" onClick={()=>go(page)}>{monthly?'This month':'Today'}</button>
    </div>
  }
  const first=month+'-01'
  const goals=(db.goals||[]).filter(goal=>goal.month===month)
  function removeTarget(field,id,patch){
    return save({...patch,rows:clearLinks(patch.rows,field,id)})
  }
  function saveGoal(goal,remove=false){
    const all=db.goals||[]
    const next=remove?all.filter(g=>g.id!==goal.id):goal.id?all.map(g=>g.id===goal.id?goal:g):[...all,{...goal,id:crypto.randomUUID()}]
    if(remove)return removeTarget('goalId',goal.id,{goals:next,rows})
    return save({goals:next})
  }
  const calendar=<section>{nav(true)}
    <div className="monthGoals">
      <div className="line">
        <h2><Target/>{month===today.slice(0,7)?"This month's goals":pretty(day,{month:'long'})+' goals'}</h2>
        <button className="link" onClick={()=>edit({type:'Monthly goal',month})}><Plus size={16}/>Add goal</button>
      </div>
      {goals.length>0&&<>
        <div className="progress"><progress aria-label="Monthly goals completed" max={goals.length} value={goals.filter(g=>g.progress===100).length}/><small>{goals.filter(g=>g.progress===100).length} of {goals.length} done</small></div>
        {goals.map(goal=><div key={goal.id} className={goal.countTotal?'row countRow':'row'}>
          {!goal.countTotal&&<button className={'tick '+(goal.progress===100?'checked':'')} aria-label={'Toggle goal '+goal.title} aria-pressed={goal.progress===100}
            onClick={()=>saveGoal({...goal,progress:goal.progress===100?goal.previous||0:100,previous:goal.progress===100?0:goal.progress})}>{goal.progress===100&&<Check/>}</button>}
          <button className={'fill '+(goal.progress===100?'done':'')} onClick={()=>edit(goal)}>{goal.title}</button>
          {goal.countTotal>0&&<Counter item={goal} today={today} save={saveGoal}/>}
          <small>{goal.progress}%</small><button aria-label={'Edit goal '+goal.title} onClick={()=>edit(goal)}><Pencil size={16}/></button>
        </div>)}
      </>}
    </div>
    <div className="calendar">
    {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><small key={d}>{d}</small>)}
    {Array.from({length:42},(_,i)=>{
      const d=shift(first,i-local(first).getDay())
      const items=rows.filter(r=>r.date===d)
      return <div key={d} className="dayCell">
      <button className={(d===today?'today ':'')+(d.startsWith(month)?'':'muted')} onClick={()=>go('My diary',d)}>
        <b>{Number(d.slice(-2))}</b>
        {items.filter(r=>r.type==='Event').map(r=><span className={r.important!==false&&r.status==='Scheduled'?'marked':''} key={r.id}>{r.title}</span>)}
        {items.filter(r=>r.type==='Milestone'||r.type==='Achievement').map(r=><span key={r.id} className="calendarPrize">{r.type==='Achievement'?'★ ':r.completed?'✓ ':'Target · '}{r.title}</span>)}
        <div>{db.reflections[d]!=null&&<BookOpen size={15}/>}{items.length>0&&<i/>}</div>
      </button>
      <button className="addDate" title={'Add event on '+short(d)} aria-label={'Add event on '+short(d)} onClick={()=>add('Event',d)}><Plus size={16}/></button>
      </div>
    })}
  </div><p className="legend"><Plus size={16}/> Add event · Select a date to open its diary. <i/> Activity <BookOpen size={16}/> Reflection</p></section>
  const diary=<Journal activity={activitySummary(sleep,steps?.steps)} dateNav={nav()} todayPage={()=>go('My diary',today)} turn={n=>go('My diary',shift(day,n))} day={day} today={today} tasks={tasks} events={events} expenses={expenses} belongings={list('Belonging')} memories={list('Memory')} keepsakes={keepsakes} reflection={db.reflections[day]} openReflection={()=>edit({type:'Personal reflection',date:day})}/>
  const reports=<React.Suspense fallback={<p>Loading reports…</p>}>
    <Reports db={db} day={day} today={today} go={date=>go('Reports',date)} calendar={date=>go('Calendar',date)} edit={edit}/>
  </React.Suspense>
  const matches=value=>value.toLowerCase().includes(query.trim().toLowerCase())
  const hits=[...rows,...Object.entries(db.reflections).map(([date,title])=>({date,title,type:'Reflection'}))].filter(r=>r.title&&matches([r.title,typeLabel(r.type),r.date,r.category,r.notes,r.giver,r.acquisition].join(' '))).sort(reverse)
  const openHit=r=>r.type==='Reflection'?go('My diary',r.date):edit(r)
  const search=<section><form role="search" onSubmit={e=>{
    e.preventDefault()
    if(query.trim()&&hits.length)openHit(hits[0])
  }}>
    <input aria-label="Search records" autoFocus enterKeyHint="search" placeholder="Search your journal, plans and expenses…" value={query} onChange={e=>setQuery(e.target.value)}
      onKeyDown={e=>{if(e.key==='Enter'&&(e.repeat||e.nativeEvent.isComposing||e.nativeEvent.keyCode===229))e.preventDefault()}}/>
  </form>
    {hits.length?hits.map(r=><button key={r.id??r.date} className="row" onClick={()=>openHit(r)}><span className="fill">{r.title}<small>{typeLabel(r.type)} · {pretty(r.date)}</small></span><ChevronRight/></button>):empty}</section>
  const views={'My Day':myDay,'My diary':diary,Calendar:calendar,Expenses:<>{nav(true)}<Expenses key={month} monthly={monthly} target={target} day={day} dayOnly={filter==='day'} add={add} edit={edit} go={go}/></>,Reports:reports,Search:search}
  views['Life events']=card(NotebookPen,'Life events',newBtn('Life event'),<>
    <p>Graduations, new jobs, moves and other turning points appear on your profile timeline.</p>
    {lifeEvents.map(renderRow)}
    {jump('My profile','View profile timeline')}
    {olderNotes.length>0&&<div><h3>Review older notes</h3>
      <p>These are in your diary for now. Open a note to keep it as a little moment or move it to your profile as a life event.</p>
      {olderNotes.map(renderRow)}
    </div>}
  </>)
  views['My Belongings']=<Belongings rows={rows} edit={edit} add={add} today={today}/>
  const settings=()=>edit({type:'Profile settings'})
  views['My profile']=<Profile db={db} today={today} settings={settings} edit={edit} go={go}/>
  const motto=db.motto??'One day at a time.'
  const mottoButton=motto&&<button className="motto" title="Edit motto" onClick={settings}><span>“{motto}”</span></button>
  const logo=<button className="logo" onClick={()=>go('My Day')}><span><Sprout/><BookOpen/></span>Lifolio</button>
  const dayLink=<button className="outline dayLink" onClick={()=>go('My Day',day)}>My Day<ArrowRight size={16}/></button>
  const PageIcon=pages[page]
  const issue=problem&&<p role="alert">{problem} <button className="link" onClick={()=>location.reload()}>Reload</button></p>
  if(!ready)return <div className="welcome"><section>{issue||<p role="status">Opening your planner…</p>}
    {problem&&<button onClick={logout}>Log out</button>}</section></div>
  return <FileOwner.Provider value={user.id}>
    {drawer&&<button className="shade" aria-label="Close navigation" onClick={()=>setDrawer(false)}/>}
    <aside inert={busy} className={(drawer?'open ':'')+(db.collapsed?'compact':'')}>
      <button className="dismissNav" aria-label="Close menu" onClick={()=>setDrawer(false)}><X/></button>
      {logo}
      {Object.entries(pages).map(([name,Icon],i)=><React.Fragment key={name}>
        {[0,4].includes(i)&&<label>{i===0?'Daily life':'Explore'}</label>}
        <button title={name} className={page===name?'active':''} onClick={()=>go(name,['My Day','My diary'].includes(page)?day:today)}><Icon/>{name}</button>
      </React.Fragment>)}
    </aside>
    <main inert={busy}>
      <header><button className="mobile" aria-label="Menu" onClick={()=>setDrawer(true)}><Menu/></button>
        {logo}
        <button className="collapseNav" aria-expanded={!db.collapsed} title={db.collapsed?'Expand sidebar':'Collapse sidebar'} onClick={()=>save({collapsed:!db.collapsed})}>{db.collapsed?<PanelLeftOpen/>:<PanelLeftClose/>}</button>
        <h2>{page}</h2>
        {mottoButton}
        <button className="outline search" onClick={()=>go('Search')} aria-label="Search"><Search size={17}/><span>Search</span></button>
        {page==='My diary'&&dayLink}
        <button aria-label="Quick add" title="Quick add" className={page==='My diary'?'mobile quickAdd':'primary quickAdd'} onClick={()=>edit({type:'Quick add'})}><Plus size={18}/><span>Quick add</span></button>
        <ProfileMenu name={db.name} photo={db.photo} email={user.email} settings={settings} profile={()=>go('My profile')}
          logout={signOut} lockJournal={lockJournal} enabled={device.enabled} offline={()=>edit({type:'Offline access'})}/>
      </header>
      <div className="pageContent">
        {mottoButton}
        <div className="mobile pageHeading">
          <h2><PageIcon/>{page}</h2>
          {page==='My diary'&&dayLink}
        </div>
        {!modal&&issue}
        {device.status&&<div className="syncNotice" role="status">
          <Cloud size={16}/>{device.status}
          <button className="link" onClick={()=>edit({type:'Offline access'})}>{device.review?'Review':'Details'}</button>
        </div>}
        {journal.importWarning&&<p role="alert">{journal.importWarning} <button className="link" onClick={()=>location.reload()}>Retry import</button></p>}
        {page==='My Journey'?<Journey rows={rows} edit={edit} add={add} tab={journeyTab} setTab={setJourneyTab} today={today} update={update}/>:views[page]}
      </div>
      <nav className="appTabs" aria-label="Main navigation" inert={drawer}>
        {['My Day','My diary','Calendar','Expenses','Reports'].map(name=>{
          const Icon=pages[name]
          return <button key={name} aria-current={page===name?'page':undefined}
            onClick={()=>go(name,name==='My Day'?today:day)}>
            <Icon/>{name==='My diary'?'Diary':name}
          </button>
        })}
      </nav>
    </main>
    {busy&&!modal&&<div className="planSaving" role="status">Saving…</div>}
    {modal&&<Modal title={modal.needsReview?'Review older note':modal.type in types?(modal.id!=null?'Edit ':'Add ')+typeLabel(modal.type).toLowerCase():modal.type} close={()=>{if(!locked.current)close()}}>
      {issue}
      {busy&&<small role="status">Saving…</small>}
      <div inert={busy}>
      {modal.type==='Offline access'?<OfflinePanel device={device} journal={journal} run={deviceAction}/>:
      ['Sleep','Steps'].includes(modal.type)?<ActivityEditor item={modal} today={today} phone={phone} close={close}
        commit={fields=>save({rows:activityRows(rows,modal.type,modal.date,fields)})}/>:
      modal.type==='Quick add'?Object.entries(types).map(([type,Icon])=><button className="row" key={type} onClick={()=>add(type)}><Icon/><span className="fill">{typeLabel(type)}</span><ChevronRight/></button>):
      modal.type==='Memory'&&modal.id==null?<><p>{pretty(modal.date)}</p><MomentInput date={modal.date} update={update}/></>:
      modal.type==='Personal reflection'?<Reflection included={!!db.timelineReflections?.[modal.date]} value={db.reflections[modal.date]} text={drafts[modal.date]??db.reflections[modal.date]??''} setText={text=>setDrafts({...drafts,[modal.date]:text})} save={(text,include)=>save({reflections:{...db.reflections,[modal.date]:text},timelineReflections:{...db.timelineReflections,[modal.date]:include}})}/>:
      modal.type==='Monthly goal'?<GoalEditor item={modal} save={saveGoal}/>:
      modal.type==='Belonging'?<ItemEditor item={modal} rows={rows} today={today} commit={(next,files)=>save({rows:next},files)}/>:
      ['Milestone','Achievement'].includes(modal.type)?<JourneyEditor item={modal} today={today} update={async(record,files)=>{if(await update(record,false,files)&&modal.id==null)setJourneyTab(record.type==='Achievement'?1:0)}} remove={()=>removeTarget('milestoneId',modal.id,{rows:rows.filter(r=>r.id!==modal.id)})}/>:
      <Editor item={modal} db={db} month={modal.budgetKey??month} save={save} saveProfile={saveProfile} update={update} close={close}/>}
      </div>
    </Modal>}
  </FileOwner.Provider>
}

function GoalEditor({item,save}){
  const progress=useProgress(item)
  function submit(e){
    e.preventDefault()
    const data=Object.fromEntries(new FormData(e.currentTarget))
    save({...item,...data,title:data.title.trim(),...progress.values})
  }
  return <form onSubmit={submit}>
    <p>{pretty(item.month+'-01',{month:'long',year:'numeric'})}</p>
    <label>Goal<input name="title" autoFocus required pattern=".*\S.*" maxLength={120} placeholder="Read two books" defaultValue={item.title}/></label>
    {progress.fields}
    <label>Notes<textarea rows={3} name="notes" defaultValue={item.notes}/></label>
    <div className="line"><button className="primary">Save goal</button>
      {item.id&&<button type="button" className="danger" onClick={()=>{if(confirm('Delete this goal?'))save(item,true)}}><Trash2 size={16}/>Delete</button>}
    </div>
  </form>
}

function Journal(props){
  const [desktop,setDesktop]=useState(()=>window.matchMedia('(min-width: 971px)').matches)
  useEffect(()=>{
    const screen=window.matchMedia('(min-width: 971px)')
    const resize=()=>setDesktop(screen.matches)
    screen.addEventListener('change',resize)
    return ()=>screen.removeEventListener('change',resize)
  },[])
  const previous=useRef(props)
  const [old,setOld]=useState(null)
  React.useLayoutEffect(()=>{
    const last=previous.current
    if(last.day===props.day||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
    setOld(last)
    const timer=setTimeout(()=>setOld(null),desktop?720:580)
    return ()=>clearTimeout(timer)
  },[props.day])
  React.useLayoutEffect(()=>{previous.current=props})
  const forward=old?.day<props.day
  if(desktop)return <>{props.dateNav}<DesktopBook entry={props} old={old} forward={forward}/></>
  return <article className="notebook" aria-label="Diary entry">
    <div className="binderRings" aria-hidden="true">
      {[0,1].map(group=><div key={group}>{Array.from({length:5},(_,i)=><i key={i}/>)}</div>)}
    </div>
    <DiarySheet {...props}/>
    {old&&<div key={props.day} inert aria-hidden="true" className={'pageTurn '+(forward?'forward':'backward')}>
      <DiarySheet {...old}/>
    </div>}
    <button className="corner prev" aria-label="Previous day" onClick={()=>props.turn(-1)}><ChevronLeft/></button>
    <button className="corner next" aria-label="Next day" onClick={()=>props.turn(1)}><ChevronRight/></button>
  </article>
}

function DiarySummary({day,today,activity,tasks,events,expenses,belongings,memories,keepsakes}){
  const join=items=>new Intl.ListFormat('en').format(items)
  const taskText=(status,intro)=>{
    const names=tasks.filter(r=>r.status===status).map(r=>'“'+r.title+'”')
    return names.length?intro+join(names)+'. ':''
  }
  return <>
    {activity&&<p>{activity}</p>}
    {!activity&&!tasks.length&&!events.length&&!expenses.length&&!memories.length&&!keepsakes.length&&!belongings.length&&<p>A quiet page. What do I want to remember?</p>}
    {!!tasks.length&&<p>{taskText('Completed','I finished ')}{taskText('Postponed','I saved these for another day — ')}{taskText('Pending',day>today?'I’m planning on ':day===today?'Still on my list — ':'Left on my list — ')}</p>}
    {!!events.length&&<p>{events.map(r=>{
      const time=r.time?' at '+clock(r.time):''
      if(r.status==='Attended')return 'I went to '+r.title+time+'. '
      if(r.status==='Missed')return 'I missed '+r.title+time+'. '
      if(r.status==='Cancelled')return r.title+time+' was cancelled. '
      return (day<today?'I had ':'I have ')+r.title+' on my calendar'+time+'. '
    })}</p>}
    {!!expenses.length&&<p>I spent {money(total(expenses))} in all — {join(expenses.map(r=>r.title+' ('+money(r.amount)+')'))}.</p>}
    {belongings.filter(r=>!expenses.some(e=>e.belongingId===r.id)).map(r=><p key={r.id}>{r.acquisition==='Purchased'?'I bought ':r.acquisition==='Gift'?'I received a gift — ':'I got '}{r.title}{r.giver?' from '+r.giver:''}.</p>)}
    {keepsakes.map(r=><p key={r.id}>{r.type==='Achievement'?'A moment I want to remember — ':r.completed?'I reached a milestone — ':'My target for this day — '}<em>{r.title}</em>. {r.notes}</p>)}
    {!!memories.length&&<h3>Little Moments</h3>}
    {memories.map(r=><p key={r.id}>{r.title}{r.notes&&<><br/>{r.notes}</>}</p>)}
  </>
}

function DiarySheet({day,today,reflection,openReflection,turn,todayPage,...summary}){
  return <div className="diarySheet">
    <div className="diaryDate">
      <div aria-live="polite">
        <div className="diaryWeekday">{pretty(day,{weekday:'long'})}</div>
        <h1>{pretty(day,{month:'long',day:'numeric',year:'numeric'})}</h1>
      </div>
      <div className="diaryControls">
        <button aria-label="Previous" onClick={()=>turn(-1)}><ChevronLeft/></button>
        <button className="todayPage" onClick={todayPage} disabled={day===today}>Today</button>
        <button aria-label="Next" onClick={()=>turn(1)}><ChevronRight/></button>
      </div>
    </div>
    <div className="diaryLines">
      <h2><BookOpen/>My day</h2>
      <DiarySummary {...summary} day={day} today={today}/>
      <div className="reflectionHeading">
        <h2><Feather/>Personal reflection</h2>
        <button aria-label={reflection?.trim()?'Edit reflection':'Write reflection'} onClick={openReflection}>
          <PenLine size={16}/>{reflection?.trim()?'Edit':'Write'}
        </button>
      </div>
      {reflection?.trim()?<p className="diaryWriting">{reflection}</p>:
        <button className="diaryPrompt" onClick={openReflection}>How did I feel today? What helped me understand why?</button>}
    </div>
    <footer><Leaf size={16}/></footer>
  </div>
}

function DesktopBook({entry:props,old,forward}){
  const current=journalPages(props)
  const prior=old&&journalPages(old)
  return <article className="book" aria-label="Diary entry">
    {current[0]}{current[1]}
    {old&&<div key={props.day} inert aria-hidden="true" className={'turnLayer '+(forward?'forward':'backward')}>
      <div className="stationary">{prior[forward?0:1]}</div>
      <div className="sheet">
        <div className="face front">{prior[forward?1:0]}</div>
        <div className="face back">{current[forward?0:1]}</div>
      </div>
    </div>}
    <button className="corner prev" aria-label="Previous day" onClick={()=>props.turn(-1)}><ChevronLeft/></button>
    <button className="corner next" aria-label="Next day" onClick={()=>props.turn(1)}><ChevronRight/></button>
  </article>
}

function journalPages(props){
  const {day,reflection,openReflection}=props
  return [
    <div className="leaf leftPage">
      <div className="running">{pretty(day,{weekday:'long'})}</div>
      <h1>{pretty(day,{month:'long',day:'numeric',year:'numeric'})}</h1>
      <div className="flourish"><Leaf/></div>
      <DiarySummary {...props}/>
      <footer>— &nbsp; {Number(day.slice(-2))*2-1} &nbsp; —</footer>
    </div>,
    <div className="leaf rightPage">
      <div className="running"><Feather/> Personal reflection</div>
      <button className="link reflectionAction" onClick={openReflection}><PenLine size={16}/>{reflection?.trim()?'Edit':'Write'} reflection</button>
      {reflection?.trim()?<p className="ruled">{reflection}</p>:
        <button className="ruled prompt" onClick={openReflection}>How did I feel today? What helped me understand why?</button>}
      <footer>— &nbsp; {Number(day.slice(-2))*2} &nbsp; —</footer>
    </div>
  ]
}

function OfflinePanel({device,journal,run}){
  const {review,enabled,pending}=device
  if(review)return <>
    <p role="alert">{device.reason.startsWith('This record changed')?'These entries changed on another device.':device.reason}</p>
    <p>Choose which version to keep for these entries and their linked changes. Other edits stay queued.</p>
    {[['This device',review.mine],['Online',review.cloud]].map(([name,rows])=><div key={name}>
      <h3>{name}</h3>
      <div className="syncPreview">{rows.length?rows.map(({type,id,version,...fields})=>
        <p key={type+id}><strong>{type} · {fields.date||fields.month||id}</strong><br/>
          {Object.entries(fields).filter(([,value])=>value!=null&&value!==''&&typeof value!=='object')
            .map(([key,value])=>key+' · '+String(value)).join('\n')}</p>):'No entry'}</div>
    </div>)}
    <div className="line">{[true,false].map(mine=><button key={String(mine)} className="outline" onClick={()=>{
      if(confirm(mine?'Replace the online version with your device’s edits?':'Discard these device edits and use the online version?'))
        run(()=>device.resolve(mine))
    }}>{mine?'Keep device edits':'Use online version'}</button>)}</div>
  </>
  return <>
    <p>{enabled?'Offline access is on.':'Only enable this on a device you trust.'} Anyone who can open Lifolio on this device can read the local copy of your journal, including reflections and expenses.</p>
    <p>Save tasks and reflections as usual. Lifolio syncs saved edits when you reconnect with the app open or next open it online. Attachments and profile changes need internet.</p>
    <p>Signing out or turning this off removes the local copy. Clearing browser data before sync will lose pending edits.</p>
    {pending>0?<><p>{pending} pending {pending===1?'save':'saves'}</p>
      <button className="primary" disabled={!navigator.onLine} onClick={device.sync}>Sync now</button></>:
      <button className="primary" onClick={()=>run(enabled?device.disable:()=>device.enable(journal))}>{enabled?'Turn off offline access':'Enable on this device'}</button>}
  </>
}

function Reflection({value,save,text,setText,included}){
  const [include,setInclude]=useState(included)
  return <form onSubmit={e=>{e.preventDefault();save(text,include)}}>
    <p>How did I feel today? What did I learn about myself?</p>
    <label>Personal reflection<textarea autoFocus aria-label="Personal reflection" rows={10} maxLength={500000} placeholder="I noticed that…" value={text} onChange={e=>setText(e.target.value)} /></label>
    <label className="important"><input type="checkbox" checked={include} onChange={e=>setInclude(e.target.checked)}/>Show on my profile timeline</label>
    <div className="line"><button type="submit" className="primary">Save reflection</button><small>{value===text&&included===include?'Saved':text||value||included!==include?'Unsaved changes':''}</small></div></form>
}

function Editor({item,db,month,save,saveProfile,update,close}){
  const [photo,setPhoto]=useState(db.photo??'')
  const [processing,setProcessing]=useState(false)
  const [error,setError]=useState('')
  const [saving,setSaving]=useState(false)
  const {type}=item
  const [date,setDate]=useState(item.date||'')
  const [destination,setDestination]=useState(type)
  const profile=type==='Profile settings',target=type==='Spending target',expense=type==='Expense'
  const linkedItem=expense&&item.belongingId!=null&&db.rows.find(r=>r.id===item.belongingId)
  async function submit(e){
    e.preventDefault()
    if(saving||processing)return
    const fields=Object.fromEntries(new FormData(e.target))
    if(type==='Event')fields.important=fields.important==='on'
    if(profile){
      if(photo!==(db.photo??''))fields.photo=photo
      setError('')
      setSaving(true)
      try {await saveProfile(fields)}
      catch(err){setError(err.message);setSaving(false);return}
    }
    else if(target)return save({targets:{...db.targets,[month]:Math.round(Number(fields.amount)*100)}})
    else return update({...item,...fields,type:destination,needsReview:undefined,title:fields.title.trim(),amount:expense?Math.round(Number(fields.amount)*100):undefined})
    close()
  }
  const options=type==='Task'?['Pending','Completed','Postponed']:['Scheduled','Attended','Missed','Cancelled']
  return <form onSubmit={submit}>
    {profile?<><PhotoPicker name={db.name} photo={photo} setPhoto={setPhoto} disabled={processing||saving} setProcessing={setProcessing}/>
      <label>Display name<input name="name" required pattern=".*\S.*" maxLength={24} defaultValue={db.name}/></label>
      <label>Personal motto<input name="motto" maxLength={90} defaultValue={db.motto??'One day at a time.'} placeholder="Leave blank to hide your motto"/></label>
      <label>Short biography<textarea name="bio" rows={3} defaultValue={db.bio} maxLength={2000}/></label>
      <label>Occupation<input name="occupation" defaultValue={db.occupation} maxLength={100}/></label>
      <label>Based in<input name="location" defaultValue={db.location} maxLength={100}/></label>
      <label>Interests<input name="interests" defaultValue={db.interests} maxLength={200}/></label>
      <p>Signed in as {db.email}. Your journal, profile and attachments are saved to your account.</p>
      {error&&<p role="alert">{error}</p>}</>:<>
      {['Memory','Life event'].includes(type)&&<>
        {item.id!=null&&<label>Keep in<select value={destination} onChange={e=>setDestination(e.target.value)}>
          <option value="Memory">My diary · Little moment</option><option value="Life event">Profile timeline · Life event</option>
        </select></label>}
        <p>{destination==='Memory'?'What happened? Capture one moment for your diary. It stays off your profile.':'This appears on your profile timeline.'}</p>
      </>}
      {!target&&<><label>{expense?'Purpose':destination==='Memory'?'Little moment':'Title'}<input name="title" required pattern=".*\S.*" maxLength={destination==='Memory'?240:120} autoFocus defaultValue={item.title} placeholder={destination==='Life event'?'Graduated, started a new job…':destination==='Memory'?'An evening walk with friends…':undefined}/></label>
      <label>Date<input type="date" name="date" required max={linkedItem||destination==='Life event'?key():undefined} value={date} onChange={e=>setDate(e.target.value)}/></label></>}
      {destination==='Life event'&&<label>Category<input name="category" list="lifeCategories" maxLength={50} defaultValue={item.category} placeholder="Career, education, travel…"/><datalist id="lifeCategories">{['Career','Education','Personal','Travel','Family'].map(c=><option key={c} value={c}/>)}</datalist></label>}
      {linkedItem&&<p>Changing this amount or date also updates “{linkedItem.title}” in My Belongings.</p>}
      {(expense||target)&&<label>Amount in MMK{target&&' · '+(item.title??month)}<input name="amount" type="number" required min="0.01" max="9999999999" step="0.01" defaultValue={(target?db.targets[month]:item.amount)/100||''}/></label>}
      {expense&&<label>Category<select name="category" defaultValue={item.category}>{['Food','Transport','Shopping','Education','Other'].map(c=><option key={c}>{c}</option>)}</select></label>}
      {['Task','Event'].includes(type)&&<div className="line"><label>Time<input name="time" type="time" defaultValue={item.time}/></label><label>Status<select name="status" defaultValue={item.status}>{options.map(s=><option key={s}>{s}</option>)}</select></label></div>}
      {type==='Event'&&<label className="important"><input type="checkbox" name="important" defaultChecked={item.important!==false}/>Highlight in My Day on this date</label>}
      {type==='Task'&&<TaskLinks db={db} item={item} date={date}/>}
      {!target&&(destination!=='Memory'||item.notes)&&<label>Notes<textarea name="notes" rows="3" maxLength={isPlan(item)?3000:undefined} defaultValue={item.notes}/></label>}
    </>}
    <div className="line"><button className="primary" disabled={saving||processing}>{processing?'Preparing photo…':saving?'Saving…':'Save'}{destination in types?' '+typeLabel(destination).toLowerCase():''}</button>
      {item.id!=null&&<button type="button" className="danger" onClick={()=>{if(confirm(linkedItem?'Delete this expense? The item will stay in My Belongings.':item.goalIdCredit||item.milestoneIdCredit?'Delete this task and undo its linked progress?':'Delete this record?')){if(isPlan(item))return update(item,true);save({rows:db.rows.filter(r=>r.id!==item.id)})}}}><Trash2 size={16}/>Delete</button>}
    </div>
  </form>
}
createRoot(document.getElementById('root')).render(<Auth journal={App}/>)
