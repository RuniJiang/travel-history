import { clamp, type Leg, type RepeatStyle } from '../model'
import type { Ctx } from './ink'
import { screenPath, type Motion, type Projector } from './motion'
import type { Box } from './placement'
import { drawBadges, placeBadges, repeatPlan } from './repeats'

type RoutePath = ((t: number) => number[] | null) & { seamWidth?: number }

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
  const seam = path.seamWidth ?? Infinity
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
    if (
      a &&
      b &&
      Math.abs(a[0] - b[0]) <= seam &&
      !route.breaks.some((gap) => gap >= (j - 1) / resolution && gap < t)
    ) {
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
    // Match the resting line before the next clip begins. Amount is 1 on
    // the retained layer, including when seeking straight to a later trip.
    const settled = style === 'past' ? clamp((amount - 0.84) / 0.16) : 0
    if (faint) ctx.globalAlpha *= 0.5
    else ctx.globalAlpha *= 1 - settled * 0.12
    if (!route.track || simplified) ctx.setLineDash(mini ? [3, 4] : faint ? [3, 11] : [10, 11])
    ctx.strokeStyle = '#fffdf4'
    ctx.lineWidth = mini ? 3.8 : faint ? 6 : 8.2 - settled * 0.8
    ctx.stroke()
    ctx.strokeStyle = color
    ctx.lineWidth = mini ? 2.1 : faint ? 3.3 : 4.9 - settled * 0.8
    ctx.stroke()
  }
  ctx.restore()
}

// Reproject only the routes already reached by the playhead. Keep the active
// path and the completed strokes on exactly the same lane at every zoom.
export function routeHistory(legs: Leg[], routes: Motion[], style: RepeatStyle = 'single') {
  const plan = repeatPlan(legs, style)
  // Reuse the first interpolator in both directions. Independent spherical
  // interpolations can choose opposite sides of a seam at the same pixel.
  const aligned = plan.rows.map(({ source }, index) => {
    const motion = routes[source]
    const a = legs[source].from,
      b = legs[index].from
    return a.lon === b.lon && a.lat === b.lat ? motion : { ...motion, path: (t: number) => motion.path(1 - t) }
  })
  const paths = plan.rows.flatMap(({ draw, flight, lane }, index) => {
    if (!draw) return []
    const motion = aligned[index]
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
    return [{ index, cached, flight, lane, simplified: legs[index].track?.illustrated }]
  })

  function history(ctx: Ctx, project: Projector, count: number, color: string, inset = false) {
    for (const { index, cached, flight, lane, simplified } of paths) {
      if (index >= count) break
      const path = inset ? (v: number) => project(cached.path(v)) : screenPath(cached, project, flight, lane)
      trail(ctx, path, 1, color, false, cached, simplified, inset ? 'inset' : 'past')
    }
  }

  function path(index: number, project: Projector) {
    const { flight, lane } = plan.rows[index]
    return screenPath(aligned[index], project, flight, lane)
  }

  function tags(ctx: Ctx, project: Projector, completed: number, boxes: Box[], activeIndex?: number) {
    return placeBadges(ctx, plan, (i) => path(i, project), completed, boxes, activeIndex)
  }

  function badges(
    ctx: Ctx,
    project: Projector,
    completed: number,
    color: string,
    boxes: Box[],
    activeIndex?: number
  ) {
    drawBadges(ctx, tags(ctx, project, completed, boxes, activeIndex), color)
  }

  const repeated = (index: number) => plan.rows[index]?.repeated ?? false
  return Object.assign(history, { path, badges, tags, repeated, repeatPreview: plan.repeatPreview })
}

export type RouteHistory = ReturnType<typeof routeHistory>
