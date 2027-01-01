import { useState } from 'react'
import { Timer } from 'lucide-react'
import { tr } from '../i18n'
import { clipFrames, clipLengths, clock, setClipLengths, type Project, type Timeline } from '../model'
import { Dialog, Toggle } from './Common'
import './timing.css'

type TimingProps = {
  p: Project
  t: Timeline
  patch: (update: Partial<Project>) => void
  close: () => void
  notify: (message: string) => void
}

export function TimingDialog({ p, t, patch, close, notify }: TimingProps) {
  const [keep, setKeep] = useState(false)
  const [custom, setCustom] = useState(p.defaultSeconds)
  const different = p.legs.filter((leg) => leg.seconds !== p.defaultSeconds).length
  const unit = tr(' 秒', 's')
  const unchanged = (n: number) => n === p.defaultSeconds && (!different || keep)
  // Reuse the current selection and the intro/outro frames. No need to
  // re-plan the map four times just to preview the duration of a preset.
  const affected = t.legs.filter((leg) => !keep || leg.seconds === p.defaultSeconds)
  const fixedFrames =
    Math.round(t.duration * 30) - affected.reduce((sum, leg) => sum + clipFrames(leg.seconds, p.speed), 0)
  const runtime = (n: number) => clock((fixedFrames + affected.length * clipFrames(n, p.speed)) / 30)
  function apply(n: number) {
    if (unchanged(n)) return
    patch(setClipLengths(p, n, keep))
    close()
    notify(
      keep || !p.legs.length
        ? tr('默认时长已改为 ' + n + ' 秒。', 'Default duration set to ' + n + 's.')
        : tr('全部片段已设为 ' + n + ' 秒，可撤销。', 'All clips set to ' + n + 's. You can undo this.')
    )
  }
  return (
    <Dialog title={tr('高级设置', 'Advanced settings')} size="timing-dialog" close={close}>
      <div className="timing-heading">
        <Timer />
        <strong>{tr('每段时长', 'Clip duration')}</strong>
        <span>
          {tr('当前默认 ', 'Current default ')}
          {p.defaultSeconds}
          {unit}
        </span>
      </div>
      <p className="timing-help">
        {tr(
          '点选时长，一键应用到所有年份的行程，包括暂不入片和之后新增的行程。',
          'Pick a duration to apply it to all years, including excluded trips and any you add later.'
        )}
      </p>
      {different > 0 && (
        <div className="timing-keep">
          <Toggle label={tr('保留单独设置的时长', 'Keep custom durations')} checked={keep} onChange={setKeep} />
          <p>
            {tr(
              different + ' 个片段的时长与当前默认值不同。',
              different + (different === 1 ? ' clip differs' : ' clips differ') + ' from the current default.'
            )}
          </p>
        </div>
      )}
      <div className="timing-presets">
        {[2, 3, 4, 6].map((n) => (
          <button
            key={n}
            disabled={unchanged(n)}
            onClick={() => apply(n)}
            aria-label={n + unit}
            aria-describedby={t.duration ? 'runtime-' + n : undefined}
          >
            <span>
              <b>{n}</b>
              {unit}
            </span>
            {!!t.duration && (
              <small id={'runtime-' + n}>
                {tr('全片 ', 'Total ')}
                {runtime(n)}
              </small>
            )}
          </button>
        ))}
      </div>
      <div className="timing-custom">
        <label htmlFor="custom-duration">{tr('自定义', 'Custom')}</label>
        <select id="custom-duration" value={custom} onChange={(e) => setCustom(+e.target.value)}>
          {[...new Set([...clipLengths, p.defaultSeconds])]
            .sort((a, b) => a - b)
            .map((n) => (
              <option value={n} key={n}>
                {n}
                {tr(' 秒', ' sec')}
              </option>
            ))}
        </select>
        <button className="primary" disabled={unchanged(custom)} onClick={() => apply(custom)}>
          {tr('应用', 'Apply')}
        </button>
      </div>
      <p className="timing-note">
        {tr(
          '片头、片尾和播放倍速保持不变。想让某一段多停一会儿，编辑那段行程的「时长」即可。',
          'Intro, outro and playback speed stay the same. To adjust one clip, edit its duration in Trips.'
        )}
      </p>
    </Dialog>
  )
}
