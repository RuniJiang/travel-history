import catalog from '../../data/destinations.json'
import { getLanguage, tr } from '../i18n'
import { englishSticker } from '../stickerNames'
import cities from './cities.json'
import airports from './airports.json'
import { aliases, airportNames, californiaNames, stops, type CityRow } from './aliases'
import { countryName, displayCountry, fromCoordinates, type Place } from './point'
import { regionEnglish } from './regions'
import { searchAddress as searchPhoton } from './photon'

export type { Place } from './point'

const art: Record<string, string> = {
  富士山: 'fuji',
  济州: 'jeju',
  金门大桥: 'san-francisco',
  埃菲尔铁塔: 'paris',
  慕田峪长城: 'beijing',
  上海: 'shanghai',
  东方明珠: 'shanghai',
  外滩: 'shanghai',
  东京: 'tokyo',
  东京塔: 'tokyo',
  涩谷区: 'tokyo',
  新宿区: 'tokyo',
  新宿站: 'tokyo',
  浅草: 'tokyo',
  京都: 'kyoto',
  奈良公园: 'nara',
  清水寺: 'kyoto',
  伏见稻荷大社: 'kyoto',
  大阪: 'osaka',
  新大阪站: 'osaka',
  新加坡: 'singapore',
  鱼尾狮公园: 'singapore',
  洛杉矶: 'los-angeles',
  西雅图: 'seattle',
  太空针塔: 'space-needle',
  派克市场: 'pike-place',
  西雅图轮渡码头: 'great-wheel',
  雷尼尔山天堂区: 'rainier',
  银峰登山口: 'trail-sign',
  银峰: 'peaks',
  终南山: 'zhongnan',
  神仙居: 'shenxianju',
  温岭: 'wenling',
  台州: 'wenling',
  波士顿: 'boston',
  休斯顿: 'houston',
  六旗魔术山: 'rollercoaster',
  约书亚树国家公园: 'joshua-tree',
  杭州: 'hangzhou',
  西湖: 'hangzhou',
  长屿硐天: 'changyu',
  七彩小箬村: 'xiaoruo',
  贝尔维尤: 'bellevue',
  班布里奇岛码头: 'bainbridge',
}

// Some source filenames refer to an entire country/region rather than the sticker's pin.
const landmarkNames: Record<string, string> = {
  iceland: 'Strokkur',
  finland: 'Inari',
  alaska: 'Brooks Falls',
  hawaii: 'Kailua-Kona',
  vanuatu: 'Pentecost Island',
  victoria: 'Livingstone',
  michoacan: 'Pátzcuaro',
  galapagos: 'Puerto Ayora',
  namib: 'Sesriem',
  'bora-bora': 'Vaitape',
}

function sticker(name: string, country: string) {
  if (art[name]) return art[name] + '.webp'
  if (!name.endsWith('站') && !name.endsWith('机场')) return
  const city = Object.keys(art).find((label) => name.startsWith(label))
  if (city) return art[city] + '.webp'
  const wish = catalog.find((item) => item.region === country && name.startsWith(item.name))
  return wish?.items[0].art.split('/').pop()
}

type Entry = {
  place: Place
  words: string[]
  countries: string[]
  code?: string
}

type Labels = Pick<Place, 'name' | 'country' | 'detail'>
type Translations = { zh: Labels; en: Labels }
const position = (p: Place) => p.lat.toFixed(4) + ',' + p.lon.toFixed(4)

// Local typing is synchronous. Neither partial keystrokes nor exact matches trigger HTTP requests.
function key(value: string) {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/([省市])(?=\p{Script=Han})/gu, '')
    .replace(/(\p{Script=Han})市$/u, '$1')
}

function buildIndex() {
  const result: Entry[] = []
  const direct = new Map<string, Place>()
  const atPoint = new Map<string, Translations[]>()
  const wishes = new Map(catalog.map((item) => [item.region + '/' + item.name, item]))
  const cityNames = new Map<string, string[][]>()

  function remember(place: Place, en: Labels) {
    const id = position(place)
    const points = atPoint.get(id) ?? []
    points.push({ zh: place, en })
    atPoint.set(id, points)
  }

  function add(place: Place, en: Labels, variants: string[], iso = '', code?: string) {
    remember(place, en)
    const words = [...new Set([place.name, en.name, ...variants].map(key).filter(Boolean))]
    const countries = [key(place.country ?? ''), key(en.country ?? '')].filter(Boolean)
    if (iso === 'US') countries.push('usa', 'us')
    if (iso === 'GB') countries.push('uk')
    for (const word of words) {
      if (!direct.has(word) || word === code) direct.set(word, place)
    }
    result.push({ place, words, countries, code })
  }

  for (const [zh, en, iso, lat, lon, region, ...variants] of [...(cities as CityRow[]), ...stops]) {
    const name = region === 'CA' && iso === 'US' ? (californiaNames[en] ?? zh) : zh
    const country = countryName(iso, 'zh')
    const id = country + '/' + name
    const wish = wishes.get(id)
    const place: Place = { name, lat, lon, country }
    const translated = { name: en, country: countryName(iso, 'en'), detail: en }
    const terms = [en, ...variants, ...(aliases[name] ?? [])]
    if (!cityNames.has(iso)) cityNames.set(iso, [])
    cityNames.get(iso)!.push(region ? [name, en, en + region] : [name, en])
    if (wish) {
      place.sticker = wish.items[0].art.split('/').pop()
      terms.push(wish.id)
      // Older projects sometimes retained the original sticker's map pin.
      const pin = englishSticker(place.sticker ?? wish.id)
      if (pin) {
        const [lon, lat] = wish.coords
        remember(
          { name, lon, lat, country, detail: wish.items[0].name },
          {
            name: pin.place,
            detail: pin.name,
            country: pin.region,
          }
        )
        terms.push(pin.place)
      }
      wishes.delete(id)
    }
    const extra = sticker(name, country)
    if (extra) place.sticker = extra
    if (region && region !== name) {
      const area = regionEnglish(iso, region)
      terms.push(en + region, region + name, name + region, en + area, area + en)
      translated.detail = area
      if (en === 'New York City') terms.push('New York NY')
      if (iso === 'CN') terms.push(...variants.map((alias) => region + alias))
      place.detail = iso === 'CN' ? region + ' · ' + en : en + ', ' + region
    } else if (name !== en) {
      place.detail = en
    }
    add(place, translated, terms, iso)
  }

  // The upstream catalog places stickers at landmarks. Only use those points as the
  // location when Natural Earth doesn't supply a matching city center.
  for (const { name, region, coords, items, id } of wishes.values()) {
    const [lon, lat] = coords
    const pin = englishSticker(items[0].art)
    add(
      { name, lat, lon, country: region, detail: items[0].name, sticker: items[0].art.split('/').pop() },
      { name: pin?.place ?? landmarkNames[id] ?? id, country: pin?.region, detail: pin?.name },
      [
        landmarkNames[id] ?? id,
        ...items.flatMap((item) => [item.name, englishSticker(item.art)?.name ?? '']),
        ...(aliases[name] ?? []),
      ]
    )
  }

  for (const [code, label, iso, lat, lon] of airports as [string, string, string, number, number][]) {
    const name = airportNames[code] ?? label
    const country = countryName(iso, 'zh')
    const place: Place = { name, lat, lon, country, detail: name === label ? code : code + ' · ' + label }
    const visual = sticker(name, country)
    if (visual) place.sticker = visual
    const abbreviated = label.replace(/\bInternational\b/i, 'Intl')
    const terms = [
      code,
      code + '机场',
      code + ' airport',
      label,
      label.replace('International ', ''),
      label.replace(/ Airport$/i, ''),
      abbreviated,
      abbreviated.replace(/ Airport$/i, ''),
      name.replace('国际', ''),
      name + code,
      label + code,
      ...(aliases[name] ?? []),
    ]
    // Common boarding-pass shorthand, e.g. Tokyo (HND) or 上海 (PVG).
    const city = cityNames.get(iso)?.find(([zh]) => name.startsWith(zh))
    if (city) {
      for (const value of city) terms.push(value + code, code + value)
    }
    add(place, { name: label, country: countryName(iso, 'en'), detail: code }, terms, iso, code.toLowerCase())
  }
  return { entries: result, direct, atPoint }
}

let index: ReturnType<typeof buildIndex> | undefined

/** Localize defaults without changing saved data or guessing from a name alone. */
export function displayPlace(p: Place): Place {
  index ??= buildIndex()
  const view = { ...p }
  if (p.country) view.country = displayCountry(p.country)
  const coordinates = p.lat + ', ' + p.lon
  if (p.name === coordinates && (p.detail === '自定义坐标' || p.detail === 'Custom coordinates')) {
    view.detail = tr('自定义坐标', 'Custom coordinates')
  }
  if (p.detail === coordinates) return view
  const pair = index.atPoint.get(position(p))?.find(({ zh, en }) => p.name === zh.name || p.name === en.name)
  if (!pair) return view
  const translated = pair[getLanguage()]
  if (!p.customName) view.name = translated.name
  if (p.country && translated.country && (p.country === pair.zh.country || p.country === pair.en.country)) {
    view.country = translated.country
  }
  if (p.detail && (p.detail === pair.zh.detail || p.detail === pair.en.detail)) {
    view.detail = translated.detail
  }
  return view
}

export async function searchAddress(query: string, signal?: AbortSignal): Promise<Place[]> {
  return (await searchPhoton(query, signal)).map(displayPlace)
}

function qualified(entry: Entry, q: string) {
  return entry.countries.some(
    (country) =>
      (q.startsWith(country) && entry.words.includes(q.slice(country.length))) ||
      (q.endsWith(country) && entry.words.includes(q.slice(0, -country.length)))
  )
}

/** For pasted itineraries only accept a full name, alias, IATA code or coordinates.
 * Ambiguous names follow the same ordering as the editable suggestion list. */
export function exactPlace(query: string): Place | undefined {
  const value = query.trim()
  if (!value) return
  const point = fromCoordinates(value)
  if (point) return point
  const q = key(value)
  if (!q) return
  index ??= buildIndex()
  const match = index.direct.get(q) ?? index.entries.find((entry) => qualified(entry, q))?.place
  return match && displayPlace(match)
}

function rank(entry: Entry, q: string): number {
  if (entry.code === q) return 0
  const { words, countries } = entry
  if (words.includes(q)) return 1
  if (qualified(entry, q)) return 2
  if (countries.includes(q)) return 3
  if (words[0].startsWith(q) || words[1]?.startsWith(q)) return entry.code ? 4 : 3
  if (words.some((term) => term.startsWith(q))) return 5
  if ((q.length > 3 || (q.length > 1 && /\p{Script=Han}/u.test(q))) && words.some((term) => term.includes(q)))
    return 6
  return -1
}

/** Return up to eight ranked, independent results suitable for an editable combobox. */
export function localPlaces(query: string): Place[] {
  const value = query.trim()
  if (!value) return []
  const point = fromCoordinates(value)
  if (point) return [point]
  const q = key(value)
  if (!q) return []
  index ??= buildIndex()
  const buckets: Place[][] = Array.from({ length: 7 }, () => [])
  for (const entry of index.entries) {
    const order = rank(entry, q)
    if (order >= 0 && buckets[order].length < 8) buckets[order].push(entry.place)
  }
  return buckets.flat().slice(0, 8).map(displayPlace)
}
