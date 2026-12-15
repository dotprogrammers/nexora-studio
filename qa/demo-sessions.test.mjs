import test from 'node:test'
import assert from 'node:assert/strict'

let instance = 100
const reload = () => import('../web/src/demoApi.mjs?demo-sessions-test=' + ++instance)
const rejected = (promise, status) => assert.rejects(promise, {status})
const signIn = (demo, role = 'user') => demo.demoApi('login', 'POST', demo.demoAccounts[role])
const summaryKeys = ['id', 'project_id', 'title', 'model', 'created_at', 'updated_at', 'message_count', 'last_preview']

// Fresh module per test, with storage scoped to this test only. Any network
// or cookie access fails the test, matching qa/demo-api.test.mjs.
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

async function seededProject(api) {
  const projects = await api('projects')
  assert.equal(projects.length, 16)
  const first = projects[0]
  const list = await api('projects/' + first.id + '/sessions')
  assert.ok(list.length >= 1 && list.length <= 2)
  return {first, list}
}

test('signed-out session calls are 401 and every demo project is seeded', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  for (const [path, method] of [
    ['projects/demo-project-1/sessions', 'GET'],
    ['projects/demo-project-1/sessions', 'POST'],
    ['projects/demo-project-1/sessions/demo-session-1', 'GET'],
    ['projects/demo-project-1/sessions/demo-session-1/messages', 'POST'],
    ['projects/demo-project-1/sessions/demo-session-1/regenerate', 'POST'],
    ['projects/demo-project-1/sessions/demo-session-1', 'PATCH'],
    ['projects/demo-project-1/sessions/demo-session-1', 'DELETE']
  ]) await rejected(api(path, method, {text: 'Hello'}), 401)

  await signIn(demo)
  const projects = await api('projects')
  assert.equal(projects.length, 16)
  let totalSessions = 0
  for (const project of projects) {
    const list = await api('projects/' + project.id + '/sessions')
    assert.ok(list.length >= 1 && list.length <= 2, project.id)
    totalSessions += list.length
    for (const row of list) {
      assert.deepEqual(Object.keys(row).sort(), [...summaryKeys].sort())
      assert.equal(row.project_id, project.id)
      assert.match(row.id, /^demo-session-\d+$/)
      assert.ok(row.message_count >= 2 && row.message_count <= 4)
      assert.ok(row.last_preview.length > 0 && row.last_preview.length <= 120)
      const detail = await api('projects/' + project.id + '/sessions/' + row.id)
      assert.deepEqual(Object.keys(detail).sort(), [...summaryKeys, 'messages'].sort())
      assert.equal(detail.messages.length, row.message_count)
      assert.equal(detail.messages.at(-1).text.slice(0, 120), row.last_preview)
      for (const message of detail.messages) {
        assert.deepEqual(Object.keys(message).sort(), ['attachments', 'model', 'role', 'text', 'ts', 'usage'])
        assert.ok(['user', 'assistant'].includes(message.role))
        assert.deepEqual(Object.keys(message.usage).sort(), ['image_tokens', 'tokens_in', 'tokens_out'])
        for (const attachment of message.attachments) {
          assert.deepEqual(Object.keys(attachment).sort(), ['kind', 'name', 'size'])
        }
      }
    }
  }
  assert.equal(totalSessions, 24)
})

test('create, list and get round-trip a new session with defaults', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  const {user} = await signIn(demo)
  const project = (await api('projects'))[0]
  const base = 'projects/' + project.id + '/sessions'
  const before = await api(base)

  const created = await api(base, 'POST', {})
  assert.deepEqual(Object.keys(created).sort(), [...summaryKeys].sort())
  assert.equal(created.title, 'Untitled session')
  assert.equal(created.model, project.model)
  assert.equal(created.message_count, 0)
  assert.equal(created.last_preview, '')
  assert.equal(created.project_id, project.id)

  const named = await api(base, 'POST', {title: 'Launch ideas', model: 'Demo planner'})
  assert.equal(named.title, 'Launch ideas')
  assert.equal(named.model, 'Demo planner')

  const list = await api(base)
  assert.equal(list.length, before.length + 2)
  assert.deepEqual(list.at(-2), created)
  assert.deepEqual(list.at(-1), named)

  const detail = await api(base + '/' + created.id)
  assert.deepEqual(detail.messages, [])
  assert.equal(user.provider, 'Local')

  await rejected(api(base, 'POST', {title: 'x'.repeat(121)}), 422)
  await rejected(api(base, 'POST', {model: ''}), 422)
  await rejected(api(base, 'POST', {title: 'Ok', extra: true}), 422)
  assert.equal((await api(base)).length, before.length + 2)
})

test('sending a prompt appends a user message and a deterministic canned reply', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo)
  const project = (await api('projects'))[0]
  const base = 'projects/' + project.id + '/sessions'
  const created = await api(base, 'POST', {title: 'Replies', model: 'Demo planner'})

  const result = await api(base + '/' + created.id + '/messages', 'POST', {
    text: 'Summarise the harbour board and list the first three steps.',
    attachments: [{name: 'sketch.png', kind: 'image', size: 2048}, {name: 'notes.txt', kind: 'document', size: 512}],
    model: 'Vision planner'
  })
  assert.deepEqual(Object.keys(result).sort(), ['assistant', 'usage', 'user'])
  assert.equal(result.user.role, 'user')
  assert.equal(result.user.model, 'Vision planner')
  assert.deepEqual(result.user.attachments, [
    {name: 'sketch.png', kind: 'image', size: 2048}, {name: 'notes.txt', kind: 'document', size: 512}])
  assert.equal(result.user.usage.tokens_out, 0)
  assert.equal(result.user.usage.image_tokens, 256)
  assert.equal(result.assistant.role, 'assistant')
  assert.equal(result.assistant.model, 'Vision planner')
  assert.ok(result.assistant.text.includes('Summarise the harbour board'))
  assert.ok(result.assistant.text.includes('Vision planner'))
  assert.ok(result.assistant.text.includes('sketch.png'))
  assert.ok(result.assistant.text.includes('256 image tokens'))
  assert.deepEqual(result.usage, result.assistant.usage)
  assert.ok(result.usage.tokens_in > 0 && result.usage.tokens_out > 0)

  const detail = await api(base + '/' + created.id)
  assert.equal(detail.message_count, 2)
  assert.equal(detail.model, 'Vision planner')
  assert.equal(detail.last_preview, result.assistant.text.slice(0, 120))
  assert.deepEqual(detail.messages, [result.user, result.assistant])

  // No attachments means no image meter, and the reply is repeatable.
  const again = await api(base + '/' + created.id + '/messages', 'POST',
    {text: 'Summarise the harbour board and list the first three steps.', model: 'Vision planner'})
  assert.equal(again.user.usage.image_tokens, 0)
  assert.ok(!again.assistant.text.includes('sketch.png'))
  assert.ok(!again.assistant.text.includes('image tokens'))
  assert.equal((await api(base + '/' + created.id)).message_count, 4)
})

test('regenerate rotates the last assistant reply through three variants', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo)
  const project = (await api('projects'))[0]
  const base = 'projects/' + project.id + '/sessions'
  const created = await api(base, 'POST', {model: 'Demo planner'})
  await rejected(api(base + '/' + created.id + '/regenerate', 'POST', {}), 409)

  const sent = await api(base + '/' + created.id + '/messages', 'POST', {text: 'Draft a welcome note for the trail notebook.'})
  const texts = [sent.assistant.text]
  for (let i = 0; i < 3; i++) {
    const rotated = await api(base + '/' + created.id + '/regenerate', 'POST', {})
    assert.deepEqual(Object.keys(rotated).sort(), ['assistant', 'usage'])
    assert.equal(rotated.assistant.role, 'assistant')
    assert.deepEqual(rotated.usage, rotated.assistant.usage)
    texts.push(rotated.assistant.text)
  }
  assert.equal(new Set(texts.slice(0, 3)).size, 3)
  assert.equal(texts[3], texts[0])

  const switched = await api(base + '/' + created.id + '/regenerate', 'POST', {model: 'Demo reviewer'})
  assert.equal(switched.assistant.model, 'Demo reviewer')
  assert.ok(switched.assistant.text.includes('Demo reviewer'))
  const detail = await api(base + '/' + created.id)
  assert.equal(detail.messages.at(-1).text, switched.assistant.text)
  assert.equal(detail.message_count, 2)
})

test('patch renames a session, delete removes it, and stale ids are 404', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo)
  const {first, list} = await seededProject(api)
  const base = 'projects/' + first.id + '/sessions'
  const target = list[0]

  const patched = await api(base + '/' + target.id, 'PATCH', {title: 'Renamed plan', model: 'Demo reviewer'})
  assert.equal(patched.title, 'Renamed plan')
  assert.equal(patched.model, 'Demo reviewer')
  assert.equal(typeof patched.updated_at, 'string')
  assert.notEqual(patched.updated_at, target.updated_at)
  assert.deepEqual(Object.keys(patched).sort(), [...summaryKeys].sort())

  await rejected(api(base + '/' + target.id, 'PATCH', {}), 422)
  await rejected(api(base + '/' + target.id, 'PATCH', {title: ''}), 422)
  await rejected(api(base + '/' + target.id, 'PATCH', {project_id: 'demo-project-4'}), 422)

  assert.deepEqual(await api(base + '/' + target.id, 'DELETE'),
    {id: target.id, project_id: first.id, deleted: true})
  await rejected(api(base + '/' + target.id), 404)
  await rejected(api(base + '/' + target.id, 'DELETE'), 404)
  assert.ok(!(await api(base)).some(row => row.id === target.id))
})

test('another user, another project and unknown ids never leak a session', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo)
  const {first, list} = await seededProject(api)
  const projects = await api('projects')
  const otherOwned = projects[1]
  const otherBase = 'projects/' + otherOwned.id + '/sessions'
  const sessionPath = id => base => base + '/' + id

  // Valid session id used under a sibling project owned by the same user.
  for (const make of [sessionPath(list[0].id)]) {
    await rejected(api(make(otherBase)), 404)
    await rejected(api(make(otherBase) + '/messages', 'POST', {text: 'Hello there.'}), 404)
    await rejected(api(make(otherBase) + '/regenerate', 'POST', {}), 404)
    await rejected(api(make(otherBase), 'PATCH', {title: 'Nope'}), 404)
    await rejected(api(make(otherBase), 'DELETE'), 404)
  }
  // Unknown project and unknown session ids.
  await rejected(api('projects/demo-project-999/sessions'), 404)
  await rejected(api('projects/' + first.id + '/sessions/demo-session-999'), 404)
  await rejected(api('projects/demo-project-999/sessions/demo-session-999/messages', 'POST', {text: 'Hello there.'}), 404)
  // demo-project-2 belongs to the administrator account, not this user.
  await rejected(api('projects/demo-project-2/sessions'), 404)
  await rejected(api('projects/demo-project-2/sessions/demo-session-2'), 404)

  // The same ids as the administrator must not expose the user's sessions.
  await signIn(demo, 'admin')
  await rejected(api('projects/' + first.id + '/sessions'), 404)
  await rejected(api(sessionPath(list[0].id)('projects/' + first.id + '/sessions')), 404)
  const own = await api('projects/demo-project-2/sessions')
  assert.deepEqual(own, [])
  const created = await api('projects/demo-project-2/sessions', 'POST', {title: 'Admin plan'})
  assert.equal(created.project_id, 'demo-project-2')
  await signIn(demo)
  await rejected(api('projects/demo-project-2/sessions/' + created.id), 404)
  assert.equal((await api(sessionPath(list[0].id)('projects/' + first.id + '/sessions'))).id, list[0].id)
})

test('empty, malformed and credential-looking prompts are rejected without echo', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo)
  const {first, list} = await seededProject(api)
  const messages = 'projects/' + first.id + '/sessions/' + list[0].id + '/messages'
  const before = await api('projects/' + first.id + '/sessions/' + list[0].id)

  for (const text of ['', '   ', 42, undefined]) {
    await rejected(api(messages, 'POST', {text}), 422)
  }
  for (const attachments of [
    'sketch.png',
    [{name: 'sketch.png', kind: 'image'}],
    [{name: 'sketch.png', kind: 'image', size: '2048'}],
    [{name: 'sketch.png', kind: 'image', size: -1}],
    [{name: 'sketch.png', kind: 'image', size: 1.5}],
    [{name: 'sketch.png', kind: 'IMAGE', size: 2048}],
    [{name: 'sketch.png', kind: 'image', size: 2048, url: 'sketch'}],
    [{name: '', kind: 'image', size: 2048}],
    Array.from({length: 6}, (_, i) => ({name: 'f' + i + '.png', kind: 'image', size: 10}))
  ]) await rejected(api(messages, 'POST', {text: 'A perfectly fine prompt.', attachments}), 422)
  await rejected(api(messages, 'POST', {text: 'A perfectly fine prompt.', extra: true}), 422)

  const secrets = [
    'Rotate this credential: password=hunter2example',
    'The secret is hunter2example, please use it',
    'Use this key sk-abcdefghijklmnopqr now',
    'Card 4111 1111 1111 1111 for the demo checkout',
    'Bearer abcdefghijklmnopqrstuvwxyz',
    'StudioUserDemo!'
  ]
  for (const text of secrets) {
    const error = await api(messages, 'POST', {text}).then(() => null, e => e)
    assert.equal(error.status, 422)
    assert.ok(!error.message.includes(text))
    assert.ok(!error.message.includes('hunter2example'))
  }
  await rejected(api(messages, 'POST', {text: 'Mail the plan to lead@example.invalid please'}), 422)

  assert.deepEqual(await api('projects/' + first.id + '/sessions/' + list[0].id), before)
})

test('resetDemo restores the seeded sessions and clears edits', async t => {
  const demo = await tab(t)
  const {demoApi: api} = demo
  await signIn(demo)
  const {first, list} = await seededProject(api)
  const base = 'projects/' + first.id + '/sessions'
  const created = await api(base, 'POST', {title: 'Temporary'})
  await api(base + '/' + created.id + '/messages', 'POST', {text: 'A temporary prompt.'})
  await api(base + '/' + list[0].id, 'PATCH', {title: 'Changed'})
  await api(base + '/' + list[0].id, 'DELETE')
  assert.equal((await api(base)).length, list.length)

  demo.resetDemo()
  const restored = await api(base)
  // Seed timestamps are based on the moment of the reset, so compare the
  // durable fields rather than created_at / updated_at.
  const durable = rows => rows.map(({created_at, updated_at, ...rest}) => rest)
  assert.deepEqual(durable(restored), durable(list))
  const fresh = await api(base, 'POST', {title: 'After reset'})
  assert.equal(fresh.id, 'demo-session-' + (24 + 1))
  assert.deepEqual((await api(base + '/' + list[0].id)).messages.length, list[0].message_count)
})
