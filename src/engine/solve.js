// Worked solutions. Each step is { title, why, tex, src }: src is the line a student could write next.
import { math, F, ONE, num, op, sym, fn, neg, bare, isOp, isNeg, vars, count, value, near, exact, simp, poly, ratio, pnode, padd, pmul, isZero, trim, rootOf, surd, tex, txt, round, hasUnits } from './math.js'

export const REL_TEX = { '=': '=', '<': '<', '>': '>', '<=': '\\le', '>=': '\\ge' }
const $ = n => `$${tex(n)}$`                               // math inside a sentence
const step = (title, why, l, rel, r) => ({ title, why, tex: `${tex(l)} ${REL_TEX[rel]} ${tex(r)}`, src: `${txt(l)} ${rel} ${txt(r)}` })
const approx = n => { const v = value(n); return exact(n) || isNaN(v) ? '' : ` \\approx ${round(v)}` }
export const put = (node, v, x) => node.transform(n => n.isSymbolNode && n.name === v ? x : n)

export function terms(node, sign = 1) {                    // a sum as signed terms
  const n = bare(node)
  if (isOp(n, '+')) return [...terms(n.args[0], sign), ...terms(n.args[1], sign)]
  if (isOp(n, '-')) return [...terms(n.args[0], sign), ...terms(n.args[1], -sign)]
  if (isNeg(n)) return terms(n.args[0], -sign)
  return [{ node: n, sign }]
}
function collected(node, v) {                              // already a tidy polynomial, with nothing left to combine?
  const seen = new Set()
  return terms(node).every(({ node: t }) => {
    const p = poly(t, v); if (!p) return false
    const deg = p.length - 1, flat = p.filter(c => !c.equals(0)).length <= 1 && !/\(.*[+-].*\)/.test(txt(t))
    const fresh = !seen.has(deg); seen.add(deg); return flat && fresh && (deg > 0 || exact(t) !== null && (bare(t).isConstantNode || isOp(bare(t), '/')))
  })
}

// Undo the outermost operation again and again until the unknown stands alone. Needs the unknown to appear once.
function peel(L, R, v, steps) {
  let l = bare(L), right = [simp(R)], lost = null
  const has = n => count(n, v) > 0
  const go = (title, why, next, f) => {
    right = right.flatMap(r => [f(r)].flat()).map(simp); l = bare(next)
    steps.push({ title, why, tex: right.map(r => `${tex(l)} = ${tex(r)}`).join('\\quad\\text{or}\\quad '), src: right.map(r => `${txt(l)} = ${txt(r)}`).join(' or ') })
  }
  for (let guard = 0; !l.isSymbolNode && guard < 30; guard++) {
    if (isNeg(l)) { go('Multiply both sides by −1', 'That turns the negative side positive.', l.args[0], r => neg(r)); continue }
    if (l.isFunctionNode) {
      const f = l.fn.name, a = l.args[0]
      const undo = {
        sqrt: ['Square both sides', 'Squaring undoes a square root.', r => op('^', r, num(2))],
        cbrt: ['Cube both sides', 'Cubing undoes a cube root.', r => op('^', r, num(3))],
        ln: ['Raise e to both sides', 'ln asks “e to what power?”, so raising e to that power undoes it.', r => op('^', sym('e'), r)],
        log: ['Raise 10 to both sides', 'log asks “10 to what power?”, so raising 10 to that power undoes it.', r => op('^', num(10), r)],
        abs: ['Split into two cases', 'An absolute value drops the sign, so the inside could be positive or negative.', r => [r, neg(r)]],
        sin: ['Take the inverse sine', 'Inverse sine undoes sine. This is the main angle in radians; adding full turns gives more.', r => fn('asin', r)],
        cos: ['Take the inverse cosine', 'Inverse cosine undoes cosine. This is the main angle in radians; adding full turns gives more.', r => fn('acos', r)],
        tan: ['Take the inverse tangent', 'Inverse tangent undoes tangent. This is the main angle in radians; adding half turns gives more.', r => fn('atan', r)],
      }[f]
      if (!undo) return null
      if (f === 'sin' || f === 'cos' || f === 'tan') lost = 'main angle only, in radians'
      go(undo[0], undo[1], a, undo[2]); continue
    }
    if (!l.isOperatorNode || l.args.length !== 2) return null
    const [a, b] = l.args, inA = has(a), k = inA ? b : a, rest = inA ? a : b, K = $(k)
    if (l.op === '+') go(`Subtract ${K} from both sides`, `${K} is added on the side with $${v}$. Subtracting it cancels it, and doing the same to both sides keeps them equal.`, rest, r => op('-', r, k))
    else if (l.op === '-' && inA) go(`Add ${K} to both sides`, `${K} is subtracted on the side with $${v}$. Adding it back cancels it.`, rest, r => op('+', r, k))
    else if (l.op === '-') go(`Subtract ${K}, then flip every sign`, `${$(rest)} is being taken away. Moving ${K} across leaves it negative, so multiply both sides by −1.`, rest, r => op('-', k, r))
    else if (l.op === '*') {
      const kv = exact(k); if (kv?.equals(0)) return null
      if (kv && kv.d !== 1n && kv.n === 1n) go(`Multiply both sides by $${kv.d}$`, `Taking $\\frac{1}{${kv.d}}$ of something is dividing by ${kv.d}, so multiplying undoes it.`, rest, r => op('/', r, k))
      else go(`Divide both sides by ${K}`, `${$(rest)} is multiplied by ${K}. Dividing undoes that.`, rest, r => op('/', r, k))
    } else if (l.op === '/' && inA) go(`Multiply both sides by ${K}`, `${$(rest)} is divided by ${K}. Multiplying undoes that.`, rest, r => op('*', k, r))
    else if (l.op === '/') { if (right.some(r => exact(r)?.equals(0))) return { none: true }; go(`Multiply by ${$(rest)}, then divide by the other side`, `$${v}$ is on the bottom of a fraction. This brings it to the top.`, rest, r => op('/', k, r)) }
    else if (l.op === '^' && inA) {
      const p = exact(k); if (!p) return null
      const n = p.valueOf()
      if (n === 2) {
        if (right.some(r => value(r) < 0)) return { none: true, why: 'A square is never negative, so no real number works.' }
        go('Take the square root of both sides', 'Two numbers have the same square, one positive and one negative, so keep both.', rest, r => exact(r)?.equals(0) ? r : [fn('sqrt', r), neg(fn('sqrt', r))])
      } else if (Number.isInteger(n) && n > 0) {
        if (n % 2 === 0 && right.some(r => value(r) < 0)) return { none: true, why: 'An even power is never negative, so no real number works.' }
        go(`Take the ${n === 3 ? 'cube' : `${n}th`} root of both sides`, n % 2 ? 'An odd power has exactly one real root.' : 'An even power hides the sign, so keep both roots.', rest, r => {
          const x = n % 2 && value(r) < 0 ? neg(n === 3 ? fn('cbrt', neg(r)) : op('^', neg(r), num(F(1, 1).div(n)))) : n === 3 ? fn('cbrt', r) : op('^', r, num(F(1).div(n))); return n % 2 ? x : [x, neg(x)] })
      } else go(`Raise both sides to the power ${$(num(F(1).div(p)))}`, 'Powers of powers multiply, so this makes the exponent 1.', rest, r => op('^', r, num(F(1).div(p))))
    } else if (l.op === '^') {
      if (right.some(r => value(r) <= 0)) return { none: true, why: 'A positive number raised to a power is always positive, so no real number works.' }
      const base = bare(k), isE = base.isSymbolNode && base.name === 'e'
      go(isE ? 'Take the natural log of both sides' : 'Take logs of both sides', `The unknown is in the exponent. A log asks “what power?”, so it brings $${v}$ down.`, rest, r => {
        if (isE) return exact(r)?.equals(1) ? num(0) : fn('ln', r)
        const q = Math.log(value(r)) / Math.log(value(base)), whole = Math.round(q)
        return near(q, whole) ? num(whole) : op('/', fn('ln', r), fn('ln', base))
      })
    } else return null
  }
  return { roots: right, lost }
}

function linear(L, rel, R, v, steps) {
  let l = poly(L, v), r = poly(R, v)
  const say = (title, why) => steps.push(step(title, why, pnode(l, v), rel, pnode(r, v)))
  if (!collected(L, v) || !collected(R, v)) say('Expand and combine like terms', `Multiply out brackets, then add the $${v}$ terms together and the plain numbers together on each side.`)
  if (r.length > 1) { const c = r[1], t = $(pnode([F(0), c.abs()], v)); l = trim(padd(l, [F(0), c], -1)); r = trim([r[0]]); say(`${c.s < 0n ? 'Add' : 'Subtract'} ${t} ${c.s < 0n ? 'to' : 'from'} both sides`, `This gathers every $${v}$ on one side.`) }
  if (l.length === 1) return { fixed: true, holds: { '=': l[0].equals(r[0]), '<': l[0].compare(r[0]) < 0, '>': l[0].compare(r[0]) > 0, '<=': l[0].compare(r[0]) <= 0, '>=': l[0].compare(r[0]) >= 0 }[rel] }
  if (!l[0].equals(0)) { const c = l[0], t = $(num(c.abs())); r = padd(r, [c], -1); l = [F(0), l[1]]; say(`${c.s < 0n ? 'Add' : 'Subtract'} ${t} ${c.s < 0n ? 'to' : 'from'} both sides`, `That leaves only the $${v}$ term on this side.`) }
  const a = l[1]
  if (!a.equals(1)) {
    if (a.s < 0n && rel !== '=') rel = { '<': '>', '>': '<', '<=': '>=', '>=': '<=' }[rel]
    r = r.map(c => c.div(a)); l = [F(0), ONE]
    const flip = a.s < 0n && rel !== '='
    say(flip ? `Divide by $${tex(num(a))}$ and flip the sign` : a.n === 1n ? `Multiply both sides by $${a.inverse().valueOf()}$` : `Divide both sides by $${tex(num(a))}$`, flip ? 'Dividing by a negative reverses the order of numbers, so the inequality turns around.' : `$${v}$ is multiplied by $${tex(num(a))}$. This undoes it.`)
  }
  return { roots: [pnode(r, v)], rel }
}

const int = f => f.d === 1n
function quadratic(p, v, steps) {                          // p = [c, b, a], set equal to zero
  const lcm = p.reduce((m, c) => m * Number(c.d) / gcd(m, Number(c.d)), 1)
  if (lcm !== 1 || p.every(c => int(c)) && gcdAll(p) > 1) {
    const g = lcm !== 1 ? F(1).div(lcm) : F(gcdAll(p)); p = p.map(c => c.div(g))
    steps.push(step(lcm !== 1 ? `Multiply through by $${lcm}$` : `Divide every term by $${g.valueOf()}$`, 'Smaller whole numbers are easier to work with, and zero stays zero.', pnode(p, v), '=', num(0)))
  }
  if (p[2].s < 0n) { p = p.map(c => c.neg()); steps.push(step('Multiply through by −1', 'A positive leading term is easier to factor.', pnode(p, v), '=', num(0))) }
  const [c, b, a] = p, D = b.mul(b).sub(a.mul(c).mul(4)), s = D.s >= 0n || D.equals(0) ? rootOf(D, 2) : null
  if (s) {
    const roots = [b.neg().add(s).div(a.mul(2)), b.neg().sub(s).div(a.mul(2))], A = a.valueOf()
    const factor = r => pnode([F(-Number(r.s * r.n)), F(Number(r.d))], v)
    if (c.equals(0)) steps.push({ title: `Take out the common factor $${v}$`, why: `Every term contains $${v}$.`, tex: `${v}\\left(${tex(pnode([b, a], v))}\\right) = 0`, src: `${v}(${txt(pnode([b, a], v))}) = 0` })
    else {
      const [x, y] = roots.map(r => r.neg()), why = A === 1 ? `Find two numbers that multiply to $${tex(num(c))}$ and add to $${tex(num(b))}$. They are $${tex(num(x))}$ and $${tex(num(y))}$.` : `The numbers $${tex(num(roots[0].neg().mul(a)))}$ and $${tex(num(roots[1].neg().mul(a)))}$ multiply to $${tex(num(a.mul(c)))}$ and add to $${tex(num(b))}$, which gives these brackets.`
      const f = D.equals(0) ? op('^', factor(roots[0]), num(2)) : op('*', factor(roots[0]), factor(roots[1]))
      steps.push(step('Factor', why, f, '=', num(0)))
    }
    const uniq = D.equals(0) ? [roots[0]] : roots
    const out = uniq.map(num)
    steps.push({ title: 'Set each factor to zero', why: 'If two things multiply to zero, at least one of them must be zero.', tex: out.map(r => `${v} = ${tex(r)}`).join('\\quad\\text{or}\\quad '), src: out.map(r => `${v} = ${txt(r)}`).join(' or ') })
    return { roots: out }
  }
  const disc = `b^2 - 4ac = \\left(${tex(num(b))}\\right)^2 - 4\\left(${tex(num(a))}\\right)\\left(${tex(num(c))}\\right) = ${tex(num(D))}`
  steps.push({ title: 'Check the discriminant', why: D.s < 0n ? 'It is negative. The formula would need the square root of a negative number, so no real number works.' : 'It is positive but not a perfect square, so there are two roots and the equation does not factor neatly.', tex: disc })
  if (D.s < 0n) {
    const { outside, inside } = surd(D.neg()), re = num(b.neg().div(a.mul(2))), im = num(outside.div(a.mul(2)).abs())
    const imag = `${txt(im) === '1' ? '' : tex(im)}${inside > 1 ? `\\sqrt{${inside}}` : ''}i`
    return { none: true, why: 'No real solutions.', complex: `${v} = ${exact(re).equals(0) ? '' : tex(re)} \\pm ${imag}` }
  }
  const { outside, inside } = surd(D), mid = b.neg().div(a.mul(2)), arm = outside.div(a.mul(2)), piece = simp(op('*', num(arm), fn('sqrt', num(inside))))
  const roots = [simp(op('+', num(mid), piece)), simp(op('-', num(mid), piece))]
  steps.push({ title: 'Use the quadratic formula', why: 'It works on every quadratic, including ones that do not factor.', tex: `${v} = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a} = \\frac{${tex(num(b.neg()))} \\pm \\sqrt{${tex(num(D))}}}{${tex(num(a.mul(2)))}}` })
  steps.push({ title: 'Simplify', why: 'Take any square factors out of the root and cancel.', tex: roots.map(r => `${v} = ${tex(r)}`).join('\\quad\\text{or}\\quad '), src: roots.map(r => `${v} = ${txt(r)}`).join(' or ') })
  return { roots }
}
const gcd = (a, b) => b ? gcd(b, a % b) : Math.abs(a)
const gcdAll = p => p.reduce((g, c) => gcd(g, Number(c.n)), 0)

function higher(p, v, steps) {                             // divide out rational roots until a quadratic is left
  const roots = []
  if (p[0].equals(0)) {
    let k = 0; while (p[0].equals(0)) { p = p.slice(1); k++ }
    roots.push(num(0)); steps.push(step(`Take out the common factor $${tex(k > 1 ? op('^', sym(v), num(k)) : sym(v))}$`, `Every term contains it, so $${v} = 0$ is one answer.`, op('*', k > 1 ? op('^', sym(v), num(k)) : sym(v), pnode(p, v)), '=', num(0)))
  }
  while (p.length > 3) {
    const m = p.reduce((x, c) => x * Number(c.d) / gcd(x, Number(c.d)), 1), z = p.map(c => c.mul(m)), c0 = Math.abs(Number(z[0].n)), cn = Math.abs(Number(z.at(-1).n))
    if (c0 > 1e5 || cn > 1e5) return null
    const div = n => Array.from({ length: n }, (_, i) => i + 1).filter(i => n % i === 0)
    const hit = div(c0).flatMap(a => div(cn).flatMap(b => [F(a).div(b), F(-a).div(b)])).sort((a, b) => a.abs().compare(b.abs())).find(r => z.reduceRight((s, c) => s.mul(r).add(c), F(0)).equals(0))
    if (!hit) return null
    const q = []; let carry = F(0)
    for (let i = p.length - 1; i > 0; i--) { carry = carry.mul(hit).add(p[i]); q.unshift(carry) }
    p = q; if (!roots.some(r => exact(r)?.equals(hit))) roots.push(num(hit))
    const f = pnode([hit.neg(), ONE], v)
    steps.push(step(`Try $${v} = ${tex(num(hit))}$: it works, so divide by ${$(f)}`, 'Small factors of the last number are the best guesses. Once one gives zero, it divides out and leaves something simpler.', op('*', f, pnode(p, v)), '=', num(0)))
  }
  const rest = p.length === 3 ? quadratic(p, v, steps) : p.length === 2 ? { roots: [num(p[0].neg().div(p[1]))] } : { roots: [] }
  return { roots: [...roots, ...(rest.roots ?? [])].filter((r, i, all) => all.findIndex(x => near(value(x), value(r))) === i) }
}

export function scan(f, lo = -60, hi = 60, n = 6000) {     // real roots by sign change, for equations with no tidy method
  const out = []; let x0 = lo, y0 = f(lo)
  for (let i = 1; i <= n; i++) {
    const x1 = lo + (hi - lo) * i / n; let y1 = f(x1)
    if (y0 === 0) out.push(x0)
    else if (y0 * y1 < 0) {
      let a = x0, b = x1, fa = y0
      for (let k = 0; k < 80; k++) { const m = (a + b) / 2, fm = f(m); if (fa * fm <= 0) b = m; else { a = m; fa = fm } }
      if (Math.abs(f(a)) < 1e-6 * (1 + Math.abs(y0) + Math.abs(y1))) out.push(+((a + b) / 2).toPrecision(12))
    }
    x0 = x1; y0 = y1
  }
  return out.filter((r, i) => !i || !near(r, out[i - 1]))
}

// Solve one equation or inequality for v.
export function solve(L, rel, R, v) {
  const steps = [], gap = x => value(L, { [v]: x }) - value(R, { [v]: x })
  let a = null
  if (count(L, v) === 0) { [L, R] = [R, L]; rel = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '=': '=' }[rel]; steps.push(step('Swap the sides', `Putting $${v}$ on the left makes it easier to read. The two sides are still equal.`, L, rel, R)) }
  const pl = poly(L, v), pr = poly(R, v), p = pl && pr && padd(pl, pr, -1)
  if (bare(L).isSymbolNode && count(R, v) === 0 && rel === '=') a = { roots: [simp(R)] }
  else if (rel !== '=') { if (!p || Math.max(pl.length, pr.length) > 2) return { steps, unsupported: 'I can solve inequalities where the unknown is not squared or inside a function.' }; a = linear(L, rel, R, v, steps) }
  else if (count(L, v) + count(R, v) === 1) a = peel(L, R, v, steps)
  if (!a && p && rel === '=' && isZero(pr) && p.length > 2) {  // already factored: no need to multiply out
    const parts = []; const split = n => { const b = bare(n); isOp(b, '*') ? b.args.forEach(split) : isOp(b, '^') && exact(b.args[1])?.valueOf() > 0 ? split(b.args[0]) : parts.push(b) }
    split(L)
    const fs = parts.filter(x => count(x, v)).map(x => poly(x, v))
    if (fs.length > 1 && fs.every(f => f?.length === 2) || fs.length === 1 && fs[0].length === 2) {
      const rs = fs.map(f => num(f[0].neg().div(f[1]))).filter((r, i, all) => all.findIndex(x => exact(x).equals(exact(r))) === i)
      steps.push({ title: 'Set each factor to zero', why: 'If things multiply to zero, at least one of them must be zero.', tex: rs.map(r => `${v} = ${tex(r)}`).join('\\quad\\text{or}\\quad '), src: rs.map(r => `${v} = ${txt(r)}`).join(' or ') }); a = { roots: rs }
    }
  }
  if (!a && p) {
    if (pl.length <= 2 && pr.length <= 2) a = linear(L, rel, R, v, steps)
    else {
      if (p.length === 1) a = { fixed: true, holds: isZero(p) }
      else {
        if (!isZero(pr) || !collected(L, v)) steps.push(step(p.length > 2 ? 'Move everything to one side' : 'Expand and cancel', p.length > 2 ? 'With zero on the right, factors can do the work.' : 'The higher powers cancel out.', pnode(p, v), '=', num(0)))
        a = p.length === 2 ? linear(pnode(p, v), '=', num(0), v, steps) : p.length === 3 ? quadratic(p, v, steps) : higher(p, v, steps)
      }
    }
  }
  if (!a && bare(L).isFunctionNode && bare(L).fn.name === 'sqrt' && pr && poly(bare(L).args[0], v)) {
    const l = bare(L).args[0], r = simp(op('^', R, num(2))), q = padd(poly(l, v), poly(r, v), -1)
    steps.push(step('Square both sides', 'Squaring undoes the square root. It can also invent extra answers, so check at the end.', l, '=', r))
    if (q.length > 2) { steps.push(step('Move everything to one side', 'With zero on the right, factors can do the work.', pnode(q, v), '=', num(0))); a = q.length === 3 ? quadratic(q, v, steps) : higher(q, v, steps) } else a = linear(l, '=', r, v, steps)
  }
  if (!a) {
    const l = ratio(L, v), r = ratio(R, v)
    if (l && r) {
      const same = l.den.length === r.den.length && l.den.every((c, i) => c.equals(r.den[i])), one = d => d.length === 1
      const left = same ? l.num : pmul(l.num, r.den), right = same ? r.num : pmul(r.num, l.den), q = padd(left, right, -1)
      const by = [l.den, r.den].filter(d => !one(d)).filter((d, i, all) => !i || !same).map(d => $(pnode(d, v)))
      steps.push(step(`Multiply both sides by ${by.join(' and ')}`, 'That clears the fractions. Any value that makes a bottom zero has to be thrown out at the end.', pnode(left, v), '=', pnode(right, v)))
      a = q.length === 1 ? { fixed: true, holds: isZero(q) } : q.length === 2 ? linear(pnode(left, v), '=', pnode(right, v), v, steps) : (steps.push(step('Move everything to one side', 'With zero on the right, factors can do the work.', pnode(q, v), '=', num(0))), q.length === 3 ? quadratic(q, v, steps) : higher(q, v, steps))
    }
  }
  if (!a) {
    const others = [...vars(L), ...vars(R)].filter(x => x !== v)
    if (others.length) return { steps: [], unsupported: `$${v}$ appears more than once here, so I can't rearrange it yet.` }
    const found = scan(gap).map(x => near(x, Math.round(x)) ? Math.round(x) : x)
    if (!found.length) return { steps: [], unsupported: 'I found no real solution between −60 and 60.' }
    steps.push({ title: 'Find it numerically', why: 'No neat rule undoes this one. I looked for where the two sides cross between −60 and 60, then closed in on each crossing.', tex: found.slice(0, 6).map(x => `${v} \\approx ${round(x)}`).join(',\\quad ') })
    a = { roots: found.slice(0, 6).map(x => new math.ConstantNode(x)), numeric: true }
  }
  if (a.fixed) return { steps, v, fixed: true, holds: a.holds, values: [], tex: a.holds ? `\\text{true for every }${v}` : '\\text{no solution}', say: a.holds ? 'Both sides are always the same, so every number works.' : `The $${v}$ terms cancel and leave something false, so no number works.` }
  if (a.none) return { steps, v, none: true, values: [], tex: a.complex ?? '\\text{no real solution}', say: a.why ?? 'No real number works.', complex: a.complex }
  if (rel !== '=') return { steps, v, range: true, values: [value(a.roots[0])], rel: a.rel, tex: `${v} ${REL_TEX[a.rel]} ${tex(a.roots[0])}`, src: `${v} ${a.rel} ${txt(a.roots[0])}` }

  // Put every root back into the original line and drop any that fail.
  const literal = a.roots.some(r => vars(r).size)
  const good = literal ? a.roots : a.roots.filter(r => { const x = value(r), g = gap(x); return Math.abs(g) <= 1e-6 * (1 + Math.abs(value(L, { [v]: x }))) })
  if (!literal) good.sort((x, y) => value(x) - value(y))
  const bad = a.roots.filter(r => !good.includes(r))
  if (bad.length) steps.push({ title: `Throw out ${bad.map(r => `$${v} = ${tex(r)}$`).join(' and ')}`, why: 'Put it back into the original line and the two sides do not match. It appeared while squaring or clearing fractions.', tex: good.length ? good.map(r => `${v} = ${tex(r)}`).join(',\\quad ') : '\\text{no solution}' })
  if (!good.length) return { steps, v, none: true, values: [], tex: '\\text{no solution}', say: 'The only candidate fails when you put it back in.' }
  const x = good[0], check = !literal && !a.numeric && exact(x) && { tex: `${tex(put(L, v, x))} = ${exact(x) ? tex(simp(put(R, v, x))) : tex(put(R, v, x))}`, v: `${v} = ${tex(x)}` }
  return { steps, v, roots: good, values: literal ? [] : good.map(r => value(r)), literal, lost: a.lost, check, numeric: a.numeric,
    tex: good.map(r => `${v} ${a.numeric ? '\\approx' : '='} ${a.numeric ? round(r.value) : tex(r) + (literal ? '' : approx(r))}`).join('\\quad\\text{or}\\quad '), src: good.map(r => `${v} = ${a.numeric ? round(r.value) : txt(r)}`).join(' or ') }
}

// Simultaneous linear equations by elimination. eqs: [{ L, R }]
export function system(eqs, names) {
  const steps = [], label = i => `equation ${i + 1}`
  const row = ({ L, R }) => {                              // coefficients by probing: f(0), f(unit vectors)
    const f = at => exact(op('-', at(L), at(R))), zero = Object.fromEntries(names.map(n => [n, 0])), sub = s => n => n.transform(x => x.isSymbolNode && x.name in s ? num(s[x.name]) : x)
    const c = f(sub(zero)); if (!c) return null
    const k = names.map(n => f(sub({ ...zero, [n]: 1 }))?.sub(c)); if (k.some(x => !x)) return null
    const t = Object.fromEntries(names.map((n, i) => [n, i + 2])), seen = f(sub(t))     // confirms it really is linear
    return seen?.equals(k.reduce((s, x, i) => s.add(x.mul(i + 2)), c)) ? [...k, c.neg()] : null
  }
  const M = eqs.map(row); if (M.some(r => !r)) return null
  const N = names.length, line = r => { let l = null; names.forEach((n, i) => { const c = r[i]; if (c.equals(0)) return; const t = c.abs().equals(1) ? sym(n) : op('*', num(c.abs()), sym(n)); l = !l ? (c.s < 0n ? neg(t) : t) : op(c.s < 0n ? '-' : '+', l, t) }); return [l ?? num(0), num(r[N])] }
  const put = () => `\\begin{aligned}${M.map(r => line(r).map(tex).join(' &= ')).join(' \\\\ ')}\\end{aligned}`
  for (let c = 0; c < N; c++) {
    const p = M.findIndex((r, i) => i >= c && !r[c].equals(0)); if (p < 0) return { steps, none: true, values: [], tex: '\\text{no single solution}', say: 'These equations do not pin down one answer.' }
    if (p !== c) { [M[p], M[c]] = [M[c], M[p]]; steps.push({ title: `Swap ${label(c)} and ${label(p)}`, why: `We need $${names[c]}$ at the top.`, tex: put() }) }
    for (let i = c + 1; i < M.length; i++) {
      if (M[i][c].equals(0)) continue
      const k = M[i][c].div(M[c][c]); M[i] = M[i].map((x, j) => x.sub(M[c][j].mul(k)))
      const K = k.abs().equals(1) ? '' : `$${tex(num(k.abs()))}$ times `
      steps.push({ title: `${k.s < 0n ? 'Add' : 'Subtract'} ${K}${label(c)} ${k.s < 0n ? 'to' : 'from'} ${label(i)}`, why: `The $${names[c]}$ terms cancel, which leaves one fewer unknown.`, tex: put() })
    }
  }
  for (const r of M.slice(N)) if (!r[N].equals(0)) return { steps, none: true, values: [], tex: '\\text{no solution}', say: 'The equations contradict each other.' }
  const sol = Array(N)
  for (let i = N - 1; i >= 0; i--) {
    sol[i] = M[i].slice(i + 1, N).reduce((s, c, j) => s.sub(c.mul(sol[i + 1 + j])), M[i][N]).div(M[i][i])
    const used = names.slice(i + 1).filter((_, j) => !M[i][i + 1 + j].equals(0))
    const before = line(M[i]).map(tex).join(' = ')
    steps.push({ title: used.length ? `Put ${used.map(n => `$${n} = ${tex(num(sol[names.indexOf(n)]))}$`).join(' and ')} into ${label(i)}` : `Solve ${label(i)} for $${names[i]}$`, why: used.length ? 'One unknown is known now, so this becomes a one-step equation.' : 'Only one unknown is left here.', tex: `${before} \;\\Rightarrow\; ${names[i]} = ${tex(num(sol[i]))}`, src: `${names[i]} = ${txt(num(sol[i]))}` })
  }
  return { steps, system: true, names, sol: Object.fromEntries(names.map((n, i) => [n, sol[i]])), values: sol.map(s => s.valueOf()), tex: names.map((n, i) => `${n} = ${tex(num(sol[i]))}`).join(',\\quad '), src: names.map((n, i) => `${n} = ${txt(num(sol[i]))}`).join(', ') }
}

// Arithmetic, one operation at a time in the right order.
export function arithmetic(node) {
  let zero = false; node.traverse(n => { if (isOp(n, '/') && exact(n.args[1])?.equals(0)) zero = true })
  if (zero) return { steps: [], values: [NaN], tex: '', src: '', unsupported: 'Nothing can be divided by zero, so this has no value.' }
  const steps = [], done = exact(node), whole = n => { const b = bare(n); return b.isConstantNode || isNeg(b) && bare(b.args[0]).isConstantNode || fraction(b) }
  const fraction = b => isOp(b, '/') && b.args.every(x => bare(x).isConstantNode && Number.isInteger(bare(x).value)) && gcd(bare(b.args[0]).value, bare(b.args[1]).value) === 1 && bare(b.args[1]).value > 1
  let n = node
  for (let guard = 0; guard < 14; guard++) {
    let best = null
    const look = (x, depth) => {
      const b = bare(x), inside = x.isParenthesisNode ? depth + 1 : depth
      if (b.isOperatorNode || b.isFunctionNode) {
        b.args.forEach(a => look(a, b.isFunctionNode ? inside + 1 : inside))
        if (!whole(b) && b.args.every(whole) && exact(b)) { const rank = inside * 10 + (b.isFunctionNode ? 5 : { '^': 4, '*': 3, '/': 3, '+': 1, '-': 1 }[b.op] ?? 0); if (!best || rank > best.rank) best = { node: b, rank, inside } }
      }
    }
    look(n, 0); if (!best) break
    const b = best.node, r = num(exact(b)), o = b.isFunctionNode ? 'fn' : isNeg(b) ? 'neg' : b.op
    let title, why
    if ((o === '+' || o === '-') && b.args.some(x => fraction(bare(x)))) {
      const [p, q] = b.args.map(exact), m = Number(p.d) * Number(q.d) / gcd(Number(p.d), Number(q.d))
      title = `Use a common denominator of $${m}$`; why = `$\\frac{${p.mul(m).valueOf()}}{${m}} ${o} \\frac{${q.mul(m).valueOf()}}{${m}} = ${tex(r)}$. Fractions can only be added when the pieces are the same size.`
    } else if (o === 'fn') { title = `Work out $${tex(b)}$`; why = b.fn.name === 'sqrt' ? `$${tex(r)}$ times itself makes $${tex(b.args[0])}$.` : `It equals $${tex(r)}$.` }
    else { title = { '^': 'Do the power', '*': 'Multiply', '/': 'Divide', '+': 'Add', '-': 'Subtract' }[o] + `: $${tex(b)} = ${tex(r)}$`; why = best.inside ? 'Brackets come first.' : { '^': 'Powers come before multiplying.', '*': 'Multiplying and dividing come before adding.', '/': 'Multiplying and dividing come before adding.', '+': 'Only adding and subtracting are left, so go left to right.', '-': 'Only adding and subtracting are left, so go left to right.' }[o] }
    let used = false
    const swap = x => x === b ? (used = true, r) : used ? x : x.map(swap)
    n = bare(n) === b ? r : swap(n)
    steps.push({ title, why, tex: `= ${tex(n)}`, src: `= ${txt(n)}` })
    if (whole(n)) break
  }
  const ans = done ? num(done) : simp(node), v = value(node)
  if (!steps.length && done) steps.push({ title: 'Simplify', why: 'Cancel anything the top and bottom share.', tex: `= ${tex(ans)}`, src: `= ${txt(ans)}` })
  if (!done && txt(ans) !== txt(node)) steps.push({ title: 'Simplify the root', why: 'A square factor can come out from under the root.', tex: `= ${tex(ans)}`, src: `= ${txt(ans)}` })
  if (!done && isFinite(v) && Math.abs(v - +v.toPrecision(6)) < 1e-12 * Math.max(1, Math.abs(v))) {   // 5! or cos(pi/3): exact after all
    const s = String(+v.toPrecision(6))
    return { steps: [...steps, { title: 'Work it out', why: /!/.test(txt(node)) ? 'A factorial multiplies every whole number from this one down to 1.' : 'This one comes out exactly.', tex: `= ${s}`, src: `= ${s}` }], values: [v], tex: s, src: s }
  }
  if (!done && !isNaN(v)) steps.push({ title: 'Work it out', why: 'This one has no exact whole-number or fraction form, so round it.', tex: `\\approx ${round(v)}` })
  const dec = done && done.d !== 1n && bare(ans).isOperatorNode ? ` \\approx ${round(done.valueOf())}` : ''
  return { steps, values: [v], tex: done ? tex(ans) + dec : txt(ans) !== txt(node) && !isNaN(v) ? `${tex(ans)} \\approx ${round(v)}` : isNaN(v) ? tex(ans) : `\\approx ${round(v)}`, src: done ? txt(ans) : isNaN(v) ? txt(ans) : round(v), unsupported: isNaN(v) ? 'This has no real value.' : undefined }
}

// Expressions with one letter: expand, then show the factored form when there is one.
export function simplify(node, v) {
  const p = poly(node, v), steps = []
  if (!p) {
    const r = ratio(node, v); if (!r) return { steps, values: [], tex: '', unsupported: 'Add an equals sign and I can solve this, or ask for its derivative or integral.' }
    let [a, b] = [r.num, r.den]
    for (;;) { const root = scanRational(b).find(x => pv(a, x).equals(0)); if (!root) break; a = divide(a, root); b = divide(b, root); steps.push({ title: `Cancel the shared factor ${$(pnode([root.neg(), ONE], v))}`, why: 'It is on the top and the bottom.', tex: `= ${tex(isOne(b) ? pnode(a, v) : op('/', pnode(a, v), pnode(b, v)))}` }) }
    if (b.length === 1) { a = a.map(c => c.div(b[0])); b = [ONE] }
    const out = isOne(b) ? pnode(a, v) : op('/', pnode(a, v), pnode(b, v))
    return { steps: steps.length ? steps : [{ title: 'Write as one fraction', why: 'Put everything over a shared bottom.', tex: `= ${tex(out)}` }], values: [], tex: tex(out), src: txt(out) }
  }
  const out = pnode(p, v), same = collected(node, v)
  if (!same) steps.push({ title: 'Expand and combine like terms', why: 'Multiply every term in one bracket by every term in the other, then add matching powers.', tex: `= ${tex(out)}`, src: `= ${txt(out)}` })
  let factored = null
  if (p.length === 3 && p.every(int)) {
    const g = gcdAll(p) * (p[2].s < 0n ? -1 : 1), q = p.map(c => c.div(g)), [c, b, a] = q, D = b.mul(b).sub(a.mul(c).mul(4)), s = D.s >= 0n ? rootOf(D, 2) : null
    if (s) { const r = [b.neg().add(s).div(a.mul(2)), b.neg().sub(s).div(a.mul(2))].map(r => pnode([F(-Number(r.s * r.n)), F(Number(r.d))], v)); const f = s.equals(0) ? op('^', r[0], num(2)) : op('*', r[0], r[1]); factored = g === 1 ? f : op('*', num(g), f) }
  }
  if (factored && txt(factored) !== txt(node)) steps.push({ title: 'It also factors', why: 'Multiply these brackets out to check.', tex: `= ${tex(factored)}`, src: `= ${txt(factored)}` })
  return { steps, values: [], tex: same ? (factored ? tex(factored) : '') : tex(out), src: txt(same && factored ? factored : out), factored }
}
const isOne = p => p.length === 1 && p[0].equals(1)
const pv = (p, x) => p.reduceRight((s, c) => s.mul(x).add(c), F(0))
const divide = (p, r) => { const q = []; let k = F(0); for (let i = p.length - 1; i > 0; i--) { k = k.mul(r).add(p[i]); q.unshift(k) } return q }
const scanRational = p => Array.from({ length: 121 }, (_, i) => F(i - 60).div(2)).filter(x => p.length > 1 && pv(p, x).equals(0))
export { hasUnits }
