import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react'
import {
  ArrowLeft,
  ChevronDown,
  Maximize,
  Minimize,
  Pause,
  Play,
  RectangleHorizontal,
  RotateCcw,
  SkipBack,
  SkipForward,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  clamp,
  clipAt,
  clock,
  formats,
  ratios,
  type Clip,
  type Decorations,
  type Project,
  type Ratio,
} from '../model'
import { artFor, legSticker, vehicle } from '../assets'
import { displayPlace } from '../geo'
import { getLanguage, tr } from '../i18n'
import { sceneArt, type Film } from '../map/film'
import type { View } from '../map/motion'
import type { MapHit } from '../map/routes'
import { Menu, MiniSelect } from './Common'
import type { Player } from './usePlayer'

interface Props {
  film: Film
  p: Project
  player: Player
  ready: boolean
  selected: string
  select: (id: string) => void
  patch: (v: Partial<Project>) => void
  hit: (v: MapHit) => void
  rename: () => void
  expand: boolean
  setExpand: (b: boolean) => void
}
interface Drag {
  x: number
  y: number
  view: View
  item?: Decorations
  moved: boolean
}

export function Preview({
  film,
  p,
  player,
  ready,
  selected,
  select,
  patch,
  hit,
  rename,
  expand,
  setExpand,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [manual, setManual] = useState<View>()
  const [dragged, setDragged] = useState<Decorations>()
  const drag = useRef<Drag | null>(null)
  const frame = useRef<ReturnType<Film['draw']> | null>(null)
  const { time, playing, reset } = player
  const { w, h, timeline: t } = film
  const language = getLanguage()
  const active = clipAt(t, time)
  const fixed = (active?.kind === 'intro' && p.flatMap) || (active?.kind === 'outro' && (p.flatMap || p.showQR))
  const things = sceneArt(p.decorations, active, time)
  const current = dragged || things.find((d) => d.id === selected)

  useEffect(() => {
    setManual(undefined)
  }, [reset, film.home.lon, film.home.lat, fixed])
  useLayoutEffect(() => {
    const c = ref.current!
    const ctx = c.getContext('2d', { alpha: false })
    if (!ready || !ctx) return
    const items = dragged ? p.decorations.map((x) => (x.id === dragged.id ? dragged : x)) : p.decorations
    // The resting cover shows the finished sticker arrangement. Playback
    // and video encoding both start with the actual first animation frame.
    frame.current = film.draw(ctx, time, manual, items, !playing && time === 0)
  }, [ready, time, playing, manual, film, dragged, p.decorations, language])
  function xy(e: PointerEvent<HTMLCanvasElement>) {
    const b = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - b.left) * w) / b.width, ((e.clientY - b.top) * h) / b.height]
  }
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !frame.current || !e.isPrimary) return
    const [x, y] = xy(e)
    const item = things.findLast(
      (d) => Math.abs(d.x * w - x) < d.size * 360 && Math.abs(d.y * h - y) < d.size * 360
    )
    drag.current = { x, y, view: frame.current.view, moved: false, item }
    if (item) {
      player.pause()
      select(item.id)
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current
    if (!d || !e.isPrimary) return
    const [x, y] = xy(e),
      dx = x - d.x,
      dy = y - d.y
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    if (!d.moved) player.pause()
    d.moved = true
    if (d.item) {
      const margin = d.item.size * 135
      setDragged({
        ...d.item,
        x: clamp(d.item.x + dx / w, margin / w, 1 - margin / w),
        y: clamp(d.item.y + dy / h, margin / h, 1 - margin / h),
      })
    } else if (!fixed) {
      const speed = 0.21 / d.view.zoom
      setManual({
        ...d.view,
        lon: ((d.view.lon - speed * dx + 540) % 360) - 180,
        lat: clamp(d.view.lat + speed * dy, -89, 89),
      })
    }
  }
  function up(e: PointerEvent<HTMLCanvasElement>) {
    const d = drag.current
    if (!d || !e.isPrimary) return
    drag.current = null
    if (d.moved && d.item && dragged) {
      patch({ decorations: p.decorations.map((thing) => (thing.id === dragged.id ? dragged : thing)) })
      setDragged(undefined)
    } else if (!d.moved && !d.item) {
      if (selected) {
        select('')
        return
      }
      const [x, y] = xy(e)
      if (playing) {
        player.pause()
        return
      }
      const place = frame.current?.hits.find(
        (b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.h / 2
      )
      if (place && !expand) hit(place)
      else if (
        active?.kind === 'intro' &&
        !expand &&
        y < (w / h > 1.32 ? 158 : h * 0.2) &&
        Math.abs(x - (w / h > 1.32 && !p.flatMap ? w * 0.154 : w * 0.5)) < (p.flatMap ? 284 : 190)
      )
        rename()
      else if (t.duration) void player.play()
    }
  }
  const zoom = (by: number) => {
    if (fixed) return
    player.pause()
    const v = manual ?? frame.current?.view ?? film.home
    setManual({ ...v, zoom: clamp(v.zoom * by, Math.min(v.zoom, 0.66), 1500000) })
  }
  const jump = (step: number) => {
    const i = active ? t.clips.indexOf(active) : -1
    const pos = step < 0 && active && time - active.start > 1 && time < t.duration ? i : i + step
    player.seek(pos < 0 ? 0 : (t.clips[pos]?.start ?? t.duration))
  }
  const changeRatio = (ratio: Ratio) => patch({ ratio })
  const zoomIn = tr('放大地球', 'Zoom in')
  const zoomOut = tr('缩小地球', 'Zoom out')
  const previousClip = tr('上一段', 'Previous clip')
  const nextClip = tr('下一段', 'Next clip')
  const expandLabel = expand ? tr('退出大屏', 'Exit expanded view') : tr('大屏预览', 'Expand preview')
  const orientations: Record<Ratio, string> = {
    '16:9': tr('横屏', 'Landscape'),
    '9:16': tr('竖屏', 'Vertical'),
    '1:1': tr('方形', 'Square'),
    '4:5': tr('竖屏', 'Portrait'),
  }
  return (
    <section aria-label={tr('视频预览', 'Video preview')} className={'studio' + (expand ? ' enlarged' : '')}>
      <div className="viewport">
        <div
          className={'drawing-area ratio-' + p.ratio.replace(':', '-')}
          style={{
            width: 'min(100cqw, ' + ratios[p.ratio] * 100 + 'cqh)',
            aspectRatio: String(ratios[p.ratio]),
          }}
        >
          <canvas
            ref={ref}
            width={w * 1.5}
            height={h * 1.5}
            className={fixed ? 'fixed-map' : undefined}
            aria-label={
              fixed
                ? tr('旅行全景地图，点击预览', 'Travel overview. Click to preview.')
                : tr('旅行地球，拖动旋转，点击预览', 'Travel globe. Drag to rotate or click to preview.')
            }
            tabIndex={0}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={up}
            onPointerCancel={() => {
              drag.current = null
              setDragged(undefined)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Home') {
                setManual(undefined)
                player.rewind()
              }
              if (e.key === 'Enter') player.toggle()
              if (e.key === '+' || e.key === '=') zoom(1.22)
              if (e.key === '-') zoom(1 / 1.22)
            }}
          />
          {current && !playing && !expand && (
            <span
              className="art-outline"
              style={{
                left: current.x * 100 + '%',
                top: current.y * 100 + '%',
                width: (current.size * 72000) / w + '%',
                transform: 'translate(-50%,-50%) rotate(' + current.angle + 'deg)',
              }}
            />
          )}
          {!ready && <span className="preparing">{tr('正在铺开地图…', 'Loading map…')}</span>}
          {!playing && !fixed && (
            <div className="map-zoom">
              <button aria-label={zoomIn} title={zoomIn} onClick={() => zoom(1.24)}>
                <ZoomIn />
              </button>
              <button aria-label={zoomOut} title={zoomOut} onClick={() => zoom(1 / 1.24)}>
                <ZoomOut />
              </button>
            </div>
          )}
          {manual && !fixed && (
            <button className="reset-camera" onClick={() => setManual(undefined)}>
              <RotateCcw />
              {tr('返回视频视角', 'Reset view')}
            </button>
          )}
          {expand && (
            <button className="back-editor" onClick={() => setExpand(false)}>
              <ArrowLeft />
              {tr('返回编辑', 'Back to editor')}
            </button>
          )}
        </div>
      </div>
      <div className="player">
        <div className="playbar">
          <div className="playgroup">
            <button
              className="icon previous"
              disabled={!t.duration}
              title={previousClip}
              aria-label={previousClip}
              onClick={() => jump(-1)}
            >
              <SkipBack fill="currentColor" />
            </button>
            <button
              className="play"
              disabled={!t.duration || !ready}
              onClick={() => {
                select('')
                player.toggle()
              }}
              title={playing ? tr('暂停（空格）', 'Pause (Space)') : tr('播放（空格）', 'Play (Space)')}
              aria-label={playing ? tr('暂停', 'Pause') : tr('播放视频', 'Play video')}
            >
              {playing ? (
                <Pause fill="currentColor" />
              ) : time >= t.duration && t.duration ? (
                <RotateCcw />
              ) : (
                <Play fill="currentColor" className="triangle" />
              )}
            </button>
            <button
              className="icon next"
              disabled={!t.duration}
              aria-label={nextClip}
              title={nextClip}
              onClick={() => jump(1)}
            >
              <SkipForward fill="currentColor" />
            </button>
          </div>
          <div className="timer">
            <strong>{clock(time)}</strong>
            <span>/</span>
            {clock(t.duration)}
          </div>
          <span className="spacer" />
          <MiniSelect
            value={String(p.speed)}
            label={tr('视频速度', 'Video speed')}
            order={['0.5', '0.75', '1', '1.25', '1.5', '2']}
            options={{ '0.5': '0.5×', '0.75': '0.75×', '1': '1×', '1.25': '1.25×', '1.5': '1.5×', '2': '2×' }}
            onChange={(s) => patch({ speed: +s })}
          />
          <i className="divider" />
          <Menu
            above
            label={tr('画面比例', 'Aspect ratio')}
            className="ratio-btn"
            button={
              <>
                <RectangleHorizontal />
                {p.ratio}
                <ChevronDown size={14} />
              </>
            }
          >
            {formats.map((r) => (
              <button key={r} onClick={() => changeRatio(r)}>
                {r} {orientations[r]}
              </button>
            ))}
          </Menu>
          <button
            className="icon enlarge"
            title={expandLabel}
            aria-label={expandLabel}
            onClick={() => {
              select('')
              setExpand(!expand)
            }}
          >
            {expand ? <Minimize /> : <Maximize />}
          </button>
        </div>
        <TimelineView player={player} film={film} active={active} />
      </div>
    </section>
  )
}

function segmentView(clip: Clip) {
  const { leg } = clip
  if (!leg) {
    const intro = clip.kind === 'intro'
    return {
      clip,
      name: intro ? tr('片头', 'Intro') : tr('片尾', 'Outro'),
      src: artFor(intro ? 'suitcase.webp' : 'camera.webp'),
    }
  }
  const pic = legSticker(leg)
  return { clip, name: displayPlace(leg.to).name, src: pic ? artFor(pic) : vehicle(leg.mode) }
}

function TimelineView({ film, player, active }: { film: Film; player: Player; active?: Clip }) {
  const { clips, duration } = film.timeline
  const language = getLanguage()
  // A playing preview updates every frame. Only resolve place names when the timeline or language changes.
  const segments = useMemo(() => clips.map(segmentView), [clips, language])
  const track = useRef<HTMLDivElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const fraction = duration ? player.time / duration : 0
  const [holding, setHolding] = useState(false)
  const long = clips.length > 9
  const natural = duration / Math.max(7, clips.length * 0.75)
  const tick = long
    ? [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 45, 60].find((n) => n >= natural) || 60
    : Math.max(1, Math.ceil(duration / 7))
  const needle = useRef({ x: 0, y: 0 })
  const seekAt = (e: PointerEvent) => {
    const rect = track.current!.getBoundingClientRect()
    player.seek(((e.clientX - rect.left) / rect.width) * duration)
  }
  useEffect(() => {
    const s = scroll.current
    if (!s || holding) return
    const x = fraction * s.scrollWidth
    if (x > s.scrollLeft + s.clientWidth - 3 || x < s.scrollLeft + 2) {
      s.scrollLeft = clamp(x - s.clientWidth * 0.3, 0, s.scrollWidth - s.clientWidth)
    }
  }, [fraction, holding])
  return (
    <div className="timeline-scroll" ref={scroll}>
      <div
        className="timeline"
        ref={track}
        style={
          {
            minWidth: Math.max(0, clips.length - 1) * (long ? 105 : 76),
            '--mobile-min': Math.max(0, clips.length - 1) * (long ? 82 : 48) + 'px',
          } as CSSProperties
        }
      >
        <div className="ruler" style={{ backgroundSize: (duration ? (tick / duration) * 500 : 100) + '% 5px' }}>
          {Array.from({ length: Math.ceil(duration / tick) }, (_, i) => (
            <span key={i} style={{ left: ((i * tick) / duration) * 100 + '%' }}>
              {clock(i * tick)}
            </span>
          ))}
        </div>
        <div className="segments">
          {segments.map(({ clip: c, name, src }) => (
            <div
              className={'segment ' + c.kind + ' tone-' + (c.index % 5) + (c === active ? ' now' : '')}
              key={c.id}
              style={{
                left: (c.start / duration) * 100 + '%',
                width: 'calc(' + (c.length / duration) * 100 + '% - 4px)',
              }}
              title={name + ' · ' + Number(c.length.toFixed(1)) + tr(' 秒', ' s')}
            >
              <img draggable={false} src={src} alt="" />
              <span>{name}</span>
            </div>
          ))}
          {!clips.length && (
            <div className="timeline-empty">
              {tr('添加第一段行程，开始剪辑', 'Add your first trip to start editing')}
            </div>
          )}
        </div>
        {duration > 0 && (
          <>
            <div className="needle" style={{ left: 'clamp(2px,' + fraction * 100 + '%,calc(100% - 2px))' }} />
            <input
              type="range"
              className="scrub"
              min="0"
              max={duration}
              step=".01"
              value={player.time}
              aria-label={tr('视频时间轴', 'Video timeline')}
              aria-valuetext={clock(player.time) + tr('，共 ', ' of ') + clock(duration)}
              onChange={(e) => {
                if (!holding) player.seek(+e.target.value)
              }}
              onPointerDown={(e) => {
                e.preventDefault()
                e.currentTarget.focus({ preventScroll: true })
                needle.current = { x: e.clientX, y: e.clientY }
                if (e.pointerType === 'touch' && long) return
                setHolding(true)
                e.currentTarget.setPointerCapture(e.pointerId)
                seekAt(e)
              }}
              style={{ touchAction: long ? 'pan-x' : 'none' }}
              onPointerMove={(e) => {
                if (holding) seekAt(e)
              }}
              onPointerUp={(e) => {
                if (
                  e.pointerType === 'touch' &&
                  long &&
                  Math.hypot(needle.current.x - e.clientX, needle.current.y - e.clientY) < 9
                )
                  seekAt(e)
                setHolding(false)
              }}
              onPointerCancel={() => setHolding(false)}
            />
          </>
        )}
      </div>
    </div>
  )
}
