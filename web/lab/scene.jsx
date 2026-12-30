// The office scene without the page around it. Development only.
// In the console: go('walkTo', 'cafe'), go('level', 3), state, layout, await track(4000)
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import DepartmentScene from '../src/DepartmentScene.jsx'
import { departmentRoster } from '../src/workforce.mjs'
import catalog from '../src/catalog.json'

const roster = departmentRoster(catalog.roles).map((person, i) => ({ ...person, status: i % 3 ? 'Idle' : 'Active' }))
const joystick = { current: { x: 0, y: 0 } }
window.joystick = joystick.current
window.events = []

function Preview() {
  const [props, setProps] = useState({ selectedId: roster[0].id, only: null, paused: false, transfer: null })
  window.set = next => setProps(old => ({ ...old, ...next }))
  window.go = (action, value) => setProps(old => ({ ...old, cameraCommand: { seq: (old.cameraCommand?.seq || 0) + 1, action, value } }))
  return <DepartmentScene employees={roster} {...props} joystick={joystick}
    onSelect={id => window.events.push(['select', id])} onPlace={place => window.events.push(['place', place])}
    onLayout={value => { window.layout = value }} onCameraChange={value => { window.state = value }} onFallback={value => { window.fallback = value }}/>
}

// Record where the visitor is, a few times a second.
window.track = (ms, every = 250) => new Promise(resolve => {
  const list = [], start = performance.now()
  const timer = setInterval(() => {
    const { mode, level, room, position, riding, shot, playing } = window.state ?? {}
    list.push([Math.round(performance.now() - start), mode, level, room, position && [position.x, position.z, position.heading], riding, shot, playing])
    if (performance.now() - start > ms) { clearInterval(timer); resolve(list.map(item => JSON.stringify(item)).join('\n')) }
  }, every)
})

// Pictures of the 3D view while the page keeps running: await snap(width) gives one JPEG,
// await visit(['cafe', 'ceo']) gives every tour view of those rooms. Use reduced motion, so views change at once.
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const context = HTMLCanvasElement.prototype.getContext
HTMLCanvasElement.prototype.getContext = function (type, options) { return context.call(this, type, type.startsWith('webgl') ? { ...options, preserveDrawingBuffer: true } : options) }
window.snap = (width = 640) => {
  const source = document.querySelector('.fo-stage canvas') ?? document.querySelector('canvas'), copy = document.createElement('canvas')
  copy.width = width
  copy.height = Math.round(width * source.height / source.width)
  copy.getContext('2d').drawImage(source, 0, 0, copy.width, copy.height)
  return copy.toDataURL('image/jpeg', .86)
}
window.visit = async (rooms, width) => {
  const seen = []
  for (const room of rooms) {
    window.go('walkStart', room)
    await pause(260)
    for (let i = 0; i < window.state.shots; i++) {
      if (i) { window.go('walkView', i); await pause(260) }
      const { shot, shots, caption, level } = window.state
      seen.push({ room, level, shot, shots, caption, picture: window.snap(width) })
    }
  }
  return JSON.stringify(seen)
}

// Frames per second and the longest frames during a few seconds.
window.measure = (ms = 2500) => new Promise(resolve => {
  const gaps = []
  let last = performance.now()
  const start = last
  requestAnimationFrame(function next() {
    const now = performance.now()
    gaps.push(now - last)
    last = now
    if (now - start < ms) { requestAnimationFrame(next); return }
    gaps.sort((a, b) => b - a)
    resolve(Math.round(gaps.length / (now - start) * 1000) + ' frames/s, slowest ' + gaps.slice(0, 5).map(Math.round).join(', ') + ' ms')
  })
})

createRoot(document.getElementById('root')).render(<Preview/>)
