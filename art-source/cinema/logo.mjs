import fs from 'node:fs'
import {chromium} from 'playwright-core'
const b=await chromium.launch({channel:'chrome'})
const file=n=>new URL(n,import.meta.url)
try{
 const p=await b.newPage()
 p.on('console',x=>{if(x.type()==='error')console.log(x.text().slice(-240))})
 await p.route('**/studio',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}))
 await p.goto('http://127.0.0.1:4388/studio')
 await p.evaluate(async letters=>{
 const T=await import('/src/three.module.min.js')
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(16,2.25,1,50000)
 const r=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
 r.setSize(1800,800)
 const mark=new T.Group();scene.add(mark)
 const time={value:0}
 for(const [word,top] of [['MONSOON',true],['RESCUE',false]]){
 const g=new T.Group()
 let left=0
 const mat=new T.ShaderMaterial({uniforms:{title:{value:top?1:0},t:time},
 vertexShader:`varying vec3 n;varying vec3 pos;void main(){n=normalMatrix*normal;pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
 fragmentShader:`uniform float t,title; varying vec3 n,pos;
 float rnd(vec2 p){return fract(sin(dot(floor(p),vec2(43.641,19.8123)))*4375.157);}
 void main(){
 vec3 N=normalize(n);
 float z=smoothstep(.82,1.,N.z);
 float edge=dot(N,normalize(vec3(-.58,.86,.37)));
 float h=clamp(.5+pos.y/1700.,0.,1.);
 float noise=(rnd(pos.xy*.5)-.5)*.073+(rnd(pos.xy*vec2(.014,1.))-.5)*.051;
 float sheen=exp(-pow(abs((pos.x-pos.y*.42)/730.-t),2.));
 vec3 metal=mix(vec3(.71,.805,.834),vec3(1.,.995,.925),smoothstep(.47,.94,h));
 vec3 ember=mix(vec3(.835,.165,.037),vec3(1.,.517,.19),smoothstep(-.12,.56,h));
 vec3 c=mix(ember,metal,title);
 vec3 bevel=c*(.34+.47*edge)+pow(max(0.,edge),3.)*.55;
 c=mix(bevel,c*(.97+.08*sheen),z);
 c+=noise+sheen*vec3(.13,.12,.09)+pow(max(0.,edge),9.)*.3;
 gl_FragColor=vec4(c,1.);}`})
 for(const l of word){
  const [w,curves]=letters[l],path=new T.ShapePath()
  for(const [cmd,...args] of curves)path[cmd](...args)
  const geo=new T.ExtrudeGeometry(path.toShapes(false),{depth:93,bevelEnabled:true,bevelThickness:12,bevelSize:10,bevelSegments:3,curveSegments:12})
  const mesh=new T.Mesh(geo,mat);mesh.position.x=left;g.add(mesh);left+=w+(top?12:38)
 }
 const box=new T.Box3().setFromObject(g),scale=3530/(box.max.x-box.min.x)
 g.scale.set(scale,top?1.055:1.14,1)
 g.position.x=-.5*(box.min.x+box.max.x)*scale
 g.position.y=top?42:-788
 g.position.z=-63
 mark.add(g)
 }
 mark.matrixAutoUpdate=false
 window.logo=(u)=>{
 mark.matrix.makeShear(0,0,.115,0,0,0)
 mark.matrix.premultiply(new T.Matrix4().makeRotationY(-.058-(1-u)**3*.51))
 mark.matrix.premultiply(new T.Matrix4().makeRotationX(.064))
 mark.matrixWorldNeedsUpdate=true
 cam.position.z=6380+220*(1-u)+1000*(1-u)**4
 time.value=u*8-4
 r.render(scene,cam)
 return r.domElement.toDataURL('image/png').split(',')[1]
 }
 },JSON.parse(fs.readFileSync(file('glyphs.json'))))
 fs.mkdirSync(file('titles/'),{recursive:true})
 const still=await p.evaluate(()=>logo(.85))
 fs.writeFileSync(file('logo.png'),Buffer.from(still,'base64'))
 if(process.argv.includes('--full'))for(let j=0;j<108;j++){
 const v=await p.evaluate(j=>logo(j/107),j)
 fs.writeFileSync(file('titles/'+String(j).padStart(3,'0')+'.png'),Buffer.from(v,'base64'))
 }
}finally{await b.close()}
