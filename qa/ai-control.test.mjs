import test from 'node:test'
import assert from 'node:assert/strict'

// Fresh demo module per test, with storage scoped to this test only. Any
// network, DOM or localStorage access fails the test, as in qa/demo-api.test.mjs.
let instance = 700
const reload = () => import('../web/src/demoApi.mjs?ai-control-test=' + ++instance)
const rejected = (promise, status) => assert.rejects(promise, {status})
const signIn = (demo, role = 'admin') => demo.demoApi('login', 'POST', demo.demoAccounts[role])

async function freshTab(t) {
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
  return {...(await reload()), values}
}

const DEFAULT_AI = {
  default_provider: 'cindy',
  default_model: 'openai/gpt-5.6-luna',
  providers: [{
    id: 'cindy', label: 'Cindy', kind: 'cindy', base_url: 'http://127.0.0.1:3456',
    enabled: true, configured: true,
    models: [
      {id: 'openai/gpt-5.6-luna', label: 'GPT-5.6 Luna', vision: false, context_window: 128000, max_output: 16000, temperature: null, enabled: true},
      {id: 'google/gemini-3.6-flash', label: 'Gemini 3.6 Flash', vision: true, context_window: 1000000, max_output: 16000, temperature: null, enabled: true},
      {id: 'deepseek/deepseek-v4-flash', label: 'DeepSeek V4 Flash', vision: false, context_window: 128000, max_output: 16000, temperature: null, enabled: true}
    ]
  }]
}
const MODEL_KEYS = ['context_window', 'enabled', 'id', 'label', 'max_output', 'temperature', 'vision']
// PATCH provider rows never include the server-derived `configured` flag.
const rowsForPatch = ai => ai.providers.map(({configured, ...row}) => ({...row, models: row.models.map(m => ({...m}))}))
const PROVIDER_KEYS = ['base_url', 'configured', 'enabled', 'id', 'kind', 'label', 'models']

function provider(overrides = {}) {
  return {
    id: 'north', label: 'North Studio', kind: 'anthropic',
    base_url: 'https://api.north.example.invalid/v1', enabled: true,
    models: [
      {id: 'north/haiku-demo', label: 'Haiku Demo', vision: false, context_window: 200000, max_output: 8000, temperature: 0.4, enabled: true},
      {id: 'north/vision-demo', label: 'Vision Demo', vision: true, context_window: 500000, max_output: 16000, temperature: null, enabled: true}
    ],
    ...overrides
  }
}

test('demo control view exposes the exact AI defaults right after cindy, no secrets', async t => {
  const demo = await freshTab(t)
  const {demoApi: api, aiProvidersMap} = demo
  await signIn(demo, 'user')
  await rejected(api('admin/control'), 403)
  await rejected(api('admin/control', 'PATCH', {revision: 1, ai: {default_provider: 'cindy'}}), 403)
  await signIn(demo, 'admin')

  const view = await api('admin/control')
  const keys = Object.keys(view)
  assert.equal(keys[keys.indexOf('cindy') + 1], 'ai', 'ai sits immediately after cindy')
  assert.deepEqual(view.ai, DEFAULT_AI)
  for (const row of view.ai.providers) {
    assert.deepEqual(Object.keys(row).sort(), PROVIDER_KEYS)
    for (const model of row.models) assert.deepEqual(Object.keys(model).sort(), MODEL_KEYS)
  }
  const serialized = JSON.stringify(view)
  for (const forbidden of ['api_key', 'clear_key', 'secret', 'password']) {
    assert.ok(!serialized.includes(forbidden), forbidden)
  }
  const site = await api('site')
  assert.ok(!('ai' in site))
  const {settings} = await signIn(demo, 'user')
  assert.deepEqual(settings.ai, DEFAULT_AI)
  assert.deepEqual(settings.providers, {cindy: ['openai/gpt-5.6-luna', 'google/gemini-3.6-flash', 'deepseek/deepseek-v4-flash']})
  assert.deepEqual(aiProvidersMap(DEFAULT_AI), settings.providers)
  assert.deepEqual(aiProvidersMap({providers: [{id: 'a', enabled: true, models: [{id: 'on', enabled: true}, {id: 'off', enabled: false}]}, {id: 'b', enabled: false, models: [{id: 'x', enabled: true}]}]}),
    {a: ['on']})
  assert.deepEqual(aiProvidersMap(null), {})
})

test('PATCH ai partial updates defaults, providers and models, audits once, and resets', async t => {
  const demo = await freshTab(t)
  const {demoApi: api} = demo
  await signIn(demo)
  const initial = await api('admin/control')
  const north = provider({api_key: 'synthetic-north-key'})
  const saved = await api('admin/control', 'PATCH', {
    revision: initial.revision,
    ai: {
      default_provider: 'north',
      default_model: 'north/vision-demo',
      providers: [...rowsForPatch(initial.ai), north]
    }
  })
  assert.equal(saved.revision, initial.revision + 1)
  assert.equal(saved.audit[0].action, 'AI providers and models updated')
  assert.deepEqual(saved.ai.default_provider, 'north')
  assert.deepEqual(saved.ai.default_model, 'north/vision-demo')
  const added = saved.ai.providers.find(row => row.id === 'north')
  assert.deepEqual(Object.keys(added).sort(), PROVIDER_KEYS)
  assert.equal(added.configured, true, 'key set flips configured')
  assert.ok(!JSON.stringify(saved).includes('synthetic-north-key'), 'key never returned or audited')
  assert.deepEqual(added.models.find(m => m.id === 'north/haiku-demo'), {
    id: 'north/haiku-demo', label: 'Haiku Demo', vision: false, context_window: 200000,
    max_output: 8000, temperature: 0.4, enabled: true
  })
  // Sibling settings are preserved by an AI-only patch.
  assert.deepEqual(saved.site, initial.site)
  assert.deepEqual(saved.copy, initial.copy)
  assert.deepEqual(saved.grants, initial.grants)
  assert.deepEqual(saved.limits, initial.limits)
  assert.deepEqual(saved.integrations, initial.integrations)

  // Detached snapshot: mutating the response never reaches demo state.
  saved.ai.providers[0].models[0].label = 'Changed reference'
  assert.equal((await api('admin/control')).ai.providers[0].models[0].label, 'GPT-5.6 Luna')

  // Partial default-only patch keeps the provider list and model rows.
  const retarget = await api('admin/control', 'PATCH', {
    revision: saved.revision, ai: {default_provider: 'north', default_model: 'north/haiku-demo'}
  })
  assert.equal(retarget.revision, saved.revision + 1)
  assert.equal(retarget.ai.default_model, 'north/haiku-demo')
  assert.equal(retarget.ai.providers.length, 2)
  assert.equal(retarget.audit[0].action, 'AI providers and models updated')

  // Model edit inside the full providers array.
  const editedProviders = rowsForPatch(retarget.ai).map(row => row.id !== 'north' ? row
    : {...row, label: 'North Updated', models: row.models.map(m => m.id === 'north/vision-demo' ? {...m, enabled: false} : m)})
  const edited = await api('admin/control', 'PATCH', {revision: retarget.revision, ai: {providers: editedProviders}})
  assert.equal(edited.ai.providers.find(row => row.id === 'north').label, 'North Updated')
  assert.equal(edited.ai.providers.find(row => row.id === 'north').models.find(m => m.id === 'north/vision-demo').enabled, false)

  demo.resetDemo()
  const restored = await api('admin/control')
  assert.deepEqual(restored.ai, DEFAULT_AI)
  assert.equal(restored.revision, initial.revision)
  assert.deepEqual(restored.audit.map(row => row.action), initial.audit.map(row => row.action))
})

test('API keys are write-only: set, keep, clear and reject invalid combinations without echo', async t => {
  const demo = await freshTab(t)
  const {demoApi: api} = demo
  await signIn(demo)
  const initial = await api('admin/control')
  const secret = 'synthetic-write-only-value'
  const withKey = provider({api_key: secret})
  const created = await api('admin/control', 'PATCH', {
    revision: initial.revision, ai: {default_provider: 'cindy', providers: [...rowsForPatch(initial.ai), withKey]}
  })
  const row = () => created.ai.providers.find(p => p.id === 'north')
  assert.equal(row().configured, true)
  assert.ok(!JSON.stringify(created).includes(secret))
  assert.ok(!JSON.stringify(created.audit).includes(secret))

  // Omitting the key on a full providers array keeps the stored marker.
  const keep = created.ai.providers.map(p => p.id === 'north'
    ? {id: p.id, label: 'North Kept', kind: p.kind, base_url: p.base_url, enabled: p.enabled, models: p.models}
    : {id: p.id, label: p.label, kind: p.kind, base_url: p.base_url, enabled: p.enabled, models: p.models})
  const kept = await api('admin/control', 'PATCH', {revision: created.revision, ai: {providers: keep}})
  assert.equal(kept.ai.providers.find(p => p.id === 'north').configured, true)

  // clear_key removes the stored marker without returning or echoing anything.
  const clearedProviders = keep.map(p => p.id === 'north' ? {...p, clear_key: true} : p)
  const cleared = await api('admin/control', 'PATCH', {revision: kept.revision, ai: {providers: clearedProviders}})
  assert.equal(cleared.ai.providers.find(p => p.id === 'north').configured, false)
  assert.ok(!JSON.stringify(cleared).includes('api_key'))

  const base = cleared.ai.providers.map(p => ({id: p.id, label: p.label, kind: p.kind, base_url: p.base_url, enabled: p.enabled, models: p.models}))
  const withRow = (patch) => base.map(p => p.id === 'north' ? {...p, ...patch} : p)
  const bad = [
    {api_key: secret, clear_key: true},
    {clear_key: false},
    {clear_key: 'true'},
    {api_key: ''},
    {api_key: '   '},
    {api_key: 42},
    {api_key: 'x'.repeat(12001)}
  ]
  for (const patch of bad) {
    await rejected(api('admin/control', 'PATCH', {revision: cleared.revision, ai: {providers: withRow(patch)}}), 422)
  }
  const cindyKey = cleared.ai.providers.map(p => p.id === 'cindy' ? {...p, api_key: secret} : p)
  await rejected(api('admin/control', 'PATCH', {revision: cleared.revision, ai: {providers: cindyKey}}), 422)
  const cindyClear = cleared.ai.providers.map(p => p.id === 'cindy' ? {...p, clear_key: true} : p)
  await rejected(api('admin/control', 'PATCH', {revision: cleared.revision, ai: {providers: cindyClear}}), 422)
  assert.deepEqual(await api('admin/control'), cleared, 'invalid key actions write nothing')
})

test('invalid AI values are 422 atomically with no partial writes', async t => {
  const demo = await freshTab(t)
  const {demoApi: api} = demo
  await signIn(demo)
  const initial = await api('admin/control')
  const rev = initial.revision
  const good = initial.ai.providers.map(p => ({id: p.id, label: p.label, kind: p.kind, base_url: p.base_url, enabled: p.enabled, models: p.models}))
  const withNorth = patch => [...good, provider(patch)]
  const badModel = patch => withNorth({models: [{...provider().models[0], ...patch}]})
  const bad = [
    {ai: {}}, {ai: {bogus: true}}, {ai: {default_provider: 'missing'}}, {ai: {default_model: 'not/listed'}},
    {ai: {default_provider: 5}}, {ai: {default_model: 5}}, {ai: {default_provider: 'cindy', default_model: 'openai/gpt-5.6-luna'}},
    {ai: {providers: 'nope'}}, {ai: {providers: Array.from({length: 21}, (_, i) => ({id: 'p' + i, label: 'P', kind: 'openai', base_url: 'https://api.example.invalid', enabled: true, models: []}))}},
    {ai: {providers: [{...provider(), id: 'bad id'}]}}, {ai: {providers: [{...provider(), id: '.hidden'}]}},
    {ai: {providers: [{...provider(), id: 'a'.repeat(61)}]}}, {ai: {providers: [{...provider(), id: ''}]}},
    {ai: {providers: [provider(), provider()]}},
    {ai: {providers: [{...provider(), kind: 'other'}]}}, {ai: {providers: [{...provider(), kind: 'Cindy'}]}},
    {ai: {providers: [{...provider(), label: ''}]}}, {ai: {providers: [{...provider(), label: 'x'.repeat(81)}]}},
    {ai: {providers: [{...provider(), label: 'password=synthetic'}]}},
    {ai: {providers: [{...provider(), base_url: 'https://' + 'a'.repeat(290) + '.invalid'}]}},
    {ai: {providers: [{...provider(), base_url: 'ftp://files.example.invalid'}]}},
    {ai: {providers: [{...provider(), base_url: 'javascript:alert(1)'}]}},
    {ai: {providers: [{...provider(), base_url: 'https://user:pass@api.example.invalid'}]}},
    {ai: {providers: [{...provider(), base_url: '//api.example.invalid'}]}},
    {ai: {providers: [{...provider(), base_url: 'https://api example.invalid'}]}},
    {ai: {providers: [{...provider(), base_url: ''}]}},
    {ai: {providers: [{...provider({kind: 'cindy'}), base_url: 'https://api.example.invalid'}]}},
    {ai: {providers: [{...provider(), models: 'nope'}]}},
    {ai: {providers: [{...provider(), models: Array.from({length: 81}, (_, i) => ({id: 'm' + i, label: 'M', vision: false, context_window: 1, max_output: 1, temperature: null, enabled: true}))}]}},
    {ai: {providers: badModel({id: 'a'.repeat(121)})}},
    {ai: {providers: badModel({id: ''})}}, {ai: {providers: badModel({id: 'a//b'})}},
    {ai: {providers: badModel({label: ''})}}, {ai: {providers: badModel({label: 'x'.repeat(121)})}},
    {ai: {providers: badModel({label: 'secret=abc'})}}, {ai: {providers: badModel({vision: 'yes'})}},
    {ai: {providers: badModel({context_window: -1})}}, {ai: {providers: badModel({context_window: 2000001})}},
    {ai: {providers: badModel({context_window: 1.5})}}, {ai: {providers: badModel({context_window: '128000'})}},
    {ai: {providers: badModel({max_output: -1})}}, {ai: {providers: badModel({max_output: 500001})}},
    {ai: {providers: badModel({max_output: 1.5})}},
    {ai: {providers: badModel({temperature: -0.1})}}, {ai: {providers: badModel({temperature: 2.1})}},
    {ai: {providers: badModel({temperature: '0.5'})}}, {ai: {providers: badModel({temperature: true})}},
    {ai: {providers: badModel({enabled: 1})}},
    {ai: {providers: withNorth({models: [provider().models[0], provider().models[0]]})}},
    {ai: {providers: withNorth({extra: true})}}, {ai: {providers: badModel({extra: true}), secret: 'synthetic'}},
    {ai: {providers: [...good, provider({id: 'cindy2'})], default_provider: 'cindy2', default_model: 'openai/gpt-5.6-luna'}},
    {ai: {default_provider: null, default_model: 'openai/gpt-5.6-luna'}},
    {ai: {providers: good.map(p => ({...p, models: p.models.map(m => ({...m, enabled: false}))})), default_provider: 'cindy', default_model: 'openai/gpt-5.6-luna'}},
    {ai: {providers: []}},
    // A valid sibling cannot smuggle an invalid provider through.
    {site: {brand: 'Valid brand'}, ai: {providers: [{...provider(), kind: 'bad'}]}}
  ]
  for (const section of bad) {
    await rejected(api('admin/control', 'PATCH', {revision: rev, ...section}), 422)
  }
  assert.deepEqual(await api('admin/control'), initial, 'no partial writes after any 422')
  await rejected(api('admin/control', 'PATCH', {revision: rev - 1, ai: {default_provider: 'cindy'}}), 409)
  await rejected(api('admin/control', 'PATCH', {revision: rev}), 422)
})

test('providers map derivation drives profile validation and picker settings', async t => {
  const demo = await freshTab(t)
  const {demoApi: api} = demo
  await signIn(demo)
  const initial = await api('admin/control')
  const rows = rowsForPatch(initial.ai)
  // Disable one model and the provider switch separately.
  rows[0].models[1].enabled = false
  const disabledModel = await api('admin/control', 'PATCH', {revision: initial.revision, ai: {providers: rows}})
  assert.deepEqual((await api('session')).settings.providers,
    {cindy: ['openai/gpt-5.6-luna', 'deepseek/deepseek-v4-flash']})

  const off = rowsForPatch(disabledModel.ai).map(p => ({...p, enabled: false}))
  const hidden = await api('admin/control', 'PATCH', {revision: disabledModel.revision, ai: {providers: off}})
  assert.deepEqual((await api('session')).settings.providers, {})
  assert.equal(hidden.ai.providers[0].enabled, false)
  // Profile offers only enabled providers and enabled models.
  const profile = {name: 'Sample Operator', title: 'Planner'}
  await rejected(api('profile', 'PATCH', {...profile, provider: 'cindy', model: 'openai/gpt-5.6-luna'}), 422)
  await rejected(api('profile', 'PATCH', {...profile, provider: 'Local', model: 'Workflow planner'}), 422)

  const on = rowsForPatch(hidden.ai).map(p => ({...p, enabled: true, models: p.models.map(m => ({...m, enabled: true}))}))
  const back = await api('admin/control', 'PATCH', {revision: hidden.revision, ai: {providers: on}})
  const saved = await api('profile', 'PATCH', {...profile, provider: 'cindy', model: 'google/gemini-3.6-flash'})
  assert.equal(saved.user.provider, 'cindy')
  assert.equal(saved.user.model, 'google/gemini-3.6-flash')
  assert.deepEqual(saved.settings.providers, {cindy: ['openai/gpt-5.6-luna', 'google/gemini-3.6-flash', 'deepseek/deepseek-v4-flash']})
  await rejected(api('profile', 'PATCH', {...profile, provider: 'cindy', model: 'deepseek/deepseek-v4-flash', admin: true}), 422)
})

test('aligned bounds accept backend-valid edges: null defaults, query URLs and spaced model ids', async t => {
  const demo = await freshTab(t)
  const {demoApi: api} = demo
  await signIn(demo)
  const initial = await api('admin/control')
  // Null defaults are valid (disabled-by-default catalog); restore afterwards.
  const none = await api('admin/control', 'PATCH', {revision: initial.revision, ai: {default_provider: null, default_model: null}})
  assert.equal(none.ai.default_provider, null)
  assert.equal(none.ai.default_model, null)
  assert.deepEqual((await api('session')).settings.providers,
    {cindy: ['openai/gpt-5.6-luna', 'google/gemini-3.6-flash', 'deepseek/deepseek-v4-flash']})
  const restored = await api('admin/control', 'PATCH', {revision: none.revision,
    ai: {default_provider: 'cindy', default_model: 'openai/gpt-5.6-luna'}})
  assert.equal(restored.ai.default_provider, 'cindy')
  // Loopback http, query strings and model ids with spaces follow the backend validator.
  const rows = rowsForPatch(restored.ai)
  rows.push(provider({id: 'local-2', kind: 'cindy', base_url: 'http://localhost:3456/v1',
    models: [{id: 'my model 1', label: 'Spaced', vision: false, context_window: 1000, max_output: 100, temperature: null, enabled: true}]}))
  rows.push(provider({id: 'query-url', kind: 'openai', base_url: 'https://api.example.invalid/v1?mode=demo#top'}))
  const saved = await api('admin/control', 'PATCH', {revision: restored.revision, ai: {providers: rows}})
  assert.equal(saved.ai.providers.length, 3)
  assert.equal(saved.ai.providers.find(p => p.id === 'local-2').models[0].id, 'my model 1')
  assert.equal(saved.ai.providers.find(p => p.id === 'query-url').base_url, 'https://api.example.invalid/v1?mode=demo#top')
  demo.resetDemo()
})

test('legacy admin/settings still works alongside ai and keeps session settings consistent', async t => {
  const demo = await freshTab(t)
  const {demoApi: api} = demo
  await signIn(demo)
  const saved = await api('admin/settings', 'PATCH', {intake: false, max_mb: 8, providers: {Local: ['Draft board']}})
  assert.equal(saved.allow_ai, false)
  assert.equal(saved.verified_model, null)
  assert.deepEqual(saved.ai, DEFAULT_AI)
  assert.deepEqual(saved.providers, {cindy: ['openai/gpt-5.6-luna', 'google/gemini-3.6-flash', 'deepseek/deepseek-v4-flash']})
  assert.deepEqual((await api('session')).settings, saved)
  await rejected(api('admin/settings', 'PATCH', {intake: true, max_mb: 8, providers: {Local: ['https://example.invalid']}}), 422)
  assert.equal(demo.resetDemo().settings.intake, true)
})
