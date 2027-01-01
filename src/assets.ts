import places from '../data/destinations.json'
import { isStationary, modeLabel, modes, transports, type Leg, type Project } from './model'
import { tr } from './i18n'
import { indexSticker } from './stickerNames'
import suitcase from './art/case.svg'
const paths = import.meta.glob<string>('./art/{wishes,vehicles,extra}/*.webp', {
  eager: true,
  import: 'default',
})
export const assets: Record<string, string> = Object.fromEntries(
  Object.entries(paths).map(([path, url]) => [path.split('/').at(-1), url])
)
assets['suitcase.webp'] ??= suitcase

export const wishes = places
export const landmarks = places.flatMap((place) =>
  place.items.map((t) => ({
    art: t.art.split('/').at(-1)!,
    name: t.name,
    place: place.name,
    region: place.region,
  }))
)
const extras = [
  ['peaks', '雪山', '山峰', '自然'],
  ['tent', '露营', '帐篷', '自然'],
  ['forest', '松林', '森林', '自然'],
  ['trail-sign', '指路牌', '路牌', '自然'],
  ['camera', '胶片相机', '拍照', '旅行'],
  ['heart', '爱心', '心', '旅行'],
  ['sun', '小太阳', '好天气', '自然'],
  ['coffee', '咖啡', '拿铁', '旅行'],
  ['shanghai', '东方明珠', '上海', '中国'],
  ['kyoto', '鸟居', '京都', '日本'],
  ['osaka', '章鱼烧', '大阪', '日本'],
  ['tokyo', '东京塔', '东京', '日本'],
  ['seattle', '太空针塔', '西雅图', '美国'],
  ['los-angeles', '棕榈海岸', '洛杉矶', '美国'],
  ['singapore', '鱼尾狮', '新加坡', '新加坡'],
  ['suitcase', '行李箱', '出发', '旅行'],
  ['home', '家', '居住地', '旅行'],
  ['space-needle', '樱花与太空针塔', '太空针塔', '西雅图'],
  ['great-wheel', '摩天轮', '西雅图摩天轮', '美国'],
  ['sakura', '樱花', '樱花', '自然'],
  ['pike-place', '派克市场', '派克市场', '西雅图'],
  ['rainier', '雷尼尔山', '雷尼尔山国家公园', '美国'],
  ['ferry', '汽车渡轮', '班布里奇岛码头', '交通'],
  ['xiaoruo', '七彩小箬村', '小箬村', '浙江温岭'],
  ['shenxianju', '如意桥', '神仙居', '浙江仙居'],
  ['changyu', '长屿硐天', '长屿硐天', '浙江温岭'],
  ['zhongnan', '终南山', '终南山', '西安'],
  ['joshua-tree', '约书亚树', '约书亚树国家公园', '美国'],
  ['rollercoaster', '过山车', '六旗魔术山', '洛杉矶'],
  ['starlight', '海岸星光号', '美铁', '交通'],
  ['jet', '红蓝客机', '飞机', '交通'],
  ['flight-cancelled', '航班取消', '折返', '旅行'],
  ['wenling', '渔舟', '温岭', '浙江台州'],
  ['hangzhou', '西湖', '杭州', '中国'],
  ['bellevue', '贝尔维尤', 'Bellevue', '美国'],
  ['bainbridge', '岛上灯塔', '班布里奇岛', '美国'],
  ['boston', '波士顿', '波士顿', '美国'],
  ['houston', '休斯顿', '休斯顿', '美国'],
].map(([id, name, place, region]) => ({ art: id + '.webp', name, place, region }))
export const stickers = [...extras, ...landmarks].filter((a) => assets[a.art])

// Keep the map's source data intact. Only the picker includes transport icons,
// and the ferry, home and camera already have entries in the extras catalog.
const vehicles = transports.filter((mode) => !isStationary(mode) && mode !== 'ferry')
const modeByArt = new Map(vehicles.map((mode) => [mode + '.webp', mode]))
export const stickerChoices = [
  ...stickers,
  ...vehicles.map((mode) => ({ art: mode + '.webp', name: modes[mode], region: '交通', place: '' })),
].map(indexSticker)
const byArt = new Map(stickerChoices.map((s) => [s.art, s]))

export function stickerName(art: string) {
  if (art.startsWith('data:')) return tr('地点贴纸', 'Custom sticker')
  const key = art.split('/').at(-1)!
  const mode = modeByArt.get(key)
  if (mode) return modeLabel(mode)
  const item = byArt.get(key)
  return item ? tr(item.name, item.english.name) : tr('地点贴纸', 'Place sticker')
}

export const artFor = (s?: string) =>
  s?.startsWith('data:image/') ? s : (s && assets[s]) || assets['suitcase.webp']
export const vehicle = (mode: string) => assets[(mode === 'stay' ? 'camera' : mode) + '.webp'] || suitcase
export const stickerFor = (place: { sticker?: string; name: string }) =>
  place.sticker ?? extras.find((a) => a.place === place.name)?.art
export const legSticker = (leg: Pick<Leg, 'mode' | 'sticker' | 'to'>) =>
  leg.sticker ?? (leg.mode === 'home' ? 'home.webp' : stickerFor(leg.to))
export const loaded = new Map<string, HTMLImageElement>()
const loading = new Map<string, Promise<void>>()
function load(key: string) {
  if (loaded.has(key)) return Promise.resolve()
  if (loading.has(key)) return loading.get(key)!
  const img = new Image()
  img.src = artFor(key)
  const task = img
    .decode()
    .then(() => {
      loaded.set(key, img)
    })
    .finally(() => loading.delete(key))
  loading.set(key, task)
  return task
}
export async function prepare(p: Project) {
  const custom = [
    ...p.legs.flatMap((l) => [...l.photos, l.sticker, l.from.sticker, l.to.sticker]),
    ...p.decorations.map((d) => d.art),
  ].filter((s): s is string => Boolean(s && s.startsWith('data:image/')))
  for (const key of loaded.keys()) {
    if (key.startsWith('data:') && !custom.includes(key)) loaded.delete(key)
  }
  const [images] = await Promise.all([
    Promise.allSettled([...new Set(custom)].map(load)),
    ...Object.keys(assets).map(load),
    document.fonts.load('700 32px Caveat'),
    document.fonts.load('800 18px Nunito'),
    document.fonts.load('600 32px Journal', '旅行足迹'),
  ])
  return images.filter((i) => i.status === 'rejected').length
}
