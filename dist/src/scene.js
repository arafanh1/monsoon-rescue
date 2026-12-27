import {loadAirframe,fitAirframe} from './airframe.js'
import {createDispatch} from './dispatch.js'
import { roadside } from './roadside.js'
import { glazing } from './glazing.js'
import { createRelays } from './relays.js'
import { aircraftContact } from './contact.js'
import { rotorWash } from './wash.js'
import { createSky } from './sky.js'
import { finishPad } from './minerals.js'
import { optics } from './optics.js'
import { boarding } from './boarding.js'
import { directTransfer } from './cinema.js'
import { directLanding, skidHeight } from './touchdown.js'
import { clearance } from './valley.js'
import { createChase } from './camera.js'
import { landscape } from './ground.js'
import * as T from './three.module.min.js'
import { height, home, clamp, target, dist } from './flight.js'
const P = Math.PI,
  V = T.Vector3,
  C = T.Color
const red = 0xeb301d,
  black = 0x16212c,
  ice = 0xfff6e2,
  steel = 0x657780,
  gold = 0xffb127,
  glass = 0x19394b
export function rng(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
const cube = new T.BoxGeometry(),
  ball = new T.SphereGeometry(1, 16, 10),
  tube = new T.CylinderGeometry(1, 1, 1, 10)
function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(geometry, material)
  obj.position.set(x, y, z)
  parent.add(obj)
  return obj
}
function group(parent, x = 0, y = 0, z = 0) {
  const obj = new T.Group()
  obj.position.set(x, y, z)
  parent.add(obj)
  return obj
}
// Static geometry shares a single draw call per batch. Vertex colours stay in linear space.
export class Batch {
  p = []
  c = []
  normals = []
  tri(a, b, d, col) {
    this.p.push(...a, ...b, ...d)
    let c = col.isColor ? col : new C(col)
    for (let j = 0; j < 3; j++) this.c.push(c.r, c.g, c.b)
  }
  add(geo, col, x, y, z, w, h, d, rot) {
    const pos = geo.attributes.position,
      ix = geo.index,
      v = new V(),
      q = rot?.isQuaternion ? rot : new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0, 0, 0])))
    const c = col.isColor ? col : new C(col)
    for (let i = 0; i < (ix?.count ?? pos.count); i++) {
      v.fromBufferAttribute(pos, ix ? ix.getX(i) : i)
      v.set(v.x * w, v.y * h, v.z * d).applyQuaternion(q)
      this.p.push(v.x + x, v.y + y, v.z + z)
      v.fromBufferAttribute(geo.attributes.normal, ix ? ix.getX(i) : i)
      v.set(v.x / w, v.y / h, v.z / d)
        .normalize()
        .applyQuaternion(q)
      this.normals.push(v.x, v.y, v.z)
      this.c.push(c.r, c.g, c.b)
    }
  }
  box(...a) {
    this.add(cube, ...a)
  }
  round(...a) {
    this.add(ball, ...a)
  }
  rod(col, a, b, r, top = 1, n = 8) {
    const v = new V(...b).sub(new V(...a)),
      l = v.length(),
      q = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), v.normalize())
    this.add(
      top === 1 ? tube : new T.CylinderGeometry(top, 1, 1, n),
      col,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      l,
      r,
      q,
    )
  }
  finish(parent, gloss = false) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    if (gloss && this.normals.length === this.p.length)
      g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    else g.computeVertexNormals()
    this.c = []
    this.p = []
    return mesh(
      parent,
      g,
      gloss
        ? new T.MeshPhongMaterial({ vertexColors: true, shininess: 27, specular: 0x383a3b })
        : new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    )
  }
}
export function aircraft(scene,skin) {
  const root = group(scene), body = group(root, 0, 1.6)
  const door = group(body, 1.24, 0, -1.814)
  const opened = { value:0 }
  fitAirframe(scene,body,door,opened,skin)
  const mastZ=.326, mastY=1.614, tailY=.422, tailZ=7.127
  const rotor = group(body, 0, mastY, mastZ),
    tail = group(body, 0, tailY, tailZ)
  const lining = new T.Mesh(new T.CylinderGeometry(.514,.514,.28,48,1,true),new T.MeshStandardMaterial({color:0x333842,side:T.DoubleSide}))
  lining.position.set(0,tailY,tailZ)
  lining.rotation.z=Math.PI/2
  body.add(lining)
  const fan=new Batch()
  fan.rod(steel,[0,-.19,0],[0,.19,0],.113,1.06,20)
  for(let i=0;i<10;i++){
    const a=2*Math.PI*i/10
    fan.box(black,.302*Math.sin(a),0,.302*Math.cos(a),.092,.046,.441,
      new T.Quaternion().setFromEuler(new T.Euler(0,a,.31,'YXZ')))
  }
  fan.finish(tail,true)
  const lens=mesh(body,ball,new T.MeshBasicMaterial({color:0xffe8ac}),0,-.89,-2.597)
  lens.scale.set(.118,.103,.084)
  for (const side of [-1,1]) {
    const nav = mesh(body,ball,new T.MeshBasicMaterial({color:side>0?0x26ffa3:0xff2814}),side*.618,.316,5.404)
    nav.scale.set(.051,.035,.067)
  }
  // Integrate each blade over part of its rotation for a soft shutter trail.
  for (const [hub, r, n] of [
    [rotor, 6.26, 4],
    [tail, 0.51, 10],
  ]) {
    const canvas = document.createElement('canvas')
    const d = (canvas.width = canvas.height = hub === rotor ? 1024 : 256)
    const c = canvas.getContext('2d')
    c.translate(d / 2, d / 2)
    c.scale(d / 2, d / 2)
    const main = hub === rotor
    // Continuous tip streaks and a low-opacity veil between blade passes.
    for (const [radius, width, color, alpha] of [
      [0.5, 0.99, '#14232b', main ? 0.058 : 0.25],
      [0.92, 0.016, '#ffdf9f', main ? 0.026 : 0.25],
      [0.969, 0.043, '#ff701f', main ? 0.026 : 0.09],
      [0.993, 0.009, '#ffde94', main ? 0.037 : 0.21],
    ]) {
      c.beginPath()
      c.arc(0, 0, radius, 0, P * 2)
      c.globalAlpha = alpha
      c.strokeStyle = color
      c.lineWidth = width
      c.stroke()
    }
    for (let i = 0; i < n; i++) {
      c.rotate((2 * P) / n)
      c.save()
      for (let j = -12; j < 78; j++) {
        c.save()
        c.rotate((j * 0.041) / n)
        c.globalAlpha = (main ? 0.055 : 0.078) * (1 - Math.abs(j / (j >= 0 ? 78 : 12))) ** 1.4
        c.fillStyle = '#061119'
        c.fillRect(0.13, -0.026, 0.78, 0.052)
        c.fillStyle = '#fff1ba'
        c.fillRect(0.91, -0.026, 0.019, 0.052)
        c.fillStyle = '#ff6712'
        c.fillRect(0.944, -0.026, 0.043, 0.052)
        c.fillStyle = '#ffefac'
        c.fillRect(0.987, -0.026, 0.012, 0.052)
        c.restore()
      }
      c.restore()
    }
    const tex = new T.CanvasTexture(canvas)
    tex.colorSpace = T.SRGBColorSpace
    tex.anisotropy = 8
    const disc = mesh(
      hub,
      new T.PlaneGeometry(r * 2, r * 2),
      new T.MeshBasicMaterial({ map: tex, transparent: true, side: T.DoubleSide, depthWrite: false }),
    )
    disc.material.forceSinglePass = true
    disc.rotation.x = -P / 2
  }
  const hub = new Batch()
  // Pitch the airfoils up slightly so the rotor still has a silhouette
  // at the grazing view angle of the chase camera. One shared draw.
  const blades = new Batch()
  for (let i = 0; i < 4; i++) {
    const a = (i * P) / 2,
      panel = (col, u, v, width = 0.309) => {
        const q = new T.Quaternion().setFromEuler(new T.Euler(0, a, 0.116, 'YXZ'))
        const mid = 0.5 * (u + v)
        blades.box(col, mid * Math.sin(a), 0, mid * Math.cos(a), width, 0.081, v - u, q)
      }
    panel(0x0e171f, 0.85, 5.67)
    panel(0xffe5a1, 5.67, 5.79)
    panel(0x161c20, 5.79, 5.9)
    panel(0xff641f, 5.9, 6.18)
    panel(0xffdb82, 6.18, 6.26)
    const point = (r) => [r * Math.sin(a), 0, r * Math.cos(a)]
    hub.rod(steel, point(0.24), point(0.86), 0.075)
    hub.rod(black, point(0.63), point(0.95), 0.089)
    hub.rod(black, point(0.37), point(0.45), 0.093)
  }
  hub.finish(rotor, true)
  const foils = blades.finish(rotor, true)
  Object.assign(foils.material, { transparent: true, opacity: 0.24, depthWrite: false, shininess: 10 })
  foils.material.specular.set(0x0d161e)
  foils.renderOrder = 1
  tail.rotation.z = -P / 2
  const lamp = mesh(body, ball, new T.MeshBasicMaterial({ color: 0xff654a }), 0, 2.149, 7.81)
  lamp.scale.set(0.054, 0.052, 0.06)
  return { root, body, rotor, tail, lamp, door, opened }
}

export function pad(b, p) {
  let { x, y, z } = p
  b.rod(0x333e42, [x, y - 0.45, z], [x, y + 0.27, z], 21, 1.001, 64)
  b.rod(0xf5b22f, [x, y + 0.28, z], [x, y + 0.32, z], 17.5, 1.001, 64)
  b.rod(0x384448, [x, y + 0.32, z], [x, y + 0.35, z], 16.7, 1.001, 64)
  b.box(ice, x, y + 0.4, z, 8, 0.04, 2.25)
  for (let s of [-1, 1]) b.box(ice, x + s * 4.46, y + 0.4, z, 2.23, 0.05, 14)
  for (let i = 0; i < 16; i++) {
    const a = (i * P) / 8
    b.box(gold, x + 20 * Math.sin(a), y + 0.43, z + 20 * Math.cos(a), 1.6, 0.4, 0.52, [0, a, 0])
  }
}

for (const key of ['fog_pars_vertex', 'fog_pars_fragment']) T.ShaderChunk[key] += '\nvarying vec3 vMist;\n'
T.ShaderChunk.fog_vertex += `
#ifdef USE_FOG
  vMist = mvPosition.xyz * mat3(viewMatrix);
#endif
`
T.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  float depth = length(vMist);
  float layer = 1.0 - smoothstep(36.,185.,vMist.y + cameraPosition.y);
  float forwardScatter = pow(max(0.,dot(vMist,vec3(.82,.36,-.44)) / max(1.,depth)),6.);
  float optical = max(0.,depth-25.) * fogDensity * (.81 + layer*.49);
  float veil = .96*(1.0-exp(-optical*(.39+optical)));
  vec3 tint = fogColor + vec3(.34,.16,.025)*forwardScatter*clamp(2.1-775.*fogDensity,0.,1.);
  // Low cloud partially shades the valley floor. This is in world space,
  // so aircraft and vegetation on the same patch cool together.
  vec3 wp=vMist+cameraPosition;
  vec2 projected=wp.xz-wp.y*vec2(1.22,-.68);
  float cover=sin(projected.x*.015+projected.y*.021)+.7*sin(projected.y*.015-projected.x*.012)+.32*cos(projected.x*.034+projected.y*.04);
  float shade=smoothstep(-.85,.92,cover)*smoothstep(8.,35.,depth);
  float breaks=smoothstep(.94,1.85,-cover)*smoothstep(55.,210.,depth)*(1.-smoothstep(365.,795.,depth));
  gl_FragColor.rgb*=mix(vec3(1.03,1.01,.98),vec3(.69,.79,.87),shade);
  tint+=vec3(.073,.045,.017)*breaks*clamp(2.18-830.*fogDensity,.08,1.);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,tint,veil);
  gl_FragColor.rgb+=vec3(.015,.013,.008)*breaks*(1.-veil);
#endif
`
// A continuous outer rim gives the exact E-key radius. Larger clipped
// segments and four chevrons stay visible against water, snow and grass.
function rescueZone(scene) {
  const pts = []
  function tip(r, a) {
    pts.push(Math.sin(a) * r, Math.cos(a) * r, 0)
  }
  for (let i = 0; i < 160; i++) {
    const a = (i * P) / 80,
      b = ((i + 1) * P) / 80
    const inner = i % 40 < 3 || i % 40 > 36 ? 23.9 : i % 5 === 0 ? 24.65 : 24.37
    tip(25, a)
    tip(inner, a)
    tip(inner, b)
    tip(25, a)
    tip(inner, b)
    tip(25, b)
  }
  for (let j = 0; j < 4; j++) {
    const a = (j * P) / 2
    for (let s of [-1, 1]) {
      tip(22.6, a)
      tip(23.65, a + s * 0.055)
      tip(23.28, a)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  const ring = mesh(
    scene,
    geo,
    new T.MeshBasicMaterial({
      color: 0xffab27,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    }),
  )
  ring.material.forceSinglePass = true
  ring.rotation.x = -P / 2
  return ring
}

export async function initScene(canvas, details, pilotData, { stage = async () => {}, own = () => {} } = {}) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    alpha: false,
  })
  own(renderer)
  renderer.info.autoReset = false
  let failedShader = false
  renderer.debug.onShaderError = () => {
    failedShader = true
  }
  const check = () => {
    if (renderer.getContext().isContextLost()) throw Error('Graphics connection interrupted')
    if (failedShader) throw Error('An effect could not compile')
  }
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(55, 1, 0.38, 4000),
    rand = rng(44)
  const sky = new C(0xbad5dd)
  scene.background = sky
  scene.fog = new T.FogExp2(sky, 0.00135)
  const sun = new T.DirectionalLight(0xffefc9, 2.1),
    hemi = new T.HemisphereLight(0xb2d8ff, 0x7195aa, 1.86)
  sun.position.set(-420, 540, 270)
  scene.add(sun, hemi)
  await stage('Shaping the mountains')
  const surface = landscape(scene, rand)
  await stage('Preparing the helicopter')
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -455, right: 455, top: 455, bottom: -455, near: 12, far: 1640 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.45
  sun.shadow.bias = -0.0002
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  scene.add(sun.target)
  let shadowX = Infinity,
    shadowZ = Infinity
  const b = new Batch()
  pad(b, home)
  finishPad(b.finish(scene), scene)
  const reflection = scene.userData.glazing = glazing(renderer,scene)
  const heli = aircraft(scene,await loadAirframe())
  await stage('Lighting the valley')
  const updateSky = createSky(scene, renderer, sun)
  const pilotStart = heli.root.children.length
  const trimStart = heli.body.children.length
  const board = pilotData ? boarding(heli, pilotData, Batch) : null
  const cabin = heli.body.children.slice(trimStart)
  const dispatch = createDispatch(scene,T,Batch,pilotData,renderer,[...cabin,...heli.root.children.slice(pilotStart)])
  const chase = createChase(camera)
  const ring = rescueZone(scene)
  const cable = mesh(scene, tube, new T.MeshBasicMaterial({ color: 0x182127 }))
  const wire = mesh(cable, tube, new T.MeshBasicMaterial({ color: 0xffdc74 }))
  wire.scale.set(0.67, 1, 0.67)
  wire.position.x = 0.5
  const winch = new Batch()
  winch.rod(black, [0, 0.093, 0], [0, 0.393, 0], 0.086, 0.55)
  winch.rod(gold, [0, 0.146, 0], [0, 0.322, 0], 0.092, 0.72)
  winch.rod(black, [0, 0.193, 0], [0, 0.228, 0], 0.088, 0.93)
  winch.add(new T.TorusGeometry(0.074, 0.023, 8, 18, 5.32), steel, 0, 0.053, 0, 1, 1, 1, [0, 0, 1.56])
  winch.rod(red, [0.061, 0.101, 0], [0.002, 0.123, 0], 0.012)
  const coupling = winch.finish(scene)
  const canvasShadow = document.createElement('canvas')
  canvasShadow.width = canvasShadow.height = 256
  const ink = canvasShadow.getContext('2d')
  ink.translate(128, 128)
  ink.filter = 'blur(3px)'
  ink.fillStyle = '#ffffff32'
  ink.beginPath()
  ink.arc(0, 0, 97, 0, 2 * P)
  ink.fill()
  ink.fillStyle = 'white'
  ink.beginPath()
  ink.ellipse(0, -2, 21, 40, 0, 0, 2 * P)
  ink.fill()
  ink.fillRect(-5, 27, 10, 80)
  ink.fillRect(-25, 76, 50, 8)
  for (const side of [-1, 1]) ink.fillRect(side * 24, -29, 3, 62)
  const shadow = mesh(
    scene,
    new T.PlaneGeometry(17.5, 17.5),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvasShadow),
      transparent: true,
      depthWrite: false,
      color: 0x03111c,
    }),
  )
  shadow.rotation.order = 'YXZ'
  shadow.rotation.x = -P / 2
  const update = await details(scene, rand, pilotData, stage)
  roadside(scene,T,Batch)
  await stage('Checking the instruments')
  const contactShadow = aircraftContact(scene, heli)
  const relays=createRelays(scene,T,Batch)
  const wash = rotorWash(scene)
  const compose = optics(renderer, scene, camera, sun, heli)
  let motion = true, sharpness = 65, probeFrame=0
  const excluded = [heli.root, ring, cable, coupling, shadow]
  let widthPx,
    ht,
    ratio = 1
  function render(f, capture=false) {
    const w = f.weather,
      t = f.dispatch ? f.dispatch.t-8.5 : f.clock,
      p = target(f),
      d = p ? dist(f, p) : Infinity
    const sin = Math.sin(f.yaw),
      cos = Math.cos(f.yaw)
    if (!innerWidth || !innerHeight) return
    check()
    if (capture) {
      camera.aspect=16/9
      camera.updateProjectionMatrix()
      renderer.setPixelRatio(1)
      renderer.setSize(3840,2160,false)
      widthPx=0
    } else if (widthPx !== innerWidth || ht !== innerHeight) {
      widthPx = innerWidth
      ht = innerHeight
      camera.aspect = widthPx / ht
      camera.updateProjectionMatrix()
      const pixels = 3840*2160
      const scale = Math.min(
        devicePixelRatio,
        2,
        3840 / Math.max(widthPx, ht),
        Math.sqrt(pixels / (widthPx * ht)),
      )
      renderer.setPixelRatio(scale * ratio)
      renderer.setSize(widthPx, ht, false)
    }
    sky.set(0x94b9cb).lerp(new C(0x426173), w.rain * 0.86)
    scene.fog.color.copy(sky)
    scene.fog.density = 0.00074 + w.rain * 0.00157
    sun.intensity = 4.3 - w.rain * 2.66
    hemi.intensity = 1.18 + .16*w.rain + (w.flash ? 2 : 0)
    if (scene.userData.relight || Math.hypot(f.x - shadowX, f.z - shadowZ) > 155) {
      scene.userData.relight = false
      shadowX = f.x
      shadowZ = f.z
      sun.position.set(f.x + 525, 265 + 180 * w.sun, f.z - 290)
      sun.target.position.set(f.x, 0, f.z)
      sun.shadow.needsUpdate = true
    }
    sun.color.set(0xffcca1).lerp(new C(0xffe6bf), w.sun)
    surface(f)
    heli.root.position.set(f.x, skidHeight(f), f.z)
    heli.root.rotation.y = -f.yaw
    heli.body.rotation.set(f.pitch, 0, f.bank)
    heli.rotor.rotation.y = t * 34
    heli.tail.rotation.set(0, t * 54, -P / 2, 'ZYX')
    heli.lamp.visible = t % 1.2 < 0.47
    ring.visible = !!p && f.stage !== 'search'
    ring.scale.setScalar(f.stage === 'home' ? 0.84 : 1)
    if (p) ring.position.set(p.x, p.y + 0.59, p.z)
    ring.material.color.set(f.ready ? 0x4affc8 : 0xffad2b)
    const shift = (f.agl + 1.4) / sun.position.y
    const sx = f.x - shift * 525,
      sz = f.z + shift * 290
    shadow.position.set(sx, Math.max(height(sx, sz), w.flood) + 0.56, sz)
    shadow.rotation.y = -f.yaw
    shadow.material.opacity =
      (0.62 - w.rain * 0.26) * clamp(1 - f.agl / 90) * T.MathUtils.smoothstep(f.agl, 4, 14)
    coupling.visible = cable.visible = !f.arrival && f.progress > 0
    if (cable.visible) {
      const a = cable.userData.anchor = heli.body.localToWorld(new V(1.36,-.79,-.54))
      const pickup = p.people ? (p.people > 1 ? 3.32 : 2.102) : 1.66
      // The roadside party waits just past the raised road surface.
      const end = new V(p.x, p.y + pickup, p.z + (p.people === 4 ? 2.5 : 0)).lerp(
        a,
        Math.pow(clamp((Math.abs(1 - 2 * f.progress) - 0.072) / 0.928), 1.28),
      )
      cable.userData.hook = end
      coupling.position.copy(end)
      coupling.rotation.y = 0.6 + f.progress * 4.5
      cable.position.copy(a).lerp(end, 0.5)
      const diameter = f.cinematic ? 0.032 : 0.086
      cable.scale.set(diameter, a.distanceTo(end), diameter)
      cable.quaternion.setFromUnitVectors(new V(0, 1, 0), a.clone().sub(end).normalize())
    }
    if (!f.apron) chase(f, p, d)
    if (board) board(camera, f)
    if (f.arrival) directLanding(f, camera, heli, cabin, clearance)
    else if (f.cinematic) directTransfer(camera, f, cable)
    else if (!board) {
      heli.opened.value = 0
      heli.door.visible = false
    }
    if (f.apron || f.cinematic) ring.visible = false
    update(f, camera, cable)
    contactShadow(f)
    relays(f)
    wash(f)
    dispatch(f,camera)
    updateSky(f, camera)
    renderer.info.reset()
    if(f.dispatch){
      compose(f,capture?1:ratio,false,sharpness)
      check()
      return
    }
    reflection.render(f,probeFrame++,capture,excluded)
    scene.userData.reflectPad?.(renderer, camera, f, ratio,capture)
    scene.userData.reflectRiver(renderer, camera, f, ratio)
    compose(f,capture?1:ratio,capture?false:motion,sharpness)
    check()
  }
  function project(p, h = 3) {
    const v = new V(p.x, p.y + h, p.z).project(camera)
    return { x: (v.x + 1) * 50, y: (1 - v.y) * 50, behind: v.z > 1 }
  }
  return {
    render,
    async prepare(f) {
      sun.position.set(f.x + 525, 265 + 180 * f.weather.sun, f.z - 290)
      sun.target.position.set(f.x, 0, f.z)
      updateSky(f, camera)
      // Warm shaders in the correct colour space before exposing the world.
      // No mandatory synchronous driver wait on the first interactive frame.
      if (renderer.extensions.has('KHR_parallel_shader_compile')) {
        const probe = new T.WebGLRenderTarget(1, 1, {
          type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
          depthBuffer: false,
        })
        try {
          renderer.setRenderTarget(probe)
          await renderer.compileAsync(scene, camera)
        } finally {
          renderer.setRenderTarget(null)
          probe.dispose()
        }
      }
      check()
    },
    project,
    photograph(f,done) {
      if(renderer.capabilities.maxTextureSize<3840)return done(null)
      try{
        render(f,true)
        canvas.toBlob(done,'image/jpeg',.965)
      }finally{
        widthPx=0
        render(f)
      }
    },
    motion: (enabled) => {
      motion = enabled
    },
    sharpness: (value) => {sharpness=value},
    quality: (q) => {
      ratio = q
      widthPx = 0
    },
    hook: () => (cable.visible ? cable.userData.hook : null),
    info: renderer.info,
  }
}
export { T, mesh, group, cube, tube, ball, red, ice, steel, black, gold, P, V, C }
