import assert from 'node:assert/strict'
import { step, createFlight, target, angle, bearing, dist, total, calls, home } from '../dist/src/flight.js'
const keys = new Set()
function tick(f, sec, ...codes) {
  keys.clear()
  for (let c of codes) keys.add(c)
  for (let i = 0; i < Math.round(60 * sec); i++) step(f, keys, 1 / 60)
  assert(!f.fail, f.fail)
}
function fly(f, p) {
  const cruise = Math.max(p.y + 40, 96, f.index === 2 ? 240 : f.index === 3 ? 160 : 110)
  while (f.y < cruise && f.time < 300) tick(f, 0.1, 'ShiftLeft')
  for (let i = 0; i < 1200 && dist(f, p) > 16; i++) {
    let turn = angle(bearing(f, p) - f.yaw)
    const c = []
    if (Math.abs(turn) > 0.049) c.push(turn > 0 ? 'KeyD' : 'KeyA')
    if (Math.abs(turn) < 0.18) c.push('KeyW')
    tick(f, 1 / 15, ...c)
  }
  tick(f, 1.05)
  assert(dist(f, p) < 23)
}
for (let index = 0; index < calls.length; index++)
  for (const seed of [0, 2.85, 5.5]) {
    const f = createFlight(index, seed)
    fly(f, target(f))
    if (f.stage === 'search') {
      f.thermal = true
      tick(f, 2)
      fly(f, target(f))
    }
    tick(f, 0.25, 'KeyE')
    assert.equal(f.progress, 0)
    for (let i = 0; f.agl > 22 && i < 150; i++) tick(f, 0.1, 'Space')
    tick(f, 0.5)
    assert(f.ready)
    tick(f, 0.42, 'KeyE')
    assert(f.lock > 0 && !f.cinematic)
    tick(f, 1)
    assert.equal(f.progress, 0)
    tick(f, 0.84, 'KeyE')
    assert(f.cinematic)
    tick(f, 6.5)
    assert.equal(f.stage, 'home')
    fly(f, home)
    for (let i = 0; !f.landed && i < 320; i++) tick(f, 0.1, 'Space')
    assert.equal(f.arrival?.kind,'base')
    tick(f,5.1)
    assert.equal(f.stage, 'won')
    assert(total(f) > 0)
    console.log(f.task.name, seed, Math.round(f.time) + 's', total(f))
  }
