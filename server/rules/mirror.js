// One player's copy of the engine's game, kept in step from the changes it sends. Each object is { $key, ...properties }.
export const TYPE = { card: 0, player: 1, stack: 2, game: 3, state: 4 };
export class Mirror {
  constructor() { this.o = new Map(); this.root = -1; this.visible = new Set(); this.mine = []; }
  get ready() { return this.o.has(this.root); }
  get game() { return this.o.get(this.root) || {}; }
  at(ref) { return ref == null ? null : this.o.get(typeof ref === 'number' ? ref : ref.ref) || null; }
  list(refs) { return (refs || []).map(r => this.at(r)).filter(Boolean); }
  apply(m) {
    if (m.full) { this.o.clear(); this.root = m.root; }
    for (const [k, p] of Object.entries(m.newObjects)) { const x = { $key: +k }; for (const f in p) if (p[f] !== null) x[f] = p[f]; this.o.set(+k, x); }
    let loose = m.full || Object.keys(m.newObjects).length > 0;
    for (const [k, p] of Object.entries(m.deltas)) { const x = this.o.get(+k); if (!x) continue; for (const f in p) { if (p[f] === null || typeof p[f] === 'object') loose = true; if (p[f] === null) delete x[f]; else x[f] = p[f]; } }
    // With thousands of cards on the table that takes a while, so then it's done now and again.
    this.loose ||= loose; if (this.loose && (m.full || this.o.size < 900 || performance.now() - (this.pruned || 0) > 1500)) { this.prune(); this.loose = false; this.pruned = performance.now(); } this.visible = new Set(m.visible); this.mine = m.localPlayers;
  }
  // Nothing says when an object is gone, so whatever the game no longer points at is dropped.
  prune() {
    if (!this.ready) return; const keep = new Set(), todo = [this.root], walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (typeof v.ref === 'number') todo.push(v.ref); else Object.values(v).forEach(walk); } };
    while (todo.length) { const k = todo.pop(); if (keep.has(k)) continue; keep.add(k); const x = this.o.get(k); if (x) for (const f in x) if (typeof x[f] === 'object') walk(x[f]); }
    for (const k of this.o.keys()) if (!keep.has(k)) this.o.delete(k);
  }
}
