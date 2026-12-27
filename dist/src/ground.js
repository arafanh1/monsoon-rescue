import { meadow } from './vegetation.js'
import { mineralMap } from './minerals.js'
import * as T from './three.module.min.js'
import { height, clamp, seraZ, seraHalf } from './flight.js'

// Seamless fractal albedo and normal detail, shared by rock, meadow and glacial water.
function relief(rand) {
  const n = 512,
    values = new Float32Array(n * n)
  for (let m = 4; m <= n; m *= 2) {
    let tile = Float32Array.from({ length: m * m }, rand)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = (i * m) / n,
          z = (j * m) / n,
          a = Math.floor(x),
          b = Math.floor(z),
          dx = x - a,
          dz = z - b
        const lerp = (y) => tile[a + y * m] * (1 - dx) + tile[((a + 1) % m) + y * m] * dx
        values[i + j * n] += (lerp(b) * (1 - dz) + lerp((b + 1) % m) * dz - 0.5) * Math.pow(4 / m, 0.24)
      }
  }
  // Tileable split planes. Bake the gaps between neighbouring mineral
  // grains into alpha so they share the normal map's mip chain.
  const pix = new Uint8Array(n * n * 4)
  let state = 50017
  const cell = Float32Array.from({length: 16*16*2}, () =>
    .08 + .84 * ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296))
  for (let i = 0; i < n * n; i++) {
    let v = clamp(0.5 + values[i] * 0.49) * 255
    // Store a second, smoother gradient for glacial ripples in the unused channels.
    const j = i & (n - 1),
      row = i - j
    const dx = values[row + ((j + 3) % n)] - values[row + ((j + n - 3) % n)]
    const dz = values[(i + n * 3) % (n * n)] - values[(i + n * n - n * 3) % (n * n)]
    pix[i * 4] = v
    pix[i * 4 + 1] = 255 * clamp(0.5 + dx * 0.99)
    pix[i * 4 + 2] = 255 * clamp(0.5 + dz * 0.99)
    const x = j/32, y = (i-j)/16384
    let a=8, b=8
    for(let v=Math.floor(y)-1;v<=Math.floor(y)+1;v++)
      for(let u=Math.floor(x)-1;u<=Math.floor(x)+1;u++){
        const k = 2 * ((u&15)+16*(v&15))
        const dx=u+cell[k]-x, dy=v+cell[k+1]-y
        const d=dx*dx+dy*dy
        b=Math.min(b,Math.max(a,d))
        a=Math.min(a,d)
      }
    pix[i * 4 + 3] = 255*clamp(1.1*(Math.sqrt(b)-Math.sqrt(a)))
  }
  const map = new T.DataTexture(pix, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipMapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
// Decode high-resolution detail away from animation and audio scheduling.
// Keep one luminance channel and transfer ownership without a second copy.
function decodeScan() {
  self.onmessage = async ({data:blob})=>{
    try {
      const img=await createImageBitmap(blob)
      const n=8192, rows=128
      if(img.width!==n || img.height!==n)throw Error('Unexpected scan size')
      const strip=new OffscreenCanvas(n,rows)
      const c=strip.getContext('2d',{willReadFrequently:true})
      const data=new Uint8Array(n*n)
      for(let y=0;y<n;y+=rows){
        c.drawImage(img,0,y,n,rows,0,0,n,rows)
        const row=c.getImageData(0,0,n,rows).data
        for(let j=0;j<rows;j++){
          const dest=n*(n-y-j-1),src=j*n*4
          for(let x=0;x<n;x++)data[dest+x]=row[src+x*4]
        }
      }
      img.close()
      self.postMessage(data,[data.buffer])
    }catch{ self.postMessage(null) }
  }
}
async function streamRelief(url,slot,renderer) {
  let worker, objectURL
  try {
    if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) return
    const response=await fetch(url,{priority:'low'})
    if(!response.ok)return
    const blob=await response.blob()
    objectURL=URL.createObjectURL(new Blob(['('+decodeScan.toString()+')()'],{type:'text/javascript'}))
    worker=new Worker(objectURL)
    const data=await new Promise(resolve=>{
      worker.onmessage=e=>resolve(e.data)
      worker.onerror=e=>{e.preventDefault();resolve(null)}
      worker.postMessage(blob)
    })
    const n=8192
    if(!data || data.length!==n*n || !renderer.domElement.isConnected || renderer.getContext().isContextLost())return
    await new Promise(resolve=>requestAnimationFrame(resolve))
    const map = new T.DataTexture(data, n, n, T.RedFormat)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.generateMipmaps = true
    map.magFilter = T.LinearFilter
    map.minFilter = T.LinearMipmapLinearFilter
    map.anisotropy = 4
    map.needsUpdate = true
    renderer.initTexture(map)
    slot.value = map
  } catch {
    // Decode failures keep the local 1K texture active.
  } finally {
    worker?.terminate()
    if(objectURL)URL.revokeObjectURL(objectURL)
  }
}

export function landscape(scene, rand) {
  const stone = mineralMap()
  const map = relief(rand),
    ground = new T.PlaneGeometry(2304, 2304, 330, 330)
  ground.rotateX(-Math.PI / 2)
  const p = ground.attributes.position
  const grades = new Float32Array(p.count * 4)
  const bed = new Uint8Array(p.count)
  const weather = { value: new T.Vector3() }
  scene.userData.minerals = { stone, map, weather }
  // Sample the real flight mesh once. The river uses the same grid to shade
  // shallows and trace the active shoreline as the monsoon moves up the banks.
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      h = height(x, z)
    p.setY(i, h)
    bed[i] = Math.round(255 * clamp((h + 4) / 20))
    grades[i * 4] = rand()
    grades[i * 4 + 3] = x < -240 || x > 60 ? 48 : Math.min(48, Math.abs(z - seraZ(x)) - seraHalf(x))
  }
  ground.computeVertexNormals()
  // Curvature at three scales distinguishes sheltered gullies from exposed
  // arêtes. Vertex baking avoids repeated height samples in the fragment pass.
  for (let j = 0; j <= 330; j++)
    for (let i = 0; i <= 330; i++) {
      const k = j * 331 + i
      const h = p.getY(k)
      const at = (x, z) => p.getY(clamp(j + z, 0, 330) * 331 + clamp(i + x, 0, 330))
      const pit = (n) => (at(n, 0) + at(-n, 0) + at(0, n) + at(0, -n) - 4 * h) / (28 * n)
      grades[k * 4 + 1] = clamp(0.5 + pit(1) * 0.84 + pit(3) * 0.62 + pit(7) * 0.46)
      grades[k * 4 + 2] = Math.max(
        (at(2, -1) - h) / 15.6,
        (at(5, -3) - h) / 40.7,
        (at(11, -6) - h) / 87.5,
        (at(22, -12) - h) / 175,
      )
    }
  ground.setAttribute('grade', new T.Float32BufferAttribute(grades, 4))
  const mat = new T.MeshStandardMaterial({ map, roughness: 0.86 })

  const surface = document.createElement('canvas')
  surface.width = surface.height = 2048
  const roads = (scene.userData.roads = new T.CanvasTexture(surface))
  roads.flipY = false
  roads.anisotropy = 4
  const updateMeadow = meadow(scene, p)
  // Poly Haven CC0 scans, bundled locally. Linear data is used for the
  // greyscale detail so it can also perturb the surface normals.
  const turf = new T.TextureLoader().load('assets/meadow.webp')
  const cliff = new T.TextureLoader().load('assets/escarpment.webp')
  for (const texture of [turf, cliff]) {
    texture.wrapS = texture.wrapT = T.RepeatWrapping
    texture.anisotropy = 4
  }
  const grassDetail = { value: turf },
    rockDetail = { value: cliff }
  mat.onBeforeRender = (renderer) => {
    mat.onBeforeRender = () => {}
    if (
      renderer.capabilities.maxTextureSize < 8192 ||
      (navigator.deviceMemory || 8) < 8 ||
      navigator.connection?.saveData ||
      (navigator.hardwareConcurrency || 4) < 6 ||
      matchMedia('(pointer: coarse)').matches
    )
      return
    setTimeout(async () => {
      await streamRelief('assets/cliff8k.webp', rockDetail, renderer)
      await streamRelief('assets/grass8k.webp', grassDetail, renderer)
    }, 1600)
  }
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { grassDetail, rockDetail })
    Object.assign(s.uniforms, { turf: { value: turf }, cliff: { value: cliff } })
    Object.assign(s.uniforms, { roadMask: { value: roads }, stone: { value: stone }, monsoon: weather })
    const shared = 'varying vec3 hill, incline; varying vec4 relief;\n'
    s.vertexShader =
      shared +
      'attribute vec4 grade;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n hill=position; incline=normal; relief=grade;',
      )
    s.fragmentShader =
      shared +
      'uniform sampler2D stone,roadMask,turf,cliff,grassDetail,rockDetail; uniform vec3 monsoon;\n' +
      s.fragmentShader
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
    vec3 up = normalize(incline);
    float h = hill.y;
    vec2 p = hill.xz;
    float macro = texture2D(map, p*.00271).r;
    float broad = texture2D(map, p*.0095+vec2(macro*.079,0.)).r;
    vec3 reliefMap = texture2D(map,p*.041).rgb;
    float detail=reliefMap.r;
    float grain = texture2D(map, p*.247).r;
    vec2 warp = vec2(broad,detail)-.5;
    vec3 weight = up*up; weight*=weight; weight/=dot(weight,vec3(1.));
    // Three rock projections keep broken ledges on both faces of the gorge.
    vec2 cut = vec2(h+.34*p.x-.18*p.y, h-.23*p.y+.11*p.x);
    vec2 az = vec2(p.y,cut.x)/59.+warp*.017;
    vec2 ax = vec2(p.x,cut.y)/59.+warp*.017;
    vec4 bankX = texture2D(stone, az);
    vec4 bankY = texture2D(stone, p/54.+warp*.012);
    vec4 bankZ = texture2D(stone, ax);
    vec4 strata = weight.x*bankX + weight.y*bankY + weight.z*bankZ;
    float crag = strata.r;
    vec4 rubble = texture2D(stone,p*.102+warp*.019);
    float scree = rubble.r;
    vec2 fold = vec2(p.y+p.x*.72,h+.22*p.x-.13*p.y)+vec2(1.8*detail,13.*macro+6.*broad);
    float vein = texture2D(stone,fold/vec2(128.,78.)).r;
    vec4 seams = texture2D(stone,fold/vec2(21.,16.));
    float face = seams.r;
    float slope = max(0.,1.-up.y);
    float cavity = relief.y-.5;
    float castShade = smoothstep(.46,.87,relief.z);
    float fleck = .62*(broad-.5)+.41*(detail-.5)+.25*(grain-.5);
    float rock = smoothstep(.01,.23,slope + (h-155.)*.0024 + fleck*.47 + (crag-.4)*.28);
    float boulder = smoothstep(.60,.76,.50*macro + .38*broad + .25*detail + .24*(scree-.36));
    rock=max(rock,.54*boulder*smoothstep(.005,.08,slope));
    float dry = smoothstep(.14,.92,.68*macro+.52*broad+.25*detail-.24+.26*up.x-.63*cavity);
    vec3 pasture = mix(vec3(.012,.041,.021),vec3(.121,.169,.053),dry);
    float mulch = smoothstep(.47,.67,dry*.14+detail*.20+grain*.36+scree*.39);
    pasture = mix(pasture,vec3(.216,.139,.055),mulch*.39);
    pasture *= (.49+.39*broad+.36*detail+.22*grain)*(.47+1.25*scree);
    // Blend rotated, incommensurate patch sizes so grass never forms a regular grid.
    mat2 skew=mat2(.82,-.572,.572,.82);
    float tufts=smoothstep(.32,.67,detail*.46+broad*.31+grain*.23);
    vec3 leaves=mix(texture2D(turf,p*.303+warp*.033).rgb,
      texture2D(turf,skew*p*.206+warp.yx*.05).rgb,tufts);
    float thatch=dot(leaves,vec3(.35,.52,.13));
    float closeGrass=texture2D(grassDetail,p*.064+warp*.007).r;
    float swath=mix(texture2D(turf,p*.032+warp*.063).g,texture2D(turf,skew*p*.043+warp*.06).g,.45);
    thatch+=.85*(closeGrass-.46);
    pasture*=clamp(1.+(closeGrass-.46)*1.72,.52,1.61);
    pasture*=clamp(vec3(.74,.76,.86)+(leaves-vec3(.49,.46,.33))*2.7+swath*.48,.24,2.1);
    pasture*=.24+1.48*swath;
    // Bands of saffron grasses and cooler moss grow at different aspects.
    // The same folds appear in the steep rock beneath the turf.
    float fern=smoothstep(.19,.79,.57*macro+.64*broad+.15*up.x-.17*cavity);
    pasture*=mix(vec3(.69,.96,1.16),vec3(1.13,1.07,.79),fern);
    float layers = smoothstep(.17,.6,vein);
    vec3 slate = mix(vec3(.038,.049,.058),vec3(.143,.148,.136),layers);
    slate *= .12+crag*crag*3.2+face*.56;
    slate *= .78+fleck*.57+.53*vein;
    // Persistent subvertical cleavage cut by a second, steeper system.
    // Project each wall separately to keep the gullies aligned with gravity.
    vec2 q=vec2(6.7*macro+2.35*broad+.69*detail,8.*broad+detail);
    vec2 jointX=vec2(p.y+.26*h,h-.18*p.y)+q;
    vec2 jointZ=vec2(p.x-.28*h,h+.12*p.x)+q;
    float blocks = mix(texture2D(map,jointX/vec2(165.,441.)).a,
                       texture2D(map,jointZ/vec2(164.,495.)).a,
                       (weight.z+.5*weight.y));
    vec2 joint=vec2(p.x*.91+p.y-.39*h,h+.22*p.x-.15*p.y)+q;
    float spall=texture2D(map,joint/vec2(56.,112.)).a;
    float plates=smoothstep(.012,.116,blocks);
    float cuts=smoothstep(.014,.109,spall);
    float ledge=texture2D(rockDetail,joint/vec2(137.,81.)).r;
    float fracture=texture2D(rockDetail,joint*vec2(-.038,.054)+.31).r;
    float schist=clamp((ledge-.42)*2.9+(fracture-.42)*1.27,-.76,.83);
    slate=mix(slate,vec3(.071,.079,.086)*(.49+.96*macro),.44);
    slate*=vec3(.97,1.,1.035)*(1.+schist*.91);
    slate*=(.68+.32*plates)*(.72+.28*cuts)*(.68+.68*blocks+.54*spall);
    float fluting=smoothstep(.12,.86,vein*.49+macro*.76+.23*schist-.09*up.z);
    slate*=mix(vec3(.65,.76,.93),vec3(1.24,1.16,1.04),fluting);
    slate+=vec3(.042,.027,.012)*smoothstep(.32,.75,schist);
    // Snow fills bowls and shaded cracks. Sunlit ribs and steep buttresses
    // remain exposed to break the snow line all the way to the summit.
    float shelter = up.y+.07*up.z-.14*up.x+.23*cavity;
    float frost = min(.47,(h-227.)*.0051) + shelter-.73 + .62*fleck+.36*(vein-.42)+.42*(crag-.4);
    frost+=.55*(.30-blocks)+.16*(.25-spall)+.15*(1.-plates)+.24*cavity;
    float cap = smoothstep(-.089,.084,frost-.20*schist+.14*(fluting-.5))*smoothstep(146.,228.,h+macro*37.);
    vec3 powder = vec3(.59,.72,.86)*(.51+.38*detail+.17*grain+.43*crag);
    powder*=mix(vec3(.66,.81,.99),vec3(1.05,1.04,1.),smoothstep(.15,.81,.58+.5*up.x-.5*cavity+.21*schist));
    vec3 earth = mix(mix(pasture,slate,rock),powder,cap);
    float bank = h-monsoon.y;
    float gravel = 1.-smoothstep(2.,10.,bank+fleck*12.);
    float creek = 1.-smoothstep(-1.,8.,relief.w+fleck*6.);
    float pool = 1.-smoothstep(.87,1.4,length((p-vec2(-243.,100.))/vec2(11.,38.))+.12*fleck);
    float beach = max(gravel,max(creek,pool));
    vec2 baseEdge = abs(p-vec2(-168.,545.))-vec2(56.,30.);
    float ramp = 1.-smoothstep(.65,5.4,length(max(vec2(0.),baseEdge))+fleck*7.);
    vec3 gravelBed = mix(vec3(.049,.05,.039),vec3(.285,.226,.139),smoothstep(.27,.64,detail+.72*(scree-.42)));
    gravelBed *= .28+.51*grain+1.32*scree;
    earth = mix(earth,gravelBed,max(beach,ramp));
    float soaked = max(1.-smoothstep(.27,2.8,bank+fleck*3.),max(creek,pool)*.77);
    vec3 road = texture2D(roadMask,p/2048.+.5).rgb;
    float tar = smoothstep(.62,.95,road.r);
    vec3 paving = mix(gravelBed,vec3(.08,.083,.078),tar);
    paving += road.g*vec3(.65,.56,.37);
    earth = mix(earth,paving*(.53+.77*grain+.24*detail),smoothstep(.02,.62,road.r+fleck*.22));
    float rain = monsoon.z;
    // Rain collects in worn troughs and on level asphalt. Shelves on
    // steep grades drain first. Grain breaks up the edges of each pool.
    float pools = tar * smoothstep(.935,.995,up.y) *
      smoothstep(.52,.69, detail*.62 + grain*.26 + broad*.12 + rain*.28);
    float damp = max(pools,max(soaked,rain*(1.-cap)*(.38+.62*smoothstep(.26,.71,detail+.38*(grain-.5)))));
    earth *= 1.-damp*.39;
    earth *= 1.-.28*pools;
    earth *= clamp(.99-.91*cavity,.39,1.26)*(.92+.12*relief.x);
    earth *= mix(vec3(1.),vec3(.43,.56,.68),castShade*(1.-rain*.7));
    earth*=mix(vec3(1.),vec3(.22,.26,.28),road.b*(1.-tar));
    diffuseColor.rgb *= earth;
    `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
      float exposed = rock*(1.-cap);
      float channel = max(soaked,max(beach,tar));
      float polish = clamp(tar*.4+channel*.33+exposed*.38,0.,1.);
      float roughnessFactor = mix(.91-.16*polish-.12*cap, .54-.35*polish,damp);
      roughnessFactor = clamp(roughnessFactor+.24*(.5-detail)+.17*(.44-scree),.16,.99);
      roughnessFactor=mix(roughnessFactor,.095,pools);
    `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      // Transform each slope into world space before blending; project the
      // result back onto the geometric tangent plane at steep transitions.
      vec2 sx = bankX.gb-.5, sy = bankY.gb-.5, sz = bankZ.gb-.5;
      vec3 grainN = weight.x*vec3(.34*sx.y,sx.y,sx.x-.18*sx.y)
                   +weight.y*vec3(sy.x,0.,sy.y)
                   +weight.z*vec3(sz.x+.11*sz.y,sz.y,-.23*sz.y);
      vec2 fissure = seams.gb-.5;
      grainN += .52*vec3(.72*fissure.x+.22*fissure.y,fissure.y,fissure.x-.13*fissure.y);
      vec2 loam = (rubble.gb-.5)*.74-(reliefMap.gb-.5)*.28;
      vec3 slopeN = mix(vec3(loam.x,0.,loam.y),grainN*1.26,exposed);
      slopeN *= (1.-.58*cap)*(1.-.60*tar)*(1.-.35*damp)*(1.-.93*pools);
      slopeN -= up*dot(up,slopeN);
      float chip=mix(thatch*.013,schist*.34+1.9*blocks+.24*plates+.52*spall,rock)*(1.-max(.88*cap,max(tar,ramp)));
      vec3 px=dFdx(hill), pz=dFdy(hill);
      vec3 tx=cross(pz,up), tz=cross(up,px);
      float jac=dot(px,tx);
      vec3 groove=(tx*dFdx(chip)+tz*dFdy(chip))*sign(jac)/max(.000001,abs(jac));
      slopeN-=groove/(1.+(2.1-1.11*exposed)*length(groove));
      normal = normalize(normal + mat3(viewMatrix)*slopeN);
    `,
      )
      .replace(
        '#include <aomap_fragment>',
        `
      float pore = mix(rubble.a, strata.a*(.5+.5*seams.a),exposed);
      float occlusion = mix(.42+.58*pore,1.,max(cap,tar));
      occlusion *= 1.-.29*max(0.,cavity);
      reflectedLight.indirectDiffuse *= occlusion;
      reflectedLight.indirectSpecular *= occlusion * (1.+1.85*pools);
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        // Wind pushes ribbons of inversion mist across the middle slopes.
        vec2 stream = vec2(p.x+.65*p.y, h*3.)*.003 + vec2(-.0027,.0002)*monsoon.x;
        float bankMist = texture2D(map,stream,1.5).r;
        float belt = abs(h-105.-27.*(macro-.5)-12.*(bankMist-.5));
        float veilMask=(1.-smoothstep(2.,56.,belt))*smoothstep(170.,665.,length(vViewPosition));
        veilMask*=smoothstep(.21,.76,bankMist)*(.25+.24*monsoon.z);
        outgoingLight=mix(outgoingLight,vec3(.47,.56,.61)*(1.-.63*monsoon.z),veilMask);
        #include <opaque_fragment>
        `,
      )
  }

  // Shared attributes retain identical normals at patch edges. Each tile has
  // its own index buffer and culling bounds, so offscreen ridges cost no vertices.
  const tile = 66,
    grid = 330,
    stride = grid + 1
  for (let j = 0; j < grid; j += tile)
    for (let i = 0; i < grid; i += tile) {
      const patch = new T.BufferGeometry(),
        indices = []
      for (const [name, attr] of Object.entries(ground.attributes)) patch.setAttribute(name, attr)
      const box = new T.Box3(),
        q = new T.Vector3()
      for (let z = j; z <= j + tile; z++)
        for (let x = i; x <= i + tile; x++) {
          const a = z * stride + x
          box.expandByPoint(q.fromBufferAttribute(p, a))
          if (x < i + tile && z < j + tile)
            indices.push(a, a + stride, a + 1, a + stride, a + stride + 1, a + 1)
        }
      patch.setIndex(indices)
      patch.boundingSphere = box.getBoundingSphere(new T.Sphere())
      const hillside = new T.Mesh(patch, mat)
      hillside.receiveShadow = true
      scene.add(hillside)
    }
  const depth = new T.DataTexture(bed, 331, 331, T.RedFormat)
  depth.magFilter = depth.minFilter = T.LinearFilter
  depth.needsUpdate = true
  const water = new T.Mesh(
    new T.PlaneGeometry(2400, 2400),
    new T.MeshPhongMaterial({ map, specular: 0x777e7e, shininess: 126 }),
  )
  const mirror = riverMirror(scene, water, bed)
  water.material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      ...mirror,
      monsoon: weather,
      bedLevel: { value: depth },
      horizonMap: { value: scene.userData.summits || map },
    })
    s.vertexShader =
      'varying vec2 riverXY; varying vec4 mirrorPosition; uniform mat4 riverView;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n riverXY=vec2(position.x,-position.y); mirrorPosition=riverView*modelMatrix*vec4(position,1.);',
      )
    s.fragmentShader =
      'varying vec2 riverXY; uniform vec3 monsoon; uniform sampler2D bedLevel,horizonMap,riverImage; uniform float riverStrength; varying vec4 mirrorPosition;\n' +
      s.fragmentShader
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      // The current follows the same bends as the flight model. Ripples
      // ride on slower eddies and a separate pattern of short wind waves.
      vec2 q=riverXY;
      float t = monsoon.x;
      float side = q.x-33.-76.*sin(q.y*.0054)-31.*cos(q.y*.012);
      float column = monsoon.y+4.-texture2D(bedLevel,(q*(330./2304.)+165.5)/331.).r*20.;
      vec2 flow = vec2(side,q.y-t*6.8);
      float swirl = texture2D(map,flow*vec2(.014,.008)).r;
      vec3 rapids = texture2D(map,flow*vec2(.041,.020)+swirl*vec2(.094,.25)).rgb;
      vec3 waves = texture2D(map,(q-t*vec2(-.35,3.6))*vec2(.046,.068)).rgb;
      vec3 chop = texture2D(map,(q-t*vec2(.72,1.32))*.19).rgb;
      vec2 ripple = (rapids.gb-.5)*.28+(waves.gb-.5)*.31+(chop.gb-.5)*(.15+.17*monsoon.z);
      float froth = rapids.r*.64+waves.r*.31+chop.r*.29+.38*swirl;
      float bank = 1.-smoothstep(-.1,2.1,column+waves.r*.8-.4);
      float mouth = 1.-smoothstep(8.,28.,length((q-vec2(39.,-4.))*vec2(.65,1.2)));
      float deep = smoothstep(.18,5.9,column+swirl*1.7);
      // Concentrate breaking water over the shelf. Fine wind streaks
      // disrupt long patches of whitewater through the deeper channel.
      float streamers=texture2D(map,flow*vec2(.176,.035)+waves.r*.024).r;
      float crest = smoothstep(.944,1.183,froth+.28*bank+.13*mouth+.065*monsoon.z+.41*(streamers-.5));
      vec3 bottom = mix(vec3(.103,.134,.099),vec3(.014,.183,.160),deep);
      vec3 glacial = mix(bottom,vec3(.004,.063,.083),smoothstep(2.,9.,column+swirl*4.-1.9));
      glacial *= .29+.52*rapids.r+.55*swirl+.39*streamers;
      glacial = mix(glacial,vec3(.078,.266,.253),(.28+mouth*.51)*smoothstep(.35,.83,swirl));
      diffuseColor.rgb = mix(glacial,vec3(.77,.944,.943),.77*crest);
    `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      vec3 wn = normalize(vec3(ripple.x,1.,ripple.y));
      normal = mat3(viewMatrix)*wn;
    `,
      )
      .replace(
        '#include <envmap_fragment>',
        `
      vec3 eye = normalize(vViewPosition);
      vec3 ray = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      float grazing = 1.-clamp(dot(eye,normal),0.,1.);
      vec2 skyUV = vec2(atan(ray.x,ray.z)*.31831+.895,clamp(.454+ray.y*.70,.05,.96));
      vec3 sky = texture2D(horizonMap,skyUV,1.).rgb;
      sky *= smoothstep(.08,.41,ray.y)+.08;
      sky = mix(vec3(.024,.055,.044),sky,smoothstep(.015,.3,ray.y));
      float shine = .074+.67*grazing*grazing*grazing;
      vec2 uv = mirrorPosition.xy / max(.01,mirrorPosition.w) * .5 + .5;
      vec2 edge = min(uv,1.-uv);
      float strength = riverStrength*smoothstep(.002,.047,min(edge.x,edge.y))*step(.01,mirrorPosition.w);
      vec3 slope = mat3(viewMatrix)*vec3(ripple.x,0.,ripple.y);
      vec2 waveOffset = vec2(-slope.x,slope.y+.82*slope.z);
      vec3 banks = texture2D(riverImage,clamp(uv + waveOffset*vec2(.048,.125),.001,.999)).rgb;
      float glaze = (.153+.72*grazing*grazing)*(1.-.82*crest)*(1.-.25*monsoon.z);
      outgoingLight += sky*shine*(1.-.78*crest)*(1.-.63*monsoon.z)*(1.-strength);
      outgoingLight = mix(outgoingLight,banks*vec3(.79,.97,.93),glaze*strength);
    `,
      )
  }
  water.rotation.x = -Math.PI / 2
  water.receiveShadow = true
  scene.add(water)
  return (f) => {
    updateMeadow(f)
    scene.userData.spruceDetail?.(f)
    weather.value.set(f.clock, f.weather.flood, f.weather.rain)
    water.position.y = f.weather.flood
  }
}

import { riverMirror } from './reflection.js'
