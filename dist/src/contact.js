import * as T from './three.module.min.js'
import { height, home, pads, deckHeight } from './flight.js'
import { footHeight } from './departure.js'

// Follow each animated ankle independently of the broad body shadow.
// Roll off quickly as the swinging foot lifts or steps into the cabin.
function bootContacts(scene, root) {
  const pilot = root.children.find(o => o.isSkinnedMesh)
  if (!pilot) return
  const point = new T.Vector3()
  const plane = new T.PlaneGeometry(.48, .66).rotateX(-Math.PI / 2)
  const feet = ['boot0', 'boot1'].map(name => {
    const bone = pilot.skeleton.getBoneByName(name)
    const mesh = new T.Mesh(plane, new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { lift: { value: 0 } },
      vertexShader: `
        varying vec2 offset;
        void main(){
          offset = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 offset;
        uniform float lift;
        void main(){
          vec2 q=offset/(vec2(.091,.18)+lift*.21);
          float shade=.56*exp(-dot(q,q))*(1.-smoothstep(.0,.21,lift));
          gl_FragColor=vec4(.002,.004,.006,shade);
          #include <colorspace_fragment>
        }`,
    }))
    mesh.visible = false
    scene.add(mesh)
    return { bone, mesh }
  })
  return f => {
    for (const { bone, mesh } of feet) {
      mesh.visible = false
      if (!f.apron || !pilot.visible || !bone) continue
      point.set(0, -.112, .057).applyMatrix4(bone.matrixWorld)
      root.worldToLocal(point)
      const floor = footHeight(f, point.x, point.z)
      const lift = Math.max(0, point.y + root.position.y - floor)
      if (lift >= .21) continue
      mesh.visible = true
      mesh.material.uniforms.lift.value = lift
      mesh.position.copy(point).applyMatrix4(root.matrixWorld)
      mesh.position.y = floor + .011
      mesh.rotation.y = pilot.rotation.y + root.rotation.y
    }
  }
}

export function aircraftContact(scene, heli) {
  const boots = bootContacts(scene, heli.root)
  const sites = [home, ...pads]
  // Match the terrain triangles exactly, including their diagonal.
  const step = 2304 / 330
  const grid = new T.PlaneGeometry(4 * step, 4 * step, 4, 4).rotateX(-Math.PI / 2)
  const pos = grid.attributes.position
  const center = new T.Vector2(), heading = new T.Vector2()
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      center: { value: center }, heading: { value: heading }, gap: { value: 0 },
    },
    vertexShader: `
      uniform vec2 center, heading;
      varying vec2 p;
      void main() {
        vec4 world = modelMatrix * vec4(position,1.);
        vec2 d = world.xz-center;
        p = vec2(dot(d,heading),dot(d,vec2(-heading.y,heading.x)));
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float gap;
      void main() {
        vec2 q = (p+vec2(0.,.35))/(vec2(1.72,2.74)+gap*.24);
        float belly = .6 * exp(-dot(q,q)) / (1.+gap*.24);
        vec2 s = vec2(abs(p.x)-1.36,max(0.,abs(p.y+.16)-1.59));
        float r = max(0.,length(s)-.046);
        float rail = .59*exp(-pow(r/(.103+gap*.4),2.)) + .23*exp(-pow(r/.34,2.));
        float ao = belly+(1.-belly)*rail/(1.+gap*5.);
        gl_FragColor = vec4(.003,.007,.011,ao*(1.-smoothstep(4.,9.,gap)));
        #include <colorspace_fragment>
      }`,
  })
  const shadow = new T.Mesh(grid, material)
  shadow.frustumCulled = false
  scene.add(shadow)
  let lastX, lastZ, lastLevel
  return function update(f) {
    boots?.(f)
    const gap = Math.max(0, f.agl ?? 0)
    shadow.visible = gap < 9
    if (!shadow.visible) return
    const pad = sites.find(a => Math.hypot(a.x-f.x, a.z-f.z) <= 21)
    const level = pad ? pad.y + .44 : deckHeight(f.x, f.z) + .03
    const x = Math.round(f.x / step) * step, z = Math.round(f.z / step) * step
    const angle = -heli.root.rotation.y
    center.set(f.x, f.z)
    heading.set(Math.cos(angle), Math.sin(angle))
    material.uniforms.gap.value = gap
    if (x === lastX && z === lastZ && level === lastLevel) return
    lastX = x
    lastZ = z
    lastLevel = level
    shadow.position.set(x, 0, z)
    for (let i = 0; i < pos.count; i++) {
      const y = height(x + pos.getX(i), z + pos.getZ(i))
      pos.setY(i, Math.max(y + .028, level))
    }
    pos.needsUpdate = true
  }
}
