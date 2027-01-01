import assert from 'node:assert/strict'
import test from 'node:test'
import { geoDistance, geoOrthographic } from 'd3-geo'
import { coords, demo, dimensions, timeline, type Leg } from '../src/model'
import { cameraMove, homeView, routeMotion, sceneMotion, screenPath, type Point } from '../src/map/motion'
import { turnback } from '../src/turnback'

const trip = demo()
const first = trip.legs[0]
const pad = (n: number, value: number) => assert.ok(Math.abs(n - value) < 1e-7, n + ' ≠ ' + value)
const near = (a: Point, b: Point) => assert.ok(geoDistance(a, b) < 1e-9, 'coordinates do not coincide')
const short: Leg = {
  ...first,
  mode: 'bike',
  from: { name: '附近甲', lat: 32, lon: 120 },
  to: { name: '附近乙', lat: 32.006, lon: 120.01 },
}

test('Short rides and hikes zoom the geography and the route together at every film ratio', () => {
  for (const ratio of ['16:9', '9:16', '4:5', '1:1'] as const) {
    const { width: w, height: h } = dimensions(ratio, 720)
    const size = w > h ? 312 : h > w ? 318 : 258
    const route = routeMotion(short, w, h, size)
    const { lon, lat, zoom } = route.view
    assert.ok(zoom > 1000)
    const map = geoOrthographic()
      .scale(size * zoom)
      .translate([w / 2, h / 2])
      .rotate([-lon, -lat])
    const path = screenPath(route, (pt) => [...map(pt as Point)!, 1], false)
    for (const [t, place] of [
      [0, short.from],
      [1, short.to],
    ] as const) {
      const marker = path(t)!
      const region = map(coords(place))!
      pad(marker[0], region[0])
      pad(marker[1], region[1])
      assert.ok(marker[0] > 99 && marker[0] < w - 99)
      assert.ok(marker[1] > 160 && marker[1] < h - 100)
    }
    assert.ok(Math.hypot(path(0)![0] - path(1)![0], path(0)![1] - path(1)![1]) > 260)
  }
})

test('GPX jumps do not add playback distance or trace straight connectors between segments', () => {
  const points: Point[] = [
    [0, 0],
    [1, 0],
    [30, 0],
    [31, 0],
  ]
  const route = routeMotion({
    ...first,
    from: { name: 'a', lon: 0, lat: 0 },
    to: { name: 'b', lon: 31, lat: 0 },
    track: { points, breaks: [2], km: 222.39 },
  })
  pad(route.breaks[0], 0.5)
  near(route.path(0.25), [0.5, 0])
  near(route.path(0.75), [30.5, 0])
  assert.ok(route.path(0.49)[0] < 1 && route.path(0.51)[0] > 30)
})

test('Return illustration reaches the chosen turn and returns to the same point without a gap', () => {
  const track = turnback(first.from, first.to)
  const route = routeMotion({ ...first, to: first.from, track })
  assert.equal(track.illustrated, true)
  assert.equal(track.effect, 'turnback')
  assert.equal(route.loop, true)
  assert.equal(route.breaks.length, 0)
  near(track.points[64], coords(first.to))
  near(route.path(0), coords(first.from))
  near(route.path(1), coords(first.from))
  assert.ok(geoDistance(route.path(0.3), route.path(0.7)) > 0)
  assert.ok(track.km > geoDistance(coords(first.from), coords(first.to)) * 6371 * 2)
})

test('Pacific crossings face the date line and stay finite at every camera transition', () => {
  const a = { name: 'west', lon: 179.75, lat: 31 },
    b = { name: 'east', lon: -179.75, lat: 32 }
  const leg = { ...first, from: a, to: b }
  const home = homeView([leg])
  assert.ok(Math.abs(home.lon) > 179.5)
  const v = routeMotion(leg).view
  assert.ok(Math.abs(v.lon) > 179.5)
  const zoomed = { lon: 150, lat: 40, zoom: 5000 }
  for (let j = 0; j <= 100; j++) {
    const pos = cameraMove(zoomed, home, j / 100)
    assert.ok(Object.values(pos).every(Number.isFinite))
    assert.ok(pos.zoom > 0)
  }
  assert.deepEqual(cameraMove(home, zoomed, 0), home)
  assert.deepEqual(cameraMove(home, zoomed, 1), zoomed)
})

test('One movie without intro or outro begins on its route, ends on its destination and holds photos', () => {
  const p = { ...trip, intro: false, outro: false, legs: [{ ...short, photos: ['test', 'test'] }] }
  const t = timeline(p)
  const frame = (s: number) => sceneMotion(t.clips[0], s, homeView(t.legs), [routeMotion(short)], t, true)
  assert.equal(frame(0).progress, 0)
  assert.equal(frame(0).fade, 1)
  assert.equal(frame(0).transition, 1)
  assert.equal(frame(0).photo, 0)
  assert.equal(t.duration, 2)
  for (const s of [0.34, 1.2]) {
    assert.ok(frame(s).progress > 0 && frame(s).progress < 1)
    assert.ok(frame(s).photo > 0 && frame(s).photo < 1)
  }
  assert.equal(frame(t.duration).photo, 1)
  assert.equal(frame(t.duration).progress, 1)
  assert.equal(frame(t.duration).fade, 1)
})

test('A nearby multi-leg project has no discontinuity on the last frame of a transition', () => {
  const t = timeline(trip)
  const home = homeView(t.legs)
  const routes = t.legs.map((l) => routeMotion(l))
  for (const clip of t.clips) {
    for (let frame = 0; frame < clip.length * 30; frame++) {
      const s = sceneMotion(clip, clip.start + frame / 30, home, routes, t, true)
      assert.ok(Object.values(s.view).every(Number.isFinite))
      assert.ok(s.transition >= 0 && s.transition <= 1 && s.progress >= 0 && s.progress <= 1)
    }
  }
})
