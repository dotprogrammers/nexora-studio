import test from 'node:test'
import assert from 'node:assert/strict'

// Mirrors qa/demo-api.test.mjs: a fresh module per test with storage scoped
// to the test only, and any network/cookie access fails the test.
let instance = 500
const reload = () => import('../web/src/demoApi.mjs?admin-plus-test=' + ++instance)
const rejected = (promise, status) => assert.rejects(promise, {status})
const signIn = (demo, role = 'user') => demo.demoApi('login', 'POST', demo.demoAccounts[role])

const COPY = {
  hero_subtitle: 'Follow projects and the people working on them.',
  demo_notice: 'Only sample data is used. Keep real data out.',
  empty_projects: 'No projects yet',
  footer_note: 'Delivery report'
}
const ROLES = [
  {id: 'admin', label: 'Administrator', enabled: true},
  {id: 'member', label: 'Member', enabled: true},
  {id: 'viewer', label: 'Viewer', enabled: true}
]
const LIMITS = {spend_cap_usd_per_project: null, spend_cap_usd_per_month: null, max_concurrent_jobs: 10}
const DEPLOYMENT = {targets: [], require_approval_for_production: true, rollback_enabled: true}
const CONNECTOR_IDS = ['github', 'figma', 'apifox', 'google-drive', 'google-sheets', 'gmail',
  'google-play', 'app-store', 'elevenlabs', 'device-simulator']

async function tab(t) {
  const values = new Map()
  const forbidden = []
  const deny = name => { forbidden.push(name); throw Error('Unavailable in demo tests') }
  const globals = {
    fetch: {value: () => deny('fetch')},
    XMLHttpRequest: {get: () => deny('XMLHttpRequest')},
    document: {get: () => deny('document')},
    localStorage: {get: () => deny('localStorage')},
    sessionStorage: {value: {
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

test('admin control view carries grants, limits, deployment and copy with production defaults', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await rejected(api('admin/control'), 401)
  await rejected(api('admin/control/audit'), 401)
  await rejected(api('admin/control/audit?format=csv'), 401)
  await signIn(demo)
  await rejected(api('admin/control'), 403)
  await rejected(api('admin/control/audit'), 403)
  await rejected(api('admin/control/audit?format=csv'), 403)
  await signIn(demo, 'admin')

  const view = await api('admin/control')
  assert.deepEqual(Object.keys(view).sort(),
    ['ai', 'audit', 'cindy', 'copy', 'deployment', 'grants', 'integrations', 'limits', 'revision', 'site'])
  assert.deepEqual(view.grants.roles, ROLES)
  assert.deepEqual(view.grants.connectors.map(c => c.id), CONNECTOR_IDS)
  assert.ok(view.grants.connectors.every(c => c.enabled === false && c.scope === ''))
  assert.deepEqual(Object.keys(view.grants.connectors[0]).sort(), ['enabled', 'id', 'scope'])
  assert.deepEqual(view.limits, LIMITS)
  assert.deepEqual(view.deployment, DEPLOYMENT)
  assert.deepEqual(view.copy, COPY)

  const site = await api('site')
  assert.deepEqual(Object.keys(site).sort(),
    ['accent', 'backgroundMotion', 'brand', 'copy', 'defaultOffice', 'hero', 'intro',
     'showAgents', 'showArchitecture', 'showRuns', 'showTour'])
  assert.deepEqual(site.copy, COPY)
  assert.equal(site.brand, 'Nexora Studio')
  assert.ok(!('grants' in site) && !('limits' in site) && !('deployment' in site))
})

test('grants, limits, deployment and copy patch partially, bump revision once and audit', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo, 'admin')
  const initial = await api('admin/control')
  const patch = {
    revision: initial.revision,
    grants: {
      roles: [
        {id: 'admin', label: 'Administrator', enabled: true},
        {id: 'support-2', label: 'Support', enabled: false}
      ],
      connectors: [{id: 'github', enabled: true, scope: 'Read issues'}]
    },
    limits: {spend_cap_usd_per_project: 25.5, max_concurrent_jobs: 3},
    deployment: {
      targets: [
        {id: 'linux', label: 'Linux staging', environment: 'staging', enabled: true},
        {id: 'web', label: 'Web production', environment: 'production', enabled: false}
      ],
      require_approval_for_production: false
    },
    copy: {hero_subtitle: 'A calmer virtual office'}
  }
  const saved = await api('admin/control', 'PATCH', patch)
  assert.equal(saved.revision, initial.revision + 1)
  assert.deepEqual(saved.grants.roles, patch.grants.roles)
  assert.deepEqual(saved.grants.connectors.find(c => c.id === 'github'),
    {id: 'github', enabled: true, scope: 'Read issues'})
  assert.deepEqual(saved.grants.connectors.find(c => c.id === 'figma'),
    {id: 'figma', enabled: false, scope: ''})
  assert.deepEqual(saved.limits, {spend_cap_usd_per_project: 25.5, spend_cap_usd_per_month: null, max_concurrent_jobs: 3})
  assert.deepEqual(saved.deployment.targets, patch.deployment.targets)
  assert.equal(saved.deployment.require_approval_for_production, false)
  assert.equal(saved.deployment.rollback_enabled, true)
  assert.deepEqual(saved.copy, {...COPY, hero_subtitle: 'A calmer virtual office'})
  for (const phrase of ['Access grants updated', 'Spending limits updated', 'Deployment policy updated', 'Homepage copy updated']) {
    assert.ok(saved.audit[0].action.includes(phrase), phrase)
  }
  assert.deepEqual((await api('site')).copy, saved.copy)

  // Stale revisions are refused without touching any section.
  await rejected(api('admin/control', 'PATCH', {...patch, copy: {hero_subtitle: 'Outdated hero'}}), 409)
  assert.equal((await api('site')).copy.hero_subtitle, 'A calmer virtual office')

  // Partial patches preserve sibling fields.
  const limited = await api('admin/control', 'PATCH', {revision: saved.revision, limits: {max_concurrent_jobs: 7}})
  assert.equal(limited.limits.max_concurrent_jobs, 7)
  assert.equal(limited.limits.spend_cap_usd_per_project, 25.5)
  assert.deepEqual(limited.grants.roles, patch.grants.roles)
  const granted = await api('admin/control', 'PATCH', {revision: limited.revision,
    grants: {connectors: [{id: 'figma', enabled: true}]}})
  assert.deepEqual(granted.grants.connectors.find(c => c.id === 'figma'),
    {id: 'figma', enabled: true, scope: ''})
  assert.equal(granted.grants.connectors.find(c => c.id === 'github').scope, 'Read issues')
  const deployed = await api('admin/control', 'PATCH', {revision: granted.revision, deployment: {targets: []}})
  assert.deepEqual(deployed.deployment.targets, [])
  assert.equal(deployed.deployment.require_approval_for_production, false)

  // Returned views are detached snapshots.
  saved.copy.hero_subtitle = 'Changed reference'
  saved.grants.roles.length = 0
  assert.equal((await api('site')).copy.hero_subtitle, 'A calmer virtual office')
  assert.equal((await api('admin/control')).grants.roles.length, 2)
  demo.resetDemo()
  assert.deepEqual((await api('admin/control')).copy, COPY)
  assert.deepEqual((await api('admin/control')).limits, LIMITS)
})

test('invalid grants, limits, deployment and copy values are 422 and write nothing', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo, 'admin')
  const initial = await api('admin/control')
  const rev = initial.revision
  const bad = [
    {grants: {}}, {grants: {connectors: []}}, {grants: {roles: []}}, {grants: {bogus: true}},
    {grants: {roles: [{id: 'admin', label: 'Admin', enabled: 'yes'}]}},
    {grants: {roles: [{id: 'admin', label: 'password=synthetic-input', enabled: true}]}},
    {grants: {roles: [{id: 'has space', label: 'Admin', enabled: true}]}},
    {grants: {roles: [{id: 'admin', label: 'Admin', enabled: true, level: 9}]}},
    {grants: {roles: [{id: 'a', label: 'One', enabled: true}, {id: 'a', label: 'Two', enabled: true}]}},
    {grants: {roles: [{id: 'x'.repeat(121), label: 'Admin', enabled: true}]}},
    {grants: {roles: [{id: 'admin', label: 'x'.repeat(121), enabled: true}]}},
    {grants: {roles: Array.from({length: 65}, (_, i) => ({id: 'role-' + i, label: 'Role', enabled: true}))}},
    {grants: {connectors: [{id: 'other', enabled: true}]}},
    {grants: {connectors: [{id: 'github', enabled: 1}]}},
    {grants: {connectors: [{id: 'github', enabled: true, scope: 'x'.repeat(121)}]}},
    {grants: {connectors: [{id: 'github', enabled: true}, {id: 'github', enabled: false}]}},
    {grants: {connectors: [{id: 'github', enabled: true, secret: 'synthetic-input'}]}},
    {limits: {}}, {limits: {spend_cap_usd_per_project: -1}}, {limits: {spend_cap_usd_per_month: 'lots'}},
    {limits: {spend_cap_usd_per_project: true}}, {limits: {spend_cap_usd_per_project: Infinity}},
    {limits: {max_concurrent_jobs: 0}}, {limits: {max_concurrent_jobs: 101}},
    {limits: {max_concurrent_jobs: 1.5}}, {limits: {max_concurrent_jobs: '5'}},
    {limits: {budget: 10}},
    {deployment: {}}, {deployment: {bogus: true}},
    {deployment: {targets: [{id: 'web', label: 'Web', environment: 'live', enabled: true}]}},
    {deployment: {targets: [{id: 'web', label: 'Web', environment: 'production'}]}},
    {deployment: {targets: [{id: 'web', label: 'Web', environment: 'production', enabled: 'true'}]}},
    {deployment: {targets: [
      {id: 'web', label: 'One', environment: 'production', enabled: true},
      {id: 'web', label: 'Two', environment: 'staging', enabled: true}]}},
    {deployment: {targets: Array.from({length: 17}, (_, i) =>
      ({id: 'target-' + i, label: 'Target', environment: 'staging', enabled: true}))}},
    {deployment: {require_approval_for_production: 1}},
    {deployment: {rollback_enabled: 'false'}},
    {copy: {}}, {copy: {hero_subtitle: 'x'.repeat(261)}}, {copy: {demo_notice: ''}},
    {copy: {empty_projects: '<b>No</b>'}}, {copy: {footer_note: 'https://example.invalid'}},
    {copy: {tagline: 'Anything'}}
  ]
  for (const section of bad) {
    await rejected(api('admin/control', 'PATCH', {revision: rev, ...section}), 422)
  }
  // One valid section cannot smuggle an invalid sibling through.
  await rejected(api('admin/control', 'PATCH', {revision: rev,
    copy: {hero_subtitle: 'Fine hero'}, limits: {spend_cap_usd_per_month: -5}}), 422)
  assert.deepEqual(await api('admin/control'), initial)
})

test('audit export mirrors the control audit in JSON and neutralized CSV, offline', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo, 'admin')
  const before = await api('admin/control')
  const saved = await api('admin/control', 'PATCH', {revision: before.revision,
    copy: {footer_note: 'Demo delivery notes'}})
  const rows = await api('admin/control/audit')
  assert.deepEqual(rows, saved.audit)
  assert.deepEqual(rows[0], {at: saved.audit[0].at, actor: 'Demo administrator', action: 'Homepage copy updated'})
  assert.ok(rows.every(row => Object.keys(row).length === 3))
  assert.deepEqual(await api('admin/control/audit?format=json'), rows)
  for (const path of ['admin/control/audit?format', 'admin/control/audit?format=',
    'admin/control/audit?format=xml', 'admin/control/audit?x=1']) {
    await rejected(api(path), 422)
  }
  await rejected(api('admin/control/audit', 'PATCH', {}), 404)
  await rejected(api('admin/control/audit/extra'), 404)

  const csv = await api('admin/control/audit?format=csv')
  assert.equal(typeof csv, 'string')
  assert.ok(csv.startsWith('at,actor,action\r\n'))
  assert.ok(csv.endsWith('\r\n'))
  const lines = csv.trimEnd().split('\r\n')
  assert.equal(lines.length, rows.length + 1)
  assert.equal(lines[0], 'at,actor,action')
  assert.equal(lines[1],
    '"' + rows[0].at + '","Demo administrator","Homepage copy updated"')
  assert.ok(!csv.includes('Demo delivery notes'))

  // Detached snapshots: mutating a returned row never reaches the demo state.
  rows[0].action = '=2+2 changed'
  assert.equal((await api('admin/control/audit'))[0].action, 'Homepage copy updated')
})

test('the demo audit export is capped at 500 rows and drops credential-shaped rows', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo, 'admin')
  let view = await api('admin/control')
  // Drive the in-memory audit past the cap with ordinary policy edits.
  for (let i = 0; i < 520; i++) {
    view = await api('admin/control', 'PATCH', {revision: view.revision,
      limits: {max_concurrent_jobs: (i % 100) + 1}})
  }
  assert.equal(view.audit.length, 500)
  const rows = await api('admin/control/audit')
  assert.equal(rows.length, 500)
  assert.equal(rows[0].action, 'Spending limits updated')
  const csv = await api('admin/control/audit?format=csv')
  assert.equal(csv.trimEnd().split('\r\n').length, 501)
})

test('reset restores grants, limits, deployment, copy and the seeded audit', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo, 'admin')
  const initial = await api('admin/control')
  await api('admin/control', 'PATCH', {revision: initial.revision,
    grants: {roles: [{id: 'only', label: 'Only role', enabled: false}]},
    limits: {spend_cap_usd_per_project: 9, max_concurrent_jobs: 1},
    deployment: {targets: [{id: 'web', label: 'Web', environment: 'production', enabled: true}]},
    copy: {demo_notice: 'Changed notice'}})
  demo.resetDemo()
  const restored = await api('admin/control')
  assert.deepEqual(restored.grants.roles, ROLES)
  assert.deepEqual(restored.limits, LIMITS)
  assert.deepEqual(restored.deployment, DEPLOYMENT)
  assert.deepEqual(restored.copy, COPY)
  assert.deepEqual(restored.audit.map(row => row.action), initial.audit.map(row => row.action))
  assert.equal(restored.revision, initial.revision)
})
