import {setupTouch,touchEnabled,toggleTouch} from './touch.js'
import {touchChoice} from './interface.js'
import {settings, mountSettings, bindKey, logicalCode, keyHint, hints, refreshHints,refreshMusic} from './settings.js'
import { dialogue } from './speech.js'
import { extraHint } from './objectives.js'
import { mouseLook } from './look.js'
import { disembark } from './departure.js'
import { stations, nextStation, countOnline, startTuning, tune, signal } from './relays.js'
import { walkHud, radioHUD } from './instruments.js'
import { saveFlight, recoverFlight, forgetFlight } from './recovery.js'
import { loadWorld, openDevice, paintFrame } from './startup.js'
import { departure } from './departure.js'
import {
  step,
  createFlight,
  calls,
  dist,
  target,
  bearing,
  angle,
  clamp,
  home,
  height,
  range,
  tell,
  pads,
  total,
  landmarks,
} from './flight.js'
import { clearance } from './valley.js'
import { drawMap } from './map.js'
import { FlightAudio } from './audio.js'
import {
  credits, loading, icon,
  button,
  tool,
  title,
  controls,
  board,
  results,
  pause,
  chart,
  forecast,
  clock,
  distance,
} from './interface.js'

const $ = (id) => document.getElementById(id),
  keys = new Set()
const stored = {
  best: {},
  found: [],
  audio: true, sharpness:65,
  flights: 0, relays: 0, chapter:false, stats:{km:0,jobs:0,photos:0},
  motion: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
}
try {
  const data = JSON.parse(localStorage.getItem('kora-v1'))
  if (data && typeof data === 'object') {
    if(Number.isFinite(data.sharpness))stored.sharpness=clamp(data.sharpness,0,100)
    if(Number.isInteger(data.relays))stored.relays=data.relays&15
    if (Array.isArray(data.found)) stored.found = data.found.filter((x) => typeof x === 'string')
    if (data.best && typeof data.best === 'object')
      for (let i = 0; i < calls.length; i++)
        if (Number.isFinite(data.best[i]) && data.best[i] > 0) stored.best[i] = data.best[i]
    if (Number.isSafeInteger(data.flights) && data.flights >= 0) stored.flights = data.flights
    stored.chapter=data.chapter===true
    for(const k of Object.keys(stored.stats)){
      const v=data.stats?.[k]
      if((k==='km'?Number.isFinite(v):Number.isSafeInteger(v))&&v>=0)stored.stats[k]=v
    }
    for (const key of ['motion', 'audio']) if (typeof data[key] === 'boolean') stored[key] = data[key]
  }
} catch {}
const save = () => {
  try {
    localStorage.setItem('kora-v1', JSON.stringify(stored))
  } catch {}
}
const sound = new FlightAudio(stored.audio)
let f,
  env,
  mode,
  back = 'title',
  sel = calls.findIndex((_, i) => !stored.best[i]),
  attempt = stored.flights,
  quality = 1
if (sel < 0) sel = 0
const mouse = mouseLook(()=>f,()=> mode==='flight',()=>show('pause'))
let toastTimer, photoBusy=false
function notify(message) {
  const n=$('photoNotice')
  n.hidden=false
  n.textContent=message
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>n.hidden=true,3000)
}
function photo() {
  if(photoBusy||!env)return
  photoBusy=true
  try{
    env.photograph(f,blob=>{
      photoBusy=false
      if(!blob){notify('4K capture unavailable in this browser');return}
      const a=document.createElement('a')
      a.download='Kora-'+Date.now()+'.jpg'
      a.href=URL.createObjectURL(blob)
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
      notify('4K photo  /  3840 × 2160')
    })
  }catch{photoBusy=false;notify('Could not save this frame')}
}
function fieldObstacle(x,z){
 let top=clearance(x,z)
 for(const p of stations) {
   const d=(x-p.x)**2+(z-p.z)**2
   if(d<(f?.apron?.roaming ? .77:2.3))top=Math.max(top,p.y+5.5)
 }
 return top
}
const finished = () => Object.keys(stored.best).length
const seed = (i) =>
  i === 1
    ? 2.1 + (attempt % 4) * 0.47
    : ([0.35, 2.65, 0.97, 1.6, 0.72, 0.5][i] + attempt * 2.23) % (2 * Math.PI)
function tools() {
  $('tools').innerHTML =
    tool('sound', stored.audio ? 'Mute audio' : 'Enable audio', stored.audio ? 'volume' : 'mute') +
    tool('full', 'Toggle fullscreen')
}
// Attach a close warning only during an active sortie. Leaving a menu or
// paused flight is always possible without a confirmation.
let lastSave = -Infinity
function guardExit(event) {
  if (mode !== 'flight' || !f?.launched || f.fail || f.stage === 'won') return
  event.preventDefault()
  event.returnValue = true
  show('pause')
}
function checkpoint() {
  if (!f?.launched || f.fail || f.stage === 'won') return
  saveFlight(f)
  lastSave = f.clock
}
const driveTaps = new Set(['KeyQ','KeyT','KeyE','KeyP','KeyF'])
let openingAt=0, tour='', replay=false
function updateTouchChoices(){
  for(const b of document.querySelectorAll('[data-act="touch"]')){
    b.setAttribute('aria-pressed',String(touchEnabled()))
    b.dataset.state=touchEnabled()?'On':'Off'
  }
}
function show(next) {
  if(next!=='results')openingAt=0
  if (mode === 'flight' && next !== 'flight') checkpoint()
  // Removing the final beforeunload listener during its own dispatch can
  // suppress Chrome's confirmation. Keep it inert while paused.
  if (!['flight', 'pause', 'chart'].includes(next)) removeEventListener('beforeunload', guardExit)
  keys.clear()
  if(!['flight','loading'].includes(next))mouse.unlock()
  if(next!=='flight')$('hud').classList.remove('unframed')
  mode = next
  const reel=$('showreel')
  if(mode==='title'&&!document.hidden){reel.muted=true;reel.play().catch(()=>{})}
  else reel.pause()
  document.body.dataset.mode = next
  $('world').classList.toggle('ir', !!f?.thermal && mode === 'flight')
  $('hud').hidden = mode !== 'flight'
  $('screen').hidden = mode === 'flight'
  $('tools').hidden = ['flight', 'chart'].includes(mode)
  $('screen').scrollTop = 0
  if(mode==='story'||mode==='storyPause'){
    story.pause(mode==='storyPause')
    $('tools').hidden=mode==='story'
    if(mode==='story'){
      $('screen').hidden=true
      $('screen').innerHTML=''
      prev=performance.now()
      return
    }
  }
  if (mode === 'flight') {
    addEventListener('beforeunload', guardExit)
    $('screen').innerHTML = ''
    $('quick').innerHTML =
      '<span><kbd>Space</kbd> Descend</span><span><kbd>T</kbd> Thermal</span>' +
      tool('pause', 'Pause flight (Esc)', 'pause')
    refreshHints()
    paint()
    return
  }
  const views = {
    notice:()=>'<section class="modal storyNotice" aria-labelledby="storyTitle">'+tool('back','Go back','close')+
      '<small>Prologue &nbsp; / &nbsp; Two Skips</small><h2 id="storyTitle">Before you play</h2>'+
      '<p>Play at least one rescue mission first to understand the story behind the prologue. You can also start the story now.</p>'+
      '<div class="launch">'+button('play-story','Continue to prologue','play','primary')+button('board','Choose a mission','list')+'</div></section>',
    storyPause:()=>drivePause(tour,stored.stats),
    storyEnd:()=>'<section class="modal"><small>Prologue complete</small><h2>Two Skips</h2><p>For Mira.</p><div class="launch">'+button('board','Mission board','list','primary')+button('prologue','Replay prologue','play')+button('title','Main menu','list')+'</div></section>',
    storyError:()=>'<section class="modal"><small>Kora Valley</small><h2>Drive interrupted</h2><p>Your mission progress is safe.</p><div class="launch">'+button(tour?'tour-'+tour:'prologue','Try again','retry','primary')+button('title','Main menu','list')+'</div></section>',
    title: () => title(finished(), recoverFlight()),
    controls,
    settings:()=>settings(sound,stored.motion,stored.sharpness),
    board: () => board(sel, stored, seed(sel)),
    pause: () => pause(f, stored.motion),
    results: () => results(f, finished(), !!openingAt,stored.chapter),
    chart: () => chart(f, stored.found),
    loading, credits,
    recovery: () =>
      '<section class="modal"><small>Kora Base</small><h2>' +
      (keepFlight ? 'Flight paused' : 'Launch interrupted') +
      '</h2><p>' +
      reason +
      '</p><div class="launch">' +
      button('recover', keepFlight ? 'Restore flight' : 'Retry launch', 'retry', 'primary') +
      button('board', 'Mission board', 'list') +
      '</div></section>',
    unavailable: () =>
      '<section class="modal"><h2>WebGL unavailable</h2><p>This window cannot start 3D graphics. Open the game in Chrome or Edge with hardware acceleration enabled, then try again.</p>' +
      button('recover', 'Try again', 'retry', 'primary') +
      button('title', 'Main menu', 'list') +
      '</section>',
  }
  $('screen').innerHTML = views[mode]()
  updateTouchChoices()
  if(mode==='board'&&touchEnabled()){
    document.querySelector('.board>p').textContent=sel>=6?'Use the drive stick to steer. Hold Brake to stop.':'Use the stick to move. Drag the view to look around. Tap the minimap for a waypoint.'
  }
  if(mode==='settings')mountSettings(sound,{
    motion:value=>{stored.motion=value;env?.motion(value);save()},
    sharpness:value=>{stored.sharpness=value;env?.sharpness(value);save()}
  })
  if(mode==='credits')trackInfo()
  if (mode === 'chart') drawMap($('chart'), f, true, stored.found)
}
let renderer
let story
function drivePause(id,stats) {
  const modes={cruise:'Free drive',courier:'Valley courier',scenic:'Photo trail'}
  const other=Object.keys(modes).filter(k=>k!==id)
  return '<section class="modal"><small>'+(id?'Car / '+modes[id]:'Prologue / Two Skips')+'</small><h2>Paused</h2>'+
    (id?'<p>'+stats.km.toFixed(1)+' km driven · '+stats.jobs+' deliveries · '+stats.photos+' photos</p>':'')+
    '<div class="launch">'+button('storyResume','Resume','play','primary')+
    (id?other.map(k=>button('change-'+k,modes[k],'compass')).join(''):'')+
    touchChoice()+button('storyBoard','Mission board','list')+button('storyMenu','Main menu','list','plain')+'</div></section>'
}
function switchTour(id){
  if(!story||!['cruise','scenic','courier'].includes(id))return
  if(id!==tour)sound.restartMusic()
  tour=id
  keys.clear()
  story.startTour(id)
  show('story')
}
async function launchStory(id=''){
  if(starting||story)return
  if(id&&!['cruise','scenic','courier'].includes(id))return
  tour=id
  replay=stored.chapter
  starting=true
  show('loading')
  stageCount=0
  progress((tour?'Free roam':'Two Skips')+' · Loading the road to Tal')
  try {
    await paintFrame()
    if(renderer)releaseWorld()
    interrupted=false
    const {makeStory}=await import('./prologue.js')
    story=await makeStory($('world'),sound,progress,r=>renderer=r,{
      mode:tour?'car':'prologue',tour:tour||'cruise',stats:{...stored.stats},
      onTourProgress:stats=>{stored.stats={...stats};save()}
    })
    prev=performance.now()
    sound.restartMusic()
    show('story')
  }catch(e){
    console.warn('Prologue loading',e.message)
    leaveStory('storyError')
  }finally{starting=false}
}
function leaveStory(destination){
  story?.stop()
  story=null
  if(renderer)releaseWorld()
  show(destination)
}
let lastStage = '',
  interrupted = false,
  starting = false
let nextIndex = 0,
  keepFlight = false,
  reason = ''
// Three's original shadow and sky textures do not survive context loss.
// Release the old canvas so the replacement starts with an empty GPU state.
function releaseWorld() {
  const old = $('world')
  const next = old.cloneNode(false)
  next.removeAttribute('width')
  next.removeAttribute('height')
  next.classList.remove('ir')
  old.replaceWith(next)
  env = null
  if (renderer) {
    const gl = renderer.getContext()
    renderer.dispose()
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
    renderer = null
  }
  quality = 1
  frameCost = frames = 0
}
function interruptedFlight() {
  if (interrupted) return
  interrupted = true
  keys.clear()
  nextIndex = f.index
  keepFlight = true
  reason =
    'The graphics connection stopped. Your flight is paused. Restore it to continue from the same position.'
  show('recovery')
}
document.addEventListener(
  'webglcontextlost',
  (e) => {
    if (e.target !== $('world')) return
    e.preventDefault()
    if (starting || interrupted) return
    if(story)return leaveStory('storyError')
    if (['flight', 'pause', 'chart'].includes(mode) || (['controls','settings'].includes(mode) && back === 'pause')) {
      interruptedFlight()
    } else if (env) {
      releaseWorld()
    }
  },
  true,
)
let stageCount=0
function progress(label) {
  const bar=$('loadBar')
  if(bar)bar.style.transform='scaleX('+(label==='Finishing preflight'?1:Math.min(.96,++stageCount/17))+')'
  lastStage = label
  if ($('preflight')) $('preflight').textContent = label
}
async function start(index, resume = false) {
  if (starting) return
  starting = true
  nextIndex = index
  keepFlight = resume
  stageCount=0
  show('loading')
  const flight = resume ? f : createFlight(index, seed(index))
  flight.relays=stored.relays
  if(flight.stage==='free' && !resume)flight.forecast=0
  if (!resume) {
    departure(flight)
    if(flight.task)flight.dispatch={t:0}
    flight.obstacle = clearance
    flight.found = [...stored.found]
  }
  if(flight.stage==='free')flight.obstacle=fieldObstacle
  try {
    await paintFrame()
    if (interrupted) releaseWorld()
    interrupted = false
    if (!env) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const canvas = $('world')
        try {
          progress('Starting graphics')
          await paintFrame()
          const gl = openDevice(canvas)
          if (!gl) {
            show('unavailable')
            return
          }
          env = await loadWorld(canvas, gl, flight, progress, (r) => {
            renderer = r
          })
          env.motion(stored.motion)
          env.sharpness(stored.sharpness)
          break
        } catch (error) {
          // Rebuild once on a fresh canvas after a failed draw, preserving every effect.
          releaseWorld()
          if (attempt !== 0 || /crew|pilot\.bin|local file/i.test(error?.message || '')) throw error
          progress('Retrying the flight camera')
          await paintFrame()
        }
      }
    }
    if (!env) throw Error('Graphics did not start')
    // Lay out the compass, map and instruments during preflight so font
    // discovery and first layout never block the cut from cabin to chase.
    if(flight.apron) {
      const instruments = $('hud')
      f = {...flight, apron:null,dispatch:null}
      instruments.style.opacity='.005'
      instruments.inert=true
      instruments.hidden=false
      try {
        hud()
        await paintFrame()
        await paintFrame()
      } finally {
        instruments.hidden=true
        instruments.style.opacity=''
        instruments.inert=false
        f=flight
      }
    }
    f = flight
    lastSave = -Infinity
    if (!resume) {
      forgetFlight()
      stored.flights = ++attempt
      save()
    }
    sound.restartMusic()
    sound.next = 0
    if(!flight.dispatch)sound.radio()
    prev = performance.now()
    show('flight')
  } catch (error) {
    reason =
      'The game stopped while ' +
      (lastStage || 'preparing the mission').toLowerCase() +
      '. Try again or return to the mission board.'
    if (/crew|pilot\.bin|local file/i.test(error.message || ''))
      reason = 'The crew files did not load. Reload the game and try the mission again.'
    console.warn('Mission startup', lastStage, String(error?.message || '').slice(0, 140))
    if (renderer) releaseWorld()
    show('recovery')
  } finally {
    starting = false
  }
}

sound.onMusicChange = () => trackInfo()
function trackInfo(message){
  if(mode==='settings')return refreshMusic(sound,message)
  if(mode!=='credits')return
  $('trackName').textContent=message||sound.track?.status||(Number.isInteger(sound.musicId)?'Saved playlist':sound.track?.name||'No local file')
  $('trackName').title=sound.track?.name||''
  document.querySelector('[data-act=clearTrack]').hidden=sound.musicId!=='local'
}
function act(a) {
  if(a==='later'){openingAt=0;show('results');return}
  if(a==='storyBoard'){sel=tour?7:6;return leaveStory('board')}
  if(a.startsWith('tour-'))return launchStory(a.slice(5))
  if(a.startsWith('change-'))return switchTour(a.slice(7))
  if(a==='touch'){
    if(toggleTouch())mouse.unlock()
    keys.clear()
    if(mode==='board')show('board')
    else updateTouchChoices()
    return
  }
  if(a==='prologue'){back=mode;show('notice');return}
  if(a==='play-story')return launchStory()
  if(a==='storyMenu')return leaveStory('title')
  if(a==='storyPause')return show('storyPause')
  if(a==='storyResume')return show('story')
  if(a==='storySkip')return story?.skip()
  if(a==='settings'){back=mode;show(a);return}
  if(a==='pick'){
    const input=document.createElement('input')
    input.type='file'
    input.accept='audio/*'
    input.onchange=async()=>{
      const file=input.files[0]
      if(!file)return
      try{await sound.useFile(file);trackInfo()}
      catch{trackInfo('Audio unavailable')}
    }
    input.click()
    return
  }
  if(a==='clearTrack'){sound.clearTrack();trackInfo();return}
  if (a === 'continue') {
    const recovered = recoverFlight()
    if (!recovered) return show('title')
    f = recovered
    sel = f.index
    f.obstacle = clearance
    f.found = [...stored.found]
    start(f.index, true)
    return
  }
  if (a === 'recover') {
    start(nextIndex, keepFlight)
    return
  }
  if (a === 'motion') {
    stored.motion = !stored.motion
    env.motion(stored.motion)
    save()
    show('pause')
    return
  }
  if (a === 'sound') {
    sound.toggle()
    stored.audio = sound.enabled
    if(mode==='settings')refreshMusic(sound)
    tools()
    save()
    return
  }
  if (a === 'full') {
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen?.()
    change?.catch(() => {
      $('tools').querySelector('[data-act=full]').title = 'Fullscreen unavailable in this window'
    })
    return
  }
  if(a==='credits'){ back=mode; show('credits');return }
  if (a === 'controls') {
    back = mode
    show('controls')
    return
  }
  if (a === 'back') {
    show(back)
    return
  }
  if (a === 'resume') {
    show('flight')
    return
  }
  if (a === 'board' || a === 'title' || a === 'pause') {
    if (a === 'board' && mode === 'results' && !f.fail)
      sel = Math.max(
        0,
        calls.findIndex((_, i) => !stored.best[i]),
      )
    show(a)
    return
  }
  if (a.startsWith('select-')) {
    sel = +a.split('-')[1]
    show('board')
    if(innerHeight<685||innerWidth<761)document.querySelector('.brief').scrollIntoView({block:'end'})
    return
  }
  if (a === 'map') show(mode === 'chart' ? 'flight' : 'chart')
  if (a === 'fly'&&sel<=5) start(sel)
  if (a === 'free') start(5)
  if (a === 'restart') start(f.index)
}
document.addEventListener('click', (e) => {
  // The first gesture unlocks the soundtrack even on the title artwork.
  if (!sound.ctx || sound.ctx.state === 'suspended' || sound.track?.retry) sound.unlock()
  if (e.target.id === 'chart' && f?.stage === 'free') {
    const r = e.target.getBoundingClientRect(),
      x = clamp(((e.clientX - r.left) / r.width) * 1800 - 900, -range, range),
      z = clamp(((e.clientY - r.top) / r.height) * 1800 - 900, -range, range)
    f.waypoint = { name: 'Waypoint', x, z, y: Math.max(height(x, z), 8) }
    drawMap(e.target, f, true, stored.found)
    return
  }
  const btn = e.target.closest('[data-act]')
  if (!btn || btn.disabled) return
  const action=btn.dataset.act
  act(action)
  if(['fly','free','continue','restart','resume','recover'].includes(action) && ['loading','flight'].includes(mode))!touchEnabled()&&mouse.capture()
})
addEventListener('keydown', (e) => {
  if(e.isTrusted&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&(!sound.ctx||sound.ctx.state==='suspended'))sound.unlock()
  if(mode==='settings'&&bindKey(e))return
  const k = logicalCode(e.code)
  if (mode === 'flight' && e.code.startsWith('Control')) {
    keys.clear()
    tell(f, 'Use '+keyHint('Space')+' to descend. Ctrl + W closes the tab.', 4)
    return
  }
  if (e.altKey || e.metaKey || e.ctrlKey) return
  if(mode==='story'||mode==='storyPause'){
    if(e.code==='Escape'&&!e.repeat)show(mode==='story'?'storyPause':'story')
    else if(mode==='story'&&['KeyW','KeyS','KeyA','KeyD','Space','Enter','KeyE','KeyF','KeyP','KeyQ','KeyT','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k)){
      e.preventDefault()
      if(k==='Enter'){if(!e.repeat&&!tour)story.skip()}
      else if(!e.repeat || !driveTaps.has(k))keys.add(k)
    }
    return
  }
  if (k === 'Escape') {
    if (e.repeat || mouse.justLost()) return
    if (mode === 'flight') act('pause')
    else if (mode === 'pause' || mode === 'chart'){act('resume');!touchEnabled()&&mouse.capture()}
    else if (['controls','credits','settings','notice'].includes(mode)) act('back')
    else if (mode === 'board') show('title')
    return
  }
  if (k === 'KeyM' && !f?.cinematic && !f?.tuning && (!f?.apron||f?.apron?.roaming) && ['flight', 'chart'].includes(mode)) {
    e.preventDefault()
    if (!e.repeat){act('map');if(mode==='flight')!touchEnabled()&&mouse.capture()}
    return
  }
  if (k === 'KeyR' && !f?.tuning && ['pause', 'flight', 'results'].includes(mode)) {
    e.preventDefault()
    if (!e.repeat) act('restart')
    return
  }
  if (mode !== 'flight') return
  e.preventDefault()
  if (e.repeat) return
  if(f.dispatch && k!=='Enter' && k!=='KeyP' && k!=='KeyH')return
  if(k==='KeyP'){photo();return}
  if(k==='KeyV'){mouse.reset();return}
  if(k==='KeyH'&&!f.tuning){$('hud').classList.toggle('unframed');return}
  if(k==='KeyQ' && f.apron?.roaming){
    keys.clear()
    $('hud').classList.remove('unframed')
    if(f.tuning)f.tuning=null
    else if(!startTuning(f))notify('Walk within 5 m of a weather antenna.')
    else sound.radio()
    hud()
    return
  }
  if(f.tuning){
    if(k==='Enter' && f.tuning.read){f.tuning=null;keys.clear();hud();return}
    keys.add(k)
    return
  }
  if(k==='KeyB'&&f.stage==='free'&&f.relays===15&&!f.cinematic){
    f.forecast=((f.forecast||0)+1)%3
    notify(['Live weather','Clear skies','Monsoon storm'][f.forecast])
    sound.radio()
    return
  }
  if(k==='KeyF' && f.stage==='free'&&!f.cinematic){
    if(f.apron){if(f.apron.distance<1.24)f.apron.enter=.001;else notify('Walk to the cockpit door or press '+keyHint('Enter')+' to return.')}
    else if(!disembark(f))notify(f.landed?'Door blocked. Land on flatter ground.':'Land before stepping out.')
    keys.clear()
    hud()
    return
  }
  if (k === 'KeyT' && !f.apron && !f.cinematic) {
    f.thermal = !f.thermal
    $('world').classList.toggle('ir', f.thermal)
    sound.radio()
  }
  if (k === 'Enter' && (f.apron || f.cinematic)) {
    step(f, new Set([k]), 1 / 120)
    keys.clear()
    paint()
    return
  }
  keys.add(k)
})
addEventListener('keyup', (e) => {
  const k = logicalCode(e.code)
  // A quick tap can start and finish between two frames. The car consumes it once.
  if (mode === 'story' && tour && driveTaps.has(k)) return
  keys.delete(k)
})
addEventListener('pagehide', () => {
  if (mode === 'flight') checkpoint()
})
addEventListener('blur', () => {
  keys.clear()
  if(mode==='story')show('storyPause')
  if (mode === 'flight') show('pause')
})
document.addEventListener('visibilitychange', () => {
  if(mode==='title'){const v=$('showreel');if(document.hidden)v.pause();else v.play().catch(()=>{})}
  if(document.hidden&&mode==='story')show('storyPause')
  if (document.hidden && mode === 'flight') show('pause')
})
function finish() {
  forgetFlight()
  if(!f.fail&&!finished()&&!stored.chapter)openingAt=performance.now()+9000
  if (!f.fail) stored.best[f.index] = Math.max(stored.best[f.index] || 0, total(f))
  save()
  sound.radio()
  show('results')
}
function text(id, s) {
  const el = $(id)
  if (el.textContent !== s) el.textContent = s
}
function html(id, s) {
  s=hints(s)
  const el = $(id)
  if (el.last !== s) {
    el.innerHTML = s
    el.last = s
  }
}
const sectors = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
// One revolution plus six spare labels at either end lets the strip cross north seamlessly.
for (let deg = -90; deg <= 450; deg += 15) {
  const mark = document.createElement('span')
  const value = (deg + 360) % 360
  mark.textContent = sectors[value / 45] || String(value).padStart(3, '0')
  if (value % 45 === 0) mark.className = 'cardinal'
  mark.style.left = deg * 3 + 'px'
  $('scale').append(mark)
}
$('systems').innerHTML =
  '<div>' +
  icon('wind') +
  '<span id="forecast"></span><span id="wind"><svg id="vane" aria-hidden="true" viewBox="0 0 16 16"><path d="M8 15V1M3 7L8 1L13 7"/></svg><span id="windSpeed"></span></span></div>' +
  '<div>' +
  icon('clock') +
  '<span id="elapsed"></span><i></i><span id="bridge"></span></div>'

function gauge(id, level, critical) {
  const percent = Math.ceil(clamp(level, 0, 100))
  const el = $(id)
  if (el.last !== percent) {
    el.last = percent
    text(id + 'Value', percent + '%')
    el.style.setProperty('--level', percent / 100)
  }
  el.classList.toggle('critical', critical)
}
function prompts(p, d, turn) {
  const lift = '<kbd>Shift</kbd> Lift',
    down = '<kbd>Space</kbd> Descend'
  if (f.landed) {
    const safe = [home, ...pads].some((a) => dist(f, a) < 23) && (f.damage > 0 || f.fuel < 100)
    if(f.stage==='free')return '<kbd>F</kbd> Step out &nbsp; · &nbsp; <kbd>Shift</kbd> Take off'
    return (
      (!f.launched ? '' : safe ? 'Servicing aircraft &nbsp; · &nbsp; ' : 'Landed &nbsp; · &nbsp; ') +
      lift +
      ' to take off &nbsp; · &nbsp; ' +
      down
    )
  }
  if (f.stage === 'search' && d < 165)
    return f.thermal ? 'Follow the radio pulse' : '<kbd>T</kbd> Enable thermal vision'
  if (p && d <= (f.stage === 'home' ? 21 : 25)) {
    if (f.speed >= 6) return 'Release movement keys to hover'
    if (f.stage === 'home') return down + ' to land'
    if (f.stage === 'free') return down + ' to land at your waypoint'
    if (f.agl > 35) return down + ' to 4–35 m'
    if (f.agl < 4) return down + ' for automatic transfer'
    if (!f.ready) return 'Release lift and descent to stabilize'
    return (
      '<kbd>Space</kbd> Land &nbsp; · &nbsp; Hold <kbd>E</kbd> to ' +
      (f.task.people ? 'winch aboard' : 'lower supplies')
    )
  }
  if (f.agl < 32 && d > 74) return lift + ' above the trees'
  if(!p)return nextStation(f)?'<kbd>M</kbd> Map &nbsp; · &nbsp; Land at '+nextStation(f).pad.name+' &nbsp; · &nbsp; <kbd>F</kbd> Step out':'<kbd>B</kbd> Weather &nbsp; · &nbsp; <kbd>P</kbd> 4K photo'
  if (Math.abs(turn) > 0.155)
    return (turn > 0 ? '<kbd>D</kbd> Turn right' : '<kbd>A</kbd> Turn left') + ' <span id="turnAngle"></span>'
  if (d < 70) return '<kbd>W</kbd> Ease into the ring &nbsp; · &nbsp; Release to hover'
  if (d > 130 && f.index === 2 && f.y < 235 && f.z > -250 && f.z < 465)
    return lift + ' above the cliff &nbsp; · &nbsp; 240 m route altitude'
  return '<kbd>W</kbd> Fly forward &nbsp; · &nbsp; <kbd>A</kbd> <kbd>D</kbd> Turn'
}
const arrivals = {
  rescue: 'Boarding survivors',
  delivery: 'Ground handoff',
  base: 'Welcome home',
  pad: 'Safe touchdown',
  waypoint: 'Waypoint reached',
  search: 'Signal check',
}
function hud() {
  const a = f.apron,
    film = f.cinematic || !!a?.enter || !!f.dispatch
  $('world').classList.toggle('ir', f.thermal && !film)
  walkHud(f,env.project)
  radioHUD(f)
  if (a || film) text('skipLabel', a ? a.roaming?'Return to cockpit':'Board now' : 'Skip cutscene')
  $('hud').dataset.phase = film ? 'film' : a ? 'walk' : 'flight'
  text('dialogue',dialogue(f)?.caption || '')
  if (a || film) {
    if(f.dispatch) {
      text('sequenceTitle',f.dispatch.t<2?'Crew quarters':f.task.name)
      text('sequencePlace',f.dispatch.t<2?'Kora Base':'Rescue call 0'+(f.index+1))
      text('skipLabel','Skip intro')
      return
    }
    const near = a && a.distance < 1.24
    text(
      'sequenceTitle',
      a
        ? a.enter
          ? 'Boarding  /  SAR 07'
          : f.task?.name || 'Free flight'
        : f.arrival
          ? arrivals[f.arrival.kind]
          : f.task?.people
            ? 'Rescue hoist'
            : 'Supply drop',
    )
    text('sequencePlace', a ? a.roaming?'Kora Valley':'Kora Base' : f.arrival?.place || f.task?.site || 'Kora Valley')

    if (!film) {
      text('doorRange', near ? 'Cockpit door' : a.distance.toFixed(1) + ' m to cockpit')
      html(
        'doorHelp',
        near
          ? '<kbd>E</kbd> Board helicopter'
          : a.roaming?'<kbd>WASD</kbd> Walk &nbsp; <kbd>Shift</kbd> Jog &nbsp; <kbd>M</kbd> Map':'<kbd>W</kbd> Forward <kbd>S</kbd> Back <kbd>A</kbd><kbd>D</kbd> Sideways',
      )
    }
    return
  }
  const p = target(f),
    d = p ? dist(f, p) : Infinity,
    turn = p ? angle(bearing(f, p) - f.yaw) : 0,
    w = f.weather
  const homeward = f.stage === 'home',
    search = f.stage === 'search'
  const name = homeward
    ? 'Kora Base'
    : search
      ? 'Radio search area'
      : f.task?.site || p?.name || 'Kora Valley'
  text('phase', homeward ? 'Return to base' : f.task?.kind || 'Free flight  /  Stormwatch')
  text('dest', name)
  text(
    'instruction',
    homeward
      ? 'Land on the H pad'
      : search
        ? 'Thermal scan within 200 m'
        : f.stage === 'free'
          ? countOnline(f)+' / 4 relays  ·  '+stored.found.length+' / 6 landmarks'
          : touchEnabled()?'Land in the circle or hover and hold Winch':'Land in circle or hover and hold '+keyHint('E'),
  )
  const heading = ((f.yaw * 180) / Math.PI + 360) % 360
  const hdg = Math.round(heading) % 360
  text('sector', sectors[Math.round(hdg / 45) % 8])
  text('degrees', String(hdg).padStart(3, '0') + '°')
  $('scale').style.transform = 'translateX(' + (-heading * 3).toFixed(1) + 'px)'
  const offset = (turn * 180) / Math.PI
  const bug = $('bug')
  if (bug.hidden !== !p) bug.hidden = !p
  if (p) {
    bug.style.left = 'clamp(10px, 50% + ' + (offset * 3).toFixed(1) + 'px, 100% - 10px)'
    bug.classList.toggle('ready', f.ready)
    const end = clamp(innerWidth - 610, 200, 316) * 0.5 - 10
    bug.classList.toggle('turnLeft', offset * 3 < -end)
    bug.classList.toggle('turnRight', offset * 3 > end)
  }
  text('forecast', forecast(w.rain))
  $('vane').style.transform = 'rotate('+Math.round((w.dir+Math.PI*.5-f.yaw)*180/Math.PI)+'deg)'
  text('windSpeed',Math.round((f.gust??w.wind)*3.6)+' km/h')
  $('wind').classList.toggle('rough',Math.abs(f.turbulence||0)>.5)
  text('elapsed', clock(f.time))
  text('bridge', w.closed ? 'Bridge flooded' : 'Bridge open')
  $('bridge').classList.toggle('closed', w.closed)
  let danger = ''
  if (!f.landed && f.speed > 8) {
    const high = Math.max(...[0.7, 1.5, 2.4, 3.4].map((dt) => height(f.x + dt * f.vx, f.z + dt * f.vz)))
    if (high > f.y - 6) danger = 'Terrain ahead  ·  Climb'
    else if (high > f.y - 26) danger = 'Check canopy clearance'
  }
  if (Math.max(Math.abs(f.x), Math.abs(f.z)) > range - 40) danger = 'Valley boundary  ·  Turn back'
  else if (f.fuel < 18) danger = 'Low fuel  ·  Land on an H pad'
  else if (f.damage > 70) danger = 'Critical damage  ·  Land on an H pad'
  else if (!danger && w.closed && !f.landed && dist(f,landmarks[1])<96 && d>35) danger = 'Tal Bridge flooded  ·  Stay airborne'
  else if (!danger && Math.abs(f.turbulence || 0)>.66) danger='Crosswind  ·  Turbulence'
  else if (!danger && w.rain > 0.84) danger = 'Storm  ·  Poor visibility'
  text('warning', danger)
  const pin = $('pin')
  if (pin.hidden !== !p) pin.hidden = !p
  if (p) {
    const person = f.stage === 'site' && f.task.people && d < 82
    const hoisting = person && f.progress >= 0.5
    const v = hoisting ? env.project(env.hook() || p, 0) : env.project(p, person ? 2.5 : 6)
    const side = v.behind || v.x < 8 || v.x > 92
    pin.style.left = (side ? (turn > 0 ? 91 : 9) : clamp(v.x, 10, 90)) + '%'
    // Leave room for the warning and thermal banner, including the pin's own height.
    const minTop = f.thermal && v.x < 25 ? 266 : 218
    pin.style.top = 'max(' + minTop + 'px, ' + (side ? 43 : clamp(v.y, 20, d < 60 ? 42 : 61)) + '%)'
    if (person && !side) {
      pin.style.top = 'max(' + (minTop - 22) + 'px, min(' + v.y + '%, 100% - 175px))'
    }
    const classes =
      (hoisting && !side ? 'crew lifting ' : person && !side ? 'crew ' : '') +
      (side ? (turn > 0 ? 'right' : 'left') : '') +
      (f.ready ? ' ready' : '')
    if (pin.className !== classes) pin.className = classes
    const tag = person ? (f.task.people === 1 ? 'Hiker' : f.task.people + ' people') : ''
    text(
      'pinText',
      hoisting ? 'On cable' : (tag ? tag + '  ·  ' : '') + distance(d) + (d < 82 ? ' across' : ''),
    )
  }
  text('speed', String(Math.round(f.speed * 3.6)))
  text('altitude', String(Math.max(0, Math.round(f.agl))))
  gauge('fuel', f.fuel, f.fuel < 18)
  gauge('damage', f.damage, f.damage > 70)
  text(
    'radio',
    f.index===1 && f.stage==='site' && !f.extra && dist(f,landmarks[1])<=100 ? extraHint(f,keyHint) : f.messageTime > 0
      ? f.message
      : search
        ? 'Beacon  ' + Math.round(clamp(1 - dist(f, f.task) / 1430) * 100) + '%'
        : extraHint(f,keyHint) || (f.index === 2
          ? 'Route altitude  ' + Math.round(f.y) + ' m'
          : ''),
  )
  $('action').classList.toggle('ready', f.ready)
  let cue = prompts(p,d,turn)
  if(touchEnabled()){
    cue=cue.replace(/<kbd>.*?<\/kbd>\s*/g,'').replace('Release movement keys','Release the stick').replace('Hold to','Hold Winch to').replace('Step out','Tap Exit')
    if(f.landed)cue=f.stage==='free'?'Tap Exit to walk · Lift to fly':'Hold Lift to take off'
  }
  html('prompt',cue)
  if ($('hoverBand')) text('hoverBand', Math.round(f.agl) + ' m AGL  /  4–35 m')
  if ($('turnAngle')) text('turnAngle', Math.round(Math.abs(offset)) + '°')
  if ($('winch').hidden !== !f.ready) $('winch').hidden = !f.ready
  if (f.ready) $('winchProgress').style.transform = 'scaleX(' + clamp(f.lock || 0) + ')'
  if ($('thermal').hidden !== !f.thermal) $('thermal').hidden = !f.thermal
  if (f.thermal) {
    text('irLabel', 'THERMAL  /  ON')
    const hot = f.task?.people && f.stage === 'site' && d < 300
    const heat = $('heat')
    const v = hot && env.project(p, 2)
    const hide = !v || v.behind
    if (heat.hidden !== hide) heat.hidden = hide
    if (!hide) {
      heat.style.left = v.x + '%'
      heat.style.top = v.y + '%'
    }
  }
  drawMap($('mini'), f, false, stored.found)
}
let prev = 0,
  lastHud = 0,
  lastSound = 0,
  frameCost = 0,
  frames = 0
function drawWorld() {
  try {
    env.render(f)
    return true
  } catch (error) {
    if (!renderer?.getContext().isContextLost())
      console.warn('Flight graphics', String(error?.message || '').slice(0, 140))
    interruptedFlight()
    return false
  }
}
function paint() {
  if (!drawWorld()) return
  hud()
}
const noKeys=new Set()
function frame(now) {
  let elapsed = now - prev,
    dt = clamp(elapsed / 1000, 0, 0.1)
  prev = now
  if(mode==='results'&&openingAt&&!document.hidden){
    text('countdown',String(Math.max(0,Math.ceil((openingAt-now)/1000))))
    if(now>=openingAt)launchStory()
  }
  if(mode==='story'){
    try {
      if(story.tick(dt,keys)){
        if(replay||tour)leaveStory('storyEnd')
        else {
          stored.chapter=true
          save()
          switchTour('cruise')
        }
      }
    }catch(e){
      console.warn('Prologue playback',e.message)
      leaveStory('storyError')
    }
  }
  if (mode === 'flight') {
    const stage = f.stage,
      known = f.found.length,
      msg = f.message
    while (dt > 0) {
      const tick=Math.min(dt,1/60)
      if(f.tuning) {
        step(f,noKeys,tick)
        if(tune(f,keys,tick)){
          stored.relays=f.relays
          save()
          sound.radio()
        }else if(!f.tuning.read && sound.ctx && stored.audio && f.clock>(f.pingAt||0)){
          const v=signal(f.tuning)
          sound.pulse(310+420*v,.055,0,.021)
          f.pingAt=f.clock+.36-.26*v
        }
      }else step(f, keys,tick)
      dt -= 1 / 60
    }
    if (f.found.length > known) {
      stored.found = [...f.found]
      save()
    }
    if (f.fail || f.stage === 'won') {
      finish()
    } else {
      if (f.launched && (f.clock - lastSave >= 1 || f.stage !== stage || (f.arrival && f.arrival.t === 0)))
        checkpoint()
      if ((f.stage !== stage || f.message !== msg) && !(stage!==f.stage && f.stage==='home')) sound.radio()

      if (!drawWorld()) {
        requestAnimationFrame(frame)
        return
      }
      if (now - lastHud >= 49 || f.stage !== stage) {
        hud()
        lastHud = now
      }
      if (elapsed > 0) {
        frameCost += Math.min(100, elapsed)
        frames++
      }
      if (frames >= 90 || (frames >= 12 && frameCost > 550)) {
        let q =
          frameCost / frames > 18.5
            ? Math.max(0.82, quality - 0.09)
            : frameCost / frames < 14.6
              ? Math.min(1, quality + 0.08)
              : quality
        if (q !== quality) {
          quality = q
          env.quality(q)
        }
        frameCost = frames = 0
      }
    }
  }
  if (!story && now - lastSound > 70) {
    sound.update(mode, f)
    lastSound = now
  }
  requestAnimationFrame(frame)
}
setupTouch()
tools()
show('title')
requestAnimationFrame(frame)
