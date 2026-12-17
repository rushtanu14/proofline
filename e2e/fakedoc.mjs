// A small stand-in for a Google Doc, so the real Code.gs and the real sidebar can run together without a Google account.
import fs from 'node:fs'
export async function fakeDoc(page, url, lines, html = '<div id="app"></div>') {
  await page.route('**/fake-doc', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html><head><meta charset="utf-8"></head><body>${html}</body></html>` })); await page.goto(url + 'fake-doc')
  await page.evaluate(([gs, lines]) => {
    const T = { PARAGRAPH: 'P', LIST_ITEM: 'L', INLINE_IMAGE: 'I', BODY_SECTION: 'B', TEXT: 'T' }, whole = n => { if (!Number.isInteger(n)) throw Error('sizes must be whole numbers'); return n }
    const image = () => ({ getType: () => T.INLINE_IMAGE, asInlineImage() { return this }, setWidth(w) { this.w = whole(w) }, setHeight(h) { this.h = whole(h) }, setAltDescription(a) { this.alt = a }, setAltTitle(t) { this.title = t }, getAltTitle() { return this.title } })
    const para = t => ({ kids: [], text: t, getType: () => T.PARAGRAPH, getParent: () => body, getText() { return this.text }, getNumChildren() { return this.kids.length }, getChild(i) { return this.kids[i] }, clear() { this.text = ''; this.kids = [] }, appendText(t) { this.text += t }, appendInlineImage(x) { const i = image(); i.bytes = x.bytes; this.kids.push(i); return i } })
    const body = { getType: () => T.BODY_SECTION, kids: lines.map(para), getNumChildren() { return this.kids.length }, getChild(i) { return this.kids[i] }, getChildIndex(k) { return this.kids.indexOf(k) }, insertParagraph(i, t) { const q = para(t); this.kids.splice(i, 0, q); return q } }
    window.body_ = body; window.DocumentApp = { ElementType: T, getActiveDocument: () => ({ getBody: () => body, getSelection: () => null }) }; window.Utilities = { base64Decode: s => atob(s), newBlob: bytes => ({ bytes }) }
    const s = document.createElement('script'); s.textContent = gs; document.body.append(s)
    const runner = (ok, no) => new Proxy({}, { get: (_, n) => n === 'withSuccessHandler' ? f => runner(f, no) : n === 'withFailureHandler' ? f => runner(ok, f) : (...a) => setTimeout(() => { try { const r = window[n](...structuredClone(a)); window.onDoc?.(); ok(structuredClone(r)) } catch (e) { no(e) } }) })
    window.google = { script: { run: runner() } }
  }, [fs.readFileSync(new URL('../public/addon/Code.gs', import.meta.url), 'utf8'), lines])
}
