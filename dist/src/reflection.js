import * as T from './three.module.min.js'

// The mirrored view is kept in linear space. Its projection travels with its
// texture, so the river remains anchored between updates as the pilot moves.
export function riverMirror(scene, water, bed) {
  water.userData.mirrorSurface = true
  return planarMirror(scene, water, bed)
}

export function padMirror(scene, mesh, home) {
  mesh.userData.mirrorSurface = true
  const level = home.y + 0.35
  return planarMirror(scene, mesh, null, level, new T.Box3(
    new T.Vector3(home.x - 21, level - 0.1, home.z - 21),
    new T.Vector3(home.x + 21, level + 0.1, home.z + 21),
  ))
}

function planarMirror(scene, surface, bed, padLevel, padBounds) {
  const mirror = new T.PerspectiveCamera()
  const target = new T.WebGLRenderTarget(1, 1)
  const matrix = new T.Matrix4()
  const uniforms = {
    riverView: { value: matrix },
    riverImage: { value: target.texture },
    riverStrength: { value: 0 },
  }
  const up = new T.Vector3(0, 1, 0)
  const direction = new T.Vector3(),
    plane = new T.Plane()
  const clip = new T.Vector4(),
    corner = new T.Vector4()
  const frustum = new T.Frustum(),
    view = new T.Matrix4()
  const reaches = []
  // Only tiles touching the highest flood (8 m) need to trigger a pass.
  // Expand one grid step to cover triangles at the wet/dry boundary.
  const spacing = 2304 / 330
  if (padBounds) reaches.push(padBounds)
  for (let j = 0; bed && j <= 330; j += 8) {
    let left = Infinity,
      right = -Infinity
    for (let row = j; row < Math.min(331, j + 8); row++)
      for (let i = 0; i <= 330; i++)
        if (bed[row * 331 + i] <= 154) {
          left = Math.min(i, left)
          right = Math.max(i, right)
        }
    if (left <= right)
      reaches.push(
        new T.Box3(
          new T.Vector3((left - 166) * spacing, 2, (j - 166) * spacing),
          new T.Vector3((right - 164) * spacing, 8, (j - 157) * spacing),
        ),
      )
  }
  const previous = new T.Vector3(),
    rotation = new T.Quaternion()
  let then = -Infinity,
    busy = false
  const hidden = []
  const pad = !!padBounds
  scene.userData[pad ? 'reflectPad' : 'reflectRiver'] = (renderer, camera, f, quality = 1, capture = false) => {
    if (busy) return
    const level = pad ? padLevel : surface.position.y
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    let distance = Infinity
    for (const box of reaches) {
      if (frustum.intersectsBox(box)) distance = Math.min(distance, box.distanceToPoint(camera.position))
    }
    const range = pad ? 42 + 21 * quality : 250 + 180 * quality
    uniforms.riverStrength.value =
      camera.position.y > level + 0.18 ? 1 - T.MathUtils.smoothstep(distance, range * 0.58, range) : 0
    if (!uniforms.riverStrength.value) {
      then = -Infinity
      return
    }
    const time = pad ? (f.apron?.time ?? f.clock) : f.clock
    const age = time - then
    const interval = pad
      ? 0.032 + (1 - quality) * 0.071 + distance * 0.0016
      : 0.055 + (1 - quality) * 0.18 + distance * 0.00023
    if (
      !capture &&
      age >= 0 &&
      age < interval &&
      camera.position.distanceToSquared(previous) < (pad ? 0.045 : 49) &&
      Math.abs(rotation.dot(camera.quaternion)) > 0.998
    )
      return
    previous.copy(camera.position)
    rotation.copy(camera.quaternion)
    then = capture ? -Infinity : time
    // Keep specular glints above display white until final film mapping.
    if (target.width === 1 && renderer.extensions.has('EXT_color_buffer_float'))
      target.texture.type = T.HalfFloatType
    const longSide = pad ? (capture ? 1920 : 832 * quality) : 576 * quality
    const w = Math.round(longSide * Math.min(1, camera.aspect))
    target.setSize(w, Math.round(w / camera.aspect))
    mirror.position.copy(camera.position)
    mirror.position.y = 2 * level - camera.position.y
    camera.getWorldDirection(direction).reflect(up)
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(up)
    mirror.lookAt(direction.add(mirror.position))
    mirror.updateMatrixWorld()
    mirror.projectionMatrix.copy(camera.projectionMatrix)
    // Overscan leaves room at frame edges for moving wave normals.
    const p = mirror.projectionMatrix.elements
    p[0] *= 0.9
    p[5] *= 0.9
    matrix.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    // Make the flood plane the near clip plane in mirror camera space.
    // This cuts off the submerged terrain without material permutations.
    plane.set(up, -level - 0.025).applyMatrix4(mirror.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    corner.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14])
    clip.multiplyScalar(2 / clip.dot(corner))
    p[2] = clip.x
    p[6] = clip.y
    p[10] = clip.z + 1
    p[14] = clip.w
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()

    const active = renderer.getRenderTarget(),
      shadows = renderer.shadowMap
    const auto = shadows.autoUpdate,
      dirty = shadows.needsUpdate
    busy = true
    try {
      shadows.autoUpdate = shadows.needsUpdate = false
      // No reflected mirrors or screen effects. Pilot, airframe and rotor
      // remain within their own groups, inheriting normal scene visibility.
      for (const o of scene.children) {
        if (!o.visible || !o.geometry) continue
        const bounds = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere
        if (
          o.userData.mirrorSurface ||
          o.isPoints ||
          o.isLine ||
          (o.material.transparent && o.material.side !== T.BackSide) ||
          (bounds &&
            o.material.fog &&
            bounds.center.distanceTo(mirror.position) > bounds.radius + 540 &&
            o.position.lengthSq() < 0.01)
        ) {
          hidden.push(o)
          o.visible = false
        }
      }
      renderer.setRenderTarget(target)
      if (!renderer.autoClear) renderer.clear()
      renderer.render(scene, mirror)
    } finally {
      renderer.setRenderTarget(active)
      shadows.autoUpdate = auto
      shadows.needsUpdate = dirty
      for (const o of hidden) o.visible = true
      hidden.length = 0
      busy = false
    }
  }
  return uniforms
}
