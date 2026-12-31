// Trying a deck out alone: a small panel that says what your next card is likely to be, and starts you over whenever you like.
import { h, icon, btn, ibtn, sheet } from './ui.js';
import { prefs, savePrefs } from './store.js';
import { isLand, kind } from '../shared/roles.js';
import * as audio from './audio.js';
// On a phone, either way up, there's no room for it beside the buttons: there it stays a small tab, and opens as a window over the table.
const tight = matchMedia('(max-width:600px),(max-height:480px)');
const pct = x => (x > 0 && x < .005 ? 'under 1%' : Math.round(x * 100) + '%');
// What's left in a library, by kind: [[what, how many, the chance the next card is one]], the likeliest first and lands always on top.
export function odds(defs) {
  const n = {}; for (const d of defs) { const k = isLand(d) ? 'Land' : kind(d); n[k] = (n[k] || 0) + 1; } const all = defs.length || 1, land = n.Land || 0; delete n.Land;
  return [['Land', land, land / all], ...Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v, v / all])];
}
export class Practice {
  constructor(g) {
    this.g = g; this.open = prefs.odds ?? true; this.el = h('aside.prac', { 'aria-label': 'Practice' }); this.card = null; g.root.classList.add('solo'); g.root.append(this.el);
    this.turned = () => { if (!this.el.isConnected) return tight.removeEventListener('change', this.turned); this.win?.close(); if (this.n != null) this.draw(true); }; tight.addEventListener('change', this.turned);
  }
  get net() { return this.g.net; }
  lib() { const s = this.net.s, p = s.players.me; return p.zones.library.map(i => s.defs[s.cards[i].def]).filter(Boolean); }
  again() { this.card?.remove(); this.card = null; this.told = false; this.g.setMode(null); this.g.select(null); document.querySelectorAll('.sheetwrap').forEach(e => e.remove()); this.net.again(); }
  toggle() { if (tight.matches) return this.window(); this.open = !this.open; savePrefs({ odds: this.open }); audio.sfx('click'); this.draw(true); }
  window() {
    audio.sfx('click'); const body = h('div.pbody.pwin'), s = this.win = sheet('Practice', body, { onclose: () => { if (this.win === s) this.win = null; } }); this.g.follow(s.el, () => { const k = this.lib().length + '|' + this.g.view.players.dummy?.life; if (body.dataset.sig !== k) { body.dataset.sig = k; body.replaceChildren(...this.inside(s)); } });
  }
  draw(force) {
    const v = this.g.view, me = this.g.my, on = v.status === 'playing' && v.turn.n > 0; if (this.n !== v.solo.n) { this.n = v.solo.n; this.card?.remove(); this.card = null; this.told = false; } this.el.hidden = !on; if (!on) return;
    const lib = this.lib(), open = this.open && !tight.matches, sig = [lib.length, v.turn.n, v.players.dummy?.life, open, me.life, v.solo.n].join(); if (sig === this.sig && !force) return; this.sig = sig;
    this.el.classList.toggle('shut', !open);
    this.el.replaceChildren(h('header', h('button.ptog', { type: 'button', ...(tight.matches ? { 'aria-haspopup': 'dialog' } : { 'aria-expanded': String(open) }), onclick: () => this.toggle() }, h('b', `Turn ${v.turn.n}`), h('span', lib.length ? `Land next: ${pct(odds(lib)[0][2])}` : 'No cards left'), icon('down')), ibtn('Start over with a new hand', 'shuffle', () => this.again(), 'pagain')), ...(open ? [h('div.pbody', ...this.inside())] : []));
  }
  // What it knows: the chances for your next card, what you've dealt, and the way out.
  inside(s) {
    const v = this.g.view, lib = this.lib(), o = odds(lib), dealt = v.settings.life - (v.players.dummy?.life ?? v.settings.life), seven = lib.length ? 1 - Array.from({ length: Math.min(3, lib.length) }, (_, i) => (lib.length - o[0][1] - i) / (lib.length - i)).reduce((a, b) => a * Math.max(0, b), 1) : 0;
    // In the window the buttons come first: at the bottom they'd sit right where End turn is.
    const row = h('div.row', btn('Start over', 'shuffle', () => { s?.close(); this.again(); }, s ? 'go' : 'sm go'), btn('Edit deck', 'back', () => { s?.close(); this.g.onleave(); }, s ? '' : 'sm'));
    return [s && row, h('h4', `Your next card, from ${lib.length} left`), h('div.podds', o.slice(0, 6).map(([k, n, p]) => h('div', h('span', k), h('i', { style: { '--v': p } }), h('b', pct(p)), h('small', String(n))))), h('p', `A land in your next three cards: ${pct(seven)}`), dealt > 0 && h('p', `Dealt to the dummy: ${dealt}`), !s && row].filter(Boolean);
  }
  // The dummy is beaten, or you are. Either way you can carry on, start over or go and change the deck.
  end(e) {
    if (this.told && e.pid !== this.g.view.me || this.card) return; const v = this.g.view, won = e.pid !== v.me, n = v.turn.n; this.told = true; audio.sting(won);
    const shut = () => { this.card?.remove(); this.card = null; };
    setTimeout(() => { if (this.n !== v.solo.n || !this.g.root.isConnected) return; this.card = h('div.pend', { role: 'dialog', 'aria-label': won ? 'The dummy is beaten' : 'You would be out' }, h('h2', won ? `Won on turn ${n}` : `Out on turn ${n}`), h('p', won ? `${e.why.replace(/^ran/, 'The dummy ran').replace(/^was/, 'The dummy was').replace(/^took/, 'The dummy took')}. Against real opponents, count on a few turns more.` : 'In a real game you’d be out now.'), h('div.row.mid', btn('Start over', 'shuffle', () => this.again(), 'go big'), btn('Keep going', 'play', shut, 'big'), btn('Back to the deck', 'back', () => this.g.onleave(), 'big'))); this.g.root.append(this.card); }, won ? 900 : 300);
  }
}
