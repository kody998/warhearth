// Your playing screen, the way you like it: tap a part to hide it or bring it back, right on the table. Phones and computers each keep their own layout.
import { h, icon, btn, ibtn, sheet } from './ui.js';
import { prefs, savePrefs } from './store.js';
import * as audio from './audio.js';
const small = () => matchMedia('(max-width:600px),(max-height:480px)').matches;
// [what it's called, where it is on the screen, what happens when it's off]
export const PARTS = {
  names: ['Player names', '.chips', 'Faces and life only'],
  steps: ['Steps of the turn', '.phasebar', 'The turn button still says what’s next'],
  undo: ['Take back', '.tools .tb', 'It’s in the menu'],
  view: ['Your view', '.tools .vb', 'It’s in the menu'],
  chat: ['Messages', '.tools .lg', 'It’s in the menu, and comes back when somebody writes'],
  life: ['Life buttons', '.lifebox:not(.plain) .ibtn', 'Tap your life to change it'],
  lands: ['Land lights', '.gems', ''],
  quick: ['Draw and Untap', '.quick .btn:not(:last-child)', 'They’re under More'],
};
// Two more that have no fixed place on the screen.
const LOOSE = { calls: ['Messages about what just happened', 'You can still read them from the menu'], tips: ['Tips', ''] };
export const LAYOUTS = { full: ['Full', []], clean: ['Clean', ['view', 'chat', 'life', 'quick']], bare: ['Bare', ['names', 'steps', 'undo', 'view', 'chat', 'life', 'lands', 'quick', 'calls', 'tips']] };
export const SIZES = [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']];
const kind = () => (small() ? 'phone' : 'wide'), known = k => k in PARTS || k in LOOSE;
export const layout = (k = kind(), all = prefs.hud) => { const o = all?.[k] || {}; return { off: Array.isArray(o.off) ? o.off.filter(known) : [...LAYOUTS[k === 'phone' ? 'clean' : 'full'][1], ...(prefs.calls === false ? ['calls'] : [])], hand: SIZES.some(s => s[0] === o.hand) ? o.hand : 'm' }; };
export const named = off => Object.keys(LAYOUTS).find(k => LAYOUTS[k][1].length === off.length && LAYOUTS[k][1].every(x => off.includes(x))) || '';
export const hides = k => layout().off.includes(k);
const keep = o => savePrefs({ hud: { ...prefs.hud, [kind()]: { ...layout(), ...o } } });
export const sizeHand = hand => keep({ hand }), kindOf = kind;
export const show = (k, on) => { const { off } = layout(); keep({ off: on ? off.filter(x => x !== k) : [...new Set([...off, k])] }); };
export function dress(g) { const l = layout(), r = g.root; r.dataset.off = g.net.lesson ? '' : l.off.join(' '); r.dataset.hand = l.hand; r.classList.toggle('slim', !g.view?.rules && !g.net.lesson && l.off.includes('life') && l.off.includes('quick') && !r.classList.contains('tidying')); if (g.board && g.view) { g.fan(); g.settle(); } }
// What the menu has to offer in place of the buttons you put away.
export function stowed(g, close) {
  const go = f => () => { close(); f(); }, b = (k, l, i, f, o = {}) => hides(k) && btn(l, i, go(f), 'sm', o), l = [b('undo', 'Take back', 'undo', () => g.act({ a: 'undo' }), { disabled: g.backBtn.disabled }), b('view', 'Change view', 'viewmid', () => g.nextView()), b('chat', 'Messages', 'chat', () => g.toggleLog(true))].filter(Boolean); return l.length ? h('div.stowed', l) : null;
}
// The table stays live underneath. Every part gets a frame with an eye on it.
export function tidy(g) {
  document.querySelector('.tidy')?.remove(); g.setMode?.(null); g.select?.(null); if (g.logOpen) g.toggleLog(false); if (g.board?.focus) g.board.home(); const root = g.root, frames = h('div.tfs'), card = h('div.tdcard', { role: 'dialog', 'aria-label': 'Your screen' }), el = h('div.tidy', frames, card); let gone = false;
  const flip = k => { show(k, hides(k)); audio.sfx('click'); now(); };
  const area = q => { const l = [...root.querySelectorAll(q)].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height); return l.length && { x: Math.min(...l.map(r => r.left)), y: Math.min(...l.map(r => r.top)), r: Math.max(...l.map(r => r.right)), b: Math.max(...l.map(r => r.bottom)) }; };
  const place = () => { if (gone) return; const { off } = layout(), l = []; for (const [k, [name, q]] of Object.entries(PARTS)) { const a = area(q); if (!a) continue; const on = !off.includes(k); l.push(h('button.tf', { type: 'button', 'aria-pressed': String(on), 'aria-label': `${name}: ${on ? 'showing. Tap to hide' : 'hidden. Tap to show'}`, title: name, style: { left: a.x - 4 + 'px', top: a.y - 4 + 'px', width: a.r - a.x + 8 + 'px', height: a.b - a.y + 8 + 'px' }, onclick: () => flip(k) }, h('i', icon(on ? 'eye' : 'eyeoff')))); } const sig = l.map(e => e.style.cssText + e.ariaPressed).join(); if (sig === place.sig) return; place.sig = sig; const at = [...frames.children].indexOf(document.activeElement); frames.replaceChildren(...l); if (at >= 0) frames.children[at]?.focus(); };
  const now = () => {
    dress(g); const { off, hand } = layout(), pre = named(off), away = Object.entries(PARTS).filter(([k]) => off.includes(k) && !(['quick', 'life'].includes(k) && root.classList.contains('ruled'))), seg = (l, cur, f, label) => h('div.seg', { role: 'group', 'aria-label': label }, l.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === cur), onclick: () => { audio.sfx('click'); f(k); } }, t)));
    card.replaceChildren(h('header', h('h2', 'Your screen'), ibtn('Done', 'check', done, 'round')), h('p', 'Tap any part of the screen to hide it or bring it back.'), seg(Object.entries(LAYOUTS).map(([k, [t]]) => [k, t]), pre, k => { keep({ off: [...LAYOUTS[k][1]] }); now(); }, 'Ready-made layouts'),
      h('div.trow', h('span', 'Cards in your hand'), seg(SIZES, hand, k => { keep({ hand: k }); now(); }, 'Size of the cards in your hand')), ...Object.entries(LOOSE).map(([k, [t]]) => h('label.tog', h('span', t), h('input', { type: 'checkbox', checked: !off.includes(k), onchange: () => flip(k) }))),
      h('p.dim', { 'aria-live': 'polite' }, away.length ? away.slice(-1).map(([, [n, , how]]) => `${n}: hidden. ${how ? how + '.' : ''}`) : 'Everything is showing.')); place();
  };
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); done(); } }, t = setInterval(() => { if (!root.isConnected) return done(); place(); }, 260); addEventListener('resize', now); addEventListener('keydown', key, true);
  function done() { gone = true; clearInterval(t); removeEventListener('resize', now); removeEventListener('keydown', key, true); el.remove(); root.classList.remove('tidying'); if (root.isConnected) dress(g); audio.sfx('page'); }
  root.classList.add('tidying'); document.body.append(el); now(); audio.sfx('page'); return { el, done };
}
