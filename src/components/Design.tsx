import { useEffect, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Music2,
  Play,
  Search,
  Timer,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react'
import { artFor, stickerChoices, stickerName, vehicle } from '../assets'
import { getLanguage, tr } from '../i18n'
import { palettes, type Clip, type Decorations, type Project, type Theme } from '../model'
import { dataURL, decode, photo } from '../media'
import { stickerSearch } from '../stickerNames'
import { RatioPicker, Toggle } from './Common'
import { DistancePicker, ProjectionPicker, QRPicker, RepeatHint, RepeatPicker } from './MapOptions'
import { FeedbackButton } from './Feedback'

export type PanelProps = {
  p: Project
  patch: (v: Partial<Project>) => void
  notify: (s: string) => void
}

export function StickerGrid({
  choose,
  compact = false,
  initial = '',
}: {
  choose: (art: string) => void
  compact?: boolean
  initial?: string
}) {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('全部')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const categories = [
    ['全部', 'All'],
    ['旅行', 'Travel'],
    ['自然', 'Nature'],
    ['地标', 'Places'],
    ['交通', 'Transport'],
  ]
  const english = getLanguage() === 'en'
  // File validation errors come back in the language used at upload time.
  useEffect(() => setError(''), [english])
  const matches = stickerSearch(q)
  const items = stickerChoices.filter(
    (a) =>
      (filter === '全部' ||
        (filter === '地标' ? !['交通', '旅行', '自然'].includes(a.region) : a.region === filter)) &&
      matches(a.search)
  )
  async function upload(file: File) {
    setBusy(true)
    setError('')
    try {
      choose(await photo(file, 768))
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? e.message
          : tr('无法读取图片，请重新选择。', 'Could not read this image. Try another file.')
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="search-bar">
        <Search />
        <input
          aria-label={tr('搜索贴纸', 'Search stickers')}
          placeholder={tr('搜索名称、地点或国家', 'Find a sticker or place')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {q && (
          <button aria-label={tr('清空搜索', 'Clear search')} onClick={() => setQ('')}>
            <X />
          </button>
        )}
      </div>
      <div className="filters">
        {categories.map(([c, en]) => (
          <button key={c} aria-pressed={c === filter} onClick={() => setFilter(c)}>
            {tr(c, en)}
          </button>
        ))}
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <div className={'sticker-grid' + (compact ? ' compact-grid' : '')}>
        <label className="upload-art" title={tr('上传自定义贴纸', 'Upload a custom sticker')}>
          <ImagePlus />
          {busy ? tr('读取中', 'Loading') : tr('上传', 'Upload')}
          <input
            className="sr"
            aria-label={tr('上传自定义贴纸', 'Upload a custom sticker')}
            type="file"
            accept="image/png,image/webp,image/jpeg"
            disabled={busy}
            onChange={(e) => {
              if (e.target.files?.[0]) void upload(e.target.files[0])
              e.target.value = ''
            }}
          />
        </label>
        {items.map((item) => {
          const name = stickerName(item.art)
          const { place, region } = item.english
          const title = english
            ? [...new Set([name, place, region])].filter(Boolean).join(' · ')
            : [item.place, item.name].filter(Boolean).join(' · ')
          return (
            <button
              key={item.art}
              aria-label={name}
              type="button"
              title={title}
              onClick={() => choose(item.art)}
              aria-pressed={initial === item.art}
            >
              <img src={artFor(item.art)} alt={name} loading="lazy" />
            </button>
          )
        })}
        {!items.length && (
          <div className="no-stickers">
            {tr(
              '没找到匹配的贴纸，可以上传自己的图片。',
              'No matching stickers. Try another search or upload your own image.'
            )}
            <FeedbackButton className="request-sticker" query={q} />
          </div>
        )}
      </div>
    </>
  )
}

export function StickerPanel({
  p,
  patch,
  selected,
  select,
  add,
  clip,
}: {
  selected: string
  select: (v: string) => void
  add: (art: string, scene?: string) => void
  clip?: Clip
} & PanelProps) {
  const item = p.decorations.find((d) => d.id === selected)
  const [scope, setScope] = useState(false)
  function replace(values: Partial<Decorations>) {
    patch({ decorations: p.decorations.map((d) => (d === item ? { ...d, ...values } : d)) })
  }
  const canScope = clip !== undefined
  const one = !!item?.scene
  const seconds = (x: number) => Math.round(x * (clip?.length || 0) * 100) / 100
  return (
    <div className="side-scroll sticker-panel">
      <div className="setting-title">
        <h2>{tr('贴纸册', 'Stickers')}</h2>
        <span className="fine muted">{tr('点击添加，拖动摆放', 'Click to add, drag to move')}</span>
      </div>
      <div className="choices scope">
        <button
          aria-pressed={item ? !one : !scope || !canScope}
          onClick={() => (item ? replace({ scene: undefined }) : setScope(false))}
        >
          {tr('整部视频', 'Entire video')}
        </button>
        <button
          aria-pressed={item ? one : scope && canScope}
          disabled={!canScope}
          onClick={() => (item ? replace({ scene: clip?.id }) : setScope(true))}
        >
          {tr('仅当前片段', 'This clip only')}
        </button>
      </div>
      {item && (
        <div className="sticker-adjust">
          <div className="line">
            <button className="subtle" onClick={() => select('')}>
              <ChevronLeft />
              {tr('完成调整', 'Done')}
            </button>
            <button
              className="icon danger"
              title={tr('删除贴纸', 'Delete sticker')}
              aria-label={tr('删除贴纸', 'Delete sticker')}
              onClick={() => {
                patch({ decorations: p.decorations.filter((d) => d !== item) })
                select('')
              }}
            >
              <Trash2 />
            </button>
          </div>
          <Slider
            label={tr('大小', 'Size')}
            value={Math.round(item.size * 100)}
            min={5}
            max={55}
            unit="%"
            change={(s) => replace({ size: s / 100 })}
          />
          <Slider
            label={tr('旋转', 'Rotation')}
            value={item.angle}
            min={-180}
            max={180}
            unit="°"
            change={(angle) => replace({ angle })}
          />
          {one && item.scene === clip?.id && clip && (
            <>
              <Slider
                label={tr('出现', 'Show at')}
                value={seconds(item.enter ?? 0)}
                min={0}
                max={seconds((item.exit ?? 1) - 0.05)}
                step={0.01}
                unit="s"
                change={(v) => replace({ enter: Math.min((item.exit ?? 1) - 0.05, v / clip.length) })}
              />
              <Slider
                label={tr('消失', 'Hide at')}
                value={seconds(item.exit ?? 1)}
                min={seconds((item.enter ?? 0) + 0.05)}
                max={seconds(1)}
                step={0.01}
                unit="s"
                change={(v) =>
                  replace({ exit: Math.min(1, Math.max((item.enter ?? 0) + 0.05, v / clip.length)) })
                }
              />
            </>
          )}
        </div>
      )}
      {p.decorations.length > 0 && (
        <div className="art-layers" aria-label={tr('已添加的贴纸', 'Added stickers')}>
          {p.decorations.map((d) => (
            <button
              key={d.id}
              aria-label={tr('选择贴纸', 'Select ' + stickerName(d.art))}
              title={tr('调整贴纸', 'Edit sticker')}
              aria-pressed={d.id === selected}
              onClick={() => select(d.id)}
            >
              <img src={artFor(d.art)} alt="" />
            </button>
          ))}
        </div>
      )}
      <StickerGrid choose={(art) => add(art, (item ? one : scope) ? clip?.id : undefined)} />
    </div>
  )
}

function Slider({
  label,
  min,
  max,
  value,
  change,
  unit,
  step = 1,
}: {
  label: string
  min: number
  max: number
  value: number
  change: (n: number) => void
  unit: string
  step?: number
}) {
  return (
    <label className="slider">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(+e.target.value)}
      />
      <span>
        {value}
        {unit}
      </span>
    </label>
  )
}

export function StylePanel({
  p,
  patch,
  replay,
  timing,
}: PanelProps & { replay?: () => void; timing: () => void }) {
  const paletteNames: Record<Theme, string> = {
    lagoon: 'Sea Salt',
    original: 'Original',
    matcha: 'Matcha',
    bloom: 'Sakura',
    lilac: 'Blueberry',
  }
  const toggles = [
    ['showWishes', tr('地图上的地点插画', 'Landmark illustrations')],
    ['showLabels', tr('地点名称', 'Place names')],
    ['showDates', tr('日期', 'Dates')],
    ['showPhotos', tr('随行程播放照片', 'Play photos during trips')],
  ] as const
  return (
    <div className="side-scroll">
      <h2>{tr('画面比例', 'Aspect ratio')}</h2>
      <RatioPicker value={p.ratio} onChange={(ratio) => patch({ ratio })} />
      <button className="advanced-timing" aria-haspopup="dialog" onClick={timing}>
        <Timer />
        {tr('高级设置', 'Advanced settings')}
        <small>{tr('默认 ' + p.defaultSeconds + ' 秒', 'Default ' + p.defaultSeconds + 's')}</small>
        <ChevronRight />
      </button>
      <h2>{tr('行程显示', 'Trip overlays')}</h2>
      <div className="toggles">
        <Toggle
          label={tr('里程', 'Distance')}
          checked={p.showDistance}
          onChange={(showDistance) => patch({ showDistance })}
        />
        {p.showDistance && (
          <DistancePicker
            value={p.distancePosition}
            onChange={(distancePosition) => patch({ distancePosition })}
          />
        )}
        <Toggle
          label={tr('迷你地球', 'Mini globe')}
          checked={p.showMiniGlobe}
          onChange={(showMiniGlobe) => patch({ showMiniGlobe })}
        />
      </div>
      <p className="map-tip">
        {tr('右上角的小圆点跟着你的路线移动。', 'The dot on the globe tracks your location as you travel.')}
      </p>
      <h2>{tr('全景地图', 'Overview map')}</h2>
      <ProjectionPicker value={p.flatMap} onChange={(flatMap) => patch({ flatMap })} />
      <p className="map-tip">
        {tr(
          '用于片头、片尾和导出图片。途中跟随交通工具。',
          'Applies to the intro, recap and images. Trips follow the vehicle.'
        )}
      </p>
      <h2>{tr('往返路线', 'Repeat routes')}</h2>
      <RepeatPicker value={p.repeatStyle} onChange={(repeatStyle) => patch({ repeatStyle })} />
      <RepeatHint value={p.repeatStyle} />
      <h2>{tr('地图配色', 'Map colors')}</h2>
      <div className="palettes">
        {(Object.keys(palettes) as Theme[]).map((key) => {
          const theme = palettes[key]
          return (
            <button key={key} aria-pressed={p.theme === key} onClick={() => patch({ theme: key })}>
              <i style={{ background: theme.ocean, color: theme.coast }}>
                <svg viewBox="0 0 42 42">
                  <path
                    fill={theme.land}
                    stroke={theme.coast}
                    d="M8 1L13 5 9 8 13 11 10 13 17 18 15 21 20 22 25 29 19 33 17 43 5 43 -2 26 -2 3Z M41 3L27 1 25 10 28 15 26 20 31 28 39 25 47 14Z"
                  />
                </svg>
                {p.theme === key && <Check />}
              </i>
              {tr(theme.name, paletteNames[key])}
            </button>
          )
        })}
      </div>
      <div className="setting-title">
        <h2>{tr('动画与内容', 'Animation')}</h2>
        {replay && (
          <button className="play-start" onClick={replay}>
            <Play />
            {tr('从头播放', 'Play from start')}
          </button>
        )}
      </div>
      <div className="toggles">
        <Toggle
          label={tr('保留已走路线', 'Keep past routes')}
          checked={p.keepRoutes}
          onChange={(keepRoutes) => patch({ keepRoutes })}
        />
        <Toggle
          label={tr('片头全景', 'Opening panorama')}
          checked={p.intro}
          onChange={(intro) => patch({ intro })}
        />
        {p.intro && (
          <div className="intro-option">
            <Toggle
              label={tr('弹出到访地贴纸', 'Pop up visited places')}
              checked={p.introStickers}
              onChange={(introStickers) => patch({ introStickers })}
            />
          </div>
        )}
        <Toggle
          label={tr('片尾回顾', 'Closing recap')}
          checked={p.outro}
          onChange={(outro) => patch({ outro })}
        />
        {p.outro && (
          <div className="intro-option">
            <QRPicker value={p.showQR} onChange={(showQR) => patch({ showQR })} />
          </div>
        )}
        {toggles.map(([k, title]) => (
          <Toggle key={k} label={title} checked={p[k]} onChange={(v) => patch({ [k]: v })} />
        ))}
      </div>
      <Slider
        label={tr('交通工具', 'Vehicle size')}
        min={0}
        max={160}
        step={5}
        value={Math.round(p.vehicleSize * 100)}
        change={(s) => patch({ vehicleSize: s / 100 })}
        unit="%"
      />
    </div>
  )
}

export function AudioPanel({ p, patch, notify }: PanelProps) {
  const [busy, setBusy] = useState(false)
  const [length, setLength] = useState(0)
  const audio = p.audio
  useEffect(() => {
    if (audio?.data)
      decode(audio.data)
        .then((b) => setLength(b.duration))
        .catch(() => setLength(0))
  }, [audio?.data])
  const upload = async (file: File) => {
    setBusy(true)
    try {
      if (file.size > 32 * 1024 * 1024)
        throw Error(tr('请选择 32 MB 以内的音频。', 'Choose an audio file up to 32 MB.'))
      if (!file.type.startsWith('audio/'))
        throw Error(tr('请使用 MP3、M4A、WAV 等音频文件。', 'Choose an audio file such as MP3, M4A or WAV.'))
      const data = await dataURL(file)
      await decode(data).catch(() => {
        throw Error(
          tr('浏览器无法解码，请换一首音乐。', 'Your browser can’t play this audio. Try another file.')
        )
      })
      patch({ audio: { data, name: file.name, volume: 0.65, start: 0 } })
    } catch (e) {
      notify(
        e instanceof Error && e.message
          ? e.message
          : tr('无法读取文件，请重新选择。', 'Could not read this file. Try another one.')
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="side-scroll sound">
      <h2>{tr('背景音乐', 'Background music')}</h2>
      {audio ? (
        <>
          <div className="track-info">
            <Music2 />
            <span>{audio.name}</span>
            <button
              className="icon danger"
              onClick={() => patch({ audio: undefined })}
              aria-label={tr('移除音乐', 'Remove audio')}
            >
              <Trash2 />
            </button>
          </div>
          <Slider
            label={tr('音量', 'Volume')}
            value={Math.round(audio.volume * 100)}
            unit="%"
            min={0}
            max={100}
            change={(n) => patch({ audio: { ...audio, volume: n / 100 } })}
          />
          <Slider
            label={tr('音乐起点', 'Start at')}
            value={audio.start}
            min={0}
            max={Math.max(0.1, Math.floor(length * 10 - 1) / 10)}
            step={0.1}
            unit="s"
            change={(start) => patch({ audio: { ...audio, start } })}
          />
          <p className="muted fine">
            {tr(
              '音乐会循环播放，结尾自动淡出。可以播放视频试听。',
              'Audio loops and fades out at the end. Play your video to listen.'
            )}
          </p>
        </>
      ) : (
        <div className="empty">
          <img src={vehicle('bus')} alt="" />
          <h3>{tr('给旅程配上喜欢的声音', 'Add a soundtrack')}</h3>
          <p>
            {tr('可以用自己的音乐、沿途的录音，', 'Use music or trip recordings,')}
            <br />
            {tr('也可以保留无声画面。', 'or keep the video silent.')}
          </p>
        </div>
      )}
      <label className="add">
        <Upload />
        {busy
          ? tr('读取中…', 'Loading…')
          : audio
            ? tr('更换音频', 'Replace audio')
            : tr('添加本地音频', 'Add audio file')}
        <input
          type="file"
          aria-label={tr('添加本地音频', audio ? 'Replace audio' : 'Add audio file')}
          className="sr"
          accept="audio/*"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void upload(f)
            e.target.value = ''
          }}
        />
      </label>
      <p className="fine muted">
        {tr(
          '支持 MP3、M4A、WAV 等格式，最大 32 MB。请选择自己有权使用的音频。',
          'MP3, M4A, WAV and more, up to 32 MB. Choose audio you have permission to use.'
        )}
      </p>
      {audio && (
        <span className="sound-status">
          <Volume2 />
          {tr('已加入视频', 'Added to video')}
        </span>
      )}
    </div>
  )
}
