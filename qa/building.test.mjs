import test from 'node:test'
import assert from 'node:assert/strict'
import { buildingPlan, corridor, placeAt, routeBetween, site, wallBlocks } from '../web/src/department-scene/building/program.js'

const teams = ['Direction', 'Engineering', 'Assurance', 'Creative', 'Growth', 'Publishing', 'Knowledge']
const roster = n => Array.from({ length: n }, (_, i) => teams[i % teams.length])

for (const people of [roster(0), roster(1), roster(30), roster(60), Array(40).fill('Engineering')]) {
  test(`Building with ${people.length} people in ${new Set(people).size} departments`, () => {
    const plan = buildingPlan(people)
    for (const items of [plan.levels, plan.rooms, plan.stops]) {
      assert.equal(new Set(items.map(item => item.id)).size, items.length)
    }
    const departments = plan.rooms.filter(room => room.type === 'department')
    assert.deepEqual(departments.map(room => room.name), [...new Set(people)])
    assert.deepEqual(departments.flatMap(room => room.indices).sort((a, b) => a - b), people.map((_, i) => i))
    assert.equal(plan.seats.length, people.length)
    const occupied = new Set()
    const walls = plan.levels.map(level => wallBlocks(plan, level.index))
    for (const [i, name] of people.entries()) {
      const { x, z, room, level } = plan.seats[i]
      const here = placeAt(plan, level, x, z)
      assert.equal(here?.id, room)
      assert.equal(here.name, name)
      assert.ok(here.indices.includes(i))
      assert.ok(!walls[level].some(([cx, cz, w, d]) => Math.abs(x - cx) <= w / 2 && Math.abs(z - cz) <= d / 2),
        `Seat ${i} intersects a wall`)
      occupied.add([level, x, z].join('/'))
    }
    assert.equal(occupied.size, people.length)

    assert.deepEqual(plan.stops.slice(0, 3).map(stop => stop.id), ['gate', 'forecourt', 'hall'])
    assert.equal(plan.stops.at(-1).id, 'terrace')
    assert.deepEqual(new Set(plan.stops.map(s => s.id)), new Set(plan.rooms.map(r => r.id)))
    let from = 'street', level = 0
    for (const stop of plan.stops) {
      const route = routeBetween(plan, from, stop.id)
      assert.ok(route.length, `No route from ${from} to ${stop.id}`)
      for (const leg of route) {
        if (leg.ride) {
          assert.equal(leg.from, level)
          assert.ok(plan.levels[leg.to])
          level = leg.to
        } else {
          assert.equal(leg.level, level)
          assert.ok(leg.points.length && leg.points.every(point => point.length === 3 && point.every(Number.isFinite)))
        }
      }
      assert.equal(level, stop.level)
      const [x, , z] = route.at(-1).points.at(-1)
      assert.equal(placeAt(plan, level, x, z)?.id, stop.id)
      from = stop.id
    }
  })
}

test('Places along the entrance path, in rooms and outside named areas', () => {
  const plan = buildingPlan(teams)
  assert.equal(placeAt(plan, 0, site.walk, site.gate).name, 'Main gate')
  assert.equal(placeAt(plan, 0, 4, 15).name, 'Forecourt')
  assert.equal(placeAt(plan, 0, 0, 8).name, 'Grand hall')
  for (const room of plan.levels.flatMap(level => level.rooms)) {
    assert.equal(placeAt(plan, room.level, room.x, room.z).id, room.id)
  }
  assert.equal(placeAt(plan, 1, 8, (corridor[0] + corridor[1]) / 2), null)
  assert.equal(placeAt(plan, -1, 0, 0), null)
})
