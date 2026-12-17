// Runs the real Code.gs against a small stand-in for a Google Doc, with the real sidebar on top.
import { launch, URL_ } from './lib.mjs'; import { fakeDoc } from './fakedoc.mjs'; import assert from 'node:assert/strict'
const b = await launch(), p = await b.newPage({ viewport: { width: 300, height: 900 } }); p.on('pageerror', e => { console.log('PAGEERR', e.message); process.exitCode = 1 })
await fakeDoc(p, URL_, ['My homework', '3(x - 4) = 2x + 5', '3x - 4 = 2x + 5', '', 'F = 12 N', 'd = 3 m', 'W = F*d'])
await p.addScriptTag({ url: URL_ + 'addon.js' }); await p.waitForSelector('li')
const doc = () => p.evaluate(() => body_.kids.map(k => k.kids.length ? `[${k.kids[0].title ?? ''}|${k.kids[0].alt}|${k.kids[0].bytes.slice(1, 4)}]` : k.text)), says = re => p.waitForFunction(s => new RegExp(s).test(document.querySelector('#say').textContent), re)
assert.match(await p.textContent('#say'), /5 lines of math found, 1 to fix/)
await p.click('.bad [data-a=fix]'); await says('fixed'); assert.equal((await doc())[2], '3x - 12 = 2x + 5')
await p.click('[data-a=all]'); await says('formatted'); let d = await doc(); assert.match(d[6], /Proofline: W = F\*d\|.*36 newton meters.*\|PNG/); assert.equal(d[0], 'My homework')
await p.click('li[data-i="1"] [data-a=steps]'); await says('Steps added'); d = await doc(); assert.ok(d.length > 10); assert.match(d[2], /^Expand/)
await p.evaluate(() => body_.kids[1].clear()); await p.click('li[data-i="1"] [data-a=steps]'); await says('has changed'); console.log('Docs sidebar ok'); await b.close()
