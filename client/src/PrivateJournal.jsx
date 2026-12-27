import React,{useEffect,useState} from 'react'
import {loginCredential,activateKey,lock,protectProfile,revealProfile} from './vault.js'
import {prepare} from './signIn.js'
import {forget,remember,recalled} from './remember.js'

export function PrivateJournal({user,Journal,logout,saveProfile,Cover,refresh,Remember,initial}){
  const [opened,setOpened]=useState()
  const [pending,setPending]=useState()
  const [checking,setChecking]=useState(true)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [backup,setBackup]=useState(false)
  const [copied,setCopied]=useState(false)
  const legacy=user.vault&&!user.vault.unified

  async function enter(result){
    const {user:account,key}=result
    const profile=await revealProfile(account,key)
    if(result.remember!==undefined){
      try{
        if(result.remember)await remember(account,key)
        else await forget()
      }catch{
        if(result.remember)window.alert('This browser could not remember the device. You can still unlock with your password.')
      }
    }
    activateKey(account.id,key)
    setOpened({key,profile})
    setPending(null)
  }
  useEffect(()=>{
    const seed=initial.current
    initial.current=null
    let live=true
    async function start(){
      if(seed?.user.id===user.id&&seed.key){
        if(seed.recovery)setPending(seed)
        else await enter(seed)
      }else if(user.vault?.unified){
        const key=await recalled(user).catch(()=>null)
        if(live&&key)await enter({user,key})
      }
    }
    start().catch(()=>setError('Unlock with your login password.')).finally(()=>setChecking(false))
    return ()=>{live=false;lock()}
  },[])
  useEffect(()=>{
    if(!opened||!user.privateProfile)return
    let current=true
    revealProfile(user,opened.key).then(profile=>{
      if(current)setOpened(old=>({...old,profile}))
    }).catch(()=>{if(current){lock();setOpened(null);setError('Could not open this profile. Reload to try again.')}})
    return ()=>{current=false}
  },[user,opened?.key])

  async function submit(event){
    event.preventDefault()
    if(busy)return
    const fields=new FormData(event.currentTarget)
    setError('')
    setBusy(true)
    try{
      if(pending)return await enter(pending)
      const result=await prepare(user,fields.get('password'),fields.get('old'),backup)
      result.remember=!!fields.get('remember')
      if(result.remember&&navigator.onLine){
        try{
          const response=await fetch('/api/auth/remember',{method:'POST',
            headers:{'Content-Type':'application/json','X-Account':user.id,'X-Lifolio':'1'},
            body:JSON.stringify({credential:await loginCredential(user.email,fields.get('password'))})})
          if(!response.ok)throw new Error()
        }catch{window.alert('Your current sign-in could not be extended. You may need to log in again sooner.')}
      }
      if(result.recovery){
        refresh(result.user)
        setPending(result)
      }else await enter(result)
    }catch(err){
      lock()
      setError(err.name==='OperationError'?'Check your password and try again.':err.message)
    }finally{setBusy(false)}
  }
  async function lockJournal(){
    try{await forget()}catch{window.alert('Could not clear the remembered key. Clear site data after syncing.');return}
    window.location.reload()
  }
  if(checking)return <div className="access"><p role="status">Opening Lifolio…</p></div>
  if(opened)return <Journal user={opened.profile} logout={logout} lockJournal={lockJournal}
    saveProfile={async fields=>saveProfile(await protectProfile(user.id,fields))}/>
  return <div className="access"><div className="accessBook"><Cover/>
    <form className="accessForm" onSubmit={submit}>
      <fieldset disabled={busy} key={pending?'save':'login'}>
        {pending?<>
          <h1>Save your recovery key</h1>
          <p>Keep this code in a password manager. You only need it if you forget your password. This is the only time it appears.</p>
          <code className="backupCode">{pending.recovery}</code>
          <button type="button" className="link" onClick={async()=>{
            try{await navigator.clipboard.writeText(pending.recovery);setCopied(true)}
            catch{setError('Select the code and copy it manually.')}
          }}>{copied?'Copied':'Copy recovery key'}</button>
          <p>If you lose both your password and this key, your writing cannot be recovered.</p>
        </>:user.loginVersion!==2?<><h1>Sign in again</h1><p>Log out and sign back in once to upgrade your journal.</p></>:<>
          <h1>Unlock Lifolio</h1>
          <p>Use your login password to open your journal.</p>
          <label>Password<input name="password" type="password" required maxLength={256} autoComplete="current-password"/></label>
          {legacy&&<>
            <label>{backup?'Previous backup key':'Previous journal passphrase'}<input type="password" name="old" required autoComplete="off"/></label>
            <button type="button" onClick={()=>setBackup(!backup)}>{backup?'Use previous passphrase':'Use previous backup key'}</button>
          </>}
          <Remember/>
        </>}
        {error&&<p role="alert">{error}</p>}
        {user.loginVersion===2&&<button className="primary">{busy?'Please wait…':pending?'I’ve saved it · Open Lifolio':'Unlock'}</button>}
        <div className="accessSwitch"><button type="button" onClick={logout}>Log out</button></div>
      </fieldset>
    </form>
  </div></div>
}
