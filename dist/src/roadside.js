import { routes, clearance } from './valley.js'
import { height, fields, bridges, seraZ } from './flight.js'

// Match the actual triangles under a post rather than sampling the smooth
// height function above a crest. Cache only the grid cells beside the road.
export function roadside(scene, T, Batch) {
  const b = new Batch(),
    grid = 2304 / 330,
    levels = new Map()
  function surface(x, z) {
    const i = Math.floor(x / grid),
      j = Math.floor(z / grid)
    const u = x / grid - i,
      v = z / grid - j
    function h(a, c) {
      const k = a * 400 + c
      if (!levels.has(k)) levels.set(k, height(a * grid, c * grid))
      return levels.get(k)
    }
    return u + v <= 1
      ? h(i, j) * (1 - u - v) + u * h(i + 1, j) + v * h(i, j + 1)
      : h(i + 1, j + 1) * (u + v - 1) + (1 - u) * h(i, j + 1) + (1 - v) * h(i + 1, j)
  }
  let seed = 1928
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const network = routes(),
    junctions = []
  for (const path of network.slice(2))
    for (let j = 1; j < path.length; j++) {
      const [x, z] = path[j - 1],
        dx = path[j][0] - x,
        dz = path[j][1] - z
      const n = Math.ceil(Math.hypot(dx, dz) / 5)
      for (let k = 0; k <= n; k++) junctions.push([x + (dx * k) / n, z + (dz * k) / n])
    }
  const closed = (x, z) =>
    bridges.some((a) => Math.abs(a - z) < 21) ||
    (x < 70 && x > -245 && Math.abs(z - seraZ(x)) < 24) ||
    (Math.abs(z - 17) < 34 && Math.abs(x + 59) < 30) ||
    fields.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (p.r + 14) ** 2) ||
    junctions.some(([a, c]) => (x - a) ** 2 + (z - c) ** 2 < 13 ** 2)

  const talus = new T.IcosahedronGeometry(1, 0)
  function bank(p) {
    if (rnd() > 0.21) return
    const size = 0.24 + rnd() * 0.91
    const n = 3 + Math.floor(4 * rnd())
    for (let i = 0; i < n; i++) {
      const w = size * (i ? 0.2 + 0.48 * rnd() : 1)
      const off = 2.25 + rnd() * 2.4,
        along = (rnd() - 0.5) * 5
      const x = p.x + p.dx * off + p.dz * along,
        z = p.z + p.dz * off - p.dx * along
      if (closed(x, z) || Number.isFinite(clearance(x, z))) continue
      const y = surface(x, z)
      const hue = new T.Color(0x51584f).lerp(new T.Color(0x948f7b), rnd())
      b.add(talus, hue, x, y - 0.08 * w, z, w, w * (0.44 + rnd() * 0.51), w * 0.77, [
        rnd(),
        rnd() * 6,
        rnd() * 0.6,
      ])
    }
  }

  // Profile of a folded W beam. Adjacent spans share their end sections,
  // including the rolled-down terminals at the ends of each exposed bend.
  const folds = [
    [0.54, 0.025],
    [0.61, 0.132],
    [0.72, 0.048],
    [0.81, 0.142],
    [0.91, 0.032],
    [0.92, -0.05],
  ]
  const finish = [0x535e63, 0x9fa9a7, 0x6a777e, 0xb9c1bc, 0xd2d4ca]
  function rail(p, q, start, end) {
    const corner = (v, i, tip) => {
      const [y, r] = folds[i]
      return [v.x - r * v.dx, v.y + (tip ? y * 0.22 : y), v.z - r * v.dz]
    }
    for (let i = 0; i < folds.length - 1; i++) {
      const l = corner(p, i, start),
        r = corner(q, i, end),
        u = corner(p, i + 1, start),
        v = corner(q, i + 1, end)
      b.tri(l, r, u, finish[i])
      b.tri(r, v, u, finish[i])
    }
  }
  for (const path of network.slice(0, 2))
    for (const sign of [-1, 1]) {
      const samples = []
      for (let i = 1; i < path.length; i++) {
        const [x0, z0] = path[i - 1],
          [x1, z1] = path[i]
        const tangent = (j) => {
          const a = path[Math.max(j - 1, 0)],
            c = path[Math.min(j + 1, path.length - 1)]
          return Math.atan2(c[0] - a[0], c[1] - a[1])
        }
        const a = tangent(i - 1),
          turn = tangent(i) - a
        for (let k = 0; k < 3; k++) {
          const t = k / 3,
            angle = a + turn * t,
            dx = sign * Math.cos(angle),
            dz = -sign * Math.sin(angle)
          const x = x0 + (x1 - x0) * t + 4.47 * dx,
            z = z0 + (z1 - z0) * t + 4.47 * dz,
            y = surface(x, z)
          const safe = !closed(x, z) && !Number.isFinite(clearance(x, z)) && y > 10
          const drop = y - surface(x + 10 * dx, z + 10 * dz)
          samples.push({
            x,
            y,
            z,
            dx,
            dz,
            rot: [0, angle, 0],
            safe,
            exposed: safe && (drop > 1.28 || (-sign * turn > 0.047 && drop > -0.45)),
          })
        }
      }
      // Leave a continuous run through short dips, with a clear gap at
      // switchbacks, bridge approaches and every landing or rescue field.
      for (let i = 0; i < samples.length; i++) {
        const p = samples[i]
        p.guard = p.safe && samples.slice(Math.max(0, i - 3), i + 4).filter((q) => q.exposed).length >= 2
      }
      for (let i = 0; i < samples.length; ) {
        if (!samples[i].guard) { i++; continue }
        const start = i
        while (samples[i]?.guard) i++
        if (i - start < 5) for (let j = start; j < i; j++) samples[j].guard = false
      }
      for (let i = 0; i < samples.length; i++) {
        const p = samples[i],
          q = samples[i + 1],
          r = samples[i - 1]
        if (!p.safe) continue
        const { x, y, z, rot } = p
        if (p.guard && (r?.guard || q?.guard)) {
          if (q?.guard) rail(p, q, !r?.guard, !samples[i + 2]?.guard)
          if (r?.guard && q?.guard) {
            b.box(0x606865, x + p.dx * 0.116, y + 0.26, z + p.dz * 0.116, 0.14, 1.28, 0.19, rot)
            if (i % 4 === 0) {
              b.box(0x303738, x, y + 0.99, z, 0.21, 0.2, 0.085, rot)
              b.box(0xffad36, x, y + 1, z, 0.172, 0.115, 0.099, rot)
            }
          }
        } else if (i % 5 === 0) {
          b.box(0xdddcd0, x, y + 0.46, z, 0.205, 1.52, 0.14, rot)
          b.box(0x242928, x, y + 0.96, z, 0.214, 0.377, 0.155, rot)
          b.box(sign === 1 ? 0xff7529 : 0xffedbb, x, y + 0.963, z, 0.142, 0.183, 0.166, rot)
          b.box(0x646761, x, y + 0.03, z, 0.295, 0.215, 0.26, rot)
        }
        bank(p)
      }
    }
  const mesh = b.finish(scene, true)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.material.side = T.DoubleSide
  mesh.material.shininess = 14
  mesh.material.specular.setHex(0x292927)
  return mesh
}

