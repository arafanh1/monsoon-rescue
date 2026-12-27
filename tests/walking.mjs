import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import * as T from '../dist/src/three.module.min.js'
import { boarding } from '../dist/src/boarding.js'
import { departure, disembark, pilotPosition, footHeight } from '../dist/src/departure.js'
import { createFlight, step, home, pads, river, range } from '../dist/src/flight.js'
import { skidHeight } from '../dist/src/touchdown.js'

const f = createFlight(5)
function run(n, ...codes) {
  const keys = new Set(codes)
  for (let i = 0; i < n; i++) step(f, keys, 1 / 60)
  assert(!f.fail)
}
assert(!disembark(createFlight(0)))
f.landed = false
assert(!disembark(f))
f.landed = true
departure(f)
run(300, 'KeyS')
assert(pilotPosition(f).x > home.x + 21)
assert.equal(pilotPosition(f).y, home.y + 0.17)
f.lookYaw = Math.PI / 2
run(120, 'KeyW')
assert(pilotPosition(f).z < home.z - 5)
run(1, 'Enter')
assert(!f.apron && !pilotPosition(f))
run(100)
const forecast = f.weather
Object.assign(f, pads[1], {yaw: Math.PI / 2})
assert(disembark(f))
assert(Math.abs(pilotPosition(f).z - f.z - 2.5) < 1e-6)
run(160, 'KeyW')
assert(f.apron.distance < 0.01)
run(229, 'KeyE')
assert(!f.apron)
assert(Math.abs(f.weather.rain - forecast.rain) < 1e-8)
f.obstacle = () => 250
assert(!disembark(f))
f.obstacle = (x,z) => z > f.z + 6 ? 200 : -Infinity
assert(disembark(f))
run(120, 'KeyS', 'ShiftLeft')
assert(f.apron.x > 5.9 && f.apron.x <= 6)
run(1, 'Enter')
Object.assign(f, {x:river(0), y:-3, z:0, obstacle:null})
assert(!disembark(f))
Object.assign(f, {x:range-1, yaw:0})
assert(!disembark(f))

// Run the real skinned pilot, boot contact and camera without creating a GPU context.
const ctx = new Proxy({}, {get: () => () => ctx})
globalThis.document = {createElement: () => ({getContext: () => ctx})}
const { Batch } = await import('../dist/src/scene.js')
const data = readFileSync(new URL('../dist/assets/pilot.bin', import.meta.url))
const root = new T.Group(), camera = new T.PerspectiveCamera()
const render = boarding({root, body: new T.Group(), door: new T.Group(), opened: {}},
  [data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength), new T.Texture(), new T.Texture()], Batch)
Object.assign(f, pads[2])
assert(disembark(f))
root.position.set(f.x, skidHeight(f), f.z)
const mesh = root.children[0], pos = mesh.geometry.attributes.position
const soles = Array.from({length:pos.count}, (_, i) => i).filter(i => pos.getY(i) < 0.008)
const p = new T.Vector3()
let error = 0
for (let i = 0; i < 290; i++) {
  if (i < 92) run(1)
  else run(1, 'KeyS')
  render(camera, f)
  assert(Number.isFinite(camera.position.y) && camera.position.x - f.x > 4)
  if (i < 120) continue
  let low = Infinity
  for (const index of soles) {
    mesh.localToWorld(mesh.getVertexPosition(index, p))
    low = Math.min(low, p.y - footHeight(f, p.x - f.x, p.z - f.z))
  }

  error = Math.max(error, Math.abs(low))
}
assert(error < .012, String(error))
f.lookYaw = Math.PI / 2
f.lookPitch = .45
render(camera, f)
camera.getWorldDirection(p)
assert(p.z < -.8 && p.y > .1)
run(1, 'Enter')
Object.assign(f, home)
departure(f)
run(1350, 'KeyD', 'ShiftLeft')
assert(pilotPosition(f).z < home.z - 78)
assert(Math.abs(pilotPosition(f).y - home.y) > 0.1)
console.log('Walking, exit, boarding, weather, terrain, camera and collisions passed. Maximum sole error (m)',error)




