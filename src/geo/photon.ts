import { getLanguage, tr } from '../i18n'
import { countryName, fromCoordinates, validCoords, type Place } from './point'

// Photon is for small, user-initiated searches. For a larger fork, point this at
// your own Photon deployment. See https://photon.komoot.io/ and OSM attribution.
const endpoint = 'https://photon.komoot.io/api/'
class LookupError extends Error {}

function prepareAddress(value: string) {
  // Photon expects space-separated address parts. Keep digits with their house suffix.
  return value
    .normalize('NFKC')
    .replace(
      /^(?:中国)?(北京|上海|天津|重庆|广州|深圳|杭州|成都|武汉|南京|西安)(?!市|路|街|大道|站)(?=\p{Script=Han})/u,
      '$1 '
    )
    .replace(/(\p{Script=Han}{2,}?(?:特别行政区|自治区|省|市|区|县|镇|街道))(?=[\p{Script=Han}\d])/gu, '$1 ')
    .replace(/(\p{Script=Han})(?=\d+号)/gu, '$1 ')
    .replace(/\s+/g, ' ')
    .trim()
}

type Feature = { geometry?: { coordinates?: number[] }; properties?: Record<string, unknown> }

function readFeatures(features: Feature[], query: string): Place[] {
  const houseNumbers = new Set(query.match(/\d+[a-z]?/gi))
  const choices = new Map<string, Place>()
  const matches: Place[] = []
  for (const feature of features) {
    const coords = feature?.geometry?.coordinates
    if (!Array.isArray(coords) || !validCoords(coords[1], coords[0])) continue
    const [lon, lat] = coords
    const read = (key: string) => {
      const field = feature.properties?.[key]
      return typeof field === 'string' ? field.trim().slice(0, 160) : ''
    }
    const countryCode = read('countrycode').toUpperCase()
    const country = countryName(countryCode) || read('country')
    const house = read('housenumber')
    const street = read('street')
    const address =
      street && /\p{Script=Han}/u.test(street)
        ? street + house + (countryCode === 'CN' && /^\d+$/.test(house) ? '号' : '')
        : [house, street].filter(Boolean).join(' ')
    const name = read('name') || (street && address) || read('locality') || read('city') || read('state')
    if (!name) continue
    const lines = new Set([address, read('district'), read('city'), read('state'), read('postcode')])
    lines.delete(name)
    lines.delete('')
    const detail = [...lines].join(' · ')
    const id = [name, detail, country, lat.toFixed(3), lon.toFixed(3)].join('/')
    if (choices.has(id)) continue
    const place = { name, lat, lon, detail, country }
    choices.set(id, place)
    if (house && houseNumbers.has(house.replace(/号$/, ''))) matches.push(place)
  }
  return [...new Set([...matches, ...choices.values()])].slice(0, 8)
}

/** Explicit searches only. Never use as a per-keystroke suggestion or bulk geocoder. */
export async function searchAddress(query: string, signal?: AbortSignal): Promise<Place[]> {
  signal?.throwIfAborted()
  const value = query.trim()
  if (!value) return []
  const point = fromCoordinates(value)
  if (point) return [point]
  if (/^https?:\/\//i.test(value))
    throw new Error(
      tr(
        '请粘贴地点名称或纬度、经度，无法直接读取这个链接。',
        'This link does not include a map pin. Paste a place name or coordinates.'
      )
    )
  if (/[@＠]/.test(value) || (/^[\d.\s,，;°+\u2212-]+$/.test(value) && /[,，;]/.test(value))) {
    throw new Error(
      tr(
        '请按“纬度, 经度”的顺序输入坐标。纬度范围为 ±90，经度范围为 ±180。',
        'Enter latitude first (−90 to 90), then longitude (−180 to 180).'
      )
    )
  }
  if (value.length > 300)
    throw new Error(
      tr(
        '地址太长了，请只保留街道、门牌号和城市。',
        'This address is too long. Try just the street number, street name and city.'
      )
    )

  const url = new URL(endpoint)
  const q = prepareAddress(value)
  const lang =
    getLanguage() === 'zh' && /[\p{Script=Han}\p{Script=Hangul}\p{Script=Katakana}\p{Script=Hiragana}]/u.test(q)
      ? 'default'
      : 'en'
  url.search = new URLSearchParams({ q, limit: '8', lang }).toString()
  const controller = new AbortController()
  const cancel = () => controller.abort()
  const timer = setTimeout(cancel, 10000)
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    })
    if (response.status === 429) {
      throw new LookupError(
        tr(
          '地址查询太频繁，请稍后再试，也可以直接输入纬度和经度。',
          'Too many searches. Try again later or enter coordinates.'
        )
      )
    }
    if (!response.ok) throw new Error()
    const result = await response.json()
    if (!Array.isArray(result?.features)) throw new Error()
    return readFeatures(result.features, q)
  } catch (error) {
    signal?.throwIfAborted()
    if (controller.signal.aborted)
      throw new Error(
        tr('地址查询超时。请重试，或输入纬度和经度。', 'The search timed out. Try again or enter coordinates.')
      )
    if (error instanceof LookupError) throw error
    throw new Error(
      tr(
        '暂时无法连接地址服务。请检查网络，或输入城市、机场代码或经纬度。',
        'Address search is unavailable. Check your connection or enter a city, airport code or coordinates.'
      )
    )
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}
