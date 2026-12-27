import { voices } from './voices.js'
import { dist } from './flight.js'

const people = ['Hiker', 'Medic', 'Parent', 'Surveyor', 'Clinic']
// The caption and audio clocks can tick at different rates. Remember the
// first approach once per sortie, even with the audio device disabled.
const contacts = new WeakMap()
export function dialogue(f) {
  if (!f || f.fail) return
  function line(key, speaker, t) {
    const [offset, length, words] = voices[key]
    if (t < 0 || t > length + 0.32) return
    return { key, offset, length, t, caption: speaker + '  /  ' + words }
  }
  if (f.dispatch) return line('call' + f.index, 'Dispatch', f.dispatch.t - 2.46)
  if (f.apron)
    return f.apron.enter ? line(f.task ? 'board' + f.index : 'free', 'Pilot', f.apron.enter - 0.18) : null
  if (!f.task && !f.arrival) return
  const kind = f.arrival?.kind
  if (kind && !['rescue', 'delivery'].includes(kind)) {
    return line(
      kind,
      kind === 'waypoint' ? 'Pilot' : kind === 'search' ? 'Dispatch' : 'Kora Tower',
      f.arrival.t * (kind === 'base' ? 5 : 4) - 0.18,
    )
  }
  let contact = contacts.get(f)
  if (f.stage === 'home' && contact) {
    contact.completed ??= f.clock
    return line('thanks' + f.index, people[f.index], f.clock - contact.completed - 0.38)
  }
  // A search only becomes a contact once the thermal camera finds the team.
  if (f.stage !== 'site') return
  if (!contact) {
    if (!f.cinematic && (f.landed || dist(f, f.task) > 135)) return
    contact = { start: f.cinematic ? -Infinity : f.clock }
    contacts.set(f, contact)
  }
  const elapsed = f.clock - contact.start
  const site = 'site' + f.index
  const response = f.task.people ? 'help' : 'inbound'
  const replyAt = voices[site][1] + 0.39
  if (elapsed < replyAt) return line(site, people[f.index], elapsed)
  if (elapsed < replyAt + voices[response][1] + 0.32) return line(response, 'Pilot', elapsed - replyAt)
  if (!f.cinematic || kind) return
  // For a very fast arrival, avoid cutting off the pilot or starting in
  // the middle of a line. The lift begins halfway through the hoist.
  const filmTime = f.progress * 6.4
  const wait = replyAt + voices[response][1] + 0.5 - (elapsed - filmTime)
  const cueAt = Math.max(f.task.people ? 3.08 : 0.28, wait)
  const action = f.task.people ? 'hoist' : 'drop'
  if (cueAt + voices[action][1] < 6.35) return line(action, 'Pilot', filmTime - cueAt)
}

// Run audio on the scene clock. Skip, pause or a different cut stops it.
// Resuming seeks directly to the corresponding word in the local bank.
export function sceneAudio(sound, f) {
  const ctx = sound.ctx
  const cue = dialogue(f)
  const t = f?.dispatch?.t
  if (f?.dispatch && t >= 2 && !f.dispatch.paged) {
    f.dispatch.paged = true
    sound.pulse(910, 0.104, 0, 0.05)
    sound.pulse(1250, 0.127, 0.137, 0.045)
    sound.radio()
  }
  function follow(id, bank, key, position, offset, length, volume) {
    let channel = sound[id]
    if (
      channel &&
      (!key ||
        key !== channel.key ||
        channel.flight !== f ||
        Math.abs(ctx.currentTime - channel.start - position) > 0.32)
    ) {
      channel.source.stop()
      sound[id] = channel = null
    }
    if (!key || !bank || channel || position < 0 || position >= length - 0.02) return
    const source = ctx.createBufferSource(),
      gain = ctx.createGain()
    source.buffer = bank
    gain.gain.value = volume
    if (key.startsWith('call') || key.startsWith('site') || key === 'base' || key === 'search') {
      const high = ctx.createBiquadFilter(),
        low = ctx.createBiquadFilter()
      high.type = 'highpass'
      high.frequency.value = 270
      low.type = 'lowpass'
      low.frequency.value = 3950
      source.connect(high).connect(low).connect(gain)
    } else source.connect(gain)
    gain.connect(id === 'spokenCue' ? sound.buses?.voice ?? sound.main : sound.main)
    source.start(0, offset + position, length - position)
    sound[id] = { source, key, flight: f, start: ctx.currentTime - position }
  }
  follow('foleyCue', sound.dispatch, f?.dispatch && t >= 2 ? 'alert' : null, t - 2, 1.9, 6.48, 0.57)
  follow('spokenCue', sound.voices, cue?.key, cue?.t, cue?.offset, cue?.length, 0.86)
  if (cue) sound.radioUntil = ctx.currentTime + 0.12
}
