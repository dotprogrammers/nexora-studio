import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  estimateTokens,
  estimateImageTokens,
  validateAttachment,
  buildPromptPayload,
  groupBySession,
  normalizeHttpUrl,
  DEFAULT_MAX_BYTES,
} from './promptConsole.mjs'

test('estimateTokens: empty and non-string input count as zero', () => {
  assert.equal(estimateTokens(''), 0)
  assert.equal(estimateTokens(null), 0)
  assert.equal(estimateTokens(undefined), 0)
  assert.equal(estimateTokens(42), 0)
})

test('estimateTokens: roughly four characters per token, minimum one', () => {
  assert.equal(estimateTokens('a'), 1)
  assert.equal(estimateTokens('abcd'), 1)
  assert.equal(estimateTokens('abcde'), 2)
  assert.equal(estimateTokens('a'.repeat(40)), 10)
  assert.equal(estimateTokens('hello world, this is a prompt'), 8) // 29 chars -> ceil(29/4)
})

test('estimateImageTokens: 85 tokens per image, docs are free', () => {
  assert.equal(estimateImageTokens([]), 0)
  assert.equal(estimateImageTokens(null), 0)
  assert.equal(estimateImageTokens([{ name: 'a.png', type: 'image/png' }]), 85)
  assert.equal(estimateImageTokens([{ name: 'a.txt', type: 'text/plain' }, { name: 'b.jpg' }]), 85)
})

test('validateAttachment: accepts a small allowed file', () => {
  assert.deepEqual(validateAttachment({ name: 'notes.md', size: 1200, type: 'text/markdown' }), { ok: true, reason: null })
  assert.equal(validateAttachment({ name: 'photo.WEBP', size: 5 }).ok, true)
  assert.equal(validateAttachment({ name: 'data.json', size: DEFAULT_MAX_BYTES }).ok, true) // exactly at cap
})

test('validateAttachment: rejects oversize files with a reason naming the cap', () => {
  const result = validateAttachment({ name: 'big.png', size: DEFAULT_MAX_BYTES + 1, type: 'image/png' })
  assert.equal(result.ok, false)
  assert.match(result.reason, /big\.png/)
  assert.match(result.reason, /over the 10\.0 MB limit/)
})

test('validateAttachment: rejects bad types and missing files', () => {
  const exe = validateAttachment({ name: 'run.exe', size: 10, type: 'application/octet-stream' })
  assert.equal(exe.ok, false)
  assert.match(exe.reason, /Unsupported file type/)
  assert.equal(validateAttachment(null).ok, false)
  assert.equal(validateAttachment(undefined).reason, 'No file was selected.')
})

test('validateAttachment: honours custom maxBytes and accept lists', () => {
  assert.equal(validateAttachment({ name: 'a.txt', size: 11 }, { maxBytes: 10 }).ok, false)
  assert.equal(validateAttachment({ name: 'a.gif', size: 10, type: 'image/gif' }, { accept: ['image/*'] }).ok, true)
  assert.equal(validateAttachment({ name: 'a.gif', size: 10, type: 'image/gif' }).ok, false) // gif not in default list
})

test('buildPromptPayload: shape, trimming and token estimate', () => {
  const payload = buildPromptPayload({
    sessionId: 's1',
    projectId: 'p1',
    text: '  Book a workshop  ',
    attachments: [{ name: 'brief.pdf', size: 2048, type: 'application/pdf' }],
    model: { id: 'vision-1', label: 'Vision One', vision: true },
  })
  assert.equal(payload.sessionId, 's1')
  assert.equal(payload.projectId, 'p1')
  assert.equal(payload.text, 'Book a workshop')
  assert.deepEqual(payload.attachments, [{ name: 'brief.pdf', size: 2048, type: 'application/pdf' }])
  assert.equal(payload.model, 'vision-1')
  assert.equal(payload.estimatedTokens, estimateTokens('Book a workshop'))
  assert.equal(typeof payload.createdAt, 'string')
  assert.ok(!Number.isNaN(Date.parse(payload.createdAt)))
})

test('buildPromptPayload: safe defaults and JSON-safe attachment metadata', () => {
  const payload = buildPromptPayload({ text: 'hi', attachments: ['file.txt', null, { name: 'x.png', url: 'blob:1', file: {} }] })
  assert.equal(payload.sessionId, null)
  assert.equal(payload.projectId, null)
  assert.equal(payload.model, null)
  assert.deepEqual(payload.attachments, [{ name: 'file.txt' }, { name: 'x.png', url: 'blob:1' }])
  assert.doesNotThrow(() => JSON.stringify(payload))
  assert.equal(buildPromptPayload().text, '')
})

test('groupBySession: groups, orders sessions newest-first, messages oldest-first', () => {
  const messages = [
    { sessionId: 'old', role: 'user', text: 'first old', timestamp: '2026-01-01T09:00:00Z' },
    { sessionId: 'new', role: 'user', text: 'hello new session', timestamp: '2026-01-03T09:00:00Z' },
    { sessionId: 'old', role: 'assistant', text: 'reply old', timestamp: '2026-01-01T10:00:00Z' },
    { sessionId: 'new', role: 'assistant', text: 'reply new', timestamp: '2026-01-03T10:00:00Z' },
    { sessionId: 'old', role: 'user', text: 'second old', timestamp: '2026-01-02T09:00:00Z' },
  ]
  const groups = groupBySession(messages)
  assert.equal(groups.length, 2)
  assert.equal(groups[0].sessionId, 'new')
  assert.equal(groups[1].sessionId, 'old')
  assert.deepEqual(groups[1].messages.map(m => m.text), ['first old', 'reply old', 'second old'])
  assert.equal(groups[1].count, 3)
  assert.equal(groups[0].title, 'hello new session')
  assert.equal(groups[0].lastActivity, '2026-01-03T10:00:00Z')
})

test('groupBySession: missing sessionId falls into default, input not mutated', () => {
  const messages = [
    { role: 'assistant', text: 'b', timestamp: '2026-01-02T00:00:00Z' },
    { role: 'user', text: 'a', timestamp: '2026-01-01T00:00:00Z' },
  ]
  const snapshot = [...messages]
  const groups = groupBySession(messages)
  assert.equal(groups[0].sessionId, 'default')
  assert.deepEqual(groups[0].messages.map(m => m.text), ['a', 'b'])
  assert.deepEqual(messages, snapshot)
  assert.deepEqual(groupBySession(null), [])
  assert.deepEqual(groupBySession('nope'), [])
})

test('normalizeHttpUrl: allows http(s), prefixes bare hosts, blocks other schemes', () => {
  assert.deepEqual(normalizeHttpUrl('https://example.com/page'), { ok: true, url: 'https://example.com/page' })
  assert.equal(normalizeHttpUrl('example.com').url, 'https://example.com/')
  assert.equal(normalizeHttpUrl('javascript:alert(1)').ok, false)
  assert.match(normalizeHttpUrl('javascript:alert(1)').reason, /Blocked/)
  assert.equal(normalizeHttpUrl('file:///etc/passwd').ok, false)
  assert.equal(normalizeHttpUrl('').ok, false)
})
