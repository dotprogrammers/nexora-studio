import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  AlertCircle, Bot, Check, Copy, FileText, Film, Globe, Image as ImageIcon, Mic,
  Paperclip, Plus, RefreshCw, Send, Sparkles, Square, User, X,
} from 'lucide-react'
import './prompt-console.css'
import {
  ACCEPT_ATTRIBUTE, DEFAULT_MAX_BYTES, buildPromptPayload, estimateImageTokens,
  estimateTokens, formatBytes, groupBySession, isImageAttachment, normalizeHttpUrl,
  validateAttachment,
} from './promptConsole.mjs'

const DEFAULT_MODELS = [
  { id: 'studio-text', label: 'Studio Text', vision: false, tier: 'standard' },
  { id: 'studio-vision', label: 'Studio Vision', vision: true, tier: 'premium' },
]

const uid = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

function messageText(message) {
  if (!message || typeof message !== 'object') return ''
  if (typeof message.text === 'string') return message.text
  if (typeof message.content === 'string') return message.content
  if (message.content && typeof message.content.text === 'string') return message.content.text
  return ''
}

function normalizeAttachments(list) {
  if (!Array.isArray(list)) return []
  return list.map(item => {
    if (typeof item === 'string') return { name: item }
    if (!item || typeof item !== 'object') return null
    return {
      name: item.name || 'attachment',
      ...(item.size !== undefined ? { size: Number(item.size) || 0 } : {}),
      ...(item.type ? { type: item.type } : {}),
      ...((item.url || item.src) ? { url: item.url || item.src } : {}),
      ...(item.id ? { id: item.id } : {}),
    }
  }).filter(Boolean)
}

function normalizeMessage(message, fallbackSessionId) {
  if (!message || typeof message !== 'object') return null
  const role = ['user', 'assistant', 'system'].includes(message.role) ? message.role : 'assistant'
  return {
    id: message.id ?? uid('msg'),
    sessionId: message.sessionId ?? fallbackSessionId ?? 'default',
    role,
    text: messageText(message),
    attachments: normalizeAttachments(message.attachments),
    timestamp: message.timestamp ?? message.createdAt ?? new Date().toISOString(),
    ...(message.usage ? { usage: message.usage } : {}),
    ...(message.costUsd !== undefined ? { costUsd: message.costUsd } : {}),
    ...(message.currency ? { currency: message.currency } : {}),
  }
}

// Accepts every shape the Lead might plausibly pass: a flat message array, an
// array of sessions, a { sessionId: messages } map, or a Map. Returns a
// { sessionId: [normalized messages] } store.
function initialStore(history, historyBySession) {
  const store = {}
  const put = (sessionId, list) => {
    const sid = String(sessionId ?? 'default')
    store[sid] = [...(store[sid] || []), ...(Array.isArray(list) ? list : [])
      .map(m => normalizeMessage(m, sid)).filter(Boolean)]
  }
  const absorbSessions = value => {
    if (!value) return
    if (value instanceof Map) { value.forEach((list, sid) => put(sid, list)); return }
    if (Array.isArray(value)) {
      value.forEach(entry => {
        if (entry && typeof entry === 'object' && Array.isArray(entry.messages)) {
          put(entry.sessionId ?? entry.id, entry.messages)
        } else if (entry && typeof entry === 'object') {
          put(entry.sessionId, [entry])
        }
      })
      return
    }
    if (typeof value === 'object') Object.entries(value).forEach(([sid, list]) => put(sid, list))
  }
  absorbSessions(historyBySession)
  absorbSessions(history)
  return store
}

function normalizeReply(result) {
  if (typeof result === 'string') return { text: result }
  if (!result || typeof result !== 'object') return { text: '' }
  const nested = result.message && typeof result.message === 'object' ? result.message : null
  const text = [result.text, result.content, nested?.text, nested?.content, result.output, result.transcript]
    .find(v => typeof v === 'string') || ''
  const usage = result.usage || result.meta?.usage || result.meter || nested?.usage || null
  const costUsd = result.costUsd ?? usage?.costUsd ?? usage?.cost_usd
    ?? (typeof result.cost === 'number' ? result.cost : usage?.cost)
  return { text, usage: usage || undefined, costUsd, currency: result.currency || usage?.currency || undefined }
}

function mediaKind(src, type) {
  const value = `${type || ''} ${src || ''}`.toLowerCase()
  if (/video\/|\.(mp4|webm|mov|m4v)/.test(value)) return 'video'
  if (/audio\/|\.(mp3|wav|ogg|m4a)/.test(value)) return 'audio'
  if (/image\/|\.(png|jpe?g|webp|gif|avif)/.test(value)) return 'image'
  return 'file'
}

function formatTime(raw) {
  const parsed = typeof raw === 'number' ? raw : Date.parse(raw || '')
  if (!Number.isFinite(parsed)) return typeof raw === 'string' ? raw : ''
  try {
    return new Date(parsed).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return String(raw)
  }
}

function numberOrNull(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/**
 * Prompt window for the dashboard. Every prop is optional:
 *   api            { sendPrompt?, regenerate?, uploadAttachment?, transcribe? }
 *                  — each called only when it is actually a function.
 *   projectId      string, echoed into every payload/event.
 *   sessionId      initial (and externally controlled) session id.
 *   models         [{ id, label, vision, tier, contextWindow? }]
 *   history        flat messages or sessions to seed from.
 *   historyBySession { [sessionId]: messages } (or a Map).
 *   media          [{ src|url, title?, kind? }] for the media panel.
 *   onEvent(event) receives session-changed, message-sent, regenerated,
 *                  copied, attachment-added, voice-state, model-changed and
 *                  meter-update events so the office simulation can react.
 *   maxAttachmentBytes  client-side attachment cap (default 10 MB).
 *   contextWindow  fallback context-window size for the meter (default 128k).
 */
export default function PromptConsole({
  api, projectId, sessionId: sessionIdProp, models: modelsProp, history,
  historyBySession, media: mediaProp, onEvent,
  maxAttachmentBytes = DEFAULT_MAX_BYTES, contextWindow: contextWindowProp,
} = {}) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const models = useMemo(
    () => (Array.isArray(modelsProp) && modelsProp.length ? modelsProp : DEFAULT_MODELS),
    [modelsProp],
  )
  const [modelId, setModelId] = useState(() => models[0]?.id ?? 'default')
  const model = models.find(m => m.id === modelId) || models[0] || DEFAULT_MODELS[0]
  const vision = Boolean(model.vision)

  const [store, setStore] = useState(() => initialStore(history, historyBySession))
  const [activeSessionId, setActiveSessionId] = useState(() => {
    if (sessionIdProp) return String(sessionIdProp)
    const seeded = Object.keys(initialStore(history, historyBySession))
    return seeded[0] || uid('session')
  })
  const [prompt, setPrompt] = useState('')
  const [pending, setPending] = useState([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const [copiedKey, setCopiedKey] = useState(null)
  const [meter, setMeter] = useState({})
  const [browserOpen, setBrowserOpen] = useState(false)
  const [urlInput, setUrlInput] = useState('')
  const [loadedUrl, setLoadedUrl] = useState(null)
  const [blocked, setBlocked] = useState(null)
  const [mediaOpen, setMediaOpen] = useState(false)

  const apiRef = useRef(api)
  apiRef.current = api
  const activeRef = useRef(activeSessionId)
  activeRef.current = activeSessionId
  const sendingRef = useRef(false)
  const pendingRef = useRef(pending)
  pendingRef.current = pending
  const promptRef = useRef(prompt)
  promptRef.current = prompt
  const copiedTimer = useRef(null)
  const textareaRef = useRef(null)
  const fileRef = useRef(null)

  const emit = useCallback(event => {
    try {
      onEvent?.({ ...event, at: new Date().toISOString() })
    } catch {
      // A broken listener must never break the prompt window.
    }
  }, [onEvent])

  const messages = store[activeSessionId] || []
  const sessionGroups = useMemo(() => {
    const flat = Object.values(store).flat()
    return groupBySession(flat)
  }, [store])
  const pickerSessions = useMemo(() => {
    if (sessionGroups.some(g => g.sessionId === activeSessionId)) return sessionGroups
    return [{ sessionId: activeSessionId, title: 'New session', count: 0, lastActivity: null }, ...sessionGroups]
  }, [sessionGroups, activeSessionId])

  const lastAssistant = [...messages].reverse().find(m => m.role === 'assistant')
  const lastUser = [...messages].reverse().find(m => m.role === 'user')

  const appendMessage = useCallback((sid, message) => {
    setStore(prev => ({ ...prev, [sid]: [...(prev[sid] || []), message] }))
  }, [])

  // External sessionId prop is a controlled override; ignore the initial value
  // (already used as the initial state) to avoid a spurious event on mount.
  const prevSessionProp = useRef(sessionIdProp)
  useEffect(() => {
    const next = sessionIdProp ? String(sessionIdProp) : null
    const prev = prevSessionProp.current ? String(prevSessionProp.current) : null
    prevSessionProp.current = sessionIdProp
    if (next && next !== prev && next !== activeRef.current) {
      const previous = activeRef.current
      setActiveSessionId(next)
      emit({ type: 'session-changed', sessionId: next, previousSessionId: previous, projectId })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionIdProp])

  const fetchSession = useCallback(async sid => {
    const client = apiRef.current
    const fetcher = ['getHistory', 'listMessages', 'fetchMessages', 'getSessionMessages']
      .map(key => client?.[key]).find(fn => typeof fn === 'function')
    if (!fetcher) return
    try {
      const result = await fetcher(sid, projectId)
      const list = Array.isArray(result) ? result : result?.messages
      if (Array.isArray(list) && list.length) {
        const normalized = list.map(m => normalizeMessage(m, sid)).filter(Boolean)
        if (normalized.length) {
          setStore(prev => ({ ...prev, [sid]: [...(prev[sid] || []), ...normalized] }))
        }
      }
    } catch {
      setError('Some earlier messages in this session could not be loaded.')
    }
  }, [projectId])

  const switchSession = useCallback(sid => {
    const next = String(sid)
    if (!next || next === activeRef.current) return
    const previous = activeRef.current
    setActiveSessionId(next)
    setError(null)
    emit({ type: 'session-changed', sessionId: next, previousSessionId: previous, projectId })
    void fetchSession(next)
  }, [emit, fetchSession, projectId])

  const newSession = useCallback(() => {
    const sid = uid('session')
    setStore(prev => ({ ...prev, [sid]: [] }))
    const previous = activeRef.current
    setActiveSessionId(sid)
    setError(null)
    emit({ type: 'session-changed', sessionId: sid, previousSessionId: previous, projectId })
  }, [emit, projectId])

  // ---- meters ------------------------------------------------------------
  const pendingMeta = pending.map(({ name, size, type, url }) =>
    ({ name, size, type, ...(url ? { url } : {}) }))
  const imageTokens = estimateImageTokens([...pendingMeta, ...(lastUser?.attachments || [])])
  const promptTokensEst = estimateTokens(prompt) + estimateImageTokens(pendingMeta)
  const outputChars = messages.reduce((sum, m) => sum + (m.role === 'assistant' ? m.text.length : 0), 0)
  const contextWindow = numberOrNull(model.contextWindow) || numberOrNull(contextWindowProp) || 128000
  const usedTokens = (numberOrNull(meter.inputTokens) ?? promptTokensEst)
    + (numberOrNull(meter.outputTokens) ?? 0)
  const contextPct = contextWindow > 0 ? Math.min(100, (usedTokens / contextWindow) * 100) : 0

  const emitMeter = useCallback((nextMeter, sid) => {
    emit({
      type: 'meter-update', sessionId: sid, projectId, model: model.id,
      meter: nextMeter, vision,
      promptChars: promptRef.current.length, outputChars,
    })
  }, [emit, model.id, projectId, outputChars, vision])

  // ---- copy ---------------------------------------------------------------
  const copyText = useCallback(async (text, key) => {
    if (!text) return false
    let ok = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        ok = true
      }
    } catch { ok = false }
    if (!ok) {
      // Selection fallback for browsers/contexts without the async clipboard API.
      try {
        const area = document.createElement('textarea')
        area.value = text
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        ok = document.execCommand?.('copy') ?? false
        area.remove()
      } catch { ok = false }
    }
    if (ok) {
      setCopiedKey(key)
      clearTimeout(copiedTimer.current)
      copiedTimer.current = setTimeout(() => setCopiedKey(null), 2500)
      emit({ type: 'copied', sessionId: activeRef.current, projectId, messageId: key, chars: text.length })
    } else {
      setError('Copy failed — select the output text and copy it manually.')
    }
    return ok
  }, [emit, projectId])

  // ---- sending ------------------------------------------------------------
  const runTurn = useCallback(async ({ text, attachments, source }) => {
    if (sendingRef.current) return
    const sid = activeRef.current
    const cleanText = (text || '').trim()
    if (!cleanText && !attachments?.length) {
      setError('Type a prompt or attach a file first.')
      return
    }
    const payload = buildPromptPayload({
      sessionId: sid, projectId, text: cleanText, attachments, model,
    })
    if (source === 'regenerate') {
      setStore(prev => {
        const list = [...(prev[sid] || [])]
        if (list[list.length - 1]?.role === 'assistant') list.pop()
        return { ...prev, [sid]: list }
      })
      emit({ type: 'regenerated', sessionId: sid, projectId, payload })
    } else {
      const userMessage = {
        id: uid('msg'), sessionId: sid, role: 'user', text: cleanText,
        attachments: normalizeAttachments(attachments), timestamp: new Date().toISOString(),
      }
      appendMessage(sid, userMessage)
      emit({ type: 'message-sent', sessionId: sid, projectId, payload, message: userMessage })
    }

    sendingRef.current = true
    setSending(true)
    setError(null)
    let result = null
    let failed = null
    try {
      const client = apiRef.current
      const fn = source === 'regenerate' && typeof client?.regenerate === 'function'
        ? client.regenerate
        : typeof client?.sendPrompt === 'function' ? client.sendPrompt : null
      if (fn) result = await fn(payload)
    } catch (err) {
      failed = err
    }
    sendingRef.current = false
    setSending(false)

    if (failed) {
      const reason = failed?.message ? String(failed.message) : 'the request failed'
      setError(`Request failed: ${reason}`)
      appendMessage(sid, {
        id: uid('msg'), sessionId: sid, role: 'assistant',
        text: `Request failed: ${reason}`, attachments: [], timestamp: new Date().toISOString(),
      })
      return
    }

    const reply = result == null
      ? { text: `(Local demo — no API connected.) You said: "${cleanText.slice(0, 240)}"` }
      : normalizeReply(result)
    const assistantMessage = {
      id: uid('msg'), sessionId: sid, role: 'assistant',
      text: reply.text || '(No reply text was returned.)',
      attachments: [], timestamp: new Date().toISOString(),
      ...(reply.usage ? { usage: reply.usage } : {}),
      ...(reply.costUsd !== undefined && reply.costUsd !== null ? { costUsd: reply.costUsd } : {}),
      ...(reply.currency ? { currency: reply.currency } : {}),
    }
    appendMessage(sid, assistantMessage)

    const usage = reply.usage || {}
    const nextMeter = {
      inputTokens: numberOrNull(usage.inputTokens ?? usage.promptTokens ?? usage.prompt_tokens ?? usage.input_tokens)
        ?? payload.estimatedTokens,
      outputTokens: numberOrNull(usage.outputTokens ?? usage.completionTokens ?? usage.completion_tokens ?? usage.output_tokens)
        ?? estimateTokens(assistantMessage.text),
      costUsd: numberOrNull(reply.costUsd) ?? meter.costUsd ?? null,
      currency: reply.currency || meter.currency || 'USD',
    }
    setMeter(nextMeter)
    emitMeter(nextMeter, sid)
  }, [appendMessage, emit, emitMeter, meter, model, projectId])

  const uploadPending = useCallback(async items => {
    const client = apiRef.current
    if (typeof client?.uploadAttachment !== 'function') return items
    const uploaded = []
    for (const item of items) {
      let meta = { name: item.name, size: item.size, type: item.type, ...(item.url ? { url: item.url } : {}) }
      if (item.file) {
        try {
          const result = await client.uploadAttachment(item.file, {
            sessionId: activeRef.current, projectId,
          })
          if (result && typeof result === 'object') {
            meta = {
              ...meta,
              ...(result.url ? { url: result.url } : {}),
              ...(result.id ? { id: result.id } : {}),
              ...(result.name ? { name: result.name } : {}),
            }
          }
        } catch {
          setError(`Upload failed for ${item.name} — sending it without an upload link.`)
        }
      }
      uploaded.push(meta)
    }
    return uploaded
  }, [projectId])

  const handleSend = useCallback(async event => {
    event?.preventDefault()
    const items = pendingRef.current
    const attachments = await uploadPending(items)
    // Image thumbnails transfer ownership to the sent message; do not revoke.
    setPending([])
    setPrompt('')
    await runTurn({ text: promptRef.current, attachments, source: 'send' })
  }, [runTurn, uploadPending])

  const handleRegenerate = useCallback(async () => {
    const source = [...(store[activeRef.current] || [])].reverse().find(m => m.role === 'user')
    if (!source) {
      setError('There is no earlier prompt to regenerate yet.')
      return
    }
    await runTurn({ text: source.text, attachments: source.attachments, source: 'regenerate' })
  }, [runTurn, store])

  // ---- attachments --------------------------------------------------------
  const handleFiles = useCallback(event => {
    const files = [...(event.target.files || [])]
    event.target.value = ''
    if (!files.length) return
    const accepted = []
    for (const file of files) {
      const verdict = validateAttachment(file, { maxBytes: maxAttachmentBytes })
      if (!verdict.ok) {
        setError(verdict.reason)
        continue
      }
      accepted.push({
        uid: uid('att'), name: file.name, size: file.size, type: file.type, file,
        url: isImageAttachment(file) ? URL.createObjectURL(file) : null,
      })
    }
    if (accepted.length) {
      setPending(prev => [...prev, ...accepted])
      setError(null)
      accepted.forEach(item => emit({
        type: 'attachment-added', sessionId: activeRef.current, projectId,
        attachment: { name: item.name, size: item.size, type: item.type },
      }))
    }
  }, [emit, maxAttachmentBytes, projectId])

  const removePending = useCallback(item => {
    setPending(prev => prev.filter(p => p.uid !== item.uid))
    if (item.url?.startsWith('blob:')) URL.revokeObjectURL(item.url)
  }, [])

  // ---- voice --------------------------------------------------------------
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [voiceError, setVoiceError] = useState(null)
  const recognitionRef = useRef(null)
  const recorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const cancelVoiceRef = useRef(false)
  const [voiceSupported] = useState(() =>
    typeof window !== 'undefined'
    && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window))

  const appendTranscript = useCallback(finalText => {
    const clean = finalText.trim()
    if (!clean) return
    setPrompt(prev => (prev ? `${prev.replace(/\s+$/, '')} ${clean} ` : `${clean} `))
  }, [])

  const stopVoice = useCallback((cancelled = false) => {
    cancelVoiceRef.current = cancelled
    try { recognitionRef.current?.stop() } catch { /* already stopped */ }
    try { recognitionRef.current?.abort?.() } catch { /* noop */ }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try { recorderRef.current.stop() } catch { /* already stopped */ }
    }
    recognitionRef.current = null
    setListening(false)
    setInterim('')
    emit({
      type: 'voice-state', state: cancelled ? 'cancelled' : 'stopped',
      sessionId: activeRef.current, projectId,
    })
  }, [emit, projectId])

  const startVoice = useCallback(async () => {
    setVoiceError(null)
    const client = apiRef.current
    const SpeechRecognitionCtor = typeof window !== 'undefined'
      ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null
    if (SpeechRecognitionCtor) {
      try {
        const recognition = new SpeechRecognitionCtor()
        recognition.continuous = true
        recognition.interimResults = true
        recognition.lang = navigator.language || 'en-US'
        recognition.onresult = event => {
          let finalText = ''
          let interimText = ''
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const entry = event.results[i]
            const transcript = entry?.[0]?.transcript || ''
            if (entry.isFinal) finalText += transcript
            else interimText += transcript
          }
          if (finalText) appendTranscript(finalText)
          setInterim(interimText)
        }
        recognition.onerror = event => {
          if (event.error === 'aborted') return
          const message = event.error === 'not-allowed' || event.error === 'service-not-allowed'
            ? 'Microphone access was denied. Allow microphone access or type your prompt.'
            : `Voice input stopped (${event.error || 'error'}).`
          setVoiceError(message)
          setListening(false)
          emit({ type: 'voice-state', state: 'error', sessionId: activeRef.current, projectId })
        }
        recognition.onend = () => setListening(false)
        recognition.start()
        recognitionRef.current = recognition
        cancelVoiceRef.current = false
        setListening(true)
        emit({ type: 'voice-state', state: 'listening', sessionId: activeRef.current, projectId })
        return
      } catch {
        setVoiceError('Voice input could not be started in this browser.')
        return
      }
    }
    // Fallback: record audio and hand the blob to api.transcribe when supplied.
    if (typeof client?.transcribe === 'function'
      && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        streamRef.current = stream
        chunksRef.current = []
        const recorder = new MediaRecorder(stream)
        recorder.ondataavailable = event => { if (event.data?.size) chunksRef.current.push(event.data) }
        recorder.onstop = async () => {
          streamRef.current?.getTracks().forEach(track => track.stop())
          streamRef.current = null
          recorderRef.current = null
          if (cancelVoiceRef.current) return
          try {
            const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
            const result = await client.transcribe(blob, {
              sessionId: activeRef.current, projectId,
            })
            const reply = normalizeReply(result)
            if (reply.text) appendTranscript(reply.text)
            else setVoiceError('Transcription returned no text.')
          } catch {
            setVoiceError('Transcription failed. You can type your prompt instead.')
          }
        }
        recorder.start()
        recorderRef.current = recorder
        cancelVoiceRef.current = false
        setListening(true)
        emit({ type: 'voice-state', state: 'listening', sessionId: activeRef.current, projectId })
        return
      } catch {
        setVoiceError('Microphone access was denied or unavailable for recording.')
        return
      }
    }
    setVoiceError('Voice input is not supported in this browser. Type your prompt instead.')
    emit({ type: 'voice-state', state: 'unsupported', sessionId: activeRef.current, projectId })
  }, [appendTranscript, emit, projectId])

  useEffect(() => () => {
    clearTimeout(copiedTimer.current)
    try { recognitionRef.current?.abort?.() } catch { /* noop */ }
    try { recorderRef.current?.stop() } catch { /* noop */ }
    streamRef.current?.getTracks().forEach(track => track.stop())
    pendingRef.current.forEach(item => {
      if (item.url?.startsWith('blob:')) URL.revokeObjectURL(item.url)
    })
  }, [])

  // ---- model --------------------------------------------------------------
  const handleModel = useCallback(event => {
    const nextId = event.target.value
    setModelId(nextId)
    const next = models.find(m => m.id === nextId) || null
    emit({
      type: 'model-changed', model: next, modelId: nextId,
      sessionId: activeRef.current, projectId, vision: Boolean(next?.vision),
    })
  }, [emit, models, projectId])

  // ---- browser panel ------------------------------------------------------
  const openUrl = useCallback(event => {
    event?.preventDefault()
    const verdict = normalizeHttpUrl(urlInput)
    if (!verdict.ok) {
      setBlocked({ reason: verdict.reason, raw: urlInput.trim() })
      setLoadedUrl(null)
      return
    }
    setBlocked(null)
    setLoadedUrl(verdict.url)
    setBrowserOpen(true)
  }, [urlInput])
  const blockedSafeUrl = blocked ? normalizeHttpUrl(blocked.raw) : null

  // ---- media panel --------------------------------------------------------
  const mediaItems = useMemo(() => {
    const items = []
    const seen = new Set()
    const push = item => {
      if (!item?.src || seen.has(item.src)) return
      seen.add(item.src)
      items.push(item)
    }
    ;(Array.isArray(mediaProp) ? mediaProp : []).forEach(entry => {
      if (typeof entry === 'string') {
        push({ src: entry, title: entry, kind: mediaKind(entry) })
      } else if (entry && typeof entry === 'object') {
        const src = entry.src || entry.url
        if (src) {
          push({
            src, title: entry.title || entry.name || src,
            kind: entry.kind || mediaKind(src, entry.type),
          })
        }
      }
    })
    messages.forEach(message => {
      ;(message.attachments || []).forEach(att => {
        if (att.url) {
          push({ src: att.url, title: att.name, kind: mediaKind(att.url, att.type) })
        }
      })
    })
    return items
  }, [mediaProp, messages])

  const canSend = Boolean(prompt.trim()) || pending.length > 0
  const sessionField = `pc-session-${reactId}`
  const modelField = `pc-model-${reactId}`
  const promptField = `pc-prompt-${reactId}`
  const urlField = `pc-url-${reactId}`

  return (
    <section className="prompt-console" aria-label="Prompt console">
      <header className="pc-head">
        <h2><Sparkles aria-hidden="true" /> Prompt</h2>
        <span className="pc-head-note">{messages.length} message{messages.length === 1 ? '' : 's'} this session</span>
      </header>

      <div className="pc-row">
        <div className="pc-field">
          <label htmlFor={sessionField}>Session</label>
          <select id={sessionField} aria-label="Chat session" value={activeSessionId}
            onChange={event => switchSession(event.target.value)}>
            {pickerSessions.map(g => (
              <option key={g.sessionId} value={g.sessionId}>
                {g.title} ({g.count}{g.lastActivity ? ` · ${formatTime(g.lastActivity)}` : ''})
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="pc-btn" onClick={newSession} aria-label="Start a new session">
          <Plus aria-hidden="true" /> New session
        </button>
      </div>

      <div className="pc-row">
        <div className="pc-field">
          <label htmlFor={modelField}>Model</label>
          <select id={modelField} aria-label="Model" value={model.id} onChange={handleModel}>
            {models.map(m => (
              <option key={m.id} value={m.id}>
                {m.label || m.id}{m.tier ? ` — ${m.tier}` : ''}{m.vision ? ' · vision' : ''}
              </option>
            ))}
          </select>
        </div>
        <p className="pc-chars" aria-label="Character counts">
          Draft {prompt.length} chars · ~{promptTokensEst} tokens
          <br />Assistant output {outputChars} chars
        </p>
      </div>

      <div className={`pc-meters${vision ? '' : ' pc-meters-off'}`} aria-disabled={vision ? undefined : true}>
        {vision ? (
          <>
            <p className="pc-meter-line">
              Image tokens (est.): <strong>{imageTokens}</strong>
            </p>
            <div className="pc-meter">
              <span>Context window</span>
              <div className="pc-bar" role="progressbar" aria-label="Context window used"
                aria-valuemin={0} aria-valuemax={contextWindow} aria-valuenow={Math.min(usedTokens, contextWindow)}>
                <span className="pc-bar-fill" style={{ width: `${contextPct}%` }} />
              </div>
              <span>{usedTokens.toLocaleString()} / {contextWindow.toLocaleString()} ({Math.round(contextPct)}%)</span>
            </div>
            <p className="pc-meter-line">
              Usage: {meter.inputTokens ?? '—'} in · {meter.outputTokens ?? '—'} out
              {' · '}Cost: {numberOrNull(meter.costUsd) !== null
                ? `${meter.currency || 'USD'} ${Number(meter.costUsd).toFixed(4)}` : '—'}
            </p>
          </>
        ) : (
          <p className="pc-meter-hint">
            <ImageIcon aria-hidden="true" /> Vision meters are vision-only — image tokens, the context-window
            bar and cost appear with a vision-capable model.
          </p>
        )}
      </div>

      <div className="pc-messages" role="log" aria-label="Conversation">
        {!messages.length && (
          <p className="pc-empty">No messages yet. Write a prompt below — the office simulation runs alongside it.</p>
        )}
        {messages.map(message => (
          <article key={message.id} className={`pc-msg pc-msg-${message.role}`}>
            <header>
              {message.role === 'user'
                ? <User aria-hidden="true" /> : <Bot aria-hidden="true" />}
              <strong>{message.role === 'user' ? 'You' : message.role === 'system' ? 'System' : 'Assistant'}</strong>
              {message.timestamp && <time dateTime={Number.isFinite(Date.parse(message.timestamp)) ? new Date(message.timestamp).toISOString() : undefined}>{formatTime(message.timestamp)}</time>}
            </header>
            {message.text && <p className="pc-msg-text">{message.text}</p>}
            {!!message.attachments?.length && (
              <ul className="pc-msg-atts" aria-label="Attachments">
                {message.attachments.map((att, i) => (
                  <li key={`${message.id}-${att.name}-${i}`}>
                    {isImageAttachment(att) && att.url
                      ? <img src={att.url} alt={att.name} />
                      : <FileText aria-hidden="true" />}
                    <span>{att.name}{att.size !== undefined ? ` · ${formatBytes(att.size)}` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="pc-msg-actions">
              <button type="button" className="pc-btn pc-btn-small"
                onClick={() => void copyText(message.text, message.id)}
                aria-label={`Copy ${message.role} message`}>
                {copiedKey === message.id
                  ? <><Check aria-hidden="true" /> Copied</> : <><Copy aria-hidden="true" /> Copy</>}
              </button>
              {message.role === 'assistant' && message.id === lastAssistant?.id && (
                <button type="button" className="pc-btn pc-btn-small" disabled={sending || !lastUser}
                  onClick={() => void handleRegenerate()} aria-label="Regenerate last reply">
                  <RefreshCw aria-hidden="true" /> Regenerate
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      <p className="pc-status" role="status" aria-live="polite">
        {copiedKey === 'output' ? 'Copied' : ''}
        {listening ? ' Listening… speak now.' : ''}
      </p>
      {error && (
        <p className="pc-error" role="alert"><AlertCircle aria-hidden="true" /> {error}</p>
      )}
      {voiceError && (
        <p className="pc-error" role="alert"><Mic aria-hidden="true" /> {voiceError}</p>
      )}

      <form className="pc-composer" onSubmit={handleSend}>
        <label htmlFor={promptField}>Prompt</label>
        <textarea id={promptField} ref={textareaRef} rows={3} value={prompt}
          placeholder="Ask for a booking, a summary, a plan…"
          onChange={event => setPrompt(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              if (canSend && !sending) void handleSend()
            }
          }} />
        {interim && <p className="pc-interim" aria-live="polite">…{interim}</p>}

        {!!pending.length && (
          <ul className="pc-chips" aria-label="Files waiting to send">
            {pending.map(item => (
              <li key={item.uid} className="pc-chip">
                {item.url && isImageAttachment(item)
                  ? <img src={item.url} alt="" />
                  : <FileText aria-hidden="true" />}
                <span>{item.name} · {formatBytes(item.size)}</span>
                <button type="button" onClick={() => removePending(item)}
                  aria-label={`Remove ${item.name}`}>
                  <X aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="pc-toolbar">
          <label className="pc-btn pc-attach">
            <Paperclip aria-hidden="true" /> Attach
            <input ref={fileRef} type="file" multiple accept={ACCEPT_ATTRIBUTE}
              aria-label="Attach files" onChange={handleFiles} />
          </label>
          {!listening ? (
            <button type="button" className="pc-btn" onClick={() => void startVoice()}
              aria-label="Start voice input" aria-pressed={false}>
              <Mic aria-hidden="true" /> Voice
            </button>
          ) : (
            <>
              <button type="button" className="pc-btn" onClick={() => stopVoice(false)}
                aria-label="Stop voice input" aria-pressed={true}>
                <Square aria-hidden="true" /> Stop
              </button>
              <button type="button" className="pc-btn" onClick={() => stopVoice(true)}
                aria-label="Cancel voice input">
                <X aria-hidden="true" /> Cancel
              </button>
            </>
          )}
          {!voiceSupported && typeof api?.transcribe !== 'function' && (
            <span className="pc-voice-note">Voice input is not supported in this browser.</span>
          )}
          <span className="pc-spacer" />
          <button type="button" className="pc-btn" disabled={!lastAssistant || sending}
            onClick={() => void (lastAssistant && copyText(lastAssistant.text, 'output'))}
            aria-label="Copy last assistant output">
            {copiedKey === 'output' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copiedKey === 'output' ? 'Copied' : 'Copy output'}
          </button>
          <button type="button" className="pc-btn" disabled={!lastUser || sending}
            onClick={() => void handleRegenerate()} aria-label="Regenerate last reply">
            <RefreshCw aria-hidden="true" /> Regenerate
          </button>
          <button type="submit" className="pc-btn pc-btn-primary" disabled={!canSend || sending}
            aria-label="Send prompt" aria-busy={sending || undefined}>
            <Send aria-hidden="true" /> {sending ? 'Sending…' : 'Send'}
          </button>
        </div>
      </form>

      <div className="pc-panels">
        <button type="button" className="pc-btn" aria-expanded={browserOpen}
          aria-controls={`pc-browser-${reactId}`} onClick={() => setBrowserOpen(v => !v)}>
          <Globe aria-hidden="true" /> Browser panel
        </button>
        <button type="button" className="pc-btn" aria-expanded={mediaOpen}
          aria-controls={`pc-media-${reactId}`} onClick={() => setMediaOpen(v => !v)}>
          <Film aria-hidden="true" /> Media panel ({mediaItems.length})
        </button>
      </div>

      {browserOpen && (
        <section className="pc-browser" id={`pc-browser-${reactId}`} aria-label="Internal browser">
          <form onSubmit={openUrl} className="pc-address">
            <label htmlFor={urlField}>Web address</label>
            <input id={urlField} type="url" inputMode="url" autoComplete="off" spellCheck={false}
              placeholder="https://example.com" value={urlInput}
              onChange={event => setUrlInput(event.target.value)} />
            <button type="submit" className="pc-btn">Open</button>
          </form>
          {blocked && (
            <p className="pc-blocked" role="alert">
              <AlertCircle aria-hidden="true" /> {blocked.reason}{' '}
              {blockedSafeUrl?.ok && (
                <a href={blockedSafeUrl.url} target="_blank" rel="noopener noreferrer">Open in new tab</a>
              )}
            </p>
          )}
          {loadedUrl ? (
            <>
              <iframe title="Internal browser page" src={loadedUrl}
                sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                referrerPolicy="no-referrer" loading="lazy" />
              <p className="pc-browser-hint">
                Some sites refuse to appear inside another page. If this stays blank,{' '}
                <a href={loadedUrl} target="_blank" rel="noopener noreferrer">open it in a new tab</a>.
              </p>
            </>
          ) : (
            !blocked && <p className="pc-browser-hint">Enter an http(s) address above to view it here.</p>
          )}
        </section>
      )}

      {mediaOpen && (
        <section className="pc-media" id={`pc-media-${reactId}`} aria-label="Media panel">
          {!mediaItems.length && <p className="pc-empty">No media yet. Videos, audio and images from the media list or attachments appear here.</p>}
          {mediaItems.map(item => (
            <figure key={item.src} className="pc-media-item">
              {item.kind === 'video' && <video controls preload="metadata" src={item.src} aria-label={item.title} />}
              {item.kind === 'audio' && <audio controls preload="metadata" src={item.src} aria-label={item.title} />}
              {item.kind === 'image' && <img src={item.src} alt={item.title} />}
              {item.kind === 'file' && (
                <a href={item.src} target="_blank" rel="noopener noreferrer"><FileText aria-hidden="true" /> {item.title}</a>
              )}
              <figcaption>{item.title}</figcaption>
            </figure>
          ))}
        </section>
      )}
    </section>
  )
}
