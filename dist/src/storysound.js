import { lines } from './lines.js'
import { readBytes } from './resources.js'

// Decode alongside the scenery. The first radio call is less than a second
// into the shot, so fetching it on the first frame can lose the whole line.
export async function prepareDialogue(sound){
  if(!sound.ctx)return null
  try {
    return await sound.ctx.decodeAudioData(await readBytes('assets/story.mp3'))
  }catch{
    // The subtitles and camera still work without an audio decoder.
    return null
  }
}

// Each row is a single onscreen event. The short noise layers that follow
// share its start time and can all be silenced by disconnecting one bus.
const cues={
  river:[
    [5.12,[1960,.22,.17,0,-.23]],
    [14.03,[2390,.18,.16,0,.04]],
    [14.78,[2750,.15,.12,0,.28]]
  ],
  village:[
    [6.81,[420,.28,.34,0,-.25],[1480,.32,.095,.03,-.33]], // shove
    [7.66,[115,.94,1.05,0,.32],[435,.49,.55,.025,.3],[1780,.78,.18,.075,.2]], // rocks
    [8.07,[790,.18,.52,0,.14],[2150,.11,.29,.019,.12],[500,.38,.38,.061,.08]], // split rail
    [8.63,[184,.47,.94,0,-.09],[610,.16,.29,.012,-.08]], // timber
    [9.39,[243,.38,.5,0,-.14],[1120,.28,.12,.046,-.13]], // fall
    [10.06,[360,.64,.36,0,.31],[1550,1.07,.18,.06,.27]] // spray behind the pilot
  ]
}

export function storySound(sound,bank){
  const ctx=sound.ctx
  if(!ctx)return {tick:()=>{},pause:()=>{},stop:()=>{}}
  sound.update('title',null)
  const gain=(parent,level=0)=>{
    const node=ctx.createGain()
    node.gain.value=level
    node.connect(parent)
    return node
  }
  const ramp=(node,volume,time=.09)=>node.gain.setTargetAtTime(volume,ctx.currentTime,time)
  const voice=gain(sound.buses.voice,1),motor=gain(sound.buses.sfx)
  let active,source,reachedTal=false,paused=true,disposed=false
  let phase,lastTime=-1,fx,rumble
  const ratios=[1,2.04,3.05,4.12]
  const engine=ratios.map((ratio,i)=>{
    const osc=ctx.createOscillator()
    osc.connect(gain(motor,[.38,.29,.106,.04][i]))
    osc.type=i===0?'triangle':'sine'
    osc.frequency.value=28*ratio
    osc.start()
    return osc
  })
  function stopClip(){
    source?.stop()
    source=null
    active=null
  }
  function stopEffects(){
    rumble?.src.stop()
    rumble=null
    fx?.disconnect()
    fx=null
  }
  function chapter(level){
    if(sound.chapter===level)return
    sound.chapter=level
    sound.mixScore()
  }
  function mix({phase,s,driving},line){
    if(phase==='roam')return chapter(null)
    // Cue the second song at Tal once. Manual choices always take priority.
    if(!reachedTal&&(phase==='village'||phase==='return'||s>670)){
      reachedTal=true
      if(sound.musicId==='duet'&&sound.track&&sound.track.key!=='alicia')
        sound.track.play('alicia')
    }
    chapter(line&&bank&&sound.volumes.voice ? .072:driving ? .39:.195)
  }
  function effects(t){
    if(!fx)fx=gain(sound.buses.sfx,1)
    // The sound of the slope giving way builds under Mira's warning.
    // Follow scene time so pausing midway also freezes the build.
    if(phase==='village'&&t>=4.4&&t<8.36){
      if(!rumble){
        const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),bus=gain(fx)
        src.buffer=sound.noise
        src.loop=true
        filter.type='lowpass'
        filter.frequency.value=142
        src.connect(filter).connect(bus)
        src.start()
        rumble={src,bus}
      }
      const swell=Math.min(1,(t-4.4)/.45,(8.36-t)/.62)
      ramp(rumble.bus,swell*(.32+.12*(t-4.4)),.065)
    }else if(rumble){
      rumble.src.stop()
      rumble=null
    }
    // Honour an ordinary crossed frame, never a backlog after a seek.
    if(cues[phase])for(const [at,...layers] of cues[phase]){
      if(lastTime<at&&t>=at&&t-at<.18){
        for(const layer of layers)sound.burst(...layer,fx)
      }
    }
    lastTime=t
  }
  function tick(state,line){
    if(disposed||paused)return
    const {t,speed,driving}=state
    if(phase!==state.phase){
      stopClip()
      stopEffects()
      phase=state.phase
      lastTime=-1
    }
    if(phase==='roam')line=null
    mix(state,line)
    effects(t)
    // Drive the jaw from the recording even when the voice fader is muted.
    state.jaw=0
    const age=line?t-line.t:0
    if(line?.speaker==='Mira'&&bank&&age<line.duration){
      const samples=bank.getChannelData(0)
      const start=Math.floor((line.offset+age)*bank.sampleRate)
      const end=Math.min(start+Math.floor(bank.sampleRate*.048),samples.length)
      let energy=0
      for(let i=start;i<end;i+=4)energy+=samples[i]*samples[i]
      state.jaw=Math.min(1,Math.sqrt(energy*4/Math.max(1,end-start))*6.5)
    }
    if(active!==line)stopClip()
    if(line&&bank&&!active&&age<line.duration-.04){
      active=line
      source=ctx.createBufferSource()
      source.buffer=bank
      source.connect(voice)
      const offset=age<.10?0:age
      source.start(0,line.offset+offset,line.duration-offset)
      if(line.speaker==='Dispatch'&&!offset)sound.burst(1650,.13,.1,0,0,fx)
    }
    const v=Math.abs(speed)
    ramp(motor,driving?(.022+.026*v/18):0)
    const rpm=28+v*2.5-9*Math.floor(v/7)+.65*Math.sin(t*4)
    engine.forEach((osc,i)=>osc.frequency.setTargetAtTime(rpm*ratios[i],ctx.currentTime,.08))
    const {rain,rotor}=sound.channels
    if(rain)ramp(rain.gain,phase==='village'&&t<41.5 ? .69:.12,.46)
    if(rotor)ramp(rotor.gain,phase==='village'&&t>=33.8&&t<40.5 ? (t<36 ? .14:.32):0,.46)
  }
  function pause(value){
    paused=value
    sound.pauseMusic(value)
    if(!value)return
    stopClip()
    stopEffects()
    ramp(motor,0,.014)
    if(sound.channels.rotor)ramp(sound.channels.rotor.gain,0,.014)
    if(sound.channels.rain)ramp(sound.channels.rain.gain,0,.014)
  }
  function stop(){
    if(disposed)return
    disposed=true
    pause(true)
    engine.forEach(o=>o.stop())
    chapter(null)
    sound.pauseMusic(false)
    ;[motor,voice].forEach(n=>n.disconnect())
  }
  return {tick,pause,stop}
}
export function spoken(state){
  // A new line takes precedence over the previous caption's reading hold.
  return lines.findLast(l=>l.scene===state.phase&&l.t<=state.t&&state.t<=l.t+l.duration+.29)
}
