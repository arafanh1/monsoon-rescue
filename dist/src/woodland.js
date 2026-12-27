import * as T from './three.module.min.js'
import { unpack } from './airframe.js'
import { cedarGrove, highlandModel, fadeCanopy } from './highlands.js'
import { readBytes } from './resources.js'

let cedarSource
export async function forestModels(){
 const [pine,cedar]=await Promise.all([loadPine().catch(()=>null),
  (cedarSource ||= highlandModel('cedar').catch(()=>{cedarSource=null;return null}))])
 if(!pine&&!cedar)return null
 return {pine,cedar:cedar&&{...cedar,material:cedar.material.clone()}}
}
let pineSource
export async function loadPine() {
 const model=await (pineSource ||= decodePine().catch(error=>{pineSource=null;throw error}))
 // Each scene animates its own wind. Share the large maps and geometry.
 return {...model,material:model.material.clone()}
}
async function decodePine() {
 const loader=new T.TextureLoader()
 const [raw,map,normalMap,roughnessMap]=await Promise.all([
   readBytes('assets/pine.bin'),loader.loadAsync('assets/pine.webp'),
   loader.loadAsync('assets/pinen.webp'),loader.loadAsync('assets/piner.webp')])
 for(const tex of [map,normalMap,roughnessMap]){tex.flipY=false;tex.anisotropy=4}
 map.colorSpace=T.SRGBColorSpace
 const geometry=unpack(raw,16384)
 geometry.computeBoundingBox()
 const material=new T.MeshStandardMaterial({map,normalMap,roughnessMap,roughness:.97})
 return {geometry,material,size:geometry.boundingBox.getSize(new T.Vector3())}
}

export function undergrowth(rnd){
 const atlas=document.createElement('canvas')
 atlas.width=1024;atlas.height=256
 const ctx=atlas.getContext('2d')
 for(let k=0;k<4;k++){
   ctx.save();ctx.translate(k*256,0)
   for(let i=0;i<150;i++){
     const a=(rnd()-.5)*1.75,h=(84+136*rnd())*(1-.62*Math.abs(a))
     const x=128+(rnd()-.5)*93,y=255-h,X=x+Math.sin(a)*h*.68
     const col=ctx.createLinearGradient(0,255,0,y)
     col.addColorStop(0,'#221e13')
     col.addColorStop(.68,['#4c581c','#68762f','#847c30','#394d1e'][Math.floor(rnd()*4)])
     col.addColorStop(1,['#c5c26b','#87a455','#bbac58','#809642'][k])
     ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(x,256)
     ctx.quadraticCurveTo(x+a*32,y+14,X,y)
     ctx.quadraticCurveTo(x+a*32+4,y+10,x+3,256);ctx.fill()
   }
   if(k>=2)for(let i=0;i<12;i++){
     const x=30+rnd()*186,y=18+rnd()*118
     ctx.strokeStyle='#66743b';ctx.lineWidth=2.1;ctx.beginPath()
     ctx.moveTo(125,256);ctx.lineTo(x,y);ctx.stroke()
     if(k===2){
       ctx.fillStyle='#d4b569';ctx.beginPath();ctx.ellipse(x,y,2.4,14,(x-125)*.005,0,6.29);ctx.fill()
     }else for(let j=0;j<9;j++){
       ctx.fillStyle=rnd()>.5?'#c673a2':'#f3bcae'
       ctx.beginPath();ctx.arc(x+(rnd()-.5)*13,y+4*j,3.8,0,6.29);ctx.fill()
     }
   }
   ctx.restore()
 }
 const map=new T.CanvasTexture(atlas)
 map.colorSpace=T.SRGBColorSpace
 return map
}

// Check the entire root shelf, including the rise along the road. Looking
// only uphill in X can place firs in midair where a cliff bends in Z.
export function treeShelf(ground,x,y,z,far){
 const d=far?5:2.5
 const east=ground(x+d,z),west=ground(x-d,z)
 const north=ground(x,z-d),south=ground(x,z+d)
 const rise=Math.max(east-y,y-east,west-y,y-west,north-y,y-north,south-y,y-south)
 const gradient=Math.hypot(east-west,north-south)/(2*d)
 return rise<d*(far?1.04:1.36)&&gradient<(far?.74:1.02)
}

export async function buildTrees(scene,roadAt,groundAt){
 let seed=83
 const rnd=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
 const [map,pine]=await Promise.all([new T.TextureLoader().loadAsync('assets/forest.webp'),forestModels()])
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const air={value:new T.Vector2()},leaves=undergrowth(rnd)
 const banks=new Map(),near=[]
 const put=(s,type,x,y,z,w,h,yaw,light)=>{
   const key=Math.floor(s/120)*10+type
   if(!banks.has(key))banks.set(key,[])
   banks.get(key).push({x,y,z,w,h,yaw,light})
 }
 for(let n=0;n<5000;n++){
   const s=rnd()*1260-25, edge=n<400, sign=edge?(s<700?-1:1):rnd()<.5?-1:1
   if(edge && !((s>42&&s<497)||(s>578&&s<650)||(s>832&&s<1048)))continue
   const v=sign*(edge?8.5+29*rnd():44+150*rnd())
   const {x,z}=roadAt(s,v),y=groundAt(x,z)
   if(!(y>2)||Math.abs(groundAt(x+2,z)-y)>3.4)continue
   const h=7+rnd()*14,w=h*(.78+.52*rnd()),angle=rnd()*Math.PI
   const col=new T.Color(.52+rnd()*.29,.62+rnd()*.18,.7+rnd()*.24)
   const kind=Math.floor(3*rnd())
   const stable=treeShelf(groundAt,x,y,z,Math.abs(v)>61)
   const root=y-(Math.abs(v)>61?1.85:.88)
   if(stable){
     for(let side=0;side<2;side++)put(s,kind,x,root,z,w,h,angle+side*1.571,col)
     if(Math.abs(v)<104)near.push({x,y:root,z,s,h,w,angle,col})
   }
   if(edge){
     for(let i=0;i<6;i++) {
       const u=x+5*rnd()-2.5,q=z+5*rnd()-2.5
       const type=Math.floor(3*rnd()),width=4+rnd()*5,height=.8+rnd()*1.5,yaw=rnd()*Math.PI
       if(stable)put(s,3+(type%2),u,groundAt(u,q)-.18,q,width*.31,height*.65,yaw,col)
     }
   }
 }
 for(let s=40;s<1050;s+=.071){
   if(s>498&&s<580||s>662&&s<820)continue
   for(const side of [-1,1]){
     const {x,z}=roadAt(s,side*(5+Math.pow(rnd(),1.9)*4.3)),y=groundAt(x,z)
     if(!(y>.5))continue
     const r=rnd()
     put(s,3+(r<.58?0:r<.84?1:r<.97?2:3),x,y-.14,z,.75+rnd()*.9,.27+.49*rnd(),rnd()*3.14,new T.Color(.62,.73,.74))
   }
 }
 const focus={value:new T.Vector4()}
 const sway=(mat,grass)=>{
   mat.customProgramCacheKey=()=>grass?'brush8':'pine8'
   mat.onBeforeCompile=shader=>{
     shader.uniforms.air=air
     shader.vertexShader='uniform vec2 air;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
       #include <begin_vertex>
       float wave=sin(dot(instanceMatrix[3].xz,vec2(.8,-.34))+air.x*2.2);
       transformed.x+=position.y*position.y*(.65+air.y)*wave*${grass?'.15':'.009'};
     `)
     if(!grass&&pine)fadeCanopy(shader,focus,false,true)
     if(grass)shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
       transformed.y*=1.-smoothstep(72.,108.,distance(cameraPosition.xz,instanceMatrix[3].xz));
       #include <project_vertex>`)
   }
 }
 const treeMat=new T.MeshBasicMaterial({map,side:T.DoubleSide,alphaToCoverage:true,alphaTest:.28})
 const grassMat=new T.MeshBasicMaterial({map:leaves,side:T.DoubleSide,alphaToCoverage:true,alphaTest:.24})
 sway(treeMat,false);sway(grassMat,true)
 const shapes=Array.from({length:7},(_,i)=>{
   const g=new T.PlaneGeometry([.275,.385,.319][i]||1,1,i<3?4:2,i<3?3:1)
   g.translate(0,.5,0)
   const uv=g.attributes.uv,p=g.attributes.position
   for(let j=0;j<uv.count;j++){
     const u=uv.getX(j)
     uv.setX(j,i<3?[.003,.288,.678][i]+u*[.273,.38,.314][i]:((i-3)+.02+u*.96)*.25)
     p.setZ(j,(i<3?.19:.63)*(u-.5)**2)
   }
   return g
 })
 const temp=new T.Object3D(),clusters=[]
 for(const [key,items] of banks){
   const type=key-10*Math.floor(key/10),grass=type>=3
   const m=new T.InstancedMesh(shapes[type],grass?grassMat:treeMat,items.length)
   items.forEach(({x,y,z,w,h,yaw,light},i)=>{
     temp.position.set(x,y,z);temp.scale.set(w,h,w);temp.rotation.y=yaw;temp.updateMatrix()
     m.setMatrixAt(i,temp.matrix);m.setColorAt(i,light)
   })
   scene.add(m);m.castShadow=!grass
   clusters.push({m,center:(Math.floor(key/10)+.5)*120,grass})
 }
 const wind={value:new T.Vector3()}
 const grove=pine&&cedarGrove(scene,pine,focus,wind,32,true)
 const nearby=[]
 return (s,dt,weather)=>{
   air.value.set(weather.clock,weather.rain)
   for(const {m,center,grass} of clusters)m.visible=Math.abs(s-center)<(grass?195:1500)
   grassMat.color.setScalar(1.22-.44*weather.rain)
   treeMat.color.setScalar(1-.34*weather.rain)
   if(!grove)return
   wind.value.set(weather.clock,0,weather.rain)
   const eye=roadAt(s)
   nearby.length=0
   for(const p of near){
     p.d=(p.x-eye.x)**2+(p.z-eye.z)**2
     if(p.d<10404)nearby.push(p)
   }
   nearby.sort((a,b)=>a.d-b.d)
   focus.value.set(eye.x,0,eye.z,0)
   grove(nearby)
 }
}
