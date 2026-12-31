import {
  AudioBufferSource,
  BlobSource,
  canEncodeAudio,
  canEncodeVideo,
  CanvasSource,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  getFirstEncodableVideoCodec,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  StreamTarget,
  WEBM,
  WebMOutputFormat,
} from 'mediabunny'
import type { EncodedPacket, StreamTargetChunk, VideoCodec } from 'mediabunny'
import { tr } from '../i18n'
import { audioChunkSeconds, renderAudioChunk, sampleRate, type VideoAudio } from './audio'

export { scheduleAudio, type VideoAudio } from './audio'

type Extension = 'mp4' | 'webm'
type Backend = { codec: VideoCodec; extension: Extension } | { mime: string; extension: Extension }

export interface VideoOptions {
  width: number
  height: number
  fps: number
  duration: number // Seconds
  audio?: VideoAudio
  draw: (ctx: CanvasRenderingContext2D, seconds: number) => void
  onProgress?: (fraction: number) => void
  signal?: AbortSignal
}

const audioQuality = new Quality({ bitrate: 160_000 })

// 7 Mbps at 1080p, ~3.7 Mbps at 720p. Leave proportionally more detail for small map labels.
function videoBitrate(width: number, height: number) {
  return Math.max(400_000, Math.round(7_000_000 * ((width * height) / (1920 * 1080)) ** 0.8))
}

// Keep the compressed movie in browser-managed Blob parts. Only the current chunks
// need JS buffers, even when the muxer goes back to write the final seek index.
function blobTarget() {
  const parts: Blob[] = []
  let size = 0
  const target = new StreamTarget(
    new WritableStream<StreamTargetChunk>({
      write({ position, data }) {
        const end = position + data.byteLength
        if (position < size) {
          const prior = new Blob(parts)
          parts.length = 0
          parts.push(prior.slice(0, position), new Blob([data]), prior.slice(end))
        } else {
          if (position > size) parts.push(new Blob([new Uint8Array(position - size)]))
          parts.push(new Blob([data]))
        }
        size = Math.max(size, end)
      },
    }),
    { chunked: true, chunkSize: 4 * 1024 * 1024 }
  )
  return { target, file: (type: string) => new Blob(parts, { type }) }
}

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted)
    throw signal.reason ?? new DOMException(tr('已取消导出', 'Export canceled'), 'AbortError')
}

async function chooseEncoder(
  width: number,
  height: number,
  fps: number,
  withAudio: boolean
): Promise<Backend | null> {
  const video = {
    width,
    height,
    frameRate: fps,
    quality: new Quality({ bitrate: videoBitrate(width, height) }),
  }
  const audio = { numberOfChannels: 2, sampleRate, quality: audioQuality }
  if (withAudio && typeof OfflineAudioContext === 'undefined') return null
  if ((await canEncodeVideo('avc', video)) && (!withAudio || (await canEncodeAudio('aac', audio)))) {
    return { codec: 'avc', extension: 'mp4' }
  }
  const codec = await getFirstEncodableVideoCodec(['vp9', 'vp8'], video)
  if (codec && (!withAudio || (await canEncodeAudio('opus', audio)))) {
    return { codec, extension: 'webm' }
  }

  if (withAudio || typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream)
    return null
  const mime = ['video/mp4;codecs=avc1.42E028', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm'].find(
    (type) => MediaRecorder.isTypeSupported(type)
  )
  return mime ? { mime, extension: mime.startsWith('video/mp4') ? 'mp4' : 'webm' } : null
}

/** Probe with the actual output dimensions. Some devices only encode H.264 up to 720p. */
export async function preferredVideoFormat(width: number, height: number, fps = 30, withAudio = false) {
  return (await chooseEncoder(width, height, fps, withAudio))?.extension ?? null
}

export async function encodeVideo(options: VideoOptions): Promise<{ blob: Blob; extension: Extension }> {
  const { width, height, fps, duration, signal, onProgress } = options
  checkAbort(signal)
  if (
    ![width, height].every((n) => Number.isInteger(n) && n > 0 && n % 2 === 0) ||
    ![fps, duration].every((n) => Number.isFinite(n) && n > 0)
  ) {
    throw new Error(
      tr(
        '请使用偶数宽高、正数帧率和有效的视频时长。',
        'Use even numbers for width and height, a positive frame rate, and a valid video duration.'
      )
    )
  }

  const backend = await chooseEncoder(width, height, fps, Boolean(options.audio))
  checkAbort(signal)
  if (!backend && options.audio)
    throw new Error(
      tr(
        '当前浏览器无法导出带声音的视频，请换用新版 Chrome 或移除音频。',
        'This browser cannot export video with sound. Try the latest Chrome or remove the audio.'
      )
    )
  if (!backend)
    throw new Error(
      tr(
        '当前浏览器无法导出视频，请换用新版 Chrome 或 Safari。',
        'This browser cannot export video. Try the latest Chrome or Safari.'
      )
    )

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx)
    throw new Error(
      tr('无法创建视频画布，请降低分辨率后重试。', 'Could not create the video canvas. Try a lower resolution.')
    )
  const draw = (time: number) => {
    ctx.save()
    ctx.beginPath()
    options.draw(ctx, time)
    ctx.restore()
  }
  try {
    onProgress?.(0)
    const blob =
      'codec' in backend
        ? await encodeFrames(canvas, { ...options, draw }, backend.codec)
        : await recordStream(canvas, { ...options, draw }, backend.mime)
    checkAbort(signal)
    if (!blob.size)
      throw new Error(
        tr(
          '视频文件为空，请降低分辨率或更换浏览器后重试。',
          'The video file is empty. Try a lower resolution or a different browser.'
        )
      )
    onProgress?.(1)
    return { blob, extension: backend.extension }
  } finally {
    // Free the canvas backing store immediately, especially on iOS.
    canvas.width = canvas.height = 0
  }
}

type RenderJob = Omit<VideoOptions, 'draw'> & { draw: (seconds: number) => void }

async function encodeFrames(canvas: HTMLCanvasElement, job: RenderJob, codec: VideoCodec) {
  const { fps, duration, audio, draw, onProgress, signal } = job
  const frames = Math.max(1, Math.round(duration * fps))
  const length = frames / fps
  const { target, file } = blobTarget()
  // Reserving the index up front makes MP4 seekable without buffering a second copy.
  const format = codec === 'avc' ? new Mp4OutputFormat({ fastStart: 'reserve' }) : new WebMOutputFormat()
  const output = new Output({ format, target })
  const quality = new Quality({ bitrate: videoBitrate(canvas.width, canvas.height) })
  const source = new CanvasSource(canvas, { codec, quality })
  output.addVideoTrack(source, { frameRate: fps, maximumPacketCount: frames })
  const track =
    audio && new AudioBufferSource({ codec: codec === 'avc' ? 'aac' : 'opus', quality: audioQuality })
  // AAC normally emits 1024 samples per packet. Reserve room for codec padding.
  if (track) output.addAudioTrack(track, { maximumPacketCount: Math.ceil((length * sampleRate) / 960) + 4 })
  try {
    await output.start()
    let lastUpdate = performance.now()
    let nextAudio = 0
    for (let index = 0; index < frames; index++) {
      // Cancel between writes. Closing an encoder while add() awaits its dequeue event
      // can leave the last frame (and the export promise) pending in Firefox.
      checkAbort(signal)
      const time = index / fps
      if (audio && track && time >= nextAudio) {
        const chunk = await renderAudioChunk(audio, length, nextAudio)
        checkAbort(signal)
        await track.add(chunk)
        checkAbort(signal)
        nextAudio += audioChunkSeconds
      }
      draw(time)
      checkAbort(signal)
      // Await backpressure. Only compressed packets accumulate, never a list of rendered frames.
      await source.add(time, 1 / fps)
      if (performance.now() - lastUpdate >= 40) {
        onProgress?.((index + 1) / (frames + 1))
        // Resolve pending clicks and repaint even when drawing finishes in a chain of microtasks.
        await new Promise((resolve) => setTimeout(resolve, 0))
        lastUpdate = performance.now()
      }
    }
    checkAbort(signal)
    await output.finalize()
    return file(format.mimeType)
  } catch (error) {
    await output.cancel()
    checkAbort(signal)
    throw error
  }
}

// Older browsers with no usable WebCodecs encoder can still record the canvas in real time.
async function recordStream(canvas: HTMLCanvasElement, job: RenderJob, mime: string) {
  const { fps, duration, draw, onProgress, signal } = job
  const stream = canvas.captureStream(fps)
  let timer: number | undefined
  let recorder: MediaRecorder | undefined
  try {
    const capture = (recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: videoBitrate(canvas.width, canvas.height),
    }))
    const chunks: Blob[] = []
    await new Promise<void>((resolve, reject) => {
      capture.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data)
      }
      const interrupted = () =>
        reject(
          new Error(
            tr(
              '浏览器中断了录制，请降低分辨率后重试。',
              'The browser interrupted recording. Try a lower resolution.'
            )
          )
        )
      capture.onstop = capture.onerror = interrupted
      capture.start(1000)
      const start = performance.now()
      const tick = () => {
        try {
          checkAbort(signal)
          if (document.hidden)
            throw new Error(
              tr(
                '当前浏览器需要实时录制，请保持页面在前台并重试。',
                'This browser records in real time. Keep this tab active and try again.'
              )
            )
          const elapsed = (performance.now() - start) / 1000
          if (elapsed >= duration) {
            capture.onstop = () => resolve()
            return capture.stop()
          }
          const frame = Math.floor(elapsed * fps)
          draw(frame / fps)
          onProgress?.(elapsed / duration)
          const next = start + Math.min(duration, (frame + 1) / fps) * 1000
          timer = window.setTimeout(tick, Math.ceil(next - performance.now()))
        } catch (error) {
          reject(error)
        }
      }
      tick()
    })
    const blob = new Blob(chunks, { type: mime.split(';')[0] })
    return blob.type === 'video/webm' && blob.size ? indexRecording(blob, duration, signal) : blob
  } finally {
    clearTimeout(timer)
    if (recorder?.state === 'recording') recorder.stop()
    stream.getTracks().forEach((track) => track.stop())
  }
}

// MediaRecorder can emit a live WebM with no duration or seek index. Repack its
// original packets so the downloaded recording is scrubbable, without a transcode.
async function indexRecording(blob: Blob, duration: number, signal?: AbortSignal) {
  const input = new Input({ formats: [WEBM], source: new BlobSource(blob) })
  const { target, file } = blobTarget()
  const output = new Output({ format: new WebMOutputFormat(), target })
  try {
    const track = await input.getPrimaryVideoTrack()
    const codec = await track?.getCodec()
    const decoderConfig = await track?.getDecoderConfig()
    if (!track || !codec || !decoderConfig) return blob
    const source = new EncodedVideoPacketSource(codec)
    output.addVideoTrack(source)
    await output.start()
    let last: EncodedPacket | undefined
    for await (const packet of new EncodedPacketSink(track).packets()) {
      checkAbort(signal)
      if (last) await source.add(last, { decoderConfig })
      last = packet
    }
    if (!last)
      throw new Error(
        tr('视频文件为空，请降低分辨率后重试。', 'The video file is empty. Try a lower resolution.')
      )
    const tail = last.clone({ duration: Math.max(0, duration - last.timestamp) })
    await source.add(tail, { decoderConfig })
    await output.finalize()
    return file(blob.type)
  } finally {
    input.dispose()
    if (output.state !== 'finalized') await output.cancel()
  }
}
