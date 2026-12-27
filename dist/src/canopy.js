import * as T from './three.module.min.js'
import { cedarGrove } from './highlands.js'
import { pilotPosition } from './departure.js'

// Streamside alder crowns use a spray of individually painted leaves on
// each fork. The same atlas carries the vertical grain of the trunk.
export function alder(scene, trees, split) {
  let seed = 1648
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  for (let i = 0; i < 102; i++) {
    const a = random() * 6.28,
      r = Math.sqrt(random()) * 183
    const x = 257 + Math.cos(a) * r * 1.13,
      y = 246 + Math.sin(a) * r
    ctx.beginPath()
    ctx.moveTo(255, 296)
    ctx.quadraticCurveTo((x + 255) * 0.5, y + 51, x, y)
    ctx.strokeStyle = '#403425'
    ctx.lineWidth = 1 + random() * 2
    ctx.stroke()
    for (let k = 0; k < 38; k++) {
      const t = random() * 6.283,
        d = 37 * Math.sqrt(random())
      const l =
        (0.39 + random() * 0.56) * (0.86 - 0.38 * Math.sin(t) + 0.36 * (i / 102)) * (1.31 - y * 0.0016)
      ctx.fillStyle = 'rgb(' + [121 * l, 150 * l, 72 * l] + ')'
      ctx.beginPath()
      ctx.ellipse(
        x + Math.cos(t) * d,
        y + Math.sin(t) * d,
        3.2 + random() * 4,
        1.4 + random() * 2.8,
        t,
        0,
        6.29,
      )
      ctx.fill()
    }
  }
  // Fade the last leaves to a scalloped crown before packing the trunk
  // strip. Clipped leaf clusters otherwise expose two straight atlas edges.
  ctx.save()
  ctx.globalCompositeOperation = 'destination-in'
  ctx.translate(256,230)
  ctx.scale(1,.9)
  const fringe=ctx.createRadialGradient(0,0,128,0,0,244)
  fringe.addColorStop(0,'rgba(0,0,0,1)')
  fringe.addColorStop(.67,'rgba(0,0,0,.72)')
  fringe.addColorStop(1,'rgba(0,0,0,0)')
  ctx.fillStyle=fringe
  ctx.fillRect(-256,-260,512,600)
  ctx.restore()
  ctx.fillStyle = '#57483f'
  ctx.fillRect(0, 470, 512, 42)
  for (let i = 0; i < 2900; i++) {
    const l = 0.32 + random()
    ctx.fillStyle = 'rgb(' + [90 * l, 78 * l, 65 * l] + ')'
    ctx.fillRect(random() * 512, 472 + random() * 39, 3 + random() * 95, random() * 2)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const mat = new T.MeshBasicMaterial({ map, alphaTest: 0.31, side: T.DoubleSide, vertexColors: true })
  mat.onBeforeCompile = (s) => {
    s.uniforms.air = scene.userData.minerals.weather
    s.vertexShader =
      'uniform vec3 air;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float wind=air.x*1.77+dot(instanceMatrix[3].xz,vec2(.22,-.36));
      transformed.x+=position.y*position.y*(.009+.012*air.z)*sin(wind+position.z*3.);
      vColor.rgb*=mix(vec3(1.)/max(instanceColor,vec3(.18)),vec3(1.),step(.09,uv.y));
      vColor.rgb*=1.-.24*air.z;
    `,
      )
  }
  const geo = new T.BufferGeometry(),
    pos = [],
    uv = [],
    col = [],
    idx = []
  function vertex(x, y, z, u, v, l) {
    pos.push(x, y, z)
    uv.push(u, v)
    col.push(l, l, l)
  }
  function branch(x, y, z, X, Y, Z, r, R, n = 3) {
    const j = pos.length / 3
    for (let i = 0; i < n; i++) {
      const a = (i * 6.283) / n,
        c = Math.cos(a),
        s = Math.sin(a)
      const l = 0.69 + 0.43 * c - 0.23 * s
      vertex(x + c * r, y, z + s * r, 0.02, 0.025 + (i / n) * 0.04, l * 0.68)
      vertex(X + c * R, Y, Z + s * R, 0.97, 0.025 + (i / n) * 0.04, l)
      const b = j + 2 * i,
        e = j + 2 * ((i + 1) % n)
      idx.push(b, b + 1, e, e, b + 1, e + 1)
    }
  }
  branch(0, -0.08, 0, 0.026, 0.36, -0.01, 0.024, 0.014, 6)
  branch(0.026, 0.36, -0.01, -0.02, 0.83, 0.014, 0.015, 0.004, 4)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      h = 0.49 + i * 0.062,
      r = 0.245 - i * 0.017
    const x = r * Math.sin(a),
      z = r * Math.cos(a)
    branch(0.026 - 0.005 * i, h - 0.22, -0.01 + 0.003 * i, x, h, z, 0.009, 0.003)
    for (let k = 0; k < 3; k++) {
      const j = pos.length / 3,
        w = 0.176 + 0.087 * random(),
        yaw = a + k * 1.16,
        tilt = k === 2 ? 1.33 : 0.46 * random()
      for (const u of [-1, 1])
        for (const v of [-1, 1]) {
          const dx = w * u,
            dz = v * w * Math.sin(tilt)
          const y = h + v * w * 0.72 * Math.cos(tilt)
          vertex(
            x + Math.cos(yaw) * dx + Math.sin(yaw) * dz,
            y,
            z - Math.sin(yaw) * dx + Math.cos(yaw) * dz,
            (u + 1) * 0.5,
            v * 0.448 + 0.55,
            (0.26 + 0.87 * y * y) * (0.84 + 0.33 * random()),
          )
        }
      idx.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
    }
  }
  for (const [key, values, n] of [
    ['position', pos, 3],
    ['color', col, 3],
    ['uv', uv, 2],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(values, n))
  geo.setIndex(idx)
  const grove = new T.InstancedMesh(geo, mat, trees.length),
    o = new T.Object3D()
  trees.forEach(([x, y, z, h, tone], i) => {
    const w = h * (0.68 + 0.54 * random())
    o.position.set(x, y, z)
    o.scale.set(w, h, w)
    o.rotation.y = random() * 6.28
    o.updateMatrix()
    grove.setMatrixAt(i, o.matrix)
    const amber = Math.sin(x * 0.068 + z * 0.047) + Math.cos(z * 0.086) + random() * 0.6
    const tint =
      amber > 1.3
        ? new T.Color(1.53, 0.72, 0.42)
        : new T.Color(0.52 + random() * 0.52, 0.71 + random() * 0.16, 0.94)
    grove.setColorAt(i, tint.multiplyScalar(0.43 + tone * 0.71))
  })
  grove.castShadow = true
  split(grove)
  nearSpruce(scene)
}

// Populate only the local crown layer, preserving the large-scale silhouettes
// and shadow pass. Index the three conifer species by their paired trunks.
function nearSpruce(scene) {
  const cedars=scene.userData.cedar && cedarGrove(scene,scene.userData.cedar,scene.userData.forestFocus,scene.userData.minerals.weather,20,false)
  const cells = new Map(),
    matrix = new T.Matrix4(),
    tint = new T.Color()
  for (const group of scene.children) {
    if (!group.isInstancedMesh) continue
    const { width, height } = group.geometry.parameters || {}
    if (height !== 1 || ![0.3, 0.39, 0.34].includes(width)) continue
    for (let i = 0; i < group.count; i += 2) {
      group.getMatrixAt(i, matrix)
      group.getColorAt(i, tint)
      const e = matrix.elements,
        x = e[12],
        y = e[13],
        z = e[14]
      const key = Math.floor(x / 80) * 100 + Math.floor(z / 80)
      if (!cells.has(key)) cells.set(key, [])
      const local = matrix.clone()
      local.scale(new T.Vector3(width / 0.35, 1, width / 0.35))
      cells.get(key).push({ x, y: y + e[5] * 0.54, z, local, c: tint.clone() })
    }
  }

  // Tapered bole, spiral whorls, forked side shoots and individual needle
  // sprays. Each fork rolls around the stem instead of facing the camera.
  const pos = [],
    col = []
  let seed = 98
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const point = (a, h, r, w = 0) => [Math.cos(a) * r - Math.sin(a) * w, h, Math.sin(a) * r + Math.cos(a) * w]
  const tri = (a, b, c, l, bark = false) => {
    pos.push(...a, ...b, ...c)
    const hue = bark ? [0.164, 0.093, 0.044] : [0.102, 0.146, 0.042]
    for (const brightness of [0.54, 0.84, 1.12]) col.push(...hue.map((v) => v * l * brightness))
  }
  for (let j = 0; j < 7; j++) {
    const a = (j * 6.283) / 7,
      b = ((j + 1) * 6.283) / 7
    tri(point(a, 0.03, 0.012), point(b, 0.03, 0.012), [0, 0.962, 0], 0.59 + rand() * 0.52, true)
  }
  for (let i = 0; i < 44; i++) {
    const a = i * 2.399,
      h = 0.22 + 0.0167 * i,
      r = (1.11 - h) * (0.154 + 0.049 * rand())
    const slope = 0.009 + rand() * 0.083
    const stem = (t, w = 0) => point(a, h - slope * t + 0.052 * t * t, r * t, w)
    tri(stem(0, -0.006), stem(0, 0.006), stem(1), 0.66, true)
    tri([0, h - 0.008, 0], stem(0, 0.006), stem(1), 0.51, true)
    for (let j = 0; j < 9; j++) {
      const t = 0.15 + j * 0.089 + rand() * 0.044
      const direction = j % 2 === 0 ? 1 : -1
      const reach = r * (1.1 - t) * direction * (0.28 + 0.21 * rand())
      const base = stem(t),
        end = stem(t + 0.18, reach)
      end[1] -= 0.034 * rand()
      tri(stem(t - 0.029), stem(t + 0.045), end, h * 0.91)
      for (let k = 1; k <= 3; k++) {
        const f = (k - 0.32 * rand()) / 3,
          mid = base.map((v, id) => v + (end[id] - v) * f)
        const tip = mid.slice()
        tip[1] -= 0.009 + 0.017 * rand()
        const s = (rand() - 0.1) * 0.21 * reach
        tip[0] -= Math.sin(a) * s
        tip[2] += Math.cos(a) * s
        const flank = stem(t + 0.18 * f + 0.021, reach * f)
        const light = (0.35 + 0.86 * h) * (0.59 + rand() * 0.71)
        tri(mid, flank, tip, light)
        const spike = mid.slice()
        spike[1] += 0.005
        tri(mid, spike, tip, light * 0.76)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  const mat = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true })
  mat.onBeforeCompile = (s) => {
    s.uniforms.gust = scene.userData.minerals.weather
    s.vertexShader =
      'uniform vec3 gust;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 foot=instanceMatrix[3].xyz;
      float t=dot(foot.xz,vec2(.28,-.41))+1.92*gust.x;
      transformed.x+=position.y*position.y*(.004+.007*gust.z)*sin(t);
      transformed.y+=sin(t*1.27+position.y*21.)*length(position.xz)*.035;
      vColor.rgb*=1.-gust.z*.17;
    `,
      )
  }
  const detail = new T.InstancedMesh(geo, mat, 56)
  detail.frustumCulled = false
  detail.count = 0
  scene.add(detail)
  const near = []
  scene.userData.spruceDetail = (f) => {
    if (f.apron) f=pilotPosition(f) || f
    near.length = 0
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const list = cells.get((Math.floor(f.x / 80) + i) * 100 + Math.floor(f.z / 80) + j)
        if (list)
          for (const p of list) {
            p.distance = (p.x - f.x) ** 2 + (p.y - f.y) ** 2 + (p.z - f.z) ** 2
            if (p.distance < 80 * 80) near.push(p)
          }
      }
    near.sort((a, b) => a.distance - b.distance)
    scene.userData.forestFocus.value.set(f.x,f.y,f.z,0)
    cedars?.(near)
    detail.count = Math.min(40, near.length)
    const limit = Math.sqrt(near[40]?.distance || 6400)
    for (let i = 0; i < detail.count; i++) {
      const p = near[i]
      matrix.copy(p.local)
      const fall = 1 - T.MathUtils.smoothstep(Math.sqrt(p.distance), limit * 0.69, limit)
      for (const index of [0, 2, 8, 10]) matrix.elements[index] *= fall
      detail.setMatrixAt(i, matrix)
      detail.setColorAt(i, p.c)
    }
    detail.instanceMatrix.needsUpdate = true
    if (detail.instanceColor) detail.instanceColor.needsUpdate = true
  }
}
