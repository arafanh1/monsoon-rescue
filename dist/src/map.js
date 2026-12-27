import {stations,isOnline} from './relays.js'
import {extraPoint} from './objectives.js'
import {pilotPosition} from './departure.js'
import { routes } from './valley.js'
import { height, home, pads, bridges, river, villages, landmarks, target, dist, clamp } from './flight.js'
let basemap
const size = 900,
  toMap = (v) => size * 0.5 + v * 0.5
function topography() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d'),
    bitmap = ctx.createImageData(size, size)
  for (let v = 0; v < size; v += 2)
    for (let u = 0; u < size; u += 2) {
      const x = u * 2 - 900,
        z = v * 2 - 900,
        h = height(x, z)
      const shade = clamp((h - height(x - 4, z - 4)) * 0.034 + 0.85, 0.49, 1.28)
      let col =
        h < 5
          ? [34, 125, 151]
          : h < 50
            ? [41, 77, 71]
            : h < 110
              ? [57, 88, 79]
              : h < 170
                ? [80, 102, 91]
                : h < 225
                  ? [108, 123, 119]
                  : h < 280
                    ? [145, 156, 151]
                    : [178, 191, 196]
      let contour = h > 10 && h % 20 < 1.7 ? 0.8 : 1
      for (let j of [0, 1, size, size + 1]) {
        const k = (u + v * size + j) * 4
        for (let i = 0; i < 3; i++) bitmap.data[k + i] = col[i] * shade * contour
        bitmap.data[k + 3] = 255
      }
    }
  ctx.putImageData(bitmap, 0, 0)
  ctx.lineWidth = 1.75
  ctx.strokeStyle = '#e3cfa38f'
  for (const path of routes()) {
    ctx.beginPath()
    path.forEach(([x, z]) => ctx.lineTo(toMap(x), toMap(z)))
    ctx.stroke()
  }
  ctx.lineWidth = 4
  for (let z of bridges) {
    ctx.beginPath()
    ctx.moveTo(toMap(river(z) - 116), toMap(z))
    ctx.lineTo(toMap(river(z) + 116), toMap(z))
    ctx.stroke()
  }
  ctx.lineWidth = 1
  ctx.strokeStyle = '#bbe4d022'
  for (let i = 50; i < 900; i += 100) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 900)
    ctx.moveTo(0, i)
    ctx.lineTo(900, i)
    ctx.stroke()
  }
  return canvas
}
export function prepareMap() {
  basemap ||= topography()
}
export function drawMap(canvas, f, full, known = []) {
  prepareMap()
  const ctx = canvas.getContext('2d'),
    w = canvas.width,
    c = w / 2,
    s = full ? w / 1800 : w / 650
  ctx.clearRect(0, 0, w, w)
  ctx.save()
  ctx.translate(c, c)
  if (!full) {
    ctx.beginPath()
    ctx.arc(0, 0, c, 0, Math.PI * 2)
    ctx.clip()
  }
  const X = (x) => (x - (full ? 0 : f.x)) * s,
    Z = (z) => (z - (full ? 0 : f.z)) * s
  ctx.fillStyle = '#152f31'
  ctx.fillRect(-c, -c, w, w)
  ctx.drawImage(basemap, X(-900), Z(-900), 1800 * s, 1800 * s)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  function label(str, x, y, color = 'white', sz = 22) {
    ctx.font = 'bold ' + sz + 'px Barlow, sans-serif'
    ctx.strokeStyle = '#102328'
    ctx.strokeText(str, x, y)
    ctx.fillStyle = color
    ctx.fillText(str, x, y)
  }
  function mark(p, text, color, below = '', radius = 15) {
    let x = X(p.x),
      y = Z(p.z)
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    ctx.strokeStyle = '#12282c'
    ctx.stroke()
    if (text) label(text, x, y, 'white', radius * 1.47)
    if (below && full) label(below, x, y + radius + 16)
  }
  for (let p of villages) mark(p, '', '#f6dda0', p.name, 9)
  for (let p of landmarks) {
    let seen = known.includes(p.name)
    if (target(f)?.site === p.name) continue
    mark(p, seen ? '✓' : '?', seen ? '#26aa90' : '#577478', full ? (seen ? p.name : 'Unexplored') : '', 14)
  }
  for (let p of [...pads, home]) mark(p, 'H', '#137eab', p.name, 16)
  if(f.stage==='free'){
    for(const s of stations){
      // Keep the pad symbol readable beside its co-located radio.
      const x=X(s.pad.x)+21, y=Z(s.pad.z)-17
      ctx.fillStyle=isOnline(f,s)?'#58e7c1':'#ffad46'
      ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);ctx.fill()
      ctx.lineWidth=2;ctx.strokeStyle='#052b38';ctx.stroke()
    }
  }
  const bonus=extraPoint(f)
  if(bonus){
    ctx.beginPath()
    ctx.arc(X(bonus.x),Z(bonus.z),22,0,2*Math.PI)
    ctx.strokeStyle='#72ffdc'
    ctx.lineWidth=4
    ctx.stroke()
    if(full)label(f.index===1?'Flood report':'Generator',X(bonus.x),Z(bonus.z)-38,'#81ffe1',19)
  }
  const p = target(f)
  if (p) {
    let x = X(p.x),
      z = Z(p.z),
      r = Math.hypot(x, z)
    if (!full && r > c - 24) {
      x *= (c - 24) / r
      z *= (c - 24) / r
    }
    ctx.beginPath()
    ctx.moveTo(X(f.x), Z(f.z))
    ctx.lineTo(x, z)
    ctx.strokeStyle = '#ffb777'
    ctx.lineWidth = 3
    ctx.setLineDash([8, 6])
    ctx.stroke()
    ctx.setLineDash([])
    ctx.translate(x, z)
    ctx.rotate(Math.PI / 4)
    ctx.fillStyle = '#ff602d'
    ctx.fillRect(-12, -12, 24, 24)
    ctx.strokeStyle = 'white'
    ctx.strokeRect(-12, -12, 24, 24)
    ctx.rotate(-Math.PI / 4)
    ctx.translate(-x, -z)
    if (full && f.stage !== 'home')
      label(f.stage === 'search' ? 'Search area' : p.site || p.name, x, z - 28, '#ffbb80')
  }
  ctx.save()
  ctx.translate(X(f.x), Z(f.z))
  ctx.rotate(f.yaw)
  ctx.beginPath()
  ctx.moveTo(0, -23)
  ctx.lineTo(16, 17)
  ctx.lineTo(0, 10)
  ctx.lineTo(-16, 17)
  ctx.closePath()
  ctx.lineWidth = 5
  ctx.strokeStyle = '#052425'
  ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.restore()
  if(f.apron?.roaming) mark(pilotPosition(f),'','#ffd687','Pilot',7)
  label('N', 0, -c + 24, '#fff', 24)
  ctx.restore()
}
