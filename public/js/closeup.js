// A sleeved card close up: turn it, tilt it, tap it, and see what it does. In the picker, with the prizes, and during a game.
import { h, icon } from './ui.js';
import { backImg, faceUrl } from './art.js';
import { deepOf, popOf, popPic, setOf } from './living.js';
import { still } from './comfort.js';
import { prefs } from './store.js';
import * as audio from './audio.js';
// What it sounds like depends on what it is. For the creatures: a sound, how loud, how high, and how long after.
const MADE = { clockwork: ['clack', 1.1], grove: ['thock', .9], kraken: ['water', 1.15], boneyard: ['bones', 1.1], stars: ['orb', 1.2], dragon: ['coins', 1] }, WHAT = { attack: 'whoosh', hurt: 'hurt', boss: 'rise', win: 'win' };
const TALK = {
  tide: { attack: [['water', .9, .95, .42], ['orb', .5, .55, .1], ['water', 1, .8, 1.78]], boss: [['orb', .6, .5, .1], ['water', .9, .95, .42], ['water', 1, .8, 1.78]], hurt: [['water', .7, 1.3, 0]], win: [['water', .9, .95, .6], ['orb', .6, .5, .2], ['water', 1, .8, 1.9], ['water', .9, .95, 2.9], ['water', 1, .8, 4.2]] },
  wyrm: { attack: [['wings', .6, .8, .15], ['roar', .9, .8, .4], ['flame', .9, .9, .75]], boss: [['roar', 1, .7, .3], ['flame', .9, .8, .9]], hurt: [['roar', .5, 1.25, 0]], win: [['roar', 1, .75, .5], ['flame', 1, .8, 1.3]] },
  lurker: { attack: [['water', .9, .8, 0], ['boom', .9, .85, 1.18], ['water', .7, 1.2, 1.3]], hurt: [['water', .8, 1.35, 0]] },
  lich: { attack: [['bones', .9, .9, .1], ['soul', .8, .8, .2], ['bones', .7, 1.25, 1.1]], hurt: [['bones', 1, 1.2, 0]] },
  hydra: { attack: [['roar', .6, 1.45, .1], ['grab', .8, .8, 0]], boss: [['roar', .9, 1.2, .3], ['roar', .7, 1.5, .5]], hurt: [['hit', .7, 1.1, 0], ['roar', .5, 1.6, .2]] },
  seraph: { attack: [['wings', .9, .9, .05], ['rise', .6, 1.2, .2]], hurt: [['wings', .6, 1.3, 0]] },
  mimic: { attack: [['lock', .8, .8, 0], ['coins', 1, 1, .45], ['coins', .8, 1.15, .8], ['clack', 1, .7, 1.52]], hurt: [['clack', .9, .8, 0]] },
  tome: { attack: [['lock', .6, 1.2, .1], ['page', .9, .9, .45], ['page', .8, 1.1, .85], ['orb', .5, .9, .7], ['thock', 1, .75, 2.55]], hurt: [['thock', .8, .9, 0]] },
};
export function sleeveSound(sleeve, what) {
  const pop = popOf(sleeve), t = pop && TALK[pop.of || pop.id]; if (t) { for (const [n, v, rate, at] of t[what] || (what && t.attack) || [['tap2', .7, 1, 0]]) audio.sfx(n, { v: v * .8, rate, at }); return; }
  const [n, rate] = MADE[deepOf(sleeve)?.id] || (setOf(sleeve) ? ['ping', .9] : ['tap2', 1]); audio.sfx(n, { v: .7, rate }); if (what && WHAT[what]) audio.sfx(WHAT[what], { v: .45 });
}
const DOES = [['attack', 'Attack', 'sword'], ['boss', 'Commander', 'crown'], ['hurt', 'Damage', 'heart'], ['win', 'Win', 'trophy']];
// Its picture, for until it's there and for where there's no 3D: with everything that sticks out.
const flat = (sleeve, cls = '') => { const p = popOf(sleeve); return p ? h('img', { class: 'popp ' + cls, src: popPic(p, true), alt: '', draggable: false }) : backImg(sleeve, cls); };
// w: how wide. def: the card on the front. acts: with the buttons.
export function closeup({ w = 200, sleeve = 'classic', def = null, acts = true, tilt = -.14, cls = '' }) {
  const H = Math.round(w * 1.36), pic = h('i.custill', flat(sleeve)), hold = h('div.cuhold', { style: { width: w + 'px', height: H + 'px' } }, pic), now = { sleeve }; let v = null, dead = false;
  const side = (k, label, y) => h('button.cutl', { type: 'button', class: k, 'aria-label': label, title: label, hidden: true, onclick: () => { v?.tip(y); audio.sfx('tap2', { v: .35 }); } }, icon('back')), sides = acts ? [side('l', 'Turn it a little to the left', -.3), side('r', 'Turn it a little to the right', .3)] : [];
  const bar = h('div.cudo', { role: 'group', 'aria-label': 'See what it does', hidden: true }, h('button', { type: 'button', onclick: () => { if (!v) return; v.flip(); audio.sfx('draw', { v: .6 }); } }, icon('flip'), h('span', 'Turn over')), still() ? '' : DOES.map(([k, n, i]) => h('button', { type: 'button', onclick: () => { if (!v) return; v.poke(k); sleeveSound(now.sleeve, k); } }, icon(i), h('span', n)))), el = h('div.cu', { class: cls }, hold, acts ? bar : '');
  const go = import('./sleeve3d.js').then(async m => { const face = def ? await faceUrl(def, 0, false, true).catch(() => '') : ''; if (dead) return null; v = m.sleeveView({ w, h: H, sleeve: now.sleeve, face, drag: true, grip: hold, tilt, label: 'The sleeved card. Drag it or use the arrow keys to turn it, Home to set it straight. Tap it or press Enter to see it move.' }); v.ontap = what => sleeveSound(now.sleeve, what); v.onlost = () => { v = null; }; hold.append(v.el); await v.coming; bar.hidden = false; if (acts) { hold.append(...sides); for (const b of sides) b.hidden = false; } return v; }).catch(() => null);
  return { el, go, get view() { return v; }, set(o) { Object.assign(now, o); pic.replaceChildren(flat(now.sleeve)); return v?.set({ sleeve: now.sleeve, face: v.face0 }); }, poke: k => v?.poke(k), dispose() { dead = true; v?.dispose(); v = null; } };
}
// A small one for a list, always moving a little. A weak phone keeps the picture.
export function small(sleeve, w, pic) { const el = h('i.cusmall', { style: { width: w + 'px', height: Math.round(w * 1.4) + 'px' } }, pic || flat(sleeve)); if (prefs.quality === 'low') el.classList.add('flat'); else import('./sleeve3d.js').then(async m => { for (let i = 0; i < 20 && !el.isConnected; i++) await new Promise(r => setTimeout(r, 40)); if (!el.isConnected) return; const v = m.sleeveView({ w, h: Math.round(w * 1.4), sleeve, small: true, tilt: -.1 }); el.append(v.el); }).catch(() => { /* its picture stays */ }); return el; }
