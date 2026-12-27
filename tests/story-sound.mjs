import {featured as featuredAudio} from '../dist/src/edition.js'
if(!featuredAudio && !process.env.GAME_URL){
  console.log('Skipped the optional featured soundtrack test. See docs/development.md.')
  process.exit(0)
}
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']})
try{
 const page=await browser.newPage()
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const url=process.env.GAME_URL||'http://127.0.0.1:4388/'
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<title>Audio</title><link rel="icon" href="data:,">'}))
 await page.route('**/story.mp3',async r=>{await new Promise(r=>setTimeout(r,1150));await r.continue()})
 await page.goto(url)
 const report=await page.evaluate(async()=>{
   const check=(cond,msg)=>{if(!cond)throw Error(msg)}
   const wait=ms=>new Promise(r=>setTimeout(r,ms))
   const {FlightAudio}=await import('./src/audio.js')
   const {storySound,prepareDialogue,spoken}=await import('./src/storysound.js')
   const {lines}=await import('./src/lines.js')
   const s=new FlightAudio()
   s.unlock()
   await s.ctx.resume()
   const bank=await prepareDialogue(s)
   check(bank.duration>53,'dialogue decode')
   const samples=[],calls=[],songs=[],levels={rain:[],rotor:[]}
   for(const key of Object.keys(levels)){
     const param=s.channels[key].gain.gain
     const initial=param.setTargetAtTime.bind(param)
     param.setTargetAtTime=(...args)=>{levels[key].push(args[0]);return initial(...args)}
   }
   const old=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...args){
     if(this.buffer===bank)samples.push(args)
     return old.apply(this,args)
   }
   const oldEl=s.ctx.createMediaElementSource.bind(s.ctx)
   s.ctx.createMediaElementSource=el=>{songs.push(el);return oldEl(el)}
   const meter=s.ctx.createAnalyser()
   meter.fftSize=512
   s.master.connect(meter)
   const peak=()=>{let buf=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(buf);return Math.max(...buf.map(Math.abs))}
   const a=storySound(s,bank)
   const player=s.track.element
   s.restartMusic()
   const state={speed:0,s:9,driving:false}
   const tick=(phase,t,line)=>{Object.assign(state,{phase,t});a.tick(state,line||spoken(state))}
   const burst=s.burst.bind(s)
   s.burst=(...args)=>{calls.push([state.phase,state.t,...args.slice(0,4)]);return burst(...args)}
   a.pause(false)
   tick('base',0)
   tick('base',.86)
   await wait(260)
   check(samples.length===1&&samples[0][1]===0,'full opening')
   check(s.chapter&&!songs.length&&!player.paused&&s.track.key==='lumiere','chapter music')
   check(Math.abs(s.musicLevel.gain.value-.072)<.005,'voice duck')
   s.setVolume('music',0)
   tick('base',1.12)
   await wait(300)
   check(s.buses.music.gain.value<.001,'music level')
   s.setVolume('music',1)
   tick('base',1.32)
   await wait(150)
   check(s.buses.music.gain.value>.01,'music restore')
   s.toggle()
   await wait(340)
   check(peak()<.0001,'master mute')
   s.toggle()
   await wait(200)
   check(peak()>.0001,'master unmute')
   a.pause(true)
   await wait(280)
   check(peak()<.0001&&player.paused,'paused point')
   a.pause(false)
   tick('base',1.47)
   check(Math.abs(samples.at(-1)[1]-.64)<.01,'voice resume')
   for(let t=0;t<20;t+=.04)tick('river',t)
   tick('village',.1)
   check(s.track.key==='alicia'&&!player.paused,'Tal music')
   tick('village',19)
   check(!calls.some(c=>c[0]==='village'),'skip backlog')
   tick('return',0)
   let jaw=0
   for(let t=0;t<45;t+=.04){
     tick('village',t)
     check(levels.rain.at(-1)===(t<41.5?.69:.12),'rain timing')
     check(levels.rotor.at(-1)===(t>=33.8&&t<40.5?(t<36?.14:.32):0),'rotor timing')
     if(t>5.35&&t<6.2)jaw=Math.max(jaw,state.jaw)
     if(Math.abs(t-7.72)<.01){
       a.pause(true)
       await wait(240)
       check(peak()<.0001,'pause FX')
       a.pause(false)
       tick('village',t)
     }
   }
   check(jaw>.05,'jaw')
   check(spoken({phase:'village',t:27.08}).speaker==='Dispatch','caption priority')
   const times=phase=>[...new Set(calls.filter(c=>c[0]===phase&&c[2]!==1650).map(c=>+c[1].toFixed(2)))]
   const river=times('river'),village=times('village')
   function match(actual,times){
     check(actual.length===times.length&&times.every((t,i)=>Math.abs(actual[i]-t)<.05),JSON.stringify(actual))
   }
   match(river,[5.12,14.03,14.78])
   match(village,[6.81,7.66,8.07,8.63,9.39,10.06])
   check(lines.filter(l=>['base','river','village'].includes(l.scene)&&l.t!==5.8).every(l=>samples.some(s=>Math.abs(s[1]-l.offset)<.01)),'all dialogue lines')
   const count=samples.length
   const track=s.track
   tick('roam',1,lines[0])
   await wait(340)
   check(samples.length===count&&s.track===track&&!s.chapter&&!player.paused&&s.musicLevel.gain.value>.1,'roam handoff')
   a.pause(true)
   await wait(260)
   check(peak()<.0001,'roam pause')
   a.stop()
   const car=storySound(s,null)
   car.pause(false)
   tick('base',1)
   car.tick({phase:'roam',speed:12,t:1,s:29,driving:true},lines[0])
   check(!songs.length&&!s.chapter&&samples.length===count,'standalone car')
   car.stop()
   return {river,village,jaw,count}
 })
 assert.deepEqual(errors,[])
 console.log('Story audio checks passed',report)
}finally{await browser.close()}

