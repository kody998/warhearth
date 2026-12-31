// The seal at the top of the menu's box: your commander's picture under glass, with the five mana stones round it.
// The stones of your deck's colours are lit. (blender/menuparts.py made the pieces.)
import { h, sym } from './ui.js';
import { prefs } from './store.js';
import { faceUrl, matUrl } from './art.js';
import { art } from './menu.js';
import { identity } from '../shared/legal.js';
import { still as lessMotion } from './comfort.js';
const calm = () => lessMotion(), wait = ms => new Promise(r => setTimeout(r, ms));
export const boss = d => d?.cards?.find(c => c.commander) || d?.cards?.[0];

// What drifts under the glass: embers for red, spray for blue, pollen for green, and so on. [colours, how fast it climbs, how it sways, size]
const AIR = { r: [['#ff7a2a', '#ffb45a', '#ff4a1a'], 26, 9, 1.3], u: [['#9fd8ff', '#d9f1ff'], 9, 16, 1.4], g: [['#d8f08a', '#8fdc7a'], 7, 20, 1.4], w: [['#fff6d8', '#ffe9ad'], 10, 8, 1.2], b: [['#b79be0', '#8d86a0'], 13, 12, 1.4], m: [['#ffdf8a', '#ffc04a'], 12, 11, 1.3], c: [['#dfe9f2', '#b9c6d2'], 8, 7, 1.1] };
function air(cv, el) {
  const g = cv.getContext('2d'), P = Array.from({ length: 14 }, () => ({ x: Math.random(), y: Math.random(), a: Math.random() * 7, v: .5 + Math.random(), k: Math.random() })); let last = 0, W = 0, H = 0, seen = false;
  const draw = t => {
    if (seen && !cv.isConnected) return; requestAnimationFrame(draw); if (!cv.isConnected || t - last < 34 || document.hidden) return; seen = true; const dt = Math.min(.1, (t - last) / 1000), d = Math.min(1.5, devicePixelRatio || 1), w = Math.round(cv.clientWidth * d), k = Math.round(cv.clientHeight * d); last = t; if (w !== W || k !== H) { cv.width = W = w; cv.height = H = k; } if (!W) return;
    const [C, up, sway, r] = AIR[el.dataset.c] || AIR.m; g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; for (const p of P) { p.a += dt * p.v * 1.6; p.y -= dt * up * p.v * d / H; p.x += Math.sin(p.a) * dt * sway * d / W; if (p.y < -.03) { p.y = 1.03; p.x = Math.random(); } const fade = Math.min(1, p.y * 3, (1.03 - p.y) * 5), o = Math.max(0, fade * (.4 + .4 * Math.sin(p.a * 2.3))), q = r * d * (.6 + p.k); g.fillStyle = C[Math.floor(p.k * C.length)]; g.globalAlpha = o * .2; g.beginPath(); g.arc(p.x * W, p.y * H, q * 3.2, 0, 7); g.fill(); g.globalAlpha = o; g.beginPath(); g.arc(p.x * W, p.y * H, q, 0, 7); g.fill(); }
  }; requestAnimationFrame(draw);
}
// A deck's picture. Without a commander, or without the internet, one of the paintings stands in.
async function picture(d) {
  const c = boss(d), mat = () => h('img', { class: 'crop', src: matUrl({ id: 'stormdragon' }, true), alt: '', draggable: false }), url = c && await faceUrl(c.def, 0).catch(() => ''), i = url ? art(url) : mat(); if (i.tagName !== 'IMG') return mat(); await Promise.race([i.decode?.().catch(() => {}), wait(1600)]); return i;
}
export const mine = ds => ds.find(d => d.id === prefs.deck) || ds[0];
// Fetched before the menu shows, so nothing pops in.
export async function struck(app) { const d = mine(await Promise.race([app.decks().catch(() => []), wait(2500).then(() => [])])); return { d, img: await Promise.race([picture(d), wait(2500)]) }; }
export function seal(app, { d, img }) {
  const pic = h('i.sqpic'), haze = h('canvas.sqhaze'), stones = ['w', 'u', 'b', 'r', 'g'].map((c, i) => h('i.sqst', { class: c, style: { '--i': i } }, sym(c.toUpperCase()))), el = h('div.seal', { 'aria-hidden': 'true' }, h('i.sqwin', pic, haze), h('i.sqring', stones));
  const show = (deck, i) => { const c = (deck && identity(deck) || []).map(x => x.toLowerCase()); el.dataset.c = c.length === 1 ? c[0] : c.length ? 'm' : 'c'; stones.forEach(s => s.classList.toggle('lit', c.some(x => s.classList.contains(x)))); if (i) pic.replaceChildren(i); };
  show(d, img); if (!img) picture(d).then(p => pic.childElementCount || show(d, p)); if (!d) app.decks().then(l => { const x = mine(l); if (x) picture(x).then(p => show(x, p)); }).catch(() => {}); if (!calm()) air(haze, el); return el;
}
