// Press and hold a card and it comes up big enough to read. Keep holding and slide, and each card you pass comes up in turn.
// The big card always stands clear of the finger, and letting go puts everything back.
import { cardImg, faceUrl } from './art.js';
const clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v)), RATIO = 680 / 488;
export class Reader {
  constructor({ calm, onread } = {}) {
    this.calm = calm; this.onread = onread; this.el = document.createElement('div'); this.el.className = 'reader'; this.el.hidden = true; document.body.append(this.el);
    // Cards shown in lists, question bars, the stack and the opening hand all answer to the same gesture.
    let s = null; const pic = t => { const i = t?.closest?.('.cth,.si,.gc,.qpic,.pic,.spc')?.querySelector('img'); return i?.card ? i : null; }, stop = () => { clearTimeout(s?.t); s = null; };
    const on = this.on = [['pointerdown', e => { if (s?.up) this.hide(); stop(); if (e.pointerType === 'mouse' || e.isPrimary === false) return; const i = pic(e.target); if (!i) return; const x = e.clientX, y = e.clientY; s = { id: e.pointerId, x, y, i, t: setTimeout(() => { if (!s || !i.isConnected) return; s.up = true; this.show(...i.card, x, y); }, 260) }; }],
      ['pointermove', e => { if (!s || e.pointerId !== s.id) return; if (!s.up) { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) stop(); return; } const i = pic(document.elementFromPoint(e.clientX, e.clientY)); if (i) this.show(...i.card, e.clientX, e.clientY); }],
      ['pointerup', e => { if (!s || e.pointerId !== s.id) return; const up = s.up; stop(); if (up) { this.hide(); this.quiet = performance.now() + 350; } }], ['pointercancel', () => { if (s?.up) this.hide(); stop(); }],
      ['click', e => { if (performance.now() < (this.quiet || 0)) { this.quiet = 0; e.stopPropagation(); e.preventDefault(); } }], ['contextmenu', e => { if (s) e.preventDefault(); }], ['touchmove', e => { if (s?.up && e.cancelable) e.preventDefault(); }]];
    for (const [k, f] of on) document.addEventListener(k, f, { capture: true, passive: k === 'touchmove' ? false : undefined });
  }
  get open() { return !this.el.hidden; }
  // x and y are the finger. `floor` is the top of the hand, when it's the hand being read.
  show(def, face, x, y, floor) {
    if (!def) return; const sw = innerWidth, sh = innerHeight, key = def.id + ':' + (face || 0), was = this.key, first = this.el.hidden; let H, W, l, t;
    if (sw > 640) { H = Math.min(sh - 16, 560); W = H / RATIO; const gap = 54; l = x < sw / 2 ? x + gap : x - gap - W; t = clamp(floor ? 8 : y - H / 2, 8, sh - H - 8); }
    else { const up = floor ? floor - 20 : Math.max(y - 56, sh - y - 56) - 8; H = clamp(up, Math.min(320, sh - 16), Math.min(sw * .88 * RATIO, 560)); W = H / RATIO; l = x - W / 2; t = floor ? floor - 12 - H : y - 56 >= sh - y - 56 ? y - 56 - H : y + 56; t = clamp(t, 8, sh - H - 8); }
    l = clamp(l, 8, sw - W - 8); Object.assign(this.el.style, { width: W + 'px', left: l + 'px', top: t + 'px' }); if (key === was && !first) return; const way = first || this.x == null ? 0 : Math.sign(x - this.x); this.x = x; this.key = key;
    const i = cardImg(def, face || 0, { eager: true }); this.el.replaceChildren(i); this.el.hidden = false; try { navigator.vibrate?.(7); } catch { /* not on this device */ }
    if (!this.calm) this.el.animate([first ? { transform: 'translateY(40px) scale(.62)', opacity: .3 } : { transform: `translateX(${way * 26}px) scale(.965)`, opacity: .55 }, { transform: 'none', opacity: 1 }], { duration: first ? 150 : 95, easing: 'cubic-bezier(.2,.9,.3,1.1)' });
    faceUrl(def, face || 0, false, true).then(u => { const b = new Image(); b.onload = () => { if (this.key === key) i.src = u; }; b.src = u; }).catch(() => {}); this.onread?.();
  }
  // Fetch the sharp pictures ahead of the finger.
  warm(list) { for (const [d, f] of list) if (d) faceUrl(d, f || 0, false, true).then(u => { new Image().src = u; }).catch(() => {}); }
  hide() { this.el.hidden = true; this.key = this.x = null; }
  destroy() { for (const [k, f] of this.on) document.removeEventListener(k, f, { capture: true }); this.el.remove(); }
}
