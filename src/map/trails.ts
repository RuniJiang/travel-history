import { coords, isStationary, type Leg } from '../model'
import type { Ctx } from './ink'
import { screenPath, type Motion, type Projector } from './motion'

type RoutePath = ReturnType<typeof screenPath>

// A flight seen from the next walk's street-level zoom can project hundreds of
// millions of pixels offscreen. Trim each segment before the browser dashes it.
export function clipSegment(a: number[], b: number[], w: number, h: number) {
  let enter = 0,
    exit = 1
  for (let axis = 0; axis < 2; axis++) {
    const lo = -12,
      hi = (axis ? h : w) + 12
    const delta = b[axis] - a[axis]
    if (!delta) {
      if (a[axis] < lo || a[axis] > hi) return
      continue
    }
    const near = (lo - a[axis]) / delta,
      far = (hi - a[axis]) / delta
    enter = Math.max(enter, Math.min(near, far))
    exit = Math.min(exit, Math.max(near, far))
    if (enter >= exit) return
  }
  const at = (t: number) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
  return [enter ? at(enter) : a, exit === 1 ? b : at(exit)]
}

export function trail(
  ctx: Ctx,
  path: RoutePath,
  amount: number,
  color: string,
  faint: boolean,
  route: Motion,
  simplified = false,
  style: 'active' | 'past' | 'inset' = 'active'
) {
  if (amount <= 0) return
  const mini = style === 'inset'
  const resolution = simplified || mini ? 46 : route.samples
  const m = ctx.getTransform()
  const w = ctx.canvas.width / m.a,
    h = ctx.canvas.height / m.d
  let a = path(0)
  let pen: number[] | undefined
  ctx.save()
  ctx.beginPath()
  for (let j = 1; j <= Math.ceil(resolution * amount); j++) {
    const t = Math.min(j / resolution, amount)
    const b = path(t)
    if (a && b && !route.breaks.some((gap) => gap >= (j - 1) / resolution && gap < t)) {
      const segment = clipSegment(a, b, w, h)
      if (segment) {
        const [start, end] = segment
        if (pen !== start) ctx.moveTo(start[0], start[1])
        ctx.lineTo(end[0], end[1])
        pen = end
      }
    }
    a = b
  }
  if (pen) {
    const past = style === 'past'
    if (faint) ctx.globalAlpha *= 0.5
    else if (past) ctx.globalAlpha *= 0.88
    if (!route.track || simplified) ctx.setLineDash(mini ? [3, 4] : faint ? [3, 11] : [10, 11])
    ctx.strokeStyle = '#fffdf4'
    ctx.lineWidth = mini ? 3.8 : faint ? 6 : past ? 7.4 : 8.2
    ctx.stroke()
    ctx.strokeStyle = color
    ctx.lineWidth = mini ? 2.1 : faint ? 3.3 : past ? 4.1 : 4.9
    ctx.stroke()
  }
  ctx.restore()
}

// Reproject only the routes already reached by the playhead. Repeated trips
// along the same arc need one stroke. Recorded tracks keep their own geometry.
export function routeHistory(legs: Leg[], routes: Motion[]) {
  const seen = new Set<string>()
  const paths = legs.flatMap((leg, index) => {
    if (isStationary(leg.mode)) return []
    const flight = leg.mode === 'plane' || leg.mode === 'ufo'
    if (!leg.track) {
      const key = [coords(leg.from).join(','), coords(leg.to).join(',')].sort().join('/') + flight
      if (seen.has(key)) return []
      seen.add(key)
    }
    const motion = routes[index]
    // Only the camera changes between frames. Reuse geographic samples at
    // both full and inset resolutions, without storing projected positions.
    const points = new Map<number, ReturnType<Motion['path']>>()
    const cached = {
      ...motion,
      path(t: number) {
        let point = points.get(t)
        if (!point) {
          point = motion.path(t)
          points.set(t, point)
        }
        return point
      },
    }
    return [{ index, cached, flight, simplified: leg.track?.illustrated }]
  })

  return (ctx: Ctx, project: Projector, count: number, color: string, inset = false) => {
    for (const { index, cached, flight, simplified } of paths) {
      if (index >= count) break
      const path = screenPath(cached, project, flight)
      trail(ctx, path, 1, color, false, cached, simplified, inset ? 'inset' : 'past')
    }
  }
}
