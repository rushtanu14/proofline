import { launch, draw, URL_ } from './lib.mjs'
import { write } from './strokes.mjs'
const b = await launch(), page = await b.newPage({ viewport: { width: 1280, height: 860 } }); page.on('console', m => /error|warn/.test(m.type()) && console.log(m.type(), m.text().slice(0, 200))); page.on('pageerror', e => console.log('PAGEERR', e.message))
await page.goto(URL_); await page.click('[data-do="clear"]', { force: true }).catch(() => {}); await page.evaluate(() => localStorage.setItem('proofline', JSON.stringify({ title: 't', lines: [''] }))); await page.reload()
let t = Date.now(); await page.click('[data-mode="write"]'); await page.waitForFunction(() => document.querySelector('#reader').textContent === '', null, { timeout: 60000 }); console.log('model ready', Date.now() - t, 'ms, isolated', await page.evaluate(() => crossOriginIsolated))
let ok = 0; const want = process.argv[2] ? [process.argv[2]] : ['2x + 3 = 11', 'x^2 - 5x + 6 = 0', '3(x - 4) = 2x + 5', '7x - 2 = 19', 'F = ma', 'x = 4', '12 + 35', '4x = 8', 'y = 3x + 1', '2x^2 - 7x + 3 = 0', '5(x + 2) = 30', '9 - 4x = 1']
for (const w of want) {
  await page.evaluate(() => { document.querySelector('[data-ink=clear]').click(); delete document.documentElement.dataset.readMs }); await draw(page, '#ink', write(w, { size: Math.min(62, 560 / (w.length * .55)) }))
  await page.waitForFunction(() => document.documentElement.dataset.readMs && document.querySelector('#reader').textContent === '', null, { timeout: 60000 })
  const got = await page.inputValue('#entry'), ms = await page.evaluate(() => document.documentElement.dataset.readMs), alt = await page.$$eval('#offers button', a => a.length), n = s => s.replace(/[\s*]/g, '')
  if (n(got) === n(w)) ok++; console.log(n(got) === n(w) ? 'ok  ' : 'MISS', w, '->', got, `(${ms} ms, ${alt} choices)`); if (w === want[0] || process.argv[2]) await page.screenshot({ path: process.env.SHOT || 'test-results/ink.png' })
}
console.log(`${ok}/${want.length}`); await b.close()
