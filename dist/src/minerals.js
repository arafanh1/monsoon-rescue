import * as T from './three.module.min.js'
import { home } from './flight.js'
import { padMirror } from './reflection.js'

// Pack a scalar stone scan once. The same four projections then supply colour,
// tangent slopes and cavity visibility without extra texture fetches per pixel.
export function mineralMap() {
  const map = new T.DataTexture(new Uint8Array([108, 128, 128, 255]), 1, 1)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  new T.ImageLoader().load('assets/rock.webp', (image) => {
    const w = image.width,
      h = image.height
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.translate(0, h)
    ctx.scale(1, -1)
    ctx.drawImage(image, 0, 0)
    const a = ctx.getImageData(0, 0, w, h).data
    for (let y = 0; y < h; y++) {
      const row = 4 * w * y
      const below = 4 * w * ((y + h - 1) % h),
        above = 4 * w * ((y + 1) % h)
      for (let x = 0; x < w; x++) {
        const i = row + x * 4,
          v = a[i]
        const l = a[row + ((x + w - 1) % w) * 4],
          r = a[row + ((x + 1) % w) * 4]
        const b = a[below + x * 4],
          t = a[above + x * 4]
        const span = a[row + ((x + 5) % w) * 4] + a[row + ((x + w - 5) % w) * 4]
        a[i + 1] = 127.5 + (l - r) * 1.26
        a[i + 2] = 127.5 + (b - t) * 1.26
        a[i + 3] = 255 - Math.max(0, (l + r + t + b + span - 6 * v) * 0.44)
      }
    }
    map.dispose()
    map.image = { width: w, height: h, data: new Uint8Array(a.buffer) }
    map.needsUpdate = true
  })
  return map
}

// A single batch retains the original collision plane, silhouette and paint.
// Project in metres to align wear across the separate ring / H faces.
export function finishPad(mesh, scene) {
  const { weather, stone, map } = scene.userData.minerals
  const mirror = padMirror(scene, mesh, home)
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: T.DoubleSide })
  mesh.material.dispose()
  mesh.material = mat
  mesh.receiveShadow = true
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      padCentre: { value: new T.Vector3(home.x, home.y, home.z) },
      monsoon: weather,
      grit: { value: stone },
      stains: { value: map },
      padImage: mirror.riverImage,
      padView: mirror.riverView,
      padStrength: mirror.riverStrength,
    })
    s.vertexShader =
      'varying vec3 padPos; varying vec4 reflectedPad; uniform vec3 padCentre; uniform mat4 padView;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\npadPos = position - padCentre; reflectedPad=padView*vec4(position,1.);',
      )
    s.fragmentShader =
      'varying vec3 padPos; varying vec4 reflectedPad; uniform sampler2D grit, stains, padImage; uniform float padStrength; uniform vec3 monsoon;\n' + s.fragmentShader
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 p = padPos.xz;
      float radius = length(p);
      float paint = step(.5,diffuseColor.r);
      float marker = step(19.1,radius)*paint;
      vec4 chips = texture2D(grit, p*.123);
      vec4 gravel = texture2D(grit, vec2(-p.y,p.x)*.038);
      vec3 grain = texture2D(stains, p*.27).rgb;
      float worn = texture2D(stains, p*.075).r;
      float basin = texture2D(stains, p*.022).r;
      float relief = .46*grain.r+.24*worn+.30*chips.r;
      // Tool-cut, sealed expansion joints with an antialiased bevel.
      vec2 tile = p / 5.4 + .5;
      vec2 distToJoint = (fract(tile)-.5)*5.4;
      vec2 width = max(fwidth(p),vec2(.003));
      vec2 jd = 2.7-abs(distToJoint)+.016*(.5-chips.r);
      vec2 score = 1.-smoothstep(vec2(.008)-width*.45,vec2(.022)+width*.55,jd);
      score *= min(vec2(1.),.046 / width);
      float seam = max(score.x,score.y)*(1.-marker);
      float rim = 1.-smoothstep(.0,.14,min(jd.x,jd.y));
      float slab = texture2D(stains, floor(tile)*.114).r;
      // Skid scuffs break into streaks along the two usual touchdown tracks.
      float rubber = texture2D(stains, p*vec2(.50,.06)).r;
      float dx = abs(abs(p.x+.05*p.y)-1.26);
      float scuff = (1.-smoothstep(.08,.45,dx))*(1.-smoothstep(1.5,4.6,abs(p.y)));
      scuff *= smoothstep(.20,.65,rubber);
      float stain = .36*basin + .46*worn + .18*grain.r;
      // Shallow depressions run diagonally across the cut slabs. Fine
      // aggregate interrupts the waterline while larger pores stay damp.
      vec2 runoff = mat2(.81,-.58,.58,.81)*p + vec2(7.34,-13.);
      float hollow = texture2D(stains, runoff*.131).r;
      float depthMM = .424+.103*monsoon.z-stain+.34*(.45-hollow)+.037*rim+.112*(.45-chips.r);
      float wet = smoothstep(-.087,.017,depthMM);
      float fringe = clamp(fwidth(depthMM)*.58,.017,.072);
      float puddle = smoothstep(-fringe,fringe,depthMM)*(1.-.52*paint);
      float wear = smoothstep(.59,.78,1.-relief+.08*(.5-worn)+.12*scuff);
      vec3 substrate = vec3(.063,.074,.076)*(.72+.56*slab);
      substrate *= .38 + .74*gravel.r + .76*grain.r;
      vec3 finish = mix(substrate,diffuseColor.rgb*(.78+.32*worn),paint*(1.-.70*wear));
      finish *= (.61+.90*chips.r)*(.74+.52*stain);
      finish *= (1.-seam*.78)*(1.-rim*.11)*(1.-.58*scuff)*(1.-.39*wet);
      finish *= mix(vec3(1.14,1.055,.99),vec3(1.),max(wet,paint));
      // A slotted drain runs around the edge of the raised landing apron.
      float aa = max(.008,fwidth(radius)*.58);
      float border = smoothstep(18.80-aa,18.80+aa,radius);
      float drain = 1.-smoothstep(.105-aa,.105+aa,abs(radius-18.74));
      float slot = .5+.5*cos(atan(p.y,p.x)*576.);
      slot = mix(slot,.5,smoothstep(.027,.13,max(width.x,width.y)));
      finish *= (1.-.24*border)*(1.-drain*(.51+.44*slot));
      finish += vec3(.012,.015,.018)*drain;
      diffuseColor.rgb = mix(finish,diffuseColor.rgb,marker*.91);
    `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
      float roughnessFactor = mix(.91-.13*paint+.25*(.5-relief),.49,wet);
      roughnessFactor = mix(roughnessFactor,.105,puddle)*(1.-marker)+marker*.44;
    `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
      vec2 micro = (chips.gb-.5)*.76 + (vec2(gravel.b,1.-gravel.g)-.5)*.52 - (grain.gb-.5)*.094;
      micro *= (1.25-.25*wet-.86*puddle)*(1.-.28*paint);
      micro += sign(distToJoint)*score*(1.-score)*.92;
      normal = normalize(normal + mat3(viewMatrix)*vec3(micro.x,0.,micro.y)*(1.-marker));
    `,
      )
      .replace(
        '#include <aomap_fragment>',
        `
      float visibility = (.36+.64*chips.a)*(.76+.24*gravel.a)*(1.-seam*.55);
      reflectedLight.indirectDiffuse *= visibility;
      reflectedLight.indirectSpecular *= visibility;
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      // Break up reflections with the aggregate at the margins and wind
      // ripples over deeper patches. Keep the pilot's reflection registered.
      vec2 projectedPad = .5+.5*reflectedPad.xy/max(.001,reflectedPad.w);
      vec2 margin = min(projectedPad,1.-projectedPad);
      float coverage = padStrength*smoothstep(.005,.042,min(margin.x,margin.y));
      if(coverage>0. && marker<.5 && wet>.0){
        vec2 wave = textureLod(stains,p*.085+monsoon.x*vec2(.058,.016),1.5).gb-.5;
        vec2 slope = (chips.gb-.5)*(.032-.023*puddle)+micro*.03+wave*(.0016+.005*monsoon.z);
        vec3 bend = mat3(viewMatrix)*vec3(slope.x,0.,slope.y);
        vec2 uvPad = projectedPad + vec2(-bend.x*.52,bend.y+bend.z);
        vec3 virtualSky = textureLod(padImage,uvPad,0.).rgb;
        float cosine = abs(dot(normalize(vViewPosition),normal));
        float skyLight = smoothstep(.15,.54,dot(virtualSky,vec3(.21,.72,.07)));
        float sheen = .079+.85*pow(1.-min(1.,cosine),4.);
        float reflectance = mix(.039*wet,min(.95,sheen*(1.+.39*skyLight)),puddle);
        reflectance *= coverage*(1.-.65*drain)*(1.-.55*seam);
        outgoingLight = mix(outgoingLight,virtualSky*vec3(.96,.98,1.),reflectance);
      }
      #include <opaque_fragment>
    `,
      )
  }
  return mesh
}
