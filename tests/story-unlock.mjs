// Stage short final approaches, then let the live game handle touchdown,
// scoring and persistence. Never inject a win or write to browser storage.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(45000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const click = name => page.locator('[data-act="' + name + '"]').first().click()
  const wait = phase => page.waitForSelector('#hud[data-phase="' + phase + '"]')
  const mode = name => page.waitForSelector('body[data-mode="' + name + '"]')
  const story = page.locator('[data-act="prologue"]')
  await page.route('**/src/app.js', async route => {
    const response = await route.fetch()
    await route.fulfill({ response, body: await response.text() + `
      window.approach = dry => {
        const pt = f.stage === 'home' ? home : f.task
        Object.assign(f, { x:pt.x, z:pt.z, y:pt.y+2, agl:2,
          launched:true, landed:false, vx:0, vy:0, vz:0 })
        if (dry) f.fuel=0
        return f.index
      }
    ` })
  })
  await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4388/')
  await mode('title')
  assert.equal(await story.count(), 1)
  await click('board')
  await click('select-2')
  await click('fly')
  async function board() {
    await wait('film')
    await page.keyboard.press('Enter')
    await wait('walk')
    await page.keyboard.press('Enter')
    await wait('flight')
  }
  await board()
  assert.equal(await page.evaluate(() => window.approach(true)), 2)
  await mode('results')
  assert.match(await page.locator('#screen').innerText(), /fuel exhausted/i)
  assert.equal(await story.count(), 0)
  await click('restart')
  await board()
  for (const stage of ['flight', 'results']) {
    assert.equal(await page.evaluate(() => window.approach(false)), 2)
    await page.keyboard.down('Space')
    await wait('film')
    await page.keyboard.up('Space')
    await page.keyboard.press('Enter')
    if (stage === 'flight') await wait('flight')
    else await mode('results')
  }
  assert.match(await story.innerText(), /play prologue/i)
  const best = () => page.evaluate(() => JSON.parse(localStorage.getItem('kora-v1')).best)
  const scores = await best()
  assert.deepEqual(Object.keys(scores), ['2'])
  assert(scores[2] > 0)
  await page.reload()
  await mode('title')
  assert.match(await story.innerText(), /play prologue/i)
  assert.deepEqual(await best(), scores)
  assert.deepEqual(errors, [])
  console.log('Open prologue, failure, roadside rescue and saved progress after reload.', scores)
} finally {
  await browser.close()
}
