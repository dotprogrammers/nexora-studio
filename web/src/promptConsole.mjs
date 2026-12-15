// Pure helpers for PromptConsole. No DOM, no React, no I/O — safe to unit test
// with `node --test` and safe to import from any frontend or worker.

export const DEFAULT_MAX_BYTES = 10 * 1024 * 1024 // 10 MB

export const ACCEPTED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.pdf', '.md', '.txt', '.json']

export const ACCEPTED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/markdown',
  'text/plain',
  'application/json',
]

export const ACCEPT_ATTRIBUTE = ACCEPTED_EXTENSIONS.join(',')

// Rough rule used by most chat UIs: ~4 characters per token.
export function estimateTokens(text) {
  if (typeof text !== 'string' || !text) return 0
  return Math.max(1, Math.ceil(text.length / 4))
}

// Deliberately simple low-detail estimate: flat per image, so the meter is
// stable and explainable before a real provider bills anything.
export function estimateImageTokens(attachments) {
  if (!Array.isArray(attachments)) return 0
  return attachments.filter(isImageAttachment).length * 85
}

export function isImageAttachment(file) {
  if (!file || typeof file !== 'object') return false
  if (typeof file.type === 'string' && file.type.startsWith('image/')) return true
  const name = typeof file.name === 'string' ? file.name.toLowerCase() : ''
  return /\.(png|jpe?g|webp|gif)$/.test(name)
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

function acceptMatchers(accept) {
  const list = Array.isArray(accept) ? accept : String(accept || '').split(',')
  return list.map(entry => String(entry).trim().toLowerCase()).filter(Boolean)
}

function matchesAccept(file, accept) {
  const matchers = acceptMatchers(accept)
  if (!matchers.length) return true
  const name = typeof file.name === 'string' ? file.name.toLowerCase() : ''
  const type = typeof file.type === 'string' ? file.type.toLowerCase() : ''
  return matchers.some(entry => {
    if (entry.startsWith('.')) return name.endsWith(entry)
    if (entry.endsWith('/*')) return type.startsWith(entry.slice(0, -1))
    return type === entry
  })
}

/**
 * Validate one picked file against size + type rules.
 * `file` only needs { name, size, type } (a real File works too).
 * Returns { ok: true, reason: null } or { ok: false, reason: string }.
 */
export function validateAttachment(file, options = {}) {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
  const accept = options.accept ?? ACCEPTED_EXTENSIONS
  if (!file || typeof file !== 'object') {
    return { ok: false, reason: 'No file was selected.' }
  }
  const size = Number(file.size) || 0
  if (size > maxBytes) {
    return {
      ok: false,
      reason: `${file.name || 'File'} is ${formatBytes(size)} — over the ${formatBytes(maxBytes)} limit.`,
    }
  }
  if (!matchesAccept(file, accept)) {
    const shown = file.name || file.type || 'unknown type'
    return { ok: false, reason: `Unsupported file type: ${shown}. Allowed: ${ACCEPTED_EXTENSIONS.join(', ')}.` }
  }
  return { ok: true, reason: null }
}

function messageText(message) {
  if (typeof message.text === 'string') return message.text
  if (typeof message.content === 'string') return message.content
  if (typeof message.content === 'object' && message.content !== null && typeof message.content.text === 'string') {
    return message.content.text
  }
  return ''
}

function messageTime(message) {
  const raw = message.timestamp ?? message.createdAt ?? message.time ?? message.ts
  const parsed = typeof raw === 'number' ? raw : Date.parse(raw || '')
  return Number.isFinite(parsed) ? parsed : 0
}

/**
 * Group a flat message list by session.
 * Sessions come back most-recent-first; messages inside a session are
 * chronological (oldest first). Input is never mutated. Messages without a
 * sessionId land in the "default" session.
 */
export function groupBySession(messages) {
  if (!Array.isArray(messages)) return []
  const groups = new Map()
  messages.forEach((message, index) => {
    if (!message || typeof message !== 'object') return
    const sessionId = String(message.sessionId ?? message.session_id ?? 'default')
    if (!groups.has(sessionId)) groups.set(sessionId, [])
    groups.get(sessionId).push({ message, index })
  })
  const sessions = [...groups.entries()].map(([sessionId, entries]) => {
    entries.sort((a, b) => messageTime(a.message) - messageTime(b.message) || a.index - b.index)
    const sorted = entries.map(entry => entry.message)
    const firstUser = sorted.find(m => m.role === 'user')
    const explicitTitle = sorted.find(m => m.title || m.sessionTitle)?.title
      || sorted.find(m => m.sessionTitle)?.sessionTitle
    const firstText = messageText(firstUser || sorted[0] || {}).trim()
    const title = explicitTitle || (firstText ? firstText.slice(0, 48) : null) || `Session ${sessionId}`
    return {
      sessionId,
      title,
      messages: sorted,
      count: sorted.length,
      startedAt: sorted.length ? (sorted[0].timestamp ?? sorted[0].createdAt ?? null) : null,
      lastActivity: sorted.length ? (sorted[sorted.length - 1].timestamp ?? sorted[sorted.length - 1].createdAt ?? null) : null,
      lastTime: sorted.length ? messageTime(sorted[sorted.length - 1]) : 0,
    }
  })
  sessions.sort((a, b) => b.lastTime - a.lastTime)
  return sessions
}

function sanitizeAttachment(attachment) {
  if (typeof attachment === 'string') return { name: attachment }
  if (!attachment || typeof attachment !== 'object') return null
  return {
    name: attachment.name || 'attachment',
    ...(Number.isFinite(Number(attachment.size)) && attachment.size !== undefined ? { size: Number(attachment.size) } : {}),
    ...(attachment.type ? { type: attachment.type } : {}),
    ...(attachment.url ? { url: attachment.url } : {}),
    ...(attachment.id ? { id: attachment.id } : {}),
  }
}

/**
 * Build the wire payload for one prompt turn. Attachments are reduced to
 * plain metadata ({ name, size?, type?, url?, id? }) so the payload is
 * JSON-safe even when the UI still holds live File objects.
 */
export function buildPromptPayload({ sessionId, projectId, text, attachments, model } = {}) {
  const cleanText = typeof text === 'string' ? text.trim() : ''
  const cleanAttachments = (Array.isArray(attachments) ? attachments : [])
    .map(sanitizeAttachment)
    .filter(Boolean)
  const modelId = !model ? null : typeof model === 'string' ? model : (model.id ?? null)
  return {
    sessionId: sessionId ?? null,
    projectId: projectId ?? null,
    text: cleanText,
    attachments: cleanAttachments,
    model: modelId,
    estimatedTokens: estimateTokens(cleanText) + estimateImageTokens(cleanAttachments),
    createdAt: new Date().toISOString(),
  }
}

/** True only for absolute http(s) URLs. Bare hosts get https:// prepended. */
export function normalizeHttpUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: false, reason: 'Enter a web address to open.' }
  let candidate = raw.trim()
  if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) candidate = `https://${candidate}`
  let url
  try {
    url = new URL(candidate)
  } catch {
    return { ok: false, reason: `"${raw.trim()}" is not a valid web address.` }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, reason: `Blocked address (${url.protocol}): only http:// and https:// pages can be shown here.` }
  }
  return { ok: true, url: url.href }
}
