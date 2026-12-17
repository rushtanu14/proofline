// Derivatives and integrals with the rule named at each step. Both are checked numerically before they are shown.
import { F, num, op, sym, fn, neg, bare, isOp, isNeg, count, value, near, exact, simp, poly, pnode, tex, txt, round } from './math.js'
import { terms } from './solve.js'

const free = (n, v) => count(n, v) === 0
const isV = (n, v) => { const b = bare(n); return b.isSymbolNode && b.name === v }
const bigPower = n => { let big = false; n.traverse(x => { if (isOp(x, '^') && !bare(x.args[0]).isSymbolNode && exact(x.args[1])?.valueOf() > 2) big = true }); return big }
const tidy = (n, v) => { const p = !bigPower(n) && poly(n, v); return p ? pnode(p, v) : simp(n) }
const TABLE = {
  sin: u => fn('cos', u), cos: u => neg(fn('sin', u)), tan: u => op('/', num(1), op('^', fn('cos', u), num(2))),
  ln: u => op('/', num(1), u), sqrt: u => op('/', num(1), op('*', num(2), fn('sqrt', u))),
  log: u => op('/', num(1), op('*', u, fn('ln', num(10)))), asin: u => op('/', num(1), fn('sqrt', op('-', num(1), op('^', u, num(2))))),
  acos: u => op('/', num(-1), fn('sqrt', op('-', num(1), op('^', u, num(2))))), atan: u => op('/', num(1), op('+', num(1), op('^', u, num(2)))),
  sinh: u => fn('cosh', u), cosh: u => fn('sinh', u), tanh: u => op('/', num(1), op('^', fn('cosh', u), num(2))),
}

export function d(node, v) {
  const n = bare(node)
  if (free(n, v)) return num(0)
  if (isV(n, v)) return num(1)
  if (isNeg(n)) return tidy(neg(d(n.args[0], v)), v)
  const chain = (outer, u) => isV(u, v) ? tidy(outer, v) : tidy(op('*', d(u, v), outer), v)
  if (n.isFunctionNode) { const rule = TABLE[n.fn.name]; if (!rule) throw Error('no rule'); return chain(rule(n.args[0]), n.args[0]) }
  const [a, b] = n.args
  if (n.op === '+' || n.op === '-') return tidy(op(n.op, d(a, v), d(b, v)), v)
  if (n.op === '*') return free(a, v) ? tidy(op('*', a, d(b, v)), v) : free(b, v) ? tidy(op('*', b, d(a, v)), v) : tidy(op('+', op('*', d(a, v), b), op('*', a, d(b, v))), v)
  if (n.op === '/') return free(b, v) ? tidy(op('/', d(a, v), b), v) : simp(op('/', tidy(op('-', op('*', d(a, v), b), op('*', a, d(b, v))), v), op('^', b, num(2))))
  if (n.op === '^') {
    if (free(b, v)) { const p = exact(b), down = p ? num(p.sub(1)) : op('-', b, num(1)); return chain(op('*', b, op('^', a, down)), a) }
    if (free(a, v)) return chain(bare(a).name === 'e' ? n : op('*', fn('ln', a), n), b)
  }
  throw Error('no rule')
}
function rule(n, v) {
  n = bare(n)
  if (free(n, v)) return ['Constant rule', 'A plain number never changes, so its rate of change is zero.']
  if (isOp(n, '*') && (free(n.args[0], v) || free(n.args[1], v))) return rule(free(n.args[0], v) ? n.args[1] : n.args[0], v)
  if (isV(n, v)) return ['Power rule', `$${v}$ grows at a steady rate of 1, so only its multiplier is left.`]
  if (isOp(n, '^') && isV(n.args[0], v)) return ['Power rule', `Bring the power down in front, then lower the power by one.`]
  if (isOp(n, '^') && free(n.args[1], v)) return ['Chain rule', 'Treat the bracket as one thing and use the power rule, then multiply by the derivative of the bracket.']
  if (isOp(n, '^')) return isV(n.args[1], v) ? ['Exponential rule', 'An exponential grows in proportion to itself.'] : ['Chain rule', 'The exponential copies itself, then multiply by the derivative of the exponent.']
  if (isOp(n, '*')) return ['Product rule', 'Differentiate the first and keep the second, then keep the first and differentiate the second. Add them.']
  if (isOp(n, '/')) return free(n.args[1], v) ? rule(n.args[0], v) : ['Quotient rule', 'Bottom times derivative of top, minus top times derivative of bottom, all over bottom squared.']
  if (n.isFunctionNode && !isV(n.args[0], v)) return ['Chain rule', 'Differentiate the outside, keep the inside, then multiply by the derivative of the inside.']
  return ['Standard derivative', 'This is one to remember.']
}
const join = parts => parts.reduce((s, { node, sign }) => !s ? (sign < 0 ? neg(node) : node) : op(sign < 0 ? '-' : '+', s, node), null)
const near2 = (a, b) => Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(a), Math.abs(b))

export function differentiate(body, v) {
  const head = `\\frac{d}{d${v}}`
  try {
    const list = terms(body), steps = []
    if (list.length > 1) steps.push({ title: 'Take it one term at a time', why: 'The derivative of a sum is the sum of the derivatives.', tex: list.map(({ node, sign }, i) => `${i ? (sign < 0 ? '-' : '+') : sign < 0 ? '-' : ''}${head}\\left(${tex(node)}\\right)`).join(' ') })
    const parts = list.map(({ node, sign }) => { const r = d(node, v), [title, why] = rule(node, v); steps.push({ title: `${title} on $${tex(node)}$`, why, tex: `${head}\\left(${tex(node)}\\right) = ${tex(r)}` }); return { node: r, sign } })
    const out = tidy(join(parts), v)
    if (list.length > 1) steps.push({ title: 'Put the terms back together', why: 'Drop anything that became zero.', tex: tex(out) })
    const ok = [0.37, 1.21, 2.6].map(x => { const h = 1e-5, f = t => value(body, { [v]: t }); return [(f(x + h) - f(x - h)) / (2 * h), value(out, { [v]: x })] }).filter(p => p.every(isFinite))
    if (ok.some(([a, b]) => !near2(a, b))) throw Error('mismatch')
    return { steps, values: [], tex: tex(out), src: txt(out), verified: ok.length ? 'Compared with the slope of the curve at three points.' : null }
  } catch { return { steps: [], values: [], tex: '', unsupported: "I don't have a rule for this derivative yet." } }
}

function anti(node, v) {                                   // [antiderivative, rule, why] for one term, or null
  const n = bare(node), x = sym(v)
  if (free(n, v)) return [isOne(n) ? x : op('*', n, x), 'Constant rule', `The area under a flat line is height times width, so multiply by $${v}$.`]
  if (isNeg(n)) { const a = anti(n.args[0], v); return a && [neg(a[0]), a[1], a[2]] }
  if (isOp(n, '*')) { const [k, f] = free(n.args[0], v) ? n.args : free(n.args[1], v) ? [n.args[1], n.args[0]] : []; const a = k && anti(f, v); return a ? [op('*', k, a[0]), a[1], a[2]] : null }
  if (isOp(n, '/') && free(n.args[1], v)) { const a = anti(n.args[0], v); return a && [op('/', a[0], n.args[1]), a[1], a[2]] }
  const slope = u => { const p = poly(u, v); return p?.length === 2 ? p[1] : null }
  const over = (r, k) => k.equals(1) ? r : op('/', r, num(k))
  const power = (u, p) => {
    const k = slope(u); if (!k) return null
    if (p.equals(-1)) return [over(fn('ln', fn('abs', u)), k), 'Reciprocal rule', 'The power rule would divide by zero here. The curve whose slope is one over $x$ is the natural log.']
    const q = p.add(1); return [op('*', num(F(1).div(q.mul(k))), op('^', u, num(q))), 'Power rule', 'Run the derivative backwards: raise the power by one, then divide by the new power.']
  }
  if (isV(n, v)) return power(n, F(1))
  if (isOp(n, '^')) {
    const [a, b] = n.args, p = exact(b)
    if (p) return power(a, p)
    const k = slope(b); if (k && bare(a).name === 'e') return [over(n, k), 'Exponential rule', 'The exponential is its own derivative, so it is its own integral too, adjusted for the number in front.']
    if (k && exact(a)) return [op('/', n, op('*', num(k), fn('ln', a))), 'Exponential rule', 'Differentiating would multiply by a log, so divide by it.']
  }
  if (isOp(n, '/') && free(n.args[0], v)) {
    const D = bare(n.args[1]), [u, p] = isOp(D, '^') && exact(D.args[1]) ? [D.args[0], exact(D.args[1])] : D.isFunctionNode && D.fn.name === 'sqrt' ? [D.args[0], F(1).div(2)] : [D, F(1)]
    const a = power(u, p.neg()); return a && [isOne(n.args[0]) ? a[0] : op('*', n.args[0], a[0]), a[1], a[2]]
  }
  if (n.isFunctionNode) {
    const u = n.args[0], k = slope(u); if (!k) return null
    const f = { sin: neg(fn('cos', u)), cos: fn('sin', u), tan: neg(fn('ln', fn('abs', fn('cos', u)))) }[n.fn.name]
    if (f) return [over(f, k), 'Standard integral', 'Ask which function has this as its slope.']
    if (n.fn.name === 'sqrt') return power(u, F(1).div(2))
    if (n.fn.name === 'ln' && isV(u, v)) return [op('-', op('*', x, n), x), 'Integration by parts', 'Differentiate the log and integrate the hidden 1.']
  }
  return null
}
const isOne = n => exact(n)?.equals(1)

function area(f, a, b, n = 2000) { const h = (b - a) / n; let s = f(a) + f(b); for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2); return s * h / 3 }

export function integrate(body, v, a, b) {
  const f = x => value(body, { [v]: x }), definite = a && b, steps = []
  let list = terms(body), parts = list.map(t => anti(t.node, v))
  if (parts.some(p => !p)) {
    const p = poly(body, v)
    if (p) { const out = pnode(p, v); steps.push({ title: 'Multiply out the brackets first', why: 'Sums are easy to integrate and products are not.', tex: `\\int ${tex(out)}\\,d${v}` }); list = terms(out); parts = list.map(t => anti(t.node, v)) }
  }
  const lo = definite && value(a), hi = definite && value(b), check = definite ? area(f, lo, hi) : null
  if (parts.some(p => !p)) {
    if (!definite || !isFinite(check)) return { steps: [], values: [], tex: '', unsupported: "I don't have a rule for this integral yet. With limits, I can still find the area numerically." }
    return { steps: [{ title: 'Add up thin strips', why: 'No standard rule fits this one, so I measured the area with 2,000 strips (Simpson’s rule).', tex: `\\approx ${round(check)}` }], values: [check], tex: `\\approx ${round(check)}`, src: round(check), numeric: true }
  }
  parts.forEach((p, i) => { p[0] = tidy(p[0], v); steps.push({ title: `${p[1]} on $${tex(list[i].node)}$`, why: p[2], tex: `\\int ${tex(list[i].node)}\\,d${v} = ${tex(p[0])}` }) })
  const whole = tidy(join(parts.map((p, i) => ({ node: p[0], sign: list[i].sign }))), v)
  const ok = [0.7, 1.3, 2.2].map(x => { const h = 1e-5, g = t => value(whole, { [v]: t }); return [(g(x + h) - g(x - h)) / (2 * h), f(x)] }).filter(p => p.every(isFinite))
  if (ok.some(([p, q]) => !near2(p, q))) return { steps: [], values: [], tex: '', unsupported: "I couldn't verify this integral, so I won't show a guess." }
  if (!definite) {
    steps.push({ title: 'Add the constant', why: 'Any constant disappears when you differentiate, so it could have been there.', tex: `${tex(whole)} + C`, src: `${txt(whole)} + C` })
    return { steps, values: [], tex: `${tex(whole)} + C`, src: `${txt(whole)} + C`, verified: 'Differentiated the answer and got the original back.' }
  }
  if (!isFinite(check)) return { steps: [], values: [], tex: '', unsupported: 'This curve is undefined somewhere between the limits, so the area has no simple value.' }
  const at = x => simp(whole.transform(n => n.isSymbolNode && n.name === v ? x : n)), A = at(a), B = at(b), diff = simp(op('-', B, A)), val = value(diff), out = !exact(diff) && Math.abs(val - Math.round(val)) < 1e-9 ? num(Math.round(val)) : diff
  if (!near2(val, check)) return { steps: [], values: [], tex: '', unsupported: "I couldn't verify this area, so I won't show a guess." }
  steps.push({ title: 'Put in the limits', why: `The area is the value at $${tex(b)}$ minus the value at $${tex(a)}$.`, tex: `\\left[${tex(whole)}\\right]_{${tex(a)}}^{${tex(b)}} = ${tex(op('-', B, A))}` }, { title: 'Work it out', why: 'That difference is the area under the curve.', tex: `= ${tex(out)}`, src: `= ${txt(out)}` })
  return { steps, values: [val], tex: tex(out) + (exact(out)?.d === 1n ? '' : ` \\approx ${round(val)}`), src: exact(out) ? txt(out) : round(val), verified: 'Matched against the measured area under the curve.' }
}
