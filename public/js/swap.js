// The swap table: one card comes out, one goes in, side by side. The best pick is already there with its reasons, others are a tap away, and one button swaps them.
import { h, $, icon, btn, sheet, cost, rich, leaf } from './ui.js';
import { cardImg } from './art.js';
import { Grow } from './grow.js';
import * as audio from './audio.js';
import { wordList } from './crier.js';
import { worth } from './worth.js';
import { still as lessMotion } from './comfort.js';
const calm = () => lessMotion();
// The regular card panel: both sides, the rules text, its numbers, what each keyword means, and what it sells for (not in the middle of a game).
const page = (def, game) => h('div.one', h('div', def.faces.map((f, i) => cardImg(def, i, { eager: true, big: true }))), h('div', def.faces.map(f => [def.faces.length > 1 && h('p.rdn', h('b', f.name)), h('p', cost(f.cost), ' ', f.type, f.p != null && h('b.rdpt', `${f.p}/${f.t}`), f.loy != null && h('b.rdpt', `Loyalty ${f.loy}`)), h('p.otext', rich(f.text))]), wordList(def.faces.map(f => f.text).join('\n')), !game && worth(def)));
// Reading a card. With a list of cards you can go on to the next one without closing it.
export function readCard(def, game, list, at = 0) {
  const l = list?.length > 1 ? list : null, one = h('div.leafed', page(def, game)), s = sheet(def.name, one, { cls: 'readc' }); if (!l) return s;
  s.body.append(leaf(at, l.length, s.body, i => { const d = l[i]; one.replaceChildren(page(d, game)); s.el.querySelector('h2').textContent = d.name; s.el.setAttribute('aria-label', d.name); s.body.scrollTop = 0; })); return s;
}
// A card in a grid that opens that panel.
export function openCard(def, img, ...more) {
  const b = h('button.gcr', { type: 'button', 'aria-label': `Read ${def.name}`, onclick: () => { const l = [...(b.closest('.cgrid')?.querySelectorAll('.gcr') || [])].filter(x => x.offsetWidth); readCard(def, false, l.map(x => x.reads), l.indexOf(b)); } }, img); b.reads = def; return h('div.gc', b, ...more);
}
// title; side: which card you're choosing, 'out' or 'in'; other: the one that's settled (none when a deck only has to lose a card); names: what to call the two sides;
// ok: the button; mid: the sign between the two; run(pick): does it; head: the words over the best picks; below: what follows them; power(pick): what it does to the grade; note, extra: under the button.
export function swapTable({ title, side, other, names = ['Comes out', 'Goes in'], ok = ['Swap them', 'shuffle'], mid = 'shuffle', run, head, below, power, note, extra = [], onclose }) {
  let now = null, touched = false, over = false, turn = 0; const mine = h('figure', { class: side === 'out' ? 'o' : 'i' }), fig = (el, def, l) => el.replaceChildren(h('button.bcard', { type: 'button', 'aria-label': def ? `Read ${def.name}` : l, disabled: !def, onclick: () => def && readCard(def) }, def ? cardImg(def, 0, { eager: true }) : h('span.bwait', h('div.ember'))), h('figcaption', h('small', l), h('b', def ? def.name.split(' // ')[0] : ' '))), theirs = other && h('figure', { class: side === 'out' || mid === 'plus' ? 'i' : 'o' }); if (other) fig(theirs, other, names[side === 'out' ? 1 : 0]);
  const talk = h('div.btalk', { 'aria-live': 'polite' }), beware = h('p.bhold', { hidden: true }), strip = h('div.bstrip'), best = h('section.bbest', { hidden: true }, h('h3', head), strip), go = btn(ok[0], ok[1], () => act(), 'go'), duel = h('div.bduel', side === 'out' ? [mine, other && [h('i.car', icon('shuffle')), theirs]] : [theirs, h('i.car', icon(mid)), mine]);
  const act = async () => { if (!now || over) return; over = true; go.disabled = true; duel.classList.add('go'); audio.sfx('draw'); if (!calm()) await new Promise(r => setTimeout(r, 560)); audio.sfx('play', { v: .7 }); s.close(); run(now); };
  const mark = () => { for (const b of s.el.querySelectorAll('[data-pick]')) b.setAttribute('aria-pressed', String(b.pick?.def === now?.def)); };
  const show = (p, by) => {
    if (over) return; const same = p?.def === now?.def; now = p; if (by) touched = true; go.disabled = !p; const l = names[side === 'out' ? 0 : 1]; if (!same || !p) { fig(mine, p?.def, l); if (p && by && !calm()) mine.animate([{ transform: `translateY(14px) scale(.94)`, opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,.9,.3,1.1)' }); }
    const pw = h('p.pshift', { hidden: true }); talk.replaceChildren(...(p ? [p.why?.length ? h('ul.bwhy', p.why.map(t => h('li', icon('check'), h('span', t)))) : !p.hold?.length && h('p.dim', side === 'out' ? 'Nothing stands out about this one, for or against.' : 'A fair fit for this deck.'), ...(p.hold || []).map(t => h('p.bhold', icon('shield'), h('span', t))), pw].filter(Boolean) : [])); mark();
    if (by) { const box = s.body, y = duel.getBoundingClientRect().top - box.getBoundingClientRect().top; if (y < -40) box.scrollBy({ top: y - 8, behavior: calm() ? 'auto' : 'smooth' }); }
    const my = ++turn; if (p && power) setTimeout(() => { if (my !== turn) return; const t = power(p); if (t) { pw.hidden = false; pw.append(icon('bolt'), t); } }, 60);
  };
  const tile = (p, top) => { const b = h('button.gc.bopt', { type: 'button', 'data-pick': '', 'aria-label': [p.def.name, ...(p.tags || [])].join('. '), onclick: () => show(p, true) }, top && h('em.btop', 'Best'), cardImg(p.def, 0, { small: !top }), h('span', ...(p.tags || []).slice(0, 2).map(t => h('i', t)))); b.pick = p; return b; };
  const body = h('div.bench', { class: other ? '' : 'alone' }, h('div.bside', duel, beware, talk), h('div.bpicks', best, below), h('div.bgo', h('div.row', extra, go), note && h('p.dim', note)));
  document.querySelectorAll('.toasts .toast').forEach(t => t.remove()); // an old message would sit on the button
  const s = sheet(title, body, { wide: true, cls: 'swaps', onclose: () => { grow.destroy(); onclose?.(); } }), grow = new Grow({ room: () => innerWidth, dock: () => ({ left: 0, right: innerWidth }), calm: calm() }); show(null);
  return {
    s, tile, show, mark, get now() { return now; }, get touched() { return touched; }, close: () => s.close(),
    // Something to know about the card that's already settled.
    warn(t) { beware.hidden = !t; if (t) beware.replaceChildren(icon('shield'), h('span', t)); },
    // The best picks, first one chosen, unless you've already made up your mind.
    best(list, n = 6) { if (over || !s.el.isConnected) return; best.hidden = !list.length; strip.replaceChildren(...list.slice(0, n).map((p, i) => tile(p, i === 0))); if (!touched) show(list[0] || null); mark(); },
  };
}
