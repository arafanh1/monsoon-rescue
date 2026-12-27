import assert from 'node:assert/strict'
import {
  step,
  createFlight,
  home,
  calls,
  pads,
  landmarks,
  weather,
  deckHeight,
  river,
  seraZ,
  seraWater,
  height,
  score,
} from '../dist/src/flight.js'
function tick(f, t, ...keys) {
  const held = new Set(keys)
  for (let i = 0; i < Math.round(t * 60); i++) step(f, held, 1 / 60)
}
function airborne(p, h = 16, seed = 0) {
  return Object.assign(createFlight(5, seed), {
    x: p.x,
    z: p.z,
    y: p.y + h,
    agl: h,
    landed: false,
    launched: true,
  })
}
for (const pad of [home, ...pads]) {
  const f = airborne(pad, 74)
  f.damage = 50
  f.fuel = 30
  tick(f, 11, 'Space')
  assert(f.landed && !f.fail, pad.name)
  tick(f, 12)
  assert.equal(f.damage, 0)
  assert.equal(f.fuel, 100)
  tick(f, 0.3, 'ShiftLeft')
  assert(!f.landed)
}
for (const p of landmarks) {
  let f = airborne(p, 120)
  tick(f, 1)
  assert(f.found.includes(p.name), p.name)
  assert.equal(f.found.length, 1)
}
for (let t of [0, 10, 30, 40, 100, 180]) {
  const w = weather(t)
  assert(w.rain >= 0 && w.rain <= 1)
  assert.equal(w.closed, w.flood > deckHeight(river(273), 273))
}
const deck = { x: river(273), y: 5.32, z: 273 }
let f = airborne(deck, 6)
tick(f, 3, 'Space')
assert(f.landed && !f.fail)
assert.equal(f.y, 5.32)
tick(f, 30)
assert.match(f.fail, /Floodwater/)
f = airborne(deck, 6, Math.PI)
tick(f, 3, 'Space')
assert.match(f.fail, /river/)
// Both sides of the footbridge are wet, while the deck carries the skids.
for (const x of [-163, -91, -38]) {
  const z = seraZ(x)
  const p = { x, z, y: seraWater(x, z) }
  f = airborne(p, 4)
  tick(f, 2, 'Space')
  assert.match(f.fail, /river/)
}
const crossing = { x: -59.63, z: 17, y: deckHeight(-59.63, 17) }
assert(crossing.y > seraWater(crossing.x, crossing.z))
f = airborne(crossing, 4)
tick(f, 2, 'Space')
assert(f.landed && !f.fail)
f = airborne(home)
f.fuel = 0.03
tick(f, 1)
assert.match(f.fail, /Fuel/)
f = airborne(home)
f.damage = 91
f.obstacle = () => 100
tick(f, 0.1)
assert.match(f.fail, /Airframe/)
f = airborne(home, 10)
f.obstacle = () => 55
tick(f, 0.4)
assert.equal(f.damage, 15)
assert.equal(score(f).damage, -90)
for (const p of calls) assert.equal(height(p.x, p.z), p.y)
f = createFlight(3)
tick(f, 1, 'KeyE')
assert.equal(f.stage, 'search')
f = createFlight(0)
tick(f, 1, 'ShiftLeft')
tick(f, 4, 'KeyE')
assert.equal(f.progress, 0)
console.log(
  '4 pad landings, refuelling and repair, 6 discoveries, flood transition, water strike, fuel, obstacle damage and rescue gates passed.',
)
