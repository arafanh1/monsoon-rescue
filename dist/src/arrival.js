import { dist, home, pads, search, tell, clamp } from './flight.js'

// The aircraft centre is the reference point for both the map and ring.
// Only call this on the airborne -> safe touchdown transition.
export function touchdown(f) {
  const inRing = (p) => p && dist(f, p) <= 25.001
  let place, kind
  if (f.stage === 'site' && inRing(f.task)) {
    kind = f.task.people ? 'rescue' : 'delivery'
    place = f.task.site
  } else if (f.stage === 'home' && dist(f, home) <= 21.001) {
    kind = 'base'
    place = home.name
  } else if (f.stage === 'free' && inRing(f.waypoint)) {
    kind = 'waypoint'
    place = 'Kora Valley'
  } else if (f.stage === 'search' && inRing(search)) {
    kind = 'search'
    place = 'North Moraine'
  } else {
    const pad = [home, ...pads].find((p) => dist(f, p) <= 21.001)
    if (!pad) return
    kind = 'pad'
    place = pad.name
  }
  f.arrival = { kind, place, t: 0 }
  f.cinematic = true
  f.thermal = f.ready = false
  f.progress = f.lock = 0
}
export function landFilm(f, dt, skip) {
  const a = f.arrival
  const pickup = ['rescue', 'delivery'].includes(a.kind)
  a.t = skip ? 1 : clamp(a.t + dt / (pickup ? 7 : a.kind === 'base' ? 5 : 4))
  if (a.t < 1) return
  f.cinematic = false
  f.arrival = null
  if (pickup) {
    f.stage = 'home'
    tell(
      f,
      a.kind === 'rescue'
        ? 'Everyone aboard. Return to Kora Base.'
        : 'Supplies delivered. Return to Kora Base.',
    )
  } else if (a.kind === 'base') f.stage = 'won'
  else if (a.kind === 'search') tell(f, 'Use thermal vision from the air to find the survey crew.')
  else if (a.kind === 'waypoint') {
    f.waypoint = null
    tell(f, 'Waypoint reached. Choose your next stop on the map.')
  } else if(f.index===4&&a.place===pads[2].name&&f.extra&&f.stage==='site')tell(f,'Generator loaded. Continue to Rinchen Clinic.')
  else tell(f, a.place + '  /  Ground crew standing by')
}
