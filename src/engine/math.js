// Shared math toolkit: exact fractions, syntax-tree helpers, and one printer for TeX and plain text.
import { create, all } from 'mathjs'

export const math = create(all)
const { ConstantNode, SymbolNode, OperatorNode, FunctionNode } = math
math.import({
  ln: x => Math.log(x), log: x => Math.log10(x),           // school notation: log is base 10, ln is base e
  Q: (v, u) => math.unit(+v, u),                           // a measured quantity, e.g. Q(5,"kg")
}, { override: true })

export const F = x => math.fraction(x)
export const ZERO = F(0), ONE = F(1)
export const CONSTANTS = new Set(['pi', 'e', 'Infinity'])

let decimals = false                                       // print 0.5 rather than 1/2 when the student wrote decimals
export const useDecimals = on => { decimals = on }

// --- building nodes ---
const OPS = { '+': 'add', '-': 'subtract', '*': 'multiply', '/': 'divide', '^': 'pow' }
export const op = (o, ...a) => new OperatorNode(o, a.length === 1 ? 'unaryMinus' : OPS[o], a)
export const sym = s => new SymbolNode(s)
export const fn = (f, ...a) => new FunctionNode(new SymbolNode(f), a)
export function num(x) {
  const f = F(x), v = f.valueOf()
  if (f.d === 1n || (decimals && Number.isInteger(+(v * 1e6).toFixed(4)))) return new ConstantNode(v)
  const q = op('/', new ConstantNode(Number(f.n)), new ConstantNode(Number(f.d)))
  return f.s < 0n ? op('-', q) : q
}
export const neg = n => op('-', n)

// --- looking at nodes ---
export const bare = n => { while (n.isParenthesisNode) n = n.content; return n }
export const isOp = (n, o) => n.isOperatorNode && n.op === o && n.args.length === 2
export const isNeg = n => n.isOperatorNode && n.fn === 'unaryMinus'
export function vars(node) {
  const out = new Set()
  node.traverse((n, path) => { if (n.isSymbolNode && path !== 'fn' && !CONSTANTS.has(n.name)) out.add(n.name) })
  return out
}
export const count = (node, v) => { let k = 0; node.traverse(n => { if (n.isSymbolNode && n.name === v) k++ }); return k }
export const hasUnits = node => { let u = false; node.traverse(n => { if (n.isFunctionNode && n.fn.name === 'Q') u = true }); return u }
export function value(node, scope = {}) {
  try { const r = node.evaluate({ ...scope }); return typeof r === 'number' ? r : r?.isFraction ? r.valueOf() : r?.isUnit ? r : NaN } catch { return NaN }
}
export const near = (a, b) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b))

const iroot = (n, k) => { const r = Math.round(Math.abs(n) ** (1 / k)) * (n < 0 && k % 2 ? -1 : 1); return r ** k === n ? r : null }
export function rootOf(f, k) {                             // exact k-th root of a fraction, or null
  if (f.s < 0n && k % 2 === 0) return null
  const n = iroot(Number(f.s * f.n), k), d = iroot(Number(f.d), k)
  return n === null || d === null ? null : F(n).div(d)
}
export function exact(node) {                              // Fraction when the node is a rational number, else null
  const n = bare(node)
  if (n.isConstantNode) return typeof n.value === 'number' && isFinite(n.value) ? F(n.value) : null
  if (isNeg(n)) return exact(n.args[0])?.neg() ?? null
  if (n.isFunctionNode && (n.fn.name === 'sqrt' || n.fn.name === 'cbrt')) { const a = exact(n.args[0]); return a && rootOf(a, n.fn.name === 'sqrt' ? 2 : 3) }
  if (n.isFunctionNode && n.fn.name === 'abs') return exact(n.args[0])?.abs() ?? null
  if (!n.isOperatorNode || n.args.length !== 2) return null
  const a = exact(n.args[0]), b = exact(n.args[1])
  if (!a || !b) return null
  if (n.op === '+') return a.add(b)
  if (n.op === '-') return a.sub(b)
  if (n.op === '*') return a.mul(b)
  if (n.op === '/') return b.equals(0) ? null : a.div(b)
  if (n.op === '^') {
    if (a.equals(0) && b.s <= 0n) return null
    if (b.d === 1n) return Math.abs(b.valueOf()) > 64 ? null : a.pow(b)
    const r = rootOf(a, Number(b.d)); return r && r.pow(Number(b.s * b.n))
  }
  return null
}
export function surd(f) {                                  // sqrt(f) as outside * sqrt(inside)
  let inside = Number(f.n * f.d), outside = 1
  for (let k = 2; k * k <= inside && k < 1e4; k++) while (inside % (k * k) === 0) { inside /= k * k; outside *= k }
  return { outside: F(outside).div(Number(f.d)), inside }
}
export function simp(node) {                               // tidy numbers inside a node, leaving letters alone
  const n = bare(node), x = exact(n)
  if (x) return num(x)
  if (n.isFunctionNode && n.fn.name === 'sqrt') {
    const a = exact(n.args[0])
    if (a && a.s > 0n) { const { outside, inside } = surd(a); return outside.equals(1) ? fn('sqrt', num(inside)) : op('*', num(outside), fn('sqrt', num(inside))) }
  }
  if (n.isFunctionNode && n.fn.name !== 'Q') return fn(n.fn.name, ...n.args.map(simp))
  if (isNeg(n)) { const a = simp(n.args[0]); return isNeg(a) ? a.args[0] : neg(a) }
  if (!n.isOperatorNode || n.args.length !== 2) return n
  const [a, b] = n.args.map(simp), ea = exact(a), eb = exact(b)
  const is = (e, k) => e && e.equals(k)
  if (n.op === '+') return is(ea, 0) ? b : is(eb, 0) ? a : op('+', a, b)
  if (n.op === '-') return is(eb, 0) ? a : is(ea, 0) ? simp(neg(b)) : op('-', a, b)
  if (n.op === '*' && ea && isOp(b, '*') && exact(b.args[0])) return simp(op('*', num(ea.mul(exact(b.args[0]))), b.args[1]))
  if (n.op === '*' && isOp(a, '/') && txt(a.args[1]) === txt(b)) return a.args[0]
  if (n.op === '*' && isOp(b, '/') && txt(b.args[1]) === txt(a)) return b.args[0]
  if (n.op === '*' && ea && isNeg(b)) return simp(op('*', num(ea.neg()), b.args[0]))
  if (n.op === '*') return is(ea, 0) || is(eb, 0) ? num(0) : is(ea, 1) ? b : is(eb, 1) ? a : is(ea, -1) ? neg(b) : eb && !ea ? op('*', b, a) : op('*', a, b)
  if (n.op === '/') return is(ea, 0) ? num(0) : is(eb, 1) ? a : is(eb, -1) ? neg(a) : op('/', a, b)
  if (n.op === '^') return is(eb, 1) ? a : is(eb, 0) ? num(1) : op('^', a, b)
  return op(n.op, a, b)
}

// --- polynomials: arrays of fractions, lowest power first ---
export const trim = p => { while (p.length > 1 && p.at(-1).equals(0)) p.pop(); return p }
export const padd = (a, b, k = 1) => trim(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] ?? ZERO).add((b[i] ?? ZERO).mul(k))))
export const pmul = (a, b) => { const r = Array(a.length + b.length - 1).fill(ZERO); a.forEach((x, i) => b.forEach((y, j) => { r[i + j] = r[i + j].add(x.mul(y)) })); return trim(r) }
export const pval = (p, x) => p.reduceRight((s, c) => s.mul(x).add(c), ZERO)
export const isZero = p => p.length === 1 && p[0].equals(0)
export function poly(node, v) {                            // polynomial in v with rational coefficients, or null
  const r = ratio(node, v); return r && r.den.length === 1 ? r.num.map(c => c.div(r.den[0])) : null
}
export function ratio(node, v) {                           // { num, den } polynomials, or null
  const n = bare(node)
  if (n.isSymbolNode) return n.name === v ? { num: [ZERO, ONE], den: [ONE] } : null
  const x = exact(n)
  if (x) return { num: [x], den: [ONE] }
  if (isNeg(n)) { const a = ratio(n.args[0], v); return a && { num: a.num.map(c => c.neg()), den: a.den } }
  if (!n.isOperatorNode || n.args.length !== 2) return null
  const a = ratio(n.args[0], v); if (!a) return null
  if (n.op === '^') {
    const k = exact(n.args[1])?.valueOf()
    if (!Number.isInteger(k) || Math.abs(k) > 12) return null
    let r = { num: [ONE], den: [ONE] }
    for (let i = 0; i < Math.abs(k); i++) r = { num: pmul(r.num, a.num), den: pmul(r.den, a.den) }
    return k < 0 ? (isZero(r.num) ? null : { num: r.den, den: r.num }) : r
  }
  const b = ratio(n.args[1], v); if (!b) return null
  const same = a.den.length === b.den.length && a.den.every((c, i) => c.equals(b.den[i]))
  if (n.op === '+' || n.op === '-') {
    const k = n.op === '+' ? 1 : -1
    return same ? { num: padd(a.num, b.num, k), den: a.den } : { num: padd(pmul(a.num, b.den), pmul(b.num, a.den), k), den: pmul(a.den, b.den) }
  }
  if (n.op === '*') return { num: pmul(a.num, b.num), den: pmul(a.den, b.den) }
  if (n.op === '/') return isZero(b.num) ? null : { num: pmul(a.num, b.den), den: pmul(a.den, b.num) }
  return null
}
export function pnode(p, v) {                              // polynomial back to a tidy node, highest power first
  let out = null
  for (let i = p.length - 1; i >= 0; i--) {
    const c = p[i]; if (c.equals(0)) continue
    const power = i === 0 ? null : i === 1 ? sym(v) : op('^', sym(v), num(i))
    const size = c.abs(), term = !power ? num(size) : size.equals(1) ? power : op('*', num(size), power)
    out = !out ? (c.s < 0n ? (power ? neg(term) : num(c)) : term) : op(c.s < 0n ? '-' : '+', out, term)
  }
  return out ?? num(0)
}

// --- printing ---
const GREEK = /^(alpha|beta|gamma|delta|epsilon|zeta|eta|theta|kappa|lambda|mu|nu|xi|rho|sigma|tau|phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Sigma|Phi|Psi|Omega|pi)$/
const NAMED = /^(sin|cos|tan|sec|csc|cot|ln|log|exp|sinh|cosh|tanh)$/
export const group = s => s.replace(/^(-?)(\d{5,})(?=\.|$)/, (_, m, d) => m + d.replace(/\B(?=(\d{3})+$)/g, '{,}'))   // 720000 -> 720,000
const digits = v => String(+v.toPrecision(10))
export const texName = s => { const [a, b] = s.split('_'); const t = GREEK.test(a) ? '\\' + a : a.length > 1 ? `\\text{${a}}` : a; return b ? `${t}_{${b}}` : t }
export const texUnit = u => u.replace(/[()]/g, '').trim().split(/\s*\/\s*/).map(part => part.trim().split(/[\s*]+/).map(x => { if (x === '1') return '1'; const [n, p] = x.split('^'); return (n === 'ohm' ? '\\Omega' : n === 'deg' ? '^{\\circ}' : `\\text{${n}}`) + (p ? `^{${p}}` : '') }).join('\\,')).join('/')

const prec = (n, tex) => n.isConstantNode ? (n.value < 0 ? 2 : 9) : isNeg(n) ? 1.5 : n.isFunctionNode && n.fn.name === 'Q' ? 3.9 : !n.isOperatorNode ? 9 : { '+': 1, '-': 1, '*': 2, '/': tex ? 3.5 : 2, '^': 4 }[n.op] ?? 9
const leadsWithDigit = s => /^[\d.]/.test(s) || /^\\frac/.test(s)
export function show(node, mode = 'tex') {
  const tex = mode === 'tex', n = bare(node), go = x => show(x, mode)
  const wrap = (x, min) => { const b = bare(x); return prec(b, tex) < min ? (tex ? `\\left(${go(b)}\\right)` : `(${go(b)})`) : go(b) }
  if (n.isConstantNode) return n.value === Infinity ? (tex ? '\\infty' : 'infinity') : tex ? group(digits(n.value)) : digits(n.value)
  if (n.isSymbolNode) return tex ? (n.name === 'Infinity' ? '\\infty' : texName(n.name)) : n.name
  if (n.isFunctionNode) {
    const f = n.fn.name, a = n.args
    if (f === 'Q') return tex ? `${go(a[0])}\\,${texUnit(a[1].value)}` : `${go(a[0])} ${a[1].value}`
    if (!tex) return `${f}(${a.map(go).join(', ')})`
    if (f === 'sqrt') return `\\sqrt{${go(a[0])}}`
    if (f === 'cbrt') return `\\sqrt[3]{${go(a[0])}}`
    if (f === 'abs') return `\\left|${go(a[0])}\\right|`
    if (f === 'asin' || f === 'acos' || f === 'atan') return `\\${f.slice(1)}^{-1}\\left(${go(a[0])}\\right)`
    return `${NAMED.test(f) ? '\\' + f : `\\operatorname{${f}}`}\\left(${a.map(go).join(', ')}\\right)`
  }
  if (isNeg(n)) return '-' + wrap(n.args[0], 2)
  if (n.isOperatorNode && n.fn === 'factorial') return wrap(n.args[0], 9) + '!'
  if (!n.isOperatorNode) return n.toString()
  const [a, b] = n.args
  if (n.op === '+' || n.op === '-') {
    let r = bare(b), o = n.op
    if (isNeg(r)) { r = bare(r.args[0]); o = o === '+' ? '-' : '+' } else if (r.isConstantNode && r.value < 0) { r = new ConstantNode(-r.value); o = o === '+' ? '-' : '+' }
    return `${go(a)} ${o} ${wrap(r, o === '-' ? 1.9 : 1)}`
  }
  if (n.op === '*') {
    const l = wrap(a, 2), r = wrap(b, 2.1), B = bare(b)
    const close = !leadsWithDigit(r) && !r.startsWith('-') && !hasUnits(n) && !(isOp(B, '^') && bare(B.args[0]).isConstantNode)
    if (!close) return `${l} ${tex ? '\\cdot' : '*'} ${r}`
    if (tex) return l + r
    return /[a-zA-Z]$/.test(l) && /^[a-zA-Z(]/.test(r) || /\d$/.test(l) && /^e\b/.test(r) ? `${l}*${r}` : isOp(bare(a), '/') ? `${l} ${r}` : l + r
  }
  if (n.op === '/') return tex ? `\\frac{${go(a)}}{${go(b)}}` : `${wrap(a, 2)}/${wrap(b, 2.1)}`
  if (n.op === '^') {
    const A = bare(a)
    if (tex && A.isFunctionNode && /^(sin|cos|tan|sec|csc|cot)$/.test(A.fn.name) && bare(b).value > 0) return `\\${A.fn.name}^{${go(b)}}\\left(${go(A.args[0])}\\right)`
    return `${wrap(a, 4.1)}^${tex ? `{${go(b)}}` : prec(bare(b), false) < 9 ? `(${go(b)})` : go(b)}`
  }
  return n.toString()
}
export const tex = n => show(n, 'tex'), txt = n => show(n, 'txt')
export const round = (v, p = 5) => String(+(+v).toPrecision(p))
