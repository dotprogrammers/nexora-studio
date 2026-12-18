// Fictional fixtures only. Nothing here is read from a signed-in Studio session.
const people = [
  ['Ari Linden', 'Product lead'], ['Juno Vale', 'Studio administrator'],
  ['Lena Moss', 'Design lead'], ['Kai Brook', 'Project manager'],
  ['Rin Alder', 'Quality analyst'], ['Ira Finch', 'Systems engineer'],
  ['Mina Elm', 'UX researcher'], ['Theo Reed', 'Content designer'],
  ['Sam Wren', 'Mobile engineer'], ['Nori Lake', 'Test engineer'],
  ['Zia Dawn', 'Data analyst'], ['Remy Pine', 'Service designer'],
  ['Noor Gale', 'Release manager'], ['Luka Birch', 'Planner'],
  ['Ellis Rain', 'Technical writer'], ['Tali Glen', 'Frontend engineer'],
  ['Asha Cove', 'Operations lead'], ['Kit Bay', 'Support lead']
]

const briefs = [
  ['Harbor bike library', 'Reserve a bicycle for a morning or afternoon ride. Prevent double bookings and show the next available slot.'],
  ['Orchard harvest calendar', 'Coordinate picking days by plot. Move weather delays without losing volunteer signups.'],
  ['Lantern museum guide', 'Let visitors build a short gallery tour with captions, step-free routes and a printable map.'],
  ['River trail notebook', 'Record trail conditions offline and flag conflicting updates when two rangers return.'],
  ['Pocket planetarium', 'Plan a night sky workshop. Group activities by age and show a fallback for cloudy evenings.'],
  ['Cedar repair café', 'Book a repair bench and check whether each tool has been returned before the next shift.'],
  ['Seaside book exchange', 'Match donated books to waitlists, then release expired holds to the next reader.'],
  ['Canopy walking school', 'Assign walkers to neighborhood routes and show which stops still need a volunteer.'],
  ['Mosaic makerspace', 'Track shared materials by color and warn a class when a kit is nearly empty.'],
  ['Aster greenhouse', 'Schedule watering rounds by growing zone. Mark missed rounds and hand them to the next shift.'],
  ['Hillside film club', 'Build a screening calendar with caption availability, room capacity and standby seats.'],
  ['Tidepool journal', 'Organize wildlife observations by tide and habitat while keeping nesting sites private.'],
  ['Juniper pantry', 'Rotate supplies by use-by date and suggest a packing list from the available stock.'],
  ['Paper kite festival', 'Publish a wind-aware timetable with indoor workshops and a family-friendly day view.'],
  ['Meadow music rooms', 'Manage rehearsal slots, accessible equipment requests and room changeovers.'],
  ['Lighthouse ferry board', 'Display boarding windows by dock and highlight delays in a high-contrast view.']
]

const assignments = [
  ['connector-agent', 'Connector', 'Summarize the brief and route open questions to the owner.', 'intake'],
  ['project-management-agent', 'Project planner', 'Separate the first usable flow from follow-up work.', 'scope-planning'],
  ['software-architect-agent', 'Software architect', 'Define the data owner and what happens on a repeated request.', 'service-design'],
  ['uiux-agent', 'UI/UX designer', 'Sketch the main flow, an empty state and recovery from an error.', 'interaction-design'],
  ['content-writer-agent', 'Content designer', 'Write clear prompts and an accessible confirmation message.', 'plain-language'],
  ['frontend-agent', 'Frontend engineer', 'Check keyboard navigation and narrow-screen layouts.', 'accessibility'],
  ['backend-agent', 'Backend engineer', 'Specify validation rules and reject edits to another member’s records.', 'api-design'],
  ['database-management-agent', 'Data engineer', 'Plan record history, retention and restoration.', 'data-modeling'],
  ['sqa-agent', 'Quality analyst', 'Test a successful change, a duplicate submission and an interrupted save.', 'acceptance-testing'],
  ['security-compliance-agent', 'Privacy reviewer', 'Check that reports omit private fields.', 'data-minimization'],
  ['devops-agent', 'Release manager', 'Outline a staged rollout and a rollback rehearsal.', 'release-planning'],
  ['feedback-agent', 'Feedback Agent', 'Compare the revised flow with the owner’s original request.', 'change-review']
]

const connectors = [
  ['github', 'GitHub'], ['figma', 'Figma'], ['apifox', 'Apifox'],
  ['google-drive', 'Google Drive'], ['google-sheets', 'Google Sheets'], ['gmail', 'Gmail'],
  ['google-play', 'Google Play'], ['app-store', 'App Store'], ['elevenlabs', 'ElevenLabs'],
  ['device-simulator', 'Device Simulator']
]

const iso = ms => new Date(ms).toISOString()

// Fictional prompt sessions, seeded per demo-user project. User and assistant
// messages alternate; the variant index drives canned-reply regeneration in
// the demo API and is never exposed as part of a message.
const sessionModels = ['Workflow planner', 'Demo planner', 'Demo reviewer']
const sessionPrompts = [
  name => 'Summarise the first release flow for ' + name + ' and list the open questions.',
  name => 'Draft a short checklist for the ' + name + ' board with a fallback for a busy day.',
  name => 'Check the accessibility notes for ' + name + ' and suggest a smaller first step.',
  name => 'Write a short welcome message for visitors using ' + name + '.'
]
const sessionReplies = [
  'Demo summary: the main journey is clear, the next step is a small prototype, and the open questions are ready for the owner.',
  'Here is a compact plan built only from the fictional brief: confirm the goal, sketch the main screen, then rehearse the handover.',
  'Noted. I grouped the request into goal, steps and open questions so the owner can approve the scope without extra detail.',
  'A gentle first version would cover the core flow, show one helpful empty state and keep the fallback visible on small screens.'
]
const estimateTokens = text => Math.max(1, Math.ceil(String(text).trim().length / 4))

function seedSession(project, index, number, created) {
  const model = sessionModels[(index + number) % sessionModels.length]
  const count = 2 + 2 * ((index + number) % 2)
  const messages = []
  for (let m = 0; m < count; m++) {
    const ts = iso(created + m * 60000)
    if (m % 2 === 0) {
      const text = sessionPrompts[(index + number + m) % sessionPrompts.length](project.name)
      const attachments = (index + number + m) % 5 === 3
        ? [{name: 'sketch.png', kind: 'image', size: 2048}] : []
      const imageTokens = attachments.filter(a => a.kind === 'image').length * 256
      messages.push({role: 'user', text, attachments, model, variant: 0, ts,
        usage: {tokens_in: estimateTokens(text) + attachments.length * 16, tokens_out: 0, image_tokens: imageTokens}})
    } else {
      const text = sessionReplies[(index + number + m) % sessionReplies.length]
      const previous = messages[m - 1]
      messages.push({role: 'assistant', text, attachments: [], model, variant: 0, ts,
        usage: {tokens_in: previous.usage.tokens_in, tokens_out: estimateTokens(text),
          image_tokens: previous.usage.image_tokens}})
    }
  }
  return {id: 'demo-session-' + number, project_id: project.id,
    title: 'Plan for ' + project.name, model, created_at: iso(created),
    updated_at: messages.at(-1).ts, variant: 0, messages}
}

export function makeProject(owner, number, name, brief, time, stage = 'scope_review') {
  const scope = brief.length > 160 ? brief.slice(0, 157).trimEnd() + '…' : brief
  const tasks = assignments.map(([role, agent, detail, skill], i) => ({
    role, name: agent, detail: role === 'sqa-agent' ? 'Verify the brief — ' + scope + ' ' + detail : detail,
    skills: [skill], status: i < 2 ? 'completed' : 'planned'
  }))
  const history = [
    ['Intake', 'Text brief received for ' + name + '.'],
    ['Connector', 'Selected a planning team for the first release.'],
    ['Project planner', 'Separated the main user journey from optional improvements.'],
    ['Software architect', 'Flagged ownership and duplicate actions for review.'],
    ['UI/UX designer', 'Included small-screen and keyboard checks in the design scope.'],
    ['Quality analyst', 'Added interrupted saves to the acceptance checklist.'],
    ['Release manager', 'Added a rollback rehearsal to the release plan.'],
    ['Connector', 'Scope ready for an owner decision.']
  ]
  if (stage === 'held') history.push(['Owner', 'Scope review placed on hold.'])
  if (stage === 'awaiting_harness') history.push(['Owner', 'Scope approved for this simulation. No review was sent.'])
  const events = history.map(([actor, message], i) => ({
    actor, message, created_at: iso(time - (history.length - i - 1) * 1000)
  }))
  return {
    id: 'demo-project-' + number, user_id: owner.id, name, brief, stage,
    provider: owner.provider, model: owner.model, tokens: null, duration_ms: (history.length - 1) * 1000,
    created_at: events[0].created_at, updated_at: iso(time), active_workers: [], vault_labels: [],
    meta: {
      revision: stage === 'scope_review' ? 1 : 2, tasks, events, feedback: [],
      source: null, source_chars: 0, requires_review: false, video: null
    }
  }
}

export function seedDemo(accounts) {
  const now = Date.now()
  const providers = {Local: ['Workflow planner'], Cindy: ['Demo reviewer', 'Demo planner']}
  const users = people.map(([name, title], i) => {
    const provider = i % 2 ? 'Cindy' : 'Local'
    return {
      id: i + 1, name, title, enabled: i % 5 !== 4, admin: i === 1,
      email: [accounts.user.email, accounts.admin.email][i] ?? 'member' + (i + 1) + '@studio.example.invalid',
      provider, model: providers[provider][0]
    }
  })
  // One workspace and two related workstreams per brief. Both demo roles have
  // enough of their own projects to exercise the paginated workspace picker.
  const stages = ['scope_review', 'held', 'awaiting_harness', 'scope_review']
  const projects = briefs.flatMap(([name, brief], i) => [
    makeProject(users[0], i * 3 + 1, name, brief, now - i * 86400000, stages[i % 4]),
    makeProject(users[1], i * 3 + 2, name + ' · operations', brief + ' Include a daily operations summary.',
      now - i * 86400000 - 3600000, stages[i % 4]),
    makeProject(users[i + 2], i * 3 + 3, name + ' · accessibility', brief + ' Test with a screen reader.',
      now - i * 86400000 - 7200000, stages[(i + 1) % 4])
  ])
  // Each of the demo user's 16 projects starts with 1-2 prompt sessions.
  let sessionNumber = 0
  const sessions = projects.filter(p => p.user_id === users[0].id)
    .flatMap((project, i) => Array.from({length: 1 + (i % 2)}, (_, s) =>
      seedSession(project, i, ++sessionNumber, Date.parse(project.created_at) + (s + 1) * 3600000)))
  const integrations = connectors.map(([id, label], i) => ({
    id, label, enabled: i % 3 === 0, account: '', scope: '', configured: false, updatedAt: null
  }))
  // Same defaults as the Laravel AdminControl::DEFAULT_* constants so the
  // demo control payload, `site` payload and audit export mirror production.
  const grants = {
    roles: [
      {id: 'admin', label: 'Administrator', enabled: true},
      {id: 'member', label: 'Member', enabled: true},
      {id: 'viewer', label: 'Viewer', enabled: true}
    ],
    connectors: connectors.map(([id]) => ({id, enabled: false, scope: ''}))
  }
  const limits = {spend_cap_usd_per_project: null, spend_cap_usd_per_month: null, max_concurrent_jobs: 10}
  const deployment = {targets: [], require_approval_for_production: true, rollback_enabled: true}
  const copy = {
    hero_subtitle: 'Follow projects and the people working on them.',
    demo_notice: 'Only sample data is used. Keep real data out.',
    empty_projects: 'No projects yet',
    footer_note: 'Delivery report'
  }
  const actions = ['Updated homepage copy', 'Paused the demo review policy', 'Reopened project intake',
    'Updated section visibility', 'Resumed the demo review policy', 'Updated the demo provider list']
  const audit = [...integrations.map(row => row.label + ' policy ' + (row.enabled ? 'enabled' : 'disabled')), ...actions]
    .map((action, i) => ({action, actor: i % 2 ? 'Demo administrator' : 'Studio setup', at: iso(now - (i + 1) * 3600000)}))
  // Admin-managed AI providers. Same defaults as the Laravel AdminControl
  // constants; `configured` reports whether a key is stored, never the key.
  // The local Cindy agent needs no key, so it starts configured.
  const ai = {
    default_provider: 'cindy',
    default_model: 'openai/gpt-5.6-luna',
    providers: [{
      id: 'cindy', label: 'Cindy', kind: 'cindy', base_url: 'http://127.0.0.1:3456',
      enabled: true, configured: true,
      models: [
        {id: 'openai/gpt-5.6-luna', label: 'GPT-5.6 Luna', vision: false,
          context_window: 128000, max_output: 16000, temperature: null, enabled: true},
        {id: 'google/gemini-3.6-flash', label: 'Gemini 3.6 Flash', vision: true,
          context_window: 1000000, max_output: 16000, temperature: null, enabled: true},
        {id: 'deepseek/deepseek-v4-flash', label: 'DeepSeek V4 Flash', vision: false,
          context_window: 128000, max_output: 16000, temperature: null, enabled: true}
      ]
    }]
  }
  return {
    users, projects, sessions, session_counter: sessionNumber, settings: {intake: true, max_mb: 16, providers},
    control: {
      revision: audit.length, integrations, audit, grants, limits, deployment, copy,
      site: {
        brand: 'Nexora Studio', hero: 'Virtual office', intro: 'Follow projects and the people working on them.',
        accent: '#7C3AED', backgroundMotion: true, showArchitecture: true, showAgents: true,
        showTour: true, showRuns: true, defaultOffice: 'full'
      },
      cindy: {enabled: false, verifiedModel: null, available: false, reviewReady: false},
      ai
    }
  }
}
