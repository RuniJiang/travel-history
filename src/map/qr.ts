import type { Language } from '../i18n'
import type { Ctx } from './ink'

export function editorLink(lang: Language) {
  return lang === 'en' ? 'https://runi-jiang.com/travel/en' : 'https://runi-jiang.com/travel'
}

// QR version 3, correction level Q. The low bit is the leftmost module.
// Run node --import tsx scripts/qr.mjs after changing either public URL.
const codes = {
  zh: [
    0x1fc5f27f, 0x105bd541, 0x17543e5d, 0x1752d35d, 0x174ead5d, 0x10523a41, 0x1fd5557f, 0x0008b300, 0x0b7b097a,
    0x0f0ff036, 0x036773ee, 0x10030185, 0x0a6d455e, 0x1547d501, 0x1288b5d6, 0x073cc411, 0x1296c176, 0x073c1713,
    0x121b18eb, 0x0cf1af3b, 0x07fb0c47, 0x071e8300, 0x0559e87f, 0x1b1d7f41, 0x19fa6f5d, 0x0e864b5d, 0x1db6945d,
    0x176d1141, 0x01b8927f,
  ],
  en: [
    0x1fcf877f, 0x1044f441, 0x175e8d5d, 0x174d9f5d, 0x1744b85d, 0x104cdf41, 0x1fd5557f, 0x00179300, 0x16f1c9ea,
    0x10f05db5, 0x09ccb6d7, 0x0ffc3104, 0x00c6e77a, 0x0ab890ab, 0x1822f554, 0x18c28a2f, 0x183eceea, 0x18c2a990,
    0x18b17b51, 0x1b0e1c20, 0x15f1cb45, 0x19115300, 0x0f53317f, 0x0514eb41, 0x13f3ec5d, 0x0978415d, 0x171c5e5d,
    0x0893b941, 0x0b125e7f,
  ],
}

// Allow at least 148 output pixels (4 px per module) if the video may be downscaled.
export function drawEditorQR(ctx: Ctx, x: number, y: number, size: number, lang: Language): void {
  const rows = codes[lang]
  const modules = rows.length + 8 // Four blank modules on each side.
  const { a, b, c, d, e, f } = ctx.getTransform()
  const side = Math.round(size * Math.min(Math.hypot(a, b), Math.hypot(c, d)))
  if (!(side > 0)) return

  ctx.save()
  if (b === 0 && c === 0) {
    // Snap in backing-store pixels, even for fractional export or preview scales.
    const left = Math.round(e + a * (x + size / 2) - side / 2)
    const top = Math.round(f + d * (y + size / 2) - side / 2)
    ctx.setTransform(1, 0, 0, 1, left, top)
  } else {
    // Follow a rotated parent card without changing its local layout.
    ctx.translate(x, y)
    ctx.scale(size / side, size / side)
  }

  ctx.shadowColor = 'transparent'
  ctx.filter = 'none'
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, side, side)
  ctx.fillStyle = '#101820'
  // Use equal whole-pixel modules. Subpixel rendering is only for tiny previews.
  const pitch = Math.floor(side / modules) || side / modules
  const offset = Math.floor((side - pitch * rows.length) / 2)
  for (let row = 0; row < rows.length; row++) {
    for (let col = 0; col < rows.length; col++) {
      if (rows[row] & (1 << col)) ctx.fillRect(offset + col * pitch, offset + row * pitch, pitch, pitch)
    }
  }
  ctx.restore()
}
