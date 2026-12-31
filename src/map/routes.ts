import { displayPlace } from '../geo'
import { stickerFor, wishes } from '../assets'
import { clamp, coords, vehicleKey, type Leg, type Place, type Project } from '../model'
import { art, ease, fitText, flare, ink, card, lettering, paper, pop, type Ctx } from './ink'
import { screenPath, type Motion, type Projector } from './motion'

type RoutePath = ReturnType<typeof screenPath>
interface Stop {
  p: Place
  pos: number[]
  sticker?: string
  side: number
  highlight: number
}
export type Box = { x: number; y: number; w: number; h: number }
export type MapHit = Box & { place: Place; art?: string }

function overlaps(a: Box, b: Box, margin: number) {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + margin && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + margin
}
function dot(ctx: Ctx, x: number, y: number, color: string) {
  ctx.beginPath()
  ctx.arc(x, y, 8.1, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
  ctx.lineWidth = 3.5
  ctx.strokeStyle = '#fffef5'
  ctx.stroke()
}
function trail(
  ctx: Ctx,
  path: RoutePath,
  amount: number,
  color: string,
  faint: boolean,
  route: Motion,
  simplified = false
) {
  const resolution = simplified ? 46 : route.samples
  ctx.save()
  ctx.beginPath()
  let first = true
  for (let j = 0; j <= Math.ceil(resolution * amount); j++) {
    const op = path(Math.min(j / resolution, amount))
    if (!op) {
      first = true
      continue
    }
    if (
      first ||
      (j > 0 && route.breaks.some((b) => b >= (j - 1) / resolution && b < Math.min(j / resolution, amount)))
    )
      ctx.moveTo(op[0], op[1])
    else ctx.lineTo(op[0], op[1])
    first = false
  }
  if (faint) ctx.globalAlpha *= 0.5
  if (!route.track || simplified) ctx.setLineDash(faint ? [3, 11] : [10, 11])
  ctx.strokeStyle = '#fffdf4'
  ctx.lineWidth = faint ? 6 : 8.2
  ctx.stroke()
  ctx.strokeStyle = color
  ctx.lineWidth = faint ? 3.3 : 4.9
  ctx.stroke()
  ctx.restore()
}
function actor(ctx: Ctx, leg: Leg, path: RoutePath, t: number, size: number, time: number) {
  const pos = path(t)
  const look = leg.variant === 'starlight' ? 0.085 : 0.028
  const prev = path(Math.max(0, t - look)),
    next = path(Math.min(1, t + look))
  if (!pos || !prev || !next || !size) return
  const walk = ['walk', 'hike'].includes(leg.mode)
  const fly = ['plane', 'ufo'].includes(leg.mode)
  const overall = (path(1)?.[0] ?? 0) - (path(0)?.[0] ?? 0)
  const dx =
    leg.variant === 'starlight'
      ? (overall < 0 ? -1 : 1) * Math.max(1, Math.abs(next[0] - prev[0]))
      : next[0] - prev[0]
  const dy = next[1] - prev[1]
  const direction = dx < 0 ? -1 : 1
  const angle = clamp((Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI, -29, 29)
  const tilt =
    leg.track?.effect === 'turnback'
      ? (Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI + 11
      : fly
        ? (angle + (leg.mode === 'plane' ? 11 : 0)) * 0.85
        : angle * 0.16
  const hop = walk ? -Math.abs(Math.sin(time * 8)) * 6 : Math.sin(time * 5) * (fly ? 3 : 1.6)
  ctx.save()
  ctx.globalAlpha *= pos[2]
  ctx.shadowColor = '#273c4a35'
  ctx.shadowOffsetY = 3
  ctx.shadowBlur = 5
  art(
    ctx,
    vehicleKey(leg) + '.webp',
    pos[0],
    pos[1] + hop - (walk ? size * 0.34 : 0),
    size,
    tilt * direction,
    dx < 0
  )
  ctx.restore()
}

function placeLabel(
  ctx: Ctx,
  stop: Stop,
  boxes: Box[],
  hits: MapHit[],
  w: number,
  h: number,
  color: string,
  showLabels: boolean,
  focused: boolean
) {
  const { p, pos, sticker, side, highlight } = stop
  const [x, y, a] = pos
  if (!a || !highlight || x < -5 || y < -5 || x > w + 5 || y > h + 5) return
  ctx.save()
  ctx.globalAlpha *= a * clamp(highlight)
  dot(ctx, x, y, color)
  ctx.font = '700 24px Journal, Nunito, "PingFang SC", sans-serif'
  const name = displayPlace(p).name
  const maxWidth = focused ? 206 : 148
  const widthAt24 = ctx.measureText(name).width
  if (widthAt24 > maxWidth) {
    const pointSize = Math.max(18, Math.floor((24 * maxWidth) / widthAt24))
    ctx.font = '700 ' + pointSize + 'px Journal, Nunito, "PingFang SC", sans-serif'
  }
  const label = fitText(ctx, name, maxWidth)
  const width = showLabels ? ctx.measureText(label).width + 28 : 0
  const imageSize = sticker ? (focused ? 110 : 85) : 0
  const height = imageSize + (showLabels ? 35 : 0)
  if (!height) {
    ctx.restore()
    return
  }
  const prefer = side || (x < w * 0.5 ? -1 : 1)
  const dx = Math.max(30, width * 0.43, imageSize * 0.36)
  const dy = height * 0.5 + 14
  const options = [
    [dx * prefer, -dy],
    [dx * prefer, dy],
    [0, -dy],
    [0, dy],
    [-dx * prefer, -dy],
    [-dx * prefer, dy],
    [prefer * (dx + 52), 0],
    [-prefer * (dx + 52), 0],
    [prefer * (dx + 60), -dy],
    [prefer * (dx + 60), dy],
    [-prefer * (dx + 60), -dy],
    [-prefer * (dx + 60), dy],
  ]
  const slots = options.map(([u, v]) => ({
    x: clamp(x + u, Math.max(width, imageSize) / 2 + 6, w - Math.max(width, imageSize) / 2 - 6),
    y: clamp(y + v, height * 0.5 + 9, h - height * 0.5 - 9),
    w: Math.max(width, imageSize),
    h: height,
  }))
  const clear = slots.filter((b) => !boxes.some((other) => overlaps(b, other, 2)))
  const b =
    (focused
      ? clear.find((b) => Math.abs(b.x - x) >= b.w / 2 + 29 || Math.abs(b.y - y) >= b.h / 2 + 29)
      : undefined) ??
    clear.find((b) => Math.abs(b.x - x) >= b.w * 0.42 || Math.abs(b.y - y) >= b.h * 0.45) ??
    (focused ? slots[0] : null)
  if (!b) {
    ctx.restore()
    return
  }
  boxes.push(b)
  hits.push({ ...b, place: p, art: sticker })
  ctx.translate(b.x, b.y)
  ctx.scale(highlight, highlight)
  ctx.rotate(prefer * 0.034)
  const below = b.y > y
  const labelY = sticker ? (below ? -1 : 1) * (height / 2 - 18) : 0
  if (sticker) {
    const stickerY = showLabels ? (below ? 17 : -17) : 0
    art(ctx, sticker, 0, stickerY, imageSize)
  }
  if (showLabels && ctx.globalAlpha) {
    card(ctx, -width / 2, labelY - 17.5, width, 35, 13, paper, ink, 1.9)
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, 0, labelY + 1)
    ctx.lineWidth = 0.5
    ctx.strokeStyle = ink
    ctx.strokeText(label, 0, labelY + 1)
  }
  ctx.restore()
}

const mainWishes = [
  'baikal',
  'gobi',
  'alaska',
  'hawaii',
  'banff',
  'bora-bora',
  'kaikoura',
  'jellyfish-lake',
  'angkor',
  'komodo',
  'uluru',
  'reef',
  'yakutsk',
  'beijing',
  'fuji',
  'paris',
  'giza',
  'london',
  'agra',
  'new-york',
  'rio',
  'cape-town',
]
const orderedWishes = wishes
  .slice()
  .sort((a, b) => (mainWishes.indexOf(a.id) + 1 || 200) - (mainWishes.indexOf(b.id) + 1 || 200))
function landscape(
  ctx: Ctx,
  project: Projector,
  boxes: Box[],
  hits: MapHit[],
  w: number,
  h: number,
  zoom: number,
  alpha: number
) {
  if (alpha <= 0) return
  for (const place of orderedWishes) {
    const pt = project(place.coords)
    if (!pt || pt[2] < 0.04) continue
    const [x, y, a] = pt
    const size = (mainWishes.includes(place.id) ? 70 : 57) * clamp(1 + (zoom - 1) * 0.28, 0.7, 1.36)
    const b = { x, y, w: size * 0.81, h: size * 0.79 }
    if (
      x < size * 0.35 ||
      x > w - size * 0.35 ||
      y < size * 0.35 ||
      y > h - size * 0.35 ||
      boxes.some((box) => overlaps(b, box, 8))
    )
      continue
    const key = place.items[0].art.split('/').at(-1)!
    boxes.push(b)
    hits.push({
      ...b,
      art: key,
      place: {
        name: place.name,
        lon: place.coords[0],
        lat: place.coords[1],
        country: place.region,
        sticker: key,
      },
    })
    ctx.save()
    ctx.globalAlpha *= a * alpha
    art(ctx, key, x, y, size)
    ctx.restore()
  }
}

export interface MapParams {
  ctx: Ctx
  project: Projector
  p: Project
  legs: Leg[]
  routes: Motion[]
  w: number
  h: number
  cx: number
  cy: number
  radius: number
  zoom: number
  index: number
  time: number
  progress: number
  transition: number
  fade: number
  color: string
  cover: boolean
  manual: boolean
  boxes: Box[]
}

function postcard(m: MapParams, leg: Leg, hits: MapHit[]) {
  const { ctx, w, h, progress, project, color, p, boxes } = m
  const pos = project(coords(leg.to))
  if (!pos) return
  const [x, y] = pos
  const img = leg.sticker ?? stickerFor(leg.to) ?? 'camera.webp'
  const scale = 0.89 + 0.11 * pop(progress / 0.45)
  const size = (h > w ? 268 : 227) * scale
  const label = displayPlace(leg.to).name
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-0.046)
  if (img) {
    art(ctx, img, 0, -22, size)
    flare(ctx, -size * 0.56, -size * 0.31, 14)
    flare(ctx, size * 0.51, -size * 0.29, 21)
    flare(ctx, size * 0.64, -size * 0.2, 9)
    flare(ctx, -size * 0.52, size * 0.24, 9)
  } else dot(ctx, 0, 0, color)
  if (p.showLabels) {
    ctx.font = '700 36px Caveat,Journal,sans-serif'
    const width = Math.min(w * 0.65, Math.max(161, ctx.measureText(label).width + 47))
    const tagY = img ? size * 0.51 : 52
    card(ctx, -width / 2, tagY - 27, width, 54, 18, paper, ink, 2.5)
    lettering(ctx, label, 0, tagY, 36, width - 35)
  }
  ctx.restore()
  const box = { x, y, w: size * 1.5, h: size + 100 }
  boxes.push(box)
  hits.push({ ...box, place: leg.to, art: img })
}

export function mapRoutes(m: MapParams) {
  const {
    ctx,
    project,
    p,
    legs,
    routes,
    w,
    h,
    zoom,
    index,
    time,
    progress,
    transition,
    fade,
    color,
    cover,
    manual,
    boxes,
  } = m
  const hits: MapHit[] = []
  const stops: Stop[] = []
  const overview = index < 0
  let vehicle: { leg: Leg; path: RoutePath; t: number; size: number; span: number } | undefined
  const appearance = overview || manual ? fade : fade * ease((transition - 0.74) / 0.26)
  if (!appearance) return hits
  ctx.save()
  ctx.globalAlpha *= appearance
  const add = (place: Place, pos: number[] | null, side: number, highlight: number, sticker?: string) => {
    if (!pos) return
    if (overview && stops.some((s) => Math.hypot(s.pos[0] - pos[0], s.pos[1] - pos[1]) < 46)) return
    const img = sticker === '' ? undefined : sticker || stickerFor(place)
    stops.push({ p: place, pos, side, highlight, sticker: img })
  }
  // Major routes go first on the cover, so a nearby sightseeing stop cannot
  // take the only free label slot from the city at the end of a long flight.
  const order = overview
    ? routes.map((_, i) => i).sort((a, b) => routes[b].distance - routes[a].distance)
    : [index]
  const seen = new Set<string>()
  for (const i of order) {
    const leg = legs[i]
    const route = routes[i]
    const flight = leg.mode === 'plane' || leg.mode === 'ufo'
    const path = screenPath(route, project, flight)
    if (overview) {
      const start = project(coords(leg.from)),
        end = project(coords(leg.to))
      const span = start && end ? Math.hypot(start[0] - end[0], start[1] - end[1]) : 0
      const key = [leg.from, leg.to]
        .map((p) => p.lon.toFixed(1) + '|' + p.lat.toFixed(1))
        .sort()
        .join('/')
      if ((!start || !end || span > 10 || route.loop) && !seen.has(key)) {
        trail(ctx, path, 1, color, false, route, true)
        seen.add(key)
      }
      add(leg.from, start, 0, 1)
      add(leg.to, end, 0, 1, leg.sticker)
      if (
        cover &&
        span > 82 &&
        (!vehicle ||
          (flight && vehicle.leg.mode !== 'plane') ||
          (flight === (vehicle.leg.mode === 'plane') && span > vehicle.span))
      ) {
        vehicle = { leg, path, t: 0.37 + 0.26 * ease(time / 2.5), size: 112, span }
      }
    } else if (leg.mode === 'stay') {
      postcard(m, leg, hits)
    } else {
      trail(ctx, path, 1, '#577d83', true, route, leg.track?.illustrated)
      trail(ctx, path, progress, color, false, route, leg.track?.illustrated)
      const leftward = (path(0)?.[0] ?? 0) >= (path(1)?.[0] ?? 0)
      if (!route.loop) {
        add(
          leg.from,
          path(0),
          leftward ? 1 : -1,
          1,
          legs[i - 1]?.to.name === leg.from.name && !leg.from.sticker ? legs[i - 1]?.sticker : undefined
        )
      }
      add(leg.to, path(1), leftward ? -1 : 1, 0.84 + 0.16 * pop((progress - 0.79) / 0.21), leg.sticker)
      vehicle = { leg, path, t: progress, size: 112 * (1 - 0.74 * ease((progress - 0.974) / 0.026)), span: 0 }
    }
  }
  // Reserve a stable corridor along the route, not a moving obstacle. Labels
  // must never swap sides when a train passes them or a flight lands.
  if (vehicle)
    for (let k = 1; k < 12; k++) {
      const point = vehicle.path(k / 12)
      if (point) boxes.push({ x: point[0], y: point[1], w: overview ? 28 : 63, h: overview ? 26 : 52 })
    }
  for (const s of stops) placeLabel(ctx, s, boxes, hits, w, h, color, p.showLabels, !overview)
  ctx.restore()
  if (p.showWishes && (overview || zoom < 8)) {
    landscape(ctx, project, boxes, hits, w, h, zoom, (overview ? 0.86 : 0.6) * appearance)
  }
  if (vehicle && p.vehicleSize > 0) {
    ctx.save()
    ctx.globalAlpha *= overview ? fade : appearance * (1 - ease((progress - 0.97) / 0.03))
    actor(ctx, vehicle.leg, vehicle.path, vehicle.t, vehicle.size * p.vehicleSize, time)
    ctx.restore()
  }
  return hits
}
