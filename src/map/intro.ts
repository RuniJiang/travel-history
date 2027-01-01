import { legSticker, stickerFor } from '../assets'
import { displayPlace } from '../geo'
import { clamp, coords } from '../model'
import { art, card, ease, fitText, flare, ink, paper, pop, type Ctx } from './ink'
import { dot, type MapHit } from './routes'
import type { Projector } from './motion'
import type { Visit } from './overview'
import { placeVisits, type Box, type SummaryLayout } from './placement'

const labelFont = '700 23px Journal, Nunito, "PingFang SC", sans-serif'

export function introLayout(
  ctx: Ctx,
  visits: Visit[],
  project: Projector,
  reserved: Box[],
  w: number,
  h: number,
  showLabels: boolean,
  options?: SummaryLayout & { scale: number; stickers: boolean }
) {
  const k = options?.scale ?? 1
  ctx.save()
  ctx.font = labelFont
  const size = visits.length > 6 ? 95 : visits.length > 3 ? 110 : visits.length > 1 ? 131 : 166
  const pins = visits.flatMap(({ place, arrival }) => {
    const point = project(coords(place))
    if (!point || point[2] < 0.02 || point[0] < -5 || point[1] < -5 || point[0] > w + 5 || point[1] > h + 5)
      return []
    const picture =
      options?.stickers === false ? '' : ((arrival ? legSticker(arrival) : stickerFor(place)) ?? 'camera.webp')
    const label = showLabels ? fitText(ctx, displayPlace(place).name, 155) : ''
    const width = label ? ctx.measureText(label).width + 26 : 0
    const imageSize = picture ? size : 0
    const box = {
      x: point[0],
      y: point[1],
      w: k * Math.max(width, imageSize, 18),
      h: k * Math.max(imageSize + (label ? 35 : 0), 18),
    }
    return [{ point, picture, label, width, imageSize, box, place, arrival }]
  })
  ctx.restore()
  const positions = placeVisits(
    pins.map((pin) => pin.box),
    reserved,
    w,
    h,
    options
  )
  return pins.map((pin, i) => ({
    ...pin,
    box: positions[i],
    k,
    picture: positions[i].w ? pin.picture : '',
    label: positions[i].w ? pin.label : '',
  }))
}

type Layout = ReturnType<typeof introLayout>

export function introStickers(ctx: Ctx, pins: Layout, time: number, color: string): MapHit[] {
  const hits: MapHit[] = []
  const step = Math.min(0.145, 0.47 / Math.max(pins.length - 1, 1))
  const opacity = ease((1 - time) / 0.17)
  if (!opacity) return hits
  const entries = pins.map((pin, index) => ({ ...pin, t: clamp((time - index * step) / 0.235) }))
  ctx.save()
  ctx.globalAlpha *= opacity
  // All leaders go under all of the artwork, including nearby city clusters.
  for (const {
    point: [x, y, a],
    box,
    picture,
    label,
    t,
  } of entries) {
    if (!t || (!picture && !label)) continue
    ctx.save()
    ctx.globalAlpha *= ease(t / 0.35) * a
    const dx = box.x - x,
      dy = box.y - y
    const end = 1 - Math.min(1, (box.w * 0.31) / Math.abs(dx || 0.01), (box.h * 0.33) / Math.abs(dy || 0.01))
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + dx * end, y + dy * end)
    ctx.strokeStyle = paper
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.strokeStyle = '#516865'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.restore()
  }
  entries.forEach(
    ({ point: [x, y, a], picture, label, width, imageSize, box, place, arrival, t, k }, index) => {
      ctx.save()
      ctx.globalAlpha *= a
      dot(ctx, x, y, color)
      if (t && (picture || label)) {
        const scale = pop(t)
        const side = index % 2 ? -1 : 1
        ctx.globalAlpha *= ease(t / 0.28)
        ctx.translate(box.x, box.y + (1 - scale) * 14)
        ctx.scale(scale * k, scale * k)
        ctx.rotate(side * (0.038 + (1 - scale) * 0.19))
        const offset = label ? -17 : 0
        if (picture) {
          ctx.save()
          ctx.shadowColor = '#263b4528'
          ctx.shadowBlur = 5
          ctx.shadowOffsetY = 4
          art(ctx, picture, 0, offset, imageSize)
          ctx.restore()
          const shine = Math.sin(t * Math.PI)
          if (shine > 0.01) {
            flare(ctx, side * imageSize * 0.48, offset - imageSize * 0.36, 12 * shine)
            flare(ctx, -side * imageSize * 0.52, offset - imageSize * 0.16, 8 * shine)
          }
        }
        if (label && ctx.globalAlpha) {
          const labelY = box.h / (2 * k) - 18
          card(ctx, -width / 2, labelY - 17, width, 34, 13, paper, ink, 2)
          ctx.font = labelFont
          ctx.fillStyle = ink
          ctx.textBaseline = 'middle'
          ctx.textAlign = 'center'
          ctx.fillText(label, 0, labelY + 1)
        }
        hits.push({ ...box, place, art: picture, arrival })
      } else if (t) hits.push({ x, y, w: 25, h: 25, place, arrival })
      ctx.restore()
    }
  )
  ctx.restore()
  return hits
}
