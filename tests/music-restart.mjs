import {featured as featuredAudio} from '../dist/src/edition.js'
if(!featuredAudio && !process.env.GAME_URL){
  console.log('Skipped the optional featured soundtrack test. See docs/development.md.')
  process.exit(0)
}
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome'})
try{
  const p=await browser.newPage(),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const url=process.env.GAME_URL||'http://127.0.0.1:4388/'
  await p.route(url,r=>r.fulfill({contentType:'text/html',body:'<button>Unlock</button>'}))
  await p.goto(url)
  const init=()=>p.evaluate(async()=>{
    const {FlightAudio}=await import('./src/audio.js')
    window.s=new FlightAudio()
    window.players=[]
    const create=AudioContext.prototype.createMediaElementSource
    AudioContext.prototype.createMediaElementSource=function(el){
      players.push(el)
      return create.call(this,el)
    }
    document.querySelector('button').onclick=()=>s.unlock()
    window.check=(ok,msg)=>{if(!ok)throw Error(msg)}
    window.delay=ms=>new Promise(r=>setTimeout(r,ms))
    window.waitFor=async(cond,msg)=>{
      for(let i=0;i<200;i++){if(cond())return;await delay(30)}
      throw Error(msg)
    }
    window.playing=()=>waitFor(()=>s.track?.element.currentTime>.15,'playback')
  })
  await init()
  await p.click('button')
  await p.evaluate(async()=>{
    await playing()
    const el=s.track.element
    s.update('loading')
    await delay(200)
    check(el.currentTime>.27,'loading should keep lobby music')
    s.restartMusic()
    check(el.currentTime<.06&&s.track.key==='lumiere','fresh launch')
    await playing()
    s.update('pause')
    let point=el.currentTime
    await delay(200)
    check(el.paused&&Math.abs(el.currentTime-point)<.01,'freeze')
    s.update('title')
    await delay(180)
    check(!el.paused&&el.currentTime>point+.07,'resume position')
    s.track.play('alicia')
    await playing()
    s.restartMusic()
    check(el.currentTime<.06&&s.track.key==='lumiere'&&players.length===1,'duet reset')
    await playing()
    s.selectMusic('alicia')
    await playing()
    s.update('pause')
    s.restartMusic()
    check(!s.track.element.paused&&s.track.element.currentTime<.06,'restart from pause')
    const {storySound}=await import('./src/storysound.js')
    const driver=storySound(s,null)
    driver.pause(false)
    driver.tick({phase:'base',s:0,t:0,speed:0})
    check(s.track.key==='alicia','saved choice in prologue')
    await playing()
    driver.pause(true)
    point=s.track.element.currentTime
    await delay(180)
    driver.pause(false)
    check(Math.abs(s.track.element.currentTime-point)<.04,'story resume')
    driver.stop()
    s.selectMusic('auto')
    await waitFor(()=>s.score.signal&&s.score.ridge,'score')
    const old=s.scoreSources.ridge
    s.restartMusic()
    check(s.ctx.currentTime-s.scoreStart<.05&&s.scoreSources.ridge!==old,'score restart')
    await delay(160)
    s.pauseMusic(true)
    await delay(200)
    s.pauseMusic(false)
    check(Math.abs(s.ctx.currentTime-s.scoreStart-s.scoreOffset)<.04,'score pause')
    s.selectMusic('off')
    s.restartMusic()
    check(!s.track&&players.every(el=>el.paused),'music off')
    const files=await Promise.all(['ridge','signal'].map(async n=>new File([await (await fetch('./assets/'+n+'.mp3')).blob()],n+'.mp3',{type:'audio/mpeg'})))
    await s.savePlaylist(files)
    await s.playSaved(1)
    await playing()
    await s.playSaved(0,true)
    s.restartMusic()
    await waitFor(()=>s.track.index===1,'saved playlist restart')
    check(players.filter(el=>!el.paused).length===1,'single player')
  })
  await p.reload()
  await init()
  await p.evaluate(async()=>{
    const play=HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play=function(){
      HTMLMediaElement.prototype.play=play
      return Promise.reject(new DOMException('Gesture','NotAllowedError'))
    }
  })
  await p.click('button')
  await p.waitForFunction(()=>s.track?.retry)
  await p.click('button')
  await p.evaluate(async()=>{
    await playing()
    s.toggle()
    s.restartMusic()
    await delay(250)
    check(s.track.index===1&&!s.enabled&&s.master.gain.value<.002,'muted saved playlist')
  })
  assert.deepEqual(errors,[])
  console.log('Music restart, pause, preferences, autoplay recovery and mute passed')
}finally{await browser.close()}
