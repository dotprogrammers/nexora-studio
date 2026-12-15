import React, {useEffect, useId, useRef, useState} from 'react'
import {ArrowRight, Check, Copy, FlaskConical, LogOut, RotateCcw, ShieldCheck, UserRound} from 'lucide-react'
import './demo-access.css'

const roles = [
  {key: 'user', label: 'Demo user', Icon: UserRound},
  {key: 'admin', label: 'Demo admin', Icon: ShieldCheck},
]

// Select the displayed value itself so manual copying still works on restricted browsers.
function selectAndCopy(element) {
  if (!element?.isConnected) return false
  try {
    const selection = window.getSelection()
    const range = document.createRange()
    range.selectNodeContents(element)
    selection.removeAllRanges()
    selection.addRange(range)
    if (!document.execCommand?.('copy')) return false
    selection.removeAllRanges()
    return true
  } catch {
    return false
  }
}

function DemoValue({label, field, value, feedback, copy}) {
  const ref = useRef(null)
  const name = `${label} ${field}`
  const copied = feedback?.name === name && feedback.copied
  return <div className="demo-access__value">
    <dt>{field}</dt>
    <dd>
      <code ref={ref}>{value || 'Unavailable'}</code>
      <button type="button" disabled={!value} className="demo-access__copy"
        aria-label={`Copy ${name}`} title={`Copy ${name}`}
        onClick={() => copy(name, value, ref.current)}>
        {copied ? <Check aria-hidden="true"/> : <Copy aria-hidden="true"/>}
      </button>
    </dd>
  </div>
}

export function DemoAccess({accounts, onQuick, busy = false, error = ''}) {
  const heading = useId()
  const [feedback, setFeedback] = useState(null)
  const attempt = useRef(0)
  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(() => setFeedback(null), feedback.copied ? 2500 : 9000)
    return () => clearTimeout(timer)
  }, [feedback])

  async function copy(name, value, element) {
    const current = ++attempt.current
    let copied = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value)
        copied = true
      }
    } catch {
      // Some mobile and embedded browsers deny clipboard writes even on a click.
    }
    if (current !== attempt.current || !element?.isConnected) return
    if (!copied) copied = selectAndCopy(element)
    setFeedback({name, copied})
  }

  return <section className="demo-access" aria-labelledby={heading}>
    <div className="demo-access__head">
      <h2 id={heading}>Quick sign-in</h2>
      <span className="demo-access__tag"><FlaskConical aria-hidden="true"/>Synthetic sandbox</span>
    </div>
    <div className="demo-access__note">This demo runs in your browser. Keep real data out.</div>
    <div className="demo-access__roles" aria-busy={busy}>
      {roles.map(({key, label, Icon}) => {
        const account = accounts?.[key]
        return <div key={key} className={`demo-access__role demo-access__role--${key}`}>
          <button type="button" className="demo-access__quick"
            disabled={busy || !account?.email || !account?.password}
            onClick={() => onQuick(key)}>
            <Icon aria-hidden="true"/>{label}<ArrowRight aria-hidden="true"/>
          </button>
          <dl aria-label={`${label} credentials`}>
            {['email', 'password'].map(field => <DemoValue key={field} field={field}
              label={label} value={account?.[field]} feedback={feedback} copy={copy}/>)}
          </dl>
        </div>
      })}
    </div>
    <div role="status" className="demo-access__status">
      {busy ? 'Opening demo…' : feedback && (feedback.copied
        ? `${feedback.name} copied.`
        : `Select the ${feedback.name} and choose Copy, or press Ctrl+C or ⌘C.`)}
    </div>
    {error && <div role="alert" className="demo-access__error">{error}</div>}
  </section>
}

export function DemoBanner({role, onReset, onExit}) {
  const label = roles.find(item => item.key === role)?.label || 'Studio demo'
  return <section className="demo-banner" aria-label="Demo session">
    <div className="demo-banner__body">
      <div className="demo-banner__message">
        <strong><FlaskConical aria-hidden="true"/>{label} · Browser simulation</strong>
        <div>Only sample data is used. Keep real data out.</div>
      </div>
      <div className="demo-banner__actions">
        <button type="button" onClick={() => onReset()}><RotateCcw aria-hidden="true"/>Reset demo</button>
        <button type="button" onClick={() => onExit()}><LogOut aria-hidden="true"/>Exit demo</button>
      </div>
    </div>
  </section>
}
