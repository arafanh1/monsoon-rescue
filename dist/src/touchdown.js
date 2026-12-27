import { Vector3 } from './three.module.min.js'
import { height, deckHeight, smooth, home, pads, dist, clamp } from './flight.js'

const ease = (t, start, end) => smooth((t - start) / (end - start))
const transfer = (kind) => kind === 'rescue' || kind === 'delivery'
function world(f, x, y, z) {
  const s = Math.sin(f.yaw),
    c = Math.cos(f.yaw)
  return new Vector3(f.x + x * c - z * s, f.y + y, f.z + z * c + x * s)
}
function floor(v) {
  return Math.max(
    height(v.x, v.z),
    deckHeight(v.x, v.z),
    ...[home, ...pads].map((p) => (dist(v, p) < 21 ? p.y + 0.38 : -Infinity)),
  )
}
export function skidHeight(f) {
  if (f.agl > 2) return f.y + 0.46
  const contact = Math.max(f.y, floor(f) + f.agl) + 0.054
  return contact + (f.y + 0.46 - contact) * ease(f.agl, 0, 2)
}

export function directLanding(f, camera, heli, cabin, clearance) {
  const { t, kind } = f.arrival
  const action = transfer(kind),
    delivery = kind === 'delivery'
  const settle = 1 - ease(t, 0, 0.115)
  heli.root.position.y = Math.max(f.y, floor(f)) + 0.054 + settle * 0.075
  heli.body.rotation.set(0.022 * settle, 0, -0.015 * settle)
  const open = action ? ease(t, 0.085, 0.215) * (1 - ease(t, 0.79, 0.9)) : 0
  heli.opened.value = open
  heli.door.visible = open > 0.001
  heli.door.rotation.y = 1.4 * open
  for (const part of cabin) part.visible = heli.door.visible

  // Start and finish on the live boom. Move down the starboard side
  // without jumping across the aircraft when the cabin door opens.
  const chase = camera.userData.chasePose
  const entry = ease(t, 0, action ? .305 : .42)
  const exit = ease(t, action ? .73 : .58, 1)
  const weight = entry * (1 - exit)
  let eye, aim
  if (action) {
    const track = ease(t, .105, .81)
    const focus = delivery ? 2.15 + 1.19 * track : 2.82 - 1.37 * track
    eye = world(f, 6.32 - .85 * track, 1.13 + .72 * track, 3.86 - 2.12 * track)
    aim = world(f, focus, 1.14, -1.09)
  } else {
    const sweep = ease(t, 0, 1)
    const a = .82 - (kind === 'base' ? 1.48 : 1.04) * sweep
    eye = world(f, 11.5 * Math.cos(a), 1.28 + 2.6 * sweep, 11.5 * Math.sin(a))
    aim = world(f, .28, 1.41, 1.28)
  }
  if (chase) {
    eye.lerp(chase.eye, 1 - weight)
    aim.lerp(chase.aim, 1 - weight)
  }
  const sample = new Vector3()
  for (let i = 1; i <= 10; i++) {
    const u = i / 10
    sample.lerpVectors(aim, eye, u)
    const top = Math.max(floor(sample), clearance(sample.x, sample.z), f.weather.flood)
    eye.y += Math.max(0, (top + 0.6 - sample.y) / u)
  }
  camera.position.copy(eye)
  camera.lookAt(aim)
  if (chase) camera.quaternion.slerp(chase.rotation, (1 - weight) ** 9)
  camera.userData.shotFocus = eye.distanceTo(aim)
}

function walk(o, f, i, x, z, speed, climb, carry, size) {
  const pos = world(f, x, 0, z)
  pos.y = floor(pos) + 0.025
  pos.y += (f.y + 0.825 - pos.y) * climb
  o.visible = true
  o.position.copy(pos)
  o.rotation.y = -f.yaw - Math.PI / 2
  o.scale.setScalar(size)
  o.userData.animate({ t: f.clock, index: i, walking: true, hoisted: false, thermal: false })
  const bones = o.children[0]?.skeleton?.bones
  if (!bones) return
  o.children.at(-1).visible = climb < 0.07
  const phase = (x * 5) / size
  const step = Math.sin(Math.PI * climb)
  bones[1].rotation.x = 0.12 + step * 0.33 + carry * 0.08
  bones[2].rotation.x = -0.05
  for (let j = 0; j < 2; j++) {
    const k = 3 + 5 * j,
      s = j ? 1 : -1
    const stride = s * speed * Math.sin(phase)
    const knee = 0.68 * speed * Math.max(0, s * Math.cos(phase)) ** 2 + step * (j ? 0.92 : 0.31)
    bones[k].rotation.x = -0.39 * stride - 0.68 * knee
    bones[k + 1].rotation.x = knee
    bones[k + 2].rotation.x = -(bones[k].rotation.x + knee) * 0.92
    bones[k + 3].rotation.set(0.29 * stride * (1 - carry) - 0.85 * carry - 0.52 * step, 0, -s * 0.12)
    bones[k + 4].rotation.set(-0.3 - 0.48 * carry, 0, 0)
  }
}

export function landingParty(f, party, people, straps, crate, contact, medicine, emergency) {
  const { t, kind } = f.arrival
  if (!transfer(kind)) return
  party.visible = true
  party.position.set(0, 0, 0)
  straps.visible = false
  for (const o of people) o.visible = false
  if (kind === 'rescue') {
    const count = f.task.people
    for (let i = 0; i < count; i++) {
      // One queue with staggered step-ups onto the same sill.
      const end = 0.77 - 0.121 * (count - i - 1)
      const remain = (end - t) * 7
      if (remain <= 0) continue
      const x = 0.57 + Math.min(1.78 * remain, 3.7 + i * 0.86)
      const climb = 1 - ease(x, 1.02, 2.03)
      const size = count === 4 ? [0.96, 0.91, 0.72, 0.8][i] : 0.95 - i * 0.03
      walk(people[i], f, i, x, -1.12, (1 - climb) * ease(3.7 + i * 0.86 - x, 0, 0.22), climb, 0, size)
    }
  } else {
    const take = ease(t, 0.25, 0.431),
      haul = ease(t, 0.431, 0.78)
    const x = 0.45 + 1.44 * take + 2.2 * haul
    const y = 1.01 - 0.24 * take
    crate.visible = true
    contact.visible = false
    medicine.visible = f.task.supplies === 2
    emergency.visible = !medicine.visible
    crate.scale.setScalar(0.44)
    crate.rotation.y = -f.yaw
    crate.position.copy(world(f, x, y, -1.12))
    crate.position.y += haul * (floor(crate.position) - f.y)
    const meet = ease(t, 0.09, 0.385)
    const rx = 4.86 - 1.96 * meet + 2.2 * haul
    walk(people[1], f, 1, rx, -1.12, clamp(Math.abs(rx - 2.9) * 4), 0, ease(t, 0.29, 0.407), 1)
  }
}
