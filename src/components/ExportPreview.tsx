import { Film as FilmIcon, Pause, Play, Route, RotateCcw } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { tr } from '../i18n'
import type { Film } from '../map/film'
import type { Project, Timeline } from '../model'
import { exportClock, matchingTime } from '../video/quick'
import { usePlayer } from './usePlayer'

export function EditionPicker({
  quick,
  change,
  fullDuration,
  quickDuration,
}: {
  quick: boolean
  change: (quick: boolean) => void
  fullDuration: number
  quickDuration: number
}) {
  const editions = [
    { label: tr('完整版', 'Full video'), duration: fullDuration, Icon: FilmIcon },
    { label: tr('简洁版', 'Quick recap'), duration: quickDuration, Icon: Route },
  ]
  return (
    <>
      <h3>{tr('导出版本', 'Video version')}</h3>
      <div className="choices video-editions" role="group" aria-label={tr('导出版本', 'Video version')}>
        {editions.map(({ label, duration, Icon }, i) => (
          <button
            key={i}
            aria-label={label}
            aria-pressed={quick === (i === 1)}
            onClick={() => change(i === 1)}
            aria-describedby={'edition-length-' + i}
          >
            <span>
              <Icon />
              {label}
            </span>
            <small id={'edition-length-' + i}>{exportClock(duration)}</small>
          </button>
        ))}
      </div>
      <p className="edition-note" aria-live="polite">
        {quick
          ? tr(
              '隐藏照片、备注和装饰。按距离分配时间，正常速度下每段约 0.8–1.8 秒。',
              'Hides photos, notes and decorations. Distance sets the pace, about 0.8–1.8s per trip at 1×.'
            )
          : tr(
              '保留当前画面和时长。选「简洁版」可隐藏照片和备注，按里程快速回顾。',
              'Keeps your edits and timing. Choose Quick recap for a faster map without photos or notes.'
            )}
      </p>
    </>
  )
}

// This player is local to the dialog. It never seeks or updates the editor.
export function ExportPreview({
  film,
  audio,
  cue,
  busy,
  notify,
}: {
  film: Film
  audio: Project['audio']
  cue: number
  busy: boolean
  notify: (message: string) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const inspected = useRef<Timeline | null>(null)
  const { duration } = film.timeline
  const player = usePlayer(duration, audio, notify)
  useLayoutEffect(() => {
    // The closing QR control requests the ending explicitly. Otherwise
    // keep a manually inspected scene in view when changing versions.
    if (inspected.current && cue !== duration) {
      player.seek(matchingTime(inspected.current, film.timeline, player.time), duration)
      inspected.current = film.timeline
    } else {
      inspected.current = null
      player.seek(cue, duration, 0)
    }
  }, [film, cue, duration])
  useLayoutEffect(() => {
    if (busy) player.pause()
  }, [busy])
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (ctx) film.draw(ctx, player.time, undefined, undefined, !player.playing)
  }, [film, player.time, player.playing])
  const label = player.playing ? tr('暂停预览', 'Pause preview') : tr('播放预览', 'Play preview')
  return (
    <>
      <div className="export-preview">
        <canvas
          width={film.w}
          height={film.h}
          ref={canvas}
          aria-label={tr('导出视频预览', 'Video export preview')}
        />
      </div>
      {!busy && (
        <div className="export-player">
          <button
            className="icon"
            title={label}
            aria-label={label}
            onClick={() => {
              inspected.current = film.timeline
              player.toggle()
            }}
          >
            {player.playing ? (
              <Pause fill="currentColor" />
            ) : player.time >= duration ? (
              <RotateCcw />
            ) : (
              <Play fill="currentColor" />
            )}
          </button>
          <input
            type="range"
            aria-label={tr('预览进度', 'Preview position')}
            min={0}
            max={Math.round(duration * 30)}
            value={Math.round(player.time * 30)}
            aria-valuetext={exportClock(player.time) + ' / ' + exportClock(duration)}
            onChange={(e) => {
              inspected.current = film.timeline
              player.seek(+e.target.value / 30)
            }}
          />
          <span>
            <b>{exportClock(player.time)}</b> / {exportClock(duration)}
          </span>
        </div>
      )}
    </>
  )
}
