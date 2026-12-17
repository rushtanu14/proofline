// Turns whatever a student typed, said or drew into syntax trees, and records every correction it made.
import { math, bare, isOp, exact, vars } from './math.js'

const FUNCS = ['arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'asin', 'acos', 'atan', 'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'sqrt', 'cbrt', 'ln', 'log', 'exp', 'abs']
const GREEK = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'theta', 'kappa', 'lambda', 'mu', 'nu', 'rho', 'sigma', 'tau', 'phi', 'psi', 'omega', 'pi', 'Delta', 'Sigma', 'Omega']
const WORDS = ['square', 'root', 'cube', 'squared', 'cubed', 'power', 'derivative', 'derive', 'integral', 'integrate', 'differentiate', 'plus', 'minus', 'times', 'multiplied', 'divided', 'over', 'equals', 'equal', 'from', 'solve', 'simplify', 'factor', 'expand', 'sine', 'cosine', 'tangent', 'infinity', 'percent', 'half', 'find', 'evaluate', 'calculate', 'what', 'with', 'respect', 'raised', 'negative', 'the', 'for', 'and',
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'twenty', 'hundred', 'miles', 'feet', 'inches', 'meters', 'seconds', 'minutes', 'hours', 'grams', 'kilograms', 'newtons', 'volts', 'amps', 'ohms', 'watts', 'joules', 'degrees', 'pounds']
const NUMBERS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, hundred: 100 }
const UNIT_WORDS = { miles: 'mi', feet: 'ft', inches: 'in', meters: 'm', seconds: 's', minutes: 'min', hours: 'h', grams: 'g', kilograms: 'kg', newtons: 'N', volts: 'V', amps: 'A', ohms: 'ohm', watts: 'W', joules: 'J', degrees: 'deg', pounds: 'lbf' }
// Units of two letters or more are unmistakable; single letters only count where the line is clearly a measurement.
const LONG = 'kg|mg|kN|MN|kPa|MPa|GPa|Pa|kJ|MJ|kW|MW|mW|mV|kV|mA|kohm|Mohm|ohm|kHz|MHz|GHz|Hz|mm|cm|km|um|nm|ft|in|yd|mi|ms|min|hr|lbf|lbm|psi|mL|mol|rad|deg|uF|nF|pF|mF|mH'
const SHORT = 'm|g|s|N|J|W|V|A|K|C|T|L|h|F|H'
const CANON = { hr: 'h', mL: 'ml', C: 'coulomb' }

function distance(a, b) {                                  // edits needed, counting a swapped pair as one
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}
const SPELL = [...WORDS, ...FUNCS.filter(f => f.length > 3), ...GREEK.filter(g => g.length > 3)]
function spell(w) {
  const l = w.toLowerCase()
  if (w.length < 4 || SPELL.includes(l) || GREEK.includes(w) || new RegExp(`^(${LONG})$`).test(w)) return null
  if (FUNCS.some(f => l.startsWith(f) && l.length - f.length <= 2)) return null   // sinx, cos2x, sqrtx
  const best = SPELL.map(s => [distance(l, s), s]).sort((a, b) => a[0] - b[0])[0]
  return best[0] <= (w.length >= 7 ? 2 : 1) ? best[1] : null
}

// --- LaTeX (from the handwriting model, or pasted) to plain text ---
export function fromLatex(s) {
  s = s.replace(/\\(left|right|displaystyle|limits|big|Big)(?![a-zA-Z])|\\[,;:! ]|\\quad|~|\$/g, ' ').replace(/\\(mathrm|mathbf|text|operatorname|mathit|rm)(?![a-zA-Z])\s*/g, '')
    .replace(/\\frac\s*{\s*d\s*}\s*{\s*d\s*([a-z])\s*}/g, ' d/d$1 ')
  let i = 0
  const group = () => {                                    // one braced group, or one token
    while (s[i] === ' ') i++
    if (s[i] === '{') { i++; const r = run('}'); i++; return r }
    if (s[i] === '\\') return command()
    return s[i++] ?? ''
  }
  const command = () => {
    i++; let name = ''
    if (/[a-zA-Z]/.test(s[i] ?? '')) while (/[a-zA-Z]/.test(s[i] ?? '')) name += s[i++]; else name = s[i++] ?? ''
    if (/^[dt]?frac$/.test(name)) { const a = group(), b = group(); return `((${a})/(${b}))` }
    if (name === 'sqrt') { while (s[i] === ' ') i++; if (s[i] === '[') { i++; const k = run(']'); i++; return k.trim() === '3' ? `cbrt(${group()})` : `(${group()})^(1/(${k}))` } return `sqrt(${group()})` }
    if (name === 'int') return ' int '
    return { cdot: '*', times: '*', ast: '*', div: '/', pm: '±', le: '<=', leq: '<=', leqslant: '<=', ge: '>=', geq: '>=', geqslant: '>=', lt: '<', gt: '>', infty: ' Infinity ', varepsilon: ' epsilon ', varphi: ' phi ', vartheta: ' theta ' }[name] ?? ` ${name} `
  }
  const run = end => {
    let out = ''
    while (i < s.length && s[i] !== end) {
      const c = s[i]
      if (c === '\\') out += command()
      else if (c === '{') out += group()
      else if (c === '^') { i++; out += `^(${group().trim()})` }
      else if (c === '_') { i++; const g = group().trim(); out += / int \s*$/.test(out) ? ` from (${g})` : '_' + g.replace(/[^0-9a-zA-Z]/g, '') }
      else { out += c; i++ }
    }
    return out
  }
  return run().replace(/ int \s*from \(([^()]*|\([^()]*\))\)\s*\^\(((?:[^()]|\([^()]*\))*)\)/g, ' int from ($1) to ($2) of ')
    .replace(/(\d)\s+(?=[\d.])/g, '$1').replace(/(\d\.)\s+(?=\d)/g, '$1').replace(/\^\((\d+|[a-z])\)/g, '^$1')
    .replace(/\b(s\s*i\s*n|c\s*o\s*s|t\s*a\s*n|l\s*o\s*g|l\s*n)\b/g, m => m.replace(/\s/g, '')).replace(/\s+/g, ' ').trim()
}

const SUP = { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9 }
const closes = (s, from) => { let d = 0; for (let i = from; i < s.length; i++) { if (s[i] === '(') d++; if (s[i] === ')' && --d === 0) return i } return -1 }

// Plain text to strict math text. `known` holds names already given a value on the sheet.
export function tidy(raw, known = new Set()) {
  const fixes = [], note = (from, to, why) => { if (!fixes.some(f => f.from === from)) fixes.push({ from, to, why }) }
  let s = raw.trim()
  if (/\\[a-zA-Z]|[{}]/.test(s)) s = fromLatex(s)
  s = s.replace(/[⁰¹²³⁴-⁹]+/g, m => '^' + [...m].map(c => SUP[c]).join('')).replace(/[×·∙⋅]/g, '*').replace(/÷/g, '/').replace(/[−–—]/g, '-').replace(/√/g, ' sqrt ').replace(/∫/g, ' int ').replace(/π/g, ' pi ').replace(/θ/g, ' theta ').replace(/∞/g, ' Infinity ').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/°/g, ' deg').replace(/Ω/g, ' ohm').replace(/µ|μ/g, 'u').replace(/[[]/g, '(').replace(/[\]]/g, ')').replace(/\*\*/g, '^').replace(/==/g, '=').replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/(\d)\s+(?=\d)/g, '$1').replace(/\|([^|]+)\|/g, ' abs($1)')

  s = s.replace(/[A-Za-z]{4,}/g, w => { if (known.has(w)) return w; const t = spell(w); if (t) { note(w, t, 'Spelling'); return t } return w })
  const R = (re, to) => { s = s.replace(re, to) }
  R(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|hundred)\b/gi, w => NUMBERS[w.toLowerCase()])
  R(/(\d(?:\.\d+)?)\s*(miles|feet|inches|meters|seconds|minutes|hours|grams|kilograms|newtons|volts|amps|ohms|watts|joules|degrees|pounds)\b/gi, (_, n, u) => `${n} ${UNIT_WORDS[u.toLowerCase()]}`)
  R(/\bmiles per hour\b|\bmph\b/gi, 'mi/h')
  R(/\bto (miles|feet|inches|meters|seconds|minutes|hours|grams|kilograms|newtons|pounds)\b/gi, (_, u) => 'to ' + UNIT_WORDS[u.toLowerCase()])
  R(/\b(the )?cube root( of)?\b/gi, ' cbrt '); R(/\b(the )?(square )?root( of)?\b/gi, ' sqrt '); R(/\bsqrt of\b/gi, ' sqrt ')
  R(/\s*\bsquared\b/gi, '^2'); R(/\s*\bcubed\b/gi, '^3'); R(/\s*\b(raised )?to the (power( of)?)?\s*/gi, '^')
  R(/\b(multiplied by|times)\b/gi, '*'); R(/\b(divided by|over)\b/gi, '/'); R(/\bplus\b/gi, '+'); R(/\bminus\b|\bnegative\b/gi, '-'); R(/\b(is )?equals?( to)?\b/gi, '=')
  R(/(\d\s*)(N|kN|MN|lbf|kW|W)\s+(mm|cm|m|ft|in|h|s)(?![\w(^])/g, (m, n, a, b) => known.has(b) ? m : `${n}${a}*${b}`)
  R(/^\s*f\s*\(x\)\s*=/, 'y = '); R(/\b(\d+(?:\.\d+)?)e([+-]?\d{1,2})\b/g, (_, n, k) => +k < 0 ? `(${n}/10^${-k})` : `(${n}*10^${+k})`)
  R(/\bhalf of\b/gi, '0.5*'); R(/(\d+(?:\.\d+)?)\s*(%|percent)\s*(of\b)?/gi, (_, n, __, of) => of ? `(${n}/100)*` : `(${n}/100)`)
  R(/\bsine( of)?\b/gi, 'sin '); R(/\bcosine( of)?\b/gi, 'cos '); R(/\btangent( of)?\b/gi, 'tan '); R(/\barc(sin|cos|tan)\b/gi, 'a$1'); R(/\binfinity\b/gi, 'Infinity')
  return { s: s.replace(/\s+/g, ' ').trim(), fixes, note }
}

// Strict math text to a string mathjs can parse: units, function arguments, implied products.
function strict(s, known, report, quantity, held = []) {
  const shown = t => t.replace(/§(\d+)§/g, (_, k) => raw(held[k])), note = (a, b, why) => report(shown(a), shown(b), why)
  const hold = t => `§${held.push(t) - 1}§`
  const U = quantity ? `${LONG}|${SHORT}` : LONG
  const tail = `(?:\\s*[*/]\\s*(?:${LONG}|${SHORT})(?![A-Za-z_(])(?:\\^?-?\\d)?)*`
  s = s.replace(new RegExp(`(\\d+(?:\\.\\d+)?(?:e-?\\d+)?)\\s*((?:${U})(?![A-Za-z_(])(?:\\^?-?\\d)?${tail})`, 'g'), (m, n, u) => {
    u = u.replace(/\s*[*]\s*([A-Za-z]+)/g, (k, w) => known.has(w) ? k : ' ' + w)
    const cut = u.match(/^(.*?)(\s*[*/]\s*([A-Za-z]+)\S*)$/)
    let rest = ''
    if (cut && known.has(cut[3]) && cut[1]) { u = cut[1]; rest = cut[2] }
    const fixed = u.replace(/([A-Za-z])(-?\d)/g, '$1^$2')
    if (fixed !== u) note(u.trim(), fixed.trim(), 'Units need a power sign')
    return hold(`Q(${n},"${fixed.replace(/[A-Za-z]+/g, w => CANON[w] ?? w).trim()}")`) + rest
  })
  if (/(\+|-|\*|\/|\^)\s*\1/.test(s.replace(/--/g, '+'))) { const t = s.replace(/([+*/^])\s*\1+/g, '$1'); if (t !== s) { note(s.match(/([+*/^])\s*\1+/)[0], s.match(/([+*/^])\s*\1+/)[1], 'Doubled operator'); s = t } }
  // x2 means x squared, but v0, x1 and R2 are labels
  s = s.replace(/(?<![A-Za-z_])([a-z])([2-9])(?![\d_.])/g, (m, v, d) => known.has(m) || known.has(`${v}_${d}`) || new RegExp(`\\b${v}_?1\\b`).test(s) || !/[a-cn-z]/.test(v) ? `${v}_${d}` : (note(m, `${v}^${d}`, 'Read as a power'), `${v}^${d}`))
    .replace(/(?<![A-Za-z_])([A-Za-z])(\d+)(?![\d.])/g, (m, v, d) => known.has(m) ? m : `${v}_${d}`)

  let out = '', i = 0
  const F = new RegExp(`^(${FUNCS.join('|')})(?![a-z])`)
  while (i < s.length) {
    const rest = s.slice(i), held1 = rest.match(/^§\d+§/)
    if (held1) { out += held1[0]; i += held1[0].length; continue }
    const word = rest.match(/^[A-Za-z]+(?:_[A-Za-z0-9]+)?/)?.[0]
    if (!word) { out += s[i++]; continue }
    const sp = /[A-Za-z0-9)§]$/.test(out.trimEnd()) ? ' ' : ''
    if (known.has(word) || GREEK.includes(word) || word === 'Infinity' || /^[A-Za-z]_/.test(word)) { out += sp + word; i += word.length; continue }
    const f = rest.toLowerCase().match(F)?.[1] ?? FUNCS.find(g => word.toLowerCase().startsWith(g) && word.length - g.length <= 2 && word.length > g.length)
    if (f) {
      i += f.length
      let pow = ''
      const p = s.slice(i).match(/^\s*\^\s*\(?(-?\d+)\)?/)
      if (p) { pow = p[1]; i += p[0].length }
      while (s[i] === ' ') i++
      let arg
      if (s[i] === '(') { const j = closes(s, i); arg = s.slice(i + 1, j < 0 ? undefined : j); i = j < 0 ? s.length : j + 1 }
      else {
        const m = s.slice(i).match(/^-?(?:§\d+§|\d+(?:\.\d+)?)?\s?(?:(?:alpha|beta|theta|pi|omega|phi|[a-z](?![a-z]{2}))(?:\^\d+)?)*/)
        arg = (m?.[0] ?? '').trimEnd(); i += arg.length
        if (!arg) return { text: s, incomplete: true }
        if (!p) note(`${f}${s[i - arg.length - 1] === ' ' ? ' ' : ''}${arg}`, `${f}(${arg})`, 'Added brackets')
      }
      const name = { arcsin: 'asin', arccos: 'acos', arctan: 'atan' }[f] ?? f, inner = strict(arg, known, note, quantity, held)
      if (inner.incomplete) return inner
      out += sp + (pow === '-1' ? `a${name}(${inner.text})` : pow ? `(${name}(${inner.text}))^${pow}` : name === 'exp' ? `e^(${inner.text})` : `${name}(${inner.text})`)
      continue
    }
    out += sp + [...word].join(' '); i += word.length                  // ma means m times a
  }
  out = out.replace(/§(\d+)§/g, (_, k) => held[k])
  let depth = 0; for (const c of out) { depth += c === '(' ? 1 : c === ')' ? -1 : 0; if (depth < 0) return { text: out, error: 'There is a closing bracket with no opening one.' } }
  if (depth > 0) { if (/[(+\-*/^]\s*$/.test(out)) return { text: out, incomplete: true }; note(raw(out), raw(out) + ')'.repeat(depth), 'Closed the bracket'); out += ')'.repeat(depth) }
  return { text: out, incomplete: /[+\-*/^(]\s*$/.test(out) }
}
const raw = s => s.replace(/\s+/g, ' ').replace(/Q\(([^,]+),"([^"]+)"\)/g, '$1 $2')

function node(text) {                                      // mathjs tree, with f(x)-style accidents turned back into products
  return math.parse(text).transform(n => {
    if (n.isFunctionNode && n.fn.isSymbolNode && n.args.length === 1 && !FUNCS.includes(n.fn.name) && n.fn.name !== 'Q') return new math.OperatorNode('*', 'multiply', [n.fn, n.args[0]], true)
    return n
  })
}

const REL = /(<=|>=|<|>|=)/
export function parseLine(source, known = new Set()) {
  const src = source.trim()
  if (!src) return { type: 'blank', fixes: [] }
  if (/^(#|\/\/|")/.test(src)) return { type: 'text', text: src.replace(/^(#|\/\/|")\s*/, ''), fixes: [] }
  let { s, fixes, note } = tidy(src, known)
  const out = { fixes }

  // commands around the math
  let m
  if ((m = s.match(/^(?:solve|find|rearrange)\s+(?:for\s+)?([A-Za-z](?:_\w+)?)\s*[:,]\s*(.+)$/i)) && REL.test(m[2])) { out.forVar = m[1]; s = m[2] }
  if ((m = s.match(/^(.*?),?\s*(?:solve\s+)?for\s+([A-Za-z](?:_\w+)?)$/i))) { out.forVar = m[2]; s = m[1] }
  if ((m = s.match(/^(solve|simplify|expand|factor|evaluate|calculate|find|what is)\b:?\s*(.+)$/i))) { out.command = m[1].toLowerCase(); s = m[2] }
  s = s.replace(/\?$/, '').trim()

  const bits = (text, quantity) => {
    const r = strict(text.trim(), known, note, quantity)
    if (r.error) throw Object.assign(new Error(r.error), { plain: true })
    if (/[*/^(+-]\s*[*/^]|[+-]\s*\+|[*/]\s*\+/.test(r.text)) throw new Error('operators')
    if (r.incomplete || !r.text.trim()) throw Object.assign(new Error('unfinished'), { incomplete: true })
    return node(r.text)
  }
  try {
    if ((m = s.match(/^(?:d\s*\/\s*d\s*([a-z])|(?:the )?(?:derivative(?: of)?|differentiate|derive))\s*(.+)$/i))) {
      const body = m[2].replace(/\s*(?:with respect to|wrt)\s+([a-z])$/i, (_, v) => { out.v = v; return '' }).replace(/=\s*$/, '')
      const n = bits(body); return { ...out, type: 'diff', body: n, v: m[1] ?? out.v ?? pick(n) }
    }
    if ((m = s.match(/^(?:the )?(?:integral(?: of)?|integrate|int)(?![a-z])\s*(.+)$/i))) {
      let body = m[1].replace(/=\s*$/, ''), a, b, v
      const lim = /\bfrom\s+(.+?)\s+to\s+((?:\([^]*?\))|\S+)(?:\s+of\b)?/i
      body = body.replace(/_\(?([^\s()^]+)\)?\s*\^\s*\(?([^\s()]+)\)?/, ' from $1 to $2 ')
      body = body.replace(lim, (_, x, y) => { a = x; b = y; return ' ' })
      body = body.replace(/\s*\bd\s*([a-z])\s*$/i, (_, x) => { v = x; return '' }).replace(/(?<=[\d)a-z])d([a-z])\s*$/i, (_, x) => { v = x; return '' }).replace(/^\s*of\b/i, '')
      const n = bits(body || '1'); return { ...out, type: 'int', body: n, v: v ?? pick(n), a: a && bits(a), b: b && bits(b) }
    }
    const words = s.match(/[A-Za-z]{3,}/g) ?? []
    const odd = words.filter(w => !known.has(w) && !GREEK.includes(w) && !FUNCS.some(f => w.toLowerCase().startsWith(f)) && !new RegExp(`^(${LONG}|Infinity)$`).test(w))
    if (odd.length >= 2 && !/[=^]/.test(s) || odd.length >= 3 || odd.some(w => w.length > 3) && !/[=\d]/.test(s)) return { ...out, type: 'text', text: src, fixes: [] }
    const strange = odd.find(w => w.length > 3); if (strange && !REL.test(s)) return { ...out, type: 'bad', error: `I don't know the word "${strange}". Try writing that part with symbols.` }

    if ((m = s.match(/^(.+?)\s+(?:to|in)\s+([A-Za-z]+(?:\s*\/\s*[A-Za-z]+)?(?:\^?\d)?)$/)) && /\d/.test(m[1])) { out.to = m[2].replace(/([A-Za-z])(\d)/g, '$1^$2').replace(/[A-Za-z]+/g, w => CANON[w] ?? w); s = m[1] }

    // x - 4 = 3 or x - 4 = -3;   x = 1, y = 2
    const alts = s.split(/\s*(?:,|\bor\b|\band\b)\s*/i)
    if (alts.length > 1 && alts.every(a => /^[^=<>]+=[^=<>]+$/.test(a))) {
      const cases = alts.map(a => a.split('=').map(x => bits(x))), left = cases.map(([l]) => bare(l)), names = [...new Set(cases.flatMap(c => c.flatMap(x => [...vars(x)])))]
      if (left.every(l => l.isSymbolNode) && names.length === cases.length && names.length > 1) return { ...out, type: 'point', cases }
      if (names.length === 1) return left.every(l => l.isSymbolNode) ? { ...out, type: 'roots', v: names[0], values: cases.map(c => c[1]) } : { ...out, type: 'cases', v: names[0], cases }
    }
    // x = 3 or x = -2;  x = 3, -2;  x = ±3
    if ((m = s.match(/^([A-Za-z](?:_\w+)?)\s*=\s*([^=]+?)\s*(?:,|\bor\b|\band\b)\s*(?:\1\s*=\s*)?([^=]+)$/i))) return { ...out, type: 'roots', v: m[1], values: [bits(m[2]), bits(m[3])] }
    if ((m = s.match(/^([A-Za-z](?:_\w+)?)\s*=\s*([^=]*±[^=]*)$/))) return { ...out, type: 'roots', v: m[1], values: ['+', '-'].map(o => bits(m[2].replace(/^\s*±/, '0±').replace('±', o))) }

    out.cont = /^=/.test(s); if (out.cont) s = s.slice(1)
    out.ask = /=\s*$/.test(s); if (out.ask) s = s.replace(/=\s*$/, '')
    const parts = s.split(REL), long = new RegExp(`\\d\\s*(${LONG})(?![A-Za-z_(])`)
    const lone = new RegExp(`^\\s*-?\\d[\\d.e-]*\\s*(${SHORT})(\\^?-?\\d)?(\\s*[*/]\\s*(${LONG}|${SHORT})(\\^?-?\\d)?)*\\s*$`)
    const spaced = s.replace(new RegExp(`\\d\\s+(${SHORT})(?![A-Za-z_])(\\^?\\d)?(\\s*/\\s*(${LONG}|${SHORT})(\\^?\\d)?)*`, 'g'), '0')
    const quantity = long.test(s) || !!out.to || (parts.length === 3 && /^\s*[A-Za-z]\w*\s*$/.test(parts[0]) && lone.test(parts[2])) || (parts.length === 1 && lone.test(s) && /\s/.test(s)) || (/\d\s+[A-Za-z]/.test(s) && !/[A-Za-z]/.test(spaced))
    // a whole word before "=" is a name: mass = 5 kg
    if (parts.length === 3 && (m = parts[0].match(/^\s*([A-Za-z]{3,})\s*$/)) && !FUNCS.includes(m[1])) { known = new Set([...known, m[1]]); out.name = m[1] }
    out.quantity = quantity
    out.sides = parts.filter((_, i) => i % 2 === 0).map(p => bits(p, quantity)); out.rels = parts.filter((_, i) => i % 2)
    out.decimals = /\d\.\d/.test(s)
    return { ...out, type: out.rels.length ? 'rel' : 'expr' }
  } catch (e) {
    if (e.incomplete) return { ...out, type: 'bad', incomplete: true, error: 'This line is unfinished.' }
    return { ...out, type: 'bad', error: e.plain ? e.message : "I can't read this as math yet. Check for a missing sign or bracket." }
  }
}
const pick = n => { const v = [...vars(n)]; return ['x', 't', 'y', 'z'].find(k => v.includes(k)) ?? v[0] ?? 'x' }
export { bare, isOp, exact }
