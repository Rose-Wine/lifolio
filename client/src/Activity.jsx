import React,{useEffect,useRef,useState} from 'react'
import {Footprints,Moon,Pencil,Plus} from 'lucide-react'
import {pretty,clock} from './data'
import {duration,sleepMinutes,sleepStartDate,stepDetector,stepLabel} from './activity.js'
import './activity.css'

const shortDate=date=>pretty(date,{month:'short',day:'numeric'})

export function Activity({sleep,steps,day,edit}){
  const length=sleepMinutes(sleep?.bedtime,sleep?.wake)
  return <section className="dayActivity" aria-label="Steps and sleep">
    <button onClick={()=>edit({type:'Steps',date:day,record:steps})}>
      <Footprints/><span><small>Steps</small><strong>{steps?stepLabel(steps.steps):'Add steps'}</strong></span>
      {steps?<Pencil/>:<Plus/>}
    </button>
    <button onClick={()=>edit({type:'Sleep',date:day,record:sleep})}>
      <Moon/><span><small>Sleep{length&&' · Woke '+shortDate(day)}</small><strong>{length?duration(length):'Add sleep'}</strong>
      {length&&<small>{clock(sleep.bedtime)} – {clock(sleep.wake)}</small>}</span>
      {sleep?<Pencil/>:<Plus/>}
    </button>
  </section>
}

function Walk({onStep}){
  const [running,setRunning]=useState(false)
  const [notice,setNotice]=useState('')
  const [asking,setAsking]=useState(false)
  const callback=useRef(onStep)
  callback.current=onStep
  const motion=window.DeviceMotionEvent
  const unavailable='Motion is unavailable. Enter the total from your phone instead.'
  useEffect(()=>{
    if(!running)return
    const detect=stepDetector()
    const timer=setTimeout(()=>{setRunning(false);setNotice(unavailable)},5000)
    function read(event){
      const stepped=detect(event.accelerationIncludingGravity,event.timeStamp)
      if(stepped===null)return
      clearTimeout(timer)
      if(stepped)callback.current()
    }
    function pause(){
      if(document.hidden){
        setRunning(false)
        setNotice('Counting paused. Save your steps or start again.')
      }
    }
    window.addEventListener('devicemotion',read)
    document.addEventListener('visibilitychange',pause)
    return ()=>{
      clearTimeout(timer)
      window.removeEventListener('devicemotion',read)
      document.removeEventListener('visibilitychange',pause)
    }
  },[running])
  if(!motion||!window.isSecureContext)return null
  async function start(){
    setAsking(true)
    setNotice('')
    try{
      if(motion.requestPermission&&await motion.requestPermission()!=='granted')throw new Error()
      setRunning(true)
    }catch{setNotice(unavailable)}
    finally{setAsking(false)}
  }
  return <div className="walk">
    <button type="button" className="outline" disabled={asking} onClick={running?()=>setRunning(false):start}>
      <Footprints size={17}/>{running?'Stop counting':'Count a walk'}
    </button>
    <small role="status">{notice||(running?'Counting… Keep this screen open. Save when finished.':
      'Adds estimated steps to the total above while this screen stays open. Motion stays on your phone.')}</small>
  </div>
}

export function ActivityEditor({item,today,commit,phone,close}){
  const {record,type,date}=item
  const [steps,setSteps]=useState(String(record?.steps??''))
  const [bed,setBed]=useState(record?.bedtime||'')
  const [wake,setWake]=useState(record?.wake||'')
  const sleep=type==='Sleep'
  const length=sleepMinutes(bed,wake)
  const start=sleepStartDate(date,bed,wake)
  return <form onSubmit={event=>{
    event.preventDefault()
    if(sleep?!length:steps==='')return
    commit(sleep?{bedtime:bed,wake}:{steps:Number(steps)})
  }}>
    {sleep?<>
      <p>Sleep is saved on the day you woke up, <strong>{pretty(date)}</strong>.</p>
      <label>Woke up · {shortDate(date)}<input required type="time" value={wake} onChange={e=>setWake(e.target.value)}/></label>
      <label>Fell asleep{start&&' · '+shortDate(start)}<input required type="time" value={bed} onChange={e=>setBed(e.target.value)}/></label>
      <p aria-live="polite">{length?duration(length)+' of sleep · '+(start===date?'Same day':'Overnight'):
        bed&&wake?'Choose different times.':'If bedtime is later than wake time, it counts as the night before.'}</p>
    </>:<>
      <p>{pretty(date)}</p>
      <label>Total steps<input required type="number" inputMode="numeric" min="0" max="999999" step="1" value={steps}
        placeholder="Enter your daily total" onChange={e=>setSteps(e.target.value)}/></label>
      {date===today&&(phone?<div className="walk">
        <strong>Automatic steps</strong>
        <small>Import daily totals from Health Connect into your encrypted journal starting today. Open and unlock Lifolio to sync.</small>
        <small>{phone.builtIn?'Health Connect can count steps while Lifolio is closed.':'This phone needs a fitness app or watch that writes steps to Health Connect.'}</small>
        <small>Manual totals override phone readings for that date.</small>
        {phone.message&&<small role="status">{phone.message}</small>}
        {phone.enabled?<div className="line">
          <button type="button" className="outline" onClick={phone.connect}>Sync now</button>
          <button type="button" className="link" onClick={phone.stop}>Stop imports</button>
        </div>:<button type="button" className="outline" onClick={phone.connect}>Enable automatic steps</button>}
        {phone.enabled&&<button type="button" className="link" onClick={close}>Done</button>}
      </div>:<Walk onStep={()=>setSteps(n=>String(Math.min(999999,Number(n)+1)))}/>)}
    </>}
    <div className="line">
      <button type="submit" className="primary" disabled={sleep?!length:steps===''||!!record?.phoneSteps&&Number(steps)===record.steps}>{sleep?'Save sleep':'Save steps'}</button>
      {record&&<button className="danger" type="button" onClick={()=>{if(confirm('Remove this entry for '+pretty(date)+'?'))commit(null)}}>Remove</button>}
    </div>
  </form>
}
