import React, { useEffect, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import './release-notice.css'

// An open tab keeps running the bundle it loaded. When the server publishes a
// new entry bundle, offer a reload instead of silently showing old screens.
const loadedEntry = () =>
  document.querySelector('script[type="module"][src*="/assets/index-"]')?.getAttribute('src')

export default function ReleaseNotice() {
  const [ready, setReady] = useState(false)
  const [dismissed, dismiss] = useState(false)

  useEffect(() => {
    const current = loadedEntry()
    if (!current) return undefined
    let alive = true
    let last = 0
    const check = async () => {
      if (document.hidden || Date.now() - last < 60000) return
      last = Date.now()
      try {
        const response = await fetch('/', { cache: 'no-store', credentials: 'same-origin' })
        if (!response.ok) return
        const latest = (await response.text()).match(/\/assets\/index-[\w-]+\.js/)?.[0]
        if (alive && latest && latest !== current) setReady(true)
      } catch {
        // Offline or blocked: try again on the next focus or interval.
      }
    }
    const timer = setInterval(check, 5 * 60 * 1000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      alive = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [])

  if (!ready || dismissed) return null
  return (
    <div className="release-notice" role="status">
      <span>Nexora Studio has been updated.</span>
      <button type="button" className="release-reload" onClick={() => location.reload()}>
        <RefreshCw aria-hidden="true" /> Reload
      </button>
      <button type="button" className="release-dismiss" aria-label="Dismiss update notice" onClick={() => dismiss(true)}>
        <X aria-hidden="true" />
      </button>
    </div>
  )
}
