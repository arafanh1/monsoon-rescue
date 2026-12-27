import * as T from './three.module.min.js'

// Static grain in image space avoids temporal sparkle along mountain ridges.
const vertexShader = `
varying vec2 st;
void main(){ st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.); }`
const common = `
varying vec2 st;
uniform sampler2D zbuffer;
uniform vec2 planes, pixel;
uniform mat4 inverseVP;
uniform vec3 origin;
uniform float rain;
uniform vec2 wind;
uniform vec3 lightDir;
// A moving opening in the same cloud layer lights terrain, trees and aircraft.
// Project parallel to the key light so the shafts meet the sunlit patches.
float opening(vec3 pos) {
  vec2 uv=pos.xz-pos.y*lightDir.xz/lightDir.y+wind;
  float cover=sin(dot(uv,vec2(.015,.021)))+.70*sin(dot(uv,vec2(-.012,.015)))+.32*cos(dot(uv,vec2(.034,.040)));
  return smoothstep(.12,1.26,-cover);
}
float distanceZ(vec2 p){
  float d=textureLod(zbuffer,p,0.).r;
  return planes.x*planes.y/(planes.y+(planes.x-planes.y)*d);
}
vec3 positionAt(vec2 p,float d){
  vec4 v=inverseVP*vec4(p*2.-1.,d*2.-1.,1.);
  return v.xyz/v.w;
}
float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
`
const lighting =
  common +
  `
#include <packing>
uniform mat4 shadowVP;
uniform sampler2D shadowAtlas, contactMap, imageFX;
uniform mat4 contactVP;
uniform float contactFade;
float closeShadow(vec3 pos,float hash){
  vec3 q=(contactVP*vec4(pos,1.)).xyz*.5+.5;
  float extent=max(abs(q.x-.5),abs(q.y-.5));
  if(extent>.5 || q.z<0. || q.z>=1.)return 0.;
  float hit=0.;
  vec2 offset=vec2(cos(hash*6.28),sin(hash*6.28));
  for(int i=0;i<9;i++){
    float r=.00086*sqrt(float(i))+.0003;
    float d=textureLod(contactMap,q.xy+offset*r,0.).x;
    hit+=smoothstep(.00058,.00186,q.z-d);
    offset=mat2(-.737,.676,-.676,-.737)*offset;
  }
  return hit*(1.-smoothstep(.42,.5,extent))*.064*contactFade;
}

uniform float shadowReady,detail;


// Pairs across each diameter cancel the slope of a continuous surface.
// Scale the sampling disc with perspective and reject separated surfaces.
float horizon(vec2 delta,float z,float radius){
  vec2 a=vec2(distanceZ(st+delta),distanceZ(st-delta));
  vec2 dz=(z-a)/max(.01,radius);
  if(abs(dz.x)>2.)dz.x=0.;
  if(abs(dz.y)>2.)dz.y=0.;
  return clamp((dz.x+dz.y-.07)*.86,0.,1.);
}
void main(){
  float z=distanceZ(st),r=grain(gl_FragCoord.xy);
  float ao=0.;
  if(z<440.){
    float disc=clamp(3.+95./max(1.,z),4.,20.);
    float a=r*3.141593;
    vec2 v=vec2(cos(a),sin(a));
    for(int i=0;i<6;i++){
      float h=(float(i)+1.35)/7.;
      float w=disc*h;
      ao+=horizon(pixel*v*w,z,z*w*pixel.y*1.18);
      v=mat2(.3624,.932,-.932,.3624)*v;
    }
    ao*=.097*(1.-smoothstep(100.,440.,z));
  }
  // March the view segment through the directional light's shadow volume.
  // Cloud cover is projected down the light path, independent of the camera.
  vec3 ray=positionAt(st,texture2D(zbuffer,st).r)-origin;
  if(contactFade>.001 && z<68.)ao=1.-(1.-ao)*(1.-closeShadow(origin+ray,r));
  float travel=min(790.,length(ray));
  vec3 dir=normalize(ray);
  vec3 s0=(shadowVP*vec4(origin,1.)).xyz;
  vec3 ds=(shadowVP*vec4(dir*travel,0.)).xyz;
  float light=0.;
  if(travel>12.){
    for(int i=0;i<10;i++){
      if(i>=6 && detail<.78)break;
      float u=(float(i)+r)/(detail<.78?6.:10.);
      vec3 s=s0+u*ds;
      vec3 pos=origin+dir*travel*u;
      float heightFog=1.-smoothstep(128.,455.,pos.y)*.9;
      float beam=.08+.92*opening(pos);
      float edge=max(abs(s.x-.5),abs(s.y-.5));
      float lit=step(s.z-.0004,unpackRGBAToDepth(textureLod(shadowAtlas,s.xy,0.)));
      float vis=mix(1.,lit,(1.-smoothstep(.40,.496,edge))*shadowReady);
      light+=vis*heightFog*beam*exp(-u*travel*.0017);
    }
    float mu=clamp(dot(dir,lightDir),0.,1.);
    float phase=.47+1.79*pow(mu,4.)+3.1*pow(mu,27.);
    light*=travel*.00048*phase/(detail<.78?6.:10.);
  }
  // One filtered HDR sample per 2x2 block. Store optical spill in the
  // unused alpha channel so it needs no additional render target.
  vec3 incident=texture2D(imageFX,st).rgb;
  float hot=max(0.,dot(incident,vec3(.26,.65,.09))-.68);
  gl_FragColor=vec4(ao,light,log2(1.+z)/12.,hot/(1.+hot));
}`
const finish =
  common +
  `
uniform sampler2D imageFX,lightFX;
uniform mat4 previousVP;
uniform float shutter,thermal,exposure,focus,curtain,sharpness;
uniform vec2 reduced;
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 photo(vec3 c){
  c=max(c,vec3(0.))*exposure;
  float l=lum(c);
  vec3 wash=mix(vec3(.903,.989,1.049),vec3(1.050,1.003,.949),smoothstep(.026,.47,l));
  c*=mix(wash,vec3(.945,1.,1.025),rain*.55);
  // Smooth toe keeps detail in faces, flight suits and dark vegetation.
  c=c*(.711+.43*smoothstep(.016,.34,l)+.24*exp(-l*59.))+.0007;
  c=mix(vec3(lum(c)),c,.985-rain*.044);
  // Start highlight roll-off early, with slope continuous at the knee.
  vec3 bright=max(c-.46,0.);
  return min(c,.46)+bright/(1.+bright*1.852);
}
void main(){
  float z=distanceZ(st);
  vec3 color=texture2D(imageFX,st).rgb;
  vec3 n=texture2D(imageFX,st+vec2(0.,pixel.y)).rgb;
  vec3 s=texture2D(imageFX,st-vec2(0.,pixel.y)).rgb;
  vec3 e=texture2D(imageFX,st+vec2(pixel.x,0.)).rgb;
  vec3 w=texture2D(imageFX,st-vec2(pixel.x,0.)).rgb;
  vec2 g=vec2(lum(n)-lum(s),lum(w)-lum(e));
  float edge=length(g);
  if(edge>.048+.12*lum(color)){
    vec2 axis=g/(edge+.0001)*pixel*.62;
    vec3 filtered=.5*(texture2D(imageFX,st-axis).rgb+texture2D(imageFX,st+axis).rgb);
    color=mix(color,filtered,.54-.22*sharpness);
  }
  // Local contrast bounded by the darkest and brightest adjacent pixels.
  // Taper on high contrast silhouettes to avoid halos and temporal crawl.
  vec3 lower=min(min(n,s),min(e,w)), upper=max(max(n,s),max(e,w));
  float amount=sharpness*.243/(1.+5.*max(0.,lum(upper-lower)));
  vec3 limit=.004+min(.042*vec3(1.),.25*max(color,vec3(0.)));
  color+=clamp((4.*color-n-s-e-w)*amount,-limit,limit);
  if(shutter>0. && z>20.){
    vec3 point=positionAt(st,texture2D(zbuffer,st).r);
    vec4 old=previousVP*vec4(point,1.);
    vec2 vel=(st-(old.xy/max(.01,old.w)*.5+.5))/pixel;
    float len=length(vel);
    vec2 stride=vel*pixel*(min(3.,len*shutter)/max(len,.01))*smoothstep(20.,44.,z);
    if(len*shutter>.85 && len<180.){
      float sum=1.;
      for(int i=0;i<4;i++){
        vec2 q=st+stride*(float(i)-1.5)*.3333;
        float k=step(.86*z,distanceZ(q));
        color+=k*textureLod(imageFX,q,0.).rgb;
        sum+=k;
      }
      color/=sum;
    }
  }
  // Far field of the lens during directed shots only. Reject foreground
  // taps so cable, crew and fuselage stay sharp against the mountains.
  float defocus=0.;
  if(focus>0. && z>focus*1.44){
    float coc=clamp((1./(focus*1.44)-1./z)*.012/pixel.y,0.,2.35);
    defocus=smoothstep(.4,1.3,coc);
    vec2 axis=vec2(.8,.6);
    float sum=1.;
    vec3 disk=color;
    for(int i=0;i<10;i++){
      vec2 q=st+axis*pixel*coc*sqrt((float(i)+.6)*.1);
      float k=smoothstep(focus*1.35,focus*2.,distanceZ(q));
      disk+=textureLod(imageFX,q,0.).rgb*k;
      sum+=k;
      axis=mat2(-.737,.676,-.676,-.737)*axis;
    }
    color=mix(color,disk/sum,defocus);
  }
  float encoded=log2(1.+z)/12.;
  vec2 fx=vec2(0.);
  float weight=0.,glow=0.;
  for(int i=0;i<4;i++){
    vec2 off=vec2(float(i%2)-.5,float(i/2)-.5)*reduced*.91;
    vec4 q=textureLod(lightFX,st+off,0.);
    glow+=q.a*.145;
    glow+=textureLod(lightFX,st+off*2.86,0.).a*.105;
    float k=1./(1.+abs(q.b-encoded)*235.);
    fx+=q.rg*k; weight+=k;
  }
  fx/=max(weight,.64);
  color*=1.-fx.r*vec3(.95,.89,.84)*(1.-defocus*.65);
  if(z<720. && thermal<.5){
    vec3 world=positionAt(st,texture2D(zbuffer,st).r);
    float shaft=opening(world);
    float clarity=(1.-smoothstep(140.,720.,z))*(1.-.74*rain);
    float visible=clamp(.27+1.82*lum(color),.3,1.);
    vec3 shade=vec3(.70,.772,.852);
    vec3 sunlight=vec3(2.04,1.80,1.44);
    color*=mix(vec3(1.),mix(shade,sunlight,shaft*visible),clarity);
    color+=vec3(.041,.031,.019)*shaft*clarity*smoothstep(38.,164.,z);
  }
  color+=glow*vec3(.113,.073,.053)*(1.-thermal);
  color+=fx.g*mix(vec3(1.,.81,.49),vec3(.32,.42,.48),rain)*(1.-.68*rain);
  vec2 v=st-.5;
  color*=1.-.55*dot(v,v);
  gl_FragColor=vec4(mix(photo(color),color,thermal),1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb=(gl_FragColor.rgb+(grain(gl_FragCoord.xy)-.5)/255.)*curtain;
}`

export function optics(renderer, scene, camera, sun, heli) {
  const floatOK = renderer.extensions.has('EXT_color_buffer_float')
  const main = new T.WebGLRenderTarget(1, 1, {
    type: floatOK ? T.HalfFloatType : T.UnsignedByteType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  const low = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const quad = new T.BufferGeometry()
  quad.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const m = () => new T.Matrix4(),
    vp = m(),
    previous = m()
  // A narrow second shadow frustum resolves the pilot, skids and fuselage.
  const nearLight = new T.OrthographicCamera(-13, 13, 13, -13, 0.12, 64)
  nearLight.layers.set(4)
  const contact = new T.WebGLRenderTarget(768, 768, {
    depthTexture: new T.DepthTexture(768, 768, T.UnsignedIntType),
  })
  const depthOnly = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })
  heli.root.traverse((o) => {
    if (o.isMesh && !o.material.transparent) o.layers.enable(4)
  })
  const u = {}
  for (const [name, value] of Object.entries({
    contactMap: contact.depthTexture,
    contactFade: 0,
    contactVP: m(),
    origin: camera.position,
    planes: new T.Vector2(),
    pixel: new T.Vector2(),
    inverseVP: m(),
    previousVP: previous,
    zbuffer: main.depthTexture,
    imageFX: main.texture,
    lightFX: low.texture,
    shadowVP: sun.shadow.matrix,
    shadowAtlas: null,
    lightDir: new T.Vector3(),
    shadowReady: 0,
    wind: new T.Vector2(),
    shutter: 0,
    thermal: 0,
    rain: 0,
    detail: 1,
    exposure: 1,
    reduced: new T.Vector2(),
    focus: 0, curtain:1, sharpness:.65,
  }))
    u[name] = { value }
  const pass = (fragmentShader) => {
    const mesh = new T.Mesh(
      quad,
      new T.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: u,
        depthTest: false,
        depthWrite: false,
      }),
    )
    mesh.frustumCulled = false
    return mesh
  }
  const light = pass(lighting),
    screen = pass(finish),
    ortho = new T.Camera(),
    size = new T.Vector2()
  let last = null,
    clock = 0
  return (f, q, motion, sharpness=65) => {
    u.curtain.value = camera.userData.curtain ?? 1
    u.sharpness.value = sharpness/100
    renderer.getDrawingBufferSize(size)
    const { x: w, y: h } = size
    // Sample geometry above native resolution on smaller screens. Keep the
    // full-screen colour pass and UI at display size.
    const ss=q===1?Math.min(1.32,Math.max(1,Math.sqrt(2180000/(w*h)))):1
    main.setSize(Math.round(w*ss), Math.round(h*ss))
    low.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    const nearFade = 1 - T.MathUtils.smoothstep(f.agl, 4, 14)
    u.contactFade.value = nearFade * (1 - f.weather.rain * 0.6)
    if (nearFade > 0) {
      nearLight.position
        .subVectors(sun.position, sun.target.position)
        .normalize()
        .multiplyScalar(29)
        .add(heli.root.position)
      nearLight.lookAt(heli.root.position)
      nearLight.updateMatrixWorld()
      u.contactVP.value.multiplyMatrices(nearLight.projectionMatrix, nearLight.matrixWorldInverse)
      const override = scene.overrideMaterial,
        auto = renderer.shadowMap.autoUpdate
      const dirty = renderer.shadowMap.needsUpdate
      scene.overrideMaterial = depthOnly
      renderer.shadowMap.needsUpdate = renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(contact)
      renderer.render(scene, nearLight)
      renderer.shadowMap.autoUpdate = auto
      renderer.shadowMap.needsUpdate = dirty
      scene.overrideMaterial = override
    }
    renderer.setRenderTarget(main)
    renderer.render(scene, camera)
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    u.inverseVP.value.copy(vp).invert()
    u.pixel.value.set(1 / w, 1 / h)
    u.reduced.value.set(1 / low.width, 1 / low.height)
    u.planes.value.set(camera.near, camera.far)
    u.rain.value = f.weather.rain
    u.detail.value = q
    u.lightDir.value.subVectors(sun.position, sun.target.position).normalize()
    u.shadowAtlas.value = sun.shadow.map?.texture || null
    u.shadowReady.value = u.shadowAtlas.value ? 1 : 0
    u.wind.value.set(f.clock * 0.94, -f.clock * 0.33)
    const delta = f.clock - clock
    u.shutter.value =
      motion && f === last && delta > 0 && delta < 0.09 && !f.landed && !f.cinematic && !f.thermal && !f.apron
        ? Math.min(1.85, 0.003 / delta)
        : 0
    u.thermal.value = +!!f.thermal
    u.focus.value = (f.cinematic || f.arrival || f.dispatch) && !f.thermal ? camera.userData.shotFocus || 0 : 0
    u.exposure.value = 1.02 + f.weather.rain * 0.065
    renderer.setRenderTarget(low)
    renderer.render(light, ortho)
    renderer.setRenderTarget(null)
    renderer.render(screen, ortho)
    previous.copy(vp)
    last = f
    clock = f.clock
  }
}
