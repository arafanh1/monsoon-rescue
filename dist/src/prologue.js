import * as T from './three.module.min.js'
import {clamp,smooth} from './flight.js'
import {aircraft} from './scene.js'
import {glazing} from './glazing.js'
import {createSky} from './sky.js'
import {loadAirframe} from './airframe.js'
import {loadPilot,createPilot} from './pilot.js'
import {buildRoad,roadAt,groundAt} from './passroad.js'
import {buildTrees} from './woodland.js'
import {createMemories} from './recall.js'
import {portrait} from './portrait.js'
import {motorcar,highPeaks} from './rover.js'
import {storySound,spoken,prepareDialogue} from './storysound.js'
import {reliefCrew} from './roadcrew.js'
import {journey,travel,nextScene,lengths} from './journey.js'
import {icon} from './interface.js'
import {keyHint} from './keymap.js'
import {startDrive,saveDrive,drive,tourUI} from './touring.js'

function overlay(){
  const el=document.createElement('aside')
  el.id='journey'
  el.innerHTML=`<div class="letter"></div><div class="shade"></div>
  <button class="break" data-act="storyPause" aria-label="Pause prologue">${icon('pause')}</button>
  <div class="sceneName"><small></small><h2></h2></div>
  <div class="miles"><small>Two Skips</small><div><b></b><span></span></div><i></i></div>
  <div class="driveKeys"><kbd>W</kbd> Drive　<kbd>S</kbd> Reverse　<kbd>A</kbd> <kbd>D</kbd> Steer　<kbd>Space</kbd> Brake</div>
  <div class="pace"><b></b> km/h</div>
  <div class="lines"><small></small><span></span></div>
  <button class="skip" data-act="storySkip">Skip scene <kbd>Enter</kbd></button>`
  const $=s=>el.querySelector(s)
  const scenes={base:['Kora Base   /   Off duty','Two Skips'],bank:['Kora River   /   01','The bend'],river:['Seven years earlier',''],gate:['Tal village   /   02','The tea shop'],village:['That August',''],return:['Tal   /   Today','']}
  for(const kbd of el.querySelectorAll('kbd'))kbd.textContent=keyHint(kbd.textContent)
  const tour=tourUI(el,roadAt)
  const put=(sel,v)=>{const e=$(sel);if(e.textContent!==v)e.textContent=v}
  return {el, update(a,line){
    const {phase,t,target,driving}=a
    if(el.dataset.scene!==phase)el.dataset.scene=phase
    el.classList.toggle('driving',driving)
    $('.lines').hidden=!line
    if(phase==='roam'){
      $('.break').setAttribute('aria-label','Pause drive')
      tour(a)
      return
    }
    if(line){put('.lines small',line.speaker);put('.lines span',line.text)}
    if(driving){
      const left=target-a.s
      put('.miles b',target===540?'Kora River':'Tal village')
      put('.miles span',left<26?'Arriving':Math.ceil(left)+' m')
      put('.pace b',Math.round(Math.abs(a.speed)*3.6)+'')
      $('.miles i').style.transform='scaleX('+(1-left/(target===540?531:660))+')'
      $('.driveKeys').hidden=t>6&&Math.abs(a.speed)>2
    }else{
      put('.sceneName small',scenes[phase][0]);put('.sceneName h2',scenes[phase][1])
      $('.sceneName').style.opacity=1-smooth((t-2.7)/1.2)
    }
    const door=phase==='base'?1-smooth((Math.abs(t-9.46)-.07)/.35):0
    $('.shade').style.opacity=driving?0:Math.max(door,1-smooth(t/.68),smooth(1-(lengths[phase]-t)/.71))
  }}
}

export async function makeStory(canvas,sound,progress,own,options={}){
  const r=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  own(r)
  r.setPixelRatio(Math.min(devicePixelRatio,1.5,2200/innerWidth))
  r.setSize(innerWidth,innerHeight,false)
  r.shadowMap.enabled=true
  r.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(52,innerWidth/innerHeight,.08,5200)
  const sun=new T.DirectionalLight(0xffe1b2,3.24),hemi=new T.HemisphereLight(0xe9f3ff,0xa69476,1.65)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-35,right:35,top:35,bottom:-35,near:1,far:245})
  sun.shadow.normalBias=.024
  sun.shadow.bias=-.00019
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun,hemi,sun.target)
  scene.fog=new T.FogExp2(0xbcd1db,.00105)
  scene.background=scene.fog.color
  const weather={rain:.11,clock:0,sun:.72}
  scene.userData.minerals={weather:{value:new T.Vector3()}}
  scene.userData.glazing=glazing(r,scene)
  const sky=createSky(scene,r,sun)
  progress('Loading the valley and the car')
  options={...options,
    bend:s=>(roadAt(s+3).yaw-roadAt(s-3).yaw)/6,
    bearing:(a,spot)=>{
      if(!spot.focus)return spot.angle
      const p=roadAt(a.s,a.side), subject=roadAt(...spot.focus)
      return Math.atan2(subject.x-p.x,p.z-subject.z)-p.yaw
    }
  }
  const carOnly=options.mode==='car'
  const [road,trees,car,skin,data,,memory,dialogue]=await Promise.all([
    buildRoad(scene),buildTrees(scene,roadAt,groundAt),motorcar(scene),loadAirframe(),loadPilot(),highPeaks(scene),carOnly?null:createMemories(),carOnly?null:prepareDialogue(sound)
  ])
  const pilot=carOnly?null:createPilot(data),heli=aircraft(scene,skin)
  if(pilot){scene.add(pilot.mesh);pilot.mesh.castShadow=true}
  const h=roadAt(0,-7.6)
  heli.root.position.set(h.x,h.y+.035,h.z)
  heli.root.rotation.y=-.36
  heli.root.traverse(o=>{if(o.isMesh)o.castShadow=true})
  const a=journey(),ui=overlay(),lens=carOnly?null:portrait(r)
  if(carOnly)startDrive(a,options.tour,options)
  const colors=[0xffe1b2,0xffae62,0xadcbff].map(c=>new T.Color(c))
  const fog=[0xbcd1db,0xf0c6a0,0x8296ae].map(c=>new T.Color(c))
  const skyLight=[0xe9f3ff,0xffe2c2,0x98b9de].map(c=>new T.Color(c))
  const aim=new T.Vector3()
  const vec=(s,x,h)=>{const p=roadAt(s,x);return new T.Vector3(p.x,p.y+h,p.z)}
  const crew=reliefCrew(scene,data,vec,roadAt)
  function render(dt){
    const {phase,t,clock,s,side}=a
    if(camera.aspect!==innerWidth/innerHeight && innerHeight>0){
      camera.aspect=innerWidth/innerHeight
      r.setSize(innerWidth,innerHeight,false)
    }
    if(phase==='river'||phase==='village'){
      const set=memory(phase,t,camera,a.jaw)
      camera.updateProjectionMatrix()
      lens.render(set,camera,phase,t)
      return
    }
    camera.near=.08
    camera.far=5200
    const p=roadAt(s,side)
    const roaming=phase==='roam',dir=roaming?a.dir:1
    const twilight=roaming?a.light:smooth((s-570)/560)
    if(roaming){
      const i=twilight>1?1:0,k=twilight-i
      scene.fog.color.lerpColors(fog[i],fog[i+1],k)
      sun.color.lerpColors(colors[i],colors[i+1],k)
      sun.intensity=3.24-1.15*twilight
      hemi.color.lerpColors(skyLight[i],skyLight[i+1],k)
      hemi.intensity=1.65-.31*twilight
    }
    weather.clock=clock
    weather.rain=.08+twilight*.28
    scene.userData.minerals.weather.value.set(clock,0,weather.rain)
    sun.position.set(p.x+58,p.y+49-twilight*13,p.z-62)
    sun.target.position.set(p.x,p.y,p.z-6)
    road(s,dt,weather);trees(s,dt,weather)
    car.root.position.set(p.x,p.y-.009,p.z)
    car.root.rotation.set(p.slope*dir,(dir<0?Math.PI:0)-p.yaw-a.steer*.12*Math.min(1,Math.abs(a.speed)/3),-.023*a.steer*a.speed/22,'YXZ')
    car.update(a.speed,dt,(!roaming&&a.target-s<38)||a.speed<.05||a.braking)
    heli.root.visible=s<85
    heli.rotor.rotation.y=4.1*(1-Math.exp(-clock))
    heli.tail.rotation.z=-Math.PI/2
    if(pilot)pilot.mesh.visible=phase==='base'&&t<9.48
    camera.fov=48
    const look=(eye,target)=>{camera.position.copy(eye);camera.lookAt(target)}
    if(phase==='base'){
      const u=clamp((t-1.4)/7.6), w=smooth(u*10)*smooth((1-u)*9)
      const x=-5.1+4.85*u,z=1.6+7.95*u
      pilot.mesh.position.copy(vec(z,x,.002))
      pilot.mesh.rotation.y=2.59-.85*smooth((u-.88)*8)
      pilot.pose(t,u*43,w,0,0)
      if(t<4.85)look(vec(-5.8+t*.66,-.9-t*.42,2.1),vec(z,x+1.42,1.23))
      else look(vec(13.7+.32*t,-3.9+.24*t,1.6),vec(8.1,x+.74,1.1))
      if(t>9.46)look(vec(3.2,3.2-.34*(t-9.46),1.6),vec(9,side,1.08))
    }else if(phase==='bank'){
      look(vec(s-8+t*.67,side-3,2.64),vec(s+3,side+5+t*1.9,1.36))
    }else if(phase==='gate'||phase==='return'){
      const k=phase==='gate'?t:t*.5
      look(vec(s-9+k*.45,side-2.6,1.74+k*.24),vec(s+1,4.5+k*.75,2.1))
    }else if(roaming&&a.photo){
      // Camera just above the roof rack. Panning stays on the paved
      // centreline, out of the cliff and away from guardrails and signs.
      camera.fov=55
      const eye=vec(s,side,2.36),angle=p.yaw+a.pan
      aim.set(eye.x+Math.sin(angle)*32,eye.y+32*a.photoSpot.rise,eye.z-Math.cos(angle)*32)
      look(eye,aim)
    }else{
      camera.fov=55+Math.abs(a.speed)*.17
      const eye=vec(s-6.45*dir,side*.92,2.62)
      aim.copy(vec(s+5*dir,side*.78,1.01))
      aim.y=p.y+1.07+(aim.y-p.y-1.01)*.52
      look(eye,aim)
    }
    crew(a,camera)
    camera.updateProjectionMatrix()
    sky({clock,weather},camera)
    r.render(scene,camera)
    if(roaming&&a.savePhoto){
      a.savePhoto=false
      const name=a.photoSpot.name
      canvas.toBlob(blob=>{
        if(!blob)return
        const anchor=document.createElement('a')
        anchor.href=URL.createObjectURL(blob)
        anchor.download='Monsoon Rescue - '+name+'.jpg'
        anchor.click()
        setTimeout(()=>URL.revokeObjectURL(anchor.href),15000)
      },'image/jpeg',.96)
    }
  }
  if(carOnly){
    ui.update(a,null)
    progress('Preparing the valley road')
  }else{
  progress('Lighting Two Skips')
  // Warm the colour and depth targets under the loading screen. A cold shader
  // compile during the first close-up would interrupt Mira's opening line.
  lens.render(memory('river',3,camera),camera,'river',3)
  progress('Preparing the river and Tal village')
  await new Promise(resolve=>requestAnimationFrame(resolve))
  r.render(memory('river',1,camera),camera)
  for(const time of [1,8.63,12.4,32]){
    r.render(memory('village',time,camera),camera)
    await new Promise(resolve=>requestAnimationFrame(resolve))
  }
  }
  render(0)
  if(r.getContext().isContextLost())throw Error('Graphics context unavailable')
  document.body.appendChild(ui.el)
  const audio=storySound(sound,dialogue)
  return {
    startTour(id='cruise'){
      saveDrive(a,options)
      startDrive(a,id,options)
      ui.update(a,null)
      render(0)
    },
    skip(){if(!a.driving&&a.phase!=='end')nextScene(a)},
    pause(value){ui.el.hidden=value;audio.pause(value);if(value)saveDrive(a,options)},
    stop(){saveDrive(a,options);audio.stop();lens?.dispose();ui.el.remove()},
    tick(dt,keys){
      if(a.phase==='end')return true
      const old=a.phase
      a.braking=keys.has('Space')||keys.has('KeyS')||keys.has('ArrowDown')
      if(a.phase==='roam')drive(a,keys,dt,options)
      else travel(a,keys,dt)
      if(a.phase==='end')return true
      if(old!==a.phase)keys.clear()
      const line=spoken(a)
      ui.update(a,line);audio.tick(a,line);render(dt)
      if(r.getContext().isContextLost())throw Error('Graphics context unavailable')
      return false
    }
  }
}
