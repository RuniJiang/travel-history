export interface VideoAudio {
  buffer: AudioBuffer
  volume: number // 0 to 1
  start?: number // Seconds into the local track at the start of the video
}

/** Shared by preview (including seeks) and offline rendering. Stop the returned node to pause. */
export function scheduleAudio(
  context: BaseAudioContext,
  audio: VideoAudio,
  duration: number,
  position = 0
): AudioBufferSourceNode | null {
  const remaining = duration - position
  if (remaining <= 0) return null

  const source = context.createBufferSource()
  source.buffer = audio.buffer
  source.loop = true
  const gain = context.createGain()
  source.connect(gain)
  gain.connect(context.destination)
  source.addEventListener(
    'ended',
    () => {
      source.disconnect()
      gain.disconnect()
    },
    { once: true }
  )

  const now = context.currentTime
  const level = Math.min(1, Math.max(0, audio.volume))
  const fade = Math.min(1.5, duration * 0.2)
  gain.gain.setValueAtTime(level * Math.min(1, remaining / fade), now)
  if (remaining > fade) gain.gain.setValueAtTime(level, now + remaining - fade)
  gain.gain.linearRampToValueAtTime(0, now + remaining)
  const offset = (Math.max(0, audio.start ?? 0) + position) % audio.buffer.duration
  source.start(now, offset, remaining)
  return source
}

export const sampleRate = 48_000
export const audioChunkSeconds = 4

/** Let Web Audio resample and downmix to stereo. Each chunk uses at most 1.5 MiB of PCM. */
export async function renderAudioChunk(audio: VideoAudio, duration: number, position: number) {
  const length = Math.round(Math.min(audioChunkSeconds, duration - position) * sampleRate)
  const context = new OfflineAudioContext(2, length, sampleRate)
  scheduleAudio(context, audio, duration, position)
  return context.startRendering()
}
