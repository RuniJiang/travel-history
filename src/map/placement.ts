import { clamp } from '../model'

export type Box = { x: number; y: number; w: number; h: number }

export function overlaps(a: Box, b: Box, margin: number) {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + margin && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + margin
}

// Lay out a whole page before the first sticker appears. Newcomers never
// bump earlier stickers, and scrubbing to the same frame gives the same pose.
export function placeVisits(pins: Box[], reserved: Box[], w: number, h: number): Box[] {
  const placed: Box[] = []
  const dots = pins.map(({ x, y }) => ({ x, y, w: 17, h: 17 }))
  for (const pin of pins) {
    let best: Box | undefined
    let score = Infinity
    const angle = Math.atan2(pin.y - h / 2, pin.x - w / 2)
    for (const extra of [0, 38, 83, 132, 192, 267, 350]) {
      for (let n = 0; n < 16; n++) {
        const a = (n * Math.PI) / 8
        const dx = Math.cos(a),
          dy = Math.sin(a)
        const r = Math.min((pin.w / 2 + 19) / Math.abs(dx), (pin.h / 2 + 19) / Math.abs(dy)) + extra
        const x = clamp(pin.x + r * dx, pin.w / 2 + 16, w - pin.w / 2 - 16)
        const y = clamp(pin.y + r * dy, pin.h / 2 + 16, h - pin.h / 2 - 16)
        const b = { x, y, w: pin.w, h: pin.h }
        if (reserved.some((box) => overlaps(b, box, 9)) || placed.some((box) => overlaps(b, box, 12))) continue
        const coversPin = dots.some((dot) => overlaps(b, dot, 5))
        const distance = Math.hypot(x - pin.x, y - pin.y)
        const cost = distance - 33 * Math.cos(a - angle) + (coversPin ? 500 : 0)
        if (cost < score) {
          score = cost
          best = b
        }
      }
      if (score < 400) break
    }
    // An exceptionally crowded view still has space for eight stickers in
    // rows below the title. This also handles many pins at the same pixel.
    if (!best) {
      const top = reserved[0] ? reserved[0].y + reserved[0].h / 2 + 16 : 16
      const cell = (h - top - 12) / 3
      return pins.map((p, i) => ({
        ...p,
        x: (((i % 3) + 0.5) * w) / 3,
        y: top + (Math.floor(i / 3) + 0.5) * cell,
      }))
    }
    placed.push(best)
  }
  return placed
}
