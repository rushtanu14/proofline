// Films the running app, one spoken line at a time. Usage: URL=... node video/make.mjs   (macOS, for the `say` voice)
// To use your own voice, put recordings at video/voice/01.m4a, 02.m4a, ... in script order.
import { execFileSync as sh } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'
import ffmpeg from '@ffmpeg-installer/ffmpeg'; import { launch, URL_ } from '../e2e/lib.mjs'; import { fakeDoc } from '../e2e/fakedoc.mjs'; import { CUES } from './script.mjs'
const OUT = path.resolve('video/out'), F = OUT + '/frames'; fs.mkdirSync(F, { recursive: true }); for (const f of fs.readdirSync(F)) fs.unlinkSync(`${F}/${f}`)
const ff = (...a) => sh(ffmpeg.path, ['-y', '-loglevel', 'error', ...a], { maxBuffer: 1 << 28 }), RATE = 48000, VOICE = process.env.VOICE || 'Samantha', SPEED = process.env.SPEED || '182', sleep = ms => new Promise(r => setTimeout(r, ms))
const speech = CUES.map(([, say], i) => {
  const n = String(i + 1).padStart(2, '0'), own = ['m4a', 'wav', 'mp3', 'aiff'].map(x => `video/voice/${n}.${x}`).find(f => fs.existsSync(f)); let src = own
  if (!src) { src = `${OUT}/${n}.aiff`; sh('say', ['-v', VOICE, '-r', SPEED, '-o', src, say]) }
  return ff('-i', src, '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-')
})
const secs = speech.map(b => b.length / 2 / RATE); console.log('voice', secs.reduce((a, b) => a + b).toFixed(1), 's')

const b = await launch({ args: ['--force-device-scale-factor=1.5', '--window-size=1280,720'] }), ctx = await b.newContext({ viewport: null, permissions: ['clipboard-read', 'clipboard-write'] }), overlay = fs.readFileSync('video/overlay.js', 'utf8')
const app = await ctx.newPage(), doc = await ctx.newPage(); let p = app, shots = [], now = [0, 0]
for (const q of [app, doc]) q.on('pageerror', e => { console.log('PAGEERR', e.message); process.exitCode = 1 })
async function film(q) { q.cdp ??= await ctx.newCDPSession(q); q.cdp.removeAllListeners('Page.screencastFrame'); q.cdp.on('Page.screencastFrame', f => { q.cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); if (q !== p) return; const name = `${F}/${String(shots.length).padStart(6, '0')}.jpg`; fs.writeFileSync(name, Buffer.from(f.data, 'base64')); shots.push([f.metadata.timestamp, name]) }); await q.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 93, maxWidth: 1920, maxHeight: 1080 }) }

// the test document, ready in a second tab
await fakeDoc(doc, URL_, ['Algebra homework, question 4', '3(x - 4) = 2x + 5', '3x - 4 = 2x + 5', '', 'Physics, question 2', 'F = 12 N', 'd = 3 m', 'W = F*d'], '<style>body{margin:0;background:#e9edf3;display:grid;grid-template-columns:1fr 330px;height:100vh}#page{background:#fff;margin:26px auto 0;width:640px;padding:54px 70px;font:19px/1.75 Arial,sans-serif;box-shadow:0 1px 4px #0003}#page p{margin:0;min-height:33px}#page img{vertical-align:middle;zoom:1.3}#side{background:#fff;border-left:1px solid #c6ccd6;overflow:auto;padding-bottom:100px}</style><div id="page"></div><div id="side"><div id="app"></div></div>')
await doc.evaluate(() => { window.onDoc = () => { document.querySelector('#page').innerHTML = body_.kids.map(k => `<p>${k.kids.length ? `<img src="data:image/png;base64,${btoa(k.kids[0].bytes)}" width="${k.kids[0].w}">` : k.text}</p>`).join('') }; onDoc() })
await doc.addScriptTag({ url: URL_ + 'addon.js' }); await doc.waitForSelector('li'); await doc.evaluate(overlay)
await app.bringToFront(); await app.goto(URL_); await app.waitForTimeout(2500); await app.evaluate(() => localStorage.clear()); await app.evaluate(() => { document.querySelector('[data-do=clear]').click() }); await app.evaluate(overlay); await app.evaluate(() => { document.querySelector('#title').value = 'Homework, question 4'; document.querySelector('#title').dispatchEvent(new Event('input')); document.querySelector('#toast').className = '' })
await app.click('.modes [data-mode=write]'); await app.waitForFunction(() => document.querySelector('#reader').textContent === '', null, { timeout: 60000 }); await app.mouse.move(640, 400); await sleep(500)

const t = {
  wait: sleep, ring: s => p.evaluate(s => film.ring(s), s ?? null), raise: () => p.evaluate(() => film.raise()), card: h => p.evaluate(h => film.card(h), h), key: k => p.keyboard.press(k),
  async glide(x, y) { const [a, c] = now, n = Math.max(6, Math.round(Math.hypot(x - a, y - c) / 26)); for (let i = 1; i <= n; i++) { const k = i / n, s = k * k * (3 - 2 * k); await p.mouse.move(a + (x - a) * s, c + (y - c) * s); await sleep(11) } now = [x, y] },
  async at(sel) { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await sleep(60); const r = await l.boundingBox(); return r },
  async click(sel) { const r = await t.at(sel); await t.glide(r.x + Math.min(r.width / 2, 120), r.y + r.height / 2); await sleep(90); await p.mouse.down(); await sleep(50); await p.mouse.up(); await sleep(160) },
  async tap(sel, x, y) { const r = await t.at(sel); await t.glide(r.x + x, r.y + y); await p.mouse.down(); await p.mouse.up(); await sleep(200) },
  async fill(sel, v) { await t.click(sel); await p.keyboard.type(v, { delay: 65 }) },
  async type(v) { await p.evaluate(() => document.querySelector('#entry').focus()); await p.keyboard.type(v, { delay: 58 }); await sleep(250) },
  async ink(strokes, sel = '#ink', pace = 2) { const r = await t.at(sel); for (const s of strokes) { await t.glide(r.x + s[0].x, r.y + s[0].y); await p.mouse.down(); for (const q of s.slice(1).filter((_, j, a) => sel !== '#ink' || j % 2 || j === a.length - 1)) { await p.mouse.move(r.x + q.x, r.y + q.y); await sleep(pace) } now = [r.x + s.at(-1).x, r.y + s.at(-1).y]; await p.mouse.up(); await sleep(15) } },
  async read() { await p.waitForFunction(() => document.querySelector('#entry').value && document.querySelector('#reader').textContent === '', null, { timeout: 20000 }); await p.evaluate(() => document.querySelector('#composer').scrollIntoView({ block: 'nearest', behavior: 'smooth' })); await sleep(350) },
  async blank() { await p.evaluate(() => { document.querySelector('[data-do=clear]').click(); document.querySelector('#toast').className = ''; document.querySelector('.modes [data-mode=type]').click(); scrollTo(0, 0) }) },
  async example(i) { await p.evaluate(i => { document.querySelector(`[data-ex="${i}"]`).click(); document.querySelector('#toast').className = ''; scrollTo(0, 0) }, i) },
  async docs() { p = doc; now = [700, 300]; await doc.bringToFront(); await film(doc); await t.caption?.() }, async home() { p = app; await app.bringToFront(); await film(app); await app.evaluate(() => { document.querySelector('#docs').close(); film.raise(); film.ring(null); film.card(null) }); await t.caption?.() },
}
await film(app); const starts = [], ends = []
for (const [i, [ch, , cap, act, fine]] of CUES.entries()) {
  t.caption = () => p.evaluate(a => film.cap(...a), [ch, cap, fine ?? '', (i + 1) / CUES.length]); if (ch === 'How it works') { await t.home(); await t.card('') }
  await t.caption(); const t0 = Date.now(); starts.push(t0 / 1000); await act(t); const left = secs[i] * 1000 + 380 - (Date.now() - t0); console.log(`${i + 1} ${ch}: voice ${secs[i].toFixed(1)} s, ${left < 0 ? `action ran ${(-left / 1000).toFixed(1)} s over` : 'ok'}`); if (left > 0) await sleep(left); ends.push(Date.now() / 1000)
}
await sleep(200); await b.close()

// picture: every captured frame, held until the next one
const T0 = starts[0], end = ends.at(-1), first = shots.findLastIndex(([s]) => s <= T0 + 0.12), use = shots.slice(Math.max(0, first)); let list = ''
use.forEach(([s, f], i) => { const a = Math.max(s, T0), z = Math.min(use[i + 1]?.[0] ?? end, end); if (z > a) list += `file '${f}'\nduration ${(z - a).toFixed(4)}\n` }); list += `file '${use.at(-1)[1]}'\n`; fs.writeFileSync(`${OUT}/frames.txt`, list)
// sound
const pcm = Buffer.alloc(Math.ceil((end - T0) * RATE) * 2); speech.forEach((s, i) => s.copy(pcm, Math.round((starts[i] - T0 + 0.1) * RATE) * 2)); fs.writeFileSync(`${OUT}/voice.raw`, pcm)
ff('-f', 'concat', '-safe', '0', '-i', `${OUT}/frames.txt`, '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', `${OUT}/voice.raw`, '-vf', 'fps=30,scale=1920:1080,format=yuv420p', '-af', 'loudnorm=I=-16:TP=-1.5', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-c:a', 'aac', '-b:a', '160k', '-ar', String(RATE), '-t', (end - T0).toFixed(2), '-movflags', '+faststart', '-map_metadata', '-1', `${OUT}/proofline-demo.mp4`)
// captions for the sound-on version too
const stamp = s => new Date(s * 1000).toISOString().slice(11, 23).replace('.', ','); let srt = '', n = 1
CUES.forEach(([, say], i) => { const parts = say.match(/[^.?!]+[.?!]+/g).map(x => x.trim()), total = say.length; let at = starts[i] - T0 + 0.1; for (const x of parts) { const d = secs[i] * x.length / total; srt += `${n++}\n${stamp(at)} --> ${stamp(Math.min(at + d, end - T0))}\n${x}\n\n`; at += d } }); fs.writeFileSync(`${OUT}/proofline-demo.srt`, srt)
console.log('length', (end - T0).toFixed(1), 's, frames', use.length); fs.writeFileSync(`${OUT}/starts.json`, JSON.stringify(starts.map(s => +(s - T0).toFixed(2))))
