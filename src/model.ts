import { geoDistance } from 'd3-geo'
import { displayPlace, type Place } from './geo'
import { tr, getLanguage } from './i18n'
import { planIntro, type Visit } from './map/overview'

export type { Place }
export const modes = {
  plane: '飞机',
  bullet: '高铁',
  car: '自驾',
  train: '火车',
  ship: '轮船',
  ferry: '渡轮',
  bus: '巴士',
  bike: '骑行',
  hike: '徒步',
  walk: '步行',
  stay: '打卡',
  home: '家',
  ufo: '飞碟',
}
export type Mode = keyof typeof modes
const englishModes: Record<Mode, string> = {
  plane: 'Flight',
  bullet: 'High-speed rail',
  car: 'Drive',
  train: 'Train',
  ship: 'Boat',
  ferry: 'Ferry',
  bus: 'Bus',
  bike: 'Bike',
  hike: 'Hike',
  walk: 'Walk',
  stay: 'Check-in',
  home: 'Home',
  ufo: 'UFO',
}
export function modeLabel(mode: Mode) {
  return tr(modes[mode], englishModes[mode])
}
export function isStationary(mode?: Mode | '') {
  return mode === 'stay' || mode === 'home'
}
export function displayTitle(title: string, customTitle = false) {
  if (customTitle) return title
  if (title === '旅行手账') return tr(title, 'Travel Journal')
  return title.replace(/^(\d{4}) 旅行手账$/, (_, year) => tr(title, year + ' Travel Journal'))
}
export const variants = { jet: '红蓝客机', starlight: '海岸星光号' }
export type Variant = keyof typeof variants
export function vehicleKey(leg: Pick<Leg, 'mode' | 'variant'>) {
  return leg.variant ?? (leg.mode === 'stay' ? 'camera' : leg.mode)
}
export function modeName(leg: Pick<Leg, 'mode' | 'variant' | 'track' | 'transportName'>) {
  if (leg.transportName) return leg.transportName
  if (leg.track?.effect === 'turnback') return tr('航班折返', 'Flight turnback')
  return leg.variant === 'starlight' ? tr(variants.starlight, 'Coast Starlight') : modeLabel(leg.mode)
}
export function legHeading(leg: Leg) {
  const to = displayPlace(leg.to).name
  if (isStationary(leg.mode)) return to
  const from = displayPlace(leg.from).name
  if (leg.track?.effect === 'turnback') return tr(from + '起飞后折返', 'Flight back to ' + from)
  if (from === to && leg.track) return tr(from + '环线', from + ' loop')
  return from + ' → ' + to
}
export const transports = Object.keys(modes) as Mode[]
export const ratios = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5 }
export type Ratio = keyof typeof ratios
export const formats = Object.keys(ratios) as Ratio[]
export const repeatStyles = ['count', 'lanes', 'single'] as const
export type RepeatStyle = (typeof repeatStyles)[number]
export function repeatStyleFor(value: unknown): RepeatStyle {
  return repeatStyles.find((style) => style === value) ?? 'count'
}
export const distancePositions = ['ticket', 'bottom', 'off'] as const
export type DistancePosition = (typeof distancePositions)[number]
export function distancePositionFor(value: unknown): DistancePosition {
  return distancePositions.find((position) => position === value) ?? 'ticket'
}
export const palettes = {
  lagoon: {
    name: '海盐蓝',
    paper: '#fffdf7',
    ocean: '#c2e6f3',
    land: '#b2d6ae',
    coast: '#639f91',
    wave: '#73b8cd',
    route: '#ec684c',
  },
  original: {
    name: '原作',
    paper: '#fffefa',
    ocean: '#e5edf0',
    land: '#c6dbdc',
    coast: '#5f97a5',
    wave: '#79b1b9',
    route: '#cd6650',
  },
  matcha: {
    name: '抹茶',
    paper: '#fafbf2',
    ocean: '#d3eee3',
    land: '#a3cc9c',
    coast: '#539477',
    wave: '#76b8ae',
    route: '#e47c36',
  },
  bloom: {
    name: '樱花',
    paper: '#fff9f7',
    ocean: '#f8dbe0',
    land: '#f2baae',
    coast: '#c6807e',
    wave: '#e19cae',
    route: '#ba435e',
  },
  lilac: {
    name: '蓝莓',
    paper: '#faf9ff',
    ocean: '#dadaf7',
    land: '#acb9df',
    coast: '#7281b1',
    wave: '#9f99ce',
    route: '#bd5368',
  },
}
export type Theme = keyof typeof palettes
export type Decorations = {
  id: string
  art: string
  x: number
  y: number
  size: number
  angle: number
  scene?: string
  enter?: number
  exit?: number
}
export interface Leg {
  id: string
  from: Place
  to: Place
  start: string
  end: string
  mode: Mode
  variant?: Variant
  seconds: number
  sticker?: string
  track?: {
    points: [number, number][]
    km: number
    breaks?: number[]
    illustrated?: boolean
    effect?: 'turnback'
    turnAt?: Place
  }
  hidden?: boolean
  review?: string
  effect?: 'blossom' | 'night'
  dateLabel?: string
  transportName?: string
  photos: string[]
  note: string
}
export interface Project {
  id: string
  title: string
  customTitle?: boolean
  sample: boolean
  year: string
  legs: Leg[]
  ratio: Ratio
  theme: Theme
  speed: number
  defaultSeconds: number
  intro: boolean
  introStickers: boolean
  keepRoutes: boolean
  repeatStyle: RepeatStyle
  flatMap: boolean
  showQR: boolean
  outro: boolean
  showWishes: boolean
  showDates: boolean
  showDistance: boolean
  distancePosition: DistancePosition
  showMiniGlobe: boolean
  showLabels: boolean
  showPhotos: boolean
  vehicleSize: number
  decorations: Decorations[]
  audio?: { name: string; data: string; volume: number; start: number }
}

export const uid = () => crypto.randomUUID()
export const defaultClipSeconds = 2
export const maxTripPhotos = 3
export const clipLengths = Array.from({ length: 30 }, (_, i) => i + 1)

export function projectSeconds(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 30
    ? value
    : defaultClipSeconds
}

// Keep each duration in the leg so a backup also works in older editors.
// The action runs on the whole project, even with a year filter applied.
export function setClipLengths(p: Project, seconds: number, keepCustom = false) {
  const target = projectSeconds(seconds)
  const current = projectSeconds(p.defaultSeconds)
  return {
    defaultSeconds: target,
    legs: p.legs.map((leg) =>
      leg.seconds === target || (keepCustom && leg.seconds !== current) ? leg : { ...leg, seconds: target }
    ),
  }
}
export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))
export const coords = (p: Place): [number, number] => [p.lon, p.lat]
export const distance = (leg: Pick<Leg, 'from' | 'to' | 'track'> & { mode?: Mode }) =>
  isStationary(leg.mode) ? 0 : (leg.track?.km ?? geoDistance(coords(leg.from), coords(leg.to)) * 6371.0088)
export const formatDistance = (km: number) =>
  km < 1 ? Math.round(km * 1000) + ' m' : Math.round(km).toLocaleString('en-US') + ' km'
// Form totals from unrounded distances. A stationary visit has no mileage label.
export const mileage = (km: number) => (km >= 0.001 ? formatDistance(km) : '')
export const legMileage = (leg: Leg) => mileage(distance(leg))
export const padded = (n: number) => String(n).padStart(2, '0')
export const clock = (s: number) => padded(Math.floor(s / 60)) + ':' + padded(Math.floor(s % 60))
export function dateString(date = new Date()) {
  return date.getFullYear() + '-' + padded(date.getMonth() + 1) + '-' + padded(date.getDate())
}
export const validDate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  s >= '0001-01-01' &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function dateRange(leg: Pick<Leg, 'start' | 'end'>, withYear = false) {
  const { start, end } = leg
  const years = withYear || start.slice(0, 4) !== end.slice(0, 4)
  if (getLanguage() === 'en') {
    const day = (d: string) => months[Number(d.slice(5, 7)) - 1] + ' ' + Number(d.slice(8))
    const year = (d: string) => (years ? ', ' + d.slice(0, 4) : '')
    if (start === end) return day(start) + year(start)
    if (start.slice(0, 7) === end.slice(0, 7)) return day(start) + '–' + Number(end.slice(8)) + year(end)
    return day(start) + year(start) + ' – ' + day(end) + year(end)
  }
  const format = (d: string) => (years ? d.slice(0, 4) + '.' : '') + d.slice(5).replace('-', '.')
  return start === end ? format(start) : format(start) + ' – ' + format(end)
}
export function dimensions(ratio: Ratio, shortSide = 1080) {
  const a = ratios[ratio]
  const even = (n: number) => Math.round(n / 2) * 2
  return { width: even(shortSide * Math.max(a, 1)), height: even(shortSide / Math.min(a, 1)) }
}
export function blank(title = new Date().getFullYear() + ' 旅行手账'): Project {
  return {
    id: uid(),
    title,
    sample: false,
    year: '',
    legs: [],
    ratio: '16:9',
    theme: 'lagoon',
    speed: 1,
    defaultSeconds: defaultClipSeconds,
    intro: true,
    introStickers: true,
    keepRoutes: true,
    repeatStyle: 'count',
    flatMap: false,
    showQR: false,
    outro: true,
    showWishes: true,
    showDates: true,
    showDistance: true,
    distancePosition: 'ticket',
    showMiniGlobe: true,
    showLabels: true,
    showPhotos: true,
    vehicleSize: 1,
    decorations: [],
  }
}

export const demoTitle = '2026 旅行手账'
export function demo(): Project {
  const points: Place[] = [
    { name: '旧金山', country: '美国', lat: 37.7749, lon: -122.4194, sticker: 'san-francisco.webp' },
    { name: '东京', country: '日本', lat: 35.6762, lon: 139.6503, sticker: 'fuji.webp' },
    { name: '京都', country: '日本', lat: 35.0116, lon: 135.7681, sticker: 'kyoto.webp' },
    { name: '大阪', country: '日本', lat: 34.6937, lon: 135.5023, sticker: 'osaka.webp' },
    { name: '上海', country: '中国', lat: 31.2304, lon: 121.4737, sticker: 'shanghai.webp' },
    { name: '悉尼', country: '澳大利亚', lat: -33.8688, lon: 151.2093, sticker: 'sydney.webp' },
  ]
  const dates = [
    ['03-12', '03-17'],
    ['03-18', '03-20'],
    ['03-21', '03-23'],
    ['06-08', '06-11'],
    ['09-12', '09-19'],
  ]
  const vehicles: Mode[] = ['plane', 'bullet', 'car', 'ship', 'plane']
  const legs = vehicles.map((mode, i) => ({
    id: uid(),
    from: points[i],
    to: points[i + 1],
    start: '2026-' + dates[i][0],
    end: '2026-' + dates[i][1],
    mode,
    seconds: defaultClipSeconds,
    photos: [],
    note: '',
  }))
  return { ...blank(demoTitle), sample: true, legs }
}

export function visitedPlaces(legs: Leg[]) {
  const visits = new Map<string, Visit>()
  function priority(leg?: Leg) {
    if (!leg) return 0
    return (leg.mode === 'home' ? 3 : 1) + (leg.sticker !== undefined ? 1 : 0)
  }
  function add(place: Place, arrival?: Leg) {
    const key = place.lat.toFixed(4) + ',' + place.lon.toFixed(4)
    const earlier = visits.get(key)
    // Preserve first appearance order. A home or a manual illustration (including
    // "none") can replace the automatic sticker from an earlier departure.
    if (!earlier || priority(arrival) > priority(earlier.arrival)) {
      visits.set(key, { place, arrival })
    }
  }
  for (const leg of legs) {
    if (!isStationary(leg.mode)) add(leg.from)
    add(leg.to, leg)
  }
  return [...visits.values()]
}

export function stats(legs: Leg[], visits = visitedPlaces(legs)) {
  const counts = new Map<Mode, number>()
  const byDate = [...legs].sort((a, b) => a.start.localeCompare(b.start))
  // Keep the same addition order as the running counter, even for a manual reorder.
  const km = legs.reduce((sum, leg) => sum + distance(leg), 0)
  let days = 0,
    previous = -Infinity,
    photos = 0
  for (const leg of byDate) {
    counts.set(leg.mode, (counts.get(leg.mode) ?? 0) + 1)
    photos += leg.photos.length
    const start = Date.parse(leg.start) / 86400000,
      end = Date.parse(leg.end) / 86400000
    days += Math.max(0, end - Math.max(start, previous + 1) + 1)
    previous = Math.max(previous, end)
  }
  return { km, days, count: legs.length, places: visits.length, modes: Array.from(counts), photos }
}

export function yearLegs(p: Project) {
  return p.year ? p.legs.filter((l) => l.start.startsWith(p.year + '-')) : p.legs
}
export function visibleLegs(p: Project) {
  return yearLegs(p).filter((l) => !l.hidden)
}

export interface Clip {
  id: string
  kind: 'intro' | 'route' | 'outro'
  leg?: Leg
  index: number
  start: number
  length: number
}

export function clipFrames(seconds: number, speed: number) {
  return Math.round((seconds / speed) * 30)
}

export function timeline(p: Project, bookends: 'normal' | 'compact' = 'normal') {
  const legs = visibleLegs(p)
  const visits = visitedPlaces(legs)
  const pages = p.intro && p.introStickers && !p.flatMap ? planIntro(visits) : []
  let duration = 0
  const clips: Clip[] = []
  function add(kind: Clip['kind'], seconds: number, index: number, leg?: Leg) {
    const length = clipFrames(seconds, p.speed) / 30
    clips.push({ kind, leg, index, id: leg?.id ?? kind, start: duration, length })
    duration = Math.round((duration + length) * 30) / 30
  }
  const introLength =
    p.flatMap && p.introStickers
      ? 2.5 + clamp((visits.length - 8) * 0.12, 0, 2.5)
      : 2.5 + Math.max(0, pages.length - 1) * 1.9
  const compact = bookends === 'compact'
  if (legs.length && p.intro) add('intro', compact ? introLength * 0.6 : introLength, -1)
  legs.forEach((leg, i) => add('route', leg.seconds, i, leg))
  // Leave enough still time to scan even when the rest of the film is sped up.
  if (legs.length && p.outro)
    add('outro', p.showQR ? Math.max(4.5, 4 * p.speed) : compact ? 2 : 3.5, legs.length)
  return { clips, legs, visits, pages, duration, stats: stats(legs, visits) }
}
export type Timeline = ReturnType<typeof timeline>
export function clipAt(t: Timeline, seconds: number) {
  return t.clips.find((c) => seconds < c.start + c.length - 0.00001) ?? t.clips.at(-1)
}
export function removeLeg(p: Project, id: string): Project {
  const legs = p.legs.filter((l) => l.id !== id)
  return {
    ...p,
    legs,
    year: legs.some((l) => l.start.startsWith(p.year)) ? p.year : '',
    decorations: p.decorations.filter((d) => d.scene !== id),
  }
}

export function insertLegs(p: Project, added: Leg[], index?: number) {
  const legs = [...p.legs]
  if (index != null) legs.splice(index, 0, ...added)
  else
    for (const leg of added) {
      const next = legs.findIndex((l) => l.start > leg.start)
      legs.splice(next < 0 ? legs.length : next, 0, leg)
    }
  return { ...p, legs, year: added.every((l) => l.start.startsWith(p.year)) ? p.year : '' }
}
