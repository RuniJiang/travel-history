import assert from 'node:assert/strict'
import test from 'node:test'
import {
  blank,
  clipAt,
  dateRange,
  demo,
  dimensions,
  distance,
  legMileage,
  mileage,
  insertLegs,
  removeLeg,
  stats,
  timeline,
  validDate,
  yearLegs,
} from '../src/model'
import { turnback } from '../src/turnback'

test('Dates respect the civil calendar, local day and leap years', () => {
  assert.equal(validDate('2026-02-29'), false)
  assert.equal(validDate('2024-02-29'), true)
  assert.equal(validDate('2026-04-31'), false)
  assert.equal(validDate('0000-01-01'), false)
  assert.equal(validDate('2026-1-1'), false)
  assert.equal(dateRange({ start: '2026-03-21', end: '2026-03-21' }), '03.21')
  assert.equal(dateRange({ start: '2026-12-31', end: '2027-01-02' }), '2026.12.31 – 2027.01.02')
})

test('Overlapping trips and same-day returns count only once per calendar day', () => {
  const [a, b, c, d] = demo().legs
  const s = stats([
    { ...b, start: '2026-01-04', end: '2026-01-08' },
    { ...a, start: '2026-01-01', end: '2026-01-06' },
    { ...d, start: '2026-01-10', end: '2026-01-10' },
    { ...c, start: '2026-01-04', end: '2026-01-04' },
  ])
  assert.equal(s.days, 9)
  assert.equal(s.count, 4)
  assert.equal(s.places, 5)
})

test('Stable date insertion, filtering and deletion retain unrelated sticker layers', () => {
  const [a, b, c] = demo().legs
  const seed = blank()
  const project = insertLegs(seed, [c, b, a])
  assert.deepEqual(project.legs, [a, b, c])
  const also = { ...b, id: 'also' }
  const next = insertLegs(project, [also])
  assert.deepEqual(next.legs, [a, b, also, c])
  assert.equal(seed.legs.length, 0)
  assert.equal(project.legs.length, 3)
  const layer = { id: 'camera', art: 'camera.webp', x: 0.3, y: 0.3, size: 0.16, angle: 0 }
  next.decorations = [
    { ...layer, scene: b.id },
    { ...layer, id: 'global' },
  ]
  const after = removeLeg(next, b.id)
  assert.deepEqual(
    after.decorations.map((d) => d.id),
    ['global']
  )
  assert.equal(next.decorations.length, 2)
  const later = { ...a, id: 'new', start: '2027-01-01', end: '2027-01-01' }
  assert.equal(insertLegs({ ...after, year: '2026' }, [later]).year, '')
})

test('An excluded stop remains editable but contributes no video, map or stats', () => {
  const p = demo()
  const original = timeline(p)
  assert.equal(original.duration, 16)
  p.legs[1].hidden = true
  assert.equal(yearLegs(p).length, 5)
  const t = timeline(p)
  assert.equal(t.legs.length, 4)
  assert.equal(t.duration, 14)
  assert.equal(
    t.clips.some((c) => c.id === p.legs[1].id),
    false
  )
  assert.equal(clipAt(t, 4.5)?.id, p.legs[2].id)
  assert.equal(clipAt(t, t.duration)?.kind, 'outro')
  for (const leg of p.legs) leg.hidden = true
  assert.deepEqual(timeline(p).clips, [])
  assert.equal(timeline(p).duration, 0)
})

test('Image timing and speed stay aligned to thirty frames per second', () => {
  const p = demo()
  p.legs[0].photos = ['one', 'two']
  p.intro = p.outro = false
  p.speed = 1.5
  const t = timeline(p)
  assert.equal(t.clips[0].length, 40 / 30)
  assert.equal(t.duration, 200 / 30)
  for (const c of t.clips) {
    assert.ok(Math.abs(c.start * 30 - Math.round(c.start * 30)) < 1e-8)
    assert.equal(clipAt(t, c.start), c)
  }
  p.showPhotos = false
  assert.equal(timeline(p).duration, t.duration)
  assert.deepEqual(dimensions('9:16'), { width: 1080, height: 1920 })
  assert.deepEqual(dimensions('4:5', 720), { width: 720, height: 900 })
  assert.deepEqual(dimensions('16:9'), { width: 1920, height: 1080 })
})

test('A stationary stop has no distance readout and cannot contribute stray mileage', () => {
  const p = demo()
  const leg = { ...p.legs[0], mode: 'stay' as const }
  assert.equal(distance(leg), 0)
  assert.equal(legMileage(leg), '')
  assert.equal(mileage(stats([leg]).km), '')
  assert.equal(mileage(0.42), '420 m')
  assert.equal(mileage(12345.678), '12,346 km')
})

test('Illustrated loops and folded flights use the full route even with matching endpoints', () => {
  const [outbound] = demo().legs
  const track = turnback(outbound.from, outbound.to)
  const flight = { ...outbound, to: outbound.from, track }
  assert.ok(track.illustrated)
  assert.ok(distance(flight) > 2 * distance(outbound))
  assert.equal(legMileage(flight), mileage(track.km))
  assert.equal(legMileage({ ...flight, mode: 'car' }), mileage(track.km))
})

test('Visible distances are added before rounding and are filtered by year and visibility', () => {
  const p = demo()
  assert.ok(p.showDistance)
  const [a, b, c, d] = p.legs
  const track = {
    points: [
      [0, 0],
      [0, 0.01],
    ] as [number, number][],
    km: 1.4,
  }
  p.legs = [
    { ...a, track },
    { ...b, track },
    { ...c, hidden: true, track },
    { ...d, start: '2027-01-01', end: '2027-01-01', track },
  ]
  assert.equal(legMileage(p.legs[0]), '1 km')
  assert.equal(mileage(timeline(p).stats.km), '4 km')
  p.year = '2026'
  assert.equal(mileage(timeline(p).stats.km), '3 km')
  p.legs[1].hidden = true
  assert.equal(mileage(timeline(p).stats.km), '1 km')
})
