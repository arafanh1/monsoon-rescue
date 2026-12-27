import * as T from './three.module.min.js'
import { readBytes } from './resources.js'
import { unpack } from './airframe.js'

// Static paths keep the same PBR sets available in the single-file edition.
const files = {
  handset:['assets/handset.bin','assets/handset.webp','assets/handsetr.webp','assets/handsetn.webp'],
  bank:['assets/bank.bin','assets/bank.webp','assets/bankr.webp','assets/bankn.webp'],
  mira:['assets/mira.bin','assets/mira.webp','assets/mirar.webp','assets/miran.webp'],
  rover:['assets/rover.bin','assets/rover.webp','assets/roverr.webp','assets/rovern.webp'],
  massif:['assets/massif.bin','assets/massif.webp','assets/massifr.webp','assets/massifn.webp'],
  lodge:['assets/lodge.bin','assets/lodge.webp','assets/lodger.webp','assets/lodgen.webp'],
  cedar:['assets/cedar.bin','assets/cedar.webp','assets/cedarr.webp','assets/cedarn.webp'],
}
// Both parts of the journey share a single decoded riverbank and material.
let bank
export function bankModel() {
  return bank ||= highlandModel('bank').catch(error=>{bank=null;throw error})
}
export async function highlandModel(name) {
  const [url, ...maps] = files[name]
  const loader = new T.TextureLoader()
  const [data, map, roughnessMap, normalMap] = await Promise.all([readBytes(url), ...maps.map(path=>loader.loadAsync(path))])
  for (const texture of [map, roughnessMap, normalMap]) {
    texture.flipY = false
    texture.anisotropy = 4
  }
  map.colorSpace = T.SRGBColorSpace
  const geometry = unpack(data, name==='bank'?2048:['rover','massif','mira','handset'].includes(name)?8192:16384)
  geometry.computeBoundingBox()
  const size = geometry.boundingBox.getSize(new T.Vector3())
  const material = new T.MeshStandardMaterial({map, roughnessMap, normalMap, roughness: .95, metalness: 0})
  return {geometry,material,size}
}

// Anchor the veranda to the long street-facing side. Each village shares
// one instance buffer for all its stone houses.
export function mountainLodges(scene, model, count) {
  const houses = new T.InstancedMesh(model.geometry, model.material, count)
  const frame = new T.Object3D()
  houses.castShadow = houses.receiveShadow = true
  houses.count = 0
  scene.add(houses)
  return (x,y,z,w,h,d,yaw,style) => {
    frame.rotation.y = yaw - Math.PI / 2
    frame.scale.set((d+.8)/model.size.x, h+.25, (w+.7)/model.size.z)
    frame.position.set(x, y-.25, z)
    frame.updateMatrix()
    const i=houses.count++
    houses.setMatrixAt(i,frame.matrix)
    houses.setColorAt(i,new T.Color([0xfff7eb,0xe8edf5,0xffdebb,0xf3eece][style % 4]))
  }
}

// Break up the outer silhouette with open-work needle sprays. Place them
// on the actual boughs so the needles and trunk sway together.
function needleSprays(model) {
  const tex = document.createElement('canvas')
  tex.width = tex.height = 256
  const g = tex.getContext('2d')
  let seed = 710
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i=0;i<17;i++){
    const x=128+(rnd()-.5)*214, y=12+rnd()*115
    g.beginPath()
    g.moveTo(128,255)
    g.lineTo(x,y)
    g.lineWidth=2.3
    g.strokeStyle='#383a1b'
    g.stroke()
    for(let j=0;j<88;j++){
      const t=rnd(), a=128+(x-128)*t, b=255+(y-255)*t
      g.beginPath()
      g.moveTo(a,b)
      g.lineTo(a+(rnd()-.5)*48+(x-128)*.1,b-6-24*rnd())
      g.lineWidth=1.5+1.7*rnd()
      g.strokeStyle=['#283822','#394b2d','#495f33','#71814c','#778f53'][Math.floor(1.8*t+3.1*rnd())]
      g.stroke()
    }
  }
  const map=new T.CanvasTexture(tex)
  map.colorSpace=T.SRGBColorSpace
  const pos=[],uv=[],color=[],ix=[],a=model.geometry.attributes.position
  for(let n=0;n<680;n++){
    const p=Math.floor(rnd()*a.count), x=a.getX(p),y=a.getY(p),z=a.getZ(p)
    if(y<.19 || Math.hypot(x,z)<.06*(1-y))continue
    const phi=Math.atan2(z,x)+rnd()-.5,c=Math.cos(phi),s=Math.sin(phi)
    const size=.037+.048*rnd(), incline=.25+rnd()*1.08, h=(rnd()-.65)*.088
    const base=pos.length/3
    for(const l of [-1,1])for(const k of [0,1]){
      const u=size*(k-.19),v=size*.68*l*Math.cos(incline)
      pos.push(x+c*u-s*v,y+h*k+size*.61*l*Math.sin(incline),z+s*u+c*v)
      uv.push((l+1)*.5,k)
      const light=(.36+y*.6)*(.69+k*.69)
      color.push(light,light,light)
    }
    ix.push(base,base+1,base+2,base+2,base+1,base+3)
  }
  const geometry=new T.BufferGeometry()
  for(const [key,array,size] of [['position',pos,3],['uv',uv,2],['color',color,3]])
    geometry.setAttribute(key,new T.Float32BufferAttribute(array,size))
  geometry.setIndex(ix)
  return {geometry, material:new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide,alphaTest:.39})}
}

// Roadside crowns expose the twig structure. A light-catching tip and
// dark inner spine are painted once and shared by all shoots in the stand.
function roadsideSprays(cedar){
  let seed=cedar?5303:196
  const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const g=canvas.getContext('2d')
  g.lineCap='round'
  function stroke(x,y,u,v,width,color){
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v)
    g.lineWidth=width;g.strokeStyle=color;g.stroke()
  }
  stroke(128,254,128,34,4,'#463821')
  for(let i=0;i<18;i++){
    const t=(i+rand())/19,a=128,b=239-t*194,side=i%2?1:-1
    const x=side*(50+49*rand())*(1-t*.73),y=-17-rand()*41
    stroke(a,b,a+x,b+y,2.5,'#434d28')
    for(let j=0;j<35;j++){
      const k=rand(),u=a+k*x,v=b+k*y
      const needle=(rand()-.5)*18
      stroke(u,v,u+x*.1+needle,v-6-rand()*14+needle*side*.52,1.6+rand()*2,
        ['#364424','#505e30','#647838','#718640','#8c9951','#9fad64'][Math.floor(k*1.9+rand()*3.9)])
    }
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const pos=[],uv=[],colors=[],ix=[]
  const breadth=cedar?1.93:1
  // Spiral tiers vary in span and droop. Each bough carries alternating
  // side shoots plus a terminal leader bent upwards toward the light.
  for(let i=0;i<78;i++){
    const t=i/78, y=.234+.734*t+(rand()-.5)*.034
    const azimuth=2.39996*i+rand()*.66
    const radius=(.101+.075*rand())*Math.pow(1-t,.57)+.01
    const drop=(.032+rand()*.077)*(1-t)-.028*t
    const light=(.59+rand()*.87)*(.47+.85*t)
    const c=Math.cos(azimuth),s=Math.sin(azimuth)
    for(let j=0;j<12;j++){
      const leader=j>=10
      const k=leader?.73:.17+.063*j+rand()*.046
      const angle=azimuth+(leader?(rand()-.5)*.32:(j%2?1:-1)*(.63+rand()*.68))
      const span=(.05+rand()*.058)*(1.17-k*.4)*Math.pow(1-t,.4)
      const tilt=leader?(j===12?.33:1.17):rand()*1.38-.25
      const slope=(leader?-.10:rand()*.72-.99)+.49*t
      const h=y-drop*k+.041*k*(k-1),base=pos.length/3
      const ca=Math.cos(angle),sa=Math.sin(angle)
      const tone=light*(.61+rand()*.53)*(.63+.52*k)
      for(const side of [-1,1])for(const f of [0,1]){
        const u=f*span,v=side*span*.43*Math.cos(tilt)
        pos.push(breadth*(c*radius*k+ca*u-sa*v),
          h+slope*u+side*span*.43*Math.sin(tilt),breadth*(s*radius*k+sa*u+ca*v))
        uv.push(side*.5+.5,f)
        const l=tone*(.38+f*1.14)
        colors.push(l*.94,l,l*1.24)
      }
      ix.push(base,base+1,base+2,base+2,base+1,base+3)
    }
  }
  const geometry=new T.BufferGeometry()
  for(const [key,array,size] of [['position',pos,3],['uv',uv,2],['color',colors,3]])
    geometry.setAttribute(key,new T.Float32BufferAttribute(array,size))
  geometry.setIndex(ix)
  return {geometry,material:new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide,alphaTest:.25})}
}

export function pineLayers(scene, model, count, weather=scene.userData.minerals.weather, focus=null,road=false,cedar=false) {
  const sprays=road?roadsideSprays(cedar):needleSprays(model)
  sprays.material.map.wrapS=sprays.material.map.wrapT=T.RepeatWrapping
  return [model, sprays].map(({geometry,material},index)=>{
    if(road)material.alphaToCoverage=true
    material.customProgramCacheKey=()=>`forest-${index}-${!!focus}-${road}-${cedar}`
    material.onBeforeCompile = shader=>{
      shader.uniforms.air = weather
      shader.uniforms.needles={value:sprays.material.map}
      shader.vertexShader='uniform vec3 air; varying vec3 branch;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        branch=position;
        ${road?`
          // Embed the root flare on uneven ground and leave the lower
          // trunk visible below the first whorl, even on the uphill side.
          ${index?'':'transformed.xz*=mix(.87,.68,smoothstep(.034,.12,branch.y));'}
          ${index?'':cedar?'transformed.y-=.085*(1.-smoothstep(.008,.076,branch.y));':`
          float crown=smoothstep(.01,.024,branch.y);
          transformed.y+=mix(-.058,.082*(1.-branch.y),crown);
          `}
        `:''}
        float phase=dot(instanceMatrix[3].xz,vec2(.28,-.41))+air.x*1.92;
        transformed.x+=position.y*position.y*(.009+.015*air.z)*sin(phase);
        transformed.y+=length(position.xz)*.022*sin(phase+position.y*20.);
      `)
      if(!index)shader.fragmentShader='uniform sampler2D needles; varying vec3 branch;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        float leaf=smoothstep(.001,.017,diffuseColor.g-diffuseColor.r);
        float value=dot(diffuseColor.rgb,vec3(.19,.64,.17));
        vec4 detail=texture2D(needles,vec2(branch.x+.61*branch.z,branch.y-.58*branch.z)*10.);
        vec4 fine=texture2D(needles,vec2(branch.x-branch.z,branch.y+.37*branch.x)*17.);
        float tuft=detail.a*.66+fine.a*.49;
        float canopy=.62+.47*smoothstep(.12,.78,branch.y);
        value=mix(value,min(value,.09),.42);
        ${road?`
        float coverage=smoothstep(.15,.61,tuft);
        diffuseColor.a*=mix(1.,coverage,smoothstep(.025,.086,length(branch.xz)));
        if(diffuseColor.a<.02)discard;
        `:'if(leaf>.45 && tuft<.24)discard;'}
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.77,.42)*(.047+min(.16,value))*(.48+.69*tuft)*canopy,leaf);
      `)
      if(focus)fadeCanopy(shader,focus,true,road)
    }
    const mesh=new T.InstancedMesh(geometry,material,count)
    mesh.frustumCulled=false
    mesh.count=0
    mesh.receiveShadow=index===0
    scene.add(mesh)
    return mesh
  })
}
// The road renderer has multisample coverage. Let the branches overlap
// during the handoff so there is no screen-door pattern against the sky.
export function fadeCanopy(shader,focus,model,road){
  shader.uniforms.forestEye=focus
  shader.vertexShader='uniform vec4 forestEye; varying float cover;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 centre=instanceMatrix[3].xyz;
    centre.y+=.54*instanceMatrix[1].y;
    float range=distance(centre.${road?'xz':'xyz'},forestEye.${road?'xz':'xyz'});
    cover=1.-smoothstep(forestEye.w*.58,max(.01,forestEye.w),range);
  `)
  if(road){
    shader.fragmentShader='varying float cover;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      float canopyAlpha=${model?'smoothstep(0.,.65,cover)':'1.-smoothstep(.35,1.,cover)'};
      if(canopyAlpha<.01)discard;
    `).replace('#include <opaque_fragment>',`
      diffuseColor.a*=canopyAlpha;
      #include <opaque_fragment>
    `)
    return
  }
  shader.fragmentShader='varying float cover;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
    #include <clipping_planes_fragment>
    float threshold=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.005837))));
    if(threshold ${model?'>=':'<'} cover)discard;`)
}

export function cedarGrove(scene,models,focus,weather,limit,road) {
  const trees=[models.pine,models.cedar].map((model,i)=>
    model&&pineLayers(scene,model,limit,weather,focus,road,i===1))
  const frame=new T.Object3D(),tint=new T.Color(),light=new T.Color(1,.98,.82)
  const counts=[0,0]
  return near=>{
    counts.fill(0)
    const radius=Math.min(road?101:78,Math.sqrt(near[limit]?.[road?'d':'distance']??11000))
    focus.value.w=radius
    for (let i=0;i<Math.min(limit,near.length);i++){
      const p=near[i]
      if((road?p.d:p.distance)>=radius*radius)break
      const m=p.local?.elements, h=road?p.h:m[5], w=road?p.w:Math.hypot(m[0],m[2])
      const variation=Math.cos(.81*p.x+.62*p.z)
      const type=!trees[0]||trees[1]&&variation>.67?1:0
      const width=road?w*(type?.48:.92):Math.min(w*1.02,h*2)*(type?.53:1.03)
      frame.position.set(p.x,road?p.y:m[13],p.z)
      frame.rotation.y=road?p.angle:Math.atan2(m[8],m[0])
      frame.scale.set(width,h,width)
      frame.updateMatrix()
      tint.copy(road?p.col:p.c).lerp(light,road?.25:.35)
      if(type)tint.multiplyScalar(.91)
      for(const mesh of trees[type]){
        mesh.setMatrixAt(counts[type],frame.matrix)
        mesh.setColorAt(counts[type],tint)
      }
      counts[type]++
    }
    for(let type=0;type<2;type++)if(trees[type])for(const mesh of trees[type]){
      mesh.count=counts[type]
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
  }
}
