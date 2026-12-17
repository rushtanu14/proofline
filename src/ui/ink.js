// A drawing surface shared by the Write and Sketch pads: Apple Pencil, finger or mouse, with palm rejection, eraser and undo.
export class Ink {
  strokes = []; undone = []; live = null; erasing = false; pen = false
  constructor(canvas, { done, start, color = '#23302A', width = 3 } = {}) {
    Object.assign(this, { canvas, done, start, color, width, ctx: canvas.getContext('2d') })
    const on = (t, f) => canvas.addEventListener(t, f)
    on('pointerdown', e => {
      if (e.button > 0 && e.button !== 5 || this.live || (this.pen && e.pointerType === 'touch')) return   // once a pencil is used, palms are ignored
      if (e.pointerType === 'pen') this.pen = true
      e.preventDefault(); canvas.setPointerCapture?.(e.pointerId); this.live = { id: e.pointerId, erase: this.erasing || e.button === 5, pts: [] }; this.start?.(); this.move(e)
    })
    on('pointermove', e => { if (this.live?.id === e.pointerId) for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) this.move(c) })
    const end = e => {
      if (this.live?.id !== e.pointerId) return
      const { erase, pts } = this.live; this.live = null
      if (!erase && pts.length) { this.strokes.push(pts); this.undone = [] }
      this.draw(); this.done?.(erase ? null : pts)
    }
    on('pointerup', end); on('pointercancel', end)
    on('touchstart', e => e.preventDefault()); on('contextmenu', e => e.preventDefault())
    new ResizeObserver(() => this.fit()).observe(canvas)
  }
  fit() { const r = this.canvas.getBoundingClientRect(), k = devicePixelRatio || 1; if (!r.width) return; this.canvas.width = r.width * k; this.canvas.height = r.height * k; this.ctx.setTransform(k, 0, 0, k, 0, 0); this.draw() }
  move(e) {
    const r = this.canvas.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top, w: e.pointerType === 'pen' ? 0.55 + e.pressure * 0.9 : 1 }, { pts, erase } = this.live, q = pts.at(-1)
    if (q && Math.hypot(p.x - q.x, p.y - q.y) < 0.8) return
    pts.push(p)
    if (erase) { const n = this.strokes.length; this.strokes = this.strokes.filter(s => !s.some(a => Math.hypot(a.x - p.x, a.y - p.y) < 12)); if (this.strokes.length !== n) this.draw() } else this.path(this.ctx, pts.slice(-3), this.width)
  }
  path(ctx, pts, width) {
    ctx.strokeStyle = ctx.fillStyle = this.color; ctx.lineCap = ctx.lineJoin = 'round'
    if (pts.length < 3) { const [a, b = a] = pts; ctx.beginPath(); ctx.lineWidth = width * (a.w ?? 1); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x + 0.01, b.y); ctx.stroke(); return }
    let from = pts[0]
    for (let i = 1; i < pts.length; i++) {                 // curve through midpoints, so fast strokes stay round
      const last = i === pts.length - 1, to = last ? pts[i] : { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 }
      ctx.beginPath(); ctx.lineWidth = width * (pts[i].w ?? 1); ctx.moveTo(from.x, from.y); ctx.quadraticCurveTo(pts[i].x, pts[i].y, to.x, to.y); ctx.stroke(); from = to
    }
  }
  draw() { const { width, height } = this.canvas; this.ctx.save(); this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, width, height); this.ctx.restore(); for (const s of this.strokes) this.path(this.ctx, s, this.width) }
  undo() { if (this.strokes.length) { this.undone.push(this.strokes.pop()); this.draw(); this.done?.(null) } }
  clear() { this.strokes = []; this.draw() }
}

// Ink as the model expects it: at most 505 by 180 with thin dark strokes, a margin, then squashed to 384 by 384 grey.
// Two looks (thin and tight, bolder and looser) read noticeably better together than either alone; see bench/read.mjs.
export function looks(strokes, specs = [[2.4, 0.15], [4.4, 0.4]]) {
  const all = strokes.flat(), x0 = Math.min(...all.map(p => p.x)), y0 = Math.min(...all.map(p => p.y)), w = Math.max(12, Math.max(...all.map(p => p.x)) - x0), h = Math.max(12, Math.max(...all.map(p => p.y)) - y0), k = Math.min(505 / w, 180 / h)
  return specs.map(([thick, pad]) => {
    const b = h * k * pad + 4, big = new OffscreenCanvas(Math.ceil(w * k + 2 * b), Math.ceil(h * k + 2 * b)), c = big.getContext('2d'), small = new OffscreenCanvas(384, 384), s = small.getContext('2d', { willReadFrequently: true })
    c.fillStyle = '#fff'; c.fillRect(0, 0, big.width, big.height); c.lineCap = c.lineJoin = 'round'; c.lineWidth = thick; c.strokeStyle = '#000'
    for (const st of strokes) { c.beginPath(); st.forEach((p, i) => { const x = (p.x - x0) * k + b, y = (p.y - y0) * k + b; i ? c.lineTo(x, y) : c.moveTo(x, y) }); if (st.length === 1) c.lineTo((st[0].x - x0) * k + b + 0.1, (st[0].y - y0) * k + b); c.stroke() }
    s.imageSmoothingQuality = 'high'; s.drawImage(big, 0, 0, 384, 384)
    const d = s.getImageData(0, 0, 384, 384).data, grey = new Uint8Array(384 * 384); for (let i = 0; i < grey.length; i++) grey[i] = d[i * 4]
    return grey
  })
}
