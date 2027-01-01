import { loaded } from '../assets'
import { displayPlace } from '../geo'
import type { Leg } from '../model'
import { card, ease, handwriting, lettering, mix, pop, type Ctx } from './ink'
import { albumFrame, cardSlot } from './photoLayout'
import type { Box } from './placement'

function tape(ctx: Ctx, i: number, width: number, pad: number) {
  ctx.save()
  const w = Math.min(pad * 7.5, width * 0.47),
    h = pad * 1.76
  ctx.translate([-0.05, 0.08, -0.06][i] * width, 1)
  ctx.rotate([-0.11, 0.087, -0.055][i])
  ctx.fillStyle = ['#f7cf7fd9', '#efaa9ad9', '#91cabbdf'][i]
  ctx.fillRect(-w / 2, -h / 2, w, h)
  ctx.fillStyle = '#fff9dd61'
  for (let x = -w / 2 + 4; x < w / 2 - 3; x += pad * 0.7) ctx.fillRect(x, -h / 2, 1.2, h)
  ctx.restore()
}

function photograph(
  ctx: Ctx,
  image: HTMLImageElement,
  i: number,
  width: number,
  height: number,
  pad: number,
  caption?: string
) {
  const bottom = caption ? pad * 4 : pad * 1.65
  const top = -(height + pad + bottom) / 2
  const paperWidth = caption ? Math.max(pad * 16, width) : width
  ctx.shadowColor = '#12201e44'
  ctx.shadowOffsetY = pad * 0.52
  ctx.shadowBlur = pad * 1.28
  card(ctx, -paperWidth / 2 - pad, top, paperWidth + 2 * pad, height + pad + bottom, 5, '#fffefa')
  ctx.shadowColor = 'transparent'
  ctx.drawImage(image, -width / 2, top + pad, width, height)
  if (caption) lettering(ctx, caption, 0, top + pad + height + bottom * 0.5, pad < 12 ? 25 : 32, paperWidth - 6)
  ctx.translate(0, top)
  tape(ctx, i, paperWidth, pad)
}

function stackLabel(ctx: Ctx, box: Box, text: string) {
  const small = box.h < 400
  const size = small ? 24 : 30
  ctx.save()
  ctx.font = '700 ' + size + 'px ' + handwriting
  const width = Math.min(box.w - 40, Math.max(124, ctx.measureText(text).width + 48))
  const height = small ? 39 : 48
  ctx.translate(box.x, box.y + box.h / 2 - height / 2 - 6)
  ctx.rotate(-0.025)
  ctx.shadowColor = '#152f3026'
  ctx.shadowBlur = 6
  ctx.shadowOffsetY = 3
  card(ctx, -width / 2, -height / 2, width, height, 4, '#fffdf4')
  ctx.shadowColor = 'transparent'
  lettering(ctx, text, 0, 1, size, width - 24)
  ctx.restore()
}

export function photoAlbum(ctx: Ctx, leg: Leg, box: Box, seconds: number, progress: number, fade: number) {
  const frame = albumFrame(leg.photos.length, seconds, progress)
  if (!frame || !fade) return
  const { index, start, phase, exit } = frame
  const entering = ease(phase)
  const count = index - start + 1
  const caption = leg.note || displayPlace(leg.to).name
  ctx.save()
  ctx.globalAlpha *= fade * (1 - ease(exit))
  for (let i = 0; i < count; i++) {
    const image = loaded.get(leg.photos[start + i])
    if (!image) continue
    const aspect = image.naturalWidth / image.naturalHeight
    const newest = i === count - 1
    ctx.save()
    if (newest) ctx.globalAlpha *= entering
    if (leg.photos.length === 1) {
      const pad = box.h < 400 ? 10 : 16
      const w = Math.min(box.w - pad * 2 - 42, (box.h - pad * 5 - (pad < 12 ? 32 : 48)) * aspect)
      const scale = 0.79 + 0.21 * pop(phase)
      ctx.translate(box.x, box.y + 15 * (1 - entering))
      ctx.scale(scale, scale)
      ctx.rotate((pad < 12 ? -0.032 : -0.052) - 0.065 * (1 - entering))
      photograph(ctx, image, 0, w, w / aspect, pad, caption)
    } else {
      const dest = cardSlot(box, count, i, aspect)
      const prev = newest ? dest : cardSlot(box, count - 1, i, aspect)
      const side = i === 1 ? 1 : -1
      // Let the previous prints settle behind the one just laid down.
      const x = mix(prev.x, dest.x, entering)
      const y = mix(prev.y, dest.y, entering)
      const angle = mix(prev.angle, dest.angle, entering)
      const rest = newest ? 1 - entering : 0
      const scale = newest ? 0.73 + 0.27 * pop(phase) : 1
      ctx.translate(x + side * 19 * rest, y + 23 * rest)
      ctx.scale(scale, scale)
      ctx.rotate(angle + side * 0.105 * rest)
      photograph(ctx, image, i, mix(prev.w, dest.w, entering), mix(prev.h, dest.h, entering), dest.pad)
    }
    ctx.restore()
  }
  if (leg.photos.length > 1) {
    if (count === 1) ctx.globalAlpha *= entering
    stackLabel(ctx, box, caption)
  }
  ctx.restore()
}
