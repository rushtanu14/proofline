const rect = (x, y, w, h, dims) => ({ kind: 'rect', pts: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], dims })
export const EXAMPLES = [
  ['Homework with a slip', ['3(x - 4) = 2x + 5', '3x - 4 = 2x + 5', 'x = 9']],
  ['Beam stress (engineering)', [{ fig: [rect(40, 20, 100, 150, { b: '40 mm', h: '60 mm' })] }, 'b = 40 mm', 'h = 60 mm', 'I = b*h^3/12', 'M = 250 N m', 'sigma = M*(h/2)/I to MPa']],
  ['Quadratic', ['2x^2 - 7x + 3 = 0']],
  ["Ohm's law, rearranged", ['V = 9 V', 'R = 330 ohm', 'V = I*R']],
  ['Two equations', ['2x + y = 7', 'x - y = 2']],
  ['Calculus', ['d/dx x^2 sin x', '', 'int x^2 from 0 to 3']],
  ['Units that clash', ['F = 12 N', 'd = 3 m', 'W = F + d']],
]
export const TRY = [['sqaure root of 144 + 5', 'Spelling and shorthand'], ['2x2 - 7x + 3 = 0', 'A quadratic, typed fast'], ['60 mph to m/s', 'Convert units'], ['d/dx x^2 sin x', 'Differentiate'], ['kinetic', 'Find a formula']]
