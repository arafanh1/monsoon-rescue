import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import fs from 'node:fs'
await MeshoptDecoder.ready
const b = fs.readFileSync('crew.glb'),
  n = b.readUInt32LE(12),
  o = JSON.parse(b.subarray(20, 20 + n)),
  raw = b.subarray(n + 28)
let bins = [],
  len = 0
for (const v of o.bufferViews) {
  const ext = v.extensions?.EXT_meshopt_compression
  let bin
  if (ext) {
    bin = Buffer.alloc(v.byteLength)
    MeshoptDecoder.decodeGltfBuffer(
      bin,
      ext.count,
      ext.byteStride,
      raw.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength),
      ext.mode,
      ext.filter,
    )
  } else bin = raw.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)
  delete v.extensions
  v.buffer = 0
  v.byteOffset = len
  const pad = Buffer.alloc((4 - (bin.length % 4)) % 4)
  bins.push(bin, pad)
  len += bin.length + pad.length
}
delete o.extensionsRequired
delete o.extensionsUsed
o.buffers = [{ byteLength: len, uri: 'crew.bin' }]
fs.writeFileSync('crew.bin', Buffer.concat(bins))
fs.writeFileSync('crew.gltf', JSON.stringify(o))
for (const [i, im] of o.images.entries()) fs.writeFileSync('map' + i + '.jpg', bins[im.bufferView * 2])
const ar = new Float32Array(bins[6].buffer, bins[6].byteOffset, bins[6].length / 4)
for (let h = 0; h < 1; h += 0.05) {
  let x = [],
    z = []
  for (let i = 0; i < ar.length; i += 3)
    if (ar[i + 1] >= h && ar[i + 1] < h + 0.05) {
      x.push(ar[i])
      z.push(ar[i + 2])
    }
  console.log(
    h.toFixed(2),
    ...[Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z)].map((v) => v.toFixed(3)),
  )
}
