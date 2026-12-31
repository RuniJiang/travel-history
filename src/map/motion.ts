import { geoDistance, geoInterpolate, geoOrthographic } from 'd3-geo'
import { clamp, coords, type Leg, type Clip, type Timeline } from '../model'
const radians = Math.PI / 180
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (v: number) => {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}

export type Point = [number, number]
export interface View {
  lon: number
  lat: number
  zoom: number
}
export type Projector = (p: number[]) => number[] | null
export type Path = (t: number) => Point
export interface Motion {
  view: View
  path: Path
  distance: number
  track: boolean
  breaks: number[]
  samples: number
  loop: boolean
}

export function homeView(legs: Leg[]): View {
  // Average in 3D, not longitude. A route over the Pacific should face the date line.
  if (!legs.length) return { lon: 114, lat: 28, zoom: 1 }
  const points = [...new Map(legs.flatMap((l) => [l.from, l.to]).map((p) => [coords(p).join(','), p])).values()]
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

export function routeMotion(leg: Leg, w = 1280, h = 720, size = 312): Motion {
  const from = coords(leg.from),
    to = coords(leg.to)
  const arc = geoInterpolate(from, to)
  let focus = arc(0.5),
    span = geoDistance(from, to)
  let path: Path = arc
  const breaks: number[] = []
  const points = leg.track?.points ?? [from, to]
  if (leg.track) {
    const lengths = [0]
    const gaps = new Set(leg.track.breaks)
    const arcs = points.slice(1).map((p, i) => geoInterpolate(points[i], p))
    for (let i = 1; i < points.length; i++)
      lengths.push(lengths[i - 1] + (gaps.has(i) ? 0 : geoDistance(points[i - 1], points[i])))
    const total = lengths.at(-1)!
    for (const gap of gaps) if (total) breaks.push(lengths[gap] / total)
    path = (t) => {
      if (t <= 0) return points[0]
      if (t >= 1) return points.at(-1)!
      const target = clamp(t) * total
      let lo = 0,
        hi = lengths.length - 1
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1
        if (lengths[m] < target) lo = m
        else hi = m
      }
      const u = (target - lengths[lo]) / (lengths[hi] - lengths[lo] || 1)
      return arcs[lo](u)
    }
    const lons = points.map((p) => ((p[0] - from[0] + 540) % 360) - 180)
    const lats = points.map((p) => p[1])
    const midLon = from[0] + (Math.max(...lons) + Math.min(...lons)) / 2
    focus = [((midLon + 540) % 360) - 180, (Math.max(...lats) + Math.min(...lats)) / 2]
    span = 2 * Math.max(...points.map((p) => geoDistance(focus, p)))
  }
  // Fit both axes to the same orthographic camera as the land beneath them.
  const ortho = geoOrthographic().rotate([-focus[0], -focus[1]]).scale(1).translate([0, 0])
  const projected = points.map((p) => ortho(p)!)
  const dx = Math.max(1e-10, ...projected.map((p) => Math.abs(p[0])))
  const dy = Math.max(1e-10, ...projected.map((p) => Math.abs(p[1])))
  const wide = w / h > 1.32
  const desired = Math.min((w * (wide ? 0.249 : 0.234)) / dx, (h * (wide ? 0.203 : 0.204)) / dy)
  const zoom = leg.mode === 'stay' ? 24 : clamp(desired / size, 0.98, 1500000)
  const samples = leg.track ? clamp(points.length * 4, 180, 1350) : 80
  return {
    view: { lon: focus[0], lat: focus[1], zoom },
    path,
    distance: span,
    track: !!leg.track,
    breaks,
    samples,
    loop: !!leg.track && geoDistance(from, to) * zoom * size < 51,
  }
}

// Interpolate camera scale logarithmically. When the two fields of view are
// far apart, pan near the wider field to avoid sweeping rapidly over the land.
export function cameraMove(from: View, to: View, t: number): View {
  if (t <= 0) return from
  if (t >= 1) return to
  const start: Point = [from.lon, from.lat],
    end: Point = [to.lon, to.lat]
  const dist = geoDistance(start, end)
  const pull = Math.min(from.zoom, to.zoom, 1.3 / Math.max(dist, 0.00001))
  const travel = Math.log(from.zoom / pull) + Math.log(to.zoom / pull)
  const a = travel ? Math.log(from.zoom / pull) / travel : 0.5
  const logZoom =
    t < a
      ? mix(Math.log(from.zoom), Math.log(pull), t / a)
      : mix(Math.log(pull), Math.log(to.zoom), (t - a) / (1 - a))
  const weight = clamp(travel / 1.8)
  const pan = mix(t, ease((t - 0.62 * a) / 0.38), weight)
  const point = geoInterpolate(start, end)(pan)
  return { lon: point[0], lat: point[1], zoom: Math.max(0.93, Math.exp(logZoom)) }
}

export function sceneMotion(
  clip: Clip | undefined,
  t: number,
  home: View,
  routes: Motion[],
  timeline: Timeline,
  photos: boolean
) {
  const u = clip ? clamp((t - clip.start) / clip.length) : 0
  let view = { ...home }
  let progress = 0,
    fade = 1,
    transition = 1,
    photo = -1
  let dissolve: View | undefined
  const type = clip?.kind ?? 'intro'
  if (clip?.leg) {
    const route = routes[clip.index]
    const factor = photos ? (clip.leg.photos.length * 1.8 + clip.leg.seconds) / clip.leg.seconds : 1
    const move = u * factor
    const previous = routes[clip.index - 1]?.view ?? home
    const first = clip === timeline.clips[0]
    const change = clamp(0.86 / clip.leg.seconds, 0.135, 0.255)
    transition = first ? 1 : ease(move / change)
    progress = ease((move - change * 0.83) / (0.8 - change * 0.83))
    const target = route.view
    const separation = geoDistance([previous.lon, previous.lat], [target.lon, target.lat])
    const ratio = Math.max(previous.zoom / target.zoom, target.zoom / previous.zoom)
    // A cut between very different scales feels better as a brief dissolve.
    if (ratio > 30 || separation * Math.min(previous.zoom, target.zoom) > 3.8) {
      view = target
      if (transition < 1) dissolve = previous
    } else view = cameraMove(previous, target, transition)
    photo = factor > 1 && move > 0.9 ? ((move - 0.9) * clip.leg.seconds) / 1.8 : -1
    fade =
      (first ? 1 : ease(move / (change * 0.87))) *
      (clip === timeline.clips.at(-1) ? 1 : ease(((1 - u) * factor) / 0.088))
  } else if (clip && type === 'intro') {
    const drift = 2.45 * Math.sin(Math.PI * u)
    view = { ...home, lon: home.lon + drift, zoom: 1 + 0.026 * Math.sin(Math.PI * u) }
    fade = ease((1 - u) / 0.235)
  } else if (clip && type === 'outro') {
    const prev = routes.at(-1)!.view
    transition = ease(u / 0.35)
    if (prev.zoom > 36) {
      view = home
      if (transition < 1) dissolve = prev
    } else view = cameraMove(prev, home, transition)
    fade = ease((u - 0.1) / 0.25)
  }
  return { view, progress, transition, type, u, fade, photo, dissolve }
}

export function screenPath(route: Motion, project: Projector, flight: boolean) {
  const start = project(route.path(0)),
    end = project(route.path(1))
  const dx = start && end ? end[0] - start[0] : 0
  const dy = start && end ? end[1] - start[1] : 0
  const span = Math.hypot(dx, dy)
  const vertical = Math.abs(dy) > Math.abs(dx)
  const height = route.track ? 0 : Math.min(flight ? 75 : 32, span * (flight ? 0.18 : 0.074))
  return (t: number) => {
    const pos = project(route.path(t))
    if (!pos) return null
    const bend = Math.sin(t * Math.PI) * height
    return [pos[0] + (vertical ? bend : 0), pos[1] - (vertical ? 0 : bend), pos[2]]
  }
}
