import test from 'node:test'
import assert from 'node:assert/strict'
import { clean, add, angleOf } from '../src/engine/shapes.js'
import { rank } from '../src/ink/rank.js'
let seed = 3; const jit = k => { seed = (seed * 48271) % 2147483647; return (seed / 2147483647 - 0.5) * 2 * k }
const walk = (pts, k = 2.5) => pts.slice(1).flatMap((b, i) => { const a = pts[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6); return Array.from({ length: n }, (_, j) => ({ x: a[0] + (b[0] - a[0]) * j / n + jit(k), y: a[1] + (b[1] - a[1]) * j / n + jit(k) })) }).concat({ x: pts.at(-1)[0], y: pts.at(-1)[1] })
const oval = (cx, cy, rx, ry, k = 2.5) => Array.from({ length: 60 }, (_, i) => { const t = i / 58 * 2 * Math.PI; return { x: cx + rx * Math.cos(t) + jit(k), y: cy + ry * Math.sin(t) + jit(k) } })
test('wobbly strokes become clean shapes', () => {
  for (let i = 0; i < 40; i++) {
    assert.equal(clean(walk([[50, 50], [253, 56], [248, 160], [47, 154], [52, 55]])).kind, 'rect'); assert.equal(clean(walk([[50, 200], [200, 204], [52, 60], [50, 196]])).kind, 'triangle')
    assert.equal(clean(oval(150, 150, 70, 66)).kind, 'circle'); assert.equal(clean(oval(150, 150, 120, 60)).kind, 'ellipse'); assert.equal(clean(walk([[20, 100], [300, 109]])).kind, 'line')
    assert.equal(clean(walk([[100, 200], [200, 100], [170, 104], [200, 100], [197, 131]], 1.5)).kind, 'arrow')
  }
  const l = clean(walk([[20, 100], [300, 109]])); assert.equal(l.pts[0].y, l.pts[1].y, 'nearly level lines go level')
})
test('a tip drawn at the end of a line makes an arrow, and ends join up', () => {
  let d = add([], clean(walk([[100, 200], [200, 100]], 1))); d = add(d, clean(walk([[178, 104], [201, 99], [196, 124]], 0.5))); assert.equal(d.length, 1); assert.equal(d[0].kind, 'arrow'); assert.ok(Math.abs(angleOf(d[0]) - 45) < 3)
  let r = add([], clean(walk([[50, 50], [253, 56], [248, 160], [47, 154], [52, 55]]))); r = add(r, clean(walk([[258, 62], [400, 120]], 1))); const c = r[0].pts[1]; assert.deepEqual(r[1].pts[0], c)
})
test('readings that make mathematical sense win', () => {
  assert.equal(rank([{ tex: '2 \\times + 3 = 7', lp: -0.4 }, { tex: '2 x + 3 = 7', lp: -1.3 }])[0].src, '2x + 3 = 7')
  assert.equal(rank([{ tex: '3 y + 1 = 4', lp: -0.9 }, { tex: '3 x + 1 = 4', lp: -1.2 }], new Set(['x']))[0].src, '3x + 1 = 4')
  assert.equal(rank([{ tex: '2 x = 1 4', lp: -0.5 }, { tex: '2 x = 8', lp: -2 }], new Set(['x']))[0].src, '2x = 14', 'a wrong step is still read as written')
})
