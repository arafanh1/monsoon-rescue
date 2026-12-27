import * as T from './three.module.min.js'
import { clamp, smooth } from './flight.js'

const π=Math.PI
const v=(...p)=>new T.Vector3(...p)
const ramp=(t,a,b)=>smooth((t-a)/(b-a))
const deck=.555

// Build an intact version of the crossing in the same coordinates as its ruins.
// The first pier stays anchored. The four central spans fold into the torrent.
export function bridgeFall(set,shore,rock,grain,Batch,rand){
  const before=new T.Group()
  set.add(before)
  const wood=(batch,x=0,y=0,z=0)=>{
    const mesh=batch.finish(before,true)
    mesh.material.onBeforeCompile=grain.onBeforeCompile
    mesh.position.set(x,y,z)
    return mesh
  }
  const spans=[]
  for(let j=0;j<8;j++){
    const beam=new Batch(),base=j*3
    for(let i=0;i<6;i++){
      beam.box(i%2?0x72513d:0x675044,0,.43,.5*i,3.8,.25,.486)
      for(const x of [-1.61,1.61]){
        beam.box(0x373632,x,.554,.5*i,.064,.013,.063)
      }
    }
    for(const side of [-1,1]){
      const x=side*1.75
      beam.box(0x4c3322,x,.17,1.25,.28,.29,3.01)
      for(const z of [0,1.5]) {
        const cap=j===0&&side===1&&z>1?2.14:z
        beam.rod(0x624535,[x,-1.31,cap],[x,1.626,cap],.081)
        beam.box(0x332821,x,1.45,cap,.18,.064,.18)
      }
      const open=j===0&&side===1
      const end=open?2.14:-.04
      beam.box(j%2?0xa3472e:0x91412b,x,1.545,(3+end)/2,.125,.135,3-end)
      if(!open)beam.box(0x624635,x,.998,1.5,.063,.065,3)
    }
    const truss=wood(beam,4,0,base)
    spans.push({truss,start:7.58+.18*Math.abs(j-3),impact:j>0&&j<6,dir:j%2===0?-1:1})
  }
  // Thin steel ties, a pipe and bright painted rails make the local bridge
  // readable even through the spray. The loose rail swings around its last pin.
  const railBatch=new Batch()
  railBatch.box(0xc55830,0,0,-1.07,.128,.139,2.14)
  railBatch.box(0x503029,0,-.067,-1.07,.126,.023,2.15)
  for(const z of [-.25,-1.89]){
    railBatch.box(0x4a3931,0,0,z,.138,.152,.083)
    railBatch.box(0xb0aaa2,0,.079,z,.04,.012,.045)
  }
  const rail=wood(railBatch,5.75,1.545,2.14)
  const stake=new Batch()
  for(let k=0;k<2;k++){
    const x=k?-3:7,z=k?5:17
    stake.rod(0x53341a,[x,-1,z],[x,4.7,z],.112)
    stake.box(0x45362a,x,4.4,z,2,.14,.2)
    for(const a of [-.7,.7])stake.box(0xa3c2bb,x+a,4.55,z,.09,.24,.09)
  }
  wood(stake)

  const staticRock=new T.MeshStandardMaterial({map:rock,color:0xa59986})
  const stones=shore?.geometry||new T.IcosahedronGeometry(1,1)
  const material=shore?.material||staticRock
  const hillside=new T.InstancedMesh(stones,material,16)
  const tmp=new T.Object3D()
  before.add(hillside)
  for(let i=0;i<16;i++){
    tmp.position.set(16+i*.83,-2.32,Math.sin(i*4)*7.5+5.8)
    tmp.rotation.set(.12,rand()*6.28,0)
    tmp.scale.set(7+rand()*6,4+i*.77,8+rand()*4)
    tmp.updateMatrix()
    hillside.setMatrixAt(i,tmp.matrix)
  }
  const rocks=[]
  const moving=new T.InstancedMesh(stones,material,14)
  moving.frustumCulled=false
  before.add(moving)
  for(let i=0;i<moving.count;i++){
    const wave=i>7
    const hit=i===0?8.07:i===1?7.66:7.61+rand()*(wave?2.7:.92)
    const z=i===0?.25:i===1?8:4.8+rand()*10
    const at=i===0?6.32:3.75+rand()*3.5
    const h=i===0?1.91:1.27+rand()*1.16
    rocks.push({hit,at,z,h,spin:rand()*π,travel:2.48+rand()*.68})
    moving.setColorAt(i,new T.Color(.65,.62,.63).multiplyScalar(.6+rand()*.6))
  }
  // Two staggered plumes at the failure points. Deterministic trajectories
  // ensure pause, seeking and lower frame rates all see the same event.
  const sprayCount=1520
  const geo=new T.BufferGeometry()
  const xyz=new T.Float32BufferAttribute(new Float32Array(sprayCount*3),3)
  const colors=new T.Float32BufferAttribute(new Float32Array(sprayCount*3),3)
  const drops=[]
  for(let i=0;i<sprayCount;i++){
    const first=i<610,big=i>1000
    const light=.38+rand()*.5
    const start=(first?7.66:big?10.06:8.07)+rand()*.42
    const x=first?4:big?3.8:6.35
    const z=first?8:big?5.41:1.82
    drops.push({start,x:x+(rand()-.5)*1.6,z:z+(rand()-.5)*1.4,vx:rand()*6-4,vy:3+rand()*5.7,vz:rand()*4-2})
    colors.setXYZ(i,light*.88,light*.96,light)
  }
  geo.setAttribute('position',xyz)
  geo.setAttribute('color',colors)
  const texture=document.createElement('canvas')
  texture.width=texture.height=64
  const ctx=texture.getContext('2d')
  const gradient=ctx.createRadialGradient(32,32,0,32,32,32)
  gradient.addColorStop(0,'#ffffffff')
  gradient.addColorStop(.45,'#ffffff77')
  gradient.addColorStop(1,'#ffffff00')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64)
  const dropMap=new T.CanvasTexture(texture)
  const spray=new T.Points(geo,new T.PointsMaterial({map:dropMap,vertexColors:true,size:.071,transparent:true,opacity:.79,depthWrite:false}))
  // A cloud of pulverised stone first reveals the slope giving way.
  const fog=new T.BufferGeometry()
  const pos=new T.Float32BufferAttribute(new Float32Array(540),3)
  fog.setAttribute('position',pos)
  const dust=new T.Points(fog,new T.PointsMaterial({map:dropMap,color:0x9d9083,transparent:true,opacity:.29,size:3.6,depthWrite:false}))
  dust.frustumCulled=false
  before.add(dust)
  spray.frustumCulled=false
  before.add(spray)
  const splinters=new Batch()
  for(let i=0;i<32;i++)splinters.box(i%2?0xa75936:0xa38463,rand()*1.1,rand()*.74-1,rand()*1.1-.21,.017,.019,.044+rand()*.17,[rand()*3,rand()*3,rand()*3])
  const shards=wood(splinters)
  return t=>{
    before.visible=t<15
    if(!before.visible)return
    for(const {impact,truss,start,dir} of spans){
      if(!impact)continue
      const a=clamp((t-start)/1.36)
      truss.position.y=-3.6*a*a
      truss.position.x=4-.68*a
      truss.rotation.set(.47*dir*a,.13*dir*a,.82*a)
    }
    const impact=ramp(t,8.07,8.63),rebound=ramp(t,8.63,9.32)
    rail.rotation.set(-.12*rebound,.548*impact-.454*rebound,.16*impact,'YXZ')
    rail.position.y=1.545-.79*ramp(t,8.74,9.5)
    for(let i=0;i<rocks.length;i++){
      const {hit,at,z,h,spin,travel}=rocks[i]
      const r=clamp((hit-t)/travel)
      const after=ramp(t,hit,hit+1.055)
      const x=at+r*19-(i===0?.03:.75)*after
      const slope=ramp(x,9.4,24.6)
      const y=.53+5.12*slope+.32*r*Math.sin(23*r+spin)-(i===0?2.3:2.14)*after
      tmp.position.set(x,y,z-2.74*r)
      tmp.scale.set(h*1.21,h,h*.99)
      tmp.rotation.set(.18*Math.sin(r*26),spin,.18+4*r*(1-r)*Math.sin(12*r+spin))
      tmp.updateMatrix()
      moving.setMatrixAt(i,tmp.matrix)
    }
    moving.instanceMatrix.needsUpdate=true
    dust.visible=t>4.35&&t<11.63
    if(dust.visible){
      dust.material.opacity=.43*ramp(t,4.35,5.36)*(1-ramp(t,7.94,11.63))
      for(let i=0;i<pos.count;i++){
        const age=Math.max(0,t-4.43-(i%31)*.056)
        const x=18.6+3.3*Math.sin(7*i)-Math.min(12.7,4.11*age)
        const y=.4+6.64*ramp(x,9.4,24.6)+1.56*Math.abs(Math.sin(i*3.9))+.56*age
        pos.setXYZ(i,x,y,2+10*Math.abs(Math.cos(29*i)))
      }
      pos.needsUpdate=true
    }
    spray.visible=t>=7.66&&t<12.54
    if(spray.visible){
      for(let i=0;i<drops.length;i++){
        const d=drops[i],age=t-d.start
        const y=age*d.vy-4.91*age*age
        xyz.setXYZ(i,d.x+age*d.vx,y,d.z+age*d.vz)
      }
      xyz.needsUpdate=true
    }
    const burst=t-8.07
    shards.visible=burst>0&&burst<.92
    shards.position.set(5.78-1.29*burst,1.93+1.67*burst-4.91*burst*burst,.39+burst)
    shards.rotation.x=burst*2.9
  }
}

// Solve an arm in the moving shoulder frame. Keep the elbow off the chest.
function reach(bones,i,to,pole,palm,amount){
  if(!amount)return
  const shoulder=bones[i],elbow=bones[i+1]
  const aim=bones[1].worldToLocal(to).sub(shoulder.position)
  const dir=aim.clone().normalize(),upper=elbow.position.clone()
  const reach=(aim.lengthSq()+upper.lengthSq()-palm.lengthSq())/(2*aim.length())
  pole.addScaledVector(dir,-pole.dot(dir)).normalize()
    .multiplyScalar(Math.sqrt(Math.max(0,upper.lengthSq()-reach*reach))).addScaledVector(dir,reach)
  const q=new T.Quaternion().setFromUnitVectors(upper.normalize(),pole.clone().normalize())
  shoulder.quaternion.slerp(q,amount)
  elbow.quaternion.slerp(new T.Quaternion().setFromUnitVectors(palm.normalize(),aim.sub(pole).applyQuaternion(q.invert()).normalize()),amount)
}

export function directFall(t,hero,mira,hb,mb,shadows,shot){
  const look=ramp(t,4.35,5.05),toward=ramp(t,5.36,6.36),shove=ramp(t,6.71,7.39)
  const check=ramp(t,7.12,8.16),hit=ramp(t,8.49,8.72),down=ramp(t,8.71,9.48)
  const flinch=ramp(t,8.06,8.49)-ramp(t,8.52,9.03)
  const buckle=hit-down
  const breath=ramp(t,11.9,13.9)*Math.sin((t-13.86)*5.6)
  const hurry=ramp(t,9.56,11.26),kneel=ramp(t,10.88,11.72),hold=ramp(t,11.2,12.31)
  const step=1-ramp(t,4.06,4.84),z=Math.max(0,4.49-t)*1.23
  const man=hero.mesh,woman=mira.mesh
  const x=4.86-.29*toward+.29*check-.46*down-.164*buckle
  woman.position.set(x,deck-.727*down-.043*flinch-.146*buckle,1.27+z-.34*down+.08*buckle)
  woman.rotation.y=π-.12-.23*look+.74*toward-.78*check+.48*down+.24*buckle
  man.position.set(3.99-shove*1.16+.921*hurry+.152*kneel,deck-.536*kneel,.99+z-.57*shove+.69*hurry+.054*kneel)
  man.rotation.y=π-.29*toward-.77*check+.58*hold
  hero.pose(t,t*5.72,step+.97*(ramp(t,6.57,6.88)-shove)+.96*(ramp(t,9.33,9.71)-hurry),kneel*.975,.24*kneel)
  mira.pose(t,t*5.88+.61,step,.98*down+.18*flinch+.37*buckle)
  for(const [i,o] of [man,woman].entries()){
    shadows[i].position.set(o.position.x,deck+.008,o.position.z)
    shadows[i].scale.set(.73,.43,1)
    if(!down&&!kneel)shadows[i].scale.y=.55
  }
  const lunge=ramp(t,6.26,6.94)-ramp(t,6.94,7.67)
  const reel=ramp(t,6.8,7.33)-ramp(t,7.33,8.44)
  const wince=ramp(t,13.87,14.26)-ramp(t,14.4,14.97)
  mb[1].rotation.set(.1+.17*lunge+.31*flinch+.49*buckle+.16*down+.022*breath,
    .07*look+.38*toward-.55*check+.58*buckle,-.16*lunge-.19*flinch-.45*buckle-.34*down)
  mb[2].rotation.set(-.27*look+.35*toward+.06*check+.32*flinch+.14*buckle+.2*down-.24*wince,
    -.94*look+1.54*toward-1.36*check+1.1*hit-.31*hold+.59*wince,.16*flinch+.27*buckle-.15*down)
  hb[1].rotation.set(.09-.29*reel+.31*kneel-.135*hold,.08*step-.32*toward+.34*check,.21*reel+.13*hold)
  hb[2].rotation.set(.08+.16*toward-.27*check+.49*down-.066*hold-.66*ramp(t,13.15,14.43),-.58*toward+.42*check-.12*hold+.57*ramp(t,13.13,14.59),-.09*hold)
  mira.smile.value=-1.23-2.55*look-1.3*flinch-.85*hit
  const call=Math.exp(-(((t-5.51)/.106)**2))+.94*Math.exp(-(((t-5.83)/.12)**2))+.9*Math.exp(-(((t-6.3)/.17)**2))
  const pain=.54*Math.exp(-(((t-14.25)/.103)**2))+.76*Math.exp(-(((t-14.65)/.136)**2))
  mira.jaw.value=Math.max(mira.jaw.value,call,pain,.28*look+.72*buckle+.08*breath)
  const brace=ramp(t,5.7,6.71)-ramp(t,6.91,7.42)
  hb[11].rotation.z+=1.05*reel
  hb[6].rotation.z-=.75*reel
  mb[6].rotation.z-=.27*lunge+.65*check
  mb[6].rotation.x-=.84*check
  mb[7].rotation.x-=.41*check
  reach(mb,11,hb[1].localToWorld(v(-.09,.315,.154)),v(.4,-1,.13),v(.064,-.317,.049),brace)
  reach(mb,11,mb[1].localToWorld(v(-.06,.44,.242)),v(.8,-.65,.5),v(.068,-.33,.039),flinch)
  reach(mb,6,mb[1].localToWorld(v(-.19,.54,.21)),v(-.67,-.64,.48),v(-.068,-.33,.039),flinch)
  const clutch=ramp(t,8.48,8.9)
  reach(mb,11,mb[1].localToWorld(v(-.098,.068,.162)),v(.68,-.6,.28),v(.068,-.33,.039),clutch)
  reach(mb,6,mb[1].localToWorld(v(-.062,.101,.161)),v(-.87,-.66,.28),v(-.068,-.33,.039),clutch)
  reach(hb,6,mb[6].localToWorld(v(-.046,-.048,.103)),v(-.53,.34,-1),v(-.052,-.276,.037),hold)
  reach(hb,11,mb[11].localToWorld(v(.008,-.053,.097)),v(1.2,-.79,.96),v(.052,-.276,.037),ramp(t,10.72,11.91))
  const shock=Math.exp(-Math.max(0,t-8.61)*8)*hit
  const shake=shock*.12*Math.sin(87*t)
  if(t<3.09)shot(-2.14+t*.72,3.02-t*.19,-3.7+t*.32,4.08,1.99,5.3,39)
  else if(t<5.34)shot(3.79+.16*(t-3),2.02,.99+z-2.94,4.45,1.942,1.12+z,25)
  else if(t<6.09)shot(3.47,3.29,-2.74,15.84,4.15+2.3*(5.9-t),4.62,31)
  else if(t<7.51)shot(4.34-.4*(t-6),1.91,-1.68,4.34-.62*shove,1.79,1.22,31)
  else if(t<8.22)shot(.53,3.07,-1.73,5.42,1.47,4.12,38)
  else if(t<9.64)shot(4.02+shake,1.82-.57*down+shake,-1.25,5.01-.59*down-.26*buckle,1.69-.68*down-.19*buckle,1.22,31)
  else if(t<12)shot(4.69-.43*(t-9.64),2.2,-2.14,3.99,1.44,1.18,36)
  else shot(4.59-.23*(t-12),1.66,-1.62+.076*(t-12),4.12,1.304,1.02,24)
}
