import * as T from './three.module.min.js'

// A small, world-aligned reflection probe rides above the skids. Spread the
// six views over multiple frames, reuse them at rest and omit the helicopter
// from its own reflection. The sky probe supplies light while it warms up.
export function glazing(renderer, scene) {
  const target = new T.WebGLCubeRenderTarget(320, {
    generateMipmaps: false,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  })
  const probe = new T.CubeCamera(0.7, 3980, target)
  probe.coordinateSystem = renderer.coordinateSystem
  probe.updateCoordinateSystem()
  const map = { value: target.texture },
    weight = { value: 0 }
  const faces = [0, 1, 4, 5, 2, 3]
  const hidden = []
  let index = 0,
    previous = -Infinity,
    wet = -1,
    last = -Infinity,
    ready = false
  function refresh(f, frame, capture, omitted) {
    const changed = f.clock < last
    last = f.clock
    if (changed) {
      index = 0
      previous = -Infinity
    }
    const pos = probe.position
    if (capture) index = 0
    if (!index) {
      const range = Math.hypot(pos.x - f.x, pos.z - f.z, pos.y - f.y - 2.14)
      if (
        !capture &&
        range < (f.agl < 25 ? 8 : 30) &&
        f.clock - previous < 6 &&
        Math.abs(f.weather.rain - wet) < 0.18
      )
        return
      pos.set(f.x, f.y + 2.14, f.z)
      probe.updateMatrixWorld(true)
    } else if (!capture && ready && frame % 3 !== 0) return
    const previousTarget = renderer.getRenderTarget(),
      shadows = renderer.shadowMap
    const auto = shadows.autoUpdate,
      dirty = shadows.needsUpdate
    try {
      shadows.autoUpdate = shadows.needsUpdate = false
      for (const obj of scene.children) {
        if (!obj.visible) continue
        if (
          omitted.includes(obj) ||
          obj.isLine ||
          obj.isPoints ||
          (obj.material?.transparent && obj.material.side !== T.BackSide)
        ) {
          obj.visible = false
          hidden.push(obj)
        }
      }
      do {
        const face = faces[index++]
        renderer.setRenderTarget(target, face)
        if (!renderer.autoClear) renderer.clear()
        renderer.render(scene, probe.children[face])
      } while (capture && index < 6)
      if (index === 6) {
        ready = true
        index = 0
        previous = f.clock
        wet = f.weather.rain
      }
    } finally {
      renderer.setRenderTarget(previousTarget)
      shadows.autoUpdate = auto
      shadows.needsUpdate = dirty
      for (const obj of hidden) obj.visible = true
      hidden.length = 0
    }
  }
  return {
    map,
    weight,
    render(f, frame, capture, omitted) {
      refresh(f, frame, capture, omitted)
      if (ready) weight.value = capture ? 1 : Math.min(1, weight.value + 0.082)
    },
  }
}
