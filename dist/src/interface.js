import {assignments} from './objectives.js'
import { calls, home, dist, landmarks, total, score, weather } from './flight.js'
import { keyHint as key } from './keymap.js'
const symbols = {
  mobile:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M18 10v4M6 12h6m-3-3v6"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  car:'<path d="M3 11l3-6h12l3 6v8h-3v-2H6v2H3ZM3 11h18M6 14h2m8 0h2"/>',
  film:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16m10 0V4M3 9h4m10 0h4M3 15h4m10 0h4"/>',
  heli:'<path d="M3 10h11q6 0 7 6H9l-6-6Zm0 0V6m9 4V5M5 5h14m-8 11v3m6-3v3m-9 0h12"/>',
  settings: '<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/>',
  play: '<path fill="currentColor" stroke="none" d="M5 2.5Q5 .5 7 2L22 11Q23.5 12 22 13L7 22Q5 23.5 5 21.5Z"/>',
  pad: '<path d="M8 5h8c3 0 4.5 1 5 4l1.6 8c.6 3-2 4-4 2l-3-3H8.4l-3 3c-2 2-4.6 1-4-2L3 9q1-4 5-4Z"/><path d="M8 9v4m-2-2h4m5 1h.1m2.7-2.5h.1"/>',
  volume: '<path d="M3 9h4l5-4v14l-5-4H3zm13-1q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zm13 1 5 5m0-5-5 5"/>',
  full: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  rain: '<path d="M5 15A5 5 0 0 1 6 5a6 6 0 0 1 11 2 4 4 0 0 1 2 8M9 14l-2 5m7-5-3 8m7-5-1 3"/>',
  wind: '<path d="M2 8h11a3 3 0 1 0-3-3m-8 7h17a3 3 0 1 0-3-3M4 16h9a3 3 0 1 1-3 3"/>',
  cross: '<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7Z"/>',
  mountain: '<path d="M1 20 10 4l5 9 3-5 5 12Zm5-9 3 2 2-2 3 2"/>',
  box: '<path d="M2.5 6.7 12 2l9.5 4.7v11L12 22l-9.5-4.3Zm0 0 9.5 5 9.5-5M12 12v10M7 4.5l9.5 5v4"/>',
  signal:
    '<circle cx="12" cy="12" r="2"/><path d="M8 7q-5 5 0 10m8-10q5 5 0 10M5 4q-8 8 0 16M19 4q8 8 0 16"/>',
  pause: '<path d="M8 4v16M16 4v16" stroke-width="4"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  retry: '<path d="M3 4v7h7m-7 0a9 9 0 1 1 2 7"/>',
  list: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1m-1 7h1m-1 7h1"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="m16 7-2 7-6 3 2-7Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  done: '<path d="m4 12 5 5L20 6"/>',
}
export const icon = (n) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${symbols[n]}</svg>`
export const button = (a, t, ic, cls = '') =>
  `<button data-act="${a}" class="btn ${cls}">${ic ? icon(ic) : ''}<span>${t}</span></button>`
export const tool = (a, t, ic = a) =>
  `<button class="tool" aria-label="${t}" title="${t}" data-act="${a}">${icon(ic)}</button>`
const badge = `<svg viewBox="0 0 86 42" class="wings" aria-hidden="true"><g fill="currentColor"><path id="wing" d="M0 7h26l-3 6H6Zm8 9h15l2 5H13Zm8 8h10l4 5h-9Z"/><use href="#wing" transform="translate(86 0) scale(-1 1)"/><path fill-rule="evenodd" d="M43 0 61 6v13Q60 29 43 42 26 29 25 19V6Zm0 3-15 5v11q1 9 15 19 14-10 15-19V8Z"/><path d="M40 9h6v7h7v6h-7v7h-6v-7h-7v-6h7Z" fill="#ff6226"/></g></svg>`
export const clock = (t) =>
  [Math.floor(t / 60), Math.floor(t % 60)].map((v) => String(v).padStart(2, '0')).join(':')
export const forecast = (rain) =>
  rain > 0.77 ? 'Thunderstorm' : rain > 0.45 ? 'Heavy rain' : rain > 0.2 ? 'Light rain' : 'Broken clouds'
export const distance = (m) => (m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m')
export const touchChoice=()=>button('touch','Mobile & tablet','mobile','secondary touchChoice')
export function title(n, savedFlight) {
  return `<div class="brand">${badge}<span>Himalayan Air Rescue</span><button class="about" data-act="settings">${icon('settings')} Settings</button><button class="about" data-act="credits">Credits</button></div>
 <main class="hero"><h1><img src="assets/title.webp" alt="Monsoon Rescue" /></h1>
 <div class="launch">${savedFlight ? button('continue', 'Resume flight', 'play', 'primary') + button('board', 'Mission board', 'list', 'secondary') : button('board', 'Begin Rescue', 'play', 'primary')}${button('prologue','Play prologue','film','storyChoice')}${button('controls', 'Flight Controls', 'pad', 'secondary')}${touchChoice()}</div></main>
 <footer><div>${icon('pin')} Kora Valley, Nepal <i></i> ${icon('mountain')} 2,840 m</div><div class="progress">Missions <b>${n} / 5</b><span>${calls.map((_, i) => '<em class="' + (i < n ? 'done' : '') + '"></em>').join('')}</span></div></footer>`
}
export function loading() {
  return `<section class="depart">
    ${badge}
    <small>Kora Valley &nbsp; / &nbsp; Nepal</small>
    <h2>Monsoon <span>Rescue</span></h2>
    <div class="runway"><span id="loadBar"></span></div>
    <div role="status">${icon('signal')} <span id="preflight">Preparing flight</span></div>
  </section>`
}
export function credits() {
  return `<section class="modal credits">${tool('back','Close credits','close')}
  <small>Monsoon Rescue</small><h2>Credits</h2>
  <dl>
    <dt>World and story</dt><dd>Kora Valley, Himalayan Air Rescue and <em>Two Skips</em>, the story of Mira and the pilot.</dd>
    <dt>Opening film</dt><dd>Seven scenes captured in the game. Three.js 3D lettering, camera animation and FFmpeg editing. Music from <em>Alicia</em> in the standalone trailer.</dd>
    <dt>Tripo Studio</dt><dd>Rescue helicopter, pilot, Mira, trees, mountain lodge, 4×4, riverbank rocks, satellite phone and Himalayan massif. Hikers, surveyors and the courier crew share the pilot rig.</dd>
    <dt>Environment</dt><dd>Procedural terrain, pine branches, road, river, weather, bridges and case props.</dd>
    <dt>Textures</dt><dd>Leafy Grass and Cliff Side by Poly Haven (CC0)</dd>
    <dt>3D engine</dt><dd>Three.js and its contributors</dd>
    <dt>Type</dt><dd>Barlow, Barlow Condensed and IBM Plex Mono</dd>
    <dt>Voices</dt><dd>Local Kokoro TTS with Praat pitch editing. Pilot, Mira, Dispatch and the rescue calls.</dd>
    <dt>Music and effects</dt><dd>Beyond the Ridge and Signal in the Rain · OpenAI Sound and Web Audio</dd>
  </dl>
  <small>Featured soundtrack</small>
  <p>From <em>Clair Obscur: Expedition 33</em>. Music by Lorien Testard, featuring Alice Duport-Percier. The hosted edition features Lumière and Alicia. This source edition includes two original scores. Select music in Settings.</p>
  <nav aria-label="Player music picks">
    <a href="https://youtu.be/LpNVf8sczqU" target="_blank" rel="noopener noreferrer">Lumière ↗</a>
    <a href="https://youtu.be/p00EF6_b5pI" target="_blank" rel="noopener noreferrer">Alicia ↗</a>
  </nav>
  <div class="localTrack"><button class="trackControl" data-act="pick">Choose local audio</button>
  <span id="trackName" aria-live="polite">No local file</span>
  <button class="trackControl" data-act="clearTrack" hidden>Remove</button></div>
  ${button('back','Main menu','retry','primary')}</section>`
}
export function controls() {
  const bindings = [
    ['W S', 'Forward / reverse'],
    ['A D', 'Rotate left / right'],
    ['↑ ↓', 'Pitch forward / back'],
    ['← →', 'Roll left / right'],
    ['Shift', 'Lift / jog'],
    ['Space', 'Descend'],
    ['E', 'Hold to winch / deliver'],
    ['T', 'Thermal vision'],
    ['Mouse','Look around'],['V','Centre view'],['F','Exit in Free Flight'],['Q','Tune radio on foot'],['P','Save 4K photo'],['H','Hide instruments'],['B','Weather after 4 relays'],
    ['M', 'Valley map'],
    ['R', 'Restart flight'],
    ['Enter', 'Skip / return to cockpit'],
    ['Esc', 'Pause / resume'],
  ]
  return `<section class="modal large">${tool('back', 'Close controls', 'close')}<small>Pilot handbook</small><h2>Flight controls</h2>
 <div class="bindings">${bindings
   .map(
     ([k, v]) =>
       `<div><span>${k
         .split(' ')
         .map((c) => '<kbd>' + key(c) + '</kbd>')
         .join('')}</span>${v}</div>`,
   )
   .join('')}</div>
 <p>Walk with ${key('WASD')} and press ${key('E')} at the cockpit. Land in the circle or hover 4–35 m above it and hold ${key('E')}. Press ${key('Enter')} to skip a cutscene.</p>
 <p>In Free Flight, land and press ${key('F')} to walk. Find the amber antennas, press ${key('Q')} and tune with ${key('A')} and ${key('D')}. Click the scene to capture the mouse.</p>${button('back', 'Got it', 'done', 'primary')}</section>`
}
export function board(sel, saved, seed) {
  const p = calls[sel], free = sel === 5, replay = saved.chapter
  const row = (a,i) => {
    const status = saved.best[i] ? icon('done') + ' ' + saved.best[i] : i<5 ? distance(dist(a, home)) : i===6 && replay ? 'Replay' : 'Open'
    return `<button class="call ${i===sel?'selected':''} ${i===6?'storyRow':''}" aria-pressed="${i===sel}" data-act="select-${i}"><span class="sym">${icon(a.symbol || (i===3?'signal':a.people?'cross':'box'))}</span>
      <span><strong>${a.name}</strong><small>${a.kind}</small></span><span class="end">${status}</span></button>`
  }
  let brief
  if (sel === 6) {
    brief = `<div class="brief chapterCard"><div class="briefHead">${icon('film')} Story &nbsp; / &nbsp; Prologue</div>
      <h3>Two Skips</h3><p>After your shift, drive to the river and follow the old bridge road to Tal. A promise to Mira brings you back to the night you became a rescuer.</p>
      <p>${replay?'Replay just the story. Your car progress stays saved.':'After the story, take the wheel in Free Drive.'}</p>
      <div class="launch">${button('prologue',replay?'Replay prologue':'Play prologue','play','primary')}</div></div>`
  } else if (sel === 7) {
    brief = `<div class="brief driveCard"><div class="briefHead">${icon('car')} Free roam &nbsp; / &nbsp; Car</div>
      <h3>Valley roads</h3><p>Follow the river at your own pace. Switch activities from the pause menu.</p>
      <div class="meta">${saved.stats.km.toFixed(1)} km <i></i> ${saved.stats.jobs} deliveries <i></i> ${saved.stats.photos} photos</div>
      <div class="launch">${button('tour-cruise','Free drive','car','primary')}${button('tour-courier','Valley courier','box')}${button('tour-scenic','Photo trail','mountain')}</div></div>`
  } else {
    brief = `<div class="brief"><div class="briefHead">${icon('pin')} ${p?.site || 'Kora Valley'}</div>
 <h3>${p?.name || 'Free flight'}</h3><p>${p?.info.replace('with T ', 'with ' + key('T') + ' ') || (saved.relays===15 ? `All four weather stations are back online. Press ${key('B')} to switch between live weather, clear skies and a monsoon. Press ${key('P')} for a 4K photograph.` : `Four weather stations have gone silent. Walk to each amber antenna and press ${key('Q')} to tune it. Fly between helipads, land and press ${key('F')} to step out. Restore all four to control the weather.`)}</p>
 ${p?`<div class="optionalGoal"><strong>+500</strong> ${assignments[sel][1].replace("Hold Q ", "Hold "+key("Q")+" ")}</div>`:""}
 <div class="meta">${icon('wind')} ${forecast(weather(0, seed).rain)} <i></i> ${free ? saved.found.length + ' / 6 found' : p.people ? p.people + (p.people === 1 ? ' person' : ' people') : p.supplies + ' packs'}</div>
 <div class="launch">${button('fly', 'Start flight', 'play', 'primary')}${button('controls', 'Flight controls', 'pad', 'plain')}${touchChoice()}</div></div>`
  }
  return `<section class="modal board">${tool('title', 'Main menu', 'close')}<small>Kora Base &nbsp; / &nbsp; Dispatch</small>
 <h2>Mission board</h2><p>${sel>=6? `${key('W')} to drive, ${key('A')} and ${key('D')} to steer, ${key('Space')} to brake. ${sel===6?'Stop at the river and in Tal to continue the story.':'Use '+key('Q')+' to turn around or '+key('F')+' for cruise control.'}` : `Mouse to look around. ${key('Shift')} to climb, ${key('Space')} to descend. Land in the ring for automatic transfer.`}</p>
 <div class="columns"><div class="calls">${calls.map(row).join('')}
 ${row({name:'Prologue',kind:'Two Skips',symbol:'film'},6)}
 <div class="roamLabel">Free roam</div>
 ${row({name:'Helicopter',kind:'Free flight · Stormwatch',symbol:'heli'},5)}
 ${row({name:'Car',kind:'Free drive · Courier · Photo trail',symbol:'car'},7)}</div>
 ${brief}</div></section>`
}
export function pause(f, motion) {
  return `<section class="modal"><small>${f.task?.name || 'Free flight'} &nbsp; / &nbsp; ${clock(f.time)}</small><h2>Flight paused</h2><button class="motionSetting" data-act="motion" aria-pressed="${motion}">Motion blur<span>${motion ? 'On' : 'Off'}</span></button>
 <div class="launch">${button('resume', 'Resume flight', 'play', 'primary')}${button('controls', 'Flight controls', 'pad')}${touchChoice()}${button('settings', 'Settings', 'settings')}${button('restart', 'Restart flight', 'retry')}${button('board', 'Mission board', 'list')}</div></section>`
}
export function results(f, n, automatic=false, replay=false) {
  const s = score(f)
  return `<section class="modal"><small>${f.task?.name || 'Free flight'} &nbsp; / &nbsp; ${clock(f.time)}</small><h2>${f.fail ? 'Flight failed' : n === 5 ? 'Valley secured' : 'Mission complete'}</h2>
 ${
   f.fail
     ? '<p>' + f.fail + '</p>'
     : `<div class="report"><b>${total(f).toLocaleString()} pts</b>
 ${[
   [f.task.people ? f.task.people + ' rescued' : f.task.supplies + ' packs delivered', s.people + s.supplies],
   ['Fuel remaining · ' + Math.round(f.fuel) + '%', s.fuel],
   ['Time bonus', s.time],
   ['Safe landing', s.landing],
   ['Damage', s.damage],
   [assignments[f.index][0]+' · Bonus',s.extra],
 ]
   .map(([k, v]) => '<div>' + k + '<strong>' + v + '</strong></div>')
   .join('')}</div>
 <p>${automatic?'<span class="nextFilm">Two Skips starts in <b id="countdown">9</b>s <button data-act="later">Play later</button></span>':n === 5 ? 'All five calls completed. Explore the valley or replay a call in different weather.' : n + ' of 5 missions completed.'}</p>`
 }
 <div class="launch">${!f.fail ? button('prologue',replay?'Replay prologue':'Play Prologue','play','storyChoice') : ''}${f.fail ? button('restart', 'Try again', 'retry', 'primary') : button('board', 'Mission board', 'list', 'primary')}${f.fail ? button('board', 'Mission board', 'list') : button('restart', 'Replay mission', 'retry')}${!f.fail ? button('free', 'Free flight', 'compass', 'plain') : ''}</div></section>`
}
export function chart(f, found) {
  return `<section class="modal chart">${tool('resume', 'Close map', 'close')}<div><small>Navigation &nbsp; / &nbsp; ${key('M')}</small><h2>Kora Valley</h2>
 <p>${f.stage === 'free' ? 'Click to set a waypoint. Amber dots mark silent stations, green dots mark live ones.' : 'Orange marks the active objective.'}</p>
 <div class="mapKey">H &nbsp; Landing pad<br>● &nbsp; Village<br>? &nbsp; Landmark</div>
 <h3>${found.length} / 6 discovered</h3>
 ${landmarks.map((p) => `<div class="discovery ${found.includes(p.name) ? 'known' : ''}">${found.includes(p.name) ? '✓' : '·'} &nbsp; ${p.name}</div>`).join('')}
 <p>Tal Bridge · ${f.weather.closed ? 'Flooded' : 'Open'}</p>${button('resume', 'Resume flight', 'play', 'primary')}</div>
 <canvas width="1000" height="1000" id="chart" aria-label="Kora Valley map"></canvas></section>`
}
