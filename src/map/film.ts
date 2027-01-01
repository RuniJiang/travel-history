import { displayPlace } from '../geo'
import { loaded } from '../assets'
import {
  clamp,
  clipAt,
  dateRange,
  displayTitle,
  dimensions,
  isStationary,
  legMileage,
  mileage,
  legHeading,
  modeName,
  vehicleKey,
  palettes,
  timeline,
  type Clip,
  type Decorations,
  type Leg,
  type Project,
  type Timeline,
} from '../model'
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
  mix,
  paper,
  pop,
  sky,
  texture,
  title,
  type Ctx,
} from './ink'
import { homeView, routeMotion, sceneMotion, type View } from './motion'
import { blossom, nightTrain } from './weather'
import { paperGlobe } from './paper.js'
import { mapRoutes } from './routes'
import type { Box } from './placement'
import { routeHistory } from './trails'
import { pinLayer } from './pins'
import { mapPoster } from './poster'
import { introLayout, introStickers } from './intro'
import { getLanguage } from '../i18n'

export function sceneArt(items: Decorations[], clip?: Clip, seconds?: number) {
  const u = clip && seconds != null ? clamp((seconds - clip.start) / clip.length) : undefined
  return items.filter(
    (d) =>
      !d.scene || (d.scene === clip?.id && (u === undefined || (u >= (d.enter ?? 0) && u <= (d.exit ?? 1))))
  )
}

function headingWidth(leg: Leg, p: Project, wide: boolean) {
  if (isStationary(leg.mode) && p.showLabels) return p.showDates && leg.start !== leg.end ? 436 : 294
  return wide ? (p.showDistance ? 528 : 444) : 590
}

function travelHeading(ctx: Ctx, leg: Leg, p: Project, w: number, h: number, top: number, alpha: number) {
  const wide = w / h > 1.32
  const single = isStationary(leg.mode) && p.showLabels
  const length = headingWidth(leg, p, wide)
  const x = wide ? length * 0.5 + 31 : w * 0.5
  const reading = p.showDistance ? legMileage(leg) : ''
  const date = p.showDates ? leg.dateLabel || dateRange(leg) : ''
  const details = [date, modeName(leg)].filter(Boolean).join('  ·  ')
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.translate(x, top - 12 * (1 - alpha))
  ctx.rotate(-0.015)
  card(ctx, -length * 0.5, -59, length, 117, 21, '#fffdf5f5', '#344b52', 2.3)
  // Keep the mileage on a separate ticket stub, even with long dates and place names.
  const stub = reading ? (wide ? 139 : 154) : 0
  if (reading) {
    const edge = length / 2 - stub
    const center = edge + stub / 2
    const [value, unit] = reading.split(' ')
    ctx.save()
    ctx.strokeStyle = '#abb5ac'
    ctx.lineWidth = 1.8
    ctx.setLineDash([5, 6])
    ctx.beginPath()
    ctx.moveTo(edge, -42)
    ctx.lineTo(edge, 42)
    ctx.stroke()
    ctx.restore()
    flourish(ctx, center, -7, (stub - 28) / 210, '#ffdf8c')
    lettering(ctx, value, center, -13, wide ? 38 : 41, stub - 15, body)
    lettering(ctx, unit, center, 23, 24, stub - 14, body, '#355b5a')
  }
  if (single) {
    art(ctx, vehicleKey(leg) + '.webp', -length / 2 + 50, -1, 66, -7)
    lettering(ctx, details, 35, 1, 27, length - 102, body, '#486468')
  } else {
    lettering(ctx, legHeading(leg), -stub / 2, -18, 39, length - stub - 29)
    lettering(ctx, details, -stub / 2, 26, 24, length - stub - 28, body, '#586c71')
  }
  ctx.restore()
}

function noteCard(ctx: Ctx, text: string, w: number, h: number, alpha: number, color = paper) {
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.font = '700 31px ' + handwriting
  const width = clamp(ctx.measureText(text).width + 65, 150, w - 66)
  const y = h - (h > w ? 105 : 59) + 17 * (1 - alpha)
  card(ctx, (w - width) / 2, y - 32, width, 64, 11, color, ink)
  lettering(ctx, text, w / 2, y, 31, width - 38)
  ctx.restore()
}

function polaroid(ctx: Ctx, leg: Leg, w: number, h: number, progress: number, fade: number, anchor?: number) {
  const wide = w > h
  const beside = isStationary(leg.mode) && !wide && h < 1000
  const tooLate = Math.floor(progress) >= leg.photos.length
  const i = Math.min(leg.photos.length - 1, Math.floor(progress))
  const file = loaded.get(leg.photos[i])
  if (!file) return
  const t = tooLate ? 1 : progress - i,
    scale = pop(t / 0.22)
  const opacity = ease(t / 0.16) * (i < leg.photos.length - 1 ? ease((1 - t) / 0.14) : 1)
  const base = beside ? 326 : wide ? 375 : h < 1000 ? 349 : 438
  const aspect = file.naturalWidth / file.naturalHeight
  const maxHeight = beside ? Math.min(base * 1.23, h - 348) : base * 1.23
  const width = Math.min(base, maxHeight * aspect),
    height = width / aspect
  ctx.save()
  ctx.globalAlpha *= fade * opacity
  const left = wide && anchor !== undefined && anchor > w * 0.58
  ctx.translate(
    beside ? w * 0.699 : wide ? w * (left ? 0.234 : 0.765) : w / 2,
    beside ? h * 0.55 + 26 : wide ? h * 0.56 : Math.min(h * 0.678, h - height / 2 - 108)
  )
  ctx.scale(scale, scale)
  ctx.rotate((i % 2 === 0 ? 1 : -1) * 0.061)
  ctx.shadowColor = '#12201e44'
  ctx.shadowOffsetY = 9
  ctx.shadowBlur = 26
  const frame = Math.max(275, width + 34)
  card(ctx, -frame / 2, -height / 2 - 20, frame, height + 102, 7, '#fffef9')
  ctx.shadowColor = 'transparent'
  ctx.drawImage(file, -width / 2, -height / 2, width, height)
  lettering(ctx, leg.note || displayPlace(leg.to).name, 0, height / 2 + 42, 33, frame - 25)
  ctx.rotate(-0.13)
  ctx.fillStyle = 'rgba(250,210,124,.78)'
  ctx.fillRect(-42, -height / 2 - 39, 120, 34)
  ctx.restore()
}

function summary(ctx: Ctx, p: Project, t: Timeline, w: number, h: number, alpha: number) {
  const wide = w / h > 1.32
  const x = wide ? w * 0.735 : w / 2
  const y = wide ? h * 0.51 : h < 950 ? h * 0.745 : h * 0.705
  const reading = p.showDistance ? mileage(t.stats.km) : ''
  const halfHeight = reading ? 159 : 112
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.translate(x, y + (1 - alpha) * 45)
  if (!wide && h < 950) ctx.scale(0.82, 0.82)
  ctx.rotate(0.024)
  ctx.shadowColor = '#34494b25'
  ctx.shadowOffsetY = 9
  ctx.shadowBlur = 22
  card(ctx, -273, -halfHeight, 546, halfHeight * 2, 20, paper, ink, 2.3)
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#f7d689db'
  ctx.fillRect(-73, -halfHeight - 17, 146, 34)
  lettering(ctx, displayTitle(p.title, p.customTitle), 0, 64 - halfHeight, 49, 470)
  if (reading) {
    flourish(ctx, 0, 10, 1.86, '#b6e2dc')
    lettering(ctx, reading, 0, -12, 78, 468, body)
  }
  ctx.strokeStyle = '#9da7a2'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.setLineDash([6, 7])
  ctx.moveTo(-221, halfHeight - 110)
  ctx.lineTo(221, halfHeight - 110)
  ctx.stroke()
  // One sticker per kind of journey or stop, without trip counts.
  const icons = Array.from(new Map(t.legs.map((l) => [l.mode, vehicleKey(l)])).values())
  const spacing = Math.min(104, 472 / icons.length)
  icons.forEach((icon, i) => {
    const j = (i - (icons.length - 1) / 2) * spacing
    art(ctx, icon + '.webp', j, halfHeight - 56, Math.min(74, spacing * 0.89))
  })
  flare(ctx, -244, 22 - halfHeight, 18)
  flare(ctx, 246, halfHeight - 23, 22)
  ctx.restore()
}

export function createFilm(p: Project) {
  const t = timeline(p)
  const home = homeView(t.legs)
  const total = p.showDistance ? mileage(t.stats.km) : ''
  const { width: w, height: h } = dimensions(p.ratio, 720)
  const palette = palettes[p.theme]
  const wide = w / h > 1.32,
    tall = h > w
  const size = wide ? 312 : tall ? 318 : 258
  const routes = t.legs.map((leg) => routeMotion(leg, w, h, size))
  const pastRoutes = routeHistory(t.legs, routes, p.repeatStyle)
  const coverY = wide ? 0.51 : tall ? 0.521 : 0.567
  const pins = pinLayer(p, t.legs, routes, w, h, size, h * coverY)
  type Backdrop = { key: string; canvas: HTMLCanvasElement; project: ReturnType<typeof paperGlobe> }
  const backdrops: Backdrop[] = []
  const layouts = new Map<string, ReturnType<typeof introLayout>>()
  let flatIntro: ReturnType<typeof mapPoster> | undefined
  let recap: ReturnType<typeof mapPoster> | undefined
  let still: HTMLCanvasElement | undefined
  let stillHits: ReturnType<ReturnType<typeof mapPoster>['draw']> = []
  function drawMap(
    ctx: Ctx,
    view: View,
    cx: number,
    cy: number,
    r: number,
    cache: boolean,
    seconds: number,
    completed: number
  ) {
    const paint = (c: Ctx) => {
      c.fillStyle = palette.paper
      c.fillRect(0, 0, w, h)
      c.lineCap = c.lineJoin = 'round'
      if (view.zoom < 1.8) sky(c, w, h, seconds)
      const project = paperGlobe(c, view, cx, cy, r, palette)
      pastRoutes(c, project, completed, palette.route)
      if (wide && view.zoom > 4.5) {
        const x = w - 116,
          y = 111
        c.save()
        c.shadowColor = '#293d4538'
        c.shadowBlur = 12
        c.shadowOffsetY = 4
        c.beginPath()
        c.arc(x, y, 79, 0, Math.PI * 2)
        c.fillStyle = paper
        c.fill()
        c.shadowColor = 'transparent'
        const small = paperGlobe(c, { lon: view.lon, lat: view.lat, zoom: 1 }, x, y, 70, palette)
        pastRoutes(c, small, completed, palette.route, true)
        c.lineWidth = 2.5
        c.strokeStyle = '#fffef5'
        c.beginPath()
        c.arc(x, y, 7.5, 0, Math.PI * 2)
        c.fillStyle = palette.route
        c.fill()
        c.stroke()
        c.restore()
      }
      return project
    }
    if (!cache) return paint(ctx)
    const key = [view.lon, view.lat, view.zoom, cx, cy, r, ctx.canvas.width, completed].join('/')
    const found = backdrops.find((b) => b.key === key)
    if (found) {
      ctx.drawImage(found.canvas, 0, 0, w, h)
      return found.project
    }
    const canvas = backdrops.length > 1 ? backdrops.shift()!.canvas : document.createElement('canvas')
    canvas.width = ctx.canvas.width
    canvas.height = ctx.canvas.height
    const c = canvas.getContext('2d', { alpha: false })!
    c.scale(canvas.width / w, canvas.height / h)
    const project = paint(c)
    backdrops.push({ key, canvas, project })
    ctx.drawImage(canvas, 0, 0, w, h)
    return project
  }
  function draw(ctx: Ctx, seconds: number, manual?: View, decorations = p.decorations, poster = false) {
    const clip = clipAt(t, seconds)
    const state = sceneMotion(clip, seconds, home, routes, t, p.showPhotos)
    const { type, transition, fade, progress, photo } = state
    const afterFlat = !!clip?.leg && clip.index === 0 && p.flatMap && p.intro && !manual
    const view = manual ?? (afterFlat ? routes[0].view : state.view)
    const cover = type === 'intro'
    const end = type === 'outro' ? transition : 0
    const cx = mix(w * 0.5, wide ? w * 0.299 : w * 0.5, end)
    const cy = mix(h * coverY, wide ? h * 0.512 : h * (h < 950 ? 0.287 : 0.322), end)
    const radius = size * view.zoom * (1 - end * (wide ? 0.091 : h < 950 ? 0.33 : 0.204))
    ctx.save()
    ctx.setTransform(ctx.canvas.width / w, 0, 0, ctx.canvas.height / h, 0, 0)
    ctx.fillStyle = palette.paper
    ctx.fillRect(0, 0, w, h)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.imageSmoothingQuality = 'high'
    function decorate() {
      for (const item of sceneArt(decorations, clip, seconds)) {
        ctx.save()
        if (item.scene) {
          const a = item.enter ?? 0,
            b = item.exit ?? 1
          const length = Math.min(0.08, (b - a) * 0.4)
          const appear = a ? ease((state.u - a) / length) : 1
          const leave = b < 1 ? ease((b - state.u) / length) : 1
          ctx.globalAlpha *= Math.max(0, Math.min(1, appear * leave * fade))
        }
        art(ctx, item.art, item.x * w, item.y * h, item.size * 720, item.angle)
        ctx.restore()
      }
    }
    if (cover && clip && p.flatMap) {
      flatIntro ??= mapPoster(p, 'intro')
      const hits = flatIntro.draw(ctx, poster && !seconds ? 0.8 : state.u)
      decorate()
      ctx.restore()
      return { view: home, hits, clip }
    }
    if (type === 'outro' && (p.flatMap || p.showQR)) {
      recap ??= mapPoster(p, 'outro')
      if (!still || still.width !== ctx.canvas.width || still.height !== ctx.canvas.height) {
        still = document.createElement('canvas')
        still.width = ctx.canvas.width
        still.height = ctx.canvas.height
        stillHits = recap.draw(still.getContext('2d', { alpha: false })!)
      }
      const opacity = ease(state.u / 0.19)
      if (opacity < 1) {
        const prev = routes.at(-1)!.view
        drawMap(ctx, prev, w / 2, h * coverY, size * prev.zoom, true, seconds, p.keepRoutes ? t.legs.length : 0)
      }
      ctx.globalAlpha = opacity
      ctx.drawImage(still, 0, 0, w, h)
      ctx.globalAlpha = 1
      decorate()
      ctx.globalAlpha = opacity
      recap.drawCode(ctx)
      ctx.restore()
      return { view: home, hits: opacity > 0.5 ? stillHits : [], clip }
    }
    const behind = !afterFlat && !manual && state.dissolve
    const completed = p.keepRoutes && clip && !cover ? clip.index : 0
    const behindProject = behind
      ? drawMap(ctx, behind, w * 0.5, h * coverY, size * behind.zoom, true, seconds, completed)
      : undefined
    if (afterFlat && transition < 1) {
      flatIntro ??= mapPoster(p, 'intro')
      flatIntro.draw(ctx, 1)
    }
    if (behind || afterFlat) ctx.globalAlpha = transition
    const project = drawMap(
      ctx,
      view,
      cx,
      cy,
      radius,
      !manual && !cover && (transition === 1 || afterFlat || (!!behind && !end)),
      seconds,
      completed
    )
    ctx.globalAlpha = 1
    if (clip?.leg?.effect === 'night') nightTrain(ctx, w, h, state.u, seconds, fade)
    if (clip?.leg?.effect === 'blossom') blossom(ctx, w, h, state.u, seconds, fade)
    const boxes: Box[] = []
    if (type === 'outro')
      boxes.push(
        wide
          ? { x: w * 0.735, y: h * 0.51, w: 565, h: 383 }
          : { x: w * 0.5, y: h * (h < 950 ? 0.745 : 0.705), w: h < 950 ? 464 : 560, h: h < 950 ? 313 : 385 }
      )
    if (wide && view.zoom > 4.5) boxes.push({ x: w - 116, y: 111, w: 170, h: 170 })
    if (clip?.leg?.note)
      boxes.push({
        x: w / 2,
        y: h - (tall ? 105 : 59),
        w: Math.min(w - 50, clip.leg.note.length * 32 + 66),
        h: 70,
      })
    const headingX = wide ? w * 0.154 : w * 0.5
    const headingY = wide ? h * 0.124 : tall ? h * 0.125 : 70
    const belowTitle = wide ? 68 : 78
    if (cover)
      boxes.push({
        x: headingX,
        y: headingY + (total ? belowTitle / 2 : 0),
        w: wide ? 342 : 550,
        h: 90 + (total ? belowTitle : 0),
      })
    const top = tall ? 123 : 95
    if (clip?.leg) {
      const length = headingWidth(clip.leg, p, wide)
      boxes.push({ x: wide ? length / 2 + 31 : w / 2, y: top, w: length, h: 123 })
    }
    const page = cover && t.pages[state.pageIndex]
    const pageTime = poster && seconds === 0 ? 0.8 : state.pageTime
    function drawIntro() {
      if (!page || (!pageTime && state.pageIndex > 0)) return []
      const key = getLanguage() + state.pageIndex
      let pins = manual ? undefined : layouts.get(key)
      if (!pins) {
        pins = introLayout(ctx, page.visits, project, boxes, w, h, p.showLabels)
        if (!manual) layouts.set(key, pins)
      }
      return introStickers(ctx, pins, pageTime, palette.route)
    }
    const hits = page
      ? drawIntro()
      : mapRoutes({
          ctx,
          project,
          p,
          legs: t.legs,
          routes,
          w,
          h,
          pins,
          history: pastRoutes,
          behind: behindProject,
          enter: state.enter,
          leave: state.leave,
          zoom: view.zoom,
          index: clip?.leg ? clip.index : -1,
          time: seconds,
          album: state.album,
          progress,
          transition,
          fade,
          color: palette.route,
          cover,
          manual: !!manual,
          boxes,
        })
    if (cover) {
      ctx.save()
      ctx.globalAlpha *= fade
      title(ctx, displayTitle(p.title, p.customTitle), headingX, headingY, wide ? 316 : 536, wide ? 57 : 67)
      if (total) {
        ctx.translate(headingX, headingY + belowTitle)
        ctx.rotate(-0.04)
        lettering(ctx, total, 0, 0, wide ? 38 : 44, wide ? 290 : 455, body, '#236760')
      }
      ctx.restore()
    } else if (clip?.leg) {
      travelHeading(ctx, clip.leg, p, w, h, top, fade)
      if (p.showPhotos && photo >= 0)
        polaroid(ctx, clip.leg, w, h, photo, fade, project(routes[clip.index].path(1))?.[0])
      else if (clip.leg.note) noteCard(ctx, clip.leg.note, w, h, ease((progress - 0.19) / 0.26) * fade)
    } else if (type === 'outro') summary(ctx, p, t, w, h, fade)
    texture(ctx, w, h)
    decorate()
    ctx.restore()
    return { view, hits, clip }
  }
  return { timeline: t, home, draw, w, h, repeatPreview: pastRoutes.repeatPreview }
}
export type Film = ReturnType<typeof createFilm>
