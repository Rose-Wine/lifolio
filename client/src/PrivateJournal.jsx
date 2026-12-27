import React,{useEffect,useState} from 'react'
import {activateKey,createVault,lock,protectProfile,revealProfile,unlock} from './vault.js'
import {fetchRows} from './journal.js'

async function setup(user,created){
  const response=await fetch('/api/vault',{
    method:'POST',headers:{'Content-Type':'application/json','X-Account':user.id,'X-Lifolio':'1'},
    body:JSON.stringify({vault:created.vault,profile:await protectProfile(user.id,user,created.key)})
  })
  if(!response.ok)throw new Error('Could not confirm setup. Reconnect and reload before trying again.')
  return (await response.json()).user
}

export function PrivateJournal({user,Journal,logout,saveProfile,Cover,refresh}){
  const [opened,setOpened]=useState()
  const [pending,setPending]=useState(null)
  const [backup,setBackup]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const setupMode=!user.vault
  useEffect(()=>()=>lock(),[])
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
      if(!crypto.subtle)throw new Error('Use HTTPS or localhost to open a private journal.')
      const secret=fields.get('secret')
      if(setupMode&&!pending){
        if(secret!==fields.get('repeat'))throw new Error('The passphrases do not match.')
        setPending(await createVault(user.id,secret))
        return
      }
      let account=user,key
      if(setupMode){
        if(fields.get('confirmation')!==pending.recovery.slice(-6))throw new Error('Check the last six characters.')
        account=await setup(user,pending)
        key=pending.key
        refresh(account)
        setPending(null)
      }else{
        try{key=await unlock(user.id,user.vault,secret,backup)}
        catch{throw new Error('Could not unlock. Check your passphrase or backup key.')}
      }
      const profile=await revealProfile(account,key)
      activateKey(account.id,key)
      if(setupMode)await fetchRows(account.id)
      setOpened({key,profile})
    }catch(err){
      lock()
      setError(err.message)
    }finally{setBusy(false)}
  }
  if(opened)return <Journal user={opened.profile} logout={logout}
    lockJournal={()=>window.location.reload()}
    saveProfile={async fields=>saveProfile(await protectProfile(user.id,fields))}/>
  return <div className="access"><div className="accessBook"><Cover/>
    <form className="accessForm" onSubmit={submit}>
      <fieldset disabled={busy} key={pending?'save':backup?'backup':'password'}>
        <h1>{pending?'Keep your backup key':setupMode?'Protect your journal':'Unlock your journal'}</h1>
        {pending?<>
          <p>Save this key in your password manager. If you lose both your passphrase and this key, Lifolio cannot recover your writing.</p>
          <label>Backup key<input readOnly value={pending.recovery} onFocus={e=>e.target.select()}/></label>
          <label>Confirm the last six characters<input required autoComplete="off" name="confirmation" /></label>
        </>:<>
          <p>{setupMode?'Choose a unique passphrase, different from your login password. This device will encrypt existing journal text and profile notes. Keep both secrets private.':'Your writing opens on this device. Lifolio never receives your journal passphrase.'}</p>
          <label>{backup?'Backup key':'Journal passphrase'}<input name="secret" type="password" required minLength={setupMode?15:1}
            maxLength={512} autoComplete={setupMode?'new-password':'off'} placeholder={setupMode?'At least 15 characters':''}/></label>
          {setupMode&&<label>Repeat passphrase<input name="repeat" required type="password" autoComplete="new-password"/></label>}
        </>}
        {error&&<p role="alert">{error}</p>}
        <button className="primary">{busy?'Please wait…':pending?'Encrypt my journal':setupMode?'Create backup key':'Unlock'}</button>
        <div className="accessSwitch">
          {!setupMode&&<button type="button" onClick={()=>{setBackup(!backup);setError('')}}>{backup?'Use passphrase':'Use backup key'}</button>}
          {pending&&<button type="button" onClick={()=>setPending(null)}>Start over</button>}
          {' '}<button type="button" onClick={logout}>Log out</button>
        </div>
      </fieldset>
    </form>
  </div></div>
}
