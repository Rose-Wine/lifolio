import React,{useState,useEffect} from 'react'
import {Award,Flag,Plus,Trash2,LibraryBig,ScrollText,Mountain,Gift,Package} from 'lucide-react'
import {pretty} from './data'
import {Counter,useProgress} from './Progress.jsx'
import {withProgress} from './progress.js'

import {readAttachment} from './journal.js'

export const FileOwner=React.createContext(null)

export function Keepsake({item,link=false}){
  const owner=React.useContext(FileOwner)
  const [url,setUrl]=useState(null)
  useEffect(()=>{
    if(!item.fileKey)return
    let active=true,src
    readAttachment(owner,item.fileKey).then(file=>{
      if(active&&file){src=URL.createObjectURL(file);setUrl(src)}
    }).catch(()=>setUrl(null))
    return ()=>{active=false;if(src)URL.revokeObjectURL(src)}
  },[owner,item.fileKey])
  if(link)return url?<a href={url} download={item.filename}>Download {item.filename}</a>:<small>{item.filename}</small>
  if(item.type==='Milestone')return <Mountain/>
  if(item.type==='Belonging'&&!url)return item.acquisition==='Gift'?<Gift/>:<Package/>
  if(item.pdf)return <ScrollText/>
  return url?<img src={url} alt={item.title}/>:<Award/>
}

const tabs=[['Milestones',Flag],['Achievements',Award],['My collection',LibraryBig]]
export function Journey({rows,edit,add,tab,setTab,today,update}){
  const collection=tab===2
  const type=tab===0?'Milestone':'Achievement'
  const entries=rows.filter(r=>collection?r.type==='Achievement'||(r.type==='Milestone'&&r.status==='Completed'):r.type===type)
    .sort((a,b)=>b.date.localeCompare(a.date))
  return <div className="journey">
    <div className="journeyTabs">{tabs.map(([label,Icon],i)=>
      <button key={label} aria-pressed={tab===i} onClick={()=>setTab(i)}><Icon/>{label}</button>)}</div>
    <section>
      <div className="line">
        <h2>{['Milestones','Achievements','My collection'][tab]}</h2>
        {!collection&&<button className="primary" onClick={()=>add(type)}><Plus size={16}/>Add {type.toLowerCase()}</button>}
      </div>
      <p>{['Follow a longer project from its first day to the finish.','Keep a memory of a special moment, big or small.','Completed milestones and achievements, gathered here.'][tab]}</p>
      {entries.length===0?<div className="blankShelf">
        {collection?<LibraryBig/>:tab?<Award/>:<Mountain/>}
        <h2>{['What are you working toward?','What are you proud of?','A place for keepsakes'][tab]}</h2>
        <p>{['A course, a creative project, or a new skill.','A first prize, a certificate, or a personal first.','Finish a milestone or add an achievement to start your collection.'][tab]}</p>
        {collection&&<button className="link" onClick={()=>setTab(1)}>View achievements</button>}
      </div>:<div className={collection?'shelf':'journeyList'}>
        {entries.map(r=><React.Fragment key={r.id}><button className="keepsake" onClick={()=>edit(r)}>
          <div className="print"><Keepsake item={r}/></div>
          <div className="caption">
            <small>{r.category||r.status} · {r.type==='Milestone'&&!r.completed?'Target ':''}{pretty(r.date,{month:'short',day:'numeric',year:'numeric'})}</small>
            <h2>{r.title}</h2>
            {r.notes&&<p>{r.notes}</p>}
            {!collection&&r.type==='Milestone'&&<div className="progress"><progress value={r.progress} max="100"/><small>{r.progress}%</small></div>}
          </div>
        </button>
        {!collection&&r.countTotal>0&&<Counter item={r} today={today} save={update}/>}
        </React.Fragment>)}
      </div>}
    </section>
  </div>
}

export function JourneyEditor({item,today,update,remove}){
  const milestone=item.type==='Milestone'
  const [start,setStart]=useState(item.start||item.date)
  const progress=useProgress(item)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [detach,setDetach]=useState(false)
  async function submit(e){
    e.preventDefault()
    const {file,...fields}=Object.fromEntries(new FormData(e.currentTarget))
    let record={...item,...fields,title:fields.title.trim()}
    if(milestone){
      record=withProgress(record,progress.values,fields.completed)
    }
    if(file?.size>0&&!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)){
      setError('Choose a JPEG, PNG, WebP or PDF file.');return
    }
    setBusy(true)
    try{
      if(detach){delete record.fileKey;delete record.filename;delete record.pdf}
      if(file?.size){
        record.fileKey=crypto.randomUUID()
        record.filename=file.name
        record.pdf=file.type==='application/pdf'
      }
      await update(record,file?.size?new Map([[record.fileKey,file]]):undefined)
    }catch(err){setError(err.message)}
    finally{setBusy(false)}
  }
  async function discard(){
    if(!confirm('Delete this '+item.type.toLowerCase()+' and its keepsake?'))return
    try{
      setBusy(true)
      await remove()
    }finally{setBusy(false)}
  }
  return <form onSubmit={submit}>
    <label>Title<input required autoFocus name="title" pattern=".*\S.*" maxLength={120} defaultValue={item.title}/></label>
    {milestone?<><div className="line">
      <label>Start date<input required type="date" name="start" value={start} onChange={e=>setStart(e.target.value)}/></label>
      <label>Target date<input required type="date" min={start} name="target" defaultValue={item.target}/></label>
    </div>
    {progress.fields}
    <button className="link finish" type="button" disabled={progress.values.countTotal===0} onClick={progress.toggle}>{progress.values.progress===100?'Reopen milestone':'Mark complete'}</button>
    {progress.values.progress===100&&<label>Completion date<input required type="date" name="completed" min={start} max={today} defaultValue={item.completed||today}/></label>}
    </>:<>
      <label>Achievement date<input required type="date" name="date" max={today} defaultValue={item.date>today?today:item.date}/></label>
      <label>Category<input required name="category" maxLength={60} pattern=".*\S.*" placeholder="Education, art, personal…" defaultValue={item.category}/></label>
      {item.fileKey&&!detach&&<div className="line fileRow"><Keepsake item={item} link/><button type="button" className="danger" onClick={()=>setDetach(true)}>Remove file</button></div>}
      <label>Image or certificate (optional, up to 10 MB)<input type="file" name="file" accept="image/jpeg,image/png,image/webp,application/pdf"/></label>
    </>}
    <label>Description<textarea name="notes" defaultValue={item.notes} rows={3}/></label>
    {error&&<p role="alert">{error}</p>}
    <div className="line"><button disabled={busy} className="primary">Save {item.type.toLowerCase()}</button>
      {item.id!=null&&<button disabled={busy} type="button" className="danger" onClick={discard}><Trash2 size={16}/>Delete</button>}
    </div>
  </form>
}
