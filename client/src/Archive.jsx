import React,{useState} from 'react'
import {createPortal} from 'react-dom'
import {Archive,Download,Printer} from 'lucide-react'
import {createBackup,openBackup,restorePlan,diaryEntries} from './archive.js'
import {pretty,key,clock,money,total} from './data.js'
import './archive.css'

function download(blob,name){
  const link=document.createElement('a')
  link.download=name
  link.href=URL.createObjectURL(blob)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}

async function saveBackup(blob){
  const native=window.LifolioFiles
  if(!native){
    if(window.LifolioSteps)throw new Error('Update the Android app or use Lifolio in your browser to download a backup.')
    download(blob,'Lifolio-'+key()+'.lifolio')
    return
  }
  const token=crypto.randomUUID()
  if(!native.begin(token))throw new Error('Could not prepare the file. Check device storage.')
  for(let offset=0;offset<blob.size;offset+=32768){
    const chunk=new Uint8Array(await blob.slice(offset,offset+32768).arrayBuffer())
    if(!native.append(token,btoa(String.fromCharCode(...chunk))))throw new Error('Could not write the backup.')
  }
  native.save(token)
}

export function BackupPanel({user,journal,device,restore}){
  const [archive,setArchive]=useState(null)
  const [profile,setProfile]=useState(false)
  const [message,setMessage]=useState('')
  const [working,setWorking]=useState(false)
  const plan=React.useMemo(()=>archive&&restorePlan(journal,archive),[journal,archive])
  async function run(action){
    setWorking(true)
    setMessage('')
    try{await action()}catch(error){setMessage(error.message)}
    finally{setWorking(false)}
  }
  return <div className="archivePanel">
    <h3><Archive size={18}/>Encrypted backup</h3>
    <p>Save your journal, plans, spending, profile and attachments. Only this Lifolio account can open the file. Keep your recovery key separately.</p>
    {journal.rows.some(r=>r.fileKey)&&<small>Stay online while Lifolio collects your attachments.</small>}
    <button className="primary" disabled={working} onClick={()=>run(async()=>{
      const backup=await createBackup(user,journal)
      await saveBackup(backup)
      setMessage('Backup prepared. Keep the .lifolio file somewhere safe.')
    })}><Download size={16}/>Save backup</button>
    <hr/>
    <h3>Restore a backup</h3>
    <p>Only missing entries will be added. Existing entries stay as they are. Connect to the internet and finish syncing first. If interrupted, reload and select the file again to resume.</p>
    <label>Choose a .lifolio file<input type="file" disabled={working} onChange={e=>{
      const file=e.target.files[0]
      setArchive(null);setProfile(false)
      if(file)run(async()=>setArchive(await openBackup(user.id,file)))
    }}/></label>
    {working&&<p role="status">Preparing your files…</p>}
    {message&&<p role="status">{message}</p>}
    {plan&&<>
      <p>Saved {new Date(archive.created).toLocaleString()}<br/>{plan.count} new · {plan.skipped} already present · {plan.files.size} attachments to restore</p>
      <label className="archiveCheck"><input type="checkbox" checked={profile} onChange={e=>setProfile(e.target.checked)}/>Replace my profile details and photo with this copy</label>
      {!!device.pending&&<p>Waiting for your offline changes to sync.</p>}
      <button className="primary" disabled={working||!!device.pending||(!plan.count&&!profile)}
        onClick={()=>restore(plan,profile?archive.profile:null)}>Restore selected data</button>
    </>}
  </div>
}

export function PrintPages({entries}){
  return <div id="diaryPrint">
    {entries.map(entry=><article key={entry.day}>
      <div className="printBrand">Lifolio · My diary</div>
      <h1>{pretty(entry.day)}</h1>
      <DiarySummary {...entry}/>
      {entry.reflection?.trim()&&<><h2>Personal reflection</h2><p>{entry.reflection}</p></>}
    </article>)}
  </div>
}

export function PdfPanel({journal,day,today}){
  const [start,setStart]=useState(day)
  const [end,setEnd]=useState(day)
  const entries=React.useMemo(()=>start&&end&&end>=start?diaryEntries(journal,start,end,today):[],[journal,start,end,today])
  const unsupported=window.LifolioSteps&&!window.LifolioFiles
  return <div className="archivePanel">
    <p>Each day starts on a fresh page. Empty dates are skipped. The PDF contains readable personal writing, so save it privately.</p>
    <div className="archiveDates">
      <label>From<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
      <label>Through<input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label>
    </div>
    <p role="status">{!start||!end||start>end?'Choose a valid date range.':entries.length?entries.length+' '+(entries.length===1?'entry':'entries')+' · Choose “Save as PDF” in the print menu.':'No diary entries in this range.'}</p>
    {unsupported?<p>Update the Android app or use your browser to export PDFs.</p>:
      <button className="primary" disabled={!entries.length} onClick={()=>{
        if(window.LifolioFiles)window.LifolioFiles.printDiary()
        else window.print()
      }}><Printer size={16}/>Print / Save as PDF</button>}
    {!!entries.length&&createPortal(<PrintPages entries={entries}/>,document.body)}
  </div>
}

export function DiarySummary({day,today,activity,tasks,events,expenses,belongings,memories,keepsakes,reflection}){
  const join=items=>new Intl.ListFormat('en').format(items)
  const taskText=(status,intro)=>{
    const names=tasks.filter(r=>r.status===status).map(r=>'“'+r.title+'”')
    return names.length?intro+join(names)+'. ':''
  }
  return <>
    {activity&&<p>{activity}</p>}
    {!reflection?.trim()&&!activity&&!tasks.length&&!events.length&&!expenses.length&&!memories.length&&!keepsakes.length&&!belongings.length&&<p>A quiet page. What do I want to remember?</p>}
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
