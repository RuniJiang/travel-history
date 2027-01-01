import { getLanguage } from '../i18n'
import {
  coords,
  dimensions,
  displayTitle,
  mileage,
  palettes,
  timeline,
  vehicleKey,
  type Project,
} from '../model'
import { createFlatMap } from './flat'
import {
  art,
  body,
  card,
  ease,
  flare,
  flourish,
  handwriting,
  ink,
  lettering,
  paper,
  sky,
  texture,
  title,
  type Ctx,
} from './ink'
import { introLayout, introStickers } from './intro'
import { homeView, routeMotion, type Projector } from './motion'
import { paperGlobe } from './paper.js'
import type { Box } from './placement'
import { drawEditorQR, editorLink } from './qr'
import { routeHistory } from './trails'
import { drawBadges, type CountTag } from './repeats'

type Page = 'intro' | 'outro' | 'image'

function perforation(ctx: Ctx, x1: number, y1: number, x2: number, y2: number) {
  ctx.save()
  ctx.lineWidth = 1.8
  ctx.strokeStyle = '#9da7a2'
  ctx.setLineDash([6, 7])
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
  ctx.restore()
}

// The standalone PNG and both bookends use the same ordering and coordinates.
// Encode no intermediate frames and keep the original project untouched.
export function mapPoster(p: Project, kind: Page = 'image') {
  const t = timeline(p)
  const { width: w, height: h } = dimensions(p.ratio, 720)
  const wide = w > h
  const tall = h > 1000
  const home = homeView(t.legs)
  const routes = t.legs.map((l) => routeMotion(l, w, h))
  const history = routeHistory(t.legs, routes, p.repeatStyle)
  const palette = palettes[p.theme]
  const intro = kind === 'intro'
  const qr = !intro && p.showQR
  const ticket = kind === 'outro' || qr
  const name = displayTitle(p.title, p.customTitle)
  const total = p.showDistance ? mileage(t.stats.km) : ''
  const icons = Array.from(new Map(t.legs.map((l) => [l.mode, vehicleKey(l)])).values())
  const reserved: Box[] = []
  const codeSize = wide ? 222 : 166
  const qrHeight = codeSize + 28
  const panel = wide
    ? { x: w - 255, y: h / 2, w: 428, h: (total ? 274 : 191) + (qr ? qrHeight : 0) }
    : { x: w / 2, y: h - (tall ? 186 : 145), w: 640, h: qr ? 222 : total ? 209 : 145 }
  const codeX = wide ? panel.x - panel.w / 2 + 14 : panel.x + panel.w / 2 - 196
  const codeY = wide ? panel.y + panel.h / 2 - codeSize - 14 : panel.y - panel.h / 2 + 10
  const gap = tall ? 57 : 24
  const headY = wide ? 55 : tall ? 144 : h > 720 ? 85 : 54
  const kmY = wide ? 59 : headY + (tall ? 87 : 68)
  const iconsY = wide ? 57 : h - (tall ? 139 : h > 720 ? 82 : 56)
  const area = { x: 22, y: gap, w: w - 44, h: h - 2 * gap }
  if (ticket) {
    reserved.push({ ...panel, h: panel.h + 29, w: panel.w + 17 })
    if (wide) area.w = panel.x - panel.w / 2 - area.x - 28
    else area.h = panel.y - panel.h / 2 - area.y - 32
  } else {
    const extent = wide ? 107 : (total ? kmY : headY) + 46
    reserved.push({ x: w / 2, y: extent / 2, w, h: extent })
    if (!wide) reserved.push({ x: w / 2, y: iconsY, w, h: 94 })
    area.y = extent
    area.h = (wide ? h - 23 : iconsY - 45) - area.y
    if (wide && !p.flatMap) {
      area.y = 101
      area.h = h - 120
    }
  }
  function fitFlat() {
    const map = createFlatMap(t.legs, area)
    // An illustrated arc can rise above the geographic outline, especially
    // near the poles. Fit its outer lane between the title and the recap.
    let low = area.y,
      high = area.y + area.h
    for (const [i, route] of routes.entries()) {
      if (!route.distance || route.track || history.repeated(i)) continue
      const path = history.path(i, map.project)
      for (let k = 1; k < 18; k++) {
        const point = path(k / 18)
        if (!point) continue
        low = Math.min(low, point[1] - 12)
        high = Math.max(high, point[1] + 12)
      }
    }
    const top = Math.min(0.23 * area.h, (area.y - low) * 1.16)
    const bottom = Math.min(0.23 * area.h, (high - area.y - area.h) * 1.16)
    if (top < 1 && bottom < 1) return map
    return createFlatMap(t.legs, { ...area, y: area.y + top, h: area.h - top - bottom })
  }
  const flat = p.flatMap ? fitFlat() : undefined
  let layout: ReturnType<typeof introLayout> | undefined
  let tags: CountTag[] = []

  function souvenirs(ctx: Ctx, x: number, y: number, space: number, size: number) {
    const step = Math.min(size * 1.31, space / Math.max(1, icons.length))
    icons.forEach((key, i) =>
      art(
        ctx,
        key + '.webp',
        x + (i - (icons.length - 1) / 2) * step,
        y,
        Math.min(size, step * 0.9),
        i % 2 ? 5 : -5
      )
    )
  }

  function header(ctx: Ctx) {
    title(ctx, name, w / 2, headY, wide ? 548 : 560, wide ? 61 : 65)
    if (total)
      lettering(ctx, total, wide ? w - 182 : w / 2, kmY, wide ? 41 : 44, wide ? 290 : 460, body, '#236760')
    souvenirs(ctx, wide ? 182 : w / 2, iconsY, wide ? 296 : 540, wide ? 70 : 76)
  }

  function recap(ctx: Ctx) {
    const { x, y, w: width, h: height } = panel
    const left = x - width / 2,
      top = y - height / 2
    ctx.save()
    ctx.shadowColor = '#34494b2c'
    ctx.shadowOffsetY = 8
    ctx.shadowBlur = 21
    card(ctx, left, top, width, height, 21, paper, ink, 2.5)
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = '#f7d689e6'
    ctx.fillRect(x - 68, top - 16, 136, 32)
    const avail = width - 42 - (!wide && qr ? 212 : 0)
    const center = left + 21 + avail / 2
    const textHeight = height - (wide && qr ? qrHeight : 0)
    const lineY = top + textHeight * (total ? 0.21 : 0.3)
    lettering(ctx, name, center, lineY, wide ? 47 : 42, avail - 16, handwriting)
    if (total) {
      const ky = top + textHeight * 0.51
      flourish(ctx, center, ky + 5, Math.min(1.54, avail / 255), '#b6e2dc')
      lettering(ctx, total, center, ky, wide ? 66 : 58, avail, body)
    }
    souvenirs(ctx, center, top + textHeight * (total ? 0.81 : 0.75), avail - 15, wide ? 72 : 60)
    flare(ctx, left + 12, top + 18, 16)
    flare(ctx, left + width - 9, top + height - 14, 20)
    if (qr) {
      const lang = getLanguage()
      if (wide) {
        perforation(ctx, left + 21, top + textHeight, left + width - 21, top + textHeight)
        const labelX = left + width - 101
        lettering(ctx, lang === 'en' ? 'Scan to make' : '扫码制作', labelX, codeY + 70, 26, 169, body)
        lettering(ctx, lang === 'en' ? 'your own map' : '你的旅行地图', labelX, codeY + 105, 26, 169, body)
        lettering(ctx, editorLink(lang).slice(8), labelX, codeY + 152, 17, 173, body, '#286962')
      } else {
        perforation(ctx, codeX - 24, top + 18, codeX - 24, top + height - 18)
        lettering(
          ctx,
          lang === 'en' ? 'Make your own map' : '扫码制作旅行地图',
          codeX + codeSize / 2,
          codeY + codeSize + 17,
          20,
          194,
          body,
          '#286962'
        )
      }
    }
    ctx.restore()
  }

  function drawCode(ctx: Ctx) {
    if (qr) drawEditorQR(ctx, codeX, codeY, codeSize, getLanguage())
  }

  function draw(ctx: Ctx, time = 0.8) {
    ctx.save()
    ctx.setTransform(ctx.canvas.width / w, 0, 0, ctx.canvas.height / h, 0, 0)
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.imageSmoothingQuality = 'high'
    ctx.fillStyle = palette.paper
    ctx.fillRect(0, 0, w, h)
    sky(ctx, w, h, 0)
    let project: Projector
    if (flat) {
      flat.draw(ctx, palette)
      project = flat.project
    } else {
      project = paperGlobe(
        ctx,
        home,
        area.x + area.w / 2,
        area.y + area.h / 2,
        Math.min(area.w, area.h) * 0.48,
        palette
      )
    }
    const fade = intro ? ease((1 - time) / 0.17) : 1
    const animated = intro && p.introStickers
    const reveal = animated ? ease((time - 0.15) / 0.4) : 1
    ctx.save()
    ctx.globalAlpha *= fade * reveal
    history(ctx, project, t.legs.length, palette.route)
    ctx.restore()
    const scale = (wide ? 1 : tall ? 0.98 : 0.89) * (ticket ? 0.94 : 1) * (t.visits.length > 10 ? 0.87 : 1)
    if (!layout) {
      const corridor: Box[] = []
      for (const [i, route] of routes.entries()) {
        if (!route.distance || history.repeated(i)) continue
        const path = history.path(i, project)
        for (let j = 1; j < 16; j++) {
          const point = path(j / 16)
          if (point) corridor.push({ x: point[0], y: point[1], w: 19, h: 19 })
        }
      }
      const dots = t.visits.flatMap(({ place }) => {
        const point = project(coords(place))
        return point ? [{ x: point[0], y: point[1], w: 19, h: 19 }] : []
      })
      tags = history.tags(ctx, project, t.legs.length, [...reserved, ...dots])
      layout = introLayout(
        ctx,
        t.visits,
        project,
        [...reserved, ...tags.map((t) => t.box)],
        w,
        h,
        p.showLabels,
        {
          scale,
          stickers: !intro || p.introStickers,
          cx: area.x + area.w / 2,
          cy: area.y + area.h / 2,
          corridor,
        }
      )
    }
    const hits = introStickers(ctx, layout, animated ? time : Math.max(0.8, time), palette.route)
    ctx.save()
    ctx.globalAlpha *= fade
    if (ticket) recap(ctx)
    else header(ctx)
    ctx.globalAlpha *= reveal
    drawBadges(ctx, tags, palette.route)
    ctx.restore()
    texture(ctx, w, h)
    if (kind === 'image') {
      for (const item of p.decorations)
        if (!item.scene) art(ctx, item.art, item.x * w, item.y * h, item.size * 720, item.angle)
      drawCode(ctx)
    }
    ctx.restore()
    return hits
  }
  return { w, h, draw, drawCode }
}
