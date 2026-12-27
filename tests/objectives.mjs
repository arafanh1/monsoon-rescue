import assert from 'node:assert/strict'
import { calls, landmarks, pads, step, createFlight, score } from '../dist/src/flight.js'
import { extraHint, completed } from '../dist/src/objectives.js'
import { saveFlight, recoverFlight } from '../dist/src/recovery.js'
const fly=(i,point,h)=>Object.assign(createFlight(i),{landed:false,launched:true,x:point.x,z:point.z,y:point.y+h,agl:h})
const run=(f,seconds,...keys)=>{
 const input=new Set(keys)
 for(let i=0;i<Math.round(seconds*60);i++) step(f,input,1/60)
 assert(!f.fail,f.fail)
}
const lift=fly(0,calls[0],15)
run(lift,.85,'KeyE')
assert(lift.cinematic&&lift.extra)
const high=fly(0,calls[0],27)
run(high,.85,'KeyE')
assert(high.cinematic&&!high.extra)
const relay=fly(1,landmarks[1],93)
run(relay,1,'KeyQ')
assert.match(extraHint(relay,()=> 'X'), /Hold X/)
run(relay,.2)
assert(!relay.transmit&&!relay.extra)
run(relay,2.1,'KeyQ')
assert(relay.extra)
const escort=fly(2,calls[2],.04)
run(escort,.2,'Space')
assert(escort.arrival?.kind==='rescue'&&completed(escort))
run(escort,.1,'Enter')
assert.equal(escort.stage,'home')
const survey=fly(3,{...calls[3],x:calls[3].x-160},140)
survey.thermal=true
run(survey,.2)
assert.equal(survey.stage,'site')
const generator=fly(4,pads[2],.04)
run(generator,.1,'Space')
assert.equal(generator.arrival?.kind,'pad')
run(generator,.2,'Enter')
assert.equal(generator.stage,'site')
assert.match(generator.message,/Generator loaded/)
globalThis.localStorage={setItem(k,v){this[k]=v},getItem(k){return this[k]}}
for(const f of [lift,relay,escort,survey,generator]){
 assert(completed(f),f.task.name)
 saveFlight(f)
 const loaded=recoverFlight()
 assert(completed(loaded))
 assert.equal(score(loaded).extra,0)
 loaded.stage='won'
 assert.equal(score(loaded).extra,500)
}
escort.damage=5
assert(!completed(escort))
console.log('Five bonus tasks passed, including hold reset, optional high hoist, lost escort bonus, restore and scoring.')
