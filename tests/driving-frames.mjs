import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.addInitScript(()=>localStorage.setItem('kora-v1',JSON.stringify({best:{0:2100},chapter:true})))
  await page.goto(process.env.GAME_URL||'http://127.0.0.1:4388/')
  for(const id of ['board','select-7','tour-cruise'])await page.locator('[data-act="'+id+'"]').first().click()
  await page.waitForSelector('#journey[data-scene=roam]',{timeout:95000})
  await page.keyboard.press('f')
  await page.waitForTimeout(3200)
  const result=await page.evaluate(()=>new Promise(resolve=>{
    const timings=[],sample=2400
    let prev=0
    function tick(t){
      if(prev)timings.push(t-prev)
      prev=t
      if(timings.length<sample)return requestAnimationFrame(tick)
      timings.sort((a,b)=>a-b)
      resolve({median:timings[sample/2],p95:timings[Math.ceil(sample*.95)-1],max:timings.at(-1),over20:timings.filter(n=>n>20).length,
        fps:sample*1000/timings.reduce((a,b)=>a+b,0),trip:document.querySelector('.route b').innerText})
    }
    requestAnimationFrame(tick)
  }))
  console.log(JSON.stringify(result))
  assert.deepEqual(errors,[])
  assert(parseFloat(result.trip)>.04)
}finally{await browser.close()}
