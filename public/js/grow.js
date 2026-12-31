// Point at a card and it grows until you can read it. The big card springs out of the small one, stays out of the
// way of the card you're pointing at, and never catches the mouse, so clicking and dragging work as if it weren't there.
import { cardImg, faceUrl } from './art.js';
const clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
export class Grow {
  // `room` says how much of the screen's width is free; `dock` is the box your hand lies in.
  constructor({ room, dock, calm }) {
    this.room = room; this.dock = dock; this.calm = calm; this.el = document.createElement('div'); this.el.className = 'grow'; this.el.hidden = true; document.body.append(this.el); this.at = {};
    this.move = e => {
      if (e.pointerType !== 'mouse' || e.buttons || e.clientX === this.at.x && e.clientY === this.at.y) return; this.at = { x: e.clientX, y: e.clientY }; const t = e.target, i = t.card ? t : t.closest?.('.hc,.gc,.cth,.si,.fpic,.spc')?.querySelector('img'), img = i?.card ? i : null; if (img === this.over) return; this.over = img;
      if (img) { const hc = img.closest('.hc'); this.show(...img.card, () => { if (!img.isConnected) return null; const r = img.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: hc ? hc.offsetWidth : r.width, l: r.left, r: r.right }; }, { hand: !!hc, page: true }); } else if (this.page) this.hide();
    };
    this.stop = () => this.hide(true); addEventListener('pointermove', this.move); for (const k of ['pointerdown', 'wheel', 'keydown', 'blur']) addEventListener(k, this.stop, { capture: true, passive: true });
    this.out = () => { this.over = null; this.hide(); }; document.documentElement.addEventListener('pointerleave', this.out);
  }
  // `from` returns where the small card is on the screen just now: its middle, width and left and right edges.
  show(def, face, from, { hand, page, iid } = {}) {
    clearTimeout(this.t); if (!def) return this.hide(); this.page = page; this.t = setTimeout(() => {
      const a = from(), sw = innerWidth, sh = innerHeight; if (!a) return this.hide(true); const H = Math.min(hand ? 420 : 470, sh * (hand ? .47 : .54)), W = H * 488 / 680; if (W < a.w * 1.15) return this.hide(true); let x, y;
      if (hand) { const d = this.dock(); x = clamp(a.x, d.left + W / 2, d.right - W / 2); y = sh - 10 - H / 2; }
      else { const R = this.room(), left = a.l - 14 - W / 2, right = a.r + 14 + W / 2, okL = left - W / 2 >= 8, okR = right + W / 2 <= R - 8; x = a.x < R / 2 ? (okL ? left : okR ? right : null) : okR ? right : okL ? left : null; x ??= clamp(a.l > R - a.r ? left : right, 8 + W / 2, R - 8 - W / 2); y = clamp(a.y, 12 + H / 2, sh - 12 - H / 2); }
      const had = !this.el.hidden, i = cardImg(def, face, { eager: true }), key = this.key = {}; this.iid = iid; this.from = from; this.was = a; this.el.replaceChildren(i); Object.assign(this.el.style, { width: W + 'px', left: x - W / 2 + 'px', top: y - H / 2 + 'px' }); this.el.hidden = false;
      if (!this.calm) this.el.animate([{ transform: `translate(${a.x - x}px,${a.y - y}px) scale(${a.w / W})`, opacity: had ? .5 : .75 }, { transform: 'none', opacity: 1 }], { duration: had ? 110 : 170, easing: 'cubic-bezier(.2,.9,.3,1.12)' });
      faceUrl(def, face, false, true).then(u => { const b = new Image(); b.onload = () => { if (this.key === key) i.src = u; }; b.src = u; });
    }, this.el.hidden ? (hand ? 60 : 110) : 20);
  }
  // A short grace, so going from one card to the next doesn't blink.
  hide(now) { clearTimeout(this.t); const off = () => { this.el.hidden = true; this.iid = this.key = this.from = null; }; if (now) off(); else this.t = setTimeout(off, 70); }
  // The table moved, or the card did: let go of it.
  check() { if (this.el.hidden || !this.from) return; const a = this.from(); if (!a || Math.abs(a.x - this.was.x) + Math.abs(a.y - this.was.y) > 30) this.hide(true); }
  destroy() { clearTimeout(this.t); removeEventListener('pointermove', this.move); for (const k of ['pointerdown', 'wheel', 'keydown', 'blur']) removeEventListener(k, this.stop, { capture: true }); document.documentElement.removeEventListener('pointerleave', this.out); this.el.remove(); }
}
