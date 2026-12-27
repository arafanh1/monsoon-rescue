import { chromium } from 'playwright-core'
import fs from 'node:fs'
const paced = process.argv.includes('--paced')
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
})
const width = 1600
const page = await b.newPage({ viewport: { width, height: (width * 9) / 16 } })
const errors = []
// Count full-resolution R8 terrain uploads without forcing GPU readbacks.
await page.addInitScript(()=>{
  window.scans=0
  const proto=WebGL2RenderingContext.prototype
  const upload=proto.texSubImage2D
  proto.texSubImage2D=function(...a){
    const large=a[4]===8192 && a[5]===8192
    const ret=upload.apply(this,a)
    if(large) window.scans++
    return ret
  }
})
page.on('pageerror', (e) => errors.push(e.stack))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 300))
})
await page.route('**/src/app.js', async (route) => {
  const r = await route.fetch()
  const code = await r.text()
  const hook = `
 globalThis.check=async(paced)=>{
  // The accelerated pass submits three 1/60 s simulation steps per frame.
  // The paced pass draws at display cadence and repeats the same key schedule.
  const delays=[],points=[]
  const next=()=>new Promise(requestAnimationFrame)
  let ticks=0, lastHud=0, lastAudio=0
  let start=await next(), last=start
  function draw(t) {
    env.render(f)
    if(!paced || t-lastHud>=49){hud();lastHud=t}
    if(!paced || t-lastAudio>=70){sound.update('flight',f);lastAudio=t}
  }
  async function tick(codes=[]){
    const pressed=new Set(codes)
    if(!paced){
      for(let i=0;i<3;i++) {step(f,pressed,1/60);ticks++}
      draw(last)
      const t=await next()
      log(t)
    } else {
      const stop=ticks+3
      while(ticks<stop){
        if(ticks>=Math.floor((last-start)*.06)){
          draw(last)
          log(await next())
        }
        const goal=Math.min(stop,Math.floor((last-start)*.06))
        while(ticks<goal) {step(f,pressed,1/60);ticks++}
      }
    }
    if(f.fail)throw Error(f.fail)
  }
  function log(t){
    delays.push(t-last)
    points.push([ticks,t-last,f.stage,f.z,env.info.render.triangles,env.info.render.calls])
    last=t
  }
  const run=async(n,k=[],labels={})=>{for(let i=0;i<n;i++)await tick(k,0,labels[i])}
  const fly=async(labels={})=>{
   let p=target(f)
   for(let i=0;i<750&&dist(f,p)>14;i++){
    let a=angle(bearing(f,p)-f.yaw),cmd=[]
    if(Math.abs(a)>.055)cmd.push(a>0?'KeyD':'KeyA')
    if(Math.abs(a)<.15)cmd.push('KeyW')
    await tick(cmd,0,labels[i])
   }
   await run(18)
  }
  if(f.dispatch)await run(171,[])
  await run(82,['KeyW'],{3:'walk'})
  await run(80,['KeyE'],{19:'climb',53:'cockpit'})
  await run(90,['ShiftLeft'],{20:'base'})
  await fly({25:'1-1',40:'1-2',55:'1-3',70:'1-4',180:'app1',220:'app2'})
  while(f.agl>20&&ticks<3300)await tick(['Space'])
  await run(14)
  await run(150,['KeyE'],{0:'ring',37:'2-1',74:'2-2',97:'2-3',124:'2-4',143:'snap',149:'after'})
  if(f.stage!=='home')throw Error('rescue: '+f.stage)
  await run(50,['ShiftLeft'])
  await fly({12:'bank',39:'turn',130:'inbound'})
  for(let i=0;i<400&&!f.landed;i++)await tick(['Space'],0,i===110?'land':null)
  if(f.arrival)await run(102)
  return {stage:f.stage,ticks,damage:f.damage,delays,points}
 }`
  const replacement = code.replace(/requestAnimationFrame\(frame\)\s*$/, '') + hook
  await route.fulfill({ response: r, body: replacement })
})
try {
  await page.goto('http://127.0.0.1:4388/')
  for (let a of ['board', 'fly']) await page.locator('[data-act=' + a + ']').click({ timeout: 30000 })
  await page.waitForSelector('#hud', { timeout: 33000 })
  await page.waitForTimeout(1700)
  const result = await page.evaluate((v) => check(v), paced)
  const times = result.delays.sort((a, b) => a - b)
  const [p50, p95, p99, max] = [0.5, 0.95, 0.99, 1].map((p) =>
    Number(times[Math.round((times.length - 1) * p)].toFixed(3)),
  )
  const over = times.filter((x) => x > 16.7).length
  console.log('8K uploads',await page.evaluate(()=>window.scans))
  const gpu = await page.evaluate(() => {
    const gl = document.querySelector('#world').getContext('webgl2')
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'private'
  })
  console.log(
    JSON.stringify({
      gpu,
      paced,
      stage: result.stage,
      damage: result.damage,
      ticks: result.ticks,
      samples: times.length,
      p50,
      p95,
      p99,
      max,
      over,
      errors,
    }),
  )
  if (process.env.FRAME_LOG) fs.writeFileSync(process.env.FRAME_LOG, JSON.stringify(result.points))
  if (errors.length || result.stage !== 'won' || result.damage !== 0) throw Error('Replay failed')
} finally {
  await b.close()
}
