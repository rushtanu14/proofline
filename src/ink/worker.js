// Handwriting recognition off the main thread. Everything runs on the device; the files are cached after the first visit.
import * as ort from 'onnxruntime-web/wasm'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { loadReader } from './read.js'

const FILES = { encoder: 23083189, decoder: 7989871 }, got = {}
let read
async function grab(base, name) {
  const url = `${base}models/${name}.onnx`, store = await self.caches?.open('proofline-models-1').catch(() => null), hit = await store?.match(url)
  if (hit) { got[name] = FILES[name]; tell(); return new Uint8Array(await hit.arrayBuffer()) }
  const res = await fetch(url); if (!res.ok) throw new Error(`${name} ${res.status}`)
  const parts = [], reader = res.body.getReader(); got[name] = 0
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got[name] += value.length; tell() }
  const blob = new Blob(parts); store?.put(url, new Response(blob)).catch(() => {})
  return new Uint8Array(await blob.arrayBuffer())
}
const tell = () => postMessage({ progress: Math.min(0.99, Object.values(got).reduce((a, b) => a + b, 0) / Object.values(FILES).reduce((a, b) => a + b)) })

// onnxruntime starts its helper threads from this same file; they must keep their own message handler
if (!self.name?.startsWith('em-pthread')) onmessage = async ({ data }) => {
  try {
    if (data.base) {
      ort.env.wasm.wasmPaths = { wasm: new URL(wasm, self.location.href).href }
      ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1
      const [enc, dec, vocab] = await Promise.all([grab(data.base, 'encoder'), grab(data.base, 'decoder'), fetch(data.base + 'models/vocab.json').then(r => r.json())])
      read = await loadReader(ort, enc, dec, vocab, { executionProviders: ['wasm'] }); postMessage({ ready: true, threads: ort.env.wasm.numThreads })
    } else {
      const t = performance.now(), readings = []
      for (const [i, look] of data.looks.entries()) {
        readings.push(...await read(look, 4)); const sure = !i && readings[0].lp > Math.log(0.9), last = sure || i === data.looks.length - 1   // no need to look twice at clear writing
        postMessage({ id: data.id, readings, last, ms: performance.now() - t }); if (last) break
      }
    }
  } catch (e) { postMessage({ id: data.id, error: String(e?.message ?? e) }) }
}
