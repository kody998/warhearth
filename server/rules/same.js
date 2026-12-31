// The same question over and over, answered the same way each time: a life loop that wants to know who loses it, a "may" on every creature that enters.
// After two of the same answer in a row the player can leave the rest to the table: "Keep choosing Bramble", "Always yes".
// It only ever gives an answer the player gave themselves, to the same question, for as long as the rules allow it, and never past the end of the turn.
import { kindOf, plain } from './view.js';
const bare = s => plain(s).replace(/\d+/g, '#');
// The one thing a question like that asks for, or null when it's about more than that.
const asks = p => (p && kindOf(p) === 'pick' && !p.opening && !p.starterChoice && (p.selectableMin || 1) < 2 ? (p.selectablePlayers?.length || p.selectable?.length ? bare(p.message) : p.ok?.enabled && p.cancel?.enabled && !p.selectableStack?.length ? `?${bare(p.message)}` : null) : null), wants = m => (m.kind === 'option' && m.labels?.length ? `${bare(m.message ?? m.title)}|${m.labels.join('|')}` : null);

export class Same {
  constructor(g) { this.g = g; }
  of(seat) { const n = seat.mirror.game.Turn; if (!seat.same || seat.same.turn !== n) seat.same = { turn: n, by: new Map() }; return seat.same.by; }
  note(seat, q, v, say) { if (q == null || v == null) return; const by = this.of(seat), s = by.get(q); if (s?.v === v) s.n++; else by.set(q, { v, n: 1, on: false, say }); }
  // What the player just chose: a player or a card on the table, or an answer in a window.
  chose(seat, key) { this.note(seat, asks(seat.prompt), key); }
  // Yes or no, asked with the two big buttons.
  pressed(seat, what) { const q = asks(seat.prompt); if (q?.[0] === '?') this.note(seat, q, what, seat.prompt[what]?.label); }
  said(seat, m, value) { this.note(seat, wants(m), typeof value === 'number' ? value : null, m.labels?.[value]); }
  legal(seat, key) { const p = seat.prompt; if (key === 'ok' || key === 'cancel') return !!p[key]?.enabled; return [...(p.selectablePlayers || []).map(r => r.ref ?? r), ...(p.selectable || []).map(r => r.ref ?? r)].includes(key); }
  // For the screen: what could be kept, and what is being kept.
  offer(seat) { const s = this.of(seat).get(asks(seat.prompt)); return s && s.n > 1 && !s.on && this.legal(seat, s.v) ? s.v : null; }
  offers(seat, m) { const s = this.of(seat).get(wants(m)); return s && s.n > 1 && !s.on ? s.v : null; }
  kept(seat) { return [...this.of(seat).values()].filter(s => s.on); }
  keep(seat, on) {
    const by = this.of(seat); if (!on) { for (const s of by.values()) Object.assign(s, { on: false, n: 0 }); return this.g.soon(seat); }
    const m = [...seat.asks.values()][0], s = by.get(m ? wants(m) : asks(seat.prompt)); if (!s || s.n < 2) return; s.on = true; if (m) { this.answers(seat, m); this.g.refresh(); } else this.step(seat);
  }
  // True: it has been answered.
  answers(seat, m) { const s = this.of(seat).get(wants(m)); if (!s?.on || s.v >= m.labels.length) return false; seat.asks.delete(m.id); this.g.loops.heard(seat, 'reply', s.v, m); seat.link.send('reply', { id: m.id, value: s.v }); return true; }
  step(seat) {
    if (seat.busy || seat.asks.size || !seat.live) return false; const q = asks(seat.prompt), s = q != null && this.of(seat).get(q); if (!s?.on) return false;
    if (!this.legal(seat, s.v)) { this.of(seat).delete(q); this.g.soon(seat); return false; } // they're out, or it's gone: the player chooses again
    if (s.say) { this.g.send(seat, s.v); return true; } const pl = seat.mirror.list(seat.mirror.game.Players).find(x => x.$key === s.v); this.g.send(seat, ...(pl ? ['selectPlayer', { key: s.v }] : ['selectCard', { key: s.v, menu: false, x: 0, y: 0 }])); return true;
  }
}
