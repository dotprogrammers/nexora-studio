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
const settings = () => ({
  ...state.settings, cindy_enabled: state.control.cindy.enabled, verified_model: null, allow_ai: false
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
const sensitive = /[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|\/\/|www\.|@|(?:password|passwd|secret|api[ _-]?key|authorization|token)\s*[:=]\s*\S|bearer\s+\S|gh[pousr]_[\w-]{12,}|github_pat_|sk-[a-z0-9_-]{12,}|AKIA[A-Z0-9]{16}|BEGIN .*PRIVATE KEY|Studio(?:User|Admin)Demo!/i
function plain(value, max, min = 1, multiline = false) {
  if (typeof value !== 'string' || value.length > max || value.trim().length < min ||
      sensitive.test(value) || (!multiline && /[\r\n\t]/.test(value))) {
    fail(422, 'Use fictional plain text within the field limit. Omit links, accounts and credentials.')
  }
  return value.trim()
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
  const {providers} = state.settings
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
  control.audit = control.audit.slice(0, 50)
}

function updateControl(body) {
  fields(body, ['revision', 'site', 'cindy', 'integrations'])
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

function dispatch(path, method, body) {
  if (typeof path !== 'string' || !/^[a-z0-9/-]+(?:\?[^#]*)?$/.test(path) || path.startsWith('/')) {
    fail(404, 'Use a relative demo route.')
  }
  const [route, search, extra] = path.split('?')
  const query = new URLSearchParams(search)
  if (search !== undefined && (extra !== undefined || method !== 'GET' || !['projects', 'admin'].includes(route) ||
      query.get('view') !== 'directory' || query.getAll('view').length !== 1 || query.getAll('selected').length > 1 ||
      [...query.keys()].some(key => key !== 'view' && !(route === 'projects' && key === 'selected')))) {
    fail(422, 'Unsupported demo query.')
  }
  if (method === 'GET' && route === 'session') return session()
  if (method === 'GET' && route === 'site') return state.control.site
  if (method === 'POST' && route === 'login') return login(body)
  if (method === 'POST' && route === 'logout') {
    setRole(null)
    state = undefined
    return {csrf: '', user: null, settings: null}
  }
  const user = currentUser()
  if (!user) fail(401, 'Sign in with a demo account first.')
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
