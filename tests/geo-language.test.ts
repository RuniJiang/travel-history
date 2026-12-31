import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import catalog from '../data/destinations.json'
import { displayPlace, exactPlace, localPlaces, searchAddress, type Place } from '../src/geo'
import airports from '../src/geo/airports.json'
import { airportNames, californiaNames, stops, type CityRow } from '../src/geo/aliases'
import cities from '../src/geo/cities.json'
import { countryName } from '../src/geo/point'
import { setLanguage } from '../src/i18n'

afterEach(() => setLanguage('zh'))

test('English results accept Chinese and English queries, codes, state names and accents', () => {
  setLanguage('en')
  const examples = [
    ['旧金山', 'San Francisco', 'United States', 'California'],
    ['San Francisco, California, USA', 'San Francisco', 'United States', 'California'],
    ['San Francisco, CA (SFO)', 'San Francisco International Airport', 'United States', 'SFO'],
    ['Los Angeles Intl', 'Los Angeles International Airport', 'United States', 'LAX'],
    ['上海浦东机场', 'Shanghai Pudong International Airport', 'China', 'PVG'],
    ['London, UK', 'London', 'United Kingdom', 'London'],
    ['London, Ontario, Canada', 'London', 'Canada', 'Ontario'],
    ['東京都 渋谷区', 'Shibuya', 'Japan', 'Tokyo'],
    ['新宿区', 'Shinjuku', 'Japan', 'Tokyo'],
    ['京都 清水寺', 'Kiyomizu-dera', 'Japan', 'Kyoto'],
    ['West Lake, Hangzhou, China', 'West Lake', 'China', 'Zhejiang'],
    ['Taizhou Zhejiang', 'Taizhou', 'China', 'Zhejiang'],
    ['Taizhou Jiangsu', 'Taizhou', 'China', 'Jiangsu'],
    ['西安', "Xi'an", 'China', 'Shaanxi'],
    ['黄石国家公园', 'Yellowstone National Park', 'United States', 'American bison'],
  ]
  for (const [query, name, country, detail] of examples) {
    const place = exactPlace(query)
    assert.ok(place, query)
    assert.deepEqual([place.name, place.country, place.detail], [name, country, detail], query)
    assert.deepEqual(place, localPlaces(query)[0], query)
  }
  assert.equal(localPlaces('San Fra')[0].name, 'San Francisco')
  assert.equal(localPlaces('旧金')[0].name, 'San Francisco')
  assert.equal(exactPlace('Kyōto')?.name, 'Kyoto')
  assert.equal(exactPlace('Japan'), undefined)
  assert.equal(exactPlace('HND')?.sticker, 'tokyo.webp')
  setLanguage('zh')
  assert.equal(exactPlace('Tokyo')?.name, '东京')
  assert.equal(exactPlace('West Lake')?.name, '西湖')
})

test('All original city, airport and sticker pins round trip between languages without changing saved data', () => {
  const pins: Place[] = []
  for (const [zh, en, iso, lat, lon, region] of [...(cities as CityRow[]), ...stops]) {
    const name = iso === 'US' && region === 'CA' ? (californiaNames[en] ?? zh) : zh
    pins.push({ name, lat, lon, country: countryName(iso) })
  }
  for (const [code, label, iso, lat, lon] of airports as [string, string, string, number, number][]) {
    const name = airportNames[code] ?? label
    pins.push({
      name,
      lat,
      lon,
      country: countryName(iso),
      detail: name === label ? code : code + ' · ' + label,
    })
  }
  for (const {
    name,
    region,
    items,
    coords: [lon, lat],
  } of catalog) {
    pins.push({ name, lat, lon, country: region, detail: items[0].name })
  }
  const before = JSON.stringify(pins)
  setLanguage('en')
  const english = pins.map(displayPlace)
  for (const p of english) assert.doesNotMatch([p.name, p.detail, p.country].join(' '), /\p{Script=Han}/u)
  assert.equal(JSON.stringify(pins), before)
  setLanguage('zh')
  assert.deepEqual(english.map(displayPlace), pins)
})

test('Known coordinates do not overwrite nicknames, custom labels or an address with a familiar name', () => {
  const original = exactPlace('Tokyo')!
  const nick = { ...original, name: '我们的东京', detail: '北门 · 2026' }
  const explicit = { ...original, customName: true as const }
  const near = { ...original, lat: original.lat + 0.1 }
  const raw = exactPlace('东京 @ 35.6762, 139.6503')!
  assert.equal(raw.name, '东京')
  assert.equal(exactPlace('Ｈｏｍｅ ＠ ３１．２３，１２１．４７')?.name, 'Ｈｏｍｅ')
  const coords = exactPlace('1, 2')!
  setLanguage('en')
  assert.deepEqual(displayPlace(nick), { ...nick, country: 'Japan' })
  assert.equal(displayPlace(explicit).name, '东京')
  assert.equal(displayPlace(near).name, '东京')
  assert.deepEqual(displayPlace(raw), raw)
  assert.equal(displayPlace(coords).detail, 'Custom coordinates')
  assert.equal(exactPlace('1, 2')?.detail, 'Custom coordinates')
  assert.equal(displayPlace(original).name, 'Tokyo')
  assert.equal(original.name, '东京')
  const typed = exactPlace('SFO')!
  typed.name = 'A family label'
  assert.equal(exactPlace('SFO')?.name, 'San Francisco International Airport')
  setLanguage('zh')
  assert.equal(displayPlace(typed).name, 'A family label')
})

test('English uses Photon’s English names only on explicit search and keeps unknown street text', async (t) => {
  setLanguage('en')
  const fetch = t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
    assert.equal(url.searchParams.get('lang'), 'en')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.referrerPolicy, 'no-referrer')
    return Response.json({
      features: [
        {
          geometry: { coordinates: [121.4953, 31.2419] },
          properties: {
            countrycode: 'cn',
            city: 'Shanghai',
            street: 'Century Avenue',
            housenumber: '1',
            name: 'Oriental Pearl Tower',
          },
        },
        {
          geometry: { coordinates: [121.48, 31.22] },
          properties: { countrycode: 'CN', city: 'Shanghai', street: '自定义街道', housenumber: '12' },
        },
      ],
    })
  })
  localPlaces('上海市浦东新区世纪大道1号')
  exactPlace('上海市浦东新区世纪大道1号')
  await searchAddress('My pin @ 31, 122')
  await assert.rejects(searchAddress('My pin @ 93, 181'), /latitude/)
  await assert.rejects(searchAddress('https://maps.example.org/short'), /link/)
  assert.equal(fetch.mock.callCount(), 0)
  const [tower, street] = await searchAddress('上海市浦东新区世纪大道1号')
  assert.equal(fetch.mock.callCount(), 1)
  assert.equal(tower.name, 'Oriental Pearl Tower')
  assert.equal(tower.country, 'China')
  assert.equal(tower.detail, '1 Century Avenue · Shanghai')
  assert.equal(street.name, '自定义街道12号')
  fetch.mock.mockImplementation(async () => new Response(null, { status: 429 }))
  await assert.rejects(searchAddress('City Hall'), /Too many searches/)
  fetch.mock.mockImplementation(async () => new Response(null, { status: 503 }))
  await assert.rejects(searchAddress('City Hall'), /Check your connection/)
})

test('Nara and Nara Park resolve to distinct locations while keeping the deer artwork', () => {
  for (const language of ['zh', 'en'] as const) {
    setLanguage(language)
    for (const query of ['奈良市', 'Nara', 'Nara City']) {
      const city = exactPlace(query)!
      assert.equal(city.name, language === 'en' ? 'Nara' : '奈良')
      assert.deepEqual([city.lat, city.lon, city.sticker], [34.68, 135.8, 'nara.webp'])
      assert.deepEqual(city, localPlaces(query)[0])
    }
    for (const query of ['奈良公园', '奈良公園', 'Nara Park', 'Nara Deer Park']) {
      const park = exactPlace(query)!
      assert.equal(park.name, language === 'en' ? 'Nara Park' : '奈良公园')
      assert.deepEqual([park.lat, park.lon, park.sticker], [34.685011, 135.842994, 'nara.webp'])
      assert.deepEqual(park, localPlaces(query)[0])
    }
  }
  // A previously saved catalog marker keeps its position even after the two places split.
  const old = { name: '奈良', lat: 34.69, lon: 135.84, country: '日本', sticker: 'nara.webp' }
  assert.deepEqual(displayPlace(old), { ...old, name: 'Nara', country: 'Japan' })
})
