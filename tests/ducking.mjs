import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p=await browser.newPage()
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/src/app.js',r=>r.fulfill({contentType:'text/javascript',body:`
    import {FlightAudio} from './audio.js'
    import {createFlight} from './flight.js'
    const sound=window.sound=new FlightAudio()
    const f=window.flight=createFlight(0,1)
    window.onclick=()=>sound.unlock()
  `}))
  await p.goto(process.env.GAME_URL||'http://127.0.0.1:4388/')
  await p.mouse.click(64,64)
  await p.waitForFunction(()=>window.sound?.voices && sound.score.ridge && sound.track?.element.currentTime>.05)
  const report=await p.evaluate(async()=>{
    const wait=ms=>new Promise(r=>setTimeout(r,ms))
    const result={},s=sound,f=flight
    async function read(key,ms=400,mode='flight'){
      s.update(mode,f)
      await wait(ms)
      result[key]=+s.musicLevel.gain.value.toFixed(4)
    }
    await read('normal',1200)
    f.dispatch={t:.5}
    await read('intro')
    f.dispatch.t=2.61
    await read('dispatch',175)
    if(!s.spokenCue)throw Error('no voice')
    f.dispatch=null
    f.apron={distance:2,enter:1.1,phase:1,walk:0}
    await read('boarding',150)
    f.apron=null
    f.cinematic=true
    f.progress=.2
    await read('hoistStart',570)
    await read('hoist',1400)
    f.arrival={kind:'base',t:.03}
    await read('arrival',180)
    s.selectMusic('ridge')
    await read('manual',240)
    f.arrival=null
    f.cinematic=false
    f.stage='free'
    await read('restored',1700)
    s.radio()
    await read('radio',175)
    await wait(880)
    await read('recovered',1700)
    s.setVolume('music',0)
    await read('pause',350,'pause')
    if(s.buses.music.gain.value>.001)throw Error('lost mute')
    return result
  })
  console.log(report)
  for(const key of ['normal','restored','recovered'])assert(Math.abs(report[key]-.39)<.018,key)
  for(const key of ['intro','hoist','arrival','manual'])assert(Math.abs(report[key]-.105)<.012,key)
  for(const key of ['dispatch','boarding','radio'])assert(report[key]<.06,key)
  assert.deepEqual(errors,[])
} finally {await browser.close()}
