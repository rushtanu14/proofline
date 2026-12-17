// LaTeX to SVG (crisp at any size, and easy to turn into a picture for Google Docs), with MathML alongside for screen readers.
import { mathjax } from 'mathjax-full/js/mathjax.js'
import { TeX } from 'mathjax-full/js/input/tex.js'
import { SVG } from 'mathjax-full/js/output/svg.js'
import { browserAdaptor } from 'mathjax-full/js/adaptors/browserAdaptor.js'
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js'
import { SerializedMmlVisitor } from 'mathjax-full/js/core/MmlTree/SerializedMmlVisitor.js'
import { STATE } from 'mathjax-full/js/core/MathItem.js'
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js'

const adaptor = browserAdaptor(); RegisterHTMLHandler(adaptor)
const doc = mathjax.document(document, { InputJax: new TeX({ packages: ['base', 'ams'] }), OutputJax: new SVG({ fontCache: 'none' }) })
const mml = new SerializedMmlVisitor(), cache = new Map()

export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
export function math(tex, display = true) {
  const key = display + tex; if (cache.has(key)) return cache.get(key)
  let html
  try {
    const svg = adaptor.innerHTML(doc.convert(tex, { display })).replace('<svg', '<svg aria-hidden="true" focusable="false"')
    html = `<span class="math">${svg}<span class="sr">${mml.visitTree(doc.convert(tex, { display, end: STATE.CONVERT }))}</span></span>`
  } catch { html = `<span class="math">${esc(tex)}</span>` }
  cache.set(key, html); return html
}
// Plain words with $math$ inside.
export const prose = s => String(s ?? '').split('$').map((t, i) => i % 2 ? math(t, false) : esc(t)).join('')

const WORDS = { cdot: 'times', times: 'times', le: 'is at most', ge: 'is at least', lt: 'is less than', gt: 'is more than', pm: 'plus or minus', approx: 'is about', infty: 'infinity', Omega: 'ohms', to: 'to', int: 'the integral of', quad: ', ', circ: 'degrees' }
const UNITS = { mm: 'millimeters', cm: 'centimeters', m: 'meters', km: 'kilometers', in: 'inches', ft: 'feet', mi: 'miles', kg: 'kilograms', g: 'grams', s: 'seconds', min: 'minutes', h: 'hours', N: 'newtons', kN: 'kilonewtons', Pa: 'pascals', kPa: 'kilopascals', MPa: 'megapascals', GPa: 'gigapascals', J: 'joules', kJ: 'kilojoules', W: 'watts', kW: 'kilowatts', V: 'volts', mV: 'millivolts', A: 'amps', mA: 'milliamps', Hz: 'hertz', C: 'coulombs', or: 'or' }
export function speak(s) {                                 // the same content, as a person would read it out
  const tex = t => {
    const inner = '((?:[^{}]|{(?:[^{}]|{[^{}]*})*})*)'
    t = t.replace(/{,}/g, '').replace(/\\begin{aligned}|\\end{aligned}|&|\\left|\\right|\\displaystyle/g, ' ').replace(/\\\\/g, ', and ').replace(/\\[,;! ]/g, ' ')
    for (let i = 0; i < 4; i++) t = t.replace(/\\frac{d}{d([a-z])}/g, 'the derivative of ').replace(new RegExp(`\\\\frac{${inner}}{${inner}}`, 'g'), ' $1 over $2 ').replace(new RegExp(`\\\\sqrt{${inner}}`, 'g'), ' the square root of $1 ').replace(new RegExp(`(/?)\\\\(?:text|operatorname){${inner}}`, 'g'), (_, per, w) => `${per ? ' per' : ''} ${per ? (UNITS[w] ?? w).replace(/s$/, '') : UNITS[w] ?? w} `)
    return t.replace(/\^{?2}?(?!\d)/g, ' squared ').replace(/\^{?3}?(?!\d)/g, ' cubed ').replace(/\^{([^{}]*)}/g, ' to the power $1 ').replace(/_{?(\w+)}?/g, ' $1 ')
      .replace(/\\([a-zA-Z]+)/g, (_, w) => ` ${WORDS[w] ?? w} `).replace(/=/g, ' equals ').replace(/\+/g, ' plus ').replace(/-/g, ' minus ').replace(/</g, ' is less than ').replace(/>/g, ' is more than ').replace(/[{}]/g, ' ')
      .replace(/(\d)([a-z])/gi, '$1 $2').replace(/\b([a-z])([a-z])\b/g, (m, a, b) => /^(is|at|of|to|or|as|by|in|ln)$/.test(m) ? m : `${a} ${b}`).replace(/\(/g, ', open bracket ').replace(/\)/g, ' close bracket ')
  }
  return String(s ?? '').split('$').map((t, i) => i % 2 ? tex(t) : t).join(' ').replace(/\s+/g, ' ').replace(/newtons(?= (?:milli|centi|kilo)?meters)/g, 'newton').replace(/ ,/g, ',').trim()
}

// A typeset line as a PNG, for pasting into documents. Returns { blob, url, w, h } with w and h in CSS pixels.
export async function picture(tex, { size = 18, color = '#111111', scale = 4 } = {}) {
  const svg = new DOMParser().parseFromString(adaptor.innerHTML(doc.convert(tex, { display: true })), 'text/html').querySelector('svg')
  const ex = size * 0.442, w = parseFloat(svg.getAttribute('width')) * ex + 2, h = parseFloat(svg.getAttribute('height')) * ex + 4
  svg.setAttribute('width', w * scale); svg.setAttribute('height', h * scale); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.style.color = color
  return raster(new XMLSerializer().serializeToString(svg), w, h, scale)
}
export async function raster(svg, w, h, scale = 4) {
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode()
  const c = Object.assign(document.createElement('canvas'), { width: Math.ceil(w * scale), height: Math.ceil(h * scale) }); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  return { url: c.toDataURL('image/png'), w: Math.round(w), h: Math.round(h) }
}
