import React, { Component, Suspense, lazy, memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight, Check, CirclePause, CircleStop, Clock3, Coffee, CornerDownRight,
  Crosshair, Pause, Play, Power, RotateCcw, SkipForward, Square,
  Search, ChevronDown, Zap, UsersRound, ChevronLeft, ChevronRight, X, ListTree,
} from 'lucide-react'
import './full-office.css'
import { buildingPlan } from './department-scene/building/program.js'
import { CameraTools, StoreyPicker, WalkGuide, WalkMap } from './BuildingControls.jsx'

const DepartmentScene = lazy(() => import('./DepartmentScene.jsx'))
const states = { Active: Zap, Idle: Coffee, Inactive: Power, Paused: CirclePause, Stopped: CircleStop, Completed: Check, Pending: Clock3 }
const roomColors = { direction: '#ffbd83', engineering: '#8adae8', assurance: '#d4b7f5', comms: '#ffb09f', knowledge: '#bed99b', creative: '#ffabbc', growth: '#8be5c8', publishing: '#ffda82' }
const roomColor = (name, i) => roomColors[name.toLowerCase()] || ['#7fe1c5', '#ffcd7a', '#ceb8f7'][i % 3]
const number = i => String(i + 1).padStart(2, '0')
const shortName = person => person.name.replace(/\s+agent$/i, '')
const beatDuration = 9000
const deliverables = ['Routing brief','Booking rules','Calendar prototype','Reservation form','Capacity checks','Offline test notes','Access review','Waitlist test results','Store preview pack','Launch calendar','Release guide','Skill proposal','Feedback request']
const motionPreference = '(prefers-reduced-motion: reduce)'
const overview = { zoom: 1, rotation: 0, mode: 'building', level: null, room: null, walkthrough: false }

// This fictional booking flow only references people in the supplied directory.
const storyboard = [
  ['Route the booking brief', 'Assign owners for the workshop calendar and reservation rules.', /connector/, /project.management|analy[sz]er/],
  ['Set the booking rules', 'Define capacity limits, time zones and waitlist requirements.', /analy[sz]er|project.management/, /architect|project.management/],
  ['Design the calendar', 'Map available dates and the confirmation screen.', /ui.?ux|product.design/, /design|content.writer/],
  ['Build the booking form', 'Connect the calendar to the reservation form.', /frontend|front.end/, /ui.?ux|accessib|react/],
  ['Protect the last seat', 'Prevent two requests from claiming the same seat.', /backend|back.end/, /database|api.specialist|software.engineer/],
  ['Check mobile reservations', 'Try the booking flow offline and verify sync after reconnecting.', /mobile.app.development/, /ui.?ux|backend/],
  ['Review access', 'Check which reservation details each visitor can see.', /cyber.security|security|guardian/, /compliance|guardian/],
  ['Test the waitlist', 'Confirm that a cancellation offers the seat to the next visitor.', /sqa|quality|test/, /automation|test|mobile/],
  ['Prepare the preview', 'Check the mobile preview package and both app store listings.', /devops|reliability/, /reliability|publisher/],
  ['Plan the launch', 'Draft the workshop announcement and schedule the campaign.', /marketing|growth/, /content.planner|social.media/],
  ['Write the instructions', 'Explain booking, rescheduling and cancellation in the release guide.', /content.writer/, /report.documentation|content.creator/],
  ['Review reusable steps', 'Ask a reviewer to check the proposed waitlist test recipe.', /skill.creator/, /report.documentation|sqa/],
  ['Record the feedback', 'Return the requested reminder change to the planning team.', /feedback|report.documentation/, /project.management|connector/],
]

function workflow(people) {
  const matches = (p, rule) => rule.test((p.id + ' ' + p.name).toLowerCase())
  const steps = storyboard.flatMap(([title, task, role, support]) => {
    const owner = people.find(p => matches(p, role))
    if (!owner) return []
    const helpers = people.filter(p => p.id !== owner.id && (p.parentId === owner.id || matches(p, support)))
      .sort((a, b) => Number(b.parentId === owner.id) - Number(a.parentId === owner.id))
    return [{ owner, title, task, team: [owner.id, ...helpers.slice(0, 3).map(p => p.id)] }]
  })
  // A custom organization may use entirely different titles.
  if (new Set(steps.map(s => s.owner.id)).size < 2) {
    return people.map(owner => ({
      owner, title: shortName(owner), task: owner.description,
      team: [owner.id, ...people.filter(p => p.parentId === owner.id).map(p => p.id)],
    }))
  }
  return steps.filter((s, i) => s.owner.id !== steps[i + 1]?.owner.id)
}

function groupByRoom(people) {
  const groups = new Map()
  people.forEach(person => {
    if (!groups.has(person.department)) groups.set(person.department, [])
    groups.get(person.department).push(person)
  })
  return Array.from(groups, ([name, members], index) => {
    const ordered = [], seen = new Set()
    function add(person) {
      if (seen.has(person.id)) return
      seen.add(person.id)
      ordered.push(person)
      members.filter(p => p.parentId === person.id).forEach(add)
    }
    members.filter(p => !members.some(parent => parent.id === p.parentId)).forEach(add)
    members.forEach(add)
    return { name, members: ordered, color: roomColor(name, index) }
  })
}

function Status({ value, compact = false }) {
  const Icon = states[value] || Power
  return <span className="fo-status" data-status={value}>
    <Icon aria-hidden="true"/>{!compact && value}
  </span>
}

// Try nearby positions first. Reuse the search order when the camera moves.
function markerOffsets(step) {
  const list = []
  for (let i = -24; i <= 24; i++) {
    for (let j = -24; j <= 24; j++) list.push([i * step, j * step, Math.hypot(i, j) * step])
  }
  return list.sort((a, b) => a[2] - b[2])
}
const compactOffsets = markerOffsets(4), desktopOffsets = markerOffsets(6)

// Keep callouts anchored to heads without piling up on a narrow projection.
function annotationLayout(points, rooms, width, height, showSigns, floor) {
  if (!width || !height || !points.length) return { seats: [], signs: [] }
  const compact = width < 530
  const left = width > 620 ? 76 : 0, top = width > 620 ? 0 : 68
  const w = compact ? 26 : 40, h = compact ? 16 : 22
  const occupied = [], seats = [], signs = []
  const project = new Map()
  for (const p of points) {
    // Clamped edge coordinates are outside the camera, even for the selected seat.
    if (!(p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100)) continue
    const point = { x: p.x * width / 100, y: p.y * height / 100 }
    project.set(p.id, point)
    if (!String(p.id).startsWith('room:')) occupied.push({ ...point, w: compact ? 6 : 13, h: compact ? 6 : 13 })
  }
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
  function place(x, y, bw, bh) {
    // The visible badge can be smaller than its touch target near a stage edge.
    const marginX = Math.max(22, bw / 2) + 2, marginY = Math.max(22, bh / 2) + 2
    const x0 = left + marginX, x1 = width - marginX, y0 = top + marginY, y1 = height - marginY
    x = clamp(x, x0, x1)
    y = clamp(y, y0, y1)
    let best, score = Infinity
    function consider(cx, cy, distance) {
      if (cx < x0 || cx > x1 || cy < y0 || cy > y1) return
      let cost = distance
      for (const item of occupied) {
        const overlapX = (item.w + bw) / 2 + 1.5 - Math.abs(cx - item.x)
        const overlapY = (item.h + bh) / 2 + 1.5 - Math.abs(cy - item.y)
        if (overlapX > 0 && overlapY > 0) cost += 10000 + overlapX * overlapY
        if (cost >= score) break
      }
      if (cost < score) { score = cost; best = { x: cx, y: cy, w: bw, h: bh } }
    }
    for (const [dx, dy, distance] of shifts) {
      if (distance >= score) break
      consider(x + dx, y + dy, distance)
    }
    // Dense views can exhaust nearby slots. Place the sign in the nearest clear
    // margin with its leader, instead of covering a workstation.
    if (score >= 10000) {
      for (let cx = x0; cx <= x1; cx += 4) {
        for (const cy of [y0, y1]) consider(cx, cy, Math.hypot(cx - x, cy - y))
      }
      for (let cy = y0; cy <= y1; cy += 4) {
        for (const cx of [x0, x1]) consider(cx, cy, Math.hypot(cx - x, cy - y))
      }
    }
    if (!best) best = { x, y, w: bw, h: bh }
    occupied.push(best)
    return best
  }
  const shifts = compact ? compactOffsets : desktopOffsets
  for (const room of rooms) {
    for (const p of room.members) {
      const head = project.get(p.id)
      if (!head) continue
      const pos = place(head.x, head.y - h / 2 - (compact ? 5 : 9), w, h)
      seats.push({ id: p.id, ...pos, head })
    }
  }
  if (showSigns) {
    for (const room of rooms) {
      const heads = room.members.map(p => project.get(p.id)).filter(Boolean)
      if (!heads.length) continue
      const x = heads.reduce((sum, p) => sum + p.x, 0) / heads.length
      const y = Math.min(...heads.map(p => p.y)) - (compact ? 36 : 50)
      const signWidth = Math.min(width - 6, compact ? 100 : 155, 21 + room.name.length * (compact ? 5.4 : 6.6))
      const pos = place(x, y, signWidth, compact ? 17 : 21)
      const anchorY = heads.reduce((sum, p) => sum + p.y, 0) / heads.length
      signs.push({ ...pos, name: room.name, color: room.color, anchorX: x, anchorY, displaced: Math.hypot(x - pos.x, y - pos.y) > 25 })
    }
  }
  if (floor) {
    for (const room of floor) {
      const anchor = project.get('room:' + room.id)
      if (!anchor) continue
      const signWidth = Math.min(compact ? 128 : 174, 32 + room.name.length * (compact ? 5.5 : 6.8))
      const pos = place(anchor.x, anchor.y, signWidth, 44)
      signs.push({ ...pos, id: room.id, name: room.name, color: room.accent, anchorX: anchor.x, anchorY: anchor.y,
        displaced: Math.hypot(anchor.x - pos.x, anchor.y - pos.y) > 28 })
    }
  }
  return { seats, signs }
}

class SceneBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFallback(true) }
  render() { return this.state.failed ? null : this.props.children }
}

function HoverCard({ person, seat, current, size, tooltipId }) {
  const card = useRef(null)
  const task = current?.team.includes(person.id) ? current.task : person.description.match(/^[\s\S]*?[.!?](?=\s|$)/)?.[0] || person.description
  useLayoutEffect(() => {
    const el = card.current
    const { offsetWidth: width, offsetHeight: height } = el
    const gap = 18
    const x = seat.head.x, y = seat.head.y
    const beside = x + width + gap + 8 < size.width || x > width + gap + 8
    const left = beside ? (x < size.width / 2 ? x + gap + 6 : x - width - gap - 6) : x - width / 2
    const top = beside ? y - height / 2 : y > size.height / 2 ? Math.min(y, seat.y) - height - gap : Math.max(y, seat.y) + gap
    el.style.left = Math.max(8, Math.min(size.width - width - 8, left)) + 'px'
    el.style.top = Math.max(8, Math.min(size.height - height - 8, top)) + 'px'
  }, [seat, size, person, task])
  return <div id={tooltipId} className="fo-hover" data-employee={person.id} ref={card} role="tooltip">
    <div className="fo-kicker"><span>{person.department}</span><Status value={person.status}/></div>
    <strong>{person.name}</strong><p>{task}</p>
  </div>
}

function SceneBadges({ rooms, byId, numbers, selectedId, inspect, showSigns, floor, points, size, hovered, onHover, current, command }) {
  const tooltipId = useId()
  const { seats, signs } = useMemo(() => annotationLayout(points, rooms, size.width, size.height, showSigns, floor),
    [points, rooms, size, showSigns, floor])
  if (!seats.length && !signs.length) return null
  const hoveredSeat = seats.find(s => s.id === hovered)
  return <div className="fo-annotations" aria-label="Workstation markers">
    <svg className="fo-leaders" aria-hidden="true" width={size.width} height={size.height}>
      {signs.filter(s => s.displaced).map(s => <path key={s.id || s.name} stroke={s.color} strokeDasharray="2 3" opacity=".8"
        d={`M${s.x},${s.y} L${s.anchorX},${s.anchorY}`}/>)}
      {seats.map(s => <line key={s.id} x1={s.x} y1={s.y} x2={s.head.x} y2={s.head.y}/>)}
    </svg>
    {signs.map(s => s.id ? <button type="button" key={s.id} className="fo-room-sign" data-room={s.id}
      title={s.name} onClick={() => command('walkTo', s.id)} style={{ left: s.x, top: s.y, width: s.w, '--room': s.color }}>
      <span>{s.name}</span><ChevronRight/></button> : <span key={s.name} className="fo-sign" title={s.name}
      style={{ left: s.x, top: s.y, width: s.w, height: s.h, '--room': s.color }}>{s.name}</span>)}
    {seats.map(s => {
      const person = byId.get(s.id)
      const label = number(numbers.get(s.id)) + ' · ' + person.name + ' · ' + person.status
      return <button type="button" key={s.id} className="fo-badge" data-status={person.status} data-employee={s.id}
        aria-label={label} aria-pressed={selectedId === s.id} aria-describedby={hovered === s.id ? tooltipId : undefined}
        onPointerEnter={event => { if (event.pointerType !== 'touch') onHover(s.id) }} onPointerLeave={() => onHover(null)}
        onFocus={event => { if (event.currentTarget.matches(':focus-visible')) onHover(s.id) }} onBlur={() => onHover(null)}
        style={{ left: s.x, top: s.y }} onClick={() => inspect(s.id)}>
        <span className="fo-number" style={{ width: s.w, height: s.h }}>
          {number(numbers.get(s.id))}<Status value={person.status} compact/>
        </span>
      </button>
    })}
    {hoveredSeat && <HoverCard person={byId.get(hoveredSeat.id)} seat={hoveredSeat} {...{ current, size, tooltipId }}/>}
  </div>
}

function FloorPlan({ rooms, selectedId, numbers, inspect }) {
  return <div className="fo-plan">
    <p>3D view unavailable. Explore the department map.</p>
    <div>{rooms.map(room => <section key={room.name} style={{ '--room': room.color }}>
      <h3>{room.name}</h3>
      {room.members.map(person => <button type="button" key={person.id} aria-pressed={selectedId === person.id}
        title={person.name + ' · ' + person.status} aria-label={person.name + ' · ' + person.status}
        data-employee={person.id} data-status={person.status} onClick={() => inspect(person.id)}>
        {number(numbers.get(person.id))}<Status value={person.status} compact/>
      </button>)}
    </section>)}</div>
  </div>
}

const initialRoster = { query: '', department: '', status: '', size: 'all', page: 0 }
const searchable = text => text.toLowerCase().replace(/[-_/&.]+/g, ' ').trim()

function RosterSelect({ label, value, onChange, children }) {
  return <div className="fo-select">
    <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>{children}</select>
    <ChevronDown aria-hidden="true"/>
  </div>
}

const Legend = memo(function Legend() {
  return <div className="fo-legend" aria-label="Status legend">{Object.keys(states).map(value => <Status key={value} value={value}/>)}</div>
})

const Drawer = memo(function Drawer({ drawer, drawerId, closeDrawer, showDesk, person, ...props }) {
  return <dialog className="fo-drawer" id={drawerId} ref={drawer} onClose={closeDrawer}
    onKeyDown={event => { if (event.key === 'Escape' && event.target.type === 'search') { event.preventDefault(); drawer.current.close() } }}
    onClick={event => { if (event.target === event.currentTarget) drawer.current.close() }} aria-label="Team roster and agent details">
    <div className="fo-drawer-bar"><span><ListTree/>Agent details</span>
      <button type="button" className="fo-show-desk" onClick={showDesk} disabled={!person} data-camera="desk">
        <Crosshair/>View desk</button>
      <button type="button" aria-label="Close roster" onClick={() => drawer.current.close()}><X/></button>
    </div>
    {person && <Inspector person={person} {...props}/>}
  </dialog>
})

function Inspector({ person, byId, numbers, rooms, inspect, current, mode, stageIndex, steps, open }) {
  const parent = byId.get(person.parentId)
  const roster = useRef(null), details = useRef(null), selectedRow = useRef(null)
  const [view, setView] = useState(initialRoster)
  const { query, department, status, size } = view
  const ordered = useMemo(() => rooms.flatMap(room => room.members), [rooms])
  const matches = useMemo(() => {
    const terms = searchable(query).replace(/^#/, '').split(/\s+/).filter(Boolean)
    return ordered.filter(member => {
      if (department && member.department !== department || status && member.status !== status) return false
      if (!terms.length) return true
      const text = searchable([number(numbers.get(member.id)), member.name, member.id, member.department, ...member.skills].join(' '))
      return terms.every(term => text.includes(term))
    })
  }, [ordered, query, department, status, numbers])
  const limit = size === 'all' ? ordered.length : Number(size)
  const pages = Math.max(1, Math.ceil(matches.length / limit))
  const page = Math.min(view.page, pages - 1)
  const shown = new Set(matches.slice(page * limit, (page + 1) * limit).map(member => member.id))
  const filtered = Boolean(query || department || status || size !== 'all')
  const update = changes => setView({ ...view, page: 0, reveal: false, focus: false, ...changes })

  // Explicit navigation can reveal a seat outside the results. A running
  // simulation changing ownership must never clear a search in progress.
  function reveal(id, focus = true) {
    const index = matches.findIndex(member => member.id === id)
    const position = index < 0 ? ordered.findIndex(member => member.id === id) : index
    update({ ...(index < 0 ? initialRoster : {}), size, page: Math.floor(position / limit), reveal: true, focus })
  }
  useLayoutEffect(() => {
    if (open) reveal(person.id, false)
  }, [open])
  useLayoutEffect(() => {
    if (!open) return
    const list = roster.current, row = selectedRow.current
    if (!view.reveal || !row) { list.scrollTop = 0; return }
    const rect = list.getBoundingClientRect(), target = row.getBoundingClientRect()
    list.scrollTop += target.top - rect.top - (list.clientHeight - target.height) / 2
    if (view.focus) row.focus({ preventScroll: true })
  }, [open, view, page])
  useLayoutEffect(() => {
    if (open) details.current.scrollTop = 0
  }, [person.id, open])
  const assigned = current?.team.includes(person.id)
  const past = steps.slice(0, stageIndex).findLast(step => step.team.includes(person.id))
  const next = steps.slice(stageIndex + 1).find(step => step.team.includes(person.id))
  const task = assigned ? current.task : person.status === 'Completed' && past ? past.task : person.description
  const taskLabel = assigned ? (mode === 'paused' ? 'Paused task' : mode === 'stopped' ? 'Stopped task' : 'Current task')
    : person.status === 'Completed' && past ? 'Completed task' : next ? 'Upcoming role' : 'Responsibility'
  return <aside className="fo-side" aria-label="Agent details and roster">
    <div className="fo-inspect" ref={details} tabIndex={0} role="region" aria-label="Selected agent" aria-live="polite" aria-atomic="true">
      <div className="fo-kicker"><span>{person.department}</span><Status value={person.status}/></div>
      <h2><span>{number(numbers.get(person.id))}</span>{person.name}</h2>
      {parent && <button type="button" className="fo-parent" onClick={() => { inspect(parent.id); reveal(parent.id) }}>
        <CornerDownRight/>Reports to {shortName(parent)}</button>}
      <dl>
        <dt>{taskLabel}</dt><dd>{task}</dd>
        <dt>Handoff</dt><dd>{person.handoff}</dd>
        <dt>Skills</dt><dd className="fo-skills">{person.skills.map(skill =>
          <span key={skill} title={skill}>{skill.replaceAll('-', ' ')}</span>)}</dd>
      </dl>
    </div>
    <div className="fo-directory">
      <div className="fo-roster-title">
        <h2>Team roster</h2>
        <span role="status" aria-atomic="true">{matches.length} of {byId.size}</span>
        <button type="button" className="fo-find" onClick={() => reveal(person.id)}
          aria-label="Find selected agent in roster" title={`Find ${person.name} in the roster`}>
          <Crosshair/>Find #{number(numbers.get(person.id))}
        </button>
      </div>
      <div className="fo-filters" role="search" aria-label="Filter team roster">
        <div className="fo-query">
          <Search aria-hidden="true"/>
          <input type="search" aria-label="Search roster" placeholder="Name, skill or desk #" autoComplete="off"
            value={query} onChange={event => update({ query: event.target.value })}/>
        </div>
        <button type="button" className="fo-clear" disabled={!filtered}
          aria-label="Reset roster filters" onClick={() => setView(initialRoster)}>Reset</button>
        <div className="fo-dropdowns">
          <RosterSelect label="Filter by department" value={department} onChange={department => update({ department })}>
            <option value="">All departments</option>
            {rooms.map(room => <option key={room.name}>{room.name}</option>)}
          </RosterSelect>
          <RosterSelect label="Filter by status" value={status} onChange={status => update({ status })}>
            <option value="">All statuses</option>
            {Object.keys(states).map(state => <option key={state}>{state}</option>)}
          </RosterSelect>
        </div>
      </div>
      <div className="fo-roster" ref={roster} tabIndex={0} role="region" aria-label="All employees by department">
        {!matches.length && <p className="fo-empty">No matching agents. Try a different search or reset the filters.</p>}
        {rooms.map(room => {
          const members = room.members.filter(member => shown.has(member.id))
          if (!members.length) return null
          return <section key={room.name} style={{ '--room': room.color }} data-department={room.name}>
            <h3>{room.name}<span>{members.length}</span></h3>
            {members.map(member => {
              const boss = byId.get(member.parentId)
              return <button type="button" key={member.id} data-seat-id={member.id} data-parent-id={member.parentId || undefined}
                ref={member.id === person.id ? selectedRow : null} aria-pressed={member.id === person.id}
                onClick={() => inspect(member.id)}>
                <span className="fo-index">{number(numbers.get(member.id))}</span>
                <span className="fo-name">{member.name}{boss && <span><CornerDownRight/>{shortName(boss)}</span>}</span>
                <Status value={member.status}/>
              </button>
            })}
          </section>
        })}
      </div>
      <div className="fo-pager" role="group" aria-label="Roster pagination">
        <span>Per page</span>
        <RosterSelect label="Employees per page" value={size} onChange={size => update({ size })}>
          <option value="all">All</option>
          {[5, 10, 20].map(count => <option key={count}>{count}</option>)}
        </RosterSelect>
        <button type="button" aria-label="Previous roster page" disabled={!page}
          onClick={() => update({ page: page - 1 })}><ChevronLeft/></button>
        <span aria-live="polite" aria-atomic="true">Page {page + 1} of {pages}</span>
        <button type="button" aria-label="Next roster page" disabled={page + 1 === pages}
          onClick={() => update({ page: page + 1 })}><ChevronRight/></button>
      </div>
    </div>
  </aside>
}

export default function FullOffice({ employees = [], hero, intro }) {
  const headingId = useId()
  const drawerId = useId()
  const root = useRef(null), stage = useRef(null), expand = useRef(null)
  const joystick = useRef({ x: 0, y: 0 })
  const plan = useMemo(() => buildingPlan(employees.map(person => person.department)), [employees])
  const drawer = useRef(null), rosterButton = useRef(null), returnFocus = useRef(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [cameraCommand, setCameraCommand] = useState(null), [camera, setCamera] = useState(overview)
  const floor = useMemo(() => camera.mode === 'level' && plan.stops.filter(room => room.level === camera.level),
    [camera.mode, camera.level, plan])
  const [hovered, setHovered] = useState(null)
  const [points, setPoints] = useState([]), [size, setSize] = useState({ width: 0, height: 0 })
  const [fallback, setFallback] = useState(false), [focus, setFocus] = useState(false)
  const [reduce, setReduce] = useState(() => window.matchMedia(motionPreference).matches)
  const [mode, setMode] = useState(reduce ? 'paused' : 'running')
  const [visible, setVisible] = useState(true), [index, setIndex] = useState(0), [chosen, setChosen] = useState(null)
  const [run, setRun] = useState(0)
  const [activeOnly, setActiveOnly] = useState(false)
  const elapsed = useRef(0), progress = useRef(null)
  const steps = useMemo(() => workflow(employees), [employees])
  const finished = index >= steps.length
  const current = steps[index], next = steps[index + 1]
  const selectedId = employees.some(p => p.id === chosen) ? chosen : (current || steps.at(-1))?.owner.id
  const transfer = useMemo(() => current && next && mode !== 'stopped' ? { from: current.owner.id, to: next.owner.id } : null,
    [current, next, mode])
  const running = mode === 'running' && !finished && visible
  const people = useMemo(() => {
    const previous = new Set(steps.slice(0, index).flatMap(s => s.team))
    const pending = new Set(steps.slice(index + 1, index + 3).flatMap(s => s.team))
    const scheduled = new Set(steps.flatMap(s => s.team))
    return employees.map(p => {
      const assigned = current?.team.includes(p.id)
      let status = p.status === 'Active' ? 'Idle' : p.status
      if (assigned) status = mode === 'paused' ? 'Paused' : mode === 'stopped' ? 'Stopped' : 'Active'
      else if (previous.has(p.id)) status = 'Completed'
      else if (pending.has(p.id)) status = 'Pending'
      else if (!scheduled.has(p.id) && status === 'Idle') status = 'Inactive'
      return { ...p, status }
    })
  }, [employees, current, mode, index, steps])
  const byId = useMemo(() => new Map(people.map(p => [p.id, p])), [people])
  const numbers = useMemo(() => new Map(employees.map((p, i) => [p.id, i])), [employees])
  const rooms = useMemo(() => groupByRoom(people), [people])
  const working = people.filter(p => p.status === 'Active').length
  const visibleTeam = useMemo(() => activeOnly ? people.filter(p => p.status === 'Active') : people, [people, activeOnly])
  const only = useMemo(() => activeOnly ? new Set(visibleTeam.map(person => person.id)) : null, [activeOnly, visibleTeam])
  const displayedRooms = useMemo(() => activeOnly ? groupByRoom(visibleTeam) : rooms, [rooms, visibleTeam, activeOnly])
  const displayedId = visibleTeam.some(p => p.id === selectedId) ? selectedId : visibleTeam[0]?.id
  const inspect = useCallback(id => {
    if (activeOnly && !visibleTeam.some(p => p.id === id)) setActiveOnly(false)
    setChosen(id)
  }, [activeOnly, visibleTeam])
  const openInspector = useCallback(id => {
    setHovered(null)
    if (id) inspect(id)
    if (!drawer.current?.open) {
      returnFocus.current = document.activeElement
      drawer.current?.showModal()
      setDrawerOpen(true)
    }
  }, [inspect])
  const closeDrawer = useCallback(() => {
    setDrawerOpen(false)
    const target = returnFocus.current
    if (target === stage.current) (target.querySelector('canvas') || target).focus({ preventScroll: true })
    else if (target?.isConnected && target !== document.body) target.focus({ preventScroll: true })
    else rosterButton.current?.focus({ preventScroll: true })
  }, [])
  const onHover = useCallback(id => {
    if (!drawer.current?.open) setHovered(id)
  }, [])
  const command = useCallback((action, value) => {
    setHovered(null)
    if (['reset', 'walkStart', 'walkStop', 'walkTo', 'freeStart'].includes(action)) {
      setActiveOnly(false)
      setChosen(null)
    }
    setCameraCommand(prev => ({ seq: (prev?.seq || 0) + 1, action, value }))
    if (action === 'freeStart' || action === 'elevator') {
      stage.current?.querySelector('canvas')?.focus({ preventScroll: true })
    }
  }, [])
  const onPlace = useCallback(({ level, room }) => {
    if (room) command('walkTo', room)
    else command('level', level)
  }, [command])
  const person = byId.get(displayedId || selectedId)
  const showDesk = useCallback(() => {
    command('desk', person.id)
    setChosen(person.id)
    returnFocus.current = stage.current
    drawer.current.close()
    stage.current.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [command, person])
  useLayoutEffect(() => {
    if (!focus && (camera.mode === 'tour' || camera.mode === 'walk')) {
      stage.current.parentElement.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
  }, [camera.mode, camera.nearElevator, focus])
  useEffect(() => {
    if (camera.mode !== 'walk') return
    function exitWalk(event) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      command('freeStop')
    }
    document.addEventListener('keydown', exitWalk, true)
    return () => document.removeEventListener('keydown', exitWalk, true)
  }, [camera.mode, command])
  function cameraKeys(event) {
    if (event.defaultPrevented || drawer.current?.open || event.altKey || event.ctrlKey || event.metaKey ||
      event.target.closest('dialog, input, select, textarea, [contenteditable]')) return
    if (event.key === 'Escape') { setHovered(null); return }
    const action = { '-': 'zoomOut', '+': 'zoomIn', '=': 'zoomIn', '[': 'rotateLeft', ']': 'rotateRight', 0: 'reset' }[event.key]
    if (action && !fallback) { event.preventDefault(); command(action) }
  }
  const reportLayout = useCallback(layout => {
    // A paused first frame can arrive before the browser delivers its resize event.
    const bounds = stage.current?.getBoundingClientRect()
    if (bounds?.width && bounds.height) {
      const { width, height } = bounds
      setSize(old => old.width === width && old.height === height ? old : { width, height })
    }
    setPoints(before => before.length === layout.length && before.every((p, i) =>
      p.id === layout[i].id && Math.abs(p.x - layout[i].x) < .025 && Math.abs(p.y - layout[i].y) < .025)
      ? before : layout.map(({ id, x, y }) => ({ id, x, y })))
  }, [])
  const handleFallback = useCallback(value => {
    setFallback(value)
    if (value) { setHovered(null); setCamera(overview) }
  }, [])

  useEffect(() => {
    const query = window.matchMedia(motionPreference)
    const motion = () => { setReduce(query.matches); if (query.matches) setMode('paused') }
    let onScreen = true
    const visibility = () => setVisible(onScreen && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; visibility() })
    observer.observe(root.current)
    visibility()
    query.addEventListener('change', motion)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      query.removeEventListener('change', motion)
    }
  }, [])

  useEffect(() => {
    if (!focus) return
    const prior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    expand.current?.focus({ preventScroll: true })
    function keys(event) {
      if (event.defaultPrevented || root.current.querySelector('dialog[open]')) return
      if (event.key === 'Escape') { setFocus(false); return }
      if (event.key !== 'Tab') return
      const controls = [...root.current.querySelectorAll('button:enabled,[tabindex="0"]')].filter(el => el.getClientRects().length)
      const first = controls[0], last = controls.at(-1)
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', keys)
    return () => {
      document.body.style.overflow = prior
      document.removeEventListener('keydown', keys)
      expand.current?.focus({ preventScroll: true })
    }
  }, [focus])

  useEffect(() => {
    const paint = () => {
      if (progress.current) progress.current.style.width = 100 * Math.min(1, (index + elapsed.current / beatDuration) / (steps.length || 1)) + '%'
    }
    paint()
    if (!running) return
    const started = performance.now() - elapsed.current
    const clock = window.setInterval(() => {
      elapsed.current = performance.now() - started
      if (!reduce) paint()
      if (elapsed.current >= beatDuration) {
        window.clearInterval(clock)
        elapsed.current = 0
        setIndex(i => i + 1)
      }
    }, reduce ? 250 : 80)
    return () => window.clearInterval(clock)
  }, [running, index, steps.length, reduce, run])

  function replay() {
    elapsed.current = 0
    setChosen(null); setIndex(0); setMode('running'); setRun(n => n + 1)
  }
  const ended = finished || mode === 'stopped'
  const action = ended ? 'Replay' : mode === 'running' ? 'Pause' : 'Play'
  const ActionIcon = ended ? RotateCcw : mode === 'running' ? Pause : Play
  const currentOwner = current?.owner
  return <section id="office" ref={root} className={'full-office' + (focus ? ' fo-expanded' : '')}
    onKeyDown={cameraKeys} aria-labelledby={headingId} data-playback={finished ? 'finished' : mode} data-reduced-motion={reduce}
    data-mode={camera.mode} data-level={camera.level} data-room={camera.room}
    data-walkthrough={camera.walkthrough} data-zoom={camera.zoom} data-rotation={camera.rotation}>
    <header className="fo-head">
      <div>
        <div className="fo-eyeline"><span>Simulation</span>Nexora Studio · {plan.levels.length} floors</div>
        <h1 id={headingId}>{hero || 'The whole studio, in motion'}</h1>
        <p>{intro || 'Walk from the main gate to the sky terrace. Select a numbered desk to explore a role.'}</p>
      </div>
      <div className="fo-head-tools">
        <div className="fo-counts"><span><b>{working}</b> active</span><span><b>{people.length}</b> total</span><span><b>{rooms.length}</b> departments</span></div>
      </div>
    </header>
    <div className="fo-grid">
      <div className="fo-theater">
        <div className="fo-toolbar">
          <div className="fo-scope">
            <button type="button" ref={rosterButton} aria-controls={drawerId} aria-expanded={drawerOpen}
              aria-haspopup="dialog" aria-label="Team roster" disabled={!person} onClick={() => openInspector()} title="Team roster">
              <ListTree/><span>Roster</span></button>
            <button type="button" aria-pressed={activeOnly} aria-label={activeOnly ? 'Show everyone' : 'Active only'}
              title={activeOnly ? 'Show everyone' : 'Active only'} onClick={() => setActiveOnly(!activeOnly)}>
              {activeOnly ? <UsersRound/> : <Zap/>}<span>{activeOnly ? 'Show everyone' : 'Active only'}</span></button>
          </div>
          <CameraTools {...{ command, focus, setFocus, expand, stage, plan }} disabled={fallback}
            mode={camera.mode} zoom={camera.zoom}/>
        </div>
        <div className="fo-viewport">
          <div className="fo-stage" ref={stage} tabIndex={-1} data-zoomed={camera.zoom !== 1} onPointerLeave={() => onHover(null)}>
            {fallback ? <FloorPlan {...{ rooms: displayedRooms, selectedId: displayedId, numbers, inspect: openInspector }}/> :
              <SceneBoundary onFallback={handleFallback}>
                <Suspense fallback={<div className="fo-wait" role="status">Preparing the studio…</div>}>
                  <div className="fo-scene"><DepartmentScene employees={people} only={only} selectedId={displayedId} onSelect={openInspector}
                    cameraCommand={cameraCommand} onCameraChange={setCamera} onHover={onHover} zoomed={false}
                    onPlace={onPlace} joystick={joystick} paused={reduce || mode === 'paused' || mode === 'stopped' || !visible}
                    onLayout={reportLayout}
                    onFallback={handleFallback} transfer={transfer}/></div>
                  <SceneBadges {...{ rooms: displayedRooms, byId, numbers, selectedId: displayedId, inspect: openInspector,
                    showSigns: camera.mode === 'building', floor,
                    points, size, hovered, onHover, current, command }}/>
                  <StoreyPicker {...{ plan, command }} level={camera.level} mode={camera.mode}/>
                  {camera.mode === 'walk' && <WalkMap {...{ plan, command, camera, joystick }}/>}
                </Suspense>
              </SceneBoundary>}
            {activeOnly && !visibleTeam.length && <div className="fo-wait fo-inactive" role="status">No active agents · {finished ? 'Complete' : mode === 'paused' ? 'Paused' : 'Stopped'}</div>}
          </div>
          {!fallback && <WalkGuide {...{ camera, plan, command, reduce }}/>}
        </div>
        <div className="fo-playback">
          <div className="fo-step">
            <span>Workshop booking · {finished ? 'Complete' : mode === 'stopped' ? 'Stopped' : mode === 'paused' ? 'Paused' : 'Simulation'} · {Math.min(index + 1, steps.length)} / {steps.length}</span>
            <strong>{finished ? 'All handoffs complete' : current.title}</strong>
            {currentOwner && <button type="button" className="fo-transfer" data-from={transfer?.from} data-to={transfer?.to}
              onClick={() => setChosen(null)} title="Follow the current task"><Crosshair/>{shortName(currentOwner)}
              {transfer && <><ArrowRight/>{shortName(next.owner)}</>}</button>}
          </div>
          <div className="fo-transport">
            <button type="button" className="fo-play" aria-label={action + ' simulation'} disabled={!people.length}
              onClick={() => ended ? replay() : setMode(mode === 'running' ? 'paused' : 'running')}><ActionIcon/>{action}</button>
            <button type="button" title="Next step" aria-label="Next step" disabled={ended}
              onClick={() => { elapsed.current = 0; setIndex(i => i + 1) }}><SkipForward/></button>
            <button type="button" title="Stop simulation" aria-label="Stop simulation" disabled={ended}
              onClick={() => setMode('stopped')}><Square/></button>
            <button type="button" title="Replay from the start" aria-label="Replay from the start" disabled={!people.length}
              onClick={replay}><RotateCcw/></button>
          </div>
          <div className="fo-progress" aria-hidden="true"><i ref={progress}/></div>
        </div>
      </div>
      <Drawer {...{ drawer, drawerId, closeDrawer, showDesk, person, byId, numbers, rooms, inspect, current, mode,
        stageIndex: index, steps, open: drawerOpen }}/>
      <Legend/>
    </div>
    {!focus && <details className="fo-history"><summary>Simulation handoffs · {Math.max(0, Math.min(index, steps.length - 1))} of {Math.max(0, steps.length - 1)}</summary>
      <ol>{steps.slice(0,-1).map((item,i)=><li key={item.title} aria-current={index===i ? 'step' : undefined}>
        <b>{deliverables[i]}</b>
        <span>{shortName(item.owner)} → {shortName(steps[i+1].owner)}</span>
        <small>{i<index?'Completed':i>index?'Pending':mode==='running'?'In progress':mode==='paused'?'Paused':'Stopped'}</small>
      </li>)}</ol></details>}
  </section>
}
