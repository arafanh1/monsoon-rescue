import * as T from './three.module.min.js'

// Convert the scan's local axes to a known width along the shoreline.
// The taller end of each outcrop emerges from the bank as the ground falls.
function shelves(scene,model,count) {
  const {geometry,material,size}=model
  const group=new T.InstancedMesh(geometry,material,count)
  const frame=new T.Object3D(), tint=new T.Color()
  group.receiveShadow=true
  group.name='Tal • River gravel'
  group.count=0
  scene.add(group)
  function put(x,y,z,span,width,height,yaw,shade) {
    frame.position.set(x,y,z)
    if(size.x>size.z){
      frame.rotation.set(0,yaw,0)
      frame.scale.set(span/size.x,height,width/size.z)
    } else {
      frame.rotation.set(0,yaw+Math.PI/2,0)
      frame.scale.set(width/size.x,height,span/size.z)
    }
    frame.updateMatrix()
    group.setColorAt(group.count,tint.setRGB(shade,shade*.965,shade*.915))
    group.setMatrixAt(group.count++,frame.matrix)
  }
  return {group,put}
}

export function memoryShore(scene,model) {
  if(!model)return
  const {put}=shelves(scene,model,8)
  for(const k of [-1,1]){
    put(k*2.8,-.165,1.65,2.62,.91,.29,k*.34,.85)
    put(k*5.1,-.26,2,4.05,1.59,.49,k*Math.PI-.24,1.07)
    put(k*8.54,-.56,2.75,5.62,3.01,.99,k*.17,.75)
    put(k*13.4,-.88,3.4,7.24,3.92,1.36,k*3.28,.91)
  }
}

export function roadShore(scene,model,point,ground,random) {
  if(!model)return ()=>{}
  const triangles=model.geometry.index.count/3
  const max=Math.max(5,Math.min(28,Math.floor(140000/triangles)))
  const {group,put}=shelves(scene,model,max)
  group.frustumCulled=false
  const sites=[]
  for(let s=41;s<1050;s+=5.5+random()*4.4){
    if(s>646&&s<838)continue
    const side=(s>740?1:-1)*(random()<.64?1:-1)
    const pull=s>494&&s<586&&side>0
    const width=1.31+random()*2.18
    const p=point(s,side*((pull?11.7:5.72)+width*.52+random()*1.3))
    const height=width*(.25+random()*.42)
    const y=ground(p.x,p.z)
    if(y<-.25)continue
    sites.push({s,p,width,height,y:y-height*.59,span:width*(1.27+random()*.71),yaw:Math.PI*.5-p.yaw+(random()-.5)*.27+Math.PI*(random()<.5),shade:.65+.44*random()})
  }
  // At the pullout the road flares to the east, leaving a strip of gravel
  // between the asphalt and the stream. Keep its lip clear of the tyres.
  for(let s=511;s<=576;s+=5.7){
    const width=2.4+random()*1.34,height=width*(.23+.22*random()),p=point(s,12.94+random()*.53)
    sites.push({s,p,width,height,y:ground(p.x,p.z)-height*.59,span:5.38+random()*2.41,yaw:Math.PI*(random()<.5?1.5:.5)+.25*random()-.12,shade:.6+.43*random()})
  }
  const visible=[]
  return s=>{
    visible.length=0
    for(const site of sites){
      const delta=site.s-s
      if(delta<-19||delta>77)continue
      site.distance=Math.abs(delta)
      visible.push(site)
    }
    visible.sort((a,b)=>a.distance-b.distance)
    group.count=0
    const radius=visible[max]?.distance||77
    for(let i=0;i<Math.min(max,visible.length);i++){
      const {p,width,height,span,yaw,y,shade,distance}=visible[i]
      const fade=T.MathUtils.smoothstep(distance,.72*radius,radius)
      put(p.x,y-height*fade,p.z,span,width,height,yaw,shade)
    }
    group.visible=group.count>0
    group.instanceMatrix.needsUpdate=true
    if(group.instanceColor)group.instanceColor.needsUpdate=true
  }
}
