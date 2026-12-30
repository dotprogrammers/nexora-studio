// Walk through the real building without a browser: the same rooms, walls, elevators and camera as on the page.
import test from 'node:test'
import assert from 'node:assert/strict'

// Drawing needs a browser. This pen accepts everything and draws nothing.
const pen = new Proxy({}, {
  get: (box, key) => key in box ? box[key] : key === 'measureText' ? text => ({ width: String(text).length * 10 })
    : /Gradient|Pattern/.test(key) ? () => ({ addColorStop() {} }) : () => {},
  set: (box, key, value) => { box[key] = value; return true },
})
globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) }

const code = '../web/src/department-scene/building/'
const THREE = await import('../web/node_modules/three/build/three.module.js')
const { buildingPlan, eye, shaft, site } = await import(code + 'program.js')
const { director } = await import(code + 'director.js')
const { parts } = await import(code + 'parts.js')
const { raise } = await import(code + 'world.js')

const teams = { Direction: 3, Engineering: 6, Assurance: 4, Creative: 4, Growth: 5, Publishing: 4, Knowledge: 3 }
const roster = Object.entries(teams).flatMap(([name, people]) => Array(people).fill(name))
const frame = 1 / 30

function visit(calm = false) {
  const plan = buildingPlan(roster), camera = new THREE.PerspectiveCamera(38, 1.6, .1, 1000)
  const world = raise(new THREE.Scene(), plan, roster.map((_, i) => 'person-' + i), parts)
  const page = { calm, veil: 0 }
  const view = director(camera, world, { calm: () => page.calm, fade: amount => { page.veil = amount } })
  let clock = 0
  view.resize(1280, 800)
  // Let time pass. Stops early when ready() is true.
  function run(seconds, ready = () => false) {
    for (let passed = 0; passed < seconds; passed += frame) {
      view.advance(frame)
      world.lifts.update(clock += frame, frame, world.context)
      view.dress()
      if (ready()) return true
    }
    return false
  }
  return { plan, world, view, page, camera, run, settled: () => run(60, () => !view.busy), floor: () => camera.position.y - eye }
}

test('The guided walkthrough visits every room on foot and by elevator', () => {
  const { plan, world, view, camera, page, run } = visit()
  view.command('walkStart')
  const seen = [], rides = [], before = camera.position.clone()
  let longest = 0, blocked = 0, covered = true
  const finished = run(1500, () => {
    const { room, shot, shots, riding, playing, caption } = view.state()
    if (!view.busy && seen.at(-1) !== room + '/' + shot) { seen.push(room + '/' + shot); assert.ok(caption && shots > 1, room) }
    if (riding && rides.at(-1) !== riding.to) rides.push(riding.to)
    // The tour begins with a flight to the gate. After that, nobody walks or rides faster than this.
    if (seen.length && !page.veil && !covered) longest = Math.max(longest, before.distanceTo(camera.position))
    // On foot, nothing solid may be in the way.
    const { x, z } = camera.position, shaftHere = Math.abs(Math.abs(x) - shaft.x) < shaft.half + .4 && z > shaft.rear - .4
    if (!page.veil && !riding && !shaftHere && !world.area(view.level).clear([x, z], [x, z], .2)) blocked++
    covered = page.veil > 0
    before.copy(camera.position)
    return !playing && !view.busy
  })
  assert.ok(finished, 'The tour never ended')
  const views = plan.stops.flatMap(({ id, type }) => {
    const { tour } = parts.rooms[type]
    return (typeof tour === 'function' ? tour(plan.stops.find(stop => stop.id === id)) : tour).map((_, i) => id + '/' + i)
  })
  assert.deepEqual(seen, views)
  assert.deepEqual(rides, plan.levels.slice(1).map(level => level.index))
  assert.ok(longest < .8, `The camera jumped ${longest.toFixed(2)} units`)
  assert.equal(blocked, 0, 'The camera went through something solid')
})

test('Every room opens on the storey it belongs to', () => {
  const { plan, world, view, camera, settled, floor } = visit()
  for (const command of ['walkStart', 'freeStart']) for (const room of plan.stops) {
    assert.ok(view.command(command, room.id))
    assert.ok(settled())
    assert.equal(view.place?.id, room.id)
    assert.equal(view.level, room.level)
    const { x, z } = camera.position
    assert.ok(world.area(room.level).clear([x, z], [x, z]), room.id)
    assert.ok(Math.abs(floor() - plan.levels[room.level].y) < .7, room.id)
  }
})

test('Holding a key through an elevator arrival keeps the visitor on the new storey', () => {
  for (const to of [3, 5]) {
    const { plan, view, run, floor } = visit()
    view.command('level', 1)
    view.command('freeStart')
    run(3)
    assert.ok(view.command('elevator', to))
    assert.ok(run(40, () => view.state().riding))
    view.input.y = 1
    assert.ok(run(40, () => !view.state().riding))
    run(3)
    view.input.y = 0
    run(1)
    assert.equal(view.level, to)
    assert.ok(Math.abs(floor() - plan.levels[to].y) < .05, 'The visitor left the floor')
  }
})

test('An elevator that nobody takes goes back to work', () => {
  const { world, view, run } = visit()
  const { visitor } = world.lifts, moves = () => run(30, () => visitor.moving)
  view.command('freeStart', 'reception')
  run(2)
  assert.ok(view.command('elevator', 4))
  run(.5)
  view.input.x = 1
  run(1)
  view.input.x = 0
  assert.equal(view.state().riding, null)
  assert.ok(run(4, () => !visitor.moving) && moves(), 'The elevator waits forever')
})

test('A tap on the floor never leaves the picture dark', () => {
  const { view, page, camera, run, settled } = visit()
  view.command('freeStart', 'hall')
  assert.ok(settled())
  view.command('freeStart', 'cafe')
  // The old room is still in the picture: a tap cannot mean a place in the new one.
  assert.ok(run(1, () => page.veil > .2))
  assert.equal(view.walkTowards(0, 0), false)
  assert.ok(run(1, () => page.veil > 0 && page.veil < .8 && view.place?.id === 'cafe'))
  const { x, z } = camera.position
  assert.ok(view.walkTowards(x + .5, z))
  assert.equal(page.veil, 0)
  assert.ok(settled())
})

test('With reduced motion, a tap moves the picture at once', () => {
  const { view, camera, page } = visit(true)
  view.command('freeStart')
  const { x, z } = camera.position
  assert.ok(view.walkTowards(x, z - 3))
  assert.ok(Math.abs(camera.position.z - z + 3) < .01)
  assert.equal(view.busy, false)
  assert.equal(page.veil, 0)
})

test('A walk ends where the map ends', () => {
  const { world, view, camera, settled } = visit()
  view.command('freeStart')
  assert.ok(settled())
  assert.ok(view.walkTowards(site.walk, site.street + 60))
  assert.ok(settled())
  const { x, z } = camera.position, [nextX, nextZ] = world.area(0).stride(x, z, 0, 0)
  assert.ok(Math.hypot(nextX - x, nextZ - z) < .001, 'The next step would jump')
})
