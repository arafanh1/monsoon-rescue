// Exercise real menu focus, keyboard capture and persistence without booting WebGL.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({channel:'chrome',headless:true})
try {
  const page = await browser.newPage({viewport:{width:1280,height:720}})
  page.setDefaultTimeout(5500)
  const errors = []
  page.on('pageerror',error=>errors.push(error.message))
  const tap = selector=>page.locator(selector).click()
  const read = selector=>page.locator(selector).textContent()
  const open = ()=>tap('[data-act=settings]')
  const keys = ()=>tap('[aria-controls=keysPanel]')
  const change = async (action,physical) => {
    await tap('[data-key='+action+']')
    await page.keyboard.press(physical)
  }
  const shot = async label=>{
    if (process.env.SHOTS) await page.screenshot({path:process.env.SHOTS+'/settings-'+label+'.jpg'})
  }
  await page.addInitScript(()=>{
    window.testMusic=[]
    const create=AudioContext.prototype.createMediaElementSource
    AudioContext.prototype.createMediaElementSource=function(a){
      window.testMusic.push(a)
      return create.call(this,a)
    }
  })
  await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4388/')
  await page.waitForSelector('[data-act=settings]')
  await shot('main')
  await open()
  await shot('sound')
  const opening = await page.inputValue('#musicChoice')
  assert(['auto','duet'].includes(opening))
  if (opening === 'duet') for(const [name,length] of [['lumiere',222],['alicia',169],['lumiere',222]]){
    await page.waitForFunction(n=>{const a=window.testMusic[0];return a&&!a.paused&&a.currentTime>0&&Math.abs(a.duration-n)<1},length,{timeout:18000})
    console.log(name,'playing')
    if(name==='lumiere' && await page.evaluate(()=>window.testSwitched))break
    await page.evaluate(()=>{const a=window.testMusic[0];window.testSwitched=true;a.dispatchEvent(new Event("ended"))})
  }
  const motion = await page.getAttribute('#blurSwitch','aria-pressed')
  await tap('#blurSwitch')
  for (const id of ['ridge','signal','off','auto']) {
    await page.selectOption('#musicChoice',id)
    assert.equal(await page.inputValue('#musicChoice'),id)
  }
  const chooser = page.waitForEvent('filechooser')
  await tap('[data-act=pick]')
  await (await chooser).setFiles('dist/assets/rain.mp3')
  await page.waitForFunction(()=>document.querySelector('#musicChoice').value==='local')
  assert.match(await read('#trackName'),/rain.mp3/)
  await tap('[data-act=clearTrack]')
  assert.equal(await page.inputValue('#musicChoice'),opening)
  const files = page.waitForEvent('filechooser')
  await tap('#saveList')
  await (await files).setFiles(['dist/assets/ridge.mp3','dist/assets/signal.mp3'])
  await page.waitForFunction(()=>document.querySelector('#musicChoice').value==='0')
  await page.selectOption('#musicChoice','1')
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('kora-mix-v1')).musicId===1)
  await page.reload()
  await open()
  await page.waitForFunction(()=>document.querySelector('#musicChoice').value==='1')
  assert.equal(await page.locator('#musicChoice option[data-saved]').count(),2)
  await page.waitForFunction(()=>Array.from(window.testMusic||[]).some(a=>!a.paused&&a.currentTime>0))
  await page.evaluate(()=>{const a=window.testMusic.at(-1);a.currentTime=a.duration-.15})
  await page.waitForFunction(()=>window.testMusic.length>1&&!window.testMusic.at(-1).paused)
  await tap('#forgetList')
  await page.waitForFunction(id=>document.querySelector('#musicChoice').value===id,opening)
  assert.equal(await page.locator('#musicChoice option[data-saved]').count(),0)
  await page.selectOption('#musicChoice','off')
  for(const id of ['sharpness','music','voice','sfx']) {
    await page.locator('#'+id).press('End')
    await page.locator('#'+id).press('ArrowLeft')
    assert.equal(await read('output[for='+id+']'),'99%')
  }
  await keys()
  await shot('keys')
  assert.equal(await page.locator('[data-key]').count(),21)
  await change('KeyW','x')
  await change('KeyA','d')
  assert.match(await read('#keyStatus'),/Turn right now uses A/)
  await change('ShiftLeft','Space')
  await change('Enter','j')
  await change('KeyT','y')
  await change('KeyQ','Control')
  assert.match(await read('#keyStatus'),/Esc cancels/)
  await page.keyboard.press('Escape')
  assert.equal(await read('[data-key=KeyQ] kbd'),'Q')
  await page.keyboard.press('Escape')
  await tap('[data-act=controls]')
  assert.match(await read('.large'),/Walk with XDSA/)
  assert.match(await read('.large'),/Press J to skip/)
  await page.keyboard.press('Escape')
  await tap('[data-act=board]')
  await tap('[data-act=select-3]')
  assert.match(await read('.board'),/Space to climb, Shift to descend/)
  assert.match(await read('.brief'),/thermal vision with Y/)
  await page.reload()
  await open()
  assert.notEqual(await page.getAttribute('#blurSwitch','aria-pressed'),motion)
  for(const id of ['sharpness','music','voice','sfx'])assert.equal(await page.inputValue('#'+id),'99')
  assert.equal(await page.inputValue('#musicChoice'),'off')
  await keys()
  assert.equal(await read('[data-key=KeyW] kbd'),'X')
  assert.equal(await read('[data-key=KeyD] kbd'),'A')
  assert.equal(await read('[data-key=Space] kbd'),'Shift')
  assert.equal(await read('[data-key=ShiftLeft] kbd'),'Space')
  for (const [width,height] of [[1024,600],[720,512],[375,680]]) {
    await page.setViewportSize({width,height})
    const fits = ()=>page.locator('#screen').evaluate(el=>el.scrollWidth<=el.clientWidth)
    assert.ok(await fits())
    await tap('[aria-controls=mixPanel]')
    assert.ok(await fits())
    await keys()
  }
  await tap('#resetKeys')
  assert.equal(await read('[data-key=KeyW] kbd'),'W')
  await page.reload()
  await open()
  await keys()
  assert.equal(await read('[data-key=ShiftLeft] kbd'),'Shift')
  assert.deepEqual(errors,[])
  console.log('Settings passed. Mix, motion, sharpness, 21 bindings, swap, invalid input, cancel, hints, save and reset.')
} finally {
  await browser.close()
}
