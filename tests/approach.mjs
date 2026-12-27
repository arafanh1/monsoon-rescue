// Drive the public UI, then stage the distance boundary in this temporary
// test browser only. No test endpoints or helpers are shipped to the game.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const b=await chromium.launch({channel:'chrome'})
const p=await b.newPage({viewport:{width:1440,height:810}})
p.setDefaultTimeout(35000)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,160))})
const link=process.env.GAME_URL || 'http://127.0.0.1:4388/'
await p.route('**/src/app.js',async route=>{
 const r=await route.fetch()
 await route.fulfill({response:r,body:(await r.text())+`
 window.sampleGame=()=>({alt:f.agl,thermal:f.thermal,ctx:sound.ctx.state,track:sound.playing,meter:sound.score[sound.playing]?.gain.value,caption:document.getElementById('dialogue').textContent,voice:sound.spokenCue?.key})
 window.setDistance=d=>{f.x=f.task.x;f.z=f.task.z+d;f.y=220;f.pitch=f.bank=f.vx=f.vz=f.vy=f.speed=0;f.agl=f.y-height(f.x,f.z);f.landed=false;f.launched=true}
 `})
})
const click=a=>p.locator('[data-act='+a+']').first().click()
const waitFor=phase=>p.waitForSelector('#hud[data-phase='+phase+']')
const tap=k=>p.keyboard.press(k)
const data=()=>p.evaluate(()=>sampleGame())
try{
 await p.goto(link)
 await click('settings')
 await p.selectOption('#musicChoice','signal')
 await p.locator('[aria-controls=keysPanel]').click()
 for(const [code,key] of [['ShiftLeft','u'],['Space','j'],['KeyT','y']]){
   await p.locator('[data-key='+code+']').click()
   await tap(key)
 }
 await tap('Escape')
 await click('board');await click('fly')
 await waitFor('film');await tap('Enter');await waitFor('walk');await tap('Enter');await waitFor('flight')
 await p.keyboard.down('Shift');await p.waitForTimeout(300);await p.keyboard.up('Shift')
 assert.equal((await data()).alt,0)
 await p.keyboard.down('u')
 await p.waitForFunction(()=>sampleGame().alt>10)
 await p.keyboard.up('u');await p.waitForTimeout(435)
 const high=await data()
 await p.keyboard.down('j')
 await p.waitForFunction(h=>sampleGame().alt<h-1,high.alt)
 await p.keyboard.up('j')
 await tap('y');assert.equal((await data()).thermal,true);await tap('y')
 assert.equal(high.ctx,'running');assert.equal(high.track,'signal');assert(high.meter>.98)
 await p.evaluate(()=>setDistance(160));await p.waitForTimeout(540)
 assert.doesNotMatch((await data()).caption,/I am here/)
 await p.evaluate(()=>setDistance(112))
 await p.waitForFunction(()=>sampleGame().voice==='site0')
 await p.waitForFunction(()=>sampleGame().caption.includes('I am here'))
 assert(await p.locator('#dialogue').isVisible())
 if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/radio-approach.jpg',quality:92})
 await p.waitForFunction(()=>sampleGame().voice==='help'&&sampleGame().caption.includes('Pilot'))
 assert.match((await data()).caption,/Pilot/)
 await tap('Escape');await click('settings')
 assert.equal(await p.inputValue('#musicChoice'),'signal')
 await p.selectOption('#musicChoice','ridge')
 await p.waitForFunction(()=>sampleGame().track==='ridge'&&sampleGame().meter>.94)
 assert.deepEqual(errors,[])
 console.log('Custom lift, descent and thermal inputs passed. Signal and Ridge play, call at 112 m, silent at 160 m, pilot answers.')
}finally{await b.close()}
