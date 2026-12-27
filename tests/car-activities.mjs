import assert from 'node:assert/strict'
import {startDrive,drive} from '../dist/src/touring.js'

let store={}
const options={onTourProgress:v=>store=v}
const car={clock:0}
const tick=(...keys)=>drive(car,new Set(keys),1/60,options)
function reach(){
  for(let i=0;i<300 && (car.handoff||car.flip||car.pending);i++)tick()
  tick('KeyF')
  for(let i=0;i<6000 && (car.automatic||Math.abs(car.speed)>.1);i++)tick()
  assert(Math.abs(car.target-car.s)<2,'Missed '+car.target+' at '+car.s)
}
startDrive(car,'courier',options)
for(let i=1;i<=7;i++){
  reach()
  tick('KeyE')
  assert.equal(store.jobs,i)
  assert(car.handoff)
}
startDrive(car,'scenic',options)
for(let i=1;i<=7;i++){
  reach()
  tick('KeyE')
  assert(car.framing)
  tick('KeyE')
  assert.equal(car.stats.photos,i-1)
  const delta=car.bearing-car.pan
  for(let j=0;j<Math.round(Math.abs(delta)*60/.91);j++)tick(delta>0?'KeyD':'KeyA')
  tick('KeyE')
  assert.equal(store.photos,i)
  tick('KeyP')
  assert(car.savePhoto)
  tick('KeyE')
  assert(!car.photo)
}
startDrive(car,'cruise',options)
const before=car.stats.km
for(let i=0;i<8500;i++)tick('KeyW')
assert(car.stats.km>before+3)
assert.equal(car.stats.photos,7)
assert.equal(car.stats.jobs,7)
tick('KeyT')
assert.equal(car.day,1)
for(let i=0;i<180;i++)tick('Space')
assert.equal(car.speed,0)
const heading=car.dir
tick('KeyQ')
for(let i=0;i<60;i++)tick()
assert.equal(car.dir,-heading)
console.log('Seven deliveries, seven photographs, repeat activities, both endpoints, manual braking, turn and light passed.')
