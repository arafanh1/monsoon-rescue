import assert from 'node:assert/strict'
import { voices } from '../dist/src/voices.js'
import { dialogue, sceneAudio } from '../dist/src/speech.js'
import { createFlight, step } from '../dist/src/flight.js'
import { departure } from '../dist/src/departure.js'

const spoken = new Set()
function listen(f, key) {
  const cue = dialogue(f)
  assert.equal(cue?.key, key)
  spoken.add(cue.key)
  assert(cue.length > 0 && cue.t >= 0 && cue.t < cue.length)
  assert(cue.caption.includes(voices[cue.key][2]))
}
for (let index = 0; index < 5; index++) {
  const f = createFlight(index)
  departure(f)
  f.dispatch = { t: 0 }
  const initial = f.apron.x
  const held = new Set(['KeyW', 'KeyE'])
  for (let i = 0; i < 180; i++) step(f, held, 1 / 60)
  assert.equal(f.apron.x, initial)
  assert.equal(f.time, 0)
  assert.equal(f.apron.enter, 0)
  listen(f, 'call' + index)
  for (let i = 0; i < 332; i++) step(f, new Set(), 1 / 60)
  assert(!f.dispatch && f.apron)
  f.apron.enter = 0.44
  listen(f, 'board' + index)
  f.apron = null
  for (const landed of [false, true]) {
    const flight = createFlight(index)
    flight.landed = false
    flight.x = flight.task.x + 150
    flight.z = flight.task.z
    assert(!dialogue(flight))
    flight.x -= 30
    if (index === 3) assert(!dialogue(flight), 'do not spoil the thermal search')
    flight.stage = 'site'
    listen(flight, 'site' + index)
    if (flight.task.people) assert.match(dialogue(flight).caption, {0:/I am here!/,2:/four of us/,3:/three of us/}[index])
    flight.clock += voices['site' + index][1] + 0.5
    listen(flight, flight.task.people ? 'help' : 'inbound')
    flight.clock += 6
    flight.x += 115
    assert(!dialogue(flight))
    flight.x = flight.task.x
    assert(!dialogue(flight), 'no repeat on second approach')
    flight.landed = landed
    flight.cinematic = true
    if (landed) flight.arrival = { kind: flight.task.people ? 'rescue' : 'delivery', t: 0 }
    for (let i = 0; i < 360; i++) {
      step(flight, new Set(), 1 / 60)
      const key = dialogue(flight)?.key
      assert(!key?.startsWith('thanks'), 'premature thank you')
      if (key && dialogue(flight).t < voices[key][1]) listen(flight, flight.task.people ? 'hoist' : 'drop')
    }
    while (flight.cinematic) step(flight, new Set(), 1 / 60)
    assert.equal(flight.stage, 'home')
    assert(!dialogue(flight))
    flight.clock += 0.5
    listen(flight, 'thanks' + index)
    flight.clock += 4
    assert(!dialogue(flight))
  }
  for (const kind of ['base', 'search', 'pad', 'waypoint']) {
    f.arrival = { t: 0.16, kind }
    listen(f, kind)
  }
}
const free = createFlight(5)
departure(free)
free.apron.enter = 0.42
listen(free, 'free')
assert.deepEqual([...spoken].sort(), Object.keys(voices).sort())
const timeline = []
const node = () => ({
  connect(x) {
    return x
  },
  stop() {
    timeline.push('stop')
  },
  start(...a) {
    timeline.push(a)
  },
  frequency: {},
  gain: {},
})
const ctx = { currentTime: 100, createBufferSource: node, createBiquadFilter: node, createGain: node }
const sound = { ctx, main: node(), voices: {}, dispatch: {}, pulse() {}, radio() {} }
const f = { dispatch: { t: 3 }, index: 2 }
sceneAudio(sound, f)
assert(sound.spokenCue && sound.foleyCue)
sceneAudio(sound, null)
assert.equal(timeline.filter((v) => v === 'stop').length, 2)
ctx.currentTime = 112
sceneAudio(sound, f)
assert.equal(timeline.at(-1)[1], voices.call2[0] + 0.54)
console.log(
  'Five introductions, approach calls, all ' + spoken.size + ' lines, both transfer methods and pause/resume passed.',
)
