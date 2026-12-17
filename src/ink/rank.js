// The model proposes readings; the math parser decides which of them make sense.
// It never prefers a reading because it would be *correct*: that would hide a student's mistakes from the checker.
import { parseLine, fromLatex } from '../engine/parse.js'
import { vars, hasUnits } from '../engine/math.js'

const letters = p => new Set([...(p.sides ?? []), ...(p.values ?? []), ...(p.body ? [p.body] : [])].flatMap(n => [...vars(n)]))
function variants(t) {                                     // look-alikes the model often swaps, each at a small cost
  const out = [[t, 0]], swap = (re, to, cost) => { const u = t.replace(re, to); if (u !== t) out.push([u, cost]) }
  swap(/\\times/g, 'x', 1.2)
  swap(/(?<![a-zA-Z\\])x(?=\s*\d)/g, '\\times', 2)
  swap(/(?<![a-zA-Z\\])[l|](?![a-zA-Z])/g, '1', 0.2); swap(/(?<![a-zA-Z\\])I(?![a-zA-Z])/g, '1', 1.5)
  swap(/(?<![\d.])[1l] n(?= ?[(\d\\a-z])/g, '\\ln ', 0.2); swap(/\\ltq/g, '\\pm', 0.3)
  swap(/(?<![a-zA-Z\\])[oO](?![a-zA-Z])/g, '0', 1)
  swap(/\\chi/g, 'x', 0.4); swap(/\\mathcal|\\mathbb|\\boldsymbol/g, '', 0.2)
  swap(/\\gamma/g, 'y', 1); swap(/\\sim|\\simeq|\\approx|\\equiv/g, '=', 0.8)
  swap(/(?<![a-zA-Z\\])[XYZCSKPOVW](?![a-zA-Z])/g, c => c.toLowerCase(), 0.3)
  return out
}
// "2 x ^2 ( x - 1 )" -> "2x^2(x - 1)"
const neat = s => s.replace(/ (?=\^|\))/g, '').replace(/\( /g, '(').replace(/(\d|\)) (?=[a-fi-lnp-rt-z(](?![a-z]))/g, '$1')
// readings: [{ tex, lp }] from one or more looks. seen: letters already used on the sheet.
export function rank(readings, seen = new Set(), known = new Set()) {
  const pool = new Map()
  for (const r of readings) for (const [t, cost] of variants(r.tex)) {
    const src = fromLatex(t), p = parseLine(src, known)
    let s = r.lp - cost
    if (p.type === 'bad') s -= p.incomplete ? 3 : 6
    else if (p.type === 'text') s -= 8
    else { const ls = letters(p), fresh = [...ls].filter(v => !seen.has(v)).length; s -= seen.size ? fresh * 1.1 : Math.max(0, ls.size - 2) * 0.15; if (p.sides?.some(hasUnits)) s -= 0.2 }
    if (/\\(overline|underline|hat|tilde|begin|prime|ldots|cdots|dot|vec)/.test(t)) s -= 3
    const key = src.replace(/\s/g, ''), old = pool.get(key)
    pool.set(key, { src: neat(src), tex: t, ok: p.type !== 'bad' && p.type !== 'text', score: old ? Math.log(Math.exp(old.score) + Math.exp(s)) : s })
  }
  return [...pool.values()].sort((a, b) => b.score - a.score)
}
