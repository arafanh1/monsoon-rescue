import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import * as T from '../dist/src/three.module.min.js'
import { createPilot } from '../dist/src/pilot.js'
import { departure } from '../dist/src/departure.js'
import { rotorWash } from '../dist/src/wash.js'
import { createFlight, step } from '../dist/src/flight.js'

function run(f, frames, ...codes) {
  const pressed = new Set(codes)
  for (let i = 0; i < frames; i++) {
    const clock = f.clock
    step(f, pressed, 1 / 60)
    assert.equal(f.clock, clock + 1 / 60, 'World animation must continue across boarding')
  }
  assert(!f.fail, f.fail)
}
const scene = new T.Scene()
scene.userData.minerals = { map: new T.Texture() }
const wash = rotorWash(scene)
const rainy = createFlight(0, Math.PI)
const direct = createFlight(0, Math.PI)
departure(rainy)
run(rainy, 1800)
run(rainy, 80, 'KeyW')
wash(rainy)
const spray = scene.children[0]
assert(spray.visible && spray.material.uniforms.state.value.x === rainy.clock)
assert(direct.weather.flash && !rainy.weather.flash, 'Lightning must fade while walking')
assert.deepEqual(rainy.weather, { ...direct.weather, flash: false })
run(rainy, 1, 'Enter')
assert(!rainy.apron && rainy.apronDuration === rainy.clock)
run(rainy, 60, 'ShiftLeft')
run(direct, 60, 'ShiftLeft')
for (const key of ['rain', 'flood', 'sun', 'wind', 'dir'])
  assert(Math.abs(rainy.weather[key] - direct.weather[key]) < 1e-9)
assert.equal(rainy.time, direct.time)
assert.equal(rainy.fuel, direct.fuel)
for (const i of [0, 1, 2, 3, 4, 5]) {
  const f = createFlight(i, 0)
  departure(f)
  run(f, 60, 'ShiftLeft', 'KeyE')
  assert(f.landed && !f.apron.enter)
  run(f, 40, 'KeyS')
  run(f, 40, 'KeyD')
  run(f, 40, 'KeyA')
  run(f, 300, 'KeyW')
  assert(f.apron.distance < 0.01)
  run(f, 22, 'KeyE')
  assert(f.apron.enter > 0)
  if (i % 2) run(f, 1, 'Enter')
  else run(f, 210)
  assert(!f.apron && f.landed && !f.time && f.fuel === 100)
  if (i === 5) continue
  const p = f.task
  Object.assign(f, { x: p.x, y: p.y + 17, z: p.z, agl: 17, launched: true, landed: false, stage: 'site' })
  run(f, 46, 'KeyE')
  assert(f.cinematic)
  const anchor = [f.x, f.y, f.z, f.time, f.fuel]
  run(f, 80, 'ShiftRight', 'KeyW', 'KeyD')
  assert.deepEqual([f.x, f.y, f.z, f.time, f.fuel], anchor)
  run(f, 1, 'Enter')
  assert(!f.cinematic && f.stage === 'home' && !f.progress)
}
const data = readFileSync(new URL('../dist/assets/pilot.bin', import.meta.url))
const { mesh, pose } = createPilot([
  data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  new T.Texture(),
  new T.Texture(),
])
const boots = [[], []],
  geo = mesh.geometry,
  v = new T.Vector3()
for (let i = 0; i < geo.attributes.position.count; i++) {
  if (geo.attributes.position.getY(i) < 0.1) boots[Number(geo.attributes.position.getX(i) > 0)].push(i)
}
let worst = 0,
  swing = [0, 0]
for (let i = 0; i < 180; i++) {
  pose(i / 60, (i * 2.16 * 4.56) / 60, 1)
  mesh.updateMatrixWorld(true)
  mesh.skeleton.update()
  let feet = boots.map((list) => list.reduce((h, j) => Math.min(h, mesh.getVertexPosition(j, v).y), Infinity))
  swing = swing.map((h, j) => Math.max(h, feet[j]))
  worst = Math.max(worst, Math.abs(Math.min(...feet)))
}
console.log({
  joints: mesh.skeleton.bones.length,
  triangles: geo.index.count / 3,
  bootContactError: worst,
  bootSwing: swing,
})
assert(worst < 0.004 && Math.min(...swing) > 0.025)
console.log('Walking, seat, skip, locked transfer, mission clocks and planted soles passed.')
