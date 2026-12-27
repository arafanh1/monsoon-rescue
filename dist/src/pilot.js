import { readBytes } from './resources.js'
import * as T from './three.module.min.js'
import { smooth, clamp } from './flight.js'
// Joints and bind geometry are exported together by art-source/pilot/rig.py.
const joints = [
  ['pelvis', -1, [0, 0.891, -0.014]],
  ['torso', 0, [0, 1.008, 0]],
  ['head', 1, [0, 1.524, 0.005]],
  ['hip0', 0, [-0.121, 0.891, -0.014]],
  ['knee0', 3, [-0.136, 0.488, -0.021]],
  ['boot0', 4, [-0.155, 0.116, -0.065]],
  ['shoulder0', 1, [-0.193, 1.438, 0]],
  ['elbow0', 6, [-0.302, 1.118, -0.005]],
  ['hip1', 0, [0.121, 0.891, -0.014]],
  ['knee1', 8, [0.136, 0.488, -0.021]],
  ['boot1', 9, [0.155, 0.116, -0.065]],
  ['shoulder1', 1, [0.193, 1.438, 0]],
  ['elbow1', 11, [0.302, 1.118, -0.005]],
]
let load
export function loadPilot() {
  return (load ||= Promise.all([
    readBytes('assets/pilot.bin'),
    new T.TextureLoader().loadAsync('assets/uniform.webp'),
    new T.TextureLoader().loadAsync('assets/fabric.webp'),
  ]).catch((e) => {
    load = null
    throw e
  }))
}
export function createPilot([buffer, map, normalMap]) {
  const view = new DataView(buffer),
    count = view.getUint32(0, true),
    faces = view.getUint32(4, true)
  const coord = new Float32Array(3 * count),
    uv = new Float32Array(2 * count),
    normal = new Float32Array(3 * count)
  const ids = new Uint16Array(count * 4),
    weights = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const p = 8 + i * 16
    for (let k = 0; k < 3; k++) {
      coord[3 * i + k] = view.getInt16(p + k * 2, true) / 16000
      normal[3 * i + k] = view.getInt8(p + 10 + k) / 127
    }
    uv[2 * i] = view.getUint16(p + 6, true) / 65535
    uv[2 * i + 1] = view.getUint16(p + 8, true) / 65535
    ids[4 * i] = view.getUint8(p + 13)
    ids[4 * i + 1] = view.getUint8(p + 14)
    weights[4 * i + 1] = view.getUint8(p + 15) / 255
    weights[4 * i] = 1 - weights[4 * i + 1]
  }
  const geo = new T.BufferGeometry()
  for (const [name, arr, n] of [
    ['position', coord, 3],
    ['normal', normal, 3],
    ['uv', uv, 2],
    ['skinIndex', ids, 4],
    ['skinWeight', weights, 4],
  ])
    geo.setAttribute(name, new T.BufferAttribute(arr, n))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(buffer, 8 + count * 16, faces), 1))
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mat = new T.MeshPhongMaterial({
    map,
    normalMap,
    normalScale: new T.Vector2(0.66, 0.66),
    specular: 0x242527,
    shininess: 24,
  })
  // Thin skin transmits red light farther than blue. A wrapped RGB lobe
  // approximates diffusion near the terminator, with a thinner ear profile.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 bindPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbindPoint=position;')
    shader.fragmentShader =
      'varying vec3 bindPoint;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      #if NUM_DIR_LIGHTS > 0
        vec3 light=directionalLights[0].direction;
        vec3 view=normalize(vViewPosition);
        float face=smoothstep(1.51,1.58,bindPoint.y)*(1.-smoothstep(1.74,1.79,bindPoint.y));
        float hands=smoothstep(.252,.324,abs(bindPoint.x))*(1.-smoothstep(.886,.96,bindPoint.y));
        float skin=max(face,hands)*smoothstep(.008,.043,diffuseColor.r-diffuseColor.b);
        float n=dot(light,normal);
        float thickness=mix(1.,.49,max(hands,face*smoothstep(.065,.102,abs(bindPoint.x))));
        vec3 transmission=exp(-thickness*vec3(1.47,3.4,5.1));
        vec3 wrap=vec3(.49,.29,.19);
        vec3 diffuseWrap=clamp((n+wrap)/(1.+wrap),0.,1.)-max(0.,n);
        float rim=pow(max(0.,dot(-light,view)),3.)*(1.-max(0.,dot(normal,view)));
        outgoingLight+=skin*directionalLights[0].color*(diffuseColor.rgb*diffuseWrap*.29+transmission*rim*.28);
      #endif
      #include <opaque_fragment>
    `,
      )
  }
  return bindCharacter(geo,mat)
}

// All actors use the same named animation channels. Rest points belong
// to the individual model, in its own bind space.
export function bindCharacter(geo, mat, rest) {
  const coord=geo.attributes.position.array, count=geo.attributes.position.count
  const rig=rest ? joints.map(([name,parent],i)=>[name,parent,rest[i]]) : joints
  const mesh = new T.SkinnedMesh(geo, mat)
  const bones = rig.map(([name]) => {
    const b = new T.Bone()
    b.name = name
    return b
  })
  rig.forEach(([name, parent, v], i) => {
    const b = bones[i]
    b.position.fromArray(v)
    if (parent >= 0) b.position.sub(new T.Vector3(...rig[parent][2]))
    ;(bones[parent] || mesh).add(b)
  })
  mesh.bind(new T.Skeleton(bones))
  mesh.frustumCulled = false
  // Adjust vertical placement from actual boot vertices at contact.
  const soles = []
  for (let i = 0; i < count; i++) if (coord[3 * i + 1] < 0.012) soles.push(i)
  const q = new T.Vector3()
  function pose(t, phase, walk, sit = 0, step = 0) {
    const hip = bones[0],
      chest = bones[1],
      head = bones[2]
    const stride = Math.sin(phase)
    hip.position.y = rig[0][2][1]
    hip.rotation.set(0.038 * walk, -stride * 0.05 * walk, Math.cos(phase) * 0.034 * walk)
    chest.rotation.set(
      0.039 + 0.075 * walk + sit * 0.1 + 0.12 * step + 0.012 * Math.sin(t * 2),
      0.14 * stride * walk,
      0,
    )
    head.rotation.set(-0.055 + 0.028 * Math.cos(t * 1.6), 0.13 * Math.sin(t * 1.6), 0)
    for (let n = 0; n < 2; n++) {
      const k = 3 + n * 5,
        s = n ? 1 : -1
      const swing = s * stride,
        bent = walk * 0.68 * Math.max(0, s * Math.cos(phase)) ** 2
      const lift = step * (n ? 1 : 0.32)
      const a = -0.38 * swing * walk - bent * 0.58 - 1.39 * sit - 0.92 * lift
      const knee = bent + 0.065 * walk + 1.18 * sit + 0.97 * lift
      bones[k].rotation.set(a, 0, -s * (0.044 * walk + 0.04 * sit))
      bones[k + 1].rotation.x = knee
      bones[k + 2].rotation.x = -(a + knee) * 0.92
      bones[k + 3].rotation.set(
        0.31 * walk * swing - 0.33 * sit - 0.68 * lift,
        0,
        -s * (0.105 + 0.045 * walk),
      )
      bones[k + 4].rotation.x = -0.14 - 0.13 * walk - 0.6 * sit - 0.23 * lift
    }
    if (!sit && !step) {
      mesh.updateMatrixWorld(true)
      let y = Infinity
      for (const i of soles) y = Math.min(y, mesh.getVertexPosition(i, q).y)
      hip.position.y -= y
    }
  }
  return { mesh, pose }
}

// The same rig carries different rescue gear at the landing sites.
export function expedition(parent, data, index, Batch) {
  const group = new T.Group(),
    { mesh, pose } = createPilot(data)
  parent.add(group)
  group.add(mesh)
  const bones = mesh.skeleton.bones
  const wearing = [0xd6531c, 0x1c7989, 0x8f3023, 0xe5a03a][index]
  const dye = new T.Color(wearing)
  const skin = mesh.material.onBeforeCompile
  mesh.material.onBeforeCompile = (shader) => {
    skin(shader)
    shader.uniforms.dye = { value: dye }
    shader.vertexShader =
      'varying vec3 rest;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrest=position;')
    shader.fragmentShader =
      'uniform vec3 dye; varying vec3 rest;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
   #include <map_fragment>
   float jacket=smoothstep(.91,.99,rest.y)*(1.-smoothstep(1.48,1.54,rest.y));
   float value=dot(diffuseColor.rgb,vec3(.33));
   diffuseColor.rgb=mix(diffuseColor.rgb,dye*(.13+value*5.6),jacket*.94);
   `,
      )
  }
  const gear = new Batch(),
    sling = new Batch(),
    hat = new Batch()
  const black = 0x192225,
    web = 0xef9b21
  // Keep each pack, cinch strap and safety tab on the torso's existing rig.
  const canvas = [0x514130,0x1c495b,0x5a4429,0x384f4a][index]
  gear.round(0x262f33,0,.227,-.16,.19,.26,.116)
  gear.round(canvas,0,.235,-.213,.175,.237,.105)
  gear.round(canvas,0,.361,-.236,.17,.095,.099)
  gear.round(0x273335,0,.294,-.258,.158,.039,.078)
  gear.round(canvas,0,.171,-.261,.154,.125,.083)
  gear.box(0xc4c6a8,0,.207,-.345,.119,.019,.006)
  gear.box(0x30373a,0,.103,-.323,.186,.023,.012)
  for(const side of [-1,1]){
    const x=side*.098
    for(const [u,v,h,w] of [[.063,-.279,.13,-.331],[.13,-.331,.365,-.322],[.365,-.322,.43,-.290]])
      gear.rod(black,[x,u,v],[x,h,w],.012)
    gear.box(0x75817b,x,.258,-.331,.032,.047,.012)
    gear.box(black,x,.258,-.338,.016,.027,.007)
    gear.box(0xe1a744,x,.354,-.332,.021,.057,.006)
    gear.round(0x384549,side*.166,.153,-.181,.049,.113,.063)
    gear.rod(0x999783,[side*.174,.22,-.188],[side*.174,.298,-.188],.036)
    gear.rod(black,[side*.174,.295,-.188],[side*.174,.319,-.188],.026)
  }
  gear.box(black, 0, 0.037, 0.015, 0.364, 0.079, 0.284)
  for (const side of [-1, 1]) {
    gear.rod(black, [side * 0.14, 0.42, -0.09], [side * 0.14, 0.458, 0.097], 0.027)
    gear.rod(black, [side * 0.14, 0.46, 0.098], [side * 0.115, 0.04, 0.15], 0.026)
    gear.rod(0xffde8b, [side * 0.14, 0.39, 0.126], [side * 0.136, 0.315, 0.14], 0.026)
    sling.rod(web, [side * 0.183, 1.14, 0.105], [side * 0.22, 1.54, 0.159], 0.014)
    sling.rod(web, [side * 0.22, 1.54, 0.159], [0, 2.102, 0], 0.014)
    sling.rod(black, [side * 0.165, 1.14, -0.137], [0, 2.102, 0], 0.013)
  }
  gear.box(0x9aa8a0, 0, 0.04, 0.17, 0.073, 0.06, 0.022)
  gear.finish(bones[1], true).material.shininess=14
  hat.round([0xff6424, 0x406c86, 0xe8d9c2, 0xf8b72f][index], 0, 0.232, 0.026, 0.128, 0.099, 0.14)
  hat.round(black, 0, 0.204, 0.039, 0.13, 0.026, 0.14)
  hat.box(0xf8e7be, 0, 0.22, 0.187, 0.06, 0.039, 0.033)
  for(const s of [-1,1]){
    hat.box(0xffe7bc,s*.126,.241,.009,.009,.025,.067)
    hat.rod(black,[s*.114,.205,.038],[s*.092,.111,.091],.007)
  }
  hat.finish(bones[2], true)
  sling.add(new T.TorusGeometry(0.048, 0.011, 6, 12), 0x889caa, 0, 2.102, 0, 1, 1, 1)
  const line = sling.finish(group)
  const shade = new T.Mesh(
    new T.CircleGeometry(0.48, 20),
    new T.MeshBasicMaterial({ color: 0x081714, transparent: true, opacity: 0.38, depthWrite: false }),
  )
  shade.rotation.x = -Math.PI / 2
  shade.position.y = 0.02
  group.add(shade)
  group.userData.animate = ({ t, hoisted=false, thermal, contactShadow=true, greeting=0 }) => {
    pose(t, 0, 0)
    line.visible = hoisted
    shade.visible = contactShadow && !hoisted
    mesh.material.emissive.setHex(thermal ? 0xff8e23 : 0)
    mesh.material.emissiveIntensity = thermal ? 2.4 : 1
    bones[1].rotation.x = -0.045
    bones[2].rotation.x = hoisted ? -0.1 : -0.29 + .33*greeting
    const beat = Math.sin(t * 4 + index)
    for (let i = 0; i < 2; i++) {
      const k = 3 + 5 * i,
        s = i ? 1 : -1
      const waving = i === index % 2
      bones[k + 3].rotation.set(
        hoisted ? -0.22 : -0.07,
        0,
        hoisted ? -s * 0.07 : waving ? s * (2.3 + 0.18 * beat)*(1-.85*greeting) : -s * 0.07,
      )
      bones[k + 4].rotation.set(
        hoisted ? -2.55 : -0.27,
        0,
        hoisted ? -s * 0.37 : waving ? s * (0.32 + 0.35 * beat + .88*greeting) : 0,
      )
      if (hoisted) {
        bones[k].rotation.x = -0.44 + 0.12 * beat * s
        bones[k + 1].rotation.x = 0.88 - 0.2 * beat * s
      }
    }
  }
  return group
}
