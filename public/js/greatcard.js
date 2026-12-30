// The other main menu: one great card lying on the table. Its picture is your commander, its frame has your deck's colours, and the
// buttons are where a card has its rules text. Turn it over to pick another deck. (blender/cardmenu.py made the frames.)
import { h, icon } from './ui.js';
import { prefs, savePrefs } from './store.js';
import { faceUrl, matUrl, backImg } from './art.js';
import { lookOf } from './pics.js';
import { gem } from './power.js';
import { readCard } from './swap.js';
import { art } from './menu.js';
import { identity } from '../shared/legal.js';
import * as audio from './audio.js';
export const isGreat = () => prefs.menu === 'card';
const wait = ms => new Promise(r => setTimeout(r, ms)), calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, M = 'assets/menu/', frame = c => `${M}card-${c}.webp`, have = src => { const i = new Image(); i.src = src; return i.decode().catch(() => {}); };
const colorOf = d => { const c = identity(d); return !c || c.length > 1 ? 'm' : (c[0] || 'c').toLowerCase(); }; // which of the seven frames
const boss = d => d?.cards?.find(c => c.commander) || d?.cards?.[0];

// What drifts through the picture: embers for red, spray for blue, pollen for green, and so on. [colours, how fast it climbs, how it sways, size]
const AIR = { r: [['#ff7a2a', '#ffb45a', '#ff4a1a'], 30, 9, 1.5], u: [['#9fd8ff', '#d9f1ff'], 9, 16, 1.7], g: [['#d8f08a', '#8fdc7a'], 7, 20, 1.6], w: [['#fff6d8', '#ffe9ad'], 10, 8, 1.4], b: [['#b79be0', '#8d86a0'], 13, 12, 1.6], m: [['#ffdf8a', '#ffc04a'], 12, 11, 1.5], c: [['#dfe9f2', '#b9c6d2'], 8, 7, 1.2] };
function air(cv, el) {
  const g = cv.getContext('2d'), P = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), a: Math.random() * 7, v: .5 + Math.random(), k: Math.random() })); let last = 0, W = 0, H = 0;
  const draw = t => {
    if (!cv.isConnected && el.dataset.in) return; requestAnimationFrame(draw); if (!cv.isConnected || t - last < 34 || document.hidden) return; el.dataset.in = 1; const dt = Math.min(.1, (t - last) / 1000), d = Math.min(1.5, devicePixelRatio || 1), w = Math.round(cv.clientWidth * d), k = Math.round(cv.clientHeight * d); last = t; if (w !== W || k !== H) { cv.width = W = w; cv.height = H = k; } if (!W) return;
    const [C, up, sway, r] = AIR[el.dataset.c] || AIR.m; g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; for (const p of P) { p.a += dt * p.v * 1.6; p.y -= dt * up * p.v * d / H; p.x += Math.sin(p.a) * dt * sway * d / W; if (p.y < -.03) { p.y = 1.03; p.x = Math.random(); } const fade = Math.min(1, p.y * 3, (1.03 - p.y) * 5), o = Math.max(0, fade * (.45 + .4 * Math.sin(p.a * 2.3))), q = r * d * (.6 + p.k); g.fillStyle = C[Math.floor(p.k * C.length)]; g.globalAlpha = o * .2; g.beginPath(); g.arc(p.x * W, p.y * H, q * 3.2, 0, 7); g.fill(); g.globalAlpha = o; g.beginPath(); g.arc(p.x * W, p.y * H, q, 0, 7); g.fill(); }
  }; requestAnimationFrame(draw);
}

// Everything that has to be there before the card shows.
export async function dealt(app) { const ds = await Promise.race([app.decks().catch(() => []), wait(2500).then(() => [])]), i = Math.max(0, ds.findIndex(d => d.id === prefs.deck)), d = ds[i], c = d ? colorOf(d) : 'm', look = await Promise.race([Promise.all([picture(d), have(frame(c)), have(M + 'play.webp'), have(M + 'wide.webp'), have(M + 'small.webp'), have(M + (matchMedia('(max-aspect-ratio:4/5)').matches ? 'deskp2' : 'desk2') + '.webp')]), wait(2500)]); return { ds, i, img: look?.[0] }; }
// A deck's picture. Without a commander, or without the internet, one of the painted playmats stands in.
async function picture(d) {
  const c = boss(d), mat = () => h('img', { class: 'crop', src: matUrl({ id: 'tiger' }), alt: '', draggable: false }), url = c && await faceUrl(c.def, 0).catch(() => ''); const i = url ? art(url) : mat(); if (i.tagName !== 'IMG') return mat(); await Promise.race([i.decode?.().catch(() => {}), wait(1600)]); return i;
}

// `go` has what the buttons do: play, online, learn, decks, cards. `leave` plays the way out before a new screen opens.
export function greatCard(app, first, { go, leave, learned }) {
  let { ds, i } = first, busy = false, shut = null; const press = (b, f, stay) => { b.addEventListener('click', async () => { audio.unlock(); if (!stay) await leave(); f(); }); return b; };
  const pic = h('i.gpic'), haze = h('canvas.ghaze'), who = h('span.gwho'), name = h('b'), grade = h('span.ggem'), num = h('span.gnum'), by = h('span.gnum.gby'), back = h('div.gback', { 'aria-hidden': 'true' });
  const view = h('button.gart', { type: 'button', onclick: () => { if (view.swiped) { view.swiped = false; return; } const c = boss(ds[i]); audio.sfx('draw', { v: .6 }); if (c) readCard(c.def); else go.decks(); } }, pic, haze, who), arrow = (d, l, ic) => h('button.gturn', { type: 'button', class: ic, 'aria-label': l, title: l, onclick: () => turn(d) }, icon('back'));
  const big = (cls, label, small, f, stay) => press(h('button.gbtn', { type: 'button', class: cls }, h('b', label), small && h('small', small)), f, stay), little = (label, ic, f, stay) => press(h('button.gbtn.gs', { type: 'button' }, icon(ic), h('b', label)), f, stay), prev = arrow(-1, 'Previous deck', 'prev'), next = arrow(1, 'Next deck', 'next');
  const front = h('div.gfront', view, h('i.gframe'), h('h1', 'Shadow Wizard Money Gang'), prev, next, h('button.gtype', { type: 'button', 'aria-label': 'Your deck', onclick: () => go.decks() }, name, grade),
    big('gp', 'Play', 'Against the computer', go.play), big('gw', 'Play Online', 'Find a match, or call your friends', go.online, true), h('div.g3', little('Decks', 'cards', go.decks), little('My Cards', 'stack', go.cards), little(learned ? 'Rules' : 'Learn', 'book', go.learn, true)), num, by), body = h('div.gin', front, back), el = h('div.box.gcard', h('i.gshade'), body);
  const show = img => { const d = ds[i], c = boss(d); el.dataset.c = d ? colorOf(d) : 'm'; if (img) pic.replaceChildren(img); name.textContent = d?.name || 'Choose a deck'; who.textContent = c?.def.name || ''; view.setAttribute('aria-label', c ? `Look at ${c.def.name}` : 'Your decks'); grade.replaceChildren(d ? gem(d.power?.n ? d.power : d) : ''); num.textContent = d ? `${String(i + 1).padStart(3, '0')}/${String(ds.length).padStart(3, '0')}` : ''; by.textContent = c?.def.faces?.[0]?.by && /cards\.scryfall\.io/.test(pic.querySelector('img')?.src) ? `Illus. ${c.def.faces[0].by}` : ''; back.replaceChildren(d ? backImg(lookOf(d, 'sleeve'), '') : ''); prev.hidden = next.hidden = ds.length < 2; soon(); };
  // The decks on both sides are fetched early, so turning the card never waits.
  const near = new Map(), get = k => { const d = ds[(k + ds.length) % ds.length]; if (!d) return picture(); if (!near.has(d.id)) near.set(d.id, Promise.all([picture(d), have(frame(colorOf(d)))]).then(r => r[0])); return near.get(d.id); }, soon = () => { near.delete(ds[i]?.id); if (ds.length > 1) { clearTimeout(shut); shut = setTimeout(() => { get(i + 1); get(i - 1); }, 300); } };
  // Turning it over: it lifts off the table, shows its back, and lands as another deck.
  const pose = (a, up = 0) => `translateZ(${up}px) rotateY(${a}deg)`;
  const turn = async (d, from) => { if (busy || ds.length < 2) return; busy = true; try { await over(d, from); } catch { body.style.transform = ''; } finally { el.classList.remove('turning'); busy = false; } };
  async function over(d, from = 0) {
     audio.unlock(); audio.sfx('draw'); const img = get(i + d); const swap = async () => { const p = await Promise.race([img, wait(1800)]); i = (i + d + ds.length) % ds.length; savePrefs({ deck: ds[i].id }); show(p?.cloneNode ? p : await picture(ds[i])); };
    if (calm()) return swap();
    el.classList.add('turning'); body.style.transform = ''; const e1 = body.animate([{ transform: pose(from, 20) }, { transform: pose(-d * 180, 130) }], { duration: 330, easing: 'cubic-bezier(.45,.05,.75,.7)', fill: 'forwards' }); await e1.finished; await swap();
    const e2 = body.animate([{ transform: pose(-d * 180, 130) }, { transform: pose(-d * 352, 40), offset: .72, easing: 'cubic-bezier(.4,0,1,1)' }, { transform: pose(-d * 360, 0) }], { duration: 470, easing: 'cubic-bezier(.2,.6,.5,1)', fill: 'forwards' }); setTimeout(() => audio.sfx('tap2', { v: .8 }), 400); await e2.finished; e1.cancel(); e2.cancel();
  }
  // A finger can turn it too.
  let at = null; view.addEventListener('pointerdown', e => { if (e.button || busy) return; view.swiped = false; at = { x: e.clientX, id: e.pointerId, d: 0 }; }); view.addEventListener('pointermove', e => { if (!at || e.pointerId !== at.id) return; at.d = e.clientX - at.x; if (Math.abs(at.d) > 8 && ds.length > 1) { if (!view.swiped) { view.swiped = true; try { view.setPointerCapture(at.id); } catch { /* it has gone */ } } if (!calm()) { el.classList.add('held'); body.style.transform = pose(Math.max(-55, Math.min(55, at.d * .32)), 20); } } });
  const drop = e => { if (!at || e.pointerId !== at.id) return; const d = at.d; at = null; el.classList.remove('held'); if (view.swiped && e.type === 'pointerup' && Math.abs(d) > 46) turn(d < 0 ? 1 : -1, Math.max(-55, Math.min(55, d * .32))); else body.style.transform = ''; if (view.swiped) setTimeout(() => { view.swiped = false; }, 60); }; view.addEventListener('pointerup', drop); view.addEventListener('pointercancel', drop);
  let shown = false; const keys = e => { shown ||= el.isConnected; if (shown && !el.isConnected) return removeEventListener('keydown', keys); const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d || e.metaKey || e.altKey || !el.getClientRects().length || document.querySelector('.sheetwrap:not(.off)') || e.target.closest?.('input,textarea,select')) return; e.preventDefault(); turn(d); }; addEventListener('keydown', keys);
  show(first.img); if (!first.img) picture(ds[i]).then(p => pic.childElementCount || show(p)); if (!ds.length) app.decks().then(l => { if (l.length) { ds = l; i = Math.max(0, l.findIndex(d => d.id === prefs.deck)); picture(ds[i]).then(show); } }).catch(() => {}); if (!calm()) air(haze, el); return el;
}
