// Voice chat. Each player's sound comes in over the connection they already play on, and goes straight out to the others at the same
// table who turned voice chat on. It works on any network the game works on. Nothing is stored, and nobody outside the table can hear it.
const PER_SECOND = 32, BURST = 60, MOST = 700, FULL = 48000;
export class VoiceTable {
  constructor(room) { this.room = room; this.on = new Map(); this.n = 0; }
  get who() { return [...this.on.values()].filter(v => this.room.s.players[v.pid]).map(({ n, pid, mute, listen }) => ({ n, pid, mute, listen })); }
  tell(only) { const m = JSON.stringify({ t: 'voice', who: this.who }); for (const ws of only ? [only] : this.room.socks.keys()) if (ws.readyState === 1) ws.send(m); }
  // Someone turns voice chat on or off, or mutes their microphone.
  set(ws, pid, m) {
    if (!m.on) return this.drop(ws); let v = this.on.get(ws); if (!v) { const used = new Set(this.who.map(x => x.n)); do this.n = this.n % 250 + 1; while (used.has(this.n)); v = { n: this.n, pid, left: BURST, at: Date.now() }; for (const [o, x] of this.on) if (x.pid === pid) this.on.delete(o); this.on.set(ws, v); }
    v.mute = !!m.mute; v.listen = !!m.listen; this.tell();
  }
  // Someone was sent away from the table: they stop hearing it, too.
  tidy() { let n = this.on.size; for (const [ws, v] of this.on) if (!this.room.s.players[v.pid]) this.on.delete(ws); if (this.on.size !== n) this.tell(); }
  drop(ws) { if (this.on.delete(ws)) this.tell(); }
  // One small packet of sound.
  frame(ws, b) {
    const v = this.on.get(ws); if (!v || v.mute || v.listen || !this.room.s.players[v.pid] || b.length < 8 || b.length > MOST) return; const now = Date.now(); v.left = Math.min(BURST, v.left + (now - v.at) / 1000 * PER_SECOND); v.at = now; if (v.left < 1) return; v.left--; b[0] = v.n;
    for (const [o, x] of this.on) if (o !== ws && x.pid !== v.pid && this.room.s.players[x.pid] && o.readyState === 1 && o.bufferedAmount < FULL) o.send(b, { binary: true, compress: false }); // someone on a slow line misses a word instead of falling behind
  }
}
