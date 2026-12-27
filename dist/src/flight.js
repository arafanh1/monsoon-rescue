import { touchdown, landFilm } from './arrival.js'
import { tryExtra, completed } from './objectives.js'
import { walk, transfer } from './departure.js'
// World coordinates are metres east (+x), up (+y) and south (+z).
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
export const angle = (t) => Math.atan2(Math.sin(t), Math.cos(t))
export const home = { x: -165, z: 545, name: 'Kora Base', y: 39, r: 75 }
export const calls = [
  {
    name: 'Above the falls',
    kind: 'Winch rescue',
    site: 'Sera Falls',
    x: -205,
    z: 100,
    y: 48,
    r: 35,
    people: 1,
    info: 'A hiker is stranded on the ledge below Sera Falls. Follow the orange smoke, winch them aboard and land back at Kora Base.',
  },
  {
    name: 'Across the flood',
    kind: 'Medicine drop',
    site: 'Tal crossing',
    x: 221,
    z: 273,
    y: 28,
    r: 36,
    supplies: 2,
    info: 'Floodwater has cut the road into Tal. Carry two medicine cases across the low bridge and lower them into the marked clearing. Return to base.',
  },
  {
    name: 'Roadside rescue',
    kind: 'Winch rescue',
    site: 'Dawa Road',
    x: -338,
    z: -284,
    y: 95,
    r: 40,
    people: 4,
    info: 'A landslide has stranded a family of four above Dawa. Fly east of the waterfall cliff, pick them up at the damaged road and bring them home.',
  },
  {
    name: 'Lost signal',
    kind: 'Thermal search',
    site: 'North Moraine',
    x: 194,
    z: -672,
    y: 114,
    r: 37,
    people: 3,
    info: 'Three surveyors missed their check-in. Fly to the radio search area, switch on thermal vision with T and follow the pulse to locate them. Winch the team and return.',
  },
  {
    name: 'Clinic lifeline',
    kind: 'Supply drop',
    site: 'Rinchen Clinic',
    x: 435,
    z: -323,
    y: 87,
    r: 40,
    supplies: 4,
    info: 'Rinchen Clinic is running on reserve power. Climb above the ridge, lower four emergency supply packs beside the clinic and return to base.',
  },
]
export const villages = [
  { name: 'Dawa', x: -225, z: -408, y: 52, r: 68 },
  { name: 'Tal', x: 306, z: 358, y: 34, r: 66 },
  { name: 'Rinchen', x: 357, z: -221, y: 60, r: 62 },
]
export const pads = [
  { name: 'West LZ', x: -425, z: 356, y: 93, r: 34 },
  { name: 'Pass LZ', x: -166, z: -620, y: 79, r: 36 },
  { name: 'East LZ', x: 275, z: -53, y: 59, r: 34 },
]
export const landmarks = [
  { name: 'Sera Falls', x: -240, z: 100, y: 56 },
  { name: 'Tal Bridge', x: 78, z: 273, y: 6 },
  { name: 'Sky Temple', x: -527, z: -98, y: 169, r: 50 },
  { name: 'Eagle Lookout', x: 531, z: 172, y: 158, r: 40 },
  { name: 'Sunset Lookout', x: -453, z: 612, y: 121, r: 37 },
  { name: 'North Stupa', x: 26, z: -742, y: 123, r: 35 },
]
export const search = { name: 'Radio search area', x: 89, z: -545, y: 68 }
export const bridges = [-442, -94, 273]

export const fields = [home, ...calls, ...villages, ...pads, ...landmarks.slice(2)]
export const river = (z) => 33 + 76 * Math.sin(z * 0.0054) + 31 * Math.cos(z * 0.012)
export const width = (z) => 27 + 7 * Math.cos(z * 0.009)
// Ridged rock faces use a deterministic field shared by collision and rendering.
function granite(x, z) {
  const cellX = Math.floor(x),
    cellZ = Math.floor(z)
  const hash = (i, j) => {
    let a = Math.imul(i, 0x68bc21eb) ^ Math.imul(j, 0x2c1b3c6d)
    a = Math.imul(a ^ (a >>> 15), 0x45d9f3b)
    return ((a ^ (a >>> 16)) >>> 0) / 2147483648 - 1
  }
  const t = smooth(x - cellX),
    u = smooth(z - cellZ)
  const line = (j) => hash(cellX, j) * (1 - t) + hash(cellX + 1, j) * t
  return Math.abs(line(cellZ) * (1 - u) + line(cellZ + 1) * u)
}
export const seraZ = (x) => 70 - 0.26 * (x + 240) + 6 * Math.sin((x + 156) * 0.054) + 1.8 * Math.cos(x * 0.14)
export function seraLevel(x) {
  if (x < -175) return 49.36 - (x + 240) * 0.052
  if (x < -146) return 45.98 - (x + 175) * 0.39
  if (x < -101) return 34.67 - (x + 146) * 0.444
  if (x < -48) return 14.69 - (x + 101) * 0.115
  return 8.595 - (x + 48) * 0.107
}

export const seraHalf = (x) => 6.9 + 1.15 * Math.cos(0.12 * x) + 0.63 * Math.sin(0.32 * x)
export function seraWater(x, z) {
  if (((x + 244) / 10.5) ** 2 + ((z - 100) / 37) ** 2 < 1) return 48.85 + 0.00118 * (z - 100) ** 2
  return x > -240 && x < 51 && Math.abs(z - seraZ(x)) < seraHalf(x) * 0.83 ? seraLevel(x) : -Infinity
}

export function height(x, z, natural = false) {
  const d = Math.abs(x - river(z)),
    rough =
      Math.sin(x * 0.033 + z * 0.016) * 4 +
      Math.cos(z * 0.043 - x * 0.007) * 3 +
      Math.sin(0.084 * x + 0.03 * z) * 1.3
  const hill = 21 + rough + 13 * Math.sin(x * 0.018) * Math.sin(0.013 * z) + 0.14 * Math.max(0, d - 150)
  let h = -3 + smooth((d - width(z) + 5) / 68) * (hill + 3)
  const ridge = Math.max((Math.abs(x) - 385) / 405, (Math.abs(z) - 646) / 375, 0)
  h +=
    Math.pow(ridge, 1.4) *
    (236 + 43 * Math.cos(z * 0.011 + x * 0.014) + rough * 2.7 + 38 * Math.sin(x * 0.022 - z * 0.008))
  if (ridge > 0.65)
    h = Math.min(
      h,
      235 +
        80 * Math.sin(0.012 * z + 0.016 * x) +
        rough * 4 +
        Math.sin(x * 0.049 + z * 0.027) * 18 +
        80 * smooth((1 - ridge) * 4),
    )
  if (ridge > 0.06) {
    const u = (x + 0.32 * z) / 104,
      v = (z - 0.32 * x) / 95
    const twist = granite(1.4 * u, 1.4 * v) * 0.16
    const face =
      granite(u + twist, v) + 0.49 * granite(2.41 * u, 2.17 * v + twist) + 0.24 * granite(5.62 * u, 4.18 * v)
    h += (0.62 - face) * 98 * smooth((ridge - 0.06) / 0.67)
  }
  if (x < -247 && Math.abs(z - 100) < 185) {
    const side = smooth((Math.abs(z - 100) - 22) / 54)
    h +=
      side *
      smooth((-x - 247) / 41) *
      smooth((185 - Math.abs(z - 100)) / 62) *
      smooth((x + 440) / 115) *
      (16 - 29 * granite(x / 37, z / 24) - 14 * granite(x / 16, z / 19))
  }
  h += smooth((-x - 234 + 14 * Math.cos(0.03 * z)) / 25) * smooth(1 - Math.abs(z - 100) / 170) * 148
  for (const f of fields) {
    const dx = x - f.x,
      dz = z - f.z,
      w = f.r + 45
      if (Math.abs(dx) < w && Math.abs(dz) < w) {
        const d = Math.sqrt(dx * dx + dz * dz)
        if (d >= w) continue
        let blend = smooth((w - d) / 45)
        // Keep the entire landing surface level. Break up the circular
        // shoulders of raised sites, tapering to zero at both boundaries.
        if (d > f.r && Math.abs(f.y - h) > 13) {
          const shoulder = 4 * blend * (1 - blend)
          const buttress = Math.sin(dx * .138 + dz * .057) * Math.cos(dz * .112 - dx * .046)
          const seam = granite(x / 23, z / 27)
          const ribs = Math.max(-.225, Math.min(.225, buttress * .135 + (.44 - seam) * .24))
          blend += shoulder * ribs
        }
        h += (f.y - h) * blend
      }
  }
  if (!natural && x > -240 && x < 60 && z > -35 && z < 94) {
    const d = Math.abs(z - seraZ(x))
    const blend =
      smooth((x + 240) / 9) *
      smooth((60 - x) / 15) *
      smooth((20 - d) / 12) *
      smooth((Math.hypot(x + 205, z - 100) - 32) / 6)
    const bed = seraLevel(x) - 1.25 + 3.14 * smooth((d - 4.6) / 5.45)
    h += ((x > 0 ? Math.min(h, bed) : bed) - h) * blend
  }
  return h
}
export const range = 850
export function deckHeight(x, z) {
  if (Math.abs(z - 17) < 20 && Math.abs(x + 59.63 + 0.103 * (z - 17)) < 4.1) return height(x, z, true) + 0.37
  const crossing = bridges.find((a) => Math.abs(z - a) < 5 && Math.abs(x - river(a)) < 56)
  return crossing == null ? -Infinity : crossing === 273 ? 5.32 : 18
}
export function weather(t, seed = 0, visualTime = t) {
  const rain = 0.06 + 0.94 * (0.5 - 0.5 * Math.cos(t * 0.081 + seed)),
    sun = 0.5 + 0.5 * Math.cos(t * 0.026 + seed * 0.54)
  const flood = 2 + rain * 6
  return {
    rain,
    sun,
    flood,
    closed: flood > 5.3,
    wind: 1.4 + rain * 5.3,
    dir: t * 0.075 + seed,
    flash: rain > 0.62 && visualTime % 17 < 0.14,
  }
}
export function flightWeather(f){
 const t=f.clock-(f.apronDuration||0)
 if (f.stage==='free' && f.relays===15 && f.forecast) {
   const s=f.forecast===1?0:Math.PI
   const w=weather(0,s,f.clock)
   w.dir = t*.075+f.seed
   return w
 }
 return weather(t,f.seed,f.clock)
}
export function createFlight(index = 0, seed = 0) {
  const task = calls[index]
  return {
    index,
    task,
    seed,
    x: home.x,
    z: home.z,
    y: home.y,
    vx: 0,
    vy: 0,
    vz: 0,
    speed: 0,
    agl: 0,
    yaw: task ? bearing(home, task) : 0,
    lookYaw: 0, lookPitch: 0,
    bank: 0,
    pitch: 0,
    landed: true,
    stage: index === 3 ? 'search' : task ? 'site' : 'free',
    fuel: 100,
    damage: 0,
    time: 0,
    clock: 0,
    thermal: false,
    progress: 0,
    ready: false,
    fail: '',
    found: [],
    message: '',
    messageTime: 0,
    weather: weather(0, seed),
    launched: false,
  }
}
export const target = (f) =>
  f.stage === 'home' ? home : f.stage === 'search' ? search : f.stage === 'free' ? f.waypoint : f.task
export const tell = (f, s, t = 4) => {
  f.message = s
  f.messageTime = t
}
export function score(f) {
  return {
    people: 1000 * (f.task?.people || 0),
    supplies: 500 * (f.task?.supplies || 0),
    fuel: Math.round(3 * f.fuel),
    time: Math.round(Math.max(0, 600 - f.time * 2)),
    landing: f.stage === 'won' ? 350 : 0,
    extra: f.stage === 'won' && completed(f) ? 500 : 0,
    damage: -Math.round(f.damage) * 6,
  }
}
export const total = (f) => Object.values(score(f)).reduce((a, b) => a + b, 0)
export function step(f, k, dt) {
  if (f.fail || f.stage === 'won') return
  const key = (c) => (k.has(c) ? 1 : 0)
  if(f.dispatch){
    f.dispatch.t+=dt
    if(k.has('Enter') || f.dispatch.t>=8.5){
      f.dispatch=null
      f.lookPitch=f.lookYaw=0
    }
    return
  }
  if (f.apron) {
    walk(f, k, dt)
    return
  }
  if (f.cinematic) {
    f.clock += dt
    if (f.arrival) landFilm(f, dt, key('Enter'))
    else transfer(f, dt, key('Enter'))
    return
  }
  f.clock += dt
  f.messageTime -= dt
  const flightClock = f.clock - (f.apronDuration || 0)
  const w = (f.weather = flightWeather(f))
  const lift = (key('ShiftLeft') || key('ShiftRight')) - key('Space')
  if (f.landed && lift > 0) {
    f.landed = false
    f.launched = true
  }
  if (f.launched) f.time += dt
  const current = target(f)
  const turn = key('KeyD') - key('KeyA')
  const drive = clamp(key('KeyW') - key('KeyS') + key('ArrowUp') - key('ArrowDown'), -1, 1)
  const side = key('ArrowRight') - key('ArrowLeft')
  const damp = (rate) => 1 - Math.exp(-dt * rate)
  f.yaw = angle(f.yaw + turn * dt * 1.37)
  if (current && !turn && drive > 0 && dist(f, current) > 25) {
    const correction = angle(bearing(f, current) - f.yaw)
    if (Math.abs(correction) < 0.14) f.yaw += correction * damp(4)
  }
  if (f.landed) {
    f.gust=w.wind;f.turbulence=0
    f.bank*=1-damp(5);f.pitch*=1-damp(5)
    if (f.y < w.flood) {
      f.fail = 'Floodwater overtook the landing site. Use high ground.'
      return
    }
    const safe = [home, ...pads].find((p) => dist(f, p) < 23)
    if (safe) {
      f.fuel = Math.min(f.fuel + dt * 10, 100)
      f.damage = Math.max(f.damage - dt * 5, 0)
    }
    return
  }
  if (f.stage === 'search' && f.thermal && dist(f, f.task) < 200) {
    tryExtra(f,k,dt)
    f.stage = 'site'
    tell(f, f.extra?'Long-range fix  /  Three located. Follow the flare.':'Three heat signatures located. Follow the flare.')
  }
  const dest = target(f),
    dx = dest ? dist(f, dest) : Infinity
  const near = dx < 70 || pads.some((p) => dist(f, p) < 42)
  const approach = clamp((dx - 17) / 52, 0.2, 1)
  const forward = drive * (drive > 0 ? 45 : 24) * approach,
    lateral = side * 23 * approach
  const sin = Math.sin(f.yaw),
    cos = Math.cos(f.yaw)
  const drag = damp(near ? 5 : drive || side ? 1.85 : 3.9)
  // Terrain-driven wind: coherent gusts, a faster rotor buffet, and
  // vertical flow over rising slopes. Hover assistance fades in near a pad.
  const shelter = smooth(f.agl / 26) * (near ? .12 : .96)
  const wx = Math.cos(w.dir), wz = Math.sin(w.dir)
  const phase = flightClock * 1.68 + f.x*.022 - f.z*.011
  const eddy = Math.sin(phase)*.59 + Math.sin(phase*2.13+1.7)*.27 + Math.cos(phase*.37)*.43
  const slope = clamp((height(f.x+wx*19,f.z+wz*19)-height(f.x-wx*19,f.z-wz*19))/38,-.9,.9)
  const gust = w.wind * shelter * (.27 + eddy * .54)
  const across = cos * wx + sin * wz
  const buffeting = shelter * (.34 + .66*w.rain) * (eddy + .19*Math.sin(phase*5.6))
  const vertical = shelter * w.wind * (slope * .46 + .19*Math.sin(phase*.79) + .12*eddy)
  f.gust = Math.max(.2,w.wind*(1+.53*eddy*shelter))
  f.turbulence = buffeting
  f.vx += (sin * forward + cos * lateral + gust * wx - f.vx) * drag
  f.vz += (-cos * forward + sin * lateral + gust * wz - f.vz) * drag
  f.speed = Math.hypot(f.vx, f.vz)
  f.bank += (-side * 0.29 - turn * 0.19 - f.bank + across*(.092*buffeting-.009*gust)) * damp(4.6)
  f.pitch += (-drive * 0.19 + lift * 0.02 - f.pitch + buffeting*.054 - vertical*.013) * damp(4.5)
  f.vy +=
    ((lift > 0 ? 16 : lift < 0 ? (f.agl < 11 && f.speed < 7 ? -3.8 : -12) : 0) + vertical - f.vy) * damp(lift ? 4 : 7)
  f.x = clamp(f.x + dt * f.vx, -range, range)
  f.z = clamp(f.z + dt * f.vz, -range, range)
  const h = height(f.x, f.z)
  const deck = deckHeight(f.x, f.z)
  const wet = Math.max(w.flood, seraWater(f.x, f.z)),
    ground = Math.max(h, wet, deck),
    water = Math.max(h, deck) < wet
  f.y = Math.min(540, f.y + f.vy * dt)
  f.agl = f.y - ground
  // The stabilizer cushions a low pass but can't overcome a cliff or a fast descent.
  if (f.obstacle && f.agl < 40) {
    const roof = f.obstacle(f.x, f.z)
    if (roof > f.y && f.clock > (f.bumpUntil || 0)) {
      f.bumpUntil = f.clock + 2
      f.damage += 15
      f.vy = 6
      f.vx *= 0.23
      f.vz *= 0.23
      f.y = roof + 1
      tell(f, 'Obstacle strike  /  +15% damage')
    }
  }
  if (f.agl > 0 && f.agl < 14 && lift === 0 && f.speed > 6) f.y += dt * (14 - f.agl) * 1.34
  if ((f.agl <= 0 && f.vy <= 0.001) || f.agl < -0.25) {
    if (water) f.fail = 'The skids hit the river. Climb before crossing the water.'
    else if (f.speed > 28 || f.vy < -10 || f.agl < -2)
      f.fail = 'Hard impact. Climb above ridges and slow down before touching down.'
    else if (f.speed < 6 && Math.abs(f.vy) < 5.2) {
      f.landed = true
      f.vx = f.vy = f.vz = f.speed = f.pitch = f.bank = 0
      f.y = ground
      touchdown(f)
    } else {
      f.damage += 25
      f.y = ground + 3
      f.vy = 5
      f.vx *= 0.2
      f.vz *= 0.2
      tell(f, 'Rough contact  /  +25% damage')
    }
  }
  f.agl = Math.max(0, f.y - ground)
  f.fuel = Math.max(0, f.fuel - dt * (0.19 + 0.0025 * f.speed + 0.045 * Math.max(0, lift)))
  if (f.fuel <= 0) f.fail = 'Fuel exhausted. Land at a marked helipad to refuel.'
  if (f.damage >= 100) f.fail = 'Airframe lost. A helipad can repair damage between passes.'
  for (const p of landmarks)
    if (!f.found.includes(p.name) && dist(f, p) < 90) {
      f.found.push(p.name)
      tell(f, 'Discovered  /  ' + p.name)
    }
  f.ready =
    f.stage === 'site' &&
    dx <= 25 &&
    f.agl >= 4 &&
    f.agl <= 35 &&
    f.speed < 6 &&
    Math.abs(f.vy) < 2.4 &&
    !f.landed
  if (f.stage === 'site') {
    f.lock = clamp((f.lock || 0) + dt * (f.ready && key('KeyE') ? 1.4 : -2.6))
    tryExtra(f,k,dt)
    if (f.lock === 1 && !f.fail) {
      f.cinematic = true
      f.thermal = false
      f.vx = f.vy = f.vz = f.bank = f.pitch = f.speed = 0
      f.progress = 0.00001
    }
  }
}
