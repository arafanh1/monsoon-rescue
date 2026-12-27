import * as T from './three.module.min.js'
import { readBytes } from './resources.js'

// One indexed surface with the complete UV atlas. Tangents include handedness,
// which is essential for the mirrored normal map on the far side of the cabin.
export function unpack(buffer, units = 3600) {
  const [nv,ni] = new Uint32Array(buffer,0,2)
  let at=8
  function take(type, count) {
    const n=type.BYTES_PER_ELEMENT
    at=Math.ceil(at/n)*n
    const data = new type(buffer,at,count)
    at+=n*count
    return data
  }
  const g = new T.BufferGeometry()
  const attr=(key,array,dim,norm=true)=>g.setAttribute(key,new T.BufferAttribute(array,dim,norm))
  const pos=Float32Array.from(take(Int16Array,nv*3),x=>x/units)
  attr('position',pos,3,false)
  attr('normal',take(Int8Array,nv*3),3)
  attr('tangent',take(Int8Array,nv*4),4)
  attr('uv',take(Uint16Array,nv*2),2)
  at=(at+3)&~3
  g.setIndex(new T.BufferAttribute(take(nv<=65535?Uint16Array:Uint32Array,ni),1))
  return g
}
export async function loadAirframe() {
  async function texture(file) {
    const tex=await new T.TextureLoader().loadAsync(file)
    tex.flipY=false
    tex.anisotropy=8
    return tex
  }
  const [hull,map,orm,normalMap]=await Promise.all([
    readBytes('assets/airframe.bin'),texture('assets/enamel.webp'),texture('assets/finish.webp'),texture('assets/panels.webp')
  ])
  map.colorSpace=T.SRGBColorSpace
  return {geometry:unpack(hull), map,orm,normalMap}
}

export function fitAirframe(scene,body,door,opened,data) {
  const {geometry,map,orm,normalMap}=data
  const probe=scene.userData.glazing
  function material(panel) {
    const mat=new T.MeshPhysicalMaterial({
      map,roughnessMap:orm,metalnessMap:orm,normalMap,normalScale:new T.Vector2(.84,.84),
      roughness:.8,metalness:.66,clearcoat:.38,clearcoatRoughness:.164,
      side:panel?T.DoubleSide:T.FrontSide
    })
    mat.customProgramCacheKey=()=>panel?'rescuePanel':'rescueSkin'
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{opened,localReflection:probe.map,live:probe.weight,monsoon:scene.userData.minerals.weather})
      shader.vertexShader='varying vec3 hull;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nhull=position;')
      shader.fragmentShader=`
        varying vec3 hull;
        uniform float opened,live;
        uniform vec3 monsoon;
        uniform samplerCube localReflection;
      `+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        vec2 aperture=abs(hull.zy-vec2(-1.23,.075))-vec2(.581,.86);
        float jamb=length(max(aperture+.10,0.))-.10;
        jamb=max(jamb,min(hull.z+.995,-hull.y-.225));
        bool hatch=hull.x>.52&&jamb<0.;
        if(${panel?'!hatch':'opened>.001&&hatch'})discard;
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float paint=smoothstep(.013,.19,diffuseColor.r-diffuseColor.b);
        float visor=(1.-paint)*(1.-smoothstep(.09,.28,diffuseColor.r))*
          (1.-smoothstep(-.52,-.4,hull.z))*smoothstep(-.44,-.1,hull.y)*(1.-smoothstep(.99,1.09,hull.y));
        // A crisp paint stencil on the rear rescue hatch. The fuselage
        // curvature and original normal map still define light on the badge.
        vec2 d=abs(hull.zy-vec2(.65,.136));
        float badge=max(max(d.x,d.y)-.344,min(d.x,d.y)-.112);
        float sidewall=smoothstep(.73,.91,abs(hull.x));
        float crossInk=(1.-smoothstep(-.009,.009,badge))*sidewall;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.9,.82),crossInk*.9);
        float rubber=float(hull.x>.52)*(1.-smoothstep(.005,.016,abs(jamb)));
        diffuseColor.rgb*=mix(1.,.08,rubber);
        diffuseColor.rgb*=mix(vec3(1.),vec3(1.18,.96,.85),paint);
        roughnessFactor=mix(clamp(.14+.47*roughnessFactor-.065*monsoon.z,.16,.58),.09,visor);
      `).replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        material.clearcoatRoughness=mix(.145,.064,visor)+geometryRoughness;
        material.clearcoat=mix(.38+.16*paint,.76,visor);
      `).replace('#include <opaque_fragment>',`
        vec3 eye=normalize(vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
        float grazing=pow(1.-clamp(dot(eye,normal),0.,1.),4.);
        vec3 view=textureCube(localReflection,ray).rgb;
        float coat=.04+.038*paint+.34*grazing;
        outgoingLight=mix(outgoingLight,view,live*coat*(1.-.66*rubber));
        vec3 glass=outgoingLight*.116+view*vec3(.7,.86,1.)*(.64+.45*grazing);
        outgoingLight=mix(outgoingLight,glass,visor*live);
        #include <opaque_fragment>
      `)
    }
    return mat
  }
  body.add(new T.Mesh(geometry,material(false)))
  // Clip the same rounded doorway on the fuselage and on the hinged section.
  // Cull unrelated triangles from the moving copy before sending it to the GPU.
  const panel=new T.BufferGeometry()
  for(const [k,a] of Object.entries(geometry.attributes))panel.setAttribute(k,a)
  const p=geometry.attributes.position,index=geometry.index.array,region=[]
  for(let i=0;i<index.length;i+=3){
    for(let j=0;j<3;j++){
      const k=index[i+j]
      if(p.getX(k)>.36&&Math.abs(p.getZ(k)+1.23)<.97&&Math.abs(p.getY(k))<1.19){
        region.push(index[i],index[i+1],index[i+2]);break
      }
    }
  }
  panel.setIndex(region)
  const hatch=new T.Mesh(panel,material(true))
  hatch.position.copy(door.position).negate()
  door.add(hatch)
  door.visible=false
}
