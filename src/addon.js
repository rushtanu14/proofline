// The sidebar inside Google Docs. Same engine as the app; Code.gs does the reading and writing.
import { readSheet } from './engine/sheet.js'
import { math, prose, picture, speak, esc } from './ui/tex.js'

const run = (name, ...args) => new Promise((yes, no) => google.script.run.withSuccessHandler(yes).withFailureHandler(no)[name](...args))
document.head.append(Object.assign(document.createElement('style'), { textContent: `
body{font:15px/1.45 system-ui,sans-serif;color:#22302a;margin:0;padding:14px}button{font:600 14px system-ui,sans-serif;padding:8px 12px;border-radius:4px;border:1px solid #93a89b;background:#fff;color:#22302a;cursor:pointer;min-height:36px}button:hover{border-color:#22302a}button.main{background:#1f4fa3;border-color:#1f4fa3;color:#fff}button:disabled{opacity:.5}
.top,.do{display:flex;gap:8px;flex-wrap:wrap}ol{list-style:none;margin:14px 0 0;padding:0}li{border-top:1px solid #cfdccb;padding:14px 0;display:grid;gap:8px}.eq{color:#1f4fa3;font-size:18px;overflow-x:auto}.bad .eq{border-left:4px solid #b3261e;padding-left:10px}.issue{color:#b3261e;margin:0;font-weight:600}.why{margin:0;color:#50615a}.ok{color:#1d6b3f;font-weight:600;margin:0}.res{color:#1d6b3f}label{display:flex;gap:8px;align-items:center;margin-top:12px}#say{min-height:22px;margin:12px 0 0;color:#50615a}
.math svg{vertical-align:middle}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}:focus-visible{outline:3px solid #1f4fa3;outline-offset:2px}` }))
const app = document.querySelector('#app')
app.innerHTML = `<div class="top"><button class="main" data-a="read">Read my Doc</button><button data-a="all" disabled>Format every line</button></div><label><input type="checkbox" id="hints">Hide answers, I am practicing</label><p id="say" role="status">Type math in your Doc, one line at a time. Then read it here. Select some lines first to read only those.</p><ol></ol>`
const say = t => { document.querySelector('#say').textContent = t }
const isMath = (t, r) => r.tex && !/text|blank|bad/.test(r.kind) && /[=+*/^\d√∫≤≥<>]|\b(sqrt|sin|cos|tan|int|log|ln)|root|derivative/i.test(t)
const hints = () => document.querySelector('#hints').checked
let lines = [], reads = []
const shown = r => r.answer && (r.kind !== 'equation' || r.value) && !hints() && r.mark !== 'wrong' ? `${r.tex} ${r.answer}` : r.tex
const pic = async (tex, src) => { const p = await picture(tex); return { png: p.url.split(',')[1], w: p.w, h: p.h, alt: speak('$' + tex + '$'), src } }

function draw() {
  let n = 0; reads = readSheet(lines.map(l => l.text))
  document.querySelector('ol').innerHTML = lines.map((l, i) => { const r = reads[i]; if (!isMath(l.text, r)) return ''; n++
    return `<li class="${r.mark === 'wrong' ? 'bad' : ''}" data-i="${i}"><div class="eq">${math(r.tex, false)}${shown(r) !== r.tex ? ` <span class="res">${math(r.answer, false)}</span>` : ''}</div>${r.mark === 'ok' ? '<p class="ok">Correct step</p>' : ''}${r.issue && !r.issue.soft ? `<p class="issue">${prose(r.issue.text)}</p><p class="why">${prose(r.issue.why)}</p>` : ''}<div class="do">${r.fix && !hints() ? '<button data-a="fix">Fix this line</button>' : ''}${l.done ? '' : '<button data-a="format">Make it an equation</button>'}${r.result?.steps?.length && !hints() && r.mark !== 'wrong' && !r.final ? '<button data-a="steps">Add the steps</button>' : ''}</div></li>` }).join('')
  document.querySelector('[data-a=all]').disabled = !lines.some((l, i) => !l.done && isMath(l.text, reads[i]) && reads[i].mark !== 'wrong'); return n
}
async function read(after) { const d = await run('readDoc'); lines = d.lines; const n = draw(), bad = reads.filter((r, i) => r.mark === 'wrong' && isMath(lines[i].text, r)).length; say(after ?? (n ? `${n} ${n === 1 ? 'line' : 'lines'} of math found${d.selected ? ' in your selection' : ''}${bad ? `, ${bad} to fix` : ''}.` : 'No math found yet. Try typing 3x + 5 = 20 on its own line.')) }
document.querySelector('#hints').onchange = draw
app.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return
  const i = +b.closest('li')?.dataset.i, l = lines[i], r = reads[i], a = b.dataset.a; b.disabled = true
  try {
    if (a === 'read') await read()
    if (a === 'format') { await run('formatLines', [{ i: l.i, was: l.text, pic: await pic(shown(r), l.text) }]); await read('Done. The equation is in your Doc.') }
    if (a === 'all') { const jobs = []; for (const [k, x] of lines.entries()) if (!x.done && isMath(x.text, reads[k]) && reads[k].mark !== 'wrong') jobs.push({ i: x.i, was: x.text, pic: await pic(shown(reads[k]), x.text) }); await run('formatLines', jobs); await read(`${jobs.length} ${jobs.length === 1 ? 'line' : 'lines'} formatted.`) }
    if (a === 'fix') { await run('fixLine', l.i, l.text, r.fix); await read('Line fixed.') }
    if (a === 'steps') { const steps = []; for (const s of r.result.steps) steps.push({ text: plain(s.title) + '. ' + plain(s.why), pic: s.tex ? await pic(s.tex) : null }); await run('addSteps', l.i, l.text, steps); await read('Steps added under the line.') }
  } catch (x) { say(x.message || 'That did not work. Read the Doc again and retry.') }
  b.disabled = false
})
const plain = s => String(s ?? '').split('$').map((t, i) => i % 2 ? t.replace(/\\(?:text|left|right)|[{}\\]/g, '').replace(/cdot/g, '×').replace(/,/g, ' ') : t).join('')
read().catch(() => {})
