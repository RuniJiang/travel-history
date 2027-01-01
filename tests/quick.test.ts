import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, clipAt, demo, distance, modeName, timeline, type Leg } from '../src/model'
import { turnback } from '../src/turnback'
import { comparisonTime, exportClock, matchingTime, quickCut, quickSeconds } from '../src/video/quick'

test('Quick recap uses bounded distance timing without slowing an already short leg', () => {
  assert.deepEqual([0, 10, 100, 360, 2875, 10000, 20100].map(quickSeconds), [0.8, 0.8, 1, 1.2, 1.6, 1.8, 1.8])
  for (let km = 1; km <= 20100; km++) assert.ok(quickSeconds(km - 1) <= quickSeconds(km))
  const p = demo()
  p.legs[0].seconds = 1
  assert.ok(quickSeconds(distance(p.legs[0])) > 1)
  assert.equal(quickCut(p).project.legs[0].seconds, 1)
})

test('Track length beats straight-line distance, including loop hikes, rides and turnbacks', () => {
  const p = demo()
  const l = p.legs[0]
  const origin = l.from
  const stop = { ...l, to: origin, mode: 'stay' as const }
  const loop: Leg = {
    ...stop,
    mode: 'bike',
    track: {
      points: [
        [0, 0],
        [1, 1],
        [0, 0],
      ],
      km: 360,
    },
  }
  const flight: Leg = {
    ...l,
    to: origin,
    track: turnback(origin, { ...l.to, sticker: 'data:image/png;base64,x' }),
  }
  const legs: Leg[] = [stop, { ...loop, mode: 'home' }, loop, { ...loop, mode: 'hike' }, flight]
  p.legs = legs.map((v, i) => ({ ...v, id: String(i) }))
  const cut = quickCut(p)
  const moved = cut.project.legs.at(-1)!
  assert.deepEqual(
    cut.timeline.legs.map((l) => l.seconds),
    [0.8, 0.8, 1.2, 1.2, 1.8]
  )
  assert.equal(moved.track!.turnAt!.sticker, undefined)
  assert.equal(moved.track!.points, flight.track!.points)
  assert.equal(moved.track!.effect, 'turnback')
  assert.equal(cut.timeline.stats.km, timeline(p).stats.km)
})

test('Recap hides all trip media, notes, custom captions and effects without editing the source', () => {
  const p = demo()
  const marker = 'HIDDEN_TEST_CONTENT'
  const custom = 'data:image/webp;base64,' + marker
  const leg = p.legs[0]
  Object.assign(leg, {
    photos: [custom, custom],
    sticker: custom,
    note: marker,
    dateLabel: marker,
    transportName: marker,
    effect: 'blossom',
    review: marker,
    from: { ...leg.from, sticker: custom },
    to: { ...leg.to, sticker: custom },
  })
  p.legs[1].sticker = 'kyoto.webp'
  p.legs[2].sticker = ''
  p.legs[3].to = { ...p.legs[3].to, name: 'Chosen place', customName: true }
  p.decorations = [
    { id: 'badge', art: custom, x: 0.8, y: 0.3, size: 0.1, angle: 3 },
    { id: 'overlay', art: 'heart.webp', scene: leg.id, x: 0.5, y: 0.5, size: 0.1, angle: -2 },
  ]
  p.audio = { data: 'test', volume: 0.3, start: 1, name: 'audio' }
  const original = structuredClone(p)
  for (const show of [true, false]) {
    const full = { ...p, showPhotos: show }
    const cut = quickCut(full)
    assert.equal(JSON.stringify(cut).includes(marker), false)
    assert.deepEqual(cut.project.decorations, [])
    assert.equal(cut.project.showPhotos, false)
    assert.equal(cut.project.showWishes, false)
    assert.equal(cut.timeline.stats.photos, 0)
    assert.equal(cut.project.legs[0].effect, undefined)
    assert.equal(cut.project.legs[1].sticker, 'kyoto.webp')
    assert.equal(cut.project.legs[2].sticker, '')
    assert.equal(cut.project.legs[3].to.name, 'Chosen place')
    assert.equal(cut.project.audio, full.audio)
    assert.notEqual(modeName(cut.project.legs[0]), marker)
    assert.equal(timeline(full).stats.photos, 2)
  }
  assert.deepEqual(p, original)
})

test('Year filters, hidden trips and map settings survive export with exactly the same destinations and distances', () => {
  const p = demo()
  p.legs[0].hidden = true
  p.legs[1].start = '2024-01-01'
  p.year = p.legs[2].start.slice(0, 4)
  p.repeatStyle = 'lanes'
  p.flatMap = true
  p.keepRoutes = false
  p.showDistance = false
  p.ratio = '9:16'
  const t = timeline(p)
  const cut = quickCut(p)
  assert.equal(cut.project.legs.length, 3)
  assert.deepEqual(
    cut.timeline.clips.map((c) => c.id),
    t.clips.map((c) => c.id)
  )
  assert.deepEqual(cut.timeline.stats, t.stats)
  assert.deepEqual(
    cut.timeline.visits.map((v) => v.place),
    t.visits.map((v) => v.place)
  )
  for (const key of [
    'ratio',
    'keepRoutes',
    'repeatStyle',
    'flatMap',
    'showDistance',
    'showLabels',
    'year',
    'theme',
    'title',
  ] as const)
    assert.equal(cut.project[key], p[key])
  p.year = '1900'
  assert.equal(quickCut(p).timeline.duration, 0)
})

test('Full and quick cuts share an opening reference clip and export their own frame-aligned clocks', () => {
  const p = demo()
  p.legs = p.legs.slice(0, 3)
  p.legs[1].seconds = 4
  p.legs[1].photos = ['one', 'two', 'three']
  p.legs[2].note = 'A note'
  const full = timeline(p)
  const brief = quickCut(p).timeline
  assert.equal(full.duration, 14)
  assert.equal(brief.clips[0].length, 1.5)
  assert.equal(brief.clips.at(-1)?.length, 2)
  for (const cut of [brief, full]) {
    assert.equal(clipAt(cut, comparisonTime(full, cut, true))?.id, p.legs[1].id)
    assert.equal(clipAt(cut, comparisonTime(full, cut, false))?.id, p.legs[2].id)
  }
  assert.equal(comparisonTime(full, timeline(blank()), true), 0)
  assert.deepEqual([0, 0.8, 4, 7.5, 59.97, 63.75, 3600].map(exportClock), [
    '00:00',
    '00:00.8',
    '00:04',
    '00:07.5',
    '01:00',
    '01:03.8',
    '60:00',
  ])
})

test('Scrubbing a long project keeps the same scene and progress when switching either way', () => {
  const p = demo()
  p.legs = Array.from({ length: 150 }, (_, i) => ({
    ...p.legs[i % p.legs.length],
    id: String(i),
    seconds: (i % 30) + 1,
  }))
  for (const speed of [0.75, 1, 2]) {
    p.speed = speed
    const full = timeline(p)
    const recap = quickCut(p).timeline
    for (const clip of full.clips) {
      for (const progress of [0, 0.17, 0.5, 0.96]) {
        const time = clip.start + clip.length * progress
        const shorter = matchingTime(full, recap, time)
        assert.equal(clipAt(recap, shorter)?.id, clip.id)
        assert.ok(Math.abs(matchingTime(recap, full, shorter) - time) < 1e-8)
      }
    }
    assert.ok(Math.abs(matchingTime(full, recap, full.duration) - recap.duration) < 1e-8)
    assert.equal(matchingTime(full, timeline(blank()), 100), 0)
    assert.equal(matchingTime(timeline(blank()), recap, 0), 0)
  }
})

test('Distance timing respects playback speed, intro and outro switches and a scannable QR hold', () => {
  for (const speed of [0.5, 0.75, 1, 1.25, 1.5, 2]) {
    const p = { ...demo(), speed }
    for (const intro of [true, false])
      for (const outro of [true, false])
        for (const showQR of [true, false]) {
          const source = { ...p, intro, outro, showQR }
          const quick = quickCut(source).timeline
          const full = timeline(source)
          assert.ok(quick.duration <= full.duration)
          assert.equal(
            quick.clips.some((c) => c.kind === 'intro'),
            intro
          )
          assert.equal(
            quick.clips.some((c) => c.kind === 'outro'),
            outro
          )
          if (outro && showQR) {
            assert.ok(quick.clips.at(-1)!.length >= 4)
            assert.equal(quick.clips.at(-1)!.length, full.clips.at(-1)!.length)
          }
          let frames = 0
          for (const c of quick.clips) {
            assert.equal(c.start, frames / 30)
            if (c.leg) assert.equal(c.length, Math.round((c.leg.seconds / speed) * 30) / 30)
            frames += Math.round(c.length * 30)
          }
          assert.equal(quick.duration, frames / 30)
        }
  }
})
