import { loaded } from '../assets'
import { clamp } from '../model'

export type Ctx = CanvasRenderingContext2D
export const ink = '#273943'
export const paper = '#fffdf5'
export const radians = Math.PI / 180
export const body = 'Nunito, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif'
export const handwriting = 'Caveat, Journal, "PingFang SC", sans-serif'
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function ease(x: number) {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}
export function pop(x: number) {
  const t = clamp(x) - 1
  return 1 + t * t * (2.68 * t + 1.68)
}
export function card(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color = paper,
  border = '',
  line = 1.8
) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fillStyle = color
  ctx.fill()
  if (border) {
    ctx.strokeStyle = border
    ctx.lineWidth = line
    ctx.stroke()
  }
}
export function fitText(ctx: Ctx, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text
  let temp = ''
  for (const c of text) {
    if (ctx.measureText(temp + c + '…').width > width) break
    temp += c
  }
  return temp + '…'
}
export function lettering(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  width: number,
  font = handwriting,
  color = ink
) {
  // WebKit caches invisible glyph runs if their first draw has zero opacity.
  if (!ctx.globalAlpha) return
  ctx.save()
  ctx.font = '700 ' + size + 'px ' + font
  const scale = clamp(width / Math.max(ctx.measureText(text).width, 1), 0.65)
  ctx.font = '700 ' + size * scale + 'px ' + font
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  const output = fitText(ctx, text, width)
  if (font === handwriting) {
    ctx.lineWidth = size * 0.019
    ctx.strokeStyle = color
    ctx.strokeText(output, x, y)
  }
  ctx.fillText(output, x, y)
  ctx.restore()
}

export function art(ctx: Ctx, key: string, x: number, y: number, size: number, rotate = 0, flip = false) {
  const img = loaded.get(key) ?? loaded.get('suitcase.webp')
  if (!img || size <= 0) return
  const s = size / Math.max(img.naturalWidth, img.naturalHeight)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotate * radians)
  ctx.scale(flip ? -s : s, s)
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
  ctx.restore()
}

function shape(ctx: Ctx, d: string, fill: string, stroke: string, line: number) {
  const path = new Path2D(d)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill(path)
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = line
    ctx.stroke(path)
  }
}

export function flare(ctx: Ctx, x: number, y: number, r: number, color = '#ffc757', tilt = 10) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(r / 12, r / 12)
  ctx.rotate(tilt * radians)
  shape(ctx, 'M1 -14 Q1 -3 11 0 Q2 3 0 14 Q-1 4 -11 .5 Q-2 -2 1 -14Z', color, '#745531', 1.45)
  ctx.restore()
}
function cloud(ctx: Ctx, x: number, y: number, size: number, flip = false) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(((flip ? -1 : 1) * size) / 155, size / 155)
  ctx.rotate(-0.045)
  shape(
    ctx,
    'M-59 16 C-90 14 -79 -16 -53 -11 C-47 -43 -1 -55 11 -15 C19 -34 47 -31 49 -8 C76 -11 91 17 58 17 Q19 20 -59 16Z',
    '#fffefa',
    '#748c94',
    2.5
  )
  shape(ctx, 'M-67 7Q-42 9 -12 8 M-1 9Q17 11 28 9 M-43 26l47 2 M42 26l23 0', '', '#acc8d2', 2.6)
  ctx.restore()
}

export function sky(ctx: Ctx, w: number, h: number, time: number) {
  const wide = w / h > 1.32,
    tall = h > w
  const dx = Math.sin(time * 0.62) * 7,
    dy = Math.cos(time * 0.85) * 5
  const top = tall ? 0.245 : 0.26
  cloud(ctx, w * (wide ? 0.179 : 0.096) + dx, h * (tall ? 0.31 : 0.374), wide ? 132 : 100)
  cloud(ctx, w * (wide ? 0.819 : 0.9) - dx, h * (tall ? 0.65 : 0.649), wide ? 158 : 113, true)
  flare(ctx, w * (wide ? 0.286 : 0.156), h * top + dy, 16)
  flare(ctx, w * (wide ? 0.264 : 0.124), h * (top + 0.027) + dy, 8, '#fda25c')
  flare(ctx, w * (wide ? 0.807 : 0.918), h * 0.381 - dy, 12, '#ffd064', -8)
  flare(ctx, w * (wide ? 0.225 : 0.135), h * 0.724 + dy, 10, '#ffb269')
  flare(ctx, w * (wide ? 0.742 : 0.827), h * (tall ? 0.813 : 0.874) - dy, 17, '#ffce4d', -9)
  flare(ctx, w * (wide ? 0.762 : 0.862), h * (tall ? 0.792 : 0.853) - dy, 7)
  ctx.save()
  ctx.translate(w * (wide ? 0.792 : 0.825), h * (tall ? 0.239 : 0.218) + dy)
  ctx.rotate(-0.11)
  shape(ctx, 'M-35 -12Q-20 -14 -15 -4 Q-10 -18 1 -19 M4 4 Q13 2 18 11 Q23 1 34 2', '', '#536673', 2.8)
  ctx.restore()
}

export function flourish(ctx: Ctx, x: number, y: number, scale: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  shape(ctx, 'M-104 7Q-52 -3 90 0L105 9Q-62 10 -99 19L-97 14Z', color, '', 0)
  shape(ctx, 'M-71 20Q-4 10 78 13', '', color, 2.2)
  ctx.restore()
}

export function title(ctx: Ctx, text: string, x: number, y: number, space: number, size: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-0.04)
  ctx.font = '700 ' + size + 'px ' + handwriting
  const tw = Math.min(space, ctx.measureText(text).width)
  flourish(ctx, tw * 0.07, size * 0.244, Math.min(tw / 212, 1.9), '#ffdd81')
  lettering(ctx, text, 0, 0, size, space)
  ctx.translate(tw * 0.5 + 2, -size * 0.33)
  shape(ctx, 'M1 0Q3 -12 9 -19 M12 7L29 -3 M14 20L31 21', '', '#e69238', 4.1)
  ctx.restore()
}
let grain: HTMLCanvasElement | undefined
export function texture(ctx: Ctx, w: number, h: number) {
  if (!grain) {
    grain = document.createElement('canvas')
    grain.width = grain.height = 192
    const c = grain.getContext('2d')!
    const pixels = c.createImageData(192, 192)
    let seed = 344
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const tone = seed % 3 ? 255 : 44
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = tone
      pixels.data[i + 3] = (seed >>> 16) % 8
    }
    c.putImageData(pixels, 0, 0)
  }
  ctx.fillStyle = ctx.createPattern(grain, 'repeat')!
  ctx.fillRect(0, 0, w, h)
}
