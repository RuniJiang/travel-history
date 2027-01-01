import { displayPlace } from '../geo'
import { legSticker, stickerFor, wishes } from '../assets'
import { clamp, coords, isStationary, vehicleKey, type Leg, type Place, type Project } from '../model'
import { art, ease, fitText, ink, card, paper, type Ctx } from './ink'
import { screenPath, type Motion, type Projector } from './motion'
import { trail, type RouteHistory } from './trails'
import type { PinLayer } from './pins'
import { labelSlot, overlaps, type Box } from './placement'

type RoutePath = ReturnType<typeof screenPath>
interface Stop {
  p: Place
  pos: number[]
  sticker?: string
  side: number
  highlight: number
}
export type MapHit = Box & { place: Place; art?: string; arrival?: Leg }

export function dot(ctx: Ctx, x: number, y: number, color: string) {
  ctx.beginPath()
  ctx.arc(x, y, 8.1, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
  ctx.lineWidth = 3.5
  ctx.strokeStyle = '#fffef5'
  ctx.stroke()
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
  const b = labelSlot(x, y, width, height, imageSize, prefer, boxes, w, h, focused)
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
  pins: PinLayer
  history: RouteHistory
  behind?: Projector
  enter: number
  leave: number
  zoom: number
  index: number
  time: number
  album: number
  progress: number
  transition: number
  fade: number
  color: string
  cover: boolean
  manual: boolean
  boxes: Box[]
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
  const appearance = overview || manual ? fade : m.enter * m.leave
  if (!appearance && overview) return hits
  const baseAlpha = ctx.globalAlpha
  ctx.save()
  ctx.globalAlpha *= appearance
  const add = (place: Place, pos: number[] | null, side: number, highlight: number, sticker?: string) => {
    if (!pos) return
    if (overview && stops.some((s) => Math.hypot(s.pos[0] - pos[0], s.pos[1] - pos[1]) < 46)) return
    const img = sticker === '' ? undefined : sticker || stickerFor(place)
    stops.push({ p: place, pos, side, highlight, sticker: img })
  }
  // In the classic overview, reserve the first labels for homes and major routes.
  const order = overview
    ? routes
        .map((_, i) => i)
        .sort(
          (a, b) =>
            Number(legs[b].mode === 'home') - Number(legs[a].mode === 'home') ||
            routes[b].distance - routes[a].distance
        )
    : [index]
  if (overview && (cover || !p.keepRoutes)) m.history(ctx, project, legs.length, color)
  for (const i of order) {
    const leg = legs[i]
    const route = routes[i]
    const flight = leg.mode === 'plane' || leg.mode === 'ufo'
    const path = m.history.path(i, project)
    if (overview) {
      if (isStationary(leg.mode)) {
        add(leg.to, project(coords(leg.to)), 0, 1, legSticker(leg))
        continue
      }
      const start = project(coords(leg.from)),
        end = project(coords(leg.to))
      const span = start && end ? Math.hypot(start[0] - end[0], start[1] - end[1]) : 0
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
    } else if (!isStationary(leg.mode)) {
      // A return along a path that is already inked needs only its actor.
      // Retracing the same dashes in reverse fills the gaps and thickens the line.
      if (!p.keepRoutes || !m.history.repeated(i)) {
        if (appearance && progress < 1) {
          // Clear the dotted guide before arrival so its gaps don't flash
          // when the completed path moves to the background layer.
          ctx.save()
          ctx.globalAlpha *= ease((1 - progress) / 0.16)
          trail(ctx, path, 1, '#577d83', true, route, leg.track?.illustrated)
          ctx.restore()
        }
        ctx.save()
        if (p.keepRoutes) ctx.globalAlpha = baseAlpha
        trail(
          ctx,
          path,
          progress,
          color,
          false,
          route,
          leg.track?.illustrated,
          p.keepRoutes ? 'past' : 'active'
        )
        ctx.restore()
      }
      vehicle = { leg, path, t: progress, size: 112 * (1 - 0.74 * ease((progress - 0.974) / 0.026)), span: 0 }
    }
  }
  // Reserve a stable corridor along the route, not a moving obstacle. Labels
  // must never swap sides when a train passes them or a flight lands.
  if (vehicle) {
    const fan = !overview && p.repeatStyle === 'lanes' && !vehicle.leg.track
    const corridor = fan
      ? screenPath(routes[index], project, vehicle.leg.mode === 'plane' || vehicle.leg.mode === 'ufo', 1.5)
      : vehicle.path
    for (let k = 1; k < 12; k++) {
      const point = corridor(k / 12)
      if (point)
        boxes.push({
          x: point[0],
          y: point[1],
          w: overview ? 28 : fan ? 113 : 63,
          h: overview ? 26 : fan ? 102 : 52,
        })
    }
  }
  for (const s of stops) placeLabel(ctx, s, boxes, hits, w, h, color, p.showLabels, !overview)
  ctx.restore()
  const background = overview ? appearance : m.pins(m, hits)
  const completed = overview ? legs.length : index + Number(progress >= 1)
  ctx.save()
  if (overview) ctx.globalAlpha *= fade
  m.history.badges(ctx, project, completed, color, boxes, overview || p.keepRoutes ? undefined : index)
  ctx.restore()
  if (p.showWishes && (overview || zoom < 8)) {
    const visibility = overview ? 0.86 : 0.6 * (1 - ease((zoom - 5.5) / 2.5))
    landscape(ctx, project, boxes, hits, w, h, zoom, visibility * background)
  }
  if (vehicle && p.vehicleSize > 0) {
    ctx.save()
    ctx.globalAlpha *= overview ? fade : appearance * (1 - ease((progress - 0.97) / 0.03))
    actor(ctx, vehicle.leg, vehicle.path, vehicle.t, vehicle.size * p.vehicleSize, time)
    ctx.restore()
  }
  return hits
}
