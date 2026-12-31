// The prizes: what winning gets you, how close the next one is, and the moment you win one. What they are is in shared/rewards.js, how they move in living.js.
import { h, icon, btn, ibtn, sheet, toast } from './ui.js';
import { prefs as P, savePrefs } from './store.js';
import { OFFLINE } from './api.js';
import { PRIZES, KINDS, REAL, has, won, howTo, nameOf, nextUp, pointsOf, prizeOf, progress, setNamed } from '../shared/rewards.js';
import { moving } from './living.js';
import { dieUrl } from './roller.js';
import { worn, wearHere, sleeved } from './look.js';
import { L, on } from './league.js';
import * as audio from './audio.js';
import { still as lessMotion } from './comfort.js';
const still = () => lessMotion(), many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, points = n => many(n, 'point');
export const kindOf = p => KINDS[p.kind][0], rec = () => L.me || null;
// A prize to look at, `w` pixels wide. The die is a photo until you open it.
export const picOf = (p, w) => (p.kind === 'die' ? h('img.pzd', { src: dieUrl(p.v), alt: '', draggable: false }) : moving(setNamed(p.set), p.kind === 'sleeve', w, p.kind === 'mat' ? 'pzm' : 'pzb'));
const using = p => { const v = worn(globalThis.warhearth || {}, p.kind); return (v?.id || v) === p.v; };
const bar = ([a, b]) => h('div.rkbar.pzbar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': b, 'aria-valuenow': a, 'aria-label': `${a} of ${b}` }, h('i', { style: { width: a / b * 100 + '%' } }));
// How far you are, in words: "3 of 5 points".
const far = p => { const [a, b] = progress(p, rec()), k = Object.keys(p.need)[0], w = { points: 'points', run: 'in a row', people: 'wins', cmds: 'commanders' }[k]; return w ? `${a} of ${b} ${w}` : ''; };
const WAYS = `A win against the computer is 1 point. A win against people is ${REAL}.`;
export async function use(app, p, after) { const was = worn(app, p.kind); if (p.kind === 'sleeve') sleeved(null, was, p.v); const sent = wearHere(app, p.kind, p.v); audio.sfx('page'); after?.(); await sent; after?.(); }

// ---- one of them, up close
export function prizeSheet(app, p, after) {
  const got = has(p, rec()), body = h('div.pzview', { class: 'k-' + p.kind }), pic = h('div.pzbig'); let spin; const s = sheet(nameOf(p), body, { cls: 'pzone', onclose: () => spin?.dispose() }), acts = h('div.row.mid'), draw = () => acts.replaceChildren(using(p) ? h('p.pzin', icon('check'), 'You’re using it') : btn('Use it', 'check', () => use(app, p, () => { draw(); after?.(); }), 'go big')); draw();
  body.append(pic, h('p.pzk', h('b', kindOf(p)), h('small', setNamed(p.set).from)), got ? acts : h('div.pzfar', h('b', icon('lock'), howTo(p)), bar(progress(p, rec())), h('span', far(p)), p.need.points && h('small', WAYS)));
  if (p.kind === 'die') { pic.append(picOf(p)); spun(pic, p.v).then(x => { if (s.el.isConnected) spin = x; else x?.dispose(); }).catch(() => { /* the photo stays */ }); } else pic.append(picOf(p, Math.min(p.kind === 'mat' ? 520 : 230, innerWidth - 60))); return s;
}
// A die turning slowly in the light. Drag it to look at it from all sides.
async function spun(host, id) {
  const THREE = await import('three'), { makeDie, studio } = await import('./dice.js'), m = await makeDie(id); if (!host.isConnected) return; const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }), N = 250; r.outputColorSpace = THREE.SRGBColorSpace; r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.setSize(N, N); const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, .1, 200); studio(r, sc); m.geometry.computeBoundingSphere(); const R = m.geometry.boundingSphere.radius * m.scale.x; cam.position.set(0, R * 1.6, R * 5.4); cam.lookAt(0, 0, 0); sc.add(m);
  let raf, last = performance.now(), vx = still() ? 0 : .5, vy = 0, held = null; const Q = new THREE.Quaternion(), E = new THREE.Euler(), el = r.domElement; el.className = 'pzspin'; el.addEventListener('pointerdown', e => { held = [e.clientX, e.clientY]; try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } }); el.addEventListener('pointermove', e => { if (!held) return; vx = (e.clientX - held[0]) * .6; vy = (e.clientY - held[1]) * .6; held = [e.clientX, e.clientY]; }); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { held = null; });
  const loop = t => { raf = requestAnimationFrame(loop); const dt = Math.min(.05, (t - last) / 1000); last = t; Q.setFromEuler(E.set(vy * dt, vx * dt, 0)); m.quaternion.premultiply(Q); const k = Math.exp(-dt * (held ? 9 : 1.6)), rest = still() || held ? 0 : .5; vx = rest + (vx - rest) * k; vy *= k; r.render(sc, cam); }; raf = requestAnimationFrame(loop); host.replaceChildren(el);
  return { dispose() { cancelAnimationFrame(raf); r.dispose(); r.forceContextLoss?.(); el.remove(); } };
}
// ---- a small one, to tap. Locked ones can be looked at too, and say what they take.
export function prizeTile(app, p, { pick, w = 190, after } = {}) {
  const got = has(p, rec()), on = got && using(p); return h('button.pz', { type: 'button', class: `k-${p.kind} ${got ? 'got' : 'lock'} ${on ? 'on' : ''}`, 'aria-label': `${nameOf(p)}, ${kindOf(p)}. ${on ? 'In use' : got ? 'Yours' : howTo(p)}`, onclick: () => (got && pick ? pick(p) : prizeSheet(app, p, after)) },
    h('i.pzp', picOf(p, p.kind === 'mat' ? w : Math.round(w * .44)), !got && h('i.pzl', icon('lock'))), h('span', h('b', nameOf(p)), h('small', kindOf(p)), h('em', on ? [icon('check'), 'In use'] : got ? 'Yours' : howTo(p))));
}
// The tab in the pickers: the ones of a kind, yours first.
export function prizeGrid(app, kind, pick) { const l = PRIZES.filter(p => p.kind === kind), r = rec(); return h('div', h('div.pzgrid', [...l.filter(p => has(p, r)), ...l.filter(p => !has(p, r))].map(p => prizeTile(app, p, { pick: x => pick(x.v), w: 170 }))), h('p.dim.fine', 'You win these by playing. ', WAYS)); }

// ---- the page
export function prizesPage(app) {
  const el = h('main.page.prizes'); let was = ''; const draw = () => {
    const r = rec(), n = won(r).length, sig = [n, pointsOf(r), ...['mat', 'sleeve', 'die'].map(k => JSON.stringify(P[k]))].join(); if (sig === was) return; was = sig; const up = nextUp(r), mine = pointsOf(r), path = PRIZES.filter(p => p.need.points), feats = PRIZES.filter(p => !p.need.points), at = path.indexOf(up), strip = el.querySelector('.pzpath')?.scrollLeft;
    const tile = p => prizeTile(app, p, { after: draw }), row = h('div.pzpath', { tabIndex: 0, role: 'group', 'aria-label': 'Prizes for points' }, path.map(p => h('div.pzstep', { class: has(p, r) ? 'done' : p === up ? 'next' : '' }, tile(p), h('i.pzdot', String(p.need.points)))));
    el.replaceChildren(h('div.phead', h('h1', 'Prizes'), h('b.pzcount', `${n} of ${PRIZES.length} won`)), h('p.dim', 'Win games to earn playmats, card backs and dice that move. ', WAYS),
      up ? h('button.pznext', { type: 'button', class: 'k-' + up.kind, onclick: () => prizeSheet(app, up, draw) }, h('i.pzp', picOf(up, up.kind === 'mat' ? 300 : 130)), h('div', h('small', 'Your next prize'), h('b', nameOf(up)), h('span', kindOf(up)), bar(progress(up, r)), h('em', `${mine} of ${points(up.need.points)}`))) : h('p.pzall', icon('trophy'), 'You’ve won every prize for points.'),
      h('h2', 'Win by playing'), row, h('h2', 'Win with a feat'), h('div.pzgrid', feats.map(p => { const t = tile(p); if (!has(p, r)) t.querySelector('em').after(h('small.pzn', far(p))); return t; })), OFFLINE ? h('p.dim', 'Wins count in the full game.') : '');
    requestAnimationFrame(() => { const s = row.children[Math.max(0, at)]; row.scrollLeft = strip ?? (s ? s.offsetLeft - (row.clientWidth - s.offsetWidth) / 2 : 0); });
  }; draw(); const off = on(() => (el.isConnected ? draw() : el.dataset.in && off())); requestAnimationFrame(() => { el.dataset.in = 1; }); saw(won(rec()).map(p => p.id)); return el;
}

// ---- winning one
const saw = l => { const n = [...new Set([...P.prz || [], ...l])]; if (n.length !== (P.prz || []).length) savePrefs({ prz: n }); };
export const unseen = () => (L.me ? won(L.me).filter(p => !(P.prz || []).includes(p.id)) : []);
let open = null;
// It comes up out of the dark, moving, and goes on the table with one tap.
export function reveal(app, list, done) {
  if (open || !list.length) return done?.(); const [p, ...rest] = list; saw([p.id]); const v = still(), s = open = h('div.pzwin', { role: 'dialog', 'aria-modal': 'true', 'aria-label': `You won ${nameOf(p)}`, class: 'k-' + p.kind }), shut = () => { removeEventListener('keydown', key, true); spin?.dispose(); s.classList.add('off'); setTimeout(() => s.remove(), v ? 0 : 320); open = null; rest.length ? reveal(app, rest, done) : done?.(); }, key = e => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } }; let spin;
  const pic = h('div.pzbig', picOf(p, Math.min(p.kind === 'mat' ? 520 : 250, innerWidth - 50))), go = btn('Use it now', 'check', () => { shut(); use(app, p); toast(`${nameOf(p)} is on.`); }, 'go big');
  s.append(h('i.pzrays'), h('small', 'You won a prize'), pic, h('h2', nameOf(p)), h('p', kindOf(p)), h('div.row.mid', go, btn(rest.length ? 'Next' : 'Keep it for later', null, shut, 'quiet'))); document.body.append(s); addEventListener('keydown', key, true); audio.sfx('unlock', { v: .7 }); setTimeout(() => audio.sfx(p.kind === 'die' ? 'nat20' : 'burst', { v: .7 }), v ? 0 : 420); setTimeout(() => go.focus({ preventScroll: true }), 500);
  if (p.kind === 'die') spun(pic, p.v).then(x => { if (open === s) spin = x; else x?.dispose(); }).catch(() => { /* the photo stays */ });
}
// Several at once, for someone who had wins before there were prizes.
function haul(app, l) { saw(l.map(p => p.id)); audio.sfx('coins', { v: .6 }); const s = sheet(`You’ve won ${l.length} prizes`, [h('p.dim', 'Your wins so far have already earned you these. They move, and everyone at your table sees them.'), h('div.pzgrid', l.map(p => prizeTile(app, p, { w: 160 }))), h('div.row.mid', btn('See all prizes', 'trophy', () => { s.close(); app.go('prizes'); }, 'go'))], { wide: true }); }
// Back at the menu: anything won since the last look.
export function lately(app) { if (app.net || app.at !== 'home' || open || document.querySelector('.back')) return; const l = unseen(); if (l.length > 2) haul(app, l); else reveal(app, l); }
// On the ending screen: what this game won, or how far the next one is.
export function prizeRow(app, x) {
  if (x?.pts == null) return null; const got = (x.got || []).map(i => PRIZES.find(p => p.id === i)).filter(Boolean); if (got.length) { const row = h('div.pzrow.got', got.slice(0, 2).map(p => { const b = btn('Use it', 'check', () => use(app, p, () => { b.replaceChildren(icon('check'), h('span', 'In use')); b.disabled = true; }), 'small'); return h('div', h('i.pzp', { class: 'k-' + p.kind }, picOf(p, p.kind === 'mat' ? 96 : 44)), h('span', h('small', 'You won a prize'), h('b', nameOf(p)), h('small', kindOf(p))), b); })); row.show = () => reveal(app, got.filter(p => !(P.prz || []).includes(p.id))); return row; }
  const up = PRIZES.find(p => p.need.points > x.pts); return up ? h('div.pzrow', h('div', h('i.pzp', { class: 'k-' + up.kind }, picOf(up, up.kind === 'mat' ? 96 : 44)), h('span', h('small', `Next prize: ${nameOf(up)}, ${kindOf(up).toLowerCase()}`), bar([x.pts, up.need.points]), h('small', `${x.pts} of ${points(up.need.points)}`)))) : null;
}
