import { geoNaturalEarth1, geoPath } from 'd3-geo'
import { isStationary, type Leg } from '../model'
import type { Projector } from './motion'

export type MapBounds = { x: number; y: number; w: number; h: number }
export const world = { type: 'Sphere' } as const

const circle = (lon: number) => ((lon % 360) + 360) % 360

// Great-circle arcs progress monotonically in longitude along the shorter
// interval. Sweep their endpoints to count cuts exactly, including narrow GPS
// tracks, without letting the sampling frequency of one route bias the centre.
function centralMeridian(legs: Leg[]) {
  const changes = new Map<number, number>()
  let cuts = 0
  function mark(value: number, delta = 0) {
    const lon = circle(value)
    changes.set(lon, (changes.get(lon) ?? 0) + delta)
  }
  function arc(a: number, b: number) {
    const difference = circle(b - a)
    if (!difference) return
    const forward = difference < 180 || (difference === 180 && b > a)
    const [west, east] = forward ? [a, b] : [b, a]
    mark(west, 1)
    mark(east, -1)
    if (circle(west) > circle(east)) cuts++
  }
  for (const leg of legs) {
    if (leg.hidden) continue
    const to = leg.to.lon
    mark(to)
    if (isStationary(leg.mode)) continue
    const from = leg.from.lon
    mark(from)
    if (!leg.track?.points.length) {
      arc(from, to)
      continue
    }
    const gaps = new Set(leg.track.breaks)
    leg.track.points.forEach(([lon], i, points) => {
      mark(lon)
      if (i && !gaps.has(i)) arc(points[i - 1][0], lon)
    })
  }

  // First minimise actual cuts, then maximise breathing room on both sides.
  // For large gaps we can move slightly off the midpoint to keep the edge in
  // the Pacific, Atlantic, or Indian Ocean instead of splitting a continent.
  const longitudes = [...changes.keys()].sort((a, b) => a - b)
  let bestCuts = Infinity,
    bestRoom = -Infinity,
    seam = 180
  longitudes.forEach((a, i) => {
    cuts += changes.get(a)!
    if (cuts > bestCuts) return
    const end = longitudes[i + 1] ?? longitudes[0] + 360
    const half = (end - a) / 2
    const middle = a + half
    function consider(lon: number, bonus: number) {
      const delta = circle(lon - middle + 180) - 180
      const room = half - Math.abs(delta) + Math.min(bonus, half * 0.28)
      if (cuts < bestCuts || room > bestRoom) {
        bestCuts = cuts
        bestRoom = room
        seam = lon
      }
    }
    consider(middle, 0)
    consider(-170, 34)
    consider(-27, 34)
    consider(164, 25)
    consider(64, 18)
  })
  return circle(seam) - 180
}

export function flatGeometry(legs: Leg[], box: MapBounds) {
  const centerLon = centralMeridian(legs)
  const projection = geoNaturalEarth1()
    .rotate([-centerLon, 0])
    .precision(0.16)
    .fitExtent(
      [
        [box.x, box.y],
        [box.x + box.w, box.y + box.h],
      ],
      world
    )
  const [[x, y], [right, bottom]] = geoPath(projection).bounds(world)
  const bounds = { x, y, w: right - x, h: bottom - y }
  const project = Object.assign(
    (p: number[]): [number, number, 1] => {
      const [px, py] = projection([p[0], p[1]])!
      return [px, py, 1]
    },
    // Even at the poles the Natural Earth outline spans 55% of its width.
    { seamWidth: bounds.w * 0.45 }
  ) satisfies Projector & { seamWidth: number }
  return { bounds, centerLon, project, projection }
}
