import * as T from './three.module.min.js'
import { Batch, rng } from './scene.js'
import { highlandModel, mountainLodges, bankModel } from './highlands.js'
import { roadShore } from './rivershelf.js'
import { undergrowth, treeShelf } from './woodland.js'

const {sin, cos, hypot, abs, PI} = Math
const smooth = T.MathUtils.smoothstep
// The centreline is integrated at one metre intervals so speed, skid marks,
// milestones, tree placement and the river memory all use the same odometer.
const turns = [
  [30,0],[118,.49],[202,-.24],[273,-.32],[394,.31],[456,-.13],
  [496,0],[576,0],[671,.27],[805,.27],[897,-.36],[964,-.4],[1069,.16],[1138,0]
]
function heading(s) {
  let i=1
  while(i<turns.length-1 && s>turns[i][0]) i++
  const [start,a]=turns[i-1], [end,b]=turns[i]
  return a+(b-a)*smooth(s,start,end)
}
const X=[0], Z=[0]
for(let i=0;i<1350;i++){
  const a=heading(i+.5)
  X.push(X[i]+sin(a)); Z.push(Z[i]-cos(a))
}
function elevation(s){
  return 18-10*smooth(s,36,202)+4*smooth(s,202,320)-7.8*smooth(s,320,504)
    +2.1*smooth(s,566,675)+8*smooth(s,810,972)-5.3*smooth(s,972,1126)
}
export function roadAt(s,lateral=0) {
  const i=Math.min(1349,Math.max(0,Math.floor(s)))
  const yaw=heading(s), y=elevation(s)
  return {
    x:X[i]+(X[i+1]-X[i])*(s-i)+lateral*cos(yaw),
    y,z:Z[i]+(Z[i+1]-Z[i])*(s-i)+lateral*sin(yaw),
    yaw,slope: Math.atan((elevation(s+.2)-elevation(s-.2))/.4)
  }
}
function profile(s,side,x,z){
  const y=elevation(s), w=abs(side)
  const fine=sin(.41*x+.62*z)*cos(.73*x-.37*z)+.43*sin(x*2+z*.53)
  const cut=sin(x*.14+z*.075)+sin(.042*x-.12*z)*.58+fine*.27
  const folds=cos(x*.027+z*.015)*sin(z*.032-x*.019)+.45*sin(x*.057+z*.033)
  const rock=sin(x*.01+z*.007)+cos(x*.006-z*.014)+.35*folds
  // The river changes sides under the crossing. Its far bank lifts back
  // into pastures, then into a wall of slate.
  const right=s<740?1:-1
  const riverDistance=side*right
  const hamlet=smooth(s,1040,1100)
  const base=1-smooth(s,31,66)
  const bay=1-smooth(abs(s-540),32,49)
  const riverBank=Math.max(11+6*bay,18+9*base+30*hamlet+6*sin(s*.031)+3*sin(.11*s))
  const crossing=1-smooth(abs(s-740),49,76)
  const farWidth=145+folds*27+24*cos(.022*z)
  const ledge=5.2+base*30+hamlet*30+(side>0?7*bay:0)
  const hill=smooth(w,ledge,ledge+16)
  const foundation=y-.065 + smooth(w,ledge-.5,ledge+2)*(.24*cut-.17)
  const bank=foundation+hill*(.82*cut+.45*folds)
  const bluff=hill*(6+3*folds+1.4*cut)*(1+cos(.037*s))
  const mountain=smooth(w,55,185)*(52+27*rock+7*folds+4*cut)+smooth(w,145,440)*(99+53*rock)
  const edge=smooth(riverDistance,riverBank-5,riverBank+9)
  const river=Math.max(edge,crossing)
  const opposite=smooth(riverDistance,farWidth-24,farWidth+62)
  const heights=bank + bluff + mountain
  const shore=bank-1.5*hill
  const hillside=riverDistance<0 ? heights : shore
  const bottom=-5+1.9*cut
  const bed=hillside+(bottom-hillside)*river
  // A broken terrace of alluvial fan below the slate, rather than a sheer
  // wall straight out of the water. Keeps a shelf for the far cedar stands.
  const shelf=smooth(riverDistance,farWidth-36,farWidth+10)*(9+3*folds+1.9*cut)
  return bed+shelf*(1-opposite)+ (heights-bed)*opposite*opposite
}
export function groundAt(x,z) {
  // Project to the nearest road section. This function is also used by
  // understory instances instead of raycasting against the entire valley.
  let lo=0,hi=1350
  while(hi-lo>1) { const m=(lo+hi)>>1; if(Z[m]>z)lo=m;else hi=m }
  const first=lo+(z-Z[lo])/(Z[hi]-Z[lo])
  let s=first
  for(let i=0;i<3;i++){
    const p=roadAt(s)
    s+=sin(p.yaw)*(x-p.x)-cos(p.yaw)*(z-p.z)
  }
  const blend=smooth(abs(x-X[lo]),20,54)
  s+=(first-s)*blend
  const p=roadAt(s)
  return profile(s,(x-p.x)*cos(p.yaw)+(z-p.z)*sin(p.yaw),x,z)
}

function surface(scene,columns,start,end,step,build,material){
  const a=[],uv=[],ix=[]
  const n=columns.length
  for(let s=start;s<=end;s+=step)for(let j=0;j<n;j++){
    const [x,y,z,u,v]=build(s,columns[j])
    const i=a.length/3
    a.push(x,y,z);uv.push(u,v)
    if(j&&s!==start)ix.push(i-n-1,i-n,i,i-n-1,i,i-1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(a,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(ix);geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,material)
  mesh.receiveShadow=true
  scene.add(mesh)
  return mesh
}

function terrain(scene,turf,stone){
  const mat=new T.MeshPhongMaterial({shininess:6,specular:0x172025})
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{turf:{value:turf},stone:{value:stone}})
    s.vertexShader='varying vec3 bed,bedNormal;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nbed=position;bedNormal=normal;')
    s.fragmentShader='varying vec3 bed,bedNormal;uniform sampler2D turf,stone;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec3 axis=abs(normalize(bedNormal));
      vec2 p=bed.xz;
      vec3 mottling=texture2D(turf,p*.019).rgb;
      vec3 grass=texture2D(turf,p*.16).rgb;
      vec2 uplift=vec2(p.y+.37*p.x,bed.y+.24*p.y-.37*p.x);
      vec3 cliff=texture2D(stone,uplift*.051+.28*mottling.rg).rgb;
      vec3 strata=texture2D(stone,vec2(p.x+p.y*.45,bed.y-.3*p.y)*.013).rgb;
      cliff=mix(cliff,texture2D(stone,vec2(p.x,bed.y)*.077-.01*p).rgb,smoothstep(.14,.8,axis.z)*.67);
      vec3 path=texture2D(stone,p*.37).rgb;
      grass*=vec3(.37,.55,.41)*(.67+4.5*mottling.g);
      cliff*=vec3(.58,.63,.69)*(.40+1.85*path.r+5.2*strata.g);
      float scree=smoothstep(.24,.78,1.-axis.y+.4*path.r+.006*bed.y-.53*mottling.g);
      vec3 dirt=mix(grass,cliff,scree);
      float margin=(1.-smoothstep(4.67,5.72,abs(vRoad.x)-1.24*mottling.r))+(1.-smoothstep(.1,2.4,bed.y));
      float turnout=smoothstep(503.,521.,vRoad.y)*(1.-smoothstep(562.,576.,vRoad.y))*step(0.,vRoad.x);
      margin+=turnout*(1.-smoothstep(11.,13.6,vRoad.x-3.*mottling.r));
      vec3 soil=mix(dirt,path*vec3(.64,.59,.5),clamp(margin,0.,1.));
      if(vRoad.y>1196. && vRoad.y<1212.){
        vec2 d=vRoad.xy-vec2(6.37,1203.31);
        vec2 pile=vRoad.xy-vec2(6.88,1207.31);
        soil*=.41+.59*smoothstep(.16,1.21,length(max(abs(d)-vec2(.51,.96),0.)));
        soil*=.33+.67*smoothstep(.09,.87,length(max(abs(pile)-vec2(.43,1.26),0.)));
      }
      float snow=smoothstep(122.,185.,bed.y+87.*strata.g+52.*axis.y-27.);
      soil=mix(soil,vec3(.64,.77,.89)*(.55+2.1*strata.r),snow);
      soil*=.52+.48*smoothstep(.15,1.45,bed.y+.39*mottling.g);
      vec3 mist=vec3(.27,.38,.42);
      diffuseColor.rgb=mix(soil,mist,.36*smoothstep(40.,215.,distance(cameraPosition,bed))*(1.-smoothstep(3.,45.,bed.y+28.*strata.r)));
    `)
    s.vertexShader='varying vec2 vRoad;\n'+s.vertexShader.replace('bed=position;', 'vRoad=uv;bed=position;')
    s.fragmentShader='varying vec2 vRoad;\n'+s.fragmentShader
  }
  const cols=[0,3,4,4.5,4.9]
  for(let x=5;x<=24;x+=1)cols.push(x)
  for(let x=26;x<=60;x+=2)cols.push(x)
  for(let x=65;x<=200;x+=5)cols.push(x)
  cols.push(220,250,290,336,394,466,560,716)
  cols.unshift(...cols.slice(1).map(x=>-x).reverse())
  surface(scene,cols,-118,1390,2,(s,l)=>{
    const p=roadAt(s,l),c=roadAt(s)
    const z=p.z+(c.z-p.z)*smooth(abs(l),15,57)
    return [p.x,groundAt(p.x,z),z,l,s]
  },mat)
}

// The wet film and stream share one half-resolution reflection atlas.
// Clip below the local tangent to suppress the underside of the roadway.
function mirror(scene,air){
  const view=new T.Matrix4(),target=new T.WebGLRenderTarget(480,270)
  const lens=new T.PerspectiveCamera(),normal=new T.Vector3(),dir=new T.Vector3()
  const cut=new T.Plane(), clip=new T.Vector4(),q=new T.Vector4()
  const uniforms={reflected:{value:target.texture},projection:{value:view},weather:{value:air}}
  let busy=false, previous=-9
  const enabled=(navigator.deviceMemory||8)>=6 && (navigator.hardwareConcurrency||8)>=4
  scene.onBeforeRender=(r,sc,camera)=>{
    if(busy||!enabled||!camera.isPerspectiveCamera||camera.isCubeCamera)return
    if(air.x>=previous && air.x-previous<.045)return
    previous=air.x
    const p=roadAt(air.y)
    const water=abs(air.y-540)<3
    const pitch=water?0:p.slope
    normal.set(-sin(p.yaw)*sin(pitch),cos(pitch),cos(p.yaw)*sin(pitch))
    cut.setFromNormalAndCoplanarPoint(normal,new T.Vector3(p.x,water?0:p.y,p.z))
    const h=cut.distanceToPoint(camera.position)
    if(h<.14)return
    lens.position.copy(camera.position).addScaledVector(normal,-2*h)
    camera.getWorldDirection(dir).reflect(normal)
    lens.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(normal)
    lens.lookAt(dir.add(lens.position))
    lens.updateMatrixWorld()
    lens.projectionMatrix.copy(camera.projectionMatrix)
    const m=lens.projectionMatrix.elements
    m[0]*=.90;m[5]*=.90
    view.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse)
    cut.constant-=.025
    cut.applyMatrix4(lens.matrixWorldInverse)
    clip.set(cut.normal.x,cut.normal.y,cut.normal.z,cut.constant)
    q.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14])
    clip.multiplyScalar(2/clip.dot(q))
    m[2]=clip.x;m[6]=clip.y;m[10]=clip.z+1;m[14]=clip.w
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert()
    const auto=r.shadowMap.autoUpdate,needs=r.shadowMap.needsUpdate,old=r.getRenderTarget()
    busy=true
    try{
      for(const o of skip)o.visible=false
      r.shadowMap.autoUpdate=r.shadowMap.needsUpdate=false
      r.setRenderTarget(target);r.clear();r.render(sc,lens)
    }finally{
      r.setRenderTarget(old)
      r.shadowMap.autoUpdate=auto;r.shadowMap.needsUpdate=needs
      for(const o of skip)o.visible=true
      busy=false
    }
  }
  const skip=[]
  scene.addEventListener('dispose',()=>target.dispose())
  return {uniforms,skip,enabled,target}
}

function pavement(scene,mirror,stone){
  const chassis=scene.userData.chassis??={local:new T.Matrix4(),brake:{value:0}}
  const noise=new Uint8Array(128*128*4),seed=rng(1881)
  for(let i=0;i<noise.length;i++)noise[i]=seed()*256
  const current=new T.DataTexture(noise,128,128)
  current.wrapS=current.wrapT=T.RepeatWrapping
  current.magFilter=T.LinearFilter
  current.minFilter=T.LinearMipmapLinearFilter
  current.generateMipmaps=current.needsUpdate=true
  const road=new T.MeshPhongMaterial({shininess:42,specular:0x374052})
  const water=new T.MeshPhongMaterial({shininess:92,specular:0x8e947a})
  for(const [i,mat] of [road,water].entries()){
    mat.customProgramCacheKey=()=> 'pass'+i
    mat.onBeforeCompile=s=>{
      Object.assign(s.uniforms,mirror.uniforms,{stone:{value:stone},current:{value:current}})
      s.vertexShader='varying vec2 path; varying vec3 world;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\npath=uv;world=position;')
      s.fragmentShader='varying vec2 path; varying vec3 world;uniform vec3 weather; uniform mat4 projection;uniform sampler2D reflected,stone;\n'+s.fragmentShader
      const base=i?`
        float t=weather.x;
        vec2 drift=world.xz-vec2(.13,1.13)*t;
        vec4 swell=texture2D(current,drift*vec2(.057,.143)/128.)-.5;
        vec2 p=drift+1.47*swell.rg;
        vec4 chop=texture2D(current,(p*vec2(.43,1.1)+vec2(.31,.23)*t)/128.)-.5;
        vec4 rip=texture2D(current,((p+.32*chop.xz)*vec2(1.9,5.8)-vec2(.4,.71)*t)/128.)-.5;
        vec2 displacement=(swell.rg+chop.zw+.71*rip.yw)*vec2(.019,.048);
        diffuseColor.rgb=mix(vec3(.018,.062,.073),vec3(.087,.192,.16),clamp(.46+.6*swell.z+.53*chop.g+.33*rip.x,0.,1.));
        diffuseColor.rgb+=.22*smoothstep(.54,.94,rip.z+chop.x+.48*swell.w);
        float wet=.33+.27*swell.x+.12*chop.g;
      `:`
        float d=abs(path.x);
        float n=texture2D(stone,path*vec2(.125,.09)).r;
        float grit=texture2D(stone,path*.66).g;
        float clouds=texture2D(stone,path*vec2(.04,.033)).r;
        float sheen=smoothstep(.125,.27,n+.61*clouds+.025*weather.z);
        float wheels=1.-smoothstep(.04,.35,abs(abs(d-2.1)-.78));
        vec2 displacement=vec2(n-grit,grit-clouds)*.014;
        float worn=mix(.51,1.,smoothstep(.02,.21,grit));
        float band=1.-smoothstep(.044,.094,abs(d-4.16)+.018*grit);
        float dash=(1.-smoothstep(.044,.085,d))*(1.-smoothstep(1.29,1.36,abs(mod(path.y,8.5)-4.25)));
        float divide=smoothstep(29.,46.,path.y)*(1.-smoothstep(1088.,1121.,path.y));
        float bay=smoothstep(505.,518.,path.y)*(1.-smoothstep(559.,573.,path.y))*step(0.,path.x);
        float line=max(band*(1.-bay),dash)*divide*worn;
        diffuseColor.rgb=vec3(.060,.062,.063)*(.55+1.1*n+1.6*grit+.38*clouds-.11*wheels);
        diffuseColor.rgb*=1.-.34*sheen-.12*weather.z;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.62,.49),line);
        float edge=smoothstep(3.93,4.68,d+.24*n)*(1.-bay)*divide;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.12,.07)*(.36+3.3*grit),edge*.75*(1.-line));
        float wet=(.076+sheen*(.35+.18*weather.z))*(1.-.42*line)*(1.-smoothstep(19.,49.,distance(cameraPosition,world)))*(1.-edge*.57);
      `
      s.fragmentShader='uniform sampler2D current;\n'+s.fragmentShader.replace('#include <map_fragment>',base)
      if(mirror.enabled)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
        vec4 ref=projection*vec4(world,1.);
        vec2 uvMirror=ref.xy/max(.001,ref.w)*.5+.5+displacement;
        float limit=min(min(uvMirror.x,1.-uvMirror.x),min(uvMirror.y,1.-uvMirror.y));
        float strength=wet*smoothstep(0.,.08,limit);
        outgoingLight=mix(outgoingLight,texture2D(reflected,clamp(uvMirror,0.,1.)).rgb*vec3(.80,.88,.91),strength);
        #include <opaque_fragment>
      `)
      if(!i){
        Object.assign(s.uniforms,{localCar:{value:chassis.local},tail:chassis.brake})
        s.fragmentShader='uniform mat4 localCar; uniform float tail;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
          vec2 car=(localCar*vec4(world,1.)).xz;
          car.x=abs(car.x);
          if(car.x<2.4 && abs(car.y)<6.){
            vec2 tread=vec2(car.x-.807,abs(car.y+.10)-1.353);
            float tire=1.-smoothstep(.37,1.09,length(tread/vec2(.47,.81)));
            float underside=1.-smoothstep(.06,.97,length(max(vec2(0.),abs(car)-vec2(.60,1.66))));
            outgoingLight*=mix(1.-.67*underside,.029,tire);
            vec2 reflection=(car-vec2(.82,3.24)-displacement*41.)/vec2(.57,1.46);
            outgoingLight+=vec3(.32,.018,.009)*exp(-dot(reflection,reflection))*(.23+.75*tail)*(.29+wet)*(1.-tire);
          }
          #include <opaque_fragment>
        `)
      }
    }
  }
  const apron=(s)=>1-smooth(s,24,37)
  const pullout=(s)=>smooth(s,504,519)*(1-smooth(s,560,574))
  const paving=surface(scene,[-1,0,1],-90,1350,1,(s,l)=>{
    const d=l*(4.65+apron(s)*(l<0?10:4)+(l>0?6*pullout(s):0))
    const p=roadAt(s,d)
    return [p.x,p.y,p.z,d,s]
  },road)
  paving.material.polygonOffset=true
  paving.material.polygonOffsetFactor=-1
  paving.material.polygonOffsetUnits=-1
  const stream=surface(scene,Array.from({length:81},(_,i)=>i-40),-240,1660,18,(s,l)=>[l*16,0,-s,0,0],water)
  mirror.skip.push(stream,paving)
  paving.addEventListener('removed',()=>mirror.target.dispose())
}

const stoneGrey=0x786f61, steel=0x505d60, white=0xeee8d2, ebony=0x262928, vermilion=0xb63a24, amber=0xffb93a
function point(s,l,h=0){
  const p=roadAt(s,l)
  return [p.x,p.y+h,p.z]
}
function box(b,c,s,l,h,w,y,d,a=0){
  const p=roadAt(s,l)
  b.box(c,p.x,p.y+h,p.z,w,y,d,[p.slope,-p.yaw+a,0,'YXZ'])
}
function signs(scene){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=1024
  const ctx=canvas.getContext('2d')
  const rows=['KORA    /    AIR RESCUE','TAL    ·    1 KM','RIVER BEND','TAL BRIDGE','TAL   /   2,680 m']
  for(const [i,label] of rows.entries()){
    const y=i*200
    ctx.fillStyle=i===0?'#ad391b':'#155246'
    ctx.fillRect(0,y,1024,200)
    ctx.strokeStyle=ctx.fillStyle='#f5efd4'
    ctx.lineWidth=5;ctx.strokeRect(12,y+12,1000,176)
    ctx.textBaseline='middle';ctx.textAlign='center';ctx.font='800 103px sans-serif'
    ctx.fillText(label,512,y+105,930)
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const material=new T.MeshLambertMaterial({map})
  return (i,s,l,h,angle=0)=>{
    const geom=new T.PlaneGeometry(3.9,.76),uv=geom.attributes.uv
    for(let k=0;k<4;k++)uv.setY(k,1-(200*(i+1-uv.getY(k)))/1024)
    const sign=new T.Mesh(geom,material),p=roadAt(s,l)
    sign.position.set(p.x,p.y+h,p.z);sign.rotation.y=angle-p.yaw
    scene.add(sign)
  }
}

function dressing(scene,stone){
  const vanes=signs(scene)
  const b=new Batch(), random=rng(7663)
  // Rescue station. The off-duty pilot walks away from this apron.
  box(b,0x37454a,0,-24,4.5,20,9,30)
  box(b,0x222a2e,0,-14,3.6,.16,7.2,22)
  for(let i=0;i<32;i++)box(b,i%3===0?0x536263:0x495554,0,-13.9,.12+.218*i,.17,.2,21)
  box(b,vermilion,0,-13.85,8,.52,1.28,30.4)
  box(b,0x6d7c80,0,-24,9,21,.4,31)
  vanes(0,0,-13.53,8,PI/2)
  for(let j=-2;j<=2;j++){
    box(b,steel,6*j,-13.64,7.28,.52,.18,1.64)
    box(b,white,6*j,-13.64,7.17,.49,.07,1.57)
    box(b,amber,j*4,7,.55,.2,1.1,.2)
    box(b,ebony,j*4,7,.78,.21,.28,.21)
  }
  for(const [i,s,l] of [[1,46,7],[2,484,7],[3,660,-7],[4,1038,7]]){
    vanes(i,s,l,2.65)
    box(b,ebony,s+.1,l,2.65,3.98,.84,.13)
    for(const k of [-1,1])box(b,steel,s+.1,l+k*1.29,.66,.12,3.75,.12)
  }
  // Curve markers and reflective steel guard rail. Leave a clear opening
  // towards the river, and use heavyweight trusses at the crossing.
  for(let origin=32;origin<1270;origin+=160){
    const batch=new Batch()
    for(let s=origin;s<origin+160;s+=4){
      for(const side of [-1,1]){
        if(side>0&&s>=504&&s<=576)continue
        const l=side*4.96
        if(s%16===0&&s<1040){
          box(batch,white,s,l,-.05,.134,1.96,.13)
          box(batch,ebony,s,l,.78,.14,.24,.14)
          box(batch,side>0?amber:white,s,l,.78,.085,.126,.153)
        }
        const bridge=s>=664&&s<=812
        if(!bridge&&(side<0&&s<736||side>0&&s>=736||s>1040))continue
        const rail=bridge?vermilion:steel
        const a=side*4.64
        box(batch,steel,s,a,-.22,.163,2.1,.18)
        for(const h of [.56,.74]){
          batch.rod(rail,point(s,a,h),point(s+4,a,h),.092)
        }
        box(batch,white,s,a,.81,.12,.08,.165)
        if(bridge){
          box(batch,stoneGrey,s+2,0,-.54,9.62,1.04,4.2)
          box(batch,vermilion,s+2,a,-.51,.39,.81,4.25)
          if(s%32===0)box(batch,stoneGrey,s,a*.69,-5,2,9,3)
          if(s>=680&&s<800){
            const height=1.3+3.6*sin(PI*(s-680)/120)
            const next=1.3+3.6*sin(PI*(s-676)/120)
            batch.rod(rail,point(s,a,height),point(s+4,a,next),.17)
            box(batch,0x7a3020,s,a,height,.38,.42,.36)
            box(batch,0x923921,s,a,.67,.27,.49,.43)
            box(batch,white,s,a-side*.144,.68,.03,.128,.25)
            batch.rod(rail,point(s,a,s%8?height:.7),point(s+4,a,s%8?.7:next),.13)
            if(s%8===0)box(batch,rail,s,a,height/2,.21,height,.24)
          }
        }
      }
      if(s%20===0&&s<460){
        const dy=heading(s+12)-heading(s-12)
        if(abs(dy)>.13){
          const side=dy>0?-1:1,l=side*5.55
          box(batch,steel,s,l,.4,.08,2.2,.09)
          box(batch,ebony,s,l,1.41,.66,.81,.07)
          for(const k of [-1,1]){
            batch.rod(amber,point(s-.06,l-side*.145,1.41),point(s-.06,l+side*.114,1.41+k*.314),.074)
          }
        }
      }
    }
    const rail=batch.finish(scene,true)
    rail.material.onBeforeCompile=shader=>{
      shader.uniforms.grain={value:stone}
      shader.vertexShader='varying vec3 steel;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsteel=position;')
      shader.fragmentShader='varying vec3 steel; uniform sampler2D grain;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 p=vec2(steel.x*.19+steel.z*.23,steel.y*.49);
        diffuseColor.rgb*=.6+2.55*texture2D(grain,p).g+1.55*texture2D(grain,p*5.).r;
      `)
    }
    rail.castShadow=true
  }
  // Roadside boulders and talus. Compress vertical faces into tilted strata.
  const geo=new T.DodecahedronGeometry(1,0)
  const mat=new T.MeshPhongMaterial({map:stone,color:0xe9e3da,flatShading:true,shininess:6,specular:0x23221e})
  const cliff=new T.InstancedMesh(geo,mat,760),m=new T.Object3D()
  for(let i=0;i<760;i++){
    const s=i<490?55+random()*577:835+random()*195
    const wide=1+random()**2*6
    const side=(s>740?1:-1)*(7.5+wide*1.6+random()*16)
    const {x,z}=roadAt(s,side),h=groundAt(x,z)
    m.position.set(x,h-.23*wide,z)
    m.rotation.set(random()*1.1,random()*1.2,.4*random())
    m.scale.set(.43*wide,wide*(.77+random()*.83),.56*wide)
    m.updateMatrix()
    cliff.setMatrixAt(i,m.matrix)
    cliff.setColorAt(i,new T.Color(0xeae3d1).multiplyScalar(.46+random()*.9))
  }
  cliff.castShadow=cliff.receiveShadow=true;scene.add(cliff)
  // Follow the actual water contour to seat small fans of riprap at the
  // foot of the scree. A single low-poly batch, outside the carriageway.
  const shore=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),mat,1280)
  shore.count=0
  for(let i=0;i<160;i++){
    const s=362+random()*395,c=roadAt(s)
    let low=62,high=218
    for(let n=0;n<8;n++){
      const d=(low+high)*.5
      if(groundAt(c.x+d,c.z)>.35)high=d
      else low=d
    }
    const wide=.54+random()**1.8*3.4
    for(let j=0;j<8;j++){
      const w=wide*(.34+random()*.72)
      const x=c.x+low+(random()-.52)*8,z=c.z+(random()-.5)*12
      const y=groundAt(x,z)
      if(y<-w||y>3.6)continue
      m.position.set(x,y-.12*w,z)
      m.rotation.set(.22*random(),PI*random(),random()*.53)
      m.scale.set(w*1.33,w*.61,w)
      m.updateMatrix()
      shore.setMatrixAt(shore.count,m.matrix)
      shore.setColorAt(shore.count++,new T.Color(.68,.67,.61).multiplyScalar(.56+random()*.92))
    }
  }
  scene.add(shore)
  const mesh=b.finish(scene,true)
  mesh.castShadow=mesh.receiveShadow=true
}

// Fill the ledges between exposed rock bands with groups of firs.
function groves(scene,map) {
  map.colorSpace=T.SRGBColorSpace
  const geo=new T.PlaneGeometry(.384,1)
  geo.translate(0,.5,0)
  const uv=geo.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setX(i,.287+uv.getX(i)*.38)
  const m=new T.MeshBasicMaterial({map,alphaTest:.28,alphaToCoverage:true,side:T.DoubleSide})
  const trees=new T.InstancedMesh(geo,m,4600),rnd=rng(721)
  const o=new T.Object3D()
  trees.count=0
  for(let i=0;i<4300;i++){
    const village=i<390
    const s=village?1065+rnd()*273:rnd()*1074
    const l=village?(rnd()<.5?1:-1)*(21+rnd()*56):(s<740?1:-1)*(91+rnd()*158)
    const {x,z}=roadAt(s,l),y=groundAt(x,z)
    if(y<1.25||y>84||Math.abs(groundAt(x+2,z)-y)>3.37)continue
    const h=5+rnd()*13
    o.position.set(x,y-(village?1.08:2.18),z)
    o.scale.set(h*(1.06+rnd()*.57),h,1)
    o.rotation.y=(village?0:-.85)+rnd()*.85
    o.updateMatrix()
    const light=.69+.73*rnd()
    if(!treeShelf(groundAt,x,y,z,!village))continue
    trees.setMatrixAt(trees.count,o.matrix)
    trees.setColorAt(trees.count++,new T.Color(.49,.56,.56).multiplyScalar(light))
  }
  scene.add(trees)
}

function wildflowers(scene){
  const rnd=rng(1121)
  const mat=new T.MeshLambertMaterial({map:undergrowth(rnd),side:T.DoubleSide,alphaTest:.42})
  const cards=new T.PlaneGeometry(1,1)
  cards.translate(0,.5,0)
  const uv=cards.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setX(i,.507+uv.getX(i)*.238)
  const temp=new T.Object3D()
  for(const village of [false,true]){
    const grass=new T.InstancedMesh(cards,mat,village?1850:520)
    grass.receiveShadow=true
    grass.count=0
    const clusters=village?74:21
    for(let i=0;i<clusters;i++){
      const s=village?1050+240*rnd():500+78*rnd()
      const l=village?(rnd()<.5?-1:1)*(6+rnd()**3*8):12.35+rnd()**2*3.7
      for(let j=0;j<24;j++){
        const p=roadAt(s+rnd()*3,l+.94*(rnd()-.5))
        const y=groundAt(p.x,p.z)
        if(y<.1)continue
        temp.position.set(p.x,y-.063,p.z)
        temp.scale.set(.71+.59*rnd(),.23+.56*rnd(),1)
        temp.rotation.y=PI*rnd()
        temp.updateMatrix()
        grass.setMatrixAt(grass.count,temp.matrix)
        grass.setColorAt(grass.count++,new T.Color(.63,.77,.58).multiplyScalar(.71+.47*rnd()))
      }
    }
    scene.add(grass)
  }
}

function teaHouse(scene,b){
  const face=document.createElement('canvas')
  face.width=768;face.height=192
  const c=face.getContext('2d')
  c.fillStyle='#60200f';c.fillRect(0,0,768,192)
  c.fillStyle='#214739';c.fillRect(11,11,746,170)
  c.strokeStyle=c.fillStyle='#ffdc8a'
  c.lineWidth=4;c.strokeRect(21,21,726,150)
  c.font='bold 93px Georgia,serif';c.textAlign='center'
  c.fillText('TAL  TEA  HOUSE',384,130,655)
  const label=new T.CanvasTexture(face)
  label.colorSpace=T.SRGBColorSpace;label.anisotropy=8
  const board=new T.Mesh(new T.PlaneGeometry(3.37,.85),new T.MeshBasicMaterial({map:label}))
  board.position.set(...point(1200,8.19,3.28))
  board.rotation.y=-PI/2
  scene.add(board)
  box(b,0x441d0d,1200,8.29,3.28,.17,.9,3.45)
  for(const s of [1198.54,1201.46])box(b,0x382511,s,8.51,3.61,.68,.08,.08)
  // A tea stall beside the door, and a rack of stacked split timber.
  for(const d of [0,1,2])box(b,0x99603b,1203.31,6.67+.14*d,.466,.124,.071,2.13)
  for(const h of [.77,1.01])box(b,0x8b512d,1203.31,7.04,h,.067,.18,2.13)
  for(const s of [1202.48,1204.14]){
    box(b,0x533221,s,7.02,.49,.108,1.26,.119)
    box(b,0x533221,s,6.64,.18,.108,.54,.119)
  }
  box(b,0x75452b,1203.4,5.88,.67,.64,.073,.92)
  for(const l of [5.62,6.14])for(const s of [1203.03,1203.77])box(b,0x533221,s,l,.26,.07,.83,.07)
  for(const s of [1203.13,1203.57]){
    b.rod(0xe7c79d,point(s,5.91,.71),point(s,5.91,.83),.049,1.32)
    b.rod(0x6b2c0c,point(s,5.91,.829),point(s,5.91,.834),.055)
  }
  for(let j=0;j<4;j++)for(let i=0;i<9-j;i++){
    const s=1206.14+(i+j*.54)*.3,h=.08+j*.236,l=6.48+.12*sin(j*25+i*14)
    b.rod(0x57351e,point(s,l,h),point(s,l+1.03,h),.15)
    b.rod(0xb27648,point(s,l-.012,h),point(s,l,h),.122)
  }
}

async function town(scene,stone){
  const lodge=await highlandModel('lodge').catch(()=>null)
  const add=lodge&&mountainLodges(scene,lodge,28)
  if(add){
    const p=roadAt(1200,13)
    add(p.x,p.y,p.z,11,7.8,8,-PI/2,0)
    const end=roadAt(1280)
    add(end.x,end.y,end.z,15,11,10,0,2)
  }
  const rand=rng(257),b=new Batch()
  teaHouse(scene,b)
  for(const side of [-1,1])for(let k=0;k<15;k++){
    const s=1053+k*15+5*side
    if(side===1&&abs(s-1200)<10)continue
    const l=side*6
    for(let j=0;j<=4;j++){
      const d=s+j*1.66
      box(b,timberColor,d,l,.39,.135,1.19,.131)
      box(b,0x938373,d,l,.97,.161,.075,.157)
    }
    for(const h of [.34,.76])box(b,0x775031,s+3.32,l,h,.09,.12,6.68)
  }
  for(let side of [-1,1])for(let j=0;j<14;j++){
    const s=1070+15*j+5*side
    if(j===9||j===10||(j===8&&side===1)) continue
    const p=roadAt(s,side*(12+rand()*4)),yaw=-side*PI*.5-p.yaw
    const h=5.9+rand()*3.4
    const y=groundAt(p.x,p.z)
    b.box(0x665a4d,p.x,y-1.11,p.z,8.4,2.22,9.4,[0,yaw,0])
    if(add)add(p.x,y,p.z,9.1+rand()*2.2,h,7.7+rand(),yaw+(rand()-.5)*.18,j)
    else{
      const put=(color,a,v,d,w,t,l,q=0)=>b.box(color,p.x+a*cos(yaw)+d*sin(yaw),y+v,p.z+d*cos(yaw)-a*sin(yaw),w,t,l,[q,yaw,0,'YXZ'])
      const finish=[0xcfb98f,0xdfdacf,0xb46346][j%3]
      const roof=[0x37504d,0x703826,0x455264][j%3],timber=0x573b2b
      put(finish,0,h*.5,0,9.68,h,7.3)
      for(let tier=0;tier<9;tier++)put(timber,0,h+.09+tier*.178,0,9.68,.18,7.36-tier*.79)
      for(const side of [-1,1]){
        for(const v of [1.74,h-1.18])for(const z of [-1.94,1.94]){
          put(timber,4.85*side,v,z,.17,1.83,1.52)
          put(0x45616a,4.96*side,v,z,.09,1.61,1.27)
          put(timber,5.03*side,v,z,.09,1.61,.08)
          put(timber,5.03*side,v-.84,z,.15,.15,1.63)
        }
        put(roof,0,h+.75,side*2.2,10.85,.34,4.86,side*.385)
        put(timber,4.85*side,h*.5,0,.22,h,7.4)
        for(const a of [-2,0,2])for(const v of [1.7,h-.9]){
          put(timber,a*1.67,v,side*3.66,1.79,1.7,.13)
          put(rand()<.27?0xffca7d:0x223339,a*1.67,v,side*3.76,1.49,1.41,.08)
          put(timber,a*1.67,v,side*3.84,.09,1.41,.08)
        }
      }
      put(timber,0,h*.48,0,9.9,.35,7.65)
      put(timber,0,1.2,3.9,1.87,2.6,.16)
      for(const a of [-4,-2,2,4])put(timber,a,h*.5,3.93,.16,h,.16)
      put(roof,0,3.15,4.05,9.94,.19,1.84,.13)
    }
  }
  // Prayer flags mark arrival, with clearance for the vehicle camera.
  const flags=[0xb4472d,0xe4ad36,0x365887,0xe9e3c8,0x367456]
  for(let s of [1094,1146,1214]){
    for(const side of [-7,7])box(b,timberColor,s,side,3.2,.16,7.7,.16)
    for(let i=0;i<23;i++){
      const j=14/23, x=-7+i*j,ht=l=>5.43+l*l*.032
      b.rod(ebony,point(s,x,ht(x)),point(s,x+j,ht(x+j)),.022)
      box(b,flags[i%5],s,x+j/2,ht(x+j/2)-.31,j*.91,.62,.038)
    }
  }
  const town=b.finish(scene,true)
  town.material.onBeforeCompile=shader=>{
    shader.uniforms.wood={value:stone}
    shader.vertexShader='varying vec3 board;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nboard=position;')
    shader.fragmentShader='uniform sampler2D wood;varying vec3 board;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 grain=vec2(board.x*.42+board.z*.27,board.y*3.7+.29*board.x);
      diffuseColor.rgb*=.48+4.81*texture2D(wood,grain).r;
    `)
  }
  town.castShadow=town.receiveShadow=true
}
const timberColor=0x614735

export async function buildRoad(scene){
  const loader=new T.TextureLoader()
  const air=new T.Vector3(),plane=mirror(scene,air)
  const [grass,cliff]=await Promise.all(['assets/meadow.webp','assets/escarpment.webp'].map(url=>loader.loadAsync(url)))
  for(const tex of [grass,cliff]){
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.colorSpace=T.SRGBColorSpace
    tex.anisotropy=8
  }
  terrain(scene,grass,cliff)
  wildflowers(scene)
  pavement(scene,plane,cliff)
  dressing(scene,cliff)
  const village=new T.Group()
  scene.add(village)
  const [model]=await Promise.all([bankModel().catch(()=>null),town(village,cliff),
    loader.loadAsync('assets/forest.webp').then(tex=>groves(scene,tex))])
  const shore=roadShore(scene,model,roadAt,groundAt,rng(3425))
  const bed=scene.userData.roadPlane=new T.Vector3()
  return (s,dt,weather)=>{
    air.set(weather.clock,s,weather.rain)
    const p=roadAt(s)
    // The outside of a bend travels farther per metre of centreline.
    bed.set(p.yaw,Math.tan(p.slope),.5*(heading(s+1)-heading(s-1)))
    scene.userData.roadSide=(x,z)=>(x-p.x)*cos(p.yaw)+(z-p.z)*sin(p.yaw)
    village.visible=s>546
    shore(s)
  }
}
