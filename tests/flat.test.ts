import assert from 'node:assert/strict'
import test from 'node:test'
import { geoInterpolate } from 'd3-geo'
import { flatGeometry } from '../src/map/flatGeometry'
import { coords, type Leg } from '../src/model'

const frame = { x: 43, y: 19, w: 960, h: 540 }
const point = (lon: number, lat = 25) => ({ name: 'Island', lon, lat })
function trip(a: number, b: number, extra: Partial<Leg> = {}): Leg {
  return {
    id: 'test',
    mode: 'plane',
    start: '2032-03-10',
    end: '2032-03-10',
    from: point(a),
    to: point(b),
    seconds: 3,
    photos: [],
    note: '',
    ...extra,
  }
}
function crossings(leg: Leg, map: ReturnType<typeof flatGeometry>) {
  const path = geoInterpolate(coords(leg.from), coords(leg.to))
  let x = map.project(path(0))[0]
  let count = 0
  for (let i = 1; i <= 80; i++) {
    const next = map.project(path(i / 80))[0]
    if (Math.abs(next - x) > map.project.seamWidth) count++
    x = next
  }
  return count
}
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, a + ' ≠ ' + b)

test('The entire world fits centred in all four film formats and a short banner', () => {
  for (const [w, h] of [
    [960, 540],
    [540, 960],
    [540, 540],
    [540, 675],
    [1200, 270],
  ]) {
    const { bounds: b, project } = flatGeometry([trip(143, -161)], { ...frame, w, h })
    near(b.x + b.w / 2, frame.x + w / 2)
    near(b.y + b.h / 2, frame.y + h / 2)
    near(Math.max(b.w / w, b.h / h), 1)
    assert.ok(b.w / b.h > 1.9 && b.w / b.h < 1.95)
    for (let lon = -180; lon <= 180; lon += 10)
      for (let lat = -90; lat <= 90; lat += 10) {
        const [x, y, z] = project([lon, lat])
        assert.equal(z, 1)
        assert.ok(x >= b.x - 1e-7 && x <= b.x + b.w + 1e-7)
        assert.ok(y >= b.y - 1e-7 && y <= b.y + b.h + 1e-7)
      }
  }
})

test('Pacific round trips are central and continuous across the original date line', () => {
  const legs = [trip(-121, 123, { from: point(-121, 48) }), trip(123, -121, { to: point(-121, 48) })]
  const map = flatGeometry(legs, frame)
  assert.ok(Math.abs(map.centerLon) > 140)
  for (const leg of legs) {
    assert.equal(crossings(leg, map), 0)
    const u = (map.project(coords(leg.to))[0] - map.bounds.x) / map.bounds.w
    assert.ok(u > 0.24 && u < 0.76)
  }
  const difference = map.project([179.99, 40])[0] - map.project([-179.99, 40])[0]
  assert.ok(Math.abs(difference) < 0.1)
  assert.equal(flatGeometry([...legs].reverse(), frame).centerLon, map.centerLon)
})

test('A flight across the largest empty interval takes priority over pin spacing', () => {
  const flight = trip(10, 150)
  const stops = [trip(-130, -130, { mode: 'home' }), trip(-70, -70, { mode: 'stay' })]
  const map = flatGeometry([flight, ...stops], frame)
  assert.equal(crossings(flight, map), 0)
  const pins = [...stops, trip(10, 10, { mode: 'stay' }), trip(150, 150, { mode: 'stay' })]
  assert.equal(crossings(flight, flatGeometry(pins, frame)), 1)
})

test('A GPX segment break gives a world-spanning loop a safe seam', () => {
  const loop = trip(0, 0, {
    track: {
      points: [
        [0, 23],
        [120, 24],
        [-110, 26],
        [0, 23],
      ],
      breaks: [1],
      km: 20000,
    },
  })
  const map = flatGeometry([loop], frame)
  assert.equal(crossings(trip(0, 120), map), 1)
  assert.equal(crossings(trip(120, -110), map), 0)
  assert.equal(crossings(trip(-110, 0), map), 0)
})

test('Hidden legs and stale home or check-in tracks cannot move the map', () => {
  const clean = flatGeometry([trip(128, 128, { mode: 'home' })], frame)
  for (const mode of ['home', 'stay'] as const) {
    const stale = trip(-40, 128, {
      mode,
      track: {
        points: [
          [-40, 0],
          [75, 5],
          [128, 20],
        ],
        km: 5500,
      },
    })
    const hidden = trip(-10, -65, { hidden: true })
    assert.equal(flatGeometry([stale, hidden], frame).centerLon, clean.centerLon)
    assert.equal(flatGeometry([hidden], frame).centerLon, flatGeometry([], frame).centerLon)
  }
})

test('An unavoidable cut crosses only one arc and can be detected even near the poles', () => {
  const legs = [trip(0, 120), trip(120, 0), trip(120, -120), trip(-120, 0)]
  const map = flatGeometry(legs, frame)
  assert.equal(
    legs.reduce((sum, leg) => sum + crossings(leg, map), 0),
    1
  )
  const seam = map.centerLon + (map.centerLon > 0 ? -180 : 180)
  for (const lat of [-89.99, 0, 89.99]) {
    const a = map.project([seam - 0.01, lat])
    const b = map.project([seam + 0.01, lat])
    assert.ok(Math.abs(a[0] - b[0]) > map.project.seamWidth)
  }
})
