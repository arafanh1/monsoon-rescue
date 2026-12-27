import { home, pads, dist, clamp, height } from './flight.js'
import { pilotPosition } from './departure.js'

// A separate field activity. Sites can be visited in any order. Each aerial
// is beyond the 21 m landing disc, with a clear walking route to the pad.
const specs = [
  [
    home,
    10.6,
    -25,
    'Kora Ridge',
    0.71,
    'The barometer is dropping. I left a receiver at each landing pad. Listen for the steady tone.',
  ],
  [
    pads[0],
    25,
    -5,
    'Cedar Hollow',
    0.23,
    'West wind rising. We can hear the first drops hitting the tin roofs in Dawa.',
  ],
  [
    pads[2],
    5,
    25,
    'East Fork',
    0.84,
    'The river gauge is back online. The bridge crew has the flood warning.',
  ],
  [
    pads[1],
    -23,
    -12,
    'North Pass',
    0.36,
    'Snow on the pass. The clouds have lifted just enough to see your lights.',
  ],
]
export const stations = specs.map(([pad, dx, dz, name, channel, note], i) => {
  const x = pad.x + dx,
    z = pad.z + dz
  return { x, z, y: height(x, z) + (i === 0 ? 0.17 : 0), name, channel, note, pad, i }
})
export const countOnline = (f) => stations.filter((p) => isOnline(f, p)).length
export const isOnline = (f, p) => !!(f.relays & (1 << p.i))
export const nextStation = (f) => stations.find((p) => !isOnline(f, p))
export function nearestStation(f) {
  const pos = pilotPosition(f) || f
  return stations.reduce((best, s) => (dist(pos, s) < dist(pos, best) ? s : best))
}
export function startTuning(f) {
  if (f.stage !== 'free' || !f.apron?.roaming || f.apron.enter || f.apron.exit) return false
  const station = nearestStation(f)
  if (dist(pilotPosition(f), station) > 4.8) return false
  f.tuning = { station, dial: 0.5, lock: 0, phase: 0, read: isOnline(f, station) }
  return true
}
export const signal = (t) => Math.max(0, 1 - Math.abs(t.dial - t.station.channel) * 3.5)
export function tune(f, keys, dt) {
  const t = f.tuning
  if (!t || t.read) return false
  t.phase += dt
  const move =
    Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'))
  t.dial = clamp(t.dial + move * dt * 0.255)
  t.lock = clamp(t.lock + dt * (signal(t) > 0.89 ? 1 : -2.5))
  if (t.lock < 1) return false
  f.relays |= 1 << t.station.i
  t.read = true
  return true
}

export function createRelays(scene, T, Batch) {
  const root = new T.Group()
  scene.add(root)
  const body = new Batch(),
    zinc = 0xb1bdbe,
    amber = 0xea7426,
    iron = 0x323932
  const parts = []
  for (const p of stations) {
    const { x, y, z } = p,
      at = (u, h, v) => [x + u, y + h, z + v]
    const box = (col, u, h, v, w, t, d, angle) => body.box(col, x + u, y + h, z + v, w, t, d, angle)
    const post = (col, u, v, lo, hi, r) => body.rod(col, at(u, lo, v), at(u, hi, v), r)
    box(0x716f64, 0, -0.11, 0, 1.55, 0.48, 1.3)
    for (const s of [-1, 1]) {
      post(iron, 0.45 * s, 0.18, 0.02, 1.88, 0.055)
      post(iron, 0.42 * s, -0.26, 0.02, 0.63, 0.042)
      body.rod(zinc, at(0.68 * s, 0.12, 0.26), at(0, 2.2, 0.28), 0.035)
    }
    box(iron, 0, 1, 0, 1.1, 1.08, 0.56)
    box(amber, 0, 1, 0, 1.13, 1, 0.59)
    box(zinc, 0, 1.59, 0, 1.32, 0.09, 0.84)
    for (const s of [-1, 1]) {
      box(iron, 0, 1.07, s * 0.3, 0.89, 0.63, 0.04)
      box(0x1c2629, 0, 1.15, s * 0.327, 0.73, 0.26, 0.022)
      for (let j = 0; j < 7; j++) box(zinc, -0.27 + j * 0.09, 0.9, s * 0.335, 0.04, 0.078, 0.045)
      for (let j = 0; j < 4; j++) box(iron, 0.57 * s, 1.25 - j * 0.082, 0, 0.025, 0.023, 0.34)
    }
    for (let j = 0; j < 6; j++)
      post(j % 2 ? 0xf1ead6 : 0xb43721, 0, 0.25, 1.6 + j * 0.62, 2.23 + j * 0.62, 0.058)
    // Glass photovoltaic panel, aluminium rails and cell divisions.
    box(0x152d45, 0, 2.48, -0.32, 1.85, 0.065, 1.06, [-0.51, 0, 0])
    for (let j = 0; j < 9; j++) box(zinc, -0.91 + j * 0.227, 2.518, -0.34, 0.011, 0.012, 1.06, [-0.51, 0, 0])
    for (let j = -2; j <= 2; j++)
      box(zinc, 0, 2.52 + j * 0.127, -0.34 + j * 0.225, 1.85, 0.015, 0.012, [-0.51, 0, 0])
    for (let j = 0; j < 4; j++) box(zinc, 0, 3.42 + j * 0.18, 0.25, 0.82 - j * 0.11, 0.032, 0.046)
    const rotor = new T.Group(),
      cups = new Batch()
    for (let j = 0; j < 3; j++) {
      const a = (j * Math.PI * 2) / 3,
        u = Math.sin(a) * 0.56,
        v = Math.cos(a) * 0.56
      cups.rod(zinc, [0, 0, 0], [u, 0, v], 0.021)
      cups.round(iron, u, 0, v, 0.14, 0.125, 0.14)
    }
    cups.finish(rotor)
    root.add(rotor)
    rotor.position.set(x, y + 4.83, z + 0.25)
    const beacon = new T.Mesh(
      new T.SphereGeometry(0.136, 10, 7),
      new T.MeshBasicMaterial({ color: 0xff7737 }),
    )
    beacon.position.set(x, y + 5.43, z + 0.25)
    root.add(beacon)
    parts.push({ rotor, beacon, p })
  }
  const unit = body.finish(root, true)
  unit.receiveShadow = true
  return (f) => {
    root.visible = f.stage === 'free'
    if (!root.visible) return
    for (const { p, rotor, beacon } of parts) {
      const online = isOnline(f, p)
      beacon.material.color.setHex(online ? 0x4bffb6 : 0xff6c14)
      const blink = online ? 1 : 0.81 + 0.45 * (1 + Math.sin(f.clock * 5 + p.i))
      beacon.scale.setScalar(blink * clamp(dist(p, f) / 48, 1, 6))
      rotor.rotation.y = 2.6 * f.clock + 1.1 * Math.sin(0.58 * f.clock + p.i) + p.i
    }
  }
}
