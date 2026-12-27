// Monsoon Rescue | alpine hiker. Vertex coordinates and joint pivots baked from Blender in mm.
import * as T from './three.module.min.js'

const palette = /*COLORS*/
const rig = /*BONES*/
let geometry

// Rigid weights retain the shell details while batching all equipment into a single draw.
function bake() {
  const pos=[], rgb=[], joints=[], weights=[], indices=[]
  const colors=palette.map(hex=>new T.Color(hex))
  rig.forEach(([, , , points, faces],bone)=>{
    const offset=pos.length/3
    for(let i=0;i<points.length;i+=3){
      pos.push(points[i]*.001,points[i+1]*.001,points[i+2]*.001)
      joints.push(bone,0,0,0)
      weights.push(1,0,0,0)
    }
    for(let i=0;i<faces.length;i+=4){
      const color=colors[faces[i+3]]
      for(let j=0;j<3;j++){
        const idx=offset+faces[i+j]
        indices.push(idx)
        color.toArray(rgb,idx*3)
      }
    }
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

const {sin,cos,atan2,acos,PI}=Math
export function person(parent) {
  const group=new T.Group(), parts={}, bones=[]
  group.name='Alpine hiker'
  const material=new T.MeshLambertMaterial({vertexColors:true,flatShading:true})
  const mesh=new T.SkinnedMesh(geometry??=bake(),material)
  mesh.name='Rescue shell'
  for(const [name,pivot,offset] of rig){
    const bone=parts[name]=new T.Bone()
    bone.name=name
    bone.position.fromArray(offset).multiplyScalar(.001)
    const base=pivot?parts[pivot]:mesh
    base.add(bone)
    bones.push(bone)
  }
  mesh.bind(new T.Skeleton(bones))
  mesh.boundingSphere=new T.Sphere(new T.Vector3(0,1,0),1.54)
  mesh.castShadow=true
  group.add(mesh)
  parent.add(group)

  // Two-link IK keeps a flat boot on the ground over the entire stance phase.
  const legs=[-1,1].map(s=>{
    const id=s<0?'L':'R'
    const thigh=parts['thigh'+id],shin=parts['shin'+id],boot=parts['boot'+id]
    const arm=parts['arm'+id],forearm=parts['forearm'+id]
    return (phase,walk,lift,index)=>{
      const stride=sin(phase)*s
      if(walk){
        const fwd=.27*stride
        const down=parts.hip.position.y-.11-.098*Math.max(0,cos(phase)*s)**2
        const knee=acos(T.MathUtils.clamp((down*down+fwd*fwd-.43**2-.416**2)/(2*.43*.416),-1,1))
        const hip=-atan2(fwd,down)-atan2(.416*sin(knee),.43+.416*cos(knee))
        thigh.rotation.set(hip,0,0)
        shin.rotation.x=knee
        boot.rotation.x=-hip-knee
        arm.rotation.set(.35*stride+.1,0,.104*s)
        forearm.rotation.set(-.35+.09*stride,0,.05*s)
      }else if(lift){
        thigh.rotation.set(-.56+s*.16+.06*stride,0,s*.12)
        shin.rotation.x=.92+s*.15
        boot.rotation.x=.17
        arm.rotation.set(-.30,0,.14*s)
        forearm.rotation.set(-2.43,0,-.205*s)
      }else{
        thigh.rotation.set(0,0,0)
        shin.rotation.x=boot.rotation.x=0
        const raised=s===(index%2?-1:1) || index%3===2
        arm.rotation.set(raised?-.21:-.11,0,s*(raised?2.33+.25*stride:.19+.04*stride))
        forearm.rotation.set(raised?-.39:-.32,0,s*(raised?.49+.38*sin(phase*1.9):.06))
      }
    }
  })
  let heat
  group.userData.animate=({t=0,index=0,walking=false,hoisted=false,thermal=false}={})=>{
    const walk=walking&&!hoisted
    const phase=t*(walk?5.55:hoisted?2.1:3.7)+index*2.12
    parts.hip.position.y=walk?.949-.045*sin(phase)**2:.956
    parts.torso.rotation.set(hoisted?-.11:walk?.104:.015*cos(phase),walk?.08*sin(phase):hoisted?0:.044*cos(phase*.5),hoisted?.018*sin(phase):.017*sin(phase))
    parts.head.rotation.set(hoisted?.15:walk?-.09:-.32+.055*cos(phase),.17*sin(.6*phase),0)
    parts.sling.scale.setScalar(hoisted?1:.0001)
    for(const leg of legs)leg(phase,walk,hoisted,index)
    if(heat!==thermal){
      heat=thermal
      material.emissive.setHex(heat?0xff962a:0)
      material.emissiveIntensity=heat?2.4:1
    }
  }
  group.userData.animate()
  return group
}

