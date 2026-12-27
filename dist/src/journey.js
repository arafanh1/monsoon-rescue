import {clamp} from './flight.js'

// Memories belong to places. The story clock can never make a parked car
// arrive at the next stop, and turning back cannot duplicate a memory.
export const lengths={base:11,bank:4,river:20,gate:4.5,village:45,return:7.5}
const sequence=['base','road','bank','river','tal','gate','village','return','end']
export function journey(){
  return {phase:'base',s:9,side:1,speed:0,steer:0,t:0,clock:0,driving:false,target:540}
}
export function nextScene(a){
  a.phase=sequence[sequence.indexOf(a.phase)+1]
  a.t=0
  a.driving=a.phase==='road'||a.phase==='tal'
  if(a.phase==='tal')a.target=1200
  a.speed=a.steer=0
}
export function travel(a,keys,dt){
  a.clock+=dt
  a.t+=dt
  if(!a.driving){
    if(a.t>=lengths[a.phase])nextScene(a)
    return
  }
  const press=(x,y)=>keys.has(x)||keys.has(y)
  const throttle=+press('KeyW','ArrowUp')-press('KeyS','ArrowDown')
  const wheel=+press('KeyD','ArrowRight')-press('KeyA','ArrowLeft')
  const slow=keys.has('Space'), drag=slow?18:throttle===0?4:Math.sign(a.speed)===-throttle?14:6.5
  a.speed+=clamp((slow?0:throttle>0?22:throttle*6)-a.speed,-drag*dt,drag*dt)
  a.steer+=(wheel-a.steer)*(1-Math.exp(-dt*5.5))
  const limit=a.target-a.s
  a.speed=Math.min(a.speed,Math.sqrt(11*limit))
  const floor=a.phase==='road'?9:540
  if(a.s<=floor&&a.speed<0)a.speed=0
  const ds=a.speed*dt
  a.s=clamp(a.s+ds,floor,a.target)
  a.side=clamp(a.side+ds*.245*a.steer,-2.74,2.74)
  if(a.target-a.s<.09){
    a.s=a.target
    nextScene(a)
  }
}
