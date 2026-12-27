import fs from 'node:fs'
import path from 'node:path'
import {chromium} from 'playwright-core'
const preview=!process.argv.includes('--full'), W=preview?640:1920,H=W*9/16
const dir=path.resolve('build/'+(preview?'preview':'frames'))
fs.mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling']})
const plan=[['hero',0,102],['lift',102,72],['run',174,78],['hoist',252,96],['river',348,66],['storm',414,66],['sweep',480,120]]
try{
for(const type of ['flight','car','story']){
 const page=await browser.newPage({viewport:{width:W,height:H}})
 page.on('pageerror',e=>console.log(e.message))
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,170))})
 await page.route('**/movie',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body style="margin:0"><canvas id="world"></canvas></body>'}))
 await page.route('**/src/scene.js',rt=>{
 let body=fs.readFileSync('dist/src/scene.js','utf8')
 .replace('renderer.setPixelRatio(scale * ratio)','renderer.setPixelRatio(1)')
 .replace('update(f, camera, cable)','window.direct?.(camera,heli,ring,cable); update(f, camera, cable)')
 return rt.fulfill({contentType:'text/javascript',body})})
 await page.route('**/src/prologue.js',rt=>rt.fulfill({contentType:'text/javascript',body:fs.readFileSync('dist/src/prologue.js','utf8')
 .replace('  function render(dt){','window.driveShot=u=>{Object.assign(a,{t:1+u*2.6,s:70+u*62,speed:24,clock:10+u*2.6,side:1.42});render(1/30)};function render(dt){')
 .replace('    crew(a,camera)','    const u=(s-70)/62; look(vec(s-7.4+u*1.5,side-1.6+u*2.4,1.03+u*1.84),vec(s+2,side,1.06));camera.fov=44;camera.setViewOffset(innerWidth,innerHeight,-.135*innerWidth,0,innerWidth,innerHeight);crew(a,camera)')}))
 await page.goto('http://127.0.0.1:4388/movie')
 await page.evaluate(async type=>{
 const canvas=document.querySelector('canvas')
 const T=await import('/src/three.module.min.js')
 let render
 if(type==='flight'){
 const {loadWorld,openDevice}=await import('/src/startup.js')
 const {createFlight,height,weather}=await import('/src/flight.js')
 const f=createFlight(0)
 const env=await loadWorld(canvas,openDevice(canvas),f,()=>{},()=>{})
 render=(id,u,s)=>{
 let x=-162,z=388-80*u,y=height(-162,370)+74+u*5,yaw=-.13,pitch=-.08,bank=-.035,progress=0,seed=.35
 if(id==='lift'){x=-165;z=545;y=39+.6+7*u*u;pitch=bank=yaw=0;seed=.95}
 if(id==='hoist'){x=-205;z=100;y=64;pitch=bank=yaw=0;progress=.55+.35*u;seed=.95}
 if(id==='sweep'){x=-180-24*u;z=370-122*u;y=118+15*u;yaw=-.16;bank=.08;seed=.1}
 let clock=9+s
 Object.assign(f,{x,y,z,yaw,pitch,bank,progress,clock,agl:y-height(x,z),speed:22,weather:weather(0,seed,clock),launched:true,landed:false,stage:'site',cinematic:id==='hoist'})
 window.direct=(c,h,ring,cable)=>{
 ring.visible=false
 if(id==='hoist'){c.setViewOffset(innerWidth,innerHeight,-.16*innerWidth,0,innerWidth,innerHeight);return}
 c.clearViewOffset()
 const pos=(a,b,d,tx,ty,tz,fov)=>{c.position.set(x+a,y+b,z+d);c.lookAt(x+tx,y+ty,z+tz);c.fov=fov;c.updateProjectionMatrix()}
 if(id==='hero')pos(18.8-2.8*u,3.2+1.3*u,-11+13*u,-.6,1.6,.9,37)
 if(id==='lift')pos(-9.3+3.3*u,1.2-3*u,-10.5,0,1.75,-.85,37)
 if(id==='sweep')pos(6-8*u,3.25+2.85*u,13+6*u,0,2,-1.2,44)
 c.setViewOffset(innerWidth,innerHeight,-(id==='hero'?.235:.17)*innerWidth,0,innerWidth,innerHeight)
 }
 env.render({...f})
 }
 }else if(type==='car'){
 const {makeStory}=await import('/src/prologue.js')
 await makeStory(canvas,{},()=>{},()=>{},{mode:'car',tour:'cruise'})
 render=(id,u)=>driveShot(u)
 }else{
 const {createMemories}=await import('/src/recall.js')
 const {portrait}=await import('/src/portrait.js')
 const shot=await createMemories()
 const r=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
 r.setSize(innerWidth,innerHeight,false)
 r.shadowMap.enabled=true
 r.shadowMap.type=T.PCFSoftShadowMap
 const c=new T.PerspectiveCamera(43,16/9,.05,500),lens=portrait(r)
 render=(id,u,s)=>{
 const phase=id==='river'?'river':'village',t=id==='river'?10.55+s*.76:4.9+s*1.45
 lens.render(shot(phase,t,c),c,phase,t)
 }
 }
 window.getShot=([id,u,s,warm])=>{
 if(warm)for(let j=0;j<7;j++)render(id,u,s)
 render(id,u,s)
 if(canvas.width!==innerWidth)throw Error('Width '+canvas.width)
 return canvas.toDataURL('image/jpeg',.964).split(',')[1]
 }
 },type)
 for(const [id,start,n] of plan){
 if((id==='run'?'car':['river','storm'].includes(id)?'story':'flight')!==type)continue
 if(process.env.ONLY&&!process.env.ONLY.includes(id))continue
 for(const i of preview?[0,Math.floor(n/2),n-1]:Array.from({length:n},(_,j)=>j)){
 const bytes=await page.evaluate(v=>getShot(v),[id,i/(n-1),i/30,i===0])
 fs.writeFileSync(path.join(dir,(preview?id+i:String(start+i).padStart(4,'0'))+'.jpg'),Buffer.from(bytes,'base64'))
 }
 console.log(id,n)
 }
 await page.close()
}
}finally{await browser.close()}
