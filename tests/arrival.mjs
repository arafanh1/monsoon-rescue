import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1080, height: 680 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/src/app.js', async (route) => {
    const r = await route.fetch()
    await route.fulfill({
      response: r,
      body:
        (await r.text()) +
        `
window.testArrival=(i,offset)=>{
 f=createFlight(i,1)
 f.launched=true;f.landed=false
 const pt=f.task||pads[0]
 if(i===3) f.stage='site'
 f.x=pt.x+offset;f.z=pt.z;f.y=height(f.x,f.z)+2; f.agl=2
 for(let j=0;j<100&&!f.landed;j++)step(f,new Set(['Space']),1/60)
 if(!f.arrival)throw Error('missing arrival '+i+' '+f.fail)
 f.arrival.t=.45;paint()
 return f.arrival.kind
}
`,
    })
  })
  await p.goto('http://127.0.0.1:4388/')
  for (const a of ['board', 'select-5', 'fly']) await p.locator('[data-act=' + a + ']').click()
  await p.waitForSelector('#hud[data-phase=walk]')
  await p.keyboard.press('Enter')
  for (let i of [5, 2, 4, 0, 1, 3]) {
    const kind = await p.evaluate((i) => window.testArrival(i, i === 5 ? 12 : 20), i)
    assert.equal(kind, ['rescue', 'delivery', 'rescue', 'rescue', 'delivery', 'pad'][i])
    if (process.env.SHOTS && [2, 4, 5].includes(i))
      await p.screenshot({ path: process.env.SHOTS + '/film' + i + '.jpg' })
    await p.keyboard.press('Enter')
    await p.waitForSelector('#hud[data-phase=flight]')
  }
  assert.deepEqual(errors, [])
  console.log('Free flight and all 5 off-centre arrivals passed')
} finally {
  await b.close()
}
