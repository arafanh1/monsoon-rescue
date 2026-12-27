import { tracks } from './audio.js'
import { button, icon, tool } from './interface.js'
import { actions, keyLabel, assign, resetKeys } from './keymap.js'
export { logicalCode, keyHint, hints, refreshHints } from './keymap.js'

const slider = (id, name, percent) => `<label class="level">
  <span>${name}</span><input type="range" min="0" max="100" value="${percent}" id="${id}"
    style="--level:${percent}%" aria-label="${name}"><output for="${id}">${percent}%</output></label>`

const keyHelp = 'Choose an action, then press a key. Keys already in use will swap.'
export function settings(sound, motion, sharpness = 65) {
  return `<section class="modal prefs" aria-labelledby="prefsHeading">
  ${tool('back','Close settings','close')}
  <small>Kora Base &nbsp; / &nbsp; SAR 07</small><h2 id="prefsHeading">Settings</h2>
  <nav aria-label="Settings">
    <button aria-pressed="true" aria-controls="mixPanel">${icon('settings')}Sound &amp; picture</button>
    <button aria-pressed="false" aria-controls="keysPanel">${icon('pad')}Key bindings</button>
  </nav>
  <div id="mixPanel">
    <div class="musicRow">
      <label for="musicChoice">Soundtrack</label>
      <select id="musicChoice">${tracks.map(({id,name})=>`<option value="${id}">${name}</option>`).join('')}
        <option value="local" hidden>Local file</option>
      </select>
      <button data-act="pick" class="trackControl">Choose local file</button>
    </div>
    <div class="localTrack"><span id="trackName" role="status"></span>
      <button class="trackControl" data-act="clearTrack" hidden>Remove</button></div>
    <div class="savedMusic"><button class="trackControl" id="saveList">Save playlist</button>
      <button class="trackControl" id="forgetList" hidden>Delete playlist</button>
      <span id="listInfo">Select songs to keep in this browser. The first plays by default.</span></div>
    <div class="levels">
      ${slider('music','Music',Math.round(sound.volumes.music*100))}
      ${slider('voice','Voices',Math.round(sound.volumes.voice*100))}
      ${slider('sfx','Sound effects',Math.round(sound.volumes.sfx*100))}
    </div>
    <div class="levels">
      ${slider('sharpness','Sharpness',sharpness)}
      <button id="blurSwitch" aria-pressed="${motion}" aria-label="Motion blur">Motion blur
        <span>${motion ? 'On' : 'Off'}</span></button>
    </div>
  </div>
  <div id="keysPanel" hidden>
    <p role="status" id="keyStatus">${keyHelp}</p>
    <div class="editKeys">
    ${Object.entries(actions).map(([a,name])=>`<button data-key="${a}" aria-pressed="false">${name}<kbd>${keyLabel(a)}</kbd></button>`).join('')}
    <span>Pause / resume <kbd>Esc</kbd></span>
    </div>
  </div>
  <div class="prefsEnd">
    <span id="audioStatus"></span>
    <button id="resetKeys" class="trackControl" hidden>${icon('retry')} Reset keys</button>
    ${button('back','Done','done','primary')}
  </div></section>`
}

const el = id => document.getElementById(id)
export function refreshMusic(sound,message) {
  const select = el('musicChoice')
  if (!select) return
  const local = select.querySelector('[value="local"]')
  local.hidden = sound.musicId !== 'local'
  select.querySelectorAll('option[data-saved]').forEach(o=>o.remove())
  sound.library.forEach((file,i)=>{
    const option=new Option((i+1)+' · '+file.name,String(i))
    option.dataset.saved='yes'
    select.add(option)
  })
  el('forgetList').hidden=!sound.library.length
  if(sound.library.length)el('listInfo').textContent='Saved in this browser. Choose a starting song above.'
  else el('listInfo').textContent='Select songs to keep in this browser. The first plays by default.'
  el('saveList').textContent=sound.library.length?'Replace playlist':'Save playlist'
  select.value = sound.musicId
  const caption = el('trackName')
  const track = sound.musicId==='local' && sound.track?.name
  caption.textContent = message || sound.track?.status || (sound.musicId==='duet'?'Lumière plays first, then Alicia. Both repeat in order.':Number.isInteger(sound.musicId)?'Playlist repeats from your selected song after each launch.' : track ? track + '  ·  This session only' :
    sound.musicId === 'auto' ? 'The score follows your flight. Local audio plays for this session only.' :
    'Local audio plays for this session only.')
  caption.title = caption.textContent
  document.querySelector('[data-act="clearTrack"]').hidden = !track
  el('audioStatus').textContent = sound.enabled ? '' : 'Audio muted'
}

function showKeys(status = keyHelp) {
  el('keyStatus').textContent = status
  for (const key of el('keysPanel').querySelectorAll('[data-key]')) {
    key.setAttribute('aria-pressed','false')
    key.querySelector('kbd').textContent = keyLabel(key.dataset.key)
  }
}
const capture = () => el('keysPanel')?.querySelector('[data-key][aria-pressed="true"]')
export function bindKey(event) {
  const button = capture()
  if (!button) return false
  if (event.code === 'Tab') { showKeys(); return false }
  event.preventDefault()
  if (event.repeat) return true
  if (event.code === 'Escape') { showKeys('Change cancelled.'); return true }
  const action = button.dataset.key
  const result = !event.ctrlKey && !event.altKey && !event.metaKey && assign(action,event.code)
  if (!result) {
    el('keyStatus').textContent = 'Use a letter, number, arrow, Shift, Space or Enter. Esc cancels.'
    return true
  }
  const describe = a => actions[a] + ' now uses ' + keyLabel(a) + '.'
  showKeys([describe(action), result.swapped && describe(result.swapped),
    !result.saved && 'For this session only.'].filter(Boolean).join(' '))
  return true
}

export function mountSettings(sound, update) {
  const panel = document.querySelector('.prefs')
  refreshMusic(sound)
  for (const tab of panel.querySelectorAll('nav button')) {
    tab.onclick = () => {
      const keys = tab.getAttribute('aria-controls') === 'keysPanel'
      for (const item of panel.querySelectorAll('nav button')) item.setAttribute('aria-pressed',item===tab)
      el('keysPanel').hidden = el('resetKeys').hidden = !keys
      el('mixPanel').hidden = el('audioStatus').hidden = keys
      showKeys()
    }
  }
  sound.ready.then(()=>refreshMusic(sound))
  el('saveList').onclick=()=>{
    const input=document.createElement('input')
    input.type='file';input.multiple=true;input.accept='audio/*'
    input.onchange=async()=>{
      if(!input.files.length)return
      try{await sound.savePlaylist(Array.from(input.files));refreshMusic(sound)}
      catch{refreshMusic(sound,'Could not save or play these files. Try MP3 audio.')}
    }
    input.click()
  }
  el('forgetList').onclick=async()=>{
    try{await sound.savePlaylist([]);refreshMusic(sound)}
    catch{refreshMusic(sound,'Could not delete playlist.')}
  }
  el('musicChoice').onchange = async event => {
    sound.unlock()
    const id=event.target.value
    if(/^\d+$/.test(id)){
      try{await sound.playSaved(Number(id))}
      catch{refreshMusic(sound,'Cannot play this file.');return}
    }else sound.selectMusic(id)
    refreshMusic(sound)
  }
  for (const input of panel.querySelectorAll('input[type=range]')) {
    input.oninput = () => {
      input.style.setProperty('--level',input.value+'%')
      input.nextElementSibling.value = input.value+'%'
      if (input.id === 'sharpness') update.sharpness(input.valueAsNumber)
      else sound.setVolume(input.id,input.valueAsNumber/100)
    }
  }
  const blur = el('blurSwitch')
  blur.onclick = () => {
    const motion = blur.getAttribute('aria-pressed') !== 'true'
    blur.setAttribute('aria-pressed',motion)
    blur.querySelector('span').textContent = motion ? 'On' : 'Off'
    update.motion(motion)
  }
  for (const key of panel.querySelectorAll('[data-key]')) {
    key.onclick = () => {
      const active = capture() === key
      showKeys()
      if (active) return
      key.setAttribute('aria-pressed','true')
      key.querySelector('kbd').textContent = '…'
      el('keyStatus').textContent = actions[key.dataset.key] + '  /  Press a key. Esc cancels.'
    }
    key.onblur = () => { if (capture() === key) showKeys() }
  }
  el('resetKeys').onclick = () => showKeys(resetKeys() ? 'Default keys restored.' : 'Default keys restored for this session.')
  panel.querySelector('nav button').focus({preventScroll:true})
}
