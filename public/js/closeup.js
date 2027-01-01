// A sleeved card close up: turn it, tilt it, tap it, and see what it does. In the picker, with the prizes, and during a game.
import { h, icon } from './ui.js';
import { backImg, faceUrl } from './art.js';
import { FRAMES, THICK, frameOf, frameNamed, ownFrame, splitShell } from '../shared/frames.js';
import { still } from './comfort.js';
import { prefs } from './store.js';
import * as audio from './audio.js';
// What it sounds like depends on what it's made of.
const MADE = { brass: ['clack', 1.1], oak: ['thock', .9], tide: ['water', 1.15], bone: ['bones', 1.1], night: ['orb', 1.2], hoard: ['coins', 1], gilt: ['ping', .9], iron: ['metal', .85], stone: ['stone', 1.1], hide: ['tap2', .8], glass: ['clink', 1.1] }, WHAT = { attack: 'whoosh', hurt: 'hurt', boss: 'rise', win: 'win' };
export const sleeveSound = (f, what) => { const [n, rate] = MADE[f?.id] || ['tap2', 1]; audio.sfx(n, { v: .7, rate }); if (what && WHAT[what]) audio.sfx(WHAT[what], { v: .45 }); };
const DOES = [['attack', 'Attack', 'sword'], ['boss', 'Commander', 'crown'], ['hurt', 'Damage', 'heart'], ['win', 'Win', 'trophy']];
// w: how wide. def: the card on the front. acts: with the buttons. Until it's there, and where there's no 3D, its picture is.
export function closeup({ w = 200, sleeve = 'classic', shell = '', def = null, acts = true, tilt = -.14, cls = '' }) {
  const H = Math.round(w * 1.36), pic = h('i.custill', backImg(sleeve, '')), hold = h('div.cuhold', { style: { width: w + 'px', height: H + 'px' } }, pic), now = { sleeve, shell }, fr = () => frameOf(now.shell, now.sleeve); let v = null, dead = false;
  const bar = h('div.cudo', { role: 'group', 'aria-label': 'See what it does', hidden: true }, h('button', { type: 'button', onclick: () => { if (!v) return; v.flip(); audio.sfx('draw', { v: .6 }); } }, icon('flip'), h('span', 'Turn over')), still() ? '' : DOES.map(([k, n, i]) => h('button', { type: 'button', onclick: () => { if (!v) return; v.poke(k); sleeveSound(fr(), k); } }, icon(i), h('span', n)))), el = h('div.cu', { class: cls }, hold, acts ? bar : '');
  const go = import('./sleeve3d.js').then(async m => { const face = def ? await faceUrl(def, 0, false, true).catch(() => '') : ''; if (dead) return null; v = m.sleeveView({ w, h: H, sleeve: now.sleeve, frame: fr(), face, drag: true, tilt, label: 'The sleeved card. Drag to turn it, tap to see it move.' }); v.ontap = () => sleeveSound(fr()); v.onlost = () => { v = null; }; hold.append(v.el); await v.coming; bar.hidden = false; return v; }).catch(() => null);
  return { el, go, get view() { return v; }, set(o) { Object.assign(now, o); pic.replaceChildren(backImg(now.sleeve, '')); return v?.set({ sleeve: now.sleeve, frame: fr(), face: v.face0 }); }, poke: k => v?.poke(k), dispose() { dead = true; v?.dispose(); v = null; } };
}
// A small one for a list, always moving a little. A weak phone keeps the picture.
export function small(sleeve, w, pic, shell = '') { const el = h('i.cusmall', { style: { width: w + 'px', height: Math.round(w * 1.4) + 'px' } }, pic || backImg(sleeve, '')); if (prefs.quality === 'low') el.classList.add('flat'); else import('./sleeve3d.js').then(async m => { for (let i = 0; i < 20 && !el.isConnected; i++) await new Promise(r => setTimeout(r, 40)); if (!el.isConnected) return; const v = m.sleeveView({ w, h: Math.round(w * 1.4), sleeve, frame: frameOf(shell, sleeve), small: true, tilt: -.1 }); el.append(v.el); }).catch(() => { /* its picture stays */ }); return el; }
// What a deck's sleeves are made of, in a few words.
export const madeOf = (shell, sleeve) => { const f = frameOf(shell, sleeve); return f ? `${frameNamed(f.id).name}, ${THICK[f.t - 1][1].toLowerCase()}` : 'Thin sleeve'; };
// The choices: how thick, and which frame. now: what's chosen, sleeve: what's on the back, set: what to do with a new choice.
export function frameChoice({ now, sleeve, set }) {
  let cur = now, sl = sleeve; const box = h('div.frs'), pick = (k, t) => { const v = k === 'none' ? 'none.2' : `${k}.${t}`; cur = v; audio.sfx('tap2', { v: .6 }); draw(); set(cur); };
  const draw = () => {
    const { k, t } = splitShell(cur), own = ownFrame(sl), bare = !frameOf(cur, sl), tile = (id, name, say, pic, on) => h('button.frt', { type: 'button', class: on ? 'on' : '', 'aria-pressed': String(on), 'aria-label': `${name}${say ? `. ${say}` : ''}`, title: say, onclick: () => pick(id, t) }, h('i', { class: pic ? '' : 'bare' }, pic && h('img', { src: `assets/frames/${pic}.webp`, alt: '', draggable: false, loading: 'lazy' })), h('span', name));
    const at = box.querySelector('.frl')?.scrollLeft || 0; box.replaceChildren(h('b.frh', 'Thickness'), h('div.seg.frk', THICK.map(([n, l]) => h('button', { type: 'button', 'aria-pressed': String(!bare && t === n), onclick: () => pick(bare ? (own ? 'own' : 'glass') : k, n) }, h('span', h('i', { style: { height: 2 + n * 3 + 'px' } }), l)))), h('b.frh', 'Frame'), h('div.frl', tile('own', own ? 'Made for it' : 'Automatic', own ? frameNamed(own).name : 'Your card backs with a frame of their own get it', own, k === 'own'), tile('none', 'No frame', 'Just the sleeve', '', k === 'none'), FRAMES.map(f => tile(f.id, f.name, f.say, f.id, k === f.id)))); box.querySelector('.frl').scrollLeft = at;
  }; draw(); return { el: box, set(v, s) { cur = v ?? cur; sl = s ?? sl; draw(); } };
}
