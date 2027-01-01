import assert from 'node:assert/strict'
import test from 'node:test'
import { blank, repeatStyleFor, timeline, type Leg, type Place } from '../src/model'
import { markerOpacity, markerPlan } from '../src/map/continuity'
import { placeVisits, overlaps } from '../src/map/placement'
import { repeatPlan } from '../src/map/repeats'

const a = { name: 'West', lon: -122, lat: 47 }
const b = { name: 'East', lon: 121, lat: 31 }
const c = { name: 'Port', lon: 139, lat: 35 }
const trip = (id: string, from: Place, to: Place, mode: Leg['mode'] = 'plane'): Leg => ({
  id,
  from,
  to,
  mode,
  seconds: 3,
  start: '2025-01-05',
  end: '2025-01-05',
  photos: [],
  note: '',
})
const art = (p: Place) => p.name + '.webp'
const there = trip('out', a, b)
const back = trip('return', b, a)
const next = trip('again', a, b)
const home = trip('home', a, a, 'home')
const check = trip('check', b, b, 'stay')

test('Out, back and out again never fade or pop the same endpoints at a cut', () => {
  const [first, second, third] = markerPlan([there, back, next], [], art)
  for (const m of first) {
    assert.ok(m.first)
    assert.equal(markerOpacity(m, 1, 0), 1)
    assert.equal(markerOpacity(m, 0, 1), 0)
  }
  for (const m of second) {
    assert.equal(m.first, false)
    assert.equal(m.previous?.place, m.place)
    assert.equal(m.previous?.art, m.art)
    assert.equal(markerOpacity(m, 0, 0), 1)
    assert.equal(markerOpacity(m, 0.3, 0.7), 1)
  }
  for (const m of third) {
    assert.equal(m.first, false)
    assert.equal(markerOpacity(m, 0, 1), 1)
    assert.equal(markerOpacity(m, 1, 0), 0)
  }
})

test('An arrival becomes the next departure with the same illustration, including custom or hidden art', () => {
  for (const sticker of ['custom.webp', '']) {
    const [start, arrival, ret] = markerPlan([home, { ...there, sticker }, back], [], art)
    assert.equal(start.length, 1)
    assert.equal(start[0].art, 'home.webp')
    assert.equal(arrival[0].art, 'home.webp')
    assert.equal(arrival[1].art, sticker)
    assert.equal(ret[0].art, sticker)
    assert.equal(ret[1].art, 'home.webp')
  }
  const rows = markerPlan([there, { ...back, sticker: 'new.webp' }], [], art)
  assert.equal(rows[1][1].art, 'new.webp')
  assert.equal(rows[1][1].previous?.art, 'West.webp')
})

test('Only a shared stop carries across a cut. A later visit skips the arrival bounce', () => {
  const [out, stay, travel, returning] = markerPlan(
    [there, check, trip('go', b, c), trip('next', c, a)],
    [],
    art
  )
  assert.equal(stay.length, 1)
  assert.equal(stay[0].previous, out[1])
  assert.equal(travel[0].previous, stay[0])
  assert.equal(returning[0].previous, travel[1])
  assert.equal(returning[1].first, false)
  assert.equal(returning[1].previous, undefined)
  assert.equal(markerOpacity(out[0], 1, 0.25), 0.25)
  assert.equal(markerOpacity(returning[1], 0.5, 1), 0.5)
  assert.equal(markerPlan([there], [true], art)[0].length, 1)
})

test('New options preserve distance, year selection and timings of excluded journeys', () => {
  const p = blank()
  assert.deepEqual([p.repeatStyle, p.flatMap, p.showQR], ['count', false, false])
  assert.equal(repeatStyleFor('legacy'), 'count')
  assert.equal(repeatStyleFor('lanes'), 'lanes')
  const other = { ...next, id: 'outside', start: '2024-05-09', end: '2024-05-09' }
  const hidden = { ...trip('extra', b, c), hidden: true }
  p.year = '2025'
  p.legs = [other, there, hidden, check, back]
  const usual = timeline(p)
  const flat = timeline({ ...p, flatMap: true, repeatStyle: 'lanes' })
  assert.equal(flat.pages.length, 0)
  assert.deepEqual(flat.visits, usual.visits)
  assert.deepEqual(flat.stats, usual.stats)
  assert.equal(flat.visits.length, 2)
  assert.deepEqual(flat.legs, [there, check, back])
  assert.deepEqual(repeatPlan(flat.legs, 'count').badges, [[0, 2]])
  const pins = markerPlan(flat.legs, [], art)
  assert.equal(pins[1][0].previous, pins[0][1])
})

test('An optional QR has at least three full seconds on screen at every playback speed', () => {
  for (const speed of [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4]) {
    const p = { ...blank(), legs: [there], showQR: true, speed }
    const t = timeline(p)
    assert.equal(t.clips.at(-1)!.kind, 'outro')
    assert.ok(t.clips.at(-1)!.length * 0.81 >= 3)
    assert.equal(timeline({ ...p, outro: false }).clips.at(-1)!.id, 'out')
    assert.equal(timeline({ ...p, legs: [] }).duration, 0)
  }
})

test('A crowded poster keeps dots inside the canvas and leaves the recap and its QR clear', () => {
  const panel = { x: 360, y: 580, w: 640, h: 248 }
  const pins = Array.from({ length: 65 }, (_, i) => ({ x: 360 + i * 0.01, y: 245, w: 110, h: 144 }))
  const boxes = placeVisits(pins, [panel], 720, 720, { cx: 360, cy: 240, corridor: [] })
  assert.equal(boxes.length, pins.length)
  assert.ok(boxes.some((b) => !b.w))
  assert.ok(boxes.some((b) => b.w))
  boxes.forEach((box, i) => {
    assert.ok(!overlaps(box, panel, 1))
    if (!box.w) return
    assert.ok(box.x >= box.w / 2 && box.x <= 720 - box.w / 2)
    assert.ok(box.y >= box.h / 2 && box.y <= 720 - box.h / 2)
    for (const placed of boxes.slice(0, i)) assert.ok(!overlaps(box, placed, 2))
  })
})
