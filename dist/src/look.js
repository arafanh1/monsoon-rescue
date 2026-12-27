import { angle, clamp } from './flight.js'

// Pointer capture belongs to the view, never to the aircraft input state.
// In an embedded browser without Pointer Lock the same movement works inside
// the viewport. Reacquire only after a real click, not by trapping Escape.
export function mouseLook(current, active, pause) {
  let drag = false,
    requested = false,
    release = false,
    lost = 0
  const canvas = () => document.getElementById('world')
  const locked = () => !!document.pointerLockElement && document.pointerLockElement === canvas()
  function capture() {
    if(document.body.classList.contains('touchOn'))return
    const el = canvas()
    if (!el?.requestPointerLock || locked() || requested) return
    requested = true
    release = false
    try {
      const job = el.requestPointerLock()
      job?.catch(() => {
        requested = false
      })
    } catch {
      requested = false
    }
  }
  function unlock() {
    release = true
    drag = false
    if (locked()) document.exitPointerLock()
  }
  document.addEventListener('pointerlockerror', () => {
    requested = false
  })
  document.addEventListener('pointerlockchange', () => {
    requested = false
    if (locked()) {
      if (release) unlock()
      return
    }
    if (!release && active()) {
      lost = performance.now()
      pause()
    }
    release = false
  })
  addEventListener('mousedown', (e) => {
    if (!active() || e.target !== canvas()) return
    if (e.button === 1) {
      reset()
      return
    }
    if (e.button !== 0) return
    drag = true
    if (!locked()) capture()
  })
  addEventListener('mouseup', () => (drag = false))
  function reset() {
    const f = current()
    if (f) f.lookYaw = f.lookPitch = 0
  }
  addEventListener('mousemove', (e) => {
    const f = current()
    if (!active() || !f || f.dispatch || f.cinematic || f.apron?.enter || f.apron?.exit || f.tuning) return
    if (!locked() && !drag && e.target !== canvas()) return
    if (!Number.isFinite(e.movementX) || !Number.isFinite(e.movementY)) return
    f.lookYaw = angle((f.lookYaw || 0) + e.movementX * 0.0032)
    f.lookPitch = clamp((f.lookPitch || 0) - e.movementY * 0.0027, -1.13, 0.78)
  })
  return { capture, unlock, reset, locked, justLost: () => performance.now() - lost < 180 }
}
