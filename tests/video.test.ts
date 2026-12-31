import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeVideo, scheduleAudio, type VideoOptions } from '../src/video/encode'

const options: VideoOptions = {
  width: 1280,
  height: 720,
  fps: 30,
  duration: 2,
  draw() {
    assert.fail('Invalid jobs must never draw a frame')
  },
}

test('a pre-cancelled export never allocates a canvas or starts an encoder', async () => {
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(encodeVideo({ ...options, signal: controller.signal }), { name: 'AbortError' })
})

test('rejects invalid frame sizes, durations and frame rates before encoding', async () => {
  for (const config of [
    { width: 1279 },
    { height: 0 },
    { duration: NaN },
    { duration: Infinity },
    { fps: 0 },
  ]) {
    await assert.rejects(encodeVideo({ ...options, ...config }), /帧率/)
  }
})

function captureSchedule(duration: number, position: number) {
  const levels: number[][] = []
  const starts: number[][] = []
  const source = {
    loop: false,
    connect() {},
    addEventListener() {},
    start: (...args: number[]) => starts.push(args),
  }
  const record = (level: number, time: number) => levels.push([level, time])
  const context = {
    currentTime: 1,
    createBufferSource: () => source,
    createGain: () => ({ connect() {}, gain: { setValueAtTime: record, linearRampToValueAtTime: record } }),
  } as unknown as BaseAudioContext
  const audio = { buffer: { duration: 3 } as AudioBuffer, volume: 0.6, start: 1.5 }
  const node = scheduleAudio(context, audio, duration, position)
  return { node, starts, levels, loops: source.loop }
}

test('seeking wraps the track offset without restarting the final fade', () => {
  const job = captureSchedule(10, 5)
  assert.equal(job.loops, true)
  assert.deepEqual(job.starts, [[1, 0.5, 5]])
  assert.deepEqual(job.levels, [
    [0.6, 1],
    [0.6, 4.5],
    [0, 6],
  ])
  const tail = captureSchedule(10, 9.25)
  assert.deepEqual(tail.levels, [
    [0.3, 1],
    [0, 1.75],
  ])
  assert.equal(captureSchedule(10, 10).node, null)
})

test('short clips fade in the last fifth and finish with zero gain', () => {
  const job = captureSchedule(2.5, 0)
  assert.deepEqual(job.starts, [[1, 1.5, 2.5]])
  assert.deepEqual(job.levels, [
    [0.6, 1],
    [0.6, 3],
    [0, 3.5],
  ])
})
