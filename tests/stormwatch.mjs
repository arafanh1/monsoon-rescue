import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const b = await chromium.launch({ channel: process.env.BROWSER || 'chrome' })
const p = await b.newPage({ viewport: { width: 1440, height: 810 } })
const errors = []
const here = process.env.GAME_URL || 'http://127.0.0.1:4388/'
const lab = process.env.SHOTS
const snap = async (n) => {
  if (lab) await p.screenshot({ path: lab + '/' + n + '.jpg', quality: 92 })
}
const key = (k) => p.keyboard.press(k)
const wait = (f, args) => p.waitForFunction(f, args, { timeout: 12000 })
const click = (a) =>
  p
    .locator('[data-act=' + a + ']')
    .first()
    .click()
p.setDefaultTimeout(45000)
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 195))
})
try {
  await p.goto(here)
  await click('board')
  await click('select-5')
  await snap('brief')
  await click('fly')
  await p.waitForSelector('#hud[data-phase=walk]')
  const lock = () => p.evaluate(() => !!document.pointerLockElement)
  console.log('Locked on start', await lock())
  await snap('walker')
  await p.keyboard.down('Shift')
  await p.keyboard.down('d')
  await wait(() => document.querySelector('#relayPin').textContent.includes('Tune radio'))
  await p.keyboard.up('d')
  await p.keyboard.up('Shift')
  await snap('station')
  await key('q')
  await p.waitForSelector('#receiver')
  await snap('tune')
  await p.keyboard.down('d')
  await wait(() => parseFloat(document.querySelector('#needle').style.left) >= 70)
  await p.keyboard.up('d')
  await p.waitForSelector('#receiver.received', { timeout: 4500 })
  await snap('online')
  await key('q')
  await key('Enter')
  await p.waitForSelector('#hud[data-phase=flight]')
  await key('f')
  await p.waitForSelector('#hud[data-phase=walk]')
  await p.waitForTimeout(1550)
  await snap('stepout')
  await p.keyboard.down('e')
  await p.waitForSelector('#hud[data-phase=film]')
  await p.keyboard.up('e')
  await key('Enter')
  await p.waitForSelector('#hud[data-phase=flight]')
  const heading = () => p.locator('#degrees').innerText()
  const before = await heading()
  await p.mouse.move(320, 360)
  await p.mouse.move(740, 420, { steps: 12 })
  await p.waitForTimeout(430)
  await snap('orbit')
  assert.equal(await heading(), before)
  await key('v')
  await key('m')
  await p.waitForSelector('#chart')
  assert.equal(await lock(), false)
  await snap('map')
  await key('m')
  await p.waitForSelector('#hud[data-phase=flight]')
  await p.keyboard.down('Shift')
  await wait(() => Number(document.querySelector('#altitude').textContent) > 46)
  await p.keyboard.up('Shift')
  await p.waitForTimeout(550)
  await snap('climb')
  if (lab) {
    const download = p.waitForEvent('download', { timeout: 18000 })
    await key('p')
    await (await download).saveAs(lab + '/still.jpg')
  }
  await p.keyboard.down('Space')
  await p.waitForSelector('#hud[data-phase=film]')
  await p.keyboard.up('Space')
  await key('Enter')
  await key('f')
  await p.waitForSelector('#hud[data-phase=walk]')
  await p.waitForTimeout(1650)
  assert.equal(await p.locator('#trailCount').innerText(), '1 / 4')
  await key('Escape')
  await p.waitForSelector('[data-act=resume]', { timeout: 4000 })
  await p.reload()
  await click('continue')
  await p.waitForSelector('#hud[data-phase=walk]')
  assert.equal(await p.locator('#trailCount').innerText(), '1 / 4')
  assert.deepEqual(errors, [])
  console.log('Real inputs passed. Station tuning, map, orbit, boarding, landing, exit and restore')
} catch (e) {
  await snap('problem')
  console.log(
    'FAIL',
    errors,
    await p.evaluate(() => [
      document.body.dataset.mode,
      document.querySelector('#hud').dataset.phase,
      document.getElementById('relayPin')?.textContent,
      document.getElementById('hz')?.textContent,
    ]),
  )
  throw e
} finally {
  await b.close()
}
