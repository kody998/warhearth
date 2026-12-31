// What one card sells for: today's price in big, and a line for how it got there. It's on every card's page and under every card you scan.
// All of it can be switched off, and then there's only a quiet button that asks for one card's price.
import { h, icon, btn, sheet } from './ui.js';
import { api, OFFLINE } from './api.js';
import { cardImg } from './art.js';
import { usd as brief, buyLink, showing, learn, priceOf } from './cost.js';
import { ticks, reach } from '../shared/money.js';
import * as audio from './audio.js';
const NS = 'http://www.w3.org/2000/svg', s = (t, p, ...kids) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(p || {})) e.setAttribute(k, v); e.append(...kids); return e; };
// To the cent up to a hundred dollars. The numbers beside the lines leave off cents that are all zeros.
const usd = c => (c < 1e4 ? '$' + (c / 100).toFixed(2) : brief(c)), round = c => usd(c).replace(/\.00$/, '');
const DAY = 864e5, day = (t, year) => new Date(t).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', ...(year && { year: 'numeric' }) }), had = new Map();
const ask = def => { const k = def.id, x = had.get(k); if (x && Date.now() - x.t < 36e5) return x.p; const p = api.worth(def.id, def.oid); had.set(k, { t: Date.now(), p }); p.catch(() => had.delete(k)); return p; };
// The days somebody sold it: [{ t, c }, …], the last `n` of them.
const points = (l, n) => { if (!l) return []; const t0 = Date.parse(l.from), all = l.v.map((c, i) => ({ t: t0 + i * DAY, c })), end = all.at(-1).t; return all.filter(p => p.c && p.t > end - n * DAY); };

function chart(pts, name) {
  const box = h('div.wchart', { tabIndex: 0, role: 'img' }), tip = h('div.wtip', { hidden: true }, h('b'), h('span')), H = 158, L = 52, R = 12, T = 12, B = 24; let W = 0, at = -1, hair, dot, X, Y;
  const first = pts[0], last = pts.at(-1), lo = pts.reduce((a, p) => (p.c < a.c ? p : a)), hi = pts.reduce((a, p) => (p.c > a.c ? p : a)); box.ariaLabel = `${name}, ${day(first.t)} to ${day(last.t, true)}: from ${usd(first.c)} to ${usd(last.c)}. Lowest ${usd(lo.c)} on ${day(lo.t)}, highest ${usd(hi.c)} on ${day(hi.t)}. Use the left and right arrows to go through the days.`;
  const draw = () => {
    W = box.clientWidth; if (!W) return; const [a, b] = reach(pts.map(p => p.c)), span = Math.max(DAY, last.t - first.t); X = t => L + (t - first.t) / span * (W - L - R); Y = c => T + (b - c) / (b - a) * (H - T - B);
    const runs = []; for (const p of pts) { const r = runs.at(-1); if (r && p.t - r.at(-1).t <= 7 * DAY) r.push(p); else runs.push([p]); } const way = r => 'M' + r.map(p => `${X(p.t).toFixed(1)} ${Y(p.c).toFixed(1)}`).join('L');
    const dates = W > 420 ? [0, 1 / 3, 2 / 3, 1] : [0, .5, 1]; hair = s('line', { class: 'whair', y1: T, y2: H - B, visibility: 'hidden' }); dot = s('circle', { class: 'wdot', r: 5 });
    box.querySelector('svg')?.remove(); box.prepend(s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }, ...ticks(a, b).map(c => s('g', {}, s('line', { class: 'wgrid', x1: L, x2: W - R, y1: Y(c), y2: Y(c) }), s('text', { class: 'wax', x: L - 8, y: Y(c) + 4, 'text-anchor': 'end' }, round(c)))),
      ...dates.map(f => s('text', { class: 'wax', x: L + f * (W - L - R), y: H - 6, 'text-anchor': f === 0 ? 'start' : f === 1 ? 'end' : 'middle' }, day(first.t + f * span))), ...runs.flatMap(r => (r.length > 1 ? [s('path', { class: 'wfill', d: `${way(r)}L${X(r.at(-1).t)} ${H - B}L${X(r[0].t)} ${H - B}Z` }), s('path', { class: 'wline', d: way(r) })] : [s('circle', { class: 'wone', cx: X(r[0].t), cy: Y(r[0].c), r: 2.5 })])), hair, dot)); show(at);
  };
  const show = i => { at = i; const p = pts[i < 0 ? pts.length - 1 : i]; dot.setAttribute('cx', X(p.t)); dot.setAttribute('cy', Y(p.c)); hair.setAttribute('visibility', i < 0 ? 'hidden' : 'visible'); tip.hidden = i < 0; if (i < 0) return; hair.setAttribute('x1', X(p.t)); hair.setAttribute('x2', X(p.t)); tip.children[0].textContent = usd(p.c); tip.children[1].textContent = day(p.t, true); const w = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - w, X(p.t) - w / 2)) + 'px'; tip.style.top = (Y(p.c) > 66 ? Y(p.c) - 58 : Y(p.c) + 16) + 'px'; };
  const near = e => { if (!X) return; const x = e.clientX - box.getBoundingClientRect().left; let b = 0; pts.forEach((p, i) => { if (Math.abs(X(p.t) - x) < Math.abs(X(pts[b].t) - x)) b = i; }); show(b); };
  box.addEventListener('pointerdown', near); box.addEventListener('pointermove', near); for (const k of ['pointerleave', 'pointercancel', 'blur']) box.addEventListener(k, () => { if (X) show(-1); });
  box.addEventListener('keydown', e => { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!n || !X) return; e.preventDefault(); show(Math.max(0, Math.min(pts.length - 1, (at < 0 ? pts.length - 1 : at) + n))); box.ariaDescription = `${tip.children[1].textContent}: ${tip.children[0].textContent}`; });
  box.append(tip); const ro = new ResizeObserver(() => { if (box.clientWidth !== W) draw(); }); ro.observe(box); return box;
}
// Every week's price in words, for whoever would rather read than look.
const table = pts => h('details.wnum', h('summary', 'See the numbers'), h('table', h('thead', h('tr', h('th', 'Day'), h('th', 'Price'))), h('tbody', pts.filter((_, i) => (pts.length - 1 - i) % 7 === 0).reverse().map(p => h('tr', h('td', day(p.t, true)), h('td', usd(p.c)))))));

// The panel for one card. `versions`: lets you say which printing yours is, and gets the one you pick. `lean`: only the price and the line.
export function worth(def, { versions, lean, onprice } = {}) {
  const el = h('section.worth', { 'aria-label': `What ${def.name} sells for` }); if (OFFLINE || !def || def.custom || !/^[0-9a-f-]{36}$/.test(def.id || '')) { el.hidden = true; return el; }
  let foil = null, span = 90; const wait = t => el.replaceChildren(h('p.dim.wwait', t));
  const draw = w => {
    const pair = [['n', 'Normal'], ['f', 'Foil']].filter(([k]) => w[k]); if (foil == null || !w[foil ? 'f' : 'n']) foil = !w.n && !!w.f; const l = foil ? w.f : w.n, all = points(l, 9999), pts = points(l, span), now = all.length ? all.at(-1).c : w.one?.[0] || w.low?.[0], prod = w.one?.[1] || w.low?.[1];
    if (!now) return wait('Nobody has sold this one lately, so it has no price.'); onprice?.(now, foil); const d = pts.length > 1 ? now - pts[0].c : 0, pct = d ? Math.round(Math.abs(d) / pts[0].c * 100) : 0, days = pts.length > 1 ? Math.round((pts.at(-1).t - pts[0].t) / DAY) : 0, long = all.length > 1 && all.at(-1).t - all[0].t > 100 * DAY;
    const seg = (o, cur, f, label) => h('div.seg', { role: 'group', 'aria-label': label }, o.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === cur), onclick: () => { audio.sfx('tap2', { v: .5 }); f(k); draw(w); } }, t)));
    el.replaceChildren(h('div.whead', h('div', h('small', def.setName ? `Sells for, in ${def.setName}` : 'Sells for'), h('b', usd(now)), days ? h('span', d ? [h('i', d > 0 ? '▲' : '▼'), ` ${d > 0 ? 'Up' : 'Down'} ${usd(Math.abs(d))} (${pct || 'under 1'}%) in ${days} days`] : `No change in ${days} days`) : ''), pair.length > 1 ? seg([[false, 'Normal'], [true, 'Foil']], foil, k => { foil = k; }, 'Finish') : ''),
      ...(pts.length > 1 ? [chart(pts, `${def.name}${foil ? ' in foil' : ''}`), h('div.wfoot', seg([[30, '1 month'], [90, '3 months'], ...(long ? [[9999, 'All']] : [])], span, k => { span = k; }, 'How far back'), lean ? '' : table(pts))] : [h('p.dim', 'No past prices for this one yet. They’re added every day.')]),
      h('div.wrow', versions && def.oid ? btn('Not your version?', 'image', () => pickVersion(def, versions), 'quiet') : '', w.low && w.one && w.low[0] < now * .9 && !lean ? h('p', `Cheapest version: ${usd(w.low[0])}`) : '', prod && !lean ? buyLink(prod, w.aff) : ''),
      h('p.dim.fine', `What it has been selling for on TCGplayer, as of ${day(w.at, true)}. An estimate for a card in good shape. Prices change daily.`));
  };
  const go = async () => { wait('Looking up the price…'); try { const w = await ask(def); if (!w.at) return wait('Prices aren’t available right now.'); draw(w); } catch { wait('The price couldn’t be looked up. Try again later.'); } };
  if (showing()) go(); else el.replaceChildren(btn('Show its price', 'cart', go, 'quiet')); return el;
}
// Every printing with its picture and price: the same card can be worth a quarter or a hundred dollars.
export async function pickVersion(def, done) {
  const b = h('div', h('div.busy', h('div.ember'), h('p', 'Finding every printing…'))), p = sheet('Which one is yours?', b, { wide: true });
  try { const l = await api.prints(def.oid); await learn(l).catch(() => {}); b.replaceChildren(h('p.dim', 'Look at the picture, the frame and the little symbol on the right.'), h('div.cgrid', l.map(x => { const c = priceOf(x, true); return h('button.gc.wver', { type: 'button', class: x.id === def.id ? 'on' : '', 'aria-label': `${x.setName}${c ? ', ' + usd(c[0]) : ''}`, onclick: () => { p.close(); done(x); } }, cardImg(x, 0, { small: false }), h('span', x.setName), h('b.wtag', c ? usd(c[0]) : 'No price')); }))); }
  catch (e) { b.replaceChildren(h('p.empty', e.message)); }
}
