import { forestModels } from './woodland.js'
import { alder } from './canopy.js'
import { bankModel, highlandModel, mountainLodges, fadeCanopy } from './highlands.js'
import { understory } from './vegetation.js'
import { expedition } from './pilot.js'
import { landingParty } from './touchdown.js'
import { person } from './survivors.js'
import { T, mesh, group, cube, ball, Batch, P, V, C, red, gold, ice, steel, black, pad } from './scene.js'
import {
  seraZ,
  seraLevel,
  seraHalf,
  river,
  width,
  height,
  fields,
  home,
  landmarks,
  villages,
  pads,
  calls,
  bridges,
  dist,
  target,
  clamp,
} from './flight.js'

const timber = 0x59392c,
  roof = 0x323e4a,
  snow = 0xe8ecdf,
  orange = 0xff6732
// Bucket nearby canopies and rooflines so low-level flight requires clearance.
const cells = new Map()
function obstacle(x, z, top, r) {
  for (let i = Math.floor((x - r) / 32); i <= Math.floor((x + r) / 32); i++)
    for (let j = Math.floor((z - r) / 32); j <= Math.floor((z + r) / 32); j++) {
      const key = i * 100 + j
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key).push({ x, z, r, top })
    }
}
export function clearance(x, z) {
  const list = cells.get(Math.floor(x / 32) * 100 + Math.floor(z / 32))
  let top = -Infinity
  if (list) for (const o of list) if ((x - o.x) ** 2 + (z - o.z) ** 2 < o.r * o.r) top = Math.max(top, o.top)
  return top
}
const flagColors = [0xc43e2f, 0xfaba37, 0x379b73, 0xe9e4d5, 0x326da4]
function bunting(b, x, y, z, n = 18) {
  for (const dx of [-n, n]) b.box(timber, x + dx, y + 3, z, 0.24, 6, 0.24)
  let last = [x - n, y + 6, z]
  for (let i = 1; i <= 20; i++) {
    const t = i / 10 - 1,
      next = [x + n * t, y + 4.2 + 1.8 * t * t, z]
    b.rod(black, last, next, 0.045)
    b.box(
      flagColors[i % 5],
      next[0] - 0.05 * n,
      next[1] - 0.78,
      z + 0.29,
      n * 0.082,
      1.52,
      0.085,
      [-0.38, 0, 0],
    )
    last = next
  }
}
// Paint narrow worn tracks from doors to streets and soften their edges
// with gravel. Each layer is constrained to the level village terrace.
function settlementGround(scene, p, entrances, square) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.translate(256, 256)
  const yard = p === calls[4]
  ctx.scale(yard ? 11 : 4, yard ? 11 : 4)
  if (yard) ctx.translate(-15, 0)
  ctx.lineCap = ctx.lineJoin = 'round'
  const traces = new Path2D()
  const roads = routes().filter((r) => r.some(([a, b]) => Math.hypot(a - p.x, b - p.z) < 65))
  for (const [x, z] of entrances) {
    let dest = [clamp(x, -12, 12), square],
      m = Math.hypot(x - dest[0], z - square)
    for (let r of roads)
      for (let i = 1; i < r.length; i++) {
        let a = r[i - 1][0] - p.x,
          b = r[i - 1][1] - p.z,
          dx = r[i][0] - p.x - a,
          dz = r[i][1] - p.z - b
        let t = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz))
        let u = a + t * dx,
          v = b + t * dz,
          d = Math.hypot(x - u, z - v)
        if (d < m) {
          dest = [u, v]
          m = d
        }
      }
    traces.moveTo(x, z)
    traces.quadraticCurveTo((x + dest[0]) / 2 + Math.sin(z) * 2, (z + dest[1]) / 2 + Math.cos(x) * 2, ...dest)
    ctx.fillStyle = '#75694b80'
    ctx.beginPath()
    ctx.ellipse(x, z, 3.1, 2.2, 0, 0, 2 * P)
    ctx.fill()
  }
  for (let [width, color] of [
    [5.5, '#74634538'],
    [3.25, '#88745666'],
    [2.1, '#ab956db0'],
  ]) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke(traces)
  }
  if (yard) {
    // Compacted loading apron with muddy tyre tracks to the supply gate.
    ctx.fillStyle = '#827460ce'
    ctx.fillRect(25, -14, 10, 24)
    for (const [u, v, size] of [
      [26, -2, 8],
      [23, -5, 6],
      [20, 2, 5],
      [27, 7, 5],
    ]) {
      ctx.beginPath()
      ctx.ellipse(u, v, size, size * 0.72, 0.32, 0, 2 * P)
      ctx.fill()
    }
    for (const [width, hue] of [
      [8, '#76644b6b'],
      [5.2, '#a89272bb'],
      [3.6, '#b69f7ecc'],
    ]) {
      ctx.lineWidth = width
      ctx.strokeStyle = hue
      ctx.beginPath()
      ctx.moveTo(-2, 1)
      ctx.bezierCurveTo(9, -3, 13, 3, 27, -2)
      ctx.stroke()
    }
    for (let j of [-1, 1]) {
      ctx.strokeStyle = '#46392085'
      ctx.lineWidth = 0.58
      ctx.beginPath()
      ctx.moveTo(-1, 1 + j)
      ctx.bezierCurveTo(9, -3 + j, 13, 3 + j, 27, -2 + j)
      ctx.stroke()
    }
  } else {
    for (const [dx, dz, a, w, d] of entrances) {
      ctx.save()
      ctx.translate(dx - Math.sin(a) * (d / 2 + 0.25), dz - Math.cos(a) * (d / 2 + 0.25))
      ctx.rotate(-a)
      for (let n = 6; n >= 0; n--) {
        ctx.fillStyle = n > 3 ? '#72563d1c' : '#463b2a3a'
        ctx.fillRect(-w / 2 - 0.54 * n, -d / 2 - 0.42 * n, w + 1.08 * n, d + 0.85 * n + 1.2)
      }
      ctx.fillStyle = '#9f8765a6'
      ctx.fillRect(-w * 0.48, d * 0.5, w * 0.96, 1.72)
      ctx.restore()
    }
    ctx.fillStyle = '#80644875'
    ctx.fillRect(-15, square - 7, 30, 14)
    ctx.strokeStyle = '#765e427a'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(-1, square)
    ctx.lineTo(0, 0)
    ctx.stroke()
    for (const [u, v] of entrances) {
      ctx.fillStyle = '#64543757'
      ctx.beginPath()
      ctx.ellipse(u, v, 5, 3.35, u * 0.1, 0, 2 * P)
      ctx.fill()
    }
  }
  const grain = ctx.getImageData(0, 0, 512, 512),
    arr = grain.data
  let seed = 91
  for (let i = 0; i < arr.length; i += 4)
    if (arr[i + 3]) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      let v = seed / 4294967296
      arr[i + 3] *= 0.56 + v * 0.58
      for (let j = 0; j < 3; j++) arr[i + j] *= 0.65 + v * 0.55
    }
  ctx.putImageData(grain, 0, 0)
  if (!yard) {
    ctx.globalCompositeOperation = 'destination-out'
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 6.8
    for (const path of roads) {
      ctx.beginPath()
      path.forEach(([x, z], i) => (i ? ctx.lineTo(x - p.x, z - p.z) : ctx.moveTo(x - p.x, z - p.z)))
      ctx.stroke()
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const m = new T.Mesh(
    new T.PlaneGeometry(yard ? 512 / 11 : 128, yard ? 512 / 11 : 128),
    new T.MeshLambertMaterial({ map, transparent: true, depthWrite: false }),
  )
  m.rotation.x = -P / 2
  m.position.set(p.x + (yard ? 15 : 0), p.y + 0.065, p.z)
  m.receiveShadow = true
  scene.add(m)
}

// One local atlas for all villages. The metal seams, masonry and joinery
// share a material. Group faces per village so distant streets can be culled.
// Additional local tiles include hand-painted signs, scalloped shop awnings,
// slate courses, temple woodwork, sawn decking and small orchard canopies.
function villageTile(ctx, fill, t) {
  let seed = 8051 + t * 23
  const randTile = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const grad = (a, b, h = 256) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, a)
    g.addColorStop(1, b)
    return g
  }
  if (t < 20) {
    fill('#34251d', 0, 0, 256, 256)
    fill(['#9d3020', '#27706c', '#1e4054', '#7a462f'][t - 16], 5, 17, 246, 224)
    for (let v of [29, 221]) fill('#e9bd75', 12, v, 232, 6)
    ctx.fillStyle = '#fff1b5'
    ctx.font = 'bold 46px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.scale(1, 2.45)
    ctx.fillText(['TEA HOUSE', 'MARKET', 'LODGE', 'TRAIL'][t - 16], 128, 56, 216)
  } else if (t < 22) {
    fill(grad(t === 20 ? '#94361a' : '#115558', t === 20 ? '#e26333' : '#489899'), 0, 0, 256, 256)
    for (let i = 0; i < 256; i += 32) {
      fill('#f8dfa8', i, 0, 12, 256)
      fill('#23140e40', i - 3, 0, 4, 256)
    }
    fill('#2c1b1655', 0, 232, 256, 5)
  } else if (t < 24) {
    fill('#2a3032', 0, 0, 256, 256)
    for (let v = 0; v < 256; v += 16)
      for (let u = -((v / 16) % 2) * 9; u < 256; u += 18) {
        fill(t === 22 ? '#586367' : '#92543e', u, v, 17, 15)
        fill(randTile() > 0.5 ? '#95c1d324' : '#20201b40', u, v, 17, 15)
        fill('#fcead544', u, v + 13, 17, 1)
        fill('#2215106b', u, v, 18, 3)
      }
  } else if (t < 26) {
    fill(grad(t === 24 ? '#66544b' : '#44150f', t === 24 ? '#eddfc3' : '#a93626'), 0, 0, 256, 256)
    for (const v of [0, 202]) {
      fill('#801b16', 0, v, 256, 54)
      for (const j of [4, 15, 33, 43])
        fill(j === 15 ? '#194e57' : '#dc9432', 0, v + j, 256, j === 15 ? 18 : 4)
      for (let j = 0; j < 256; j += 12) fill('#f5cb77', j, v + 19, 5, 8)
    }
    for (let u of [46, 128, 210]) {
      fill('#4e2019', u - 32, 52, 64, 150)
      fill('#e59a3f', u - 29, 56, 58, 142)
      fill('#14202a', u - 26, 60, 52, 133)
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 9; j++) {
          fill(i === 2 ? '#c88234' : '#743321', u - 22 + i * 10, 64 + j * 14, 6, 9)
        }
    }
  } else if (t === 26) {
    fill('#3b2d20', 0, 0, 256, 256)
    for (let y = 0; y < 256; y += 8) {
      fill(randTile() > 0.6 ? '#936345' : '#a67854', 0, y, 256, 7)
      for (let i = 0; i < 30; i++)
        fill('#4024122d', randTile() * 255, y + randTile() * 7, randTile() * 77, 0.56)
      for (let u of [10, 90, 166, 245]) fill('#2d1c17a0', u, y + 3, 1.5, 1.5)
    }
  } else if (t === 27) {
    fill('#e8d2a4', 0, 0, 256, 256)
    for (const v of [0, 233]) {
      fill('#9b3521', 0, v, 256, 25)
      fill('#153457', 0, v + 9, 256, 7)
    }
    for (let u of [62, 194]) {
      ctx.beginPath()
      ctx.moveTo(u - 46, 110)
      ctx.quadraticCurveTo(u, 48, u + 46, 110)
      ctx.quadraticCurveTo(u, 142, u - 46, 110)
      ctx.fillStyle = '#2b2731'
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(u, 104, 25, 14, 0, 0, 2 * P)
      ctx.fillStyle = '#fff2da'
      ctx.fill()
      ctx.beginPath()
      ctx.arc(u, 105, 13, 0, 2 * P)
      ctx.fillStyle = '#233846'
      ctx.fill()
    }
    ctx.fillStyle = '#ba4020'
    ctx.beginPath()
    ctx.arc(128, 65, 10, 0, 2 * P)
    ctx.fill()
    ctx.strokeStyle = '#234b60'
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.moveTo(120, 132)
    ctx.bezierCurveTo(165, 145, 91, 207, 117, 179)
    ctx.bezierCurveTo(135, 167, 159, 192, 156, 208)
    ctx.stroke()
  } else if (t < 30) {
    for (let i = 0; i < 100; i++) {
      const a = randTile() * P * 2,
        r = Math.sqrt(randTile()) * 93,
        x = 128 + Math.cos(a) * r,
        y = 135 + Math.sin(a) * r
      for (let j = 0; j < 75; j++) {
        const k = randTile() * 2 * P,
          l = randTile() * 30
        const shade = clamp((256 - y - l * Math.sin(k) * 3) / 234 + randTile() * 0.42 - 0.18)
        ctx.fillStyle =
          'rgb(' +
          Math.round(29 + shade * (t === 28 ? 101 : 73)) +
          ',' +
          Math.round(49 + shade * 99) +
          ',' +
          Math.round(29 + shade * 32) +
          ')'
        ctx.fillRect(x + l * Math.cos(k), y + l * Math.sin(k), 4 + randTile() * 5, 3 + randTile() * 5)
      }
    }
  } else if (t === 30) {
    fill('#654930', 0, 0, 256, 256)
    for (let i = 0; i < 7; i++)
      for (let j = 0; j < 23; j++) {
        const u = j * 11,
          v = i * 35 + 23
        fill('#231e14b0', u, v - 10, 12, 22)
        for (let k = 0; k < 46; k++)
          fill(
            ['#4d5f29', '#5e7933', '#82933c', '#a6a54b'][(randTile() * 4) | 0],
            u + randTile() * 12,
            v + randTile() * 22 - 15,
            4,
            5,
          )
      }
  } else {
    fill('#716155', 0, 0, 256, 256)
    for (let y = 0; y < 256; y += 14)
      for (let x = -(y % 28); x < 256; x += 30) {
        fill(['#a59580', '#8f8475', '#9b9081', '#908877'][(randTile() * 4) | 0], x, y, 29, 13)
        fill('#cdbdaa', x, y, 29, 1.5)
      }
    for (let k of [4, 241]) {
      fill('#3a3932', k, 0, 11, 256)
      fill('#3a3932', 0, k, 256, 11)
      fill('#bb9869', k + 3, 0, 5, 256)
      fill('#bb9869', 0, k + 3, 256, 5)
    }
  }
}

function yardTree(b, x, y, z, wide, tall, tile = 28) {
  const crown = (a, lift, pitch) => {
    const c = Math.cos(a) * wide * 0.5,
      s = Math.sin(a) * wide * 0.5,
      v = tall * 0.38 * pitch
    const p = (u, j) => [
      x + c * u - s * j * (1 - pitch),
      y + tall * 0.66 + lift + j * v,
      z + s * u + c * j * (1 - pitch),
    ]
    b.settlement.quad(tile, p(-1, -1), p(1, -1), p(1, 1), p(-1, 1))
  }
  if (tall > 2.5) {
    b.box(0x634431, x, y + tall * 0.28, z, 0.2, tall * 0.57, 0.2)
    for (let j of [-1, 1])
      b.box(0x513320, x + j * 0.33, y + tall * 0.44, z, 0.13, tall * 0.37, 0.12, [0, 0, -j * 0.51])
    obstacle(x, z, y + tall, wide * 0.34)
  }
  for (let i = 0; i < 3; i++) crown((i * P) / 3 + x, 0, 0.92)
  crown(z, 0.13, 0.08)
}

function settlementAtlas(scene) {
  let seed = 7591
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 3072
  const ctx = canvas.getContext('2d')
  ctx.scale(1.5,1.5)
  const fill = (c, ...rect) => {
    ctx.fillStyle = c
    ctx.fillRect(...rect)
  }
  for (let t = 0; t < 32; t++) {
    ctx.save()
    ctx.translate((t % 4) * 256, (t >> 2) * 256)
    ctx.beginPath()
    ctx.rect(0, 0, 256, 256)
    ctx.clip()
    if (t >= 16) villageTile(ctx, fill, t)
    else if (t < 4) {
      fill(['#8e503f', '#496b6b', '#4d565b', '#667681'][t], 0, 0, 256, 256)
      for (let u = 0; u < 256; u += 16) {
        fill(rnd() > 0.5 ? '#24171120' : '#f9dfbf19', u, 0, 16, 256)
        for (let rib=0;rib<16;rib+=4){
          fill('#17212944',u+rib,0,1,256)
          fill('#faf8e82e',u+rib+1,0,.65,256)
        }
        for (let n = 0; n < 24; n++) fill('#5d2a1129', u + rnd() * 15, rnd() * 256, .85, rnd() * 88)
        for (let v=12;v<256;v+=51){
          fill('#331e13a8',u+1,v,1.7,2.8)
          fill('#e9e4cbaf',u+1,v,1.1,1.2)
        }
      }
      for (let v = 55; v < 256; v += 92) fill('#07161e55', 0, v, 256, 2)
      fill('#141d2555', 0, 0, 256, 10)
    } else if (t < 14) {
      const clinic = t >= 12
      fill(
        clinic ? '#e7ebdb' : ['#ecddbe', '#b98357', '#e3e3d3', '#ce9c85'][Math.floor((t - 4) / 2)],
        0,
        0,
        256,
        256,
      )
      // Dressed stone, damp courses and eroded plaster at the base.
      const course = clinic ? 231 : t === 10 || t === 11 ? 0 : t<6 ? 129 : 198
      fill(clinic ? '#376368' : '#504e46', 0, course, 256, 256-course)
      for (let v=course;v<256;v+=8) {
        for(let u=-rnd()*21;u<256;){
          const span=8+rnd()*17
          fill(['#917e6c','#b9ab96','#aca08d','#877b70','#afa18d'][(rnd()*5)|0],u,v,span-.7,7.2)
          fill('#f8e8cd72',u+.4,v+.2,span-1.4,.95)
          fill('#43322350',u,v+5.8,span-1,1.5)
          for(let n=0;n<10;n++) fill(rnd()>.5?'#201c1728':'#ffedcc33',u+rnd()*span,v+rnd()*7,rnd()*5,.6)
          u+=span
        }
      }
      for(let i=0;i<250;i++){
        const u=rnd()*256, v=rnd()*255
        fill('#4f36140b',u,v,.5+rnd()*2,3+rnd()*21)
      }
      for (let j = 0; j < 2; j++) {
        let k = 125 * j
        const shade = ctx.createLinearGradient(0, k, 0, k + 50)
        shade.addColorStop(0, '#170d0999')
        shade.addColorStop(1, '#170d0900')
        fill(shade, 0, k, 256, 50)
        fill(clinic ? '#335961' : '#573126', 0, k, 256, 7)
        fill('#1f1b1ad0', 0, k + 7, 256, 3)
        if (t === 6 || t === 7) {
          for (let s = 12; s < 124; s += 13) fill('#67372465', 0, k + s, 256, 2)
        }
        if (t === 10 || t === 11) fill('#a33322', 0, k + 10, 256, 9)
        for (let u of [39, 128, 217]) {
          if ((t === 8 || t === 9) && u !== 128) {
            for (let sign of [-1, 1]) fill('#3a7274', u - 5 + sign * 30, k + 32, 10, 62)
          }
          if (u === 128 && j && t % 2 === 0) {
            fill('#362825', 106, k + 19, 44, 115)
            fill(clinic ? '#175961' : '#784633', 111, k + 27, 34, 108)
            fill('#182d35', 114, k + 33, 28, 22)
            fill('#c2a568', 136, k + 81, 4, 5)
            continue
          }
          const reveal = ctx.createLinearGradient(0,k+27,0,k+111)
          reveal.addColorStop(0,'#190f08a6')
          reveal.addColorStop(.82,'#190f0855')
          reveal.addColorStop(1,'#190f0800')
          fill(reveal,u-28,k+32,56,79)
          fill(clinic ? '#234853' : '#482b21', u - 24, k + 32, 48, 63)
          fill('#251d1a', u - 29, k + 26, 58, 10)
          fill('#af7945', u - 30, k + 26, 60, 3)
          const lit=rnd()>.83
          for (let m = -1; m <= 1; m++) {
            const pane=u+m*13-5
            const glass=ctx.createLinearGradient(0,k+40,0,k+89)
            glass.addColorStop(0,lit?'#ffd497':'#223038')
            glass.addColorStop(.4,lit?'#d99a55':'#506575')
            glass.addColorStop(1,lit?'#7c4727':'#101f27')
            fill(glass,pane,k+40,10,49)
            fill('#17141195',pane,k+40,1.4,49)
            fill('#ffe3a81f',pane+8,k+40,1.5,49)
            for(const bar of [55,72]){
              fill('#2a1d18',pane,k+bar,10,1.9)
              fill('#876b4a',pane,k+bar,10,.47)
            }
          }
          fill('#34211a', u - 27, k + 94, 54, 5)
        }
      }
      if (!clinic) for (let u of [3, 247]) fill('#633c2e', u, 0, 6, 248)
    } else {
      fill(t === 14 ? '#8d8370' : '#455e61', 0, 0, 256, 256)
      let size = t === 14 ? 9 : 32
      for (let v = 0; v < 256; v += size)
        for (let u = -((v / size) % 2) * size; u < 256; u += 2 * size)
          fill(rnd() > 0.4 ? '#ffedc928' : '#ffedc94a', u, v, size * 2 - 1, size - 1)
    }
    if(t<14) {
      const wet=ctx.createLinearGradient(0,215,0,255)
      wet.addColorStop(0,'#181c1600')
      wet.addColorStop(1,'#16180ec0')
      fill(wet,0,215,256,41)
    }
    for (let n = 0; n < 2900; n++)
      fill(rnd() > 0.5 ? '#0d151a17' : '#fffbea1a', rnd() * 256, rnd() * 256, .35+rnd()*1.6, .35+rnd()*1.15)
    ctx.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  // Reuse the colour relief for fine rain-catching ridges and mortar. Keep
  // house, roof, windows and garden in the same draw per village.
  const material = new T.MeshPhongMaterial({
    map, bumpMap:map, bumpScale:.035, shininess:38, specular:0x262625,
    alphaTest:0.46, side:T.DoubleSide
  })
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',`
      float sheet = step(.8749,vMapUv.y);
      float facade = step(.5625,vMapUv.y)*(1.-sheet);
      float pane = facade*smoothstep(.005,.035,diffuseColor.b-diffuseColor.r);
      float wetEdge = pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      outgoingLight += vec3(.31,.43,.55)*(.09+.51*wetEdge)*pane;
      outgoingLight += vec3(.13,.17,.19)*wetEdge*sheet;
      outgoingLight += vec3(.26,.131,.04)*facade*smoothstep(.34,.64,diffuseColor.r-diffuseColor.b);
      #include <opaque_fragment>`)
  }
  const positions = [],
    uv = [],
    indices = []
  return {
    quad(t, a, b, c, d) {
      let n = positions.length / 3
      const low = t >= 32
      if (low) t -= 32
      positions.push(...a, ...b, ...c, ...d)
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
      for (let [u, v] of [
        [3, 253],
        [253, 253],
        [253, 3],
        [3, 3],
      ])
        uv.push(((t % 4) * 256 + u) / 1024, 1 - ((t >> 2) * 256 + (low ? 125 + v * 0.51 : v)) / 2048)
    },
    finish() {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      g.setIndex(indices.slice())
      g.computeVertexNormals()
      const town = new T.Mesh(g, material)
      town.castShadow = town.receiveShadow = true
      scene.add(town)
      positions.length = uv.length = indices.length = 0
    },
  }
}
function house(b, x, y, z, w, h, d, top, wall, clinic = false, yaw = 0, style = 0) {
  const atlas = b.settlement
  if (clinic) {
    yaw = -P / 2
    ;[w, d] = [d, w]
  }
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const pt = (u, v, k) => [x + u * c + k * s, y + v, z + k * c - u * s]
  const box = (col, u, v, k, a, e, g, pitch = 0) =>
    b.box(col, ...pt(u, v, k), a, e, g, [pitch, yaw, 0, 'YXZ'])
  const quad = (tile, ...q) => atlas.quad(tile, ...q.map((v) => pt(...v)))
  const a = w / 2,
    k = d / 2,
    signs = [-1, 1],
    trim = clinic ? 0x275458 : timber
  const flat = !clinic && style % 4 === 1
  const hipped = !clinic && !flat && style % 4 !== 0 && (Math.abs(x + z) % 3 === 1 || style === 11)
  const rise = 1.59 + Math.abs(z % 6) * 0.184
  const depth = clinic ? 6 : 1.6
  box(0x746d60, 0, 0.1 - depth / 2, 0, w + 0.28, depth + 0.2, d + 0.28)
  for (let j of signs) {
    const front = clinic ? 12 : 4 + (style % 4) * 2 + (h < 5 ? 32 : 0)
    quad(
      front + (j < 0 ? 1 : 0),
      [-a * j, 0, k * j],
      [a * j, 0, k * j],
      [a * j, h, k * j],
      [-a * j, h, k * j],
    )
    quad(front + 1, [a * j, 0, k * j], [a * j, 0, -k * j], [a * j, h, -k * j], [a * j, h, k * j])
    if (!clinic && !flat && !hipped)
      b.tri(pt(a * j, h, k), pt(a * j, h, -k), pt(a * j, h + rise - 0.04, 0), wall)
  }
  box(trim, 0, h - 0.06, 0, w + 0.45, 0.28, d + 0.38)
  if (hipped) box(trim, 0, h+.04, 0, w+1.29, .138, d+1.54)
  if (h >= 5) box(trim, 0, h * 0.5, 0, w + 0.2, 0.16, d + 0.2)
  if (clinic) {
    obstacle(x, z, y + h + 0.8, 10.7)
    box(0x827b6f, 0, 0.13, k + 1.1, 8.6, 0.26, 2.42)
    // Glazed vestibule and level stretcher ramp.
    box(black, 0, 1.83, k + 0.17, 3.84, 3.32, 0.3)
    box(0x21404a, 0, 1.76, k + 0.34, 3.41, 2.92, 0.06)
    box(steel, 0, 1.86, k + 0.393, 0.1, 3.09, 0.08)
    box(ice, 0, 3.42, k + 0.51, 4.12, 0.22, 0.84)
    box(0x948675, 0, 0.08, k + 3.67, 3.68, 0.16, 2.91, 0.074)
    for (const side of signs) {
      for (const z of [1.96, 3.28, 4.79])
        box(steel, side * 1.77, 0.61 - (z - 2) * 0.069, k + z, 0.093, 1, 0.093)
      box(steel, side * 1.77, 1.03, k + 3.38, 0.106, 0.112, 3.01, 0.074)
      box(ice, side * 1.95, 1.84, k + 0.32, 0.18, 3.1, 0.56)
      box(0xeee7c1, side * 0.24, 1.72, k + 0.43, 0.091, 0.71, 0.09)
      box(ice, side * 0.91, 1.89, k + 0.389, 1.64, 0.23, 0.021)
      box(0xffce75, side * 2.53, 2.82, k + 0.26, 0.34, 0.51, 0.36)
    }
    box(top, 0, h, 0, w + 0.8, 0.48, d + 0.8)
    quad(15, [-a, h + 0.26, k], [a, h + 0.26, k], [a, h + 0.26, -k], [-a, h + 0.26, -k])
    for (let j of signs) {
      box(ice, j * a, h + 0.43, 0, 0.26, 0.46, d)
      box(ice, 0, h + 0.43, j * k, w, 0.46, 0.26)
      box(top, 0, 3.96, j * (k + 0.95), 8, 0.29, 2.5)
      for (let m of signs) box(trim, 3.6 * m, 2, j * (k + 1.92), 0.3, 4, 0.3)
      box(ice, 0, 7.19, j * (k + 0.12), 4.6, 4.6, 0.22)
      box(red, 0, 7.19, j * (k + 0.26), 3.65, 1.22, 0.13)
      box(red, 0, 7.19, j * (k + 0.27), 1.22, 3.65, 0.14)
    }
    box(ice, 0, h + 0.3, 0, 11, 0.08, 11)
    box(red, 0, h + 0.37, 0, 9, 0.07, 2.8)
    box(red, 0, h + 0.38, 0, 2.8, 0.08, 9)
    for (let u of [-7.8, 7.8]) {
      box(steel, u, h + 0.78, 0, 2.3, 1.1, 4.2)
      for (let i = -3; i <= 3; i++) box(black, u, h + 1.35, i * 0.48, 1.8, 0.07, 0.24)
    }
    // Roof-fed drains and a low stepped stone wall at the cut bank.
    for (const side of signs) {
      const U = side * (a + 2.95)
      for (let j = 0; j < 7; j++) {
        const v = 10 - j * 3.2,
          hh = 0.72 + Math.max(0, j - 3) * 0.57
        box(j % 2 ? 0x73695c : 0x807964, U, hh * 0.5 - 0.33, v, 0.62, hh + 0.65, 3.19)
        box(0xb2a184, U, hh + 0.03, v, 0.74, 0.17, 3.22)
        box(0x534f46, U - side * 0.74, 0.04, v, 0.72, 0.12, 3.19)
        box(0x272f30, U - side * 0.74, 0.105, v, 0.37, 0.025, 3.16)
      }
      box(steel, side * (a - 0.42), h * 0.5, k + 0.2, 0.23, h, 0.24)
      box(black, side * (a - 0.42), 0.5, k + 0.23, 0.34, 0.99, 0.31)
      box(0xdbbd86, side * 2.96, 3.63, k + 0.56, 0.93, 0.18, 0.32)
      for (let m = 0; m < 5; m++) box(0xaba498, U - side * 0.74, 0.14, 7 + m * 0.34, 0.55, 0.06, 0.14)
    }
    // Freight pallets and insulated medical cases stay behind the drop line.
    for (const [u, v, layers] of [
      [6.1, 10.3, 2],
      [8.4, 10.3, 1],
      [-7.2, 10.65, 1],
    ]) {
      box(timber, u, 0.13, v, 2.16, 0.25, 1.65)
      for (let row = 0; row < layers; row++) {
        const yy = 0.77 + row * 1.06
        box(row ? 0xd4dbce : 0xc28646, u, yy, v, 1.92, 1.01, 1.42)
        for (const s of signs) box(0x38403e, u + s * 0.69, yy, v, 0.115, 1.04, 1.46)
        box(ice, u, yy, v + 0.72, 0.74, 0.69, 0.04)
        box(red, u, yy, v + 0.75, 0.18, 0.52, 0.05)
        box(red, u, yy, v + 0.76, 0.52, 0.18, 0.05)
      }
      const [px, , pz] = pt(u, 0, v)
      obstacle(px, pz, y + 0.3 + layers * 1.06, 1.05)
    }
    for (let j = 0; j < 4; j++) {
      const u = -5.8 - j * 0.6
      b.rod(0x325269, pt(u, 0.2, k + 0.45), pt(u, 1.92, k + 0.45), 0.23)
      b.rod(ice, pt(u, 1.92, k + 0.45), pt(u, 2.17, k + 0.45), 0.23, 0.37)
    }
    for (let i = 0; i < 13; i++) {
      const u = (i - 6) * 0.62
      box(i % 2 ? 0x897c66 : 0x9c8f7b, u, 0.161, k + 2.58, 0.596, 0.24, 0.48)
    }
    atlas.finish()
    return
  }
  // One shared facade atlas supplies glazing. Physical sills, posts, bargeboards
  // and carved balconies give the wall depth as the helicopter banks past.
  const paint = [0x962f1c, 0x2c6665, 0x356684, 0x82462c][(style + Math.abs(x)) % 4]
  const storey = h < 5 ? h : h / 2
  const detail = (Math.abs(x * 3 + z * 7) + style) % 9
  // Local cross braces are sawn square rather than round poles.
  const brace = (u, v, z, du, dv, thickness=.12) =>
    b.box(trim,...pt(u+du/2,v+dv/2,z),Math.hypot(du,dv),thickness,thickness,
      [0,yaw,Math.atan2(dv,du),'YXZ'])
  const frontDeck = k + 1.4
  const delivery = style % 3 === 0 || h < 5 || flat
  const roofTile = detail === 1 || detail === 6 ? 22 + (top === 0 ? 1 : 0) : top
  const tan = 0xa06742
  const shop = (detail === 3 || detail === 5 || detail === 7) && delivery
  box(0x8e8271, 0, 0.166, k + 0.54, w * 0.84, 0.33, 1.14)
  box(0xb0a18a, 0, 0.131, k + 1.17, 2.6, 0.245, 0.65)
  for (const j of signs) {
    box(trim, j * (a - 0.12), h * 0.5, k + 0.07, 0.2, h, 0.2)
    box(0x40505a, j * (a - 0.15), h * 0.5, -k - 0.07, 0.12, h, 0.16)
    box(trim, j * w * 0.09, storey * 0.401, k + 0.08, 0.13, storey * 0.8, 0.19)
    box(paint, j * w * 0.09, storey * 0.73, k + 0.15, 0.25, 0.31, 0.15)
    for (let level = 0; level < (h < 5 ? 1 : 2); level++) {
      const vv = storey * (level + 0.242)
      box(0x92623d, j * w * 0.344, vv, k + 0.1, w * 0.225, 0.13, 0.29)
      box(0x513526, j * w * 0.344, vv + storey * 0.53, k + 0.12, w * 0.248, 0.14, 0.36)
      for (const i of signs) {
        const jamb = j*w*.353 + i*w*.087
        box(trim, jamb, vv+storey*.265, k+.052, .083, storey*.52, .121)
      }
      if ((style % 3 === 2 || detail > 5) && level === 0)
        for (let i of signs) {
          const u = j * w * 0.344 + i * w * 0.117
          box(paint, u, vv + storey * 0.24, k + 0.11, w * 0.05, storey * 0.47, 0.12)
          box(tan, u, vv + storey * 0.36, k + 0.18, w * 0.051, 0.08, 0.045)
        }
    }
    if (h >= 5) {
      box(paint, 0, h - 0.19, j * (k + 0.1), w + 0.16, 0.14, 0.23)
      box(trim, j * (a + 0.06), storey + 0.09, 0, 0.25, 0.26, d + 0.21)
    }
  }
  // The short run of stone steps and a lamp shelter every doorway.
  // Inset double timber leaves, a clerestory and a brass pull.
  for (const j of signs) {
    const u = j*w*.038
    const v = storey*.365
    box(trim,u,v,k+.048,w*.074,storey*.49,.09)
    for (let i=0;i<2;i++) {
      const y0=v+(i-.5)*storey*.237
      box(i ? 0x8e5538 : 0x75432f,u,y0,k+.094,w*.055,storey*.196,.028)
      box(0x452e21,u,y0+storey*.095,k+.12,w*.058,.036,.045)
    }
    box(0xa46c46, u, storey*.607, k+.068, w*.076,.057,.13)
    box(trim, u*.61,storey*.706,k+.044,.045,storey*.17,.088)
  }
  box(0xd8ab55, .019*w,storey*.397,k+.153,.047,.23,.076)
  box(0xb08a55, 0, storey * 0.82, k + 0.195, w * 0.26, 0.17, 0.39)
  box(0xffc05a, w * 0.14, storey * 0.66, k + 0.17, 0.18, 0.3, 0.25)
  box(black, w * 0.14, storey * 0.66 + 0.2, k + 0.17, 0.3, 0.08, 0.32)
  if (delivery) {
    const span = shop ? w * 0.89 : w * (flat ? 0.84 : detail % 2 ? 0.73 : 0.54)
    const v = storey * 0.85
    const cloth = detail === 3 || detail === 5 ? 20 : 21
    const canopy = shop ? cloth : roofTile
    const eave = v - 0.14
    quad(
      canopy,
      [-span / 2, eave, frontDeck],
      [span / 2, eave, frontDeck],
      [span / 2, v + 0.16, k],
      [-span / 2, v + 0.16, k],
    )
    box(shop ? paint : trim, 0, eave - 0.09, frontDeck, span, 0.18, 0.125)
    for (const j of signs) {
      const u = j * (span / 2 - 0.16)
      box(trim, u, eave / 2, frontDeck - 0.13, 0.17, eave, 0.17)
      box(paint, u, eave - 0.2, frontDeck - 0.14, 0.28, 0.34, 0.28)
      box(0x817969, u, 0.28, frontDeck - 0.13, 0.34, 0.5, 0.34)
      brace(u,eave-.73,frontDeck-.125,-j*.62,.64)
      box(0xc09459,u,eave-.38,frontDeck-.13,.305,.062,.3)
    }
    if (shop) {
      const sign = 16 + (detail % 3),
        v0 = eave - 0.51
      box(timber, 0, v0 + 0.21, frontDeck, 3.24, 0.66, 0.13)
      quad(
        sign,
        [-1.57, v0 - 0.08, frontDeck + 0.08],
        [1.57, v0 - 0.08, frontDeck + 0.08],
        [1.57, v0 + 0.49, frontDeck + 0.08],
        [-1.57, v0 + 0.49, frontDeck + 0.08],
      )
      for (const j of signs) {
        const u = j * w * 0.275
        box(0x895837, u, 0.65, k + 0.56, w * 0.228, 0.65, 0.8)
        box(0xbd8952, u, 0.95, k + 0.56, w * 0.245, 0.1, 0.84)
        for (let m = -1; m <= 1; m++)
          box([0xbc5025, 0xa6ad4a, 0xe2ae41][m + 1], u + m * w * 0.07, 1.105, k + 0.53, w * 0.061, 0.22, 0.61)
      }
    }
  } else {
    // Slender painted spindles, a cornice and hanging textiles.
    const span = w * (detail % 2 ? 0.96 : 0.77),
      v = storey
    box(timber, 0, v, k + 0.65, span, 0.23, 1.53)
    box(paint, 0, v - 0.06, k + 1.42, span + 0.13, 0.135, 0.18)
    box(0xba8648, 0, v + 1.04, k + 1.32, span, 0.12, 0.18)
    box(trim, 0, v + 0.32, k + 1.32, span, 0.104, 0.14)
    for (let m = -5; m <= 5; m++)
      box(m % 2 ? tan : paint, m * span * 0.097, v + 0.58, k + 1.32, 0.106, 0.94, 0.1)
    for (const j of signs) {
      const u = j * span * 0.475
      box(trim, u, v * 0.5, k + 1.18, 0.2, v, 0.2)
      box(0xae7242, u, v - 0.3, k + 1.18, 0.38, 0.32, 0.35)
      brace(u,v-.95,k+1.19,-j*.81,.86,.135)
      box(trim, u, v + 1.02, k + 0.68, 0.15, 0.14, 1.32)
    }
    if (detail % 3 !== 0)
      for (let m = 0; m < 3; m++) {
        const u = (m - 1) * 0.77 + 0.28 * span * (style % 2 ? 1 : -1)
        const drop = 0.67 + 0.12 * Math.sin(m * 3 + x)
        box(
          [0xaa3023, 0xe0b55e, 0x26776c][(m + style) % 3],
          u,
          v + 1.08 - drop * 0.5,
          k + 1.44,
          0.68,
          drop,
          0.07,
        )
        box(ice, u, v + 1.21 - drop, k + 1.48, 0.68, 0.055, 0.03)
      }
  }
  if (!shop) {
    const side = style % 2 ? -1 : 1
    const u = w * 0.318 * side
    // Stacked fuel, rain barrels and flower boxes vary by household.
    if (detail % 3 === 0) {
      for (let i = 0; i < 3; i++)
        box(i === 1 ? 0x784124 : 0x92653e, u, 0.445 + i * 0.21, k + 0.52, 1.66 - i * 0.18, 0.19, 0.63)
      for (let j of signs) box(0x453124, u + 0.46 * j, 0.66, k + 0.52, 0.08, 0.66, 0.66)
    } else if (detail % 3 === 1) {
      b.rod(0x355c6b, pt(u, 0.33, k + 0.56), pt(u, 1.32, k + 0.56), 0.39, 0.97)
      for (const v of [0.58, 1.24]) box(0x505656, u, v, k + 0.56, 0.76, 0.068, 0.76)
    } else {
      box(0x7d442e, u, storey * 0.28, k + 0.34, w * 0.21, 0.24, 0.37)
      for (let i = 0; i < 6; i++) {
        const z0 = k + 0.32,
          u0 = u + w * (i - 2.5) * 0.031
        box(0x527439, u0, storey * 0.28 + 0.19, z0, w * 0.032, 0.25, 0.2)
        box(i % 2 ? 0xf38c30 : 0xd32b25, u0, storey * 0.28 + 0.34 + 0.06 * Math.sin(i), z0, 0.16, 0.15, 0.14)
      }
    }
  }

  if (flat) {
    const deck = h + 0.18
    box(0x50473c, 0, h, 0, w + 0.68, 0.35, d + 0.68)
    quad(15, [-a, deck, k], [a, deck, k], [a, deck, -k], [-a, deck, -k])
    for (let j of signs) {
      box(wall, a * j, deck + 0.28, 0, 0.33, 0.56, d)
      box(wall, 0, deck + 0.28, k * j, w + 0.34, 0.56, 0.33)
      box(timber, 0, deck + 0.61, k * j, w + 0.53, 0.145, 0.51)
    }
    box(0x80563a, -a * 0.45, deck + 0.88, -k * 0.47, w * 0.43, 1.74, d * 0.42)
    box(roof, -a * 0.45, deck + 1.82, -k * 0.47, w * 0.49, 0.18, d * 0.52, 0.12)
    b.rod(0x263337, pt(a * 0.56, deck, -1), pt(a * 0.56, deck + 1.45, -1), 0.95)
    for (let v of [0.11, 0.45, 1.12, 1.43])
      b.rod(0x485355, pt(a * 0.56, deck + v, -1), pt(a * 0.56, deck + v + 0.07, -1), 0.97, 0.97)
    b.rod(0x17232a, pt(a * 0.56, deck + 1.46, -1), pt(a * 0.56, deck + 1.61, -1), 0.41, 0.96)
    box(0x394345, -a * 0.48, deck + 0.76, -k * 0.04, 1, 1.56, 0.16)
    for (let i of signs) box(steel, i * a * 0.7, deck + 1, k * 0.55, 0.1, 2, 0.1)
    box(steel, 0, deck + 1.93, k * 0.55, w * 0.7, 0.07, 0.08)
    for (let i = -2; i <= 2; i++)
      box(
        flagColors[Math.abs(i + style) % 5],
        i * w * 0.115,
        deck + 1.44,
        k * 0.55,
        w * 0.105,
        1 - 0.15 * Math.sin(i),
        0.08,
      )
    obstacle(x, z, y + deck + 2.2, Math.max(a, k) + 0.8)
    return
  }
  const e = k + 0.84,
    ridge = h + rise,
    // Keep the cornice below the slope even on the shallowest roofs.
    edge = hipped ? h+.11 : h+.115-(rise-.115)*.65/(k+.19)
  obstacle(x, z, y + ridge + 0.83, Math.max(a, k) + 1.1)
  const hip = hipped ? Math.min(a * 0.56, k * 0.58) : 0
  for (const j of signs) {
    const r = a + 0.7,
      u = r - hip
    quad(roofTile, [-r * j, edge, j * e], [r * j, edge, j * e], [u * j, ridge, 0], [-u * j, ridge, 0])
    // Folded standing seams. Open underneath because the roof surface
    // closes the folds, keeping them at four triangles per run.
    if (roofTile < 4) for(let n=-7;n<=7;n++){
      const bottom=n*r/8, peak=n*u/8
      const lo=pt(bottom,edge+.046,j*e), hi=pt(peak,ridge+.046,0)
      for(const side of signs){
        const start=pt(bottom+side*.035,edge,j*e), end=pt(peak+side*.035,ridge,0)
        const edgeTone = side===1?0x34393a:[0xbc8469,0x87a4a0,0x88929a,0xa0acb6][roofTile]
        b.tri(start,lo,hi,edgeTone)
        b.tri(start,hi,end,edgeTone)
      }
    }
    // Rafter tails and downpipes below the bargeboards.
    if(!hipped) for(let n=-3;n<=3;n++)
      box(trim,n*(a-.25)/3,edge+(ridge-edge)*.46/e-.102,j*(k+.38),.125,.155,.9,j*Math.atan2(ridge-edge,e))
    box(0x465457,a-.18,(edge-.18)/2,j*(k+.09),.11,edge-.18,.115)
    box(0x465457,a-.18,edge-.15,j*(k+.42),.11,.12,.79)
    box(0x485356, 0, edge - 0.075, j * e, w + 1.46, 0.18, 0.2)
    if (hipped) {
      quad(roofTile, [r * j, edge, e], [r * j, edge, -e], [u * j + 0.015 * j, ridge, 0], [u * j, ridge, 0])
      for (const m of signs) b.rod(roof, pt(r * j, edge, m * e), pt(u * j, ridge, 0), 0.115, 0.79, 5)
    } else {
      box(timber, j * (a + 0.02), h + rise * 0.43, 0, 0.14, 0.52, 0.84)
      box(paint, j * (a + 0.09), h + rise * 0.62, 0, 0.16, 0.12, 1.12)
      box(trim,j*(a+.05),h+rise*.47,0,.125,rise*.95,.137)
      for(const m of signs)
        box(trim,j*(a+.05),h+rise*.28,m*k*.3,.124,.124,
          Math.hypot(k*.6,rise*.56),m*Math.atan2(rise*.56,k*.6))
      for (const m of signs)
        box(
          trim,
          m * (a + 0.68),
          0.5 * (edge + ridge) - 0.1,
          j * e * 0.5,
          0.17,
          0.24,
          Math.hypot(e, ridge - edge),
          j * Math.atan2(ridge - edge, e),
        )
    }
  }
  box(roof, 0, ridge + 0.015, 0, w + 1.55 - 2 * hip, 0.18, 0.3)
  if (style % 4 === 0) {
    const tilt = Math.atan2(ridge - edge, e),
      center = (ridge + edge) / 2
    box(steel, -w * 0.15, center + 0.13, e * 0.5, 3.9, 0.135, 2.4, tilt)
    for (let j = -1; j <= 1; j++)
      box(0x233643, -w * 0.15 + j * 1.26, center + 0.218, e * 0.5, 1.18, 0.08, 2.27, tilt)
    b.rod(0xbebcb0, pt(-w * 0.15 - 1.33, ridge + 0.29, 0.19), pt(-w * 0.15 + 1.33, ridge + 0.29, 0.19), 0.27)
  }
  if (style % 3 !== 1) {
    const u = (style % 2 ? 1 : -1) * a * 0.55
    box(0x805643, u, ridge - 0.44, -1.33, 0.75, 2.13, 0.7)
    box(0x433d3c, u, ridge + 0.61, -1.33, 0.98, 0.17, 0.91)
    box(0x1e2628, u, ridge + 0.73, -1.33, 0.53, 0.115, 0.54)
  }
}

function lookout(b, { x, y, z }) {
  const box = (c, u, v, w, ...d) => b.box(c, x + u, y + v, z + w, ...d)
  const rod = (c, a, h, k, u, v, w, r) => b.rod(c, [x + a, y + h, z + k], [x + u, y + v, z + w], r)
  obstacle(x, z, y + 4.12, 10.6)
  const oak = 0x80583a
  for (let i = -2; i <= 2; i++) {
    for (let j of [-7, 0, 7]) {
      box(0x746554, i * 4.24, 0.32, j, 0.83, 1.61, 0.83)
      box(timber, i * 4.24, 1.45, j, 0.42, 0.97, 0.42)
    }
    box(timber, i * 4.24, 1.62, 0, 0.41, 0.42, 15.3)
  }
  for (const s of [-1, 1]) {
    box(oak, 0, 1.75, 7.48 * s, 18, 0.43, 0.38)
    for (let j = -4; j <= 4; j++) {
      box(timber, 8.79 * s, 2.54, j * 1.82, 0.18, 1.49, 0.18)
      if (j !== 0 || s < 0) box(timber, j * 2.17, 2.54, s * 7.32, 0.18, 1.49, 0.18)
    }
    for (const h of [2.34, 2.66, 3.14]) {
      box(oak, s * 8.79, h, 0, 0.15, 0.14, 14.75)
      box(oak, 0, h, -7.32, 17.6, 0.14, 0.15)
      box(oak, s * 5.45, h, 7.32, 6.7, 0.14, 0.15)
    }
    for (let n = 0; n < 2; n++) {
      const a = x + n * 9 - 9,
        w = z + (s > 0 ? 7.5 : 0)
      b.settlement.quad(26, [a, y + 2, w], [a + 9, y + 2, w], [a + 9, y + 2, w - 7.5], [a, y + 2, w - 7.5])
    }
    rod(timber, 2 * s, 3.14, 7.4, 2 * s, 1.11, 11.41, 0.108)
    for (let j = 0; j <= 2; j++) box(timber, s * 2, 2.36 - j, 7.43 + j * 1.95, 0.22, 1.59, 0.22)
    for (let j of [-1, 1]) box(timber, 5.45 * s + j * 1.32, 2.26, -3.98, 0.37, 0.59, 0.55)
    box(oak, 5.45 * s, 2.61, -3.98, 3.45, 0.18, 0.72)
    box(oak, 5.45 * s, 3, -3.63, 3.45, 0.46, 0.13)
    box(timber, -5 + s * 1.52, 3.14, 6.91, 0.21, 2.62, 0.26)
  }
  box(timber, -5, 3.92, 6.91, 3.85, 1.21, 0.24)
  b.settlement.quad(
    19,
    [x - 6.89, y + 3.35, z + 7.05],
    [x - 3.11, y + 3.35, z + 7.05],
    [x - 3.11, y + 4.49, z + 7.05],
    [x - 6.89, y + 4.49, z + 7.05],
  )
  for (let j = 0; j < 10; j++)
    box(j % 2 ? oak : 0x926844, 0, 1.765 - j * 0.199, 7.74 + j * 0.39, 4.1, 0.164, 0.42)
  for (let j of [-1.78, 1.78]) rod(timber, j, 1.7, 7.53, j, -0.2, 11.3, 0.168)
  // Brass telescope on a weatherproof mounting.
  rod(steel, 0, 2, -5.6, 0, 3.38, -5.6, 0.127)
  rod(gold, 0, 3.12, -4.82, 0, 3.59, -6.6, 0.21)
  rod(black, 0, 3.59, -6.58, 0, 3.63, -6.74, 0.26)
}
function temple(b, { x, y, z }, levels) {
  const tile = b.settlement
  obstacle(x, z, y + (levels === 1 ? 24 : levels * 11 + 9), 14)
  b.box(0x806955, x, y + 0.31, z, 31, 1.3, 31)
  tile.quad(
    31,
    [x - 15.51, y + 1, z + 15.51],
    [x + 15.51, y + 1, z + 15.51],
    [x + 15.51, y + 1, z - 15.51],
    [x - 15.51, y + 1, z - 15.51],
  )
  for (let j = 0; j < 5; j++)
    b.box(0xb09c7e, x, y + 0.38 - j * 0.11, z + 15.78 + j * 0.55, 8 + j * 0.53, 1.24 - j * 0.19, 0.56)
  if (levels === 1) {
    for (let i = 0; i < 4; i++) {
      const w = 25 - i * 2.32
      b.box(0xe0d7bb, x, y + 1.53 + i, z, w, 1.07, w)
      b.box(0x9c5a35, x, y + 1.92 + i, z, w + 0.19, 0.175, w + 0.19)
    }
    b.rod(0xab843b, [x, y + 5, z], [x, y + 5.68, z], 9.72, 0.95, 48)
    b.add(new T.SphereGeometry(1, 48, 24, 0, 2 * P, 0, P / 2), 0xf7ecd4, x, y + 5.56, z, 9.26, 7.79, 9.26)
    b.box(0xdeab58, x, y + 13.8, z, 5.5, 4.92, 5.5)
    for (const a of [0, P / 2, P, -P / 2]) {
      const at = (u, v) => [
        x + Math.cos(a) * u + 2.78 * Math.sin(a),
        y + v,
        z + 2.78 * Math.cos(a) - Math.sin(a) * u,
      ]
      tile.quad(27, at(-2.76, 12.29), at(2.76, 12.29), at(2.76, 16.28), at(-2.76, 16.28))
    }
    b.box(0xa83e19, x, y + 16.42, z, 6.39, 0.31, 6.39)
    b.rod(gold, [x, y + 16.5, z], [x, y + 24, z], 2.64, 0.028, 32)
    for (let j = 0; j < 13; j++)
      b.rod(0x995226, [x, y + 16.64 + j * 0.49, z], [x, y + 16.76 + j * 0.49, z], 2.82 - j * 0.17, 0.93, 32)
    b.round(gold, x, y + 23.54, z, 0.56, 0.66, 0.56)
    return
  }
  const wood = 0x7c2c1e,
    ochre = 0xd49746
  for (let level = 0; level < levels; level++) {
    const a = 11 - level * 2.5,
      e = a * 1.414
    b.box(level ? wood : snow, x, y + 3.99, z, 2 * a, 8, 2 * a)
    for (let j = 0; j < 4; j++) {
      const c = Math.cos((j * P) / 2),
        s = Math.sin((j * P) / 2)
      const pt = (u, v, k) => [x + c * u + s * k, y + v, z + c * k - s * u]
      const box = (col, u, v, k, w, h, d) => b.box(col, ...pt(u, v, k), w, h, d, [0, (j * P) / 2, 0])
      const surface = (t, bottom, top, h, H, k, K) =>
        tile.quad(t, pt(-bottom, h, k), pt(bottom, h, k), pt(top, H, K), pt(-top, H, K))
      surface(level ? 25 : 24, a, a, 0.96, 7.96, a + 0.046, a + 0.046)
      surface(22, e, e * 0.38, 7.69, 12.54, e, e * 0.38)
      for (let i = -5; i <= 5; i++) {
        const u = i / 5
        b.rod(
          Math.abs(i) === 5 ? ochre : roof,
          pt(e * u, 7.72, e),
          pt(e * 0.38 * u, 12.59, e * 0.38),
          Math.abs(i) === 5 ? 0.16 : 0.067,
        )
        box(wood, u * a * 0.98, 7.47, (e + a) / 2, 0.27, 0.34, e - a)
        box(ochre, u * a * 0.98, 7.35, e - 0.38, 0.31, 0.23, 0.37)
      }
      for (const u of [-0.97, -0.34, 0.34, 0.97]) {
        box(wood, u * a, 4.23, a + 0.22, 0.45, 6.67, 0.48)
        for (const h of [1.46, 6.67, 7.05]) box(ochre, u * a, h, a + 0.22, 0.61, 0.21, 0.62)
        box(wood, u * a, 7.22, a + 0.27, 1.93, 0.34, 0.57)
      }
      for (const [h, col] of [
        [7.38, wood],
        [7.65, ochre],
        [7.92, roof],
      ])
        box(col, 0, h, e, 2 * e + 0.3, 0.26, 0.31)
      if (level === 0 && j === 0) {
        box(timber, 0, 3.33, a + 0.28, 5.9, 4.67, 0.4)
        for (const side of [-1, 1]) {
          box(wood, side * 1.27, 3.28, a + 0.55, 2.47, 4.34, 0.18)
          box(ochre, side * 0.25, 3.05, a + 0.69, 0.17, 0.6, 0.13)
        }
        box(ochre, 0, 5.8, a + 0.58, 6.48, 0.38, 1.05)
      }
    }
    y += 11
  }
  b.box(roof, x, y + 1.49, z, 6.63, 0.32, 6.63)
  b.rod(wood, [x, y + 1, z], [x, y + 6, z], 1.7, 0.12)
  for (let j = 0; j < 8; j++)
    b.rod(gold, [x, y + 1.71 + j * 0.62, z], [x, y + 2.05 + j * 0.62, z], 2.14 - j * 0.24, 0.76)
  b.rod(gold, [x, y + 6, z], [x, y + 9, z], 0.52, 0.03)
  b.round(gold, x, y + 7.14, z, 0.77, 0.77, 0.77)
}

function base(b) {
  const { x, y, z } = home
  const point = ([u, v, w]) => [x + u, y + v, z + w]
  const box = (c, u, v, w, ...d) => b.box(c, x + u, y + v, z + w, ...d)
  const pipe = (c, p, q, ...r) => b.rod(c, point(p), point(q), ...r)
  const post = (c, u, v, w, h, r, ...t) => pipe(c, [u, v, w], [u, v + h, w], r, ...t)
  const sides = [-1, 1],
    soot = 0x273940,
    zinc = 0x97a9aa,
    enamel = 0xcd3422,
    oil = 0x1a262c
  // A single atlas combines the apron, hangar cladding, glazing and tank livery.
  // Its seed is independent of the terrain and weather streams.
  let seed = 40397
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const img = document.createElement('canvas')
  img.width = img.height = 2048
  const ctx = img.getContext('2d')
  const rect = (col, ...r) => {
    ctx.fillStyle = col
    ctx.fillRect(...r)
  }
  const line = (col, t, a, b, c, d) => {
    ctx.beginPath()
    ctx.moveTo(a, b)
    ctx.lineTo(c, d)
    ctx.strokeStyle = col
    ctx.lineWidth = t
    ctx.stroke()
  }
  const label = (str, col, x, y, h, w) => {
    ctx.fillStyle = col
    ctx.font = '900 ' + h + 'px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(str, x, y, w)
  }
  const fade = (v, h, ...colors) => {
    const g = ctx.createLinearGradient(0, v, 0, v + h)
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c))
    return g
  }
  const pos = [],
    uv = [],
    indices = []
  function quad([u, v, w, h], ...points) {
    let i = pos.length / 3
    for (const p of points) pos.push(...point(p))
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    for (const [s, t] of [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ])
      uv.push((u + s * w) / 2048, 1 - (v + t * h) / 2048)
  }
  // Expansion joints, perimeter paint, fire lanes, tyre scuffs and rain stains.
  rect('#565e60', 0, 0, 2048, 2048)
  ctx.save()
  ctx.translate(944, 480)
  ctx.scale(16, 16)
  for (let u = -59; u < 53; u += 7)
    for (let w = -30; w < 30; w += 6) {
      rect(
        ['#717b7c', '#767e80', '#818786', '#747d7e', '#798384'][Math.floor(random() * 5)],
        u + 0.045,
        w + 0.045,
        6.91,
        5.91,
      )
      rect('#d8e6e526', u + 0.05, w + 0.05, 0.06, 5.9)
      rect('#d8e6e521', u + 0.05, w + 0.05, 6.9, 0.06)
    }
  for (let i = 0; i < 180; i++) {
    const u = random() * 110 - 58,
      w = random() * 58 - 29,
      r = 0.34 + random() * 7
    const g = ctx.createRadialGradient(u, w, 0, u, w, r)
    g.addColorStop(0, '#0a171c27')
    g.addColorStop(1, '#0a171c00')
    rect(g, u - r, w - r, 2 * r, 2 * r)
  }
  for (let s of sides) {
    for (let i = -20; i < 22; i += 4) rect('#ffedd4', s * 23.5 - 0.1, i, 0.21, 2.35)
    rect('#ffbf45', s * 24.2, -21, 0.17, 43)
    for (let i = -15; i < 15; i += 1.2) line('#ffc249', 0.15, 25 * s, i, 26.5 * s, i + 1.55)
    rect('#ffbf45', 25 * s, -15, 0.1, 31.6)
    rect('#ffbf45', 26.5 * s, -13.5, 0.1, 30.1)
    for (const w of [-19, 20]) rect('#f7e1be', s * 24 - 3, w, 6, 0.18)
    for (const w of [-25, 25]) rect('#ffba34', s * 36 - 13, w, 26, 0.15)
    if (s < 0)
      for (let j = 0; j < 2; j++) {
        ctx.beginPath()
        ctx.arc(-12, 7, 18 + j * 1.8, 1.56, 3.1)
        ctx.strokeStyle = '#14202334'
        ctx.lineWidth = 0.42
        ctx.stroke()
      }
  }
  // Static contact shadows share the apron atlas and cost no extra draw.
  for(const [u,w,rx,rz] of [[-27,-21,2.6,4.7],[-27,-21,2,4],[-41,21,8.6,8.6],
    [-35,-9,13,23],[31,4,5.5,6],[30,12.5,3.2,5],[-25.6,-16,.72,.72],[-28.7,-16,.72,.72]]){
    ctx.save()
    ctx.translate(u,w)
    ctx.scale(rx,rz)
    const ao=ctx.createRadialGradient(0,0,.2,0,0,1)
    ao.addColorStop(0,'#090e12da')
    ao.addColorStop(.48,'#1014189f')
    ao.addColorStop(1,'#131c2300')
    rect(ao,-1,-1,2,2)
    ctx.restore()
  }
  for (const w of [10, 14, 18]) rect('#e8ddc9', -35, w, 8, 0.14)
  for (const u of [-29.0, -25]) rect('#e8ddc9', u, -25, 0.14, 8.4)
  for (const s of sides) {
    for (let k = -8; k < 9; k++) rect('#fbe9c2', k * 1.85, 22.2 * s, 0.95, 0.19)
  }
  rect('#1728326b', -55, -25.6, 25.6, 33.2)
  rect('#16272d73', -46, 16, 10, 10)
  for (const [u, w] of [
    [30, 2],
    [30, 5],
    [32.5, 5],
    [30, 11],
    [30, 14],
  ])
    rect('#13253063', u - 1.35, w - 1.36, 2.66, 2.72)
  rect('#18202a6d', 33.1, 9.25, 11.72, 9.5)
  rect('#192b3290', 31, -19, 14.3, 28)
  rect('#1e272a63', -28.65, -24.8, 3.3, 7.3)
  ctx.restore()
  quad([1, 1, 1790, 958], [-59, 0.17, 30], [53, 0.17, 30], [53, 0.17, -30], [-59, 0.17, -30])
  box(0x555e5c, -3, -0.11, 0, 112, 0.51, 60)

  // East elevation. Four sliding doors, inset strip lights and clerestory.
  ctx.save()
  ctx.translate(0, 992)
  rect('#243541', 0, 0, 1216, 384)
  for (let i = 0; i < 1216; i += 13) {
    rect(i % 2 ? '#b8b8a4' : '#c5c5b2', i, 0, 11, 384)
    rect('#ecedda', i, 0, 2, 384)
  }
  rect('#b5341e', 0, 0, 1216, 72)
  rect('#f78250', 0, 68, 1216, 4)
  rect('#172832', 171, 83, 874, 301)
  for (let j = 0; j < 4; j++) {
    const u = 178 + j * 216
    rect(fade(89, 281, '#253849', '#61737a', '#4d6269', '#3f5255', '#26353b'), u, 90, 211, 288)
    for (let i = 0; i < 17; i++) {
      rect('#17242a85', u + i * 12.4, 91, 3, 282)
      rect('#dbede82e', u + 3 + i * 12.4, 91, 1.9, 282)
    }
    for (let i = 0; i < 3; i++) {
      rect('#13212a', u + 6 + i * 68, 152, 63, 44)
      rect(fade(155, 36, '#366177', '#95c3cc', '#4c7e8e', '#112938'), u + 9 + i * 68, 155, 57, 36)
    }
    rect('#1c3038', u, 334, 211, 43)
    rect('#e1d6be', u + 13, 356, 55, 5)
    for (let i = 0; i < 6; i++) rect('#353f3f', u + 151 + i * 8, 346, 4, 19)
  }
  for (let i = 0; i < 440; i++) {
    const u = random() * 1210,
      h = random() * 39,
      v = random() < 0.4 ? 72 : 89
    rect('#131b211b', u, v, 1 + random() * 4, h)
  }
  for (let i = 0; i < 360; i++) rect('#10191b1d', random() * 1216, 384 - random() * 40, random() * 6, 48)
  rect('#18272b', 0, 350, 170, 34)
  rect('#18272b', 1041, 350, 175, 34)
  rect('#fff4d8', 63, 21, 18, 43)
  rect('#fff4d8', 50, 34, 44, 17)
  label('KORA   /   AIR RESCUE', '#fff4dc', 609, 40, 53, 780)
  label('01', '#fff4db', 1133, 40, 63, 132)
  for (const u of [24, 1071]) {
    rect('#38494e', u, 131, 102, 64)
    for (let j = 0; j < 7; j++) rect('#94a39d', u + 5, 137 + 8 * j, 92, 3)
  }
  for (const u of [31, 1078]) {
    rect('#192831', u, 256, 85, 128)
    rect('#42555a', u + 6, 261, 73, 123)
    rect('#9ebfc1', u + 12, 269, 61, 32)
    rect('#ede9d4', u + 58, 319, 16, 4)
  }
  ctx.restore()
  quad([1, 993, 1214, 382], [-29.98, 0.15, 7], [-29.98, 0.15, -25], [-29.98, 10, -25], [-29.98, 10, 7])
  // Standing-seam roof with a raised ridge, zinc flashing and rooflights.
  rect('#485c64', 0, 1408, 1216, 600)
  for (let i = 0; i < 1216; i += 28) {
    rect(i % 3 ? '#61787f' : '#667b82', i, 1408, 25, 600)
    rect('#90a4a8', i, 1408, 3, 600)
    for (let j = 0; j < 5; j++)
      rect('#2d352f23', i + random() * 23, 1408 + random() * 480, random() * 5, random() * 120)
  }
  for (let i = 0; i < 3; i++) {
    let u = 169 + i * 336
    rect('#38484c', u - 6, 1583, 180, 245)
    rect(fade(1589, 233, '#496271', '#8eadae', '#96bfc6', '#496574'), u, 1589, 168, 233)
    for (let j = 0; j < 7; j++) rect('#42535c', u + j * 28, 1589, 4, 233)
    rect('#4c605e', u, 1703, 168, 6)
  }
  // Ribbed steel tanks and a shared tint gradient for the tower windows.
  rect(fade(1000, 550, '#7c8f91', '#eae5c9', '#c7cfc3', '#acb9b8', '#546063'), 1248, 1000, 768, 550)
  for (let j = 0; j < 180; j++)
    rect('#6b3b1b18', 1248 + random() * 758, 1020 + random() * 405, random() * 6, random() * 105)
  rect('#bc3923', 1248, 1148, 768, 110)
  label('JET  A-1', '#fff7dc', 1632, 1207, 89, 670)
  rect(fade(1580, 256, '#132333', '#6596aa', '#99bfca', '#254552', '#172c36'), 1248, 1580, 768, 256)
  // Bake fine aggregate and chipped enamel into the atlas once on load.
  const grain = document.createElement('canvas')
  grain.width = grain.height = 256
  const g = grain.getContext('2d'),
    pixels = g.createImageData(256, 256)
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = random() < 0.58 ? 17 : 232
    pixels.data[i + 3] = random() ** 4 * 56
  }
  g.putImageData(pixels, 0, 0)
  rect(ctx.createPattern(grain, 'repeat'), 0, 0, 2048, 2048)

  box(0x788584, -42.08, 5, -9, 24, 10, 32)
  for (const s of sides) {
    const e = -9 + s * 16.7
    quad([2, 1410, 1212, 595], [-54.9, 10, e], [-29.05, 10, e], [-29.05, 13, -9], [-54.9, 13, -9])
    for (const u of [-54.07, -30.06]) {
      if (s === 1) {
        const i = pos.length / 3
        pos.push(...point([u, 10, 7.7]), ...point([u, 10, -25.7]), ...point([u, 13, -9]))
        uv.push(7 / 2048, 1 - 1544 / 2048, 1200 / 2048, 1 - 1544 / 2048, 603.5 / 2048, 1 - 1417 / 2048)
        indices.push(i, i + 1, i + 2)
      }
      pipe(soot, [u + 0.12, 10, e], [u + 0.12, 13, -9], 0.19)
    }
    for (let i = 0; i < 7; i++) box(soot, -52 + i * 3.4, 6, -9 + s * 16.06, 2.9, 2, 0.13)
    box(enamel, -42, 8.97, -9 + s * 16.09, 24, 1.78, 0.14)
    box(soot, -42, 9.96, e, 26, 0.32, 0.32)
    box(soot, -42, 0.7, -9 + s * 16.09, 24, 1, 0.2)
    for (let i = 0; i < 5; i++) box(steel, -53 + i * 5.5, 5, -9 + s * 16.15, 0.25, 10, 0.21)
    for (let w of [11.55, 15.76]) box(soot, -29.85, 4.07, -9 + s * w, 0.31, 8.16, 0.32)
    for (let j = 0; j < 6; j++)
      box(j % 2 ? black : gold, -29.59, 0.48 + j * 0.52, -9 + s * 11.57, 0.32, 0.52, 0.45)
    for (let i = 0; i < 2; i++) box(ice, -29.45, 7.8, -9 + s * (3.1 + i * 5.75), 0.24, 0.22, 2.2)
  }
  for (let j = 0; j < 5; j++) box(soot, -29.97, 10.43 + j * 0.31, -9, 0.23, 0.17, 7 - j * 0.75)
  for (const s of sides) {
    box(steel, -29.93, 5, -9 + s * 16.01, 0.27, 10, 0.24)
    box(black, -29.48, 7.41, -9 + s * 13.76, 0.85, 0.14, 2.44)
  }
  box(soot, -42, 13.06, -9, 26, 0.21, 0.63)
  box(soot, -29.4, 8.12, -9, 1.65, 0.23, 24.6)
  box(soot, -29.73, 3.9, -9, 0.45, 7.8, 0.15)
  // Kora operations tower, splayed control cabin and guarded catwalk.
  box(soot, -41, 8.5, 21, 8.5, 17, 8.5)
  for (const s of sides) {
    box(zinc, -41 + s * 4.25, 8.5, 21, 0.25, 17, 5.3)
    box(zinc, -41, 8.5, 21 + s * 4.25, 5.3, 17, 0.25)
    for (let j = 0; j < 4; j++) {
      box(glassColor, -41 + s * 4.44, 3 + j * 3.5, 21, 0.16, 1.44, 3.5)
      box(glassColor, -41, 3 + j * 3.5, 21 + s * 4.44, 3.5, 1.44, 0.16)
      const h = 3 + j * 3.5,
        px = -41 + s * 4.55,
        pz = 21 + s * 4.55
      quad(
        [1250, 1582, 764, 252],
        [px, h - 0.58, 22.6],
        [px, h - 0.58, 19.4],
        [px, h + 0.58, 19.4],
        [px, h + 0.58, 22.6],
      )
      quad(
        [1250, 1582, 764, 252],
        [-42.6, h - 0.58, pz],
        [-39.4, h - 0.58, pz],
        [-39.4, h + 0.58, pz],
        [-42.6, h + 0.58, pz],
      )
      box(soot, px, h, 21, 0.22, 1.4, 0.09)
      box(soot, -41, h, pz, 0.09, 1.4, 0.22)
    }
  }
  box(soot, -36.42, 1.46, 21, 0.42, 2.66, 2.9)
  box(steel, -36.16, 1.42, 21, 0.14, 2.5, 2.54)
  box(glassColor, -36.04, 1.98, 21, 0.15, 0.92, 2.23)
  box(soot, -35.95, 1.41, 21, 0.09, 2.5, 0.085)
  box(soot, -35.41, 3.86, 21, 3.4, 0.22, 4.6)
  box(enamel, -33.72, 3.9, 21, 0.15, 0.38, 4.6)
  for (const s of sides) box(steel, -34.03, 2, 21 + s * 2, 0.15, 3.84, 0.15)
  for (const [v, h, r, c] of [
    [16.5, 0.37, 7.55, soot],
    [16.87, 0.42, 7.56, ice],
    [17.29, 0.86, 5.8, enamel],
    [21.62, 0.4, 7.2, soot],
    [22.02, 0.34, 7.26, ice],
    [22.36, 0.2, 7.17, enamel],
  ])
    post(c, -41, v, 21, h, r, 1.0001, 8)
  const ring = (a, r, h) => [-41 + Math.sin(a) * r, h, 21 + Math.cos(a) * r]
  for (let j = 0; j < 16; j++) {
    const a = (j * P) / 8,
      r = j % 2 ? 7 * Math.cos(P / 8) : 7
    const t = ring(a, r, 18.35)
    pipe(zinc, ring(a, r, 17.26), t, 0.067)
    pipe(gold, t, ring(a + P / 8, j % 2 ? 7 : 7 * Math.cos(P / 8), 18.35), 0.067)
    const low = ring(a, 5.78, 18.12),
      high = ring(a, 6.53, 21.65)
    pipe(black, low, high, 0.135)
    quad([1250, 1582, 764, 252], low, ring(a + P / 8, 5.78, 18.12), ring(a + P / 8, 6.53, 21.65), high)
  }
  box(steel, -41, 23.05, 21, 3, 1.12, 2.8)
  for (let i = 0; i < 7; i++) post(i % 2 ? ice : red, -41, 23.5 + i, 21, 1, 0.17)
  post(red, -41, 30.45, 21, 0.41, 0.25)
  for (let i = -1; i <= 1; i++) pipe(steel, [-44, 22.4, 21 + i], [-44, 25.5 + i, 21 + i], 0.069)
  // Bunded refuelling station. Narrow hoop profiles leave the shell exposed.
  box(0x5d6667, 38, 0.33, -5, 13, 0.36, 25)
  for (const s of sides) {
    box(zinc, 38 + s * 6.4, 0.6, -5, 0.25, 0.82, 25)
    box(zinc, 38, 0.6, -5 + s * 12.4, 13, 0.82, 0.25)
  }
  pipe(soot, [33.4, 1, -15], [33.4, 1, 6], 0.19)
  const hoop = new T.CylinderGeometry(1, 1, 1, 32, 1, true)
  for (const w of [-13, -5, 3]) {
    const shell = (a, h) => [40 - 3.25 * Math.cos(a), h, w - 3.25 * Math.sin(a)]
    for (let j = 0; j < 32; j++) {
      const a = ((j - 4) * P) / 16,
        t = a + P / 16
      quad(
        [1249 + (8 - (j % 8)) * 95.7, 1003, -95.7, 545],
        shell(a, 0.57),
        shell(t, 0.57),
        shell(t, 7.4),
        shell(a, 7.4),
      )
    }
    for (const h of [0.54, 2.55, 4.55, 7.32]) b.add(hoop, soot, x + 40, y + h + 0.07, z + w, 3.32, 0.14, 3.32)
    post(0xc2c9c0, 40, 7.46, w, 0.66, 3.31, 0.22, 32)
    post(soot, 40, 8.1, w, 0.3, 0.71)
    post(zinc, 40, 8.4, w, 0.11, 0.78)
    pipe(steel, [33.4, 1, w], [37.1, 1, w], 0.15)
    post(enamel, 34, 1, w, 0.64, 0.14)
    post(red, 34, 1.64, w, 0.085, 0.39)
    for (const s of sides) post(gold, 36.6, 0.58, w + 1.63 + s * 0.44, 7.66, 0.055)
    for (let j = 0; j < 14; j++) box(steel, 36.6, 0.92 + 0.5 * j, w + 1.63, 0.11, 0.1, 0.87)
    post(soot, 36.6, 0.87, w - 1.12, 6.92, 0.12)
    pipe(steel, [36.6, 7.78, w - 1.12], [39, 7.78, w - 1.12], 0.12)
    obstacle(x + 40, z + w, y + 8.6, 4.6)
  }
  // Pump housing and loose hose return loop.
  box(enamel, 31, 1.57, -6, 1.2, 2.8, 2.44)
  box(ice, 30.96, 2.55, -6, 1.4, 1, 2.6)
  box(black, 30.23, 2.53, -6, 0.1, 0.51, 1.89)
  pipe(oil, [31, 1.18, -6], [33.4, 1, -6], 0.14)
  for (const s of sides) {
    const path = new T.CatmullRomCurve3(
      [
        [31, 2.3, -6 + s * 1.22],
        [30.6, 2.4, -6 + s * 1.8],
        [30.2, 0.54, -6 + s * 2.1],
        [29.9, 0.61, -6 + s * 1.25],
        [30.18, 1.91, -6 + s * 0.9],
      ].map((a) => new V(...a)),
    )
    b.add(new T.TubeGeometry(path, 18, 0.079, 6), black, x, y, z, 1, 1, 1)
    box(gold, 30.17, 1.92, -6 + s * 0.9, 0.23, 0.54, 0.18)
    for (let j = 0; j < 2; j++) {
      const u = 29.46 + 2 * j
      post(gold, u, 0.17, -6 + s * 2.8, 1.4, 0.15)
      post(black, u, 1.09, -6 + s * 2.8, 0.26, 0.16)
    }
  }
  // Field stores. Pressed container ribs, locking bars, banded aid pallets.
  for (const [u, w, c] of [
    [35, 14, 0xb04d2b],
    [39, 14, 0x2b6269],
    [43, 14, 0xc48832],
  ]) {
    box(c, u, 1.65, w, 3.16, 2.94, 9)
    const tint = new C(c).multiplyScalar(0.63)
    for (const s of sides) {
      box(tint, u + s * 1.6, 1.63, w, 0.1, 2.58, 8.54)
      box(soot, u, 1.68, w + s * 4.5, 3.12, 2.9, 0.12)
      for (const k of sides) {
        box(c, u + k * 0.74, 1.68, w + s * 4.59, 1.42, 2.64, 0.11)
        box(zinc, u + k * 0.42, 1.68, w + s * 4.68, 0.075, 2.76, 0.095)
      }
    }
    for (let j = 0; j < 16; j++) box(c, u, 1.8, w - 4 + j * 0.53, 3.4, 2.8, 0.24)
    box(ice, u - 1.72, 2.27, w + 3.15, 0.06, 0.63, 0.91)
  }
  for (const [u, w] of [
    [30, 2],
    [30, 5],
    [32.5, 5],
    [30, 11],
    [30, 14],
  ]) {
    box(timber, u, 0.31, w, 2.17, 0.25, 2.43)
    box(0xb28851, u, 1.15, w, 2.04, 1.45, 2.33)
    for (const s of sides) box(soot, u + s * 0.64, 1.17, w, 0.14, 1.47, 2.37)
    box(ice, u - 1.04, 1.3, w, 0.045, 0.66, 0.72)
    box(red, u - 1.07, 1.3, w, 0.04, 0.2, 0.52)
    box(red, u - 1.07, 1.3, w, 0.041, 0.52, 0.2)
  }
  // Ambulance faces the hangar doors, ready to receive returning casualties.
  const van = (c, u, h, w, ...d) => box(c, u - 27, h + 0.17, w - 21, ...d)
  van(black, 0, 0.68, 0, 2.29, 0.54, 6.1)
  van(ice, 0, 1.06, 0, 2.32, 0.77, 6.2)
  van(0xdadbcf, 0, 1.91, -0.95, 2.38, 2.52, 4.26)
  van(ice, 0, 3.18, -0.95, 2.25, 0.12, 4.11)
  van(glassColor, 0, 1.94, 1.83, 2.21, 1.08, 1.39)
  van(glassColor, 0, 1.98, 2.53, 2.2, 1.1, 0.16, [-0.29, 0, 0])
  van(ice, 0, 2.54, 1.7, 2.27, 0.15, 1.55)
  van(black, 0, 2.68, 1.69, 2.15, 0.14, 0.39)
  van(black, 0, 0.96, 3.11, 1.47, 0.46, 0.095)
  for(let i=0;i<4;i++)van(steel,0,.8+i*.098,3.16,1.35,.018,.035)
  van(black,0,.72,3.22,.68,.21,.045)
  van(ice,0,.72,3.245,.56,.135,.025)
  van(0x2d3637,0,1.4,2.78,2.28,.065,.6)
  van(0xd1d5c7,0,1.445,2.78,2.24,.057,.6)
  van(ice,0,2.25,-3.1,2.3,1.77,.05)
  van(soot,0,1.97,-3.145,.034,2.31,.037)
  van(zinc, 0, 0.62, 3.16, 2.41, 0.18, 0.14)
  van(red, 0, 3.26, -0.85, 0.58, 0.035, 1.75)
  van(red, 0, 3.27, -0.85, 1.78, 0.035, 0.58)
  for (const s of sides) {
    van(ice, s * 1.09, 1.97, 2.55, 0.15, 1.17, 0.14, [-0.29, 0, 0])
    van(0x3da9fc, s * 0.76, 2.78, 1.69, 0.62, 0.19, 0.38)
    van(0xffdd82, s * 0.93, 1.15, 3.13, 0.37, 0.26, 0.11)
    van(black, s * 1.27, 1.89, 2.29, 0.27, 0.35, 0.21)
    van(enamel, s * 1.19, 1.27, -0.11, 0.08, 0.33, 5.94)
    van(enamel, s * 1.2, 2.29, -0.7, 0.07, 1.25, 0.43)
    van(enamel, s * 1.2, 2.29, -0.7, 0.071, 0.43, 1.25)
    van(steel, s * 1.19, 2.28, -2.14, 0.06, 1.02, 1.04)
    van(glassColor, s * 1.24, 2.3, -2.14, 0.06, 0.85, 0.88)
    van(steel, s * 1.21, 1.69, 1.57, 0.1, 0.093, 0.32)
    van(zinc, s * 1.1, 0.49, 0.04, 0.35, 0.14, 2.4)
    van(enamel, s * 0.94, 1.11, -3.1, 0.27, 0.59, 0.15)
    van(soot,s*1.204,.738,-.06,.1,.295,5.88)
    van(zinc,s*1.23,.93,-.13,.023,.055,5.92)
    van(0xce9d47,s*1.23,1.49,-.12,.03,.046,5.9)
    van(steel,s*1.206,1.946,1.196,.052,2.24,.033)
    van(steel,s*1.21,3.086,-.96,.043,.036,4.17)
    van(steel,s*1.21,2.126,-3.042,.05,1.94,.062)
    van(steel,s*1.104,1.96,1.41,.11,1.08,.105)
    van(black,s*1.166,1.68,1.6,.12,.09,.26)
    van(soot,s*.59,2.385,-3.147,.91,.98,.052)
    van(glassColor,s*.59,2.42,-3.175,.79,.809,.037)
    for(let i=0;i<10;i++)van(i%2?ice:gold,s*1.246,1.27,-2.9+i*.16,.028,.178,.15)
    for(const h of [1.17,2.92])van(0xf2b741,s*1.24,h,-2.947,.07,.086,.133)
    for (const w of [-23, -19.06]) {
      pipe(0x111419,[-27+s*.94,.64,w],[-27+s*1.24,.64,w],.55,.999,20)
      pipe(oil, [-27 + s * 0.93, 0.64, w], [-27 + s * 1.29, 0.64, w], 0.48, 0.999, 16)
      pipe(zinc, [-27 + s * 1.29, 0.64, w], [-27 + s * 1.33, 0.64, w], 0.25, 0.999, 12)
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3, p=[-27+s*1.34,.64+.18*Math.sin(a),w+.18*Math.cos(a)]
        pipe(black,p,[p[0]+s*.023,p[1],p[2]],.034)
      }
      pipe(soot, [-27 + s * 1.33, 0.64, w], [-27 + s * 1.36, 0.64, w], 0.105)
    }
  }
  for (const [u, w] of [
    [-25.6, -16],
    [-28.7, -16],
    [-27.5, 4],
    [-27.5, 7],
    [28, 2],
    [28, 16],
    [28, -14],
  ]) {
    box(black, u, 0.23, w, 0.58, 0.12, 0.58)
    post(orange, u, 0.29, w, 0.82, 0.25, 0.18)
    post(ice, u, 0.68, w, 0.2, 0.163, 0.68)
  }
  // The active landing circle, its lights and inbound line stay unobstructed.
  post(steel, 25, 0.17, -27, 11.92, 0.108)
  post(soot, 25, 0.16, -27, 1.4, 0.29)
  for (let j = 0; j < 7; j++) {
    const p = (i) => [25 + i * 0.83, 12 - 0.11 * i - 0.022 * i * i, -27]
    const r = 0.88 - 0.079 * j
    pipe(j % 2 ? ice : orange, p(j), p(j + 1), r, (r - 0.079) / r, 14)
  }
  for (const u of [-49, -35]) for (const w of [-20, -9, 2]) obstacle(x + u, z + w, y + 13.4, 9.6)
  obstacle(x - 41, z + 21, y + 22.8, 7.6)
  obstacle(x - 41, z + 21, y + 31, 2.8)
  obstacle(x - 27, z - 21, y + 3.6, 3.9)
  obstacle(x + 31, z - 6, y + 3.2, 3.5)
  obstacle(x + 31, z + 4, y + 2.2, 3.6)
  obstacle(x + 30, z + 12.5, y + 2.2, 3.15)
  for (const u of [35, 41]) obstacle(x + u, z + 14, y + 3.3, 6.2)
  obstacle(x + 25, z - 27, y + 13, 2)
  obstacle(x + 28, z - 27, y + 13, 3.7)

  const atlas = new T.CanvasTexture(img)
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 4
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const siding = new T.Mesh(geometry, new T.MeshLambertMaterial({ map: atlas, side: T.DoubleSide }))
  siding.castShadow = siding.receiveShadow = true
  return siding
}
const glassColor = 0x224658
export function routes() {
  const paths = []
  for (let s of [-1, 1]) {
    const a = []
    for (let z = -710; z <= 735; z += 10) a.push([river(z) + s * (122 + 20 * Math.sin(z * 0.024)), z])
    paths.push(a)
  }
  paths.push(
    [
      [-165, 570],
      [-116, 575],
      [-53, 541],
      [river(522) - 122, 522],
    ],
    [
      [-338, -284],
      [-319, -334],
      [-291, -358],
      [-225, -408],
      [-174, -395],
      [river(-414) - 112, -414],
    ],
    [
      [435, -323],
      [400, -310],
      [390, -254],
      [357, -221],
      [264, -204],
      [river(-229) + 137, -229],
    ],
    [
      [306, 358],
      [274, 367],
      [river(354) + 135, 354],
    ],
    [
      [274, -53],
      [river(-68) + 110, -68],
    ],
  )
  for (let z of bridges)
    for (let s of [-1, 1])
      paths.push([
        [river(z) + s * 112, z],
        [river(z) + s * (122 + 20 * Math.sin(z * 0.024)), z],
      ])
  return paths
}
function roads(b, scene) {
  // Draw the network directly into the ground material. All junctions
  // share one mask, even at abrupt changes of grade on the village roads.
  const g = scene.userData.roads.image.getContext('2d')
  const size = g.canvas.width
  g.setTransform(size / 2048, 0, 0, size / 2048, size / 2, size / 2)
  g.lineJoin = g.lineCap = 'round'
  g.beginPath()
  for (const path of routes()) {
    g.moveTo(...path[0])
    for (let i = 1; i < path.length; i++) g.lineTo(...path[i])
  }
  for (const [w, c] of [
    [9, '#650000'],
    [7.8, '#ab0000'],
    [6.94, '#ff8000'],
    [6.38, '#ff0000'],
  ]) {
    g.strokeStyle = c
    g.lineWidth = w
    g.stroke()
  }
  g.setLineDash([3.5, 6.5])
  g.strokeStyle = '#ffb300'
  g.lineCap = 'butt'
  g.lineWidth = 0.32
  g.stroke()
  scene.userData.roads.needsUpdate = true
  g.globalCompositeOperation = 'destination-out'
  g.fillRect(-67, -1, 15, 35)
  const span = (k, side, t = 0) => {
    const z = 17 + k,
      x = -59.63 - 0.103 * k
    return [x + side, height(x, z, true) + 0.37 + t, z]
  }
  for (let k = -20; k < 20; k += 2) {
    const left = span(k, -4),
      right = span(k, 4),
      left2 = span(k + 2, -4),
      right2 = span(k + 2, 4)
    b.tri(left, right, left2, 0x605d55)
    b.tri(right, right2, left2, 0x605d55)
    for (const side of [-3.88, 3.88]) {
      b.rod(0x616259, span(k, side, -0.28), span(k + 2, side, -0.28), 0.31)
      b.rod(0xe3cbb0, span(k, side), span(k, side, 1), 0.11)
      b.rod(0xa64a30, span(k, side, 1), span(k + 2, side, 1), 0.13)
      if (Math.abs(k) === 10) b.rod(0x6b6962, span(k, side * 0.8, -9), span(k, side * 0.8, -0.12), 0.5)
    }
    if (Math.abs(k) === 18) {
      const [x, y, z] = span(k, 0)
      b.box(0x777369, x, y - 1.75, z, 9.3, 3.05, 2.3, [0.24, -0.103, 0])
      for (const s of [-1, 1]) b.box(0x958974, x + 4.18 * s, y - 0.68, z, 0.66, 2.16, 4.6, [0.24, -0.103, 0])
    }
    if (k % 4 === 0) b.rod(0xc7af7d, span(k, 0, 0.035), span(k + 2, 0, 0.035), 0.08)
  }

  for (let z of bridges) {
    const x = river(z),
      y = z === 273 ? 5.32 : 18
    b.box(roof, x, y - 0.6, z, 113, 1.2, 10)
    for (let s of [-1, 1]) {
      for (let j = -5; j <= 5; j++) b.box(snow, x + j * 10, y + 1, z + s * 4.7, 0.37, 2, 0.37)
      b.box(0xb4552b, x, y + 2, z + s * 4.7, 113, 0.62, 0.62)
      for (let j of [-1, 1]) b.box(steel, x + 36 * j, y - 8, z + s * 4, 3, 15, 2.4)
      for (let j = 0; j < 15; j++) {
        const a = 56 + j * 4,
          bx = x + s * a,
          h = height(bx, z),
          mix = j / 14
        b.box(0x8b8372, bx, y * (1 - mix) + h * mix + 0.36, z, 4.5, 1.23, 9)
      }
    }
    for (let i = -10; i <= 10; i++) b.box(gold, x + i * 5, y + 0.04, z, 2.75, 0.09, 0.25)
  }
}
function woods(scene, rand, bank, bark) {
  // Partition the instance list without changing its random stream or shading.
  // Whole sectors outside the view cone are skipped by Three's frustum test.
  const split = (mesh) => {
    const bins = new Map(),
      tm = new T.Matrix4(),
      tint = new C()
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, tm)
      const k = Math.floor(tm.elements[12] / 515) * 8 + Math.floor(tm.elements[14] / 515)
      if (!bins.has(k)) bins.set(k, [])
      bins.get(k).push(i)
    }
    for (const ids of bins.values()) {
      const part = new T.InstancedMesh(mesh.geometry, mesh.material, ids.length)
      part.castShadow = mesh.castShadow
      part.receiveShadow = mesh.receiveShadow
      for (let j = 0; j < ids.length; j++) {
        mesh.getMatrixAt(ids[j], tm)
        mesh.getColorAt(ids[j], tint)
        part.setMatrixAt(j, tm)
        part.setColorAt(j, tint)
      }
      part.computeBoundingSphere()
      scene.add(part)
    }
    mesh.dispose()
  }

  const grid = 2304 / 330,
    cache = new Float32Array(331 * 331).fill(NaN)
  const focus = scene.userData.forestFocus = {value:new T.Vector4()}
  bark.colorSpace = T.SRGBColorSpace
  bark.anisotropy = 4
  const foliage = new T.MeshBasicMaterial({ map: bark, alphaTest: 0.39, side: T.DoubleSide })
  // At steep angles preserve crown depth in both projections. The
  // trunk stays planted, and the shadow pass uses the original silhouette.
  foliage.onBeforeCompile = (shader) => {
    shader.uniforms.rainTime = scene.userData.minerals.weather
    shader.vertexShader = 'uniform vec3 rainTime; varying vec2 diffusion;\n' + shader.vertexShader
    shader.fragmentShader =
      'uniform vec3 rainTime;varying vec2 diffusion;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      // The optical thickness of needles follows the crown mask.
      outgoingLight*=mix(vec3(.23,.28,.34),vec3(1.28,1.15,1.11),smoothstep(.04,.78,diffusion.y));
      outgoingLight*=1.-.21*rainTime.z;
      vec3 penetration=exp(-vec3(2.68,2.43,4.60)*(.4+.67*diffuseColor.a));
      outgoingLight+=penetration*diffusion.x*(.17+.83*diffusion.y)*(1.-.83*rainTime.z);
      #include <opaque_fragment>
    `,
      )

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec3 offset=cameraPosition-instanceMatrix[3].xyz;
      diffusion=vec2(pow(max(0.,dot(normalize(offset),normalize(vec3(-.82,-.59,.44)))),3.),position.y);
      float aerial=smoothstep(.56,.98,offset.y/max(1.,length(offset)));
      vec2 axis=offset.xz/max(6.,length(offset.xz));
      vec2 localAxis=vec2(dot(axis,instanceMatrix[0].xz),dot(axis,instanceMatrix[2].xz));
      // Bend both wings around the trunk. From above the lower boughs fan
      // outward to keep the crown rounded and conceal the cross projection.
      vec3 root=instanceMatrix[3].xyz;
      float phase=dot(root.xz,vec2(.28,-.41));
      float wave=sin(phase+rainTime.x*1.92)+.42*sin(phase*.62+rainTime.x*3.);
      float tier=sin(3.14159*position.y);
      transformed.x*=1.+tier*(.13+.43*aerial);
      transformed.z+=abs(position.x)*(.48+.27*sin(phase+position.y*9.));
      transformed.x+=position.y*position.y*(.022*sin(phase)+wave*(.004+.007*rainTime.z));
      transformed.xz-=localAxis*(position.y*instanceMatrix[1].y*.28*aerial/dot(instanceMatrix[0].xz,instanceMatrix[0].xz));
    `,
    )
    if(scene.userData.cedar)fadeCanopy(shader,focus,false,false)
  }
  const streamBank = (x, z) => x > -242 && x < 50 && Math.abs(z - seraZ(x)) < seraHalf(x) + 2
  const list = [],
    lanes = new Set(),
    occupied = new Set()
  // Rasterise the actual roads including village switchbacks.
  for (const path of routes())
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        dx = path[i][0] - x,
        dz = path[i][1] - z
      const n = Math.ceil(Math.hypot(dx, dz) / 3)
      for (let k = 0; k <= n; k++) {
        const a = Math.round((x + (dx * k) / n) / 4),
          b = Math.round((z + (dz * k) / n) / 4)
        for (let j = -2; j <= 2; j++) for (let l = -2; l <= 2; l++) lanes.add((a + j) * 1024 + b + l)
      }
    }
  for (let i = 0; i < 1610; i++) {
    const u = rand() * 1840 - 920,
      v = rand() * 1840 - 920
    const axis = rand() * P,
      c = Math.cos(axis),
      s = Math.sin(axis)
    const size = 18 + rand() * 48,
      age = rand(),
      count = 6 + rand() * 32
    for (let k = 0; k < count; k++) {
      const a = rand() * 2 * P,
        r = size * rand() ** 0.63
      const dx = r * Math.cos(a),
        dz = r * Math.sin(a) * 0.46
      const x = u + dx * c - dz * s,
        z = v + dx * s + dz * c
      const cell = Math.round(x / 3) * 1024 + Math.round(z / 3)
      if (occupied.has(cell) || lanes.has(Math.round(x / 4) * 1024 + Math.round(z / 4))) continue
      const y = height(x, z, true),
        high = clamp((y - 94) / 87)
      if (
        (x > -289 && x < -229 && z > 61 && z < 141) ||
        y < 11 ||
        y > 181 ||
        rand() < high ** 3 ||
        fields.some((p) => dist(p, { x, z }) < p.r + 11) ||
        bridges.some((b) => Math.abs(z - b) < 10 && Math.abs(x - river(z)) < 150)
      )
        continue
      const slope = (height(x + 5, z, true) - y) / 5
      if (Math.abs(slope) > 1) continue
      occupied.add(cell)
      const canopy = Math.sin(x * 0.137 + z * 0.062) * Math.cos(z * 0.095 - x * 0.024)
      const h =
        (4.3 + age * 6 + rand() ** 1.44 * 12) * (1 - high * 0.37) * (1 + canopy * 0.29 - (0.28 * r) / size)
      const tone = 0.53 + rand() * 0.35 + 0.1 * slope - 0.11 * high + 0.15 * canopy
      list.push([x, surface(x,z), z, h, tone, high])
      if (!streamBank(x, z)) obstacle(x, z, y + h * 1.3 - 2, 2.8)
    }
  }
  const dummy = new T.Object3D(), deciduous=[]
  for (let j = 0; j < 3; j++) {
    const data = list.filter((_, i) => i % 3 === j)
    const geo = new T.PlaneGeometry([0.3, 0.39, 0.34][j], 1, 2, 2),
      uv = geo.attributes.uv
    geo.translate(0, 0.5, 0)
    for (let i = 0; i < uv.count; i++)
      uv.setX(i, [0.001, 0.282, 0.673][j] + uv.getX(i) * [0.276, 0.39, 0.326][j])
    const forest = new T.InstancedMesh(geo, foliage, data.length * 4)
    let cursor=0
    data.forEach(([x, y, z, h, tone, high]) => {
      const a = rand() * P,
        col = new C(
          0.65 - high * 0.17 + 0.23 * Math.sin(x * 0.065 + z * 0.081),
          0.81 + .096 * Math.sin(z*.21+x*.05),
          1.05 + high * 0.31,
        ).multiplyScalar(tone),
        spread = h * (1.28 + rand() * 1.27)
      if(streamBank(x,z))return
      const cell=Math.round(x/4)*1024+Math.round(z/4)
      const edge=lanes.has(cell+4096)||lanes.has(cell-4096)||lanes.has(cell+4)||lanes.has(cell-4)
      if(y<81 && h<15 && (edge || Math.abs(x-river(z))<90 || Math.sin(.033*x+.051*z)*Math.cos(.027*z)>.57) && a<2.15) {
        deciduous.push([x,y,z,h,tone])
        return
      }
      for (let v = 0; v < 2; v++) {
        dummy.position.set(x, y - Math.min(1.9, h * 0.19), z)
        dummy.scale.set(spread, h * 1.36, spread)
        dummy.rotation.y = a + (v * P) / 2
        dummy.updateMatrix()
        forest.setMatrixAt(cursor, dummy.matrix)
        forest.setColorAt(cursor++, col)
      }
      // Younger growth at the shelter of mature crowns. Keep it beneath
      // the parent's clearance envelope and off the river and roads.
      if (h > 11 && a > 2.08 && high < 0.65 && !edge) {
        const u = x + 2.25 * Math.cos(a * 11), v = z + 2.25 * Math.sin(a * 11)
        const rise = surface(u,v) - y
        if (Math.abs(rise) > 1.6 || streamBank(u,v)) return
        const sapling = h * (.36 + .12 * Math.cos(x + z))
        for (let k = 0; k < 2; k++) {
          dummy.position.set(u, y + rise - 0.8, v)
          dummy.scale.set(sapling * 2.2, sapling * 1.2, sapling * 2.2)
          dummy.rotation.y = a * 7 + k * P * .5
          dummy.updateMatrix()
          forest.setMatrixAt(cursor, dummy.matrix)
          forest.setColorAt(cursor++, col)
        }
      }
    })
    forest.count=cursor
    forest.castShadow = true
    split(forest)
  }
  alder(scene,deciduous,split)
  // A separate stream keeps the rain, wind and mist patterns reproducible.
  let seed = 67321
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const between = (a, b) => a + (b - a) * random()
  const clear = (x, z, r) => {
    if (lanes.has(Math.round(x / 4) * 1024 + Math.round(z / 4))) return false
    if (r > 3)
      for (const k of [-1, 1]) {
        if (
          lanes.has(Math.round((x + k * r) / 4) * 1024 + Math.round(z / 4)) ||
          lanes.has(Math.round(x / 4) * 1024 + Math.round((z + k * r) / 4))
        )
          return false
      }
    if (Math.abs(z - 100) < 39 + r && x > -290 - r && x < -229 + r) return false
    if (bridges.some((b) => Math.abs(z - b) < 10 + r && Math.abs(x - river(b)) < 130 + r)) return false
    return !fields.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (p.r + r + 1) ** 2)
  }

  // Jointed gneiss. The three offset courses taper and shear on a common
  // bedding plane; the smaller fragments at each foot follow the same strike.
  const crag = new T.BufferGeometry(),
    verts = [],
    colours = [],
    uv = [],
    indices = []
  const corners = [
    [1, 0.15],
    [0.61, 0.84],
    [-0.44, 0.96],
    [-1, 0.24],
    [-0.68, -0.82],
    [0.24, -0.97],
    [0.88, -0.63],
  ]
  for (let j = 0; j < 3; j++) {
    const r = [0.65, 1, 0.68][j],
      shade = [0.19, 0.72, 1.15][j]
    for (let i = 0; i < 7; i++) {
      const [u, v] = corners[i],
        x = u * r * between(0.85, 1.14) + j * 0.09,
        z = v * r * between(0.88, 1.14) - j * 0.05,
        y = [-1.06, 0.24, 0.86][j] + 0.23 * x + 0.11 * z + between(-0.17, 0.17)
      verts.push(x, y, z)
      const value = shade * between(0.74, 1.15)
      colours.push(value, value, value)
      uv.push(0, 0)
      const a = j * 7 + i,
        b = j * 7 + ((i + 1) % 7)
      if (j) indices.push(a - 7, a, b, b, b - 7, a - 7)
    }
  }
  for (let i = 1; i < 6; i++) indices.push(14, 15 + i, 14 + i, 0, i, i + 1)
  crag.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  crag.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  crag.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  crag.setIndex(indices)
  crag.computeVertexNormals()
  const face = new T.TextureLoader().load('assets/rock.webp')
  face.wrapS = face.wrapT = T.RepeatWrapping
  face.anisotropy = 2
  const strata = new T.MeshLambertMaterial({ map: face, vertexColors: true, flatShading: true })
  strata.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vRock;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      vec3 worldRock=(instanceMatrix*vec4(position,1.)).xyz;
      vRock=worldRock/21.;
    `,
      )
    shader.fragmentShader =
      'varying vec3 vRock;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec3 face=abs(cross(dFdx(vRock),dFdy(vRock)));
      vec2 plane=face.y>max(face.x,face.z)?vRock.xz:vec2(face.x>face.z?vRock.z:vRock.x,vRock.y);
      plane.y+=plane.x*.17;
      float fissure=texture2D(map,plane).r;
      float mica=texture2D(map,plane*4.1).r;
      float band=texture2D(map,vec2(vRock.x+.71*vRock.z,vRock.y-.11*vRock.z)*vec2(.72,3.61)).r;
      float moss=smoothstep(.44,.8,.44*fissure+.28*mica+.49*band);
      diffuseColor.rgb*=.18+fissure*fissure*1.93+mica*.55;
      diffuseColor.rgb*=mix(vec3(.78,.87,1.),vec3(1.07,1.01,.91),smoothstep(.18,.62,band));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.053,.068,.026)*(.32+mica*1.76),moss*.49);
    `,
      )
  }
  // Interpolate the same two triangles as the ground mesh to keep small
  // details attached, even where the cliff is cut by the field transition.
  function surface(x, z) {
    const u = x / grid + 165,
      v = z / grid + 165,
      i = Math.floor(u),
      j = Math.floor(v)
    const at = (a, b) => {
      const key = a + 331 * b
      if (Number.isNaN(cache[key])) cache[key] = height((a - 165) * grid, (b - 165) * grid)
      return cache[key]
    }
    const du = u - i,
      dv = v - j,
      a = at(i, j),
      b = at(i + 1, j),
      c = at(i, j + 1),
      d = at(i + 1, j + 1)
    return du + dv < 1 ? a + (b - a) * du + (c - a) * dv : d + (c - d) * (1 - du) + (b - d) * (1 - dv)
  }
  const blocks = [],
    thickets = []
  function stone(x, z, r, h, angle, shade, tilt) {
    if (r < 0.51 || !clear(x, z, Math.max(r * 1.43, h * 1.22))) return
    const y = surface(x, z)
    blocks.push([x, y, z, r, h, angle, shade, tilt])
    if (h > 1.6 && y > 6) obstacle(x, z, y + h * 0.82, r * 0.81)
  }
  function brush(x, z, h) {
    if (streamBank(x, z)) return
    if (!clear(x, z, h * 1.55) || Math.abs(x - river(z)) < width(z) + 8) return
    const y = surface(x, z)
    if (y > 10 && y < 174 && Math.abs(surface(x + 1, z) - y) < 0.85 && Math.abs(surface(x, z + 1) - y) < 0.85)
      thickets.push([x, y, z, h])
  }
  function ledge(x, z, r, a, aspect, leafy) {
    const c = Math.cos(a),
      s = Math.sin(a),
      shade = between(0.57, 1.07),
      tilt = between(-0.26, 0.26)
    const n = 4 + Math.floor(random() * 6)
    for (let i = 0; i < n; i++) {
      const size = i ? r * between(0.12, 0.85) ** 1.4 : r,
        u = i ? between(-2.1, 2.1) * r : 0,
        v = i ? between(-0.78, 0.84) * r : 0
      stone(
        x + u * c + v * s,
        z - u * s + v * c,
        size,
        size * aspect * between(0.63, 1.26),
        a + between(-0.29, 0.29),
        shade * between(0.76, 1.24),
        tilt + between(-0.12, 0.12),
      )
    }
    if (leafy)
      for (let i = 0; i < 7; i++) {
        const u = between(-2.5, 2.5) * r,
          v = between(0.4, 1.38) * r
        brush(x + u * c + v * s, z - u * s + v * c, between(0.66, 2.84))
      }
  }

  for (let i = 0; i < 1000; i++) {
    const z = rand() * 1600 - 800,
      x = river(z) + (rand() > 0.5 ? 1 : -1) * (width(z) + rand() * 29),
      s = 1 + rand() * 6
    stone(x, z, s, s * 0.64, rand() * P, 0.68 + rand() * 0.76, rand() * 0.52 - 0.26)
  }
  // Follow contours on steep hillsides and expose striated ribs at the lip
  // of the two side channels. Leave the primary spillway and pool open.
  for (let i = 0; i < 488; i++) {
    const x = between(-840, 840),
      z = between(-880, 880),
      y = height(x, z)
    if (y < 30 || y > 280) continue
    const dx = height(x + 5, z) - height(x - 5, z),
      dz = height(x, z + 5) - height(x, z - 5)
    const steep = Math.hypot(dx, dz) / 10
    if (steep < 0.27 && random() < 0.71) continue
    const r = between(2.5, 6.6) * clamp(steep * 1.65, 0.69, 2.5)
    ledge(x, z, r, Math.atan2(dx, dz), between(0.48, 1.22), y < 140)
  }
  for (let side of [-1, 1])
    for (let i = 0; i < 46; i++) {
      const z = 100 + side * between(43, 135)
      const x = -234 + 14 * Math.cos(0.03 * z) - between(6, 36)
      ledge(x, z, between(3, 11), 1.42 + side * 0.22, between(0.54, 1.21), i % 5 === 0)
    }
  for (let i = 0; i < 65; i++) {
    const x = between(-440, -277),
      z = between(140, 300)
    ledge(x, z, between(2, 8), between(-0.1, 0.64), between(0.52, 1.05), true)
  }
  // Meadow islands connect the forest edge with the foreground during
  // departure, descent and hoist. No geometry enters the landing clearings.
  for (let i = 0; i < 190; i++) {
    const x = between(-260, -91),
      z = between(32, 465)
    if (i % 3 === 0) ledge(x, z, between(0.8, 3.4), between(-1, 1), 0.66, true)
    else for (let k = 0; k < 8; k++) brush(x + between(-9, 9), z + between(-5, 5), between(0.7, 2.68))
  }
  for (let i = 0; i < list.length; i += 29) {
    const [x, , z] = list[i]
    for (let k = 0; k < 4; k++) brush(x + between(-9, 9), z + between(-9, 9), between(0.75, 3.2))
  }
  // Group the larger index buffers geographically so a low approach can
  // cull the distant flanks without per-frame CPU work.
  const buckets = Array.from({ length: 9 }, () => [])
  for (const b of blocks) {
    const cell = (v) => (v < -315 ? 0 : v > 315 ? 2 : 1)
    buckets[cell(b[0]) + 3 * cell(b[2])].push(b)
  }
  const Y = new V(0, 1, 0),
    N = new V(),
    incline = new T.Quaternion()
  // Replace an existing shoreline stone in each reach. Reuse its cleared
  // footprint and collision height without disturbing the scenery seed.
  const reaches = new Set()
  for (const blocks of buckets) {
    const stones = new T.InstancedMesh(crag, strata, blocks.length)
    let gravel
    stones.count = 0
    blocks.forEach(([x, y, z, r, h, angle, shade, tilt]) => {
      dummy.position.set(x, y, z)
      dummy.rotation.set(tilt, angle, between(-0.19, 0.19), 'YXZ')
      N.set(surface(x - 3, z) - surface(x + 3, z), 6, surface(x, z - 3) - surface(x, z + 3)).normalize()
      dummy.position.addScaledVector(N, -h * (0.16 + 0.31 * (1 - N.y)))
      incline.setFromUnitVectors(Y, N)
      dummy.quaternion.premultiply(incline)
      dummy.scale.set(r, h, r * between(0.51, 0.9))
      const tint = new C(0x656e6b).lerp(new C(0x857e69), random() * 0.21)
      const reach = Math.floor((z + 600) / 100)
      if (
        bank && reach >= 0 && reach < 12 && !reaches.has(reach) &&
        y > 6 && y < 9 && r >= 3.4 && Math.abs(x - river(z)) < width(z) + 30 &&
        N.y > 0.8 && !streamBank(x, z)
      ) {
        reaches.add(reach)
        if (!gravel) {
          gravel = new T.InstancedMesh(bank.geometry, bank.material, 12)
          gravel.name = 'Kora river gravel'
          gravel.count = 0
          gravel.receiveShadow = true
          scene.add(gravel)
        }
        // The model's base is at zero. Bury the lower half along the actual
        // ground normal, then cap the tilted crest at the old collision height.
        dummy.position.set(x, y, z).addScaledVector(N, -h * 0.84)
        dummy.rotation.set(tilt * 0.4, angle, 0, 'YXZ')
        dummy.quaternion.premultiply(incline)
        dummy.scale.set(1.82 * r / bank.size.x, h * 1.62, 1.95 * dummy.scale.z / bank.size.z)
        dummy.updateMatrix()
        const m = dummy.matrix.elements, p = bank.geometry.attributes.position
        let crest = -Infinity
        for (let j = 0; j < p.count; j++)
          crest = Math.max(crest, p.getX(j) * m[1] + p.getY(j) * m[5] + p.getZ(j) * m[9])
        m[13] = Math.min(m[13], y + h * 0.82 - crest)
        gravel.setMatrixAt(gravel.count, dummy.matrix)
        gravel.setColorAt(gravel.count++, tint.setRGB(0.9, 0.94, 0.97).multiplyScalar(shade))
      } else {
        dummy.updateMatrix()
        stones.setMatrixAt(stones.count, dummy.matrix)
        stones.setColorAt(stones.count++, tint.multiplyScalar(shade))
      }
    })
    stones.castShadow = stones.receiveShadow = true
    split(stones)
  }

  // Paint a compact thicket once, with dark interior branches, broken
  // clumps of leaves and backlit tips. A third face fills out the crown.
  const leaves = document.createElement('canvas')
  leaves.width = 256
  leaves.height = 160
  const ink = leaves.getContext('2d')
  for (let i = 0; i < 124; i++) {
    const a = between(-1.11, 1.11),
      r = between(0.34, 1)
    const u = 128 + Math.sin(a) * 123 * r,
      v = 151 - Math.cos(a) * 135 * r
    ink.strokeStyle = '#3e4126'
    ink.lineWidth = 1.55
    ink.beginPath()
    ink.moveTo(128 + between(-15, 15), 160)
    ink.quadraticCurveTo(u, v + 58, u, v)
    ink.stroke()
    const shade = between(0.72, 1.23) * (1 - v / 235)
    for (let k = 0; k < 74; k++) {
      const t = between(0, 2 * P),
        d = Math.sqrt(random()) * 16
      const l = shade * (51 + random() * 47 - Math.sin(t) * 24)
      ink.fillStyle = 'rgb(' + l + ',' + l * 1.26 + ',' + l * 0.68 + ')'
      ink.beginPath()
      ink.ellipse(u + Math.cos(t) * d, v + Math.sin(t) * d, between(2, 5), between(1, 3), t, 0, 2 * P)
      ink.fill()
    }
  }
  const shrub = new T.CanvasTexture(leaves)
  shrub.colorSpace = T.SRGBColorSpace
  const brushMat = new T.MeshBasicMaterial({ map: shrub, alphaTest: 0.43, side: T.DoubleSide })
  const shrubGeo = new T.PlaneGeometry(1.68, 1, 2, 1).translate(0, 0.5, 0)
  const leafPos = shrubGeo.attributes.position
  for (let i = 0; i < leafPos.count; i++) leafPos.setZ(i, 0.17 - 0.43 * Math.abs(leafPos.getX(i)))
  // A low, broken line of Himalayan scrub beyond the apron, in the mown
  // flight strip only at its far edge. The inner landing circle stays clear.
  for (let i = 0; i < 542; i++) {
    const x = home.x - 54 + 107 * ((i * .618034) % 1)
    const z = home.z - 49 - 13 * ((i * .741481) % 1) + 7 * Math.cos(x * .099)
    const patch = .52 + .24 * Math.cos(x * .34 + z * .16) + .21 * Math.sin(x * .14 - z * .45)
    if (patch > .39 && !lanes.has(Math.round(x / 4) * 1024 + Math.round(z / 4)))
      thickets.push([x, surface(x,z), z, patch * (1.25 + .83 * Math.cos(i * .51))])
  }
  const scrub = new T.InstancedMesh(shrubGeo, brushMat, thickets.length * 3)
  thickets.forEach(([x, y, z, h], i) => {
    const a = random() * P,
      tint = new C(0.62 + random() * 0.53, 0.85 + random() * 0.25, 0.66 + random() * 0.37)
    for (let j = 0; j < 3; j++) {
      dummy.position.set(x, y + (j === 2 ? 0.28 : -0.32) * h, z)
      dummy.rotation.set(j === 2 ? 1.08 : between(0.19, 0.47), a + j * P * 0.5, 0, 'YXZ')
      dummy.scale.setScalar(h * (j === 2 ? 0.94 : between(1.04, 1.42)))
      dummy.updateMatrix()
      scrub.setMatrixAt(3 * i + j, dummy.matrix)
      scrub.setColorAt(3 * i + j, tint)
    }
  })
  scrub.castShadow = true
  split(scrub)
  const shrubs = thickets.map(([x,y,z,h]) => [x,y,z,0.51*h])
  understory(scene,list.filter(([x,,z]) => !streamBank(x,z)),blocks.concat(shrubs))
}

function waterFlow(scene, rand) {
  const time = { value: 0 }
  // Seamless turbulence field shared by the veil, splash cloud and pool.
  const n = 256,
    field = new Float32Array(n * n)
  for (let m = 4; m <= n; m *= 2) {
    const seed = Float32Array.from({ length: m * m }, rand)
    for (let i = 0; i < n * n; i++) {
      const u = ((i % n) * m) / n,
        v = ((i >> 8) * m) / n,
        a = Math.floor(u),
        b = Math.floor(v)
      const row = (y) => seed[a + m * y] * (1 - u + a) + seed[((a + 1) % m) + m * y] * (u - a)
      field[i] += (row(b) * (1 - v + b) + row((b + 1) % m) * (v - b) - 0.5) * Math.pow(4 / m, 0.32)
    }
  }
  const noise = new T.DataTexture(
    Uint8Array.from(field, (v) => 255 * clamp(0.5 + v * 0.54)),
    n,
    n,
    T.RedFormat,
  )
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.generateMipmaps = true
  noise.minFilter = T.LinearMipmapLinearFilter
  noise.magFilter = T.LinearFilter
  noise.needsUpdate = true

  function layer(geo, vertex, fragment, order) {
    const material = new T.MeshBasicMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false })
    material.forceSinglePass = true
    material.customProgramCacheKey = () => 'sera' + order
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { flowTime: time, turbulence: { value: noise } })
      const pre = 'uniform float flowTime; varying vec3 strand;\n'
      s.vertexShader =
        pre +
        'attribute vec3 data;\n' +
        s.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n strand=data;\n' + vertex,
        )
      s.fragmentShader =
        pre +
        'uniform sampler2D turbulence; float N(vec2 p){return texture2D(turbulence,p).r;}\n' +
        s.fragmentShader.replace('#include <map_fragment>', fragment)
    }
    mesh(scene, geo, material).renderOrder = order
  }
  // Ballistic sheets. The same elapsed time covers more metres near the foot.
  const pos = [],
    data = [],
    ix = []
  for (const [z, w] of [
    [71, 4],
    [77, 1.6],
    [91, 4],
    [99, 10],
    [108, 6],
    [115, 2],
    [131, 3],
  ]) {
    for (let j = 0; j < 4; j++) {
      const start = pos.length / 3,
        offset = (j ? rand() - 0.5 : 0) * w * 1.25,
        speed = (z < 80 ? 42 : z > 120 ? 43 : 40) + j * 0.88,
        span = w * (j ? 0.22 + rand() * 0.6 : 1),
        phase = rand() * 30
      for (let i = 0; i <= 32; i++) {
        const t = i / 32,
          a = t * t
        for (let k = 0; k <= 6; k++) {
          const r = k / 3 - 1,
            b = z + offset + r * span * 0.59,
            h = height(-285, b)
          const x = -285 + speed * t + Math.sin(b * 1.53 + t * 3) * (0.43 + t) + t * Math.sin(b * 3.9)
          const y = h + 1.42 + (47 - h) * a
          pos.push(x, y, b + t * (r * (1.1 + j * 0.64) + Math.sin(b + t * 8) * 0.65))
          data.push(r, t, phase + b * 0.064)
          if (k * i) {
            const l = pos.length / 3 - 1
            ix.push(l - 8, l - 7, l, l, l - 1, l - 8)
          }
        }
      }
    }
  }
  const sheet = new T.BufferGeometry()
  sheet.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  sheet.setAttribute('data', new T.Float32BufferAttribute(data, 3))
  sheet.setIndex(ix)
  layer(
    sheet,
    '',
    `
    float t=strand.y;
    vec2 p=vec2(strand.z,t*1.55-flowTime*.285);
    float rough=N(p*vec2(2.1,1.2));
    p.x+=.042*(rough-.5)*t;
    float jets=N(p*vec2(1.9,.54));
    float detail=N(p*vec2(6.,1.25));
    float vapor=N(p*vec2(5.,4.)+flowTime*.08);
    float f=jets*.49+detail*.27+vapor*.24;
    float edge=1.-smoothstep(.32,1.,abs(strand.x)+(.48-rough)*.88+.27*(vapor-.5));
    vec3 c=mix(vec3(.048,.149,.173),vec3(.76,.88,.91),smoothstep(.29,.84,f+t*.09));
    diffuseColor=vec4(c,edge*smoothstep(.29,.76,f)*.78);
  `,
    2,
  )

  const pool = new T.PlaneGeometry(24, 84, 12, 42)
  pool.rotateX(-P / 2)
  pool.translate(-244, 48.84, 100)
  const rim = [],
    stones = new Batch(),
    rock = new T.IcosahedronGeometry(1, 1)
  // A common bedding plane and chipped corners on the stream cobbles.
  const rp = rock.attributes.position
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i)
    const chip = .97 + .14 * Math.sin(7*x + 9*y) * Math.cos(11*z - y)
    rp.setXYZ(i,x*chip, .72*y*chip + .18*x, .88*z*chip)
  }
  for (let i = 0; i < pool.attributes.position.count; i++) {
    const p = pool.attributes.position
    rim.push(p.getX(i) + 244, p.getZ(i) - 100, 0)
    p.setY(i, 48.85 + 0.00118 * (p.getZ(i) - 100) ** 2)
  }
  pool.setAttribute('data', new T.Float32BufferAttribute(rim, 3))
  layer(
    pool,
    '',
    `
    vec2 p=strand.xy;
    float r=length(p/vec2(12.,42.))+.26*(N(p*.063)-.5);
    float d=min(length(p*vec2(1.,.54)),length(vec2(p.x,abs(p.y)-29.)));
    float ripples=N(p*.18-flowTime*.095);
    float eddy=N(p*.082+vec2(-flowTime*.09,ripples*.15));
    float crest=sin(4.*d+eddy*8.-flowTime*6.);
    float f=eddy+.48*ripples+.13*crest+.65*(1.-smoothstep(2.,10.,d))+.36*smoothstep(.74,.96,r);
    vec3 base=mix(vec3(.008,.054,.069),vec3(.039,.217,.203),eddy);
    diffuseColor=vec4(mix(base,vec3(.88,.99,1.),smoothstep(.90,1.32,f)),1.-smoothstep(.86,1.,r));
  `,
    1,
  )
  for (let i = 0; i < 190; i++) {
    const a = rand() * P * 2,
      r = 0.81 + rand() * 0.28,
      x = -243 + 11 * r * Math.cos(a),
      z = 100 + 38 * r * Math.sin(a),
      size = 0.3 + rand() ** 2 * 1.85
    if (height(x, z) > 51) continue
    stones.add(
      rock,
      new C(0x4b5552).multiplyScalar(0.35 + rand()),
      x,
      height(x, z) + 0.13,
      z,
      size,
      size * 0.67,
      size * 1.32,
      [rand(), a, rand()],
    )
  }
  // The fall drains north of the winch clearing and crosses beneath the valley road.
  {
    let key = 423
    const rnd = () => (key = (Math.imul(key, 1664525) + 1013904223) >>> 0) / 4294967296
    const chute = new T.PlaneGeometry(1, 1, 12, 292)
    const uv = [],
      half = seraHalf
    const xyz = chute.attributes.position
    for (let j = 0; j < xyz.count; j++) {
      const x = Math.floor(j / 13) - 240,
        offset = ((j % 13) - 6) / 6
      const z = seraZ(x) + offset * half(x)
      xyz.setXYZ(j, x, seraLevel(x) - 0.17 * offset ** 2, z)
      uv.push(x, offset, clamp((-x - 99) / 43) * clamp((x + 195) / 20))
    }
    chute.setAttribute('data', new T.Float32BufferAttribute(uv, 3))
    layer(
      chute,
      '',
      `
      vec2 q=vec2(.039*strand.x-.32*flowTime,strand.y*.47);
      float drift=N(q*.63);
      float detail=N(q*vec2(3.4,5.6)+drift*.17);
      float edge=abs(strand.y)+.22*(N(vec2(strand.x*.054,strand.y*.32))-.5);
      float rapids=N(q*vec2(1.23,3.0)+detail*.08)+.35*detail+.13*strand.z+.17*smoothstep(.45,1.,edge);
      float glint=N(q*vec2(9.2,17.2)+detail*.14);
      vec3 base=mix(vec3(.011,.055,.071),vec3(.063,.186,.183),drift)*(.54+glint);
      float white=smoothstep(.73,1.14,rapids+.36*(glint-.5));
      diffuseColor=vec4(mix(base,vec3(.61,.79,.85),white),(1.-smoothstep(.78,1.,edge))*smoothstep(-240.,-236.,strand.x)*(1.-smoothstep(25.,43.,strand.x)));
    `,
      4,
    )
    for (let j = 0; j < 660; j++) {
      const x = -234 + 245 * rnd(),
        f = (rnd() > 0.5 ? 1 : -1) * (0.81 + rnd() * 0.34) * (rnd() > 0.08 ? 1 : rnd())
      const z = seraZ(x) + f * half(x),
        r = 0.28 + rnd() ** 2 * 1.45
      if (Math.abs(x - river(z) + 122 + 20 * Math.sin(z * 0.024)) < 6) continue
      stones.add(
        rock,
        new C(0x736e62).multiplyScalar(0.51 + rnd()),
        x,
        seraLevel(x) - 0.13 * r,
        z,
        r * 1.2,
        r * 0.79,
        r,
        [rnd(), rnd(), rnd()],
      )
    }
  }

  stones.finish(scene).receiveShadow = true
  const mistQuad = new T.PlaneGeometry(1, 1, 1, 1),
    cloud = new T.InstancedBufferGeometry().copy(mistQuad)
  cloud.instanceCount = 180
  cloud.setAttribute('data', new T.InstancedBufferAttribute(Float32Array.from({ length: 540 }, rand), 3))
  cloud.boundingSphere = new T.Sphere(new V(-240, 60, 100), 54)
  layer(
    cloud,
    `
    float age=fract(data.x+flowTime*(.25+data.y*.25));
    float z=(data.z-.5)*(data.y>.61?72.:28.);
    vec3 o=vec3(-242.+age*(data.y-.18)*14.,49.+age*(6.+data.x*16.),100.+z+age*4.);
    mvPosition=modelViewMatrix*vec4(o,1.);
    mvPosition.xy+=position.xy*(6.+age*25.);
    gl_Position=projectionMatrix*mvPosition;
    strand=vec3(position.xy,age);
  `,
    `
    float n=N(strand.xy*.58+strand.z*.31);
    float a=1.-smoothstep(.04,.5,length(strand.xy)+(.5-n)*.25);
    diffuseColor=vec4(.68,.79,.85,.12*a*(1.-strand.z)*smoothstep(0.,.1,strand.z));
  `,
    3,
  )

  // River foam moves in the vertex shader so each update only changes two uniforms.
  const flood = { value: 0 }
  const current = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
  current.instanceCount = 550
  current.setAttribute('data', new T.InstancedBufferAttribute(Float32Array.from({ length: 1650 }, rand), 3))
  current.boundingSphere = new T.Sphere(new V(), 920)
  const mat = new T.MeshBasicMaterial({
    color: 0xb2eced,
    transparent: true,
    opacity: 0.23,
    side: T.DoubleSide,
    depthWrite: false,
  })
  mat.forceSinglePass = true
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { flowTime: time, flood })
    s.fragmentShader =
      'varying vec2 foamLocal;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float streak=length(foamLocal);
      diffuseColor.a*=1.-smoothstep(.13,.97,streak);
    `,
      )
    s.vertexShader =
      'uniform float flowTime, flood; attribute vec3 data; varying vec2 foamLocal;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      foamLocal=position.xy*2.; float z=mod(data.x*1750.+flowTime*12.,1750.)-875.+position.y*(1.+3.2*data.z);
      float x=33.+76.*sin(z*.0054)+31.*cos(z*.012)+(data.y-.5)*1.9*(27.+7.*cos(z*.009));
      vec3 transformed=vec3(x+position.x*(.086+.23*data.z)+.53*sin(z*.42+data.x*60.),flood+.13,z);
    `,
      )
  }
  mesh(scene, current, mat)
  return (f) => {
    time.value = f.clock
    flood.value = f.weather.flood
  }
}
export async function valley(scene, rand, pilotData, stage) {
  cells.clear()
  // The enhanced models are optional on a spotty connection. The original
  // buildings and conifers retain collision, shadows and all mission paths.
  const startModel = name => highlandModel(name).catch(()=>null)
  const lodgePromise=startModel('lodge'), cedarPromise=forestModels()
  const forestPromise=new T.TextureLoader().loadAsync('assets/forest.webp')
  const bankPromise = bankModel().catch(() => null)
  const b = new Batch(),
    walkers = []
  await stage('Preparing Kora Base')
  scene.add(base(b))
  roads(b, scene)
  for (let p of pads) pad(b, p)
  await stage('Preparing the villages')
  b.settlement = settlementAtlas(scene)
  const lodge=await lodgePromise
  settlementGround(scene, calls[4], [], 0)

  for (let p of villages) {
    const detailBatch = new Batch()
    detailBatch.settlement = b.settlement
    {
      const b = detailBatch
      const { x, y, z } = p
      // Building positions and bearings follow the three different road bends.
      const parcels = {
        Dawa: [
          [-45, -8, 66],
          [-28, -11, 33],
          [-41, -30, 25],
          [-25, -29, 12],
          [-3, -29, -7],
          [11, -32, -6],
          [27, -29, -32],
          [22, -8, -14],
          [38, -6, -14],
          [49, -18, -69],
          [-26, 37, 212],
          [-7, 24, 211],
          [9, 22, 169],
          [28, 26, 165],
          [44, 27, 167],
          [1, 45, 95],
        ],
        Tal: [
          [-47, -10, 5],
          [-29, -5, 11],
          [-36, -22, 12],
          [-22, -32, 12],
          [-5, -28, 5],
          [12, -31, -4],
          [27, -26, -38],
          [41, -18, -41],
          [25, -8, -89],
          [46, 0, -83],
          [29, 10, -105],
          [36, 27, -142],
          [17, 24, 179],
          [1, 21, 192],
          [-16, 23, 192],
          [-33, 28, 201],
        ],
        Rinchen: [
          [-43, -7, 8],
          [-26, -11, 15],
          [-10, -15, 20],
          [4, -23, 43],
          [16, -35, 46],
          [-12, -35, 2],
          [-29, -29, 12],
          [42, -16, -116],
          [29, -3, -125],
          [21, 12, -120],
          [36, 20, -94],
          [18, 32, 173],
          [1, 34, 180],
          [-16, 34, 188],
          [-23, 19, 154],
          [-39, 24, 168],
        ],
      }[p.name]
      const entrances = []
      const addLodge = lodge && mountainLodges(scene,lodge,3)
      const lots = {Dawa:[1,6,13], Tal:[3,8,14], Rinchen:[1,7,12]}[p.name]
      const square = p.name === 'Rinchen' ? 16 : -13
      const point = (u, v) => [x + u, y + 0.11, z + square + v]
      b.settlement.quad(31, point(-14, 6), point(14, 6), point(14, -6), point(-14, -6))
      for (let i = 0; i < parcels.length; i++) {
        const [dx, dz, angle] = parcels[i]
        const w = (i % 4 === 1 ? 6.5 : 8.6) + rand() * 3.4,
          h =
            ([2, 5, 9, 12, 15].includes(i) ? 3.45 : 5.65) +
            rand() * ([2, 5, 9, 12, 15].includes(i) ? 1 : 2.6),
          d = (i % 4 === 2 ? 5.2 : 7) + rand() * 3.2
        const variant = (i * 9 + Math.abs(dz) + Math.abs(dx)) % 17
        const top = ([0, 2, 2, 3, 0, 1, 3, 2, 1, 0][variant % 10] + (p.name === 'Rinchen' ? 1 : 0)) % 4
        const az = (angle * P) / 180
        entrances.push([dx + Math.sin(az) * (d / 2 + 0.25), dz + Math.cos(az) * (d / 2 + 0.25), az, w, d])
        if (addLodge && lots.includes(i)) {
          const roof=h+1.82
          addLodge(x+dx,y,z+dz,w,roof,d,az,variant)
          b.box(0x615c52,x+dx,y-.72,z+dz,w*.87,1.45,d*.8,[0,az,0])
          obstacle(x+dx,z+dz,y+roof+.82,Math.max(w,d)/2+1.1)
          continue
        }
        house(
          b,
          x + dx,
          y,
          z + dz,
          w,
          h,
          d,
          top,
          [0xead4b1, 0xd2ab81, snow, 0xcb9b76][variant % 4],
          false,
          (angle * P) / 180,
          variant,
        )
      }
      settlementGround(scene, p, entrances, square)
      // Retaining walls and small terraced kitchen gardens.
      const gardens = {
        Dawa: [
          [-14, -42, 0],
          [-30, -45, 8],
          [14, -42, -12],
          [26, 41, -12],
          [13, 46, -13],
          [-22, 49, 31],
        ],
        Tal: [
          [-5, -42, 12],
          [-28, 41, 15],
          [10, 38, 0],
          [45, 14, -82],
        ],
        Rinchen: [
          [-2, 46, 0],
          [-38, 36, 16],
          [43, 3, -63],
          [-27, -41, 10],
        ],
      }[p.name]
      for (let [u, v, a] of gardens) {
        a *= P / 180
        const wide = 8 + (Math.abs(u) % 8)
        const bed = (c, offset, h, thickness, width = wide) =>
          b.box(
            c,
            x + u + offset * Math.sin(a),
            y + h * 0.5,
            z + v + offset * Math.cos(a),
            width,
            h,
            thickness,
            [0, a, 0],
          )
        bed(0x73573b, 0, 0.17, 7)
        const plot = (u0, v0) => [
          x + u + u0 * Math.cos(a) + v0 * Math.sin(a),
          y + 0.177,
          z + v + v0 * Math.cos(a) - u0 * Math.sin(a),
        ]
        b.settlement.quad(
          30,
          plot(-wide / 2, 3.5),
          plot(wide / 2, 3.5),
          plot(wide / 2, -3.5),
          plot(-wide / 2, -3.5),
        )
        for (let j = -3; j <= 3; j++) {
          for (let m = -3; m <= 3; m++) {
            const [px, py, pz] = plot((m * wide) / 7 + 0.1 * Math.cos(m + u), j * 0.97)
            yardTree(b, px, py - 0.28, pz, wide / 6, 0.76 + 0.22 * Math.sin(j + u), j % 2 ? 29 : 28)
          }
        }
        bed(0x786c58, 3.6, 0.78, 0.5, wide + 2)
        bed(0xa39578, 3.6, 0.93, 0.37, wide + 2.05)
        const groupX = x + u + 4.3 * Math.sin(a),
          groupZ = z + v + 4.3 * Math.cos(a)
        for (let n = 0; n < 6; n++) {
          const t = (n - 2.5) * (wide / 6.5),
            tree = n === Math.abs(u) % 6 && v % 3 !== 0
          const X = groupX + t * Math.cos(a),
            Z = groupZ - t * Math.sin(a)
          const ht = tree ? 3.8 + Math.sin(u) : 1.05 + 0.33 * Math.cos(n + v)
          yardTree(b, X, y, Z, tree ? 4.8 : 2.3, tree ? ht + 2.8 : ht * 1.6, n % 2 ? 29 : 28)
        }
      }
      for (const side of [-1, 1]) {
        const localZ = z + square
        for (let j of [-1, 1]) {
          b.box(0x8b8170, x + side * 10.7, y + 0.31, localZ + j * 5.77, 6.6, 0.59, 0.48)
          b.box(0xc5b898, x + side * 10.7, y + 0.62, localZ + j * 5.77, 6.72, 0.14, 0.57)
          b.box(0x7b4532, x + side * 13.2, y + 0.55, localZ + j * 5.74, 1.07, 1.1, 1.04)
          yardTree(b, x + side * 13.2, y + 0.61, localZ + j * 5.74, 2.25, 2.35, 29)
        }
        b.box(0x77503a, x + side * 13.53, y + 0.61, localZ, 1.01, 1, 4.56)
        b.box(0x9a6c3d, x + side * 13.53, y + 1.12, localZ, 1.18, 0.14, 4.71)
        for (const j of [-1, 1])
          b.box(timber, x + side * 13.55, y + 1.67, localZ + j * 2.14, 0.15, 3.29, 0.15)
        b.box([0xbb4525, 0x2a7c78][+(side > 0)], x + side * 13.55, y + 3.24, localZ, 2.36, 0.19, 4.96, [
          0,
          0,
          0.14 * side,
        ])
        for (let m = -3; m <= 3; m++)
          b.box(
            [0xd4aa43, 0x73813a, 0xbd4924][Math.abs(m) % 3],
            x + side * 13.53,
            y + 1.38,
            localZ + m * 0.53,
            0.85,
            0.39,
            0.48,
          )
        obstacle(x + side * 13.53, localZ, y + 3.52, 1.14)
      }
      b.settlement.finish()
      bunting(b, x, y, z + square + (square > 0 ? 6 : -6), 14)
      for (let i = 0; i < 4; i++)
        walkers.push({
          person: person(scene),
          x: x + rand() * 8 - 4,
          y: y + 0.11,
          z: z + square + 4 - 2.35 * i - rand(),
        })
      const block = b.finish(scene)
      block.castShadow = block.receiveShadow = true
    }
  }

  temple(b, landmarks[2], 3)
  temple(b, landmarks[5], 1)
  for (const p of landmarks.slice(2, 5)) {
    const { x, y, z } = p
    if (p !== landmarks[2]) lookout(b, p)
    bunting(b, x, y, z + 18)
  }

  house(b, 472, 87, -325, 18, 10, 21, 0x557676, snow, true)
  const strata = new T.TextureLoader().load('assets/rock.webp')
  strata.wrapS = strata.wrapT = T.RepeatWrapping
  strata.colorSpace = T.SRGBColorSpace
  const slab = new T.IcosahedronGeometry(1, 2)
  const rubble = new T.InstancedMesh(slab, new T.MeshLambertMaterial({ map: strata }), 30)
  const chunk = new T.Object3D()
  for (let i = 0; i < 30; i++) {
    const size = i < 10 ? 1 : 0.11 + (i % 4) * 0.064
    chunk.position.set(-343 + rand() * 15, 94.63 + size * 0.65, -308 + rand() * (i < 10 ? 10 : 15))
    chunk.scale.set(size * (2.8 + (i % 3)), size * (2.6 + (i % 4) * 0.69), size * 3.5)
    chunk.rotation.set(i * 1.53, i * 2.09, i * 0.17)
    chunk.updateMatrix()
    rubble.setMatrixAt(i, chunk.matrix)
    rubble.setColorAt(i, new T.Color([0xcbbea9, 0x99a09a, 0xb5a591][i % 3]))
  }
  rubble.castShadow = rubble.receiveShadow = true
  scene.add(rubble)
  // Dawa minibus, with rubber tyres, glazing and a luggage rack.
  const vanPart = (c, x, y, z, ...d) => b.box(c, -350 + x, 95 + y, -282 + z, ...d)
  const paint = 0x237c88
  vanPart(paint, 0, 1.54, 0, 2.72, 1.94, 6.58)
  vanPart(0x182933, 0, 2.16, 0, 2.77, 1.05, 6.47)
  vanPart(ice, 0, 2.76, 0, 2.82, 0.2, 6.64)
  for (const s of [-1, 1]) {
    vanPart(ice, 1.37 * s, 1.43, 0, 0.046, 0.16, 6.5)
    vanPart(s < 0 ? red : ice, 0, 1, s * 3.31, 2.59, 0.24, 0.16)
    vanPart(black, 0, 0.67, s * 3.29, 2.8, 0.26, 0.31)
    vanPart(black, s * 1.23, 3, 0, 0.1, 0.16, 5.77)
    for (let j = -2; j <= 2; j++) {
      vanPart(paint, s * 1.378, 2.16, j * 1.595, 0.084, 1.1, 0.14)
      vanPart(black, 0, 2.91, j * 1.24, 2.64, 0.13, 0.1)
    }
    for (const j of [-1, 1]) {
      const at = (t) => [-350 + s * t, 95.51, -282 + 2.08 * j]
      b.rod(black, at(0.95), at(1.48), 0.516, 0.99, 20)
      b.rod(steel, at(1.48), at(1.5), 0.289, 0.96, 16)
      vanPart(0xffd062, s * 1.14, 1.1, j * 3.42, 0.26, 0.19, 0.08)
    }
  }
  const structures = b.finish(scene)
  structures.castShadow = true
  structures.receiveShadow = true

  await stage('Growing the forest')
  scene.userData.cedar=await cedarPromise
  woods(scene, rand, await bankPromise, await forestPromise)
  await stage('Preparing the river')
  const flow = waterFlow(scene, rand)
  const party = group(scene),
    people = Array.from({ length: 4 }, (_, i) =>
      pilotData ? expedition(party, pilotData, i, Batch) : person(party),
    )
  // Physical webbing remains legible from a tracking camera. Each passenger's
  // two shoulder slings meet at their own ring, then attach to the common hook.
  const straps = group(party)
  const web = new T.CylinderGeometry(.019,.019,1,7)
  const webbing = new T.MeshPhongMaterial({color:0xff9a21,shininess:10})
  const vertical = new V(0,1,0), rise = new V()
  const links=people.map(()=>mesh(straps,web,webbing))
  mesh(straps,ball,new T.MeshStandardMaterial({color:0x414a4f,metalness:.66,roughness:.31}),0,3.32,0).scale.set(.082,.072,.082)
  // One draw per medicine pallet, sharing the same sling apex as the hoist.
  const crate = group(scene)
  function supplyPallet(rows) {
    const b = new Batch(),
      brass = 0xee8621,
      graphite = 0x26373c
    for (let i = 0; i < rows; i++)
      for (let side of [-1, 1]) {
        const d = 1.64 / rows - 0.03,
          z = ((i - (rows - 1) / 2) * 1.64) / rows,
          x = side * 0.63
        // Gasket, recessed panels, stacked rims and corner guards.
        b.box(brass, x, 0.54, z, 1.21, 0.76, d)
        b.box(gold, x, 0.52, z, 1.225, 0.6, d + 0.012)
        b.box(graphite, x, 0.8, z, 1.24, 0.046, d + 0.02)
        b.box(0xece3c9, x, 0.89, z, 1.22, 0.13, d + 0.014)
        for (const s of [-1, 1]) {
          const u = x + s * 0.621,
            v = z + s * (d / 2 + 0.012)
          for (const j of [-1, 1]) {
            b.box(graphite, u, 0.56, z + j * (d / 2 - 0.045), 0.046, 0.8, 0.089)
            b.box(black, x + j * 0.43, 0.762, v, 0.107, 0.232, 0.031)
            b.box(steel, x + j * 0.43, 0.744, v + s * 0.019, 0.078, 0.162, 0.03)
            b.box(brass, x + j * 0.49, 0.42, v, 0.069, 0.38, 0.038)
            b.box(graphite, x + j * 0.49, 0.958, z, 0.12, 0.03, d + 0.02)
          }
          // All four sides are readable as the camera circles.
          b.box(ice, x, 0.512, v, 0.47, 0.47, 0.032)
          b.box(red, x, 0.512, v + s * 0.02, 0.35, 0.115, 0.02)
          b.box(red, x, 0.512, v + s * 0.02, 0.115, 0.35, 0.02)
          if (s === side) {
            b.box(ice, u, 0.512, z, 0.03, 0.47, 0.47)
            b.box(red, u + s * 0.022, 0.512, z, 0.02, 0.35, 0.115)
            b.box(red, u + s * 0.022, 0.512, z, 0.02, 0.115, 0.35)
          }
        }
        b.box(red, x, 0.968, z, 0.5, 0.018, 0.17)
        b.box(red, x, 0.968, z, 0.17, 0.02, 0.5)
      }
    b.box(0x283534, 0, 0.054, 0, 2.616, 0.159, 1.751)
    b.box(0x4f5b5e, 0, 0.134, 0, 2.615, 0.075, 1.74)
    for (let k of [-1, 0, 1]) b.box(graphite, 1.135 * k, 0.064, 0, 0.255, 0.127, 1.72)
    for (let i of [-1, 1])
      for (let j of [-1, 1]) {
        const corner = [i * 1.3, 1.008, j * 0.864]
        b.rod(graphite, [i * 1.3, 0.13, j * 0.864], corner, 0.03)
        b.rod(0xe96916, corner, [0, 1.57, 0], 0.025)
        b.rod(0x17262c, corner, [i * 1.03, 1.125, j * 0.685], 0.034)
      }
    b.rod(graphite, [0, 1.54, 0], [0, 1.66, 0], 0.097)
    return b.finish(crate)
  }
  const medicine = supplyPallet(1),
    emergency = supplyPallet(2)
  const contact = mesh(
    crate,
    cube,
    new T.MeshBasicMaterial({ color: 0x151913, transparent: true, opacity: 0.46, depthWrite: false }),
  )
  contact.scale.set(2.69, 0.007, 1.79)
  contact.position.y = 0.009

  const ambience = atmosphere(scene, rand)
  const gates = new Batch(),
    truck = new Batch()
  for (let sign of [-1, 1]) {
    gates.box(black, sign * 62, 1.5, 0, 0.48, 3, 0.5)
    for (let i = -4; i <= 4; i++) gates.box(i % 2 ? ice : red, sign * 62, 2, i, 0.52, 0.65, 1)
  }
  const block = gates.finish(scene)
  block.position.set(river(273), 7.4, 273)
  truck.box(0xeca321, 1.3, 1.32, 0, 2.7, 2.14, 2.58)
  truck.box(0x293e47, 1.32, 1.78, 0, 2.78, 0.86, 2.65)
  truck.box(ice, -1.7, 1.65, 0, 3.1, 2.32, 2.5)
  for (let z of [-1.2, 1.2])
    for (let x of [-2.1, 1.7]) truck.rod(black, [x, 0.55, z - 0.32], [x, 0.55, z + 0.32], 0.59)
  const van = truck.finish(scene)
  let journey = 0,
    last = 0
  return (f, camera, cable) => {
    const p = f.task
    block.visible = f.weather.closed
    if (!block.visible) journey += clamp(f.clock - last, 0, 0.1) * 0.17
    last = f.clock
    let offset = block.visible ? -77 : Math.sin(journey) * 82
    van.position.set(river(273) + offset, 5.32 + Math.max(0, Math.abs(offset) - 53) * 0.175, 2 + 273)
    van.rotation.y = block.visible || Math.cos(journey) > 0 ? 0 : P
    party.visible = !!p?.people && ['site', 'search'].includes(f.stage)
    crate.visible = !!p?.supplies && (f.stage === 'home' || (f.stage === 'site' && f.progress > 0))
    if (party.visible) {
      const lifted = f.progress >= 0.5
      const multi = p.people > 1
      const junction = multi ? 3.32 : 2.102
      const far = dist(f, p) > 450
      party.visible = !far
      party.position.set(p.x, p.y, p.z + (p.people === 4 ? 2.5 : 0))
      if (lifted) {
        party.position.copy(cable.userData.hook)
        party.position.y -= junction
      }
      straps.visible = lifted && multi
      if (straps.visible) links.forEach((link,i)=>link.visible=i<p.people)
      const spacing = 1.45 - 0.63 * clamp((f.progress - 0.12) / 0.38)
      if (!far)
        people.forEach((o, i) => {
          o.visible = i < p.people
          if (!o.visible) return
          const a = (2 * P * i) / p.people + P / 4,
            r = multi ? spacing : 0
          const size = p.people === 4 ? [1, 0.94, 0.735, 0.807][i] : 1 - 0.04 * i
          o.scale.set(size * (i === 1 ? 0.93 : 1), size, size)
          o.position.set(Math.sin(a) * r, 0, Math.cos(a) * r)
          o.rotation.y = multi ? a : Math.atan2(f.x - p.x, f.z - p.z)
          o.userData.animate({ t: f.clock, index: i, hoisted: lifted, thermal: f.thermal })
          if (straps.visible) {
            const link=links[i]
            rise.set(-o.position.x,junction-2.102*size,-o.position.z)
            link.position.set(0,junction,0).addScaledVector(rise,-.5)
            link.scale.y=rise.length()
            link.quaternion.setFromUnitVectors(vertical,rise.normalize())
          }
        })

    }
    if (crate.visible) {
      crate.rotation.y = 0
      crate.scale.setScalar(1)
      contact.visible = f.stage === 'home' || f.progress > 0.45
      medicine.visible = p.supplies === 2
      emergency.visible = p.supplies === 4
      if (f.stage === 'home') crate.position.set(p.x, p.y + 1.66, p.z)
      else crate.position.copy(cable.userData.hook)
      crate.position.y -= 1.66
      if (f.progress >= 0.5) crate.position.set(p.x, p.y, p.z)
    }
    if (f.arrival) landingParty(f, party, people, straps, crate, contact, medicine, emergency)
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i],
        model = w.person
      model.visible = dist(f, w) < 340
      if (!model.visible) continue
      const phase = f.clock * 0.19 + w.z
      model.position.set(w.x + 8 * Math.sin(phase), w.y, w.z + Math.cos(phase) * 0.6)
      model.rotation.y = Math.atan2(8 * Math.cos(phase), -0.6 * Math.sin(phase))
      model.userData.animate({ t: f.clock, index: i, walking: true, thermal: f.thermal })
    }

    flow(f)
    ambience(f, camera)
  }
}

function atmosphere(scene, rand) {
  // A soft density field and one instanced draw for each layer. Cloud seeds
  // remain in world coordinates, so turning the helicopter never turns the fog.
  const pixels = new Uint8Array(128 * 128)
  let seed = 23825
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    pixels[i] = seed >>> 24
  }
  const dust = new T.DataTexture(pixels, 128, 128, T.RedFormat)
  dust.wrapS = dust.wrapT = T.RepeatWrapping
  dust.magFilter = T.LinearFilter
  dust.minFilter = T.LinearMipmapLinearFilter
  dust.generateMipmaps = true
  dust.needsUpdate = true
  const wind = { value: new T.Vector4() },
    source = { value: new V() },
    signal = { value: 1 }
  function layer(n, smoke) {
    const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
    const data = []
    for (let i = 0; i < n; i++) {
      if (smoke) data.push(i / n, i * 0.314159, i * 0.932, i)
      else {
        const w = 220 + rand() * 470,
          h = 34 + rand() * 84
        rand()
        data.push(w, h, i < 60 ? 175 + rand() * 230 : 60 + rand() * 100, rand() * 2400 - 1200)
      }
    }
    g.instanceCount = n
    g.setAttribute('params', new T.InstancedBufferAttribute(new Float32Array(data), 4))
    const m = new T.ShaderMaterial({
      uniforms: { wind, source, signal, dust: { value: dust } },
      transparent: true,
      depthWrite: false,
      defines: smoke ? { PLUME: 1 } : {},
      vertexShader: `
        attribute vec4 params;
        uniform vec4 wind;
        uniform vec3 source;
        uniform float signal;
        varying vec4 tint;
        varying vec2 st;
        varying vec2 phase;
        void main(){
          float t=wind.x;
          st=uv;
          float i=float(gl_InstanceID);
          #ifdef PLUME
            float u=fract(params.x+t*.23);
            float radius=2.1+u*13.;
            float curl=sin(i*17.56+t*1.92);
            vec2 offset=wind.zw*(u*u*3.1+u*.76)+vec2(curl,sin(19.2*i+t))*(.42+u*4.);
            vec3 center=source+vec3(offset.x,1.15+u*52.,offset.y);
            vec2 scale=vec2(radius*1.27,radius*1.52);
            float alpha=signal*.82*(1.-u)*smoothstep(0.,.032,u)*smoothstep(0.,13.,distance(cameraPosition,center));
            vec3 colour=mix(vec3(1.,.255,.035),vec3(.88,.53,.27),u);
            phase=vec2(i*.42+.009*t,i*.77-.008*t);
          #else
            vec3 center=vec3(mod(i*973.+t*5.,2600.)-1300.,params.zw);
            vec2 scale=params.xy;
            float alpha=(i<60.?.29:.16+wind.y*.35)*smoothstep(130.,340.,distance(cameraPosition,center));
            vec3 colour=mix(vec3(.82,.91,.95),vec3(.91,.86,.78),.15+.12*sin(i));
            phase=vec2(i*.45+.0007*t,i*.37);
          #endif
          tint=vec4(colour,alpha);
          vec4 mv=viewMatrix*vec4(center,1.);
          mv.xy+=position.xy*scale;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        varying vec2 st;
        varying vec2 phase;
        varying vec4 tint;
        uniform sampler2D dust;
        void main(){
          vec2 p=2.*st-1.;
          float spread=max(0.,1.-dot(p,p));
          if(spread<.004)discard;
          float a=texture2D(dust,phase+st*.055).r;
          float b=texture2D(dust,phase+st*.175).r;
          float cloud=.68*a+.32*b;
          float density=spread*spread*smoothstep(-.12,.88,cloud);
          gl_FragColor=vec4(tint.rgb*(.8+.38*cloud),tint.a*density);
        }`,
    })
    const item = new T.Mesh(g, m)
    item.frustumCulled = false
    item.renderOrder = smoke ? -1 : -2
    scene.add(item)
    return item
  }
  layer(86, false)
  const plume = layer(48, true)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 96
  const ctx = cv.getContext('2d'),
    gradient = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
  gradient.addColorStop(0, '#fff')
  gradient.addColorStop(0.084, '#fff7bb')
  gradient.addColorStop(0.17, '#ff9828c0')
  gradient.addColorStop(0.43, '#ff562248')
  gradient.addColorStop(1, '#ff471200')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 96, 96)
  const glow = new T.CanvasTexture(cv)
  glow.colorSpace = T.SRGBColorSpace
  const flare = new T.Sprite(
    new T.SpriteMaterial({ map: glow, blending: T.AdditiveBlending, depthWrite: false, fog: false }),
  )
  scene.add(flare)
  flare.scale.setScalar(5.4)
  const count = 1700,
    lines = new T.BufferGeometry(),
    positions = new Float32Array(count * 6)
  lines.setAttribute('position', new T.BufferAttribute(positions, 3))
  const seeds = Array.from({ length: count }, () => [rand() * 84 - 42, rand() * 67, rand() * 84 - 42])
  const drops = new T.LineSegments(
    lines,
    new T.LineBasicMaterial({ color: 0xdbe8f5, transparent: true, opacity: 0.27, depthWrite: false }),
  )
  drops.frustumCulled = false
  scene.add(drops)
  const bird = new T.BufferGeometry(),
    wings = new Float32Array(18)
  bird.setAttribute('position', new T.BufferAttribute(wings, 3))
  const flock = new T.InstancedMesh(bird, new T.MeshBasicMaterial({ color: black, side: T.DoubleSide }), 33)
  flock.frustumCulled = false
  scene.add(flock)
  const birdObj = new T.Object3D()
  const bolt = new T.BufferGeometry().setFromPoints(
    Array.from({ length: 22 }, (_, i) => new V(rand() * 37 + i * 2, 675 - i * 26, rand() * 17)),
  )
  const flash = new T.Line(bolt, new T.LineBasicMaterial({ color: 0xffffff, fog: false }))
  scene.add(flash)
  return (f, camera) => {
    const t = f.clock,
      w = f.weather
    wind.value.set(t, w.rain, w.wind * Math.cos(w.dir), w.wind * Math.sin(w.dir))
    flare.visible = plume.visible = f.stage === 'site' && !f.arrival
    if (flare.visible) {
      const p = f.task
      source.value.set(p.x + 9, p.y + 0.2, p.z)
      flare.position.copy(source.value)
      flare.position.y += 1.4
      signal.value = 1 - .989 * clamp(f.progress * 8)
      flare.material.opacity = signal.value * (0.83 + 0.15 * Math.sin(t * 17))
    }
    flash.visible = w.flash
    if (flash.visible)
      flash.position.set(f.x + Math.sin(f.yaw + 0.4) * 514, 0, f.z - Math.cos(f.yaw + 0.4) * 514)
    const n = w.rain < 0.21 ? 0 : Math.floor(count * w.rain)
    lines.setDrawRange(0, n * 2)
    drops.position.copy(camera.position)
    for (let i = 0; i < n; i++) {
      const [x, y, z] = seeds[i],
        alt = 32 - ((y + t * 57) % 67),
        j = i * 6
      positions[j] = x
      positions[j + 1] = alt
      positions[j + 2] = z
      positions[j + 3] = x - wind.value.z * 0.048
      positions[j + 4] = alt + 0.93
      positions[j + 5] = z - wind.value.w * 0.048
    }
    lines.attributes.position.needsUpdate = true
    let u = 0.68 * Math.sin(t * 7)
    wings.set([-1.5, u, 0, 0, 0, -0.38, 0, 0.05, 0.4, 1.5, u, 0, 0, 0, -0.38, 0, 0, 0.4])
    bird.attributes.position.needsUpdate = true
    for (let i = 0; i < 33; i++) {
      const a = 0.23 * t + i * 0.052,
        r = 70 + Math.sin(i * 4) * 29,
        z = ((i % 3) - 1) * 375
      birdObj.position.set(
        river(z) + Math.sin(a) * r,
        70 + 20 * Math.cos(i) + 6 * Math.sin(t + i),
        z + Math.cos(a) * r,
      )
      birdObj.rotation.y = a
      birdObj.updateMatrix()
      flock.setMatrixAt(i, birdObj.matrix)
    }
    flock.instanceMatrix.needsUpdate = true
  }
}

