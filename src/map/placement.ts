import { clamp } from '../model'

export type Box = { x: number; y: number; w: number; h: number }

export function overlaps(a: Box, b: Box, margin: number) {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + margin && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + margin
}

// Lay out a whole page before the first sticker appears. Newcomers never
// bump earlier stickers, and scrubbing to the same frame gives the same pose.
export interface SummaryLayout {
  cx: number
  cy: number
  corridor: Box[]
}
export function placeVisits(
  pins: Box[],
  reserved: Box[],
  w: number,
  h: number,
  compact?: SummaryLayout
): Box[] {
  const placed: Box[] = []
  const dots = pins.map(({ x, y }) => ({ x, y, w: 17, h: 17 }))
  for (const pin of pins) {
    let best: Box | undefined
    let score = Infinity
    const angle = Math.atan2(pin.y - (compact?.cy ?? h / 2), pin.x - (compact?.cx ?? w / 2))
    for (const extra of [0, 38, 83, 132, 192, 267, 350]) {
      for (let n = 0; n < 16; n++) {
        const a = (n * Math.PI) / 8
        const dx = Math.cos(a),
          dy = Math.sin(a)
        const r = Math.min((pin.w / 2 + 19) / Math.abs(dx), (pin.h / 2 + 19) / Math.abs(dy)) + extra
        const x = clamp(pin.x + r * dx, pin.w / 2 + 16, w - pin.w / 2 - 16)
        const y = clamp(pin.y + r * dy, pin.h / 2 + 16, h - pin.h / 2 - 16)
        const b = { x, y, w: pin.w, h: pin.h }
        if (
          reserved.some((box) => overlaps(b, box, 9)) ||
          placed.some((box) => overlaps(b, box, compact ? 7 : 12))
        )
          continue
        const coversPin = dots.some((dot) => overlaps(b, dot, 5))
        const distance = Math.hypot(x - pin.x, y - pin.y)
        const blocksRoute = compact?.corridor.some((point) => overlaps(b, point, 4))
        const cost = distance - 33 * Math.cos(a - angle) + (coversPin ? 500 : 0) + (blocksRoute ? 79 : 0)
        if (cost < score) {
          score = cost
          best = b
        }
      }
      if (score < (compact ? 114 : 400)) break
    }
    // A one-page map keeps a pin even when there is no safe label position.
    if (compact && (!best || score > 400)) {
      placed.push({ ...pin, w: 0, h: 0 })
      continue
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

export function labelSlot(
  x: number,
  y: number,
  width: number,
  height: number,
  imageSize: number,
  prefer: number,
  boxes: Box[],
  w: number,
  h: number,
  focused: boolean
) {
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
  return (
    (focused
      ? clear.find((b) => Math.abs(b.x - x) >= b.w / 2 + 29 || Math.abs(b.y - y) >= b.h / 2 + 29)
      : undefined) ??
    clear.find((b) => Math.abs(b.x - x) >= b.w * 0.42 || Math.abs(b.y - y) >= b.h * 0.45) ??
    (focused ? slots[0] : null)
  )
}
