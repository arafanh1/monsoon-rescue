// Exercise the entire zoom and release, including a winch at the rim.
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from '../dist/src/three.module.min.js'
import { calls, createFlight, dist, height, home } from '../dist/src/flight.js'
import { createChase } from '../dist/src/camera.js'
const c = new PerspectiveCamera(55, 16 / 9, 0.38, 4000),
  chase = createChase(c)
const point = new Vector3(),
  eye = new Vector3(),
  q = c.quaternion.clone()
function ndc(x, y, z) {
  point.set(x, y, z).project(c)
  return Math.max(Math.abs(point.x), Math.abs(point.y))
}
for (const ratio of [16 / 9, 4 / 3]) {
  c.aspect = ratio
  c.updateProjectionMatrix()
  let worst,
    samples = 0,
    airframe = 0,
    payload = 0,
    surface = Infinity,
    jump = 0,
    turn = 0
  for (const p of calls)
    for (const a of [4, 18, 35])
      for (const r of [0, 14, 25])
        for (let n = 0; n < 8; n++) {
          const f = createFlight(calls.indexOf(p))
          Object.assign(f, {
            stage: 'site',
            x: p.x + r * Math.sin((n * Math.PI) / 4),
            z: p.z + r * Math.cos((n * Math.PI) / 4),
            y: p.y + a,
            agl: a,
            landed: false,
            yaw: 0.21,
          })
          for (let i = 0; i <= 215; i++) {
            f.progress = i < 150 ? i / 150 : 0
            f.clock = i / 60
            const aim = i < 150 ? p : home
            if (i === 150) f.stage = 'home'
            q.copy(c.quaternion)
            eye.copy(c.position)
            chase(f, aim, dist(f, aim))
            c.updateMatrixWorld(true)
            if (i) {
              jump = Math.max(jump, eye.distanceTo(c.position))
              turn = Math.max(turn, (q.angleTo(c.quaternion) * 180) / Math.PI)
            }
            const pos = c.position
            surface = Math.min(surface, pos.y - height(pos.x, pos.z))
            const last = airframe
            airframe = Math.max(airframe, ndc(f.x, f.y + 1, f.z), ndc(f.x - 1.55, f.y + 3, f.z + 7.1))
            if (airframe > last) worst = { a, r, n, i }
            if (i < 150) {
              const u = p.people ? Math.max(0, 2 * f.progress - 1) : Math.max(0, 1 - 2 * f.progress)
              payload = Math.max(
                payload,
                ndc(p.x + u * (f.x + 1.5 - p.x), p.y + u * (f.y - p.y), p.z + u * (f.z - p.z)),
              )
            }
            samples++
          }
        }
  console.log({ ratio, samples, airframe, payload, surface, jump, turn, worst })
  if (!(airframe < 1 && payload < 1 && surface > 1 && jump < 4 && turn < 6)) process.exitCode = 1
}
