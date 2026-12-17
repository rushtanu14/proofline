// Taking a sheet elsewhere: Google Docs (pictures with descriptions) and LaTeX.
import { picture, raster, speak, esc } from './tex.js'
import { figure } from './figure.js'
const img = (p, alt) => `<img src="${p.url}" width="${p.w}" height="${p.h}" alt="${esc(alt)}">`
const inline = async s => (await Promise.all(String(s ?? '').split('$').map(async (t, i) => i % 2 ? img(await picture(t, { size: 15 }), speak('$' + t + '$')) : esc(t)))).join('')

export async function sheetHtml(title, lines, reads, steps) {
  let h = `<h2>${esc(title)}</h2>`
  for (const [i, l] of lines.entries()) {
    const r = reads[i]
    if (typeof l === 'object') { const f = figure(l.fig); h += `<p>${img(await raster(f.svg, f.w, f.h, 3), f.alt)}</p>`; continue }
    if (r.kind === 'blank') { h += '<p><br></p>'; continue }
    if (!r.tex) { h += `<p>${esc(r.text ?? l)}</p>`; continue }
    const join = r.answer && (r.kind !== 'equation' || r.value) ? `${r.tex} ${r.answer}` : r.tex
    h += `<p>${img(await picture(join, { color: '#1F4FA3' }), speak('$' + join + '$'))}</p>`
    if (r.issue && !r.issue.soft) h += `<p style="color:#b3261e">${await inline(r.issue.text)} ${await inline(r.issue.why)}</p>`
    if (steps && r.result?.steps?.length && !r.mark) { h += '<ol>'; for (const s of r.result.steps) h += `<li>${await inline(s.title)}. <span style="color:#555">${await inline(s.why)}</span>${s.tex ? `<br>${img(await picture(s.tex), speak('$' + s.tex + '$'))}` : ''}</li>`; h += '</ol>' }
  }
  return h
}
export function copyForDocs(...a) {                         // the promise goes inside ClipboardItem so Safari keeps the click's permission
  const html = sheetHtml(...a).then(h => new Blob([h], { type: 'text/html' })), plain = new Blob([a[1].filter(l => typeof l === 'string').join('\n')], { type: 'text/plain' })
  return navigator.clipboard.write([new ClipboardItem({ 'text/html': html, 'text/plain': plain })])
}
export const toLatex = (lines, reads) => lines.map((l, i) => typeof l === 'object' ? '% sketch' : reads[i].tex ? `\\[ ${reads[i].tex} \\]` : l ? reads[i].text ?? l : '').join('\n')
