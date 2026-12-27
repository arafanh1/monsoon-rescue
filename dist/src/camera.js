import { angle, clamp, smooth, height, deckHeight } from './flight.js'
import { clearance } from './valley.js'

// All easing runs on flight time, including camera recovery after a winch.
// Keep the boom anchored to the cabin. Smoothing the world position directly
// would put the camera inside the tail on an abrupt stop or reverse.
export function createChase(camera) {
  // Keep the unmodified chase composition available during scene changes.
  // The director can then end at the exact live shot even at low frame rates.
  const chasePose = camera.userData.chasePose = {
    eye: camera.position.clone(), aim: camera.position.clone(), rotation: camera.quaternion.clone(),
  }
  let flight, time, yaw, roll, pitch, speed, climb, approach, rise
  let dx, dy, dz, arm, finalB, holdRing, focus
  return function chase(f, target, distance) {
    const reset = f !== flight || f.clock < time
    const dt = reset ? 0 : f.clock - time
    if (!reset && dt === 0) {
      camera.position.copy(chasePose.eye)
      camera.quaternion.copy(chasePose.rotation)
      return
    }
    flight = f
    time = f.clock
    const follow = (previous, goal, rate) =>
      reset ? goal : previous + (goal - previous) * (1 - Math.exp(-rate * dt))
    yaw = reset ? f.yaw : yaw + angle(f.yaw - yaw) * (1 - Math.exp(-7 * dt))
    roll = follow(roll, f.bank, 4)
    pitch = follow(pitch, f.pitch, 5)
    speed = follow(speed, clamp(f.speed / 45), 3)
    climb = follow(climb, f.vy / 16, 3)

    const far = 108 + Math.min(135, f.agl * 0.7)
    const near = target && f.stage !== 'search' ? smooth((far - distance) / (far - 37)) : 0
    const look = f.lookYaw || 0, lookPitch = f.lookPitch || 0
    // The pilot can override the automatic approach composition at any time.
    const weight = near * smooth(f.agl / (f.stage === 'site' ? 4 : 10)) * (1-smooth(Math.hypot(look,lookPitch)*2.4))
    const m = (approach = follow(approach, weight, weight > approach ? 5 : 2.4))
    // Never retarget the view to a distant return marker. Fade out with the
    // last known offset to the winch instead, even if a waypoint disappears.
    const lock = near > 0 && !!target
    const limit = lock ? Math.min(1, 26 / Math.max(distance, 0.01)) : 0
    dx = follow(dx, lock ? (target.x - f.x) * limit : 0, lock ? 9 : 1.6)
    dz = follow(dz, lock ? (target.z - f.z) * limit : 0, lock ? 9 : 1.6)
    dy = follow(dy, lock ? clamp(target.y - f.y, -140, 0) : 0, lock ? 9 : 1.6)

    const azimuth = yaw + look - (0.56 - speed * 0.19 + 0.21 * m)
    const s = Math.sin(azimuth),
      c = Math.cos(azimuth)
    const pivot = f.y + 2.1
    const high = smooth((-dy - 24) / 87)
    const tilt = 0.207 + 0.092 * speed - 0.21 * pitch - 0.047 * climb
    let elevation = clamp(tilt + m * (0.66 + high * 0.52 - tilt)-lookPitch,-.56,1.46)
    // Fit both ends of the cable, including when a pilot overshoots the ring.
    const forward = dx * s - dz * c
    const side = dx * c + dz * s
    // Fit the actual ground circle, not just the two endpoints of the winch.
    // The near lip projects much larger than the far lip at low altitude.
    holdRing = follow(holdRing, f.stage === 'home' ? 21 : 25, 4)
    // A committed lift trades the empty perimeter for a closer view of the cable.
    // Release E and the full circle returns as the tension unwinds.
    focus = follow(
      focus,
      f.stage === 'site' ? smooth(f.progress / 0.36) * (1 - 0.39 * smooth((distance - 12) / 13)) : 0,
      5,
    )
    const ring = holdRing * (1 - 0.9 * focus),
      normal = 16 + speed * 1.8
    const halfFov = (camera.fov * Math.PI) / 360
    const topAngle = halfFov * (0.72 + focus * 0.095),
      bottomAngle = halfFov * (0.63 + focus * 0.11)
    const bounds = (range, tilt) => {
      const up = Math.sin(tilt),
        h = Math.cos(tilt)
      const groundDelta = dy - 1.55
      const nearA = Math.atan2(
        (forward - ring) * up + groundDelta * h,
        range + (forward - ring) * h - groundDelta * up,
      )
      const farA = Math.atan2(
        (forward + ring) * up + groundDelta * h,
        range + (forward + ring) * h - groundDelta * up,
      )
      const canopy = Math.atan2(5, range - 4)
      return [Math.min(nearA, -canopy), Math.max(farA, canopy)]
    }
    let fit = normal
    if (m > 0.001) {
      let low = 24 - 5 * focus,
        highArm = 122
      for (let i = 0; i < 7; i++) {
        const mid = (low + highArm) * 0.5
        const [lo, hi] = bounds(mid, elevation)
        if (hi - lo > topAngle + bottomAngle) low = mid
        else highArm = mid
      }
      const available = Math.tan(halfFov) * camera.aspect * 0.84
      const lateral = (ring + Math.abs(side) * 0.65) / available
      fit = Math.max(
        highArm,
        lateral - forward * Math.cos(elevation) + dy * Math.sin(elevation) + ring * 0.45,
      )
    }
    const desiredRadius = normal * clamp(1.08 / camera.aspect, 1, 1.65) * (1 - m) + m * fit
    const radius = (arm = follow(arm, desiredRadius, desiredRadius > arm ? 9 : 3.5))

    // Swing the boom upwards over terrain and roofs rather than pushing
    // the camera straight through a hillside. Ease back down more slowly.
    const reach = radius * Math.cos(elevation)
    let required = elevation
    for (let i = 1; i <= 14; i++) {
      const r = (reach * i) / 14
      const x = f.x - s * r,
        z = f.z + c * r
      const surface = Math.max(height(x, z), deckHeight(x, z), clearance(x, z), f.weather.flood)
      const slope = (surface + 1.6 - pivot) / r
      if (lookPitch>0 || slope > 0) required = Math.max(required, Math.atan(slope))
    }
    rise = Math.max(required, follow(rise, required, lookPitch ? 17 : 3.8))
    elevation = Math.min(1.48, rise)
    const h = Math.cos(elevation),
      up = Math.sin(elevation)
    camera.position.set(f.x - s * radius * h, pivot + radius * up, f.z + c * radius * h)
    // Frame in camera space so altitude and boom angle cannot move the
    // helicopter under the HUD. Keep some lead room on the pilot's right.
    const along = radius + forward * h - dy * up
    const scale = (m * radius) / Math.max(8, radius + along)
    const a = radius * 0.049 * (1 - m) + side * scale
    const [lo, hi] = bounds(radius, elevation)
    const bias = (lo + hi + bottomAngle - topAngle) * 0.5
    const followAngle = (0.09 - speed * 0.012 + pitch * 0.042) * (1 - m) + Math.tan(bias) * m
    finalB = follow(finalB, followAngle, 18)
    const b = radius * finalB
    chasePose.eye.copy(camera.position)
    chasePose.aim.set(f.x + c * a + s * up * b, pivot + h * b, f.z + s * a - c * up * b)
    camera.lookAt(chasePose.aim)
    camera.rotateZ(roll * 0.17 * (1 - m))
    chasePose.rotation.copy(camera.quaternion)
  }
}
