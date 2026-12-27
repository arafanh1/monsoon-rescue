import * as T from './three.module.min.js'
import { bindCharacter } from './pilot.js'
import { smooth } from './flight.js'

// Mira was modelled in a relaxed A pose. Measure the joints in her
// own local frame, with +Z toward the river and +Y up.
const rest = [
  [0,.883,-.009], [0,1.002,-.008], [0,1.516,.017],
  ...[-1,1].flatMap(sign=>[
    [sign*.10,.883,-.009], [sign*.126,.476,-.013], [sign*.142,.113,-.025],
    [sign*.171,1.418,-.015], [sign*.243,1.106,.006]
  ])
]
// The inner sleeves nearly touch the jacket. Work along connected
// triangles below the armpits so a raised elbow never pulls up the waist.
function sleeveMask(p,index) {
  const labels=new Int32Array(p.count), representatives=new Map()
  const root=i=>{
    while(labels[i]!==i){labels[i]=labels[labels[i]];i=labels[i]}
    return i
  }
  for(let i=0;i<p.count;i++){
    const x=Math.round(p.getX(i)*10000),y=Math.round(p.getY(i)*10000),z=Math.round(p.getZ(i)*10000)
    const key=(y*10000+x)*10000+z
    labels[i]=representatives.get(key)??i
    representatives.set(key,labels[i])
  }
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2]
    if(Math.max(p.getY(a),p.getY(b),p.getY(c))>=1.23)continue
    labels[root(a)]=root(b)
    labels[root(c)]=root(b)
  }
  const arms=new Set()
  for(let i=0;i<p.count;i++)if(p.getY(i)<1.13&&Math.abs(p.getX(i))>.263)arms.add(root(i))
  return i=>arms.has(root(i))
}
export function rigMira(model) {
  // Preserve the uploaded texture atlas and its tangent space. The clone
  // lets repeated viewings share the unmodified model.
  const geo=model.geometry.clone()
  geo.rotateY(-Math.PI/2)
  geo.scale(1.80,1.80,1.80)
  const p=geo.attributes.position
  const onSleeve=sleeveMask(p,geo.index.array)
  const ids=new Uint16Array(4*p.count),weights=new Float32Array(4*p.count)
  for(let i=0; i<p.count; i++) {
    const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i)
    const leg=p.getX(i)<0?3:8
    const limb=leg+3
    const mix=(a,b,t,c=0,w=0)=>{
      const k=4*i
      ids[k]=a; ids[k+1]=b; ids[k+2]=c
      weights[k]=(1-w)*(1-t); weights[k+1]=(1-w)*t; weights[k+2]=w
    }
    // Fold the trousers at the knees, keeping feet rigid inside the boots.
    if(y<.69) {
      if(y<.28)mix(leg+2,leg+1,smooth((y-.096)/.102))
      else mix(leg+1,leg,smooth((y-.405)/.157))
    } else if(y>1.48) {
      // Hold the bulky scarf at the collar while the jaw and bun turn.
      const hair=smooth((-z-.061)/.055)*smooth((y-1.487)/.05)
      mix(1,2,Math.max(hair,smooth((y-1.49)/.068)))
    } else {
      const seam=(p.getX(i)<0?.137:.154)-.11*(y-1.23)
      const sleeve=y<1.226 ? +(onSleeve(i)||x>.245) : smooth((x-seam)/(.017+.062*smooth((y-1.23)/.15))+.5)
      const arm=sleeve*(1-smooth((y-1.396)/.081))
      if(arm>0)mix(limb+1,limb,smooth((y-1.03)/.145),1,1-arm)
      else if(y<.89)mix(leg,0,smooth((y-.755)/.13))
      else mix(0,1,smooth((y-.9)/.17))
    }
  }
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4))
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  const mat=model.material.clone()
  mat.roughness=.91
  mat.normalScale.set(.34,.34)
  mat.map.anisotropy=8
  // The mouth seam on Mira's own atlas is 1.599 m above her boots.
  // Rotate the chin down on voiced syllables. The upper lip stays anchored.
  const jaw={value:0},smile={value:0}
  mat.onBeforeCompile=shader=>{
    shader.uniforms.jaw=jaw
    shader.uniforms.smile=smile
    shader.vertexShader='uniform float jaw,smile;varying vec3 face;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      face=position;
      float cheek=1.-smoothstep(.012,.065,abs(position.x));
      float local=smoothstep(.068,.126,position.z)*smoothstep(1.532,1.565,position.y);
      float lower=1.-smoothstep(1.593,1.604,position.y);
      transformed.yz-=vec2(.0036,.0014)*cheek*local*lower*jaw;
      float corner=length((abs(position.xy)-vec2(.022,1.599))*vec2(1.,.92));
      transformed.y+=local*smile*.00138*(1.-smoothstep(.006,.037,corner));
      float brow=length((abs(position.xy)-vec2(.032,1.682))*vec2(.65,1.));
      transformed.y+=local*smile*.00185*(1.-smoothstep(.003,.023,brow));`)
    shader.fragmentShader='uniform float jaw;varying vec3 face;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float crease=abs(face.y-1.5988-face.x*face.x*2.);
      float lips=(1.-smoothstep(.009,.025,abs(face.x)))*smoothstep(.11,.132,face.z);
      diffuseColor.rgb*=1.-.91*lips*jaw*(1.-smoothstep(.0008,.003,crease));`)
  }
  const actor=bindCharacter(geo,mat,rest)
  actor.jaw=jaw
  actor.smile=smile
  actor.mesh.name='Mira'
  actor.mesh.scale.setScalar(.926)
  return actor
}
