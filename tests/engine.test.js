import test from 'node:test'
import assert from 'node:assert/strict'
import { parseLine, fromLatex } from '../src/engine/parse.js'
import { readSheet, suggest } from '../src/engine/sheet.js'
import { solve } from '../src/engine/solve.js'
import { roots } from '../src/engine/check.js'
import { txt, value, vars, near } from '../src/engine/math.js'

const read = (...l) => readSheet(l), last = (...l) => read(...l).at(-1)
const plain = s => { const p = parseLine(s); return (p.sides ?? p.values ?? [p.body]).map(txt).join(' = ') }

test('shorthand, spelling and symbols become maths', () => {
  for (const [from, to] of [
    ['two x plus three equals seven', '2x + 3 = 7'], ['x2 + 5x', 'x^2 + 5x'], ['sqaure root of 16', 'sqrt(16)'], ['x squared minus 9', 'x^2 - 9'],
    ['sinx + cos 2x', 'sin(x) + cos(2x)'], ['sin^2 x', 'sin(x)^2'], ['2(x+3 = 14', '2(x + 3) = 14'], ['3×4÷2', '3 * 4/2'], ['x²−1', 'x^2 - 1'],
    ['half of 10', '0.5 * 10'], ['V = IR', 'V = I*R'], ['|x| = 3', 'abs(x) = 3'], ['x = ±4', '0 + 4 = 0 - 4'], ['1,200 + 5', '1200 + 5'], ['v0 + a t', 'v_0 + a*t'],
  ]) assert.equal(plain(from), to, from)
  assert.deepEqual(parseLine('sqaure root of 16').fixes[0], { from: 'sqaure', to: 'square', why: 'Spelling' })
})
test('LaTeX from the handwriting model is understood', () => {
  for (const [from, to] of [['\\frac { 1 } { 2 } m v ^ { 2 }', '1/2 m*v^2'], ['2 x + 3 = 1 1', '2x + 3 = 11'], ['\\sqrt { x + 1 } = 3', 'sqrt(x + 1) = 3'], ['x ^ { 2 } - 4 \\times 3', 'x^2 - 4 * 3'], ['\\left( x + 3 \\right) ^ { 2 }', '(x + 3)^2']]) assert.equal(plain(fromLatex(from)), to, from)
  const p = parseLine(fromLatex('\\int _ { 0 } ^ { 3 } x ^ { 2 } d x')); assert.equal(p.type, 'int'); assert.equal(value(p.b), 3)
})
test('notes stay notes, unfinished lines stay quiet', () => {
  assert.equal(parseLine('remember to check the units').type, 'text'); assert.equal(parseLine('# Problem 4').type, 'text')
  assert.ok(parseLine('3x + ').incomplete); assert.equal(parseLine('x + 3)').type, 'bad')
})
test('equations solve exactly', () => {
  for (const [q, want] of [['3x + 5 = 20', [5]], ['5x - 3 = 2x + 9', [4]], ['2x^2 - 7x + 3 = 0', [0.5, 3]], ['x^2 - 4x + 1 = 0', [2 - 3 ** .5, 2 + 3 ** .5]], ['x^3 - 6x^2 + 11x - 6 = 0', [1, 2, 3]], ['1/x + 1/(x+1) = 3/2', [-2 / 3, 1]], ['sqrt(x+1) = x - 1', [3]], ['2^x = 32', [5]], ['e^(2x) = 5', [Math.log(5) / 2]], ['abs(x-2) = 5', [-3, 7]], ['cos(x) = x', [0.7390851332]], ['x^2 = 2x', [0, 2]], ['x(x-4) = 0', [0, 4]]]) {
    const got = last(q).result.values; assert.equal(got.length, want.length, q); want.forEach((w, i) => assert.ok(near(got[i], w), `${q}: ${got}`))
  }
  assert.match(last('sqrt(x+1) = -3').answer, /no solution/); assert.match(last('2x + 3 = 2x + 5').answer, /no solution/); assert.match(last('x^2 + 2x + 5 = 0').answer, /2i/)
  assert.equal(last('4 - 2x < 10').answer, 'x > -3')
})
test('systems, arithmetic, fractions, calculus', () => {
  assert.deepEqual(last('x + y = 10', '2x - y = 5').result.values, [5, 5]); assert.deepEqual(last('x + y + z = 6', '2x - y + z = 3', 'x + 2y - z = 2').result.values, [1, 2, 3])
  assert.equal(last('1/3 + 1/4 =').ghost, '7/12'); assert.equal(last('3 + 4*2^2 =').ghost, '19'); assert.equal(last('15% of 80 =').ghost, '12')
  assert.equal(last('d/dx x^3 + 2x').answer, '= 3x^{2} + 2'); assert.equal(last('integral of x^2 from 0 to 3').answer, '= 9'); assert.ok(last('int x sin x dx').result.unsupported)
})
test('units carry through, convert and clash', () => {
  assert.equal(last('m = 5 kg', 'a = 3 m/s^2', 'F = m*a').result.src, 'F = 15 N'); assert.equal(last('V = 12 V', 'R = 220 ohm', 'V = I*R').result.src, 'I = 54.545 mA')
  assert.equal(last('b = 40 mm', 'h = 60 mm', 'I = b*h^3/12').result.src, 'I = 720000 mm^4'); assert.equal(last('F = 10 kN', 'A = 50 mm^2', 'sigma = F/A').result.src, 'sigma = 200 MPa')
  assert.equal(last('5 miles to km').result.fill, '8.0467 km'); assert.equal(last('a = 2 m', 'b = 30 cm', 'A = a*b').result.src, 'A = 0.6 m^2')
  assert.match(last('5 kg + 3 m').issue.text, /can't add mass and length/)
  const wrong = last('m = 5 kg', 'a = 3 m/s^2', 'F = m/a'); assert.equal(wrong.mark, 'wrong'); assert.equal(wrong.fix, 'F = m*a')
})
test('the checker names the slip and repairs that line', () => {
  for (const [a, b, why, fix] of [
    ['2x + 3 = 11', '2x = 14', /subtract it from both sides/, '2x = 8'], ['3(x+2) = 21', '3x + 2 = 21', /everything in the bracket/, '3x + 6 = 21'], ['5x = 20', 'x = 15', /dividing, not subtracting/, 'x = 4'],
    ['5x = 20', 'x = 100', /instead of multiplying/, 'x = 4'], ['10 - 2(x - 3) = 4', '10 - 2x - 6 = 4', /every sign inside flips/, '10 - 2x + 6 = 4'], ['x^2 = 49', 'x = 7', /positive and a negative/, 'x = -7 or x = 7'],
    ['(x+3)^2 = 25', 'x^2 + 9 = 25', /middle term/, 'x^2 + 6x + 9 = 25'], ['4x - 7 = 9', '4x = 2', /add it to both sides/, '4x = 16'],
  ]) { const r = last(a, b); assert.ok(['wrong', 'partial'].includes(r.mark), b); assert.match(r.issue.why, why, b); assert.equal(r.fix, fix, b); assert.equal(last(a, r.fix).mark, 'ok', `fix for ${b}`) }
  assert.equal(last('(x+3)^2', '= x^2 + 9').fix, '= x^2 + 6x + 9'); assert.equal(last('12*7 = 85').fix, '12 * 7 = 84')
  assert.deepEqual(read('2x + 3 = 11', '2x = 14', 'x = 7').map(r => r.mark), [undefined, 'wrong', 'carried']); assert.equal(last('4x - 7 = 9', '4x = 16', 'x = 4').final, true)
  assert.equal(last('2x = 4', '', 'x = 9').mark, undefined, 'a blank line starts a new problem')
})
test('suggestions', () => {
  assert.equal(suggest('ohm', null, [])[0].insert, 'V = I*R'); assert.equal(suggest('F =', null, [])[0].insert, 'F = m*a')
  assert.equal(suggest('', null, read('3x + 5 = 20'))[0].insert, '3x = 15'); assert.equal(suggest('12*7 =', last('12*7 ='), [])[0].insert, '12*7 = 84')
  assert.equal(suggest('', null, read('3x + 5 = 20', '3x = 9')).length, 0, 'no next step from a wrong line')
})

// Every step the solver writes must parse, keep the same answers, and be accepted by the checker.
test('property: 600 random problems, every step survives the checker', () => {
  let seed = 7; const rnd = (a, b) => { seed = (seed * 48271) % 2147483647; return a + seed % (b - a + 1) }, nz = (a, b) => rnd(a, b) || 1, s = n => n < 0 ? `- ${-n}` : `+ ${n}`
  const make = [() => `${nz(-9, 9)}x ${s(rnd(-9, 9))} = ${rnd(-20, 20)}`, () => `${nz(-9, 9)}x ${s(nz(-9, 9))} = ${nz(-5, 5)}x ${s(nz(-9, 9))}`, () => `${nz(2, 6)}(x ${s(nz(-9, 9))}) = ${rnd(-20, 20)}`, () => `x^2 ${s(nz(-9, 9))}x ${s(nz(-9, 9))} = 0`, () => `${nz(2, 5)}x^2 ${s(nz(-9, 9))}x ${s(nz(-9, 9))} = ${rnd(-5, 5)}`, () => `(x ${s(nz(-6, 6))})^2 = ${rnd(0, 30)}`, () => `x/${rnd(2, 9)} ${s(nz(-9, 9))} = ${rnd(-9, 9)}`]
  let steps = 0
  for (let i = 0; i < 600; i++) {
    const q = make[i % make.length](), p = parseLine(q), r = solve(p.sides[0], '=', p.sides[1], 'x')
    for (const x of r.values) assert.ok(near(value(p.sides[0], { x }), value(p.sides[1], { x })), `${q} at ${x}`)
    if (r.fixed || r.none) continue
    for (const st of r.steps) if (st.src) { const t = parseLine(st.src); assert.ok(['rel', 'roots', 'cases'].includes(t.type), `${q}: ${st.src}`); const got = roots(t, "x"); assert.ok(Array.isArray(got), `${q}: "${st.src}" unreadable, ${t.type} ${JSON.stringify(got)}`); assert.ok(got.length === r.values.length && got.every(a => r.values.some(b => near(a, b))), `${q}: ${st.src} gives ${got}, wanted ${r.values}`); steps++ }
  }
  assert.ok(steps > 1000, `${steps} steps`)
})
test('answers to simultaneous equations are checked', () => {
  assert.equal(last('x + y = 10', '2x - y = 5', 'x = 5, y = 5').mark, 'ok'); assert.equal(last('x + y = 10', '2x - y = 5', 'x = 4').fix, 'x = 5')
  assert.equal(last('(x-4)^2 = 9', 'x - 4 = 3 or x - 4 = -3', 'x = 7 or x = 1').mark, 'ok')
})
test('a real beam calculation, end to end', () => {
  const r = readSheet(['b = 40 mm', 'h = 60 mm', 'I = b*h^3/12', 'M = 250 N m', 'sigma = M*(h/2)/I to MPa'])
  assert.match(r[2].result.steps[0].tex, /\\left\(60\\,\\text{mm}\\right\)\^\{3\}/, 'the whole measurement is cubed, not just its unit')
  assert.equal(r[2].result.src, 'I = 720000 mm^4'); assert.equal(r[4].result.src, 'sigma = 10.417 MPa'); assert.ok(r.every(x => x.mark !== 'wrong'))
})
test('answers a student would trip over', () => {
  const one = s => readSheet([s])[0]
  assert.match(one('12/0').result.unsupported, /divided by zero/); assert.equal(one('5!').answer, '= 120'); assert.equal(one('cos(pi/3)').answer, '= 0.5')
  assert.equal(one('sin 30').fix, 'sin(30 deg)'); assert.equal(one('sin(30 deg)').answer, '= 0.5'); assert.equal(one('sin(30 deg)').issue, undefined)
  assert.equal(one('hello').kind, 'text'); assert.match(one('10 choose 3').issue.text, /choose/); assert.ok(one('f(x) = x^2 + 1').graph); assert.equal(one('1.5e3 * 2').answer, '= 3000')
  assert.equal(one('d/dx ln(x)/x').answer, '= \\frac{1 - \\ln\\left(x\\right)}{x^{2}}')
})
