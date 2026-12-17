// The whole page: reads every line in order, carries values down, checks each step, and offers what comes next.
import { num, op, bare, vars, count, value, near, exact, tex, txt, hasUnits, useDecimals, round } from './math.js'
import { parseLine, fromLatex } from './parse.js'
import { solve, system, arithmetic, simplify, REL_TEX } from './solve.js'
import { differentiate, integrate } from './calculus.js'
import { compute, working, format, kindName } from './units.js'
import { follows, equals, roots } from './check.js'
import { FORMULAS } from './library.js'

const eqTex = p => p.sides.map(tex).reduce((s, t, i) => i ? `${s} ${REL_TEX[p.rels[i - 1]]} ${t}` : t, '')
const lone = n => { const b = bare(n); return b.isSymbolNode ? b.name : null }
const isValue = x => typeof x === 'number' || x?.isUnit

export function readSheet(lines) {
  const scope = {}, out = []
  let block = fresh()
  for (const src of lines) { let r; try { r = readLine(src, scope, block) } catch { r = { kind: 'bad', fixes: [], issue: { text: "I can't work with this line yet." } } } if (r.newBlock) block = fresh(); out.push({ src, ...r, newBlock: undefined }) }
  return out
}
const fresh = () => ({ prev: null, v: null, system: null, expr: null, eqs: [], broken: false })

function readLine(src, scope, block) {
  const known = new Set(Object.keys(scope)), p = parseLine(src, known), base = { fixes: p.fixes }
  useDecimals(!!p.decimals)
  if (p.type === 'blank') return { ...base, kind: 'blank', newBlock: true }
  if (p.type === 'text') return { ...base, kind: 'text', text: p.text, newBlock: true }
  if (p.type === 'bad') return { ...base, kind: 'bad', incomplete: p.incomplete, issue: { text: p.error, soft: p.incomplete } }
  if (p.type === 'diff') { const r = differentiate(p.body, p.v); block.expr = null; return { ...base, kind: 'calculus', title: 'Differentiate', tex: `\\frac{d}{d${p.v}}\\left(${tex(p.body)}\\right)`, result: r, answer: r.tex && '= ' + r.tex } }
  if (p.type === 'int') { const r = integrate(p.body, p.v, p.a, p.b); return { ...base, kind: 'calculus', title: p.a ? 'Find the area' : 'Integrate', tex: `\\int${p.a ? `_{${tex(p.a)}}^{${tex(p.b)}}` : ''} ${tex(p.body)}\\,d${p.v}`, result: r, answer: r.tex && (r.numeric ? r.tex : '= ' + r.tex) } }
  if (p.type === 'roots') {
    const line = { ...base, kind: 'equation', title: 'Answer', tex: p.values.map(x => `${p.v} = ${tex(x)}`).join('\\quad\\text{or}\\quad ') }
    if (block.prev && block.v === p.v) Object.assign(line, judge(block, p, p.v))
    return line
  }

  if (p.type === 'cases') {
    const each = p.cases.map(([l, r]) => solve(l, '=', r, p.v)), line = { ...base, kind: 'equation', title: `Solve for $${p.v}$`, tex: p.cases.map(c => c.map(tex).join(' = ')).join('\\quad\\text{or}\\quad ') }
    if (each.some(r => !r.roots)) return line
    const all = each.flatMap(r => r.roots), result = { steps: each.flatMap(r => r.steps), values: all.map(x => value(x)), tex: all.map(x => `${p.v} = ${tex(x)}`).join('\\quad\\text{or}\\quad ') }
    return { ...line, result, answer: result.tex, next: all.map(x => `${p.v} = ${txt(x)}`).join(' or '), ...(block.prev && block.v === p.v ? judge(block, p, p.v) : {}) }
  }
  if (p.type === 'point') {
    const line = { ...base, kind: 'equation', title: 'Answer', tex: p.cases.map(c => c.map(tex).join(' = ')).join(',\\quad ') }
    if (!block.system) return line
    const off = p.cases.find(([l, r]) => { const want = block.system.sol[lone(l)]; return !want || !near(want.valueOf(), value(r)) })
    return off ? { ...line, mark: 'wrong', issue: { text: `$${tex(off[0])} = ${tex(off[1])}$ does not fit every equation above.`, why: 'Put your values into each original equation and see which one fails.' }, fix: block.system.src } : { ...line, mark: 'ok', final: true }
  }

  // --- expressions ---
  if (p.type === 'expr') {
    const e = p.sides[0], names = [...vars(e)], free = names.filter(n => !(n in scope))
    const line = { ...base, kind: 'expression', tex: (p.cont ? '= ' : '') + tex(e) }
    if (p.cont && block.expr) {
      const j = equals(block.expr, e); block.expr = e
      return { ...line, title: 'Check this step', ...(j?.ok ? { mark: 'ok' } : j ? { mark: 'wrong', issue: { text: j.issue, why: j.why }, fix: j.fix } : {}) }
    }
    block.expr = e; block.prev = null; block.eqs = []
    if (!free.length && (hasUnits(e) || p.to || names.length)) {
      const r = working(e, scope, '', p.to)
      if (r.error) return { ...line, title: 'Units', issue: { text: r.error, why: r.clash ? 'Quantities have to measure the same thing before you can add or subtract them.' : '' }, mark: 'wrong' }
      return { ...line, title: p.to ? 'Convert' : 'Calculate', result: r, answer: '= ' + r.tex, ghost: p.ask ? r.fill : ` = ${r.fill}`, ask: p.ask }
    }
    if (!names.length) {
      const r = arithmetic(e), trig = /\b(sin|cos|tan|sec|csc|cot)\s*\(?\s*(\d+(?:\.\d+)?)\s*\)?(?!\s*(?:deg|°|\*|\/|pi|π|rad|[\d.]))/gi, big = [...src.matchAll(trig)].find(m => +m[2] >= 10)
      if (big) Object.assign(line, { issue: { soft: true, text: `I read $${big[2]}$ as radians. Did you mean degrees?` }, fix: src.replace(trig, '$1($2 deg)'), fixLabel: 'Use degrees' })
      return bare(e).isConstantNode ? line : { ...line, title: 'Calculate', result: r, answer: r.tex && (r.tex.startsWith('\\approx') ? r.tex : '= ' + r.tex), ghost: r.src && !r.unsupported ? (p.ask ? r.src : ` = ${r.src}`) : '', ask: p.ask }
    }
    if (free.length === 1 && names.length === 1) { const r = simplify(e, free[0]); return { ...line, title: 'Simplify', result: r.steps.length || r.unsupported ? r : null, answer: r.tex && '= ' + r.tex, ghost: p.ask && r.src ? r.src : '' } }
    return { ...line, title: 'Expression' }
  }

  // --- equations ---
  const line = { ...base, kind: 'equation', tex: eqTex(p) }, [L, R] = p.sides, names = [...new Set(p.sides.flatMap(s => [...vars(s)]))]
  const name = p.sides.length === 2 && p.rels[0] === '=' ? lone(L) ?? (p.name || null) : null
  if (!names.length) {                                     // 12 * 7 = 84
    const vals = p.sides.map(s => hasUnits(s) ? compute(s, scope).unit : value(s))
    if (vals.every(x => typeof x === 'number')) {
      const bad = vals.findIndex((x, i) => i && !({ '=': near(vals[i - 1], x), '<': vals[i - 1] < x, '>': vals[i - 1] > x, '<=': vals[i - 1] <= x, '>=': vals[i - 1] >= x }[p.rels[i - 1]]))
      if (bad < 0) return { ...line, title: 'True', mark: 'ok', result: arithmetic(L) }
      const r = arithmetic(p.sides[bad - 1]), t = exact(p.sides[bad - 1])
      return { ...line, title: 'Check the arithmetic', mark: 'wrong', issue: { text: `$${tex(p.sides[bad - 1])}$ is $${t ? tex(num(t)) : round(vals[bad - 1])}$, not $${tex(p.sides[bad])}$.`, why: '' }, fix: p.rels.length === 1 && p.rels[0] === '=' ? `${txt(L)} = ${t ? txt(num(t)) : round(vals[0])}` : null, result: r }
    }
    const [a, b] = vals.map(x => x?.isUnit ? x : null)
    if (a && b) { const ok = a.equalBase(b) && near(a.toSI().toJSON().value, b.toSI().toJSON().value); return { ...line, title: 'Check the units', mark: ok ? 'ok' : 'wrong', issue: ok ? null : { text: a.equalBase(b) ? `$${tex(L)}$ is $${format(a, format(b).unit).tex}$.` : `The two sides measure different things.` }, fix: !ok && a.equalBase(b) ? `${txt(L)} = ${format(a, format(b).unit).src}` : null } }
    return line
  }

  // a step in a problem already under way
  const unknown = block.v
  if (block.prev && unknown && names.length === 1 && names[0] === unknown && !hasUnits(L) && !hasUnits(R) && p.sides.length === 2) {
    const j = judge(block, p, unknown), r = solve(L, p.rels[0], R, unknown)
    const done = name === unknown && !count(R, unknown)
    return { ...line, title: done ? 'Answer' : `Solve for $${unknown}$`, ...j, result: r, answer: done ? '' : r.tex, next: done ? null : r.steps.find(s => s.src)?.src, final: done && j.mark === 'ok' }
  }

  if (block.system && name in block.system.sol && !others(R).length) {
    const want = block.system.sol[name], ok = near(want.valueOf(), value(R))
    return { ...line, title: 'Answer', mark: ok ? 'ok' : 'wrong', ...(ok ? {} : { issue: { text: `$${tex(L)} = ${tex(R)}$ does not fit every equation above.`, why: 'Put your value into each original equation and see which one fails.' }, fix: `${name} = ${txt(num(want))}` }) }
  }

  // giving a letter its value
  if (name && !count(R, name)) {
    const others = [...vars(R)], missing = others.filter(n => !(n in scope))
    if (!missing.length) {
      const r = working(R, scope, name, p.to)
      if (r.error) return { ...line, title: 'Units', mark: 'wrong', issue: { text: r.error, why: r.clash ? 'Quantities have to measure the same thing before you can add or subtract them.' : '' } }
      const odd = others.length && suspicious(name, others, r.unit, scope)
      scope[name] = r.unit; block.prev = null; block.expr = null
      if (odd) return { ...line, title: 'Check the formula', mark: 'wrong', issue: odd.issue, fix: odd.fix, result: r, answer: format(r.unit).tex }
      const plain = !others.length && (bare(R).isConstantNode || bare(R).fn?.name === 'Q' || exact(R) && !/[+*^(]/.test(txt(R)))
      return { ...line, title: plain ? 'Given' : `Work out $${tex(L)}$`, value: true, result: plain ? null : r, answer: plain ? '' : r.tex.replace(/^.*? = /, '= ') }
    }
  }

  const free = names.filter(n => !(n in scope)), target = p.forVar ?? (free.length === 1 ? free[0] : null)
  if (target && names.length > 1) {                        // a formula to rearrange, then fill in
    const r = solve(L, '=', R, target); if (r.unsupported) return { ...line, title: 'Formula', result: r }
    const rest = names.filter(n => n !== target)
    if (rest.length && rest.every(n => n in scope) && r.roots) {
      const pick = r.roots.map(root => working(root, scope, target)).filter(w => !w.error), w = pick[0]
      if (!w) { const e = working(r.roots[0], scope, target); return { ...line, title: 'Units', mark: 'wrong', issue: { text: e.error } } }
      scope[target] = w.unit; block.prev = null
      const show = r.steps.length ? [...r.steps, ...w.steps] : w.steps
      return { ...line, title: `Solve for $${tex({ ...bare(r.roots[0]) } && sy(target))}$`, value: true, result: { ...w, steps: show }, answer: w.tex, note: r.roots.length > 1 ? 'Showing the positive root, since measurements are usually positive.' : '' }
    }
    return { ...line, title: `Rearrange for $${tex(sy(target))}$`, result: r, answer: r.tex, target, letters: names }
  }
  if (target && p.sides.length === 2) {                    // one unknown: a new problem starts here
    const r = solve(L, p.rels[0], R, target)
    if (p.rels[0] === '=') { Object.assign(block, { prev: p, v: target, broken: false, eqs: [], solution: r }) }
    return { ...line, title: `Solve for $${tex(sy(target))}$`, result: r, answer: r.tex, next: r.steps.find(s => s.src)?.src }
  }
  // several unknowns: gather equations until there are enough
  if (p.rels[0] === '=' && p.sides.length === 2 && free.length === names.length) {
    block.eqs.push({ L, R }); block.prev = null
    const all = [...new Set(block.eqs.flatMap(e => [...vars(e.L), ...vars(e.R)]))].sort()
    if (block.eqs.length >= 2 && all.length === block.eqs.length && all.length <= 4) { const r = system(block.eqs, all); if (r) { if (r.sol) block.system = r; return { ...line, title: `Solve all ${all.length} equations`, result: r, answer: r.tex } } }
    if (name === 'y' && names.length === 2 && names.includes('x')) return { ...line, title: 'Graph', graph: R }
    const f = FORMULAS.find(f => f.src.replace(/\s/g, '') === `${txt(L)}=${txt(R)}`.replace(/\s/g, ''))
    return { ...line, title: f?.name ?? 'Formula', formula: true, letters: names, missing: free }
  }
  return { ...line, title: 'Formula', letters: names, missing: free }
}
const others = n => [...vars(n)]
const sy = n => ({ isSymbolNode: true, name: n })

function judge(block, p, v) {
  const j = follows(block.prev, p, v), carried = block.broken
  if (!j) return {}
  block.prev = p.type === 'roots' ? block.prev : p
  if (j.ok) return { mark: carried ? 'carried' : 'ok', issue: carried ? { text: 'This step is fine, but it carries the earlier slip with it.', soft: true } : null }
  if (!j.missing) block.broken = true
  return { mark: j.missing ? 'partial' : 'wrong', issue: { text: j.issue, why: j.why }, fix: j.fix }
}

// F = m/a computes happily, but the units are not a force. Compare with the formula of the same name.
function suspicious(name, others, unit, scope) {
  if (!unit?.isUnit) return null
  for (const f of FORMULAS) {
    const p = parseLine(f.src); if (lone(p.sides[0]) !== name) continue
    const need = [...vars(p.sides[1])]; if (need.length !== others.length || !need.every(n => others.includes(n))) continue
    const want = compute(p.sides[1], scope).unit; if (!want?.isUnit || want.equalBase(unit)) return null
    const got = format(unit)
    return { issue: { text: `These units come out as $${format(unit).tex.replace(/^[^\\]*\\,/, '')}$, which is not a ${kindName(want) ?? 'match'}.`, why: `${f.name} is $${tex(p.sides[0])} = ${tex(p.sides[1])}$.`, unit: got.unit }, fix: f.src.replace(/\*/g, '*') }
  }
  return null
}

// What to offer while a line is being typed. `text` is the line so far; `before` is everything above it, already read.
export function suggest(text, read, before) {
  const t = text.trim(), out = []
  if (!t) { for (let i = before.length - 1; i >= 0; i--) { const b = before[i]; if (b.kind === 'blank' || b.kind === 'text' || b.final) break; if (b.mark === 'wrong') break; if (b.next) { out.push({ insert: b.next, label: 'Next step', hint: b.result.steps.find(s => s.src)?.title }); break } if (b.kind !== 'equation') break } return out }
  if (read?.ghost && /=\s*$/.test(t)) return [{ insert: text.trimEnd() + ' ' + read.ghost, label: 'Answer' }]
  const lhs = t.match(/^([A-Za-z](?:_\w+)?|sigma|rho|epsilon)\s*=\s*$/)
  if (lhs) return FORMULAS.filter(f => f.src.startsWith(lhs[1] + ' =')).slice(0, 4).map(f => ({ insert: f.src, label: f.name }))
  if (/^[a-z' ]{3,}$/i.test(t)) { const q = t.toLowerCase().replace(/'/g, ''); return FORMULAS.filter(f => f.find.replace(/'/g, '').split(/[\s,]+/).some(w => w.startsWith(q)) || f.find.replace(/'/g, '').includes(q)).slice(0, 4).map(f => ({ insert: f.src, label: f.name })) }
  return out
}
export { fromLatex, roots, op, isValue }
