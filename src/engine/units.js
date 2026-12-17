// Measured quantities: compute with units, pick sensible prefixes, and explain mismatches.
import { math, tex, txt, texUnit, texName, round, group, vars } from './math.js'

const FAMILIES = [['N', ['N', 'kN', 'MN']], ['Pa', ['Pa', 'kPa', 'MPa', 'GPa']], ['J', ['J', 'kJ', 'MJ']], ['W', ['W', 'kW', 'MW']], ['V', ['mV', 'V', 'kV']], ['A', ['mA', 'A', 'kA']], ['ohm', ['ohm', 'kohm', 'Mohm']], ['Hz', ['Hz', 'kHz', 'MHz', 'GHz']]]
const NAMES = { N: 'force', Pa: 'pressure or stress', J: 'energy', W: 'power', V: 'voltage', A: 'current', ohm: 'resistance', Hz: 'frequency', m: 'length', kg: 'mass', s: 'time', 'm^2': 'area', 'm^3': 'volume', 'm/s': 'speed', 'm/s^2': 'acceleration', 'kg/m^3': 'density', 'kg m/s': 'momentum', 'm^4': 'second moment of area' }
const same = (u, n) => { try { return u.equalBase(math.unit(1, n)) } catch { return false } }
export const kind = u => Object.keys(NAMES).find(n => same(u, n))
export const kindName = u => NAMES[kind(u)] ?? null

export function format(u, to) {                            // { tex, src, value, unit }
  if (typeof u === 'number') return { tex: round(u), src: round(u), value: u, unit: '' }
  let best = u
  if (to) best = u.to(to)
  else {
    const fam = FAMILIES.find(([b]) => same(u, b)), torque = fam?.[0] === 'J' && /m/.test(u.formatUnits()) && /N/.test(u.formatUnits())
    if (fam && !torque) best = fam[1].map(n => u.to(n)).filter(x => Math.abs(x.toJSON().value) >= 1).pop() ?? u.to(fam[1][0])
  }
  const value = best.toJSON().value, merged = new Map(), bases = new Map()
  for (const x of best.units) { const n = x.prefix.name + x.unit.name; merged.set(n, (merged.get(n) ?? 0) + x.power); bases.set(x.unit.name, (bases.get(x.unit.name) ?? new Set()).add(n)) }
  if (!to && [...bases.values()].some(s => s.size > 1)) return format(best.toSI(), kind(best) ?? best.toSI().formatUnits())   // mm and m together: settle on one
  const write = list => list.map(([n, p]) => `${n === 'coulomb' ? 'C' : n}${Math.abs(p) === 1 ? '' : '^' + Math.abs(p)}`).join(' '), all = [...merged]
  const up = write(all.filter(([, p]) => p > 0)), down = write(all.filter(([, p]) => p < 0)), unit = down ? `${up || 1}/${down}` : up
  const grouped = group(round(value))
  return { tex: `${grouped}${unit ? '\\,' + texUnit(unit) : ''}`, src: `${round(value)}${unit ? ' ' + unit : ''}`, value, unit }
}

export function compute(node, scope) {                     // { unit } or { error }
  try {
    const r = node.evaluate({ ...scope })
    if (r?.isUnit) return r.units.length ? { unit: r } : { unit: r.toNumber?.() ?? r.value }
    return typeof r === 'number' && isFinite(r) ? { unit: r } : { error: 'This has no real value.' }
  } catch (e) {
    if (!/units/i.test(e.message)) return { error: 'I could not work this out.' }
    let clash = null
    node.traverse(n => {
      if (clash || !n.isOperatorNode || !/^[+-]$/.test(n.op) || n.args.length !== 2) return
      const [a, b] = n.args.map(x => { try { return x.evaluate({ ...scope }) } catch { return null } })
      if (a == null || b == null) return
      const name = x => typeof x === 'number' ? 'a plain number' : kindName(x) ?? format(x).unit
      try { math.add(a, b) } catch { clash = `You can't ${n.op === '+' ? 'add' : 'subtract'} ${name(a)} and ${name(b)}: $${tex(n.args[0])}$ is in $${typeof a === 'number' ? 'no\\ unit' : texUnit(format(a).unit)}$ and $${tex(n.args[1])}$ is in $${typeof b === 'number' ? 'no\\ unit' : texUnit(format(b).unit)}$.` }
    })
    return { error: clash ?? 'The units here do not match.', clash: true }
  }
}

// The worked solution for "name = expression" once every value is known.
export function working(expr, scope, name, to) {
  const r = compute(expr, scope); if (r.error) return r
  const out = format(r.unit, to), used = [...vars(expr)], steps = [], lead = name ? `${texName(name)} = ` : '= '
  const filled = expr.transform(n => n.isSymbolNode && used.includes(n.name) && n.name in scope ? quantity(scope[n.name]) : n)
  if (used.length) steps.push({ title: 'Put in the values', why: `Use ${used.map(v => `$${texName(v)}$`).join(' and ')} from the lines above, and keep the units attached.`, tex: `${lead}${tex(filled)}` })
  const kindly = typeof r.unit !== 'number' && kindName(r.unit)
  steps.push({ title: to ? `Convert to $${texUnit(out.unit)}$` : 'Calculate', why: kindly ? `The units combine to $${texUnit(out.unit)}$, which measures ${kindly}. That is a good sign the setup is right.` : 'Work out the numbers and the units together.', tex: `${lead}${out.tex}`, src: `${name ? name + ' = ' : '= '}${out.src}` })
  return { steps, unit: r.unit, tex: `${name ? texName(name) + ' = ' : ''}${out.tex}`, src: `${name ? name + ' = ' : ''}${out.src}`, fill: out.src, values: [out.value], filled }
}
function quantity(x) {
  if (typeof x === 'number') return new math.ConstantNode(x)
  const f = format(x); return new math.FunctionNode(new math.SymbolNode('Q'), [new math.ConstantNode(+round(f.value, 8)), new math.ConstantNode(f.unit)])
}
export { txt }
