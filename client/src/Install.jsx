import React, {useEffect, useRef, useState} from 'react'
import {Download, X} from 'lucide-react'

// The browser can offer installation before the profile menu is opened.
let offer
const desktop = !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) &&
  !(navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)
const windows = /Windows/i.test(navigator.userAgent)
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
  const [canPrompt,setCanPrompt] = useState(Boolean(offer))
  useEffect(() => {
    const hide = () => setHidden(true)
    const available = () => setCanPrompt(true)
    window.addEventListener('appinstalled',hide)
    window.addEventListener('beforeinstallprompt',available)
    return () => {
      window.removeEventListener('appinstalled',hide)
      window.removeEventListener('beforeinstallprompt',available)
    }
  },[])
  if(hidden)return null
  async function promptInstall(){
    if(offer){
      const prompt = offer
      offer = null
      setCanPrompt(false)
      try{
        const result = await prompt.prompt()
        if(result?.outcome==='accepted')dialog.current?.close()
        return
      }catch{
        // An expired prompt can still be replaced by the browser's menu.
      }
    }
    dialog.current?.showModal()
  }
  return <>
    <button type="button" className="installApp" onClick={()=>desktop?dialog.current?.showModal():promptInstall()}><Download size={16}/>{desktop?'Install on desktop':'Install Lifolio'}</button>
    <dialog ref={dialog} className="installGuide" aria-label="Install Lifolio">
      <div className="dialogBody">
        <div className="line"><h2>Install Lifolio</h2><button type="button" aria-label="Close" onClick={()=>dialog.current.close()}><X/></button></div>
        {desktop?<div className="desktopInstall">
          <p>Open your journal in its own window using your existing account.</p>
          {canPrompt?<button type="button" className="primary" onClick={promptInstall}>Install Lifolio</button>:
            <p>In Chrome or Edge, choose the install icon in the address bar. In Safari on Mac, choose <strong>File → Add to Dock</strong>.</p>}
          {windows&&<>
            <h3>Windows desktop shortcut</h3>
            <p>Save the shortcut to your Desktop. Double-click it to open Lifolio in your browser.</p>
            <a className="outline" download="Lifolio.url" href="/Lifolio.url"><Download size={16}/>Download shortcut</a>
          </>}
        </div>:<>
        <p>Open Lifolio from your home screen with your existing account.</p>
        <h3>iPhone or iPad</h3>
        <p>In Safari, tap <strong>Share</strong> → <strong>Add to Home Screen</strong>. Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.</p>
        <h3>Android</h3>
        <p>In Chrome, tap <strong>⋮</strong> → <strong>Add to Home screen</strong> → <strong>Install</strong>.</p>
        </>}
        <small>After signing in, choose Offline access in the profile menu to use your journal without internet.</small>
      </div>
    </dialog>
  </>
}
