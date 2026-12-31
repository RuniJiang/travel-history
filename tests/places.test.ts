import assert from 'node:assert/strict'
import { test } from 'node:test'
import catalog from '../data/destinations.json'
import { exactPlace, localPlaces, searchAddress } from '../src/geo'
import { airportNames, stops } from '../src/geo/aliases'
import airports from '../src/geo/airports.json'
import cities from '../src/geo/cities.json'
import { validCoords } from '../src/geo/point'

test('local names, aliases, regions and airport codes are ranked before partial matches', () => {
  for (const [q, name] of [
    ['旧金山市', '旧金山'],
    ['San Francisco, CA, USA', '旧金山'],
    ['三藩市', '旧金山'],
    ['SFO', '旧金山国际机场'],
    ['sfo机场', '旧金山国际机场'],
    ['pvg', '上海浦东国际机场'],
    ['HND', '东京羽田机场'],
    ['NRT', '东京成田国际机场'],
    ['LAX', '洛杉矶国际机场'],
    ['San Jose', '圣何塞'],
    ['山景城', '山景城'],
    ['Palo Alto', '帕洛阿尔托'],
    ['東京都', '东京'],
    ['東京駅', '东京站'],
    ['日本京都市', '京都'],
    ['Kyōto', '京都'],
    ['上海市虹桥站', '上海虹桥站'],
    ['广东省深圳市', '深圳'],
    ['大理', '大理'],
    ['Xi’an', '西安'],
    ['Suzhou', '苏州'],
    ['Zürich', '苏黎世'],
    ['NYC', '纽约'],
    ['Seattle', '西雅图'],
    ['LA', '洛杉矶'],
    ['Paris, France', '巴黎'],
    ['São Paulo', '圣保罗'],
  ])
    assert.equal(localPlaces(q)[0]?.name, name, q)
  assert.ok(localPlaces('s').length <= 8)
  assert.deepEqual(localPlaces('  '), [])
  assert.equal(localPlaces('SFO')[0].sticker, 'san-francisco.webp')
  assert.equal(localPlaces('HND')[0].sticker, 'tokyo.webp')
  assert.equal(localPlaces('上海虹桥站')[0].sticker, 'shanghai.webp')
  assert.equal(localPlaces('Space Needle')[0].sticker, 'space-needle.webp')
  assert.notEqual(localPlaces('上海')[0].lat, localPlaces('PVG')[0].lat)
  assert.deepEqual(
    localPlaces('London')
      .slice(0, 2)
      .map((p) => p.country),
    ['英国', '加拿大']
  )
  localPlaces('北京')[0].name = '自定义'
  assert.equal(localPlaces('北京')[0].name, '北京')
})

test('all original sticker destinations, local stops and generated coordinates are usable', () => {
  for (const dest of catalog) {
    const matches = localPlaces(dest.name)
    assert.ok(
      matches.some((m) => m.sticker === dest.items[0].art.split('/').pop()),
      dest.name
    )
  }
  for (const [name, , , lat] of stops)
    assert.ok(
      localPlaces(name).some((m) => m.lat === lat),
      name
    )
  const codes = new Set(airports.map(([code]) => code))
  for (const code of Object.keys(airportNames)) assert.ok(codes.has(code), code)
  for (const [name, , , lat, lon] of [...cities, ...airports]) {
    assert.ok(validCoords(Number(lat), Number(lon)), name.toString())
  }
})

test('pasted routes only auto-resolve exact names, region qualifiers, coordinates and IATA codes', () => {
  for (const q of [
    '纽约',
    'New York, NY',
    'Japan Tokyo',
    '京都市',
    'SFO',
    'San Francisco CA USA',
    '东京羽田机场 (HND)',
    'Tokyo (HND)',
    '旧金山（SFO）',
    '公园 @ 1, 2',
  ]) {
    assert.deepEqual(exactPlace(q), localPlaces(q)[0], q)
    assert.ok(exactPlace(q), q)
  }
  for (const q of ['旧金', 'San F', '日本', 'Iceland', 'Finland', '18 Mystery Drive', ''])
    assert.equal(exactPlace(q), undefined, q)
  for (const [code] of airports)
    assert.ok(exactPlace(String(code))?.detail?.startsWith(String(code)), String(code))
})

test('typing, private coordinates, malformed points and map links never go online', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('unexpected request')
  })
  for (const text of ['旧', '旧金山', '1 Dr Carlton B Goodlett Pl San Francisco', '90.1,180', '-1, -181'])
    localPlaces(text)
  assert.deepEqual(localPlaces('91, 20'), [])
  assert.deepEqual(localPlaces('-90, 180')[0], { lat: -90, lon: 180, name: '-90, 180', detail: '自定义坐标' })
  assert.deepEqual(localPlaces('家 @ 37.7，−122.4')[0], {
    lat: 37.7,
    lon: -122.4,
    name: '家',
    detail: '37.7, -122.4',
  })
  assert.equal((await searchAddress('37.7° N, 122.4° W'))[0].lon, -122.4)
  assert.equal(localPlaces('https://maps.example.org/?q=31.2,121.4')[0]?.lat, 31.2)
  assert.equal(localPlaces('https://maps.example.org/place/@11,22,7z/data=!3d33!4d44')[0]?.lon, 44)
  await assert.rejects(searchAddress('家 @ 91, 20'), /纬度/)
  await assert.rejects(searchAddress('https://maps.example.org/shortlink'), /链接/)
  assert.equal(request.mock.callCount(), 0)
})

test('explicit lookup segments Chinese addresses, filters malformed hits and ranks house numbers', async (t) => {
  const feature = (name: string, house: string) => ({
    geometry: { coordinates: [121.4953, 31.2419] },
    properties: {
      countrycode: 'CN',
      city: '上海市',
      state: '上海市',
      street: '世纪大道',
      name,
      housenumber: house,
    },
  })
  let seen: URL | undefined
  let init: RequestInit | undefined
  t.mock.method(globalThis, 'fetch', async (url: URL, opts: RequestInit) => {
    seen = url
    init = opts
    return Response.json({
      features: [
        null,
        {},
        { geometry: { coordinates: [1, 123] } },
        feature('其他', '100号'),
        feature('东方明珠', '1'),
        feature('东方明珠', '1'),
      ],
    })
  })
  const results = await searchAddress('上海市浦东新区世纪大道1号')
  assert.equal(seen?.hostname, 'photon.komoot.io')
  assert.equal(seen?.searchParams.get('q'), '上海市 浦东新区 世纪大道 1号')
  assert.equal(seen?.searchParams.get('lang'), 'default')
  assert.equal(init?.credentials, 'omit')
  assert.equal(init?.referrerPolicy, 'no-referrer')
  assert.equal(results.length, 2)
  assert.deepEqual(results[0], {
    name: '东方明珠',
    lat: 31.2419,
    lon: 121.4953,
    country: '中国',
    detail: '世纪大道1号 · 上海市',
  })
})

test('an English street without a POI keeps its house number, and no result stays empty', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      features: [
        {
          geometry: { coordinates: [-122.4, 37.7] },
          properties: { street: 'Market Street', housenumber: '1', city: 'San Francisco', countrycode: 'US' },
        },
      ],
    })
  )
  assert.equal((await searchAddress('1 Market Street San Francisco'))[0].name, '1 Market Street')
  fetchMock.mock.mockImplementation(async () => Response.json({ features: [] }))
  assert.deepEqual(await searchAddress('Unknown Place'), [])
})

test('network failures, rate limits and caller cancellations are distinct', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 429 }))
  await assert.rejects(searchAddress('Tower'), /频繁/)
  fetchMock.mock.mockImplementation(async () => new Response(null, { status: 503 }))
  await assert.rejects(searchAddress('Tower'), /检查网络/)
  const abort = new AbortController()
  abort.abort()
  await assert.rejects(searchAddress('Tower', abort.signal), { name: 'AbortError' })
  assert.equal(fetchMock.mock.callCount(), 2)
})
