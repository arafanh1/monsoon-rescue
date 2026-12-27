import { angle, dist, clamp, bearing } from './flight.js'
import { pilotPosition } from './departure.js'
import { nearestStation, nextStation, signal, countOnline, isOnline } from './relays.js'
import { keyHint } from './keymap.js'
const el = (id) => document.getElementById(id)
const set = (id, value) => {
  if (el(id).textContent !== value) el(id).textContent = value
}
const nav = (id, point, at, heading, project, h) => {
  const v = project(point, h),
    d = dist(at, point),
    turn = angle(bearing(at, point) - heading)
  const edge = v.behind || v.x < 5 || v.x > 95
  const n = el(id)
  n.style.left = (edge ? (turn > 0 ? 92 : 8) : clamp(v.x, 9, 91)) + '%'
  n.style.top = (edge ? 45 : clamp(v.y, 24, 69)) + '%'
  n.dataset.edge = edge ? (turn > 0 ? 'right' : 'left') : ''
  return d
}
const units = (v) => Math.round(v) + ' m'
export function walkHud(f, project) {
  const a = f.apron
  el('field').hidden = !a?.roaming || !!a.enter || !!f.tuning
  if (el('field').hidden) return
  const at = pilotPosition(f),
    near = nearestStation(f),
    next = nextStation(f)
  const station = dist(at, near) < 48 ? near : next || near
  const heading = f.yaw - Math.PI / 2 + (f.lookYaw || 0)
  const d = nav('relayPin', station, at, heading, project, 5.9)
  const online = isOnline(f, station)
  el('relayPin').classList.toggle('online', online)
  set('relayPin', d < 4.8 ? keyHint('Q') + '  /  ' + (online ? 'Read log' : 'Tune radio') : station.name + '   ' + units(d))
  el('airPin').hidden = a.distance < 10
  if (a.distance >= 10) set('airPin', 'SAR 07   ' + units(nav('airPin', f, at, heading, project, 5)))
  set('trailCount', countOnline(f) + ' / 4')
  set(
    'trailName',
    !next
      ? 'Network online'
      : d < 4.8
        ? 'At ' + station.name
        : online
          ? 'Next  /  ' + next.pad.name
          : station.name,
  )
  set(
    'trailHelp',
    !next
      ? keyHint('B') + '  Cycle weather'
      : d < 4.8
        ? keyHint('Q') + '  Open receiver'
        : d >= 48
          ? 'Fly to ' + station.pad.name
          : online
            ? 'Return to your helicopter'
            : 'Walk to the amber antenna',
  )
}
export function radioHUD(f) {
  const t = f?.tuning,
    panel = el('receiver')
  panel.hidden = !t
  if (!t) return
  const n = t.station,
    s = signal(t)
  set('stationTitle', n.name)
  set('stationNo', 'Station 0' + (n.i + 1) + '   /   ' + countOnline(f) + ' online')
  set('hz', (112 + t.dial * 20).toFixed(2) + ' MHz')
  set('statusLed', t.read ? 'ONLINE' : s > 0.89 ? 'LOCKING' : 'SCANNING')
  panel.classList.toggle('received', t.read)
  panel.classList.toggle('aligned', s > 0.89)
  el('needle').style.left = 100 * t.dial + '%'
  el('band').style.left = 100 * n.channel + '%'
  el('connection').style.transform = 'scaleX(' + t.lock + ')'
  set('stationLog', n.note)
  set(
    'prize',
    nextStation(f)
      ? 'Next relay  /  ' + nextStation(f).pad.name
      : `All four stations online. Press ${keyHint('B')} in Free Flight to change weather.`,
  )
  const canvas = el('signalView'),
    ctx = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height
  ctx.clearRect(0, 0, w, h)
  ctx.beginPath()
  for (let x = 0; x < w; x++) {
    const phi = (2 * Math.PI * x) / w
    const wave = Math.sin(phi * 6 - t.phase * 4) * (s * 0.8 + 0.13)
    const noise =
      (Math.sin(phi * 131 + t.phase * 67) * 0.45 +
        Math.sin(phi * 45 + t.phase * 5) * 0.31 +
        Math.cos(phi * 217 - t.phase * 54) * 0.21) *
      (1 - s)
    ctx.lineTo(x, h * 0.5 + (wave + noise) * h * 0.45)
  }
  ctx.strokeStyle = s > 0.89 ? '#68ffcd' : '#faaa59'
  ctx.lineWidth = 3
  ctx.stroke()
}
