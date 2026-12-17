// Accuracy of the shipped recogniser on photos of real handwriting. Usage: node bench/read.mjs <samplesDir> [limit]   (first: npm i --no-save onnxruntime-node)
import ort from 'onnxruntime-node'
import sharp from 'sharp'
import fs from 'node:fs'
import { loadReader } from '../src/ink/read.js'
import { rank } from '../src/ink/rank.js'
import { fromLatex } from '../src/engine/parse.js'
const dir = process.argv[2], labels = JSON.parse(fs.readFileSync(`${dir}/labels.json`)).slice(0, +process.argv[3] || undefined)
const M = 'public/models/', read = await loadReader(ort, M + 'encoder.onnx', M + 'decoder.onnx', JSON.parse(fs.readFileSync(M + 'vocab.json')))
export const norm = s => s.replace(/\\(left|right|displaystyle|mathrm|mathbf|operatorname|text|rm|quad|limits)(?![a-zA-Z])/g, '').replace(/\\[,;! ]/g, '')
  .replace(/\\(sin|cos|tan|log|ln|exp|lim)(?![a-z])/g, '$1').replace(/\\ast|\*/g, '\\cdot').replace(/\\(l|g)e(q|qslant)?(?![a-z])/g, '\\$1e').replace(/\\ldots|\\cdots/g, '...').replace(/[\s{}~]/g, '')
const image = async (f, thick, pad) => {
  const h = (await sharp(f).metadata()).height, b = Math.round(h * pad)
  let s = sharp(f).flatten({ background: '#fff' }).grayscale(); if (thick) s = s.dilate(thick)
  const p = await s.extend({ top: b, bottom: b, left: b, right: b, background: '#fff' }).png().toBuffer()
  return sharp(p).grayscale().resize(384, 384, { fit: 'fill', kernel: 'cubic' }).raw().toBuffer()
}
const looks = (process.env.LOOKS || '0:0.3').split(',').map(l => l.split(':').map(Number))
const file = process.env.CACHE, cache = file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : []
let top1 = 0, top3 = 0, raw = 0; const t0 = performance.now(), miss = []
for (let i = 0; i < labels.length; i++) {
  let all = cache[i]
  if (!all) { all = []; for (const [t, p] of looks) all.push(...await read(await image(`${dir}/img/${i}.jpg`, t, p), 4)); cache[i] = all }
  if (norm(all[0].tex) === norm(labels[i])) raw++
  const key = s => fromLatex(s).replace(/\s/g, '').replace(/(?<=[\da-zA-Z)])\*(?=[a-zA-Z(])/g, ''), got = rank(all).map(r => key(r.tex)), want = key(labels[i])
  if (got[0] === want) top1++; else miss.push(`${want}   ->   ${got.slice(0, 3).join('   |   ')}`)
  if (got.slice(0, 3).includes(want)) top3++
}
console.log(`looks ${looks.join(' ')}: model alone ${(100 * raw / labels.length).toFixed(0)}%, with algebra re-ranking top-1 ${top1}/${labels.length} (${(100 * top1 / labels.length).toFixed(0)}%), in top 3 ${(100 * top3 / labels.length).toFixed(0)}%, ${Math.round((performance.now() - t0) / labels.length)} ms`)
if (process.env.MISS) console.log(miss.join('\n'))
if (file) fs.writeFileSync(file, JSON.stringify(cache))
