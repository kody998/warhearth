// Fitting a picture into a playmat, a card back or a portrait: drag it, pinch or scroll to size it, turn it. What you see is what you get.
import { h, btn, ibtn, sheet, toast } from './ui.js';
import { KINDS } from './pics.js';
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const canvas = (w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; return c; };
// Opens a picture from this device. Very large photos are brought down first, so dragging stays smooth.
export async function open(file) {
  if (!file) return null; if (file.size > 60e6) throw new Error('That picture is too large. Try a smaller one.'); const u = URL.createObjectURL(file);
  try { const i = await new Promise((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => no(new Error('That file isn’t a picture I can open. Try a JPG or PNG.')); m.src = u; }), w = i.naturalWidth || 1200, H = i.naturalHeight || 800, k = Math.min(1, 2400 / Math.max(w, H)); if (Math.min(w, H) < 40) throw new Error('That picture is too small.'); const c = canvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(H * k))), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#120a05'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(u); }
}
// Where the picture sits in a frame of w by h. x and y move its middle, in frame widths. z is its size: 1 just covers the frame.
export const size = (src, w, hh, s) => { const [a, b] = s.r % 2 ? [src.height, src.width] : [src.width, src.height], k = Math.max(w / a, hh / b) * s.z; return { w: a * k, h: b * k, k }; };
export const whole = (src, w, hh, r) => { const [a, b] = r % 2 ? [src.height, src.width] : [src.width, src.height]; return Math.min(w / a, hh / b) / Math.max(w / a, hh / b); };
// Keeps the frame full where it can be, and the whole picture inside where it can't.
export function settle(src, w, hh, s) { const d = size(src, w, hh, s), mx = Math.abs(d.w - w) / 2 / w, my = Math.abs(d.h - hh) / 2 / w; s.x = Math.max(-mx, Math.min(mx, s.x)); s.y = Math.max(-my, Math.min(my, s.y)); return s; }
function put(g, src, w, hh, s) { const d = size(src, w, hh, s); g.save(); g.translate(w / 2 + s.x * w, hh / 2 + s.y * w); g.rotate(s.r * Math.PI / 2); g.scale(d.k, d.k); g.drawImage(src, -src.width / 2, -src.height / 2); g.restore(); }
// A picture that doesn't fill the frame gets a soft, dark copy of itself behind it.
function behind(src) { const c = canvas(28, 28), g = c.getContext('2d'); g.drawImage(src, 0, 0, 28, 28); g.fillStyle = '#0a060766'; g.fillRect(0, 0, 28, 28); return c; }
export function paint(g, src, w, hh, s, soft, { gold } = {}) {
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; const d = size(src, w, hh, s); if (d.w < w - .5 || d.h < hh - .5) { g.fillStyle = '#120a05'; g.fillRect(0, 0, w, hh); g.save(); g.translate(w / 2, hh / 2); g.rotate(s.r * Math.PI / 2); const m = Math.max(w, hh) * 1.25; g.drawImage(soft, -m / 2, -m / 2, m, m); g.restore(); } put(g, src, w, hh, s);
  if (gold) { const b = w * .034, ln = (i, t, c) => { g.strokeStyle = c; g.lineWidth = t; g.beginPath(); g.roundRect ? g.roundRect(i, i, w - 2 * i, hh - 2 * i, w * .035) : g.rect(i, i, w - 2 * i, hh - 2 * i); g.stroke(); }; ln(b / 2, b, '#0d0b0a'); ln(b, w * .011, '#d8b063'); ln(b * 1.42, w * .003, '#f3dc9c'); }
}
const COPY = { mat: ['Your playmat', 'Use this mat'], sleeve: ['Your card back', 'Use this card back'], face: ['Your photo', 'Use this photo'] };
// Resolves with the finished picture as a data address, or null if they changed their mind.
export function crop(src, kind) {
  const { w: OW, h: OH, most } = KINDS[kind], A = OW / OH, s = { x: 0, y: 0, z: 1, r: 0 }, soft = behind(src), BIG = 5; let gold = false, out = null, W = 0, H = 0, F, raf = 0;
  return new Promise(done => {
    const cv = h('canvas.cropc', { tabIndex: 0, role: 'img', 'aria-label': 'Your picture in its frame. Drag to move it. Arrow keys move it, plus and minus change its size.' }), stage = h('div.crops', { class: 'k-' + kind }, cv), low = () => Math.min(1, whole(src, OW, OH, s.r)), at = () => Math.log(s.z / low()) / Math.log(BIG / low());
    const zoom = h('input', { type: 'range', id: 'crop-zoom', min: 0, max: 1000, 'aria-label': 'Size', oninput: () => { size2(low() * (BIG / low()) ** (zoom.value / 1000)); } }), fit = btn('Whole picture', null, () => glide(s.z > .999 && low() < .995 ? low() : 1), 'quiet small'), turn = btn('Turn', 'redo', () => { s.r = (s.r + 1) % 4; [s.x, s.y] = [-s.y, s.x]; s.z = Math.max(low(), Math.min(BIG, s.z)); draw(); }, 'quiet small'), edge = kind === 'sleeve' && btn('Gold frame', 'star', () => { gold = !gold; edge.classList.toggle('on', gold); edge.setAttribute('aria-pressed', String(gold)); draw(); }, 'quiet small', { 'aria-pressed': 'false' });
    // Grows or shrinks around a point of the frame, so what's under your fingers stays there.
    const size2 = (z, px = 0, py = 0) => { z = Math.max(low(), Math.min(BIG, z)); const k = z / s.z; s.x = px - (px - s.x) * k; s.y = py - (py - s.y) * k; s.z = z; draw(); };
    const glide = z => { const a = s.z, t0 = performance.now(); if (calm.matches) return size2(z); const f = t => { if (!cv.isConnected) return; const p = Math.min(1, (t - t0) / 220), e = 1 - (1 - p) ** 3; size2(a * (z / a) ** e); if (p < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); };
    const draw = () => { settle(src, OW, OH, s); zoom.value = Math.round(at() * 1000); fit.hidden = low() > .995; fit.lastChild.textContent = s.z > .999 ? 'Whole picture' : 'Fill the frame'; raf ||= requestAnimationFrame(() => { raf = 0; show(); }); };
    function show() {
      const g = cv.getContext('2d'), q = cv.width / W; g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, W, H); if (!F) return; const shape = () => { g.beginPath(); kind === 'face' ? g.arc(F.x + F.w / 2, F.y + F.h / 2, F.w / 2, 0, 7) : g.roundRect ? g.roundRect(F.x, F.y, F.w, F.h, kind === 'sleeve' ? F.w * .048 : 8) : g.rect(F.x, F.y, F.w, F.h); };
      g.save(); g.translate(F.x, F.y); g.globalAlpha = .26; put(g, src, F.w, F.h, s); g.restore(); g.save(); shape(); g.clip(); g.translate(F.x, F.y); paint(g, src, F.w, F.h, s, soft, { gold }); g.restore(); shape(); g.lineWidth = 5; g.strokeStyle = '#120a05'; g.stroke(); shape(); g.lineWidth = 2.5; g.strokeStyle = '#d8b063'; g.stroke();
    }
    const lay = () => { const r = stage.getBoundingClientRect(); if (!r.width) return; W = r.width; H = r.height; const q = Math.min(3, devicePixelRatio || 1), m = 18; cv.width = Math.round(W * q); cv.height = Math.round(H * q); const w = Math.min(W - m * 2, (H - m * 2) * A); F = { w, h: w / A, x: (W - w) / 2, y: (H - w / A) / 2 }; show(); };
    // One finger moves it, two size it and move it together.
    const P = new Map(); let gap = 0, mid = null, tap = 0; const where = () => { const l = [...P.values()], n = l.length, x = l.reduce((a, p) => a + p.x, 0) / n, y = l.reduce((a, p) => a + p.y, 0) / n; return { x, y, d: n > 1 ? Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0 }; }, frame = (x, y) => { const r = cv.getBoundingClientRect(); return [(x - r.left - F.x - F.w / 2) / F.w, (y - r.top - F.y - F.h / 2) / F.w]; };
    const anchor = () => { if (!P.size) { mid = null; return; } const m = where(); mid = m; gap = m.d; };
    cv.addEventListener('pointerdown', e => { if (!F) return; try { cv.setPointerCapture(e.pointerId); } catch { /* a made-up touch */ } P.set(e.pointerId, { x: e.clientX, y: e.clientY }); anchor(); if (P.size === 1) { if (e.timeStamp - tap < 300) { glide(s.z > .999 ? (s.z > 1.02 ? 1 : 2) : 1); tap = 0; } else tap = e.timeStamp; } else tap = 0; });
    cv.addEventListener('pointermove', e => { const p = P.get(e.pointerId); if (!p || !mid) return; if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 3) tap = 0; p.x = e.clientX; p.y = e.clientY; const m = where(); s.x += (m.x - mid.x) / F.w; s.y += (m.y - mid.y) / F.w; if (gap && m.d) size2(s.z * m.d / gap, ...frame(m.x, m.y)); mid = m; gap = m.d; draw(); });
    for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, e => { P.delete(e.pointerId); anchor(); }); cv.addEventListener('wheel', e => { e.preventDefault(); if (F) size2(s.z * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? .012 : .004)), ...frame(e.clientX, e.clientY)); }, { passive: false });
    cv.addEventListener('keydown', e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { s.x += d[0] * .02; s.y += d[1] * .02; } else if (e.key === '+' || e.key === '=') return size2(s.z * 1.08); else if (e.key === '-') return size2(s.z / 1.08); else return; e.preventDefault(); draw(); });
    const use = () => { try { const c = canvas(OW, OH); paint(c.getContext('2d'), src, OW, OH, s, soft, { gold }); let q = .88; do { out = c.toDataURL('image/jpeg', q); q -= .08; } while (out.length > most * 1000 && q > .3); if (!/^data:image\/jpeg/.test(out)) throw 0; p.close(); } catch { out = null; toast('That picture couldn’t be saved. Try another one.', true); } };
    const p = sheet(COPY[kind][0], [stage, h('div.cropz', ibtn('Smaller', 'minus', () => size2(s.z / 1.15)), zoom, ibtn('Bigger', 'plus', () => size2(s.z * 1.15))), h('div.row.wrap.mid', fit, turn, edge), h('div.row.end', btn('Cancel', null, () => p.close(), 'quiet'), btn(COPY[kind][1], 'check', use, 'go'))], { wide: true, cls: 'crop', onclose: () => { ro.disconnect(); done(out); } }), ro = new ResizeObserver(lay); ro.observe(stage); draw(); lay();
  });
}
