import assert from 'node:assert/strict'
import test from 'node:test'
import {
  blank,
  demo,
  dimensions,
  formats,
  maxTripPhotos,
  projectSeconds,
  setClipLengths,
  timeline,
} from '../src/model'
import { cameraMove, homeView, routeMotion, sceneMotion } from '../src/map/motion'
import { albumFrame, cardSlot, shotLayout } from '../src/map/photoLayout'

test('New and pre-setting projects get a two-second default, without changing saved leg values', () => {
  assert.equal(blank().defaultSeconds, 2)
  assert.deepEqual(
    demo().legs.map((l) => l.seconds),
    [2, 2, 2, 2, 2]
  )
  for (const value of [undefined, null, '7', 0, Infinity, 31, NaN]) assert.equal(projectSeconds(value), 2)
  for (const value of [1, 1.5, 2, 4, 7, 30]) assert.equal(projectSeconds(value), value)
  const p = demo()
  p.legs[0].seconds = 4
  assert.equal(timeline(p).clips[1].length, 4)
})

test('Batch duration edits include filtered and hidden entries, preserve old values for undo and optionally keep exceptions', () => {
  const p = demo()
  p.legs[0].seconds = 7
  p.legs[1].hidden = true
  p.year = '2025'
  p.legs[2].start = '2025-01-01'
  p.legs[2].photos = ['first', 'second', 'third']
  p.showQR = true
  p.speed = 1.5
  const old = structuredClone(p)
  const keep = { ...p, ...setClipLengths(p, 4, true) }
  assert.deepEqual(p, old)
  assert.equal(keep.defaultSeconds, 4)
  assert.deepEqual(
    keep.legs.map((l) => l.seconds),
    [7, 4, 4, 4, 4]
  )
  assert.equal(keep.legs[1].hidden, true)
  assert.equal(keep.legs[2].photos, p.legs[2].photos)
  const visible = timeline(keep)
  assert.equal(visible.legs.length, 1)
  assert.equal(visible.clips[1].length, 80 / 30)
  assert.deepEqual(
    visible.clips.filter((c) => !c.leg).map((c) => c.length),
    timeline(p)
      .clips.filter((c) => !c.leg)
      .map((c) => c.length)
  )
  const all = { ...keep, ...setClipLengths(keep, 4) }
  assert.deepEqual(
    all.legs.map((l) => l.seconds),
    [4, 4, 4, 4, 4]
  )
  assert.deepEqual(
    setClipLengths(all, 2).legs.map((l) => l.seconds),
    [2, 2, 2, 2, 2]
  )
  assert.deepEqual(
    keep.legs.map((l) => l.seconds),
    [7, 4, 4, 4, 4]
  )
  assert.equal(setClipLengths(blank(), 9).defaultSeconds, 9)
})

test('A line and its first print launch on the same frame, even after an intro or a camera move', () => {
  for (const seconds of [1, 2, 4, 30])
    for (const speed of [0.5, 1, 1.5, 2]) {
      const p = demo()
      p.legs = p.legs.slice(0, 2).map((l) => ({ ...l, seconds, photos: ['a', 'b', 'c'] }))
      p.speed = speed
      const t = timeline(p)
      const routes = t.legs.map((l) => routeMotion(l))
      const home = homeView(t.legs)
      assert.deepEqual(t.clips, timeline({ ...p, showPhotos: false }).clips)
      for (const clip of t.clips.filter((c) => c.leg)) {
        const seen = new Set<number>()
        const frame = (s: number, photos = true) => sceneMotion(clip, clip.start + s, home, routes, t, photos)
        for (let i = 0; i < Math.round(clip.length * 30); i++) {
          const s = frame(i / 30)
          assert.equal(s.progress > 0, s.photo > 0)
          if (s.photo <= 0) continue
          const card = albumFrame(3, clip.length, s.photo)!
          if (card.phase > 0 && !seen.has(card.index)) {
            assert.ok(s.progress < 1, 'every new print should start while travelling')
            seen.add(card.index)
          }
        }
        assert.deepEqual([...seen], [0, 1, 2])
        assert.equal(frame(clip.length, false).photo, -1)
        assert.equal(frame(clip.length).photo, 1)
      }
    }
})

test('Prints arrive one at a time, stay behind the next one, and reset in threes for legacy projects', () => {
  assert.equal(maxTripPhotos, 3)
  assert.equal(albumFrame(0, 2, 0.5), undefined)
  assert.equal(albumFrame(3, 2, -1), undefined)
  for (const count of [1, 2, 3, 4, 5, 6, 12]) {
    const frames = Array.from({ length: count }, (_, i) => albumFrame(count, 2, (i + 0.8) / count)!)
    assert.deepEqual(
      frames.map((f) => f.index),
      Array.from({ length: count }, (_, i) => i)
    )
    for (const f of frames) {
      assert.equal(f.start, Math.floor(f.index / 3) * 3)
      assert.equal(f.phase, 1)
      assert.ok(f.index - f.start < 3)
    }
    const final = albumFrame(count, 2, 1)!
    assert.equal(final.index, count - 1)
    assert.equal(final.exit, 0)
    assert.equal(final.phase, 1)
    for (const f of [...frames].reverse()) assert.deepEqual(albumFrame(count, 2, (f.index + 0.8) / count), f)
  }
})

test('Tilted prints stay inside the reserved region in all video formats', () => {
  for (const ratio of formats) {
    const { width: w, height: h } = dimensions(ratio, 720)
    const shot = shotLayout(w, h, true)
    const box = shot.album!
    assert.equal(shotLayout(w, h, false).album, undefined)
    if (w > h) assert.ok(shot.x + shot.limits!.dx < box.x - box.w / 2)
    else assert.ok(shot.y + shot.limits!.dy < box.y - box.h / 2)
    for (const aspect of [0.42, 0.75, 1, 1.6, 3.1])
      for (const count of [1, 2, 3]) {
        for (let i = 0; i < count; i++) {
          const card = cardSlot(box, count, i, aspect)
          const dx = (card.w + 2 * card.pad) / 2
          const dy = (card.h + 2.65 * card.pad) / 2
          const s = Math.abs(Math.sin(card.angle)),
            c = Math.cos(card.angle)
          assert.ok(Math.abs(card.x - box.x) + dx * c + dy * s <= box.w / 2)
          assert.ok(Math.abs(card.y - box.y) + dx * s + dy * c <= box.h / 2)
          assert.ok(Math.abs(card.w / card.h - aspect) < 1e-6)
        }
      }
  }
})

test('A small globe for a long flight has no zoom jump on either side of a photo clip', () => {
  const a = { lon: 2, lat: 35, zoom: 1.44 },
    b = { lon: 23, lat: 0, zoom: 0.37 }
  assert.ok(Math.abs(cameraMove(a, b, 0.999999).zoom - b.zoom) < 0.00001)
  assert.ok(Math.abs(cameraMove(b, a, 0.000001).zoom - b.zoom) < 0.00001)
})
