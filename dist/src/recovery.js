import {departure,footHeight,pilotPosition} from './departure.js'
import { touchdown } from './arrival.js'
import { calls, createFlight, range, weather } from './flight.js'

// Only save the pilot's state. Rebuild the mission, environment and collision
// callbacks from game code. Never persist held keys or carry speed into a reload.
const key = 'kora-in-flight-v1'
const fields = ['index', 'seed', 'x', 'y', 'z', 'yaw', 'agl', 'clock', 'time', 'fuel', 'damage', 'progress']
const inRange = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi
const inValley = (p) => p && inRange(p.x, -range, range) && inRange(p.z, -range, range)
export function saveFlight(f) {
  if (!f?.launched || f.fail || f.stage === 'won') return
  const data = {
    stage: f.stage,
    apronDuration: f.apronDuration || 0,
    landing: f.arrival?.t,
    walk: f.apron?.roaming && !f.apron.enter ? [f.apron.x, f.apron.z, f.apron.yaw, f.lookYaw||0,f.lookPitch||0] : null,
    forecast:f.forecast||0,
    thermal: f.thermal,
    extra: f.extra === true,
    escortDamage: f.escortDamage,
    landed: f.landed,
    cinematic: !!f.cinematic,
    waypoint: f.waypoint,
  }
  for (const name of fields) data[name] = f[name]
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {}
}
export function forgetFlight() {
  try {
    localStorage.removeItem(key)
  } catch {}
}
export function recoverFlight() {
  try {
    const data = JSON.parse(localStorage.getItem(key))
    if (!data || !fields.every((name) => Number.isFinite(data[name]))) return null
    const { index, stage, seed, waypoint } = data
    if (!Number.isInteger(index) || !inRange(index, 0, calls.length)) return null
    const stages =
      index === calls.length ? ['free'] : index === 3 ? ['search', 'site', 'home'] : ['site', 'home']
    if (
      !stages.includes(stage) ||
      !inValley(data) ||
      !inRange(data.y, 0, 550) ||
      !inRange(data.agl, 0, 560) ||
      !inRange(data.time, 0, 1e7) ||
      !inRange(data.clock, 0, 1e7) ||
      !inRange(data.fuel, 0, 100) ||
      !inRange(data.damage, 0, 100) ||
      !inRange(data.progress, 0, 1)
    )
      return null
    const f = createFlight(index, seed)
    for (const name of fields) f[name] = data[name]
    f.stage = stage
    f.launched = true
    f.apronDuration = inRange(data.apronDuration, 0, f.clock) ? data.apronDuration : 0
    f.weather = weather(f.clock - f.apronDuration, f.seed, f.clock)
    f.thermal = data.thermal === true
    if (f.task && data.extra === true) {
      f.extra = true
      f.escortDamage = inRange(data.escortDamage,0,100) ? data.escortDamage : 0
    }
    f.landed = data.landed === true
    f.cinematic = stage === 'site' && data.cinematic === true
    if (stage === 'free' && inValley(waypoint) && inRange(waypoint.y, 0, 550)) {
      f.waypoint = { name: 'Waypoint', x: waypoint.x, y: waypoint.y, z: waypoint.z }
    }
    if(stage==='free') {
      if([1,2].includes(data.forecast))f.forecast=data.forecast
      if(f.landed && Array.isArray(data.walk) && data.walk.length===5 && data.walk.every(Number.isFinite)){
        const [x,z,yaw,az,el] =data.walk
        departure(f)
        const a=f.apron
        a.x=x;a.z=z;a.yaw=yaw
        if(inValley(pilotPosition(f))){
          a.y=footHeight(f,x,z)
          a.distance=Math.hypot(x-2.24,z+1.16)
          f.lookYaw=az;f.lookPitch=el
        }else f.apron=null
      }
    }
    if (f.landed && inRange(data.landing, 0, 1)) {
      f.cinematic = false
      touchdown(f)
      if (f.arrival) f.arrival.t = data.landing
    }
    return f
  } catch {
    return null
  }
}
