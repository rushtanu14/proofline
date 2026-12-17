// Reads a student's working line by line and names the first slip, the way a good teacher would.
import { F, num, op, sym, neg, simp, bare, isOp, isNeg, vars, count, value, near, exact, poly, pnode, padd, tex, txt } from './math.js'
import { solve, terms, put } from './solve.js'

const set = r => r.fixed ? (r.holds ? 'all' : 'none') : r.none ? 'none' : r.values
const eq = (a, b) => typeof a === 'string' || typeof b === 'string' ? a === b : a.length === b.length && a.every(x => b.some(y => near(x, y)))
const inside = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length < b.length && a.every(x => b.some(y => near(x, y)))
export function roots(line, v) {                           // what values make this line true
  if (line.type === 'roots') return line.values.map(x => value(x))
  if (line.type === 'cases') { const all = line.cases.map(([l, r]) => roots({ rels: ['='], sides: [l, r] }, v)); return all.every(Array.isArray) ? all.flat().filter((x, i, a) => a.findIndex(y => near(x, y)) === i) : null }
  if (line.rels.length !== 1 || line.rels[0] !== '=') return null
  const r = solve(line.sides[0], '=', line.sides[1], v); return r.unsupported || r.literal || r.numeric ? null : set(r)
}

// Classic slips, applied on purpose to the previous line. If one of them reproduces the student's line, that is the mistake.
const spread = (k, t, start = null) => t.reduce((a, { node, sign }) => { const x = simp(op('*', k, node)); return !a ? (sign < 0 ? neg(x) : x) : op(sign < 0 ? '-' : '+', a, x) }, start)
function* slips(L, R, v) {                                 // yields [left, right, why, corrected left, corrected right]
  const rewrite = function* (n) {                          // one wrong rewrite somewhere inside an expression
    const b = bare(n)
    if (!b.isOperatorNode) return
    if (isOp(b, '*')) for (const [k, s] of [[b.args[0], b.args[1]], [b.args[1], b.args[0]]]) {
      const t = terms(s); if (t.length < 2 || !exact(k)) continue
      const rest = t.slice(1).reduce((a, { node, sign }) => op(sign < 0 ? '-' : '+', a, node), op('*', k, t[0].sign < 0 ? neg(t[0].node) : t[0].node))
      yield [rest, `$${tex(k)}$ multiplies everything in the bracket, not just $${tex(t[0].node)}$.`, spread(k, t)]
      if (exact(k).s < 0n) yield [t.slice(1).reduce((a, { node, sign }) => op(sign < 0 ? '+' : '-', a, op('*', num(exact(k).neg()), node.isConstantNode ? neg(node) : neg(node))), op('*', k, t[0].node)), `A negative outside the bracket flips every sign inside it.`, spread(k, t)]
    }
    if (isOp(b, '^') && exact(b.args[1])?.equals(2)) { const t = terms(b.args[0]); if (t.length === 2) {
      const sq = x => op('^', x, num(2)), sum = op('+', sq(t[0].node), sq(t[1].node)), p = v && poly(b, v), right = p && pnode(p, v)
      yield [sum, `Squaring a bracket gives a middle term too: $\\left(a+b\\right)^2 = a^2 + 2ab + b^2$.`, right]
      yield [op('-', sq(t[0].node), sq(t[1].node)), `$\\left(a-b\\right)^2 = a^2 - 2ab + b^2$. The last term is positive, and there is a middle term.`, right]
    } }
    if (isOp(b, '-') && terms(b.args[1]).length > 1) { const t = terms(b.args[1]); yield [t.slice(1).reduce((a, { node, sign }) => op(sign < 0 ? '-' : '+', a, node), op('-', b.args[0], t[0].node)), 'The minus sign applies to everything in the bracket, so every sign inside flips.', t.reduce((a, { node, sign }) => op(sign < 0 ? '+' : '-', a, node), b.args[0])] }
    if (isOp(b, '-') && isOp(bare(b.args[1]), '*') && exact(bare(b.args[1]).args[0])) { const [k, s] = bare(b.args[1]).args, t = terms(s); if (t.length > 1) yield [t.slice(1).reduce((a, { node, sign }) => op(sign < 0 ? '-' : '+', a, op('*', k, node)), op('-', b.args[0], op('*', k, t[0].node))), `The minus sign belongs to the whole bracket, so every sign inside flips: $-${tex(b.args[1])} = ${tex(pnode(poly(neg(b.args[1]), [...vars(s)][0] ?? 'x') ?? [F(0)], [...vars(s)][0] ?? 'x'))}$.`, t.reduce((a, { node, sign }) => op(sign < 0 ? '+' : '-', a, simp(op('*', k, node))), b.args[0])] }
    for (let i = 0; i < b.args.length; i++) for (const [x, why, y] of rewrite(b.args[i])) { const a = [...b.args], c = [...b.args]; a[i] = x; c[i] = y; yield [op(b.op, ...a), why, y && op(b.op, ...c)] }
  }
  for (const [l, why, y] of rewrite(L)) yield [l, R, why, y, R]
  if (!R) return
  for (const [r, why, y] of rewrite(R)) yield [L, r, why, L, y]
  for (const [A, B, flip] of [[L, R, false], [R, L, true]]) {
    const list = terms(A), out = (a, b, why) => flip ? [b, a, why] : [a, b, why]
    if (list.length > 1) for (let i = 0; i < list.length; i++) {
      const { node, sign } = list[i], left = list.filter((_, j) => j !== i).reduce((s, t) => !s ? (t.sign < 0 ? neg(t.node) : t.node) : op(t.sign < 0 ? '-' : '+', s, t.node), null)
      yield out(left, op(sign < 0 ? '-' : '+', B, node), sign < 0 ? `$${tex(node)}$ is being subtracted, so add it to both sides. It looks like it was subtracted again.` : `$${tex(node)}$ is being added, so subtract it from both sides. It looks like it was added instead.`)
      yield out(left, B, `$${tex(node)}$ disappeared from one side. Whatever you do to one side, do to the other.`)
    }
    const p = poly(A, v), q = exact(B)
    if (p?.length === 2 && p[0].equals(0) && !p[1].equals(1) && q) {
      const a = p[1], t = `$${tex(pnode(p, v))}$ means $${tex(num(a))}$ times $${v}$`
      yield out(sym(v), num(q.sub(a)), `${t}, so undo it by dividing, not subtracting.`)
      yield out(sym(v), num(q.mul(a)), `${t}, so divide by $${tex(num(a))}$ instead of multiplying.`)
      if (!q.equals(0)) yield out(sym(v), num(a.div(q)), `The division is upside down. It should be $${tex(num(q))}$ divided by $${tex(num(a))}$.`)
      yield out(sym(v), num(q.div(a).neg()), `The sign flipped. $${tex(num(q))}$ divided by $${tex(num(a))}$ is $${tex(num(q.div(a)))}$.`)
    }
  }
}

const sameEq = (a, b, v) => { const p = poly(a[0], v), q = poly(a[1], v), r = poly(b[0], v), s = poly(b[1], v); if (!p || !q || !r || !s) return false; const x = padd(p, q, -1), y = padd(r, s, -1); if (x.length !== y.length || x.length < 2) return false; const k = y.at(-1).div(x.at(-1)); return x.every((c, i) => c.mul(k).equals(y[i])) }

// Compare a line with the one above it. Returns { ok } or { issue, fix, missing }.
export function follows(prev, cur, v) {
  const a = roots(prev, v), b = roots(cur, v)
  if (a === null || b === null) return null
  if (eq(a, b)) return { ok: true }
  if (inside(b, a)) {
    const lost = a.filter(x => !b.some(y => near(x, y)))
    const isAnswer = !cur.sides || bare(cur.sides[0]).isSymbolNode
    const all = a.map(x => `${v} = ${txt(num(nice(x)))}`).join(' or ')
    return { issue: `${isAnswer ? 'That works, but it is not the only answer' : 'This step drops an answer'}: $${v} = ${lost.map(x => tex(num(nice(x)))).join(',\\ ')}$ works too.`, why: a.length === 2 && near(a[0], -a[1]) ? 'Squares hide a sign, so look for a positive and a negative.' : isAnswer ? `An equation with $${v}^2$ in it can have two answers.` : `Dividing by something that could be zero throws answers away.`, fix: isAnswer ? all : null, missing: true }
  }
  let why = null, fixed = null
  if (prev.sides && cur.sides) {                           // a slip that matches side for side beats one that only gives the same answer
    const all = [...slips(prev.sides[0], prev.sides[1], v)], twin = (x, y) => { const p = poly(x, v), q = poly(y, v); return p && q && p.length === q.length && p.every((c, i) => c.equals(q[i])) }
    const hit = all.find(([l, r]) => twin(l, cur.sides[0]) && twin(r, cur.sides[1])) ?? all.find(([l, r]) => sameEq([l, r], cur.sides, v))
    if (hit) { why = hit[2]; if (hit[3] && hit[4]) fixed = `${txt(hit[3])} = ${txt(hit[4])}` }
  }
  return { issue: why ? 'This step changes the answer.' : `This line gives ${say(b, v)}, but the line above gives ${say(a, v)}.`, why: why ?? 'Check what you did to each side.', fix: fixed ?? repair(prev, cur, v, a) }
}
const nice = x => { const f = F(Math.round(x * 5040) / 5040); return near(f.valueOf(), x) && f.d < 1000n ? f : +x.toPrecision(6) }
const say = (s, v) => s === 'all' ? `any value of $${v}$` : s === 'none' ? 'no solution' : s.slice(0, 2).map(x => `$${v} = ${tex(num(nice(x)))}$`).join(' or ')

function repair(prev, cur, v, want) {                      // keep the student's own left side and correct the other one
  if (!cur.sides || !Array.isArray(want)) return Array.isArray(want) ? want.map(x => `${v} = ${txt(num(nice(x)))}`).join(' or ') : null
  const [L, R] = cur.sides
  if (want.length === 1) {
    const x = num(nice(want[0]))
    if (count(R, v) === 0) { const r = exact(put(L, v, x)); if (r) return `${txt(L)} = ${txt(num(r))}` }
    if (count(L, v) === 0) { const l = exact(put(R, v, x)); if (l) return `${txt(num(l))} = ${txt(R)}` }
    const p = poly(L, v), q = poly(R, v)
    if (p?.length === 2 && q?.length === 2) { const gap = exact(op('-', put(L, v, x), put(R, v, x))); if (gap) return `${txt(L)} = ${txt(pnode(padd(q, [gap]), v))}` }
  }
  if (bare(L).isSymbolNode) return want.map(x => `${v} = ${txt(num(nice(x)))}`).join(' or ')
  return prev.sides ? solve(prev.sides[0], '=', prev.sides[1], v).steps[0]?.src ?? null : null
}

// "= ..." lines: is the new expression still equal to the old one?
export function equals(prev, cur) {
  const names = [...new Set([...vars(prev), ...vars(cur)])], at = [0.73, 1.41, 2.37, -1.19].map(k => Object.fromEntries(names.map((n, i) => [n, k + i * 0.61])))
  const pairs = at.map(s => [value(prev, s), value(cur, s)]).filter(p => p.every(isFinite))
  if (!pairs.length) return null
  if (pairs.every(([a, b]) => near(a, b))) return { ok: true }
  const v = names[0]
  let why = null
  if (v) for (const [l, , w] of slips(prev, null, v)) if (at.every(s => near(value(l, s), value(cur, s)))) { why = w; break }
  const p = names.length === 1 && poly(prev, v), x = !names.length && exact(prev)
  return { issue: 'This is not equal to the line above.', why: why ?? (names.length ? `Try $${v} = 2$ in both: $${tex(prev)}$ gives $${tex(num(nice(value(prev, { [v]: 2 }))))}$ and yours gives $${tex(num(nice(value(cur, { [v]: 2 }))))}$.` : `The line above comes to $${tex(num(nice(value(prev))))}$.`), fix: p ? `= ${txt(pnode(p, v))}` : x ? `= ${txt(num(x))}` : null }
}
export { isNeg }
