import { clamp, maxTripPhotos, type DistancePosition } from '../model'
import type { Box } from './placement'

export type ShotLayout = {
  x: number
  y: number
  heading: Box
  globe?: Box
  banner?: Box
  note?: Box
  album?: Box
  limits?: { dx: number; dy: number }
}

type Overlays = { distance: boolean; globe: boolean; position: DistancePosition }

// Use the same reserved boxes for the camera, place labels, album and overlays.
// The ticket, locator and counter never move when a clip gains or loses photos.
export function shotLayout(
  w: number,
  h: number,
  photos: boolean,
  options: Overlays = { distance: true, globe: true, position: 'ticket' },
  caption = ''
): ShotLayout {
  const wide = w > h,
    tall = h >= 1000,
    square = w === h
  const merged = options.distance && options.position === 'ticket'
  const top = tall ? 113 : (square ? 83 : 95) + (merged ? 9 : 0)
  const width = wide ? (merged ? 612 : options.distance ? 528 : 444) : options.globe ? 504 : merged ? 612 : 590
  const heading = {
    x: wide ? width / 2 + 31 : options.globe ? 281 : w / 2,
    y: top,
    w: width,
    h: merged ? 146 : 123,
  }
  const diameter = wide ? 150 : square ? 122 : 136
  const globe = options.globe
    ? { x: w - diameter / 2 - (wide ? 31 : 29), y: wide ? 104 : top, w: diameter, h: diameter }
    : undefined
  const banner =
    options.position === 'bottom' && options.distance
      ? {
          x: wide ? 238 : w / 2,
          y: h - (wide ? 78 : tall ? 111 : square ? 61 : 68),
          w: 412,
          h: square ? 78 : 88,
        }
      : undefined
  const freeTop = heading.y + heading.h / 2 + 3
  const bottom = banner ? banner.y - banner.h / 2 - 19 : h - (tall ? 66 : 18)
  const note =
    caption && !photos
      ? {
          x: wide && banner ? 909 : w / 2,
          y: banner ? (wide ? banner.y : bottom - 34) : h - (h > w ? 105 : 59),
          w: Math.min(wide && banner ? 665 : w - 50, caption.length * 32 + 66),
          h: 70,
        }
      : undefined
  const fixed = { heading, globe, banner, note }
  if (!photos) {
    if (!wide && banner) {
      const end = note ? note.y - 42 : bottom
      return {
        ...fixed,
        x: w / 2,
        y: (freeTop + end) / 2,
        limits: { dx: w * 0.234, dy: (end - freeTop) * 0.315 },
      }
    }
    return {
      ...fixed,
      x: w / 2,
      y: h * (wide ? (merged ? 0.53 : 0.51) : h > w ? 0.521 : 0.567),
    }
  }
  if (wide) {
    const start = globe ? globe.y + globe.h / 2 + 12 : 62
    return {
      ...fixed,
      x: 414,
      y: banner ? 372 : 395,
      album: { x: 1034, y: (start + 676) / 2, w: 454, h: 676 - start },
      limits: { dx: 228, dy: 154 },
    }
  }
  const height = banner ? (tall ? 459 : square ? 241 : 315) : tall ? 510 : square ? 306 : 390
  const albumTop = bottom - height
  return {
    ...fixed,
    x: w / 2,
    y: (freeTop + albumTop) / 2 + 1,
    album: { x: w / 2, y: albumTop + height / 2, w: tall ? 574 : 504, h: height },
    limits: { dx: 172, dy: (albumTop - freeTop) * 0.28 },
  }
}

export function overlayBoxes(shot: ShotLayout) {
  return [shot.heading, shot.globe, shot.banner, shot.album, shot.note].filter((box): box is Box => !!box)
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
  const sin = Math.abs(Math.sin(a)),
    cos = Math.cos(a)
  const maxHeight = !horizontal && aspect < 1 && count === 3 ? 0.485 : mh
  // Fit the rotated paper (including its asymmetric borders) before positioning it.
  // A panorama can be too tall to fit above the counter even if its center is clamped.
  const wt = Math.min(
    mw * w - pad * 2,
    (maxHeight * h - pad * 2.65) * aspect,
    (w - pad * (2 * cos + 2.65 * sin)) / (cos + sin / aspect),
    (h - pad * (2 * sin + 2.65 * cos)) / (sin + cos / aspect)
  )
  const ht = wt / aspect
  // Pull thin prints closer together so portraits still overlap on a
  // horizontal fan and wide panoramas still overlap in a vertical stack.
  const sx = Math.min(w, (wt + 2 * pad) * (horizontal && count === 2 ? 1.93 : 3))
  const sy = Math.min(h, (ht + 2.65 * pad) * (horizontal ? 2 : count === 2 ? 2.2 : 2.76))
  // Prevent a rotated portrait or panorama from touching the map, ticket
  // or caption. All four corners stay within the reserved region.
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
