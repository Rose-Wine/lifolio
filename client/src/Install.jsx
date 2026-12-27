import React, {useEffect, useRef, useState} from 'react'
import {Download, X} from 'lucide-react'

// The browser can offer installation before the profile menu is opened.
let offer
let installed = !!window.LifolioSteps || window.matchMedia('(display-mode: standalone)').matches || navigator.standalone
document.documentElement.classList.toggle('installedApp',!!installed)
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  offer = event
})
window.addEventListener('appinstalled', () => {
  installed = true
  offer = null
})

if (import.meta.env.PROD && !window.LifolioSteps && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => console.warn('Offline launch screen unavailable.'))
}

export function InstallButton(){
  const dialog = useRef(null)
  const [hidden,setHidden] = useState(Boolean(installed))
  useEffect(() => {
    const hide = () => setHidden(true)
    window.addEventListener('appinstalled',hide)
    return () => window.removeEventListener('appinstalled',hide)
  },[])
  if(hidden)return null
  async function install(){
    if(offer){
      const prompt = offer
      offer = null
      try{
        await prompt.prompt()
        return
      }catch{
        // An expired prompt can still be replaced by the browser's menu.
      }
    }
    dialog.current?.showModal()
  }
  return <>
    <button type="button" className="installApp" onClick={install}><Download size={16}/>Install Lifolio</button>
    <dialog ref={dialog} className="installGuide" aria-label="Install Lifolio">
      <div className="dialogBody">
        <div className="line"><h2>Install Lifolio</h2><button type="button" aria-label="Close" onClick={()=>dialog.current.close()}><X/></button></div>
        <p>Open Lifolio from your home screen with your existing account.</p>
        <h3>iPhone or iPad</h3>
        <p>In Safari, tap <strong>Share</strong> → <strong>Add to Home Screen</strong>. Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.</p>
        <h3>Android</h3>
        <p>In Chrome, tap <strong>⋮</strong> → <strong>Add to Home screen</strong> → <strong>Install</strong>.</p>
        <small>After signing in, choose Offline access in the profile menu to use your journal without internet.</small>
      </div>
    </dialog>
  </>
}
