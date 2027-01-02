// Tapping a deck during a game: its sleeves come alive right there on the table, and what you can do with it stands beside it.
// From here you can also pick one up: turn it round, tilt it, and see everything it does.
import { h, icon, btn, ibtn, ask, sheet, noGhost } from './ui.js';
import { sleeveName } from './art.js';
import { closeup, sleeveSound } from './closeup.js';
import { popOf, skinOf } from './living.js';
import { sfx } from './audio.js';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, small = () => innerWidth <= 600 || innerHeight <= 480;
const SAYS = { Draw: 'Draw a card', 'Draw…': 'Draw several cards', Search: 'Search your library', Reveal: 'Reveal the top card to everyone', Sleeves: 'Look at the sleeves up close' };
export class DeckPop {
  constructor(g) { this.g = g; this.n = 0; }
  // A tap. The first one opens it, and every one after that sets off the next thing those sleeves can do.
  tap(pid, at) {
    const g = this.g, p = g.view.players[pid]; this.n++; const woke = g.board.wake(pid); if (woke) sleeveSound(woke.sleeve, woke.what); else sfx('click'); if (g.net.lesson) return pid === g.view.me ? g.library() : g.playerSheet(pid); if (this.pid === pid && this.el) return; this.shut(); this.pid = pid; this.at = at; this.left = -1;
    const mine = pid === g.view.me, go = f => () => { this.shut(); f(); }, b = (l, i, f, cls = '') => h('button', { type: 'button', class: cls, title: SAYS[l] || l, onclick: go(f) }, icon(i), h('span', l)), act = a => () => g.act(a), many = (title, f) => async () => { const x = parseInt(await ask(title, { input: { type: 'number', value: '1' }, ok: 'Go' }), 10); if (x > 0) f(x); };
    const free = mine && !g.view.rules && !p.out; this.count = h('small'); this.el = h('div.dpop', { role: 'dialog', 'aria-label': mine ? 'Your library' : `${p.name}’s library`, class: free ? 'full' : '' }, h('header', h('b', mine ? 'Your library' : p.name), this.count, ibtn('Close', 'close', () => this.shut(), 'x')),
      h('div.dpl', free && [b('Draw', 'cards', act({ a: 'draw' }), 'go'), b('Search', 'search', act({ a: 'peek', mode: 'search' })), b('Shuffle', 'shuffle', act({ a: 'shuffle' })), b('Draw…', 'cards', many('Draw how many?', n => g.act({ a: 'draw', n }))), b('Scry…', 'eye', many('Scry how many?', n => g.act({ a: 'peek', mode: 'scry', n }))), b('Surveil…', 'eye', many('Surveil how many?', n => g.act({ a: 'peek', mode: 'surveil', n }))), b('Mill…', 'mill', many('Mill how many?', n => g.act({ a: 'mill', n }))), b('Reveal', 'star', act({ a: 'reveal', top: true }))],
        b('Sleeves', 'full', () => deckClose(g, pid), 'see'), !mine && b(small() ? 'Player' : 'About them', 'user', () => g.playerSheet(pid))));
    g.root.append(this.el); if (window.event?.type === 'pointerup') noGhost(this.el); this.place(); requestAnimationFrame(() => this.el?.classList.add('on'));
    this.out = e => { if (this.el?.contains(e.target)) return; const n = this.n, end = () => { removeEventListener('pointerup', end, true); removeEventListener('pointercancel', end, true); setTimeout(() => { if (this.n === n) this.shut(); }, 0); }; addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true); }; this.key = e => { if (e.key === 'Escape') { e.stopPropagation(); this.shut(); } }; addEventListener('pointerdown', this.out, true); addEventListener('keydown', this.key, true);
  }
  // Beside the deck, wherever that is on the screen now, and never on top of it.
  place() {
    const e = this.el, g = this.g; if (!e) return; const p = g.view?.players[this.pid]; if (!p || g.view.status !== 'playing') return this.shut(); if (this.left !== p.zones.library) { this.left = p.zones.library; this.count.textContent = plural(this.left, 'card'); } const W = g.root.clientWidth, H = g.root.clientHeight, w = e.offsetWidth, hh = e.offsetHeight, r = g.flat?.on ? null : g.board.deckRect(this.pid), a = r || { l: this.at?.x ?? W / 2, r: this.at?.x ?? W / 2, t: this.at?.y ?? H / 2, b: this.at?.y ?? H / 2 }, wide = r && g.board.seats.get(this.pid).deck.beast ? r.r - r.l : 0, m = 8, top = Math.min(H * .2, (g.phases?.getBoundingClientRect().bottom || 50) + 6), low = H - Math.min(H * .2, g.stage.pad.bottom) - m, fit = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
    // Above it if there's room, or else to one side. Where somebody climbs out of the deck they get room too, unless there is none.
    let x, y; for (const k of wide ? [1, 0] : [0]) { const l = a.l - wide * .38 * k, rr = a.r + wide * .38 * k, t = a.t - wide * .72 * k; x = fit((a.l + a.r) / 2 - w / 2, m, W - w - m); y = t - hh - 10; if (y >= top) break; y = fit((a.t + a.b) / 2 - hh / 2, top, low - hh); if (l - w - 12 >= m) { x = l - w - 12; break; } if (rr + w + 12 <= W - m) { x = rr + 12; break; } }
    e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  }
  shut() { if (!this.el) return; this.el.remove(); this.el = null; this.pid = null; removeEventListener('pointerdown', this.out, true); removeEventListener('keydown', this.key, true); }
}
// The sleeve in your hand: drag to turn it, tap to see what it does.
export function deckClose(g, pid) {
  const v = g.view, p = v.players[pid], mine = pid === v.me, boss = Object.values(v.cards).find(c => c.commander && c.owner === pid && !c.hidden), low = innerHeight < 480, pop = popOf(p.sleeve), w = Math.round((low ? Math.min(190, innerHeight * .5) : Math.min(270, innerWidth * .62, innerHeight * .36)) * (pop ? .88 : 1)), name = sleeveName(p.sleeve);
  const c = closeup({ w, sleeve: p.sleeve, def: boss ? g.def(boss) : null, cls: 'big' }), s = sheet(mine ? 'Your sleeves' : `${p.name}’s sleeves`, h('div.dclose', c.el, h('div.dcs', h('b', name), h('span', pop?.say || skinOf(p.sleeve)?.from || '')), h('p.dim', matchMedia('(pointer:coarse)').matches ? 'Drag to turn it round. Tap it to wake it up.' : 'Drag to turn it round. Click it to wake it up.'), mine && !v.players[pid].out && !g.net.lesson && btn('Change sleeves', 'cards', async () => { s.close(); (await import('./look.js')).pickLook(g.app || globalThis.warhearth, 'sleeve'); }, 'quiet')), { cls: 'dcsheet', onclose: () => c.dispose() }); c.go.then(() => { if (c.el.isConnected) setTimeout(() => { c.poke(pop ? 'attack' : 'boss'); if (pop) sleeveSound(p.sleeve, 'attack'); }, 260); }); return s;
}
