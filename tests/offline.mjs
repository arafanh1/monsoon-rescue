import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
fs.mkdirSync('build', {recursive:true})
const into = path.resolve('build/Monsoon-Rescue.html')
const asset = (n) =>
  'data:' +
  {
    bin: 'application/octet-stream',
    svg: 'image/svg+xml',
    woff2: 'font/woff2',
    webp: 'image/webp',
    mp4: 'video/mp4', mp3: 'audio/mpeg', m4a:'audio/mp4',
  }[n.split('.').pop()] +
  ';base64,' +
  fs.readFileSync('dist/assets/' + n).toString('base64')
const read = (f) => fs.readFileSync('dist/' + f, 'utf8')
const files = fs.readdirSync('dist/assets')
const audio = Object.fromEntries(
  files.filter((n) => n.endsWith('.mp3')).map((n) => [n.slice(0, -4), asset(n)]),
)
const result = await build({
  entryPoints: ['dist/src/app.js'],
  bundle: true,
  write: false,
  minify: true,
  format: 'iife',
  legalComments: 'none',
  plugins: [
    {
      name: 'assets',
      setup(build) {
        build.onLoad({ filter: /(audio|storysound)\.js$/ }, (args) => ({
          contents: fs
            .readFileSync(args.path, 'utf8')
            .replace(/'assets\/(lumiere|alicia|story)\.mp3'/g, 'OFFLINE_AUDIO.$1')
            .replace("new URL('./assets/' + name + '.mp3', document.baseURI)", 'OFFLINE_AUDIO[name]'),
          loader: 'js',
        }))
      },
    },
  ],
})
let code = result.outputFiles[0].text.replace(/assets\/([a-z0-9]+\.(?:webp|bin|m4a))/g, (url, n) => files.includes(n) ? asset(n) : url)
let css = (read('style.css')+'\n'+read('touring.css')+'\n'+read('touch.css')).replace(/url\(['"]?assets\/([\w.-]+)['"]?\)/g, (_, n) => 'url(' + asset(n) + ')')
const notices = files
  .filter((f) => f.endsWith('.txt'))
  .map((n) => read('assets/' + n))
  .join('\n')
  .replaceAll('--', '–')
const html =
  read('index.html')
    .replace('assets/badge.svg', asset('badge.svg'))
    .replace('assets/dawn.webp', asset('dawn.webp'))
    .replace('assets/trailer.mp4', asset('trailer.mp4'))
    .replace('<link rel="stylesheet" href="touch.css" />','')
    .replace(/<link rel="preload".*?\/>/, '')
    .replace('<link rel="stylesheet" href="touring.css" />','')
    .replace(/<link rel="stylesheet".*?\/>/, () => '<style>' + css + '</style>')
    .replace(
      /<script type="module".*?<\/script>/,
      () =>
        '<script>const OFFLINE_AUDIO=' +
        JSON.stringify(audio) +
        ';' +
        code.replaceAll('</script', '<\\/script') +
        '</script>',
    ) +
  '\n<!--' +
  notices +
  '-->'
fs.writeFileSync(into, html)
console.log('Standalone bytes', fs.statSync(into).size)
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 1366, height: 768 }, offline: true })
  const errors = []
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 100))
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (!r.url().startsWith('data:') && !r.url().startsWith('file:') && !r.url().startsWith('blob:'))
      errors.push(r.url().slice(0, 80))
  })
  await p.goto(pathToFileURL(into).href)
  await p.waitForSelector('[data-act=board]', { timeout: 33000 })
  await p.screenshot({ path: 'build/offline.jpg' })
  await p.locator('[data-act=board]').click()
  await p.locator('[data-act=fly]').click()
  await p.waitForSelector('#hud', { timeout: 33000 })
  await p.waitForSelector('#hud[data-phase=walk]')
  await p.screenshot({ path: 'build/offline-walk.jpg' })
  await p.keyboard.down('w')
  await p.waitForFunction(() => document.querySelector('#doorRange').textContent === 'Cockpit door', null, {
    timeout: 33000,
  })
  await p.keyboard.up('w')
  await p.keyboard.down('e')
  await p.waitForSelector('#hud[data-phase=film]')
  await p.keyboard.up('e')
  await p.waitForSelector('#hud[data-phase=flight]', { timeout: 33000 })
  await p.keyboard.down('Shift')
  await p.waitForTimeout(1800)
  await p.keyboard.up('Shift')
  await p.screenshot({ path: 'build/offline-air.jpg' })
  console.log('Offline flight', await p.locator('#flight').innerText(), errors.slice(0, 3))
  const height = async () => Number(await p.locator('#altitude').innerText())
  const peak = await height()
  if (peak < 5) throw Error('No lift')
  await p.keyboard.down('Space')
  await p.waitForTimeout(1100)
  await p.keyboard.up('Space')
  if ((await height()) >= peak) throw Error('Space did not descend')
  console.log('Real keyboard walking, boarding, Shift, Space passed.')
  if (errors.length) throw Error('Offline checks failed')
} finally {
  await b.close()
}
