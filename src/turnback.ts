import { geoDistance, geoInterpolate } from 'd3-geo'
import { coords, type Leg, type Place } from './model'

// A teardrop-shaped return, with distinct outbound and inbound arcs in the
// tangent plane of the great circle. This is an illustration, never a GPS log.
export function turnback(origin: Place, turnAt: Place): NonNullable<Leg['track']> {
  const a = coords(origin),
    b = coords(turnAt)
  const arc = geoInterpolate(a, b)
  const width = Math.min(0.08, geoDistance(a, b) * 0.13)
  const points: [number, number][] = []
  for (let i = 0; i <= 128; i++) {
    if (i === 0 || i === 128) {
      points.push([...a])
      continue
    }
    if (i === 64) {
      points.push([...b])
      continue
    }
    const theta = (i * Math.PI) / 64
    const k = 0.5 - 0.5 * Math.cos(theta)
    const [lon, lat] = arc(k)
    const r = Math.PI / 180
    const [x, y] = arc(k + 0.0005)
    const dir = Math.atan2((y - lat) * r, (((x - lon + 540) % 360) - 180) * r * Math.cos(lat * r))
    const d = width * Math.sin(theta) * (0.36 + 0.64 * k)
    const bearing = -dir
    const outLat = Math.asin(
      Math.sin(lat * r) * Math.cos(d) + Math.cos(lat * r) * Math.sin(d) * Math.cos(bearing)
    )
    const outLon =
      lon * r +
      Math.atan2(
        Math.sin(bearing) * Math.sin(d) * Math.cos(lat * r),
        Math.cos(d) - Math.sin(lat * r) * Math.sin(outLat)
      )
    points.push([((outLon / r + 540) % 360) - 180, outLat / r])
  }
  const km = points.slice(1).reduce((sum, p, i) => sum + geoDistance(points[i], p) * 6371.0088, 0)
  return { points, km, illustrated: true, effect: 'turnback', turnAt }
}
