import { stickerFor } from '../assets'
import { displayPlace } from '../geo'
import { coords, type Leg, type Project } from '../model'
import { markerOpacity, markerPlan, type Marker } from './continuity'
import { art, card, flare, ink, lettering, mix, paper, pop, type Ctx } from './ink'
import { screenPath, type Motion } from './motion'
import { paperView } from './paper.js'
import { labelSlot, type Box } from './placement'
import type { ShotLayout } from './photoLayout'
import { dot, type MapParams, type MapHit } from './routes'

const labelFont = 'Journal, Nunito, "PingFang SC", sans-serif'

interface Pose {
  dx: number
  dy: number
  angle: number
  size: number
  labelWidth: number
  emphasis: number
}

// A repeated route uses the same endpoint layout in either direction. Plan
// offsets in the settled view, then follow the actual projected pin throughout
// a pan. Re-running a collision search during the pan makes labels jump.
export function pinLayer(
  p: Project,
  legs: Leg[],
  routes: Motion[],
  w: number,
  h: number,
  size: number,
  shots: ShotLayout[]
) {
  const rows = markerPlan(
    legs,
    routes.map((r) => r.loop),
    stickerFor
  )
  const slots = new Map<Marker, Pose>()
  const wide = w > h
  function arrange(ctx: Ctx, index: number) {
    const leg = legs[index]
    const route = routes[index]
    const shot = shots[index]
    const project = paperView(route.view, shot.x, shot.y, size * route.view.zoom).project
    const path = screenPath(route, project, leg.mode === 'plane' || leg.mode === 'ufo')
    const ticket = wide ? (p.showDistance ? 528 : 444) : 590
    const boxes: Box[] = [{ x: wide ? ticket / 2 + 31 : w / 2, y: shot.headingY, w: ticket, h: 123 }]
    if (wide && route.view.zoom > 4.5) boxes.push({ x: shot.insetX, y: 111, w: 170, h: 170 })
    if (shot.album) boxes.push(shot.album)
    else if (leg.note)
      boxes.push({ x: w / 2, y: h - (h > w ? 105 : 59), w: Math.min(w - 50, leg.note.length * 32 + 66), h: 70 })
    for (let k = 1; k < 12; k++) {
      const mid = path(k / 12)
      if (mid) boxes.push({ x: mid[0], y: mid[1], w: 63, h: 52 })
    }
    ctx.save()
    ctx.font = '700 24px ' + labelFont
    for (const marker of [...rows[index]].sort((a, b) => a.key.localeCompare(b.key))) {
      const pos = project(coords(marker.place))
      if (!pos) continue
      const [x, y] = pos
      const prefer = x < shot.x - 0.01 ? -1 : x > shot.x + 0.01 ? 1 : y < shot.y ? 1 : -1
      const imageSize = marker.art ? (shot.album && h < 1000 && !wide ? 84 : 110) : 0
      const labelWidth = p.showLabels
        ? Math.min(206, ctx.measureText(displayPlace(marker.place).name).width) + 28
        : 0
      const height = imageSize + (p.showLabels ? 35 : 0)
      const slot = labelSlot(x, y, labelWidth, height, imageSize, prefer, boxes, w, h, true)!
      boxes.push(slot)
      slots.set(marker, {
        dx: slot.x - x,
        dy: slot.y - y,
        size: imageSize,
        angle: prefer * 0.034,
        labelWidth,
        emphasis: 0,
      })
    }
    ctx.restore()
  }

  function pose(ctx: Ctx, marker: Marker, album: number, progress: number): Pose {
    const bounce = marker.first ? pop(progress / 0.45) : 1
    if (marker.role !== 'stop') {
      if (!slots.has(marker)) arrange(ctx, marker.index)
      return (
        slots.get(marker) ?? {
          dx: 0,
          dy: -80,
          angle: 0,
          size: marker.art ? 110 : 0,
          labelWidth: 180,
          emphasis: 0,
        }
      )
    }
    const home = legs[marker.index].mode === 'home'
    const scale = home ? 0.78 + 0.22 * bounce : 0.89 + 0.11 * bounce
    const normal = h > w ? 268 : 227
    const artSize = mix(normal, !wide && h < 1000 ? 158 : h >= 1000 ? 218 : normal, album)
    ctx.save()
    ctx.font = '700 36px Caveat,Journal,sans-serif'
    const labelWidth = Math.min(
      w * (0.65 - (wide ? 0.16 * album : 0)),
      Math.max(161, ctx.measureText(displayPlace(marker.place).name).width + 47)
    )
    ctx.restore()
    return {
      dx: 0,
      dy: 0,
      size: marker.art ? artSize * scale : 0,
      labelWidth,
      angle: home ? -0.085 + 0.07 * bounce : -0.046,
      emphasis: 1,
    }
  }

  return function paint(m: MapParams, hits: MapHit[]) {
    const { ctx, project, behind, index, transition, progress, album, enter, leave, manual } = m
    const t = manual ? 1 : transition
    const row = rows[index]
    for (const marker of row) {
      const pos = project(coords(marker.place))
      if (!pos) continue
      const previous = marker.previous
      const oldPoint = previous && behind?.(coords(previous.place))
      const pinX = oldPoint ? mix(oldPoint[0], pos[0], t) : pos[0]
      const pinY = oldPoint ? mix(oldPoint[1], pos[1], t) : pos[1]
      if (pinX < -6 || pinY < -6 || pinX > w + 6 || pinY > h + 6) continue
      const opacity = markerOpacity(marker, manual ? 1 : enter, manual ? 1 : leave) * pos[2]
      if (!opacity) continue
      const current = pose(ctx, marker, album, progress)
      const last =
        previous && t < 1
          ? pose(ctx, previous, Number(p.showPhotos && !!legs[previous.index].photos.length), 1)
          : current
      const highlight = marker.first && marker.role === 'to' ? 0.84 + 0.16 * pop((progress - 0.79) / 0.21) : 1
      const focus = mix(last.emphasis, current.emphasis, t)
      const imageSize = mix(last.size, current.size, t)
      const width = mix(last.labelWidth, current.labelWidth, t)
      const x = pinX + mix(last.dx, current.dx, t)
      const y = pinY + mix(last.dy, current.dy, t)
      const angle = mix(last.angle, current.angle, t)
      const tagY = imageSize ? (p.showLabels ? imageSize / 2 : 0) : 52 * focus
      ctx.save()
      ctx.globalAlpha *= opacity
      if (focus < 1 || !imageSize) {
        ctx.save()
        if (imageSize) ctx.globalAlpha *= 1 - focus
        dot(ctx, pinX, pinY, m.color)
        ctx.restore()
      }
      ctx.translate(x, y)
      ctx.rotate(angle)
      ctx.scale(highlight, highlight)
      if (imageSize) {
        const offset = mix(p.showLabels ? -17 : 0, -22, focus)
        const cross = previous && previous.art !== marker.art && t < 1
        if (cross && previous.art) {
          ctx.save()
          ctx.globalAlpha *= 1 - t
          art(ctx, previous.art, 0, offset, imageSize)
          ctx.restore()
        }
        if (marker.art) {
          ctx.save()
          if (cross) ctx.globalAlpha *= t
          art(ctx, marker.art, 0, offset, imageSize)
          ctx.restore()
        }
        if (focus) {
          ctx.save()
          ctx.globalAlpha *= focus
          flare(ctx, -imageSize * 0.56, -imageSize * 0.31, 14)
          flare(ctx, imageSize * 0.51, -imageSize * 0.29, 21)
          flare(ctx, imageSize * 0.64, -imageSize * 0.2, 9)
          flare(ctx, -imageSize * 0.52, imageSize * 0.24, 9)
          ctx.restore()
        }
      }
      if (p.showLabels && ctx.globalAlpha) {
        const height = mix(35, 54, focus)
        card(
          ctx,
          -width / 2,
          tagY - height / 2,
          width,
          height,
          mix(13, 18, focus),
          paper,
          ink,
          mix(1.9, 2.5, focus)
        )
        lettering(
          ctx,
          displayPlace(marker.place).name,
          0,
          tagY + 1,
          mix(24, 36, focus),
          width - mix(26, 35, focus),
          labelFont
        )
      }
      ctx.restore()
      const box = {
        x,
        y,
        w: Math.max(imageSize * (1 + focus * 0.5), width, 22),
        h: Math.max(22, imageSize + (p.showLabels ? 35 : 0) + focus * 65),
      }
      m.boxes.push(box)
      hits.push({
        ...box,
        place: marker.place,
        art: marker.art,
        arrival: marker.role === 'from' ? undefined : legs[index],
      })
    }
    return (row.some((m) => m.previous) ? 1 : enter) * (row.some((m) => m.continues) ? 1 : leave)
  }
}
export type PinLayer = ReturnType<typeof pinLayer>
