import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from '../dist/src/three.module.min.js'
import { calls, createFlight, dist, height, deckHeight } from '../dist/src/flight.js'
import { createChase } from '../dist/src/camera.js'
for (const aspect of [16 / 9, 4 / 3]) {
  const c = new PerspectiveCamera(55, aspect, 0.38, 4000),
    chase = createChase(c)
  let cases = 0,
    worst,
    edge = 0,
    body = 0,
    snap = 0,
    angle = 0,
    clearance = Infinity,
    clipped = 0
  const sample = new Vector3()
  for (const [i, p] of calls.entries())
    for (const a of [4, 8, 16, 26, 35])
      for (let r = 0; r <= 25; r += 5)
        for (let dir = 0; dir < 6.28; dir += 0.18) {
          const f = createFlight(i)
          Object.assign(f, {
            stage: 'site',
            x: p.x + r * Math.sin(dir),
            z: p.z - r * Math.cos(dir),
            y: p.y + a,
            agl: a,
            landed: false,
            yaw: 0,
          })
          chase(f, p, dist(f, p))
          c.updateMatrixWorld()
          const screen = (x, y, z) => {
            const q = sample.set(x, y, z).project(c)
            return Math.max(Math.abs(q.x), Math.abs(q.y))
          }
          let extreme = 0
          for (let j = 0; j < 64; j++) {
            const b = (Math.PI * j) / 32
            extreme = Math.max(extreme, screen(p.x + 25 * Math.sin(b), p.y + 0.59, p.z + 25 * Math.cos(b)))
          }
          if (extreme > 1) clipped++
          if (extreme > edge) worst = [i, r, a, dir]
          edge = Math.max(edge, extreme)
          body = Math.max(body, screen(f.x, f.y + 2, f.z), screen(f.x, f.y + 2, f.z + 7.5))
          const from = c.position.clone(),
            q = c.quaternion.clone()
          clearance = Math.min(
            clearance,
            from.y - Math.max(height(from.x, from.z), deckHeight(from.x, from.z), f.weather.flood),
          )
          f.clock += 1 / 60
          f.stage = 'home'
          chase(f, null, Infinity)
          snap = Math.max(snap, from.distanceTo(c.position))
          angle = Math.max(angle, (q.angleTo(c.quaternion) * 180) / Math.PI)
          cases++
        }
  console.log({ aspect, cases, clipped, edge, worst, body, clearance, snap, angle })
  assert.ok(clearance > 1 && body < 1 && snap < 3 && angle < 5 && !clipped)
}
