import React, { useEffect, useId, useRef, useState } from 'react'
import {
  Activity, AppWindow, Bot, Braces, Check, ChevronLeft, ChevronRight, CircleAlert, FileClock,
  Folder, GitBranch, KeyRound, LayoutDashboard, Mail, Mic, Palette, Plug,
  RefreshCw, Save, Search, Settings2, Sheet, Smartphone, Store, Trash2
} from 'lucide-react'
import { matching, paginate } from './directory.mjs'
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
function readView(data, demo) {
  if (!Number.isSafeInteger(data?.revision) || !data.site || !data.cindy ||
      !Array.isArray(data.integrations) || !Array.isArray(data.audit)) throw Error('Invalid control view')
  const site = Object.fromEntries(Object.entries(defaults).map(([key, fallback]) =>
    [key, typeof data.site[key] === typeof fallback ? data.site[key] : fallback]))
  site.defaultOffice = 'full'
  const integrations = catalog.flatMap(([id, label]) => {
    const row = data.integrations.find(item => item?.id === id)
    return row ? [{
      id, label: demo ? label : text(row.label) || label, enabled: row.enabled === true,
      ...(!demo && { account: text(row.account), scope: text(row.scope),
        configured: row.configured === true, updatedAt: text(row.updatedAt) })
    }] : []
  })
  const { enabled, available, verifiedModel, reviewReady } = data.cindy
  return {
    revision: data.revision, site, integrations,
    cindy: { enabled: enabled === true, ...(!demo && { available: available === true,
      verifiedModel: text(verifiedModel), reviewReady: reviewReady === true }) },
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

function makePatch(base, draft, demo) {
  const payload = { revision: base.revision }
  if (changedSite(base, draft).length) payload.site = draft.site
  if (draft.cindy.enabled !== base.cindy.enabled) payload.cindy = { enabled: draft.cindy.enabled }
  const rows = changedConnectors(base, draft)
  if (rows.length) {
    payload.integrations = rows.map(({ id, enabled, account, scope, secret, clearSecret }) => demo ? { id, enabled } : ({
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

function Frontend({ site, update, demo }) {
  const accent = accentPattern.test(site.accent) ? site.accent : defaults.accent
  const set = key => value => update({ ...site, [key]: value })
  return <div className="cc-site">
    <div className="cc-stack">
      <div><h3>Site identity</h3><p>{demo ? 'Use fictional copy to preview the demo homepage.' : 'Use plain text for the public homepage. Omit links and credentials.'}</p></div>
      <Field label="Brand name" value={site.brand} onChange={set('brand')} limit={32} required />
      <Field label="Homepage heading" value={site.hero} onChange={set('hero')} limit={80} required />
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
        <div className="cc-preview-note">Background motion {site.backgroundMotion ? 'on' : 'off'}</div>
      </div>
      <div><h3>Homepage sections</h3><p>Visibility controls do not restrict access to pages.</p></div>
      <div className="cc-grid">{visibility.map(([key, label]) =>
        <Switch key={key} label={label} value={site[key]} onChange={set(key)} />)}</div>
      <Switch label="Background motion" value={site.backgroundMotion} onChange={set('backgroundMotion')} />
    </div>
  </div>
}

function Cindy({ saved, enabled, update, demo }) {
  if (demo) return <div className="cc-stack">
    <div><h3>Cindy review policy</h3><p>Try changing the demo permission. No review will run and no data leaves this demo.</p></div>
    <Switch label="Allow Cindy reviews" value={enabled} onChange={update}
      hint={enabled === saved.enabled ? 'Saved demo policy' : 'Pending demo change'} />
  </div>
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

const connectorDefaults = { query: '', state: '', page: 1, size: '5' }
const auditDefaults = { query: '', actor: '', action: '', page: 1, size: '10' }

function SearchBox({ label, value, onChange }) {
  return <label className="cc-search"><Search aria-hidden="true" />
    <input type="search" aria-label={label} placeholder={label} value={value}
      onChange={e => onChange(e.target.value)} autoComplete="off" />
  </label>
}

function Filter({ label, name, value, options, onChange }) {
  return <label className="cc-filter">{label}
    <select aria-label={name} value={value} onChange={e => onChange(e.target.value)}>
      {options.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
    </select>
  </label>
}

function Results({ label, total, count, pagination, reset }) {
  const { start, visible } = pagination
  const noun = count === 1 ? (label === 'connectors' ? 'connector' : 'audit entry') : label
  return <div className="cc-results">
    <p className="cc-count" role="status">{count > 1 ? (start + 1) + '–' + (start + visible.length) + ' of ' + count : count} {noun}
      {count !== total && ' · ' + total + ' total'}</p>
    {reset && <button type="button" aria-label={label === 'connectors' ? 'Reset connector filters' : 'Reset audit filters'} onClick={reset}>Reset</button>}
  </div>
}

function Pages({ label, pagination, change }) {
  const { page, pages } = pagination
  if (pages <= 1) return null
  return <nav className="cc-pages" aria-label={label + ' pages'}>
    <button type="button" aria-label={'Previous ' + label + ' page'} disabled={page === 1}
      onClick={() => change(page - 1)}><ChevronLeft aria-hidden="true" /></button>
    <span aria-live="polite">Page {page} of {pages}</span>
    <button type="button" aria-label={'Next ' + label + ' page'} disabled={page === pages}
      onClick={() => change(page + 1)}><ChevronRight aria-hidden="true" /></button>
  </nav>
}

function Connectors({ rows, saved, edits, update, view, setView, selected, select, demo }) {
  const list = useRef(null)
  const { query, state, size, page } = view
  // Filter by saved policy so changing a permission never hides the editor mid-draft.
  function results(filters) {
    const eligible = rows.filter(row => {
      if (!filters.state) return true
      if (filters.state === 'edited') return edits.includes(row)
      const original = saved.find(item => item.id === row.id)
      return filters.state === 'allowed' ? original.enabled : !original.enabled
    })
    return matching(eligible, filters.query, '', row => row.label + ' ' + row.id)
  }
  const matches = results(view)
  const pagination = paginate(matches, size === 'all' ? catalog.length : Number(size), page)
  const { visible } = pagination
  const active = visible.find(row => row.id === selected) || visible[0]
  function filter(patch) {
    const next = { ...view, ...patch, page: 1 }
    const target = patch.size && active ? active.id : selected
    if (patch.size) select(target)
    // Clearing a search or resizing should bring the chosen connector back into view.
    if (next.size !== 'all' && (patch.size || (!next.query && !next.state))) {
      const index = results(next).findIndex(row => row.id === target)
      if (index >= 0) next.page = 1 + Math.floor(index / Number(next.size))
    }
    setView(next)
  }
  useEffect(() => {
    const box = list.current
    const chosen = box?.querySelector('[aria-pressed="true"]')
    if (!chosen) return
    // Scroll only the compact list. Keep the search field and page position steady.
    const offset = chosen.getBoundingClientRect().top - box.getBoundingClientRect().top
    box.scrollTop += offset - (box.clientHeight - chosen.offsetHeight) / 2
  }, [query, state, size, pagination.page])
  const change = patch => {
    select(active.id)
    update({ ...active, ...patch })
  }
  function clear() {
    if (active.clearSecret) return change({ clearSecret: false })
    if (window.confirm('Clear the stored secret and account label for ' + active.label + ' when you save changes? Any replacement you typed will be discarded.')) {
      change({ secret: '', account: '', clearSecret: true })
    }
  }
  return <div className="cc-stack">
    <div><h3>Third-party connectors</h3>
      <p>{demo ? 'Try a permission change with synthetic data. No third-party operation will run.' :
        'These controls save policy drafts and encrypted credentials. Studio cannot run third-party operations from this panel.'}</p></div>
    <div className="cc-connectors">
      <div>
        <SearchBox label="Search connectors" value={query} onChange={query => filter({ query })} />
        <div className="cc-connector-filters">
          <Filter label="Saved policy" name="Connector state" value={state} onChange={state => filter({ state })}
            options={[['', 'All states'], ['allowed', 'Allowed'], ['off', 'Off'], ['edited', 'Edited']]} />
          <Filter label="Show" name="Connectors per page" value={size} onChange={size => filter({ size })}
            options={[['5', '5'], ['all', 'All']]} />
        </div>
        <Results label="connectors" total={rows.length} count={matches.length} pagination={pagination}
          reset={(query || state) && (() => filter({ query: '', state: '' }))} />
        <div className="cc-list" role="group" aria-label="Choose a connector" ref={list}>
          {visible.map(row => {
            const Icon = catalog.find(([id]) => id === row.id)[2]
            return <button type="button" key={row.id} aria-pressed={row.id === active.id}
              onClick={() => select(row.id)}>
              <Icon aria-hidden="true" /><span>{row.label}
                <span className="cc-help">{row.enabled ? 'Allowed' : 'Off'}{!demo && (row.configured ? ' · Secret on file' : ' · No secret')}
                  {edits.includes(row) && <em> · Edited</em>}</span></span><ChevronRight aria-hidden="true" />
            </button>
          })}
        </div>
        <Pages label="connector" pagination={pagination} change={page => setView({ ...view, page })} />
      </div>
      {active ? <div key={active.id} className="cc-editor cc-stack">
        <div><h4>{active.label}</h4><p>{demo ? 'Simulated policy only' : active.updatedAt ? 'Updated ' + timestamp(active.updatedAt) : 'No update recorded'}</p></div>
        <Switch label={'Allow ' + active.label} hint="Draft permission for this connector" value={active.enabled}
          onChange={enabled => change({ enabled })} />
        {!demo && <>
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
        </>}
      </div> : <div className="cc-editor"><h4>{rows.length ? 'No matching connectors' : 'No connectors available'}</h4>
        {rows.length > 0 && <p>Change the search or reset the filters to see more connectors.</p>}</div>}
    </div>
  </div>
}

const auditActions = row => row.action.split(' · ').map(action => action.trim()).filter(Boolean)
function Audit({ records, view, setView, demo }) {
  const top = useRef(null)
  const { query, actor, action, size, page } = view
  const filter = patch => setView({ ...view, ...patch, page: 1 })
  // Keep selected options visible if a refresh drops an older audit entry.
  const options = (all, values, current) => [['', all], ...[...new Set([...values, current].filter(Boolean))]
    .sort((a, b) => a.localeCompare(b)).map(value => [value, value])]
  const matches = matching(records, query, actor, row => [row.actor, row.action, timestamp(row.at)].join(' '), row => row.actor)
    .filter(row => !action || auditActions(row).includes(action))
  const pagination = paginate(matches, size === 'all' ? Math.max(1, records.length) : Number(size), page)
  return <div className="cc-stack">
    <div ref={top} tabIndex={-1}><h3>Recent changes</h3><p>{demo ? 'Synthetic activity from the demo workspace.' :
      'Saved actions, administrators and times. Secret values are excluded.'}</p></div>
    <div className="cc-audit-filters">
      <SearchBox label="Search audit history" value={query} onChange={query => filter({ query })} />
      <Filter label="Actor" name="Audit actor" value={actor} onChange={actor => filter({ actor })}
        options={options('All actors', records.map(row => row.actor), actor)} />
      <Filter label="Action" name="Audit action" value={action} onChange={action => filter({ action })}
        options={options('All actions', records.flatMap(auditActions), action)} />
      <Filter label="Show" name="Audit entries per page" value={size} onChange={size => filter({ size })}
        options={[['5', '5'], ['10', '10'], ['25', '25'], ['all', 'All']]} />
    </div>
    <Results label="audit entries" total={records.length} count={matches.length} pagination={pagination}
      reset={(query || actor || action) && (() => filter({ query: '', actor: '', action: '' }))} />
    {pagination.visible.length ? <ol className="cc-audit" start={pagination.start + 1}>{pagination.visible.map(({ at, actor, action }, index) =>
      <li key={index}><Activity aria-hidden="true" /><div><strong>{action || 'Settings updated'}</strong>
        <p>{actor || 'Unknown administrator'}</p></div><time>{timestamp(at)}</time></li>
    )}</ol> : <p>{records.length ? 'No matching changes. Try another filter.' : 'No changes have been recorded yet.'}</p>}
    <Pages label="audit" pagination={pagination} change={page => {
      setView({ ...view, page })
      if (top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: 'start', behavior: 'instant' })
      top.current.focus({ preventScroll: true })
    }} />
  </div>
}

function conflictSummary(previous, latest) {
  const labels = { brand: 'Brand name', hero: 'Hero heading', intro: 'Introduction', accent: 'Accent color',
    backgroundMotion: 'Motion', ...Object.fromEntries(visibility) }
  const items = changedSite(previous, latest).map(key => labels[key])
  if (previous.cindy.enabled !== latest.cindy.enabled) items.push('Cindy permission')
  for (const row of previous.integrations) {
    const current = latest.integrations.find(item => item.id === row.id)
    if (!current || changed(row, current, [...integrationKeys, 'configured', 'updatedAt']).length) items.push(row.label)
  }
  return items.join(', ')
}

export default function ControlCenter({ api, onSaved, demo = false }) {
  // Never retain a private draft or an in-flight response across a mode change.
  return <ControlPanel key={demo ? 'demo' : 'admin'} api={api} demo={demo} onSaved={onSaved} />
}

function ControlPanel({ api, onSaved, demo }) {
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
  const [connectorView, setConnectorView] = useState(connectorDefaults)
  const [auditView, setAuditView] = useState(auditDefaults)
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
    warn(demo ? 'The demo settings changed. Your draft is still here.' : 'Another administrator saved changes. Your draft is still here.')
  }
  async function refresh() {
    const id = ++request.current
    setBusy('loading')
    warn('')
    inform('')
    try {
      const view = readView(await api('admin/control', 'GET'), demo)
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
    if (window.confirm(demo ? 'Discard all unsaved demo changes?' : 'Discard all unsaved edits, including new secrets, and restore saved settings?')) {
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
      return warn('Use nonempty plain text without links or private data. Enter the accent color in #RRGGBB format.')
    }
    const invalid = !demo && edits.find(row => invalidText(row.account) || invalidText(row.scope, true) ||
      (row.secret && (!row.secret.trim() || row.secret.length > 12000)))
    if (invalid) {
      setSection('integrations')
      select(invalid.id)
      setConnectorView({ ...connectorDefaults, size: 'all' })
      return warn('Use plain text without links or credentials in the label and scope. A new secret must contain non-space characters and fit within 12,000 characters.')
    }
    const id = ++request.current
    warn('')
    inform('')
    setBusy('saving')
    let updated
    try {
      updated = readView(await api('admin/control', 'PATCH', makePatch(saved, draft, demo)), demo)
    } catch (err) {
      // Some API helpers expose only an Error message. Check the revision
      // without echoing server diagnostics, which could include submitted data.
      if (id !== request.current) return
      const conflict = err?.status === 409 || /409|stale|revision|conflict|controls changed|another administrator/i.test(err?.message || '')
      try {
        const view = readView(await api('admin/control', 'GET'), demo)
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
    inform((demo ? 'Demo changes saved · Revision ' : 'Changes saved · Revision ') + updated.revision)
    if (!demo) onSaved?.(updated.site)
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
    {demo && <div className="cc-demo"><strong>Demo administrator</strong>
      <p>Use synthetic data only. Changes apply to this demo. The public site and external services stay unchanged.</p></div>}
    <dl className="cc-status" aria-label="Saved status">
      <div><dt>{demo ? 'Demo brand' : 'Public brand'}</dt><dd>{saved.site.brand}</dd></div>
      <div><dt>{demo ? 'Cindy policy' : 'Cindy connection'}</dt><dd>{demo ?
        (saved.cindy.enabled ? 'Allowed' : 'Off') : (saved.cindy.available ? 'Available' : 'Unavailable')}</dd></div>
      <div><dt>Reviews</dt><dd>{demo ? 'Simulated' : saved.cindy.reviewReady ? 'Ready' : 'Paused'}</dd></div>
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
      {section === 'site' && <Frontend demo={demo} site={draft.site} update={site => edit({ site })} />}
      {section === 'cindy' && <Cindy demo={demo} saved={saved.cindy} enabled={draft.cindy.enabled}
        update={enabled => edit({ cindy: { ...draft.cindy, enabled } })} />}
      {section === 'integrations' && <Connectors demo={demo} rows={draft.integrations} saved={saved.integrations} edits={edits} selected={selected}
        select={select} view={connectorView} setView={setConnectorView} update={next => edit({
          integrations: draft.integrations.map(row => row.id === next.id ? next : row)
        })} />}
      {section === 'audit' && <Audit demo={demo} records={saved.audit} view={auditView} setView={setAuditView} />}
    </fieldset>
    <div className="cc-save">
      <div role="status">
        {notice && <strong><Check aria-hidden="true" />{notice}</strong>}
        {dirty ? <p>Unsaved changes · {names.join(', ')}</p> : !notice && <p>All changes saved</p>}
      </div>
      <div className="cc-tools">
        {dirty && !latest && <button type="button" onClick={discard} disabled={!!busy}>Discard edits</button>}
        <button type="button" className="cc-primary" disabled={!!busy || !dirty || !!latest} onClick={save}>
          <Save aria-hidden="true" />{busy === 'saving' ? 'Saving…' : demo ? 'Save demo changes' : 'Save changes'}</button>
      </div>
    </div>
  </section>
}
