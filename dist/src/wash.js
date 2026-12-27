import * as T from './three.module.min.js'
import { height, seraWater, clamp } from './flight.js'

// Two populations share a single draw. Fine drops rise in the annulus
// under the blade tips while the heavier grit follows a low ballistic arc.
export function rotorWash(scene) {
  const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
  geo.instanceCount = 384
  const center = new T.Vector3(),
    gust = new T.Vector2(),
    state = new T.Vector4()
  const material = new T.ShaderMaterial({
    uniforms: {
      center: { value: center },
      state: { value: state },
      gust: { value: gust },
      noiseField: { value: scene.userData.minerals.map },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
    uniform vec3 center;
    uniform vec2 gust;
    uniform vec4 state;
    varying vec2 st,grain;
    varying vec4 tint;
    float hash(float n){return fract(sin(n*26.71)*7851.135);}
    void main(){
      float id=float(gl_InstanceID)+1.;
      float seed=hash(id);
      float u=fract(seed+state.x*(.49+.42*hash(id+231.)));
      float dust=step(70.,id);
      float theta=6.283185*hash(id+84.)+u*(.68+seed*.45);
      vec2 axis=vec2(sin(theta),cos(theta));
      float r=3.3+2.5*seed+(12.+5.*seed)*u*(1.47-u*.58);
      vec2 b=axis*r+gust*u*u*.61;
      float height=.51+u*(1.-u)*(3.+6.*hash(id+71.))*(1.+.43*state.z);
      vec3 pos=center+vec3(b.x,height,b.y);
      vec4 mv=viewMatrix*vec4(pos,1.);
      vec2 dims=mix(vec2(2.9+3.8*u,1.22+2.5*u),vec2(.028+.045*seed,.012+.02*seed),dust);
      float a=theta+u*5.;
      mv.xy+=mat2(cos(a),-sin(a),sin(a),cos(a))*(position.xy*dims);
      gl_Position=projectionMatrix*mv;
      st=uv;
      grain=vec2(u*.065+seed*2.,hash(id+65.));
      float strength=smoothstep(.0,.19,u)*(1.-smoothstep(.34,1.,u))*state.y;
      vec3 c=mix(vec3(.54,.414,.26),vec3(.74,.86,1.),state.z);
      tint=vec4(c,mix(.157,.72,dust)*strength*smoothstep(.5,2.,-mv.z)*state.w);
    }`,
    fragmentShader: `
    uniform sampler2D noiseField;
    varying vec2 st,grain;
    varying vec4 tint;
    void main(){
      vec2 q=(st-.5)*2.;
      float falloff=max(0.,1.-dot(q,q));
      float n=texture2D(noiseField,st*.42+grain).r;
      gl_FragColor=vec4(tint.rgb,tint.a*falloff*falloff*smoothstep(.07,.68,n));
    }`,
  })
  const cloud = new T.Mesh(geo, material)
  cloud.frustumCulled = false
  cloud.renderOrder = -1
  scene.add(cloud)
  return (f) => {
    const lift = f.apron ? 0.32 + 0.68 * clamp((f.apron.enter - 2.6) / 1.15) : 1
    const amount = lift * (1 - clamp((f.agl - 4) / 31)) * (1 - clamp((f.speed - 1) / 24))
    cloud.visible = amount > 0.04 && !f.thermal
    if (!cloud.visible) return
    const w = f.weather
    const wet = height(f.x, f.z) < Math.max(w.flood, seraWater(f.x, f.z)) ? 1 : w.rain
    center.set(f.x, f.y - f.agl, f.z)
    gust.set(Math.cos(w.dir) * w.wind, Math.sin(w.dir) * w.wind)
    state.set(f.clock, amount, wet, 0.59 + wet * 0.78)
  }
}
