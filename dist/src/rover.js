import * as T from './three.module.min.js'
import {highlandModel} from './highlands.js'

export async function motorcar(scene){
  const {geometry,material:m}=await highlandModel('rover')
  const root=new T.Group()
  scene.add(root)
  const turn={value:0},brake={value:0}
  const material=new T.MeshPhysicalMaterial({map:m.map,normalMap:m.normalMap,roughnessMap:m.roughnessMap,
    roughness:.61,clearcoat:.4,clearcoatRoughness:.19,metalness:.16})
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{turn,brake})
    shader.vertexShader='uniform float turn;varying vec3 body;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      body=position;
      vec2 hub=vec2(.218,position.z>0.?.674:-.781);
      vec2 d=position.yz-hub;
      if(abs(position.x)>.299 && length(d)<.219){
        float sn=sin(turn),cs=cos(turn);
        transformed.yz=hub+mat2(cs,-sn,sn,cs)*d;
      }`)
    shader.fragmentShader='uniform float brake; varying vec3 body;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(body.z>.96 && diffuseColor.r>diffuseColor.g*2.7)
        outgoingLight+=vec3(1.,.017,.005)*(.21+brake*1.3);
      #include <opaque_fragment>
    `)
  }
  const mesh=new T.Mesh(geometry,material)
  mesh.scale.setScalar(1.86)
  // Compress the loaded tyre into the pavement, including at full body roll.
  mesh.position.y=-.027
  mesh.castShadow=mesh.receiveShadow=true
  root.add(mesh)
  const plate=document.createElement('canvas')
  plate.width=384;plate.height=116
  const ink=plate.getContext('2d')
  ink.fillStyle='#17191d';ink.fillRect(0,0,384,116)
  ink.fillStyle='#e7e3d3';ink.fillRect(6,6,372,104)
  ink.fillStyle='#24436a';ink.fillRect(6,6,38,104)
  ink.fillStyle='#191a1f';ink.font='bold 81px sans-serif'
  ink.fillText('KA 07 183',54,86,313)
  ink.fillStyle='#efeee4';ink.font='bold 24px sans-serif';ink.fillText('KR',9,95,31)
  const map=new T.CanvasTexture(plate)
  map.colorSpace=T.SRGBColorSpace
  const tag=new T.Mesh(new T.PlaneGeometry(.51,.154),new T.MeshStandardMaterial({map,roughness:.31}))
  tag.position.set(0,1.005,2.172)
  tag.rotation.x=-.105
  root.add(tag)
  // Shade the actual road surface, so the shadows follow its slope and
  // cannot slip below the asphalt when the suspension rolls into a corner.
  const chassis=scene.userData.chassis??={local:new T.Matrix4(),brake}
  return {root,update(speed,dt,braking){
    turn.value=(turn.value+speed*dt/.407)%6.283185
    brake.value=braking?1:0
    chassis.brake.value=brake.value
    const bed=scene.userData.roadPlane
    if(bed){
      const side=scene.userData.roadSide(root.position.x,root.position.z)
      const delta=-root.rotation.y-bed.x,grade=bed.y/(1-side*bed.z)
      root.rotation.x=Math.atan(grade*Math.cos(delta))
      root.rotation.z=-Math.atan(grade*Math.sin(delta))+.49*root.rotation.z
    }
    root.updateMatrix()
    chassis.local.copy(root.matrix).invert()
  }}
}

export async function highPeaks(scene){
  const {geometry,material}=await highlandModel('massif')
  for(const [x,z,h,w,angle] of [[0,-2270,793,1180,.84],[-1060,-1740,640,940,1.18],[1180,-1790,510,965,.44],[-1120,-505,508,820,2.09],[1320,-645,674,860,.71],[120,1050,565,1000,1.41]]){
    const m=new T.Mesh(geometry,material)
    m.scale.set(w,h,640)
    m.position.set(x,-.35*h,z)
    m.rotation.y=angle
    scene.add(m)
  }
}
