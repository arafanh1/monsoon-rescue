import { person } from '../dist/src/survivors.js'
import * as THREE from '../dist/src/three.module.min.js'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
const parent = new THREE.Scene(),
  hiker = person(parent),
  mesh = hiker.children[0],
  p = new THREE.Vector3()
assert.equal(mesh.isSkinnedMesh, true)
assert.equal(mesh.geometry.attributes.skinIndex.count, mesh.geometry.attributes.position.count)
const boots = [],
  hands = []
for (let i = 0; i < mesh.geometry.attributes.skinIndex.count; i++) {
  const name = mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)].name
  if (name.startsWith('boot') && mesh.geometry.attributes.position.getY(i) == 0) boots.push(i)
  if (name.startsWith('forearm')) hands.push(i)
}
const animate = (args) => {
  hiker.userData.animate(args)
  parent.updateMatrixWorld(true)
  mesh.skeleton.update()
}
let maxErr = 0,
  peak = 0
for (let i = 0; i < 360; i++) {
  animate({ t: i / 60, index: i % 4, walking: true })
  const heels = boots.map((n) => mesh.getVertexPosition(n, p).y)
  maxErr = Math.max(maxErr, Math.abs(Math.min(...heels)))
  peak = Math.max(peak, Math.max(...heels))
}
assert(maxErr < 0.0001)
assert(peak > 0.09)
let wave = 0
for (let i = 0; i < 120; i++) {
  animate({ t: i / 60, index: i % 4 })
  wave = Math.max(wave, ...hands.map((n) => mesh.getVertexPosition(n, p).y))
}
assert(wave > 2)
animate({ hoisted: true, thermal: true })
assert(mesh.material.emissive.r > 0.95)
mesh.computeBoundingBox()
const hook = mesh.boundingBox.max.y
assert(hook > 2.12)
animate({ walking: true })
assert.equal(mesh.material.emissive.r, 0)
for (const a of Object.values(mesh.geometry.attributes)) assert(a.array.every(Number.isFinite))
const obj2 = person(parent)
obj2.userData.animate({ thermal: true })
assert.equal(obj2.children[0].geometry, mesh.geometry)
assert.equal(mesh.material.emissive.r, 0)
console.log({
  maxContactErrorMetres: maxErr,
  peak,
  highestWave: wave,
  hook,
  triangles: mesh.geometry.index.count / 3,
  verts: mesh.geometry.attributes.position.count,
  gzipBytes: gzipSync(readFileSync(new URL('../dist/src/survivors.js', import.meta.url))).length,
})
let grabError = 0
for (let i = 0; i < 120; i++) {
  animate({ hoisted: true, t: i / 24 })
  for (const side of [-1, 1]) {
    const arm = mesh.skeleton.getBoneByName(side < 0 ? 'forearmL' : 'forearmR')
    const hand = arm.localToWorld(p.set(side * 0.005, -0.335, 0.015))
    grabError = Math.max(grabError, hand.distanceTo(new THREE.Vector3(side * 0.213, 1.45, 0.138)))
  }
}
console.log('Largest palm-to-strap distance in metres', grabError)
assert(grabError < 0.055)
