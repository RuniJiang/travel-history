// Natural Earth 1:10m is bundled with the editor. Keep distant coastlines coarse
// for spherical clipping, and visit the detailed points only inside the camera.
import data from '../../data/ne_10m.bin?url&inline'

const deg = Math.PI / 180
function bounds(points, start, end) {
  let west = 180,
    east = -180,
    south = 90,
    north = -90
  for (let i = start; i < end; i++) {
    const [x, y] = points[i]
    west = Math.min(x, west)
    east = Math.max(x, east)
    south = Math.min(y, south)
    north = Math.max(y, north)
  }
  return { west, east, south, north }
}

function unpack() {
  const raw = atob(data.slice(data.indexOf(',') + 1))
  let at = 0
  function integer() {
    let value = 0,
      shift = 0,
      next
    do {
      next = raw.charCodeAt(at++)
      value |= (next & 127) << shift
      shift += 7
    } while (next > 127)
    return value
  }
  const delta = () => {
    const n = integer()
    return n & 1 ? -(n + 1) / 2 : n / 2
  }
  function layer() {
    const count = integer()
    return Array.from({ length: count }, () => {
      const size = integer()
      const points = []
      let lon = 0,
        lat = 0,
        area = 0
      for (let j = 0; j < size; j++) {
        lon += delta()
        lat += delta()
        points.push([lon / 10000, lat / 10000])
      }
      points.push(points[0])
      for (let j = 0; j < size; j++)
        area += (points[j + 1][0] - points[j][0]) * (points[j + 1][1] + points[j][1])
      const chunks = []
      for (let j = 0; j < size; j += 36) {
        const end = Math.min(size, j + 36)
        chunks.push({ start: j, end, ...bounds(points, j, end + 1) })
      }
      return { points, chunks, hole: area < 0, ...bounds(points, 0, size) }
    })
  }
  return { land: layer(), lakes: layer().concat(layer()) }
}

let geography
export function details(lon, lat, angle) {
  geography ??= unpack()
  const north = lat + angle,
    south = lat - angle
  const nearPole = north >= 90 || south <= -90
  const half = nearPole ? 180 : Math.asin(Math.min(1, Math.sin(angle * deg) / Math.cos(lat * deg))) / deg
  const west = lon - half,
    east = lon + half
  const visible = (b) =>
    !(b.north < south || b.south > north) &&
    ((b.east >= west && b.west <= east) || b.east >= west + 360 || b.west <= east - 360)
  function crop(source) {
    const coordinates = []
    for (const ring of source) {
      if (!visible(ring)) continue
      let points = ring.points
      if (ring.chunks.length > 3) {
        points = []
        for (const c of ring.chunks) {
          points.push(ring.points[c.start])
          // Retain complete large spans so the coarse segments never cut into the frame.
          if (visible(c) || c.east - c.west > 3 || c.north - c.south > 3)
            for (let i = c.start + 1; i < c.end; i++) points.push(ring.points[i])
        }
        points.push(points[0])
      }
      if (ring.hole) points = points.slice().reverse()
      coordinates.push([points])
    }
    return { type: 'MultiPolygon', coordinates }
  }
  return { land: crop(geography.land), lakes: crop(geography.lakes) }
}
