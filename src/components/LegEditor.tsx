import { useEffect, useState } from 'react'
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ClipboardPaste,
  FileUp,
  Footprints,
  ImagePlus,
  Map,
  Mountain,
  Plus,
  Sticker,
  Trash2,
  X,
} from 'lucide-react'
import { artFor, stickerFor, vehicle } from '../assets'
import { parseItinerary } from '../geo/itinerary'
import { tr } from '../i18n'
import { photo } from '../media'
import {
  dateString,
  distance,
  formatDistance,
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

type Save = (legs: Leg[], replace: boolean, again?: boolean) => void
type Props = {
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

function placeLabel(single: boolean, returning = false) {
  if (returning) return tr('折返点', 'Turnaround point')
  return single ? tr('打卡地点', 'Check-in location') : tr('目的地', 'Destination')
}

function validate(
  start: string,
  end: string,
  from?: Place,
  to?: Place,
  single = false,
  hasTrack = false,
  returning = false
) {
  if (!validDate(start) || !validDate(end))
    return tr('请填写完整的出发和结束日期。', 'Enter a valid start and end date.')
  if (end < start) return tr('结束日期不能早于出发日期。', 'The end date cannot be before the start date.')
  if (!from || !to) {
    const location =
      !single && !from ? tr('出发地', 'starting point') : placeLabel(single, returning).toLowerCase()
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

export function LegDialog({ initial, mode: kind, close, save, replaceSample }: Props) {
  const [from, fromSet] = useState(() => valueOf(initial.from))
  const [to, toSet] = useState(() => valueOf(initial.track?.turnAt ?? initial.to))
  const [returning, setReturning] = useState(!!initial.track?.turnAt)
  const [variant, setVariant] = useState<Variant | undefined>(initial.variant)
  const [effect, setEffect] = useState(initial.effect)
  const [review, setReview] = useState(initial.review)
  const [dateLabel, setDateLabel] = useState(initial.dateLabel || '')
  const [transportName, setTransportName] = useState(initial.transportName || '')
  const [start, setStart] = useState(initial.start || dateString())
  const [end, setEnd] = useState(initial.end || initial.start || dateString())
  const [mode, setMode] = useState<Mode>(initial.mode || 'plane')
  const [sticker, setSticker] = useState(initial.sticker)
  const [note, setNote] = useState(initial.note || '')
  const [seconds, setSeconds] = useState(initial.seconds || 4)
  const [photos, setPhotos] = useState(initial.photos || [])
  const [track, setTrack] = useState(initial.track?.turnAt ? undefined : initial.track)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [replace, setReplace] = useState(replaceSample)
  const [showArt, setShowArt] = useState(false)
  const [labels, setLabels] = useState(['', ''])
  const isEdit = kind === 'edit'
  const single = mode === 'stay'
  const destination = returning ? from.place : to.place
  const chosen = sticker ?? (destination && stickerFor(destination))
  const altLabel = placeLabel(single, returning)
  useEffect(() => setError(''), [from, to, start, end, mode, returning, track])
  function chooseMode(k: Mode) {
    if (k === mode) return
    if (k === 'stay' && !to.place && from.place) toSet(from)
    if (k === 'stay') setTrack(undefined)
    setVariant(undefined)
    setReturning(false)
    setTransportName('')
    setMode(k)
  }
  function changeDate(value: string) {
    if (!end || end === start || end < value) setEnd(value)
    setDateLabel('')
    setStart(value)
  }
  function submit(again = false) {
    const origin = single ? to.place : from.place
    const problem = validate(start, end, origin, to.place, single, !!track, returning)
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
      b = named(to.place, labels[1])
    const leg: Leg = {
      start,
      end,
      from: a,
      to: returning ? a : b,
      mode,
      seconds,
      variant,
      effect,
      review,
      hidden: initial.hidden,
      id: initial.id || uid(),
      note: note.trim(),
      photos,
      sticker,
      track: returning ? turnback(a, b) : track,
      dateLabel: dateLabel.trim() || undefined,
      transportName: transportName.trim() || undefined,
    }
    save([leg], replace, again)
  }
  async function upload(files: File[]) {
    setBusy(true)
    setError('')
    try {
      if (files.length + photos.length > 12)
        throw Error(tr('每一段最多可以加 12 张照片。', 'Add up to 12 photos per trip.'))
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
    setError('')
    try {
      if (file.size > MAX_GPX_BYTES)
        throw Error(tr('请选择 24 MB 以内的 GPX 文件。', 'Choose a GPX file up to 24 MB.'))
      const result = parseGpx(await file.text())
      const last = result.points.at(-1)!
      setTrack({ points: result.points, km: result.km, breaks: result.breaks })
      const coord = (xy: number[], value: LocationInput, fallback: string, title?: string) => {
        const place: Place = { name: title || fallback, lon: xy[0], lat: xy[1] }
        if (value.place && distance({ from: value.place, to: place }) < 0.25)
          return valueOf({ ...value.place, ...place, name: value.place.name })
        if (title) place.customName = true
        return valueOf(place)
      }
      fromSet(coord(result.points[0], from, tr('起点', 'Start')))
      toSet(coord(last, to, tr('终点', 'Finish'), result.title))
      setReturning(false)
      setLabels(['', ''])
      setSticker(undefined)
      setVariant(undefined)
      setTransportName('')
      if (result.start) setStart(result.start)
      if (result.end) setEnd(result.end)
      if (!['bike', 'walk', 'hike', 'car', 'train', 'bullet'].includes(mode)) setMode('hike')
    } catch (e) {
      setError((e as Error).message)
    }
  }
  if (showArt)
    return (
      <Dialog
        title={tr('选择目的地贴纸', 'Choose a destination sticker')}
        close={() => setShowArt(false)}
        size="pick-dialog"
        footer={
          <>
            <button
              className="subtle"
              onClick={() => {
                setSticker('')
                setShowArt(false)
              }}
            >
              {tr('不显示贴纸', 'No sticker')}
            </button>
            <button
              className="secondary"
              onClick={() => {
                setSticker(undefined)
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
            setSticker(v)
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
      <div className="date-grid">
        <label className="field">
          {tr('出发日期', 'Start date')}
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
      <div className={'address-grid' + (single ? ' single-place' : '')}>
        {single ? (
          <div className="field">
            <span>{tr('打卡地点', 'Check-in location')}</span>
            <PlaceField
              label={tr('打卡地点', 'Check-in location')}
              value={to}
              change={(v) => {
                toSet(v)
                setLabels(['', ''])
              }}
            />
          </div>
        ) : track ? (
          <>
            <label className="field">
              {tr('出发地', 'From')}
              <input
                value={from.text}
                maxLength={70}
                onChange={(e) =>
                  fromSet({
                    text: e.target.value,
                    place: { ...from.place!, name: e.target.value, customName: true },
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
                  toSet({
                    text: e.target.value,
                    place: { ...to.place!, name: e.target.value, customName: true },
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
                change={(v) => {
                  fromSet(v)
                  setLabels(['', labels[1]])
                }}
              />
            </div>
            <button
              type="button"
              title={tr('交换出发地和目的地', 'Swap origin and destination')}
              aria-label={tr('交换出发地和目的地', 'Swap origin and destination')}
              className="swap"
              onClick={() => {
                fromSet(to)
                toSet(from)
                setSticker(undefined)
                setLabels([labels[1], labels[0]])
              }}
            >
              <ArrowLeftRight />
            </button>
            <div className="field">
              <span>{altLabel}</span>
              <PlaceField
                value={to}
                label={altLabel}
                change={(v) => {
                  toSet(v)
                  setLabels([labels[0], ''])
                  if (!isEdit) setSticker(undefined)
                }}
              />
            </div>
          </>
        )}
      </div>
      <div className="mode-top">
        <b>{tr('交通方式', 'Travel mode')}</b>
        {!track && !single && (
          <label className="track-upload">
            <Map />
            {tr('导入 GPX', 'Import GPX')}
            <input
              className="sr"
              type="file"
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
          <button className="subtle" onClick={() => setTrack(undefined)}>
            <X />
            {tr('移除轨迹', 'Remove track')}
          </button>
        </div>
      )}
      <div className="vehicles">
        {transports.map((k) => (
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
                setVariant(e.target.checked ? (mode === 'train' ? 'starlight' : 'jet') : undefined)
              }
            />
            {mode === 'train' ? tr('海岸星光号列车', 'Coast Starlight') : tr('红蓝客机', 'Red and blue jet')}
          </label>
          {mode === 'plane' && !track && (
            <label>
              <input
                type="checkbox"
                checked={returning}
                onChange={(e) => {
                  setReturning(e.target.checked)
                  setSticker(undefined)
                }}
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
      <div className="extras">
        <button className="secondary art-button" onClick={() => setShowArt(true)}>
          {chosen ? <img src={artFor(chosen)} alt="" /> : <Sticker />}
          {chosen ? tr('更换贴纸', 'Change sticker') : tr('添加贴纸', 'Add sticker')}
        </button>
        <label className="secondary photo-button">
          <ImagePlus />
          {busy ? tr('读取中…', 'Loading…') : tr('添加照片', 'Add photos')}
          <input
            className="sr"
            type="file"
            multiple
            disabled={busy}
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
            {[...new Set([2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, seconds])]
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
            <span key={i}>
              <img src={item} alt={tr('行程照片 ', 'Trip photo ') + (i + 1)} />
              <button
                aria-label={tr('移除照片 ', 'Remove photo ') + (i + 1)}
                onClick={() => setPhotos(photos.filter((_, j) => i !== j))}
              >
                <X />
              </button>
            </span>
          ))}
          <small>{tr('每张照片增加 1.8 秒', 'Each photo adds 1.8 seconds')}</small>
        </div>
      )}
      <input
        className="caption"
        placeholder={tr('写一句旅途回忆，抵达时显示（可选）', 'Add an arrival caption (optional)')}
        aria-label={tr('旅途回忆', 'Arrival caption')}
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
                    placeholder={i ? tr('例如「山顶」', 'e.g. Summit') : tr('例如「家」', 'e.g. Home')}
                    value={labels[i]}
                    maxLength={40}
                    onChange={(e) => setLabels(labels.map((v, j) => (j === i ? e.target.value : v)))}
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
            {tr('方式字幕', 'Travel mode caption')}
            <input
              placeholder={modeLabel(mode)}
              value={transportName}
              maxLength={22}
              onChange={(e) => setTransportName(e.target.value)}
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
  from: LocationInput
  to: LocationInput
  mode: Mode | ''
  source: string
  hint?: string
}
export function BulkDialog({
  year: initial,
  sample,
  save,
  close,
}: {
  year: number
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
        from: lookup(l.from),
        to: lookup(l.to),
        mode: l.missingMode ? '' : l.mode,
        source: l.source,
        hint: l.error,
      }))
    )
    setError('')
  }
  function submit() {
    const legs: Leg[] = []
    for (const d of drafts) {
      const origin = d.mode === 'stay' ? d.to.place : d.from.place
      const issue = validate(d.start, d.end, origin, d.to.place, d.mode === 'stay')
      if (issue || !d.mode || d.hint) {
        const row = legs.length + 1
        const message =
          issue ||
          (!d.mode
            ? tr('请选择交通方式。', 'Choose a travel mode.')
            : tr('请修改或核对这段行程。', 'Review this trip before adding it.'))
        setError(tr('第 ' + row + ' 段 · ', 'Trip ' + row + ' · ') + message)
        document.getElementById('row-' + d.id)?.scrollIntoView({ block: 'center' })
        return
      }
      legs.push({
        id: d.id,
        from: origin!,
        to: d.to.place!,
        mode: d.mode,
        start: d.start,
        end: d.end,
        photos: [],
        note: '',
        seconds: 4,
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
              '可粘贴中英文行程或表格。按出发日期、结束日期、出发地、目的地、交通方式排列各列。仅在本机识别。',
              'Paste English or Chinese text, or use spreadsheet columns in this order — start date, end date, origin, destination and travel mode. Trips are parsed on this device.'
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
          {drafts.map((d, i) => (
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
              <div className="date-grid">
                <input
                  aria-label={tr('出发日期', 'Start date')}
                  type="date"
                  value={d.start}
                  onChange={(e) => update(d.id, { start: e.target.value })}
                />
                <input
                  aria-label={tr('结束日期', 'End date')}
                  type="date"
                  value={d.end}
                  onChange={(e) => update(d.id, { end: e.target.value })}
                />
                {d.mode !== 'stay' && (
                  <PlaceField
                    value={d.from}
                    label={tr('出发地', 'From')}
                    change={(from) => update(d.id, { from })}
                    start
                  />
                )}
                <PlaceField
                  value={d.to}
                  label={placeLabel(d.mode === 'stay')}
                  change={(to) => update(d.id, { to })}
                  start={d.mode === 'stay'}
                />
              </div>
              <select
                aria-label={tr('交通方式', 'Travel mode')}
                value={d.mode}
                onChange={(e) => update(d.id, { mode: e.target.value as Mode })}
              >
                <option value="">{tr('选择交通方式', 'Choose travel mode')}</option>
                {transports.map((mode) => (
                  <option key={mode} value={mode}>
                    {modeLabel(mode)}
                  </option>
                ))}
              </select>
              {d.hint && (
                <div className="inline-warning">
                  {d.hint}
                  {d.mode && d.start && d.end && (
                    <button className="subtle" onClick={() => update(d.id, {})}>
                      {tr('确认无误', 'Looks right')}
                    </button>
                  )}
                </div>
              )}
              {((!d.from.place && d.mode !== 'stay') || !d.to.place) && (
                <div className="inline-warning">
                  {d.mode === 'stay'
                    ? tr('请点选打卡地点的匹配结果。', 'Select the check-in location.')
                    : !d.from.place
                      ? tr('请点选出发地的匹配结果。', 'Select the starting point.')
                      : tr('请点选目的地的匹配结果。', 'Select the destination.')}
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </Dialog>
  )
}
