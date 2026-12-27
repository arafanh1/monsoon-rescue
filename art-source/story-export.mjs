// Run from monsoon-rescue with the original Tripo GLB path and its model name.
// Dependencies: three 0.180, ffmpeg with WebP. Retains the source UVs and tangent signs.
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {Box3,Vector3,Matrix3} from 'three'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
const raw=fs.readFileSync(process.argv[2]), model=process.argv[3]
if (!['rover','massif','mira','bank','handset'].includes(model))throw Error('Expected rover, massif, mira, bank or handset')
const end=20+raw.readUInt32LE(12),g=JSON.parse(raw.subarray(20,end)),data=raw.subarray(end+8)
const pbr=g.materials[0].pbrMetallicRoughness
console.log('source',JSON.stringify(g.nodes).slice(0,330),g.extensionsUsed)
for(const [texture,suffix,width,quality] of [[pbr.baseColorTexture,'',model==='rover'?4096:model==='handset'?1024:2048,89],[pbr.metallicRoughnessTexture,'r',512,78],[g.materials[0].normalTexture,'n',model==='rover'?2048:model==='handset'?512:1024,83]]){
 const v=g.bufferViews[g.images[g.textures[texture.index].source].bufferView],at=v.byteOffset||0
 console.log('source image',execFileSync('ffprobe',['-loglevel','error','-show_entries','stream=width,height','-of','csv=p=0','pipe:0'],{input:data.subarray(at,at+v.byteLength)}).toString().trim());const dest='dist/assets/'+model+suffix+'.webp'
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i','pipe:0','-vf','scale='+width+':-1:flags=lanczos','-frames:v','1','-c:v','libwebp','-quality',String(quality),dest],{input:data.subarray(at,at+v.byteLength)})
 console.log(dest,fs.statSync(dest).size)
}
g.materials=g.materials.map(()=>({}));g.textures=[];g.images=[]
const meta=Buffer.from(JSON.stringify(g).padEnd(end-20,' '))
if(meta.length!==end-20)throw Error('header')
meta.copy(raw,20)
await MeshoptDecoder.ready
const modelData=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),'')
const root=modelData.scene;root.updateMatrixWorld()
const meshes=[];root.traverse(m=>{if(m.isMesh)meshes.push(m)})
if(meshes.length!==1)throw Error('unexpected meshes '+meshes.length)
const mesh=meshes[0],geo=mesh.geometry
const attr=geo.attributes
const vs=attr.position.count,n=geo.index.count
if(!attr.tangent)geo.computeTangents()
const box=new Box3().setFromObject(mesh,true),mid=box.getCenter(new Vector3()),size=box.getSize(new Vector3())
console.log(model,vs,n/3,'size',size.toArray())
const pos=new Int16Array(3*vs),normal=new Int8Array(3*vs),tan=new Int8Array(4*vs),uv=new Uint16Array(2*vs),ix=new (vs<=65535?Uint16Array:Uint32Array)(geo.index.array)
const normalMatrix=new Matrix3().getNormalMatrix(mesh.matrixWorld)
const v=new Vector3()
for(let i=0;i<vs;i++){
 v.fromBufferAttribute(attr.position,i).applyMatrix4(mesh.matrixWorld).sub(mid).divideScalar(size.y)
 v.y+=.5
 pos.set(v.toArray().map(c=>Math.round(c*(model==='bank'?2048:8192))),i*3)
 v.fromBufferAttribute(attr.normal,i).applyNormalMatrix(normalMatrix)
 normal.set(v.toArray().map(c=>Math.round(c*127)),i*3)
 v.fromBufferAttribute(attr.tangent,i).transformDirection(mesh.matrixWorld)
 tan.set([...v.toArray(),attr.tangent.getW(i)].map(c=>Math.round(c*127)),i*4)
 uv.set([attr.uv.getX(i),attr.uv.getY(i)].map(c=>Math.round(Math.max(0,Math.min(1,c))*65535)),i*2)
}
const out=[],push=a=>out.push(Buffer.from(a.buffer))
push(new Uint32Array([vs,n]));push(pos);push(normal);push(tan);if(vs%2)push(new Uint8Array(1))
push(uv);if((vs*17+vs%2)%4)push(new Uint16Array(1))
push(ix)
fs.writeFileSync('dist/assets/'+model+'.bin',Buffer.concat(out))
