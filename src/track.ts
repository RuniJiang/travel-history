import { geoDistance } from 'd3-geo'
import { tr } from './i18n'
import { validCoords } from './geo/point'
import { validDate } from './model'

type Point = [number, number] // longitude, latitude
type Fix = { lon: number; lat: number; time?: string }
export interface GpxTrack {
  points: Point[]
  /** Index of the first point after each break in GPS recording. */
  breaks?: number[]
  title?: string
  start?: string
  end?: string
  km: number
}

export const MAX_GPX_BYTES = 24 * 1024 * 1024
const maxPoints = 1000

// Keep the endpoints and the sharpest detour in each bucket. Spherical distances
// avoid treating a crossing of the 180° meridian as an excursion across the world.
function simplify(points: Point[], budget: number): Point[] {
  if (points.length <= budget) return points
  const selected = [points[0]]
  const buckets = budget - 2
  const boundary = (i: number) => 1 + Math.floor((i * (points.length - 2)) / buckets)
  for (let i = 0; i < buckets; i++) {
    const start = boundary(i),
      end = boundary(i + 1)
    const before = selected[selected.length - 1],
      after = points[end]
    const detour = (p: Point) => geoDistance(before, p) + geoDistance(p, after)
    let best = points[Math.floor((start + end) / 2)]
    let score = detour(best)
    for (let j = start; j < end; j++) {
      const value = detour(points[j])
      if (value > score + 1e-12) {
        score = value
        best = points[j]
      }
    }
    selected.push(best)
  }
  selected.push(points[points.length - 1])
  return selected
}

/** Measure original fixes before simplifying the display path. Never count a jump between segments. */
export function trackFromSegments(segments: Iterable<Iterable<Fix>>): GpxTrack {
  const paths: Point[][] = []
  let km = 0,
    interior = 0
  let start: string | undefined, end: string | undefined
  for (const segment of segments) {
    const path: Point[] = []
    for (const { lon, lat, time } of segment) {
      if (!validCoords(lat, lon))
        throw new Error(
          tr(
            'GPX 中有缺失或超出范围的经纬度，请检查轨迹文件。',
            'Some coordinates in the GPX file are missing or out of range. Check the file and try again.'
          )
        )
      // Keep the date recorded by the source, independent of the computer's timezone.
      const day = time?.slice(0, 10)
      if (day && time && validDate(day) && Number.isFinite(Date.parse(time))) {
        if (!start || day < start) start = day
        if (!end || day > end) end = day
      }
      const point: Point = [lon, lat]
      const previous = path[path.length - 1]
      if (previous) {
        if (lon === previous[0] && lat === previous[1]) continue
        km += geoDistance(previous, point) * 6371.0088
      }
      path.push(point)
    }
    if (path.length > 1) {
      paths.push(path)
      interior += path.length - 2
    }
  }
  if (!km)
    throw new Error(
      tr(
        'GPX 需要至少一段含两个不同位置的轨迹或路线。',
        'The GPX file needs a track segment or route with at least two distinct locations.'
      )
    )
  const available = maxPoints - paths.length * 2
  if (available < 0)
    throw new Error(
      tr(
        '轨迹分段过多，请将 GPX 拆成几次行程再导入。',
        'There are too many track segments. Split the GPX file into separate trips before importing.'
      )
    )

  // Give every segment its two endpoints and apportion the remaining slots by size.
  const points: Point[] = [],
    breaks: number[] = []
  let seen = 0,
    used = 0
  for (const path of paths) {
    if (points.length) breaks.push(points.length)
    seen += path.length - 2
    const quota = interior > available ? Math.round((available * seen) / interior) : seen
    points.push(...simplify(path, 2 + quota - used))
    used = quota
  }
  return { points, km, ...(breaks.length ? { breaks } : {}), ...(start ? { start, end } : {}) }
}

const children = (node: Element, local: string) =>
  Array.from(node.children).filter((e) => e.localName === local && e.namespaceURI === node.namespaceURI)
const childText = (node: Element, local: string) => children(node, local)[0]?.textContent?.trim()
const coordinate = (text: string | null) =>
  text && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim()) ? Number(text) : NaN

function* readSegment(segment: Element, tag: string): Generator<Fix> {
  for (const p of children(segment, tag)) {
    yield {
      lon: coordinate(p.getAttribute('lon')),
      lat: coordinate(p.getAttribute('lat')),
      time: childText(p, 'time'),
    }
  }
}

export function parseGpx(gpx: string): GpxTrack {
  if (gpx.length > MAX_GPX_BYTES || (gpx.length > MAX_GPX_BYTES / 3 && new Blob([gpx]).size > MAX_GPX_BYTES)) {
    throw new Error(
      tr(
        '轨迹文件过大，请拆分成 24 MB 以内的 GPX 文件。',
        'This track is too large. Split it into GPX files of up to 24 MB each.'
      )
    )
  }
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(gpx))
    throw new Error(
      tr('请使用不含外部引用的标准 GPX 文件。', 'Use a standard GPX file with no external references.')
    )
  const doc = new DOMParser().parseFromString(gpx.trim(), 'application/xml')
  const root = doc.documentElement
  if (root?.localName !== 'gpx' || doc.getElementsByTagNameNS('*', 'parsererror').length) {
    throw new Error(
      tr(
        '无法读取 GPX，请确认文件完整且格式正确。',
        'Could not read the GPX file. Check that the file is complete and correctly formatted.'
      )
    )
  }
  const tracks = children(root, 'trk')
  const segments = tracks.flatMap((t) => children(t, 'trkseg'))
  const routes = children(root, 'rte')
  const hasTrack = segments.some((s) => s.getElementsByTagNameNS(s.namespaceURI, 'trkpt').length)
  const active = hasTrack ? tracks : routes
  const metadata = children(root, 'metadata')[0]
  const title =
    active.map((t) => childText(t, 'name')).find(Boolean) ||
    (metadata && childText(metadata, 'name')) ||
    childText(root, 'name')
  const track = trackFromSegments(
    hasTrack ? segments.map((s) => readSegment(s, 'trkpt')) : routes.map((r) => readSegment(r, 'rtept'))
  )
  if (title) track.title = Array.from(title.slice(0, 240)).slice(0, 120).join('')
  return track
}
