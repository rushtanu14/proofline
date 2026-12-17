// Two jobs: keep Proofline working offline, and send the headers that let the handwriting reader use several CPU threads.
const CACHE = 'proofline-app-1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
const isolate = r => { if (!r || r.status === 0 || r.type === 'opaque') return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }) }
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url); if (e.request.method !== 'GET' || url.origin !== location.origin) return
  const fixed = /\/assets\//.test(url.pathname)            // these names change whenever the file does, so a saved copy is always right
  e.respondWith((async () => {
    const store = await caches.open(CACHE), hit = await store.match(e.request, { ignoreSearch: true })
    if (fixed && hit) return isolate(hit)
    try { const res = await fetch(e.request); if (res.ok && res.status === 200 && !/\.onnx$/.test(url.pathname)) e.waitUntil(store.put(e.request, res.clone())); return isolate(res) } catch (x) { if (hit) return isolate(hit); throw x }
  })())
})
