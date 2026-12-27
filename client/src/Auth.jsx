import {PrivateJournal} from './PrivateJournal'
import {signIn} from './signIn.js'
import {forget} from './remember.js'
import React, { useEffect, useRef, useState } from 'react'
import { ArrowRight, BookOpen, Eye, EyeOff, Sprout } from 'lucide-react'
import './auth.css'
import { ThemeButton } from './ThemeButton'
import { InstallButton } from './Install'
import {lockOffline,offlineUser,trustedAccount} from './offline'

async function request(path, body, account) {
  const response = await fetch('/api/auth/' + path, {
    method: body ? (path === 'profile' ? 'PUT' : 'POST') : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Lifolio': '1', 'X-Account': account || '' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000)
  }).catch(() => null)
  if (response?.status === 204) return null
  const data = response && await response.json().catch(() => null)
  if (!response?.ok || !data?.user) {
    const error = new Error(data?.error || 'Cannot reach Lifolio. Check your connection and try again.')
    error.status = response?.status
    throw error
  }
  return data.user
}

function Cover() {
  return <div className="journalCover">
    <div className="logo"><span><Sprout/><BookOpen/></span>Lifolio</div>
    <svg viewBox="0 0 320 200" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="160" cy="100" r="83"/><circle cx="160" cy="100" r="87" strokeDasharray="1 5"/>
      <circle cx="178" cy="77" r="23" fill="currentColor"/>
      <path d="M100 57q6 -1 11 5q2 -7 10 -8M126 41q5 0 8 4q2 -5 7 -6M120 71q4 0 7 4q2 -6 8 -6"/>
      <path d="M22 111q63 -39 142 3t136 3M40 126q60 -36 126 0t110 9M75 143q49 -24 97 0t74 8M98 155q34 -14 67 1t45 9M129 166q16 -2 38 8M134 101q38 -27 79 1M159 111q89 -53 140 -5M186 123q58 -32 108 -12"/>
      {[52,71,88,228,249,267].map((x,i)=><g key={x} transform={`translate(${x} ${i<3?98:95}) scale(${[.65,1,.55,.65,1.12,.62][i]})`}>
        <path d="M0 0v-56M-12 -6L0 -31 12 -6M-10 -17L0 -41 10 -17M-7 -30L0 -51 7 -30" fill="var(--cover)"/>
      </g>)}
    </svg>
    <div>One day at a time.</div>
  </div>
}

function Remember(){
  return <label className="rememberDevice"><input type="checkbox" name="remember"/>Remember this device for 30 days</label>
}

function AccessForm({ enter, notice }) {
  const [mode,setMode]=useState('login')
  const [legacy,setLegacy]=useState(false)
  const register=mode==='register',recover=mode==='recover'
  function change(value){setMode(value);setLegacy(false);setError('');setVisible(false)}
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(notice)
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      if(recover&&fields.password!==fields.confirm)throw new Error('Passwords do not match.')
      const result=await signIn(request,mode,fields,!!fields.remember,legacy)
      enter(result.user,result)
    } catch (err) {
      if(mode==='login'&&err.status===409){
        setLegacy(true)
        setError('One-time upgrade for older accounts. Continue to verify your password with the original login server over HTTPS. Future logins send a separate credential.')
      }else setError(err.message)
      setBusy(false)
    }
  }
  return <form onSubmit={submit} className="accessForm">
    <div className="accessHeading"><h1>{recover?'Recover your account':register ? 'Create an account' : 'Welcome back'}</h1><ThemeButton compact/></div>
    <p>{recover?'Paste your saved recovery key and choose a new password.':register ? 'Start your personal journal.' : 'Log in to open your journal.'}</p>
    <fieldset disabled={busy} key={mode}>
      {register && <label>Display name<input required name="name" autoComplete="nickname" maxLength={24} pattern=".*\S.*"/></label>}
      <label>Email<input onChange={()=>setLegacy(false)} required name="email" type="email" autoComplete="username" maxLength={254}/></label>
      {recover&&<label>Recovery key<input required name="recovery" type="password" autoComplete="off"/></label>}
      <label htmlFor="password">{recover?'New password':'Password'}</label>
      <div className="passwordField">
        <input required id="password" name="password" type={visible ? 'text' : 'password'}
          autoComplete={register||recover ? 'new-password' : 'current-password'} minLength={register||recover ? 15 : 1} maxLength={256}/>
        <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={()=>setVisible(!visible)}>
          {visible ? <EyeOff/> : <Eye/>}
        </button>
      </div>
      {recover&&<label>Confirm new password<input required type="password" name="confirm" autoComplete="new-password"/></label>}
      <Remember/>
      {register && <small>Use at least 15 characters. A few words work well.</small>}
      {error && <p role="alert">{error}</p>}
      <button className="primary">{busy ? 'Please wait…' : recover?'Reset password':legacy?'Upgrade and log in':register ? 'Create account' : 'Log in'}<ArrowRight size={17}/></button>
      <div className="accessSwitch">{register||recover ? 'Already have an account?' : 'New to Lifolio?'}{' '}
        <button type="button" onClick={()=>change(register||recover?'login':'register')}>
          {register||recover ? 'Log in' : 'Create account'}
        </button>
        {mode==='login'&&<div><button type="button" onClick={()=>change('recover')}>Forgot password?</button></div>}
      </div>
    </fieldset>
    <InstallButton/>
  </form>
}

export function Auth({ journal: Journal }) {
  useEffect(()=>{window.LifolioUpdates?.rendered()},[])
  const [user, setUser] = useState()
  const [notice, setNotice] = useState('')
  const channel = useRef(null)
  const seed=useRef(null)
  const version = useRef(0)
  useEffect(()=>{
    if ('BroadcastChannel' in window) channel.current = new BroadcastChannel('lifolio.auth')
    const check = async () => {
      const current = ++version.current
      try {
        if(!navigator.onLine)throw new Error('Reconnect to sign in, or enable offline access on this device while online.')
        const account = await request('me')
        if (current === version.current) {
          if(trustedAccount()!==account.id)lockOffline()
          setUser(account)
        }
      } catch (error) {
        if (current !== version.current) return
        if (error.status === 401) {seed.current=null;lockOffline();setUser(null)}
        else {
          const cached=await offlineUser().catch(()=>null)
          if(current!==version.current)return
          setUser(previous => previous === undefined ? cached : previous)
        }
        setNotice(error.status === 401 ? '' : error.message)
      }
    }
    if (channel.current) channel.current.onmessage = () => {seed.current=null;setUser(undefined);check()}
    check()
    const timer = setInterval(check, 5 * 60 * 1000)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    window.addEventListener('lifolio:expired',check)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
      window.removeEventListener('lifolio:expired',check)
      channel.current?.close()
    }
  }, [])

  function switchAccount(account,initial=null) {
    seed.current=initial
    version.current++
    lockOffline()
    location.hash = 'my-day'
    setNotice('')
    setUser(account)
    channel.current?.postMessage('changed')
  }
  async function logout() {
    try {
      await forget().catch(()=>{})
      await request('logout', {})
      switchAccount(null)
    } catch (error) {
      window.alert('Log out failed. ' + error.message)
    }
  }
  async function saveProfile(fields) {
    try {
      const account = await request('profile', fields, user.id)
      setUser(previous => previous?.id === account.id ? account : previous)
    } catch (error) {
      if (error.status === 401) {setNotice(error.message);setUser(null)}
      throw error
    }
  }
  if (user) return <PrivateJournal Remember={Remember} initial={seed} Cover={Cover} Journal={Journal} refresh={account=>setUser(old=>old?.id===account.id?account:old)} key={user.id} user={user} logout={logout} saveProfile={saveProfile}/>
  return <div className="access">
    <div className="accessBook">
      <Cover/>
      {user === undefined ? <p role="status">Opening Lifolio…</p> : <AccessForm enter={switchAccount} notice={notice}/>}
    </div>
  </div>
}
