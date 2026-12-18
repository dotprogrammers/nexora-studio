import {makeProject, seedDemo} from './demo-data/studio.mjs'
import {providerOptions} from './directory.mjs'

export const demoAccounts = Object.freeze({
  user: Object.freeze({email: 'user@studio.example.invalid', password: 'StudioUserDemo!'}),
  admin: Object.freeze({email: 'admin@studio.example.invalid', password: 'StudioAdminDemo!'})
})

export const isDemoPath = pathname => typeof pathname === 'string' &&
  /^\/demo\/(?:login|app|profile|admin)\/?$/.test(pathname)

// No browser storage access on import. The marker belongs solely to this
// simulation. Every new page starts with a fresh set of fictional records.
const marker = 'riseuplabs.studio.demo.role'
let role, state
function initialize() {
  if (state) return
  state = seedDemo(demoAccounts)
  if (role !== undefined) return
  try {
    const stored = globalThis.sessionStorage?.getItem(marker)
    if (stored === 'user' || stored === 'admin') role = stored
  } catch { /* Storage may be disabled in a private tab. */ }
}

function setRole(next) {
  role = next
  try {
    if (next) globalThis.sessionStorage?.setItem(marker, next)
    else globalThis.sessionStorage?.removeItem(marker)
  } catch { /* In-memory sign-in still works. */ }
}

const copy = value => JSON.parse(JSON.stringify(value))
const currentUser = () => role === 'admin' ? state.users[1] : role === 'user' ? state.users[0] : null
// Expose only enabled providers and their enabled model ids to signed-in
// clients. The admin view keeps the full provider detail (still no secrets).
export function aiProvidersMap(ai) {
  const map = {}
  if (!ai || !Array.isArray(ai.providers)) return map
  for (const provider of ai.providers) {
    if (!provider || provider.enabled !== true) continue
    map[provider.id] = (provider.models || []).filter(model => model.enabled === true).map(model => model.id)
  }
  return map
}
const settings = () => ({
  ...state.settings, cindy_enabled: state.control.cindy.enabled, verified_model: null, allow_ai: false,
  ai: copy(state.control.ai), providers: aiProvidersMap(state.control.ai)
})
const session = () => ({csrf: '', user: currentUser(), settings: role ? settings() : null})

export function resetDemo() {
  initialize()
  state = seedDemo(demoAccounts)
  return copy(session())
}

function fail(status, message) {
  throw Object.assign(new Error(message), {status})
}

function fields(data, keys) {
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(data)) ||
      Object.keys(data).some(key => !keys.includes(key))) {
    fail(422, 'Use only the fields available in the browser demo.')
  }
  return data
}

function flag(value) {
  if (typeof value !== 'boolean') fail(422, 'Choose an on or off setting.')
  return value
}

// Never echo rejected inputs. Keep the demo text-only, including provider labels.
const sensitive = /[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|\/\/|www\.|@|(?:password|passwd|secret|api[ _-]?key|authorization|token)\s*[:=]\s*\S|bearer\s+\S|gh[pousr]_[\w-]{12,}|github_pat_|sk-[a-z0-9_-]{12,}|AKIA[A-Z0-9]{16}|BEGIN .*PRIVATE KEY|Studio(?:User|Admin)Demo!|(?:password|passwd|secret|api[ _-]?key|access[ _-]?token|auth[ _-]?token)\s+is\s+\S+|xox[bpas]-[\w-]{8,}|AIza[\w-]{10,}|\b\d{4}[- ]\d{4}[- ]\d{4}[- ]\d{4}\b/i
function plain(value, max, min = 1, multiline = false) {
  if (typeof value !== 'string' || value.length > max || value.trim().length < min ||
      sensitive.test(value) || (!multiline && /[\r\n\t]/.test(value))) {
    fail(422, 'Use fictional plain text within the field limit. Omit links, accounts and credentials.')
  }
  return value.trim()
}

function identifier(value) {
  if (typeof value !== 'string' || value.length > 120 || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value)) {
    fail(422, 'Use short identifiers with letters, digits, dots, dashes or underscores.')
  }
  return value
}

function creditCap(value) {
  // Caps are null (uncapped) or finite non-negative numbers. Numeric strings
  // mirror the Laravel `numeric` rule; booleans and non-finite values fail.
  if (value === null) return null
  if (typeof value === 'boolean' || (typeof value !== 'number' && typeof value !== 'string') ||
      (typeof value === 'string' && value.trim() === '')) {
    fail(422, 'Use a dollar cap or leave it uncapped.')
  }
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount < 0) fail(422, 'Use a finite dollar cap of zero or more.')
  return amount
}

function jobLimit(value) {
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    fail(422, 'Choose a concurrent job limit from 1 to 100.')
  }
  return value
}

function checkRevision(value, revision) {
  // Feedback forms submit a decimal string, while buttons submit a number.
  if (value !== revision && value !== String(revision)) {
    fail(409, 'This revision has changed. Reload the demo view and try again.')
  }
}

function login(body) {
  const {email, password} = fields(body, ['email', 'password'])
  const match = Object.keys(demoAccounts).find(key =>
    email === demoAccounts[key].email && password === demoAccounts[key].password)
  if (!match || !state.users[match === 'admin' ? 1 : 0].enabled) {
    setRole(null)
    fail(401, 'Choose an enabled demo account and enter its exact sample credentials.')
  }
  setRole(match)
  return session()
}

function profile(user, body) {
  const credentials = ['current_password', 'password', 'password_confirmation']
  fields(body, ['name', 'title', 'provider', 'model', ...credentials])
  if (credentials.some(key => body[key] != null && body[key] !== '')) {
    fail(422, 'Password changes are unavailable in the demo.')
  }
  const {provider, model} = body
  const providers = state.control.ai ? aiProvidersMap(state.control.ai) : state.settings.providers
  if (typeof provider !== 'string' || !Object.hasOwn(providers, provider) || !providers[provider].includes(model)) {
    fail(422, 'Choose a listed demo provider and model.')
  }
  Object.assign(user, {name: plain(body.name, 90), title: plain(body.title ?? '', 100, 0), provider, model})
  return session()
}

function summary({id, name, stage, provider, model, duration_ms, tokens, updated_at}) {
  return {id, name, stage, provider, model, duration_ms, tokens, updated_at}
}

function projects(user, query) {
  const owned = state.projects.filter(p => p.user_id === user.id)
  if (query.get('view') !== 'directory') return owned.slice(0, 100)
  const selected = owned.find(p => p.id === query.get('selected')) ?? owned[0]
  return owned.map(p => p === selected ? p : summary(p))
}

function createProject(user, body) {
  if (!state.settings.intake) fail(423, 'Project intake is paused by the demo administrator.')
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    for (const [key, value] of body) {
      if (key === 'source' || typeof value !== 'string') fail(422, 'Use a text brief. Demo uploads are disabled.')
    }
    body = Object.fromEntries(body)
  }
  fields(body, ['name', 'brief', 'blueprint'])
  if (body.blueprint) fail(422, 'Use a text brief without a design file in the demo.')
  const project = makeProject(user, state.projects.length + 1, plain(body.name, 100),
    plain(body.brief, 30000, 1, true), Date.now())
  state.projects.unshift(project)
  return project
}

function changeProject(user, id, action, body) {
  const index = state.projects.findIndex(p => p.id === id && p.user_id === user.id)
  if (index < 0) fail(404, 'Demo project not found.')
  const project = state.projects[index]
  const {meta} = project
  const now = new Date().toISOString()
  const log = (actor, message) => meta.events.push({actor, message, created_at: now})
  if (action === 'feedback') {
    fields(body, ['revision', 'text', 'blueprint'])
    checkRevision(body.revision, meta.revision)
    if (body.blueprint) fail(422, 'Use text feedback without a design file in the demo.')
    const text = plain(body.text, 4000, 5, true)
    meta.feedback.push(text)
    project.brief = (project.brief + '\nRevision request: ' + text).slice(-60000)
    const feedback = meta.tasks.find(task => task.role === 'feedback-agent')
    feedback.status = 'completed'
    feedback.detail = 'Returned the latest request to the owner for scope review.'
    project.stage = 'scope_review'
    log('Feedback Agent', 'Change request recorded. Prior approval superseded.')
    log('Connector', 'Updated scope ready for an owner decision.')
  } else {
    fields(body, ['revision', 'choice'])
    checkRevision(body.revision, meta.revision)
    const {choice} = body
    if (!['approve', 'hold', 'resume'].includes(choice)) fail(422, 'Choose approve, hold or resume.')
    if (project.stage !== (choice === 'resume' ? 'held' : 'scope_review')) {
      fail(409, 'This action is unavailable at the current project stage.')
    }
    project.stage = {hold: 'held', resume: 'scope_review', approve: 'awaiting_harness'}[choice]
    log('Owner', {
      hold: 'Scope review placed on hold.', resume: 'Scope review resumed.',
      approve: 'Scope approved in this browser. No review or build was started.'
    }[choice])
  }
  meta.revision++
  project.updated_at = now
  state.projects.splice(index, 1)
  state.projects.unshift(project)
  return project
}

function record(control, action) {
  control.audit.unshift({at: new Date().toISOString(), actor: 'Demo administrator', action})
  control.audit = control.audit.slice(0, 500)
}

function auditRows() {
  // Re-sanitize like the Laravel export: drop credential-shaped rows rather
  // than echoing them, and cap at the latest 500.
  return state.control.audit.filter(row =>
    row && typeof row.at === 'string' && row.at.length <= 64 &&
    typeof row.actor === 'string' && row.actor.length <= 120 && !sensitive.test(row.actor) &&
    typeof row.action === 'string' && row.action.length <= 500 && !sensitive.test(row.action)
  ).slice(0, 500).map(({at, actor, action}) => ({at, actor, action}))
}

function auditCsv(rows) {
  const cell = value => '"' + (/^\s*[=+\-@]/.test(value) ? "'" : '') + String(value).replaceAll('"', '""') + '"'
  return ['at,actor,action', ...rows.map(row => [row.at, row.actor, row.action].map(cell).join(','))].join('\r\n') + '\r\n'
}

function updateGrants(next, grants, changes) {
  fields(grants, ['roles', 'connectors'])
  if (!Object.keys(grants).length) fail(422, 'Choose a grant to change.')
  if ('roles' in grants) {
    if (!Array.isArray(grants.roles) || grants.roles.length < 1 || grants.roles.length > 64) {
      fail(422, 'List between 1 and 64 demo roles.')
    }
    const seen = new Set()
    next.grants.roles = grants.roles.map(item => {
      fields(item, ['id', 'label', 'enabled'])
      const id = identifier(item.id)
      if (seen.has(id)) fail(422, 'List each demo role only once.')
      seen.add(id)
      return {id, label: plain(item.label, 120), enabled: flag(item.enabled)}
    })
  }
  if ('connectors' in grants) {
    if (!Array.isArray(grants.connectors) || grants.connectors.length < 1 ||
        grants.connectors.length > next.grants.connectors.length) {
      fail(422, 'Choose demo connectors from the list.')
    }
    const seen = new Set()
    for (const item of grants.connectors) {
      fields(item, ['id', 'enabled', 'scope'])
      const row = next.grants.connectors.find(entry => entry.id === item.id)
      if (!row || seen.has(row.id)) fail(422, 'Choose each listed demo connector only once.')
      seen.add(row.id)
      row.enabled = flag(item.enabled)
      if ('scope' in item) row.scope = item.scope === null ? '' : plain(item.scope, 120)
    }
  }
  changes.push('Access grants updated')
}

function updateLimits(next, limits, changes) {
  fields(limits, ['spend_cap_usd_per_project', 'spend_cap_usd_per_month', 'max_concurrent_jobs'])
  if (!Object.keys(limits).length) fail(422, 'Choose a limit to change.')
  for (const key of ['spend_cap_usd_per_project', 'spend_cap_usd_per_month']) {
    if (key in limits) next.limits[key] = creditCap(limits[key])
  }
  if ('max_concurrent_jobs' in limits) next.limits.max_concurrent_jobs = jobLimit(limits.max_concurrent_jobs)
  changes.push('Spending limits updated')
}

function updateDeployment(next, deployment, changes) {
  fields(deployment, ['targets', 'require_approval_for_production', 'rollback_enabled'])
  if (!Object.keys(deployment).length) fail(422, 'Choose a deployment setting to change.')
  if ('targets' in deployment) {
    if (!Array.isArray(deployment.targets) || deployment.targets.length > 16) {
      fail(422, 'List up to 16 demo deployment targets.')
    }
    const seen = new Set()
    next.deployment.targets = deployment.targets.map(item => {
      fields(item, ['id', 'label', 'environment', 'enabled'])
      const id = identifier(item.id)
      if (seen.has(id)) fail(422, 'List each demo target only once.')
      seen.add(id)
      if (!['development', 'staging', 'production'].includes(item.environment)) {
        fail(422, 'Choose development, staging or production for each demo target.')
      }
      return {id, label: plain(item.label, 120), environment: item.environment, enabled: flag(item.enabled)}
    })
  }
  for (const key of ['require_approval_for_production', 'rollback_enabled']) {
    if (key in deployment) next.deployment[key] = flag(deployment[key])
  }
  changes.push('Deployment policy updated')
}

function updateCopy(next, copy, changes) {
  fields(copy, Object.keys(next.copy))
  if (!Object.keys(copy).length) fail(422, 'Choose homepage copy to change.')
  for (const [key, value] of Object.entries(copy)) next.copy[key] = plain(value, 260)
  changes.push('Homepage copy updated')
}

// Admin-managed AI providers: mirrors the backend bounds exactly. Keys are
// write-only in production; in the demo a typed api_key only flips the
// synthetic `configured` flag and is never stored, echoed or audited.
const AI_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/
const AI_KINDS = ['cindy', 'openai', 'anthropic', 'google']
const AI_LOOPBACK = ['127.0.0.1', 'localhost', '[::1]', '::1']

// Mirrors AdminControl::validAiBaseUrl: http(s) only, no credentials, <=300
// characters and, for the local Cindy agent, a loopback http URL.
function aiBaseUrl(value, kind) {
  const bad = 'Use an http or https base URL up to 300 characters without accounts or credentials.'
  if (typeof value !== 'string' || value === '' || value.length > 300 ||
      /[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f\s]/.test(value) || sensitive.test(value.replace(/^https?:\/\//i, ''))) {
    fail(422, bad)
  }
  let url
  try { url = new URL(value) } catch { fail(422, bad) }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password || !url.hostname) {
    fail(422, bad)
  }
  if (kind === 'cindy' && (url.protocol !== 'http:' || !AI_LOOPBACK.includes(url.hostname))) {
    fail(422, 'Use a loopback http base URL for the local Cindy agent.')
  }
  return value
}

function aiCount(value, min, max, message) {
  if (!Number.isInteger(value) || value < min || value > max) fail(422, message)
  return value
}

function aiTemperature(value) {
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 2) {
    fail(422, 'Choose a temperature from 0 to 2 or leave it empty.')
  }
  return value
}

function aiModel(item) {
  fields(item, ['id', 'label', 'vision', 'context_window', 'max_output', 'temperature', 'enabled'])
  return {
    id: plain(item.id, 120), label: plain(item.label, 120), vision: flag(item.vision),
    context_window: aiCount(item.context_window, 0, 2000000, 'Set the context window from 0 to 2,000,000.'),
    max_output: aiCount(item.max_output, 0, 500000, 'Set max output from 0 to 500,000.'),
    temperature: aiTemperature(item.temperature), enabled: flag(item.enabled)
  }
}

function aiProvider(item, previous) {
  fields(item, ['id', 'label', 'kind', 'base_url', 'enabled', 'models', 'api_key', 'clear_key'])
  if (typeof item.id !== 'string' || !AI_ID.test(item.id)) {
    fail(422, 'Use provider ids up to 60 characters: letters, digits, dots, dashes or underscores.')
  }
  if (!AI_KINDS.includes(item.kind)) fail(422, 'Choose a listed AI provider kind.')
  if (!Array.isArray(item.models) || item.models.length > 80) {
    fail(422, 'List up to 80 models per provider.')
  }
  const seen = new Set()
  const models = item.models.map(model => {
    const row = aiModel(model)
    if (seen.has(row.id)) fail(422, 'List each model id only once per provider.')
    seen.add(row.id)
    return row
  })
  let configured = previous ? previous.configured === true : false
  if ('api_key' in item || 'clear_key' in item) {
    if (item.kind === 'cindy') fail(422, 'The local Cindy agent does not use an API key.')
    if ('api_key' in item && 'clear_key' in item) {
      fail(422, 'Choose set or clear for the API key, not both.')
    }
    if ('clear_key' in item) {
      if (item.clear_key !== true) fail(422, 'Use clear_key true to remove the stored key.')
      configured = false
    } else {
      if (typeof item.api_key !== 'string' || item.api_key.length > 12000 || !item.api_key.trim()) {
        fail(422, 'Enter a new API key up to 12,000 characters or leave the field out.')
      }
      configured = true
    }
  }
  return {
    id: item.id, label: plain(item.label, 80), kind: item.kind, base_url: aiBaseUrl(item.base_url, item.kind),
    enabled: flag(item.enabled), configured, models
  }
}

function updateAi(next, ai, changes) {
  fields(ai, ['default_provider', 'default_model', 'providers'])
  if (!Object.keys(ai).length) fail(422, 'Choose a demo AI setting to change.')
  const before = copy(next.ai)
  if ('providers' in ai) {
    if (!Array.isArray(ai.providers) || ai.providers.length < 1 || ai.providers.length > 20) {
      fail(422, 'List between 1 and 20 demo AI providers.')
    }
    const seen = new Set()
    next.ai.providers = ai.providers.map(item => {
      const row = aiProvider(item, next.ai.providers.find(previous => previous.id === item?.id))
      if (seen.has(row.id)) fail(422, 'List each demo AI provider only once.')
      seen.add(row.id)
      return row
    })
  }
  if ('default_provider' in ai) {
    if (ai.default_provider !== null && (typeof ai.default_provider !== 'string' || !AI_ID.test(ai.default_provider))) {
      fail(422, 'Choose a listed default provider.')
    }
    next.ai.default_provider = ai.default_provider
  }
  if ('default_model' in ai) {
    if (ai.default_model !== null) next.ai.default_model = plain(ai.default_model, 120)
    else next.ai.default_model = null
  }
  const provider = next.ai.providers.find(row => row.id === next.ai.default_provider)
  if (next.ai.default_provider !== null && !provider) {
    fail(422, 'The default provider must be one of the listed providers.')
  }
  if (next.ai.default_model !== null) {
    if (!provider) fail(422, 'Choose a default provider before choosing a default model.')
    if (!provider.models.some(model => model.id === next.ai.default_model && model.enabled === true)) {
      fail(422, 'The default model must be an enabled model of the default provider.')
    }
  }
  if (JSON.stringify(before) === JSON.stringify(next.ai)) {
    fail(422, 'Choose a demo AI setting to change.')
  }
  changes.push('AI providers and models updated')
}

function updateControl(body) {
  fields(body, ['revision', 'site', 'cindy', 'integrations', 'grants', 'limits', 'deployment', 'copy', 'ai'])
  checkRevision(body.revision, state.control.revision)
  const next = copy(state.control)
  const changes = []
  if ('site' in body) {
    const limits = {brand: 32, hero: 80, intro: 260}
    fields(body.site, Object.keys(next.site))
    for (const [key, value] of Object.entries(body.site)) {
      if (key in limits) next.site[key] = plain(value, limits[key], 1, key === 'intro')
      else if (key === 'accent') {
        if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) fail(422, 'Use a color in #RRGGBB format.')
        next.site.accent = value
      } else if (key === 'defaultOffice') {
        if (value !== 'full') fail(422, 'The demo uses the full office.')
      } else next.site[key] = flag(value)
    }
    if (Object.keys(body.site).length) changes.push('Updated homepage settings')
  }
  if ('cindy' in body) {
    fields(body.cindy, ['enabled'])
    next.cindy.enabled = flag(body.cindy.enabled)
    changes.push(next.cindy.enabled ? 'Enabled the demo review policy' : 'Paused the demo review policy')
  }
  if ('integrations' in body) {
    if (!Array.isArray(body.integrations) || body.integrations.length > next.integrations.length) {
      fail(422, 'Choose demo connectors from the list.')
    }
    const seen = new Set()
    for (const item of body.integrations) {
      fields(item, ['id', 'enabled'])
      const row = next.integrations.find(entry => entry.id === item.id)
      if (!row || seen.has(row.id)) fail(422, 'Choose each listed demo connector only once.')
      seen.add(row.id)
      row.enabled = flag(item.enabled)
      row.updatedAt = new Date().toISOString()
      changes.push(row.label + ' policy ' + (row.enabled ? 'enabled' : 'disabled'))
    }
  }
  if ('grants' in body) updateGrants(next, body.grants, changes)
  if ('limits' in body) updateLimits(next, body.limits, changes)
  if ('deployment' in body) updateDeployment(next, body.deployment, changes)
  if ('copy' in body) updateCopy(next, body.copy, changes)
  if ('ai' in body) updateAi(next, body.ai, changes)
  if (!changes.length) fail(422, 'Choose a demo setting to change.')
  next.revision++
  record(next, changes.join(' · '))
  state.control = next
  return next
}

function updateSettings(body) {
  fields(body, ['intake', 'max_mb', 'providers'])
  const {max_mb, intake} = body
  if (!Number.isInteger(max_mb) || max_mb < 1 || max_mb > 20) fail(422, 'Choose a size from 1 to 20 MB.')
  let providers
  try { providers = providerOptions(JSON.stringify(body.providers)) }
  catch { fail(422, 'Choose a valid list of demo providers and models.') }
  for (const [name, models] of Object.entries(providers)) {
    plain(name, 50)
    for (const model of models) plain(model, 100)
  }
  state.settings = {intake: flag(intake), max_mb, providers}
  record(state.control, 'Updated project settings')
  return settings()
}

function access(id, body) {
  fields(body, ['enabled'])
  const target = state.users.find(user => String(user.id) === id)
  if (!target) fail(404, 'Demo member not found.')
  if (target.admin) fail(403, 'Administrator access cannot be changed here.')
  target.enabled = flag(body.enabled)
  record(state.control, target.enabled ? 'Enabled a demo member' : 'Disabled a demo member')
  return target
}

// --- Project-scoped prompt sessions (synthetic, offline) ---
// Sessions live flat in state.sessions and are always reached through an
// owned project, so another member's session ids are indistinguishable
// from a session that does not exist.
const estimateTokens = text => Math.max(1, Math.ceil(String(text).trim().length / 4))
const oneLine = text => String(text).replace(/\s+/g, ' ').trim().slice(0, 80)

function ownedProject(user, id) {
  const project = state.projects.find(p => p.id === id && p.user_id === user.id)
  if (!project) fail(404, 'Demo project not found.')
  return project
}

function ownedSession(project, id) {
  const found = (state.sessions ?? []).find(s => s.project_id === project.id && s.id === id)
  if (!found) fail(404, 'Demo session not found.')
  return found
}

function publicMessage(m) {
  return {role: m.role, text: m.text, attachments: copy(m.attachments ?? []), model: m.model,
    usage: {tokens_in: m.usage.tokens_in, tokens_out: m.usage.tokens_out, image_tokens: m.usage.image_tokens ?? 0}, ts: m.ts}
}

function sessionSummary(s) {
  const last = s.messages.at(-1)
  return {id: s.id, project_id: s.project_id, title: s.title, model: s.model,
    created_at: s.created_at, updated_at: s.updated_at, message_count: s.messages.length,
    last_preview: last ? last.text.slice(0, 120) : ''}
}

function sessionDetail(s) {
  return {...sessionSummary(s), messages: s.messages.map(publicMessage)}
}

function sessionModel(value, fallback) {
  return value === undefined ? fallback : plain(value, 100)
}

function sessionAttachments(value) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 5) fail(422, 'Attach up to five demo files by name, kind and size.')
  const max = state.settings.max_mb * 1024 * 1024
  return value.map(item => {
    fields(item, ['name', 'kind', 'size'])
    if (typeof item.kind !== 'string' || !/^[a-z][a-z-]*$/.test(item.kind) || item.kind.length > 30 ||
        !Number.isInteger(item.size) || item.size < 0 || item.size > max) {
      fail(422, 'Attach demo files with a kind such as image or document and a size in bytes.')
    }
    return {name: plain(item.name, 120), kind: item.kind, size: item.size}
  })
}

function cannedReply(variant, model, text, attachments) {
  const summary = oneLine(text)
  const names = attachments.map(a => a.name)
  const noted = names.length ? ', and noted ' + names.length + ' attachment' + (names.length === 1 ? '' : 's') +
    ' (' + names.join(', ').slice(0, 80) + ')' : ''
  const images = attachments.filter(a => a.kind === 'image').length
  const meter = images ? ' Image meter: ' + images * 256 + ' image tokens.' : ''
  return [
    'Demo reply from ' + model + ': I noted your request to "' + summary + '". I summarised the goal, the next steps and any open questions using only the fictional demo data' + noted + '.' + meter,
    'Another take from ' + model + ': begin with "' + summary + '", confirm the smallest useful step, then list anything still open for the owner. This stays inside the fictional demo' + noted + '.' + meter,
    'Checklist from ' + model + ' — goal: "' + summary + '"; next: draft the main flow, add one fallback, and rehearse the handover. Nothing was sent anywhere' + noted + '.' + meter
  ][variant]
}

function sessionRoute(user, route, method, body) {
  const match = /^projects\/(demo-project-\d+)\/sessions(?:\/(demo-session-\d+)(?:\/(messages|regenerate))?)?$/.exec(route)
  if (!match) return false
  const [, projectId, sessionId, action] = match
  const project = ownedProject(user, projectId)
  if (!sessionId) {
    if (method === 'GET') return (state.sessions ?? []).filter(s => s.project_id === project.id).map(sessionSummary)
    if (method !== 'POST') fail(404, 'This session action is unavailable in the browser demo.')
    const input = fields(body ?? {}, ['title', 'model'])
    const now = new Date().toISOString()
    const created = {id: 'demo-session-' + (++state.session_counter), project_id: project.id,
      title: input.title === undefined ? 'Untitled session' : plain(input.title, 120),
      model: sessionModel(input.model, project.model ?? user.model),
      created_at: now, updated_at: now, variant: 0, messages: []}
    state.sessions.push(created)
    return sessionSummary(created)
  }
  const sess = ownedSession(project, sessionId)
  if (action === 'messages' && method === 'POST') {
    const input = fields(body ?? {}, ['text', 'attachments', 'model'])
    const text = plain(input.text, 4000, 1, true)
    const attachments = sessionAttachments(input.attachments)
    const model = sessionModel(input.model, sess.model)
    const now = new Date().toISOString()
    const imageTokens = attachments.filter(a => a.kind === 'image').length * 256
    const userMessage = {role: 'user', text, attachments, model, variant: 0, ts: now,
      usage: {tokens_in: estimateTokens(text) + attachments.length * 16, tokens_out: 0, image_tokens: imageTokens}}
    const reply = cannedReply(0, model, text, attachments)
    const assistantMessage = {role: 'assistant', text: reply, attachments: [], model, variant: 0, ts: now,
      usage: {tokens_in: userMessage.usage.tokens_in, tokens_out: estimateTokens(reply), image_tokens: imageTokens}}
    sess.messages.push(userMessage, assistantMessage)
    sess.model = model
    sess.updated_at = now
    return {user: publicMessage(userMessage), assistant: publicMessage(assistantMessage), usage: {...assistantMessage.usage}}
  }
  if (action === 'regenerate' && method === 'POST') {
    const input = fields(body ?? {}, ['model'])
    let index = -1
    for (let i = sess.messages.length - 1; i >= 0; i--) {
      if (sess.messages[i].role === 'assistant') { index = i; break }
    }
    if (index < 0) fail(409, 'There is no assistant reply to regenerate yet.')
    const message = sess.messages[index]
    const prior = [...sess.messages.slice(0, index)].reverse().find(m => m.role === 'user')
    const model = sessionModel(input.model, message.model)
    const variant = ((message.variant ?? 0) + 1) % 3
    const attachments = prior?.attachments ?? []
    message.text = cannedReply(variant, model, prior?.text ?? message.text, attachments)
    message.model = model
    message.variant = variant
    message.usage = {tokens_in: message.usage.tokens_in, tokens_out: estimateTokens(message.text),
      image_tokens: attachments.filter(a => a.kind === 'image').length * 256}
    message.ts = new Date().toISOString()
    sess.model = model
    sess.updated_at = message.ts
    return {assistant: publicMessage(message), usage: {...message.usage}}
  }
  if (action) fail(404, 'This session action is unavailable in the browser demo.')
  if (method === 'GET') return sessionDetail(sess)
  if (method === 'DELETE') {
    state.sessions = state.sessions.filter(s => s !== sess)
    return {id: sess.id, project_id: sess.project_id, deleted: true}
  }
  if (method !== 'PATCH') fail(404, 'This session action is unavailable in the browser demo.')
  const input = fields(body ?? {}, ['title', 'model'])
  if (!('title' in input) && !('model' in input)) fail(422, 'Choose a title or a model to update.')
  if ('title' in input) sess.title = plain(input.title, 120)
  if ('model' in input) sess.model = sessionModel(input.model, sess.model)
  sess.updated_at = new Date().toISOString()
  return sessionSummary(sess)
}

function dispatch(path, method, body) {
  if (typeof path !== 'string' || !/^[a-z0-9/-]+(?:\?[^#]*)?$/.test(path) || path.startsWith('/')) {
    fail(404, 'Use a relative demo route.')
  }
  const [route, search, extra] = path.split('?')
  const query = new URLSearchParams(search)
  const auditExport = route === 'admin/control/audit'
  if (search !== undefined && (extra !== undefined || method !== 'GET' ||
      !['projects', 'admin'].includes(route) && !auditExport ||
      query.getAll('view').length > 1 || query.getAll('selected').length > 1 ||
      [...query.keys()].some(key => auditExport ? key !== 'format' :
        key !== 'view' && !(route === 'projects' && key === 'selected')) ||
      (!auditExport && query.get('view') !== 'directory'))) {
    fail(422, 'Unsupported demo query.')
  }
  if (method === 'GET' && route === 'session') return session()
  if (method === 'GET' && route === 'site') return {...state.control.site, copy: state.control.copy}
  if (method === 'POST' && route === 'login') return login(body)
  if (method === 'POST' && route === 'logout') {
    setRole(null)
    state = undefined
    return {csrf: '', user: null, settings: null}
  }
  const user = currentUser()
  if (!user) fail(401, 'Sign in with a demo account first.')
  const routed = sessionRoute(user, route, method, body)
  if (routed !== false) return routed
  if (method === 'PATCH' && route === 'profile') return profile(user, body)
  if (method === 'GET' && route === 'projects') return projects(user, query)
  if (method === 'POST' && route === 'projects') return createProject(user, body)
  const project = /^projects\/(demo-project-\d+)\/(decision|feedback)$/.exec(route)
  if (method === 'POST' && project) return changeProject(user, project[1], project[2], body)
  if (route === 'admin' || route.startsWith('admin/')) {
    if (!user.admin) fail(403, 'Sign in as the demo administrator to use these controls.')
    if (method === 'GET' && route === 'admin') return {
      users: state.users, settings: settings(),
      projects: state.projects.map(p => ({...summary(p), user_id: p.user_id}))
    }
    if (method === 'GET' && route === 'admin/control') return state.control
    if (method === 'GET' && route === 'admin/control/audit') {
      const format = query.get('format')
      if (!query.has('format') || format === 'json') return auditRows()
      if (format === 'csv') return auditCsv(auditRows())
      fail(422, 'Use format=json or format=csv.')
    }
    if (method === 'PATCH' && route === 'admin/control') return updateControl(body)
    if (method === 'PATCH' && route === 'admin/settings') return updateSettings(body)
    const member = /^admin\/users\/(\d+)$/.exec(route)
    if (method === 'PATCH' && member) return access(member[1], body)
  }
  fail(404, 'This action is unavailable in the browser demo. Use text projects and simulated controls only.')
}

export async function demoApi(path, method = 'GET', body) {
  initialize()
  // Return detached snapshots, like reading a JSON response. There is
  // deliberately no fallback transport for unknown methods or paths.
  return copy(dispatch(path, method, body))
}
