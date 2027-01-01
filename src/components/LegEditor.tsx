import { Fragment, useEffect, useState } from 'react'
import {
  ArrowLeftRight,
  Camera,
  Check,
  ChevronDown,
  ClipboardPaste,
  FileUp,
  Footprints,
  House,
  ImagePlus,
  Map,
  Mountain,
  Plus,
  Route,
  Sticker,
  Trash2,
  X,
} from 'lucide-react'
import { artFor, legSticker, stickerFor, vehicle } from '../assets'
import { parseItinerary } from '../geo/itinerary'
import { tr } from '../i18n'
import { photo } from '../media'
import {
  clipLengths,
  dateString,
  distance,
  formatDistance,
  isStationary,
  maxTripPhotos,
  modeLabel,
  transports,
  uid,
  validDate,
  type Leg,
  type Mode,
  type Place,
  type Variant,
} from '../model'
import { turnback } from '../turnback'
import { MAX_GPX_BYTES, parseGpx } from '../track'
import { Dialog } from './Common'
import { StickerGrid } from './Design'
import { lookup, PlaceField, valueOf, type LocationInput } from './PlaceField'
import './home.css'

type Save = (legs: Leg[], replace: boolean, again?: boolean) => void
type Props = {
  defaultSeconds: number
  showPhotos: boolean
  initial: Partial<Leg>
  mode: 'new' | 'edit' | 'return' | 'next' | 'clone'
  close: () => void
  save: Save
  replaceSample: boolean
}
function heading(kind: Props['mode']) {
  return {
    new: tr('添加行程', 'Add a trip'),
    edit: tr('编辑行程', 'Edit trip'),
    return: tr('添加返程', 'Add return trip'),
    next: tr('添加下一段', 'Add next trip'),
    clone: tr('复制行程', 'Duplicate trip'),
  }[kind]
}

type RecordType = 'route' | 'stay' | 'home'
const routeModes = transports.filter((m) => !isStationary(m))

function recordType(mode?: Mode): RecordType {
  return mode === 'home' || mode === 'stay' ? mode : 'route'
}

function RecordPicker({
  mode,
  select,
  disabled,
}: {
  mode?: Mode
  select: (type: RecordType) => void
  disabled?: boolean
}) {
  const choices = [
    ['route', Route, tr('路线', 'Route')],
    ['stay', Camera, modeLabel('stay')],
    ['home', House, modeLabel('home')],
  ] as const
  const active = recordType(mode)
  return (
    <div className="record-types" role="group" aria-label={tr('记录类型', 'Entry type')}>
      {choices.map(([type, Icon, label]) => (
        <button
          type="button"
          key={type}
          disabled={disabled}
          aria-pressed={type === active}
          onClick={() => {
            if (type !== active) select(type)
          }}
        >
          <Icon aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  )
}

type Entry = {
  mode?: Mode
  from: LocationInput
  to: LocationInput
  returning?: boolean
  variant?: Variant
  track?: Leg['track']
  sticker?: string
  transportName?: string
  labels?: string[]
}
type EntryDraft = Entry & { saved?: Partial<Record<RecordType, Entry>> }

// Keep route-only settings out of single-place records. Switching back restores the
// exact draft, including a GPX loop or a turnaround point and any custom labels.
function switchEntry(draft: EntryDraft, next: RecordType, routeMode?: Mode): EntryDraft {
  const { saved, ...current } = draft
  const previous = recordType(current.mode)
  if (next === previous) return draft
  const useOrigin = previous === 'route' && (current.returning || !current.to.text.trim())
  const point = useOrigin ? current.from : current.to
  const label = current.labels?.[useOrigin ? 0 : 1] || ''
  let entry = saved?.[next]
  if (next === 'route') {
    entry ??= { mode: routeMode, from: valueOf(), to: valueOf() }
    // A blank route can start at the place just entered. Never replace existing endpoints.
    if (!entry.from.text && !entry.to.text && point.text) entry = { ...entry, from: point, labels: [label, ''] }
  } else {
    entry ??= { mode: next, from: point, to: point, labels: ['', label] }
  }
  return { ...entry, saved: { ...saved, [previous]: current } }
}

function placeLabel(mode?: Mode, returning = false) {
  if (returning) return tr('折返点', 'Turnaround point')
  if (mode === 'home') return tr('居住地', 'Home location')
  return mode === 'stay' ? tr('打卡地点', 'Check-in location') : tr('目的地', 'Destination')
}

function startLabel(mode?: Mode) {
  return tr(mode === 'home' ? '开始日期' : '出发日期', 'Start date')
}

function HomeHint() {
  return (
    <p className="home-hint">
      {tr(
        '填写城市或区域即可，下一段行程可以从家出发。',
        'A city or neighborhood is enough. Your next trip can start from home.'
      )}
    </p>
  )
}

function validate(
  start: string,
  end: string,
  from?: Place,
  to?: Place,
  mode?: Mode,
  hasTrack = false,
  returning = false
) {
  const single = isStationary(mode)
  if (!validDate(start) || !validDate(end))
    return tr('请填写完整的开始和结束日期。', 'Enter a valid start and end date.')
  if (end < start) return tr('结束日期不能早于开始日期。', 'The end date cannot be before the start date.')
  if (!from || !to) {
    const location =
      !single && !from ? tr('出发地', 'starting point') : placeLabel(mode, returning).toLowerCase()
    return tr(
      '请从候选中选定' + location + '，也可以直接输入经纬度。',
      'Select a ' + location + ' from the list or enter coordinates.'
    )
  }
  if (!from.name.trim() || !to.name.trim()) return tr('请填写地点名称。', 'Enter a place name.')
  if (!single && !hasTrack && distance({ from, to }) < 0.001)
    return tr(
      '起点和终点相同。环线可以导入 GPX 轨迹。',
      'Both places are the same. Import a GPX file for a loop or choose Check-in for one place.'
    )
  return ''
}

function SampleChoice({ replace, set }: { replace: boolean; set: (v: boolean) => void }) {
  return (
    <label className="sample-choice">
      <input type="checkbox" checked={replace} onChange={(e) => set(e.target.checked)} />
      {tr('单独创建我的视频，不含示例行程', 'Start a new video without the sample trips')}
    </label>
  )
}

export function LegDialog({
  initial,
  mode: kind,
  close,
  save,
  replaceSample,
  defaultSeconds,
  showPhotos,
}: Props) {
  const [draft, setDraft] = useState<EntryDraft>(() => {
    const single = isStationary(initial.mode)
    return {
      mode: initial.mode || 'plane',
      from: valueOf(initial.from),
      to: valueOf(single ? (initial.to ?? initial.from) : (initial.track?.turnAt ?? initial.to)),
      returning: !single && !!initial.track?.turnAt,
      track: single || initial.track?.turnAt ? undefined : initial.track,
      variant: single ? undefined : initial.variant,
      sticker: initial.sticker,
      transportName: initial.transportName,
    }
  })
  const {
    from,
    to,
    returning,
    variant,
    track,
    mode = 'plane',
    sticker,
    transportName = '',
    labels = ['', ''],
  } = draft
  const patch = (values: Partial<Entry>) => setDraft((prev) => ({ ...prev, ...values }))
  const [effect, setEffect] = useState(initial.effect)
  const [review, setReview] = useState(initial.review)
  const [dateLabel, setDateLabel] = useState(initial.dateLabel || '')
  const [start, setStart] = useState(initial.start || dateString())
  const [end, setEnd] = useState(initial.end || initial.start || dateString())
  const [note, setNote] = useState(initial.note || '')
  const [seconds, setSeconds] = useState(initial.seconds ?? defaultSeconds)
  const [photos, setPhotos] = useState(initial.photos || [])
  const full = photos.length >= maxTripPhotos
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [replace, setReplace] = useState(replaceSample)
  const [showArt, setShowArt] = useState(false)
  const isEdit = kind === 'edit'
  const single = isStationary(mode)
  const home = mode === 'home'
  const destination = returning ? from.place : to.place
  const chosen = destination
    ? legSticker({ mode, sticker, to: destination })
    : (sticker ?? (home ? 'home.webp' : undefined))
  const altLabel = placeLabel(mode, returning)
  useEffect(() => setError(''), [from, to, start, end, mode, returning, track])
  function chooseMode(k: Mode) {
    if (k === mode) return
    patch({ mode: k, variant: undefined, returning: false, transportName: '' })
  }
  function changeDate(value: string) {
    if (!end || end === start || end < value) setEnd(value)
    setDateLabel('')
    setStart(value)
  }
  function submit(again = false) {
    const origin = single ? to.place : from.place
    const problem = validate(start, end, origin, to.place, mode, !!track, returning)
    if (problem || !origin || !to.place) {
      setError(problem)
      return
    }
    const named = (p: Place, name: string): Place => ({
      ...p,
      ...(name.trim() ? { name: name.trim(), customName: true } : {}),
      sticker: stickerFor(p),
    })
    const a = named(origin, single ? labels[1] : labels[0]),
      b = single ? a : named(to.place, labels[1])
    const leg: Leg = {
      start,
      end,
      from: a,
      to: returning ? a : b,
      mode,
      seconds,
      variant: single ? undefined : variant,
      effect,
      review,
      hidden: initial.hidden,
      id: initial.id || uid(),
      note: note.trim(),
      photos,
      sticker,
      track: single ? undefined : returning ? turnback(a, b) : track,
      dateLabel: dateLabel.trim() || undefined,
      transportName: transportName.trim() || undefined,
    }
    save([leg], replace, again)
  }
  async function upload(files: File[]) {
    setBusy(true)
    setError('')
    try {
      if (files.length + photos.length > maxTripPhotos)
        throw Error(
          tr(
            '每段最多 3 张照片，还能添加 ' + (maxTripPhotos - photos.length) + ' 张。',
            'Up to 3 photos per trip. You can add ' + (maxTripPhotos - photos.length) + ' more.'
          )
        )
      const images: string[] = []
      for (const file of files) images.push(await photo(file))
      setPhotos([...photos, ...images])
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function gpx(file: File) {
    setBusy(true)
    setError('')
    try {
      if (file.size > MAX_GPX_BYTES)
        throw Error(tr('请选择 24 MB 以内的 GPX 文件。', 'Choose a GPX file up to 24 MB.'))
      const result = parseGpx(await file.text())
      const last = result.points.at(-1)!
      const coord = (xy: number[], value: LocationInput, fallback: string, title?: string) => {
        const place: Place = { name: title || fallback, lon: xy[0], lat: xy[1] }
        if (value.place && distance({ from: value.place, to: place }) < 0.25)
          return valueOf({ ...value.place, ...place, name: value.place.name })
        if (title) place.customName = true
        return valueOf(place)
      }
      patch({
        mode: ['bike', 'walk', 'hike', 'car', 'train', 'bullet'].includes(mode) ? mode : 'hike',
        from: coord(result.points[0], from, tr('起点', 'Start')),
        to: coord(last, to, tr('终点', 'Finish'), result.title),
        track: { points: result.points, km: result.km, breaks: result.breaks },
        returning: false,
        labels: ['', ''],
        sticker: undefined,
        variant: undefined,
        transportName: '',
      })
      if (result.start) setStart(result.start)
      if (result.end) setEnd(result.end)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  if (showArt)
    return (
      <Dialog
        title={
          home
            ? tr('选择家的贴纸', 'Choose a home sticker')
            : tr('选择目的地贴纸', 'Choose a destination sticker')
        }
        close={() => setShowArt(false)}
        size="pick-dialog"
        footer={
          <>
            <button
              className="subtle"
              onClick={() => {
                patch({ sticker: '' })
                setShowArt(false)
              }}
            >
              {tr('不显示贴纸', 'No sticker')}
            </button>
            <button
              className="secondary"
              onClick={() => {
                patch({ sticker: undefined })
                setShowArt(false)
              }}
            >
              {tr('自动匹配', 'Auto-match')}
            </button>
          </>
        }
      >
        <StickerGrid
          initial={chosen}
          compact
          choose={(v) => {
            patch({ sticker: v })
            setShowArt(false)
          }}
        />
      </Dialog>
    )
  return (
    <Dialog
      title={heading(kind)}
      close={close}
      size="leg-dialog"
      label={
        !single &&
        from.place &&
        to.place && (
          <small className="leg-km">
            {track && !track.illustrated ? tr('轨迹 ', 'GPX ') : tr('约 ', '≈ ')}
            {formatDistance(
              returning
                ? turnback(from.place, to.place).km
                : distance({ from: from.place, to: to.place, track })
            )}
          </small>
        )
      }
      footer={
        <>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {isEdit ? (
            <button type="button" className="subtle" onClick={close}>
              {tr('取消', 'Cancel')}
            </button>
          ) : (
            <button className="secondary" disabled={busy} onClick={() => submit(true)}>
              <Plus />
              {tr('保存并继续', 'Save & add next')}
            </button>
          )}
          <button className="primary" disabled={busy} onClick={() => submit()}>
            <Check />
            {isEdit ? tr('保存修改', 'Save changes') : tr('保存行程', 'Save trip')}
          </button>
        </>
      }
    >
      {replaceSample && <SampleChoice replace={replace} set={setReplace} />}
      {review && (
        <div className="review-note">
          <span>
            <b>{tr('待核对', 'Needs review')}</b>　{review}
          </span>
          <button className="subtle" onClick={() => setReview(undefined)}>
            {tr('标为已确认', 'Mark reviewed')}
          </button>
        </div>
      )}
      <RecordPicker
        mode={mode}
        disabled={busy}
        select={(type) => setDraft(switchEntry(draft, type, 'plane'))}
      />
      <div className="date-grid">
        <label className="field">
          {startLabel(mode)}
          <input
            type="date"
            required
            value={start}
            max="9999-12-31"
            onChange={(e) => changeDate(e.target.value)}
          />
        </label>
        <label className="field">
          {tr('结束日期', 'End date')}
          <input
            type="date"
            required
            value={end}
            min={start}
            max="9999-12-31"
            onChange={(e) => {
              setDateLabel('')
              setEnd(e.target.value)
            }}
          />
        </label>
      </div>
      <div key={recordType(mode)} className={'address-grid' + (single ? ' single-place' : '')}>
        {single ? (
          <div className="field">
            <span>{altLabel}</span>
            <PlaceField
              label={altLabel}
              start={home}
              placeholder={home ? tr('城市或区域', 'City or neighborhood') : undefined}
              value={to}
              change={(v) => patch({ from: v, to: v, labels: ['', ''] })}
            />
            {home && <HomeHint />}
          </div>
        ) : track ? (
          <>
            <label className="field">
              {tr('出发地', 'From')}
              <input
                value={from.text}
                maxLength={70}
                onChange={(e) =>
                  patch({
                    from: {
                      text: e.target.value,
                      place: { ...from.place!, name: e.target.value, customName: true },
                    },
                  })
                }
              />
            </label>
            <label className="field">
              {tr('目的地', 'Destination')}
              <input
                value={to.text}
                maxLength={70}
                onChange={(e) =>
                  patch({
                    to: {
                      text: e.target.value,
                      place: { ...to.place!, name: e.target.value, customName: true },
                    },
                  })
                }
              />
            </label>
          </>
        ) : (
          <>
            <div className="field">
              <span>{tr('出发地', 'From')}</span>
              <PlaceField
                start
                value={from}
                label={tr('出发地', 'From')}
                change={(v) => patch({ from: v, labels: ['', labels[1]] })}
              />
            </div>
            <button
              type="button"
              title={tr('交换出发地和目的地', 'Swap origin and destination')}
              aria-label={tr('交换出发地和目的地', 'Swap origin and destination')}
              className="swap"
              onClick={() => patch({ from: to, to: from, sticker: undefined, labels: [labels[1], labels[0]] })}
            >
              <ArrowLeftRight />
            </button>
            <div className="field">
              <span>{altLabel}</span>
              <PlaceField
                value={to}
                label={altLabel}
                change={(v) => patch({ to: v, labels: [labels[0], ''], sticker: isEdit ? sticker : undefined })}
              />
            </div>
          </>
        )}
      </div>
      {!single && (
        <>
          <div className="mode-top">
            <b>{tr('交通方式', 'Travel mode')}</b>
            {!track && (
              <label className="track-upload">
                <Map />
                {tr('导入 GPX', 'Import GPX')}
                <input
                  className="sr"
                  type="file"
                  disabled={busy}
                  accept=".gpx,application/gpx+xml"
                  aria-label={tr('导入 GPX 轨迹', 'Import GPX track')}
                  onChange={(e) => {
                    if (e.target.files?.[0]) void gpx(e.target.files[0])
                    e.target.value = ''
                  }}
                />
              </label>
            )}
          </div>
          {track && (
            <div className="track-status">
              <Mountain />
              {track.illustrated
                ? tr('示意路线 · 约 ', 'Approx. route · ')
                : tr('已使用 GPX 轨迹 · ', 'GPX track · ')}
              {formatDistance(track.km)}
              <button className="subtle" onClick={() => patch({ track: undefined })}>
                <X />
                {tr('移除轨迹', 'Remove track')}
              </button>
            </div>
          )}
          <div className="vehicles">
            {routeModes.map((k) => (
              <button key={k} aria-pressed={k === mode} onClick={() => chooseMode(k)}>
                <img src={vehicle(k)} alt="" />
                {modeLabel(k)}
              </button>
            ))}
          </div>
          {(mode === 'plane' || mode === 'train') && (
            <div className="variant-row">
              <label>
                <input
                  type="checkbox"
                  checked={!!variant}
                  onChange={(e) =>
                    patch({ variant: e.target.checked ? (mode === 'train' ? 'starlight' : 'jet') : undefined })
                  }
                />
                {mode === 'train'
                  ? tr('海岸星光号列车', 'Coast Starlight')
                  : tr('红蓝客机', 'Red and blue jet')}
              </label>
              {mode === 'plane' && !track && (
                <label>
                  <input
                    type="checkbox"
                    checked={returning}
                    onChange={(e) => patch({ returning: e.target.checked, sticker: undefined })}
                  />
                  {tr('途中折返', 'Turn back mid-flight')}
                </label>
              )}
            </div>
          )}
          {returning && (
            <p className="trail-tip">
              {tr(
                '先飞向折返点，再掉头飞回出发地。影片中会标明这是示意路线。',
                'The flight turns around and returns to its origin. The video labels this as an approximate route.'
              )}
            </p>
          )}
          {['hike', 'bike', 'walk'].includes(mode) && !track && (
            <p className="trail-tip">
              <Footprints />
              {tr(
                '默认连线示意。导入运动记录的 GPX 文件，可以沿实际轨迹回放。',
                'Import a GPX file to follow your actual track. Otherwise, the video shows an approximate route.'
              )}
            </p>
          )}
        </>
      )}
      <div className="extras">
        <button className="secondary art-button" onClick={() => setShowArt(true)}>
          {chosen ? <img src={artFor(chosen)} alt="" /> : <Sticker />}
          {chosen ? tr('更换贴纸', 'Change sticker') : tr('添加贴纸', 'Add sticker')}
        </button>
        <label className="secondary photo-button" title={tr('每段最多 3 张照片', 'Up to 3 photos per trip')}>
          <ImagePlus />
          {busy
            ? tr('读取中…', 'Loading…')
            : full
              ? tr('照片已满', 'Photos full')
              : tr('添加照片', 'Add photos')}
          {photos.length <= maxTripPhotos && (
            <small>
              {photos.length}/{maxTripPhotos}
            </small>
          )}
          <input
            className="sr"
            type="file"
            multiple
            disabled={busy || full}
            aria-label={tr('添加照片', 'Add photos')}
            accept="image/jpeg,image/png,image/webp,image/heic,image/avif"
            onChange={(e) => {
              if (e.target.files) void upload(Array.from(e.target.files))
              e.target.value = ''
            }}
          />
        </label>
        <label className="length-label">
          {tr('时长', 'Duration')}
          <select
            aria-label={tr('片段时长', 'Clip duration')}
            value={seconds}
            onChange={(e) => setSeconds(+e.target.value)}
          >
            {[...new Set([...clipLengths, defaultSeconds, seconds])]
              .sort((a, b) => a - b)
              .map((n) => (
                <option key={n} value={n}>
                  {n}
                  {tr(' 秒', ' sec')}
                </option>
              ))}
          </select>
        </label>
      </div>
      {!!photos.length && (
        <div className="photos">
          {photos.map((item, i) => (
            <Fragment key={i}>
              {i > 0 && (
                <button
                  type="button"
                  className="swap-photos"
                  disabled={busy}
                  aria-label={tr(
                    '交换第 ' + i + ' 和第 ' + (i + 1) + ' 张照片',
                    'Swap photos ' + i + ' and ' + (i + 1)
                  )}
                  title={tr('交换播放顺序', 'Swap order')}
                  onClick={() => {
                    const next = photos.slice()
                    next[i - 1] = photos[i]
                    next[i] = photos[i - 1]
                    setPhotos(next)
                  }}
                >
                  <ArrowLeftRight />
                </button>
              )}
              <span>
                <img src={item} alt={tr('行程照片 ', 'Trip photo ') + (i + 1)} />
                <b aria-hidden="true">{i + 1}</b>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={tr('移除照片 ', 'Remove photo ') + (i + 1)}
                  onClick={() => {
                    setPhotos(photos.filter((_, j) => i !== j))
                    setError('')
                  }}
                >
                  <X />
                </button>
              </span>
            </Fragment>
          ))}
          <small>
            {!showPhotos
              ? tr(
                  '照片已隐藏。可在「画面」里打开「随行程播放照片」。',
                  'Photos are hidden. Turn on “Play photos during trips” in Style.'
                )
              : photos.length > maxTripPhotos
                ? tr(
                    '已保留原有照片，每 3 张一组依次叠放。',
                    'All saved photos are kept and stacked in groups of three.'
                  )
                : photos.length > 1
                  ? tr(
                      '照片按编号依次叠放。点双箭头调整顺序，不额外加时。',
                      'Photos stack in order within the clip. Use the arrows to swap them.'
                    )
                  : tr(
                      single ? '照片在这段时间内播放，不额外加时。' : '照片随路线一起播放，不额外加时。',
                      single
                        ? 'Photos play within the clip duration.'
                        : 'Photos play as you travel, within the clip duration.'
                    )}
          </small>
        </div>
      )}
      <input
        className="caption"
        placeholder={
          home
            ? tr('写一句在家的回忆（可选）', 'Add a memory from home (optional)')
            : tr('写一句旅途回忆（可选）', 'Add a trip caption (optional)')
        }
        aria-label={home ? tr('在家的回忆', 'Home caption') : tr('旅途回忆', 'Trip caption')}
        maxLength={58}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="scene-settings">
        <label>
          {tr('画面效果', 'Scene effect')}
          <select
            aria-label={tr('画面效果', 'Scene effect')}
            value={effect || ''}
            onChange={(e) => setEffect((e.target.value as Leg['effect']) || undefined)}
          >
            <option value="">{tr('默认', 'Default')}</option>
            <option value="blossom">{tr('樱花飘落', 'Falling blossoms')}</option>
            <option value="night">{tr('日落星空', 'Sunset and stars')}</option>
          </select>
        </label>
      </div>
      <details className="nicknames" open={!!initial.dateLabel || !!initial.transportName}>
        <summary>
          {tr('自定义地名和字幕', 'Place labels and captions')} <ChevronDown />
        </summary>
        <div className="date-grid">
          {!track &&
            [
              tr('起点名称', 'Start label'),
              returning
                ? tr('折返点名称', 'Turnaround label')
                : single
                  ? tr('地点名称', 'Location label')
                  : tr('终点名称', 'End label'),
            ].map((n, i) =>
              single && !i ? null : (
                <label key={n} className="field">
                  {n}
                  <input
                    placeholder={i && !home ? tr('例如「山顶」', 'e.g. Summit') : tr('例如「家」', 'e.g. Home')}
                    value={labels[i]}
                    maxLength={40}
                    onChange={(e) => patch({ labels: labels.map((v, j) => (j === i ? e.target.value : v)) })}
                  />
                </label>
              )
            )}
          <label className="field">
            {tr('日期字幕', 'Date caption')}
            <input
              placeholder={tr('例如「3 月上旬」', 'e.g. Mar 1')}
              value={dateLabel}
              maxLength={26}
              onChange={(e) => setDateLabel(e.target.value)}
            />
          </label>
          <label className="field">
            {single ? tr('类型字幕', 'Entry type caption') : tr('方式字幕', 'Travel mode caption')}
            <input
              placeholder={modeLabel(mode)}
              value={transportName}
              maxLength={22}
              onChange={(e) => patch({ transportName: e.target.value })}
            />
          </label>
        </div>
      </details>
    </Dialog>
  )
}

type Draft = {
  id: string
  start: string
  end: string
  entry: EntryDraft
  source: string
  hint?: string
}
export function BulkDialog({
  year: initial,
  defaultSeconds,
  sample,
  save,
  close,
}: {
  year: number
  defaultSeconds: number
  sample: boolean
  save: Save
  close: () => void
}) {
  const sampleText = tr(
    '9 月 3 日到 7 日，从旧金山坐飞机到东京\n9月8日 东京到京都 高铁\n9月9日 京都到奈良 骑行',
    'Sep 3–7 from San Francisco to Tokyo by plane\nSep 8 Tokyo to Kyoto by bullet train\nSep 9 Kyoto to Nara by bike\nSep 10 Check-in at Nara'
  )
  const [text, setText] = useState('')
  const [year, setYear] = useState(String(initial))
  const [replace, setReplace] = useState(sample)
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [error, setError] = useState('')
  function parse() {
    if (!/^\d{4}$/.test(year) || year === '0000') {
      setError(tr('请填写四位数年份。', 'Enter a four-digit year.'))
      return
    }
    const rows = parseItinerary(text, Number(year))
    if (!rows.length) {
      setError(tr('请先输入至少一段行程。', 'Enter at least one trip.'))
      return
    }
    if (rows.length > 150) {
      setError(tr('请每次导入不超过 150 段行程。', 'Import up to 150 trips at a time.'))
      return
    }
    setDrafts(
      rows.map((l) => ({
        id: uid(),
        start: l.start,
        end: l.end,
        entry: {
          from: lookup(l.from),
          to: lookup(l.to || (isStationary(l.mode) ? l.from : '')),
          mode: l.missingMode ? undefined : l.mode,
        },
        source: l.source,
        hint: l.error,
      }))
    )
    setError('')
  }
  function submit() {
    const legs: Leg[] = []
    for (const d of drafts) {
      const { from, to, mode } = d.entry
      const origin = isStationary(mode) ? to.place : from.place
      const issue = validate(d.start, d.end, origin, to.place, mode)
      if (issue || !mode || d.hint || !origin || !to.place) {
        const row = legs.length + 1
        const message =
          issue ||
          (!mode
            ? tr('请选择交通方式。', 'Choose a travel mode.')
            : tr('请修改或核对这段行程。', 'Review this trip before adding it.'))
        setError(tr('第 ' + row + ' 段 · ', 'Trip ' + row + ' · ') + message)
        document.getElementById('row-' + d.id)?.scrollIntoView({ block: 'center' })
        return
      }
      legs.push({
        id: d.id,
        from: origin,
        to: to.place,
        mode,
        start: d.start,
        end: d.end,
        photos: [],
        note: '',
        seconds: defaultSeconds,
      })
    }
    save(legs, replace)
  }
  const update = (id: string, patch: Partial<Draft>) => {
    setError('')
    setDrafts(drafts.map((d) => (d.id === id ? { ...d, hint: undefined, ...patch } : d)))
  }
  return (
    <Dialog
      title={drafts.length ? tr('核对行程', 'Review trips') : tr('批量录入', 'Paste trips')}
      close={close}
      size="bulk"
      footer={
        <>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {drafts.length ? (
            <>
              <button
                className="subtle"
                onClick={() => {
                  setDrafts([])
                  setError('')
                }}
              >
                {tr('返回原文', 'Back to text')}
              </button>
              <button className="primary" onClick={submit}>
                {tr('加入行程', 'Add trips')}
              </button>
            </>
          ) : (
            <>
              <button className="subtle" onClick={close}>
                {tr('取消', 'Cancel')}
              </button>
              <button className="primary" disabled={!text.trim()} onClick={parse}>
                <ClipboardPaste />
                {tr('识别行程', 'Review trips')}
              </button>
            </>
          )}
        </>
      }
    >
      {sample && <SampleChoice replace={replace} set={setReplace} />}
      {!drafts.length ? (
        <>
          <div className="line">
            <b>{tr('一行一段行程', 'One trip per line')}</b>
            <label className="default-year">
              {tr('默认年份', 'Default year')}
              <input
                aria-label={tr('默认年份', 'Default year')}
                inputMode="numeric"
                maxLength={4}
                value={year}
                onChange={(e) => {
                  setError('')
                  setYear(e.target.value)
                }}
              />
            </label>
          </div>
          <textarea
            autoFocus
            rows={7}
            value={text}
            maxLength={80000}
            onChange={(e) => {
              setError('')
              setText(e.target.value)
            }}
            aria-label={tr('行程文本', 'Trip details')}
            placeholder={sampleText}
          />
          <div className="line">
            <button className="subtle" onClick={() => setText(sampleText)}>
              {tr('填入示例', 'Try an example')}
            </button>
            <label className="track-upload">
              <FileUp />
              {tr('导入 CSV / TXT', 'Import CSV or TXT')}
              <input
                type="file"
                className="sr"
                accept=".csv,.tsv,.txt"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (f && f.size <= 200000) setText(await f.text())
                  else if (f)
                    setError(
                      tr('请分批导入，每次 200 KB 以内。', 'Split your file into parts of up to 200 KB.')
                    )
                }}
              />
            </label>
          </div>
          <p className="muted fine">
            {tr(
              '可粘贴中英文行程或表格。记录居住地可写「9 月 1 日 家在旧金山」。表格按开始日期、结束日期、出发地、目的地、交通方式排列。仅在本机识别。',
              'Paste English or Chinese trips. For a home entry, try “Sep 1 Home in San Francisco”. For spreadsheets, use start date, end date, origin, destination and travel mode in that order. Trips are parsed on this device.'
            )}
          </p>
        </>
      ) : (
        <>
          <p className="muted fine">
            {tr(
              '核对每段日期和地点。灰色小字为原始输入，未匹配的地址可以手动搜索。',
              'Check each date and place against your original text in gray. Search for any missing addresses.'
            )}
          </p>
          {drafts.map((d, i) => {
            const { mode, from, to } = d.entry
            const single = isStationary(mode)
            const change = (fields: Partial<Entry>) => update(d.id, { entry: { ...d.entry, ...fields } })
            return (
              <div id={'row-' + d.id} key={d.id} className="draft">
                <div className="line">
                  <b>{i + 1}</b>
                  <span>{d.source}</span>
                  <button
                    className="icon danger"
                    aria-label={tr('移除第 ' + (i + 1) + ' 段', 'Remove trip ' + (i + 1))}
                    onClick={() => {
                      setError('')
                      setDrafts(drafts.filter((row) => row !== d))
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
                <div className="draft-entry-kind">
                  <RecordPicker
                    mode={mode}
                    select={(type) => update(d.id, { entry: switchEntry(d.entry, type) })}
                  />
                  {!single && (
                    <select
                      aria-label={tr('交通方式', 'Travel mode')}
                      value={mode || ''}
                      onChange={(e) => change({ mode: (e.target.value || undefined) as Mode | undefined })}
                    >
                      <option value="">{tr('选择交通方式', 'Choose travel mode')}</option>
                      {routeModes.map((m) => (
                        <option key={m} value={m}>
                          {modeLabel(m)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className={'date-grid' + (single ? ' single-place' : '')}>
                  <input
                    aria-label={startLabel(mode)}
                    type="date"
                    max="9999-12-31"
                    value={d.start}
                    onChange={(e) => update(d.id, { start: e.target.value })}
                  />
                  <input
                    aria-label={tr('结束日期', 'End date')}
                    type="date"
                    min={d.start}
                    max="9999-12-31"
                    value={d.end}
                    onChange={(e) => update(d.id, { end: e.target.value })}
                  />
                  {!single && (
                    <PlaceField
                      key="origin"
                      value={from}
                      label={tr('出发地', 'From')}
                      change={(v) => change({ from: v })}
                      start
                    />
                  )}
                  <PlaceField
                    key={recordType(mode)}
                    value={to}
                    label={placeLabel(mode)}
                    placeholder={mode === 'home' ? tr('城市或区域', 'City or neighborhood') : undefined}
                    change={(v) => change(single ? { from: v, to: v } : { to: v })}
                    start={single}
                  />
                </div>
                {mode === 'home' && <HomeHint />}
                {d.hint && (
                  <div className="inline-warning">
                    {d.hint}
                    {mode && d.start && d.end && (
                      <button className="subtle" onClick={() => update(d.id, {})}>
                        {tr('确认无误', 'Looks right')}
                      </button>
                    )}
                  </div>
                )}
                {((!from.place && !single) || !to.place) && (
                  <div className="inline-warning">
                    {mode === 'home'
                      ? tr('请点选居住地的匹配结果。', 'Select your home location.')
                      : mode === 'stay'
                        ? tr('请点选打卡地点的匹配结果。', 'Select the check-in location.')
                        : !from.place
                          ? tr('请点选出发地的匹配结果。', 'Select the starting point.')
                          : tr('请点选目的地的匹配结果。', 'Select the destination.')}
                  </div>
                )}
              </div>
            )
          })}
        </>
      )}
    </Dialog>
  )
}
