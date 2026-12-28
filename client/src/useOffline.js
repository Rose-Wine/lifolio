import {useEffect,useRef,useState} from 'react'
import {fetchRows,openJournal,persist,sendChanges} from './journal.js'
import {acknowledge,activate,alreadySaved,checkRevision,conflictGroup,deviceRecord,enqueue,
  lockOffline,snapshot,trustedAccount} from './offline.js'

export function useOffline(user,today,setJournal,setReady,setProblem){
  const id=user.id
  const current=useRef(null)
  const running=useRef(false)
  const alive=useRef(false)
  const [record,setRecord]=useState(null)
  const [offline,setOffline]=useState(!navigator.onLine)
  const [message,setMessage]=useState('')
  const [conflict,setConflict]=useState(null)

  function show(value){
    current.current=value
    setRecord(value)
    if(value)setJournal(value.journal)
  }
  async function start(){
    const stored=await deviceRecord(id).catch(()=>null)
    if(!alive.current)return
    if(!stored){
      if(trustedAccount()===id)throw new Error('Offline data unavailable. Check your device storage.')
      const journal=await openJournal(id,today)
      if(alive.current)setJournal(journal)
    }else{
      let next=stored
      if(!stored.queue.length&&navigator.onLine){
        let fresh
        try{fresh=await openJournal(id,today)}
        catch(error){
          if(error.status===401)throw error
          setOffline(true)
        }
        if(fresh&&alive.current)next=await deviceRecord(id,latest=>{
          checkRevision(latest,stored.revision)
          return snapshot(user,fresh)
        })
      }
      if(!alive.current)return
      activate(id)
      show(next)
    }
    if(alive.current)setReady(true)
  }

  async function sync(){
    if(!alive.current||!current.current?.queue.length||running.current||!navigator.onLine)return
    running.current=true
    setMessage('Syncing…')
    try{
      while(alive.current&&current.current?.queue.length&&trustedAccount()===id){
        const batch=current.current.queue[0]
        try{
          await sendChanges(id,batch.changes)
        }catch(error){
          if(![400,409,413].includes(error.status))throw error
          const rows=await fetchRows(id)
          if(!alreadySaved(batch,rows)){
            if(alive.current&&current.current?.queue[0].id===batch.id)
              setConflict({rows,error:error.message})
            setMessage('')
            return
          }
        }
        const updated=await deviceRecord(id,value=>acknowledge(value,batch))
        if(!alive.current||!updated)return
        if(updated.revision!==current.current?.revision){
          setProblem('Changes from another tab are available. Reload before editing.')
          return
        }
        show(updated)
        setOffline(false)
      }
      setMessage('')
    }catch(error){
      if(error.status===401)window.dispatchEvent(new Event('lifolio:expired'))
      setMessage('Saved on this device. Waiting to sync.')
    }finally{running.current=false}
  }

  useEffect(()=>{
    alive.current=true
    start().catch(error=>{if(alive.current)setProblem(error.message)})
    return ()=>{alive.current=false}
  },[id])

  const pending=record?.queue.length||0
  useEffect(()=>{
    const retry=()=>{
      setOffline(!navigator.onLine)
      if(!conflict)sync()
    }
    const disconnected=()=>setOffline(true)
    const resume=()=>{if(!document.hidden)retry()}
    window.addEventListener('online',retry)
    window.addEventListener('offline',disconnected)
    document.addEventListener('visibilitychange',resume)
    if(pending&&!conflict)sync()
    const timer=pending&&!conflict?setInterval(retry,20000):null
    return ()=>{
      clearInterval(timer)
      window.removeEventListener('online',retry)
      window.removeEventListener('offline',disconnected)
      document.removeEventListener('visibilitychange',resume)
    }
  },[pending,conflict])

  async function save(journal,patch,files,onlineOnly=false){
    const previous=current.current
    if(previous&&!files?.size&&!onlineOnly){
      const updated=await deviceRecord(id,value=>{
        checkRevision(value,previous.revision)
        if(trustedAccount()!==id)throw new Error('Sign in again before saving.')
        return enqueue(value,patch)
      })
      show(updated)
      return
    }
    if(!navigator.onLine)throw new Error(files?.size?'Reconnect before uploading files.':'Enable Offline access in your profile while connected first.')
    if(previous?.queue.length)throw new Error('Wait for pending changes to sync before uploading files.')
    if(previous&&onlineOnly&&previous.journal!==journal)throw new Error('Journal changed. Reopen your backup before restoring.')
    const next=await persist(id,journal,patch,files)
    if(previous){
      show(await deviceRecord(id,value=>{
        checkRevision(value,previous.revision)
        return snapshot(user,next)
      }))
    }else setJournal({...next,importWarning:journal.importWarning})
    return next
  }
  async function enable(journal){
    if(!navigator.onLine)throw new Error('Connect to the internet to set up offline access.')
    if(import.meta.env.PROD&&!window.LifolioSteps){
      if(!navigator.serviceWorker||!window.caches)throw new Error('Offline launch isn’t supported by this browser.')
      // An older worker may still be active while the new app files are downloading.
      const downloaded=async()=>{
        await navigator.serviceWorker.ready
        const script=document.querySelector('script[type="module"][src]')?.src
        for(let attempt=0;attempt<60;attempt++){
          if(await caches.match(script)&&await caches.match('/'))return
          await new Promise(resolve=>setTimeout(resolve,500))
        }
        throw new Error('Still downloading Lifolio. Try again shortly.')
      }
      await Promise.race([downloaded(),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Offline setup timed out. Reopen Lifolio while online and try again.')),32000))])
    }
    const stored=await deviceRecord(id,existing=>existing||snapshot(user,journal))
    activate(id)
    show(stored)
    navigator.storage?.persist?.().catch(()=>{})
  }
  async function disable(){
    await deviceRecord(id,value=>{
      if(value?.queue.length)throw new Error('Sync changes first so they are not lost.')
      return null
    })
    lockOffline()
    show(null)
    setMessage('')
  }
  const review=conflict&&record?.queue.length?conflictGroup(record,conflict.rows):null
  async function resolve(useMine){
    const next=await deviceRecord(id,value=>{
      checkRevision(value,record.revision)
      if(value.queue[0]?.id!==record.queue[0].id)throw new Error('Reload before reviewing these changes.')
      return useMine?review.retry():review.reset
    })
    show(next)
    setConflict(null)
  }
  const status=review?'Sync paused. Review changes.':
    offline?(pending?'Offline · Saved on this device':'Offline · Using this device’s copy'):
    pending?message||'Saved on this device. Waiting to sync.':''
  return {enabled:!!record,status:record?status:'',pending,review,reason:conflict?.error,resolve,enable,disable,save,sync}
}
