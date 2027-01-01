import assert from 'node:assert/strict'
import test from 'node:test'
import { geoDistance } from 'd3-geo'
import {
  blank,
  coords,
  demo,
  dimensions,
  distance,
  formats,
  isStationary,
  legHeading,
  legMileage,
  modeLabel,
  stats,
  timeline,
  vehicleKey,
  visitedPlaces,
  type Leg,
} from '../src/model'
import { homeView, routeMotion, sceneMotion } from '../src/map/motion'
import { overlaps, placeVisits } from '../src/map/placement'
import { clipSegment, routeHistory } from '../src/map/trails'

const [a, b, c] = demo().legs
const house: Leg = { ...a, id: 'house', mode: 'home', from: a.to }
const newHome: Leg = { ...c, id: 'move', mode: 'home', from: c.to }

test('Home is a one-place entry with its own art and no route, even with stale coordinates or a track', () => {
  const home = { ...house, from: a.from, track: { points: [coords(a.from), coords(a.to)], km: 9000 } }
  assert.ok(isStationary(home.mode))
  assert.ok(isStationary('stay'))
  assert.ok(!isStationary('hike'))
  assert.equal(modeLabel(home.mode), '家')
  assert.equal(legHeading(home), a.to.name)
  assert.equal(vehicleKey(home), 'home')
  assert.equal(legMileage(home), '')
  assert.equal(stats([home]).km, 0)
  assert.equal(stats([home]).places, 1)
  assert.equal(stats([home, b, newHome]).km, distance(b))
  assert.deepEqual(
    visitedPlaces([home, newHome]).map((v) => v.place),
    [a.to, c.to]
  )
  const motion = routeMotion(home)
  assert.deepEqual(motion.path(0), coords(a.to))
  assert.deepEqual(motion.path(1), coords(a.to))
  assert.equal(motion.view.zoom, 24)
  assert.equal(motion.track, false)
  assert.equal(motion.distance, 0)
  assert.equal(motion.loop, false)
})

test('The cover follows first visits in the visible year and respects overrides, homes and excluded stops', () => {
  const p = blank()
  assert.equal(p.introStickers, true)
  assert.equal(p.keepRoutes, true)
  p.year = '2026'
  const hidden = { ...a, hidden: true }
  const outside = { ...a, id: 'other', start: '2025-11-15', end: '2025-11-15' }
  const edited = { ...b, id: 'edited', sticker: '' }
  p.legs = [outside, hidden, house, b, c, newHome, edited]
  const t = timeline(p)
  const visits = t.pages.flatMap((page) => page.visits)
  assert.equal(t.stats.places, 3)
  assert.deepEqual(
    visits.map((v) => v.place),
    [house.to, b.to, c.to]
  )
  assert.deepEqual(
    visits.map((v) => v.arrival),
    [house, edited, newHome]
  )
  assert.equal(t.clips[0].length, 2.5)
  assert.equal(timeline({ ...p, introStickers: false }).pages.length, 0)
  assert.equal(timeline({ ...p, intro: false }).clips[0].id, house.id)
  assert.equal(timeline({ ...p, year: '2020' }).pages.length, 0)
  assert.equal(timeline({ ...p, keepRoutes: false }).stats.km, t.stats.km)
})

test('A global cover brings every stop into view, then starts the first trip from the last camera', () => {
  const legs = [0, 179.95, -179.95, -112, -106, -45, 2, 5, 8, 42, 45, 98, 117, -62].map((lon, i) => {
    const place = { name: 'Place ' + i, lat: ((i % 3) - 1) * 18, lon }
    return { ...house, id: 'home-' + i, from: place, to: place }
  })
  const p = { ...blank(), legs }
  const t = timeline(p),
    home = homeView(legs),
    routes = legs.map((leg) => routeMotion(leg))
  const intro = t.clips[0]
  assert.ok(t.pages.length > 1 && intro.length > 2.5)
  assert.equal(timeline({ ...p, introStickers: false }).clips[0].length, 2.5)
  assert.deepEqual(
    t.pages.flatMap((v) => v.visits.map((entry) => entry.place)),
    legs.map((leg) => leg.to)
  )
  t.pages.forEach((page, index) => {
    const f = sceneMotion(intro, ((index + 0.79) * intro.length) / t.pages.length, home, routes, t, false)
    assert.equal(f.pageIndex, index)
    assert.ok(f.pageTime > 0.7)
    assert.ok(page.visits.length <= 8)
    for (const pin of page.visits) assert.ok(geoDistance([f.view.lon, f.view.lat], coords(pin.place)) < 1.36)
  })
  const start = sceneMotion(t.clips[1], intro.length, home, routes, t, false)
  assert.deepEqual(start.dissolve ?? start.view, t.pages.at(-1)!.view)
  for (let i = 0; i < 160; i++) {
    const f = sceneMotion(intro, (intro.length * i) / 160, home, routes, t, false)
    assert.ok(Object.values(f.view).every(Number.isFinite))
  }
})

test('Eight nearby stickers remain on the page clear of the title at every aspect ratio', () => {
  for (const ratio of formats) {
    const { width: w, height: h } = dimensions(ratio, 720)
    const wide = w / h > 1.32
    const title = wide
      ? { x: 197, y: 123, w: 342, h: 158 }
      : { x: w / 2, y: h > w ? h * 0.125 + 39 : 109, w: 550, h: 168 }
    for (const [x, y] of [
      [w / 2, h / 2],
      [15, h / 2],
      [w - 60, h - 10],
      [w / 2, 180],
    ]) {
      const pins = Array.from({ length: 8 }, (_, i) => ({ x: x + i * 0.003, y, w: 180, h: 130 }))
      const boxes = placeVisits(pins, [title], w, h)
      assert.equal(boxes.length, 8)
      assert.deepEqual(boxes, placeVisits(pins, [title], w, h))
      boxes.forEach((box, i) => {
        assert.ok(!overlaps(box, title, 0))
        assert.ok(box.x >= box.w / 2 && box.x + box.w / 2 <= w)
        assert.ok(box.y >= box.h / 2 && box.y + box.h / 2 <= h)
        for (const other of boxes.slice(0, i)) assert.ok(!overlaps(box, other, 0))
      })
    }
  }
})

test('Long dashed trails are clipped to the viewport during street-level zoom', () => {
  assert.equal(clipSegment([-1e8, 4], [-25, 4], 720, 720), undefined)
  assert.equal(clipSegment([15, 2e8], [24, 2e8], 720, 720), undefined)
  const [left, right] = clipSegment([-1e8, 100], [1e8, 100], 720, 720)!
  assert.ok(Math.abs(left[0] + 12) < 0.0001 && Math.abs(right[0] - 732) < 0.0001)
  assert.deepEqual(clipSegment([40, 120], [90, 130], 720, 720), [
    [40, 120],
    [90, 130],
  ])
})

test('Past ink is seekable, skips homes, and never bridges GPX gaps or the far side of the globe', () => {
  const track = {
    points: [
      [0, 0],
      [1, 0],
      [20, 0],
      [21, 0],
    ] as [number, number][],
    breaks: [2],
    km: 222,
  }
  const one: Leg = { ...b, track }
  const two: Leg = {
    ...c,
    track: {
      points: [
        [30, 0],
        [40, 0],
      ],
      km: 1112,
    },
  }
  const legs = [house, one, newHome, two]
  const motions = legs.map((leg) => routeMotion(leg))
  const pastRoutes = routeHistory(legs, motions)
  const segments: number[][] = []
  let last = 0
  const ctx = {
    canvas: { width: 720, height: 720 },
    getTransform: () => ({ a: 1, d: 1 }),
    save() {},
    restore() {},
    beginPath() {},
    stroke() {},
    moveTo(x: number) {
      last = x
    },
    lineTo(x: number) {
      segments.push([last, x])
      last = x
    },
  } as unknown as CanvasRenderingContext2D
  const draw = (count: number) => {
    segments.length = 0
    pastRoutes(ctx, ([x]) => (x > 33 && x < 37 ? null : [x, 0, 1]), count, 'red')
    return segments.map(([a, b]) => [a, b])
  }
  const initial = draw(3)
  assert.ok(initial.length > 120)
  assert.ok(initial.every(([x, y]) => x < 22 && y < 22 && Math.abs(x - y) < 1))
  const more = draw(4)
  assert.ok(more.some(([x]) => x > 38))
  assert.ok(more.every(([x, y]) => Math.abs(x - y) < 1))
  assert.deepEqual(draw(3), initial)
  assert.deepEqual(draw(1), [])
  assert.deepEqual(draw(0), [])
})

test('A home makes space for its photos only during the photo part of the scene', () => {
  const leg = { ...house, photos: ['portrait', 'landscape'] }
  const p = { ...blank(), legs: [leg], intro: false }
  const frame = (seconds: number, photos: boolean) => {
    const t = timeline({ ...p, showPhotos: photos })
    return sceneMotion(t.clips[0], seconds, homeView([leg]), [routeMotion(leg)], t, photos)
  }
  assert.equal(frame(1, true).album, 0)
  assert.equal(frame(4, true).album, 1)
  assert.equal(frame(6, true).album, 1)
  assert.equal(frame(3.9, false).album, 0)
  assert.equal(frame(3.9, false).photo, -1)
})

test('Repeated and reverse arcs share one stroke, without changing the total distance', () => {
  const reverse = { ...a, id: 'back', from: a.to, to: a.from }
  const again = { ...a, id: 'again' }
  const legs = [a, reverse, again]
  const pastRoutes = routeHistory(
    legs,
    legs.map((l) => routeMotion(l))
  )
  let strokes = 0
  const ctx = {
    canvas: { width: 720, height: 720 },
    getTransform: () => ({ a: 1, d: 1 }),
    save() {},
    restore() {},
    beginPath() {},
    stroke() {
      strokes++
    },
    moveTo() {},
    lineTo() {},
    setLineDash() {},
  } as unknown as CanvasRenderingContext2D
  pastRoutes(ctx, ([x, y]) => [x + 200, y, 1], 3, 'red')
  assert.equal(strokes, 2) // one white border and one coloured stroke
  assert.equal(stats(legs).km, distance(a) * 3)
})
