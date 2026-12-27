import * as T from './three.module.min.js'
import { smooth, clamp, angle } from './flight.js'
import { createPilot } from './pilot.js'
import { blocked, footHeight } from './departure.js'

// Drive stance by distance travelled. The planted foot retreats at walking speed,
// then swings through with matching endpoint velocity and a lifted toe.
function stride(bones, f) {
  const a = f.apron, { walk, phase, jog, time } = a
  const [hips, chest, head] = bones
  const s = Math.sin(a.yaw), c = Math.cos(a.yaw)
  const twist = Math.cos(phase) * walk, shift = Math.sin(phase) * walk
  hips.rotation.set(0, 0, 0)
  hips.position.x = -0.026 * shift
  let level = 0.883
  for (let i = 0; i < 2; i++) {
    const k = 3 + 5 * i, side = i ? 1 : -1
    const t = ((phase / Math.PI + i) % 2) - 1
    const swing = Math.max(t, 0)
    const reach = (0.68 + 0.13 * jog) * walk
    const step = (2 * smooth(swing) - t - 0.5) * reach
    const lift = Math.sin(swing * Math.PI) ** 2 * (0.11 + jog * 0.11) * walk
    const x = a.x + c * side * 0.155 + s * step, z = a.z - s * side * 0.155 + c * step
    const toe = footHeight(f, x + 0.11 * s, z + 0.11 * c)
    const heel = footHeight(f, x - 0.08 * s, z - 0.08 * c)
    const slope = clamp((toe - heel) / 0.19, -0.66, 0.66)
    const dz = step - 0.051 - 0.11 * slope
    const ankle = 0.116 + clamp(heel + 0.014 * slope - a.y, -0.24, 0.24) + lift
    level = Math.min(level, ankle + Math.sqrt(0.775 ** 2 - dz ** 2))
    const boot = bones[k + 2]
    boot.userData.dz = dz
    boot.userData.ankle = ankle
    boot.rotation.x = -Math.atan(slope) + lift * 0.95
    bones[k + 3].rotation.set(-side * twist * (0.32 + 0.13 * jog), 0, -side * 0.11)
    bones[k + 4].rotation.x = -0.18 - walk * (0.13 + jog * 0.49 + 0.11 * side * twist)
  }
  hips.position.y = level
  for (const k of [3, 8]) {
    // Two-link inverse kinematics with the knee and ankle offsets of pilot.bin.
    const boot = bones[k + 2], { dz, ankle } = boot.userData
    const dy = level - ankle
    const knee = Math.acos(clamp((dy * dy + dz * dz - 0.403 ** 2 - 0.375 ** 2) / (2 * 0.403 * 0.375), -1, 1))
    const hip = Math.atan2(-dz, dy) - Math.atan2(0.375 * Math.sin(knee), 0.403 + 0.375 * Math.cos(knee)) - 0.017
    bones[k].rotation.set(hip, 0, hips.position.x * -1.3)
    bones[k + 1].rotation.x = knee - 0.101
    boot.rotation.x -= hip + bones[k + 1].rotation.x
  }
  chest.rotation.set(0.035 + (0.085 + jog * 0.1) * walk + 0.012 * Math.sin(time * 2), -0.13 * twist, 0.04 * shift)
  head.rotation.set(-0.05 - 0.11 * walk + 0.016 * Math.cos(phase * 2), 0.1 * twist + 0.08 * Math.sin(time), 0)
}

export function boarding(heli, data, Batch) {
  const { mesh, pose } = createPilot(data)
  const { body, root, door, opened } = heli
  root.add(mesh)
  const samples = [], point = new T.Vector3(), position = mesh.geometry.attributes.position
  for (let i = 0; i < position.count; i++)
    if (position.getY(i) < 0.008) samples.push(i)
  const trim = new Batch()
  const black = 0x161f25,
    worn = 0x36424a,
    edge = 0x566462
  // Non-slip sill, step and reinforced footwell.
  trim.box(black, 0, -0.86, -1.25, 2.44, 0.18, 2.1)
  trim.box(black, 0.94, -0.485, -1.807, 0.12, 0.62, 0.47)
  trim.box(worn, 1.02, -0.744, -1.21, 0.42, 0.08, 1.19)
  trim.box(black, 0.54, -0.62, -1.11, 0.61, 0.35, 0.62)
  trim.box(edge, 1.263, -0.785, -1.23, 0.063, 0.083, 1.25)
  trim.box(worn, 1.427, -1.21, -1.17, 0.327, 0.068, 0.81)
  for (const z of [-1.48, -0.86]) trim.rod(edge, [1.47, -1.21, z], [1.04, -0.82, z], 0.033)
  for (let i = 0; i < 9; i++) trim.box(black, 1.44, -1.166, -1.508 + i * 0.084, 0.292, 0.026, 0.04)
  trim.rod(0xe8b130, [1.011, -0.165, -0.668], [1.011, 0.49, -0.668], 0.031)
  fitEquipment(mesh,Batch)
  trim.box(worn, 0, -0.08, -0.52, 1.83, 1.67, 0.085)
  for (const s of [-1, 1]) {
    trim.box(black, s * 0.51, -0.42, -1.11, 0.58, 0.15, 0.63)
    trim.box(black, s * 0.51, 0.025, -0.804, 0.59, 0.84, 0.17, [-0.12, 0, 0])
    trim.box(worn, s * 0.51, 0.51, -0.76, 0.41, 0.25, 0.19)
    trim.rod(black, [s * 0.52, -0.78, -1.63], [s * 0.52, -0.02, -1.52], 0.033)
    trim.rod(edge, [s * 0.52, -0.05, -1.52], [s * 0.52, 0.024, -1.52], 0.049)
    trim.rod(black, [s * 0.89, -0.27, -2.34], [s * 0.53, 0.87, -1.94], 0.052)
    trim.rod(black, [s * 0.94, -0.09, -2.05], [s * 1.04, 0.5, -1.76], 0.035)
  }
  trim.box(black, 0, -0.24, -2.07, 1.69, 0.42, 0.32, [-0.17, 0, 0])
  trim.box(worn, 0, -0.034, -2.03, 1.76, 0.084, 0.39)
  trim.rod(black, [0, -0.2, -2.54], [0, 0.88, -1.92], 0.05)
  for (let i = -4; i <= 4; i++) {
    trim.box(black, i * 0.166, -0.161, -1.88, 0.14, 0.13, 0.09)
    trim.box(i % 2 ? 0x30a898 : 0xf2a335, i * 0.166, -0.157, -1.83, 0.073, 0.048, 0.012)
  }
  trim.box(black, 0, 0.29, -2.03, 0.079, 0.66, 0.09)
  trim.box(black, 0, -0.18, -1.854, 1.75, 0.525, 0.14, [-0.204, 0, 0])
  for (let s of [-1, 1]) {
    trim.box(black, s * 0.934, -0.5, -1.57, 0.09, 0.76, 0.62)
    trim.box(black, s * 0.874, 0.222, -1.99, 0.15, 0.52, 0.21)
    trim.rod(black, [s * 0.48, 0.018, -1.89], [s * 0.48, 0.187, -1.842], 0.046)
    trim.rod(black, [s * 0.48, 0.187, -1.842], [s * 0.48, 0.214, -1.708], 0.032)
  }
  const furniture = trim.finish(body)
  const panel = document.createElement('canvas')
  panel.width = 1024
  panel.height = 256
  const screen = panel.getContext('2d')
  screen.fillStyle = '#162027'
  screen.fillRect(0, 0, 1024, 256)
  screen.textAlign = 'center'
  for (let i = 0; i < 4; i++) {
    const x = 128 + 256 * i
    screen.fillStyle = '#091015'
    screen.fillRect(x - 118, 10, 236, 236)
    screen.fillStyle = '#d2e3dc'
    screen.font = 'bold 15px monospace'
    screen.fillText(['ENGINE', 'ATTITUDE', 'NAV   07', 'SYSTEMS'][i], x, 35)
    for (const d of [-107, 107])
      for (const y of [22, 234]) {
        screen.fillStyle = '#899997'
        screen.beginPath()
        screen.arc(x + d, y, 4, 0, 2 * Math.PI)
        screen.fill()
      }
    if (i === 1 || i === 2) {
      screen.save()
      screen.translate(x, 137)
      screen.beginPath()
      screen.arc(0, 0, 86, 0, 2 * Math.PI)
      screen.clip()
      screen.fillStyle = i === 1 ? '#407eaa' : '#173a42'
      screen.fillRect(-90, -90, 180, 180)
      if (i === 1) {
        screen.fillStyle = '#895638'
        screen.fillRect(-90, 0, 180, 90)
      }
      screen.strokeStyle = '#b0d7dc'
      screen.lineWidth = 1.6
      for (let j = 0; j < 36; j++) {
        screen.beginPath()
        screen.moveTo(0, -85)
        screen.lineTo(0, j % 3 === 0 ? -73 : -80)
        screen.stroke()
        screen.rotate(Math.PI / 18)
      }
      screen.fillStyle = '#ffca44'
      screen.fillRect(-61, -2, 122, 4)
      screen.fillRect(-2, -20, 4, 42)
      screen.fillStyle = '#ecffff'
      for (let j = -2; j <= 2; j++) if (j) screen.fillRect(-14, j * 20, 28, 2)
      screen.restore()
    } else
      for (let j = 0; j < 4; j++) {
        const y = 68 + j * 41
        screen.fillStyle = '#c8dfe7'
        screen.fillText(
          (i === 0 ? ['TQ', 'RPM', 'OIL', 'FUEL'] : ['BATT', 'HYD', 'NAV', 'RAD'])[j],
          x - 64,
          y,
        )
        screen.fillStyle = '#46606b'
        screen.fillRect(x - 17, y - 10, 96, 11)
        screen.fillStyle = '#62dfb2'
        screen.fillRect(x - 17, y - 10, 92 - ((j * 17 + i * 14) % 36), 11)
      }
  }
  const face = new T.CanvasTexture(panel)
  face.colorSpace = T.SRGBColorSpace
  face.anisotropy = 4
  const gauges = new T.Mesh(new T.PlaneGeometry(1.66, 0.415), new T.MeshBasicMaterial({ map: face }))
  gauges.position.set(0, -0.158, -1.761)
  gauges.rotation.x = -0.204
  body.add(gauges)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const g = cv.getContext('2d'),
    gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#000b')
  gradient.addColorStop(0.5, '#0006')
  gradient.addColorStop(1, '#0000')
  g.fillStyle = gradient
  g.fillRect(0, 0, 128, 128)
  const shade = new T.Mesh(
    new T.PlaneGeometry(0.95, 1.56),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), depthWrite: false, transparent: true }),
  )
  shade.rotation.x = -Math.PI / 2
  root.add(shade)
  const eye = new T.Vector3(),
    aim = new T.Vector3()
  let priorFlight, priorSequence, revealed = -1
  return (camera, f) => {
    const a = f.apron
    const sequence = f.dispatch ? 'dispatch' : a?.enter ? 'board' : a ? 'walk' : 'fly'
    if (priorFlight !== f) revealed = -1
    else if (priorSequence !== sequence && camera.userData.curtain < 0.5) revealed = f.clock
    priorFlight = f
    priorSequence = sequence
    camera.userData.curtain = smooth((f.clock - revealed) / 0.31)
    mesh.visible = furniture.visible = gauges.visible = !!a
    door.visible = false
    opened.value = 0
    shade.visible = false
    const near = a && a.enter > 2.06 ? 0.045 : 0.38
    if (camera.near !== near) {
      camera.near = near
      camera.updateProjectionMatrix()
    }
    if (!a) return
    const t = a.enter || a.exit || 0,
      u = smooth((t - 0.1) / 0.55),
      move = smooth((t - 0.55) / 1.45)
    const sit = smooth((t - 1.05) / 0.85),
      step = Math.sin(move * Math.PI)
    const x = a.x + (2.24 - a.x) * u - 1.73 * move
    const z = a.z + (-1.09 - a.z) * u
    const ground = a.y - root.position.y
    const y = ground * (1 - move) + 0.17 * step + 0.735 * move - 0.31 * sit
    const target = -Math.PI / 2
    mesh.position.set(x, y, z)
    mesh.rotation.y = a.yaw + angle(target - a.yaw) * u - Math.PI * 0.5 * smooth((t - 1.18) / 0.8)
    const lift = t ? step : 0
    if (t) {
      mesh.skeleton.bones[0].position.x = 0
      pose(a.time, a.phase, a.walk * (1 - u), sit, lift)
    } else {
      stride(mesh.skeleton.bones, f)
      // Resolve cross-slopes and edges (including the raised helipad lettering)
      // against the actual skinned sole after the leg solve.
      root.updateWorldMatrix(true, false)
      mesh.updateMatrixWorld(true)
      let gap = Infinity
      for (const i of samples) {
        mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrix)
        gap = Math.min(gap, root.position.y + point.y - footHeight(f, point.x, point.z))
      }
      if (Number.isFinite(gap)) mesh.skeleton.bones[0].position.y -= clamp(gap, -0.18, 0.18)
    }
    shade.visible = t < 1.12
    shade.position.set(x, ground + 0.014, z)
    const slopeX = footHeight(f, x + .5, z) - footHeight(f, x - .5, z)
    const slopeZ = footHeight(f, x, z + .5) - footHeight(f, x, z - .5)
    shade.rotation.set(-Math.PI / 2 - Math.atan(slopeZ), 0, Math.atan(slopeX), 'ZXY')
    const opening = smooth((t - 0.12) / 0.67) * (1 - smooth((t - 2.17) / 0.58))
    opened.value = opening
    door.visible = opening > 0.001
    door.rotation.y = opening * 1.4
    root.updateMatrixWorld(true)
    if (t > 2.06) {
      camera.userData.curtain = smooth((t - 2.06) / .23) * (1 - smooth((t - 3.51) / .28))
      // A short view over the pilot's shoulder before takeoff.
      eye.set(-0.062, 2.225, -0.84 - 0.06 * smooth((t - 2.06) / 1.7))
      aim.set(0.015, 1.322, -3.1)
    } else {
      const shoulder = .16*smooth((a.x-2.25)/5)*(a.roaming?0:1)
      const c = Math.cos(f.lookYaw+shoulder), s = Math.sin(f.lookYaw+shoulder)
      const pitch = clamp(0.15 - f.lookPitch, -0.64, 1.09)
      // Follow the doorway from outside while the pilot climbs down.
      const leaving = a.exit ? smooth(t / 1.7) : 0
      aim.set(a.x - 1.2 * leaving, y + 1.09 + 0.013 * a.walk * Math.cos(2 * a.phase), z)
      const length = 3.08 + 0.43 * clamp((a.x - 2.2) / 8)
      for (let i = 1; i <= 12; i++) {
        const d = length * i / 12, reach = d * Math.cos(pitch)
        const ex = a.x + reach * c, ez = a.z + reach * s + leaving * 1.25
        const ey = Math.max(footHeight(f, ex, ez) - root.position.y + 0.44, aim.y + d * Math.sin(pitch))
        if (i > 2 && blocked(f, ex, ez, ey + root.position.y)) break
        eye.set(ex, ey, ez)
      }
    }
    if (a.enter && t <= 2.06) {
      // Begin exactly on the controlled walking view, glide to the sill and
      // hide the single interior cut under a very short dip to black.
      const dolly = smooth(t / 1.44)
      eye.lerp(point.set(4.87 - 0.64 * move, 1.26 + 0.55 * move, 1.36 - 0.42 * move), dolly)
      aim.lerp(point.set(1.76 - 0.47 * move, 1.06 + move * 0.47, -1.18), dolly)
      camera.userData.curtain = 1 - smooth((t - 1.87) / .19)
    }
    camera.position.copy(eye.applyMatrix4(root.matrixWorld))
    camera.lookAt(aim.applyMatrix4(root.matrixWorld))
  }
}


// The band, metal yokes and microphone move as one with the head. Keep
// all parts in a single batch even at arm's length in the dispatch shot.
function aviationHeadset(comms){
  const black=0x1b2228, alloy=0xbcc1bb, rubber=0x292d31, sage=0x899d87
  const wire=(color,points,r,segments=12,width=1)=>{
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    comms.add(new T.TubeGeometry(curve,segments,r,8,false),color,0,0,0,1,1,width)
  }
  const arch=[[-.126,.208,0],[-.108,.249,0],[-.063,.277,0],[0,.291,0],
    [.063,.277,0],[.108,.249,0],[.126,.208,0]]
  // Compress the cushion at the temples. Run twin spring rails above it.
  wire(rubber,arch,.012,28,2.1)
  for(const s of [-1,1]){
    wire(black,arch.map(([x,y])=>[x*1.067,y+.007,s*.017]),.0034,24)
    const profile=(color,pairs,sy=1,sz=.79)=>{
      const g=new T.LatheGeometry(pairs.map(([a,r])=>new T.Vector2(r,a)),28)
      // In lathe space the cup extends along +y, with the open end behind the ear.
      comms.add(g,color,0,.123,.015,sy,1,sz,[0,0,-s*Math.PI/2])
    }
    profile(black,[[.073,0],[.074,.043],[.078,.053],[.086,.061],[.096,.063],[.101,.060],[.106,.053],[.107,0]])
    profile(0x474f50,[[.101,.054],[.104,.059],[.108,.059],[.109,.052]])
    profile(sage,[[.108,.053],[.109,.057],[.118,.056],[.131,.052],[.136,.047],[.14,.035],[.141,.024],[.141,0]])
    profile(0x313b3c,[[.139,.032],[.142,.032],[.144,.029],[.144,0]])
    profile(0x596665,[[.144,.023],[.145,.023],[.146,.022],[.146,0]])
    // Headband adjuster, articulated fork and pivot hardware.
    comms.box(black,s*.129,.209,.002,.016,.031,.056,[0,0,s*.21])
    comms.box(0xf5a52c,s*.138,.209,.002,.004,.008,.037,[0,0,s*.21])
    for(const side of [-1,1]){
      const z=.015+side*.04
      wire(alloy,[[s*.13,.209,.018*side],[s*.133,.177,.008+side*.026],
        [s*.132,.151,z],[s*.126,.123,z]],.0033,8)
      comms.rod(black,[s*.115,.123,z],[s*.134,.123,z],.009)
      comms.rod(alloy,[s*.134,.123,z],[s*.136,.123,z],.005)
    }
    for(const k of [-1,0,1])comms.box(black,s*.146,.123+k*.007,.015,.0015,.003,.023)
    comms.box(0xffb336,s*.144,.108,.015,.002,.0034,.012)
    wire(black,[[s*.128,.205,-.017],[s*.127,.191,-.041],[s*.113,.163,-.052],[s*.113,.157,-.014]],.0031)
  }
  // Boom pivot, flexible gooseneck and a foam windscreen set off the mouth.
  comms.rod(black,[.121,.098,.041],[.145,.098,.041],.013)
  comms.rod(0x6d7776,[.145,.098,.041],[.148,.098,.041],.008)
  wire(black,[[.14,.098,.043],[.13,.086,.085],[.104,.072,.122],[.067,.069,.148],[.04,.071,.156]],.0047,18)
  comms.rod(alloy,[.061,.069,.15],[.05,.07,.154],.006)
  comms.round(0x202224,.034,.072,.157,.021,.013,.013,[0,.27,0])
}

export function fitEquipment(mesh,Batch){
  const black=0x161f25
  // Chest harness, reflective back panel and ear defenders.
  const vest = new Batch(),
    comms = new Batch()
  vest.round(0xa6391b, 0, 0.235, -0.122, 0.198, 0.231, 0.066)
  for(const y of [.143,.345]){
    vest.box(black,0,y,-.174,.286,.021,.012)
    vest.box(0xd5b897,0,y,-.182,.164,.009,.005)
  }
  vest.box(0x212d34, 0, 0.236, -0.189, 0.269, 0.103, 0.018)
  vest.box(0xffefcc, 0, 0.236, -0.201, 0.11, 0.029, 0.009)
  vest.box(0xffefcc, 0, 0.236, -0.201, 0.03, 0.081, 0.009)
  for (const sign of [-1, 1]) {
    vest.rod(0xc6451d, [sign * 0.134, 0.059, -0.133], [sign * 0.14, 0.441, -0.107], 0.04)
    for(const y of [.138,.35]){
      vest.box(0x343730,sign*.132,y,-.172,.052,.036,.024)
      vest.box(0x9c9c8d,sign*.132,y,-.186,.038,.013,.005)
    }
    // Webbing follows the top of the shoulder, jacket pockets and belt.
    const line = [[.145,.412,-.134],[.14,.463,-.085],[.134,.477,-.022],
      [.129,.464,.057],[.129,.392,.114],[.125,.34,.139],[.119,.24,.146],
      [.118,.197,.143],[.122,.14,.139],[.137,.067,.136],[.177,.03,.092],[.189,.044,-.077],[.137,.082,-.139]]
    for(let j=1;j<line.length;j++){
      const [x,y,z]=line[j], [u,v,w]=line[j-1]
      const top=j<4,low=j>9
      const rot=[Math.atan2(w-z,v-y),0,-sign*Math.atan2(u-x,Math.hypot(v-y,w-z))]
      const len=Math.hypot(x-u,y-v,w-z)
      vest.box(top?0xd89945:low?0x312b22:0xa93e21,sign*(x+u)*.5,(y+v)*.5,(z+w)*.5,low?.048:.059,len+.008,.022,rot)
      if(j>=5&&j<10)vest.box(0x562519,sign*((x+u)*.5+.023),(y+v)*.5,(z+w)*.5+.012,.005,len,.002,rot)
    }
    vest.box(0xffefcb,.125*sign,.339,.155,.056,.034,.004,[.12,0,0])
    vest.box(0x222725,.122*sign,.28,.159,.057,.031,.008)
    vest.box(0x8e9389,.122*sign,.28,.165,.042,.017,.006)
    vest.box(0x272927,.122*sign,.28,.169,.036,.01,.003)
    for(let y=.224;y<.266;y+=.009) vest.box(0x742719,.122*sign,y,.158,.034,.002,.002)
    vest.box(0x222827,.12*sign,.207,.153,.065,.047,.023)
    vest.box(0xb8b7a1,.12*sign,.207,.167,.041,.019,.006)
    vest.box(0x151e21,.121*sign,.207,.171,.025,.009,.004)
    vest.box(0x212527,.129*sign,.113,.148,.048,.022,.014)
  }
  aviationHeadset(comms)
  vest.box(0x232c2e,0,.21,.165,.2,.026,.012)
  vest.box(0x909787,.016,.21,.177,.053,.036,.013)
  vest.box(black,.016,.21,.185,.03,.017,.007)
  const harness=vest.finish(mesh.skeleton.bones[1],true)
  harness.material.specular.setHex(0x222222)
  const headset=comms.finish(mesh.skeleton.bones[2],true)
  headset.material.shininess=47
  return [harness,headset]
}
