import React, { useState } from 'react'
import { Moon, Sun } from 'lucide-react'

export function ThemeButton({ compact = false }) {
  const root = document.documentElement
  const [dark, setDark] = useState(root.dataset.theme === 'dark')
  const label = dark ? 'Light mode' : 'Dark mode'
  function toggle() {
    const theme = dark ? 'light' : 'dark'
    root.dataset.theme = theme
    setDark(!dark)
    try { localStorage.setItem('lifolio.theme', theme) } catch {
      // Storage can be disabled. The theme still works for this page.
    }
  }
  return <button type="button" className="themeButton" aria-label={label} title={label} onClick={toggle}>
    {dark ? <Sun size={compact ? 20 : 16}/> : <Moon size={compact ? 20 : 16}/>}
    {!compact && label}
  </button>
}
