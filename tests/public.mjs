// Smoke test a clean profile on the self-contained source edition.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome'})
try{
  const page=await b.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  const click=a=>page.locator('[data-act="'+a+'"]:visible').first().click()
  await page.addInitScript(()=>{
    window.scoreStarts=0
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.buffer?.duration>40)window.scoreStarts++
      return start.apply(this,args)
    }
  })
  await page.goto(process.env.GAME_URL||'http://127.0.0.1:4388/')
  await page.waitForFunction(()=>document.querySelector('#showreel')?.currentTime>.1)
  await click('settings')
  assert.equal(await page.inputValue('#musicChoice'),'auto')
  await page.waitForFunction(()=>window.scoreStarts>0)
  await click('back')
  await click('prologue')
  await page.waitForSelector('.storyNotice')
  await click('play-story')
  await page.waitForSelector('#journey[data-scene=base]',{timeout:60000})
  await click('storySkip')
  await page.waitForSelector('#journey[data-scene=road]')
  await page.keyboard.press('Escape')
  await click('storyBoard')
  await click('select-7')
  for(const a of ['tour-cruise','tour-courier','tour-scenic'])assert(await page.locator('[data-act="'+a+'"]').isVisible())
  assert.deepEqual(errors,[])
  console.log('Menu, score playback, prologue, pause and car activities passed')
}finally{
  await b.close()
}
