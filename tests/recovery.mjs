import assert from 'node:assert/strict'
import { createFlight, calls, step } from '../dist/src/flight.js'
import { saveFlight, forgetFlight, recoverFlight } from '../dist/src/recovery.js'
let value = null
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: () => value,
    setItem: (_, v) => {
      value = v
    },
    removeItem: () => {
      value = null
    },
  },
})
for (let i = 0; i <= calls.length; i++) {
  const f = createFlight(i, 1.23)
  assert.equal(recoverFlight(), null)
  saveFlight(f)
  assert.equal(recoverFlight(), null)
  const simulate = (k, n) => {
    for (let j = 0; j < n; j++) step(f, new Set(k), 1 / 60)
  }
  simulate(['ShiftLeft'], 240)
  simulate([], 100)
  const control = {...f,found:[...f.found]}
  simulate(['ControlLeft'], 60)
  for(let j=0;j<60;j++)step(control,new Set(),1/60)
  assert.equal(f.y,control.y)
  const y=f.y
  simulate(['KeyW', 'Space'], 40)
  assert(f.y < y - 3 && f.speed > 12)
  if (i === calls.length) f.waypoint = { name: 'Waypoint', x: 100, z: -100, y: 240 }
  f.thermal = i === 3
  saveFlight(f)
  const g = recoverFlight()
  assert.equal(g.task, f.task)
  for (const field of [
    'x',
    'y',
    'z',
    'stage',
    'fuel',
    'clock',
    'time',
    'yaw',
    'thermal',
    'waypoint',
    'weather',
  ])
    assert.deepEqual(g[field], f[field])
  assert.equal(g.vy, 0)
  assert.equal(g.speed, 0)
  if (i < calls.length) {
    Object.assign(g, { cinematic: true, stage: 'site', progress: 0.56 })
    saveFlight(g)
    const h = recoverFlight()
    step(h, new Set(['Enter']), 1 / 60)
    assert.equal(h.stage, 'home')
    saveFlight(h)
    assert.equal(recoverFlight().stage, 'home')
  }
  value = JSON.stringify({ ...JSON.parse(value), stage: 'bad' })
  assert.equal(recoverFlight(), null)
  forgetFlight()
}
value = 'corrupt'
assert.equal(recoverFlight(), null)
delete globalThis.localStorage
assert.equal(recoverFlight(), null)
console.log('All five calls and free flight passed state recovery, key and invalid-storage checks.')
