import React, { memo, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowUpDown, Building2, ChevronLeft, ChevronRight, ChevronUp, Compass, DoorOpen, Footprints, MapPin,
  Maximize2, Minimize2, Minus, Pause, Play, Plus, RotateCcw, RotateCw, Route, Scan, Search, Square, X,
} from 'lucide-react'
import { corridor, front, pavilion, rear, shaft, site } from './department-scene/building/program.js'
import './building-controls.css'

const floorName = level => level.id + ' · ' + level.name
const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
const twoDigits = n => String(n).padStart(2, '0')

const RoomDirectory = memo(function RoomDirectory({ plan, command, stage, disabled }) {
  const id = useId(), trigger = useRef(null), dialog = useRef(null), search = useRef(null)
  const [open, setOpen] = useState(false), [query, setQuery] = useState('')
  const term = normalize(query)
  const matches = plan.stops.filter(room => normalize(room.name + ' ' + floorName(plan.levels[room.level])).includes(term))

  useLayoutEffect(() => {
    if (!open) return
    const panel = dialog.current
    // Keep native dialog focus handling, with the panel over the visible part of the scene.
    function position() {
      const rect = stage.current.getBoundingClientRect()
      const top = Math.max(8, Math.min(rect.top + 12, window.innerHeight - 310))
      panel.style.top = top + 'px'
      panel.style.right = Math.max(8, window.innerWidth - rect.right + 12) + 'px'
      panel.style.height = Math.min(550, Math.max(290, rect.bottom - top - 12), window.innerHeight - top - 8) + 'px'
    }
    position()
    panel.showModal()
    search.current.focus({ preventScroll: true })
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position)
    }
  }, [open, stage])

  function visit(room) {
    dialog.current.close()
    command('walkTo', room.id)
  }
  return <>
    <button type="button" className="fo-rooms" aria-haspopup="dialog" aria-expanded={open} aria-controls={id}
      ref={trigger} disabled={disabled} onClick={() => setOpen(true)}><DoorOpen/>Rooms</button>
    <dialog id={id} ref={dialog} className="fo-room-directory" aria-label="Room directory"
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); dialog.current.close() } }}
      onClose={() => { setOpen(false); setQuery(''); trigger.current.focus({ preventScroll: true }) }}
      onClick={event => { if (event.target === dialog.current) dialog.current.close() }}>
      {open && <div>
        <header><h2>Rooms</h2><button type="button" aria-label="Close rooms" onClick={() => dialog.current.close()}><X/></button></header>
        <label><Search/><input ref={search} type="search" aria-label="Search rooms" placeholder="Room or floor" autoComplete="off"
          value={query} onChange={event => setQuery(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && matches.length === 1) visit(matches[0]) }}/></label>
        <div className="fo-room-list">
          {!matches.length && <p role="status">No rooms found. Try another name.</p>}
          {plan.levels.map(level => {
            const rooms = matches.filter(room => room.level === level.index)
            return rooms.length > 0 && <section key={level.id} data-level={level.id}>
              <h3>{floorName(level)}</h3>
              {rooms.map(room => <button key={room.id} type="button" data-camera="walkTo" data-room={room.id}
                onClick={() => visit(room)} style={{ '--room': room.accent }}>
                {room.name}<ChevronRight/></button>)}
            </section>
          })}
        </div>
      </div>}
    </dialog>
  </>
})

function CameraButton({ action, label, icon: Icon, shortcut, disabled, command }) {
  return <button type="button" title={label} aria-label={label} aria-keyshortcuts={shortcut}
    data-camera={action} disabled={disabled} onClick={() => command(action)}><Icon aria-hidden="true"/></button>
}

export const CameraTools = memo(function CameraTools({ zoom, mode, command, disabled, focus, setFocus, expand, stage, plan }) {
  const focusLabel = focus ? 'Exit focus' : 'Focus'
  const touring = mode === 'tour', walking = mode === 'walk'
  const controls = { disabled, command }
  return <>
    <div className="fo-camera" role="group" aria-label="Office camera">
      <CameraButton {...controls} action="zoomOut" label="Zoom out" shortcut="-" icon={Minus}/>
      <output className="fo-zoom" aria-label="Zoom level" aria-live="off">{Math.round(zoom * 100)}%</output>
      <CameraButton {...controls} action="zoomIn" label="Zoom in" shortcut="+" icon={Plus}/>
      <i aria-hidden="true"/>
      <CameraButton {...controls} action="rotateLeft" label="Rotate left" shortcut="[" icon={RotateCcw}/>
      <CameraButton {...controls} action="rotateRight" label="Rotate right" shortcut="]" icon={RotateCw}/>
      <i aria-hidden="true"/>
      <CameraButton {...controls} action="reset" label="Reset view" shortcut="0" icon={Scan}/>
      <button type="button" ref={expand} aria-pressed={focus} title={focusLabel} aria-label={focusLabel}
        onClick={() => setFocus(v => !v)}>{focus ? <Minimize2/> : <Maximize2/>}</button>
    </div>
    <div className="fo-walk">
      <RoomDirectory {...{ plan, command, stage, disabled }}/>
      <button type="button" className="fo-tour" disabled={disabled}
        data-camera={touring ? 'walkStop' : 'walkStart'} aria-label={touring ? 'Stop walkthrough' : 'Start walkthrough'}
        title={touring ? 'Stop walkthrough' : 'Tour the building'} aria-pressed={touring}
        onClick={() => command(touring ? 'walkStop' : 'walkStart')}>
        {touring ? <Square/> : <Route/>}{touring ? 'Stop tour' : 'Walkthrough'}
      </button>
      <button type="button" className="fo-free" disabled={disabled} aria-pressed={walking}
        data-camera={walking ? 'freeStop' : 'freeStart'} onClick={() => command(walking ? 'freeStop' : 'freeStart')}>
        {walking ? <X/> : <Footprints/>}{walking ? 'Exit walk' : 'Walk freely'}
      </button>
    </div>
  </>
})

export const StoreyPicker = memo(function StoreyPicker({ plan, level, mode, command }) {
  const rail = useRef(null)
  const walking = mode === 'walk'
  useLayoutEffect(() => {
    const list = rail.current, selected = list.querySelector('[aria-pressed=true]')
    if (!selected) return
    // Scroll the rail only. The page should stay put as the elevator moves.
    if (list.scrollWidth > list.clientWidth) list.scrollLeft = selected.offsetLeft - (list.clientWidth - selected.offsetWidth) / 2
    if (list.scrollHeight > list.clientHeight) list.scrollTop = selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2
  }, [level, mode])
  return <div className="fo-storeys" data-long={plan.levels.length > 7} ref={rail} role="group" aria-label="Building floors">
    <button type="button" aria-label="Building" aria-pressed={mode === 'building'} onClick={() => command('reset')}>
      <Building2/><span>Building</span>
    </button>
    {plan.levels.slice().reverse().map(floor => {
      const action = walking ? 'elevator' : 'level'
      return <button key={floor.id} type="button" data-camera={action} data-level={floor.id}
        aria-label={(walking ? 'Elevator to ' : 'Floor ') + floorName(floor)}
        aria-pressed={level === floor.index} onClick={() => command(action, floor.index)}>
        {floor.id}<span>{floor.name}</span>
      </button>
    })}
  </div>
})

function rideLabel(plan, riding) {
  return 'Elevator · ' + plan.levels[riding.from].id + ' → ' + plan.levels[riding.to].id
}

export function WalkGuide({ camera, plan, command, reduce }) {
  const { mode, room, caption, riding, nearElevator, playing } = camera
  const index = plan.stops.findIndex(stop => stop.id === room)
  const current = plan.stops[index], floor = plan.levels[camera.level ?? current?.level ?? 0]
  const title = riding ? rideLabel(plan, riding) : current?.name || camera.department || floor.name
  if (mode === 'walk') return <div className="fo-walk-guide">
    <strong aria-live="polite"><MapPin/>{title}</strong>
    {nearElevator && !riding && <div role="group" aria-label="Elevator destinations" className="fo-elevator">
      <ArrowUpDown/>
      {plan.levels.map(level => <button type="button" key={level.id} title={floorName(level)}
        aria-label={'Go to ' + floorName(level)} disabled={level === floor} data-camera="elevator"
        onClick={() => command('elevator', level.index)}>{level.id}</button>)}
    </div>}
    <p><span>W A S D or ↑ ↓ to walk · ← → to turn · Drag to look · Click the floor to go there · Esc to leave</span>
      <span>Use the joystick or tap the floor to walk · Drag to look around</span></p>
  </div>
  if (mode !== 'tour') return null
  return <div className="fo-guide">
    <div className="fo-stops" role="group" aria-label="Walkthrough stops">
      <CameraButton command={command} action="walkPrev" label="Previous stop" icon={ChevronLeft} disabled={index <= 0}/>
      <div aria-live="polite" aria-atomic="true">
        <span>{index < 0 ? 'Tour' : twoDigits(index + 1) + ' / ' + twoDigits(plan.stops.length)} · {floorName(floor)}</span>
        <strong>{title}</strong>
      </div>
      <CameraButton command={command} action="walkNext" label="Next stop" icon={ChevronRight} disabled={index === plan.stops.length - 1}/>
      <CameraButton command={command} action={playing ? 'walkPause' : 'walkPlay'} icon={playing ? Pause : Play}
        disabled={reduce && !playing} label={playing ? 'Pause tour' : reduce ? 'Automatic tour off for reduced motion' : 'Play tour'}/>
    </div>
    <div className="fo-caption">
      {caption && caption !== current?.text && <b>{caption}</b>}
      {!riding && current?.text && <p>{current.text}</p>}
      {camera.shots > 1 && <div className="fo-views" role="group" aria-label="Views of this room">
        {Array.from({ length: camera.shots }, (_, i) => <button type="button" key={i} data-camera="walkView" title={'View ' + (i + 1)}
          aria-label={'View ' + (i + 1) + ' of ' + camera.shots} aria-pressed={i === camera.shot} onClick={() => command('walkView', i)}/>)}
      </div>}
    </div>
  </div>
}

const Joystick = memo(function Joystick({ joystick }) {
  const knob = useRef(null)
  function release() {
    joystick.current = { x: 0, y: 0 }
    if (knob.current) knob.current.style.transform = ''
  }
  useEffect(() => {
    window.addEventListener('blur', release)
    return () => { window.removeEventListener('blur', release); release() }
  }, [joystick])
  function move(event) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const rect = event.currentTarget.getBoundingClientRect()
    const dx = event.clientX - rect.x - rect.width / 2, dy = event.clientY - rect.y - rect.height / 2
    const radius = rect.width * .3, scale = Math.max(radius, Math.hypot(dx, dy))
    joystick.current = { x: dx / scale, y: -dy / scale }
    knob.current.style.transform = `translate(${radius * dx / scale}px, ${radius * dy / scale}px)`
  }
  return <div className="fo-joystick" aria-hidden="true"
    onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); move(event) }}
    onPointerMove={move} onLostPointerCapture={release} onPointerUp={release} onPointerCancel={release}>
    <i ref={knob}/>
  </div>
})

const mapNames = {
  gate: 'Gate', hall: 'Hall', reception: 'Lobby', cafe: 'Café', security: 'Sec.', gallery: 'Gallery',
  workshop: 'Studio', servers: 'Servers', noc: 'Ops', power: 'Power', gaming: 'Games', vr: 'VR',
  lounge: 'Coffee', wellness: 'Fitness', assistant: 'Front', ceo: 'CEO', board: 'Board', executives: 'Exec',
  terrace: 'Terrace', 'dept-engineering': 'Eng.', 'dept-direction': 'Dir.', 'dept-creative': 'Design',
  'dept-assurance': 'QA', 'dept-publishing': 'Launch', 'dept-knowledge': 'Library',
}

// The map uses the same x/z plane as the scene. Extend it to the street when outside.
export function WalkMap({ plan, camera, command, joystick }) {
  const [expanded, setExpanded] = useState(true)
  const level = plan.levels[camera.level ?? 0], pos = camera.position
  const outside = !level.index && Boolean(pos && (pos.z > pavilion.front || pos.z < rear || Math.abs(pos.x) > plan.half))
  const half = outside ? Math.max(site.half, plan.half) : plan.half
  const back = outside ? site.rear : rear
  const end = outside ? site.street + 6 : level.index ? front : pavilion.front
  const width = 2 * half, height = end - back
  const rooms = plan.stops.filter(room => room.level === level.index && Boolean(room.outdoor) === outside)
  // Keep the two entrance labels to either side of the walking path.
  const labelX = room => room.outdoor ? half * (room.id === 'gate' ? .62 : -.62) : room.x
  return <>
    <div className="fo-map" data-outside={outside} role="group" aria-label={'Floor map · ' + floorName(level)}>
      <button type="button" className="fo-map-toggle" aria-expanded={expanded} aria-label={expanded ? 'Hide map' : 'Show map'}
        onClick={() => setExpanded(value => !value)}>
        <Compass/>{expanded && <>{floorName(level)}<ChevronUp/></>}
      </button>
      {expanded && <div className="fo-map-plan">
        <svg aria-hidden="true" viewBox={`${-half} ${back} ${width} ${height}`}>
          <rect x={-plan.half} y={rear} width={plan.half * 2} height={front - rear} rx=".5" fill="#293350"/>
          {!level.roof && <rect x={-plan.half} y={corridor[0]} width={plan.half * 2} height={corridor[1] - corridor[0]} fill="#747a94"/>}
          {outside && <>
            <path d={`M0 ${front} V${site.street}`} stroke="#434d67" strokeWidth={pavilion.half * 2}/>
            <circle cx={site.fountain.x} cy={site.fountain.z} r={site.fountain.radius} fill="#67e8f968"/>
          </>}
          {(outside ? [...level.rooms, ...rooms] : rooms).map(room => <g key={room.id}>
            <rect x={room.x - room.width / 2 + .12} y={room.z - room.depth / 2 + .12}
              width={room.width - .24} height={room.depth - .24} rx=".45" stroke={room.accent} strokeWidth=".16"
              fill={room.accent} fillOpacity={room.id === camera.room ? .48 : .18}/>
            {room.door && !level.roof && <rect x={room.door.x - room.door.width / 2} y={corridor[1] - .25} width={room.door.width} height=".6" fill="#ded7f7"/>}
          </g>)}
          {[-shaft.x, shaft.x].map(x => <rect key={x} x={x - shaft.half} y={shaft.rear}
            width={shaft.half * 2} height={shaft.front - shaft.rear} stroke="#67e8f9" strokeWidth=".3" fill="#0e1428"/>)}
          {rooms.map(room => <text key={room.id} x={labelX(room)} y={room.z} textAnchor="middle" dominantBaseline="middle"
            fontSize={width / (outside ? 17 : 24)} fill="white">{mapNames[room.id] || mapNames[room.type] || room.name.split(' ')[0]}</text>)}
          {pos && <path transform={`translate(${pos.x} ${pos.z}) rotate(${pos.heading}) scale(${width / (outside ? 32 : 42)})`}
            d="M0 -1.65 L1.2 1.2 L0 .65 L-1.2 1.2Z" stroke="#0b1225" strokeWidth=".35" fill="#67e8f9"/>}
        </svg>
        {rooms.map(room => <button type="button" key={room.id} title={room.name} aria-label={'Walk to ' + room.name}
          data-room={room.id} aria-current={camera.room === room.id ? 'location' : undefined}
          style={{ left: (labelX(room) + half) / width * 100 + '%', top: (room.z - back) / height * 100 + '%',
            width: outside ? '38%' : room.width / width * 100 + '%', height: outside ? 44 : room.depth / height * 100 + '%' }}
          onClick={() => command('freeStart', room.id)}/>)}
      </div>}
    </div>
    <Joystick joystick={joystick}/>
  </>
}
