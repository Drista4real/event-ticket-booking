import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'

const key = 'vepop-theme'

export function initializeTheme() {
  let preference
  try {
    preference = localStorage.getItem(key)
  } catch {
    // The switch still works when the browser blocks local storage.
  }
  document.documentElement.dataset.theme = preference === 'dark' || preference === 'light'
    ? preference
    : window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function ThemeButton({ labeled = false }: { labeled?: boolean }) {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const label = dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'
  function toggle() {
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    setDark(!dark)
    try {
      localStorage.setItem(key, next)
    } catch {
      // Use the current theme until the page is closed.
    }
  }
  return (
    <button className="theme-button" type="button" onClick={toggle} title={label}
      aria-label={labeled ? 'Giao diện tối' : label} aria-pressed={labeled ? dark : undefined}>
      {dark ? <Sun size={20} /> : <Moon size={20} />}
      {labeled && <>Giao diện tối <span aria-hidden="true" /></>}
    </button>
  )
}
