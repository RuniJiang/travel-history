import assert from 'node:assert/strict'
import { test, afterEach } from 'node:test'
import { editorPath, getLanguage, languageFor, languageURL, setLanguage, tr } from '../src/i18n'
import {
  dateRange,
  demo,
  displayTitle,
  legHeading,
  legMileage,
  mileage,
  modeLabel,
  modeName,
  stats,
  transports,
} from '../src/model'
import { turnback } from '../src/turnback'

afterEach(() => setLanguage('zh'))

test('The English share link wins over a saved preference and both URLs reuse the original database', () => {
  const zh = new URL('https://example.com/travel')
  const en = new URL('https://example.com/travel/en')
  assert.equal(languageFor(zh), 'zh')
  assert.equal(languageFor(zh, 'en'), 'en')
  assert.equal(languageFor(en, 'zh'), 'en')
  assert.equal(languageFor(new URL('https://example.com/travel/en?lang=zh'), 'en'), 'zh')
  for (const path of [
    '/travel',
    '/travel/',
    '/travel/index.html',
    '/travel/en',
    '/travel/en/',
    '/travel/en/index.html',
  ]) {
    assert.equal(editorPath(path), '/travel')
  }
  for (const path of [
    '/my-travel',
    '/travel/english',
    '/travel/en/home',
    '/travel-2026.html',
    '/personal/travel/en',
  ]) {
    assert.equal(editorPath(path), path)
  }
  assert.equal(languageURL(zh, 'en').href, en.href)
  assert.equal(languageURL(en, 'zh').href, zh.href)
  const query = new URL('https://example.com/travel/?lang=zh&src=family#editor')
  assert.equal(languageURL(query, 'en').href, 'https://example.com/travel/en?src=family#editor')
  assert.equal(query.searchParams.get('lang'), 'zh')
  const offline = new URL('file:///Users/guest/Trip.html')
  assert.equal(languageFor(offline, null, 'en'), 'en')
  assert.equal(languageFor(offline, 'zh', 'en'), 'zh')
  const preview = new URL('http://localhost:4176/?x=1')
  assert.equal(languageURL(preview, 'en').href, 'http://localhost:4176/?x=1&lang=en')
})

test('Switching languages updates built-in names and captions without mutating any itinerary data or mileage', () => {
  const project = demo()
  const raw = JSON.stringify(project)
  const total = mileage(stats(project.legs).km)
  const leg = project.legs[0]
  assert.equal(getLanguage(), 'zh')
  assert.equal(legHeading(leg), '旧金山 → 东京')
  setLanguage('en')
  assert.equal(tr('中文', 'English'), 'English')
  assert.equal(displayTitle(project.title), '2026 Travel Journal')
  assert.equal(displayTitle(project.title, true), '2026 旅行手账')
  assert.equal(displayTitle('我的旅行 2026'), '我的旅行 2026')
  assert.deepEqual(project.legs.map(legHeading), [
    'San Francisco → Tokyo',
    'Tokyo → Kyoto',
    'Kyoto → Osaka',
    'Osaka → Shanghai',
    'Shanghai → Sydney',
  ])
  assert.equal(legMileage(leg), '8,275 km')
  assert.equal(mileage(stats(project.legs).km), total)
  assert.equal(legHeading({ ...leg, mode: 'stay' }), 'Tokyo')
  assert.equal(
    legHeading({ ...leg, to: leg.from, track: turnback(leg.from, leg.to) }),
    'Flight back to San Francisco'
  )
  assert.equal(modeName({ ...leg, variant: 'starlight', mode: 'train' }), 'Coast Starlight')
  assert.equal(modeName({ ...leg, transportName: '自定义航班' }), '自定义航班')
  assert.deepEqual(transports.map(modeLabel), [
    'Flight',
    'High-speed rail',
    'Drive',
    'Train',
    'Boat',
    'Ferry',
    'Bus',
    'Bike',
    'Hike',
    'Walk',
    'Check-in',
    'Home',
    'UFO',
  ])
  setLanguage('zh')
  assert.equal(displayTitle(project.title), '2026 旅行手账')
  assert.equal(legHeading(leg), '旧金山 → 东京')
  assert.equal(modeName(leg), '飞机')
  assert.equal(JSON.stringify(project), raw)
})

test('English date captions keep the local calendar date across time zones and year changes', () => {
  setLanguage('en')
  assert.equal(dateRange({ start: '2026-03-12', end: '2026-03-17' }), 'Mar 12–17')
  assert.equal(dateRange({ start: '2026-03-12', end: '2026-03-17' }, true), 'Mar 12–17, 2026')
  assert.equal(dateRange({ start: '2024-02-29', end: '2024-02-29' }), 'Feb 29')
  assert.equal(dateRange({ start: '2026-03-31', end: '2026-04-02' }), 'Mar 31 – Apr 2')
  assert.equal(dateRange({ start: '2026-12-31', end: '2027-01-02' }), 'Dec 31, 2026 – Jan 2, 2027')
})
