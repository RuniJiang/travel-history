import { photoAlbum } from './album'
import { overlayBoxes, shotLayout } from './photoLayout'
import { travelHeading, distanceBanner } from './ticket'
import { distanceMeter } from './distanceMeter'
import { miniGlobe } from './miniGlobe'
import {
  clamp,
  clipAt,
  displayTitle,
  dimensions,
  mileage,
  vehicleKey,
  palettes,
  timeline,
  type Clip,
  type Decorations,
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

function noteCard(ctx: Ctx, text: string, box: Box, alpha: number) {
  ctx.save()
  ctx.globalAlpha *= alpha
  ctx.font = '700 31px ' + handwriting
  const width = Math.min(box.w, Math.max(132, ctx.measureText(text).width + 65))
  const y = box.y + 17 * (1 - alpha)
  card(ctx, box.x - width / 2, y - 32, width, 64, 11, paper, ink)
  lettering(ctx, text, box.x, y, 31, width - 38)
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

export function createFilm(p: Project, t = timeline(p)) {
  const home = homeView(t.legs)
  const total = p.showDistance ? mileage(t.stats.km) : ''
  const { width: w, height: h } = dimensions(p.ratio, 720)
  const palette = palettes[p.theme]
  const wide = w / h > 1.32,
    tall = h > w
  const size = wide ? 312 : tall ? 318 : 258
  const options = {
    distance: p.showDistance,
    position: total ? p.distancePosition : ('off' as const),
    globe: p.showMiniGlobe,
  }
  const full = shotLayout(w, h, false, options)
  const shots = t.legs.map((leg) => shotLayout(w, h, p.showPhotos && !!leg.photos.length, options, leg.note))
  const routes = t.legs.map((leg, i) => routeMotion(leg, w, h, size, shots[i].limits))
  const pastRoutes = routeHistory(t.legs, routes, p.repeatStyle)
  const meter = options.position !== 'off' ? distanceMeter(t) : undefined
  const globe = options.globe ? miniGlobe(p, routes, pastRoutes) : undefined
  const pins = pinLayer(p, t.legs, routes, w, h, size, shots)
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
    const shot = clip?.leg ? shots[clip.index] : full
    const last = clip && clip.index > 0 ? shots[clip.index - 1] : full
    const pan = manual || state.dissolve || afterFlat ? 1 : transition
    const cx = mix(mix(last.x, shot.x, pan), wide ? w * 0.299 : w * 0.5, end)
    const cy = mix(mix(last.y, shot.y, pan), wide ? h * 0.512 : h * (h < 950 ? 0.287 : 0.322), end)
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
        drawMap(ctx, prev, last.x, last.y, size * prev.zoom, true, seconds, p.keepRoutes ? t.legs.length : 0)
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
      ? drawMap(ctx, behind, last.x, last.y, size * behind.zoom, true, seconds, completed)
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
    if (clip?.leg) boxes.push(...overlayBoxes(shot))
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
      const reading = meter?.at(clip.index, progress)
      travelHeading(ctx, clip.leg, p, shot.heading, shot.banner ? undefined : reading)
      if (shot.album) photoAlbum(ctx, clip.leg, shot.album, clip.length, photo, fade)
      else if (shot.note) noteCard(ctx, clip.leg.note, shot.note, ease((progress - 0.19) / 0.26) * fade)
      if (shot.banner && reading) distanceBanner(ctx, shot.banner, reading)
      if (shot.globe && globe) globe(ctx, shot.globe, clip.index, progress, transition)
    } else if (type === 'outro') summary(ctx, p, t, w, h, fade)
    texture(ctx, w, h)
    decorate()
    ctx.restore()
    return { view, hits, clip }
  }
  return { timeline: t, home, draw, w, h, repeatPreview: pastRoutes.repeatPreview }
}
export type Film = ReturnType<typeof createFilm>
