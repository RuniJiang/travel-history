import { isStationary, type Leg, type Place } from '../model'

export interface Marker {
  key: string
  index: number
  place: Place
  role: 'from' | 'to' | 'stop'
  art?: string
  first: boolean
  previous?: Marker
  continues: boolean
}

export function placeKey(p: Place) {
  return p.lat.toFixed(4) + ',' + p.lon.toFixed(4)
}

// Build the continuity at edit time. No frame depends on the previous draw:
// jumping, scrubbing backward and encoding start with the same identities.
export function markerPlan(legs: Leg[], loops: boolean[], auto: (p: Place) => string | undefined) {
  const latest = new Map<string, Marker>()
  return legs.map((leg, index) => {
    const row: Marker[] = []
    const single = isStationary(leg.mode)
    function add(place: Place, role: Marker['role']) {
      const key = placeKey(place)
      const prior = latest.get(key)
      const previous = prior?.index === index - 1 ? prior : undefined
      if (previous) previous.continues = true
      // Respect a chosen sticker (including an explicit "none"). When an
      // arrival becomes the next departure, keep its actual artwork.
      const custom = role === 'from' ? undefined : leg.sticker
      const fallback = leg.mode === 'home' ? 'home.webp' : auto(place)
      const carry = role === 'from' || (!single && previous?.role === 'from')
      const art =
        custom ?? (carry ? previous?.art : undefined) ?? fallback ?? (single ? 'camera.webp' : undefined)
      const mark = { key, index, place, role, first: !prior, previous, continues: false, art }
      row.push(mark)
      latest.set(key, mark)
    }
    if (!single && !loops[index] && placeKey(leg.from) !== placeKey(leg.to)) add(leg.from, 'from')
    add(leg.to, single ? 'stop' : 'to')
    return row
  })
}

export function markerOpacity(mark: Marker, entering: number, leaving: number) {
  return (mark.previous ? 1 : entering) * (mark.continues ? 1 : leaving)
}
