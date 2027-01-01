import { clamp, maxTripPhotos } from '../model'
import type { Box } from './placement'

export type ShotLayout = {
  x: number
  y: number
  headingY: number
  insetX: number
  album?: Box
  limits?: { dx: number; dy: number }
}

// Fit the actual geography in the free area. The reserved region is stable
// for the whole clip, even when portrait and landscape photos alternate.
export function shotLayout(w: number, h: number, photos: boolean): ShotLayout {
  const wide = w > h
  if (!photos)
    return {
      x: w / 2,
      y: h * (wide ? 0.51 : h > w ? 0.521 : 0.567),
      headingY: h > w ? 123 : 95,
      insetX: w - 116,
    }
  if (wide)
    return {
      x: 414,
      y: 395,
      headingY: 95,
      insetX: 726,
      album: { x: 1034, y: h / 2 + 5, w: 454, h: 606 },
      limits: { dx: 228, dy: 154 },
    }
  const tall = h >= 1000
  const square = h === w
  const height = tall ? 510 : square ? 306 : 390
  const top = h - height - (tall ? 66 : 18)
  const headingY = tall ? 113 : 82
  const freeTop = headingY + 64
  return {
    x: w / 2,
    y: (freeTop + top) / 2 + 1,
    headingY,
    insetX: w - 116,
    album: { x: w / 2, y: top + height / 2, w: tall ? 574 : 504, h: height },
    limits: { dx: 172, dy: (top - freeTop) * 0.28 },
  }
}

// Derive the entire stack from clip time. Scrubbing backwards or exporting a
// second time should reveal exactly the same cards. Old drafts can contain
// more than three images, so start a new stack instead of discarding images.
export function albumFrame(count: number, seconds: number, progress: number) {
  if (!count || progress < 0) return
  const pos = clamp(progress) * count
  const index = Math.min(count - 1, Math.floor(pos))
  const start = index - (index % maxTripPhotos)
  const local = pos - index
  const phase = clamp(local / Math.min(0.51, (0.27 * count) / (0.72 * seconds)))
  const clear = index === start + maxTripPhotos - 1 && index < count - 1
  return { start, index, phase, exit: clear ? clamp((local - 0.78) / 0.22) : 0 }
}

type Slot = [x: number, y: number, width: number, height: number, degrees: number]
// Offsets and sizes in the space reserved for the album. Fan cards down
// the margin on landscape film and across the bottom on narrower formats.
const across: Slot[][] = [
  [[0, 0, 0.88, 0.91, -4]],
  [
    [-0.162, -0.093, 0.59, 0.71, -8],
    [0.161, 0.083, 0.61, 0.71, 6],
  ],
  [
    [-0.196, -0.13, 0.5, 0.6, -9],
    [0.194, -0.117, 0.5, 0.61, 8],
    [0.004, 0.145, 0.55, 0.61, -4],
  ],
]
const down: Slot[][] = [
  [[0, 0, 0.89, 0.91, -5]],
  [
    [-0.085, -0.155, 0.72, 0.61, -8],
    [0.081, 0.145, 0.74, 0.62, 6],
  ],
  [
    [-0.083, -0.256, 0.73, 0.389, -8],
    [0.086, -0.02, 0.72, 0.401, 7],
    [-0.043, 0.231, 0.79, 0.445, -4],
  ],
]

export function cardSlot(box: Box, count: number, index: number, aspect: number) {
  const small = box.h < 400
  const pad = small ? 8 : 12
  const caption = small ? 51 : 66
  const w = box.w - 14,
    h = box.h - caption - 12
  const horizontal = box.w > box.h
  const [dx, dy, mw, mh, angle] = (horizontal ? across : down)[count - 1][index]
  const a = (angle * Math.PI) / 180
  const maxHeight = !horizontal && aspect < 1 && count === 3 ? 0.485 : mh
  const wt = Math.min(mw * w - pad * 2, (maxHeight * h - pad * 2.65) * aspect)
  const ht = wt / aspect
  // Pull thin prints closer together so portraits still overlap on a
  // horizontal fan and wide panoramas still overlap in a vertical stack.
  const sx = Math.min(w, (wt + 2 * pad) * (horizontal && count === 2 ? 1.93 : 3))
  const sy = Math.min(h, (ht + 2.65 * pad) * (horizontal ? 2 : count === 2 ? 2.2 : 2.76))
  // Prevent a rotated portrait or panorama from touching the map, ticket
  // or caption. All four corners stay within the reserved region.
  const sin = Math.abs(Math.sin(a)),
    cos = Math.cos(a)
  const bw = (wt + 2 * pad) * cos + (ht + 2.65 * pad) * sin
  const bh = (ht + 2.65 * pad) * cos + (wt + 2 * pad) * sin
  return {
    x: box.x + clamp(dx * sx, (bw - w) / 2, (w - bw) / 2),
    y: box.y - caption / 2 + clamp(dy * sy, (bh - h) / 2, (h - bh) / 2),
    angle: a,
    w: wt,
    h: ht,
    pad,
  }
}
