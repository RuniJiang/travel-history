import { tr, getLanguage, markLanguage, editorPath } from './i18n'
import {
  blank,
  clamp,
  demo,
  displayTitle,
  distance,
  formats,
  isStationary,
  palettes,
  projectSeconds,
  repeatStyleFor,
  distancePositionFor,
  transports,
  uid,
  validDate,
  visibleLegs,
  type Leg,
  type Place,
  type Project,
} from './model'
import { validCoords } from './geo/point'

export type ProjectInfo = {
  id: string
  title: string
  customTitle?: boolean
  km?: number
  updated: number
  sample: boolean
}
const drafts = new Map<string, Project>()
const journey = document.getElementById('journey')
const portable = journey?.textContent
// Preserve a clean copy of the compiled app before React adds dialogs and user data.
const shell = import.meta.env.PROD ? (document.documentElement.cloneNode(true) as HTMLElement) : null
if (shell) {
  const slot = shell.querySelector('#journey')!
  slot.textContent = ''
  slot.removeAttribute('data-copy-from')
}

let cache: Promise<IDBDatabase> | undefined
function database() {
  return (cache ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('travel-history:' + editorPath(location.pathname), 1)
    req.onupgradeneeded = () => {
      const db = req.result
      db.createObjectStore('projects')
      db.createObjectStore('recent')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }))
}
async function transaction<T>(
  action: (projects: IDBObjectStore, recent: IDBObjectStore) => IDBRequest<T>,
  write = false
) {
  const db = await database()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(['projects', 'recent'], write ? 'readwrite' : 'readonly')
    const req = action(tx.objectStore('projects'), tx.objectStore('recent'))
    tx.oncomplete = () => resolve(req.result)
    tx.onabort = () => reject(tx.error)
    tx.onerror = () => reject(tx.error)
  })
}
const info = (p: Project): ProjectInfo => ({
  id: p.id,
  title: p.title,
  customTitle: p.customTitle,
  km: visibleLegs(p).reduce((sum, leg) => sum + distance(leg), 0),
  updated: Date.now(),
  sample: p.sample,
})
export async function listProjects(): Promise<ProjectInfo[]> {
  const saved: ProjectInfo[] = await transaction((_, r) => r.getAll()).catch(() => [])
  const byId = new Map(saved.map((s) => [s.id, s]))
  for (const draft of drafts.values()) byId.set(draft.id, info(draft))
  return [...byId.values()].sort((a, b) => b.updated - a.updated)
}
// Older projects have no settings for trails, projections or sharing.
function withMapDefaults(p: Project): Project {
  return {
    ...p,
    defaultSeconds: projectSeconds(p.defaultSeconds),
    keepRoutes: p.keepRoutes ?? true,
    distancePosition: distancePositionFor(p.distancePosition),
    showMiniGlobe: p.showMiniGlobe ?? true,
    introStickers: p.introStickers ?? true,
    repeatStyle: repeatStyleFor(p.repeatStyle),
    flatMap: p.flatMap === true,
    showQR: p.showQR === true,
  }
}
export async function getProject(id: string): Promise<Project | undefined> {
  const saved = drafts.get(id) ?? (await transaction<Project | undefined>((p) => p.get(id)))
  return saved && withMapDefaults(saved)
}
export async function saveProject(p: Project) {
  drafts.set(p.id, p)
  await transaction((projects, recent) => {
    projects.put(p, p.id)
    return recent.put(info(p), p.id)
  }, true)
  if (drafts.get(p.id) === p) drafts.delete(p.id)
}
export async function deleteProject(id: string) {
  drafts.delete(id)
  await transaction((p, r) => {
    r.delete(id)
    return p.delete(id)
  }, true)
}
export async function initialProject(): Promise<Project> {
  const items = await listProjects()
  if (portable?.trim()) {
    const data = JSON.parse(portable) as Project
    if (items.some((s) => s.id === data.id)) return (await getProject(data.id))!
    // An updated edition can adopt local edits once, without overwriting the earlier draft.
    const source = journey?.dataset.copyFrom
    if (source && items.some((s) => s.id === source)) {
      const saved = await getProject(source)
      if (saved) return { ...saved, id: data.id, showDistance: data.showDistance }
    }
    return withMapDefaults(data)
  }
  if (items[0]) return (await getProject(items[0].id))!
  return demo()
}

export function safeName(name: string) {
  return (
    name
      .replace(/[\\/:*?"<>|\x00-\x1F]/g, '_')
      .trim()
      .slice(0, 64) || tr('旅行手账', 'Travel Journal')
  )
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export function backup(p: Project) {
  download(
    new Blob([JSON.stringify({ version: 1, project: p })], { type: 'application/json' }),
    safeName(displayTitle(p.title, p.customTitle)) + '.travel.json'
  )
}
export async function shareCopy(p: Project) {
  let doc = shell
  if (!doc) {
    const res = await fetch('./offline.html')
    if (!res.ok) throw Error(tr('打包失败，请重试', 'Couldn’t create an offline copy. Please try again.'))
    doc = new DOMParser().parseFromString(await res.text(), 'text/html').documentElement
  }
  markLanguage(doc)
  doc.dataset.editorLanguage = getLanguage()
  doc
    .querySelectorAll('meta[property^="og:"], meta[name^="twitter:"], link[rel="canonical"], link[hreflang]')
    .forEach((tag) => tag.remove())
  const node = doc.querySelector('#journey')!
  const copy = { ...p, id: uid() }
  node.textContent = JSON.stringify(copy).replaceAll('<', '\\u003c')
  try {
    download(
      new Blob(['<!doctype html>\n', doc.outerHTML], { type: 'text/html;charset=utf-8' }),
      safeName(displayTitle(p.title, p.customTitle)) + '.html'
    )
  } finally {
    node.textContent = ''
  }
}
const bad = () => {
  throw Error(
    tr(
      '无法导入，请选择从 Travel History 备份的完整 .travel.json 文件。',
      'Choose a complete .travel.json backup from Travel History.'
    )
  )
}
function str(s: unknown, limit = 300) {
  return typeof s === 'string' && s.length <= limit ? s : bad()
}
function asset(s: unknown) {
  if (
    typeof s !== 'string' ||
    !(/^[a-z0-9-]+\.webp$/.test(s) || /^data:image\/(webp|jpeg|png);base64,[a-zA-Z0-9+/=]+$/.test(s))
  )
    return bad()
  return s
}
function point(p: Place) {
  if (!p || !validCoords(p.lat, p.lon) || !p.name) return bad()
  return {
    name: str(p.name),
    ...(p.customName === true ? { customName: true as const } : {}),
    lat: p.lat,
    lon: p.lon,
    country: str(p.country ?? ''),
    detail: str(p.detail ?? '', 1500),
    sticker: p.sticker ? asset(p.sticker) : undefined,
  }
}
function parseLeg(l: Leg): Leg {
  if (
    !l ||
    !validDate(l.start) ||
    !validDate(l.end) ||
    l.start > l.end ||
    !transports.includes(l.mode) ||
    !Array.isArray(l.photos) ||
    !Number.isFinite(l.seconds) ||
    !l.id ||
    l.id === 'intro' ||
    l.id === 'outro'
  )
    return bad()
  const to = point(l.to)
  const leg: Leg = {
    id: str(l.id),
    start: l.start,
    end: l.end,
    from: isStationary(l.mode) ? to : point(l.from),
    to,
    mode: l.mode,
    seconds: clamp(l.seconds, 1, 30),
    photos: l.photos.map(asset),
    note: str(l.note ?? ''),
    sticker: l.sticker === '' ? '' : l.sticker == null ? undefined : asset(l.sticker),
  }
  if (l.hidden === true) leg.hidden = true
  if (l.effect === 'blossom' || l.effect === 'night') leg.effect = l.effect
  if (l.review) leg.review = str(l.review)
  if (l.dateLabel) leg.dateLabel = str(l.dateLabel, 40)
  if (l.transportName) leg.transportName = str(l.transportName, 40)
  if ((l.variant === 'jet' && l.mode === 'plane') || (l.variant === 'starlight' && l.mode === 'train'))
    leg.variant = l.variant
  if (l.track && !isStationary(l.mode)) {
    const { points, km, breaks } = l.track
    if (
      !Array.isArray(points) ||
      points.length < 2 ||
      points.length > 1000 ||
      points.some((x) => !Array.isArray(x) || !validCoords(x[1], x[0])) ||
      !Number.isFinite(km) ||
      km < 0 ||
      (breaks &&
        (!Array.isArray(breaks) || breaks.some((b) => !Number.isInteger(b) || b < 1 || b >= points.length)))
    )
      return bad()
    leg.track = {
      points,
      km,
      breaks,
      illustrated: l.track.illustrated === true,
      turnAt: l.track.turnAt ? point(l.track.turnAt) : undefined,
      effect: l.track.effect === 'turnback' && l.mode === 'plane' ? 'turnback' : undefined,
    }
  }
  return leg
}
export async function readBackup(file: File): Promise<Project> {
  if (file.size > 256 * 1024 * 1024)
    throw Error(
      tr('备份超过 256 MB，请改用较小的项目。', 'This backup is larger than 256 MB. Choose a smaller project.')
    )
  try {
    const { version, project: p }: { version: number; project: Project } = JSON.parse(await file.text())
    if (
      version !== 1 ||
      !p ||
      !Array.isArray(p.legs) ||
      !Array.isArray(p.decorations) ||
      !formats.includes(p.ratio) ||
      !Number.isFinite(p.speed) ||
      !Object.hasOwn(palettes, p.theme)
    )
      return bad()
    const result = blank(str(p.title))
    if (p.customTitle === true) result.customTitle = true
    result.legs = p.legs.map(parseLeg)
    if (new Set(result.legs.map((l) => l.id)).size !== result.legs.length) return bad()
    result.year = p.year && result.legs.some((l) => l.start.startsWith(p.year)) ? str(p.year, 4) : ''
    result.ratio = p.ratio
    result.theme = p.theme
    result.repeatStyle = repeatStyleFor(p.repeatStyle)
    result.distancePosition = distancePositionFor(p.distancePosition)
    result.speed = clamp(p.speed, 0.25, 4)
    result.defaultSeconds = projectSeconds(p.defaultSeconds)
    result.vehicleSize = Number.isFinite(p.vehicleSize) ? clamp(p.vehicleSize, 0, 2) : 1
    for (const k of [
      'intro',
      'introStickers',
      'keepRoutes',
      'flatMap',
      'showQR',
      'outro',
      'showWishes',
      'showDates',
      'showDistance',
      'showMiniGlobe',
      'showLabels',
      'showPhotos',
    ] as const)
      if (typeof p[k] === 'boolean') result[k] = p[k]
    result.decorations = p.decorations.map((d) => {
      if (![d.x, d.y, d.angle, d.size].every(Number.isFinite)) return bad()
      return {
        id: uid(),
        art: asset(d.art),
        x: clamp(d.x),
        y: clamp(d.y),
        angle: d.angle,
        size: clamp(d.size, 0.03, 0.8),
        scene: d.scene ? str(d.scene) : undefined,
        enter: Number.isFinite(d.enter) ? clamp(d.enter!, 0, 0.95) : 0,
        exit: Number.isFinite(d.exit)
          ? clamp(d.exit!, Number.isFinite(d.enter) ? clamp(d.enter!, 0, 0.95) + 0.05 : 0.05, 1)
          : 1,
      }
    })
    if (p.audio) {
      const { name, data, volume, start } = p.audio
      if (
        !/^data:audio\/[\w.+-]+;base64,[a-zA-Z0-9+/=]+$/.test(data) ||
        ![volume, start].every(Number.isFinite)
      )
        return bad()
      result.audio = { name: str(name), data, volume: clamp(volume), start: Math.max(0, start) }
    }
    return result
  } catch {
    return bad()
  }
}
