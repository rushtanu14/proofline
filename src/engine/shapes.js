// Rough strokes to clean geometry. A stroke is [{x, y}, ...]; a shape is { kind, pts } or { kind, cx, cy, rx, ry }.
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const box = p => { const xs = p.map(a => a.x), ys = p.map(a => a.y); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } }
const toLine = (p, a, b) => { const L = dist(a, b); return L ? Math.abs((b.y - a.y) * p.x - (b.x - a.x) * p.y + b.x * a.y - b.y * a.x) / L : dist(p, a) }
function corners(p, eps) {                                 // Ramer–Douglas–Peucker
  if (p.length < 3) return p
  let k = 0, far = 0; for (let i = 1; i < p.length - 1; i++) { const d = toLine(p[i], p[0], p.at(-1)); if (d > far) { far = d; k = i } }
  return far > eps ? [...corners(p.slice(0, k + 1), eps).slice(0, -1), ...corners(p.slice(k), eps)] : [p[0], p.at(-1)]
}
const turn = (a, b, c) => { const t = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)) * 180 / Math.PI; return t > 180 ? 360 - t : t }
const level = (a, b) => {                                  // pull nearly flat or upright lines true
  const deg = Math.abs(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI)
  if (deg < 9 || deg > 171) return [a, { x: b.x, y: a.y }]
  return Math.abs(deg - 90) < 9 ? [a, { x: a.x, y: b.y }] : [a, b]
}

export function clean(stroke) {
  const b = box(stroke), w = b.x1 - b.x0, h = b.y1 - b.y0, size = Math.hypot(w, h)
  if (size < 8) return null
  const path = stroke.slice(1).reduce((s, p, i) => s + dist(p, stroke[i]), 0), closed = dist(stroke[0], stroke.at(-1)) < Math.max(18, path * 0.13) && path > size * 1.6
  if (closed) {
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rs = stroke.map(p => Math.hypot((p.x - cx) / (w / 2 || 1), (p.y - cy) / (h / 2 || 1))), mean = rs.reduce((s, r) => s + r, 0) / rs.length
    const wobble = Math.sqrt(rs.reduce((s, r) => s + (r - mean) ** 2, 0) / rs.length)
    // start the corner search at the point furthest from the middle, so a corner is never split in two
    const far = stroke.reduce((m, p, i) => Math.hypot(p.x - cx, p.y - cy) > Math.hypot(stroke[m].x - cx, stroke[m].y - cy) ? i : m, 0), ring = [...stroke.slice(far), ...stroke.slice(0, far + 1)]
    let c = corners(ring, size * 0.07).slice(0, -1)
    c = c.filter((p, i) => turn(c.at(i - 1), p, c[(i + 1) % c.length]) > 22 && dist(p, c[(i + 1) % c.length]) > size * 0.1)
    if (wobble < 0.085 || c.length > 6 || c.length < 3) { const r = (w + h) / 4; return Math.abs(w - h) < Math.max(w, h) * 0.2 ? { kind: 'circle', cx, cy, rx: r, ry: r } : { kind: 'ellipse', cx, cy, rx: w / 2, ry: h / 2 } }
    if (c.length === 4 && c.every((p, i) => Math.abs(turn(c.at(i - 1), p, c[(i + 1) % 4]) - 90) < 24)) {
      const tilt = Math.abs(Math.atan2(c[1].y - c[0].y, c[1].x - c[0].x) * 180 / Math.PI) % 90
      if (Math.min(tilt, 90 - tilt) < 16) {
        const mid = (a, z) => (a + z) / 2, xs = c.map(p => p.x).sort((a, z) => a - z), ys = c.map(p => p.y).sort((a, z) => a - z), x0 = mid(xs[0], xs[1]), x1 = mid(xs[2], xs[3]), y0 = mid(ys[0], ys[1]), y1 = mid(ys[2], ys[3])
        return { kind: 'rect', pts: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] }
      }
    }
    for (let i = 0; i < c.length; i++) { const j = (i + 1) % c.length, [, q] = level(c[i], c[j]); if (j) c[j] = q; else if (q.y === c[i].y) c[i] = { ...c[i], y: c[0].y }; else if (q.x === c[i].x) c[i] = { ...c[i], x: c[0].x } }
    return { kind: c.length === 3 ? 'triangle' : 'polygon', pts: c }
  }
  const c = corners(stroke, Math.max(4, size * 0.055)).filter((p, i, a) => !i || dist(p, a[i - 1]) > Math.max(size * 0.07, Math.min(13, size * 0.35))).filter((p, i, a) => !i || i === a.length - 1 || turn(a[i - 1], p, a[i + 1]) > 20)
  if (c.length === 2) return { kind: 'line', pts: level(...c) }
  const lens = c.slice(1).map((p, i) => dist(p, c[i])), main = lens[0], rest = lens.slice(1)     // shaft, then a small hook: an arrow in one stroke
  if (c.length >= 4 && c.length <= 6 && rest.every(l => l < main * 0.45) && turn(c[0], c[1], c[2]) > 95) return { kind: 'arrow', pts: level(c[0], c[1]) }
  if (c.length === 3 && turn(...c) > 85) return { kind: 'tip', pts: c }
  return c.length <= 12 && c.slice(1, -1).every((p, i) => turn(c[i], p, c[i + 2]) > 30) ? { kind: 'path', pts: c } : { kind: 'curve', pts: smooth(stroke) }
}
const smooth = p => { const n = Math.max(6, Math.min(40, Math.round(p.length / 4))); return Array.from({ length: n }, (_, i) => { const k = Math.round(i * (p.length - 1) / (n - 1)), s = p.slice(Math.max(0, k - 2), k + 3); return { x: s.reduce((t, q) => t + q.x, 0) / s.length, y: s.reduce((t, q) => t + q.y, 0) / s.length } }) }

// Add a cleaned stroke to a drawing: join loose ends and turn line + tip into an arrow.
export function add(shapes, shape) {
  if (!shape) return shapes
  const near = 20
  if (shape.kind === 'tip') {
    const tip = shape.pts[1], line = [...shapes].reverse().find(s => s.kind === 'line' && s.pts.some(p => dist(p, tip) < 26))
    if (line) return shapes.map(s => s === line ? { ...s, kind: 'arrow', pts: dist(line.pts[0], tip) < dist(line.pts[1], tip) ? [line.pts[1], line.pts[0]] : line.pts } : s)
    shape = { ...shape, kind: 'path' }
  }
  if (shape.kind === 'line' || shape.kind === 'arrow' || shape.kind === 'path') {
    const ends = shapes.flatMap(s => s.pts && s.kind !== 'curve' ? s.pts : s.rx ? [{ x: s.cx - s.rx, y: s.cy }, { x: s.cx + s.rx, y: s.cy }, { x: s.cx, y: s.cy - s.ry }, { x: s.cx, y: s.cy + s.ry }] : [])
    const sides = shapes.filter(s => s.kind === 'rect' || s.kind === 'line').flatMap(s => s.pts.map((p, i) => [p, s.pts[(i + 1) % s.pts.length]]))
    const snap = p => {
      const e = ends.filter(q => dist(p, q) < near).sort((a, b) => dist(p, a) - dist(p, b))[0]; if (e) return { ...e }
      for (const [a, b] of sides) { const L = dist(a, b), t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (L * L); if (t > 0 && t < 1 && toLine(p, a, b) < near * 0.7) return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) } }
      return p
    }
    const pts = [...shape.pts], a = snap(pts[0]), z = snap(pts.at(-1)), flat = pts[0].y === pts.at(-1).y, up = pts[0].x === pts.at(-1).x
    pts[0] = a; pts[pts.length - 1] = z
    if (pts.length === 2 && flat && Math.abs(a.y - z.y) < near) (a === shape.pts[0] ? a : z).y = (a === shape.pts[0] ? z : a).y
    if (pts.length === 2 && up && Math.abs(a.x - z.x) < near) (a === shape.pts[0] ? a : z).x = (a === shape.pts[0] ? z : a).x
    if (dist(pts[0], pts.at(-1)) > 4) shape = { ...shape, pts }
  }
  return [...shapes, shape]
}

// What each shape can be asked for once it has measurements. `ask` becomes "name = value" lines, `then` the sums.
export const MEASURES = {
  rect: { ask: [['b', 'Width', '40 mm'], ['h', 'Height', '60 mm']], then: [['A = b*h', 'Area'], ['I = b*h^3/12', 'Second moment of area'], ['P = 2*b + 2*h', 'Perimeter']] },
  circle: { ask: [['r', 'Radius', '5 cm']], then: [['A = pi*r^2', 'Area'], ['C = 2*pi*r', 'Circumference']] },
  triangle: { ask: [['b', 'Base', '3 m'], ['h', 'Height', '4 m']], then: [['A = b*h/2', 'Area'], ['c = sqrt(b^2 + h^2)', 'Longest side, if it has a right angle']] },
  arrow: { ask: [['F', 'Force', '100 N'], ['theta', 'Angle', '']], then: [['F_x = F*cos(theta)', 'Sideways part'], ['F_y = F*sin(theta)', 'Upward part']] },
  line: { ask: [['L', 'Length', '4 m'], ['w', 'Load on it', '5 kN/m']], then: [['M = w*L^2/8', 'Peak bending moment, evenly loaded beam']] },
}
export const angleOf = ({ pts: [a, b] }) => (Math.round(Math.atan2(a.y - b.y, b.x - a.x) * 180 / Math.PI) + 360) % 360
