import { geoDistance, geoInterpolate, geoOrthographic } from 'd3-geo'
import { clamp, coords, isStationary, visitedPlaces, type Leg, type Clip, type Timeline } from '../model'
import { overview } from './overview'
import type { ShotLayout } from './photoLayout'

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
export type Projector = ((p: number[]) => number[] | null) & { seamWidth?: number }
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
  return overview(visitedPlaces(legs).map((v) => v.place))
}

export function routeMotion(leg: Leg, w = 1280, h = 720, size = 312, limits?: ShotLayout['limits']): Motion {
  if (isStationary(leg.mode)) {
    // A home or a check-in is a single stop, even if a former route had a track.
    const point = coords(leg.to)
    return {
      view: { lon: leg.to.lon, lat: leg.to.lat, zoom: 24 },
      path: () => point,
      distance: 0,
      track: false,
      breaks: [],
      samples: 1,
      loop: false,
    }
  }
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
  const desired = Math.min(
    (limits?.dx ?? w * (wide ? 0.249 : 0.234)) / dx,
    (limits?.dy ?? h * (wide ? 0.203 : 0.204)) / dy
  )
  const zoom = clamp(desired / size, limits ? 0.3 : 0.98, 1500000)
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
  // A route next to a photo can use a smaller globe than a full-frame map.
  // Retain that zoom through both ends of the move without snapping to 0.93.
  const floor = Math.min(0.93, from.zoom, to.zoom)
  return { lon: point[0], lat: point[1], zoom: Math.max(floor, Math.exp(logZoom)) }
}

// Most routes fit on one hemisphere with a stationary camera. For near-
// antipodal trips or a cut to an unrelated location, bring the current point
// just inside the rim instead of letting the locator vanish behind the globe.
export function locatorView(routes: Motion[], index: number, progress: number, transition: number) {
  const route = routes[index]
  const previous = routes[index - 1]?.view
  const target: Point = [route.view.lon, route.view.lat]
  const center =
    previous && transition < 1 ? geoInterpolate([previous.lon, previous.lat], target)(transition) : target
  const point = route.path(progress)
  const angle = geoDistance(center, point)
  const [lon, lat] = angle > 1.12 ? geoInterpolate(center, point)(1 - 1.12 / angle) : center
  return { lon, lat, zoom: 1 }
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
    enter = 1,
    leave = 1,
    transition = 1,
    album = 0,
    photo = -1
  let dissolve: View | undefined
  let pageTime = 0,
    pageIndex = 0
  const type = clip?.kind ?? 'intro'
  if (clip?.leg) {
    const route = routes[clip.index]
    const previous = routes[clip.index - 1]?.view ?? timeline.pages.at(-1)?.view ?? home
    const first = clip === timeline.clips[0]
    const change = clamp(0.86 / clip.leg.seconds, 0.135, 0.255)
    const depart = first ? 0 : change * 0.83
    transition = first ? 1 : ease(u / change)
    const travel = 0.8 - depart
    progress = ease((u - depart) / travel)
    const target = route.view
    const separation = geoDistance([previous.lon, previous.lat], [target.lon, target.lat])
    const ratio = Math.max(previous.zoom / target.zoom, target.zoom / previous.zoom)
    // A cut between very different scales feels better as a brief dissolve.
    if (ratio > 30 || separation * Math.min(previous.zoom, target.zoom) > 3.8) {
      view = target
      if (transition < 1) dissolve = previous
    } else view = cameraMove(previous, target, transition)
    // Route and album start on the same frame. Both use clip time so a
    // direct seek, a first-frame preview and an encoded movie stay in sync.
    if (photos && clip.leg.photos.length) {
      // Even a long reel starts its last picture before arrival. Give the
      // final photo the balance of the clip to hold while the map settles.
      const albumEnd = Math.min(0.96, 0.8 + travel / (2 * clip.leg.photos.length))
      if (u >= depart) photo = clamp((u - depart) / (albumEnd - depart))
      if (isStationary(clip.leg.mode)) album = transition
    }
    leave = clip === timeline.clips.at(-1) ? 1 : ease((1 - u) / 0.088)
    fade = (first ? 1 : ease(u / (change * 0.87))) * leave
    enter = first ? 1 : ease((transition - 0.74) / 0.26)
  } else if (type === 'intro' && timeline.pages.length) {
    const position = u * timeline.pages.length
    pageIndex = Math.min(timeline.pages.length - 1, Math.floor(position))
    const current = timeline.pages[pageIndex]
    const previous = timeline.pages[pageIndex - 1]
    const local = position - pageIndex
    const pan = previous ? 0.2 : 0
    view = previous ? cameraMove(previous.view, current.view, ease(local / pan)) : current.view
    pageTime = clamp((local - pan) / (1 - pan))
    if (pageIndex === timeline.pages.length - 1) fade = ease((1 - pageTime) / 0.17)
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
  return {
    view,
    progress,
    transition,
    type,
    u,
    fade,
    enter,
    leave,
    photo,
    album,
    dissolve,
    pageTime,
    pageIndex,
  }
}

export function screenPath(route: Motion, project: Projector, flight: boolean, lane = 0) {
  const from = route.path(0),
    to = route.path(1)
  let start = project(from),
    end = project(to)
  let lo = 0,
    hi = 1
  // If one endpoint turns behind the globe, the visible part still needs a
  // normal and a span. Taper the fan at the rim instead of collapsing all
  // its lanes into one stroke. Tracks always follow their recorded points.
  if (!route.track && !!start !== !!end) {
    const departing = !!start
    let a = 0,
      b = 1
    for (let i = 0; i < 9; i++) {
      const t = (a + b) / 2
      const point = project(route.path(t))
      if (!!point === departing) a = t
      else b = t
      if (point && departing) {
        end = point
        hi = t
      } else if (point) {
        start = point
        lo = t
      }
    }
  }
  let dx = start && end ? end[0] - start[0] : 0
  const dy = start && end ? end[1] - start[1] : 0
  const seamWidth = project.seamWidth ?? Infinity
  // A short crossing of the map edge can have endpoints a world apart.
  // Estimate its screen span from the uninterrupted parts of the arc.
  if (!route.track && start && end && Math.abs(dx) > seamWidth) {
    let previous = start,
      steps = 0,
      sum = 0
    for (let i = 1; i <= 8; i++) {
      const p = i === 8 ? end : project(route.path(i / 8))
      if (!p) break
      const delta = p[0] - previous[0]
      if (Math.abs(delta) <= seamWidth) {
        sum += delta
        steps++
      }
      previous = p
    }
    if (steps) dx = (sum * 8) / steps
  }
  const span = Math.hypot(dx, dy)
  // Pick the sign in geographic space. Returning along an arc, or rotating
  // the globe past a diagonal, must not flip the fan to the other side.
  let east = to[0] - from[0]
  if (Math.abs(east) > 180) east -= Math.sign(east) * 360
  east *= Math.cos(((from[1] + to[1]) * Math.PI) / 360)
  const north = to[1] - from[1]
  // Keep the first arcs in place. If both kinds of transport connect a
  // pair of stops, their additional lanes grow away from each other.
  const side = (Math.sign(Math.abs(east) >= Math.abs(north) ? east : -north) || 1) * (flight ? 1 : -1)
  const nx = span ? (side * dy) / span : 0,
    ny = span ? (-side * dx) / span : -1
  const height = flight ? Math.min(75, span * 0.18) : -Math.min(32, span * 0.074)
  const spacing = Math.min(18, Math.sqrt(span) * 1.3, span * 0.17)
  const lift = route.track ? 0 : height + lane * spacing
  const rimStart = lo ? 1 : 1 - (start?.[2] ?? 1),
    rimEnd = hi < 1 ? 1 : 1 - (end?.[2] ?? 1)
  const path = (t: number) => {
    const pos = project(route.path(t))
    if (!pos) return null
    if (!lift || t <= lo || t >= hi) return pos
    const u = (t - lo) / (hi - lo)
    // Foreshortening slows screen motion near the rim. Ease the lift there too.
    const phase = u + u * (1 - u) * (u * rimEnd - (1 - u) * rimStart)
    const bend = Math.sin(phase * Math.PI) * lift
    return [pos[0] + nx * bend, pos[1] + ny * bend, pos[2]]
  }
  return Object.assign(path, { seamWidth, nx, ny, lo, hi })
}
