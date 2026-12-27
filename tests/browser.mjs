// Use a private, ephemeral test page. The shipped client has no automation hooks.
// Give the test real keyboard handlers and simulated elapsed time between render samples.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const origin = process.env.GAME_URL || 'http://127.0.0.1:4388/'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 400))
})
page.on('pageerror', (e) => errors.push(e.stack))
page.on('response', (r) => {
  if (r.status() >= 400) errors.push([r.status(), r.url()])
})
const probe = `
globalThis.runTest=(action)=>{
 const assert=(v,x)=>{if(!v)throw Error(x+' '+JSON.stringify(f))}
 const dispatch=(code,on)=>window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,bubbles:true}))
 const advance=(secs,...codes)=>{
  for(let k of codes)dispatch(k,true)
  for(let i=0;i<Math.round(secs*60);i++)step(f,keys,1/60)
  for(let k of codes)dispatch(k,false)
  assert(!f.fail,f.fail)
 }
 const fly=p=>{
  const cruise=f.index===2?245:f.index===3?175:135
  while(f.y<cruise&&f.time<350)advance(.2,'ShiftLeft')
  for(let i=0;i<1200&&dist(f,p)>15;i++){
   let turn=angle(bearing(f,p)-f.yaw)
   const c=[]
   if(Math.abs(turn)>.05)c.push(turn>0?'KeyD':'KeyA')
   if(Math.abs(turn)<.2)c.push('KeyW')
   advance(1/15,...c)
  }
  advance(1);assert(dist(f,p)<21,'Approach')
 }
 if(f.apron && ['site','fail','controls'].includes(action)){
  if(f.dispatch)advance(.05,'Enter')
  advance(.2,'KeyE');assert(!f.apron.enter,'Range')
  advance(.2,'KeyA');assert(f.apron.z> -1,'Walk left')
  advance(.2,'KeyD');advance(4,'KeyW')
  assert(f.apron.distance<.1,'Reached door')
  advance(.3,'KeyE');assert(f.apron.enter>0,'Board')
  advance(3.6);assert(!f.apron,'Seat')
 }
 if(action==='controls'){
  advance(.25,'Space');assert(f.landed,'Space unbound')
  advance(2,'ShiftLeft');assert(f.agl>20,'Lift')
  const yaw=f.yaw
  advance(.4,'KeyA');assert(f.yaw<yaw,'Turn left')
  advance(.4,'KeyD');assert(Math.abs(f.yaw-yaw)<.02,'Turn right')
  advance(.4,'ArrowLeft');assert(f.bank>0&&f.vx<0,'Left roll')
  advance(.7,'ArrowRight');assert(f.bank<0&&f.vx>0,'Right roll')
  advance(.4,'ArrowUp');assert(f.pitch<0&&f.vz<0,'Forward pitch')
  advance(.7,'ArrowDown');assert(f.pitch>0&&f.vz>0,'Back pitch')
  advance(.7,'KeyW');assert(f.vz<0,'Forward')
  advance(1,'KeyS');assert(f.vz>0,'Reverse')
 }
 if(action==='site'){
  fly(target(f));if(f.stage==='search'){assert(!f.ready,'Search gate');dispatch('KeyT',true);dispatch('KeyT',false);advance(.4);assert(f.thermal&&f.stage==='site','Thermal');fly(target(f))}
  advance(.3,'KeyE');assert(f.progress===0,'Hover height gate')
  for(let i=0;f.agl>22&&i<270;i++)advance(.1,'Space')
  advance(.5);assert(f.ready,'Zone')
  advance(1.17,'KeyE');assert(f.progress>0 && f.cinematic,'Cable');advance(2.68)
 }
 if(action==='return'){
  advance(3.7);assert(f.stage==='home','Home leg')
  fly(home)
  for(let i=0;!f.landed&&i<300;i++)advance(.1,'Space')
  assert(f.arrival?.kind==='base','Touchdown');advance(5.1)
  assert(f.stage==='won','Landing')
 }
 if(action==='fail'){
  advance(1.8,'ShiftLeft')
  dispatch('KeyW',true);dispatch('Space',true)
  for(let i=0;i<500&&!f.fail;i++)step(f,keys,1/60)
  assert(f.fail,'Crash')
 }
 if(action==='state')return {stage:f.stage,thermal:f.thermal,mode,clock:f.clock,wp:!!f.waypoint,audio:Object.keys(sound.channels),best:stored.best}
 if(f.fail||f.stage==='won')finish()
 else paint()
 return [f.stage,f.index,mode,f.time]
}
`
await page.route('**/src/app.js', async (route) => {
  const res = await route.fetch()
  await route.fulfill({ response: res, body: (await res.text()) + probe })
})
const click = async (a) =>
  page
    .locator('[data-act="' + a + '"]')
    .first()
    .click({ timeout: 20000 })
const ready = async () => page.waitForSelector('body[data-mode=flight]', { timeout: 33000 })
const run = (a) => page.evaluate((k) => window.runTest(k), a)
const snap = async (n) => {
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/' + n + '.jpg', quality: 87 })
}
try {
  await page.goto(origin)
  await click('controls')
  await click('back')
  await click('sound')
  await click('sound')
  await click('board')
  assert(await page.locator('[data-act=select-5]').isEnabled())
  assert.equal(await page.locator('[data-act=graphics]').count(), 0)
  await click('fly')
  await ready()
  console.log(await run('controls'))
  await page.keyboard.press('m')
  const t = await run('state')
  await page.waitForTimeout(250)
  assert.equal((await run('state')).clock, t.clock)
  await page.keyboard.press('m')
  await page.keyboard.press('t')
  assert((await run('state')).thermal)
  await page.keyboard.press('Escape')
  assert.equal((await run('state')).mode, 'pause')
  const motion = page.locator('[data-act=motion]')
  assert(await motion.isEnabled())
  const initial = await motion.getAttribute('aria-pressed')
  await click('motion')
  assert.notEqual(await motion.getAttribute('aria-pressed'), initial)
  await click('motion')
  assert.equal(await motion.getAttribute('aria-pressed'), initial)
  await click('controls')
  await click('back')
  await page.keyboard.press('Escape')
  await page.keyboard.press('r')
  await ready()
  assert.equal((await run('state')).thermal, false)
  console.log('impact', await run('fail'))
  assert.equal((await run('state')).mode, 'results')
  await click('restart')
  await ready()
  await page.keyboard.press('Escape')
  await click('board')
  for (const i of [3, 1, 0, 4, 2]) {
    await click('select-' + i)
    await click('fly')
    await ready()
    console.log('approach', await run('site'))
    await snap('site' + i)
    console.log('return', await run('return'))
    await snap('won' + i)
    await click('board')
  }
  await click('select-5')
  await click('fly')
  await ready()
  await page.keyboard.press('Enter')
  await page.keyboard.press('m')
  await page.locator('#chart').click({ position: { x: 158, y: 181 } })
  await page.keyboard.press('m')
  const state = await run('state')
  console.log(state)
  assert(state.wp)
  assert.equal(Object.keys(state.best).length, 5)
  assert.deepEqual(state.audio.sort(), ['rain','rotor'])
  await page.reload()
  await click('board')
  assert(await page.locator('[data-act=select-5]').isEnabled())
} finally {
  await browser.close()
  console.log('browser errors', errors)
  assert.deepEqual(errors, [])
}
