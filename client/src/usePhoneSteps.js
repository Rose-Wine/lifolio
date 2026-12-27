import {useEffect,useRef,useState} from 'react'
import {mergePhoneSteps} from './phoneSteps.js'
import {stepLabel} from './activity.js'
import {key} from './data.js'

const bridge=window.LifolioSteps
export const nativeApp=!!bridge
const builtIn=bridge?.builtIn()

export function usePhoneSteps(account,today,ready,blocked,rows,commit){
  const storage='lifolio.steps.'+account
  const [since,setSince]=useState(()=>nativeApp?localStorage.getItem(storage):null)
  const [message,setMessage]=useState('')
  const [pending,setPending]=useState(null)
  const request=useRef(null)
  const [working,setWorking]=useState(false)

  function read(connect=false){
    if(!nativeApp||document.hidden||request.current||(!connect&&!since))return
    const token=crypto.randomUUID()
    request.current=token
    setMessage('Checking steps…')
    try{bridge.read(token,connect,since||key())}
    catch{request.current=null;setMessage('Could not reach the phone’s step counter.')}
  }
  function stop(){
    request.current=null
    setPending(null)
    setSince(null)
    localStorage.removeItem(storage)
    setMessage('Imports stopped. Existing entries are unchanged.')
  }
  useEffect(()=>{
    if(!nativeApp||!ready)return
    function result({detail}){
      if(!request.current||detail.token!==request.current)return
      request.current=null
      if(detail.error){setMessage(detail.error);return}
      const start=since||key()
      localStorage.setItem(storage,start)
      setSince(start)
      setPending({totals:detail.totals,from:start})
      const count=detail.totals[key()]
      setMessage(count==null?'Connected. Waiting for steps from your phone.':stepLabel(count)+' on your phone today.')
    }
    const resume=()=>{if(!document.hidden)read()}
    window.addEventListener('lifolio:steps',result)
    document.addEventListener('visibilitychange',resume)
    window.addEventListener('lifolio:resume',resume)
    const timer=setInterval(resume,300000)
    if(since)read()
    return ()=>{
      clearInterval(timer)
      window.removeEventListener('lifolio:steps',result)
      window.removeEventListener('lifolio:resume',resume)
      document.removeEventListener('visibilitychange',resume)
    }
  },[ready,since,today,account])

  // Defer imports until all editors have closed and any other writes have finished.
  useEffect(()=>{
    if(!pending||blocked||working||!ready)return
    const next=mergePhoneSteps(rows,pending.totals,pending.from,today)
    setPending(null)
    if(next===rows)return
    setWorking(true)
    commit(next).then(ok=>{
      if(!ok)setMessage('Could not save phone steps. Try syncing again.')
    }).finally(()=>setWorking(false))
  },[pending,blocked,working,ready,rows,today])

  if(!nativeApp)return null
  return {builtIn,enabled:!!since,message,stop,connect:()=>read(true)}
}
