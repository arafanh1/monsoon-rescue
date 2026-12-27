import { physicalCode } from './keymap.js'
import { icon } from './interface.js'

const preference = 'kora-touch-v1'
let enabled = false, refresh
try { enabled = localStorage.getItem(preference) === 'on' } catch {}
export const touchEnabled = () => enabled
export function toggleTouch() {
  enabled = !enabled
  try { localStorage.setItem(preference, enabled ? 'on' : 'off') } catch {}
  refresh?.()
  return enabled
}

const el = id => document.getElementById(id)
const button = (key, label, alt = '', style = '') =>
  `<button type="button" tabindex="-1" data-key="${key}" class="${style}" ${alt ? 'aria-label="'+alt+'"' : ''}>${label}</button>`
const stick = label => `<div class="stick" data-key="move" aria-label="${label}">
  <i>▲</i><i>▶</i><i>▼</i><i>◀</i><span>${label}</span></div>`
const bank = side => button('Arrow'+side,side==='Left'?'↶ Bank':'Bank ↷','Bank '+side)
const group = (name, content) => '<div class="'+name+'">'+content+'</div>'

function scene() {
  if (!enabled) return ''
  if (document.body.dataset.mode === 'story') {
    const j = el('journey')
    if (j?.dataset.scene === 'roam') return j.classList.contains('inCamera') ? 'photo' : 'tour'
    return j?.classList.contains('driving') ? 'drive' : ''
  }
  if (document.body.dataset.mode !== 'flight') return ''
  const {phase} = el('hud').dataset
  if (phase === 'film') return 'film'
  if (phase === 'walk') {
    if (!el('receiver').hidden) return 'tune'
    if (el('field').hidden) return 'board'
    return el('trailCount').textContent.startsWith('4') ? 'exploreWX' : 'explore'
  }
  if (el('phase').textContent.startsWith('Free flight')) {
    return el('instruction').textContent.startsWith('4 / 4') ? 'freeWX' : 'free'
  }
  return phase === 'flight' ? 'flight' : ''
}

function layout(mode) {
  const pause = button('Escape',icon('pause'),'Pause','padPause')
  const photo = button('KeyP','Photo','Take 4K photo')
  const center = button('KeyV',icon('compass'),'Center view')
  const weather = mode.endsWith('WX') ? button('KeyB','Weather') : ''
  const action = label => button('KeyE',label,'','padAction')
  if (mode === 'film') return pause + button('Enter','Skip','','padSkip')
  if (mode === 'tune') return pause + group('padTools',
    button('KeyA','◀ Tune')+button('KeyD','Tune ▶')+button('KeyQ','Close'))
  if (mode === 'board' || mode.startsWith('explore')) {
    const roam = mode !== 'board'
    return pause + stick('Walk') + group('padRight',action('Board')+button('ShiftLeft','Jog')) +
      group('padTools', (roam ? button('KeyQ','Radio')+button('KeyM','Map')+weather : '')+center+photo) +
      button('Enter',roam ? 'Return' : 'Board now','','padSkip')
  }
  if (mode === 'photo') return group('padTools',button('KeyA','◀ Pan')+button('KeyD','Pan ▶')+
    button('KeyP','Take photo')+button('Space','Back'))
  if (mode === 'drive' || mode === 'tour') {
    const tour = mode === 'tour'
    return stick('Drive') + group('padRight',(tour ? action('Interact') : '') + button('Space','Brake')) +
      (tour ? group('padTools',button('KeyQ','U-turn')+button('KeyF','Cruise')+button('KeyT','Light')+photo) : '')
  }
  const free = mode.startsWith('free')
  return pause + stick('Fly') +
    group('padRight',button('ShiftLeft','▲ Lift')+button('Space','▼ Down')+
      (free ? button('KeyF','Exit','Step out of helicopter','padAction') : action('Winch · hold'))+bank('Left')+bank('Right')) +
    group('padTools',button('KeyT','Thermal')+center+photo+weather)
}

export function setupTouch() {
  if (refresh) return
  const pad = document.createElement('div')
  pad.id = 'touchPad'
  document.body.append(pad)
  const world = el('world'), contacts = new Map(), held = new Map()
  let stage = ''
  // Reference count a key when two contacts share an action. Keep the
  // original physical code until release even if a binding changes.
  function send(type, code) {
    window.dispatchEvent(new KeyboardEvent(type, {code, bubbles:true, cancelable:true}))
  }
  function change(p, keys) {
    for (const key of p.keys) {
      if (keys.includes(key)) continue
      const entry = held.get(key)
      if (entry && !--entry.count) {
        held.delete(key)
        send('keyup',entry.code)
      }
    }
    for (const key of keys) {
      if (p.keys.includes(key)) continue
      const prior = held.get(key)
      if (prior) prior.count++
      else {
        const code = physicalCode(key)
        held.set(key,{count:1,code})
        send('keydown',code)
      }
    }
    p.keys = keys
  }
  function move(p, e) {
    if (p.key === 'look') {
      const event = new MouseEvent('mousemove',{bubbles:true,clientX:e.clientX,clientY:e.clientY})
      Object.defineProperties(event,{
        movementX:{value:(e.clientX-p.x)*2.2}, movementY:{value:(e.clientY-p.y)*2.2}
      })
      world.dispatchEvent(event)
      p.x=e.clientX
      p.y=e.clientY
    } else if (p.key === 'move') {
      const x=(e.clientX-p.x)/p.r, y=(e.clientY-p.y)/p.r
      const scale=p.r*.5/Math.max(.52,Math.hypot(x,y))
      p.node.lastElementChild.style.transform=`translate(${x*scale}px,${y*scale}px)`
      const keys=[]
      if (Math.abs(x)>Math.max(.18,Math.abs(y)*.42)) keys.push(x<0?'KeyA':'KeyD')
      if (Math.abs(y)>Math.max(.18,Math.abs(x)*.42)) keys.push(y<0?'KeyW':'KeyS')
      change(p,keys)
    }
  }
  function end(id) {
    const p=contacts.get(id)
    if (!p) return
    contacts.delete(id)
    change(p,[])
    if (p.key==='move') p.node.lastElementChild.style.transform=''
    if (p.key!=='look') p.node.classList.remove('pressed')
    if (p.node.hasPointerCapture(id)) p.node.releasePointerCapture(id)
  }
  function clear() { for (const id of contacts.keys()) end(id) }
  // Boarding and pausing can replace the entire pad during pointerdown.
  // Block a compatibility click retargeted to the newly exposed control.
  let lastPad
  window.addEventListener('pointerdown',()=>{lastPad=null},true)
  window.addEventListener('click',e=>{
    if(lastPad&&e.detail!==0&&performance.now()-lastPad.t<1200&&
       Math.hypot(e.clientX-lastPad.x,e.clientY-lastPad.y)<30){
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    lastPad=null
  },true)
  function start(e) {
    if (!stage || e.button!==0) return
    const look=e.target===world
    if (look && (['film','tune','photo','drive','tour'].includes(stage))) return
    const node=look ? world : e.target.closest('[data-key]')
    if (!node) return
    e.preventDefault()
    if(!look)lastPad={x:e.clientX,y:e.clientY,t:performance.now()}
    end(e.pointerId)
    if (node.classList.contains('pressed') || (look && [...contacts.values()].some(p=>p.node===world))) return
    node.setPointerCapture(e.pointerId)
    const key=look?'look':node.dataset.key
    const p={node,key,keys:[],x:e.clientX,y:e.clientY}
    contacts.set(e.pointerId,p)
    if (look) return
    node.classList.add('pressed')
    if (key==='move') {
      const r=node.getBoundingClientRect()
      p.r=r.width/2
      p.x=r.left+p.r
      p.y=r.top+p.r
      move(p,e)
    } else change(p,[key])
  }
  for (const target of [pad,world]) {
    target.addEventListener('pointerdown',start)
    target.addEventListener('pointermove',e=>{
      const p=contacts.get(e.pointerId)
      if (p) move(p,e)
    })
    for (const event of ['pointerup','pointercancel','lostpointercapture']) {
      target.addEventListener(event,e=>end(e.pointerId))
    }
    target.addEventListener('contextmenu',e=>{if(stage)e.preventDefault()})
  }
  window.addEventListener('blur',clear)
  window.addEventListener('pagehide',clear)
  window.addEventListener('resize',clear)
  document.addEventListener('visibilitychange',clear)
  const changes = new MutationObserver(()=>refresh())
  refresh = () => {
    document.body.classList.toggle('touchOn',enabled)
    const next=scene()
    if (stage!==next) {
      clear()
      stage=next
      pad.dataset.stage=stage
      pad.hidden=!stage
      pad.innerHTML=stage ? layout(stage) : ''
    }
    changes.disconnect()
    const watch=(node,...attrs)=>node && changes.observe(node,
      attrs.length ? {attributeFilter:attrs} : {childList:true})
    watch(document.body,'data-mode')
    if (!enabled) return
    if (document.body.dataset.mode==='story') watch(el('journey'),'class','data-scene')
    if (document.body.dataset.mode==='flight') {
      watch(el('hud'),'data-phase')
      watch(el('receiver'),'hidden')
      watch(el('field'),'hidden')
      for (const id of ['phase','instruction','trailCount']) watch(el(id))
    }
  }
  refresh()
}


