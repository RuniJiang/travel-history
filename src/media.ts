import { tr } from './i18n'
import type { Project } from './model'
import type { VideoAudio } from './video/audio'

export function dataURL(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () =>
      reject(Error(tr('无法读取文件，请重新选择。', 'Could not read the file. Select it again.')))
    r.readAsDataURL(file)
  })
}

export async function photo(file: File, side = 1440) {
  if (file.size > 40 * 1024 * 1024) throw Error(tr('请选择 40 MB 以内的照片。', 'Choose a photo up to 40 MB.'))
  if (!file.type.startsWith('image/') || file.type.includes('svg'))
    throw Error(tr('请选择 JPG、PNG 或 WebP 图片。', 'Choose a JPG, PNG, or WebP image.'))
  const img = new Image()
  const url = URL.createObjectURL(file)
  try {
    img.src = url
    await img.decode()
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(scale * img.naturalWidth))
    canvas.height = Math.max(1, Math.round(scale * img.naturalHeight))
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const rendered = canvas.toDataURL('image/webp', 0.87)
    if (!rendered.startsWith('data:image/')) throw Error()
    return rendered
  } catch {
    throw Error(
      tr(
        '浏览器无法打开这张照片，请换用 JPG、PNG 或 WebP。',
        'This browser could not open the photo. Try a JPG, PNG, or WebP image.'
      )
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}

let audioContext: AudioContext | undefined
let cache: { data: string; buffer: Promise<AudioBuffer> } | undefined
export function soundContext() {
  return (audioContext ??= new AudioContext())
}
export function decode(data: string) {
  if (cache?.data === data) return cache.buffer
  const buffer = fetch(data)
    .then((r) => r.arrayBuffer())
    .then((raw) => soundContext().decodeAudioData(raw))
  cache = { data, buffer }
  return buffer
}
export async function soundtrack(audio: Project['audio']): Promise<VideoAudio | undefined> {
  if (!audio || audio.volume === 0) return undefined
  const buffer = await decode(audio.data).catch(() => {
    throw Error(
      tr(
        '当前浏览器无法读取这段音频，请使用新版 Chrome、重新选择音频，或将音量调为 0 导出无声视频。',
        'This browser could not read the audio. Try the latest Chrome, choose another file, or set the volume to 0 to export a silent video.'
      )
    )
  })
  return { buffer, volume: audio.volume, start: audio.start }
}
