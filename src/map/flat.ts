import { geoArea, geoPath, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo'
import type { FeatureCollection, Polygon } from 'geojson'
import landSource from '../../data/ne_110m_land.geojson?raw'
import coastSource from '../../data/ne_110m_coastline.geojson?raw'
import lakesSource from '../../data/ne_110m_lakes.geojson?raw'
import type { Leg, palettes, Theme } from '../model'
import type { Ctx } from './ink'
import { seaInk, landInk } from './terrain.js'
import { flatGeometry, world, type MapBounds } from './flatGeometry'

// As in paper.js, orient the supplied Natural Earth polygons for d3's
// spherical winding convention before cutting them at the chosen meridian.
function polygons(raw: string) {
  const shapes: FeatureCollection<Polygon> = JSON.parse(raw)
  for (const { geometry } of shapes.features) {
    if (geoArea(geometry) > 2 * Math.PI) geometry.coordinates.forEach((ring) => ring.reverse())
  }
  return shapes
}

const land = polygons(landSource)
const lakes = polygons(lakesSource)
const coast: FeatureCollection = JSON.parse(coastSource)

// Build each vector outline only once per layout. Keep the actual coastline
// separate from the fill so the map seam never becomes a line through land.
function outlines(projection: GeoProjection) {
  const path = geoPath(projection)
  function trace(shape: GeoPermissibleObjects) {
    return new Path2D(path(shape) ?? '')
  }
  return { rim: trace(world), land: trace(land), lakes: trace(lakes), coast: trace(coast) }
}

export function createFlatMap(legs: Leg[], box: MapBounds) {
  const { project, bounds, centerLon, projection } = flatGeometry(legs, box)
  let paths: ReturnType<typeof outlines> | undefined
  function draw(ctx: Ctx, palette: (typeof palettes)[Theme]) {
    const { x, y, w, h } = bounds
    if (!(w > 0 && h > 0)) return
    const shape = (paths ??= outlines(projection))
    const unit = w / 1100
    const alpha = ctx.globalAlpha
    const style = { waveInk: palette.wave, coastInk: palette.coast }
    function marks(brush: typeof seaInk, scale: number, strength: number) {
      ctx.save()
      if (brush === landInk) {
        // Keep the little grass and pine motifs north of Antarctica.
        ctx.beginPath()
        ctx.rect(x, y, w, projection([centerLon, -58])![1] - y)
        ctx.clip()
      }
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      brush(ctx, w / scale, h / scale, style, strength)
      ctx.restore()
    }
    function stroke(path: Path2D, color: string, weight: number, pressure: number) {
      ctx.globalAlpha = alpha * pressure
      ctx.strokeStyle = color
      ctx.lineWidth = weight * unit
      ctx.stroke(path)
      ctx.globalAlpha = alpha
    }

    ctx.save()
    ctx.setLineDash([])
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.fillStyle = palette.ocean
    ctx.fill(shape.rim)
    ctx.clip(shape.rim)
    marks(seaInk, 0.62 * unit, 0.86)
    stroke(shape.coast, palette.paper, 4.8, 0.27)
    ctx.fillStyle = palette.land
    ctx.fill(shape.land)
    ctx.save()
    ctx.clip(shape.land)
    marks(landInk, 0.88 * unit, 0.29)
    stroke(shape.coast, palette.coast, 3.1, 0.26)
    ctx.restore()
    stroke(shape.coast, palette.coast, 1.03, 0.94)
    ctx.fillStyle = palette.ocean
    ctx.fill(shape.lakes)
    stroke(shape.lakes, palette.coast, 0.84, 0.86)
    stroke(shape.rim, '#31556a', 2.4, 0.43)
    ctx.restore()
  }
  return { project, draw, bounds, centerLon }
}
