// Clean shapes to a labelled technical drawing.
import { esc } from './tex.js'
const P = p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`
export const bounds = s => { const xs = s.rx ? [s.cx - s.rx, s.cx + s.rx] : s.pts.map(p => p.x), ys = s.rx ? [s.cy - s.ry, s.cy + s.ry] : s.pts.map(p => p.y); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } }
export function shapePath(s) {
  if (s.rx) return `M${s.cx - s.rx} ${s.cy}a${s.rx} ${s.ry} 0 1 0 ${2 * s.rx} 0a${s.rx} ${s.ry} 0 1 0 ${-2 * s.rx} 0`
  if (s.kind === 'curve') { const p = s.pts; let d = 'M' + P(p[0]); for (let i = 1; i < p.length - 1; i++) d += `Q${P(p[i])} ${P({ x: (p[i].x + p[i + 1].x) / 2, y: (p[i].y + p[i + 1].y) / 2 })}`; return d + 'L' + P(p.at(-1)) }
  return 'M' + s.pts.map(P).join('L') + (/rect|triangle|polygon/.test(s.kind) ? 'Z' : '')
}
function head(a, b, n = 11, spread = 0.42) { const t = Math.atan2(b.y - a.y, b.x - a.x), q = k => ({ x: b.x - n * Math.cos(t + k), y: b.y - n * Math.sin(t + k) }); return `M${P(b)}L${P(q(spread))}L${P(q(-spread))}Z` }
const label = (x, y, t, anchor = 'middle') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" class="fig-label" font-family="'Atkinson Hyperlegible Next Variable', sans-serif" font-size="15" fill="#1F4FA3">${esc(t)}</text>`
const dim = (a, b) => `<path d="M${P(a)}L${P(b)}" stroke="#1F4FA3" stroke-width="1" fill="none"/><path d="${head(a, b, 8, 0.3)}${head(b, a, 8, 0.3)}" fill="#1F4FA3"/>`
function marks(s) {                                        // dimension lines, drawn outside the shape the way a drafter would
  const v = s.dims ?? {}, b = bounds(s), say = k => v[k] ? `${k === 'theta' ? 'θ' : k} = ${v[k]}` : '', mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2; let o = ''
  if ((s.kind === 'rect' || s.kind === 'triangle') && v.b) o += dim({ x: b.x0, y: b.y1 + 16 }, { x: b.x1, y: b.y1 + 16 }) + label(mx, b.y1 + 34, say('b'))
  if ((s.kind === 'rect' || s.kind === 'triangle') && v.h) o += dim({ x: b.x1 + 16, y: b.y0 }, { x: b.x1 + 16, y: b.y1 }) + label(b.x1 + 25, my + 5, say('h'), 'start')
  if (s.kind === 'circle' && v.r) o += dim({ x: s.cx, y: s.cy }, { x: s.cx + s.rx, y: s.cy }) + label(s.cx, s.cy - 10, say('r'))
  if (s.kind === 'arrow' && (v.F || v.theta)) { const [a, z] = s.pts, flat = Math.abs(a.y - z.y) < Math.abs(a.x - z.x); o += flat ? label((a.x + z.x) / 2, Math.min(a.y, z.y) - 9, [say('F'), say('theta')].filter(Boolean).join(', ')) : label(Math.max(a.x, z.x) + 10, (a.y + z.y) / 2, [say('F'), say('theta')].filter(Boolean).join(', '), 'start') }
  if (s.kind === 'line' && v.L) o += label(mx, b.y1 + 20, [say('L'), say('w')].filter(Boolean).join(', '))
  return o
}
export function inside(shapes, picked) {
  return shapes.map((s, i) => `<g data-i="${i}"${i === picked ? ' class="picked"' : ''}><path d="${shapePath(s)}" class="hit" fill="none" stroke="transparent" stroke-width="22"/><path d="${shapePath(s)}" class="edge" fill="${/rect|circle|ellipse|triangle|polygon/.test(s.kind) ? 'rgba(31,79,163,.07)' : 'none'}" stroke="#23302A" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>${s.kind === 'arrow' ? `<path d="${head(...s.pts)}" fill="#23302A"/>` : ''}${marks(s)}</g>`).join('')
}
export function figure(shapes, title = 'Sketch') {         // cropped to its contents, labels included
  const b = shapes.map(bounds).reduce((a, c) => ({ x0: Math.min(a.x0, c.x0), x1: Math.max(a.x1, c.x1), y0: Math.min(a.y0, c.y0), y1: Math.max(a.y1, c.y1) })), any = shapes.some(s => Object.values(s.dims ?? {}).some(Boolean)), x = b.x0 - (any ? 60 : 12), y = b.y0 - (any ? 28 : 12), w = b.x1 - x + (any ? 120 : 12), h = b.y1 - y + (any ? 46 : 12)
  const names = shapes.map(s => s.kind + (s.dims ? ' ' + Object.entries(s.dims).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ') : '')).join('; ')
  return { w, h, alt: `${title}: ${names}`, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" role="img" aria-label="${esc(`${title}: ${names}`)}">${inside(shapes)}</svg>` }
}

export function graph(node) {                              // y against x, from -10 to 10
  const f = node.compile(), at = x => { try { const y = f.evaluate({ x }); return typeof y === 'number' && isFinite(y) ? y : null } catch { return null } }
  const N = 320, xs = Array.from({ length: N + 1 }, (_, i) => -10 + 20 * i / N), ys = xs.map(at), size = ys.filter(y => y != null).map(Math.abs).sort((a, b) => a - b)
  const need = size[Math.floor(size.length * 0.6)] ?? 10, top = [10, 20, 50, 100, 200, 500, 1000, 5000, 1e4, 1e5].find(t => t >= need) ?? need, X = x => 160 + x * 15, Y = y => 160 - y / top * 150
  let d = '', pen = false
  xs.forEach((x, i) => { const y = ys[i], jump = pen && Math.abs(y - ys[i - 1]) > top * 1.5; if (y == null || Math.abs(y) > top * 1.6) { pen = false; return } d += (pen && !jump ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(y).toFixed(1); pen = true })
  const lines = Array.from({ length: 9 }, (_, i) => -8 + 2 * i).map(k => `M${X(k)} 10V310M10 ${160 + k * 15}H310`).join('')
  return `<svg class="graph" viewBox="0 0 320 320" role="img" aria-label="Graph for x from -10 to 10"><path d="${lines}" stroke="#D3E3C6"/><path d="M10 160H310M160 10V310" stroke="#50615A" stroke-width="1.5"/><g font-size="13" fill="#50615A"><text x="294" y="176">10</text><text x="12" y="176">-10</text><text x="166" y="22">${top}</text><text x="166" y="308">-${top}</text><text x="300" y="152">x</text><text x="146" y="22">y</text></g><clipPath id="g"><path d="M10 10H310V310H10z"/></clipPath><path d="${d}" clip-path="url(#g)" fill="none" stroke="#1F4FA3" stroke-width="3" stroke-linejoin="round"/></svg>`
}
