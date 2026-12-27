// Real keyboard and browser events in an isolated context, with no game hooks.
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const url = process.env.GAME_URL || pathToFileURL(path.resolve('build/Monsoon-Rescue.html')).href
const browser = await chromium.launch({
  channel: process.env.BROWSER || 'chrome',
  headless: true,
})
const errors = []
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 760 } })
  context.setDefaultTimeout(45000)
  async function openTitle() {
    const page = await context.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 250))
    })
    await page.goto(url)
    await page.locator('body[data-mode=title] [data-act=board]').waitFor()
    return page
  }
  const flight = (page) => page.locator('body[data-mode=flight] #hud[data-phase=flight]').waitFor()
  const read = (page) =>
    page.evaluate(() => ({
      altitude: Number(document.querySelector('#altitude').textContent),
      speed: Number(document.querySelector('#speed').textContent),
      fuel: parseInt(document.querySelector('#fuelValue').textContent, 10),
      destination: document.querySelector('#dest').textContent,
      elapsed: document.querySelector('#elapsed').textContent,
    }))

  const page = await openTitle()
  let dialogType
  page.on('dialog', async (dialog) => {
    dialogType = dialog.type()
    console.log('Browser warning', dialogType)
    await dialog.dismiss()
  })
  await page.locator('[data-act=board]').click()
  await page.locator('[data-act=fly]').click()
  await page.locator('#hud[data-phase=walk]').waitFor()
  await page.keyboard.press('Enter')
  await flight(page)

  // Use the flight clock so a low frame rate cannot shorten the settling period.
  async function hover() {
    const { elapsed } = await read(page)
    await page.waitForFunction((start) => {
      const seconds = (s) => {
        const [m, n] = s.split(':').map(Number)
        return m * 60 + n
      }
      return seconds(document.querySelector('#elapsed').textContent) >= seconds(start) + 2
    }, elapsed)
    const hud = await read(page)
    assert(hud.speed < 12, 'Forward movement did not stop after release')
    return hud
  }
  async function climb(target) {
    await page.keyboard.down('Shift')
    try {
      await page.waitForFunction((m) => Number(document.querySelector('#altitude').textContent) >= m, target)
    } finally {
      await page.keyboard.up('Shift')
    }
    return hover()
  }

  const scroll = () => page.evaluate(() => [window.scrollX, window.scrollY])
  const initialScroll = await scroll()
  const spaceEvents = await page.evaluateHandle(() => {
    const prevented = []
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') prevented.push(e.defaultPrevented)
    })
    return prevented
  })
  let before = await climb(80)
  for (const [first, second] of [
    ['w', 'Space'],
    ['Space', 'w'],
  ]) {
    const combo = first.toUpperCase() + '+' + second.toUpperCase()
    assert(before.altitude >= 60, 'Insufficient clearance for ' + combo)
    await page.keyboard.down(first)
    await page.keyboard.down(second)
    let moving
    try {
      await page.waitForFunction(
        (start) => {
          const speed = Number(document.querySelector('#speed').textContent)
          const altitude = Number(document.querySelector('#altitude').textContent)
          return (speed > start.speed + 40 && altitude <= start.altitude - 3) || altitude < 50
        },
        before,
        { timeout: 10000 },
      )
      moving = await read(page)
    } finally {
      await page.keyboard.up(second)
      await page.keyboard.up(first)
    }
    assert(moving.speed > before.speed + 40, combo + ' did not accelerate')
    assert(moving.altitude <= before.altitude - 3, combo + ' did not descend')
    const after = await hover()
    assert.deepEqual(await scroll(), initialScroll, combo + ' scrolled the page')
    assert(Math.abs(after.altitude - moving.altitude) <= 5, combo + ' did not stabilize after release')
    console.log(combo, { before, moving, after })
    before = after
  }
  assert.deepEqual(await spaceEvents.jsonValue(), [true, true], 'Space must suppress browser defaults')

  // Test the browser's native departure warning via reload. A forced close below bypasses it.
  await page.evaluate(() => setTimeout(() => location.reload(), 50))
  await page.locator('body[data-mode=pause]').waitFor({ timeout: 10000 })
  assert.equal(dialogType, 'beforeunload')
  await page.locator('body[data-mode=pause] [data-act=resume]').click()
  await flight(page)

  // Distinguish the latest flight from the snapshot at the canceled exit.
  const recent = await climb(before.altitude + 15)
  assert(recent.fuel > 0 && recent.fuel < 100)
  await page.close()
  const reopened = await openTitle()
  if (process.env.SHOTS) await reopened.screenshot({ path: process.env.SHOTS + '/return.jpg' })
  await reopened.locator('[data-act=continue]').click()
  await flight(reopened)
  const restored = await read(reopened)
  if (process.env.SHOTS) await reopened.screenshot({ path: process.env.SHOTS + '/recovered.jpg' })
  console.log('Continue flight', { recent, restored })
  assert.equal(restored.destination, recent.destination)
  assert(Math.abs(restored.altitude - recent.altitude) <= 3, 'Restored altitude is stale')
  assert(Math.abs(restored.fuel - recent.fuel) <= 1 && restored.fuel < 100, 'Restored fuel is stale')

  await reopened.keyboard.press('r')
  await reopened.locator('body[data-mode=flight] #hud[data-phase=walk]').waitFor()
  await reopened.close()
  const title = await openTitle()
  assert.equal(await title.locator('[data-act=continue]').count(), 0, 'Restart retained the old flight')
  assert.deepEqual(errors, [])
  console.log('Flight controls, canceled reload, recovery and restart passed.')
} finally {
  await browser.close()
}
