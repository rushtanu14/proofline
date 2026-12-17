import { launch, draw, URL_ } from './lib.mjs'; import { write } from './strokes.mjs'
const out = 'test-results/shots/', b = await launch(), only = process.argv[2]?.split(',')
const open = async (w, h, extra = {}) => { const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, ...extra }), p = await c.newPage(); p.on('pageerror', e => console.log('PAGEERR', e.message)); p.on('console', m => m.type() === 'error' && console.log('ERR', m.text().slice(0, 200))); await p.goto(URL_); await p.waitForTimeout(1500); return p }
const ex = (p, i) => p.evaluate(i => document.querySelector(`[data-ex="${i}"]`).click(), i), shot = async (p, n) => { await p.waitForTimeout(800); await p.screenshot({ path: out + n + '.png' }) }, want = n => !only || only.includes(n)
const p = await open(1280, 800)
if (want('slip')) await shot(p, 'slip')
if (want('beam')) { await ex(p, 1); await p.waitForTimeout(4200); await shot(p, 'beam') }
if (want('quad')) { await ex(p, 2); await shot(p, 'quad') }
if (want('type')) { await ex(p, 0); await p.fill('#entry', 'sqaure root of 144 + 5'); await shot(p, 'type') }
if (want('write')) { await ex(p, 2); await p.click('.modes [data-mode=write]'); await draw(p, '#ink', write('3(x - 4) = 2x + 5', { size: 60 })); await p.waitForTimeout(4000); await shot(p, 'write') }
if (want('sketch')) { await ex(p, 0); await p.click('.modes [data-mode=sketch]'); const w = (pts) => pts.slice(1).flatMap((b, i) => Array.from({ length: 12 }, (_, j) => ({ x: pts[i][0] + (b[0] - pts[i][0]) * j / 12 + Math.sin(j * .5 + i) * 1.5, y: pts[i][1] + (b[1] - pts[i][1]) * j / 12 + Math.cos(j * .5) * 1.5 }))).concat({ x: pts.at(-1)[0], y: pts.at(-1)[1] })
  await draw(p, '#rough', [w([[120, 60], [262, 64], [258, 240], [117, 236], [121, 63]]), w([[190, 5], [191, 58]]), w([[180, 42], [191, 60], [203, 44]])]); await p.mouse.click(...await p.locator('#rough').boundingBox().then(b => [b.x + 150, b.y + 180])); await p.fill('[data-dim=b]', '40 mm'); await p.fill('[data-dim=h]', '60 mm'); await shot(p, 'sketch'); await p.click('#add'); await shot(p, 'sketch-added') }
if (want('practice')) { await ex(p, 2); await p.evaluate(() => document.querySelector('#practice').click()); await p.click('[data-w=reveal]'); await shot(p, 'practice'); await p.evaluate(() => document.querySelector('#practice').click()) }
if (want('docs')) { await p.click('#open-docs'); await shot(p, 'docs'); await p.keyboard.press('Escape') }
if (want('phone')) { const q = await open(390, 844, { hasTouch: true, isMobile: true }); await shot(q, 'phone'); await q.screenshot({ path: out + 'phone-full.png', fullPage: true }) }
if (want('ipad')) { const q = await open(1180, 820, { hasTouch: true }); await q.evaluate(() => document.querySelector('[data-ex="1"]').click()); await shot(q, 'ipad') }
await b.close()
