// 从可编辑矢量图生成带有纸纹、手绘轮廓和白边的透明贴纸。
import { Resvg } from '@resvg/resvg-js'
import sharp from 'sharp'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const width = 1200, height = 1040, scale = 4
const border = 6.7 * scale
const outputWidth = 480
const filter = process.argv[2]?.replace(/\.svg$/i, '')

function makeRandom(name) {
  let seed = name.split('').reduce((n, l) => Math.imul(n, 31) + l.charCodeAt(0), 7)
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// 固定每张贴纸的随机种子。文件名不变时，重复生成得到相同的笔触。
function noise(random) {
  const values = Float32Array.from({length: 256 * 256}, () => random() * 2 - 1)
  const n = (x, y) => values[(x & 255) + ((y & 255) << 8)]
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y)
    const i = x - X, j = y - Y, u = i * i * (3 - 2 * i), v = j * j * (3 - 2 * j)
    return (1 - v) * (n(X, Y)*(1 - u) + n(X + 1, Y)*u) +
      v * (n(X, Y + 1)*(1 - u) + n(X + 1, Y + 1)*u)
  }
}

function wobble(n, u, v) {
  return scale * (0.61 * n(u / 14, v / 14) + 0.25 * n(u / 4, v / 4) + 0.051 * n(u / 0.9, v / 0.9))
}

async function render(name, svg, out) {
  const random = makeRandom(name)
  const n1 = noise(random), n2 = noise(random)
  const image = new Resvg(svg, {
    fitTo: {mode: 'width', value: width},
    font: {loadSystemFonts: false}
  }).render()
  if (image.width !== width || image.height !== height) {
    throw new Error(name + ' 的画布比例应为 300 × 260，请沿用示例 SVG 的画布。')
  }
  const pixels = image.pixels
  const rgba = new Uint8Array(width * height * 4)
  const distance = new Float32Array(width * height).fill(10000)
  let x0 = width, y0 = height, x1 = 0, y1 = 0

  // 以多种尺度扰动边缘，并在印刷面上加入细颗粒。
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const u = x / scale, v = y / scale
    const X = Math.round(x + wobble(n1, u, v)), Y = Math.round(y + wobble(n2, u, v))
    if (X < 0 || X >= width || Y < 0 || Y >= height) continue
    const i = x + y * width, j = 4 * (X + Y * width), a = pixels[j + 3] / 255
    if (!a) continue
    const grain = random() * 9.2 - 4.6 + n1(u/4, v/4)*3.1 + n2(u/22, v/22)*4 + random()*3 - 1.5
    for (let c = 0; c < 3; c++) {
      const value = Math.round(pixels[j + c] + (1 - a) * 255 + grain)
      rgba[4 * i + c] = Math.min(255, Math.max(0, value))
    }
    rgba[4 * i + 3] = 255
    if (a > .27) {
      distance[i] = 0
      x0 = Math.min(x, x0)
      x1 = Math.max(x, x1)
      y0 = Math.min(y, y0)
      y1 = Math.max(y, y1)
    }
  }
  if (x0 > x1 || y0 > y1) throw new Error(name + ' 没有可见图案。')
  const padding = Math.ceil(border + 2 * scale)
  x0 -= padding
  y0 -= padding
  x1 += padding
  y1 += padding
  if (x0 < 2 || y0 < 2 || x1 >= width - 2 || y1 >= height - 2) {
    throw new Error(name + ' 离边缘太近，请在画布四周至少留出 12 个单位。')
  }

  // 双向距离扫描为贴纸生成随轮廓变化的白边。
  const d = distance, w = width, sq = Math.SQRT2
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = x + y * w
    d[i] = Math.min(d[i], d[i-1]+1, d[i-w]+1, d[i-1-w]+sq, d[i+1-w]+sq)
  }
  for (let y = y1; y >= y0; y--) for (let x = x1; x >= x0; x--) {
    const i = x + y * w
    d[i] = Math.min(d[i], d[i+1]+1, d[i+w]+1, d[i+1+w]+sq, d[i-1+w]+sq)
    if (rgba[i*4 + 3] === 0 && d[i] <= border + n2(x/48, y/48)*scale*.44) {
      const v = Math.max(247, Math.min(255, Math.round(253 + random()*5 - 2.5)))
      rgba[4*i] = rgba[4*i+1] = rgba[4*i+2] = v
      rgba[4*i+3] = 255
    }
  }
  await sharp(rgba, {raw: {width, height, channels: 4}})
    .extract({left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1})
    .resize({width: outputWidth})
    .webp({quality: 96, effort: 5, smartSubsample: true})
    .toFile(out)
}

let completed = 0
for (const dir of ['vehicles', 'extra']) {
  const src = path.join(root, 'svg', dir), dst = path.join(root, 'rendered', dir)
  await fs.mkdir(dst, {recursive: true})
  for (const file of (await fs.readdir(src)).sort()) {
    if (!/\.svg$/i.test(file)) continue
    const name = path.parse(file).name
    if (filter && name !== filter) continue
    await render(name, await fs.readFile(path.join(src, file)), path.join(dst, name + '.webp'))
    console.log('✓', dir + '/' + name + '.webp')
    completed++
  }
}
if (!completed) {
  throw new Error('找不到相应的 SVG，请检查文件名。')
}
console.log('已在 rendered/ 生成 ' + completed + ' 张贴纸。')
