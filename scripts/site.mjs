// Produce the two public entry points from the generic build. Never bundle a saved project.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadEnv } from 'vite'

const template = readFileSync('dist/index.html', 'utf8')
const slot = '<script id="journey" type="application/json"></script>'
const marker = '<script type="module" crossorigin>'
if (
  template.split(slot).length !== 2 ||
  template.split(marker).length !== 2 ||
  template.includes('data-copy-from=')
) {
  throw new Error('Expected a clean generic build. Run npm run build and check the project slot.')
}
const env = loadEnv('production', process.cwd(), 'VITE_')
const target = new URL(env.VITE_EDITOR_URL || 'https://runi-jiang.com/travel')
if (
  !['https:', 'http:'].includes(target.protocol) ||
  target.search ||
  target.hash ||
  target.username ||
  target.password
)
  throw new Error('VITE_EDITOR_URL must be the public base URL of the editor.')
const site = target.href.replace(/\/+$/, '')
const entries = [
  {
    lang: 'zh-CN',
    path: '',
    locale: 'zh_CN',
    title: 'Travel History · 旅行视频手账',
    description: '在手绘地球上记录每一段旅程，选好交通工具，贴上照片，做成自己的旅行短片。',
    share: '输入日期、地点和交通方式，把你的足迹变成地图动画。加上照片、贴纸和音乐，在浏览器里导出旅行短片。',
    alt: '手绘地球上的示例路线，从旧金山飞往东京',
  },
  {
    lang: 'en',
    path: '/en',
    locale: 'en_US',
    title: 'Travel History · Travel Video Editor',
    description:
      'Turn your travels into a video on a hand-drawn globe. Add routes, photos and stickers, then download your movie.',
    share:
      'Map your route, add photos and stickers, and download your travel video. Start with a sample trip or make your own in the browser.',
    alt: 'A sample travel video showing a flight from San Francisco to Tokyo on a hand-drawn globe',
  },
]
for (const entry of entries) {
  const url = site + entry.path
  const metadata = [
    '<link rel="canonical" href="' + url + '" />',
    ...entries.map((e) => '<link rel="alternate" hreflang="' + e.lang + '" href="' + site + e.path + '" />'),
    '<link rel="alternate" hreflang="x-default" href="' + site + '" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:locale" content="' + entry.locale + '" />',
    '<meta property="og:title" content="' + entry.title + '" />',
    '<meta property="og:description" content="' + entry.share + '" />',
    '<meta property="og:url" content="' + url + '" />',
    '<meta property="og:image" content="' + url + '/cover.jpg" />',
    '<meta property="og:image:width" content="1280" />',
    '<meta property="og:image:height" content="720" />',
    '<meta property="og:image:alt" content="' + entry.alt + '" />',
    '<meta name="twitter:card" content="summary_large_image" />',
  ].join('\n    ')
  const html = template
    .replace(
      '<html lang="zh-CN">',
      '<html lang="' + entry.lang + '"' + (entry.lang === 'en' ? ' data-editor-language="en"' : '') + '>'
    )
    .replace(/<title>[^<]+<\/title>/, '<title>' + entry.title + '</title>')
    .replace(
      /<meta name="description" content="[^"]*" \/>/,
      '<meta name="description" content="' + entry.description + '" />'
    )
    .replace(marker, () => metadata + '\n    ' + marker)
  const dir = resolve('dist/travel' + entry.path)
  mkdirSync(dir, { recursive: true })
  writeFileSync(resolve(dir, 'index.html'), html)
}
