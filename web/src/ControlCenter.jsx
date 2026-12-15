import React, { useEffect, useId, useRef, useState } from 'react'
import {
  Activity, AppWindow, Bot, Braces, Check, ChevronRight, CircleAlert, FileClock,
  Folder, GitBranch, KeyRound, LayoutDashboard, Mail, Mic, Palette, Plug,
  RefreshCw, Save, Search, Settings2, Sheet, Smartphone, Store, Trash2
} from 'lucide-react'
import './control-center.css'

const defaults = {
  brand: 'Studio', hero: 'Virtual office', intro: 'Follow projects and the people working on them.',
  accent: '#ff792f', backgroundMotion: true, showArchitecture: true, showAgents: true,
  showTour: true, showRuns: true, defaultOffice: 'full'
}
const sections = [
  ['site', 'Frontend', LayoutDashboard], ['cindy', 'Cindy review', Bot],
  ['integrations', 'Connectors', Plug], ['audit', 'Audit log', FileClock]
]
const visibility = [
  ['showArchitecture', 'Architecture'], ['showAgents', 'Agents'],
  ['showTour', 'Video tour'], ['showRuns', 'Project replays']
]
const catalog = [
  ['github', 'GitHub', GitBranch], ['figma', 'Figma', Palette], ['apifox', 'Apifox', Braces],
  ['google-drive', 'Google Drive', Folder], ['google-sheets', 'Google Sheets', Sheet],
  ['gmail', 'Gmail', Mail], ['google-play', 'Google Play', Store],
  ['app-store', 'App Store', AppWindow], ['elevenlabs', 'ElevenLabs', Mic],
  ['device-simulator', 'Device Simulator', Smartphone]
]
const accentPattern = /^#[0-9a-f]{6}$/i
const invalidText = (value, multiline = false) => /[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|\/\//.test(value) ||
  (!multiline && /[\r\n\t]/.test(value)) ||
  /gh[pousr]_[\w-]{12,}|github_pat_|sk-[a-z0-9_-]{12,}|AKIA[A-Z0-9]{16}|BEGIN .*PRIVATE KEY|(?:password|passwd|secret|api[ _-]?key|authorization|access[ _-]?token)\s*[:=]\s*\S+/i.test(value)
const integrationKeys = ['enabled', 'account', 'scope']
const text = value => typeof value === 'string' ? value : ''
const timestamp = value => {
  const time = Date.parse(value)
  return Number.isFinite(time) ? new Date(time).toLocaleString() : 'No date recorded'
}

// Only the documented public fields enter the draft. Never spread a server
// connector or audit object into a form, report, or outgoing request.
function readView(data) {
  if (!Number.isSafeInteger(data?.revision) || !data.site || !data.cindy ||
      !Array.isArray(data.integrations) || !Array.isArray(data.audit)) throw Error('Invalid control view')
  const site = Object.fromEntries(Object.entries(defaults).map(([key, fallback]) =>
    [key, typeof data.site[key] === typeof fallback ? data.site[key] : fallback]))
  const integrations = catalog.flatMap(([id, label]) => {
    const row = data.integrations.find(item => item?.id === id)
    return row ? [{
      id, label: text(row.label) || label, enabled: row.enabled === true, account: text(row.account),
      scope: text(row.scope), configured: row.configured === true, updatedAt: text(row.updatedAt)
    }] : []
  })
  const { enabled, available, verifiedModel, reviewReady } = data.cindy
  return {
    revision: data.revision, site, integrations,
    cindy: { enabled: enabled === true, available: available === true,
      verifiedModel: text(verifiedModel), reviewReady: reviewReady === true },
    audit: data.audit.map(row => ({ at: text(row?.at), actor: text(row?.actor), action: text(row?.action) }))
  }
}

const changed = (a, b, keys) => keys.filter(key => a[key] !== b[key])
const changedSite = (a, b) => changed(a.site, b.site, Object.keys(defaults))
function changedConnectors(base, draft) {
  return draft.integrations.filter(row => {
    const original = base.integrations.find(item => item.id === row.id)
    return row.secret || row.clearSecret || changed(original, row, integrationKeys).length
  })
}

function makePatch(base, draft) {
  const payload = { revision: base.revision }
  if (changedSite(base, draft).length) payload.site = draft.site
  if (draft.cindy.enabled !== base.cindy.enabled) payload.cindy = { enabled: draft.cindy.enabled }
  const rows = changedConnectors(base, draft)
  if (rows.length) {
    payload.integrations = rows.map(({ id, enabled, account, scope, secret, clearSecret }) => ({
      id, enabled, account, scope, ...(clearSecret ? { clearSecret: true } : secret ? { secret } : {})
    }))
  }
  return payload
}

// Apply only locally edited fields over the current server version. Never
// silently rebase a draft, particularly a pending credential replacement.
function rebase(base, draft, latest) {
  const site = { ...latest.site }
  for (const key of changedSite(base, draft)) site[key] = draft.site[key]
  const cindy = { ...latest.cindy }
  if (base.cindy.enabled !== draft.cindy.enabled) cindy.enabled = draft.cindy.enabled
  const integrations = latest.integrations.map(current => {
    const old = base.integrations.find(row => row.id === current.id)
    const edited = draft.integrations.find(row => row.id === current.id)
    if (!old || !edited) return current
    const next = { ...current }
    for (const key of changed(old, edited, integrationKeys)) next[key] = edited[key]
    if (edited.secret) next.secret = edited.secret
    if (edited.clearSecret && current.configured) next.clearSecret = true
    return next
  })
  return { ...latest, site, cindy, integrations }
}

function Switch({ label, hint, value, onChange }) {
  const note = useId()
  return <label className="cc-switch">
    <span>{label}{hint && <span id={note} className="cc-help">{hint}</span>}</span>
    <input type="checkbox" role="switch" aria-label={label} aria-describedby={hint ? note : undefined}
      checked={value} onChange={e => onChange(e.target.checked)} />
  </label>
}

function Field({ label, value, onChange, limit, multiline, ...attrs }) {
  const Input = multiline ? 'textarea' : 'input'
  return <label className="cc-field">
    <span>{label}{limit && <span aria-hidden="true">{value.length} / {limit}</span>}</span>
    <Input {...attrs} aria-label={label} maxLength={limit} value={value}
      onChange={e => onChange(e.target.value)} />
  </label>
}

function Frontend({ site, update }) {
  const accent = accentPattern.test(site.accent) ? site.accent : defaults.accent
  const set = key => value => update({ ...site, [key]: value })
  return <div className="cc-site">
    <div className="cc-stack">
      <div><h3>Site identity</h3><p>Use plain text for the public homepage. Omit links and credentials.</p></div>
      <Field label="Brand name" value={site.brand} onChange={set('brand')} limit={32} required />
      <Field label="Full office heading" value={site.hero} onChange={set('hero')} limit={80} required />
      <Field label="Introduction" value={site.intro} onChange={set('intro')} limit={260} multiline rows={3} required />
      <div className="cc-colors">
        <Field label="Accent color" value={site.accent} onChange={set('accent')} limit={7}
          placeholder="#ff792f" spellCheck={false} aria-invalid={!accentPattern.test(site.accent)} />
        <input type="color" aria-label="Choose accent color" value={accent} onChange={e => set('accent')(e.target.value)} />
      </div>
      {!accentPattern.test(site.accent) && <p className="cc-warning" role="alert">Enter # followed by six hexadecimal digits.</p>}
    </div>
    <div className="cc-stack">
      <div className="cc-preview" style={{ '--preview-accent': accent }}>
        <div><strong><i />{site.brand || 'Brand name'}</strong><span>Draft preview</span></div>
        <b>{site.hero || 'Hero heading'}</b>
        <p>{site.intro || 'Introduction'}</p>
        <div className="cc-preview-links"><span>Office</span>
          {visibility.map(([key, label]) => site[key] && <span key={key}>{label}</span>)}
        </div>
        <div className="cc-preview-note">{site.defaultOffice === 'working' ? 'Working agents' : 'Full office'} · Motion {site.backgroundMotion ? 'on' : 'off'}</div>
      </div>
      <div><h3>Homepage sections</h3><p>Visibility controls do not restrict access to pages.</p></div>
      <div className="cc-grid">{visibility.map(([key, label]) =>
        <Switch key={key} label={label} value={site[key]} onChange={set(key)} />)}</div>
      <div className="cc-grid">
        <label className="cc-field">Default office view
          <select aria-label="Default office view" value={site.defaultOffice} onChange={e => set('defaultOffice')(e.target.value)}>
            <option value="full">Full office</option><option value="working">Working agents</option>
          </select>
        </label>
        <Switch label="Background motion" value={site.backgroundMotion} onChange={set('backgroundMotion')} />
      </div>
    </div>
  </div>
}

function Cindy({ saved, enabled, update }) {
  return <div className="cc-site">
    <div className="cc-stack">
      <div><h3>Cindy review policy</h3>
        <p>Allow assignment reviews through a verified Cindy model. This switch controls permission only.</p></div>
      <Switch label="Allow Cindy reviews" value={enabled} onChange={update}
        hint={enabled === saved.enabled ? 'Matches the saved policy' : 'Pending until saved'} />
      <p>The background worker reports its local access to Cindy. Its status expires after 4½ minutes. Saving these settings never contacts a model.</p>
    </div>
    <div className="cc-health">
      <h4>Last reported status</h4>
      <dl>
        <div><dt>Connection</dt><dd>{saved.available ? 'Available' : 'Unavailable'}</dd></div>
        <div><dt>Verified model</dt><dd>{saved.verifiedModel || 'None verified'}</dd></div>
        <div><dt>Saved permission</dt><dd>{saved.enabled ? 'Allowed' : 'Off'}</dd></div>
        <div><dt>Assignment reviews</dt><dd>{saved.reviewReady ? 'Ready' : 'Paused'}</dd></div>
      </dl>
      <p>{!saved.verifiedModel ? 'No model has been verified. This panel does not test the live connection.' :
        !saved.available ? 'The assignment worker has no recent connection report. Check the worker and its local Cindy connection.' :
        !saved.enabled ? 'Review permission is off.' :
        saved.reviewReady ? 'The service reports that the verified route is ready.' : 'The service has not marked this route ready.'}</p>
    </div>
  </div>
}

function Connectors({ rows, edits, update, query, setQuery, selected, select }) {
  const matches = rows.filter(row => (row.label + ' ' + row.id).toLowerCase().includes(query.trim().toLowerCase()))
  const active = matches.find(row => row.id === selected) || matches[0]
  const change = patch => update({ ...active, ...patch })
  function clear() {
    if (active.clearSecret) return change({ clearSecret: false })
    if (window.confirm('Clear the stored secret and account label for ' + active.label + ' when you save changes? Any replacement you typed will be discarded.')) {
      change({ secret: '', account: '', clearSecret: true })
    }
  }
  return <div className="cc-stack">
    <div><h3>Third-party connectors</h3>
      <p>These controls save policy drafts and encrypted credentials. Studio cannot run third-party operations from this panel.</p></div>
    <div className="cc-connectors">
      <div>
        <label className="cc-search"><Search aria-hidden="true" />
          <input type="search" aria-label="Search connectors" placeholder="Search connectors" value={query}
            onChange={e => setQuery(e.target.value)} autoComplete="off" />
        </label>
        <p className="cc-count" role="status">{matches.length} of {rows.length} connectors</p>
        <div className="cc-list" role="group" aria-label="Choose a connector">
          {matches.map(row => {
            const Icon = catalog.find(([id]) => id === row.id)[2]
            return <button type="button" key={row.id} aria-pressed={row.id === active.id}
              onClick={() => select(row.id)}>
              <Icon aria-hidden="true" /><span>{row.label}
                <span className="cc-help">{row.enabled ? 'Allowed' : 'Off'} · {row.configured ? 'Secret on file' : 'No secret'}
                  {edits.includes(row) && <em> · Edited</em>}</span></span><ChevronRight aria-hidden="true" />
            </button>
          })}
        </div>
      </div>
      {active ? <div key={active.id} className="cc-editor cc-stack">
        <div><h4>{active.label}</h4><p>{active.updatedAt ? 'Updated ' + timestamp(active.updatedAt) : 'No update recorded'}</p></div>
        <Switch label={'Allow ' + active.label} hint="Draft permission for this connector" value={active.enabled}
          onChange={enabled => change({ enabled })} />
        <Field label="Account label" limit={100} value={active.account} onChange={account => change({ account })}
          autoComplete="off" disabled={!!active.clearSecret} placeholder="Leave blank to keep the saved label" />
        <Field label="Permitted scope" value={active.scope} onChange={scope => change({ scope })}
          limit={250} multiline rows={2} placeholder="Describe the permitted projects and actions" />
        <p>Saved account labels are private. Use plain text without links or credentials. Scope describes policy and does not grant access.</p>
        <div className="cc-secret">
          <h4><KeyRound aria-hidden="true" /> {active.configured ? 'Secret on file' : 'No stored secret'}</h4>
          {active.clearSecret ? <p className="cc-warning" role="status">The stored secret and account label will be cleared when you save.</p> : <>
            <Field label={active.configured ? 'Rotate secret' : 'Set secret'} type="password" value={active.secret || ''}
              onChange={secret => change({ secret })} autoComplete="new-password" autoCapitalize="none"
              spellCheck={false} placeholder={active.configured ? 'Leave blank to keep the current secret' : 'Enter a new secret'} />
            <p>Stored values are never shown. A new value stays in this tab until you save or discard it.</p>
          </>}
          {active.configured && <button className={active.clearSecret ? '' : 'cc-danger'} type="button" onClick={clear}>
            {!active.clearSecret && <Trash2 aria-hidden="true" />}{active.clearSecret ? 'Undo clear' : 'Clear stored secret'}</button>}
        </div>
      </div> : <div className="cc-editor"><h4>{rows.length ? 'No matching connectors' : 'No connectors available'}</h4>
        {query && <button type="button" onClick={() => setQuery('')}>Clear search</button>}</div>}
    </div>
  </div>
}

function Audit({ records }) {
  return <div className="cc-stack">
    <div><h3>Recent changes</h3><p>Saved actions, administrators and times. Secret values are excluded.</p></div>
    {records.length ? <ol className="cc-audit">{records.map(({ at, actor, action }, index) =>
      <li key={index}><Activity aria-hidden="true" /><div><strong>{action || 'Settings updated'}</strong>
        <p>{actor || 'Unknown administrator'}</p></div><time>{timestamp(at)}</time></li>
    )}</ol> : <p>No changes have been recorded yet.</p>}
  </div>
}

function conflictSummary(previous, latest) {
  const labels = { brand: 'Brand name', hero: 'Hero heading', intro: 'Introduction', accent: 'Accent color',
    defaultOffice: 'Office view', backgroundMotion: 'Motion', ...Object.fromEntries(visibility) }
  const items = changedSite(previous, latest).map(key => labels[key])
  if (previous.cindy.enabled !== latest.cindy.enabled) items.push('Cindy permission')
  for (const row of previous.integrations) {
    const current = latest.integrations.find(item => item.id === row.id)
    if (!current || changed(row, current, [...integrationKeys, 'configured', 'updatedAt']).length) items.push(row.label)
  }
  return items.join(', ')
}

export default function ControlCenter({ api, onSaved }) {
  const [saved, setSaved] = useState(null)
  const [draft, setDraft] = useState(null)
  const [latest, setLatest] = useState(null)
  const [section, setSection] = useState('site')
  useEffect(() => {
    if (!saved) return
    const show = () => {
      const id = window.location.hash.slice(1)
      if (sections.some(([key]) => key === id)) {
        setSection(id)
        document.querySelector('.cc-nav')?.scrollIntoView({block:'center',behavior:'instant'})
      } else if (['members','settings','reports','invite'].includes(id)) {
        document.getElementById(id)?.scrollIntoView({block:'start',behavior:'instant'})
      }
    }
    show()
    window.addEventListener('hashchange', show)
    return () => window.removeEventListener('hashchange', show)
  }, [Boolean(saved)])
  const [query, setQuery] = useState('')
  const [selected, select] = useState('github')
  const [busy, setBusy] = useState('loading')
  const [notice, inform] = useState('')
  const [error, warn] = useState('')
  const request = useRef(0)
  const message = useRef(null)
  const edits = saved ? changedConnectors(saved, draft) : []
  const siteEdited = saved && changedSite(saved, draft).length > 0
  const cindyEdited = saved && saved.cindy.enabled !== draft.cindy.enabled
  const dirty = !!(siteEdited || cindyEdited || edits.length)
  const names = [siteEdited && 'Frontend', cindyEdited && 'Cindy', ...edits.map(row =>
    row.label + (row.clearSecret ? ' (clear secret)' : row.secret ? ' (new secret)' : ''))].filter(Boolean)
  const missing = latest && edits.some(edit => !latest.integrations.some(row => row.id === edit.id))

  function accept(view) {
    setSaved(view)
    setDraft(view)
    setLatest(null)
  }
  function edit(patch) {
    setDraft({ ...draft, ...patch })
    inform('')
    warn('')
  }
  function setConflict(view) {
    setLatest(view)
    inform('')
    warn('Another administrator saved changes. Your draft is still here.')
  }
  async function refresh() {
    const id = ++request.current
    setBusy('loading')
    warn('')
    inform('')
    try {
      const view = readView(await api('admin/control', 'GET'))
      if (id !== request.current) return
      if (dirty && saved.revision !== view.revision) return setConflict(view)
      if (dirty) {
        setSaved(view)
        setDraft(rebase(saved, draft, view))
        inform('Status refreshed. Your edits are still pending.')
      } else {
        accept(view)
        if (saved) inform('Latest settings loaded.')
      }
    } catch {
      if (id === request.current) warn(saved ? 'Could not refresh settings. Your draft is unchanged.' : 'Could not load the control center. Try again.')
    } finally {
      if (id === request.current) setBusy('')
    }
  }

  // The parent refreshes its own member directory on a timer. These drafts
  // remain scoped to this mounted panel and are never persisted in storage.
  useEffect(() => {
    refresh()
    return () => { request.current++ }
  }, [])
  useEffect(() => {
    if (!dirty) return
    function guard(e) { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])
  useEffect(() => {
    if (error && !busy) message.current?.focus()
  }, [error, busy])

  function discard() {
    if (window.confirm('Discard all unsaved edits, including new secrets, and restore saved settings?')) {
      accept(latest || saved)
      warn('')
      inform('Draft discarded. Saved settings restored.')
    }
  }
  function keep() {
    if (missing) return
    if (edits.some(row => row.clearSecret || row.secret) &&
        !window.confirm('Keep your pending secret changes on the latest revision? Saving may replace or clear a secret updated by someone else.')) return
    const merged = rebase(saved, draft, latest)
    setSaved(latest)
    setLatest(null)
    setDraft(merged)
    warn('')
    inform('Latest settings loaded with your edits. Review them before saving.')
  }
  async function save() {
    if (busy || !dirty || latest) return
    const { brand, hero, intro, accent } = draft.site
    if (siteEdited && (!brand.trim() || !hero.trim() || !intro.trim() ||
        invalidText(brand) || invalidText(hero) || invalidText(intro, true) || !accentPattern.test(accent))) {
      setSection('site')
      return warn('Use nonempty plain text without links or credentials. Enter the accent color in #RRGGBB format.')
    }
    const invalid = edits.find(row => invalidText(row.account) || invalidText(row.scope, true) ||
      (row.secret && (!row.secret.trim() || row.secret.length > 12000)))
    if (invalid) {
      setSection('integrations')
      select(invalid.id)
      setQuery('')
      return warn('Use plain text without links or credentials in the label and scope. A new secret must contain non-space characters and fit within 12,000 characters.')
    }
    const id = ++request.current
    warn('')
    inform('')
    setBusy('saving')
    let updated
    try {
      updated = readView(await api('admin/control', 'PATCH', makePatch(saved, draft)))
    } catch (err) {
      // Some API helpers expose only an Error message. Check the revision
      // without echoing server diagnostics, which could include submitted data.
      if (id !== request.current) return
      const conflict = err?.status === 409 || /409|stale|revision|conflict|controls changed|another administrator/i.test(err?.message || '')
      try {
        const view = readView(await api('admin/control', 'GET'))
        if (id !== request.current) return
        if (view.revision !== saved.revision) return setConflict(view)
      } catch { /* Keep the draft if the status check also fails. */ }
      if (id === request.current) warn(conflict ?
        'The saved revision changed. Reload settings to compare with your draft.' :
        'Could not confirm the save. Check your entries and reload settings before retrying. Your edits are still here.')
      return
    } finally {
      if (id === request.current) setBusy('')
    }
    if (id !== request.current) return
    accept(updated)
    inform('Changes saved · Revision ' + updated.revision)
    onSaved?.(updated.site)
  }

  if (!saved) return <section className="cc" aria-label="Control center">
    <div className="cc-top">{error ? <><p role="alert">{error}</p><button type="button" onClick={refresh}>Retry</button></> :
      <p role="status">Loading site and connector settings…</p>}</div>
  </section>
  const summary = conflictSummary(saved, latest || saved)
  return <section className="cc" aria-label="Control center">
    <div className="cc-top">
      <div><span className="cc-kicker"><Settings2 aria-hidden="true" /> Control center</span>
        <h2>Site &amp; integrations</h2></div>
      <div className="cc-tools"><span>Revision {saved.revision}</span>
        <button type="button" disabled={!!busy} onClick={refresh}><RefreshCw aria-hidden="true" />
          {busy === 'loading' ? 'Reloading…' : 'Reload settings'}</button></div>
    </div>
    <dl className="cc-status" aria-label="Saved status">
      <div><dt>Public brand</dt><dd>{saved.site.brand}</dd></div>
      <div><dt>Cindy connection</dt><dd>{saved.cindy.available ? 'Available' : 'Unavailable'}</dd></div>
      <div><dt>Reviews</dt><dd>{saved.cindy.reviewReady ? 'Ready' : 'Paused'}</dd></div>
      <div><dt>Connectors allowed</dt><dd>{saved.integrations.filter(row => row.enabled).length} / {saved.integrations.length}</dd></div>
    </dl>
    <div className="cc-nav" role="group" aria-label="Control center sections">
      {sections.map(([key, label, Icon]) => <button key={key} type="button" onClick={() => { setSection(key); window.history.replaceState(null, '', '#' + key) }}
        aria-label={label} aria-pressed={section === key}><Icon aria-hidden="true" />{label}
        {((key === 'site' && siteEdited) || (key === 'cindy' && cindyEdited) || (key === 'integrations' && edits.length > 0)) &&
          <i aria-label="Unsaved changes" role="img" />}</button>)}
    </div>
    {(error || latest) && <div className="cc-alert" tabIndex={-1} ref={message} role="alert">
      <strong><CircleAlert aria-hidden="true" />{error || 'A newer revision is available.'}</strong>
      {latest && <>
        <p>Revision {latest.revision} is available.{summary && ' Changed settings include ' + summary + '.'} Keeping your edits replaces only fields you edited. Review before saving.</p>
        {missing && <p>An edited connector is no longer available. Copy any non-sensitive notes before discarding your draft.</p>}
        <div className="cc-tools"><button type="button" onClick={keep} disabled={!!busy || missing}>Keep my edits on latest</button>
          <button type="button" disabled={!!busy} onClick={discard}>Discard edits and reload</button></div>
      </>}
    </div>}
    <fieldset disabled={!!busy} className="cc-body" aria-label={sections.find(([key]) => key === section)[1]}>
      {section === 'site' && <Frontend site={draft.site} update={site => edit({ site })} />}
      {section === 'cindy' && <Cindy saved={saved.cindy} enabled={draft.cindy.enabled}
        update={enabled => edit({ cindy: { ...draft.cindy, enabled } })} />}
      {section === 'integrations' && <Connectors rows={draft.integrations} edits={edits} selected={selected}
        select={select} query={query} setQuery={setQuery} update={next => edit({
          integrations: draft.integrations.map(row => row.id === next.id ? next : row)
        })} />}
      {section === 'audit' && <Audit records={saved.audit} />}
    </fieldset>
    <div className="cc-save">
      <div role="status">
        {notice && <strong><Check aria-hidden="true" />{notice}</strong>}
        {dirty ? <p>Unsaved changes · {names.join(', ')}</p> : !notice && <p>All changes saved</p>}
      </div>
      <div className="cc-tools">
        {dirty && !latest && <button type="button" onClick={discard} disabled={!!busy}>Discard edits</button>}
        <button type="button" className="cc-primary" disabled={!!busy || !dirty || !!latest} onClick={save}>
          <Save aria-hidden="true" />{busy === 'saving' ? 'Saving…' : 'Save changes'}</button>
      </div>
    </div>
  </section>
}
