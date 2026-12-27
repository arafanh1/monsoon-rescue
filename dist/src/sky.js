import * as T from './three.module.min.js'

// A one-time cloud pass. Sample two strata on curved shells so detail
// compresses into the distance and stays continuous across the poles.
const clouds = `
  varying vec2 st;
  uniform sampler2D seed;
  uniform vec3 solar;

  float noise(vec2 p) {
    vec2 f=fract(p);
    return textureLod(seed,(floor(p)+f*f*(3.-2.*f)+.5)/256.,0.).r;
  }

  float vapor(vec2 p) {
    float n=0., w=.455;
    for(int i=0;i<7;i++){
      n+=w*noise(p);
      p=mat2(1.68,1.21,-1.21,1.68)*p+vec2(13.7,-8.3);
      w*=.558;
    }
    return n;
  }

  vec3 spherical(vec2 uv) {
    vec2 a=(uv-.5)*vec2(6.2831853,3.14159265);
    return vec3(cos(a.x)*cos(a.y),sin(a.y),sin(a.x)*cos(a.y));
  }
  void main(){
    vec3 d=spherical(st);
    float y=max(0.,d.y);
    float asky=clamp(dot(d,solar),0.,1.);
    float haze=exp(-3.9*y);
    vec3 air=mix(vec3(.051,.151,.302),vec3(.76,.84,.91),haze);
    air+=vec3(.36,.24,.11)*pow(asky,5.);
    vec2 p=2.3*d.xz/(y+sqrt(y*y+.066));
    vec2 cirrus=p*vec2(1.7,4.5)+vec2(13.71,-9.12);
    float streak=vapor(cirrus);
    air=mix(air,vec3(.71,.8,.92),smoothstep(.42,.73,streak)*.47);
    vec2 q=2.2*p+vec2(33.13,19.77);
    q+=.38*vec2(noise(q*.8),noise(q*.8+5.1));
    float n=vapor(q);
    float ridge=vapor(q+.114*solar.xz);
    float thickness=smoothstep(.362,.585,n);
    // Wider shadowing from the next sunward cloud bank, plus a fine
    // scattering fringe through the broken edges of the nearer cloud.
    float anvil=vapor(q+.43*solar.xz);
    float penetration=clamp(.52+3.08*(n-ridge)-1.83*(n-.45)+.83*(n-anvil),.0,1.);
    vec3 shade=mix(vec3(.073,.112,.183),vec3(.48,.59,.72),penetration);
    shade+=vec3(.58,.42,.265)*pow(penetration,3.)*(.15+.85*asky);
    float silver=thickness*(1.-thickness)*(1.-smoothstep(.39,.67,ridge));
    shade+=silver*vec3(1.38,1.27,1.05)*(.20+2.4*pow(asky,7.));
    shade+=.16*haze;
    gl_FragColor=vec4(mix(air,shade,thickness),1.-.88*thickness);
  }
`

// Draw this same projection into a floating point lat-long probe once,
// then directly behind the valley with live weather and a moving sun.
const radiance = `
  varying vec2 st;
  varying vec3 viewRay;
  uniform sampler2D bank;
  uniform sampler2D ridge;
  uniform vec3 solar, mist;
  uniform float rain, drift, flash, ready, altitude;
  const float pi=3.14159265359;
  vec3 sky(vec3 d){
    vec3 dir=normalize(d+drift*max(0.,d.y)*vec3(.9,0.,.42));
    vec2 uv=vec2(atan(dir.z,dir.x)*.5,asin(clamp(dir.y,-1.,1.)))/pi+.5;
    vec4 layer=texture2D(bank,uv);
    float y=d.y;
    float u=(atan(d.x,d.z)-.33)/pi;
    float v=.424+altitude*.65+.84*y/max(.002,length(d.xz));
    // Longitude jumps by two texture widths on the rear meridian.
    // Keep the derivative continuous instead of sampling the coarsest mip.
    vec2 stPeak=vec2(u,clamp(v,0.,1.));
    vec2 dx=dFdx(stPeak),dy=dFdy(stPeak);
    dx.x-=2.*round(.5*dx.x);
    dy.x-=2.*round(.5*dy.x);
    vec3 peaks=textureGrad(ridge,stPeak,dx,dy).rgb;
    float angle=max(0.,1.-dot(d,solar));
    float aureole=exp(-angle*10.);
    float above=smoothstep(.28,.581,v)*ready*(1.-.54*altitude)*smoothstep(-.15,.16,y);
    float top=smoothstep(.637,.934,v);
    float clear=1.-rain;
    vec3 air=mix(mist,layer.rgb,smoothstep(.03,.425,y));
    // Even the painted summit line sits behind the last veil of moist air.
    vec3 distant=mix(peaks,mist,.28*(1.-top)+rain*.27);
    vec3 sky=mix(air,distant*(1.+aureole*.31),above*(1.-top));
    float density=layer.a*.67+.33;
    float transmittance=mix(.48,density,top)*smoothstep(.633,.76,v);
    vec3 sunColor=mix(vec3(1.,.642,.339),vec3(1.,.858,.629),smoothstep(.38,.63,solar.y));
    float sunDisk=1.-smoothstep(.000014,.000055,angle);
    float halo=.32*aureole+.86*exp(-angle*110.)+2.4*exp(-angle*1060.);
    sky+=sunColor*transmittance*(halo+67.*sunDisk)*clear*clear;
    // Cold ambient scatter replaces direct light as the storm closes in.
    vec3 overcast=mix(mist,vec3(.043,.077,.125)+.21*layer.rgb,smoothstep(.18,.71,y));
    sky=mix(sky,overcast,.77*rain);
    sky+=flash*vec3(.5,.64,.88)*(.49+layer.a);
    #ifdef PROBE
    // A nearby treeline interrupts the horizon on curved glass and metal.
    // Bake once into the probe, before integration over roughness.
    float a=atan(d.z,d.x);
    float line=.075+.036*sin(a*8.)+.027*cos(a*21.)+.012*sin(a*212.);
    vec3 earth=mix(vec3(.035,.046,.038),vec3(.103,.108,.083),layer.a);
    vec3 canopy=vec3(.019,.041,.034)*(.55+.7*layer.a);
    earth=mix(earth,canopy,smoothstep(-.32,-.045,y));
    return mix(earth,sky,smoothstep(line-.012,line+.019,y));
    #else
    return sky;
    #endif
  }
  void main(){
  #ifdef PROBE
    vec2 a=(st-.5)*vec2(2.*pi,pi);
    vec3 d=vec3(cos(a.x)*cos(a.y),sin(a.y),sin(a.x)*cos(a.y));
  #else
    vec3 d=normalize(viewRay);
  #endif
    gl_FragColor=vec4(sky(d),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const vertexShader = `
  varying vec2 st;
  varying vec3 viewRay;
  void main(){
    st=uv;
    viewRay=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
    gl_Position=vec4(position.xy,1.,1.);
  }
`

function bake(renderer, width, fragmentShader, uniforms, floating) {
  const target = new T.WebGLRenderTarget(width, width / 2, {
    depthBuffer: false,
    wrapS: T.RepeatWrapping,
    type: floating ? T.HalfFloatType : T.UnsignedByteType,
  })
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      defines: { PROBE: 1 },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  quad.frustumCulled = false
  const old = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  renderer.render(quad, new T.OrthographicCamera())
  renderer.setRenderTarget(old)
  quad.material.dispose()
  quad.geometry.dispose()
  return target
}

export function createSky(scene, renderer, sun) {
  const floating =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  const solar = { value: new T.Vector3(525, 355, -290).normalize() }
  let state = 33071
  const data = Uint8Array.from(
    { length: 65536 },
    () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) >>> 24,
  )
  const seed = new T.DataTexture(data, 256, 256, T.RedFormat)
  seed.wrapS = seed.wrapT = T.RepeatWrapping
  seed.magFilter = seed.minFilter = T.LinearFilter
  seed.needsUpdate = true
  const cloudWidth =
    (navigator.hardwareConcurrency || 4) >= 6 && (navigator.deviceMemory || 8) >= 8 ? 2048 : 1536
  const bank = bake(renderer, cloudWidth, clouds, { seed: { value: seed }, solar }, floating)
  seed.dispose()

  const peaks = scene.userData.summits ??= new T.TextureLoader().load('assets/summits.webp')
  peaks.colorSpace = T.SRGBColorSpace
  peaks.wrapS = T.MirroredRepeatWrapping
  const uniforms = {
    solar,
    bank: { value: bank.texture },
    ridge: { value: peaks },
    rain: { value: 0 },
    flash: { value: 0 },
    drift: { value: 0 },
    mist: { value: scene.fog.color },
    ready: { value: 0 },
    altitude: { value: 0 },
  }
  const background = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader: radiance, depthWrite: false }),
  )
  background.name = 'Monsoon sky'
  background.frustumCulled = false
  background.renderOrder = 9000
  scene.add(background)
  return (f, camera) => {
    solar.value.subVectors(sun.position, sun.target.position).normalize()
    if (!uniforms.ready.value && peaks.image?.width) {
      uniforms.ready.value = 1
      if (floating) {
        const probe = bake(renderer, 1024, radiance, uniforms, true)
        probe.texture.mapping = T.EquirectangularReflectionMapping
        probe.texture.name = 'Himalayan daylight'
        scene.environment = probe.texture
      }
    }
    uniforms.altitude.value = T.MathUtils.clamp((camera.position.y - 55) * 0.00053, 0, 0.265)
    uniforms.rain.value = f.weather.rain
    uniforms.flash.value = +!!f.weather.flash
    uniforms.drift.value = Math.sin(f.clock * 0.006) * 0.37
    scene.environmentIntensity = 0.61 - 0.3 * f.weather.rain
  }
}
