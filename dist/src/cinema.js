import { Vector3 } from './three.module.min.js'
import { smooth, clamp, angle, height, deckHeight } from './flight.js'
import { clearance } from './valley.js'

// An uninterrupted tracking shot. Plot the path relative to the hook so
// the load remains in frame even at the edge of the hover zone. Spherical
// interpolation keeps the lens outside the subject when circling it.
export function directTransfer(camera, f, cable) {
  const t = f.progress
  if (!f.cinematic || f.stage !== 'site' || !(t >= 0 && t <= 1)) return
  const p = f.task, cargo = !!p.supplies, multi = p.people > 1
  const hook = cable.userData.hook
  const chase = camera.userData.chasePose
  const entry = smooth(t / .405), depart = smooth((t - .585) / .415)
  const weight = entry * (1 - depart)
  const moving = cargo ? t < .5 : t > .5
  const ground = new Vector3(p.x, p.y, p.z + (p.people === 4 ? 2.5 : 0))
  const aim = moving ? hook.clone() : ground.clone()
  if (moving) aim.y -= cargo ? 1.66 : multi ? 3.32 : 2.102
  aim.y += cargo ? .84 : multi ? 1.23 : 1.04

  const liveAim = chase?.aim || new Vector3(f.x, f.y + 1.7, f.z)
  const liveEye = chase?.eye || new Vector3(f.x + 9, f.y + 9, f.z + 13)
  const offset = liveEye.clone().sub(liveAim)
  const liveAngle = Math.atan2(offset.x, offset.z)
  const liveHeight = Math.atan2(offset.y, Math.hypot(offset.x, offset.z))
  const aspect = clamp(1.5 / camera.aspect, 1, 1.35)
  // Favour a downward three-quarter profile when close to the fuselage.
  // The small lateral sweep gives the pickup some parallax during the hold.
  const sweep = .76 * (smooth(t) - .5)
  const bearing = Math.atan2(f.x - ground.x, f.z - ground.z)
  const face = cargo ? (f.index === 4 ? -2.12 : .94) :
    multi ? (f.index === 2 ? .41 : 1.38) : bearing + .43
  const change = clamp(angle(face - liveAngle), -1.24, 1.24)
  const heading = liveAngle + (change + sweep) * weight
  const elevation = liveHeight * (1 - weight) + (.084 + .057 * (1 - t)) * weight
  const close = (multi ? 4.69 : cargo ? 4.39 : 3.59) * aspect
  const radius = offset.length() * (1 - weight) + close * weight
  aim.lerp(liveAim, 1 - weight)
  const reach = Math.cos(elevation) * radius
  const eye = new Vector3(Math.sin(heading) * reach, Math.sin(elevation) * radius,
    Math.cos(heading) * reach).add(aim)
  // Pass beside the rotor plane. Choose one side for the entire shot
  // and ease outwards before reaching the blade tips, then clear the keel.
  const u = Math.sin(heading), v = Math.cos(heading)
  const along = (eye.x - f.x) * u + (eye.z - f.z) * v
  const tangent = liveAngle + change * .61
  const side = ((ground.x - f.x) * Math.cos(tangent) - (ground.z - f.z) * Math.sin(tangent)) < 0 ? -1 : 1
  const across = ((eye.x - f.x) * v - (eye.z - f.z) * u) * side
  const gate = smooth((eye.y - f.y + 1.3) / 4) * smooth((f.y + 16 - eye.y) / 11)
  const skirt = 9.35 * (1 - smooth(Math.abs(along) / 16.7))
  const drift = Math.max(0, skirt - across) * smooth((17 - Math.abs(along)) / 9) *
    gate * smooth(weight / .3) * smooth((16 - Math.abs(across)) / 8)
  eye.x += drift * side * v
  eye.z -= drift * side * u
  const point = new Vector3()
  for (let i = 2; i <= 14; i++) {
    const u = i / 14
    point.lerpVectors(aim, eye, u)
    const x = point.x, z = point.z
    const top = Math.max(height(x, z), deckHeight(x, z), clearance(x, z), f.weather.flood)
    eye.y += Math.max(0, (top + .64 - point.y) / u) * weight
  }
  camera.position.copy(eye)
  camera.lookAt(aim)
  if (chase) camera.quaternion.slerp(chase.rotation, (1 - weight) ** 9)
  camera.userData.shotFocus = eye.distanceTo(aim)
}
