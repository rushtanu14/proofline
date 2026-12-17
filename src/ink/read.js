// Handwriting -> ranked LaTeX candidates. Runs the same in the browser worker and in bench/.
// `ort` is injected so the browser can use onnxruntime-web and the benchmark onnxruntime-node.
const SIZE = 384, PLANE = SIZE * SIZE, START = 2, END = 2, MAX_TOKENS = 110

export async function loadReader(ort, encoder, decoder, vocab, opts = {}) {
  const enc = await ort.InferenceSession.create(encoder, opts)
  const dec = await ort.InferenceSession.create(decoder, opts)

  // gray: SIZE*SIZE bytes, dark ink on white. Returns the `width` most likely readings with log-probabilities.
  return async function read(gray, width = 4) {
    const px = new Float32Array(3 * PLANE)
    for (let i = 0; i < PLANE; i++) px[i] = px[i + PLANE] = px[i + 2 * PLANE] = gray[i] / 127.5 - 1
    const { last_hidden_state: seen } = await enc.run({ pixel_values: new ort.Tensor('float32', px, [1, 3, SIZE, SIZE]) })
    const [, patches, dim] = seen.dims
    let beams = [{ ids: [START], lp: 0 }]; const done = []
    for (let step = 0; step < MAX_TOKENS && beams.length; step++) {
      const n = beams.length, len = beams[0].ids.length
      const ids = new BigInt64Array(n * len), ctx = new Float32Array(n * patches * dim)
      beams.forEach((b, i) => { b.ids.forEach((t, j) => { ids[i * len + j] = BigInt(t) }); ctx.set(seen.data, i * patches * dim) })
      const { logits } = await dec.run({ input_ids: new ort.Tensor('int64', ids, [n, len]), encoder_hidden_states: new ort.Tensor('float32', ctx, [n, patches, dim]) })
      const V = logits.dims[2], next = []
      beams.forEach((b, i) => {
        const row = logits.data.subarray((i * len + len - 1) * V, (i * len + len) * V)
        let max = -Infinity, sum = 0
        for (const x of row) if (x > max) max = x
        for (const x of row) sum += Math.exp(x - max)
        const floor = max + Math.log(sum)
        const top = []
        for (let t = 0; t < V; t++) if (top.length < width || row[t] > row[top.at(-1)]) { top.push(t); top.sort((a, c) => row[c] - row[a]); top.length > width && top.pop() }
        for (const t of top) next.push({ ids: [...b.ids, t], lp: b.lp + row[t] - floor })
      })
      next.sort((a, b) => b.lp - a.lp)
      beams = []
      for (const b of next.slice(0, width)) (b.ids.at(-1) === END ? done : beams).push(b)
      done.sort((a, b) => b.lp - a.lp)
      if (done.length >= width || (done.length && beams.length && beams[0].lp < done[0].lp - 4)) break
    }
    return (done.length ? done : beams).slice(0, width).map(b => ({ tex: b.ids.slice(1).filter(t => t !== END).map(t => vocab[t] ?? '').join('').trim(), lp: b.lp }))
  }
}
