import * as T from './three.module.min.js'
import {Batch} from './scene.js'
import {expedition} from './pilot.js'
import {smooth} from './flight.js'

// One trail worker and a strapped field case, placed on the shoulder of the
// current call. Both share the road frame so the soles follow the grade.
export function reliefCrew(scene,data,vec,roadAt){
  const worker=expedition(scene,data,0,Batch)
  worker.traverse(o=>{if(o.isSkinnedMesh)o.castShadow=true})
  // A narrow contact patch anchors the boots beneath the sun penumbra.
  const c=document.createElement('canvas')
  c.width=c.height=64
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32)
  g.addColorStop(0,'#03110fcc')
  g.addColorStop(.6,'#030a0a61')
  g.addColorStop(1,'#030a0a00')
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
  const shadow=new T.Mesh(new T.PlaneGeometry(.94,.58),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,map:new T.CanvasTexture(c)
  }))
  shadow.rotation.x=-Math.PI/2
  shadow.position.y=.014
  worker.add(shadow)
  const b=new Batch()
  b.box(0x263333,0,.194,0,.46,.375,.66)
  b.box(0xef7022,0,.206,0,.48,.296,.672)
  b.box(0x414143,0,.394,0,.48,.068,.681)
  for(const s of [-1,1]){
    b.box(0x25323b,0,.226,.215*s,.5,.433,.06)
    b.box(0x9aa1a5,-.252,.315,.215*s,.014,.085,.053)
    b.box(0xdece89,-.247,.186,.132*s,.013,.074,.11)
  }
  b.box(0x162020,0,.445,0,.072,.05,.185)
  for(const end of [-1,1]){
    const z=end*.34
    b.box(0x192829,0,.281,z,.24,.107,.016)
    b.box(0x82918d,0,.272,z*1.04,.176,.024,.021)
    for(const x of [-.203,.203]){
      b.box(0x2e393d,x,.071,z,.083,.125,.026)
      b.box(0x2e393d,x,.357,z,.083,.122,.026)
      for(const y of [.067,.361])b.round(0xbabfb4,x,y,z*1.043,.009,.009,.009)
    }
    b.box(0xe7dcca,.244*end,.227,0,.012,.114,.041)
    b.box(0xe7dcca,.244*end,.227,0,.012,.041,.114)
    for(const x of [-.13,-.07,.07,.13])b.box(0xb04b23,x,.151,z,.02,.114,.017)
  }
  const kit=b.finish(scene,true)
  kit.receiveShadow=kit.castShadow=true
  worker.visible=kit.visible=false
  return (a,camera)=>{
    const hand=a.handoff
    const stop=hand?.s??a.target
    worker.visible=a.phase==='roam'&&a.tour==='courier'&&Math.abs(a.s-stop)<140
    kit.visible=!!hand&&worker.visible
    if(!worker.visible)return
    const d=a.dir, edge=d*4.03, pos=stop+d*4.4
    const who=vec(pos,edge,-.009)
    worker.position.copy(who)
    worker.rotation.y=(d===1?0:Math.PI)-roadAt(pos).yaw-.86
    worker.userData.animate({t:a.clock,contactShadow:false,
      greeting:hand?smooth((a.t-hand.start)*1.8):0})
    if(!hand)return
    kit.position.copy(vec(pos-.8*d,edge-.06*d,.004))
    kit.rotation.set(roadAt(pos).slope*d,(d<0?Math.PI:0)-roadAt(pos).yaw,0,'YXZ')
    const f=smooth((a.t-hand.start)/3.15)
    const eye=vec(pos-d*(3.24-f*.68),d*(.72+f*.34),1.36-f*.31)
    if(Math.abs(a.s-pos)<6&&Math.abs(a.side-d*1.18)<1.85)eye.y+=1.08
    camera.position.copy(eye)
    camera.lookAt(vec(pos-.22*d,edge,1.03))
    camera.fov=44
  }
}
