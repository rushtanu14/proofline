// Recorder-only layer: caption band, chapter label, progress, pointer and focus ring. Injected while filming; never part of the app.
window.film = (() => {
  const css = document.createElement('style')
  css.textContent = `html{scroll-padding-bottom:116px}body{padding-bottom:110px}.paper{min-height:calc(100dvh - 206px)!important}#work{max-height:calc(100dvh - 124px)!important}#toast{bottom:112px!important}dialog:modal{margin-block:14px auto;max-height:calc(100dvh - 120px)}
  #film{position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;border:0;margin:0;padding:0;background:none;pointer-events:none;overflow:hidden;font-family:'Atkinson Hyperlegible Next Variable',system-ui,sans-serif}
  #film .band{position:absolute;left:0;right:0;bottom:0;height:92px;background:#0b2620;color:#fff;display:grid;grid-template-columns:190px 1fr;align-items:center;padding:0 34px 6px}#film .ch{font-size:19px;font-weight:650;color:#ffd95c}#film .cap{font-size:28px;font-weight:600;line-height:1.2}#film .fine{font-size:15px;font-weight:400;color:#bcd6c3;display:block;margin-top:3px}
  #film .prog{position:absolute;left:0;bottom:0;height:6px;background:#ffd95c;transition:width .4s}#film .track{position:absolute;left:0;right:0;bottom:0;height:6px;background:#24483f}
  #film .cur{position:absolute;left:0;top:0;width:30px;height:30px;filter:drop-shadow(0 1px 2px #0008)}#film .ring{position:absolute;border:4px solid #ffb800;border-radius:8px;transition:opacity .25s;opacity:0}
  #film .card{position:absolute;inset:0 0 92px;background:linear-gradient(#ffffff12 1px,transparent 1px) 0 0/100% 40px,linear-gradient(90deg,#ffffff12 1px,transparent 1px) 0 0/40px 100%,#17463d;display:none;place-content:center;color:#22302a}`
  document.head.append(css)
  const f = document.createElement('div'); f.id = 'film'; f.popover = 'manual'; f.innerHTML = '<div class="card"></div><div class="ring"></div><div class="band"><div class="ch"></div><div class="cap"></div></div><div class="track"></div><div class="prog" style="width:0"></div><svg class="cur" viewBox="0 0 30 30"></svg>'; document.body.append(f); f.showPopover()
  const $ = s => f.querySelector(s), ARROW = '<path d="M4 2l18 12-8 1.500L10 23z" fill="#fff" stroke="#111" stroke-width="1.800" stroke-linejoin="round"/>', PEN = '<g transform="translate(0 -26) rotate(0)"><path d="M1 28l3-8L22 2l5 5L9 25z" fill="#ffd95c" stroke="#111" stroke-width="1.600" stroke-linejoin="round"/><path d="M1 28l3-8 5 5z" fill="#22302a"/></g>'
  $('.cur').style.overflow = 'visible'; $('.cur').innerHTML = ARROW
  addEventListener('pointermove', e => { const pen = e.target.tagName === 'CANVAS'; if (pen !== f.pen) { f.pen = pen; $('.cur').innerHTML = pen ? PEN : ARROW } $('.cur').style.transform = `translate(${e.clientX}px,${e.clientY}px)` }, true)
  return {
    cap(ch, text, fine, part) { $('.ch').textContent = ch; $('.cap').innerHTML = text + (fine ? `<span class="fine">${fine}</span>` : ''); $(".prog").style.width = part * 100 + '%' },
    raise() { f.hidePopover(); f.showPopover() },
    ring(sel) { const r = $('.ring'), e = sel && document.querySelector(sel); if (!e) { r.style.opacity = 0; return } const b = e.getBoundingClientRect(); Object.assign(r.style, { left: b.left - 10 + 'px', top: b.top - 8 + 'px', width: b.width + 20 + 'px', height: b.height + 16 + 'px', opacity: 1 }) },
    card(html) { const c = $('.card'); c.style.display = html ? 'grid' : 'none'; c.innerHTML = html ?? ''; $('.cur').style.opacity = html ? 0 : 1 },
  }
})()
