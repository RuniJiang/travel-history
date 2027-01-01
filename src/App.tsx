import { getLanguage, switchLanguage, tr } from './i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Languages,
  Link2,
  ChevronDown,
  Download,
  FilePlus2,
  Files,
  FolderOpen,
  Info,
  ImageDown,
  MapPinned,
  Music2,
  Palette,
  Pencil,
  Redo2,
  Sticker,
  Undo2,
  CircleAlert,
  HardDriveDownload,
  FileUp,
  Share2,
  X,
} from 'lucide-react'
import suitcase from './art/case.svg'
import { prepare } from './assets'
import {
  blank,
  clipAt,
  dateString,
  demo,
  demoTitle,
  displayTitle,
  legHeading,
  yearLegs,
  insertLegs,
  isStationary,
  removeLeg,
  timeline,
  uid,
  type Clip,
  type Leg,
  type Place,
  type Project,
} from './model'
import { createFilm } from './map/film'
import type { MapHit } from './map/routes'
import { backup, readBackup, saveProject, shareCopy } from './library'
import { usePlayer } from './components/usePlayer'
import { Dialog, Menu, NameDialog } from './components/Common'
import { Credits } from './components/Credits'
import { feedbackEnabled } from './feedback'
import { FeedbackButton, FeedbackContext, FeedbackDialog, type FeedbackSeed } from './components/Feedback'
import { Itinerary, type LegAction } from './components/Itinerary'
import { TimingDialog } from './components/Timing'
import { AudioPanel, StickerPanel, StylePanel } from './components/Design'
import { Preview } from './components/Preview'
import { ImageDialog } from './components/ImageExport'
import { LegDialog, BulkDialog } from './components/LegEditor'
import { About, ExportDialog, LibraryDialog, MapPopup } from './components/Output'

type Form = {
  kind: 'leg'
  mode: 'new' | 'edit' | 'return' | 'next' | 'clone'
  initial: Partial<Leg>
  index?: number
  replaceSample: boolean
}
type Modal =
  | Form
  | { kind: 'place'; hit: MapHit }
  | { kind: 'remove'; leg: Leg }
  | {
      kind:
        | 'about'
        | 'export'
        | 'image'
        | 'library'
        | 'new'
        | 'rename'
        | 'bulk'
        | 'timing'
        | 'clear'
        | 'portable'
        | 'share'
    }
const tabs = [
  { label: '行程', en: 'Trips', Icon: MapPinned },
  { label: '贴纸', en: 'Stickers', Icon: Sticker },
  { label: '画面', en: 'Style', Icon: Palette },
  { label: '音乐', en: 'Music', Icon: Music2 },
] as const
const englishLink =
  (import.meta.env?.VITE_EDITOR_URL || 'https://runi-jiang.com/travel').replace(/\/+$/, '') + '/en'
const samePoint = (p: Place, q: Place) => Math.abs(p.lat - q.lat) < 0.0001 && Math.abs(p.lon - q.lon) < 0.0001

export default function App({ initial }: { initial: Project }) {
  const [p, setProject] = useState(initial)
  const [language, setLanguage] = useState(getLanguage)
  const projectTitle = displayTitle(p.title, p.customTitle)
  function toggleLanguage() {
    const next = language === 'zh' ? 'en' : 'zh'
    switchLanguage(next)
    setLanguage(next)
    setToast('')
  }
  async function copyEnglishLink() {
    try {
      await navigator.clipboard.writeText(englishLink)
      notify(
        tr('英文版链接已复制，不包含你的项目。', 'English editor link copied. Your projects stay private.')
      )
    } catch {
      open({ kind: 'share' })
    }
  }
  const [saving, setSaving] = useState('saving')
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const [tab, setTab] = useState(0)
  const [selected, setSelected] = useState('')
  const [dialog, show] = useState<Modal | null>(null)
  const [feedback, setFeedback] = useState<FeedbackSeed | null>(() =>
    feedbackEnabled && typeof location !== 'undefined' && location.hash === '#feedback' ? {} : null
  )
  function openFeedback(seed: FeedbackSeed) {
    player.pause()
    setFeedback(seed)
  }
  function closeFeedback() {
    setFeedback(null)
    if (location.hash === '#feedback' && location.protocol !== 'file:') {
      try {
        window.history.replaceState(window.history.state, '', location.pathname + location.search)
      } catch {
        /* Restricted preview host. */
      }
    }
  }
  const [expanded, expand] = useState(false)
  const [toast, setToast] = useState('')
  const timeout = useRef(0)
  const readInput = useRef<HTMLInputElement>(null)
  const sidebar = useRef<HTMLElement>(null)
  const history = useRef<{ undo: Project[]; redo: Project[]; last: string; stamp: number }>({
    undo: [],
    redo: [],
    last: '',
    stamp: 0,
  })
  const film = useMemo(() => createFilm(p), [p, language])
  const t = film.timeline
  function notify(text: string) {
    clearTimeout(timeout.current)
    setToast(text)
    timeout.current = window.setTimeout(() => setToast(''), 4200)
  }
  const player = usePlayer(t.duration, p.audio, notify)
  const active = clipAt(t, player.time)

  useEffect(() => {
    let active = true
    void prepare(p)
      .then((missing) => {
        if (!active) return
        setReady(true)
        if (missing)
          notify(
            tr(
              missing + ' 张图片未能读取，建议移除后重新导入。其余内容可以继续编辑。',
              'Couldn’t load ' +
                missing +
                (missing === 1 ? ' image.' : ' images.') +
                ' Try removing and adding the missing images again.'
            )
          )
      })
      .catch(() => {
        if (active)
          notify(
            tr(
              '内置素材加载失败，请重新打开网页或检查文件是否完整。',
              'Couldn’t load the artwork. Reopen the page or check that the file is complete.'
            )
          )
      })
    return () => {
      active = false
    }
  }, [p])
  useEffect(() => {
    let live = true
    setSaving('saving')
    saveProject(p)
      .then(() => {
        if (live) setSaving('saved')
      })
      .catch(() => {
        if (live) setSaving('error')
      })
    return () => {
      live = false
    }
  }, [p])
  useEffect(() => {
    if (saving === 'saved') return
    const alertLoss = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', alertLoss)
    return () => window.removeEventListener('beforeunload', alertLoss)
  }, [saving])
  useEffect(() => {
    if (player.playing && tab === 0 && active?.leg && sidebar.current) {
      const current = sidebar.current.querySelector<HTMLElement>('[aria-current=step]')
      if (current) {
        const box = current.parentElement!,
          top = current.getBoundingClientRect().top - box.getBoundingClientRect().top
        if (top < 0 || top + current.offsetHeight > box.clientHeight)
          box.scrollTo({
            top: box.scrollTop + top - (box.clientHeight - current.offsetHeight) / 2,
            behavior: 'smooth',
          })
      }
    }
  }, [player.playing, active, tab])

  function open(d: Modal) {
    player.pause()
    show(d)
  }
  function close() {
    show(null)
  }
  function commit(next: Project, group = '') {
    player.pause()
    const h = history.current,
      stamp = performance.now()
    if (!group || h.last !== group || stamp - h.stamp > 550) h.undo = [...h.undo.slice(-39), p]
    h.redo = []
    h.last = group
    h.stamp = stamp
    setProject(next)
  }
  const patch = (update: Partial<Project>) => {
    const key = Object.keys(update)[0]
    const grouped = ['audio', 'vehicleSize', 'decorations'].includes(key)
    if (key === 'decorations' && update.decorations && active) {
      const item = update.decorations.find((d) => d.id === selected)
      if (item?.scene === active.id) {
        const start = active.start + active.length * (item.enter ?? 0),
          end = active.start + active.length * (item.exit ?? 1)
        if (player.time < start || player.time >= end) player.seek((start + end) / 2)
      }
    }
    const next = { ...p, ...update }
    const rel = active ? (player.time - active.start) / active.length : 0
    const updated = timeline(next)
    const scene = updated.clips.find((c) => c.id === active?.id)
    commit(next, grouped ? key + selected : '')
    if (key === 'showQR' && next.outro) player.seek(updated.duration, updated.duration)
    else if (key === 'flatMap' && (next.intro || next.outro))
      player.seek(next.intro ? 0 : updated.duration, updated.duration)
    else if ((key === 'showMiniGlobe' || key === 'distancePosition') && !scene?.leg) {
      // Show the controls in context when changing them from a cover or summary.
      const trip =
        updated.clips.find((c) => c.leg && !isStationary(c.leg.mode)) ?? updated.clips.find((c) => c.leg)
      if (trip) player.seek(trip.start + trip.length * 0.56, updated.duration, 0)
    } else if (key === 'repeatStyle' && film.repeatPreview !== undefined) {
      const repeat = updated.clips.find((c) => c.leg && c.index === film.repeatPreview)
      if (repeat?.leg) player.seek(repeat.start + (0.85 * repeat.leg.seconds) / p.speed, updated.duration)
    } else if (
      'defaultSeconds' in update ||
      ['intro', 'introStickers', 'outro', 'showPhotos', 'speed'].includes(key)
    )
      player.seek(scene ? scene.start + rel * scene.length : 0, updated.duration)
  }
  function travel(backward: boolean) {
    const h = history.current
    const source = backward ? h.undo : h.redo,
      dest = backward ? h.redo : h.undo
    const target = source.pop()
    if (!target) return
    dest.push(p)
    h.last = ''
    const updated = timeline(target)
    const same = updated.clips.find((c) => c.id === active?.id)
    const fraction = active ? (player.time - active.start) / active.length : 0
    player.seek(same ? same.start + fraction * same.length : player.time, updated.duration)
    setSelected('')
    setReady(false)
    setProject(target)
  }
  function load(next: Project) {
    close()
    setReady(false)
    history.current = { undo: [], redo: [], last: '', stamp: 0 }
    player.rewind()
    setSelected('')
    setProject(next)
    setTab(0)
  }
  function select(id: string) {
    setSelected(id)
    if (!id) return
    const dec = p.decorations.find((d) => d.id === id)
    if (dec?.scene) {
      const dest = t.clips.find((c) => c.id === dec.scene)
      if (dest) {
        const start = dest.start + dest.length * (dec.enter ?? 0),
          end = dest.start + dest.length * (dec.exit ?? 1)
        if (player.time < start || player.time >= end) player.seek((start + end) / 2)
      } else
        notify(
          tr(
            '这张贴纸属于隐藏的片段，切换年份或打开对应片头、片尾即可预览。',
            'This sticker is on a hidden scene. Switch years or enable the intro or outro to preview it.'
          )
        )
    }
    setTab(1)
  }
  function addArt(art: string, scene?: string) {
    const id = uid()
    const i = p.decorations.length % 5
    const pos =
      film.w > film.h ? { x: 0.17 + 0.038 * i, y: 0.66 + 0.045 * i } : { x: 0.23 + 0.09 * i, y: 0.805 }
    commit({ ...p, decorations: [...p.decorations, { id, art, ...pos, size: 0.21, angle: -7 + i * 4, scene }] })
    setReady(false)
    setTab(1)
    setSelected(id)
    close()
  }
  function removeArt() {
    if (!selected) return
    patch({ decorations: p.decorations.filter((d) => d.id !== selected) })
    setSelected('')
  }
  useEffect(() => {
    function onFragment() {
      if (!feedbackEnabled || busy) return
      if (location.hash === '#feedback') {
        if (!feedback) openFeedback({})
      } else if (feedback) setFeedback(null)
    }
    window.addEventListener('hashchange', onFragment)
    return () => window.removeEventListener('hashchange', onFragment)
  })
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (feedback || dialog || busy || e.defaultPrevented) return
      const target = e.target as HTMLElement
      if (target.closest('input, textarea, select, [contenteditable]')) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        travel(!e.shiftKey)
      } else if (e.code === 'Space' && !target.closest('button')) {
        e.preventDefault()
        setSelected('')
        player.toggle()
      } else if (e.key === 'Escape') {
        if (expanded) expand(false)
        else setSelected('')
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selected) {
          e.preventDefault()
          removeArt()
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        player.seek(player.time + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 5 : 1))
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })

  function add(place?: Place) {
    const last = p.sample ? undefined : t.legs.at(-1)
    const date = last?.end ?? dateString()
    open({
      kind: 'leg',
      mode: 'new',
      replaceSample: p.sample,
      initial: { from: last?.to, to: place, start: date, end: date },
    })
  }
  function focusTrip(clip: Clip, duration: number, fromBeginning = false) {
    const photos = p.showPhotos ? (clip.leg?.photos.length ?? 0) : 0
    if (photos)
      player.seek(
        clip.start + clip.length * (photos > 1 ? 0.82 : 0.55),
        duration,
        fromBeginning ? 0 : clip.start
      )
    else player.seek(fromBeginning ? 0 : clip.start + clip.length * 0.44, duration)
  }
  function act(type: LegAction, leg: Leg, target?: Leg) {
    player.pause()
    const i = p.legs.indexOf(leg)
    if (type === 'visibility') {
      const next = {
        ...p,
        sample: false,
        legs: p.legs.map((l) => (l === leg ? { ...l, hidden: !leg.hidden } : l)),
      }
      const updated = timeline(next)
      const focus = updated.clips.find((c) => c.id === (leg.hidden ? leg.id : active?.id))
      commit(next)
      if (focus) focusTrip(focus, updated.duration)
      else player.seek(player.time, updated.duration)
      notify(
        leg.hidden
          ? tr('这段已加入视频。', 'Trip added to the video.')
          : tr('已保留记录，这段暂不入片。', 'Trip saved and excluded from the video.')
      )
    } else if (type === 'focus') {
      const dest = t.clips.find((c) => c.id === leg.id)
      if (dest) focusTrip(dest, t.duration)
      else
        notify(
          tr(
            '这段暂不入片。点右侧的「…」可以重新加入视频。',
            'This trip is excluded. Select “…” to add it back.'
          )
        )
    } else if (type === 'edit')
      open({ kind: 'leg', mode: 'edit', initial: leg, index: i, replaceSample: false })
    else if (type === 'remove') open({ kind: 'remove', leg })
    else if (type === 'clone' || type === 'return' || type === 'after') {
      const initial: Partial<Leg> =
        type === 'clone'
          ? { ...leg, id: undefined }
          : {
              start: leg.end,
              end: leg.end,
              from: leg.to,
              to: type === 'return' ? leg.from : undefined,
              mode: isStationary(leg.mode) ? undefined : leg.mode,
              variant: leg.variant,
            }
      open({ kind: 'leg', mode: type === 'after' ? 'next' : type, initial, index: i + 1, replaceSample: false })
    } else {
      const ordered = yearLegs(p)
      const other = target ?? ordered[ordered.indexOf(leg) + (type === 'up' ? -1 : 1)]
      if (!other) return
      const legs = [...p.legs]
      legs.splice(i, 1)
      legs.splice(p.legs.indexOf(other), 0, leg)
      commit({ ...p, legs, sample: false })
      player.rewind()
    }
  }

  function saveLegs(legs: Leg[], replaceSample: boolean, again = false) {
    const form = dialog?.kind === 'leg' ? dialog : undefined
    const editing = form?.mode === 'edit'
    const last = legs.at(-1)!
    const base: Project = replaceSample
      ? {
          ...p,
          id: uid(),
          sample: false,
          legs: [],
          year: '',
          title: !p.customTitle && p.title === demoTitle ? last.start.slice(0, 4) + ' 旅行手账' : p.title,
          decorations: p.decorations.filter((d) => !d.scene || d.scene === 'intro' || d.scene === 'outro'),
        }
      : { ...p, sample: false }
    let next: Project
    if (editing) {
      const updated = base.legs.map((old) => (old.id === last.id ? last : old))
      next = { ...base, legs: updated, year: last.start.startsWith(base.year) ? base.year : '' }
    } else next = insertLegs(base, legs, form?.index)
    if (replaceSample) load(next)
    else {
      setReady(false)
      commit(next)
      close()
    }
    const result = timeline(next)
    const dest = result.clips.find((c) => c.id === last.id)
    if (dest) focusTrip(dest, result.duration, replaceSample || !p.legs.length)
    else player.seek(player.time, result.duration)
    if (again) {
      const index = next.legs.indexOf(last) + 1
      show({
        kind: 'leg',
        mode: 'next',
        initial: {
          from: last.to,
          start: last.end,
          end: last.end,
          mode: isStationary(last.mode) ? undefined : last.mode,
          variant: last.variant,
        },
        index,
        replaceSample: false,
      })
    } else
      notify(
        editing
          ? tr('已更新行程', 'Trip updated.')
          : replaceSample
            ? tr(
                '已创建你的项目，示例保留在「我的项目」中。',
                'Project created. The sample is still in My projects.'
              )
            : tr('已添加行程', 'Trip added.')
      )
  }

  async function importFile(file: File) {
    try {
      load(await readBackup(file))
      notify(tr('已从备份打开新项目。', 'Backup opened as a new project.'))
    } catch (e) {
      notify((e as Error).message)
    }
  }
  async function portable() {
    setBusy(true)
    try {
      await shareCopy(p)
      notify(tr('已生成可离线编辑的网页。', 'Your offline copy is ready.'))
    } catch {
      notify(
        tr(
          '网页生成失败，请重试或先备份项目。',
          'Couldn’t create an offline copy. Try again or back up your project.'
        )
      )
    } finally {
      setBusy(false)
      close()
    }
  }
  const props = { p, patch, notify }
  const selectedLeg =
    dialog?.kind === 'place'
      ? (dialog.hit.arrival ??
        (active?.leg && samePoint(active.leg.to, dialog.hit.place)
          ? active.leg
          : t.legs.find((l) => samePoint(l.to, dialog.hit.place))))
      : undefined
  return (
    <FeedbackContext.Provider value={openFeedback}>
      <div className="app">
        <header className="header">
          <div className="brand">
            <img src={suitcase} alt="" />
            <h1>Travel History</h1>
          </div>
          <i className="divider" />
          <button
            className="project-title"
            title={tr('修改视频标题', 'Edit video title')}
            onClick={() => open({ kind: 'rename' })}
          >
            <span>{projectTitle}</span>
            <Pencil />
          </button>
          <span className={'save-state ' + saving}>
            {saving === 'error' ? (
              <>
                <CircleAlert />
                {tr('保存失败，请备份', 'Save failed. Back up now')}
              </>
            ) : saving === 'saved' ? (
              <>
                <Check />
                {tr('已保存到本机', 'Saved locally')}
              </>
            ) : (
              tr('保存中…', 'Saving…')
            )}
          </span>
          <span className="spacer" />
          <button
            className="icon undo"
            disabled={!history.current.undo.length}
            aria-label={tr('撤销', 'Undo')}
            title={tr('撤销 (⌘Z)', 'Undo (⌘Z)')}
            onClick={() => travel(true)}
          >
            <Undo2 />
          </button>
          <button
            className="icon redo"
            disabled={!history.current.redo.length}
            aria-label={tr('重做', 'Redo')}
            title={tr('重做 (⇧⌘Z)', 'Redo (⇧⌘Z)')}
            onClick={() => travel(false)}
          >
            <Redo2 />
          </button>
          <i className="divider actions-divider" />
          <FeedbackButton className="header-feedback" />
          <button
            className="language-switch"
            onClick={toggleLanguage}
            title={tr('Switch to English', '切换为中文')}
            aria-label={tr('Switch to English', '切换为中文')}
            lang={tr('en', 'zh-CN')}
          >
            <Languages aria-hidden="true" />
            <span>{tr('English', '中文')}</span>
          </button>
          <Menu
            label={tr('我的项目', 'My projects')}
            className="projects"
            button={
              <>
                <FolderOpen />
                <span>{tr('我的项目', 'My projects')}</span>
                <ChevronDown size={15} />
              </>
            }
          >
            <button onClick={() => open({ kind: 'new' })}>
              <FilePlus2 />
              {tr('新建空白项目', 'New project')}
            </button>
            <button onClick={() => open({ kind: 'library' })}>
              <Files />
              {tr('切换项目', 'Switch projects')}
            </button>
            <hr />
            <button
              onClick={() => {
                player.pause()
                backup(p)
              }}
            >
              <HardDriveDownload />
              {tr('备份项目', 'Back up project')}
            </button>
            <button
              onClick={() => {
                player.pause()
                readInput.current?.click()
              }}
            >
              <FileUp />
              {tr('导入项目备份', 'Import backup')}
            </button>
            <button onClick={() => open({ kind: 'portable' })}>
              <Share2 />
              {tr('保存为离线网页', 'Save offline copy')}
            </button>
            <hr />
            <button
              onClick={copyEnglishLink}
              title={tr('只分享编辑器，不包含你的行程', 'Share the editor without your trips')}
            >
              <Link2 />
              {tr('复制英文版链接', 'Copy English link')}
            </button>
            <FeedbackButton />
            <button onClick={() => open({ kind: 'about' })}>
              <Info />
              {tr('使用帮助与署名', 'Help & credits')}
            </button>
          </Menu>
          <input
            hidden
            ref={readInput}
            type="file"
            accept=".json"
            onChange={(e) => {
              if (e.target.files?.[0]) void importFile(e.target.files[0])
              e.target.value = ''
            }}
          />
          <div className="export-actions">
            <button
              className="secondary image-export"
              title={tr('导出图片', 'Export image')}
              aria-label={tr('导出图片', 'Export image')}
              disabled={!ready || !t.duration}
              onClick={() => open({ kind: 'image' })}
            >
              <ImageDown />
              <span>{tr('导出图片', 'Export image')}</span>
              <span className="short-image">{tr('图片', 'Image')}</span>
            </button>
            <button
              className="primary export"
              aria-label={tr('导出视频', 'Export video')}
              onClick={() => open({ kind: 'export' })}
              disabled={!ready || !t.duration}
            >
              <Download />
              <span>{tr('导出视频', 'Export video')}</span>
              <span className="short-video">{tr('视频', 'Video')}</span>
            </button>
          </div>
        </header>

        <main className="workbench">
          <Preview
            {...{ p, film, player, ready, selected, select, patch }}
            hit={(hit) => open({ kind: 'place', hit })}
            rename={() => open({ kind: 'rename' })}
            expand={expanded}
            setExpand={expand}
          />
          <aside className="side" ref={sidebar} aria-label={tr('视频编辑', 'Video editor')}>
            <nav className="tabs" aria-label={tr('编辑工具', 'Editing tools')}>
              {tabs.map(({ label, en, Icon }, i) => (
                <button
                  key={label}
                  aria-pressed={i === tab}
                  onClick={() => {
                    setSelected('')
                    setTab(i)
                  }}
                >
                  <Icon />
                  {tr(label, en)}
                </button>
              ))}
            </nav>
            {tab === 0 ? (
              <Itinerary
                {...{ p, t, action: act, clip: active, playing: player.playing, pause: player.pause }}
                add={() => add()}
                bulk={() => open({ kind: 'bulk' })}
                timing={() => open({ kind: 'timing' })}
                clear={() => open({ kind: 'clear' })}
                byYear={(year) => {
                  patch({ year })
                  player.rewind()
                }}
                sort={() => {
                  patch({ legs: [...p.legs].sort((a, b) => a.start.localeCompare(b.start)) })
                  player.rewind()
                }}
              />
            ) : tab === 1 ? (
              <StickerPanel {...props} selected={selected} select={select} add={addArt} clip={active} />
            ) : tab === 2 ? (
              <StylePanel
                {...props}
                timing={() => open({ kind: 'timing' })}
                replay={t.duration && ready ? () => void player.play(0) : undefined}
              />
            ) : (
              <AudioPanel {...props} />
            )}
          </aside>
        </main>

        <Credits onHelp={() => open({ kind: 'about' })} />
        {dialog?.kind === 'leg' && (
          <LegDialog
            key={dialog.mode + '-' + dialog.index}
            {...dialog}
            defaultSeconds={p.defaultSeconds}
            showPhotos={p.showPhotos}
            close={close}
            save={saveLegs}
          />
        )}
        {dialog?.kind === 'bulk' && (
          <BulkDialog
            defaultSeconds={p.defaultSeconds}
            year={Number(p.year || t.legs.at(-1)?.start.slice(0, 4)) || new Date().getFullYear()}
            sample={p.sample}
            close={close}
            save={saveLegs}
          />
        )}
        {dialog?.kind === 'timing' && <TimingDialog {...{ p, t, patch, close, notify }} />}
        {dialog?.kind === 'export' && <ExportDialog {...{ film, p, close }} />}
        {dialog?.kind === 'image' && <ImageDialog {...{ film, p, close }} />}
        {dialog?.kind === 'library' && (
          <LibraryDialog current={p.id} close={close} open={load} demo={() => load(demo())} />
        )}
        {dialog?.kind === 'about' && <About close={close} />}
        {dialog?.kind === 'place' && (
          <MapPopup
            hit={dialog.hit}
            close={close}
            add={() => add(dialog.hit.place)}
            sticker={addArt}
            edit={selectedLeg ? () => act('edit', selectedLeg) : undefined}
          />
        )}
        {dialog?.kind === 'new' && (
          <NameDialog
            heading={tr('新建项目', 'New project')}
            initial={displayTitle(blank().title)}
            close={close}
            submit={(title) => {
              const next = blank()
              if (title !== displayTitle(next.title)) {
                next.title = title
                next.customTitle = true
              }
              load(next)
            }}
          />
        )}
        {dialog?.kind === 'rename' && (
          <NameDialog
            heading={tr('修改视频标题', 'Edit video title')}
            initial={projectTitle}
            close={close}
            submit={(title) => {
              if (title !== projectTitle) patch({ title, customTitle: true })
              close()
            }}
          />
        )}
        {dialog?.kind === 'clear' && (
          <Dialog
            size="compact"
            title={p.sample ? tr('从空白开始？', 'Start fresh?') : tr('清空全部行程？', 'Clear all trips?')}
            close={close}
            footer={
              <>
                <button className="subtle" onClick={close}>
                  {tr('取消', 'Cancel')}
                </button>
                <button
                  className="primary"
                  onClick={() => {
                    if (p.sample) load(blank())
                    else {
                      patch({ legs: [], year: '', decorations: p.decorations.filter((d) => !d.scene) })
                      player.rewind()
                      close()
                    }
                  }}
                >
                  {p.sample ? tr('创建我的项目', 'Create project') : tr('清空全部行程', 'Clear all trips')}
                </button>
              </>
            }
          >
            <p>
              {p.sample
                ? tr(
                    '新项目没有示例路线。随时可以在「我的项目」中重新打开示例。',
                    'Your new project will be empty. You can reopen the sample anytime in My projects.'
                  )
                : tr(
                    '这会移除本项目所有年份的行程、随程照片和分段贴纸。可用撤销恢复。',
                    'This removes trips, photos and trip stickers for every year in this project. You can undo this.'
                  )}
            </p>
          </Dialog>
        )}
        {dialog?.kind === 'remove' && (
          <Dialog
            size="compact"
            title={tr('删除行程？', 'Delete trip?')}
            close={close}
            footer={
              <>
                <button className="subtle" onClick={close}>
                  {tr('取消', 'Cancel')}
                </button>
                <button
                  className="primary"
                  onClick={() => {
                    commit({ ...removeLeg(p, dialog.leg.id), sample: false })
                    player.rewind()
                    close()
                  }}
                >
                  {tr('删除', 'Delete')}
                </button>
              </>
            }
          >
            <p>
              {tr(
                '将删除「' + legHeading(dialog.leg) + '」及其照片与分段贴纸。',
                'This will delete “' + legHeading(dialog.leg) + '” along with its photos and stickers.'
              )}
            </p>
          </Dialog>
        )}
        {dialog?.kind === 'share' && (
          <Dialog title={tr('分享英文版', 'Share the English editor')} size="compact" close={close}>
            <p>
              {tr(
                '把这个链接发给朋友就可以打开英文版，不会分享你的行程。',
                'Send this link to a friend to open the English editor. Your trips stay private.'
              )}
            </p>
            <input
              readOnly
              aria-label={tr('英文版链接', 'English editor link')}
              autoFocus
              value={englishLink}
              onFocus={(e) => e.currentTarget.select()}
              onClick={(e) => e.currentTarget.select()}
            />
          </Dialog>
        )}
        {dialog?.kind === 'portable' && (
          <Dialog
            size="compact"
            title={tr('保存为离线网页', 'Save offline copy')}
            close={close}
            sticky={busy}
            footer={
              <>
                <button className="subtle" disabled={busy} onClick={close}>
                  {tr('取消', 'Cancel')}
                </button>
                <button className="primary" onClick={portable} disabled={busy}>
                  {busy ? tr('打包中…', 'Preparing…') : tr('下载 HTML', 'Download HTML')}
                </button>
              </>
            }
          >
            <p>
              {tr(
                '这份网页包含当前项目的全部年份、地址、坐标、照片和音频。打开后可以离线继续编辑。',
                'This file includes all years, addresses, coordinates, photos and audio in your project. Open it to keep editing offline.'
              )}
            </p>
            <p className="muted">
              {tr(
                '如果只想让朋友看到成片，建议导出视频。',
                'To share just the finished movie, export a video.'
              )}
            </p>
          </Dialog>
        )}
        {feedback && <FeedbackDialog seed={feedback} close={closeFeedback} />}
        {toast && !dialog && !feedback && (
          <div className="toast" role="status">
            {toast}
            <button aria-label={tr('关闭通知', 'Dismiss notification')} onClick={() => setToast('')}>
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </FeedbackContext.Provider>
  )
}
