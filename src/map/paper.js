// Adapted from preview.js in lan1177/travel-map (MIT, see LICENSE).
// A local projection per frame keeps interactive and export cameras independent.
import { geoArea, geoBounds, geoContains, geoDistance, geoOrthographic, geoPath, geoTransform } from 'd3-geo'
import landSource from '../../data/ne_110m_land.geojson?raw'
import coastSource from '../../data/ne_110m_coastline.geojson?raw'
import lakesSource from '../../data/ne_110m_lakes.geojson?raw'
import defaults from '../../data/globe-style.json'
import { details } from './details.js'
import { landInk, seaInk } from './terrain.js'

const clamp = (n, low, high) => Math.max(low, Math.min(n, high))
const rad = Math.PI / 180

function loadPolygons(source) {
  const collection = JSON.parse(source)
  for (const { geometry } of collection.features) {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    for (const coordinates of polygons) {
      if (geoArea({ type: 'Polygon', coordinates }) > 2 * Math.PI) coordinates.forEach((ring) => ring.reverse())
    }
  }
  return collection
}

const land = loadPolygons(landSource)
const lakes = loadPolygons(lakesSource)

// Group connected runs by pigment strength. Distance is measured along the
// real coastline, so a dry patch stays on the same headland at every zoom.
function coastBrushRuns(coast) {
  const groups = Array.from({ length: 3 }, () => ({ type: 'MultiLineString', coordinates: [] }))
  for (const feature of coast.features) {
    const lines =
      feature.geometry.type === 'LineString' ? [feature.geometry.coordinates] : feature.geometry.coordinates
    for (const line of lines) {
      const [lon, lat] = line[0]
      const phase = lon * 0.31 + lat * 0.57
      let travel = 0
      let previousTone = -1
      for (let i = 1; i < line.length; i++) {
        const length = geoDistance(line[i - 1], line[i])
        const middle = travel + length / 2
        const pressure = 0.68 * Math.sin(12 * middle + phase) + 0.32 * Math.sin(41 * middle - phase)
        const tone = pressure < -0.3 ? -1 : pressure < 0.18 ? 0 : pressure < 0.6 ? 1 : 2
        if (tone >= 0) {
          const runs = groups[tone].coordinates
          if (previousTone !== tone) runs.push([line[i - 1]])
          runs[runs.length - 1].push(line[i])
        }
        previousTone = tone
        travel += length
      }
    }
  }
  return groups
}

const coastRuns = coastBrushRuns(JSON.parse(coastSource))

// Fixed, near-even anchors on the whole earth, jittered once for a loose rhythm.
let seed = 15717
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const landRegions = land.features.map((shape) => ({ shape, bounds: geoBounds(shape) }))
function onLand(lon, lat) {
  return landRegions.some(({ shape, bounds: [[west, south], [east, north]] }) => {
    if (lat < south || lat > north) return false
    const withinLongitude = west <= east ? lon >= west && lon <= east : lon >= west || lon <= east
    return withinLongitude && geoContains(shape, [lon, lat])
  })
}

function waveFitsAtSea(wave) {
  const [lon, lat] = wave.location
  // Check the pen's tip, centre and tail once in geographic space so a
  // coastal mark doesn't pop in or out as the user rotates the globe.
  const span = wave.width / rad
  return [wave.broken ? -0.89 : -0.53, -0.25, 0, 0.25, wave.twin ? 0.8 : 0.49].every((offset) => {
    const longitude = lon + (offset * span * Math.cos(wave.slope)) / Math.cos(lat * rad)
    return !onLand(((longitude + 540) % 360) - 180, lat - offset * span * Math.sin(wave.slope))
  })
}

function makeWaves(longitudeOffset) {
  return Array.from({ length: 670 }, (_, i) => ({
    location: [
      ((i * 137.508 + longitudeOffset + random() * 6) % 360) - 180,
      Math.asin(1 - (2 * (i + 0.15 + 0.7 * random())) / 670) / rad,
    ],
    width: 0.03 + random() * 0.047,
    bend: 0.12 + random() * 0.15,
    slope: (random() - 0.5) * 0.42,
    twin: random() < 0.28,
    broken: random() < 0.19,
    edge: 0.1 + 0.55 * random(),
  })).filter(waveFitsAtSea)
}

const waves = makeWaves(0)

// The label planner and the painter share the same warped projection. Compute
// stable endpoint poses without rendering a second map or relying on a prior frame.
export function paperView(camera, centerX, centerY, radius) {
  const globe = geoOrthographic().translate([0, 0]).scale(1).precision(0.0018)
  // Lift the orthographic point back onto the visible hemisphere. Its radius
  // depends on its position on the earth, so the profile turns with the coast.
  const sinLon = Math.sin(camera.lon * rad)
  const cosLon = Math.cos(camera.lon * rad)
  const sinLat = Math.sin(camera.lat * rad)
  const cosLat = Math.cos(camera.lat * rad)
  globe.rotate([-camera.lon, -camera.lat])
  // Geographic axes of the approved paper relief, independent of the opening camera.
  const shapeSinLon = Math.sin(112 * rad),
    shapeCosLon = Math.cos(112 * rad)
  const shapeSinLat = Math.sin(35 * rad),
    shapeCosLat = Math.cos(35 * rad)
  function paperPoint(x, y) {
    const depth = Math.sqrt(Math.max(0, 1 - x * x - y * y))
    const meridian = depth * cosLat + y * sinLat
    const east = meridian * cosLon - x * sinLon
    const north = depth * sinLat - y * cosLat
    const across = meridian * sinLon + x * cosLon
    // Shape in geographic coordinates so the ink and the rim turn together.
    const along = east * shapeCosLon + across * shapeSinLon
    const side = across * shapeCosLon - east * shapeSinLon
    const up = north * shapeCosLat - along * shapeSinLat
    const front = along * shapeCosLat + north * shapeSinLat
    // Equal weight on all axes keeps the broad, gently flattened arcs balanced.
    // The asymmetric stroke reverses across the centre, preserving the diameter.
    const shoulders = (defaults.shoulders / 100) * (0.6 - side ** 4 - up ** 4 - front ** 4)
    const heightAdjustment = (defaults.heightRatio / 100 - 1) * up * up
    const relief =
      1 +
      heightAdjustment +
      shoulders +
      (defaults.asymmetry / 100) * side * (3 * up * up - side * side) +
      (defaults.ripple / 100) * Math.sin(5 * north + 2 * east) * Math.cos(3 * across)
    return [centerX + radius * x * relief, centerY + radius * y * relief]
  }
  function project(location) {
    const [lon, lat] = location
    const depth =
      sinLat * Math.sin(lat * rad) + cosLat * Math.cos(lat * rad) * Math.cos((lon - camera.lon) * rad)
    if (depth <= 0) return null
    const [x, y] = paperPoint(...globe(location))
    const t = Math.min(1, depth / 0.16)
    return [x, y, t * t * (3 - 2 * t)]
  }

  return { globe, sinLon, cosLon, sinLat, cosLat, paperPoint, project }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{lon:number,lat:number,zoom:number}} camera
 * @param {number} centerX
 * @param {number} centerY
 * @param {number} radius
 * @param {{ocean:string, land:string, coast:string, wave:string}} palette
 */
export function paperGlobe(ctx, camera, centerX, centerY, radius, palette) {
  const view = { longitude: camera.lon, latitude: camera.lat }
  const style = {
    ...defaults,
    ...palette,
    rimGaps: 21,
    rimWeight: 175,
    rimInk: '#31556a',
    waveInk: palette.wave,
    coastInk: palette.coast,
    coastBaseInk: palette.coast,
  }
  const { globe, sinLon, cosLon, sinLat, cosLat, paperPoint, project } = paperView(
    camera,
    centerX,
    centerY,
    radius
  )
  const warp = geoTransform({
    point(x, y) {
      this.stream.point(...paperPoint(x, y))
    },
  })
  const path = geoPath({ stream: (sink) => globe.stream(warp.stream(sink)) }, ctx)

  function fillGeography(shape, color) {
    ctx.beginPath()
    path(shape)
    ctx.fillStyle = color
    ctx.fill()
  }

  // Sample the deformed horizon. Pigment varies with geographic direction so
  // the gaps move with the land and stay in place when the camera rests.
  const horizon = Array.from({ length: 361 }, (_, degree) => [Math.cos(degree * rad), Math.sin(degree * rad)])
  function drawRim() {
    if (!style.rimWeight) return
    ctx.save()
    ctx.strokeStyle = style.rimInk
    ctx.lineCap = 'round'
    ctx.lineWidth = (clamp(0.68 * Math.sqrt(radius / 174), 0.55, 1.05) * style.rimWeight) / 100
    const baseAlpha = ctx.globalAlpha
    let previous
    for (const [x, y] of horizon) {
      const meridian = y * sinLat
      const u = meridian * cosLon - x * sinLon
      const v = meridian * sinLon + x * cosLon
      const w = -y * cosLat
      const pressure =
        0.56 * Math.sin(26 * u + 11 * v - 9 * w) +
        0.32 * Math.sin(8 * u - 23 * v + 16 * w) +
        0.12 * Math.sin(71 * v + 29 * w)
      const offset = 0.18 + 0.18 * Math.sin(39 * u - 26 * w)
      const point = paperPoint(x, y)
      point[0] += x * offset
      point[1] += y * offset
      if (previous && pressure > (style.rimGaps - 50) / 50) {
        ctx.globalAlpha = baseAlpha * (0.22 + 0.44 * Math.max(0, pressure))
        ctx.beginPath()
        ctx.moveTo(...previous)
        ctx.lineTo(...point)
        ctx.stroke()
      }
      previous = point
    }
    ctx.restore()
  }

  function drawLandEdges() {
    if (!style.coastWeight) return
    // The active path is still the land fill. Keep pigment on the green side,
    // including a hairline at land silhouettes on the horizon.
    ctx.save()
    ctx.clip()
    const unit = (Math.min(3.8, radius / 165) * style.coastWeight) / 100
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.strokeStyle = style.coastBaseInk
    ctx.lineWidth = 0.52 * unit
    ctx.stroke()
    ctx.strokeStyle = style.coastInk
    coastRuns.forEach((runs, tone) => {
      ctx.beginPath()
      path(runs)
      ctx.lineWidth = (0.6 + 0.16 * tone) * unit
      ctx.stroke()
    })
    ctx.restore()
  }

  function drawWaveLayer(layer, limit) {
    for (const [index, wave] of layer.entries()) {
      if ((index * 37) % 100 >= limit) continue
      const [lon, lat] = wave.location
      const z =
        sinLat * Math.sin(lat * rad) + cosLat * Math.cos(lat * rad) * Math.cos((lon - view.longitude) * rad)
      const emergence = clamp((z - wave.edge) / 0.16, 0, 1)
      if (!emergence) continue
      const [x, y] = paperPoint(...globe(wave.location))
      const w = Math.min(520, radius) * wave.width * emergence
      const h = w * wave.bend
      ctx.save()
      ctx.translate(x, y)
      // Project the local east/north axes as well as the anchor. Ink marks
      // turn and foreshorten with their patch of ocean as it approaches the rim.
      const delta = (lon - view.longitude) * rad
      ctx.transform(
        Math.cos(delta),
        -sinLat * Math.sin(delta),
        Math.sin(lat * rad) * Math.sin(delta),
        cosLat * Math.cos(lat * rad) + sinLat * Math.sin(lat * rad) * Math.cos(delta),
        0,
        0
      )
      ctx.rotate(wave.slope)
      ctx.lineWidth = (Math.max(0.35, Math.min(radius, 520) * 0.0043) * emergence * style.waveWeight) / 100
      ctx.beginPath()
      if (wave.broken) {
        ctx.moveTo(-w * 0.89, h * 0.38)
        ctx.lineTo(-w * 0.74, h * 0.12)
      }
      ctx.moveTo(-w * 0.53, h * 0.25)
      ctx.bezierCurveTo(-w * 0.29, -h * 1.4, -w * 0.17, -h, 0.02 * w, -0.15 * h)
      ctx.quadraticCurveTo(w * 0.18, h * 0.86, w * 0.49, -h * 0.27)
      if (wave.twin) ctx.quadraticCurveTo(w * 0.67, -h * 1.1, w * 0.8, -h * 0.4)
      ctx.stroke()
      ctx.restore()
    }
  }

  if (camera.zoom > 4.5) {
    const m = ctx.getTransform()
    const w = ctx.canvas.width / m.a,
      h = ctx.canvas.height / m.d
    const span = Math.hypot(Math.max(w - centerX, centerX), Math.max(h - centerY, centerY))
    const angle = Math.asin(Math.min(0.995, (span + 25) / (radius * 0.87))) / rad
    const nearby = details(((view.longitude + 540) % 360) - 180, view.latitude, angle + 1)
    globe.precision(0.35 / radius).clipAngle(angle)
    ctx.save()
    ctx.fillStyle = style.ocean
    ctx.fillRect(0, 0, w, h)
    seaInk(ctx, w, h, style, 0.7)
    fillGeography(nearby.land, style.land)
    ctx.save()
    ctx.clip('evenodd')
    ctx.lineWidth = 4
    ctx.strokeStyle = style.coastInk
    ctx.stroke()
    landInk(ctx, w, h, style, 0.38)
    ctx.restore()
    fillGeography(nearby.lakes, style.ocean)
    ctx.strokeStyle = style.coastInk
    ctx.lineWidth = 1.45
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,245,.24)'
    ctx.fillRect(0, 0, w, h)
    ctx.restore()
    return project
  }
  ctx.save()
  fillGeography({ type: 'Sphere' }, style.ocean)
  ctx.save()
  ctx.clip()
  fillGeography(land, style.land)
  drawLandEdges()
  fillGeography(lakes, style.ocean)
  ctx.restore()
  drawRim()
  ctx.beginPath()
  path({ type: 'Sphere' })
  ctx.clip()
  ctx.strokeStyle = style.waveInk
  ctx.lineCap = 'round'
  drawWaveLayer(waves, 87)
  const shade = ctx.createRadialGradient(
    centerX - radius * 0.24,
    centerY - radius * 0.3,
    radius * 0.25,
    centerX,
    centerY,
    radius
  )
  shade.addColorStop(0, 'rgba(255,252,227,.14)')
  shade.addColorStop(0.84, 'rgba(255,253,227,.03)')
  shade.addColorStop(1, 'rgba(45,130,143,.085)')
  ctx.fillStyle = shade
  ctx.fillRect(centerX - radius * 1.1, centerY - radius * 1.1, radius * 2.2, radius * 2.2)
  ctx.restore()
  return project
}
