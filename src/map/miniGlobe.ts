import { palettes, type Project } from '../model'
import { paper, type Ctx } from './ink'
import { locatorView, type Motion } from './motion'
import { paperGlobe } from './paper.js'
import type { Box } from './placement'
import { trail, type RouteHistory } from './trails'

// This is a separate, north-up projection. It never inherits the main map's
// magnification, photo offsets, lighting effects or crossfade.
export function miniGlobe(p: Project, routes: Motion[], history: RouteHistory) {
  const palette = palettes[p.theme]
  let canvas: HTMLCanvasElement | undefined
  let cached = ''
  let project: ReturnType<typeof paperGlobe>

  return function draw(ctx: Ctx, box: Box, index: number, progress: number, transition: number) {
    const route = routes[index]
    const camera = locatorView(routes, index, progress, transition)
    const scale = ctx.getTransform().a
    const radius = box.w / 2
    const side = box.w + 32
    const mid = side / 2
    const count = p.keepRoutes ? index : 0
    const key = [camera.lon, camera.lat, side, scale, count].join('/')
    canvas ??= document.createElement('canvas')
    if (cached !== key) {
      const pixels = Math.round(side * scale)
      if (canvas.width !== pixels || canvas.height !== pixels) canvas.width = canvas.height = pixels
      const c = canvas.getContext('2d')!
      c.setTransform(pixels / side, 0, 0, pixels / side, 0, 0)
      c.clearRect(0, 0, side, side)
      c.save()
      c.shadowColor = '#293d453d'
      c.shadowBlur = 9 * scale
      c.shadowOffsetY = 4 * scale
      c.beginPath()
      c.arc(mid, mid, radius, 0, Math.PI * 2)
      c.fillStyle = paper
      c.fill()
      c.restore()
      c.lineCap = 'round'
      c.lineJoin = 'round'
      project = paperGlobe(c, camera, mid, mid, radius - 8, palette)
      if (count) history(c, project, count, palette.route, true)
      cached = key
    }
    ctx.save()
    ctx.translate(box.x - mid, box.y - mid)
    ctx.drawImage(canvas, 0, 0, side, side)
    // Use the geographic position on the track, not the screen-space bend
    // added to separate overlapping arcs on the large map.
    const path = (v: number) => project(route.path(v))
    const pos = path(progress)
    if (route.distance && (!p.keepRoutes || !history.repeated(index)))
      trail(ctx, path, progress, palette.route, false, route, false, 'inset')
    if (pos) {
      const [x, y] = pos
      ctx.fillStyle = palette.route + '38'
      ctx.beginPath()
      ctx.arc(x, y, 13, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(x, y, 7.7, 0, Math.PI * 2)
      ctx.fillStyle = palette.route
      ctx.fill()
      ctx.strokeStyle = paper
      ctx.lineWidth = 2.9
      ctx.stroke()
    }
    ctx.restore()
  }
}
