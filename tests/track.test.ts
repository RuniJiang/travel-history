import test from 'node:test'
import assert from 'node:assert/strict'
import { parseGpx, trackFromSegments } from '../src/track'

test('keeps GPX coordinates in map order and excludes duplicate fixes and recording gaps', () => {
  const track = trackFromSegments([
    [
      { lon: 10, lat: 0 },
      { lon: 11, lat: 0 },
      { lon: 11, lat: 0 },
    ],
    [
      { lon: 179.5, lat: 0 },
      { lon: -179.5, lat: 0 },
    ],
  ])
  assert.deepEqual(track.points, [
    [10, 0],
    [11, 0],
    [179.5, 0],
    [-179.5, 0],
  ])
  assert.deepEqual(track.breaks, [2])
  assert.ok(Math.abs(track.km - 222.39) < 0.01)
  assert.equal(track.start, undefined)
  assert.equal(track.end, undefined)
})

test('dates respect the source timezone, even when a final station is repeated', () => {
  const { start, end } = trackFromSegments([
    [
      { lat: 34, lon: 139, time: '2026-09-06T00:01:25+09:00' },
      { lat: 35, lon: 140, time: '2026-02-31T09:30:00Z' },
      { lat: 35, lon: 140, time: '2026-09-08T23:59:00-04:00' },
    ],
  ])
  assert.equal(start, '2026-09-06')
  assert.equal(end, '2026-09-08')
})

test('preserves full trip distance, a sharp turn and segment ends under the film point limit', () => {
  const dense = Array.from({ length: 10001 }, (_, i) => ({ lon: i / 10000, lat: i === 4523 ? 0.1 : 0 }))
  const track = trackFromSegments([
    dense,
    [
      { lon: 30, lat: 50 },
      { lon: 30, lat: 51 },
    ],
  ])
  assert.equal(track.points.length, 1000)
  assert.equal(
    track.points.some(([, lat]) => lat === 0.1),
    true
  )
  assert.deepEqual(track.points[0], [0, 0])
  assert.deepEqual(track.points.slice(-3), [
    [1, 0],
    [30, 50],
    [30, 51],
  ])
  assert.deepEqual(track.breaks, [998])
  assert.ok(Math.abs(track.km - 244.607) < 0.01)
})

test('rejects invalid or stationary tracks and XML with entity declarations', () => {
  for (const coords of [
    [NaN, 0],
    [181, 30],
    [30, -91],
    [Infinity, 1],
  ]) {
    assert.throws(() => trackFromSegments([[{ lon: coords[0], lat: coords[1] }]]), /经纬度/)
  }
  assert.throws(() => trackFromSegments([]), /轨迹/)
  assert.throws(
    () =>
      trackFromSegments([
        [
          { lat: 0, lon: 0 },
          { lat: 0, lon: 0 },
        ],
      ]),
    /轨迹/
  )
  assert.throws(() => parseGpx('<!DOCTYPE gpx><gpx/>'), /外部引用/)
})
