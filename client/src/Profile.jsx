import React,{useState} from 'react'
import {PenLine,Plus,ChevronRight,BookOpen,Feather} from 'lucide-react'
import {timeline} from './timeline'
import {pretty} from './data'
import './profile.css'

export function Avatar({name,photo}){
  return photo?<img className="avatar" src={photo} alt=""/>:
    <span className="avatar">{Array.from(name)[0]?.toUpperCase()}</span>
}

async function thumbnail(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Choose a JPG, PNG or WebP picture.')
  if(file.size>10*1024*1024)throw new Error('Choose a picture of 10 MB or less.')
  const image=new Image()
  const url=URL.createObjectURL(file)
  try{
    image.src=url
    await image.decode()
    const side=Math.min(image.naturalWidth,image.naturalHeight)
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=Math.min(320,side)
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#fffaf0'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,canvas.width,canvas.height)
    const jpeg=canvas.toDataURL('image/jpeg',0.85)
    if(!jpeg.startsWith('data:image/jpeg;base64,')||jpeg.length>140000)throw new Error()
    return jpeg
  }catch{
    throw new Error('Could not prepare this picture. Try another image.')
  }finally{URL.revokeObjectURL(url)}
}

export function PhotoPicker({name,photo,setPhoto,disabled,setProcessing}){
  const picker=React.useRef(null)
  const [error,setError]=useState('')
  async function choose(event){
    const file=event.target.files[0]
    if(!file)return
    event.target.value=''
    setError('')
    setProcessing(true)
    try{setPhoto(await thumbnail(file))}
    catch(err){setError(err.message)}
    finally{setProcessing(false)}
  }
  return <>
    <div className="photoPicker">
      <Avatar name={name} photo={photo}/>
      <div>
        <strong>Profile picture</strong>
        <input ref={picker} hidden type="file" aria-label="Profile picture" accept="image/jpeg,image/png,image/webp" onChange={choose}/>
        <div className="photoActions">
          <button type="button" disabled={disabled} className="link" onClick={()=>picker.current.click()}>{photo?'Change photo':'Upload photo'}</button>
          {photo&&<button type="button" disabled={disabled} className="link" onClick={()=>{setError('');setPhoto('')}}>Remove</button>}
        </div>
        <small>JPG, PNG or WebP · Up to 10 MB</small>
      </div>
    </div>
    {error&&<p role="alert">{error}</p>}
  </>
}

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
      {db.photo?<img className="portrait" src={db.photo} alt={db.name}/>:
        <div className="portrait"><BookOpen/><span>{Array.from(db.name)[0].toUpperCase()}</span></div>}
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
