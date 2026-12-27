import {featured} from './edition.js'
import {playlist} from './library.js'
import {sceneAudio} from './speech.js'
import { readBytes } from './resources.js'
import { clamp, dist, bearing, river, landmarks } from './flight.js'

const defaultMusic = featured ? 'duet' : 'auto'
export const songs = {
  lumiere: {name:'Lumière', original:'assets/lumiere.m4a', mp3:'assets/lumiere.mp3'},
  alicia: {name:'Alicia', original:'assets/alicia.m4a', mp3:'assets/alicia.mp3'},
}
export const tracks = [
  ...(featured ? [
  {id:'duet',name:'Lumière → Alicia'},
  {id:'lumiere',name:'Lumière'},
  {id:'alicia',name:'Alicia'},
  ] : []),
  { id: 'auto', name: 'Adaptive score' },
  { id: 'ridge', name: 'Beyond the Ridge' },
  { id: 'signal', name: 'Signal in the Rain' },
  { id: 'off', name: 'Music off' },
]
const mixKey = 'kora-mix-v1'
const scoreIds = ['ridge', 'signal']

// All cues and ambience use the same mute bus. Persistent voices use native audio
// nodes so dropping animation frames cannot interrupt a blade, gust or motor cycle.
const glide = (param, value, t, time = 0.13) => param.setTargetAtTime(value, t, time)
const side = (f, p) => Math.sin(bearing(f, p) - f.yaw)

function filter(ctx, type, hz, q = 0.7, db = 0) {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = hz
  node.Q.value = q
  node.gain.value = db
  return node
}

// Leave the decoded files intact on disk. Blend over the encoder lead-in once
// before playback. Dialogue uses a separate audio bank and follows the cut.
function seam(buffer, name) {
  const rate = buffer.sampleRate
  const lead = Math.round(rate * 0.052)
  const size = Math.round(rate * (name === 'rotor' ? 0.074 : name === 'rain' ? 0.15 : 0.03))
  const end = buffer.length - Math.round(rate * 0.016)
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const pcm = buffer.getChannelData(channel)
    // The 12 s field recording contains four isolated hard clacks. Crossfade
    // a short stretch of adjacent rainfall over each one in both channels.
    if (name === 'rain' && Math.abs(buffer.duration - 12) < 0.1) {
      const radius = Math.round(rate * 0.105)
      const offset = Math.round(rate * 0.44)
      for (const time of [1.6, 4.52, 9.28, 11.5]) {
        const center = Math.round(time * rate)
        for (let i = -radius; i <= radius; i++) {
          const j = center + i
          const blend = clamp(2 - (2 * Math.abs(i)) / radius)
          pcm[j] = pcm[j] * (1 - blend) + pcm[j - offset] * blend
        }
      }
    }
    // Tame the close mic's hard blade tips. The same curve on this dual-mono
    // recording preserves the quieter turbulent air between blade passes.
    if (name === 'rotor') {
      for (let i = 0; i < pcm.length; i++) {
        const excess = Math.abs(pcm[i]) - 0.128
        if (excess > 0) pcm[i] = Math.sign(pcm[i]) * (0.128 + excess / (1 + 4.2 * excess))
      }
    }
    for (let i = 0; i < size; i++) {
      const phase = (i / size) * Math.PI * 0.5
      const j = end - size + i
      pcm[j] = pcm[j] * Math.cos(phase) + pcm[lead + i] * Math.sin(phase)
    }
  }
  return [(lead + size) / rate, end / rate]
}

export class FlightAudio {
  constructor(enabled = true) {
    this.enabled = enabled
    this.musicId = defaultMusic
    this.volumes = { music: 0.8, voice: 1, sfx: 1 }
    this.score = {}
    this.scoreBuffers = {}
    this.scoreSources = {}
    this.musicPaused = false
    this.request = 0
    try {
      const saved = JSON.parse(localStorage.getItem(mixKey))
      // Early builds stored 'auto' on media errors. Retire that setting and the
      // old opening cue once. Preserve mute, level sliders and later explicit choices.
      const choice = saved?.musicId
      const oldOpening = saved?.mixVersion !== 2 && ['auto','ridge'].includes(choice)
      if (!oldOpening && (Number.isInteger(choice) || tracks.some(t => t.id === choice)))
        this.musicId = choice
      for (const key of Object.keys(this.volumes)) {
        const v = saved?.volumes?.[key]
        if (Number.isFinite(v)) this.volumes[key] = clamp(v)
      }
      if (oldOpening) this.saveMix()
    } catch {}
    this.library=[]
    this.ready=playlist().then(files=>{
      this.library=files
      if(this.request===0&&this.ctx)this.restorePlaylist()
    }).catch(()=>{
      if(Number.isInteger(this.musicId))this.selectMusic(defaultMusic)
    })
    this.channels = {}
    this.next = 0
    this.radioUntil = this.lockUntil = this.alertUntil = 0
  }
  saveMix() {
    try {
      localStorage.setItem(mixKey, JSON.stringify({
        mixVersion: 2, musicId: this.musicId === 'local' ? defaultMusic : this.musicId, volumes: this.volumes,
      }))
    } catch {}
  }
  setVolume(key, volume) {
    if (!Object.hasOwn(this.volumes, key) || !Number.isFinite(volume)) return
    this.volumes[key] = clamp(volume)
    if (this.ctx) glide(this.buses[key].gain, this.volumes[key], this.ctx.currentTime, 0.03)
    this.saveMix()
  }
  selectMusic(id) {
    if (!tracks.some((item) => item.id === id)) return
    this.request++
    this.releaseFile()
    this.musicId = id
    this.startSongs()
    this.saveMix()
    if (this.ctx) this.mixScore(true)
  }
  startSongs() {
    const id = this.musicId
    if (!this.ctx || !(id === 'duet' || Object.hasOwn(songs, id))) return
    const element = new Audio()
    const node = this.ctx.createMediaElementSource(element)
    const gain = this.ctx.createGain()
    gain.gain.value = .47
    node.connect(gain).connect(this.buses.music)
    element.loop = id !== 'duet'
    const track = this.track = {element, node, gain}
    const primary = !!element.canPlayType('audio/mp4; codecs="mp4a.40.2"')
    const next = key => key === 'lumiere' ? 'alicia' : 'lumiere'
    let attempt = 0
    const play = (key, useM4a = primary, skipped = false) => {
      if (this.track !== track) return
      const ticket = ++attempt
      const current = () => this.track === track && ticket === attempt
      track.key = key
      track.song = songs[key].name
      track.status = 'Loading ' + track.song + '…'
      track.retry = null
      this.onMusicChange?.()
      const failed = error => {
        if (!current() || error?.name === 'AbortError') return
        ++attempt // The media error and the rejected play promise can report the same failure.
        if (error?.name !== 'NotAllowedError') {
          if (useM4a) return play(key, false, skipped)
          if (id === 'duet' && !skipped) return play(next(key), primary, true)
        }
        // A network or autoplay failure must never overwrite a soundtrack preference.
        const retryKey = skipped ? next(key) : key
        track.status = 'Playback paused. Click to retry ' + songs[retryKey].name + '.'
        track.retry = () => play(retryKey)
        this.onMusicChange?.()
      }
      element.onplaying = () => {
        if (!current()) return
        track.status = 'Now playing · ' + track.song +
          (id === 'duet' ? '   /   Next · ' + songs[next(key)].name : '')
        this.onMusicChange?.()
      }
      element.onended = () => { if (current()) play(next(key)) }
      element.onerror = failed
      element.src = useM4a ? songs[key].original : songs[key].mp3
      if (!this.musicPaused) element.play().catch(failed)
    }
    track.play = play
    play(id === 'duet' ? 'lumiere' : id)
  }
  // Keep the same gesture-authorized player when moving from the menu
  // into a mission. Only a change of song requires loading another URL.
  restartMusic() {
    if (!this.ctx) return
    this.musicPaused = false
    this.syncScore(0)
    const track = this.track
    if (!track || this.musicId === 'off') return
    if (this.musicId === 'duet' && track.key !== 'lumiere') {
      track.play('lumiere')
    } else if (Number.isInteger(this.musicId) && track.index !== this.musicId) {
      track.element.pause()
      this.restorePlaylist()
    } else {
      if (track.element.currentTime > 0) track.element.currentTime = 0
      this.resumeTrack()
    }
  }
  resumeTrack() {
    const track = this.track
    if (!track || !track.element.paused || this.musicPaused) return
    if (track.retry) return track.retry()
    track.element.play().catch(error => {
      if (this.track !== track || error.name !== 'NotAllowedError') return
      track.retry = () => {
        track.retry = null
        this.resumeTrack()
      }
    })
  }
  pauseMusic(paused) {
    if (!this.ctx || this.musicPaused === paused) return
    this.musicPaused = paused
    if (paused) {
      this.track?.element.pause()
      this.scoreOffset = Math.max(0, this.ctx.currentTime - this.scoreStart)
    } else this.resumeTrack()
    this.syncScore(this.scoreOffset)
  }
  syncScore(offset) {
    this.scoreStart = this.ctx.currentTime - offset
    for (const id of Object.keys(this.scoreBuffers)) {
      this.scoreSources[id]?.stop()
      this.scoreSources[id]?.disconnect()
      delete this.scoreSources[id]
      this.startScore(id)
    }
  }
  startScore(id) {
    if (this.musicPaused) return
    const src = this.scoreSources[id] = this.ctx.createBufferSource()
    src.buffer = this.scoreBuffers[id]
    src.loop = true
    src.loopEnd = Math.min(48, src.buffer.duration)
    src.connect(this.score[id])
    const now = this.ctx.currentTime
    src.start(now, (now - this.scoreStart) % src.loopEnd)
  }
  clearTrack() {
    this.selectMusic(defaultMusic)
  }
  releaseFile() {
    const old = this.track
    if (!old) return
    this.track = null
    old.element.onerror = old.element.onplaying = old.element.onended = null
    old.element.pause()
    old.node.disconnect()
    old.gain.disconnect()
    if(old.url)URL.revokeObjectURL(old.url)
  }
  restorePlaylist() {
    if (!Number.isInteger(this.musicId)) return
    if (!this.library[this.musicId]) return this.selectMusic(defaultMusic)
    this.playSaved(this.musicId).catch(()=>this.selectMusic(defaultMusic))
  }
  async savePlaylist(files) {
    await this.ready
    this.library=await playlist(files)
    if(files.length) await this.playSaved(0)
    else if(Number.isInteger(this.musicId)) this.selectMusic(defaultMusic)
  }
  async playSaved(i,advance=false) {
    if(!this.library[i])throw Error('Missing file')
    await this.useFile(this.library[i],i,advance)
  }
  async useFile(file,index='local',advance=false) {
    this.unlock()
    if (!this.ctx) throw Error('Audio unavailable')
    const request = ++this.request
    const url = URL.createObjectURL(file)
    const element = new Audio(url)
    element.loop = index==='local'||this.library.length===1
    const node = this.ctx.createMediaElementSource(element), gain = this.ctx.createGain()
    gain.gain.value = 0
    node.connect(gain).connect(this.buses.music)
    try {
      try {
        await element.play()
      } catch (error) {
        if (error.name !== 'NotAllowedError') throw error
      }
      if (this.request !== request) return
      this.releaseFile()
      this.track = { node, element, url, gain, index, name: file.name }
      if (this.musicPaused) element.pause()
      else if (element.paused) this.track.retry = () => {
        this.track.retry = null
        this.resumeTrack()
      }
      if(!advance){
        this.musicId=index
        if(index!=='local')this.saveMix()
      }
      if(!element.loop)element.onended=()=>{
        if(this.track?.element!==element)return
        this.playSaved((index+1)%this.library.length,true).catch(()=>this.selectMusic(defaultMusic))
      }
      this.mixScore(true)
    } finally {
      if (this.track?.node !== node) {
        element.pause()
        node.disconnect()
        gain.disconnect()
        URL.revokeObjectURL(url)
      }
    }
  }
  // Both cues run on the same 48-second clock. Crossfades never restart a
  // phrase, and voice ducking acts independently of the three user faders.
  mixScore(manual = false) {
    const t = this.ctx.currentTime
    const desired = this.musicId === 'auto' ? (this.urgent ? 'signal' : 'ridge') : this.musicId
    const current = this.musicId === 'auto' && !this.score[desired] ? scoreIds.find(id => this.score[id]) : desired
    // One envelope after the music fader covers the featured songs, original
    // scores and imported playlists. Short gaps between replies stay quiet.
    const spoken = this.spokenCue && this.volumes.voice > 0
    const radio = this.volumes.sfx > 0 && t < this.signalUntil
    if (spoken || radio) this.holdVoice = t + 0.34
    const voice = spoken || radio || (this.inFlight && t < this.holdVoice)
    const level = this.chapter ?? (voice ? 0.052 : this.film ? 0.105 : this.warning && this.volumes.sfx > 0 ? 0.19 : this.inFlight ? 0.39 : 0.52)
    if (this.level !== level) {
      const falling = level < (this.level ?? 0.52)
      this.level = level
      glide(this.musicLevel.gain, level, t, falling ? (this.chapter ? 0.032 : voice ? 0.025 : 0.075) : 0.39)
    }
    if (!manual && this.playing === current) return
    this.playing = current
    for (const [id, gain] of Object.entries(this.score)) {
      glide(gain.gain, +(id === current), t, manual ? 0.11 : 0.65)
    }
    if (this.track) glide(this.track.gain.gain, 0.47, t, 0.1)
  }
  unlock() {
    if (this.unavailable) return
    try {
      this.startAudio()
      if (!this.musicPaused) this.track?.retry?.()
    } catch {
      // A denied audio device must never block the mission board.
      this.unavailable = true
      this.ctx?.close().catch(() => {})
      this.ctx = null
      this.main = null
      this.enabled = false
    }
  }
  startAudio() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume()
      return
    }
    const ctx = (this.ctx = new AudioContext())
    this.scoreStart = ctx.currentTime
    this.ready.then(()=>{if(!this.request&&this.ctx)this.restorePlaylist()})
    this.master = ctx.createGain()
    this.master.gain.value = +this.enabled
    this.master.connect(ctx.destination)
    document.addEventListener('visibilitychange', () => {
      glide(this.master.gain, +(this.enabled && !document.hidden), ctx.currentTime, 0.055)
    })
    this.buses = {}
    this.musicLevel = ctx.createGain()
    this.musicLevel.gain.value = 0.52
    this.musicLevel.connect(this.master)
    for (const [name, level] of Object.entries(this.volumes)) {
      const bus = this.buses[name] = ctx.createGain()
      bus.gain.value = level
      bus.connect(name === 'music' ? this.musicLevel : this.master)
    }
    this.main = this.buses.sfx
    this.startSongs()
    this.weatherBus = ctx.createGain()
    this.weatherBus.gain.value = 0
    this.weatherBus.connect(this.main)

    // Stereo air, spray and receiver noise. Differing loop rates prevent
    // correlated wind and waterfall textures. No downloads or worklet threads.
    this.noise = ctx.createBuffer(2, Math.round(ctx.sampleRate * 2.8), ctx.sampleRate)
    let seed = 81729
    for (let ch = 0; ch < 2; ch++) {
      const pcm = this.noise.getChannelData(ch)
      for (let i = 0; i < pcm.length; i++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        pcm[i] = seed / 2147483648 - 1
      }
    }
    this.wind = this.air(0.72, 54, 480)
    // Low, broadband downwash fills gaps between passes as lift comes on.
    this.downwash = this.air(0.82, 63, 240)
    this.water = this.air(0.93, 73, 2200)
    this.motor = this.air(1.15, 490, 1700)
    // Narrow, slightly detuned gear mesh plus brush hiss through the same
    // envelope. The motor only turns while the winch advances.
    this.gear = [1, 2.012].map((ratio) => {
      const src = ctx.createOscillator()
      const gain = ctx.createGain()
      gain.gain.value = ratio === 1 ? 0.205 : 0.1
      src.frequency.value = ratio * 375
      src.connect(gain).connect(this.motor.gain)
      src.start()
      return { src, ratio }
    })

    for (const name of ['voices', 'dispatch', 'rain', 'rotor', 'thunder', ...scoreIds]) {
      readBytes(new URL('./assets/' + name + '.mp3', document.baseURI))
        .then((b) => ctx.decodeAudioData(b))
        .then((buffer) => {
          if (['voices','dispatch','thunder'].includes(name)) {
            this[name] = buffer
            return
          }
          const gain = ctx.createGain()
          gain.gain.value = 0
          if (scoreIds.includes(name)) {
            gain.connect(this.buses.music)
            this.scoreBuffers[name] = buffer
            this.score[name] = gain
            this.startScore(name)
            this.mixScore(true)
            return
          }
          const src = ctx.createBufferSource()
          const [start, end] = seam(buffer, name)
          src.buffer = buffer
          if (name === 'rotor') src.playbackRate.value = 0.845
          src.loop = true
          src.loopStart = start
          src.loopEnd = end
          if (name === 'rotor') {
            // Keep the native 13.6 Hz blade rhythm. Carve space for the radio,
            // retain low blade weight and vary the reflected slap with height.
            this.load = filter(ctx, 'highshelf', 1250)
            src
              .connect(filter(ctx, 'lowshelf', 105, 0.7, 4))
              .connect(filter(ctx, 'peaking', 240, 0.84, -3))
              .connect(this.load)
              .connect(gain)
            this.reflection = ctx.createGain()
            this.reflection.gain.value = 0
            gain.connect(filter(ctx, 'lowpass', 1950)).connect(this.reflection)
            for (const sign of [-1, 1]) {
              const echo = ctx.createDelay(0.1)
              const pan = ctx.createStereoPanner()
              pan.pan.value = sign * 0.83
              echo.delayTime.value = sign < 0 ? 0.023 : 0.041
              this.reflection.connect(echo).connect(pan).connect(this.main)
            }
          } else src.connect(gain)
          gain.connect(this.main)
          const t = ctx.currentTime
          src.start(t, start + (t % (end - start)))
          this.channels[name] = { gain, src }
        })
        .catch(() => {
          this.missing = true
        })
    }
  }
  air(rate, low, high) {
    const ctx = this.ctx
    const src = ctx.createBufferSource()
    const gain = ctx.createGain()
    const pan = ctx.createStereoPanner()
    const tone = filter(ctx, 'lowpass', high)
    src.buffer = this.noise
    src.loop = true
    src.playbackRate.value = rate
    gain.gain.value = 0
    src
      .connect(filter(ctx, 'highpass', low))
      .connect(tone)
      .connect(gain)
      .connect(pan)
      .connect(this.main)
    src.start()
    return { gain, pan, tone }
  }
  toggle() {
    this.enabled = !this.enabled
    if (this.master) glide(this.master.gain, +this.enabled, this.ctx.currentTime, 0.035)
  }
  // Short transients are scheduled on the audio clock and stop themselves.
  pulse(freq, length = 0.095, delay = 0, level = 0.036, pan = 0, end = freq) {
    if (!this.ctx) return
    const ctx = this.ctx
    const start = ctx.currentTime + delay
    const node = ctx.createOscillator()
    const gain = ctx.createGain()
    const position = ctx.createStereoPanner()
    position.pan.value = pan
    node.frequency.setValueAtTime(freq, start)
    node.frequency.exponentialRampToValueAtTime(end, start + length)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(level, start + 0.006)
    glide(gain.gain, level * 0.68, start + 0.008, 0.03)
    glide(gain.gain, 0, start + length, 0.012)
    node.connect(gain).connect(position).connect(this.main)
    node.start(start)
    node.stop(start + length + 0.1)
  }
  burst(hz, length, level, delay = 0, pan = 0, bus = this.main) {
    const ctx = this.ctx
    const start = ctx.currentTime + delay
    const node = ctx.createBufferSource()
    const gain = ctx.createGain()
    const position = ctx.createStereoPanner()
    position.pan.value = pan
    node.buffer = this.noise
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(level, start + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
    node
      .connect(filter(ctx, 'bandpass', hz, 1.2))
      .connect(gain)
      .connect(position)
      .connect(bus)
    node.start(start, start % Math.max(0.1, 2.78 - length))
    node.stop(start + length + 0.02)
  }
  play(buffer, vol, delay = 0, pan = 0) {
    if (!buffer || !this.ctx) return
    const ctx = this.ctx
    const src = ctx.createBufferSource()
    const gain = ctx.createGain()
    const position = ctx.createStereoPanner()
    position.pan.value = pan
    gain.gain.value = vol
    src.buffer = buffer
    src.connect(gain).connect(position).connect(this.weatherBus)
    src.start(ctx.currentTime + delay)
  }
  radio() {
    if (!this.ctx || this.spokenCue || this.ctx.currentTime < (this.lastCall ?? -1) + 0.22) return
    this.lastCall = this.ctx.currentTime
    this.radioUntil = this.lastCall + 0.5
    this.signalUntil = this.radioUntil
    this.mixScore()
    this.burst(1780, 0.22, 0.24)
    this.pulse(835, 0.062, 0.031, 0.058, 0, 810)
    this.pulse(1160, 0.093, 0.136, 0.052, 0, 1140)
    this.burst(970, 0.14, 0.105, 0.24)
  }
  impact(strength) {
    this.pulse(128, 0.14, 0, strength * 0.096, 0, 47)
    this.burst(270, 0.41, strength * 1.15, 0, -0.28)
    this.burst(790, 0.18, strength * 0.34, 0.061, 0.22)
  }
  update(mode, f) {
    if (!this.ctx) return
    if (mode !== 'loading') this.pauseMusic(mode === 'pause')
    const t = this.ctx.currentTime
    const active = mode === 'flight' && !!f
    const storm = f?.weather.rain || 0
    const same = this.flight === f
    const searching = active && f.stage === 'search'
    const moving = active && same && !f.landed && f.progress > this.progress && f.ready
    const speed = active ? clamp(f.speed / 46) : 0
    const climb = active ? clamp(f.vy / 16, -1, 1) : 0
    const load = active ? clamp(0.4 + climb * 0.38 + speed * 0.26 + Math.abs(f.bank) * 0.56) : 0
    sceneAudio(this,active ? f : null)
    const speech = t < this.radioUntil
    this.inFlight = active
    this.film = active && !!(f.dispatch || f.cinematic || f.arrival || f.apron?.enter)
    this.warning = active && (moving || f.tuning || (!f.landed && (f.fuel < 18 || f.damage > 70)))
    if (!active) this.holdVoice = 0
    if (active) {
      const nearby = f.stage === 'site' && dist(f, f.task) < (this.urgent ? 340 : 260)
      this.urgent = !f.apron && !f.dispatch && (nearby || (!f.landed && (
        f.fuel < 18 || f.damage > 70 || f.stage === 'search' || storm > (this.urgent ? 0.78 : 0.92)
      )))
    } else if (!f || mode === 'results') this.urgent = false
    this.mixScore()
    const coast = mode === 'results' && f?.stage === 'won'
    // Slight governor response and variable airflow under the disc break
    // up repeated transients without changing the recording's blade count.
    const wash = Math.sin(3.49 * t + Math.sin(1.07 * t)) + 0.53 * Math.sin(8.3 * t)
    if (active && (!same || f.landed)) this.spinup = t
    const spool = active ? clamp((t - this.spinup) / 1.75) : 1
    const power = active && !f.dispatch ? (f.landed ? 0.32 : 0.432 + load * 0.155 + 0.043 * spool) * (1 + 0.075 * wash) : 0
    const levels = {
      rotor: f?.dispatch ? 0 : (f?.apron ? 0.42 + 0.29*clamp(1-f.apron.distance/9) + 0.29*clamp(f.apron.enter/3.7) : 1) * power * (speech ? 0.75 : moving ? 0.73 : 1),
      rain: active ? storm * (searching ? 1 : 1.23) : 0.16,
    }
    for (const [name, { gain, src }] of Object.entries(this.channels)) {
      glide(
        gain.gain,
        levels[name],
        t,
        coast && name === 'rotor'
          ? 0.95
          : speech
            ? 0.043
            : name === 'rotor'
              ? 0.15
              : name === 'rain'
                ? 0.41
                : 0.8,
      )
      if (name === 'rotor' && coast) {
        glide(src.playbackRate, 0.47, t, 1.2)
        glide(this.load.gain, -6, t, 0.7)
      } else if (name === 'rotor' && active) {
        glide(
          src.playbackRate,
          (f.landed ? 0.885 : 0.985 + climb * 0.051 + speed * 0.046) +
            wash * 0.012 -
            (f.landed ? 0 : 0.105 * (1 - spool)),
          t,
          0.21,
        )
        glide(this.load.gain, f.landed ? -3.1 : 0.2 + 2.5 * load + 1.05 * wash, t, 0.22)
        glide(this.reflection.gain, 0.053 + 0.14 * Math.exp(-f.agl / 27), t, 0.27)
      }
    }
    glide(
      this.downwash.gain.gain,
      active ? power * (0.185 + 0.145 * load) * (moving ? 0.54 : 1) : 0,
      t,
      coast ? 0.7 : 0.19,
    )
    glide(this.downwash.tone.frequency, 184 + 156 * load + 26 * wash, t, 0.22)
    glide(this.weatherBus.gain, searching ? 0.73 : +active, t, 0.08)
    glide(this.motor.gain.gain, moving ? 0.109 : 0, t, moving ? 0.06 : 0.032)
    if (!active) {
      glide(this.wind.gain.gain, 0, t)
      glide(this.water.gain.gain, 0, t)
      if (mode === 'results' && this.mode !== mode && f) {
        if (f.fail) {
          this.impact(1.05)
          this.pulse(504, 0.25, 0.37, 0.05, 0, 222)
        } else this.impact(0.46)
      }
      this.mode = mode
      return
    }
    if (f.apron) {
      const a = f.apron,
        beat = Math.floor(a.phase / Math.PI)
      if (a.walk > 0.5 && beat !== this.stride && !a.enter)
        this.burst(360, 0.115, 0.205, 0, beat % 2 ? 0.18 : -0.18)
      if (a.enter >= 2.6 && this.apronTime < 2.6) this.impact(0.7)
      this.apronTime = a.enter
      this.stride = beat
    }
    const wind = f.weather
    const gust = clamp(speed * 0.72 + wind.wind * (0.05 + 0.013 * Math.sin(f.clock * 1.85)))
    glide(
      this.wind.gain.gain,
      (0.131 * gust + (f.landed ? 0.012 : 0.025 + 0.025 * load)) * (speech ? 0.67 : searching ? 0.64 : 1),
      t,
      0.29,
    )
    glide(this.wind.tone.frequency, 220 + 790 * gust, t, 0.31)
    glide(this.wind.pan.pan, clamp(Math.cos(wind.dir - f.yaw) * 0.3 - f.bank, -0.64, 0.64), t, 0.23)

    // The falls radiate over the height of the cliff. The river is a wide,
    // quieter source directly across the pilot's current northing.
    const falls = landmarks[0]
    const stream = { x: river(f.z), z: f.z }
    const spray = 1 / (1 + (dist(f, falls) / 69) ** 2 + ((f.y - 95) / 120) ** 2)
    const current = 1 / (1 + (dist(f, stream) / 63) ** 2 + ((f.y - wind.flood) / 46) ** 2)
    const water = spray > current ? falls : stream
    const swell = 1 + 0.087 * Math.sin(f.clock * 1.36) + 0.047 * Math.sin(f.clock * 3.28)
    glide(
      this.water.gain.gain,
      (speech ? 0.055 : moving ? 0.046 : 0.1) * spray * swell + 0.067 * current,
      t,
      0.29,
    )
    glide(this.water.tone.frequency, 900 + 1590 * spray * swell + 610 * current, t, 0.32)
    glide(this.water.pan.pan, side(f, water) * 0.64 * clamp(dist(f, water) / 34), t, 0.24)
    if (wind.flash && (!same || !this.flashed)) {
      const delay = 0.38 + (1 - storm) * 1.5
      const pan = Math.cos(wind.dir - f.yaw) * 0.35
      this.play(this.thunder, 2.37, delay, pan)
      this.burst(85, 1.74, 1.17, delay + 0.075, pan, this.weatherBus)
      this.burst(137, 2.12, 0.48, delay + 0.42, -pan, this.weatherBus)
    }
    this.flashed = wind.flash
    if (!same || this.stage !== f.stage) this.next = 0
    if (same && this.mode === mode) {
      if (f.damage > this.damage) this.impact(0.93)
      else if (f.landed && !this.landed) this.impact(0.47)
      if (f.stage === 'home' && this.stage === 'site') {
        this.impact(0.48)
        this.pulse(1510, 0.11, 0.29, 0.047)
      }
      if (f.ready && !this.rescueReady && t >= this.lockUntil) {
        this.pulse(1430, 0.074, 0, 0.042, 0, 1510)
        this.lockUntil = t + 2
      }
    }
    if (f.stage === 'search' && t >= this.next && !speech) {
      const d = dist(f, f.task)
      const near = clamp(1 - d / 1450)
      const hz = 866 + near * 330
      const pan = side(f, f.task) * 0.81
      this.pulse(hz, 0.088, 0, 0.041 + near * 0.016, pan)
      if (f.thermal) this.pulse(hz, 0.042, 0.14, 0.031, pan)
      this.next = t + clamp(d / 630, 0.3, 1.5)
    }
    if (moving) {
      const hz = f.task.people ? 293 + 145 * f.progress : 416 - 120 * f.progress
      for (const { src, ratio } of this.gear) glide(src.frequency, hz * ratio, t, 0.09)
      // Ten audible marks map to ten equal portions of cable travel.
      // Releasing the control cuts the motor and the next mark immediately.
      const mark = Math.floor(f.progress * 10)
      if (!this.moving || mark !== Math.floor(this.progress * 10)) {
        const tick = 821 + mark * 54
        this.pulse(tick, 0.082, 0, 0.063)
        this.pulse(tick * 2, 0.034, 0, 0.012)
      }
    }
    if (!f.landed && (f.fuel < 18 || f.damage > 70) && !speech && !moving && t >= this.alertUntil) {
      this.pulse(488, 0.1)
      this.pulse(488, 0.1, 0.17)
      this.alertUntil = t + 9
    }
    this.moving = moving
    this.flight = f
    this.mode = mode
    this.stage = f.stage
    this.damage = f.damage
    this.progress = f.progress
    this.landed = f.landed
    this.rescueReady = f.ready
  }
}
