import assert from 'node:assert/strict'
import test from 'node:test'
import { coords, type Leg, type Place, type RepeatStyle } from '../src/model'
import { routeMotion, screenPath, type Projector } from '../src/map/motion'
import { overlaps, type Box } from '../src/map/placement'
import { routeHistory, trail, type RouteHistory } from '../src/map/trails'

const a = { name: 'A', lon: -18, lat: 0 }
const b = { name: 'B', lon: 18, lat: 0 }
const project: Projector = ([lon, lat]) => [400 + lon * 10, 300 - lat * 10, 1]
function trip(from: Place = a, to: Place = b, mode: Leg['mode'] = 'plane'): Leg {
  return { id: from.name, mode, from, to, start: '', end: '', seconds: 3, photos: [], note: '' }
}
function history(legs: Leg[], style?: RepeatStyle) {
  return routeHistory(
    legs,
    legs.map((leg) => routeMotion(leg)),
    style
  )
}

function recording() {
  const labels: string[] = []
  const segments: number[][] = []
  let last = 0,
    strokes = 0
  const ctx = {
    canvas: { width: 1600, height: 1200 },
    getTransform: () => ({ a: 2, d: 2 }),
    globalAlpha: 1,
    save() {},
    restore() {},
    beginPath() {},
    setLineDash() {},
    fill() {},
    arc() {},
    roundRect() {},
    moveTo(x: number) {
      last = x
    },
    lineTo(x: number) {
      segments.push([last, x])
      last = x
    },
    stroke() {
      strokes++
    },
    measureText(text: string) {
      return { width: text.length * 10 }
    },
    fillText(text: string) {
      labels.push(text)
    },
  } as unknown as CanvasRenderingContext2D
  return { ctx, labels, segments, lines: () => strokes / 2 }
}

function badges(h: RouteHistory, completed: number, activeIndex?: number, boxes: Box[] = [], view = project) {
  const { ctx, labels } = recording()
  h.badges(ctx, view, completed, 'red', boxes, activeIndex)
  return labels
}

test('An outbound leg and its return count separately on arrival, including after seeking backwards', () => {
  const legs = [trip(), trip(a, a, 'home'), trip(b, a), trip(a, a, 'stay'), trip()]
  const h = history(legs, 'count')
  assert.equal(h.repeatPreview, 4)
  assert.deepEqual(
    legs.map((_, i) => h.repeated(i)),
    [false, false, true, false, true]
  )
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 2, 5].map((n) => badges(h, n)),
    [[], [], [], ['×2'], ['×2'], ['×3'], [], ['×3']]
  )
  const single = history(legs)
  assert.deepEqual(badges(single, legs.length), [])
  const frame = recording()
  single(frame.ctx, project, legs.length, 'red')
  assert.equal(frame.lines(), 1)
  for (const t of [0, 0.22, 0.5, 1]) {
    const p = single.path(0, project)(t)!,
      q = single.path(2, project)(1 - t)!
    assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-8)
  }
})

test('Air and surface groups stay distinct and an active-only frame shows just its own count', () => {
  const nearB = { ...b, lon: b.lon + 0.0001 }
  const legs = [
    trip(),
    trip(b, a, 'car'),
    trip(b, a, 'ufo'),
    trip(a, b, 'train'),
    trip(a, b, 'bus'),
    trip(a, nearB),
  ]
  const h = history(legs, 'count')
  assert.equal(h.repeatPreview, 4)
  assert.deepEqual(badges(h, 6), ['×2', '×3'])
  assert.deepEqual(badges(h, 3, 2), ['×2'])
  assert.deepEqual(badges(h, 4, 4), ['×2'])
  assert.deepEqual(badges(h, 5, 4), ['×3'])
  assert.deepEqual(badges(h, 6, 5), [])
  assert.deepEqual(badges(h, 6, -1), ['×2', '×3'])
  const frame = recording()
  h(frame.ctx, project, 6, 'red', true)
  assert.equal(frame.lines(), 3)
})

test('Fan lanes grow outward in either direction and overflow reuses the fourth arc', () => {
  const legs = [trip(), trip(b, a), trip(), trip(b, a), trip(), trip(b, a)]
  const h = history(legs, 'lanes')
  assert.equal(h.repeatPreview, 5)
  assert.deepEqual(
    legs.map((_, i) => h.repeated(i)),
    [false, false, false, false, true, true]
  )
  const ys = legs.map((leg, i) => {
    const path = h.path(i, project)
    assert.deepEqual(path(0), project(coords(leg.from)))
    assert.deepEqual(path(1), project(coords(leg.to)))
    assert.deepEqual(path(0.5), history(legs.slice(0, i + 1), 'lanes').path(i, project)(0.5))
    return path(0.5)![1]
  })
  for (let i = 1; i < 4; i++) assert.ok(ys[i] < ys[i - 1] - 8)
  assert.equal(ys[3], ys[4])
  assert.equal(ys[3], ys[5])
  for (const n of [1, 4, 6, 0, 3, 5, 2]) {
    const frame = recording()
    h(frame.ctx, project, n, 'red')
    assert.equal(frame.lines(), Math.min(n, 4))
    assert.deepEqual(badges(h, n), n > 4 ? ['×' + n] : [])
  }
})

test('Recorded tracks and turnbacks retain every path and stops and hidden legs contribute no lines', () => {
  const track: Leg = { ...trip(), track: { points: [coords(a), [0, 6], coords(b)], km: 1 } }
  const loop: Leg = {
    ...trip(a, a),
    track: { points: [coords(a), coords(b), coords(a)], km: 2, illustrated: true, effect: 'turnback' },
  }
  const legs: Leg[] = [
    track,
    track,
    loop,
    loop,
    trip(),
    { ...trip(), hidden: true },
    { ...track, mode: 'home' },
    trip(a, b, 'stay'),
  ]
  for (const style of ['single', 'lanes', 'count'] as const) {
    const h = history(legs, style)
    assert.equal(h.repeatPreview, undefined)
    assert.deepEqual(badges(h, legs.length), [])
    const frame = recording()
    h(frame.ctx, project, legs.length, 'red')
    assert.equal(frame.lines(), 5)
    for (const i of [0, 1, 2, 3]) {
      const raw = routeMotion(legs[i])
      assert.deepEqual(h.path(i, project)(0.45), project(raw.path(0.45)))
      assert.equal(h.repeated(i), false)
    }
  }
})

test('Count tags avoid reserved artwork, respect viewport scale and disappear when occluded', () => {
  const h = history([trip(), trip(b, a)], 'count')
  const reserved: Box[] = [
    { x: 400, y: 190, w: 180, h: 80 },
    { x: 195, y: 290, w: 100, h: 100 },
  ]
  const boxes = [...reserved]
  assert.deepEqual(badges(h, 2, undefined, boxes), ['×2'])
  assert.equal(boxes.length, reserved.length + 1)
  const tag = boxes.at(-1)!
  assert.ok(!reserved.some((r) => overlaps(tag, r, 0)))
  assert.ok(tag.x >= tag.w / 2 && tag.x <= 800 - tag.w / 2 && tag.y >= tag.h / 2 && tag.y <= 600 - tag.h / 2)
  assert.deepEqual(badges(h, 2, undefined, [{ x: 400, y: 300, w: 800, h: 600 }]), [])
  assert.deepEqual(
    badges(h, 2, undefined, [], () => null),
    []
  )
  assert.deepEqual(
    badges(h, 2, undefined, [], () => [400, 300, 0]),
    []
  )
})

test('A flat map cuts both active and historical ink at its seam, even for a short crossing', () => {
  const from = { ...a, lon: 179 },
    to = { ...b, lon: -179 }
  const flat: Projector = Object.assign(([lon]: number[]) => [400 + 2 * lon, 300, 1], { seamWidth: 324 })
  const leg = trip(from, to)
  const route = routeMotion(leg)
  const h = history([leg, trip(to, from)], 'lanes')
  const path = screenPath(route, flat, true)
  assert.ok(Math.abs(path(0.49)![1] - 300) < 1)
  const active = recording(),
    past = recording()
  trail(active.ctx, path, 0.8, 'red', false, route)
  h(past.ctx, flat, 2, 'red')
  for (const frame of [active, past]) {
    assert.ok(frame.segments.some(([x]) => x < 50))
    assert.ok(frame.segments.some(([x]) => x > 750))
    assert.ok(frame.segments.every(([x, y]) => Math.abs(y - x) < 1))
  }
})

test('Lanes keep their spread at the globe rim and return along the same visible arc', () => {
  const rim: Projector = ([lon, lat]) => (lon < 6 ? project([lon, lat]) : null)
  const h = history([trip(), trip(b, a), trip(), trip(b, a), trip()], 'lanes')
  const outbound = h.path(4, rim),
    back = h.path(3, rim)
  assert.equal(outbound(1), null)
  assert.equal(back(0), null)
  assert.ok(h.path(0, rim)(1 / 3)![1] > outbound(1 / 3)![1] + 30)
  for (const t of [0, 0.125, 0.25, 0.5, 0.625]) {
    const p = outbound(t)!,
      q = back(1 - t)!
    assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-8)
  }
  assert.deepEqual(badges(h, 5, undefined, [], rim), ['×5'])
})

test('Air and surface fans expand away from each other with their tags on the outer edges', () => {
  const vehicles = ['plane', 'train'] as const
  const legs = vehicles.flatMap((mode) =>
    Array.from({ length: 5 }, (_, i) => (i % 2 ? trip(b, a, mode) : trip(a, b, mode)))
  )
  const h = history(legs, 'lanes')
  const mid = (index: number) => h.path(index, project)(0.5)![1]
  const boxes: Box[] = []
  assert.deepEqual(badges(h, legs.length, undefined, boxes), ['×5', '×5'])
  const heights = [boxes[0].y, ...[3, 2, 1, 0, 5, 6, 7, 8].map(mid), boxes[1].y]
  for (let i = 1; i < heights.length; i++) assert.ok(heights[i] > heights[i - 1] + 8)
})
