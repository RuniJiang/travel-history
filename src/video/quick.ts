import {
  clamp,
  clipAt,
  clock,
  distance,
  timeline,
  visibleLegs,
  type Leg,
  type Place,
  type Project,
  type Timeline,
} from '../model'

// A logarithmic scale keeps short trips readable without letting a single
// ocean crossing dominate the movie. Use tenths of a second (3 frames at 1×).
export function quickSeconds(km: number) {
  const weight = Math.log1p(clamp(km, 0, 10000) / 50) / Math.log1p(10000 / 50)
  return (8 + Math.round(10 * weight)) / 10
}

function mapPlace(place: Place): Place {
  return place.sticker?.startsWith('data:') ? { ...place, sticker: undefined } : place
}

function quickLeg(leg: Leg): Leg {
  return {
    ...leg,
    seconds: Math.min(leg.seconds, quickSeconds(distance(leg))),
    photos: [],
    note: '',
    dateLabel: undefined,
    transportName: undefined,
    review: undefined,
    effect: undefined,
    // A user image can be a destination sticker as well as a trip photo.
    // Keep built-in landmarks and the user's explicit "no sticker" choice.
    sticker: leg.sticker?.startsWith('data:') ? undefined : leg.sticker,
    from: mapPlace(leg.from),
    to: mapPlace(leg.to),
    track: leg.track?.turnAt ? { ...leg.track, turnAt: mapPlace(leg.track.turnAt) } : leg.track,
  }
}

// Only pass the filtered, simplified scenes to the renderer. No temporary
// project is saved and no photo data is added to the export timeline.
export function quickCut(source: Project) {
  const project: Project = {
    ...source,
    showPhotos: false,
    showWishes: false,
    decorations: [],
    legs: visibleLegs(source).map(quickLeg),
  }
  return { project, timeline: timeline(project, 'compact') }
}

// Both editions open on the same scene so the difference is visible even
// when the editor is parked on an intro or a closing map.
export function comparisonTime(reference: Timeline, selected: Timeline, showPhotos: boolean) {
  let best = 0,
    score = -1
  for (const [index, leg] of reference.legs.entries()) {
    const value = (showPhotos ? Math.min(leg.photos.length, 3) * 2 : 0) + (leg.note ? 1 : 0)
    if (value > score) {
      best = index
      score = value
    }
  }
  const clip = selected.clips.find((c) => c.leg && c.index === best)
  if (!clip) return 0
  const stacked = showPhotos && reference.legs[best].photos.length > 1
  // At the very end of a route the vehicle shrinks into the arrival pin.
  // Pause before that fade, after the last card has entered the frame.
  return clip.start + clip.length * (stacked ? 0.73 : 0.59)
}

// A second in the full video can cover a whole trip in the recap. Match
// the scene and the fraction already played, including the intro and outro.
export function matchingTime(before: Timeline, after: Timeline, seconds: number) {
  const clip = clipAt(before, seconds)
  if (!clip) return 0
  const match = after.clips.find((c) => c.kind === clip.kind && c.index === clip.index)
  if (!match) return 0
  const fraction = clamp((seconds - clip.start) / clip.length, 0, 1)
  return match.start + match.length * fraction
}

// Show fractional seconds without accidentally rounding 59.97 down to 00:59.
export function exportClock(seconds: number) {
  const tenths = Math.round(seconds * 10)
  return clock(Math.floor(tenths / 10)) + (tenths % 10 ? '.' + (tenths % 10) : '')
}
