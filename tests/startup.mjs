// Starts the actual standalone file without a server or network. Faults are
// injected in a private test page, never into the distributed application.
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const html = pathToFileURL(path.resolve(process.env.GAME_FILE || 'build/Monsoon-Rescue.html')).href
const channel = process.env.BROWSER || 'chrome'
const modes = process.argv.slice(2)
const b = await chromium.launch({ channel, headless: true })
try {
  for (const fault of modes.length
    ? modes
    : ['cold', 'blank', 'persistent', 'reopen', 'nocontext', 'restricted', 'first-frame', 'lost']) {
    const p = await b.newPage({ viewport: { width: 1366, height: 768 }, offline: true })
    p.setDefaultTimeout(33000)
    const errors = []
    p.on('crash', () => errors.push('crashed'))
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 260))
    })
    await p.addInitScript((fault) => {
      window.marks = []
      window.failures = 0
      let last = ''
      new MutationObserver(() => {
        const label = document.querySelector('#preflight')?.textContent || document.body?.dataset.mode
        if (label && last !== label) {
          last = label
          marks.push([label, Math.round(performance.now())])
        }
      }).observe(document, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['data-mode'],
      })
      if (fault === 'reopen') {
        localStorage.setItem('kora-v1', JSON.stringify({ light: true }))
        sessionStorage.setItem('kora-starting', '1')
      }
      if (fault === 'restricted') {
        window.fetch = () => Promise.reject(new Error('fetch blocked in local viewer'))
        window.AudioContext = class {
          constructor() {
            throw new Error('audio disabled')
          }
        }
        try {
          localStorage.setItem('kora-v1', '{"best":null,"found":false,"flights":"oops"}')
        } catch {}
      }
      if (fault === 'nocontext') {
        const native = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
          if (kind === 'webgl2' && !window.canDraw) return null
          return native.call(this, kind, ...args)
        }
      }
      if (['blank', 'persistent'].includes(fault)) {
        const proto = WebGL2RenderingContext.prototype
        const transfer = proto.getBufferSubData
        proto.getBufferSubData = function (...args) {
          transfer.apply(this, args)
          if (args[0] === this.PIXEL_PACK_BUFFER && window.failures < (fault === 'persistent' ? 2 : 1)) {
            window.failures++
            args[2].fill(0)
          }
        }
      }
      if (fault === 'first-frame') {
        const proto = WebGL2RenderingContext.prototype
        const draw = proto.drawElements
        proto.drawElements = function (...args) {
          if (
            !window.failures &&
            document.querySelector('#preflight')?.textContent.includes('flight camera')
          ) {
            window.failures++
            throw new Error('Injected first frame failure')
          }
          return draw.apply(this, args)
        }
      }
    }, fault)
    try {
      const click = (a) =>
        p
          .locator('[data-act=' + a + ']')
          .first()
          .click()
      await p.goto(html)
      await click('board')
      assert.equal(await p.locator('[data-act=graphics]').count(), 0)
      if (fault === 'cold' && process.env.SHOTS)
        await p.screenshot({ path: process.env.SHOTS + '/board.jpg' })
      await click('fly')
      if (fault === 'persistent') {
        await p.waitForSelector('body[data-mode=recovery]')
        assert.equal(await p.evaluate(() => window.failures), 2)
        if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/interrupted.jpg' })
        await click('recover')
      }
      if (fault === 'nocontext') {
        await p.waitForSelector('body[data-mode=unavailable]')
        await p.evaluate(() => (window.canDraw = true))
        await click('recover')
      }
      const flight = async () => p.waitForSelector('body[data-mode=flight]')
      await flight()
      const phases = await p.evaluate(() => window.marks)
      const report = await p.evaluate(() => {
        const canvas = document.getElementById('world')
        return [canvas.width, canvas.height, window.failures, canvas.getContext('webgl2').getError()]
      })
      if (['first-frame', 'blank'].includes(fault)) assert.equal(report[2], 1)
      assert.equal(report[0], 1366)
      if (fault === 'persistent') assert.equal(report[2], 2)
      assert.equal(report[3], 0)
      console.log(
        channel,
        fault,
        report,
        phases.map(([a, t], i) => [a, phases[i + 1]?.[1] - t]).filter(([, t]) => t > 120),
        phases.at(-1)[1],
      )
      if (process.env.SHOTS && fault === 'cold')
        await p.screenshot({ path: process.env.SHOTS + '/' + fault + '.jpg' })
      if(await p.locator('#hud[data-phase=film]').count()) {
        await p.keyboard.press('Enter')
        await p.waitForSelector('#hud[data-phase=walk]')
      }
      await p.keyboard.press('Enter')
      await p.keyboard.down('Shift')
      await p.waitForFunction(() => +document.querySelector('#altitude').innerText > 14)
      await p.keyboard.up('Shift')
      await p.waitForTimeout(500)
      if (fault === 'lost') {
        await p.evaluate(() =>
          document
            .getElementById('world')
            .getContext('webgl2')
            .getExtension('WEBGL_lose_context')
            .loseContext(),
        )
        await p.waitForSelector('body[data-mode=recovery]')
        const height = await p.locator('#altitude').textContent()
        await p.waitForTimeout(600)
        if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/recover.jpg' })
        await click('recover')
        await flight()
        assert.equal(await p.locator('#world').evaluate((canvas) => canvas.width), 1366)
        assert(Math.abs(Number(height) - Number(await p.locator('#altitude').textContent())) < 2)
      }
      const peak = Number(await p.locator('#altitude').textContent())
      await p.keyboard.down('Space')
      await p.waitForFunction((v) => +document.querySelector('#altitude').textContent < v - 2, peak)
      await p.keyboard.up('Space')
      assert.deepEqual(errors, [])
    } catch (e) {
      console.log(
        'failed',
        fault,
        errors,
        await p
          .evaluate(() => [
            document.body.dataset.mode,
            window.marks,
            document.querySelector('#screen').textContent.slice(0, 250),
          ])
          .catch(() => []),
      )
      throw e
    } finally {
      await p.close()
    }
  }
} finally {
  await b.close()
}
