import { fitEquipment } from './boarding.js'
import { createPilot } from './pilot.js'
import { smooth, clamp } from './flight.js'

export function createDispatch(scene, T, Batch, pilotData, renderer, cabin) {
  const room = new T.Group()
  scene.add(room)
  room.position.set(5500, 220, 50)
  room.visible = false
  const { mesh, pose } = createPilot(pilotData)
  room.add(mesh)
  const equipment = fitEquipment(mesh, Batch)
  const bones = mesh.skeleton.bones
  // The inside seam reaches the torso at the armpit. Weight it to the
  // sleeve below this point so the cloth follows the lifted elbow.
  const {position, skinIndex, skinWeight} = mesh.geometry.attributes
  for(let i=0;i<position.count;i++){
    const x=-position.getX(i), y=position.getY(i)
    if(y<1.08 || y>1.36 || x<.165) continue
    const inner=.189+Math.max(0,1.22-y)*.29
    const width=.005+.053*smooth((y-1.205)/.1)
    const arm=smooth((x-inner)/width+.5)
    const elbow=arm*(1-smooth((y-1.06)/.142))
    skinIndex.setXYZ(i,1,6,7)
    skinWeight.setXYZ(i,1-arm,arm-elbow,elbow)
  }
  const b = new Batch(),
    ink = 0x15242b,
    steel = 0x3d5861,
    white = 0xfbeccc,
    gold = 0xffac34
  const box = (...args) => b.box(...args)
  function panel(x, y, z, w, h, opts) {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial(opts))
    m.position.set(x, y, z)
    room.add(m)
    return m
  }
  // Equipment bay, deck seams and illuminated corridor.
  box(0x354950, 0, -0.065, 4.6, 6, 0.13, 12)
  box(ink, 0, 3, 4.6, 6, 0.12, 12)
  box(steel, 0, 1.5, -1.3, 6, 3, 0.1)
  for (const side of [-1, 1]) {
    box(0xb7c1b9, side * 2.9, 1.5, 4.6, 0.12, 3, 12)
    box(steel, side * 2.82, 0.55, 4.6, 0.06, 1.1, 12)
    box(gold, side * 2.8, 1.11, 4.6, 0.04, 0.075, 12)
    box(gold, side * 0.94, 0.004, 5, 0.045, 0.006, 10)
    box(steel, side * 1.95, 1.48, 8.4, 2, 3, 0.4)
    box(ink, side * 1.03, 1.3, 8.15, 0.17, 2.6, 0.19)
    for (let i = 0; i < 11; i++) {
      box(ink, 0, 0.002, i, 5.9, 0.002, 0.014)
      box(ink, side * 2.8, 1.5, i, 0.12, 3, 0.045)
      box(i % 2 ? gold : ink, side * 0.91, i * 0.22 + 0.12, 8.04, 0.09, 0.22, 0.11)
      if (i % 2) {
        box(ink, side * 2.69, 1.97, i, 0.28, 1.42, 1.76)
        box(0x70949e, side * 2.54, 1.97, i, 0.04, 1.24, 1.59)
        box(steel, side * 2.5, 1.97, i, 0.07, 1.28, 0.058)
        box(0xd8ffff, side * 0.95, 2.91, i, 0.21, 0.08, 1.72)
      }
    }
  }
  box(ink, 0, 2.78, 8.16, 2.24, 0.52, 0.27)
  box(0x74ffe0, 0, 2.52, 7.99, 0.79, 0.095, 0.08)
  // Looking out of the crew quarters, frame the actual aircraft, current
  // weather and mission heading. The cockpit camera supplies the bearings.
  const outside = new T.WebGLRenderTarget(960, 540)
  const exterior = new T.PerspectiveCamera()
  let refreshed = -1,
    previous = null
  const daylight = panel(0, 1.55, 10.85, 6.45, 3.63, { map: outside.texture, fog: false })
  daylight.material.color.setRGB(1.57, 1.59, 1.65)
  const panes = scene.userData.summits
  for (const side of [-1, 1]) {
    for (let i = 1; i < 10; i += 2) {
      const glass = panel(side * 2.502, 1.97, i, 1.56, 1.18, { map: panes, fog: false })
      glass.rotation.y = -side * Math.PI * 0.5
      const uv = glass.geometry.attributes.uv
      for (let a = 0; a < uv.count; a++) {
        uv.setXY(
          a,
          (side < 0 ? 0.015 : 0.49) + (i - 1) * 0.048 + uv.getX(a) * 0.097,
          (side < 0 ? 0.44 : 0.08) + uv.getY(a) * 0.43,
        )
      }
      glass.material.color.setRGB(...(side === 1 ? [0.69, 0.83, 0.92] : [1.38, 1.49, 1.63]))
      box(ink, side * 2.45, 1.43, i, 0.15, 0.049, 1.67)
      box(steel, side * 2.476, 2.06, i, 0.024, 0.047, 1.557)
    }
    for (const z of [2.1, 5.9]) {
      const x = side * 2.66
      box(ink, x, 0.58, z, 0.19, 0.77, 0.48)
      box(0x9b2519, x - side * 0.114, 0.58, z, 0.12, 0.72, 0.433)
      box(white, x - side * 0.184, 0.74, z, 0.02, 0.11, 0.286)
      box(white, x - side * 0.184, 0.74, z, 0.02, 0.286, 0.11)
      box(steel, x - side * 0.19, 0.384, z, 0.03, 0.047, 0.24)
    }
  }
  // Down lights, rails and legible hangar exit markings.
  for (let i = 0; i < 3; i++) {
    const z = 2 + i * 2.38
    box(steel, 0, 2.88, z, 5.6, 0.18, 0.13)
    box(ink, 0, 2.76, z, 1.84, 0.12, 0.34)
    const tube = panel(0, 2.689, z, 1.76, 0.26, { color: 0xf0faff })
    tube.rotation.x = Math.PI / 2
    tube.material.color.multiplyScalar(2.35)
    for (const side of [-1, 1]) {
      b.rod(0xf1d493, [side * 0.266, 0.0085, z - 0.18], [0, 0.0085, z + 0.068], 0.027)
      b.rod(steel, [side * 2.25, 2.67, z - 1.3], [side * 2.25, 2.67, z + 1.3], 0.052)
    }
  }
  const sign = document.createElement('canvas')
  sign.width = 512
  sign.height = 88
  const logo = sign.getContext('2d')
  logo.fillStyle = '#03574e'
  logo.fillRect(0, 0, 512, 88)
  logo.fillStyle = '#f1ffed'
  logo.font = 'bold 55px monospace'
  logo.fillText('FLIGHT LINE  ↑', 22, 64)
  const signMap = new T.CanvasTexture(sign)
  signMap.colorSpace = T.SRGBColorSpace
  panel(0, 2.777, 7.959, 1.72, 0.29, { map: signMap }).rotation.y = Math.PI
  daylight.rotation.y = Math.PI
  // Stamped metal inventory plates share an atlas. Each row includes a
  // stamped flight number, an engraved SAR designator and two fasteners.
  const stamp = document.createElement('canvas')
  stamp.width = 512
  stamp.height = 6 * 192
  const plate = stamp.getContext('2d')
  const plates = new T.CanvasTexture(stamp)
  plates.colorSpace = T.SRGBColorSpace
  plates.anisotropy = 4
  const enamel = [0x536778, 0x426370, 0x9e422c, 0x446677, 0x53727d, 0x406070]
  // Vented lockers with recessed handles, ID strips and overhead kit bags.
  for (let i = 0; i < 6; i++) {
    const x = -2.52 + i * 0.51
    box(ink, x, 1.1, -0.96, 0.51, 2.2, 0.54)
    box(enamel[i], x, 1.11, -0.681, 0.475, 2.1, 0.04)
    for (let j = 0; j < 5; j++) box(ink, x, 1.83 + j * 0.04, -0.656, 0.282, 0.017, 0.025)
    box(ink, x, 1.626, -0.653, 0.282, 0.113, 0.02)
    const y = i * 192
    const metal = plate.createLinearGradient(0, y, 34, y + 192)
    metal.addColorStop(0, '#fff6d5')
    metal.addColorStop(.38, '#ccd6ca')
    metal.addColorStop(1, '#a3ac9e')
    plate.fillStyle = metal
    plate.fillRect(0, y, 512, 192)
    plate.fillStyle = '#1b2a31'
    plate.fillRect(56, y + 30, 164, 132)
    plate.font = '900 138px Arial'
    plate.fillText('0' + (i + 2), 247, y + 147)
    plate.fillStyle = '#e6e9d5'
    plate.font = 'bold 63px Arial'
    plate.fillText('SAR', 72, y + 118)
    for (const a of [24, 488]) {
      plate.fillStyle = '#31404a'
      plate.beginPath()
      plate.arc(a, y + 95, 13, 0, Math.PI * 2)
      plate.fill()
      plate.fillStyle = '#eaf2ed'
      plate.fillRect(a - 9, y + 91, 18, 4)
    }
    const plaque = panel(x, 1.63, -0.64, .269, .101, { map: plates })
    const uv = plaque.geometry.attributes.uv
    for (let n = 0; n < uv.count; n++) uv.setY(n, (5 - i + uv.getY(n)) / 6)
    for (const d of [-.017, .017]) box(steel, x + .147 + d, 1.039, -.609, .008, .155, .013)
    box(ink, x + .146, .899, -.65, .063, .056, .025)
    b.rod(0x9f9b85, [x + .146, .896, -.635], [x + .146, .896, -.628], .017)
    box(ink, x + .146, .896, -.626, .005, .02, .003)
    for (let j = 0; j < 5; j++)
      box(enamel[i], x, 1.838 + j * .04, -.638, .287, .012, .025, [.26, 0, 0])
    box(ink, x + 0.146, 1.04, -0.641, 0.079, 0.224, 0.04)
    box(0xb7c5bf, x + 0.146, 1.03, -0.604, 0.025, 0.16, 0.046)
    if (i % 2) {
      box(0xd86423, x - 0.25, 2.37, -0.96, 0.8, 0.31, 0.49)
      for (const d of [-0.45, -0.05]) box(ink, x + d, 2.37, -0.96, 0.068, 0.335, 0.52)
    }
  }
  // A padded duty chair, steel legs, a double-stitched back and armrests.
  const pad = 0x465552
  for (const sign of [-1, 1]) {
    for (const z of [-0.212, 0.227]) {
      b.rod(ink, [sign * 0.278, 0.008, z], [sign * 0.278, 0.342, z], 0.022)
      b.rod(steel, [sign * 0.278, 0.024, z], [sign * 0.278, 0.308, z], 0.023)
    }
    box(ink, sign * 0.303, 0.453, 0.075, 0.038, 0.256, 0.069)
    box(0x212729, sign * 0.312, 0.566, 0.065, 0.125, 0.053, 0.47)
    box(0x896947, sign * 0.312, 0.608, 0.065, 0.132, 0.031, 0.476)
    box(steel, sign * 0.272, 0.772, -0.235, 0.025, 0.719, 0.033)
    box(0x93795b, sign * 0.207, 0.787, -0.162, 0.008, 0.54, 0.012)
  }
  box(ink, 0, 0.299, 0, 0.618, 0.051, 0.531)
  box(pad, 0, 0.358, 0, 0.583, 0.082, 0.506)
  box(pad, 0, 0.755, -0.22, 0.533, 0.702, 0.113)
  box(ink, 0, 1.102, -0.23, 0.46, 0.094, 0.122)
  for (let i = 0; i < 4; i++) box(0x263835, 0, 0.613 + i * 0.119, -0.161, 0.366, 0.008, 0.008)
  box(ink, 1.63, 0.35, -0.22, 2.1, 0.7, 1.1)
  box(0xb17a4d, 1.63, 0.728, -0.22, 2.23, 0.075, 1.23)
  // Laminated desk edge, inset drawers and rolled steel trim.
  box(0x644229,1.63,.725,.398,2.23,.046,.009)
  box(0xdeb178,1.63,.748,.402,2.23,.008,.008)
  for(let row=0;row<3;row++){
    const y=.137+.213*row
    box(0x33444b,1.08,y,.342,.878,.197,.013)
    box(0x101a1f,1.08,y+.026,.353,.234,.057,.009)
    box(0x94a4a4,1.08,y+.044,.365,.209,.016,.034)
  }
  box(ink, 1.08, 0.928, 0.07, 0.87, 0.32, 0.44)
  box(steel, 1.08, 0.928, 0.301, 0.81, 0.268, 0.034)
  box(0x5affdc, 1, 0.977, 0.323, 0.26, 0.076, 0.024)
  for (let i = 0; i < 8; i++) {
    box(ink, 1.21 + 0.028 * i, 0.934, 0.327, 0.014, 0.155, 0.012)
    box(i % 3 ? ink : gold, 0.859 + i * 0.04, 0.867, 0.33, 0.032, 0.046, 0.024)
  }
  b.rod(ink, [1.4, 1, 0.01], [1.45, 1.48, 0.01], 0.014)
  b.rod(ink, [0.77, 0.94, 0.3], [0.77, 0.94, 0.362], 0.069,1.001,36)
  for(let n=0;n<32;n++){
    const a=n*Math.PI/16
    box(0x4c5a5d,.77+.068*Math.sin(a),.94+.068*Math.cos(a),.342,.005,.005,.033,[0,0,-a])
  }
  b.rod(0x242f36,[.77,.94,.369],[.77,.94,.372],.045,1.001,32)
  box(white,.79,.958,.374,.028,.004,.003,[0,0,.73])
  b.rod(ink, [0.85, 1.08, 0.07], [0.85, 1.135, 0.07], 0.122)
  // Frequency dial, protective bezel, carrying handle and gooseneck.
  for (const z of [0.365, 0.369])
    b.rod(
      z > 0.368 ? steel : 0x8a8a80,
      [0.77, 0.94, z - 0.012],
      [0.77, 0.94, z],
      z > 0.368 ? 0.053 : 0.063,
      1.001,
      24,
    )
  for (let i = 0; i < 15; i++) {
    const a = 0.63 + i * 0.355
    box(0xe4e4d8, 0.77 + Math.sin(a) * 0.085, 0.94 - Math.cos(a) * 0.085, 0.324, 0.004, 0.011, 0.005, [
      0,
      0,
      a,
    ])
  }
  for (const x of [0.708, 1.458])
    for (const y of [0.816, 1.044]) b.rod(0x91a4a5, [x, y, 0.317], [x, y, 0.326], 0.008)
  box(ink, 1.013, 0.977, 0.34, 0.27, 0.088, 0.021)
  b.rod(ink, [1.024, 1.08, 0.1], [1.024, 1.175, 0.1], 0.019)
  b.rod(ink, [1.37, 1.08, 0.1], [1.37, 1.175, 0.1], 0.019)
  b.rod(steel, [1.024, 1.175, 0.1], [1.37, 1.175, 0.1], 0.022)
  for (const x of [0.81, 1.35]) box(ink, x, 0.785, 0.116, 0.163, 0.036, 0.224)

  // A working desk. A call sheet, pencil and enamel cup sit beyond the radio.
  box(0x663725, 2.02, 0.773, 0.046, 0.56, 0.016, 0.47, [0, 0.16, 0])
  box(0xdcd8bf, 2.02, 0.784, 0.046, 0.53, 0.008, 0.435, [0, 0.16, 0])
  for (let n = 0; n < 10; n++)
    box(0x68604e, 2.01 + n * 0.005, 0.789, -0.106 + 0.031 * n, 0.42, 0.002,
      n === 0 ? 0.011 : 0.003, [0, 0.16, 0])
  b.rod(gold, [1.889, 0.799, 0.248], [2.044, 0.799, 0.124], 0.009)
  b.rod(ink, [1.666, 0.767, -0.056], [1.666, 0.958, -0.056], 0.076, 1.05, 24)
  b.rod(white, [1.666, 0.956, -0.056], [1.666, 0.963, -0.056], 0.082, 1.001, 24)
  b.rod(0x28170f, [1.666, 0.963, -0.056], [1.666, 0.965, -0.056], 0.072, 1.001, 24)
  b.add(new T.TorusGeometry(0.048, 0.011, 8, 20), ink, 1.748, 0.864, -0.056, 1, 1, 1)
  box(0x071011, 1.54, 1.79, -0.802, 2.207, 1.134, 0.163)
  box(steel, 1.53, 0.84, -0.719, 0.053, 0.87, 0.045)
  for (let i = 0; i < 6; i++) {
    const x = -2.52 + i * 0.51
    for (const y of [0.33, 1.09, 1.97]) box(steel, x - 0.235, y, -0.65, 0.024, 0.126, 0.026)
    for (const d of [-1, 1]) box(ink, x + d * 0.21, 1.12, -0.657, 0.007, 1.995, 0.005)
    for (let j = 0; j < 3; j++) box(ink, x, 0.196 + j * 0.039, -0.656, 0.281, 0.017, 0.025)

  }
  const mat = b.finish(room).material
  // The room has a warm practical light and cooler light through the windows.
  const flash = { value: 0 }
  const contact = { value: new T.Vector3(1, 1, 1) }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.exitView = { value: outside.texture }
    shader.uniforms.flash = flash
    shader.uniforms.seated = contact
    shader.vertexShader =
      'varying vec3 office;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\noffice=position;')
    shader.fragmentShader =
      'uniform sampler2D exitView; varying vec3 office;uniform float flash;uniform vec3 seated;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 q=office;
      float stripe=smoothstep(.32,.43,abs(sin(q.z*1.6+q.x*.39+q.y*.13)));
      float noise=fract(sin(dot(floor(q*360.),vec3(14.31,93.77,31.37)))*3736.);
      float grain=sin(177.*q.z+1.5*sin(q.x*3.+q.z*27.)+1.83*sin(q.z*69.));
      float wood=step(.71,q.y)*step(q.y,.77)*step(.51,q.x)*step(q.z,.42);
      float lampD=distance(q,vec3(.85,1.19,.07));
      float edge=min(abs(2.86-abs(q.x)),abs(q.z+.67));
      float recess=smoothstep(.0,.05,.255-abs(mod(q.x+.225,.51)-.255));
      float locker=(1.-smoothstep(-.63,-.55,q.z))*step(q.x,.31);
      float soft=1.-smoothstep(.03,.36,edge);
      float bounce=exp(-.53*pow(length(q-vec3(-.2,1.98,.6)),2.));
      float metalStripe=sin(48.*q.x+q.y*.95+.32*sin(q.y*1.62));
      outgoingLight*=.845+.075*noise+.18*grain*wood+.053*metalStripe*locker;
      // Soft window streaks on gloss enamel and brushed ventilation ribs.
      float glint=pow(.5+.5*cos((q.x+q.y*.085)*4.3-.26*cameraPosition.z),9.);
      outgoingLight+=vec3(.028,.049,.062)*locker*glint*recess;
      outgoingLight+=vec3(.13,.082,.042)*wood*glint;
      float worn=smoothstep(.204,.246,abs(mod(q.x+.225,.51)-.255));
      outgoingLight+=locker*worn*vec3(.055,.057,.059)*smoothstep(.39,.61,noise);
      float rim=exp(-12.*abs(q.y-1.36+.35*q.x));
      outgoingLight+=vec3(.087,.116,.152)*rim*locker*recess;
      if(wood>.5)outgoingLight*=.85+.19*sin(26.*q.z+.5*grain+.38*sin(3.*q.x));
      outgoingLight+=diffuseColor.rgb*vec3(1.1,.78,.46)*bounce;
      outgoingLight*=1.-.36*locker*(1.-recess)-.28*soft*(1.-smoothstep(.06,.55,q.y));
      if(wood>.5 && q.y>.76) {
        vec2 edgeRadio=max(abs(q.xz-vec2(1.08,.07))-vec2(.432,.214),0.);
        outgoingLight*=.45+.55*smoothstep(0.,.12,length(edgeRadio));
      }
      float poolLight=exp(-.45*q.x*q.x-.75*pow(abs(mod(q.z-.81,2.38)-1.19),2.));
      outgoingLight+=diffuseColor.rgb*vec3(.64,.81,.94)*poolLight*.83;
      if(q.y<.01){
        outgoingLight*=.4+.6*smoothstep(.19,.69,length(q.xz));
        outgoingLight+=.054*poolLight*vec3(.67,.81,.92);
      }
      outgoingLight*=.67+.34*smoothstep(0.,.52,q.y);
      outgoingLight+=diffuseColor.rgb*vec3(.21,.38,.52)*stripe;
      outgoingLight+=vec3(1.,.39,.18)*diffuseColor.rgb*.45/(.22+lampD*lampD);
      outgoingLight+=vec3(1.,.08,.012)*flash*.067/(.05+lampD*lampD);
      if(q.y<.01 && q.z>.32){
        float pool=smoothstep(.53,1.,1.-abs(q.x-.04*q.z)*.34);
        vec3 reflection=texture2D(exitView,vec2(.5-.109*q.x,clamp((8.-q.z)*.157,.03,.94)),1.5).rgb;
        vec3 spill=mix(vec3(.13,.21,.25),reflection,.52);
        outgoingLight+=pool*spill*(.31+.31*noise)*smoothstep(2.,8.,q.z);
        outgoingLight+=stripe*.033*vec3(.68,.84,1.);
      }
      // Shadows use the fixture footprints in room space so they remain
      // stable through the full camera move, including at reduced resolution.
      if(q.z<-.56 && q.x<.34) {
        float door=mod(q.x+.225,.51)-.255;
        float handle=length(max(abs(vec2(door,q.y)-vec2(.132,1.014))-vec2(.045,.128),0.));
        float badge=length(max(abs(vec2(door,q.y)-vec2(-.006,1.608))-vec2(.131,.054),0.));
        float shadow=exp(-2.6*dot((q.xy-vec2(-.177,.776))*vec2(1.77,1.13),
                                 (q.xy-vec2(-.177,.776))*vec2(1.77,1.13)));
        outgoingLight*=1.-.42*exp(-39.*min(handle,badge))*(1.-smoothstep(-.658,-.64,q.z));
        outgoingLight*=1.-.67*shadow*(.44+.56*seated.z);
        outgoingLight*=.64+.36*smoothstep(.01,.22,2.2-q.y);
      }
      if(q.y<.012 && q.z<1.17) {
        vec2 foot=abs(vec2(q.x,q.z-.008))-vec2(.278,.22);
        float leg=length(foot);
        float desk=length(max(abs(q.xz-vec2(1.60,-.233))-vec2(1.04,.545),0.));
        float boot=length((vec2(abs(q.x),q.z)-vec2(.143,.477))*vec2(1.,.58));
        outgoingLight*=1.-.68*exp(-10.*desk);
        outgoingLight*=1.-.92*exp(-28.*leg);
        outgoingLight*=1.-.70*seated.z*(1.-smoothstep(.051,.19,boot));
      }
      if(abs(q.x)<.38 && q.z<.31 && q.z>-.26){
        float padShadow=1.-smoothstep(.025,.084,abs(abs(q.x)-.313));
        float onPad=1.-smoothstep(.013,.047,abs(q.y-.622));
        outgoingLight*=1.-padShadow*onPad*.79*(q.x<0.?seated.x:seated.y);
        outgoingLight*=1.-.73*seated.z*(1.-smoothstep(.16,.31,abs(q.x)))*
          (1.-smoothstep(.39,.56,q.y));
      }
      if(q.x>.51 && q.z<.42 && q.y<.77) {
        outgoingLight*=.69+.31*smoothstep(.0,.116,abs(q.y-.688));
        if(q.y>.76) {
          float receiver=length(max(abs(q.xz-vec2(1.046,.076))-vec2(.426,.214),0.));
          float cup=max(0.,length(q.xz-vec2(1.66,-.046))-.073);
          outgoingLight*=1.-.67*exp(-17.*min(cup,receiver));
        }
      }
      #include <opaque_fragment>
    `,
      )
  }
  const dial = document.createElement('canvas')
  dial.width = 384
  dial.height = 96
  const display = dial.getContext('2d')
  display.fillStyle = '#124747'
  display.fillRect(0, 0, 384, 96)
  display.fillStyle = '#9bffe1'
  display.font = 'bold 57px monospace'
  display.fillText('118.70', 12, 63)
  for (let i = 0; i < 6; i++) display.fillRect(248 + i * 19, 66 - i * 7, 12, 8 + i * 7)
  const readout = new T.CanvasTexture(dial)
  readout.colorSpace = T.SRGBColorSpace
  panel(1.013, 0.977, 0.352, 0.246, 0.067, { map: readout })

  const screen = document.createElement('canvas')
  screen.width = 1024
  screen.height = 512
  const ctx = screen.getContext('2d'),
    map = new T.CanvasTexture(screen)
  map.colorSpace = T.SRGBColorSpace
  panel(1.54, 1.79, -0.71, 2.14, 1.07, { map })
  let last
  function status(f, active) {
    const id = f.index + (active ? 10 : 0)
    if (id === last) return
    last = id
    ctx.fillStyle = '#07191f'
    ctx.fillRect(0, 0, 1024, 512)
    ctx.fillStyle = active ? '#c5311b' : '#126552'
    ctx.fillRect(20, 20, 984, 108)
    function print(str, y, size, color) {
      ctx.fillStyle = color
      ctx.font = 'bold ' + size + 'px monospace'
      ctx.fillText(str.toUpperCase(), 56, y, 914)
    }
    print(active ? 'Priority call    /    0' + (f.index + 1) : 'Kora Base    /    SAR 07', 93, 54, '#fffcdf')
    print(active ? f.task.site : 'On standby', 264, 107, '#edfaff')
    print(active ? f.task.kind : 'Valley rescue', 363, 64, '#68eecc')
    for (let i = 0; i < 90; i++) {
      const h = active ? 6 + 49 * Math.sin(i * 0.46) ** 6 : 3
      ctx.fillRect(56 + 10 * i, 460 - h, 6, h)
    }
    map.needsUpdate = true
  }

  // Local key and rim lights leave the outdoor daylight rig untouched.
  function lightCrew(material, key) {
    const fabric = material.onBeforeCompile
    material.customProgramCacheKey = () => key
    material.onBeforeCompile = (shader) => {
      fabric(shader)
      shader.uniforms.alarmLamp = flash
      shader.vertexShader = 'varying vec3 dutyPos;\n' + shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\ndutyPos=(modelMatrix*vec4(transformed,1.)).xyz-vec3(5500.,220.,50.);',
      )
      shader.fragmentShader = 'varying vec3 dutyPos;uniform float alarmLamp;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `vec3 dutyNormal=normalize(normal*mat3(viewMatrix));
         vec3 keyLight=vec3(.63,1.81,1.06)-dutyPos;
         float facing=max(0.,dot(dutyNormal,normalize(keyLight)));
         vec3 source=vec3(2.68,1.76,1.23)+alarmLamp*vec3(2.4,.32,.06);
         outgoingLight+=diffuseColor.rgb*source*(.23+facing)/(.74+dot(keyLight,keyLight)*.57);
         float edgeLight=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),2.);
         outgoingLight+=vec3(.34,.54,.74)*max(0.,dot(dutyNormal,vec3(-.82,.47,-.24)))*(.18+edgeLight*.55);
         #include <opaque_fragment>`,
      )
    }
  }
  lightCrew(mesh.material, 'dispatch-flight-suit')
  for(const part of equipment) lightCrew(part.material, 'dispatch-equipment')
  const lamp = new T.Mesh(new T.SphereGeometry(0.1, 36, 28), new T.MeshPhongMaterial({
    color:0xad1c0d, specular:0xffd7b5, shininess:70,
  }))
  lamp.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float glassEdge=1.-max(0.,dot(normal,normalize(vViewPosition)));
      float ribs=.5+.5*sin(normal.y*45.);
      outgoingLight*=.5+.5*ribs-.37*glassEdge;
      outgoingLight+=vec3(1.,.85,.71)*(.32*pow(glassEdge,3.)+
        .89*exp(-92.*dot(normal.xy-vec2(.33,.52),normal.xy-vec2(.33,.52))));
      #include <opaque_fragment>`)
  }
  lamp.position.set(0.85, 1.19, 0.07)
  room.add(lamp)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const g = cv.getContext('2d')
  const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#fff')
  gradient.addColorStop(0.25, '#ffffff77')
  gradient.addColorStop(1, '#ffffff00')
  g.fillStyle = gradient
  g.fillRect(0, 0, 128, 128)
  const texture = new T.CanvasTexture(cv)
  const glow = panel(0.85, 1.19, 0.2, 1.4, 1.4, {
    map: texture,
    transparent: true,
    color: 0xff4314,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const shade = panel(0, 0.012, 0, 1.52, 1.05, {
    map: texture,
    color: 0x070e12,
    opacity: 0.78,
    transparent: true,
    depthWrite: false,
  })
  shade.rotation.x = -Math.PI / 2
  const look = new T.Vector3()
  return (f, camera) => {
    room.visible = !!f.dispatch
    if (!room.visible) return
    const { t } = f.dispatch
    // The exterior is visible only during the running shot. Refresh this
    // small portal at film cadence so the main rotor remains in motion.
    if (t > 4.27 && (previous !== f || t < refreshed || t-refreshed > 1/24)) {
      const dest = renderer.getRenderTarget(),
        map = renderer.shadowMap
      const auto = map.autoUpdate,
        need = map.needsUpdate
      const visible = cabin.map((o) => o.visible)
      try {
        room.visible = false
        for (const part of cabin) part.visible = false
        exterior.copy(camera)
        exterior.aspect = 16 / 9
        exterior.fov = 57
        exterior.updateProjectionMatrix()
        map.autoUpdate = map.needsUpdate = false
        renderer.setRenderTarget(outside)
        renderer.clear()
        renderer.render(scene, exterior)
        refreshed = t
        previous = f
      } finally {
        renderer.setRenderTarget(dest)
        map.autoUpdate = auto
        map.needsUpdate = need
        cabin.forEach((o, i) => (o.visible = visible[i]))
        room.visible = true
      }
    }
    const ramp = (start, duration) => smooth((t - start) / duration)
    status(f, t >= 2)
    const alert = ramp(2, 0.11) * (0.15 + 0.85 * Math.cos((t - 2.09) * 5.1) ** 4)
    lamp.material.emissive.setHex(t < 2 ? 0x4b100b : 0xff4815).multiplyScalar(1 + alert * 4)
    flash.value = alert
    glow.material.opacity = alert * 0.76
    mat.emissive.setRGB(0.014 * alert, 0.001 * alert, 0)
    mesh.material.emissive.setRGB(0.018 + 0.071 * alert, 0.011 + 0.004 * alert, 0.006)
    const jolt = ramp(2, 0.21) - ramp(2.21, 0.54)
    const turn = ramp(2.04, 0.48) - ramp(3.46, 0.72)
    const rise = ramp(3.85, 0.88),
      lean = ramp(3.46, 0.53) - ramp(4, 0.71)
    const run = ramp(4.9, 0.47)
    const dt = Math.max(0, t - 4.9)
    const d = (dt < 0.47 ? (dt * dt) / 0.94 : dt - 0.235) * 2.94
    const z = 0.29 * ramp(3.6, 0.84) + d
    const phase = d * 4.14
    mesh.position.set(0, -0.419 * (1 - rise) + 0.006 * jolt, z)
    pose(t, phase, run, 1 - rise)
    bones[1].rotation.y += turn * 0.125
    bones[1].rotation.x += -0.22 * (1 - rise) - 0.115 * jolt + 0.45 * lean + 0.11 * run
    bones[2].rotation.set(
      0.26 * (1 - rise) - 0.225 * jolt - 0.19 * lean - 0.15 * run - 0.17 * turn,
      0.69 * turn + 0.032 * Math.sin(t * 2.4),
      -0.06 * turn,
    )
    // Set the elbows and palms on the pads. The spine turns towards the
    // receiver first, while the far arm compensates to retain its contact.
    const restWeight = 1 - ramp(3.46, 0.79)
    for (const i of [0, 1]) {
      const k = 3 + i * 5, side = i ? 1 : -1
      const upper = bones[k + 3], lower = bones[k + 4]
      upper.rotation.x += (0.07 - 0.10 * jolt - upper.rotation.x) * restWeight
      upper.rotation.z += (-0.033 * side - upper.rotation.z) * restWeight
      lower.rotation.x += (-1.188 + 0.21 * jolt - 0.15 * side * turn - lower.rotation.x) * restWeight - 0.67 * run
      lower.rotation.z = (.078 * side - 0.18 * turn) * restWeight
      lower.rotation.y = -1.0 * side * restWeight

      // Draw the boots back under the hips, retaining sole contact through
      // the stand. Only blend back to the running pose at full extension.
      if (rise < 1) {
        const draw = ramp(3.15 + 0.14 * i, 0.76)
        const dz = 0.48 - 0.047 * i - draw * (0.241 - 0.047 * i) - z
        const dy = bones[0].position.y + mesh.position.y - 0.116
        const knee = Math.acos(clamp((dy * dy + dz * dz - .403 ** 2 - .375 ** 2) / (2 * .403 * .375), -1, 1))
        const hip = Math.atan2(-dz, dy) - Math.atan2(.375 * Math.sin(knee), .403 + .375 * Math.cos(knee)) - .017
        const planted = 1 - ramp(4.57, .16)
        bones[k].rotation.x += (hip - bones[k].rotation.x) * planted
        bones[k + 1].rotation.x += (knee - .101 - bones[k + 1].rotation.x) * planted
        bones[k + 2].rotation.x = -bones[k].rotation.x - bones[k + 1].rotation.x
      }
    }
    // Cup the near headset. Solve both links in chest space so the palm
    // follows the ear through the head turn, then release before rising.
    const listen = ramp(2.19, 0.63) - ramp(3.39, 0.64)
    contact.value.set(restWeight * (1 - listen), restWeight, 1 - rise)
    if (listen > 0) {
      const upper = bones[6], lower = bones[7]
      const rest = lower.position.clone()
      const wrist = new T.Vector3(-0.012, -0.278, 0.046)
      const ear = new T.Vector3(-0.172, 0.11, 0.019).applyQuaternion(bones[2].quaternion)
        .add(bones[2].position).sub(upper.position)
      const dir = ear.clone().normalize()
      const along = (ear.lengthSq() + rest.lengthSq() - wrist.lengthSq()) / (2 * ear.length())
      const bend = new T.Vector3(-0.35, -0.55, 0.96)
      bend.addScaledVector(dir, -bend.dot(dir)).normalize()
      const elbow = bend.multiplyScalar(Math.sqrt(Math.max(0, rest.lengthSq() - along * along)))
        .addScaledVector(dir, along)
      const rotation = new T.Quaternion().setFromUnitVectors(rest.normalize(), elbow.clone().normalize())
      const fore = ear.sub(elbow).applyQuaternion(rotation.clone().invert()).normalize()
      upper.quaternion.slerp(rotation, listen)
      lower.quaternion.slerp(new T.Quaternion().setFromUnitVectors(wrist.normalize(), fore), listen)
    }
    shade.position.z = z

    // One continuous dolly. Push across the receiver, widen for the stand,
    // then travel around the pilot's left shoulder and out along the hall.
    const push = ramp(0, 3.27), widen = ramp(3.21, 1.95)
    const swing = ramp(3.34, 4.37), hall = ramp(5.65, 2.37)
    const a = -0.39 + 0.472 * push - 3.11 * swing
    const radius = (2.28 - 1.035 * push + 0.83 * widen + 0.31 * hall)
      * clamp(1.31 / camera.aspect, 1, 1.1)
    const lead = 0.438 - 0.19 * push - 0.217 * widen + 0.153 * hall
    const y = 1.262 - 0.092 * push + 0.159 * widen + 0.151 * hall
    const ty = 1.184 - 0.013 * push + 0.045 * rise - 0.069 * hall
    camera.position.set(Math.sin(a) * radius, y, z + Math.cos(a) * radius).add(room.position)
    look.set(lead * Math.cos(a), ty, z - lead * Math.sin(a) + 0.46 * hall).add(room.position)
    camera.lookAt(look)
    camera.userData.shotFocus = radius * 0.92 + 3.7 * ramp(7.26, 1.1)
    camera.userData.curtain = 1 - ramp(8.12, 0.375)
  }
}

