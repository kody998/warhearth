// Trying a deck out alone: a small panel that says what your next card is likely to be, and starts you over whenever you like.
import { h, icon, btn, ibtn, sheet } from './ui.js';
import { prefs, savePrefs } from './store.js';
import { odds } from '../shared/roles.js';
export { odds };
import * as audio from './audio.js';
// On a phone, either way up, there's no room for it beside the buttons: there it stays a small tab, and opens as a window over the table.
const tight = matchMedia('(max-width:600px),(max-height:480px)');
const pct = x => (x > 0 && x < .005 ? 'under 1%' : Math.round(x * 100) + '%');
export class Practice {
  constructor(g) {
    this.g = g; this.open = prefs.odds ?? true; this.el = h('aside.prac', { 'aria-label': 'Practice' }); this.card = null; g.root.classList.add('solo'); g.root.append(this.el);
    this.turned = () => { if (!this.el.isConnected) return tight.removeEventListener('change', this.turned); this.win?.close(); if (this.n != null) this.draw(true); }; tight.addEventListener('change', this.turned);
  }
  get net() { return this.g.net; }
  // How many cards are left, and what they are by kind. Under the full rules the server works that out from the deck and the cards seen so far.
  left() { const v = this.g.view; if (v.rules) return { n: v.players[v.me].zones.library, o: v.solo.left }; const s = this.net.s, l = s.players.me.zones.library.map(i => s.defs[s.cards[i].def]).filter(Boolean); return { n: l.length, o: odds(l) }; }
  // `free`: a first mulligan. Seven new cards for nothing is what it would be at a full table, so it's a new deal; the ones after it cost a card.
  again(free = false) { this.freed = free === true; this.card?.remove(); this.card = null; this.told = false; this.g.setMode(null); this.g.select(null); document.querySelectorAll('.sheetwrap').forEach(e => e.remove()); this.net.again ? this.net.again() : this.net.act({ a: 'solo' }); }
  toggle() { if (tight.matches) return this.window(); this.open = !this.open; savePrefs({ odds: this.open }); audio.sfx('click'); this.draw(true); this.g.flat?.draw(); }
  window() {
    audio.sfx('click'); const body = h('div.pbody.pwin'), s = this.win = sheet('Practice', body, { onclose: () => { if (this.win === s) this.win = null; } }); this.g.follow(s.el, () => { const k = this.left().n + '|' + this.g.view.players.dummy?.life; if (body.dataset.sig !== k) { body.dataset.sig = k; body.replaceChildren(...this.inside(s)); } });
  }
  draw(force) {
    const v = this.g.view, me = this.g.my, on = v.status === 'playing' && v.turn.n > 0; if (this.n !== v.solo.n) { this.n = v.solo.n; this.card?.remove(); this.card = null; this.told = false; } this.el.hidden = !on; if (!on) return;
    const { n: size, o } = this.left(), open = this.open && !tight.matches, sig = [size, v.turn.n, v.players.dummy?.life, open, me.life, v.solo.n].join(); if (sig === this.sig && !force) return; this.sig = sig;
    this.el.classList.toggle('shut', !open);
    this.el.replaceChildren(h('header', h('button.ptog', { type: 'button', ...(tight.matches ? { 'aria-haspopup': 'dialog' } : { 'aria-expanded': String(open) }), onclick: () => this.toggle() }, h('b', `Turn ${v.turn.n}`), h('span', size ? `Land next: ${pct(o[0][2])}` : 'No cards left'), icon('down')), ibtn('Start over with a new hand', 'shuffle', () => this.again(), 'pagain')), ...(open ? [h('div.pbody', ...this.inside())] : []));
  }
  // It ends above your deck, which is there to be tapped. What doesn't fit scrolls.
  fit() {
    if (this.el.hidden || !this.open || tight.matches || performance.now() < (this.next || 0)) return; this.next = performance.now() + 200; const g = this.g, e = this.el, r = g.flat?.on ? null : g.board.deckRect(g.view.me), room = r ? Math.round(r.t - e.offsetTop - 8) : 0;
    const cap = !r || r.r < e.offsetLeft - 6 ? 0 : room > 230 ? room : this.cap || 0; if (Math.abs(cap - (this.cap || 0)) > 3) { this.cap = cap; e.style.maxHeight = cap ? `min(${cap}px, calc(100% - 116px - var(--st,0px) - var(--turnh,190px)))` : ''; }
  }
  // What it knows: the chances for your next card, what you've dealt, and the way out.
  inside(s) {
    const v = this.g.view, { n: size, o } = this.left(), all = o.reduce((s, x) => s + x[1], 0), dealt = v.settings.life - (v.players.dummy?.life ?? v.settings.life), seven = all ? 1 - Array.from({ length: Math.min(3, all) }, (_, i) => (all - o[0][1] - i) / (all - i)).reduce((a, b) => a * Math.max(0, b), 1) : 0;
    // In the window the buttons come first: at the bottom they'd sit right where End turn is.
    const row = h('div.row', btn('Start over', 'shuffle', () => { s?.close(); this.again(); }, s ? 'go' : 'sm go'), btn('Edit deck', 'back', () => { s?.close(); this.g.onleave(); }, s ? '' : 'sm'));
    return [s && row, h('h4', `Your next card, from ${size} left`), h('div.podds', o.slice(0, 6).map(([k, n, p]) => h('div', h('span', k), h('i', { style: { '--v': p } }), h('b', pct(p)), h('small', String(n))))), h('p', `A land in your next three cards: ${pct(seven)}`), dealt > 0 && h('p', `Dealt to the dummy: ${dealt}`), this.mode(s), !s && row].filter(Boolean);
  }
  // Which rules this is played by, said plainly, and the way to the other kind.
  mode(s) { const full = !!this.g.view.rules; return h('div.pmode', h('b', full ? 'Full rules' : 'Free table'), h('span', full ? 'The game works out every card and checks every move.' : 'You move the cards. The game helps with what it’s sure of and leaves the rest to you.'), !full && this.g.net.why && h('span.why', this.g.net.why), this.g.onmode && btn(full ? 'Use the free table' : 'Use the full rules', null, () => { s?.close(); this.g.onmode(full ? 'free' : 'rules'); }, 'sm quiet')); }
  // The dummy is beaten, or you are. Either way you can carry on, start over or go and change the deck.
  end(e) {
    if (this.told && e.pid !== this.g.view.me || this.card) return; const v = this.g.view, won = e.pid !== v.me, n = v.turn.n; this.told = true; audio.sting(won);
    const shut = () => { this.card?.remove(); this.card = null; };
    setTimeout(() => { if (this.n !== v.solo.n || !this.g.root.isConnected) return; this.card = h('div.pend', { role: 'dialog', 'aria-label': won ? 'The dummy is beaten' : 'You would be out' }, h('h2', won ? `Won on turn ${n}` : `Out on turn ${n}`), h('p', won ? !e.why ? 'The dummy is out. Against real opponents, count on a few turns more.' : `${e.why.replace(/^ran/, 'The dummy ran').replace(/^was/, 'The dummy was').replace(/^took/, 'The dummy took')}. Against real opponents, count on a few turns more.` : 'In a real game you’d be out now.'), h('div.row.mid', btn('Start over', 'shuffle', () => this.again(), 'go big'), !v.rules && btn('Keep going', 'play', shut, 'big'), btn('Back to the deck', 'back', () => this.g.onleave(), 'big'))); this.g.root.append(this.card); }, won ? 900 : 300);
  }
}
