import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' })
const page = await browser.newPage({ viewport: { width: 1080, height: 720 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 160))
})
const key = (k) => page.keyboard.press(k)
const click = (k) =>
  page
    .locator('[data-act="' + k + '"]')
    .first()
    .click()
const read = (id) => page.locator('#' + id).textContent()
const state = () =>
  page.evaluate(() => {
    const f = window.relayTest.flight()
    return [f.relays, f.forecast || 0, f.weather.rain, f.weather.closed]
  })
try {
  // Expose the live simulation to this isolated browser only. No game files change.
  await page.route('**/src/app.js*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      body:
        (await response.text()) +
        '\nwindow.relayTest = {flight:()=>f, stations, step, disembark, tune, signal};',
    })
  })
  await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4388/')
  await click('board')
  await click('select-5')
  await click('fly')
  await page.waitForSelector('#hud[data-phase=walk]', { timeout: 45000 })
  let mask = 0
  const order = [0, 3, 1, 2]
  for (const i of order) {
    // Skip the flights between pads. Walk to every radio with full terrain and obstacle checks.
    const site = await page.evaluate((i) => {
      const { flight, stations, step, disembark } = window.relayTest
      const f = flight(),
        s = stations[i]
      if (i) {
        step(f, new Set(['Enter']), 1 / 60)
        Object.assign(f, { x: s.pad.x, y: s.pad.y, z: s.pad.z, yaw: 0 })
        if (!disembark(f)) throw Error('Cannot exit at ' + s.pad.name)
      }
      const walk = (code, ticks) => {
        const keys = new Set([code, 'ShiftLeft'])
        for (let n = 0; n < ticks; n++) step(f, keys, 1 / 60)
      }
      const near = () => Math.hypot(f.x + f.apron.x - s.x, f.z + f.apron.z - s.z)
      const start = near()
      if (i === 0) walk('KeyD', 360)
      if (i === 1) {
        walk('KeyD', 60)
        walk('KeyS', 340)
      }
      if (i === 2) {
        walk('KeyS', 40)
        walk('KeyA', 390)
      }
      if (i === 3) {
        walk('KeyD', 170)
        walk('KeyW', 380)
      }
      return { name: s.name, note: s.note, start, end: near() }
    }, i)
    console.log(site.name, 'distance from station (m)', site.start.toFixed(1), '->', site.end.toFixed(1))
    assert(site.start > 20 && site.end < 4.8)
    await key('b')
    assert.deepEqual((await state()).slice(0, 2), [mask, 0])
    await key('q')
    await page.waitForSelector('#receiver:not(.received)')
    assert.equal(await read('stationTitle'), site.name)
    // Use ordinary tuning inputs at 60 Hz. Let the game frame loop finish the one-second lock.
    const locked = await page.evaluate(() => {
      const { flight, tune, signal } = window.relayTest
      const f = flight(),
        t = f.tuning
      const keys = new Set([t.station.channel > t.dial ? 'KeyD' : 'KeyA'])
      for (let n = 0; n < 150 && signal(t) < 0.98; n++) tune(f, keys, 1 / 60)
      return [signal(t), t.read]
    })
    assert(locked[0] >= 0.98 && !locked[1])
    await page.waitForSelector('#receiver.received', { timeout: 6000 })
    assert.equal(await read('stationLog'), site.note)
    mask |= 1 << i
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('kora-v1')).relays), mask)
    assert.match(await read('prize'), mask === 15 ? /Press B/ : /Next relay/)
    await key('q')
    await key('q')
    assert.equal(await read('statusLed'), 'ONLINE')
    await key('q')
    assert.equal(await read('trailCount'), 1 + order.indexOf(i) + ' / 4')
  }
  assert.equal(await read('trailName'), 'Network online')
  const live = await state()
  await key('b')
  await page.waitForFunction(() => window.relayTest.flight().weather.rain < 0.07, null, { timeout: 3000 })
  assert.deepEqual(await state(), [15, 1, 0.06, false])
  await key('Enter')
  await page.waitForSelector('#hud[data-phase=flight]')
  await page.keyboard.down('Shift')
  await page.waitForFunction(() => window.relayTest.flight().agl > 12, null, { timeout: 8000 })
  await page.keyboard.up('Shift')
  assert.deepEqual(await state(), [15, 1, 0.06, false])
  await key('b')
  await page.waitForFunction(() => document.querySelector('#forecast').textContent === 'Thunderstorm', null, {
    timeout: 3000,
  })
  assert.deepEqual(await state(), [15, 2, 1, true])
  await key('b')
  await page.waitForFunction(() => window.relayTest.flight().weather.rain < 1, null, { timeout: 3000 })
  const restored = await state()
  assert.equal(restored[1], 0)
  assert(Math.abs(restored[2] - live[2]) < 0.12)
  assert.deepEqual(errors, [])
  console.log(
    'All four radio logs, persistence, weather lock, clear, storm, bridge closure and live weather passed.',
  )
} catch (e) {
  console.error(errors, await state().catch(() => null))
  throw e
} finally {
  await browser.close()
}
