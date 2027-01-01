import { geoDistance, geoInterpolate } from 'd3-geo'
import type { Leg, Place } from '../model'
import type { Point, View } from './motion'

export interface Visit {
  place: Place
  arrival?: Leg
}

export interface IntroPage {
  visits: Visit[]
  view: View
}

const radians = Math.PI / 180
const coords = (p: Place): Point => [p.lon, p.lat]

export function overview(points: Place[]): View {
  // Average in 3D, not longitude. A route over the Pacific should face the date line.
  if (!points.length) return { lon: 114, lat: 28, zoom: 1 }
  let x = 0,
    y = 0,
    z = 0
  for (const p of points) {
    x += Math.cos(p.lat * radians) * Math.cos(p.lon * radians)
    y += Math.cos(p.lat * radians) * Math.sin(p.lon * radians)
    z += Math.sin(p.lat * radians)
  }
  let center: Point =
    Math.hypot(x, y, z) > 0.01
      ? [Math.atan2(y, x) / radians, Math.atan2(z, Math.hypot(x, y)) / radians]
      : coords(points[0])
  // Pull the farthest endpoints inside the horizon when possible.
  for (let i = 0; i < 8; i++) {
    const target = points
      .map((p) => ({ point: coords(p), distance: geoDistance(center, coords(p)) }))
      .sort((a, b) => b.distance - a.distance)[0]
    if (target.distance <= 1.1) break
    center = geoInterpolate(center, target.point)(0.52 * (1 - 1.1 / target.distance))
  }
  return { lon: center[0], lat: center[1], zoom: 1 }
}

// Keep nearby stops together, in first-visit order. Start another view
// before a pin slips behind the globe or labels become too small to read.
export function planIntro(visits: Visit[]): IntroPage[] {
  const pages: IntroPage[] = []
  for (const next of visits) {
    const previous = pages.at(-1)
    if (previous && previous.visits.length < 8) {
      const places = [...previous.visits, next].map((v) => v.place)
      const view = overview(places)
      if (places.every((p) => geoDistance([view.lon, view.lat], coords(p)) < 1.36)) {
        previous.visits.push(next)
        previous.view = view
        continue
      }
    }
    pages.push({ visits: [next], view: overview([next.place]) })
  }
  return pages
}
