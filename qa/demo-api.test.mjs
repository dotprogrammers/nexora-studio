import test from 'node:test'
import assert from 'node:assert/strict'
import {matching, paginate} from '../web/src/directory.mjs'
import {projectFloor} from '../web/src/floorState.mjs'

let instance = 0
const reload = () => import('../web/src/demoApi.mjs?demo-test=' + ++instance)
const rejected = (promise, status) => assert.rejects(promise, {status})
const signIn = (demo, role = 'user') => demo.demoApi('login', 'POST', demo.demoAccounts[role])

// Import a fresh module for each tab, with storage scoped to this test only.
// Fail even if an accidental network or cookie access is caught by the adapter.
async function tab(t, storage) {
  const values = new Map()
  const forbidden = []
  const deny = name => { forbidden.push(name); throw Error('Unavailable in demo tests') }
  const globals = {
    fetch: {value: () => deny('fetch')},
    XMLHttpRequest: {get: () => deny('XMLHttpRequest')},
    document: {get: () => deny('document')},
    localStorage: {get: () => deny('localStorage')},
    sessionStorage: storage ?? {value: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: key => values.delete(key)
    }}
  }
  for (const [key, descriptor] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, {...descriptor, configurable: true})
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  t.after(() => assert.deepEqual(forbidden, []))
  return {...await reload(), values}
}

test('only the four demo paths match and unauthenticated calls stay local', async t => {
  const {demoApi: api, isDemoPath, values} = await tab(t)
  for (const page of ['login', 'app', 'profile', 'admin']) {
    assert.equal(isDemoPath('/demo/' + page), true)
    assert.equal(isDemoPath('/demo/' + page + '/'), true)
  }
  for (const path of [null, '/demo', '/demo/app/export', '/app', '/demo-admin', '/demo/login?next=/admin', '/api/session']) {
    assert.equal(isDemoPath(path), false)
  }
  assert.deepEqual(await api('session'), {csrf: '', user: null, settings: null})
  assert.equal((await api('site')).defaultOffice, 'full')
  for (const route of ['projects', 'admin', 'admin/control', 'profile']) await rejected(api(route), 401)
  assert.equal(values.size, 0)
})

test('exact public sign-in, detached snapshots, role-only reload and logout', async t => {
  const demo = await tab(t)
  const {demoApi: api, demoAccounts, values} = demo
  assert.deepEqual(demoAccounts, {
    user: {email: 'user@studio.example.invalid', password: 'StudioUserDemo!'},
    admin: {email: 'admin@studio.example.invalid', password: 'StudioAdminDemo!'}
  })
  for (const input of [
    {...demoAccounts.user, email: demoAccounts.user.email.toUpperCase()},
    {...demoAccounts.admin, password: demoAccounts.user.password},
    {...demoAccounts.admin, password: demoAccounts.admin.password + ' '}
  ]) await rejected(api('login', 'POST', input), 401)
  assert.equal(values.size, 0)
  const {user, settings} = await signIn(demo)
  assert.equal(user.admin, false)
  assert.ok(!('password' in user))
  assert.deepEqual([...values.values()], ['user'])
  const original = user.name
  user.admin = true
  settings.providers.cindy.push('Unlisted')
  const profile = {name: 'Sample Operator', title: 'Planner', provider: 'cindy', model: 'openai/gpt-5.6-luna'}
  const saved = await api('profile', 'PATCH', {...profile, password: '', password_confirmation: '', current_password: ''})
  assert.equal(saved.user.name, profile.name)
  assert.equal(saved.user.admin, false)
  for (const change of [{admin: true}, {password: 'synthetic-input'}, {current_password: 'synthetic-input'},
    {email: 'test@example.invalid'}, {title: 'test@example.invalid'}, {model: 'Unlisted'}, {provider: 'constructor'}]) {
    await rejected(api('profile', 'PATCH', {...profile, ...change}), 422)
  }
  assert.deepEqual(await api('session'), saved)
  assert.deepEqual([...values.values()], ['user'])
  const next = await reload()
  assert.equal((await next.demoApi('session')).user.name, original)
  assert.deepEqual(await next.demoApi('logout', 'POST'), {csrf: '', user: null, settings: null})
  assert.equal(values.size, 0)
  await rejected(next.demoApi('projects'), 401)
  assert.equal((await (await reload()).demoApi('session')).user, null)
})

test('blocked storage, an invalid marker and failed removal cannot grant access', async t => {
  const demo = await tab(t, {get() { throw Error('Storage disabled') }})
  assert.equal((await signIn(demo, 'admin')).user.admin, true)
  assert.equal(demo.resetDemo().user.admin, true)
  assert.equal((await (await reload()).demoApi('session')).user, null)
  const deny = () => { throw Error('Storage disabled') }
  let stored = 'administrator'
  Object.defineProperty(globalThis, 'sessionStorage', {configurable: true, value: {
    getItem: () => stored, setItem: deny, removeItem: deny
  }})
  const next = await reload()
  assert.equal((await next.demoApi('session')).user, null)
  stored = 'admin'
  await signIn(next)
  await next.demoApi('logout', 'POST')
  await rejected(next.demoApi('admin'), 401)
})

test('owned directory expands only the selection and exposes useful floor and filter data', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  const {user} = await signIn(demo)
  const projects = await api('projects')
  assert.ok(projects.length >= 15 && projects.every(p => p.user_id === user.id && p.meta))
  const rows = await api('projects?view=directory')
  assert.equal(rows.filter(p => p.meta).length, 1)
  assert.equal(rows[0].stage, 'scope_review')
  assert.ok(rows[0].meta.tasks.length > 6 && rows[0].meta.events.length > 6)
  assert.equal(projectFloor(rows[0]).badges[0], 'Paused')
  assert.deepEqual(Object.keys(rows[1]).sort(), ['duration_ms', 'id', 'model', 'name', 'provider', 'stage', 'tokens', 'updated_at'])
  assert.ok(paginate(rows, 5, 2).visible.length)
  assert.ok(matching(rows, '', 'held', p => p.name, p => p.stage).length)
  const selected = await api('projects?view=directory&selected=' + rows[4].id)
  assert.deepEqual(selected.filter(p => p.meta), [projects[4]])
  rows[0].meta.tasks.length = 0
  assert.deepEqual((await api('projects'))[0], projects[0])
})

test('text creation, hold, resume, approval and feedback check revisions and stay local', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  const {user} = await signIn(demo)
  const data = new FormData()
  data.set('name', 'Model boat race')
  data.set('brief', 'Show a schedule of races and list the boats in each heat.')
  data.set('blueprint', '')
  const project = await api('projects', 'POST', data)
  assert.equal(project.user_id, user.id)
  assert.equal(project.stage, 'scope_review')
  assert.ok(project.meta.tasks.some(task => task.detail.includes(data.get('brief'))))
  assert.equal((await api('projects?view=directory'))[0].id, project.id)
  const root = 'projects/' + project.id + '/'
  const decide = (choice, revision) => api(root + 'decision', 'POST', {choice, revision})
  assert.equal((await decide('hold', 1)).stage, 'held')
  await rejected(decide('approve', 2), 409)
  await rejected(decide('resume', 1), 409)
  assert.equal((await decide('resume', 2)).stage, 'scope_review')
  const approved = await decide('approve', 3)
  assert.equal(approved.stage, 'awaiting_harness')
  assert.equal(approved.meta.video, null)
  assert.deepEqual(approved.active_workers, [])
  assert.equal(approved.tokens, null)
  const text = 'Show wave start times on the board.'
  await rejected(api(root + 'feedback', 'POST', {revision: 3, text}), 409)
  const revised = await api(root + 'feedback', 'POST', {revision: '4', text, blueprint: ''})
  assert.equal(revised.stage, 'scope_review')
  assert.equal(revised.meta.revision, 5)
  assert.deepEqual(revised.meta.feedback, [text])
  assert.equal(revised.meta.tasks.find(task => task.role === 'feedback-agent').status, 'completed')
  assert.equal(projectFloor(revised).badges[5], 'Completed')
  assert.equal(demo.resetDemo().user.id, user.id)
  assert.ok(!(await api('projects')).some(p => p.id === project.id))
})

test('members cannot use admin routes and even an admin cannot open or mutate another owner’s detail', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  const {user} = await signIn(demo)
  const owned = (await api('projects'))[0]
  for (const route of ['admin?view=directory', 'admin/control', 'admin/settings', 'admin/users/3']) {
    await rejected(api(route), 403)
    await rejected(api(route.split('?')[0], 'PATCH', {enabled: true}), 403)
  }
  const admin = await signIn(demo, 'admin')
  const {users, projects} = await api('admin?view=directory')
  assert.ok(users.length >= 15 && users.some(u => !u.enabled))
  assert.ok(users.every(u => u.email.endsWith('.example.invalid') && !('password' in u)))
  assert.ok(projects.every(p => p.user_id && !('brief' in p) && !('meta' in p)))
  assert.ok(projects.some(p => p.user_id === user.id))
  const rows = await api('projects?view=directory&selected=' + owned.id)
  assert.ok(rows.length >= 15 && rows.every(row => row.id !== owned.id))
  assert.equal(rows[0].user_id, admin.user.id)
  for (const action of ['decision', 'feedback']) {
    await rejected(api('projects/' + owned.id + '/' + action, 'POST', {revision: 1, choice: 'hold'}), 404)
  }
  await rejected(api('admin/users/' + admin.user.id, 'PATCH', {enabled: false}), 403)
  await rejected(api('admin/users/999', 'PATCH', {enabled: false}), 404)
  assert.equal((await api('admin/users/' + user.id, 'PATCH', {enabled: false})).enabled, false)
  await rejected(signIn(demo), 401)
  await signIn(demo, 'admin')
  await api('admin/users/' + user.id, 'PATCH', {enabled: true})
  await signIn(demo)
  assert.deepEqual((await api('projects'))[0], owned)
})

test('admin settings control intake and labels only, with no model or upload capability', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo, 'admin')
  const patch = {intake: false, max_mb: 8, providers: {Local: ['Draft board']}}
  const saved = await api('admin/settings', 'PATCH', patch)
  assert.equal(saved.allow_ai, false)
  assert.equal(saved.verified_model, null)
  await rejected(api('projects', 'POST', {name: 'Album', brief: 'Index sketches.'}), 423)
  for (const change of [{max_mb: 0}, {providers: {Local: ['https://example.invalid']}},
    {providers: {constructor: ['Model']}}, {allow_ai: true}, {verified_model: 'Draft board'}]) {
    await rejected(api('admin/settings', 'PATCH', {...patch, ...change}), 422)
  }
  assert.deepEqual((await api('session')).settings, saved)
  assert.equal(demo.resetDemo().settings.intake, true)
})

test('controls apply atomically, retain policy only and produce a searchable audit', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo, 'admin')
  const initial = await api('admin/control')
  const {revision, site, integrations} = initial
  assert.equal(integrations.length, 10)
  assert.equal(new Set(integrations.map(i => i.id)).size, 10)
  assert.ok(initial.audit.length > 12)
  const toggle = {id: 'github', enabled: !integrations[0].enabled}
  const patch = {revision, site: {...site, brand: 'Fictional Workshop'}, cindy: {enabled: true}, integrations: [toggle]}
  for (const change of [
    {site: {brand: 'x'.repeat(33)}}, {site: {accent: 'red'}}, {site: {showRuns: 'false'}},
    {site: {defaultOffice: 'working'}}, {cindy: {enabled: true, available: true}}, {integrations: [toggle, toggle]},
    {integrations: [toggle, {id: 'other', enabled: true}]}, {integrations: [{...toggle, secret: 'synthetic-input'}]},
    {integrations: [{...toggle, account: 'test@example.invalid'}]}, {integrations: [{...toggle, clearSecret: true}]}
  ]) await rejected(api('admin/control', 'PATCH', {...patch, ...change}), 422)
  assert.deepEqual(await api('admin/control'), initial)
  const saved = await api('admin/control', 'PATCH', patch)
  assert.equal(saved.revision, revision + 1)
  assert.deepEqual(await api('site'), {...patch.site, copy: initial.copy})
  assert.deepEqual(saved.cindy, {enabled: true, verifiedModel: null, available: false, reviewReady: false})
  assert.equal((await api('session')).settings.allow_ai, false)
  assert.equal(saved.integrations[0].enabled, toggle.enabled)
  assert.ok(saved.integrations.every(row => !row.configured && !row.account && !('secret' in row)))
  assert.ok(matching(saved.audit, 'github', 'Demo administrator', row => row.action, row => row.actor).length)
  assert.ok(!JSON.stringify(saved.audit).includes(patch.site.brand))
  await rejected(api('admin/control', 'PATCH', patch), 409)
  saved.site.brand = 'Changed reference'
  assert.deepEqual(await api('site'), {...patch.site, copy: initial.copy})
  assert.equal(demo.resetDemo().user.admin, true)
  assert.deepEqual(await api('site'), {...site, copy: initial.copy})
  assert.deepEqual([...demo.values.values()], ['admin'])
})

test('unknown paths, invitations, files, URLs, secrets and real operations fail closed', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo, 'admin')
  const before = await api('projects')
  const root = 'projects/' + before[0].id + '/'
  for (const route of ['https://example.invalid', '/api/session', 'admin/users', 'admin/control/extra',
    root + 'vault', root + 'review', root + 'video', root + 'starter', root + 'exports/briefing.mp4']) {
    await rejected(api(route, 'POST', {secret: 'synthetic-input'}), 404)
  }
  const file = new FormData()
  file.append('source', new Blob(['sample']), 'sample.txt')
  for (const body of [file, {name: 'A', brief: '   '}, {name: 'A', brief: 'https://example.invalid'},
    {name: 'A', brief: 'password=synthetic-input'}, {name: 'A', brief: 'Example', user_id: 1},
    {name: 'A', brief: 'Text', blueprint: '{}'}, {name: 'A', brief: 'Text', source: 'sample.txt'}]) {
    await rejected(api('projects', 'POST', body), 422)
  }
  await rejected(api('projects?view=directory&owner=1'), 422)
  await rejected(api(root + 'feedback', 'POST', {revision: 1, text: 'secret=synthetic-input'}), 422)
  assert.deepEqual(await api('projects'), before)
})
