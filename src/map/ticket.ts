import { tr } from '../i18n'
import {
  dateRange,
  isStationary,
  legHeading,
  legMileage,
  modeName,
  vehicleKey,
  type Leg,
  type Project,
} from '../model'
import { art, body, card, flourish, ink, lettering, paper, type Ctx } from './ink'
import type { Reading } from './distanceMeter'
import type { Box } from './placement'

// The ticket belongs to the whole journey. Its paper, perforation and total
// never fade with the individual scenes, even for sub-second clips.
function ticket(ctx: Ctx, box: Box, stub: number) {
  ctx.translate(box.x, box.y)
  ctx.rotate(-0.015)
  const half = box.h / 2 - 3
  card(ctx, -box.w / 2, -half, box.w, 2 * half, Math.min(21, half * 0.4), paper, '#344b52', 2.3)
  if (!stub) return
  ctx.save()
  ctx.strokeStyle = '#abb5ac'
  ctx.lineWidth = 1.8
  ctx.setLineDash([5, 6])
  ctx.beginPath()
  const edge = box.w / 2 - stub
  ctx.moveTo(edge, 14 - half)
  ctx.lineTo(edge, half - 14)
  ctx.stroke()
  ctx.restore()
}

const span = (value: string) => value.replace(/,/g, '').length * 0.62 + (value.split(',').length - 1) * 0.25

function counter(ctx: Ctx, reading: Reading, x: number, y: number, width: number) {
  const { text, maximum, unit, fraction } = reading
  const size = Math.min(49, (width - 42) / span(maximum))
  ctx.save()
  ctx.translate(x, y)
  // Reveal the original pencil underline as the trip progresses.
  ctx.save()
  ctx.beginPath()
  ctx.rect(-width / 2, 0, width * fraction, 32)
  ctx.clip()
  flourish(ctx, 0, 9, width / 210, '#ffdf8c')
  ctx.restore()
  // A fixed type size and digit width prevent the counter from jittering.
  ctx.font = '800 ' + size + 'px ' + body
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = ink
  let left = -(span(text) * size + 42) / 2
  for (const char of text) {
    const advance = size * (char === ',' ? 0.25 : 0.62)
    ctx.fillText(char, left + advance / 2, 0)
    left += advance
  }
  lettering(ctx, unit, left + 23, 5, 23, 39, body, '#355b5a')
  ctx.restore()
}

export function travelHeading(ctx: Ctx, leg: Leg, p: Project, box: Box, running?: Reading) {
  const reading = p.showDistance ? legMileage(leg) : ''
  const date = p.showDates ? leg.dateLabel || dateRange(leg) : ''
  const details = [date, modeName(leg)].filter(Boolean).join('  ·  ')
  const stub = running ? (box.w > 550 ? 222 : 194) : p.showDistance ? (box.w >= 570 ? 154 : 139) : 0
  const center = (box.w - stub) / 2
  const label = tr('累计里程', 'Running total')
  ctx.save()
  ticket(ctx, box, stub)
  if (running) {
    lettering(ctx, label, center, -31, 24, stub - 23, body, '#486468')
    counter(ctx, running, center, 15, stub - 25)
  } else if (stub) {
    if (reading) {
      const [value, unit] = reading.split(' ')
      flourish(ctx, center, -7, (stub - 28) / 210, '#ffdf8c')
      lettering(ctx, value, center, -13, 38, stub - 15, body)
      lettering(ctx, unit, center, 23, 24, stub - 14, body, '#355b5a')
    } else art(ctx, vehicleKey(leg) + '.webp', center, 0, 71, -7)
  }
  const x = -stub / 2
  const width = box.w - stub - 28
  if (running && reading) {
    lettering(ctx, legHeading(leg), x, -39, 36, width)
    lettering(ctx, details, x, 3, 23, width, body, '#586c71')
    lettering(ctx, tr('本段 ' + reading, reading + ' this trip'), x, 38, 24, width, body, '#344b52')
  } else if (isStationary(leg.mode) && p.showLabels && (running || !stub)) {
    art(ctx, vehicleKey(leg) + '.webp', -box.w / 2 + 51, 0, 63, -7)
    lettering(ctx, details, x + 36, 1, 27, width - 75, body, '#486468')
  } else {
    lettering(ctx, legHeading(leg), x, -18, 39, width)
    lettering(ctx, details, x, 26, 24, width, body, '#586c71')
  }
  ctx.restore()
}

export function distanceBanner(ctx: Ctx, box: Box, reading: Reading) {
  const stub = 240
  ctx.save()
  ticket(ctx, box, stub)
  lettering(ctx, tr('累计里程', 'Running total'), -stub / 2, 0, 26, box.w - stub - 20, body, '#486468')
  counter(ctx, reading, (box.w - stub) / 2, -2, stub - 32)
  ctx.restore()
}
