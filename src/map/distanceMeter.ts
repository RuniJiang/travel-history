import { clamp, distance, type Timeline } from '../model'

const digits = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

// Accumulate unrounded distances in playback order once. This also lets a seek,
// a backwards scrub or an export start at any frame without replaying earlier legs.
export function distanceMeter(t: Timeline) {
  const km = [0]
  for (const leg of t.legs) km.push(km.at(-1)! + distance(leg))
  const total = t.stats.km
  const meters = total < 1
  const format = (n: number) => (meters ? String(Math.round(n * 1000)) : digits.format(Math.round(n)))
  const maximum = format(total)
  function at(index: number, progress: number) {
    const start = km[index] ?? total
    const end = km[index + 1] ?? total
    const value = progress >= 1 ? end : start + (end - start) * clamp(progress)
    return {
      value,
      maximum,
      text: format(value),
      unit: meters ? 'm' : 'km',
      fraction: total > 0 ? value / total : 0,
    }
  }
  return { at }
}

export type Reading = ReturnType<ReturnType<typeof distanceMeter>['at']>
