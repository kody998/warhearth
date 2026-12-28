// "How many?" A pile of the same card is moved, sent or spent as many at a time as you like.
import { h, btn, ibtn, sheet } from './ui.js';
import { cardImg } from './art.js';
export const num = n => n.toLocaleString('en-US'), count = l => l.reduce((n, c) => n + (c?.n || 1), 0);
// o: { title, note, def, face, max, min, value, ok: n => what the button says, ways: [[key, label, max]], go: (n, way) => … }
export function howMany(o) {
  const ways = o.ways || [], lo = o.min ?? 1; let way = ways[0], hi = way?.[2] ?? o.max, n = Math.min(hi, Math.max(lo, o.value ?? hi)), done = false;
  const box = h('input', { id: 'many-n', type: 'number', inputMode: 'numeric', min: lo, 'aria-label': 'How many', oninput: () => set(parseInt(box.value, 10) || lo, true), onblur: () => { box.value = n; } }), bar = h('input', { type: 'range', id: 'many-r', min: lo, 'aria-label': 'How many', oninput: () => set(+bar.value) }), go = h('button.btn.go.big', { type: 'submit' }), quick = h('div.hmq'), seg = ways.length > 1 && h('div.seg', { role: 'group' }, ways.map(w => h('button', { type: 'button', onclick: () => { const all = n === hi; way = w; hi = w[2] ?? o.max; n = all ? hi : Math.min(n, hi); draw(); } }, w[1])));
  const set = (x, typed) => { n = Math.min(hi, Math.max(lo, x)); if (!typed) box.value = n; bar.value = n; go.textContent = o.ok(n, way?.[0]); [...quick.children].forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === n))); };
  const draw = () => { box.max = bar.max = hi; bar.disabled = hi <= lo; if (seg) [...seg.children].forEach((b, i) => b.setAttribute('aria-pressed', String(ways[i] === way))); quick.replaceChildren(...[...new Map([[1, '1'], [10, '10'], [Math.floor(hi / 2), 'Half'], [hi, 'All']].filter(([v, l]) => v >= lo && v <= hi && (l !== '10' || hi > 14) && (l !== 'Half' || hi > 3))).entries()].map(([v, l]) => h('button.btn.sm', { type: 'button', dataset: { n: v }, onclick: () => set(v) }, l === 'All' && !o.none ? `All ${num(hi)}` : l))); set(n); };
  const form = h('form.hm', { onsubmit: e => { e.preventDefault(); done = true; s.close(); o.go(n, way?.[0]); } }, o.def && h('div.hmp', cardImg(o.def, o.face || 0, { eager: true }), h('b.qn', `×${num(o.have ?? o.max)}`)), h('div.hmc', o.note && h('p', o.note), seg, h('div.step', ibtn('Fewer', 'minus', () => set(n - 1)), box, ibtn('More', 'plus', () => set(n + 1))), bar, quick), h('div.row.end', btn('Cancel', null, () => s.close(), 'quiet'), go));
  const s = sheet(o.title, form, { cls: 'manysheet', onclose: () => { if (!done) o.no?.(); } }); draw(); return s;
}
