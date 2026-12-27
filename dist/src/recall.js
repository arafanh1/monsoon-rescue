import * as T from './three.module.min.js'
import { rigMira } from './mira.js'
import { loadPine, undergrowth } from './woodland.js'
import { loadPilot, createPilot } from './pilot.js'
import { memoryShore } from './rivershelf.js'
import { bankModel, highlandModel, mountainLodges, pineLayers } from './highlands.js'
import { loadAirframe } from './airframe.js'
import { Batch, rng } from './scene.js'
import { smooth, clamp } from './flight.js'
import { bridgeFall, directFall } from './bridgefall.js'

const pi=Math.PI
const rescueArrival=19.14,scarfCut=23,presentDay=26.5
const vec=(x,y,z)=>new T.Vector3(x,y,z)
function add(parent,o,x=0,y=0,z=0){
  parent.add(o)
  o.position.set(x,y,z)
  return o
}
function shape(parent,g,m,...point){return add(parent,new T.Mesh(g,m),...point)}
function cloth(color){return new T.MeshStandardMaterial({color,roughness:.72})}

// A knitted scarf appears three times, still moving in the breeze even after the cut.
function shawl(parent,fabric,held=false){
  const root=add(parent,new T.Group())
  const g=new T.PlaneGeometry(1,1,15,40)
  const m=new T.MeshStandardMaterial({color:held?0xb72422:0x941718,map:fabric,side:T.DoubleSide,roughness:.83,vertexColors:true})
  const p=g.attributes.position, uv=g.attributes.uv, col=[]
  for(let i=0;i<p.count;i++){
    const u=uv.getX(i),v=uv.getY(i)
    const stripe=u<.03||u>.97||Math.abs(v-.1)<.018||Math.abs(v-.16)<.015
    const knit=.52+.23*Math.sin(19*u+4*v)+.31*Math.cos(2*v-9*u)
    col.push(knit,stripe?3:knit,stripe?2.6:knit)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(col,3))
  const silk=shape(root,g,m)
  silk.frustumCulled=false
  return (t,stretch)=>{
    for(let i=0;i<p.count;i++){
      const u=uv.getX(i)-.5,v=1-uv.getY(i), w=stretch*v
      const fold=Math.sin(12*u+v*9-t*3.1)
      const twist=u*.108*Math.sin(4*v-1.12*t)
      const gather=held?smooth(v/.31):1
      p.setXYZ(i,-w*(.78+.13*Math.cos(v*7+t*2.2))+.08*v+u*(.039+.081*gather),-v*(.39-.15*stretch)+.023*fold*gather+.12*w*Math.sin(t*3.3-v*10)+twist*v,-.02*fold*gather-.167*v+u*(.069-.025*gather)+.047*v*Math.cos(t*3.7-v*9))
    }
    p.needsUpdate=true
    g.computeVertexNormals()
  }
}
function memoryActors(scene,data,rand,partner){
  const hero=createPilot(data), mira=rigMira(partner)
  // Keep the river performance intact. In distress, draw the inner brow up
  // and lower the outer corners of the lips independently of the jaw.
  const face=mira.mesh.material.onBeforeCompile
  const eyelids={value:0}
  mira.mesh.material.onBeforeCompile=shader=>{
    face(shader)
    shader.uniforms.eyelids=eyelids
    // The eyes in the portrait atlas are offset from the rig's origin.
    // Sweep the upper lids down across the irises, retaining a curved lash line.
    shader.fragmentShader='uniform float eyelids;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(eyelids>0. && face.z>.055 && abs(face.y-1.664)<.019){
        float dx=(abs(face.x-.0126)-.0345)/.0228;
        float dy=(face.y-1.664)/.0118;
        float eye=1.-smoothstep(.78,1.13,length(vec2(dx,dy)));
        float rim=mix(1.06,-.39,eyelids)+.27*dx*dx;
        float cover=smoothstep(rim-.26,rim+.05,dy)+smoothstep(.61,1.,eyelids);
        float lash=(1.-smoothstep(.025,.216,abs(dy-rim)))*(1.-smoothstep(.66,.98,abs(dx)));
        vec3 lid=vec3(.28,.139,.092)*(.88+.11*dy-.17*dx*dx);
        diffuseColor.rgb=mix(diffuseColor.rgb,lid,eye*min(1.,cover)*smoothstep(0.,.32,eyelids));
        diffuseColor.rgb*=1.-lash*.89*smoothstep(.09,.67,eyelids);
      }`)
    shader.vertexShader=shader.vertexShader.replace('#include <skinning_vertex>',`
      float strain=smoothstep(.9,3.4,-smile)*smoothstep(.044,.109,position.z);
      vec2 sideFace=vec2(abs(position.x),position.y);
      float lip=length((sideFace-vec2(.024,1.599))*vec2(1.,.84));
      float arch=length((sideFace-vec2(.016,1.68))*vec2(.82,1.));
      transformed.y+=strain*(.006*(1.-smoothstep(.002,.027,arch))
        -.007*(1.-smoothstep(.004,.024,lip))
        -.006*jaw*cheek*lower*smoothstep(1.524,1.57,position.y));
      #include <skinning_vertex>`)
  }
  {
    const {position,skinIndex,skinWeight}=hero.mesh.geometry.attributes
    for(let i=0;i<position.count;i++){
      const x=Math.abs(position.getX(i)),y=position.getY(i)
      if(y<.846&&position.getX(i)<-.24&&skinIndex.getX(i)===7){
        // Bend the fingertips inward around the sleeve, preserving finger length.
        const l=.846-y,a=l*16
        position.setX(i,position.getX(i)+(1-Math.cos(a))/16)
        position.setY(i,.846-Math.sin(a)/16)
      }
      if(y<1.08||y>1.36||x<.165)continue
      const inner=.189+Math.max(0,1.22-y)*.29
      const arm=smooth((x-inner)/(.005+.053*smooth((y-1.205)/.1))+.5)
      const elbow=arm*(1-smooth((y-1.06)/.142))
      const upper=position.getX(i)>0?11:6
      skinIndex.setXYZ(i,1,upper,upper+1)
      skinWeight.setXYZ(i,1-arm,arm-elbow,elbow)
    }
  }
  const hb=hero.mesh.skeleton.bones, mb=mira.mesh.skeleton.bones
  scene.add(hero.mesh,mira.mesh)
  const weave=document.createElement('canvas')
  weave.width=weave.height=192
  const ctx=weave.getContext('2d')
  for(let i=0;i<192;i++)for(let j=0;j<192;j++){
    const l=135+rand()*82+18*Math.sin(i*3+j)
    ctx.fillStyle='rgb('+l+','+l+','+l+')'
    ctx.fillRect(i,j,1,1)
  }
  const fabric=new T.CanvasTexture(weave)
  fabric.wrapS=fabric.wrapT=T.RepeatWrapping
  fabric.repeat.set(2,3)
  const fly=shawl(add(mb[1],new T.Group(),-.09,.547,-.068),fabric)
  // Two lengths folded through his fingers, narrow in the grip and opening
  // into separate pleats below it. The shorter end shows the knitted border.
  const hand=add(hb[12],new T.Group(),.009,-.269,.043)
  const tail=add(hand,new T.Group(),-.007,-.014,.016)
  tail.rotation.set(-.16,.55,-.07)
  tail.scale.set(.94,.73,.86)
  const front=shawl(hand,fabric,true),back=shawl(tail,fabric,true)
  const loose=(t,w)=>{front(t,w);back(t+.34,w*.61)}
  return {hero,mira,hb,mb,hand,fly,loose,eyelids}
}

// Sky and reflection share the same ridge profile and light direction.
const radiance=`
  uniform sampler2D ridge;
  uniform float storm, clock;
  vec3 sky(vec3 d) {
    float u=.61+atan(d.x,d.z)*.55;
    float y=max(0.,d.y);
    vec3 alps=texture2D(ridge,vec2(u,.394+.91*y)).rgb;
    vec3 glow=vec3(1.,.53,.19);
    vec3 overcast=mix(vec3(.24,.34,.415),vec3(.025,.061,.092),smoothstep(.02,.46,y));
    vec3 sunset=mix(vec3(1.,.66,.345),vec3(.125,.287,.53),smoothstep(-.06,.53,y));
    vec3 light=mix(sunset,overcast,storm);
    vec3 edge=alps*mix(vec3(1.,.764,.54),vec3(.24,.35,.48),storm);
    float weight=(1.-smoothstep(.217,.414,y))*(.39+.42*smoothstep(.0,.18,y));
    vec3 ray=normalize(vec3(.074,.234,1.));
    float r=length(d-ray);
    return mix(light,edge,weight)+glow*(1.-storm)*(.062/(r+.028)+4.*(1.-smoothstep(.014,.016,r)));
  }
`
const finish=`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`
function estuary(scene,ridge,rock,trees,rand) {
  const u={ridge:{value:ridge},clock:{value:0},storm:{value:0},impact:{value:new T.Vector4()}}
  const vertexShader=`
    varying vec3 world;
    void main(){
      world=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`
  const dome=shape(scene,new T.SphereGeometry(160,56,28),new T.ShaderMaterial({
    uniforms:u,vertexShader,side:T.BackSide,depthWrite:false,
    fragmentShader:radiance+`varying vec3 world;
    void main(){
      gl_FragColor=vec4(sky(normalize(world-cameraPosition)),1.);
      ${finish}
    }`
  }))
  dome.renderOrder=-1
  const river=shape(scene,new T.PlaneGeometry(188,188),new T.ShaderMaterial({
    // Mipmapped turbulence keeps distant riffles from aliasing in grazing shots.
    uniforms:{...u,field:{value:(()=>{
      const seed=rng(1603),data=new Uint8Array(128*128*4)
      for(let i=0;i<data.length;i++)data[i]=seed()*256
      const tile=new T.DataTexture(data,128,128)
      tile.wrapS=tile.wrapT=T.RepeatWrapping
      tile.magFilter=T.LinearFilter
      tile.minFilter=T.LinearMipmapLinearFilter
      tile.generateMipmaps=tile.needsUpdate=true
      return tile
    })()}},vertexShader,fragmentShader:radiance+`
    uniform vec4 impact;
    uniform sampler2D field;
    varying vec3 world;
    vec4 flow(vec2 p){
      return texture2D(field,p/128.)-.5;
    }
    // Fading wakes trail downstream from the bridge piles and flooded foundations.
    float wake(vec2 p,vec2 obstacle,vec2 extent){
      vec2 a=p-obstacle;
      vec2 dist=max(abs(a)-extent,0.);
      dist.x*=a.x<0.?.33:1.35;
      return 1./(1.+dot(dist,dist)*.83);
    }
    void main(){
      vec2 q=world.xz;
      float flood=smoothstep(.4,.95,storm);
      float t=clock*(.38+1.45*flood);
      vec4 bend=flow(q*vec2(.43,.64)+vec2(t*.26,0.));
      vec2 p=q+vec2(t,0.)+(.21+.35*flood)*bend.xy;
      vec4 swell=flow(p*vec2(.89,2.04));
      vec2 s=p+.16*swell.yx;
      vec4 chop=flow(s*vec2(3.8,7.1)+vec2(-.41,.87)*clock);
      vec4 fine=flow((s+.026*chop.zw)*vec2(11.,24.)+vec2(.57,-1.82)*clock);
      vec4 spray=flow(s*vec2(41.,71.));
      vec2 slope=(.11+.133*flood)*(swell.xy+chop.yz+.58*fine.xw+.29*spray.xy);
      float coast=q.y+abs(q.x)*.012+.39*sin(q.x*2.3)+.34*cos(q.x*4.9)-3.;
      float shore=1.-smoothstep(.0,1.22,abs(coast+.44*swell.z+.19*chop.x));
      float churn=0.,rain=0.;
      if(flood>.0){
        vec2 a=q+vec2(.71,1.)*(bend.zw+.64*swell.yw+.27*chop.zy);
        churn=max(wake(a,vec2(4.,2.7),vec2(1.9,.5)),wake(a,vec2(4.,20.9),vec2(1.9,3.3)));
        churn=max(churn,wake(a,vec2(12.,12.4),vec2(6.3,5.6)));
        churn=max(churn,wake(a,vec2(21.,26.),vec2(6.5,4.5)));
        churn=max(churn,wake(a,vec2(-19.,24.),vec2(6.,5.)));
        churn=max(churn,wake(a,vec2(-7.,28.),vec2(5.,4.5)));
        churn=max(churn,wake(a,vec2(-3.,5.),vec2(.17)));
        slope+=.19*churn*(fine.zy+spray.xw);
        vec2 cell=q*2.83+.14*bend.zw+.13*swell.xw;
        vec4 drop=textureLod(field,(floor(cell)+.5)/128.,0.);
        float age=fract(clock*(1.37+.87*drop.y)+drop.x);
        vec2 offset=fract(cell)-.5-.35*(drop.yz-.5)+vec2(.105*age,0.);
        float r=length(offset)-age*.296;
        float fade=1.-smoothstep(4.,14.,distance(world,cameraPosition));
        rain=exp(-920.*r*r)*(1.-age)*drop.w*fade;
        slope+=offset*rain*.83;
      }
      float dist=distance(impact.xy,q);
      float ring=dist-impact.z*1.76;
      float ripple=sin(ring*37.)*exp(-15.*ring*ring)*impact.w;
      slope+=.19*ripple*(q-impact.xy)/max(.01,dist);
      vec3 n=normalize(vec3(slope.x,1.,slope.y));
      vec3 e=normalize(world-cameraPosition);
      vec3 d=reflect(e,n);
      vec3 top=sky(d);
      vec3 bed=mix(vec3(.047,.118,.115),vec3(.032,.059,.07),storm);
      bed*=1.+.54*bend.z+.27*swell.w;
      bed=mix(bed,vec3(.17,.142,.09),shore*.5*(1.-flood));
      float attenuation=pow(1.-abs(dot(e,n)),3.);
      vec3 color=mix(bed,top,.08+.89*attenuation);
      color+=.29*max(0.,ripple)+vec3(1.,.66,.39)*pow(max(0.,dot(d,normalize(vec3(.074,.234,1.)))),93.)*1.4*(1.-storm);
      float froth=.56*swell.z+.75*chop.w+.83*fine.y+.68*spray.z;
      float streaks=smoothstep(.39,.8,froth+.18*bend.w);
      float foam=smoothstep(.16,.69,froth+.48*churn+.17*shore);
      float whiteness=flood*(.34*streaks+.83*churn*foam)+shore*foam*.46;
      color=mix(color,mix(vec3(.95,.78,.52),vec3(.49,.59,.64),storm),min(.93,whiteness));
      color+=.42*rain;
      gl_FragColor=vec4(color,1.);
      ${finish}
    }`
  }),0,-.135,3)
  river.rotation.x=-pi/2
  const beach=new T.PlaneGeometry(85,39,332,110)
  beach.rotateX(-pi/2)
  const pv=beach.attributes.position
  for(let i=0;i<pv.count;i++){
    const x=pv.getX(i),z=pv.getZ(i)-14
    const d=z+Math.abs(x)*.012+.26*Math.sin(x*2.3)+.1*Math.cos(x*4.9)+.03*Math.sin(x*12)
    pv.setY(i,-.057*Math.max(0,d-.64))
  }
  beach.computeVertexNormals()
  shape(scene,beach,new T.MeshStandardMaterial({map:rock,color:0xa69880}),0,0,-14)
  const bank=new T.CylinderGeometry(57,30,7,192,10,true)
  const pos=bank.attributes.position
  for(let i=0;i<pos.count;i++){
    const a=i%193*pi/96
    pos.setY(i,pos.getY(i)+(.5+pos.getY(i)/7)*(1.6*Math.cos(a*7)+Math.sin(a*27)+.72*Math.cos(13*a)+1))
    bank.attributes.uv.setX(i,bank.attributes.uv.getX(i)*4)
  }
  bank.computeVertexNormals()
  shape(scene,bank,new T.MeshLambertMaterial({map:rock,color:0x514936,side:T.DoubleSide}),0,1,0)
  const cobble=new T.IcosahedronGeometry(1,1)
  const sp=cobble.attributes.position
  for(let i=0;i<sp.count;i++){
    const x=sp.getX(i),y=sp.getY(i),z=sp.getZ(i)
    const r=.85+.16*Math.sin(x*4+y*7+z*3)
    sp.setXYZ(i,x*r,y*r,z*r)
  }
  cobble.computeVertexNormals()
  const grain=rock.clone()
  grain.repeat.set(.43,.32)
  const stones=new T.InstancedMesh(cobble,new T.MeshStandardMaterial({map:grain,roughness:.83}),1050),d=new T.Object3D()
  for(let i=0;i<stones.count;i++){
    const x=(rand()-.5)*14,z=1.2-rand()*6,sz=(.018+rand()**3*.13)*(Math.abs(x)<1.4?.37:1)
    d.position.set(x,-.006-.038*Math.max(0,z-.7),z)
    d.rotation.set(rand()*.32,rand()*5,rand()*.3)
    d.scale.set(sz,sz*(.38+.17*Math.sin(i)),sz*.74);d.updateMatrix()
    stones.setMatrixAt(i,d.matrix)
    stones.setColorAt(i,new T.Color(.94,.96,.99).multiplyScalar(.39+rand()*1.53))
  }
  scene.add(stones)
  const birch=new T.MeshBasicMaterial({map:trees,alphaTest:.38,side:T.DoubleSide})
  const groves=[.003,.288,.678].map((u,k)=>{
    const gg=new T.PlaneGeometry([.81,1,.93][k],1)
    const uv=gg.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setX(i,u+[.273,.38,.314][k]*uv.getX(i))
    return add(scene,new T.InstancedMesh(gg,birch,150))
  })
  for(let i=0;i<450;i++){
    const pines=groves[i%3],j=Math.floor(i/3)
    const a=i*2.399,h=6+rand()*9+2*Math.cos(4*a),r=32+rand()*22
    const opening=Math.exp(-((Math.sin(a)-.169)**2)*12)*Math.max(0,Math.cos(a))
    d.position.set(r*Math.sin(a),h*.5+(r-34)*.29-2-h*opening*.48,r*Math.cos(a))
    d.rotation.set(0,a,.051*Math.cos(5*i));d.scale.set(h*(.58+.14*Math.sin(27*i))*(i%2===1?1:-1),h,1);d.updateMatrix()
    pines.setMatrixAt(j,d.matrix)
    pines.setColorAt(j,new T.Color(.36+.09*Math.sin(i),.41,.37).multiplyScalar(.56+rand()*.82))
  }
  return u
}
// The edge of the woods sits inland, beyond the aircraft in the final shot.
function grove(scene,pine,shore){
  const rand=rng(3992),d=new T.Object3D()
  function scatter(geometry,material,n,place){
    const mesh=new T.InstancedMesh(geometry,material,n)
    for(let i=0;i<n;i++){
      d.rotation.set(0,rand()*6.28,0)
      place(i)
      d.updateMatrix()
      mesh.setMatrixAt(i,d.matrix)
      mesh.setColorAt(i,new T.Color(.96,1,.85).multiplyScalar(.57+rand()*.52))
    }
    scene.add(mesh)
  }
  const wind={value:new T.Vector3()}
  if(pine){
    const pieces=pineLayers(scene,pine,12,wind)
    for(let i=0;i<12;i++){
      const a=-1.42+i*.28+.097*Math.cos(i*3.8),h=6+9*rand(),r=18+rand()*10
      d.position.set(r*Math.sin(a),-.26,-r*Math.cos(a))
      d.rotation.y=rand()*6.28
      d.scale.set(h*(.84+.18*Math.sin(i)),h,h*.82)
      d.updateMatrix()
      for(const part of pieces){
        part.setMatrixAt(i,d.matrix)
        part.setColorAt(i,new T.Color(.48,.61,.54))
        part.count++
      }
    }
  }
  if(shore)scatter(shore.geometry,shore.material,14,i=>{
    const a=-1.57+i*.24,h=.86+2.4*rand(),r=11+rand()*4
    d.position.set(r*Math.sin(a),-h*.48,-r*Math.cos(a))
    d.scale.set(3+rand()*4,h,3+rand())
  })
  const leaves=new T.MeshLambertMaterial({map:undergrowth(rand),alphaTest:.45,side:T.DoubleSide})
  const grass=new T.PlaneGeometry(1,1)
  grass.translate(0,.5,0)
  scatter(grass,leaves,1540,()=>{
    const a=3.1*(rand()-.5),r=6+rand()**1.37*13+Math.cos(a*11)*1.3
    d.position.set(r*Math.sin(a),-.09,-r*Math.cos(a))
    d.scale.set(1.5+rand()*1.4,.18+.49*rand(),1)
  })
  return wind.value
}
function flood(scene,lodge,air,rand,rock,shore) {
  const set=add(scene,new T.Group())
  const houses=mountainLodges(set,lodge,4)
  houses(12,0,16,11,8,9,-2.87,0)
  houses(-19,0,24,12,9,10,2.86,1)
  houses(-7,0,28,10,8,9,pi,0)
  houses(21,0,26,13,11,9,-2.54,2)
  const bridge = new Batch()
  // Splintered planks, leaning trestles, and a phone line half submerged.
  for(let i=0;i<19;i++){
    const bank=i<7,z=bank?i*.54:24-(i-7)*.54
    const broken=bank?i>4:i>=15
    bridge.box(i%2?0x72513d:0x675044,4+(broken?.5*rand():0),.43-(broken?.44*rand():0),z,3.8,.25,.51,[broken?.77:0,broken?.24:0,broken?.27:0])
    if(i%3===0)for(const sign of [-1,1]){
      const x=4+1.75*sign
      bridge.rod(0x563925,[x,-1.2,z],[x+(broken?.76:0),1.452,z],.078)
      bridge.box(i%2?0x8e4530:0xac5538,x+(broken?.7:0),1.34,z,.102,.109,1.63,[broken?.6:0,0,broken?.22:0])
      if(broken)bridge.box(0x836b4c,x+.68,1.27,z+.48,.075,.042,1.03,[.87,.15,.21])
    }
  }
  for(let n=0;n<2;n++){
    bridge.rod(0x4b2e20,[-3+n*7,0,5+n*9],[-4.9+n*6,4.3+n*2,5+n*9],.14)
    bridge.box(0x414049,-4.87+n*6,4+n*2,5+n*9,2,.13,.19,[0,.24,.41])
  }
  const boulder=shore?.geometry || new T.DodecahedronGeometry(1,1)
  const slide=new T.InstancedMesh(boulder,shore?.material||new T.MeshStandardMaterial({map:rock}),18)
  const dummy=new T.Object3D()
  set.add(slide)
  for(let i=0;i<slide.count;i++){
    const x=6+rand()*12,z=7+rand()*11
    const h=2.25+rand()*3
    dummy.position.set(x,-h*.48,z)
    dummy.scale.set(rand()*3+2,h,rand()*4+2)
    dummy.rotation.set(rand()*.48,rand()*6,rand()*.27)
    dummy.updateMatrix()
    slide.setMatrixAt(i,dummy.matrix)
    slide.setColorAt(i,new T.Color(.77,.76,.71).multiplyScalar(.6+rand()*.67))
  }
  const timber=bridge.finish(set,true)
  timber.material.onBeforeCompile=shader=>{
    shader.uniforms.wood={value:rock}
    shader.vertexShader='varying vec3 grain;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ngrain=position;')
    shader.fragmentShader='uniform sampler2D wood;varying vec3 grain;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=vec2(grain.x*.19+grain.z*.28,grain.y*2.+grain.z*1.84);
      diffuseColor.rgb*=.42+3.3*texture2D(wood,p).rgb;`)
  }
  const ledge=add(set,new T.Group())
  if(shore){
    const slab=shape(ledge,shore.geometry,shore.material,.07,-.21,-.41)
    slab.scale.set(1.92,.55,.742)
  }
  for(let i=0;i<3;i++){
    const plank=shape(ledge,new T.BoxGeometry(1.75+.072*Math.sin(i*5),.066,.15),timber.material.clone(),.05*i,.294,-.55+.158*i)
    plank.material.vertexColors=false
    plank.material.color.set(0x624c36)
    plank.material.onBeforeCompile=timber.material.onBeforeCompile
    plank.rotation.z=(i-1)*.009
  }
  const rotorcraft=add(scene,new T.Group())
  const skin=new T.MeshStandardMaterial({map:air.map,normalMap:air.normalMap,roughnessMap:air.orm,roughness:.65,metalness:.15})
  shape(rotorcraft,air.geometry,skin,0,1.64,0)
  const rotor=add(rotorcraft,new T.Group(),0,3.254,.326)
  const blades=new Batch()
  for(let i=0;i<4;i++){
    let a=i*pi/2
    blades.box(0x24262b,Math.sin(a)*3.1,0,Math.cos(a)*3.1,.16,.04,6.15,[0,a,0])
    blades.box(0xffc876,Math.sin(a)*5.95,0,Math.cos(a)*5.95,.165,.045,.19,[0,a,0])
  }
  blades.finish(rotor)
  const blur=shape(rotor,new T.CircleGeometry(6.15,63),new T.MeshBasicMaterial({transparent:true,opacity:.11,color:0x16202c,depthWrite:false,side:T.DoubleSide}))
  blur.rotation.x=-pi/2
  const lens=add(rotorcraft,new T.PointLight(0xe6f5ff,22,9),0,1,-2.7)
  shape(rotorcraft,new T.SphereGeometry(.123),new T.MeshBasicMaterial({color:0xffffff}),0,.86,-2.62)
  const drops=[]
  for(let i=0;i<2450;i++){
    const x=20*rand()-10,y=16*rand(),z=24*rand()-6
    drops.push(x,y,z,x-.035,y+.34,z)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(drops,3))
  const wet=new T.LineBasicMaterial({color:0xbdd1db,transparent:true,opacity:.37,depthWrite:false})
  const ticks={value:0}
  wet.onBeforeCompile=s=>{
    s.uniforms.ticks=ticks
    s.vertexShader='uniform float ticks;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float dy=mod(position.y-(gl_VertexID%2==1?.34:0.)-ticks*12.,16.);
      transformed.x-=dy*.1;
      transformed.y=dy-1.+(gl_VertexID%2==1?.34:0.);
    `)
  }
  const rain=add(set,new T.LineSegments(geometry,wet))
  const before=bridgeFall(set,shore,rock,timber.material,Batch,rng(6149))
  return (kind,t)=>{
    const memory=kind==='village', today=t>=presentDay
    set.visible=memory&&!today
    rain.visible=memory&&!today
    ledge.visible=t>=0&&t<rescueArrival
    timber.visible=slide.visible=t>=0
    before(t+15)
    ticks.value=t
    rotorcraft.visible=memory&&t>=rescueArrival
    const v=smooth(.23+.55*(t-rescueArrival)/(scarfCut-rescueArrival))
    rotorcraft.position.set(-7+5*v,14-v*10,41-32*v)
    rotorcraft.rotation.set(-.059,.26+.37*v,-.046)
    if(today){
      rotorcraft.position.set(4,0,-4)
      rotorcraft.rotation.set(0,1.14,0)
    }
    lens.visible=blur.visible=!today
    rotor.rotation.y=t*(today?1.62:31.46)
  }
}
function skipping(scene,u) {
  const pebble=shape(scene,new T.IcosahedronGeometry(.083,1),cloth(0x302c23))
  pebble.scale.set(1,.52,.87)
  const droplets=[]
  for(let i=0;i<37;i++)droplets.push(Math.sin(i*2.4),Math.cos(i*2.4),Math.sin(1.6*i))
  const g=new T.BufferGeometry()
  const a=new T.Float32BufferAttribute(droplets,3)
  g.setAttribute('position',a)
  const spray=add(scene,new T.Points(g,new T.PointsMaterial({color:0xfffaeb,size:.037,transparent:true})))
  spray.frustumCulled=false
  return (t,n)=>{
    const count=n?2:1, start=n?13.57:4.65
    const initial=n?-.73:.61
    const untilFirst=n?.46:.47
    const elapsed=t-start<untilFirst?(t-start)/untilFirst:1+(t-start-untilFirst)/.75
    const i=Math.max(0,Math.floor(elapsed)), f=elapsed-i
    const dx=.416, dz=3.22
    const height=i===0?.92*(1-f*f):4*f*(1-f)*(.59-i*.134)
    pebble.position.set(initial+elapsed*dx,-.135+height,elapsed*dz)
    pebble.rotation.y=t*21
    pebble.visible=elapsed>=0&&i<count
    spray.visible=i>0&&i<=count
    if(spray.visible){
      const x=initial+dx*i,z=dz*i
      spray.position.set(x,-.136,z)
      for(let j=0;j<a.count;j++){
        const r=f*(.19+(j%7)*.082)
        a.setXYZ(j,Math.sin(j*2.4)*r,f*(.6+(j%10)*.165-2.56*f),Math.cos(j*2.4)*r)
      }
      a.needsUpdate=true
      spray.material.opacity=1-f
      u.impact.value.set(x,z,f*.75,1-f*f)
    }else u.impact.value.w=0
    return pebble.position
  }
}

export async function createMemories() {
  const loader=new T.TextureLoader()
  const [data,air,lodge,peaks,trees,rock,partner,shore,pine,handset]=await Promise.all([
    loadPilot(),loadAirframe(),highlandModel('lodge'),
    loader.loadAsync('assets/summits.webp'),loader.loadAsync('assets/forest.webp'),loader.loadAsync('assets/rock.webp'), highlandModel('mira'),bankModel().catch(()=>null),loadPine().catch(()=>null),highlandModel('handset')
  ])
  for(const img of [peaks,trees,rock])img.colorSpace=T.SRGBColorSpace
  peaks.wrapS=T.MirroredRepeatWrapping
  rock.wrapS=rock.wrapT=T.RepeatWrapping
  rock.anisotropy=8
  rock.repeat.set(21,10)
  const scene=new T.Scene(),rand=rng(937)
  scene.background=new T.Color(0x819bb0)
  scene.fog=new T.FogExp2(0xe7c59b,.023)
  const sun=add(scene,new T.DirectionalLight(0xffbc7b,4.7),3,3.1,10)
  const side=add(scene,new T.DirectionalLight(0xffdfc6,1.35),-5,4,-3)
  const sky=add(scene,new T.HemisphereLight(0xc4dcff,0xc7af94,1.36))
  const u=estuary(scene,peaks,rock,trees,rand)
  memoryShore(scene,shore)
  const wind=grove(scene,pine,shore)
  const weather=flood(scene,lodge,air,rand,rock,shore)
  const skip=skipping(scene,u)
  const {hero,mira,hb,mb,hand,fly,loose,eyelids}=memoryActors(scene,data,rand,partner)
  const handsetGrip=add(hb[1],new T.Group())
  const phone=shape(handsetGrip,handset.geometry,handset.material,.108,.018,.029)
  phone.scale.set(.177,.229,.2)
  phone.rotation.set(-.13,pi,-.06)
  const shadows=[]
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d'),f=ctx.createRadialGradient(64,64,0,64,64,63)
  f.addColorStop(0,'#0c0b09ee');f.addColorStop(1,'#11100a00');ctx.fillStyle=f;ctx.fillRect(0,0,128,128)
  const stain=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false})
  for(let x of [.53,-.53]){
    const o=shape(scene,new T.PlaneGeometry(1.44,2.6),stain,x,.037,-.9)
    o.rotation.x=-pi/2;shadows.push(o)
  }
  return function shot(kind,t,camera,jaw=0){
    if(kind==='village')t-=15
    const river=kind==='river', today=!river&&t>=presentDay, storm=!river&&!today
    eyelids.value=storm?smooth((t-14.42)/1.26):0
    const lightning=storm&&(Math.abs(t+10.68)<.07||Math.abs(t-2.8)<.09||Math.abs(t-12.41)<.08)
    u.storm.value=storm?1:today?.35:0
    u.clock.value=t
    wind.set(t,0,storm?1:0)
    scene.fog.color.set(storm?0x7795ad:today?0xcbdddf:0xe7c59b)
    scene.fog.density=storm?.052:.023
    sun.color.set(storm?0xb0d4ff:0xffbc7b)
    sun.intensity=storm?(lightning?5.2:t<0?1.13:.73):4.86
    side.intensity=storm?.31:1.48
    sky.intensity=storm?(lightning?3.9:t<0?1.15:.86):1.42
    weather(kind,t)
    skip(river?t:0,t>9)
    shadows[1].visible=mira.mesh.visible=river||t<rescueArrival
    hand.visible=!river&&t>=scarfCut
    phone.visible=storm&&t>=9.68&&t<rescueArrival
    hero.mesh.position.set(.53,0,-.23);mira.mesh.position.set(-.53,0,-.18)
    hero.mesh.rotation.set(0,river?-.23:today?2.72:-.46,0)
    mira.mesh.rotation.set(0,.26,0)
    for(let i=0;i<2;i++){
      shadows[i].position.set(i?-.53:.53,.037,-.9)
      shadows[i].scale.set(1,1,1)
    }
    for(const b of [hb,mb])for(const i of [4,5,7,9,10,12])b[i].rotation.set(0,0,0)
    hero.pose(t,0,0);mira.pose(t,0,0)
    mira.jaw.value=river||t<2.8?jaw:0
    mira.smile.value=river?1.03*Math.cos((t-4)*1.22)-.2*jaw+.15*Math.sin(4.7*t):-2.25
    fly(t,storm?.02+.035*Math.sin(t*1.89):.29+.13*Math.sin(t*1.89));loose(t,.27)
    const shotCam=(x,y,z,tx,ty,tz,fov)=>{
      camera.position.set(x,y,z)
      camera.near=.047;camera.far=250;camera.fov=fov
      camera.lookAt(tx,ty,tz)
      camera.updateProjectionMatrix()
    }
    const throwPose=(bones,start,sign)=>{
      const pull=smooth((t-start+1.06)/.84)-smooth((t-start+.19)/.26)
      const toss=smooth((t-start+.24)/.33)-smooth((t-start-.07)/.82)
      const limb=sign>0?11:6
      bones[1].rotation.y+=sign*(-.38*pull+.31*toss)
      bones[1].rotation.x+=.18*(pull+toss)
      bones[limb].rotation.set(.37*pull-1.16*toss,-sign*.31*toss,sign*(.59*pull+.26*toss-.09))
      bones[limb+1].rotation.set(-.16-.45*pull-.18*toss,0,0)
    }
    if(river){
      throwPose(hb,4.65,1);throwPose(mb,13.57,-1)
      const turn=smooth((t-2.15)/.94)-smooth((t-4.15)/.6)+smooth((t-7.15)/.85)-smooth((t-11.56)/1.2)+smooth((t-16)/.72)
      mb[2].rotation.y=mb[2].rotation.y*(1-turn)+turn*(.91+.023*Math.sin(t*4))
      mb[1].rotation.y+=turn*.427
      hb[1].rotation.y-=turn*.36
      hb[2].rotation.y=hb[2].rotation.y*(1-turn)-turn*(.93+.034*Math.cos(t*4))
      hb[2].rotation.x+=turn*.165+.06*Math.sin(t*3)
      mb[2].rotation.x-=turn*(.105+.034*Math.sin(t*5))-.03*jaw
      mb[2].rotation.z=.083*turn
      // Glance at the stone, meet his eyes and then look downriver.
      const glance=smooth((t-10.17)/.52)-smooth((t-10.7)/.49)
      mb[2].rotation.x+=glance*.51+.08*Math.sin(6*t)*jaw
      mb[2].rotation.y-=glance*.18
      mb[2].rotation.z+=.115*Math.sin(4*t)*jaw
      const point=smooth((t-9.5)/1.3)-smooth((t-11.88)/1.2)
      const laugh=smooth((t-16.45)/.38)-smooth((t-16.86)/.92)
      mb[11].rotation.x-=.58*point+.23*laugh
      mb[11].rotation.z+=.16*point
      mb[12].rotation.x-=.65*point+.42*laugh
      mb[1].rotation.x+=.105*laugh
      hb[6].rotation.x-=.21*turn
      hb[7].rotation.x-=.38*turn
      hb[1].rotation.z=.041*turn
      if(t>=2.41&&t<4.25)shotCam(1.26-.11*(t-2.41),1.55,.66,-.49,1.438,-.15,21)
      else if(t<4.84)shotCam(-2.22+t*.24,1.61+t*.055,-6.48+t*.45,0,1.36,1.4,40)
      else if(t<7.17||t>=13.8&&t<16.41){
        const elapsed=t<9?t-4.65:t-13.57
        const z=clamp(3.22+(elapsed-(t<9?.47:.46))*4.3,2.5,t<9?3.49:6.66)
        shotCam(-3.1,.67,z-2.05,.35,.075,z,27)
      }else if(t<10.48)shotCam(-1.91+.16*(t-7),1.52,-.95,.25,1.47,-.2,28)
      else if(t<12.3)shotCam(1.62-.24*(t-10.48),1.49,.52,-.35,1.36,-.16,26)
      else if(t<13.8)shotCam(1.66-(t-10)*.155,1.51,-2.87,-.46,1.33,.15,33)
      else shotCam(-.12+.075*(t-16),1.46,2.59+.21*(t-16),0,1.394,-.2,29)
    } else {
      if(t<0){
        directFall(t+15,hero,mira,hb,mb,shadows,shotCam)
      }else if(t<rescueArrival){
        // He kneels beside her and raises the phone as the road disappears.
        hero.mesh.position.set(.275,-.415,-.32)
        hero.pose(t,0,0,.98,.08)
        hb[1].rotation.x=.3+.015*Math.sin(t*4)
        const settle=smooth((t-14.85)/2.58)
        const lower=smooth((t-15.69)/2.03)
        hb[2].rotation.x=.24-.11*smooth((t-10)/3)+.21*settle
        hb[2].rotation.y=-.37+.46*smooth((t-9)/3)-.39*settle
        hb[2].rotation.z=.126*settle
        mira.mesh.position.set(-.316,-.36-.038*settle,-.29)
        mira.pose(t,0,0,.98)
        mira.mesh.rotation.y=.09
        const fall=smooth((t-5.2)/1.56)
        mb[1].rotation.set(.156+.089*fall+.084*settle,0,-.16-.33*fall-.098*settle)
        mb[2].rotation.set(.58-.27*fall-.144*settle,.17-.24*settle,-.19*fall-.196*settle)
        const catchHer=smooth((t-5.16)/1.03)
        hb[6].rotation.set(.33,.03,-1.01-.69*catchHer)
        hb[7].rotation.set(-.79,-.16,-.31+catchHer*.83)
        hb[1].rotation.z=.047*catchHer
        hero.mesh.position.x-=.038*catchHer
        mb[6].rotation.x=-.15
        mb[7].rotation.x=-.42
        // Keep the left hand on Mira's sleeve while she leans into his shoulder.
        // Solve the reach in the chest frame so both actors can still breathe.
        const support=mb[6].localToWorld(vec(-.046,-.056,.098))
        const grip=hb[1].worldToLocal(support).sub(hb[6].position)
        const palmL=vec(-.049,-.298,.043),arm=hb[7].position
        const axis=grip.clone().normalize()
        const reach=(grip.lengthSq()+arm.lengthSq()-palmL.lengthSq())/(2*grip.length())
        const pole=vec(-.7,.24,-1)
        pole.addScaledVector(axis,-pole.dot(axis)).normalize()
          .multiplyScalar(Math.sqrt(Math.max(0,arm.lengthSq()-reach*reach))).addScaledVector(axis,reach)
        const liftArm=new T.Quaternion().setFromUnitVectors(arm.clone().normalize(),pole.clone().normalize())
        const contact=smooth((t-5.32)/.92)
        hb[6].quaternion.slerp(liftArm,contact)
        hb[7].quaternion.slerp(new T.Quaternion().setFromUnitVectors(palmL.normalize(),grip.sub(pole).applyQuaternion(liftArm.invert()).normalize()),contact)
        const call=smooth((t-9.05)/.86)
        const shoulder=hb[11],elbow=hb[12],rest=elbow.position.clone()
        // Rotate the handset and its grasp together. Leave the ear in an arc
        // before letting the elbow drop and the forearm settle by his knee.
        handsetGrip.position.copy(hb[2].position).lerp(vec(.132,.046,.276),lower)
        handsetGrip.position.x+=.084*Math.sin(lower*pi)
        handsetGrip.quaternion.copy(hb[2].quaternion).slerp(new T.Quaternion().setFromEuler(new T.Euler(-.48,.26,-.17)),lower)
        const ear=vec(.146,.079,.021).applyQuaternion(handsetGrip.quaternion).add(handsetGrip.position).sub(shoulder.position)
        const dir=ear.clone().normalize(),palm=vec(.086,-.33,.05)
        const along=(ear.lengthSq()+rest.lengthSq()-palm.lengthSq())/(2*ear.length())
        const bend=vec(.39-.11*lower,-.21-.92*lower,.99-1.76*lower)
        bend.addScaledVector(dir,-bend.dot(dir)).normalize()
          .multiplyScalar(Math.sqrt(Math.max(0,rest.lengthSq()-along*along))).addScaledVector(dir,along)
        const q=new T.Quaternion().setFromUnitVectors(rest.normalize(),bend.clone().normalize())
        shoulder.quaternion.slerp(q,call)
        elbow.quaternion.slerp(new T.Quaternion().setFromUnitVectors(palm.normalize(),ear.sub(bend).applyQuaternion(q.invert()).normalize()),call)
        const fingerBase=handsetGrip.worldToLocal(elbow.localToWorld(vec(.049,-.278,.02)))
        phone.position.set(.108,.018,.029).lerp(fingerBase.sub(vec(.038,.053,.022)),smooth(lower/.31))
        if(t<3.16)shotCam(1.93+t*.52,3.8-.17*t,-2.71+1.17*t,7,1.52,14.2,46)
        else if(t<4.87)shotCam(-2.36+.22*(t-3),2.05,-3.67+.34*(t-3),1.39,1.24,2.11,41)
        else if(t<9)shotCam(-1.21+.23*(t-5),1.42,2.18-.13*(t-5),-.044,1.043,-.12,22)
        else shotCam(1.62-.13*(t-9),1.52,1.86+.07*(t-9),.058,1.113-.145*settle,-.129,20)
      }else if(t<scarfCut){
        hb[2].rotation.x=-.23
        shotCam(1.74,.95,-2.06,-3.4,10-3.58*(t-rescueArrival)/(scarfCut-rescueArrival),19,36)
      }else if(!today){
        hero.mesh.rotation.y=1.96
        hb[2].rotation.x=.38
        hb[11].rotation.x=-.17;hb[12].rotation.x=-.29
        shotCam(2.32-.11*(t-scarfCut),1.19,-1.74,.73,.68,-.73,24)
      }else{
        const now=t-presentDay
        hero.mesh.rotation.y=.087+2.63*smooth(now/3.62)
        hb[2].rotation.x=.21-.31*smooth(now/2.4)
        hb[2].rotation.y=.39*smooth(now/3)
        shotCam(-1.08-.28*now,1.49,.96+.66*now,1.01,1.37,-1.09,36)
      }
    }
    return scene
  }
}
