// Life that's been tapped but isn't in the game yet. A few quick taps go out as one move, so the log says it once and one take-back undoes it.
// Until the game has them they're laid over everybody's life, so every number on the screen is the same one and nothing is counted twice.
export class Tally {
  constructor() { this.m = new Map(); }
  at(pid) { let k = this.m.get(pid); if (!k) this.m.set(pid, k = { d: 0, sent: [] }); return k; }
  add(pid, d) { this.at(pid).d += d; }
  // Tapped and not sent yet.
  tapped(pid) { return this.m.get(pid)?.d || 0; }
  // Tapped, sent or not, and still missing from the last state.
  of(pid) { const k = this.m.get(pid); return k ? k.d + k.sent.reduce((a, b) => a + b, 0) : 0; }
  // Takes what's waiting to be sent: [[who, how much], …].
  take() { const out = []; for (const [pid, k] of this.m) { if (k.d) { out.push([pid, k.d]); k.sent.push(k.d); } k.d = 0; } return out; }
  // Forgets taps that were never sent. Says whether there were any.
  drop() { let any = false; for (const k of this.m.values()) { any ||= !!k.d; k.d = 0; } return any; }
  // A new state is here. Whatever its events say has happened is in it, and no longer has to be added.
  heard(events) { for (const e of events) if (e.e === 'life' && e.d) { const l = this.m.get(e.pid)?.sent; if (!l) continue; let left = e.d; for (let i = 0; i < l.length;) if (Math.sign(l[i]) === Math.sign(left) && Math.abs(l[i]) <= Math.abs(left)) { left -= l[i]; l.splice(i, 1); } else i++; } }
  // The line went quiet, or the whole table arrived again: what the game says is right.
  lost() { let any = false; for (const k of this.m.values()) { any ||= k.sent.length > 0; k.sent = []; } return any; }
  // The table as it should be shown.
  on(view) { let players; for (const [pid] of this.m) { const d = this.of(pid), p = view.players[pid]; if (d && p && !p.out) (players ||= { ...view.players })[pid] = { ...p, life: p.life + d }; } return players ? { ...view, players } : view; }
}
