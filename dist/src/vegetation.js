import { pads, villages, calls } from './flight.js'
import * as T from './three.module.min.js'

// Bake the soft occlusion under roots and overhangs into the unused blue
// channel of the road atlas. It stays in place even outside the shadow camera.
export function understory(scene, trees, rocks) {
  const roads = scene.userData.roads,
    g = roads.image.getContext('2d')
  const stamp = document.createElement('canvas')
  stamp.width = stamp.height = 48
  const pen = stamp.getContext('2d')
  const falloff = pen.createRadialGradient(24, 24, 0, 24, 24, 24)
  falloff.addColorStop(0, '#0000ffe6')
  falloff.addColorStop(0.46, '#0000ff59')
  falloff.addColorStop(1, '#0000ff00')
  pen.fillStyle = falloff
  pen.fillRect(0, 0, 48, 48)
  g.save()
  g.globalCompositeOperation = 'lighter'
  for (const [x, , z, h] of trees) {
    const r = 1.1 + h * 0.57
    g.drawImage(stamp, x - r, z - r, r * 2, r * 2)
  }
  for (const [x, , z, r] of rocks) g.drawImage(stamp, x - r * 1.78, z - r * 1.78, r * 3.56, r * 3.56)
  g.restore()
  roads.needsUpdate = true
}

// Distinct tufts of sedge, wiry seed heads and flattened blades. The diffuse
// gradient encodes light transmission at the tips and shade at the roots.
function sedge() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const g = canvas.getContext('2d')
  let seed = 840
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (let u = 0; u < 4; u++) {
    g.save()
    g.translate(256 * u, 0)
    for (let j = 0; j < 13; j++) {
      const x = 46 + rnd() * 164,
        h = (1 - Math.abs(x - 128) * 0.005) * (125 + 85 * rnd())
      const lean = 0.33 * (x - 128) + 18 * (u - 1.5)
      for (let i = 0; i < 13; i++) {
        const root = x + 14 * rnd() - 7
        const panicle = u === 2 && i === 0
        const dx = (rnd() - 0.5) * 105 + lean
        const tip = Math.min(252, Math.max(4, root + dx))
        const y = panicle ? 10 + 58 * rnd() : 247 - h * (0.45 + 0.55 * rnd()) + Math.abs(dx) * 0.35
        const a = (69 + rnd() * 95) * (1 - i * 0.024)
        const colour = g.createLinearGradient(0, 244, 0, y)
        colour.addColorStop(0, '#222315')
        colour.addColorStop(0.7, 'rgb(' + a + ',' + a * 1.27 + ',' + a * 0.48 + ')')
        colour.addColorStop(
          1,
          panicle ? '#cfb674' : 'rgb(' + a * 1.23 + ',' + a * 1.43 + ',' + a * 0.66 + ')',
        )
        g.fillStyle = colour
        const w = panicle ? 1.2 : 1.1 + rnd() * 2.3
        const mid = root + dx * 0.18
        g.beginPath()
        g.moveTo(root, 256)
        g.quadraticCurveTo(mid, y + 18, tip, y)
        g.quadraticCurveTo(mid + w * 1.38, y + 18, root + w, 256)
        g.fill()
        if (panicle)
          for (let k = 0; k < 12; k++) {
            g.beginPath()
            g.ellipse(
              tip - dx * k * 0.013 + 4 * rnd() - 2,
              y + k * 1.25,
              1.3,
              3.4,
              dx * 0.017,
              0,
              Math.PI * 2,
            )
            g.fill()
          }
      }
    }
    g.restore()
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

export function meadow(scene, positions) {
  // The four corner samples use the same diagonal as each terrain quad.
  const grid = new Float32Array(331 * 331 * 4)
  for (let j = 0; j < 330; j++)
    for (let i = 0; i < 330; i++) {
      const k = i + j * 331
      grid[4 * k] = positions.getY(k)
      grid[4 * k + 1] = positions.getY(k + 1)
      grid[4 * k + 2] = positions.getY(k + 331)
      grid[4 * k + 3] = positions.getY(k + 332)
    }
  const floor = new T.DataTexture(grid, 331, 331, T.RGBAFormat, T.FloatType)
  floor.needsUpdate = true
  const rotor = new T.Vector3()
  const { weather, map } = scene.userData.minerals
  const mown = [
    ...pads.map((p) => new T.Vector3(p.x, p.z, 22)),
    ...villages.map((p) => new T.Vector3(p.x, p.z, p.r - 3)),
    new T.Vector3(calls[4].x + 15, calls[4].z, 24),
  ]
  const mat = new T.MeshBasicMaterial({ map: sedge(), alphaTest: 0.24, side: T.DoubleSide })
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      bed: { value: floor },
      lanes: { value: scene.userData.roads },
      patches: { value: map },
      weather,
      mown: { value: mown },
      rotor: { value: rotor },
    })
    s.vertexShader =
      `
    uniform sampler2D bed, lanes, patches;
    uniform vec3 weather, rotor, mown[7];
    varying vec3 bladeTint;
    ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
    // Wrap two grids independently around the eye. Their outer edges are
    // entirely below ground before recycling to the opposite side.
    int id=gl_InstanceID;
    bool nearRing=id<9216;
    int n=nearRing?96:112;
    if(!nearRing) id-=9216;
    float spacing=nearRing?.32:.89;
    vec2 centre=floor(cameraPosition.xz/spacing);
    vec2 cell=vec2(id%n,id/n);
    cell+=floor((centre-cell)/float(n)+.5)*float(n);
    vec3 rnd=fract(cell.xyx*vec3(.1031,.1030,.0973));
    rnd+=dot(rnd,rnd.yxz+33.33);
    rnd=fract((rnd.xxy+rnd.yzz)*rnd.zyx);
    vec2 p=(cell+1.1*(rnd.xy-.5))*spacing;
    vec2 index=p*(330./2304.)+165.;
    vec4 corners=texelFetch(bed,clamp(ivec2(floor(index)),ivec2(0),ivec2(329)),0);
    vec2 d=fract(index);
    vec2 grade=d.x+d.y<1.?corners.yz-corners.x:corners.w-corners.zy;
    float y=d.x+d.y<1.?corners.x+dot(d,grade):corners.w-dot(1.-d,grade);
    grade*=330./2304.;
    float depth=length(cameraPosition-vec3(p.x,y,p.y));
    vec3 way=textureLod(lanes,p/2048.+.5,0.).rgb;
    float patchiness=textureLod(patches,p*.064,1.).r;
    float growth=smoothstep(.12,.73,patchiness+.23*rnd.z-.17*way.b);
    float visible=1.-smoothstep(.61,.96,depth/(.5*float(n)*spacing));
    visible*=smoothstep(6.,11.,y-weather.y)*(1.-smoothstep(105.,155.,y));
    visible*=1.-smoothstep(.25,.59,length(grade));
    visible*=1.-smoothstep(.01,.26,way.r);
    vec2 edge=abs(p-vec2(-168.,545.))-vec2(56.,30.);
    visible*=smoothstep(.35,2.4,max(edge.x,edge.y));
    for(int k=0;k<7;k++){
      vec2 delta=p-mown[k].xy;
      float radius=mown[k].z;
      visible*=smoothstep(radius*radius,(radius+3.)*(radius+3.),dot(delta,delta));
    }
    float h=visible*(.22+.56*growth)*(.6+.55*rnd.x)*(nearRing?.77:1.18);
    float a=rnd.z*6.283185;
    vec2 side=vec2(cos(a),sin(a))*position.x*(nearRing?.73:1.31)*visible;
    vec2 radius=p-rotor.xz;
    float gust=sin(weather.x*3.3+dot(p,vec2(.94,.37)))+.52*sin(weather.x*6.+p.y);
    float wash=(1.-smoothstep(4.,16.,length(vec3(radius,y-rotor.y))))*(.78+.2*gust);
    vec2 lean=radius*.72*wash/max(1.,length(radius))+vec2(.82,-.46)*(.14+gust*(.09+.16*weather.z));
    vec3 transformed=vec3(p.x+side.x,y+dot(side,grade)-.044,p.y+side.y);
    transformed.y+=h*uv.y*(1.-.29*wash);
    transformed.xz+=lean*h*uv.y;
    vMapUv.x=(floor(rnd.y*4.)+uv.x)*.25;
    bladeTint=mix(vec3(.35,.42,.62),vec3(.96,.69,.93),rnd.z)*(.97-.53*way.b-.19*weather.z);
    `,
      )
    s.fragmentShader =
      'varying vec3 bladeTint;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb*bladeTint,vec3(.098,.102,.054),.18);',
      )
  }
  const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
  geo.instanceCount = 96 * 96 + 112 * 112
  const field = new T.Mesh(geo, mat)
  field.frustumCulled = false
  scene.add(field)
  return (f) => rotor.set(f.x, f.y, f.z)
}
