import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { test } from 'node:test'
import wishes from '../data/destinations.json'
import { englishSticker, indexSticker, stickerSearch } from '../src/stickerNames'

test('every bundled sticker has an English name and each landmark keeps its original pin', () => {
  const files = ['wishes', 'extra', 'vehicles'].flatMap((dir) =>
    readdirSync(new URL('../src/art/' + dir + '/', import.meta.url)).filter((file) => file.endsWith('.webp'))
  )
  assert.equal(files.length, new Set(files).size, 'Art filenames must be unique across folders')
  for (const file of files) {
    const english = englishSticker(file)
    assert.ok(english?.name && english.region, file)
    assert.doesNotMatch(Object.values(english).join(' '), /\p{Script=Han}/u, file)
  }
  for (const pin of wishes) {
    const place = englishSticker(pin.id)
    assert.ok(place?.place, pin.name)
    for (const item of pin.items) {
      const text = englishSticker(item.art)
      assert.equal(text?.place, place.place, item.art)
      assert.equal(text?.region, place.region, item.art)
    }
  }
  assert.equal(englishSticker('iceland')?.place, 'Strokkur')
  assert.equal(englishSticker('alaska.webp')?.place, 'Brooks Falls')
  assert.equal(englishSticker('wishes/paris-croissant.webp')?.name, 'Croissant')
  assert.equal(englishSticker('unknown.webp'), undefined)
  assert.equal(englishSticker('constructor'), undefined)
})

test('sticker search handles English, Chinese, accents and mixed-language terms without mutating source data', () => {
  const items = wishes.flatMap(({ name: place, region, items }) =>
    items.map(({ name, art }) => Object.freeze({ name, place, region, art: art.split('/').at(-1)! }))
  )
  const index = items.map(indexSticker)
  const find = (query: string) => {
    const matches = stickerSearch(query)
    return index.filter((s) => matches(s.search)).map((s) => s.art)
  }
  assert.deepEqual(find('paris'), ['paris.webp', 'paris-croissant.webp'])
  assert.deepEqual(find('France 可颂'), ['paris-croissant.webp'])
  assert.deepEqual(find('Paris铁塔'), ['paris.webp'])
  assert.deepEqual(find('意大利 Gondola'), ['venice.webp'])
  assert.deepEqual(find('golden Gate Bridge'), ['san-francisco.webp'])
  assert.deepEqual(find('ＧＯＬＤＥＮ 旧金山'), ['san-francisco.webp'])
  assert.deepEqual(find("Xi'an Terracotta"), ['xian.webp'])
  assert.deepEqual(find('quebec 糖浆'), ['quebec.webp'])
  assert.deepEqual(find('São Tomé'), ['sao-tome.webp'])
  assert.deepEqual(find('sao-tome.webp'), ['sao-tome.webp'])
  assert.deepEqual(find('no such sticker'), [])
  assert.equal(find('  ').length, items.length)
  assert.equal(index[0].name, '慕田峪长城')
  assert.equal(index[0].place, '北京')
})

test('transport actions and landmark aliases are available in either language', () => {
  for (const [art, name, region, place, ...queries] of [
    ['bike.webp', '骑行', '交通', '', 'Bike', 'cycling', '自行车', '交通 bicycle'],
    ['flight-cancelled.webp', '航班取消', '旅行', '折返', 'canceled flight', 'cancelled', '航班取消'],
    ['hangzhou.webp', '西湖', '中国', '杭州', '西湖 Hangzhou', 'Leifeng Pagoda', '雷峰塔'],
    ['bellevue.webp', '贝尔维尤', '美国', 'Bellevue', 'Bellevue 美国', 'Downtown Park', 'USA'],
  ]) {
    const entry = indexSticker({ art, name, region, place })
    for (const query of queries) assert.ok(stickerSearch(query)(entry.search), query)
  }
})
