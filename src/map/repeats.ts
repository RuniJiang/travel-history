import { coords, isStationary, type Leg, type RepeatStyle } from '../model'
import type { Ctx } from './ink'
import type { screenPath } from './motion'
import { overlaps, type Box } from './placement'

type RoutePath = ReturnType<typeof screenPath>
const lanes = 4
const height = 37
const badgeFont = '800 24px Nunito, system-ui, sans-serif'

// Assign lanes in playback order, independent of how many more trips follow.
// Indices are into the visible timeline, including intervening check-ins.
export function repeatPlan(legs: Leg[], style: RepeatStyle) {
  const groups = new Map<string, number[]>()
  const limit = style === 'lanes' ? lanes : 1
  let repeatPreview: number | undefined
  let maxOrdinal = 0
  const rows = legs.map((leg, index) => {
    const flight = leg.mode === 'plane' || leg.mode === 'ufo'
    const journey = !leg.hidden && !isStationary(leg.mode)
    if (!journey || leg.track) return { source: index, flight, lane: 0, draw: journey, repeated: false }
    const pair = [coords(leg.from).join(','), coords(leg.to).join(',')].sort().join('/')
    const key = pair + (flight ? '/air' : '/surface')
    const indices = groups.get(key) ?? []
    const ordinal = indices.length
    // Preview the most frequently repeated pair at its final arrival.
    if (ordinal > maxOrdinal) {
      maxOrdinal = ordinal
      repeatPreview = index
    }
    indices.push(index)
    groups.set(key, indices)
    return {
      source: indices[0],
      flight,
      lane: Math.min(ordinal, limit - 1),
      draw: ordinal < limit,
      repeated: ordinal >= limit,
    }
  })
  const badges = style === 'single' ? [] : [...groups.values()].filter((group) => group.length > limit)
  return { rows, repeatPreview, badges, limit }
}

function badgePosition(path: RoutePath, side: number, w: number, h: number, width: number, boxes: Box[]) {
  // Start on the outer edge of the fan. Try wider offsets to clear the
  // reserved vehicle corridor and slide along the line to dodge labels.
  const gap = Math.max(33, 8 + (Math.abs(path.nx) * width + Math.abs(path.ny) * height) / 2)
  let fallback
  for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9]) {
    const anchor = path(path.lo + (path.hi - path.lo) * t)
    if (!anchor) continue
    const [ax, ay, alpha = 1] = anchor
    if (alpha < 0.08 || ax < 0 || ay < 0 || ax > w || ay > h) continue
    for (const offset of [gap, gap + 20, gap + 40]) {
      const x = ax + side * path.nx * offset,
        y = ay + side * path.ny * offset
      const box = { x, y, w: width, h: height }
      if (x < width / 2 + 6 || x > w - width / 2 - 6 || y < height / 2 + 6 || y > h - height / 2 - 6) continue
      if (boxes.some((b) => overlaps(box, b, 5))) continue
      const position = { box, ax, ay, alpha }
      const leader = { x: (x + ax) / 2, y: (y + ay) / 2, w: Math.abs(x - ax), h: Math.abs(y - ay) }
      if (!boxes.some((b) => overlaps(leader, b, 2))) return position
      // The whole active arc may be reserved for the vehicle, which is
      // painted over the leader. Keep the first clear tag in that case.
      fallback ??= position
    }
  }
  return fallback
}

export type CountTag = NonNullable<ReturnType<typeof badgePosition>> & { label: string }

// Reserve space for counts first on a static poster. On a moving map the
// persistent city stickers take priority and the counts fit around them.
export function placeBadges(
  ctx: Ctx,
  plan: ReturnType<typeof repeatPlan>,
  path: (index: number) => RoutePath,
  completed: number,
  boxes: Box[],
  activeIndex = -1
) {
  const tags: CountTag[] = []
  if (!plan.badges.length || completed <= plan.limit) return tags
  const m = ctx.getTransform()
  const w = ctx.canvas.width / m.a,
    h = ctx.canvas.height / m.d
  ctx.save()
  ctx.font = badgeFont
  for (const group of plan.badges) {
    if (group[plan.limit] >= completed || (activeIndex >= 0 && !group.includes(activeIndex))) continue
    let count = plan.limit + 1
    while (count < group.length && group[count] < completed) count++
    const label = '×' + count
    const width = Math.max(51, Math.ceil(ctx.measureText(label).width) + 20)
    // If the outer edge is blocked, anchor on the opposite edge so the
    // leader never crosses the whole fan. In solo mode only one lane is drawn.
    const outer = path(group[plan.limit - 1])
    const position =
      badgePosition(outer, 1, w, h, width, boxes) ??
      badgePosition(activeIndex >= 0 || plan.limit === 1 ? outer : path(group[0]), -1, w, h, width, boxes)
    if (!position) continue
    boxes.push(position.box)
    tags.push({ ...position, label })
  }
  ctx.restore()
  return tags
}

export function drawBadges(ctx: Ctx, tags: CountTag[], color: string) {
  if (!tags.length || !ctx.globalAlpha) return
  ctx.save()
  ctx.setLineDash([])
  ctx.font = badgeFont
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const { box, ax, ay, alpha, label } of tags) {
    const { x, y, w: width } = box
    ctx.save()
    ctx.globalAlpha *= alpha
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(x, y)
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(ax, ay, 3.7, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.fill()
    ctx.strokeStyle = '#fffdf5'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.beginPath()
    ctx.roundRect(x - width / 2, y - box.h / 2, width, box.h, 11)
    ctx.fillStyle = '#fffdf5'
    ctx.fill()
    ctx.strokeStyle = '#273943'
    ctx.lineWidth = 1.8
    ctx.stroke()
    ctx.fillStyle = '#273943'
    ctx.fillText(label, x, y + 1)
    ctx.restore()
  }
  ctx.restore()
}
