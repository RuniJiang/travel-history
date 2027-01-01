import {
  Check,
  ChevronRight,
  Download,
  FileVideo,
  LibraryBig,
  LoaderCircle,
  Plus,
  Sticker,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { artFor, stickerName } from '../assets'
import { displayPlace } from '../geo'
import { getLanguage, tr } from '../i18n'
import { deleteProject, getProject, listProjects, safeName, type ProjectInfo } from '../library'
import { dimensions, displayTitle, mileage, timeline, type Project } from '../model'
import { soundtrack } from '../media'
import { encodeVideo, preferredVideoFormat } from '../video/encode'
import { createFilm, type Film } from '../map/film'
import { comparisonTime, exportClock, quickCut } from '../video/quick'
import { EditionPicker, ExportPreview } from './ExportPreview'
import type { MapHit } from '../map/routes'
import { Dialog, RatioPicker } from './Common'
import { QRPicker } from './MapOptions'
import { ProjectCredit, TravelMapLink } from './Credits'

interface ExportProps {
  film: Film
  p: Project
  close: () => void
}
type Result = { url: string; name: string; size: string }
export function ExportDialog({ film: original, p, close }: ExportProps) {
  const [quick, setQuick] = useState(false)
  const [ratio, setRatio] = useState(p.ratio)
  const [showQR, setQR] = useState(p.showQR)
  const options = useMemo(
    () => (ratio === p.ratio && showQR === p.showQR ? p : { ...p, ratio, showQR }),
    [p, ratio, showQR]
  )
  const full = useMemo(() => (options === p ? original.timeline : timeline(options)), [p, options, original])
  const recap = useMemo(() => quickCut(options), [options])
  // Only construct the map, paths and frame cache for the chosen version.
  const film = useMemo(
    () =>
      quick ? createFilm(recap.project, recap.timeline) : options === p ? original : createFilm(options, full),
    [quick, recap, p, options, full, original]
  )
  const [quality, setQuality] = useState(1080)
  const [format, setFormat] = useState<string>()
  const [progress, update] = useState<number>()
  const [result, setResult] = useState<Result>()
  const [error, setError] = useState('')
  const signal = useRef<AbortController>(null)
  const [closing, setClosing] = useState(false)
  const [abort, setAbort] = useState(false)
  const { width, height } = dimensions(ratio, quality)
  const withAudio = !!p.audio?.volume
  const { duration } = film.timeline
  const busy = progress !== undefined
  const cue = closing && p.outro ? duration : comparisonTime(full, film.timeline, p.showPhotos)
  function choose(next: boolean) {
    setClosing(false)
    setError('')
    setResult(undefined)
    setQuick(next)
  }
  useEffect(() => {
    let ok = true
    setFormat(undefined)
    setError('')
    preferredVideoFormat(width, height, 30, withAudio)
      .then((v) => {
        if (ok) setFormat(v ?? '')
      })
      .catch(() => {
        if (ok) setFormat('')
      })
    return () => {
      ok = false
    }
  }, [width, height, withAudio])
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url)
    },
    [result]
  )
  useEffect(
    () => () => {
      signal.current?.abort()
    },
    []
  )
  useEffect(() => {
    if (!busy) return
    const stop = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', stop)
    return () => window.removeEventListener('beforeunload', stop)
  }, [busy])
  async function start() {
    if (!format || busy) return
    setError('')
    setAbort(false)
    update(0)
    const controller = new AbortController()
    signal.current = controller
    try {
      const audio = await soundtrack(p.audio)
      const { blob, extension } = await encodeVideo({
        width,
        height,
        duration,
        fps: 30,
        draw: film.draw,
        onProgress: update,
        signal: controller.signal,
        audio,
      })
      const suffix = quick ? tr('-简洁版', '-quick') : ''
      const name =
        safeName(displayTitle(p.title, p.customTitle)) + suffix + '-' + width + 'x' + height + '.' + extension
      setResult({ name, url: URL.createObjectURL(blob), size: (blob.size / 1048576).toFixed(1) + ' MB' })
    } catch (e) {
      if (!controller.signal.aborted) {
        const reason = e instanceof Error && e.message
        setError(
          tr('导出失败。', 'Export failed. ') +
            (reason || tr('请重试，或换用 720p。', 'Try again or switch to 720p.'))
        )
      }
    } finally {
      update(undefined)
      signal.current = null
      setAbort(false)
    }
  }
  const type = format?.toUpperCase()
  const buttonLabel = type
    ? tr(`生成 ${type} 视频`, `Generate ${type} video`)
    : tr('生成视频', 'Generate video')
  return (
    <Dialog
      title={
        result
          ? tr('视频已生成', 'Video ready')
          : busy
            ? tr('正在生成视频', 'Generating video')
            : tr('导出视频', 'Export video')
      }
      close={close}
      size={'export-dialog' + (!busy && !result ? ' export-settings' : '')}
      sticky={busy}
      footer={
        result ? (
          <>
            <button className="subtle" onClick={() => setResult(undefined)}>
              {tr('重新设置', 'Change settings')}
            </button>
            <a className="primary" download={result.name} href={result.url}>
              <Download />
              {tr('下载视频', 'Download video')}
            </a>
          </>
        ) : busy ? (
          <button
            className="subtle"
            disabled={abort}
            onClick={() => {
              signal.current?.abort()
              setAbort(true)
            }}
          >
            <X />
            {abort ? tr('正在取消', 'Canceling…') : tr('取消生成', 'Cancel export')}
          </button>
        ) : (
          <>
            <button className="subtle" onClick={close}>
              {tr('取消', 'Cancel')}
            </button>
            <button className="primary" disabled={!format} onClick={start}>
              <FileVideo />
              {buttonLabel}
            </button>
          </>
        )
      }
    >
      {result ? (
        <div className="export-ready">
          <video controls playsInline src={result.url} aria-label={tr('成片预览', 'Exported video preview')} />
          <div className="result-name">
            <Check />
            {result.name} · {exportClock(duration)} · {result.size}
          </div>
          <button className="other-edition" onClick={() => choose(!quick)}>
            {quick ? tr('切换至完整版', 'Switch to full video') : tr('切换至简洁版', 'Switch to quick recap')}
            <ChevronRight />
          </button>
        </div>
      ) : (
        <div className="video-sheet">
          <div className="video-sheet-main">
            <ExportPreview film={film} audio={p.audio} cue={cue} busy={busy} notify={setError} />
            {!busy && (
              <p className="file-info">
                {width} × {height} · 30 fps · {withAudio ? tr('含音频', 'With audio') : tr('无声', 'Silent')} ·{' '}
                {type || tr('检测格式', 'Checking format…')}
              </p>
            )}
          </div>
          {busy ? (
            <>
              <div className="line progress-info">
                <LoaderCircle className="spin" />
                {tr('正在渲染', 'Rendering')} {type}
                <strong>{Math.floor(progress * 100)}%</strong>
              </div>
              <progress value={progress} max="1" aria-label={tr('导出进度', 'Export progress')} />
              <p className="muted">
                {tr(
                  '在本机完成，请保持页面打开。生成后可以预览并下载。',
                  'Keep this tab open while your device renders the video. You can preview and download it when it’s ready.'
                )}
              </p>
            </>
          ) : (
            <div className="video-sheet-settings">
              <EditionPicker
                quick={quick}
                change={choose}
                fullDuration={full.duration}
                quickDuration={recap.timeline.duration}
              />
              <h3>{tr('画面比例', 'Aspect ratio')}</h3>
              <RatioPicker value={ratio} onChange={setRatio} />
              <h3>{tr('清晰度', 'Resolution')}</h3>
              <div className="choices">
                {[720, 1080].map((size) => (
                  <button onClick={() => setQuality(size)} aria-pressed={quality === size} key={size}>
                    {size === 1080 ? tr('全高清', 'Full HD') : tr('高清', 'HD')} {size}p
                  </button>
                ))}
              </div>
              {p.outro && (
                <QRPicker
                  value={showQR}
                  onChange={(enabled) => {
                    setClosing(true)
                    setQR(enabled)
                  }}
                />
              )}
              <p className="export-hint">
                {tr('仅用于本次导出，原项目不变。', 'These settings apply only to this export.')}
              </p>
              {format === 'webm' && (
                <p className="muted fine">
                  {tr(
                    '当前浏览器将使用 WebM 格式。如需 MP4，可试用新版 Chrome 或 Safari。',
                    'This browser exports WebM. For MP4, try the latest Chrome or Safari.'
                  )}
                </p>
              )}
              {format === '' && (
                <p className="error">
                  {withAudio
                    ? tr(
                        '此浏览器不支持当前设置，请降低清晰度、移除音频或使用新版 Chrome。',
                        'This browser cannot export with these settings. Try a lower resolution, remove the audio, or use the latest Chrome.'
                      )
                    : tr(
                        '此浏览器不支持当前设置，请降低清晰度或使用新版 Chrome。',
                        'This browser cannot export with these settings. Try a lower resolution or use the latest Chrome.'
                      )}
                </p>
              )}
              {!!error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </Dialog>
  )
}

export function LibraryDialog({
  current,
  open,
  close,
  demo,
}: {
  current: string
  open: (p: Project) => void
  close: () => void
  demo: () => void
}) {
  const [items, setItems] = useState<ProjectInfo[]>([])
  const [remove, setRemove] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    void listProjects().then(setItems)
  }, [])
  async function read(id: string) {
    if (id === current) {
      close()
      return
    }
    const item = await getProject(id).catch(() => null)
    if (item) open(item)
    else
      setError(
        tr(
          '找不到该项目，请检查本机存储或从备份恢复。',
          'Project not found. Check your browser storage or restore a backup.'
        )
      )
  }
  async function erase(id: string) {
    try {
      await deleteProject(id)
      setItems((old) => old.filter((item) => item.id !== id))
      setRemove('')
    } catch {
      setError(tr('无法删除这个项目。', 'Could not delete this project.'))
    }
  }
  return (
    <Dialog
      title={tr('我的项目', 'My projects')}
      close={close}
      footer={
        <button className="subtle" onClick={demo}>
          <LibraryBig />
          {tr('新建一份示例', 'New sample project')}
        </button>
      }
    >
      <p className="muted fine">
        {tr(
          '项目保存在当前浏览器。清理浏览数据或换设备前，请先用「备份项目」下载副本。',
          'Projects are saved in this browser. Select “Back up project” before clearing browsing data or switching devices.'
        )}
      </p>
      {items.map((item) => {
        const title = displayTitle(item.title, item.customTitle)
        const updated = new Date(item.updated)
        const distance = item.km && mileage(item.km)
        return (
          <div className="project-row" key={item.id}>
            <button className="project-item" onClick={() => read(item.id)}>
              <b>
                {title}
                {item.id === current && <span className="sample">{tr('当前', 'Current')}</span>}
              </b>
              <span className="muted fine">
                {distance ? distance + ' · ' : ''}
                {getLanguage() === 'en'
                  ? updated.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
                  : updated.toLocaleString('zh-CN')}
              </span>
            </button>
            {item.id !== current &&
              (remove === item.id ? (
                <div className="confirm-delete">
                  <button className="danger" onClick={() => erase(item.id)}>
                    {tr('确认删除', 'Delete')}
                  </button>
                  <button
                    className="icon"
                    onClick={() => setRemove('')}
                    aria-label={tr('取消删除', 'Cancel deletion')}
                  >
                    <X />
                  </button>
                </div>
              ) : (
                <button
                  className="icon"
                  aria-label={tr('删除项目 ', 'Delete project ') + title}
                  onClick={() => setRemove(item.id)}
                >
                  <Trash2 />
                </button>
              ))}
          </div>
        )
      })}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </Dialog>
  )
}

export function MapPopup({
  hit,
  add,
  edit,
  sticker,
  close,
}: {
  hit: MapHit
  add: () => void
  edit?: () => void
  sticker: (art: string) => void
  close: () => void
}) {
  const place = displayPlace(hit.place)
  const detail = place.detail === place.name ? undefined : place.detail
  return (
    <Dialog title={place.name} size="compact" close={close}>
      <div className="place-detail">
        {hit.art && <img src={artFor(hit.art)} alt={stickerName(hit.art)} />}
        <p>{[place.country, detail].filter(Boolean).join(' · ')}</p>
        <span className="muted">
          {place.lat.toFixed(4)}, {place.lon.toFixed(4)}
        </span>
      </div>
      <div className="place-actions">
        {edit && (
          <button className="primary" onClick={edit}>
            {tr('编辑这段行程', 'Edit this trip')}
            <ChevronRight />
          </button>
        )}
        <button className="secondary" onClick={add}>
          <Plus />
          {tr('设为下一站', 'Set as next stop')}
        </button>
        {hit.art && (
          <button className="secondary" onClick={() => sticker(hit.art!)}>
            <Sticker />
            {tr('贴到视频上', 'Add sticker to video')}
          </button>
        )}
      </div>
    </Dialog>
  )
}

export function About({ close }: { close: () => void }) {
  return (
    <Dialog title={tr('使用帮助与署名', 'Help and credits')} close={close} size="about">
      <article>
        <h3>{tr('从一段旅程开始', 'Add your first trip')}</h3>
        <p>
          {tr(
            '点「添加行程」选择起止日期、地点与交通方式。输入城市、机场代码或“纬度, 经度”可以离线匹配。具体地址需要点击「联网查地址」，只有这次搜索内容会发给 ',
            'Select “Add a trip” and enter your dates, stops, and mode of travel. Cities, airport codes, and “latitude, longitude” pairs work offline. For a street address, select “Search online”. Only that query is sent to '
          )}
          <a href="https://photon.komoot.io/" target="_blank" rel="noreferrer">
            Photon
          </a>
          {tr('。', '.')}
        </p>
        <p>
          {tr(
            '点行程名称修改内容，点交通工具跳到对应片段。拖动行程左侧的把手可以排序。点「···」可加返程、插入、复制或删除。选「暂不入片」可以留着记录，随时再加回来。',
            'Select a trip name to edit it. Select its transport icon to jump to the clip. Drag the handle on the left to reorder trips. Use “···” to add a return trip or to insert, duplicate, or delete a trip. “Exclude from video” keeps the trip in your list for later.'
          )}
        </p>
        <p>
          {tr(
            '用「打卡」记录景点，用「家」标记居住地。填写城市或区域即可，两种记录都不增加里程。搬家后可以再添加一个家，点「···」里的「从家出发」接着安排行程。',
            'Use “Check-in” for a visit or “Home” for where you live. A city or neighborhood is enough. Neither adds distance. When you move, add another home. Open its “···” menu and choose “Start from home” for your next trip.'
          )}
        </p>
        <p>
          {tr(
            '记录飞机中途折返时，选「路线」和「飞机」，再勾选「途中折返」，填写出发地和折返点。',
            'For a flight that returned to its origin, choose “Route” and “Flight”, select “Turn back mid-flight”, and enter the departure and turnaround points.'
          )}
        </p>
        <p>
          {tr(
            '批量录入时一行写一段，例如「9 月 3 日至 7 日 上海到杭州 高铁」或「9 月 8 日 西湖 打卡」。',
            'In “Paste trips”, enter one trip per line. Try “Sep 3–7 from San Francisco to Tokyo by plane” or “Sep 10 Check-in at Nara”.'
          )}
        </p>
        <h3>{tr('把旅程做成视频', 'Make a video')}</h3>
        <p>
          {tr(
            '在「画面 → 全景地图」选地球或平面地图。片头的到访地贴纸按首次出现的顺序弹出。地球会分组展示，平面图把世界展开在一页。途中镜头会跟随交通工具。点「从头播放」预览。',
            'Under “Style → Overview map”, choose Globe or Flat map. The intro shows each stop once in order of first appearance. The globe groups nearby stops. Flat map shows the whole world at once. During trips, the camera follows your vehicle. Choose “Play from start” to preview.'
          )}
        </p>
        <p>
          {tr(
            '开启「保留已走路线」后，前面的路线会留在地图上。「往返路线」可以标次数、画多条弧线或只留一条线。往返一次记为 ×2。超过四条弧线后会标出总次数。GPX 和中途折返保留原轨迹。',
            'Turn on “Keep past routes” to leave earlier paths on the map. “Repeat routes” can show a count, separate arcs or a single line. A round trip counts as ×2. After four arcs a tag shows the total. GPX and turnbacks keep their own tracks.'
          )}
        </p>
        <p>
          {tr(
            '在「画面 → 行程显示」设置累计里程。选「顶部合并」时，左侧显示本段距离，右侧显示已走过的总里程。也可移到底部或关闭。右上角的迷你地球标出当前位置，可单独开关。',
            'Under “Style → Trip overlays”, choose “In ticket” to show trip distance on the left and the running total on the right. Move the total to the bottom or turn it off. Toggle “Mini globe” separately to show your location in the upper right.'
          )}
        </p>
        <p>
          {tr(
            '点「导出图片」直接预览和下载全程地图。这里可以单独调整比例、地图、往返路线和二维码。想在片尾邀请朋友制作地图，可以在「导出视频」里开启「片尾二维码」。扫码链接不包含你的项目。',
            'Choose “Export image” to preview and download your map as a PNG. Change the aspect ratio, map, routes and QR code independently. To invite friends to make their own map, enable “Closing QR code” in “Export video”. The link contains no project data.'
          )}
        </p>
        <p>
          {tr(
            '每段可以添加 3 张照片。照片随路线依次叠放，不额外加时。点缩略图之间的双箭头调整顺序。点行程左边的图标预览叠放效果，再点播放可从这段开头看动画。',
            'Add up to three photos per trip. Photos stack in order as the route unfolds, within the clip duration. Use the arrows to swap them. Click the trip icon to preview the stack, then press Play to watch from the start of that trip.'
          )}
        </p>
        <p>
          {tr(
            '新增行程默认每段 2 秒。在「行程 → 时长」可一键统一时长。点行程名称可单独调整某一段，下次批量修改时勾选「保留单独设置的时长」即可跳过这些片段。',
            'New trips default to 2 seconds. Use “Trips → Timing” to set all durations. Click a trip name to adjust that clip. Choose “Keep custom durations” to preserve those changes next time.'
          )}
        </p>
        <p>
          {tr(
            '在「导出视频」选「简洁版」，就能隐藏照片、备注和装饰，按距离快速回顾路线。片名、地名和配乐会保留。下载后可切回「完整版」，原项目的内容和时长都不变。',
            'In “Export video”, choose “Quick recap” to hide photos, notes and decorations and set the pace by distance. Titles, place names and audio stay in the video. After downloading, switch back to “Full video”. Your original edits and timing are preserved.'
          )}
        </p>
        <p>
          {tr(
            '拖动地球可自由查看，播放时会回到自动镜头。拖动时间轴定位，空格播放或暂停，左右键跳转一秒。速度和画面比例也会应用到导出的视频。',
            'Drag the globe to explore. Press Play to follow your route again. Drag the timeline to jump to a moment, press Space to play or pause, or use the left and right arrow keys to move one second at a time. The exported video keeps your speed and aspect ratio.'
          )}
        </p>
        <p>
          {tr(
            '地图上的背景插画仅用于装饰。默认以起终点的球面距离估算里程。示意路线按画出的路径估算，导入 GPX 后按轨迹计算。重叠日期只算一次，年份按出发日筛选。',
            'Background illustrations are decorative. Distance estimates use the shortest path between stops on the globe. If you draw a route or import a GPX track, the estimate follows that path. Overlapping dates count once. The year filter uses departure dates.'
          )}
        </p>
        <p>
          {tr(
            '「贴纸」里可以上传自己的图片。点选以后拖到预览中的任意位置，按 Delete 删除。可选一段或整部视频显示，选「仅当前片段」还能调出现与消失时间。',
            'Upload your own images in “Stickers”. Drag a sticker into position in the preview, or select it and press Delete to remove it. Choose “Entire video” or “This clip only”. For a single clip, you can set when the sticker appears and disappears.'
          )}
        </p>
        <h3>{tr('本机保存与分享', 'Saving and sharing')}</h3>
        <p>
          {tr(
            '点页面顶部的「English」切换语言。两个版本共用本机项目，视频里的默认标题、地名、日期和交通方式会随之切换。你写的内容保留原文。选「我的项目」里的「复制英文版链接」即可分享编辑器，不包含你的行程。',
            'Use the language button at the top to switch between English and Chinese. Your projects stay open. Built-in titles, place names, dates and travel modes change in the video. Anything you wrote stays as you entered it. In “My projects”, choose “Copy English link” to share the editor without sharing your trips.'
          )}
        </p>
        <p>
          {tr(
            '行程、照片和音乐只存于此浏览器，建议定期备份。分享离线网页或备份文件会包含全部项目内容，分享视频只会显示成片中的内容。',
            'Your trips, photos, and music are stored in this browser. Back up your projects regularly. Offline copies and backups include everything in the project. To share only the finished video, use “Export video”.'
          )}
        </p>
        <h3>{tr('创作与数据来源', 'Credits and data sources')}</h3>
        <ProjectCredit />
        <p>
          {tr('基于 ', 'Adapted from ')}
          <TravelMapLink />
          {tr(
            ' 改编，沿用手绘地球、地点贴纸和飞碟。',
            ', including the hand-drawn globe, place stickers, and UFO.'
          )}
        </p>
        <p>
          {tr(
            '地图和地点数据来自 Natural Earth、OurAirports、美国人口普查局、',
            'Map and location data come from Natural Earth, OurAirports, the U.S. Census Bureau, '
          )}
          <a href="https://www.geonames.org/1799688/" target="_blank" rel="noreferrer">
            {tr('GeoNames（CC BY 4.0）', 'GeoNames (CC BY 4.0)')}
          </a>
          {tr(' 与 ', ', and ')}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap contributors
          </a>
          {tr('。视频编码使用 Mediabunny。', '. Mediabunny handles video encoding.')}
        </p>
        <details>
          <summary>{tr('查看第三方许可', 'Third-party licenses')}</summary>
          <pre>{JSON.parse(document.querySelector('#notices')?.textContent || '""')}</pre>
        </details>
      </article>
    </Dialog>
  )
}
