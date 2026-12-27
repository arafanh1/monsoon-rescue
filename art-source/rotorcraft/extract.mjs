import {MeshoptDecoder as decoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import fs from 'node:fs'
await decoder.ready
const raw=fs.readFileSync(new URL('./Menu.glb',import.meta.url)),end=20+raw.readUInt32LE(12),g=JSON.parse(raw.subarray(20,end)),data=raw.subarray(end+8)
for(const [i,v] of g.bufferViews.entries()){
const e=v.extensions?.EXT_meshopt_compression
let out
if(e){
 out=new Uint8Array(v.byteLength)
 decoder.decodeGltfBuffer(out,e.count,e.byteStride,data.subarray(e.byteOffset,e.byteOffset+e.byteLength),e.mode,e.filter)
}else out=data.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength)
fs.writeFileSync(new URL('./g'+i,import.meta.url),out)
console.log(i,out.length,e?.byteStride)
}