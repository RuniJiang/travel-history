import assert from 'node:assert/strict'
import test from 'node:test'
import { geoDistance } from 'd3-geo'
import {
  blank,
  demo,
  dimensions,
  distance,
  distancePositionFor,
  distancePositions,
  formats,
  mileage,
  timeline,
  type Leg,
} from '../src/model'
import { quickCut } from '../src/video/quick'
import { turnback } from '../src/turnback'
import { distanceMeter } from '../src/map/distanceMeter'
import { homeView, locatorView, routeMotion, sceneMotion } from '../src/map/motion'
import { cardSlot, overlayBoxes, shotLayout } from '../src/map/photoLayout'
import { overlaps, type Box } from '../src/map/placement'

const [outbound, local] = demo().legs
const back: Leg = { ...outbound, id: 'back', from: outbound.to, to: outbound.from }
const home: Leg = { ...outbound, id: 'home', mode: 'home', from: outbound.to }

test('The original ticket is the default home of the running total. Mini globe is independent.', () => {
  const p = demo()
  assert.equal(p.distancePosition, 'ticket')
  assert.equal(p.showMiniGlobe, true)
  for (const value of [undefined, '', 'unknown', false]) assert.equal(distancePositionFor(value), 'ticket')
  for (const position of distancePositions)
    for (const globe of [true, false]) {
      const cut = quickCut({ ...p, distancePosition: position, showMiniGlobe: globe })
      assert.equal(distancePositionFor(position), position)
      assert.equal(cut.project.distancePosition, position)
      assert.equal(cut.project.showMiniGlobe, globe)
    }
})

test('A return counts twice, a stop does not move the counter, seeking never accumulates twice', () => {
  const legs: Leg[] = [outbound, home, { ...home, id: 'visit', mode: 'stay' }, back]
  const t = timeline({ ...blank(), legs })
  const { at } = distanceMeter(t)
  const d = distance(outbound)
  assert.equal(at(0, 0).value, 0)
  assert.equal(at(0, 0.5).value, d / 2)
  assert.equal(at(0, 1).value, d)
  for (const index of [1, 2]) for (const progress of [0, 0.4, 1]) assert.equal(at(index, progress).value, d)
  const end = at(3, 1)
  assert.equal(end.value, 2 * d)
  assert.equal(end.text + ' ' + end.unit, mileage(t.stats.km))
  assert.equal(end.fraction, 1)
  assert.equal(at(3, 0.5).fraction, 0.75)
  assert.equal(at(0, 0).value, 0)
  assert.deepEqual(at(3, 1), end)
})

test('Only visible legs count. Unrounded GPX and turnback lengths use playback order, not calendar order.', () => {
  const ride: Leg = {
    ...local,
    id: 'gpx',
    mode: 'bike',
    to: local.from,
    track: {
      km: 3.4,
      points: [
        [1, 2],
        [2, 3],
        [1, 2],
      ],
    },
  }
  const turn: Leg = { ...outbound, id: 'turn', to: outbound.from, track: turnback(outbound.from, outbound.to) }
  const legs = [
    ride,
    { ...turn, hidden: true, id: 'unused' },
    { ...outbound, start: '2020-05-01' },
    { ...ride, id: 'hike', mode: 'hike' as const },
    turn,
  ]
  const p = { ...blank(), year: '2026', legs }
  const t = timeline(p)
  assert.deepEqual(
    t.legs.map((l) => l.id),
    ['gpx', 'hike', 'turn']
  )
  const { at } = distanceMeter(t)
  assert.equal(at(0, 1).text, '3')
  assert.equal(at(1, 1).text, '7')
  assert.deepEqual(at(1, 1), at(2, 0))
  assert.equal(at(2, 0.5).value, 6.8 + turn.track!.km / 2)
  assert.equal(at(2, 1).value, t.stats.km)
  const short = distanceMeter(timeline({ ...p, legs: [{ ...ride, track: { ...ride.track!, km: 0.375 } }] }))
  assert.equal(short.at(0, 0.4).text, '150')
  assert.equal(short.at(0, 1).unit, 'm')
  assert.equal(short.at(0, 1).text, '375')
  assert.equal(distanceMeter(timeline(blank())).at(0, 0).fraction, 0)
})

test('Every rendered frame of full and quick trips follows motion and reaches the exact recap total', () => {
  for (const speed of [0.5, 1, 1.5, 2, 4])
    for (const intro of [true, false]) {
      const p = { ...demo(), intro, speed, legs: [home, outbound, { ...local, seconds: 1 }, back] }
      for (const t of [timeline(p), quickCut(p).timeline]) {
        const motions = t.legs.map((l) => routeMotion(l))
        const camera = homeView(t.legs)
        const { at } = distanceMeter(t)
        let previous = 0
        for (const c of t.clips) {
          if (!c.leg) continue
          let frame = 0
          for (; frame < Math.round(c.length * 30); frame++) {
            const state = sceneMotion(c, c.start + frame / 30, camera, motions, t, true)
            const { value, fraction } = at(c.index, state.progress)
            if (!frame) assert.equal(value, previous)
            assert.ok(value >= previous && fraction >= 0 && fraction <= 1)
            previous = value
          }
          assert.equal(previous, at(c.index, 1).value)
        }
        assert.equal(previous, t.stats.km)
      }
    }
})

function checkAlbum(box: Box) {
  for (const aspect of [0.15, 0.6, 1, 1.6, 3.1, 7])
    for (let n = 1; n <= 3; n++)
      for (let i = 0; i < n; i++) {
        const card = cardSlot(box, n, i, aspect)
        const s = Math.abs(Math.sin(card.angle)),
          c = Math.cos(card.angle)
        const x = card.w / 2 + card.pad,
          y = card.h / 2 + card.pad * 1.325
        assert.ok(Math.abs(card.x - box.x) + x * c + y * s <= box.w / 2)
        assert.ok(Math.abs(card.y - box.y) + x * s + y * c <= box.h / 2)
      }
}

test('The ticket stays put across photo, note, and empty scenes. All overlays reserve separate spaces.', () => {
  for (const ratio of formats)
    for (const position of distancePositions)
      for (const distance of [true, false])
        for (const globe of [true, false]) {
          const { width: w, height: h } = dimensions(ratio, 720)
          const options = { position, distance, globe }
          const base = shotLayout(w, h, false, options)
          for (const photos of [true, false]) {
            const shot = shotLayout(w, h, photos, options, 'A long travel note '.repeat(6))
            assert.deepEqual(shot.heading, base.heading)
            assert.deepEqual(shot.globe, base.globe)
            assert.deepEqual(shot.banner, base.banner)
            assert.equal(!!shot.globe, globe)
            assert.equal(!!shot.banner, position === 'bottom' && distance)
            assert.equal(shot.heading.h > 130, position === 'ticket' && distance)
            const boxes = overlayBoxes(shot)
            for (const [i, box] of boxes.entries()) {
              assert.ok(box.x >= box.w / 2 && box.x + box.w / 2 <= w)
              assert.ok(box.y >= box.h / 2 && box.y + box.h / 2 <= h)
              assert.ok(!boxes.slice(i + 1).some((other) => overlaps(box, other, 4)))
            }
            if (shot.album) checkAlbum(shot.album)
          }
        }
})

test('A location dot stays on the visible hemisphere at the date line, across unrelated stops and on a loop', () => {
  const a = { name: 'A', lon: -179, lat: 6 },
    b = { name: 'B', lon: 178, lat: -4 },
    c = { name: 'C', lon: 0, lat: 0 }
  const legs: Leg[] = [
    { ...outbound, from: a, to: b },
    { ...home, from: c, to: c },
    { ...outbound, from: c, to: a },
    {
      ...local,
      from: a,
      to: a,
      track: {
        km: 352,
        points: [
          [-179, 6],
          [179, 7],
          [-179, 6],
        ],
      },
    },
  ]
  const routes = legs.map((l) => routeMotion(l))
  for (const [i, r] of routes.entries())
    for (let n = 0; n <= 100; n++) {
      const u = n / 100
      const view = locatorView(routes, i, u, Math.min(1, u * 6))
      assert.ok(geoDistance([view.lon, view.lat], r.path(u)) < 1.13)
      assert.equal(view.zoom, 1)
    }
})
