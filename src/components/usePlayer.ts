import { useEffect, useRef, useState } from 'react'
import { tr } from '../i18n'
import { clamp, type Project } from '../model'
import { soundContext, soundtrack } from '../media'
import { scheduleAudio } from '../video/audio'

export function usePlayer(duration: number, audio: Project['audio'], notify: (text: string) => void) {
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [reset, setReset] = useState(0)
  const current = useRef(0)
  const start = useRef(0)
  const loop = useRef(0)
  const signal = useRef(0)
  const sound = useRef<AudioBufferSourceNode | null>(null)
  function pause() {
    signal.current++
    cancelAnimationFrame(loop.current)
    sound.current?.stop()
    sound.current = null
    setPlaying(false)
  }
  const update = (s: number) => {
    current.current = s
    setTime(s)
  }
  function seek(s: number, limit = duration) {
    pause()
    setReset((r) => r + 1)
    update(clamp(s, 0, limit))
  }
  async function play(position = current.current) {
    if (!duration) return
    pause()
    const id = signal.current
    setReset((r) => r + 1)
    const from = position >= duration - 1 / 200 ? 0 : position
    if (audio?.volume) {
      try {
        await soundContext().resume()
        const a = await soundtrack(audio)
        if (id !== signal.current) return
        if (a) sound.current = scheduleAudio(soundContext(), a, duration, from)
      } catch {
        if (id !== signal.current) return
        notify(tr('音频无法读取，本次将静音预览。', 'Audio unavailable. This preview will play without sound.'))
      }
    }
    start.current = performance.now()
    update(from)
    setPlaying(true)
    const tick = (now: number) => {
      const t = clamp(from + (now - start.current) / 1000, 0, duration)
      if (t >= duration) {
        update(duration)
        pause()
        return
      }
      if (t - current.current >= 1 / 36) update(t)
      loop.current = requestAnimationFrame(tick)
    }
    loop.current = requestAnimationFrame(tick)
  }
  useEffect(() => {
    if (current.current > duration) update(duration)
    pause()
  }, [duration, audio])
  useEffect(() => {
    const changed = () => {
      if (document.hidden) pause()
    }
    document.addEventListener('visibilitychange', changed)
    return () => {
      document.removeEventListener('visibilitychange', changed)
      pause()
    }
  }, [])
  return {
    time,
    playing,
    play,
    pause,
    seek,
    reset,
    toggle: () => (playing ? pause() : play()),
    rewind: () => seek(0),
  }
}
export type Player = ReturnType<typeof usePlayer>
