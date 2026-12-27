import {featured as featuredAudio} from '../dist/src/edition.js'
if(!featuredAudio && !process.env.GAME_URL){
  console.log('Skipped the optional featured soundtrack test. See docs/development.md.')
  process.exit(0)
}
// Verify the element actually playing, not just the selected setting.
// Speed up playback to let both tracks end naturally, even on hosts that
// ignore byte-range requests. SEEK_AUDIO=1 opts into fast local seeking.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'

const url=process.env.GAME_URL || 'http://127.0.0.1:4388/'
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome'})
try {
  for (const scenario of (process.argv.length>2?process.argv.slice(2):
    ['fresh','ridge','auto','unsupported','second404','noAAC','denied','offline','mute'])) {
    const p=await browser.newPage()
    p.setDefaultTimeout(42000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.addInitScript(scenario=>{
      if(!sessionStorage.initialized) {
        sessionStorage.initialized='y'
        if (scenario==='ridge'||scenario==='auto'||scenario==='mute')
          localStorage.setItem('kora-mix-v1',JSON.stringify({
            musicId:scenario==='mute'?'off':scenario,volumes:{music:.71,voice:.63,sfx:.29}
          }))
      }
      if(scenario==='noAAC'){
        const can=HTMLMediaElement.prototype.canPlayType
        HTMLMediaElement.prototype.canPlayType=function(t){return t.includes('audio/mp4')?'':can.call(this,t)}
      }
      if(scenario==='denied') {
        const play=HTMLMediaElement.prototype.play
        let deny=true
        HTMLMediaElement.prototype.play=function(){
          if(deny){deny=false;return Promise.reject(new DOMException('Gesture','NotAllowedError'))}
          return play.call(this)
        }
      }
      // Tap the gain feeding the final mix. Also inspect both adaptive
      // sources to catch a leaked Ridge layer behind the featured voice.
      const create=AudioContext.prototype.createMediaElementSource
      const start=AudioBufferSourceNode.prototype.start
      window.layers=[]
      window.players=[]
      AudioContext.prototype.createMediaElementSource=function(element){
        window.players.push(element)
        const node=create.call(this,element)
        const analyser=this.createAnalyser()
        node.connect(analyser)
        const pcm=new Float32Array(analyser.fftSize)
        element.addEventListener('loadstart',()=>window.audible=false)
        setInterval(()=>{
          analyser.getFloatTimeDomainData(pcm)
          if(pcm.some(v=>Math.abs(v)>.0005))window.audible=true
        },50)
        return node
      }
      const connect=AudioNode.prototype.connect
      const graph=new WeakMap()
      AudioNode.prototype.connect=function(dest,...rest){
        graph.set(this,dest)
        return connect.call(this,dest,...rest)
      }
      AudioBufferSourceNode.prototype.start=function(...args){
        if(Math.abs(this.buffer?.duration-48)<.01)window.layers.push(graph.get(this))
        return start.apply(this,args)
      }
      window.mix=()=>JSON.parse(localStorage.getItem('kora-mix-v1'))
    },scenario)
    if(scenario==='unsupported')await p.route('**/*.m4a',r=>r.fulfill({contentType:'audio/mp4',body:'invalid'}))
    if(scenario==='second404')await p.route('**/alicia.m4a',r=>r.fulfill({status:404,body:''}))
    if(scenario==='offline')await p.route(/\/(alicia|lumiere)\.(m4a|mp3)$/,r=>r.abort())
    const open=async()=>{
      await p.goto(url,{waitUntil:'domcontentloaded'})
      await p.locator('[data-act=settings]').click()
    }
    const verify=async (name,seconds)=>{
      await p.waitForFunction(({name,seconds})=>{
        const el=window.players.at(-1)
        return window.audible&&el&&!el.paused&&el.currentTime>.08&&Math.abs(el.duration-seconds)<1&&
          document.querySelector('#trackName').textContent.startsWith('Now playing · '+name)
      },{name,seconds})
      assert.equal(await p.inputValue('#musicChoice'),'duet')
      assert(await p.evaluate(()=>window.layers.every(g=>g.gain.value<.001)))
    }
    try{
      await open()
      if(scenario==='mute'){
        assert.equal(await p.inputValue('#musicChoice'),'off')
        assert.equal(await p.evaluate(()=>window.players.length),0)
        console.log('Music off preserved')
        continue
      }
      if(scenario==='offline'||scenario==='denied'){
        await p.waitForFunction(()=>document.querySelector('#trackName').textContent.includes('retry'))
        assert.equal(await p.inputValue('#musicChoice'),'duet')
        if(scenario==='offline')await p.unrouteAll()
        await p.locator('#trackName').click()
      }
      await verify('Lumière',222)
      if(scenario==='auto'||scenario==='ridge'){
        const saved=await p.evaluate(()=>window.mix())
        assert.equal(saved.musicId,'duet')
        assert.deepEqual(saved.volumes,{music:.71,voice:.63,sfx:.29})
        await open()
        await verify('Lumière',222)
      }
      if(scenario==='fresh'||scenario==='second404'||scenario==='noAAC'||scenario==='unsupported'){
        for(const [name,length] of [['Alicia',169],['Lumière',222]]){
          await p.evaluate(seek=>{
            const el=window.players.at(-1)
            if(seek) el.currentTime=el.duration-.5
            else el.playbackRate=12
          },process.env.SEEK_AUDIO==='1')
          await verify(name,length)
        }
      }
      await p.waitForFunction(()=>window.layers.length===2)
      assert(await p.evaluate(()=>window.layers.every(g=>g.gain.value<.001)))
      if(scenario==='ridge'){
        await p.selectOption('#musicChoice','ridge')
        await open()
        assert.equal(await p.inputValue('#musicChoice'),'ridge')
      }
      assert.deepEqual(errors,[])
      console.log(scenario,'passed')
    } catch(error){
      console.log(scenario,errors,await p.evaluate(()=>[window.mix?.(),document.querySelector('#trackName')?.textContent,window.players?.map(a=>[a.currentTime,a.duration,a.error?.code,a.paused])]))
      throw error
    }finally{await p.close()}
  }
}finally{await browser.close()}
