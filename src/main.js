import '@fontsource-variable/atkinson-hyperlegible-next'
import { readSheet, suggest } from './engine/sheet.js'
import { vars } from './engine/math.js'
import { parseLine } from './engine/parse.js'
import { clean, add as join, MEASURES, angleOf } from './engine/shapes.js'
import { rank } from './ink/rank.js'
import { math, prose, esc, speak } from './ui/tex.js'
import { Ink, looks } from './ui/ink.js'
import { figure, graph, inside, shapePath, bounds } from './ui/figure.js'
import { copyForDocs, toLatex } from './ui/export.js'
import { EXAMPLES, TRY } from './examples.js'

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const entry = $('#entry'), composer = $('#composer'), work = $('#work')

// --- state: a list of lines, and one composer that sits at position `at`. `editing` means it stands in for the line already there ---
const S = { title: 'Homework check', lines: [], at: 0, editing: false, mode: 'type', sel: null, practice: false, shown: 0, key: '', queue: [] }
const saved = (() => { try { return JSON.parse(localStorage.proofline) } catch { return null } })()
const load = (title, lines) => { S.title = title; S.lines = structuredClone(lines); S.editing = false; S.at = S.lines.length; S.sel = null; S.queue = []; entry.value = '' }
if (saved?.lines?.length) { load(saved.title, saved.lines); S.practice = !!saved.practice } else load(...EXAMPLES[0])
const keep = () => { try { localStorage.proofline = JSON.stringify({ title: S.title, lines: S.lines, practice: S.practice }) } catch {} }

let past = null
const snap = () => { past = structuredClone({ title: S.title, lines: S.lines, at: S.at }) }
let toastTimer
function toast(text, undo) { const t = $('#toast'); t.textContent = text; if (undo) { const b = Object.assign(document.createElement('button'), { textContent: 'Undo' }); b.onclick = () => { Object.assign(S, past, { editing: false, sel: null }); t.className = ''; render() }; t.append(b) } t.className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = '' }, undo ? 7000 : 3500) }

const isFig = l => typeof l === 'object'
const text = l => isFig(l) ? '' : l
let reads = [], live = null                                 // reads[i] matches all()[i]
const all = () => { const a = [...S.lines]; a.splice(S.at, S.editing ? 1 : 0, entry.value); return a }

// --- drawing the sheet ---
const PEN = {
  ok: '<svg class="mark ok" viewBox="0 0 28 24" aria-hidden="true"><path d="M3 13.500c2 2 4 4.500 5.500 7.500C12 12.500 17 6.500 25 2"/></svg>',
  carried: '<svg class="mark carried" viewBox="0 0 28 24" aria-hidden="true"><path d="M3 13.500c2 2 4 4.500 5.500 7.500C12 12.500 17 6.500 25 2"/></svg>',
  partial: '<svg class="mark partial" viewBox="0 0 28 24" aria-hidden="true"><path d="M4 13c4-5 7-5 10 0s6 5 10 0"/></svg>',
  wrong: '<svg class="mark wrong" viewBox="0 0 28 24" aria-hidden="true"><path d="M5 4c5 5 11 11 17 16"/><path d="M22 3C16 9 10 15 4 21"/></svg>',
}
const RING = '<svg class="ring" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true"><path d="M28 9C70 1 150 2 182 14c20 9 13 31-12 38-38 9-110 9-146 0C-2 45-4 22 22 11c14-6 40-9 66-9" vector-effect="non-scaling-stroke"/></svg>'
const SAY = { ok: 'correct', wrong: 'needs a fix', partial: 'missing an answer', carried: 'follows from an earlier slip' }
const unrelated = r => r.mark === 'wrong' && r.kind === 'equation' && r.result?.steps?.length > 0 && /^Check what/.test(r.issue?.why ?? '')
function result(r, i) {                                     // answers worth showing beside the line itself
  if (!r?.answer || S.practice || r.mark === 'wrong') return ''
  if (r.kind !== 'equation' || r.value) return math(r.answer, false)
  return !reads[i + 1]?.mark && r.result?.steps?.length && !r.formula && (!r.target || S.sel === i) ? '<span class="so">so</span>' + math(r.answer, false) : ''
}
function row(l, i, n) {
  if (isFig(l)) return `<li class="row figure${S.sel === i ? ' on' : ''}" data-i="${i}"><button class="eq">${figure(l.fig).svg}</button>${tools(i, true)}</li>`
  const r = reads[i]
  if (r.kind === 'blank') return `<li class="row gap" data-i="${i}"><button class="eq" aria-label="Gap between problems. Edit it"></button></li>`
  const bad = r.mark === 'wrong', body = r.tex ? math(r.tex) : `<span class="plain">${esc(r.text ?? l)}</span>`
  const res = result(r, i)
  return `<li class="row ${r.kind}${bad ? ' bad' : ''}${S.sel === i ? ' on' : ''}" data-i="${i}"><span class="margin">${PEN[r.mark] ?? ''}</span>
    <button class="eq" aria-label="Line ${n}: ${esc(speak('$' + (r.tex ?? '') + '$') || l)}${r.mark ? ', ' + SAY[r.mark] : ''}"${S.sel === i ? ' aria-current="true"' : ''}><span class="ink">${body}${bad ? RING : ''}</span></button>${res ? `<span class="res">${res}</span>` : ''}
    ${r.issue && !r.issue.soft ? `<p class="note">${prose(r.issue.text)}${r.fix && !S.practice ? ` <button data-act="fix" class="pen">Fix it</button>` : ''}${unrelated(r) ? ' <button data-act="split" class="pen calm">It is a new problem</button>' : ''}</p>` : ''}${tools(i)}</li>`
}
const tools = (i, fig) => S.sel === i ? `<span class="tools">${fig ? '' : '<button data-act="edit">Edit</button>'}<button data-act="insert">Add a line below</button><button data-act="delete">Delete</button></span>` : ''

function render() {
  const lines = all(); reads = readSheet(lines.map(text)); live = entry.value.trim() ? reads[S.at] : null
  if (S.sel != null && (S.sel >= lines.length || S.sel === S.at)) S.sel = null
  let n = 0; const html = lines.map((l, i) => i === S.at ? '' : row(l, i, text(l).trim() ? ++n : n))
  $('#above').innerHTML = html.slice(0, S.at).join(''); $('#below').innerHTML = html.slice(S.at + 1).join('')
  const marked = reads.filter(r => r.mark), wrong = marked.filter(r => r.mark === 'wrong' || r.mark === 'partial').length
  $('#status').textContent = wrong ? `${wrong} to fix` : marked.length ? `${marked.length} ${marked.length === 1 ? 'step' : 'steps'} correct` : 'Ready'
  $('#status').className = wrong ? 'bad' : marked.length ? 'good' : ''
  if (document.activeElement !== $('#title')) $('#title').value = S.title
  compose(); panel(); keep()
}

// --- the composer ---
let offers = []
function compose() {
  const t = entry.value, r = live, before = reads.slice(0, S.at)
  composer.dataset.mode = S.mode
  $$('.modes [data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === S.mode))
  $('#where').textContent = S.editing ? 'Changing this line' : S.at < S.lines.length ? 'Adding a line here' : ''
  $('#cancel').hidden = !S.editing && S.at === S.lines.length; $('#to-end').hidden = S.editing || S.at === S.lines.length
  $('#add').textContent = S.mode === 'sketch' ? 'Add to sheet' : S.editing ? 'Save line' : 'Add line'
  $('#add').disabled = S.mode === 'sketch' ? !drawing.length : S.mode === 'write' && !t.trim(); $('#as-text').hidden = S.mode !== 'write' || !t.trim()

  const typo = (r?.fixes ?? []).filter(f => f.why !== 'Added brackets')
  $('#preview').innerHTML = S.mode === 'sketch' || !r ? '' : `<span class="margin">${PEN[r.mark] ?? ''}</span><span class="big">${r.tex ? math(r.tex) : `<span class="plain">${r.kind === 'text' ? esc(r.text) : ''}</span>`}${r.mark === 'wrong' ? RING : ''}</span>${result(r, S.at) ? `<span class="res">${result(r, S.at)}</span>` : ''}`
    + (typo.length ? `<p class="fixes">Tidied up: ${typo.map(f => `<s>${esc(f.from)}</s> <b>${esc(f.to)}</b>`).join(', ')}</p>` : '')
    + (r.issue && !(r.issue.soft && r.kind === 'bad') ? `<p class="note${r.issue.soft ? ' soft' : ''}">${prose(r.issue.text)}${r.fix && (!S.practice || r.fixLabel) ? ` <button data-act="fix-live" class="pen${r.fixLabel ? ' calm' : ''}">${r.fixLabel ?? 'Fix it'}</button>` : ''}${unrelated(r) ? ' <button data-act="split-live" class="pen calm">It is a new problem</button>' : ''}</p>` : '')

  offers = S.mode === 'sketch' ? [] : suggest(t, r, before)
  if (r?.ghost && !offers.length && S.mode === 'type') offers = [{ insert: t.trimEnd() + r.ghost, label: 'Answer' }]
  if (S.practice) offers = offers.filter(o => !/Answer|Next step/.test(o.label))
  const first = offers[0], g = first && S.mode === 'type' && first.insert.toLowerCase().startsWith(t.toLowerCase()) ? first.insert.slice(t.length) : ''
  $('#ghost').innerHTML = g ? `<i>${esc(t)}</i>${esc(g)}<kbd>Tab</kbd>` : ''
  entry.placeholder = g ? '' : S.lines.length ? 'Next line' : 'Type math, like 3x + 5 = 20'
  $('#offers').innerHTML = S.mode === 'write' ? choices() : offers.map((o, i) => `<button data-offer="${i}"><span>${esc(o.label)}</span>${math(readSheet([o.insert])[0].tex ?? esc(o.insert), false)}</button>`).join('')
}
const focus = () => { if (S.mode === 'type') entry.focus({ preventScroll: true }) }
const reveal = () => requestAnimationFrame(() => composer.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))
function toEnd() { S.at = S.lines.length; S.editing = false; S.queue = []; entry.value = '' }
function commit() {
  if (S.mode === 'sketch') return addSketch()
  const t = entry.value.trim(), prev = S.lines[S.at - 1]
  if (!t && !S.editing && (S.at === 0 || prev === '')) return
  if (S.editing) { S.lines[S.at] = t; S.sel = S.at; toEnd() } else {
    S.lines.splice(S.at, 0, t); S.sel = t ? S.at : null; S.at++; entry.value = ''
    if (S.queue.length) { S.queue.shift(); if (S.queue.length) entry.value = S.queue[0] + ' = '; else { S.sel = S.at; toEnd() } }
  }
  ink.clear(); readings = []; render(); focus(); reveal()
}
function edit(i) { if (isFig(S.lines[i])) return; S.at = i; S.editing = true; S.sel = null; S.mode = 'type'; entry.value = S.lines[i]; S.queue = []; render(); focus(); entry.setSelectionRange(999, 999) }
const real = i => i - (!S.editing && i > S.at ? 1 : 0)      // position in all() to position in S.lines

entry.addEventListener('input', () => { S.sel = null; render() })
entry.addEventListener('keydown', e => {
  const ghost = $('#ghost').textContent, end = entry.selectionStart === entry.value.length
  if (ghost && (e.key === 'Tab' && !e.shiftKey || e.key === 'ArrowRight' && end)) { e.preventDefault(); S.sel = null; entry.value = offers[0].insert; render() }
  else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); commit() }
  else if (e.key === 'Escape') { if (S.editing || S.at < S.lines.length) { toEnd(); render() } else $('#ghost').innerHTML = '' }
  else if (e.key === 'Backspace' && !entry.value && !S.editing && S.at && !isFig(S.lines[S.at - 1])) { e.preventDefault(); const i = S.at - 1; entry.value = S.lines[i]; S.lines.splice(i, 1); S.at = i; render(); entry.setSelectionRange(999, 999) }
  else if (e.key === 'ArrowUp' && !entry.value && S.at) { e.preventDefault(); $(`#above li:last-child .eq`)?.focus() }
})
function setMode(m) { S.mode = m; if (m === 'write') wake(); render(); requestAnimationFrame(() => { ink.fit(); rough.fit() }); focus(); if (m !== 'type') reveal() }
$('.modes').addEventListener('click', e => { const m = e.target.dataset.mode; if (m) setMode(m) })
$('#add').onclick = commit; $('#as-text').onclick = () => setMode('type')
$('#cancel').onclick = $('#to-end').onclick = () => { toEnd(); render(); focus(); reveal() }
$('#offers').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return
  S.sel = null; if (b.dataset.pick) { picked = +b.dataset.pick; entry.value = readings[picked].src; render() } else { entry.value = offers[b.dataset.offer].insert; render(); focus() }
})
$('#preview').addEventListener('click', e => { const act = e.target.dataset.act; if (act === 'fix-live') { entry.value = live.fix; picked = -1 } else if (act === 'split-live') { S.lines.splice(S.at, 0, ''); S.at++ } else return; render(); focus() })

$('.paper').addEventListener('click', e => {
  const li = e.target.closest('.row'); if (!li) return
  const i = +li.dataset.i, act = e.target.closest('[data-act]')?.dataset.act, k = real(i)
  if (act === 'fix') { snap(); S.lines[k] = reads[i].fix; S.sel = i; toast('Line fixed.', true) }
  else if (act === 'delete') { snap(); S.lines.splice(k, 1); if (k < S.at) S.at--; S.sel = null; toast('Line deleted.', true) }
  else if (act === 'split') { snap(); S.lines.splice(k, 0, ''); if (k < S.at) S.at++; S.sel = i + 1; render(); return }
  else if (act === 'insert') { S.at = k + 1; S.editing = false; entry.value = ''; S.sel = null; render(); focus(); return reveal() }
  else if (act === 'edit' || S.sel === i && !isFig(S.lines[k]) && e.target.closest('.eq') || reads[i].kind === 'blank' && !isFig(S.lines[k])) return edit(k)
  else if (e.target.closest('.eq')) { S.sel = i; S.shown = 0 } else return
  render(); $(`.row[data-i="${i}"] .eq`)?.focus({ preventScroll: true })
})

// --- the working ---
const stepHtml = s => `<li><h3>${prose(s.title)}</h3>${s.tex ? `<div class="tex">${math(s.tex)}</div>` : ''}<p>${prose(s.why)}</p></li>`
function subject() { if (S.sel != null) return S.sel; if (live && (live.kind !== 'bad' || live.issue && !live.issue.soft)) return S.at; const slip = entry.value.trim() ? -1 : reads.findIndex(r => r.mark === 'wrong'); if (slip >= 0) return slip; for (let i = Math.min(S.at, reads.length) - 1; i >= 0; i--) if (!['blank', 'bad'].includes(reads[i].kind)) return i; return -1 }
function panel() {
  const i = subject(), r = reads[i], l = all()[i]; speechSynthesis?.cancel(); document.body.classList.remove('talking')
  const key = i + '|' + (r?.src ?? ''); if (key !== S.key) { S.key = key; S.shown = 0 }
  if (!r || r.kind === 'text' && !isFig(l)) return void (work.innerHTML = `<h2>What you can write</h2><p>Shorthand, rough spelling and plain words all work. Try one.</p><ul class="try">${TRY.map(([t, w]) => `<li><button data-try="${esc(t)}"><code>${esc(t)}</code><span>${esc(w)}</span></button></li>`).join('')}</ul>`)
  if (isFig(l)) return void (work.innerHTML = `<h2>Sketch</h2><p>Measurements from this sketch are the lines under it. Change a value there and everything below it updates.</p>`)
  const res = r.result, steps = res?.steps ?? [], hide = S.practice, upto = hide ? S.shown : steps.length, solved = upto >= steps.length
  const final = r.answer && !r.answer.startsWith('=') ? r.answer : r.answer ? r.answer.replace(/^= /, '') : ''
  let h = `<h2>${prose(r.title ?? 'Working')}</h2>`
  if (r.issue) h += `<div class="issue${r.issue.soft ? ' soft' : ''}"><p>${prose(r.issue.text)}</p>${r.issue.why ? `<p class="why">${prose(r.issue.why)}</p>` : ''}${r.fix && (!hide || r.fixLabel) ? `${r.fixLabel ? '' : `<p class="swap">It should read ${math(readSheet([r.fix])[0].tex ?? '', false)}</p>`}<button data-w="fix" class="pen${r.fixLabel ? ' calm' : ''}">${r.fixLabel ?? 'Fix this line'}</button>` : r.fix && hide ? '<p class="why">Have another go at this line.</p>' : ''}</div>`
  if (r.mark === 'ok' && !r.final) h += `<p class="good">This step follows from the one before.</p>`
  if (r.final) h += `<p class="good">That is the answer. Every step checks out.</p>`
  if (res?.unsupported) h += `<p>${prose(res.unsupported)}</p>`
  if (r.graph) h += graph(r.graph)
  if (r.missing?.length && r.formula) h += `<p>Give the letters values and I will work out the rest.</p><div class="chips">${r.missing.map(v => `<button data-w="fill" data-v="${v}" aria-label="Give ${v.replace('_', ' ')} a value">${math(texOf(v), false)} = ?</button>`).join('')}</div>`
  if (r.letters?.length > 1) h += `<p>Solve for</p><div class="chips">${r.letters.map(v => `<button data-w="for" data-v="${v}" aria-label="Solve for ${v.replace('_', ' ')}"${r.target === v ? ' aria-pressed="true"' : ''}>${math(texOf(v), false)}</button>`).join('')}</div>`
  if (steps.length && !r.final) {
    if (r.mark === 'wrong' && r.kind === 'equation') h += `<h3 class="from">${hide ? 'From this line' : 'Solving this line as written'}</h3>`
    h += `<ol class="steps">${steps.slice(0, upto).map(stepHtml).join('')}</ol>`
    if (hide && !solved) h += `<div class="hint"><p>${S.shown ? 'Next: ' : 'Try this first: '}${prose(steps[S.shown].title)}</p><button data-w="reveal" class="primary">Show me this step</button></div>`
  }
  if (final && solved && !r.final && r.mark !== 'wrong') h += `<div class="answer">${math(final)}</div>${r.note ? `<p class="why">${prose(r.note)}</p>` : ''}${res?.check ? `<p class="why">Checked by putting ${math(res.check.v, false)} back in: both sides come to the same value. ${math(res.check.tex, false)}</p>` : res?.verified ? `<p class="why">${esc(res.verified)}</p>` : ''}`
  if (steps.length && solved && !r.final) h += `<div class="acts">${steps.some(s => s.src) && r.mark !== 'wrong' ? '<button data-w="steps">Add steps to sheet</button>' : ''}${'speechSynthesis' in window ? '<button data-w="say">Read aloud</button>' : ''}</div>`
  if (!steps.length && !r.issue && !r.formula && r.title === 'Given') h += `<p>I will use this value in the lines below.</p>`
  work.innerHTML = h
}
const texOf = v => readSheet([v])[0].tex ?? v
work.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return
  const i = subject(), r = reads[i], onLive = i === S.at, k = onLive ? S.at : real(i), put = t => { if (onLive) entry.value = t; else S.lines[k] = t }
  if (b.dataset.try) { entry.value = b.dataset.try; setMode('type') }
  else if (b.dataset.w === 'fix') { snap(); put(r.fix); if (!onLive) { S.sel = i; toast('Line fixed.', true) } render() }
  else if (b.dataset.w === 'reveal') { S.shown++; const keepKey = S.key; panel(); S.key = keepKey; work.querySelector('.steps li:last-child')?.scrollIntoView({ block: 'nearest' }); work.querySelector('[data-w="reveal"], .acts button')?.focus() }
  else if (b.dataset.w === 'for') { put(r.src.replace(/,?\s*(solve )?for \S+$/, '') + `, solve for ${b.dataset.v}`); if (!onLive) S.sel = i; render() }
  else if (b.dataset.w === 'fill') {
    if (onLive) { S.lines.splice(S.at, S.editing ? 1 : 0, entry.value.trim()); S.editing = false }
    S.at = k; S.sel = null; S.mode = 'type'; const left = r.src.match(/^\s*(\w+)\s*=/)?.[1]; S.queue = [b.dataset.v, ...r.missing.filter(v => v !== b.dataset.v && v !== left), left].filter(v => r.missing.includes(v)).slice(0, Math.max(1, r.missing.length - 1)); entry.value = S.queue[0] + ' = '; render(); focus(); reveal()
  } else if (b.dataset.w === 'steps') {
    snap(); if (onLive) { S.lines.splice(S.at, S.editing ? 1 : 0, entry.value.trim()) }
    const add = r.result.steps.map(s => s.src).filter(Boolean), last = r.result.src; if (r.kind === 'equation' && !r.value && last && add.at(-1) !== last) add.push(last)
    S.lines.splice(k + 1, 0, ...add); toEnd(); S.sel = k + add.length; render(); toast(`${add.length} ${add.length === 1 ? 'line' : 'lines'} added.`, true); reveal()
  } else if (b.dataset.w === 'say') {
    if (document.body.classList.contains('talking')) { speechSynthesis.cancel(); return }
    const u = new SpeechSynthesisUtterance([speak(r.title), ...r.result.steps.map(s => `${speak(s.title)}. ${speak('$' + (s.tex ?? '') + '$')}. ${speak(s.why)}`), r.answer ? 'So, ' + speak('$' + r.answer + '$') : ''].join('. ')); u.rate = 0.95; u.onend = u.onerror = () => { document.body.classList.remove('talking'); b.textContent = 'Read aloud' }
    speechSynthesis.cancel(); speechSynthesis.speak(u); document.body.classList.add('talking'); b.textContent = 'Stop reading'
  }
})

// --- handwriting ---
let worker, ready = false, readings = [], picked = 0, job = 0, pending = null, timer
const reader = $('#reader')
function wake() {
  if (worker) return
  worker = new Worker(new URL('./ink/worker.js', import.meta.url), { type: 'module' }); reader.textContent = 'Getting the handwriting reader ready'
  worker.onmessage = ({ data: d }) => {
    if (d.error) { reader.textContent = ready ? 'I could not read that. Try writing it again.' : 'The handwriting reader did not load. Check your connection, or type the line instead.'; if (!ready) { worker.terminate(); worker = null } return }
    if (d.ready) { ready = true; reader.textContent = ''; if (pending) recognize(); return }
    if (d.progress) { reader.textContent = `Getting the handwriting reader ready, ${Math.round(d.progress * 100)}%. This happens once.`; return }
    if (d.id !== job) return
    const known = new Set(), seen = new Set(); for (const l of S.lines.slice(0, S.at).map(text)) { const p = parseLine(l); for (const n of [...(p.sides ?? []), ...(p.values ?? [])]) for (const v of vars(n)) seen.add(v) }
    reads.slice(0, S.at).forEach(r => { if (r.value) known.add(r.src.split('=')[0].trim()) })
    readings = rank(d.readings, seen, known).slice(0, 4); picked = 0; S.sel = null; entry.value = readings[0]?.src ?? ''
    reader.textContent = d.last ? '' : 'Taking a second look'; document.documentElement.dataset.readMs = Math.round(d.ms); render()
  }
  worker.postMessage({ base: new URL('./', document.baseURI).href })
}
function recognize() {
  if (!ink.strokes.length) return
  if (!ready) { pending = true; return }
  pending = null; job++; reader.textContent = 'Reading'; worker.postMessage({ id: job, looks: looks(ink.strokes) })
}
const ink = new Ink($('#ink'), {
  width: 3, start: () => { clearTimeout(timer); job++; $('#ink-hint').hidden = true },
  done: () => { clearTimeout(timer); if (!ink.strokes.length) { job++; readings = []; entry.value = ''; reader.textContent = ''; $('#ink-hint').hidden = false; render() } else timer = setTimeout(recognize, 750) },
})
const choices = () => readings.length < 2 ? '' : `<span class="ask">Did you mean</span>` + readings.map((c, i) => `<button data-pick="${i}" aria-label="${esc(speak('$' + c.tex + '$'))}"${i === picked ? ' aria-pressed="true"' : ''}>${math(readSheet([c.src])[0].tex ?? c.tex, false)}</button>`).join('')
composer.addEventListener('click', e => {
  const b = e.target.closest('[data-ink]'); if (!b) return
  if (b.dataset.ink === 'undo') ink.undo(); else if (b.dataset.ink === 'clear') { ink.clear(); ink.done() } else { ink.erasing = !ink.erasing; b.setAttribute('aria-pressed', ink.erasing) }
})

// --- sketching: every stroke is cleaned as soon as the pen lifts ---
let drawing = [], history = [], chosen = -1
const rough = new Ink($('#rough'), {
  width: 3, color: '#6B7A70', start: () => { $('#sketch-hint').hidden = true },
  done: pts => {
    rough.clear()
    const a = pts?.[0], size = pts ? Math.max(...pts.map(p => Math.hypot(p.x - a.x, p.y - a.y))) : 0
    if (pts && size < 8) { chosen = pickShape(a); return drawSketch() }
    const s = pts && clean(pts); if (!s) return
    history.push(drawing); drawing = join(drawing, s); chosen = drawing.length - 1
    if (drawing.length === history.at(-1).length) chosen = drawing.findIndex((x, i) => x !== history.at(-1)[i])
    drawSketch(pts); render()
  },
})
function pickShape(p) { let best = -1, area = Infinity; drawing.forEach((s, i) => { const b = bounds(s), A = (b.x1 - b.x0 + 24) * (b.y1 - b.y0 + 24); if (p.x > b.x0 - 12 && p.x < b.x1 + 12 && p.y > b.y0 - 12 && p.y < b.y1 + 12 && A < area) { best = i; area = A } }); return best }
function drawSketch(from) {
  $('#clean').innerHTML = inside(drawing, chosen) + (from ? `<path class="was" d="${shapePath({ kind: 'curve', pts: from })}"/>` : '')
  $('#sketch-hint').hidden = drawing.length > 0
  const s = drawing[chosen], m = s && MEASURES[s.kind], name = { rect: 'Rectangle', circle: 'Circle', ellipse: 'Ellipse', triangle: 'Triangle', polygon: 'Shape', arrow: 'Force or direction', line: 'Line or beam', path: 'Line', curve: 'Curve' }[s?.kind]
  $('#measure').innerHTML = !s ? '' : `<p><b>${name}</b>${m ? '' : ', cleaned up'}</p>` + (m ? m.ask.map(([k, label, ph]) => `<label>${label}<input data-dim="${k}" value="${esc(s.dims?.[k] ?? '')}" placeholder="${esc(k === 'theta' ? angleOf(s) + ' deg' : ph)}" autocomplete="off"></label>`).join('') + `<div class="then">${m.then.map(([f, label], i) => `<label class="check"><input type="checkbox" data-then="${i}"${s.then?.includes(i) ?? i === 0 ? ' checked' : ''}>${label}</label>`).join('')}</div>` : '')
}
$('#measure').addEventListener('input', e => {
  const s = { ...drawing[chosen] }, { dim, then } = e.target.dataset
  if (dim) s.dims = { ...s.dims, [dim]: e.target.value.trim() }; else { const on = new Set(s.then ?? [0]); e.target.checked ? on.add(+then) : on.delete(+then); s.then = [...on].sort() }
  drawing = drawing.map((x, i) => i === chosen ? s : x); $('#clean').innerHTML = inside(drawing, chosen)
})
$('#measure').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit() } })
composer.addEventListener('click', e => { const b = e.target.closest('[data-sk]'); if (!b) return; if (b.dataset.sk === 'undo') drawing = history.pop() ?? []; else { history.push(drawing); drawing = [] } chosen = drawing.length - 1; drawSketch(); render() })
function addSketch() {
  if (!drawing.length) return
  const out = [{ fig: drawing.map(({ then, ...s }) => s) }]
  for (const s of drawing) { const m = MEASURES[s.kind], got = m?.ask.filter(([k]) => s.dims?.[k]) ?? []; if (!got.length) continue; out.push(...got.map(([k]) => `${k} = ${s.dims[k]}`)); for (const i of s.then ?? [0]) { const f = m.then[i][0]; if ([...vars(parseLine(f).sides[1])].every(v => s.dims[v])) out.push(f) } }
  snap(); S.lines.splice(S.at, S.editing ? 1 : 0, ...out); const last = S.at + out.length - 1; toEnd(); S.sel = out.length > 1 ? last : null; drawing = []; history = []; chosen = -1; S.mode = 'type'; drawSketch(); render(); toast(out.length > 1 ? `Sketch and ${out.length - 1} lines added.` : 'Sketch added.', true); reveal()
}

// --- the bar ---
$('#date').textContent = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
$('#title').addEventListener('input', e => { S.title = e.target.value; keep() })
$('#title').addEventListener('keydown', e => { if (e.key === 'Enter') focus() })
$('#examples').innerHTML = EXAMPLES.map(([n], i) => `<button data-ex="${i}">${esc(n)}</button>`).join('')
$('#practice').checked = S.practice
$('#practice').addEventListener('change', e => { S.practice = e.target.checked; S.shown = 0; render(); toast(S.practice ? 'Practice mode: answers are hidden. Take the steps one at a time.' : 'Answers are showing again.') })
document.addEventListener('click', e => {
  for (const d of $$('details.menu[open]')) if (!d.contains(e.target) || e.target.closest('.menu div button')) d.open = false
  const ex = e.target.dataset?.ex, act = e.target.dataset?.do
  if (ex != null) { snap(); load(...EXAMPLES[ex]); S.mode = 'type'; render(); focus(); toast('Example opened.', true); scrollTo({ top: 0 }) }
  if (act === 'clear') { snap(); load('Untitled sheet', []); render(); focus(); toast('Blank sheet started.', true) }
  if (act === 'print') print()
  if (act === 'latex') navigator.clipboard.writeText(toLatex(S.lines, reads)).then(() => toast('Copied as LaTeX.'), () => toast('Your browser blocked copying. Allow clipboard access and try again.'))
})
document.addEventListener('keydown', e => { if (e.key === 'Escape') for (const d of $$('details.menu[open]')) { d.open = false; d.querySelector('summary').focus() } })
const docs = $('#docs')
$('#open-docs').onclick = () => docs.showModal()
docs.addEventListener('click', async e => {
  if (e.target === docs) return docs.close()
  const file = e.target.dataset?.copy
  if (file) { const t = await fetch(`./addon/${file}`).then(r => r.text()); await navigator.clipboard.writeText(t.replaceAll('{{SITE}}', new URL('./', location.href).href)); e.target.textContent = 'Copied' }
})
$('#copy-docs').onclick = async e => {
  const b = e.target; b.textContent = 'Copying'
  try { const full = readSheet(S.lines.map(text)); await copyForDocs(S.title, S.lines, full, $('#with-steps').checked && !S.practice); b.textContent = 'Copied. Now paste it in your Doc' } catch (x) { console.error(x); b.textContent = 'Copying was blocked. Try again' }
  setTimeout(() => { b.textContent = 'Copy for Google Docs' }, 4000)
}

render(); if (!matchMedia('(pointer: coarse)').matches) focus()
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => { if (!crossOriginIsolated && !sessionStorage.isolated) { sessionStorage.isolated = 1; if (!worker && !entry.value) location.reload() } }).catch(() => {})
