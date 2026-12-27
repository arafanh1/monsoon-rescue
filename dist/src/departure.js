import { clamp, angle, flightWeather, deckHeight, height, home, pads, range, seraWater } from './flight.js'

let sites
const grid = 2304 / 330
// Match the two rendered triangles in each landscape tile, including the diagonal.
const elevations = new Map()
function vertex(i, j) {
  const id = i * 512 + j
  if (!elevations.has(id)) elevations.set(id, height(i * grid, j * grid))
  return elevations.get(id)
}
function surface(x, z) {
  for (const site of sites ??= [home, ...pads]) {
    const u = Math.abs(x - site.x), v = Math.abs(z - site.z)
    if (u > 21 || v > 21) continue
    const r = Math.hypot(u, v)
    if (r < 21) {
      const paint = (u < 4 && v < 1.125) || (Math.abs(u - 4.46) < 1.115 && v < 7)
      return site.y + (paint ? 0.425 : r < 16.7 ? 0.35 : r < 17.5 ? 0.32 : 0.27)
    }
  }
  if (x > home.x - 59 && x < home.x + 53 && Math.abs(z - home.z) < 30) return home.y + 0.17
  let i = Math.floor(x / grid), j = Math.floor(z / grid)
  const sign = x / grid - i + z / grid - j > 1 ? -1 : 1
  if (sign < 0) { i++; j++ }
  const h = vertex(i, j)
  return Math.max(deckHeight(x, z), h +
    (vertex(i + sign, j) - h) * sign * (x / grid - i) +
    (vertex(i, j + sign) - h) * sign * (z / grid - j))
}

function world(f, x, z) {
  const s = Math.sin(f.yaw), c = Math.cos(f.yaw)
  return { x: f.x + x * c - z * s, z: f.z + x * s + z * c }
}
export function pilotPosition(f) {
  const a = f.apron
  return a ? { ...world(f, a.x, a.z), y: a.y } : null
}
export function footHeight(f, x, z) {
  const p = world(f, x, z)
  return surface(p.x, p.z)
}
export function blocked(f, x, z, y) {
  if ((Math.abs(x) < 2.24 && z > -3.1 && z < 2.65) ||
      (Math.abs(x) < 1.05 && z >= 2.65 && z < 9.6)) return true
  const p = world(f, x, z)
  return Math.max(Math.abs(p.x), Math.abs(p.z)) > range ||
    Math.max(f.weather.flood, seraWater(p.x, p.z)) >= y || f.obstacle?.(p.x, p.z) > y
}

function onFoot(f, x, z) {
  f.lookYaw = f.lookPitch = 0
  f.apron = {
    x, z, y: footHeight(f, x, z), yaw: -Math.PI / 2,
    phase: 0, walk: 0, jog: 0, time: 0, enter: 0, distance: Math.hypot(x - 2.24, z + 1.16),
    roaming: f.stage === 'free', elapsed: f.apronDuration || 0,
  }
}
export function departure(f) {
  onFoot(f, 10.6, -1.16)
}
export function disembark(f) {
  if (f.stage !== 'free' || f.apron || !f.landed || f.cinematic || f.fail) return false
  for (const z of [-1.16, -0.65, -1.68, -0.15, -2.17]) {
    const y = footHeight(f, 2.5, z)
    if (blocked(f, 2.5, z, y) || Math.abs(y - f.y) > 1.5) continue
    onFoot(f, 2.5, z)
    f.apron.exit = 1.96
    return true
  }
  return false
}
function advance(f, dx, dz) {
  const a = f.apron
  let x = a.roaming ? a.x + dx : clamp(a.x + dx, 2.24, 13.8)
  const z = a.roaming ? a.z + dz : clamp(a.z + dz, -6.3, 4.7)
  if (a.x >= 2.24 && z > -3.1 && z < 2.65) x = Math.max(2.24, x)
  const y = footHeight(f, x, z)
  if (a.roaming) {
    if (blocked(f, x, z, y) || Math.abs(y - a.y) > 0.39) return false
    const d = Math.hypot(dx, dz)
    if (d && Math.abs(footHeight(f, x + dx * .42 / d, z + dz * .42 / d) - a.y) > .52) return false
  }
  a.x = x
  a.y = y
  a.z = z
  return true
}
export function walk(f, k, dt) {
  const a = f.apron
  a.time += dt
  f.clock += dt
  f.apronDuration = a.elapsed + a.time
  f.weather = flightWeather(f)
  if (a.enter) a.enter += dt
  if (k.has('Enter') || a.enter >= 3.8) {
    f.apron = null
    f.lookYaw = f.lookPitch = 0
    return
  }
  if (a.enter) return
  const axis = (a, b) => Number(k.has(a)) - Number(k.has(b))
  const u = axis('KeyS', 'KeyW'), v = axis('KeyA', 'KeyD')
  if (a.exit > 0) {
    // Movement or boarding immediately takes control of the step out.
    a.exit = u || v || k.has('KeyE') ? 0 : Math.max(0, a.exit - dt * 1.42)
    if (a.exit) return
  }
  const running = a.roaming && (k.has('ShiftLeft') || k.has('ShiftRight'))
  const blend = 1 - Math.exp(-dt * 13)
  a.jog += ((running && (u || v) ? 1 : 0) - a.jog) * blend
  const step = (2.16 + a.jog * 1.56) * dt / Math.max(1, Math.hypot(u, v))
  const c = Math.cos(f.lookYaw), s = Math.sin(f.lookYaw)
  const dx = step * (u * c - v * s), dz = step * (u * s + v * c)
  const x = a.x, z = a.z
  if ((u || v) && !advance(f, dx, dz)) {
    if (dx) advance(f, dx, 0)
    if (dz) advance(f, 0, dz)
  }
  const delta = Math.hypot(a.x - x, a.z - z)
  const moving = delta > 0.0001
  if (moving) a.yaw += angle(Math.atan2(a.x - x, a.z - z) - a.yaw) * blend
  a.walk += ((moving ? 1 : 0) - a.walk) * blend
  a.phase += delta * Math.PI / (0.68 + 0.13 * a.jog)
  a.distance = Math.hypot(a.x - 2.24, a.z + 1.16)
  if (a.distance < 1.24 && k.has('KeyE')) a.enter = 0.001
}
export function transfer(f, dt, skip) {
  f.progress = skip ? 1 : clamp(f.progress + dt / 6.4)
  if (f.progress < 1) return
  f.cinematic = false
  f.progress = f.lock = 0
  f.ready = false
  f.stage = 'home'
  f.message = f.task.people ? 'Rescue complete. Return to Kora Base.' : 'Drop confirmed. Return to Kora Base.'
  f.messageTime = 4
}


