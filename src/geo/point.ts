import { getLanguage, tr } from '../i18n'

export interface Place {
  name: string
  lat: number
  lon: number
  country?: string
  detail?: string
  sticker?: string
  /** An explicit user label takes precedence over every built-in translation. */
  customName?: true
}

const chinese = new Intl.DisplayNames('zh-CN', { type: 'region', style: 'short' })
const english = new Intl.DisplayNames('en', { type: 'region' })
const regions = new Map<string, { zh: string; en: string }>()

export function countryName(iso: string, language = getLanguage()) {
  if (!/^[a-z]{2}$/i.test(iso)) return ''
  const key = iso.toUpperCase()
  if (!regions.has(key)) {
    const zh = chinese.of(key)
    const en = english.of(key)
    if (!zh || zh === key || !en || en === key) return ''
    const names = { zh, en }
    for (const label of [key, zh, en]) regions.set(label, names)
  }
  return regions.get(key)![language]
}

/** Use only exact country labels. Free-form region or address text stays untouched. */
export function displayCountry(value: string) {
  return regions.get(value)?.[getLanguage()] ?? value
}

export function validCoords(lat: number, lon: number) {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
}

// Coordinates and optional nicknames remain local even when pasted into the address search.
export function fromCoordinates(query: string): Place | undefined {
  let value = query.normalize('NFKC').replaceAll('−', '-').trim()
  let name = ''
  if (/^https?:\/\//i.test(value)) {
    // Use explicit destination coordinates, never a remote redirect or a short-link resolver.
    let url: URL
    try {
      url = new URL(value)
    } catch {
      return
    }
    const pin = url.pathname.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/)
    value = pin
      ? pin[1] + ',' + pin[2]
      : url.searchParams.get('query') ||
        url.searchParams.get('q') ||
        url.searchParams.get('ll') ||
        url.pathname.match(/@(-?[\d.]+,-?[\d.]+)/)?.[1] ||
        ''
  } else {
    const split = value.lastIndexOf('@')
    if (split >= 0) {
      // Keep the user's spelling, including full-width characters in a nickname.
      name = query.slice(0, Math.max(query.lastIndexOf('@'), query.lastIndexOf('＠'))).trim()
      value = value.slice(split + 1).trim()
    }
  }
  const fields = value.match(
    /^([+-]?\d{1,3}(?:\.\d+)?)\s*°?\s*([NS]?)(?:\s*[,;、]\s*|\s+)([+-]?\d{1,3}(?:\.\d+)?)\s*°?\s*([EW]?)$/i
  )
  if (!fields) return
  const [, latitude, ns, longitude, ew] = fields
  if ((ns && latitude.startsWith('-')) || (ew && longitude.startsWith('-'))) return
  const lat = Number(latitude) * (ns.toUpperCase() === 'S' ? -1 : 1)
  const lon = Number(longitude) * (ew.toUpperCase() === 'W' ? -1 : 1)
  if (!validCoords(lat, lon)) return
  const point = lat + ', ' + lon
  return { name: name || point, lat, lon, detail: name ? point : tr('自定义坐标', 'Custom coordinates') }
}
