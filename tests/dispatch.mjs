import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
let b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
await p.addInitScript(() => {
  window.cues = []
  window.scans = 0
  const proto = WebGL2RenderingContext.prototype,
    upload = proto.texSubImage2D
  proto.texSubImage2D = function (...a) {
    const full = a[4] === 8192 && a[5] === 8192
    const value = upload.apply(this, a)
    if (full) window.scans++
    return value
  }
  const play = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (this.buffer && this.buffer.duration > 6 && (args.length === 3 || this.buffer.duration===48)) {
      window.cues.push({ duration: this.buffer.duration, state: this.context.state, offset: args[1] })
    }
    return play.apply(this, args)
  }
})
const errors = [],
  files = []
p.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 170))
  if (m.type() === 'error') errors.push(m.text())
})
p.on('pageerror', (e) => {
  console.log(e.message)
  errors.push(e.message)
})
p.on('response', (r) => {
  if (r.url().endsWith('.mp3')) files.push(r.url().split('/').at(-1))
})
const snap = async (n) => {
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.jpg', quality: 86 })
}
const act = (a) =>
  p
    .locator('[data-act="' + a + '"]')
    .first()
    .click()
try {
  await p.goto(process.env.GAME_URL || 'http://127.0.0.1:4388/')
  await p.waitForSelector('[data-act=credits]')
  await p.waitForTimeout(750)
  await snap('menu')
  await act('credits')
  assert.equal(await p.locator('a[href*="youtu.be"]').count(), 2)
  await p.waitForTimeout(520)
  await snap('credits')
  const choose = p.waitForEvent('filechooser')
  await act('pick')
  await (await choose).setFiles('dist/assets/rain.mp3')
  await p.waitForFunction(() => document.querySelector('#trackName').textContent === 'rain.mp3')
  await act('clearTrack')
  await p.waitForFunction(()=>!document.querySelector('#trackName').textContent.includes('rain.mp3'))
  await act('back')
  await act('board')
  await act('fly')
  await p.waitForTimeout(800)
  await snap('loading')
  await p.waitForSelector('body[data-mode=flight] #hud[data-phase=film]', { timeout: 45000 })
  await p.waitForTimeout(790)
  await snap('seat')
  await p.waitForFunction(() => document.querySelector('#dialogue').textContent.includes('Dispatch'))
  console.log(await p.locator('#dialogue').innerText())
  await snap('alert')
  await p.waitForTimeout(3100)
  await snap('rise')
  await p.waitForTimeout(760)
  await snap('run')
  await p.waitForTimeout(842)
  await snap('out')
  await p.waitForSelector('#hud[data-phase=walk]')
  await p.keyboard.press('r')
  await p.waitForSelector('body[data-mode=flight] #hud[data-phase=film]')
  await p.keyboard.press('Enter')
  await p.waitForSelector('#hud[data-phase=walk]')
  await p.keyboard.press('Enter')
  await p.waitForSelector('#hud[data-phase=flight]')
  const played = await p.evaluate(() => window.cues)
  console.log('Played', played)
  console.log('Full terrain uploads', await p.evaluate(() => window.scans))
  assert(played.some((x) => x.duration > 50 && x.state === 'running' && x.offset < 2))
  assert(played.some((x) => x.duration > 8 && x.duration < 9 && x.state === 'running'))
  console.log(files)
  assert(played.some(x => x.duration === 48 && x.state === 'running'))
  assert(files.includes('signal.mp3') && files.includes('ridge.mp3'))
  assert(files.includes('voices.mp3') && files.includes('dispatch.mp3'))
  assert(!files.includes('urgent.mp3') && !files.includes('music.mp3'))
  assert.deepEqual(errors, [])
  console.log('Intro, handoff, skip, credits and audio passed')
} finally {
  await snap('end')
  await b.close()
}
