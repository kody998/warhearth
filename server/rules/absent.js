// Somebody at a table of friends has lost their connection, and the game waits for them. Anyone there can let them sit out: until they're back they only pass,
// nobody attacks or blocks for them, and a card that needs an answer gets the plainest one. Nobody is thrown out for it, and the moment they're back they play on.
export const GONE = 30; // seconds before anybody is asked about it
// The plainest answer to a question: what the engine itself suggests, and as many as it takes when that isn't enough.
export const plainest = q => { const d = q.default ?? null; return q.options && q.min > 0 && (!d || Array.isArray(d)) && (d?.length || 0) < q.min && q.kind !== 'order' ? [...new Set([...(d || []), ...q.options.keys()])].slice(0, q.min) : d; };
export class Absent {
  constructor(game) { Object.assign(this, { game, sits: new Map(), offer: null }); }
  gone(pid) { const r = this.game.room, p = r.s.players[pid]; return p && !p.bot && !p.connected ? (Date.now() - (r.lost?.[pid] || Date.now())) / 1000 : -1; }
  // Is the game waiting for this player right now?
  owes(seat) { const a = seat.view?.ask; return !!a && !seat.view.players[seat.p.id]?.out && !this.game.gave.includes(seat.p.id) && !!(seat.asks.size || !a.busy && a.kind && a.kind !== 'wait'); }
  // Once a second: who should the others be asked about, and who is back?
  tick() {
    const g = this.game; if (g.over || g.closed || !g.began || g.room.s.first) return; const seats = [...g.table.seats.values()], who = seats.find(s => this.gone(s.p.id) >= GONE && !this.sits.has(s.p.id) && this.owes(s))?.p.id || null;
    for (const pid of this.sits.keys()) if (g.room.s.players[pid]?.connected) this.back(pid); if (who !== this.offer) { this.offer = who; g.refresh(); } for (const s of seats) this.stand(s);
  }
  news() { return this.offer || this.sits.size ? { offer: this.offer, sits: [...this.sits.keys()] } : undefined; }
  say(pid, text) { for (const s of this.game.table.seats.values()) this.game.line(s, { pid, kind: 'away', text }); }
  // One of the others lets them sit out.
  act(pid, a) {
    const g = this.game, s = g.table.seats.get(a.pid), p = g.room.s.players[a.pid]; if (g.room.s.match) return 'In a match, the clock takes care of that.'; if (!s || a.pid === pid || g.table.seats.get(pid)?.view?.players[pid]?.out) return 'You can’t do that from here.'; if (p.connected) return `${p.name} is here.`; if (this.gone(a.pid) < GONE) return `Give ${p.name} a moment to come back.`; if (this.sits.has(a.pid)) return;
    this.sits.set(a.pid, { by: pid, tries: 0, key: null }); this.offer = null; this.say(a.pid, `sits out until they’re back (${g.room.s.players[pid].name} asked for it)`); g.refresh(); this.stand(s);
  }
  back(pid) { if (!this.sits.delete(pid)) return; this.say(pid, 'is back and plays on'); this.game.room.tell?.(pid, 'You’re back. While you were away, the game passed for you.'); this.game.refresh(); }
  // What somebody who sits out does. The same question isn't answered over and over: if it won't take the plainest answer, the game waits after all.
  stand(seat) {
    const g = this.game, s = this.sits.get(seat.p.id); if (!s || g.closed || g.mend.on || !this.owes(seat)) return; const q = [...seat.asks.values()][0], a = seat.view.ask, key = q ? 'q' + q.id : 'n' + seat.promptN, now = Date.now(); if (key !== s.key) Object.assign(s, { key, tries: 0, at: 0 }); if (now - s.at < 900 || s.tries > 5) return; s.at = now; s.tries++; clearTimeout(s.t);
    s.t = setTimeout(() => {
      if (this.sits.get(seat.p.id) !== s || g.closed || !this.owes(seat)) return; if (g.room.s.players[seat.p.id]?.connected) return this.back(seat.p.id); const r = o => g.act(seat.p.id, { a: 'r', n: seat.promptN, ...o }), did = seat.did; if (q) return void (seat.asks.has(q.id) && r({ do: 'reply', id: q.id, value: plainest(q) })); if (seat.busy || key !== 'n' + seat.promptN) return;
      if (a.kind === 'pay' && a.cancel?.enabled) r({ do: 'cancel' }); else if (a.ok?.enabled) r({ do: 'ok' }); else if (a.kind === 'pick') { const c = [...a.cards, ...a.stack].find(i => !a.chosen.includes(i)), p = a.players.find(i => i !== seat.p.id) || a.players[0]; if (c && (a.chosen.length < (a.min || 1) || !a.cancel?.enabled)) r(a.stack.includes(c) ? { do: 'stack', iid: c } : { do: 'card', iid: c }); else if (p) r({ do: 'player', pid: p }); else if (a.cancel?.enabled) r({ do: 'cancel' }); } else if (a.cancel?.enabled && !/end turn/i.test(a.cancel.label || '')) r({ do: 'cancel' }); seat.did = did;
    }, 220);
  }
}
