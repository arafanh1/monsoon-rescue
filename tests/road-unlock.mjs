// Stage two short helicopter approaches and speed up the road physics while
// driving. Touchdown, progression, the countdown and storage all run live.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(45000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()) })
  const action = name => page.locator('[data-act="' + name + '"]')
  const click = name => action(name).first().click()
  const mode = name => page.waitForSelector('body[data-mode="' + name + '"]')
  const phase = name => page.waitForSelector('#hud[data-phase="' + name + '"]')
  const scene = name => page.waitForSelector('#journey[data-scene="' + name + '"]')
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('kora-v1')))
  const tourLabel = () => page.locator('.carTour .trip small').textContent()
  const enter = () => page.keyboard.press('Enter')
  const tours = ['tour-cruise', 'tour-courier', 'tour-scenic']
  await page.route('**/src/app.js', async route => {
    const response = await route.fetch()
    await route.fulfill({ response, body: await response.text() + `
      window.approach = () => {
        const pt = f.stage === 'home' ? home : f.task
        Object.assign(f, { x:pt.x, z:pt.z, y:pt.y+2, agl:2,
          launched:true, landed:false, vx:0, vy:0, vz:0 })
        return f.index
      }
      window.progressSnapshot = () => structuredClone(stored)
    ` })
  })
  await page.route('**/src/prologue.js', async route => {
    const response = await route.fetch()
    const body = (await response.text()).replace('const old=a.phase', `
      const old=a.phase
      if(a.driving && (a.automatic || keys.has('KeyW') || keys.has('ArrowUp'))) {
        for(let i=0;i<120 && old===a.phase;i++) {
          if(old==='roam')drive(a,keys,1/60,options)
          else travel(a,keys,1/60)
        }
      }
    `)
    await route.fulfill({ response, body })
  })
  async function playChapter() {
    await mode('story')
    await scene('base')
    await click('storySkip')
    for (const [road, stop, memory, key] of [
      ['road', 'bank', 'river', 'w'], ['tal', 'gate', 'village', 'ArrowUp']
    ]) {
      await scene(road)
      await enter()
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
      assert.equal(await page.getAttribute('#journey', 'data-scene'), road)
      await page.keyboard.down(key)
      await scene(stop)
      await page.keyboard.up(key)
      await enter()
      await scene(memory)
      await enter()
    }
    await scene('return')
    await enter()
  }
  async function toBoard() {
    await page.keyboard.press('Escape')
    await mode('storyPause')
    await click('storyBoard')
    await mode('board')
    assert.equal(await page.locator('#journey').count(), 0)
  }

  await page.goto(process.env.GAME_URL || 'http://127.0.0.1:4388/')
  await mode('title')
  assert(await action('prologue').isVisible())
  await click('prologue')
  await mode('notice')
  assert.match(await page.locator('.storyNotice').innerText(), /at least one rescue mission/i)
  await click('back')
  await click('board')
  await click('select-6')
  assert(await action('prologue').isVisible())
  await click('select-7')
  for (const id of tours) assert(await action(id).isVisible(), id)
  await page.evaluate(()=>localStorage.setItem('kora-v1',JSON.stringify({stats:{jobs:1.5,photos:-1,km:21.33}})))
  await page.reload()
  await mode('title')
  assert.deepEqual(await page.evaluate(()=>window.progressSnapshot().stats),{km:21.33,jobs:0,photos:0})
  await page.evaluate(() => localStorage.removeItem('kora-v1'))
  await page.reload()
  await mode('title')
  await click('board')
  await click('select-2')
  await click('fly')
  await phase('film')
  await enter()
  await phase('walk')
  await enter()
  await phase('flight')
  for (const stage of ['flight', 'results']) {
    assert.equal(await page.evaluate(() => window.approach()), 2)
    await page.keyboard.down('Space')
    await phase('film')
    await page.keyboard.up('Space')
    await enter()
    if (stage === 'flight') await phase('flight')
    else await mode('results')
  }
  const first = await saved()
  assert(first.best[2] > 0 && !first.chapter)
  await page.waitForFunction(() => {
    const n = Number(document.getElementById('countdown')?.textContent)
    return n > 0 && n < 9
  })
  console.log('First win started the countdown.')
  await playChapter()
  await scene('roam')
  assert.match(await tourLabel(), /free drive/i)
  assert.equal((await saved()).chapter, true)
  await page.keyboard.down('w')
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('kora-v1')).stats.km > 0)
  await page.keyboard.up('w')
  await toBoard()
  for (const id of tours) assert(await action(id).isVisible(), id)
  const car = await saved()
  assert.deepEqual(car.best, first.best)
  console.log('Both required stops passed. First ending opened free drive.')
  await click('select-6')
  await click('prologue')
  await click('play-story')
  await playChapter()
  await mode('storyEnd')
  assert.equal(await page.locator('#journey').count(), 0)
  assert.deepEqual((await saved()).stats, car.stats)

  await page.reload()
  await mode('title')
  assert.deepEqual(await page.evaluate(() => window.progressSnapshot().stats), car.stats)
  await click('board')
  await click('select-7')
  await click('tour-cruise')
  await scene('roam')
  assert.match(await tourLabel(), /free drive/i)
  for (const [id, stat, hint] of [
    ['courier', 'jobs', /deliver supplies/i], ['scenic', 'photos', /take photograph/i]
  ]) {
    await page.keyboard.press('Escape')
    await mode('storyPause')
    await click('change-' + id)
    await scene('roam')
    await page.keyboard.press('f')
    await page.locator('.guideKeys').filter({ hasText: hint }).waitFor()
    await page.keyboard.up('w')
    await page.keyboard.press('e')
    if (id === 'scenic') {
      await page.locator('.aiming').waitFor()
      await page.keyboard.press('e')
      assert.equal((await saved()).stats.photos, 0)
      await page.keyboard.down('d')
      await page.locator('.aiming.aligned').waitFor()
      await page.keyboard.up('d')
      await page.keyboard.press('e')
    }
    await page.waitForFunction(name => JSON.parse(localStorage.getItem('kora-v1')).stats[name] === 1, stat, { timeout: 5000 })
  }
  await toBoard()
  const { stats } = await saved()
  assert(stats.km > car.stats.km && stats.jobs === 1 && stats.photos === 1)
  await click('select-5')
  await click('fly')
  await phase('walk')
  assert.deepEqual((await saved()).best, first.best)
  assert.deepEqual(errors, [])
  console.log('Replay ended at the menu. Car stats, direct drive and helicopter selection survived reload.')
} finally {
  await browser.close()
}
