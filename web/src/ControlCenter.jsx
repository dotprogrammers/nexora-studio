import React, { useEffect, useId, useRef, useState } from 'react'
import {
  Activity, AppWindow, Bot, BrainCircuit, Braces, Check, ChevronLeft, ChevronRight, CircleAlert, Download, FileClock,
  Folder, GitBranch, KeyRound, LayoutDashboard, Mail, Mic, Palette, Plug, Plus, Rocket,
  RefreshCw, Save, Search, Settings2, Sheet, Smartphone, Store, Trash2
} from 'lucide-react'
import { matching, paginate } from './directory.mjs'
import './control-center.css'

const defaults = {
  brand: 'Studio', hero: 'Virtual office', intro: 'Follow projects and the people working on them.',
  accent: '#7C3AED', backgroundMotion: true, showArchitecture: true, showAgents: true,
  showTour: true, showRuns: true, defaultOffice: 'full'
}
const sections = [
  ['site', 'Frontend', LayoutDashboard], ['cindy', 'Cindy review', Bot],
  ['ai', 'AI providers', BrainCircuit],
  ['integrations', 'Connectors', Plug], ['access', 'Access & limits', Rocket],
  ['audit', 'Audit log', FileClock]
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
const copyDefaults = {
  hero_subtitle: 'Follow projects and the people working on them.',
  demo_notice: 'Only sample data is used. Keep real data out.',
  empty_projects: 'No projects yet', footer_note: 'Delivery report'
}
const copyKeys = Object.keys(copyDefaults)
const limitsDefaults = { spend_cap_usd_per_project: null, spend_cap_usd_per_month: null, max_concurrent_jobs: 10 }
const deploymentDefaults = { targets: [], require_approval_for_production: true, rollback_enabled: true }
const roleDefaults = [
  { id: 'admin', label: 'Administrator', enabled: true },
  { id: 'member', label: 'Member', enabled: true },
  { id: 'viewer', label: 'Viewer', enabled: true }
]
const environments = ['development', 'staging', 'production']
const aiKinds = [['cindy', 'Cindy agent'], ['openai', 'OpenAI-compatible'], ['anthropic', 'Anthropic'], ['google', 'Google']]
const aiIdPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/
const aiLoopback = ['127.0.0.1', 'localhost', '[::1]', '::1']
// Mirrors AdminControl::validAiBaseUrl: http(s) only, no credentials, up to
// 300 characters, and a loopback http URL for the local Cindy agent.
function aiUrlProblem(value, kind) {
  if (typeof value !== 'string' || value === '' || value.length > 300 ||
      /[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f\s]/.test(value) || invalidText(value.replace(/^https?:\/\//i, ''))) {
    return 'Use an http or https base URL up to 300 characters without accounts or credentials'
  }
  let url
  try { url = new URL(value) } catch { return 'Use an http or https base URL up to 300 characters without accounts or credentials' }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password || !url.hostname) {
    return 'Use an http or https base URL up to 300 characters without accounts or credentials'
  }
  if (kind === 'cindy' && (url.protocol !== 'http:' || !aiLoopback.includes(url.hostname))) {
    return 'Use a loopback http base URL for the local Cindy agent'
  }
  return ''
}
const aiDefaults = {
  default_provider: 'cindy', default_model: 'openai/gpt-5.6-luna',
  providers: [{
    id: 'cindy', label: 'Cindy', kind: 'cindy', base_url: 'http://127.0.0.1:3456', enabled: true, configured: true,
    models: [
      { id: 'openai/gpt-5.6-luna', label: 'GPT-5.6 Luna', vision: false, context_window: 128000, max_output: 16000, temperature: null, enabled: true },
      { id: 'google/gemini-3.6-flash', label: 'Gemini 3.6 Flash', vision: true, context_window: 1000000, max_output: 16000, temperature: null, enabled: true },
      { id: 'deepseek/deepseek-v4-flash', label: 'DeepSeek V4 Flash', vision: false, context_window: 128000, max_output: 16000, temperature: null, enabled: true }
    ]
  }]
}
const aiModelFields = ['id', 'label', 'vision', 'context_window', 'max_output', 'temperature', 'enabled']
const aiProviderFields = ['id', 'label', 'kind', 'base_url', 'enabled']
const count = value => Number.isSafeInteger(value) ? value : 0
const temperature = value => typeof value === 'number' && Number.isFinite(value) ? value : null

// Copy only documented provider/model fields out of a server response. Any
// credential material (which the API never returns) is deliberately dropped.
function readAi(raw) {
  const source = raw && Array.isArray(raw.providers) ? raw : aiDefaults
  const providers = source.providers.slice(0, 20).map(row => {
    if (!row || typeof row.id !== 'string' || !aiIdPattern.test(row.id)) return null
    const models = (Array.isArray(row.models) ? row.models : []).slice(0, 80).map(model => ({
      id: text(model?.id), label: text(model?.label) || text(model?.id),
      vision: model?.vision === true,
      context_window: count(model?.context_window), max_output: count(model?.max_output),
      temperature: temperature(model?.temperature), enabled: model?.enabled === true
    })).filter(model => model.id)
    return {
      id: row.id, label: text(row.label) || row.id,
      kind: aiKinds.some(([value]) => value === row.kind) ? row.kind : 'openai',
      base_url: text(row.base_url), enabled: row.enabled === true, configured: row.configured === true,
      api_key: '', clear_key: false, models
    }
  }).filter(Boolean)
  return {
    default_provider: typeof source.default_provider === 'string' ? source.default_provider : null,
    default_model: typeof source.default_model === 'string' ? source.default_model : null,
    providers
  }
}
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
  const copy = Object.fromEntries(copyKeys.map(key => [key,
    typeof data.copy?.[key] === 'string' && data.copy[key] ? data.copy[key] : copyDefaults[key]]))
  const rawLimits = data.limits || {}
  const cap = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
  const limits = {
    spend_cap_usd_per_project: cap(rawLimits.spend_cap_usd_per_project),
    spend_cap_usd_per_month: cap(rawLimits.spend_cap_usd_per_month),
    max_concurrent_jobs: Number.isSafeInteger(rawLimits.max_concurrent_jobs) &&
      rawLimits.max_concurrent_jobs >= 1 && rawLimits.max_concurrent_jobs <= 100
      ? rawLimits.max_concurrent_jobs : limitsDefaults.max_concurrent_jobs
  }
  const deployment = {
    targets: (Array.isArray(data.deployment?.targets) ? data.deployment.targets : []).slice(0, 16).map(row => ({
      id: text(row?.id), label: text(row?.label), enabled: row?.enabled === true,
      environment: environments.includes(row?.environment) ? row.environment : 'development'
    })).filter(row => row.id),
    require_approval_for_production: data.deployment?.require_approval_for_production !== false,
    rollback_enabled: data.deployment?.rollback_enabled !== false
  }
  const roles = (Array.isArray(data.grants?.roles) && data.grants.roles.length ? data.grants.roles : roleDefaults)
    .slice(0, 64).map(row => ({ id: text(row?.id), label: text(row?.label), enabled: row?.enabled === true }))
    .filter(row => row.id)
  const grantsConnectors = catalog.map(([id]) => {
    const row = (Array.isArray(data.grants?.connectors) ? data.grants.connectors : []).find(item => item?.id === id)
    return { id, enabled: row?.enabled === true, scope: text(row?.scope) }
  })
  return {
    revision: data.revision, site, integrations, copy, limits, deployment, ai: readAi(data.ai),
    grants: { roles: roles.length ? roles : roleDefaults, connectors: grantsConnectors },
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

const changedCopy = (a, b) => changed(a.copy, b.copy, copyKeys)

// AI providers are compared without the write-only key fields. A typed key
// or a pending clear is tracked separately and keeps the draft dirty.
const comparableModel = model => aiModelFields.map(key => model[key])
const comparableProvider = row => [...aiProviderFields.map(key => row[key]), row.models.map(comparableModel)]
const comparableProviders = ai => ai.providers.map(comparableProvider)
const comparableAi = ai => JSON.stringify([ai.default_provider, ai.default_model, comparableProviders(ai)])
function changedAi(base, draft) {
  return comparableAi(base.ai) !== comparableAi(draft.ai) ||
    draft.ai.providers.some(row => row.clear_key || (typeof row.api_key === 'string' && row.api_key !== ''))
}
const providerRowsEdited = (base, draft) =>
  JSON.stringify(comparableProviders(base.ai)) !== JSON.stringify(comparableProviders(draft.ai))
function aiPatch(base, draft, demo) {
  const ai = {}
  if (base.ai.default_provider !== draft.ai.default_provider) ai.default_provider = draft.ai.default_provider
  if (base.ai.default_model !== draft.ai.default_model) ai.default_model = draft.ai.default_model
  const keyed = draft.ai.providers.some(row => row.clear_key || (typeof row.api_key === 'string' && row.api_key !== ''))
  if (providerRowsEdited(base, draft) || (!demo && keyed)) {
    ai.providers = draft.ai.providers.map(row => ({
      id: row.id, label: row.label, kind: row.kind, base_url: row.base_url, enabled: row.enabled,
      models: row.models.map(model => ({
        id: model.id, label: model.label, vision: model.vision,
        context_window: Number(model.context_window), max_output: Number(model.max_output),
        temperature: model.temperature === null || model.temperature === '' ? null : Number(model.temperature),
        enabled: model.enabled
      })),
      ...(!demo && (row.clear_key ? { clear_key: true }
        : typeof row.api_key === 'string' && row.api_key !== '' ? { api_key: row.api_key } : {}))
    }))
  }
  return ai
}
function rebaseAi(base, draft, latest) {
  const copyRow = row => JSON.parse(JSON.stringify(row))
  const baseById = new Map(base.ai.providers.map(row => [row.id, row]))
  const draftById = new Map(draft.ai.providers.map(row => [row.id, row]))
  const used = new Set()
  const providers = []
  for (const current of latest.ai.providers) {
    const old = baseById.get(current.id)
    const edited = draftById.get(current.id)
    if (old && !edited) continue
    if (old && edited) {
      const untouched = JSON.stringify(comparableProvider(old)) === JSON.stringify(comparableProvider(edited))
      const row = untouched ? copyRow(current) : { ...copyRow(edited), configured: current.configured }
      if (untouched) {
        // Keep any pending write-only key action; refresh must never drop it.
        row.api_key = edited.api_key || ''
        row.clear_key = edited.clear_key === true
      }
      providers.push(row)
      used.add(current.id)
    } else if (edited) {
      providers.push(copyRow(edited))
      used.add(current.id)
    } else {
      providers.push({ ...copyRow(current), api_key: '', clear_key: false })
    }
  }
  for (const edited of draft.ai.providers) {
    if (!used.has(edited.id) && !latest.ai.providers.some(row => row.id === edited.id)) providers.push(copyRow(edited))
  }
  return {
    default_provider: base.ai.default_provider !== draft.ai.default_provider
      ? draft.ai.default_provider : latest.ai.default_provider,
    default_model: base.ai.default_model !== draft.ai.default_model
      ? draft.ai.default_model : latest.ai.default_model,
    providers
  }
}
const changedLimits = (a, b) => changed(a.limits, b.limits, Object.keys(limitsDefaults))
const changedDeployment = (a, b) => JSON.stringify(a.deployment) !== JSON.stringify(b.deployment)
const changedGrants = (a, b) => JSON.stringify(a.grants) !== JSON.stringify(b.grants)
function changedGrantsPatch(base, draft) {
  const patch = {}
  if (JSON.stringify(base.grants.roles) !== JSON.stringify(draft.grants.roles)) patch.roles = draft.grants.roles
  const rows = draft.grants.connectors.filter(row => {
    const original = base.grants.connectors.find(item => item.id === row.id)
    return !original || original.enabled !== row.enabled || original.scope !== row.scope
  })
  if (rows.length) patch.connectors = rows.map(row => ({ id: row.id, enabled: row.enabled, scope: row.scope }))
  return patch
}
function makePatch(base, draft, demo) {
  const payload = { revision: base.revision }
  if (changedSite(base, draft).length) payload.site = draft.site
  const copyChanged = changedCopy(base, draft)
  if (copyChanged.length) payload.copy = Object.fromEntries(copyChanged.map(key => [key, draft.copy[key]]))
  const grantsPatch = changedGrantsPatch(base, draft)
  if (Object.keys(grantsPatch).length) payload.grants = grantsPatch
  const limitsChanged = changedLimits(base, draft)
  if (limitsChanged.length) payload.limits = Object.fromEntries(limitsChanged.map(key => [key, draft.limits[key]]))
  if (changedDeployment(base, draft)) payload.deployment = draft.deployment
  if (draft.cindy.enabled !== base.cindy.enabled) payload.cindy = { enabled: draft.cindy.enabled }
  const rows = changedConnectors(base, draft)
  if (rows.length) {
    payload.integrations = rows.map(({ id, enabled, account, scope, secret, clearSecret }) => demo ? { id, enabled } : ({
      id, enabled, account, scope, ...(clearSecret ? { clearSecret: true } : secret ? { secret } : {})
    }))
  }
  if (changedAi(base, draft)) {
    const ai = aiPatch(base, draft, demo)
    if (Object.keys(ai).length) payload.ai = ai
  }
  return payload
}

// Apply only locally edited fields over the current server version. Never
// silently rebase a draft, particularly a pending credential replacement.
function rebase(base, draft, latest) {
  const site = { ...latest.site }
  for (const key of changedSite(base, draft)) site[key] = draft.site[key]
  const copy = { ...latest.copy }
  for (const key of changedCopy(base, draft)) copy[key] = draft.copy[key]
  const limits = { ...latest.limits }
  for (const key of changedLimits(base, draft)) limits[key] = draft.limits[key]
  const deployment = changedDeployment(base, draft) ? draft.deployment : latest.deployment
  let grants = latest.grants
  if (changedGrants(base, draft)) {
    const roles = JSON.stringify(base.grants.roles) !== JSON.stringify(draft.grants.roles)
      ? draft.grants.roles : latest.grants.roles
    const connectors = latest.grants.connectors.map(current => {
      const old = base.grants.connectors.find(row => row.id === current.id)
      const edited = draft.grants.connectors.find(row => row.id === current.id)
      if (!old || !edited) return current
      const next = { ...current }
      if (old.enabled !== edited.enabled) next.enabled = edited.enabled
      if (old.scope !== edited.scope) next.scope = edited.scope
      return next
    })
    grants = { roles, connectors }
  }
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
  const ai = changedAi(base, draft) ? rebaseAi(base, draft, latest) : latest.ai
  return { ...latest, site, copy, limits, deployment, grants, cindy, integrations, ai }
}

// Validate the AI provider draft before any PATCH. Messages refer to rows by
// position only, so rejected text is never echoed back into the alert.
function aiProblem(ai) {
  const list = ai.providers
  if (!Array.isArray(list) || list.length < 1 || list.length > 20) return 'Keep between 1 and 20 AI providers. Add a provider before saving.'
  const providerIds = new Set()
  for (let index = 0; index < list.length; index++) {
    const row = list[index]
    const where = 'provider ' + (index + 1)
    if (!aiIdPattern.test(row.id || '')) return 'Use a provider id up to 60 characters: letters, digits, dots, dashes or underscores (' + where + ').'
    if (providerIds.has(row.id)) return 'Use each provider id only once (' + where + ').'
    providerIds.add(row.id)
    if (!row.label?.trim() || row.label.length > 80 || invalidText(row.label)) return 'Use a provider label up to 80 characters without links or credentials (' + where + ').'
    if (!aiKinds.some(([value]) => value === row.kind)) return 'Choose a listed provider kind (' + where + ').'
    const urlProblem = aiUrlProblem(row.base_url, row.kind)
    if (urlProblem) return urlProblem + ' (' + where + ').'
    if (row.clear_key && (row.api_key || '').trim()) return 'Choose a new API key or clear the stored one, not both (' + where + ').'
    if (typeof row.api_key === 'string' && row.api_key !== '' && (!row.api_key.trim() || row.api_key.length > 12000)) {
      return 'A new API key must contain non-space characters and fit within 12,000 characters (' + where + ').'
    }
    if (!Array.isArray(row.models) || row.models.length > 80) return 'List up to 80 models per provider (' + where + ').'
    const modelIds = new Set()
    for (let m = 0; m < row.models.length; m++) {
      const model = row.models[m]
      const at = where + ', model ' + (m + 1)
      if (typeof model.id !== 'string' || !model.id.trim() || model.id.length > 120 || invalidText(model.id)) return 'Use a nonempty model id up to 120 characters without links or credentials (' + at + ').'
      if (modelIds.has(model.id)) return 'Use each model id only once per provider (' + at + ').'
      modelIds.add(model.id)
      if (!model.label?.trim() || model.label.length > 120 || invalidText(model.label)) return 'Use a model label up to 120 characters without links or credentials (' + at + ').'
      if (!Number.isInteger(model.context_window) || model.context_window < 0 || model.context_window > 2000000) return 'Set the context window from 0 to 2,000,000 (' + at + ').'
      if (!Number.isInteger(model.max_output) || model.max_output < 0 || model.max_output > 500000) return 'Set max output from 0 to 500,000 (' + at + ').'
      if (model.temperature !== null && (typeof model.temperature !== 'number' || !Number.isFinite(model.temperature) || model.temperature < 0 || model.temperature > 2)) return 'Set temperature from 0 to 2 or leave it empty (' + at + ').'
    }
  }
  const provider = list.find(row => row.id === ai.default_provider)
  if (ai.default_provider !== null && !provider) return 'Choose a default provider from the listed providers.'
  if (ai.default_model !== null) {
    if (!provider) return 'Choose a default provider before choosing a default model.'
    if (!provider.models.some(model => model.id === ai.default_model && model.enabled)) return 'Choose an enabled default model that belongs to the default provider.'
  }
  return ''
}

function Ai({ ai, update, demo }) {
  const providers = ai.providers
  const patchProvider = (index, patch) => update({ ...ai, providers: providers.map((row, i) => i === index ? { ...row, ...patch } : row) })
  const patchModel = (providerIndex, modelIndex, patch) => patchProvider(providerIndex, {
    models: providers[providerIndex].models.map((row, i) => i === modelIndex ? { ...row, ...patch } : row)
  })
  function addProvider() {
    let n = providers.length + 1
    let id = 'provider-' + n
    while (providers.some(row => row.id === id)) { n += 1; id = 'provider-' + n }
    update({ ...ai, providers: [...providers, { id, label: 'New provider', kind: 'openai', base_url: '', enabled: true,
      configured: false, api_key: '', clear_key: false, models: [] }] })
  }
  function removeProvider(index) {
    const removed = providers[index]
    const next = providers.filter((_, i) => i !== index)
    let { default_provider, default_model } = ai
    if (default_provider === removed.id) {
      const fallback = next.find(row => row.enabled) || next[0]
      default_provider = fallback ? fallback.id : null
      default_model = fallback ? ((fallback.models.find(model => model.enabled))?.id ?? null) : null
    }
    update({ ...ai, providers: next, default_provider, default_model })
  }
  function addModel(providerIndex) {
    const row = providers[providerIndex]
    let n = row.models.length + 1
    let id = 'model-' + n
    while (row.models.some(model => model.id === id)) { n += 1; id = 'model-' + n }
    const models = [...row.models, { id, label: 'New model', vision: false, context_window: 128000, max_output: 16000, temperature: null, enabled: true }]
    update({ ...ai, providers: providers.map((item, i) => i === providerIndex ? { ...item, models } : item),
      ...(ai.default_provider === row.id && ai.default_model === null ? { default_model: id } : {}) })
  }
  function removeModel(providerIndex, modelIndex) {
    const row = providers[providerIndex]
    const removed = row.models[modelIndex]
    const models = row.models.filter((_, i) => i !== modelIndex)
    const nextDefault = ai.default_provider === row.id && ai.default_model === removed.id
      ? ((models.find(model => model.enabled))?.id ?? null) : ai.default_model
    update({ ...ai, providers: providers.map((item, i) => i === providerIndex ? { ...item, models } : item), default_model: nextDefault })
  }
  function setModelEnabled(providerIndex, modelIndex, enabled) {
    const row = providers[providerIndex]
    const model = row.models[modelIndex]
    const models = row.models.map((item, i) => i === modelIndex ? { ...item, enabled } : item)
    let nextDefault = ai.default_model
    if (!enabled && ai.default_provider === row.id && ai.default_model === model.id) {
      nextDefault = (models.find(item => item.enabled))?.id ?? null
    }
    update({ ...ai, providers: providers.map((item, i) => i === providerIndex ? { ...item, models } : item), default_model: nextDefault })
  }
  function setDefaultProvider(id) {
    const row = providers.find(item => item.id === id)
    const models = row ? row.models : []
    const model = row && models.some(item => item.id === ai.default_model && item.enabled) ? ai.default_model
      : ((models.find(item => item.enabled))?.id ?? null)
    update({ ...ai, default_provider: id, default_model: model })
  }
  function clearKey(index) {
    const row = providers[index]
    if (row.clear_key) return patchProvider(index, { clear_key: false })
    if (window.confirm('Remove the stored API key for ' + (row.label || row.id) + ' when you save changes? Any replacement you typed will be discarded.')) {
      patchProvider(index, { api_key: '', clear_key: true })
    }
  }
  const currentProvider = providers.find(row => row.id === ai.default_provider)
  const providerChoices = providers.filter(row => row.enabled)
  if (currentProvider && !providerChoices.includes(currentProvider)) providerChoices.push(currentProvider)
  const modelChoices = currentProvider ? currentProvider.models.filter(model => model.enabled) : []
  const currentModel = currentProvider?.models.find(model => model.id === ai.default_model)
  if (currentModel && !modelChoices.includes(currentModel)) modelChoices.push(currentModel)
  return <div className="cc-stack cc-ai">
    <div><h3>AI providers &amp; models</h3>
      <p>{demo ? 'Try a change with synthetic providers. No model, key or external service is contacted; the demo shows the configured indicator only.' :
        'Save the provider catalogue that Profile and the prompt workspace offer. API keys are encrypted in Admin and never shown again; saving never contacts a provider.'}</p></div>
    <div className="cc-ai-defaults">
      <label className="cc-field"><span>Default provider</span>
        <select aria-label="Default provider" value={ai.default_provider ?? ''} onChange={e => setDefaultProvider(e.target.value)}>
          {!currentProvider && <option value="">Choose a provider</option>}
          {providerChoices.map(row => <option key={row.id} value={row.id}>{row.label || row.id}{row.enabled ? '' : ' (currently off)'}</option>)}
        </select></label>
      <label className="cc-field"><span>Default model</span>
        <select aria-label="Default model" value={ai.default_model ?? ''} onChange={e => update({ ...ai, default_model: e.target.value })} disabled={!currentProvider}>
          {!currentModel && <option value="">Choose a model</option>}
          {modelChoices.map(model => <option key={model.id} value={model.id}>{model.label || model.id}{model.enabled ? '' : ' (currently off)'}</option>)}
        </select></label>
    </div>
    <p className="cc-help">Only enabled providers and enabled models are offered in Profile and the prompt workspace. The defaults must belong together.</p>
    {providers.map((row, index) => <div className="cc-ai-provider" role="group" aria-label={'Provider ' + (row.label || row.id)} key={index}>
      <div className="cc-ai-head">
        <h4>{row.label || row.id}</h4>
        <span className="cc-ai-state">{row.enabled ? 'Enabled' : 'Off'} · {row.kind === 'cindy' ? 'Local agent' : row.configured ? 'Key on file' : 'No key stored'}</span>
      </div>
      <div className="cc-ai-fields">
        <Field label="Provider id" value={row.id} limit={60} spellCheck={false} autoCapitalize="none"
          onChange={id => patchProvider(index, { id })} aria-invalid={!aiIdPattern.test(row.id)} />
        <Field label="Provider label" value={row.label} limit={80} onChange={label => patchProvider(index, { label })} />
        <label className="cc-field"><span>Provider kind</span>
          <select aria-label="Provider kind" value={row.kind} onChange={e => patchProvider(index, { kind: e.target.value, api_key: '', clear_key: false })}>
            {aiKinds.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
        <Field label="Base URL" value={row.base_url} limit={300} spellCheck={false} autoCapitalize="none"
          placeholder="https://api.example/v1" onChange={base_url => patchProvider(index, { base_url })} aria-invalid={aiUrlProblem(row.base_url, row.kind) !== ''} />
      </div>
      <Switch label={'Enable ' + (row.label || row.id || 'provider')} hint={row.enabled ? 'Offered to members' : 'Hidden from pickers'}
        value={row.enabled} onChange={enabled => patchProvider(index, { enabled })} />
      {row.kind !== 'cindy' && (demo ? <p className="cc-help">{row.configured ? 'Synthetic key marked as configured.' : 'No synthetic key stored.'} Real key actions are hidden in the demo.</p> :
        <div className="cc-secret">
          <h4><KeyRound aria-hidden="true" /> {row.configured ? 'API key on file' : 'No stored API key'}</h4>
          {row.clear_key ? <p className="cc-warning" role="status">The stored API key will be removed when you save.</p> : <>
            <Field label={row.configured ? 'Rotate API key' : 'Set API key'} type="password" value={row.api_key || ''}
              onChange={api_key => patchProvider(index, { api_key, clear_key: false })} autoComplete="new-password" autoCapitalize="none"
              spellCheck={false} placeholder={row.configured ? 'Leave blank to keep the current key' : 'Enter a new API key'} />
            <p>Stored keys are never shown. A new value stays in this tab until you save or discard it.</p>
          </>}
          {row.configured && <button type="button" className={row.clear_key ? '' : 'cc-danger'} onClick={() => clearKey(index)}>
            {!row.clear_key && <Trash2 aria-hidden="true" />}{row.clear_key ? 'Undo clear' : 'Clear stored API key'}</button>}
        </div>)}
      <div className="cc-ai-models">
        <h4>Models <span className="cc-help">{row.models.length} / 80</span></h4>
        {row.models.length === 0 && <p>No models yet. Add a model so this provider can be chosen.</p>}
        {row.models.map((model, modelIndex) => <div className="cc-ai-model" role="group" aria-label={'Model ' + (model.label || model.id || (modelIndex + 1))} key={modelIndex}>
          <div className="cc-ai-model-fields">
            <Field label="Model id" value={model.id} limit={120} spellCheck={false} autoCapitalize="none"
              onChange={id => patchModel(index, modelIndex, { id })} aria-invalid={!model.id?.trim() || model.id.length > 120 || invalidText(model.id)} />
            <Field label="Model label" value={model.label} limit={120} onChange={label => patchModel(index, modelIndex, { label })} />
            <Field label="Context window" type="number" min="0" max="2000000" step="1" inputMode="numeric"
              value={String(model.context_window)} placeholder="128000"
              onChange={value => patchModel(index, modelIndex, { context_window: value === '' ? '' : Number(value) })} />
            <Field label="Max output" type="number" min="0" max="500000" step="1" inputMode="numeric"
              value={String(model.max_output)} placeholder="16000"
              onChange={value => patchModel(index, modelIndex, { max_output: value === '' ? '' : Number(value) })} />
            <Field label="Temperature" type="number" min="0" max="2" step="0.1" inputMode="decimal"
              value={model.temperature === null || model.temperature === '' ? '' : String(model.temperature)} placeholder="Default"
              onChange={value => patchModel(index, modelIndex, { temperature: value === '' ? null : Number(value) })} />
          </div>
          <div className="cc-ai-model-toggles">
            <label className="cc-check"><input type="checkbox" aria-label={'Vision for ' + (model.label || model.id || 'model ' + (modelIndex + 1))}
              checked={model.vision} onChange={e => patchModel(index, modelIndex, { vision: e.target.checked })} /> Vision</label>
            <label className="cc-check"><input type="checkbox" aria-label={'Enable ' + (model.label || model.id || 'model ' + (modelIndex + 1))}
              checked={model.enabled} onChange={e => setModelEnabled(index, modelIndex, e.target.checked)} /> Enabled</label>
          </div>
          <button type="button" aria-label={'Remove model ' + (model.label || model.id || (modelIndex + 1))}
            onClick={() => removeModel(index, modelIndex)}><Trash2 aria-hidden="true" /> Remove model</button>
        </div>)}
        <button type="button" disabled={row.models.length >= 80} onClick={() => addModel(index)}><Plus aria-hidden="true" /> Add model</button>
      </div>
      <div className="cc-ai-provider-tools">
        <button type="button" className="cc-danger" disabled={providers.length <= 1}
          aria-label={'Remove provider ' + (row.label || row.id)} onClick={() => removeProvider(index)}><Trash2 aria-hidden="true" /> Remove provider</button>
      </div>
    </div>)}
    <button type="button" disabled={providers.length >= 20} onClick={addProvider}><Plus aria-hidden="true" /> Add provider</button>
  </div>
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

function Frontend({ site, copy, updateCopy, update, demo }) {
  const accent = accentPattern.test(site.accent) ? site.accent : defaults.accent
  const set = key => value => update({ ...site, [key]: value })
  const setCopy = key => value => updateCopy({ ...copy, [key]: value })
  return <div className="cc-site">
    <div className="cc-stack">
      <div><h3>Site identity</h3><p>{demo ? 'Use fictional copy to preview the demo office.' : 'The brand appears across the site. The heading and introduction apply to the virtual office.'}</p></div>
      <Field label="Brand name" value={site.brand} onChange={set('brand')} limit={32} required />
      <Field label="Office heading" value={site.hero} onChange={set('hero')} limit={80} required />
      <Field label="Introduction" value={site.intro} onChange={set('intro')} limit={260} multiline rows={3} required />
      <h4>Interface copy</h4>
      <p>These strings are served with the public site settings. Plain text only.</p>
      <Field label="Hero subtitle" value={copy.hero_subtitle} onChange={setCopy('hero_subtitle')} limit={260} />
      <Field label="Demo notice" value={copy.demo_notice} onChange={setCopy('demo_notice')} limit={260} />
      <Field label="Empty projects text" value={copy.empty_projects} onChange={setCopy('empty_projects')} limit={260} />
      <Field label="Footer note" value={copy.footer_note} onChange={setCopy('footer_note')} limit={260} />
      <div className="cc-colors">
        <Field label="Accent color" value={site.accent} onChange={set('accent')} limit={7}
          placeholder="#7C3AED" spellCheck={false} aria-invalid={!accentPattern.test(site.accent)} />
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
      <div><h3>Public sections</h3><p>Architecture and agents appear only on the separate office page. Project replays also control downloadable examples on the homepage. These settings do not restrict access to direct links.</p></div>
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

function Access({ grants, limits, deployment, demo, update }) {
  const roleId = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
  const setRole = (index, patch) => update({ grants: { ...grants, roles: grants.roles.map((row, i) => i === index ? { ...row, ...patch } : row) } })
  const addRole = () => {
    const slug = 'role' + (grants.roles.length + 1)
    update({ grants: { ...grants, roles: [...grants.roles, { id: slug, label: 'New role', enabled: true }] } })
  }
  const removeRole = index => update({ grants: { ...grants, roles: grants.roles.filter((_, i) => i !== index) } })
  const setGrant = (id, patch) => update({ grants: { ...grants, connectors: grants.connectors.map(row => row.id === id ? { ...row, ...patch } : row) } })
  const setLimit = (key, value) => update({ limits: { ...limits, [key]: value } })
  const setTarget = (index, patch) => update({ deployment: { ...deployment, targets: deployment.targets.map((row, i) => i === index ? { ...row, ...patch } : row) } })
  const addTarget = () => update({ deployment: { ...deployment, targets: [...deployment.targets,
    { id: 'target' + (deployment.targets.length + 1), label: 'New target', enabled: true, environment: 'staging' }] } })
  const removeTarget = index => update({ deployment: { ...deployment, targets: deployment.targets.filter((_, i) => i !== index) } })
  const capField = (label, key) => <Field label={label} type="number" min="0" step="0.01" inputMode="decimal"
    value={limits[key] === null ? '' : String(limits[key])} placeholder="No cap"
    onChange={value => setLimit(key, value.trim() === '' ? null : Number(value))} />
  return <div className="cc-stack">
    <div><h3>Access grants, limits &amp; deployment</h3>
      <p>{demo ? 'Synthetic policy only. Nothing here grants real access or runs a deployment.' :
        'Enforceable policy saved with your edits. Grants describe permission; they do not by themselves authenticate anyone or run a deployment.'}</p></div>
    <h4>Roles</h4>
    <p>At least one role must remain. Ids are short identifiers; duplicate ids are rejected when you save.</p>
    {grants.roles.map((row, index) => <div className="cc-role" key={index}>
      <Field label="Role id" value={row.id} limit={120} onChange={id => setRole(index, { id })} aria-invalid={!roleId.test(row.id)} />
      <Field label="Role label" value={row.label} limit={120} onChange={label => setRole(index, { label })} />
      <Switch label={'Enable ' + (row.label || row.id || 'role')} value={row.enabled} onChange={enabled => setRole(index, { enabled })} />
      <button type="button" disabled={grants.roles.length <= 1} aria-label={'Remove role ' + (row.label || row.id)}
        onClick={() => removeRole(index)}><Trash2 aria-hidden="true" /> Remove</button>
    </div>)}
    <button type="button" disabled={grants.roles.length >= 64} onClick={addRole}><Check aria-hidden="true" /> Add role</button>
    <h4>Connector grants</h4>
    <p>Separate from connector credentials above. An enabled grant plus a stored credential and a scoped capability are all required before any external action.</p>
    {grants.connectors.map(row => {
      const label = catalog.find(([id]) => id === row.id)?.[1] || row.id
      return <div className="cc-grant" key={row.id}>
        <Switch label={label + ' grant'} hint={label} value={row.enabled} onChange={enabled => setGrant(row.id, { enabled })} />
        <Field label={label + ' grant scope'} value={row.scope} limit={120} placeholder="Optional scope note"
          onChange={scope => setGrant(row.id, { scope })} />
      </div>
    })}
    <h4>Spending &amp; concurrency limits</h4>
    <p>Leave a cap empty for no cap. Caps are enforced as policy when reviews run; saving never contacts a provider.</p>
    {capField('Spend cap per project (USD)', 'spend_cap_usd_per_project')}
    {capField('Spend cap per month (USD)', 'spend_cap_usd_per_month')}
    <Field label="Max concurrent jobs" type="number" min="1" max="100" step="1" inputMode="numeric"
      value={String(limits.max_concurrent_jobs)} onChange={value => setLimit('max_concurrent_jobs', Number(value))} />
    <h4>Deployment policy</h4>
    <p>Targets describe where project deployments may go. Production deployments require approval when the switch below is on. This panel never deploys anything.</p>
    {deployment.targets.map((row, index) => <div className="cc-target" key={index}>
      <Field label="Target id" value={row.id} limit={120} onChange={id => setTarget(index, { id })} aria-invalid={!roleId.test(row.id)} />
      <Field label="Target label" value={row.label} limit={120} onChange={label => setTarget(index, { label })} />
      <label className="cc-field"><span>Environment</span>
        <select aria-label="Environment" value={row.environment} onChange={e => setTarget(index, { environment: e.target.value })}>
          {environments.map(env => <option key={env} value={env}>{env}</option>)}
        </select></label>
      <Switch label={'Enable ' + (row.label || row.id || 'target')} value={row.enabled} onChange={enabled => setTarget(index, { enabled })} />
      <button type="button" aria-label={'Remove target ' + (row.label || row.id)} onClick={() => removeTarget(index)}>
        <Trash2 aria-hidden="true" /> Remove</button>
    </div>)}
    <button type="button" disabled={deployment.targets.length >= 16} onClick={addTarget}><Check aria-hidden="true" /> Add target</button>
    <Switch label="Require approval for production" value={deployment.require_approval_for_production}
      onChange={value => update({ deployment: { ...deployment, require_approval_for_production: value } })} />
    <Switch label="Allow rollback rehearsals" value={deployment.rollback_enabled}
      onChange={value => update({ deployment: { ...deployment, rollback_enabled: value } })} />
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
function Audit({ records, view, setView, demo, api }) {
  const [exporting, setExporting] = useState('')
  const [exportError, setExportError] = useState('')
  async function download(format) {
    setExporting(format); setExportError('')
    try {
      if (demo) {
        const data = await api('admin/control/audit?format=' + format)
        const textValue = format === 'csv'
          ? data : 'at,actor,action\r\n' + data.map(row => [row.at, row.actor, row.action].map(cell => '"' + String(cell).replaceAll('"', '""') + '"').join(',')).join('\r\n') + '\r\n'
        const url = URL.createObjectURL(new Blob([textValue], { type: 'text/csv' }))
        const link = document.createElement('a')
        link.href = url; link.download = 'studio-audit.csv'; link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } else {
        const response = await fetch('/api/admin/control/audit?format=' + format, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: format === 'csv' ? 'text/csv' : 'application/json' } })
        if (!response.ok) throw Error('Export failed')
        const blob = await response.blob()
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url; link.download = 'studio-audit.csv'; link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
    } catch { setExportError('The audit export could not be downloaded. Try again.') }
    finally { setExporting('') }
  }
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
    <div className="cc-tools">
      <button type="button" disabled={!!exporting} onClick={() => download('csv')}>
        <Download aria-hidden="true" />{exporting === 'csv' ? 'Preparing CSV…' : 'Export CSV'}</button>
      <button type="button" disabled={!!exporting} onClick={() => download('json')}>
        <Download aria-hidden="true" />{exporting === 'json' ? 'Preparing JSON…' : 'Export JSON'}</button>
    </div>
    {exportError && <p className="cc-warning" role="alert">{exportError}</p>}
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
  if (changedCopy(previous, latest).length) items.push('Interface copy')
  if (changedGrants(previous, latest)) items.push('Access grants')
  if (changedLimits(previous, latest).length) items.push('Limits')
  if (changedDeployment(previous, latest)) items.push('Deployment policy')
  if (changedAi(previous, latest)) items.push('AI providers')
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
  const copyEdited = saved && changedCopy(saved, draft).length > 0
  const accessEdited = saved && (changedGrants(saved, draft) || changedLimits(saved, draft).length > 0 || changedDeployment(saved, draft))
  const cindyEdited = saved && saved.cindy.enabled !== draft.cindy.enabled
  const aiEdited = saved && changedAi(saved, draft)
  const dirty = !!(siteEdited || copyEdited || accessEdited || cindyEdited || aiEdited || edits.length)
  const names = [siteEdited && 'Frontend', copyEdited && 'Interface copy', accessEdited && 'Access & limits', cindyEdited && 'Cindy', aiEdited && 'AI providers', ...edits.map(row =>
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
    if (aiEdited && draft.ai.providers.some(row => row.clear_key || (row.api_key || '').trim()) &&
        !window.confirm('Keep your pending AI API key changes on the latest revision? Saving may replace or clear a key updated by someone else.')) return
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
    if (copyEdited && copyKeys.some(key => invalidText(draft.copy[key]) || draft.copy[key].length > 260)) {
      setSection('site')
      return warn('Use nonempty plain text up to 260 characters for the interface copy, without links or private data.')
    }
    if (accessEdited) {
      const capBad = ['spend_cap_usd_per_project', 'spend_cap_usd_per_month'].some(key =>
        draft.limits[key] !== null && (!Number.isFinite(draft.limits[key]) || draft.limits[key] < 0))
      const jobs = draft.limits.max_concurrent_jobs
      const jobsBad = !Number.isSafeInteger(jobs) || jobs < 1 || jobs > 100
      const roleIds = draft.grants.roles.map(row => row.id)
      const rolesBad = !draft.grants.roles.length || new Set(roleIds).size !== roleIds.length ||
        roleIds.some(id => !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id) || id.length > 120) ||
        draft.grants.roles.some(row => !row.label.trim() || invalidText(row.label))
      const targetIds = draft.deployment.targets.map(row => row.id)
      const targetsBad = draft.deployment.targets.length > 16 || new Set(targetIds).size !== targetIds.length ||
        targetIds.some(id => !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id) || id.length > 120) ||
        draft.deployment.targets.some(row => !row.label.trim() || invalidText(row.label))
      const scopesBad = draft.grants.connectors.some(row => row.scope.length > 120 || invalidText(row.scope))
      if (capBad || jobsBad || rolesBad || targetsBad || scopesBad) {
        setSection('access')
        return warn('Check the access settings: caps must be empty or amounts of 0 or more, jobs 1–100, role and target ids unique identifiers, labels and scopes plain text within their limits.')
      }
    }
    if (aiEdited) {
      const problem = aiProblem(draft.ai)
      if (problem) {
        setSection('ai')
        return warn(problem)
      }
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
    if (!demo) onSaved?.({ ...updated.site, copy: updated.copy })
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
        {((key === 'site' && (siteEdited || copyEdited)) || (key === 'cindy' && cindyEdited) || (key === 'ai' && aiEdited) || (key === 'access' && accessEdited) || (key === 'integrations' && edits.length > 0)) &&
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
      {section === 'site' && <Frontend demo={demo} site={draft.site} copy={draft.copy} update={site => edit({ site })} updateCopy={copy => edit({ copy })} />}
      {section === 'access' && <Access demo={demo} grants={draft.grants} limits={draft.limits} deployment={draft.deployment}
        update={patch => edit(patch)} />}
      {section === 'cindy' && <Cindy demo={demo} saved={saved.cindy} enabled={draft.cindy.enabled}
        update={enabled => edit({ cindy: { ...draft.cindy, enabled } })} />}
      {section === 'ai' && <Ai demo={demo} ai={draft.ai} update={ai => edit({ ai })} />}
      {section === 'integrations' && <Connectors demo={demo} rows={draft.integrations} saved={saved.integrations} edits={edits} selected={selected}
        select={select} view={connectorView} setView={setConnectorView} update={next => edit({
          integrations: draft.integrations.map(row => row.id === next.id ? next : row)
        })} />}
      {section === 'audit' && <Audit demo={demo} api={api} records={saved.audit} view={auditView} setView={setAuditView} />}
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
