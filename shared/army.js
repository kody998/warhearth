// Sending an army into a fight: who goes for whom, and who stays home. It's worked out on your own screen first, so it answers at once.
// Creatures that are exactly alike are one group with a number on it. `plan` says how many of a group go for each target, and the rest stay home.
// Nothing here decides what's allowed. That's up to the table, and `no` remembers what it has refused.
export const HOME = '';
export const HUGE = 240;
const key = (g, to) => g + '|' + to;

export class Army {
  // foes: everybody and everything that can be attacked. solo: there is only one, so nobody has to be pointed at.
  constructor(foes = []) { this.groups = []; this.plan = new Map(); this.sel = new Map(); this.no = new Map(); this.aim = null; this.last = null; this.heap = null; this.p = 0; this.past = []; this.step = null; this.muster([], foes); }
  // The groups as the table has them: [{ g: its name, n: how many, ids: the cards you can see, at: { target: how many } }].
  // `keep` holds on to a plan the table is still working off.
  muster(groups, foes = this.foes, keep = false) {
    this.foes = foes; const was = this.plan; this.groups = groups; this.by = new Map(groups.map(x => [x.g, x])); this.plan = new Map();
    for (const x of groups) { const l = keep && was.get(x.g) || x.at || {}, r = {}; let left = x.n; for (const [t, n] of Object.entries(l)) { const k = foes.includes(t) ? Math.min(left, n) : 0; if (k > 0) { r[t] = k; left -= k; } } this.plan.set(x.g, r); }
    if (this.aim && !foes.includes(this.aim)) this.aim = null; for (const [k, s] of [...this.sel]) { const n = this.at(s.g, s.to); n ? s.n = Math.min(s.n, n) : this.sel.delete(k); } if (this.last && !this.at(this.last.g, this.last.to)) this.last = null; return this;
  }
  get solo() { return this.foes.length === 1 ? this.foes[0] : null; }
  get to() { return this.solo || this.aim; }
  out(g) { return Object.values(this.plan.get(g) || {}).reduce((a, n) => a + n, 0); }
  at(g, to) { const x = this.by.get(g); return !x ? 0 : to === HOME ? x.n - this.out(g) : this.plan.get(g)?.[to] || 0; }
  sent(to) { return this.groups.reduce((a, x) => a + (to == null ? this.out(x.g) : this.at(x.g, to)), 0); }
  get home() { return this.sent(HOME); }
  get size() { return this.groups.reduce((a, x) => a + x.n, 0); }
  get picked() { return [...this.sel.values()].reduce((a, s) => a + s.n, 0); }
  // The tiles: every group, once for each place some of it is at.
  parts() { return this.groups.flatMap(x => [HOME, ...this.foes].map(to => ({ key: key(x.g, to), g: x.g, to, n: this.at(x.g, to) })).filter(p => p.n)).map(p => ({ ...p, take: this.sel.get(p.key)?.n || 0 })); }
  find(k) { const i = k.lastIndexOf('|'), g = k.slice(0, i), to = k.slice(i + 1), n = this.at(g, to); return n ? { key: k, g, to, n, take: this.sel.get(k)?.n || 0 } : null; }
  // Where the card you touched on the table belongs. `where` says who it's attacking there.
  part(iid, where = HOME) { const x = this.groups.find(x => x.ids.includes(iid)); return !x ? null : this.find(key(x.g, where)) || this.find(key(x.g, HOME)) || this.find(key(x.g, this.foes.find(t => this.at(x.g, t)))); }
  bars(g, to) { return this.no.get(key(g, to)) || null; }

  // Up to n of a group go from one place to another. Answers how many did.
  move(g, from, to, n = Infinity) {
    if (from === to || to !== HOME && (!this.foes.includes(to) || this.bars(g, to))) return 0; const k = Math.min(n, this.at(g, from)), r = this.plan.get(g); if (!k) return 0;
    if (from !== HOME && !(r[from] -= k)) delete r[from]; if (to !== HOME) r[to] = (r[to] || 0) + k; const s = this.sel.get(key(g, from)), left = this.at(g, from); if (s) left ? s.n = Math.min(s.n, left) : this.sel.delete(key(g, from)); return k;
  }
  // A tap on a tile. With somebody to aim at it goes straight there, or home again. Otherwise it's picked up, to be sent with the next tap.
  tap(k, n) {
    const p = this.find(k); if (!p) return 0; if (this.to) { const to = p.to === this.to ? HOME : this.to, d = this.move(p.g, p.to, to, n); this.last = d ? { g: p.g, to: this.at(p.g, this.to) ? this.to : HOME } : this.last; return d; }
    const had = this.sel.get(k), want = n ? (had?.n || 0) + n : had ? Infinity : p.n; if (want > p.n) { this.sel.delete(k); if (this.last && key(this.last.g, this.last.to) === k) this.last = null; } else { this.sel.set(k, { g: p.g, to: p.to, n: want }); this.last = { g: p.g, to: p.to }; } return p.n;
  }
  // Everyone who's picked up goes there. What's left of a group stays picked, so the next part of it is one more tap. Answers { n, no: why some didn't }.
  send(to) {
    let n = 0, no = null; const l = [...this.sel.values()]; for (const s of l) { const d = this.move(s.g, s.to, to, s.n); n += d; if (!d && s.to !== to) no ||= this.bars(s.g, to); }
    const one = l.length === 1 && l[0], left = one && one.to === HOME && to !== HOME && n ? this.at(one.g, HOME) : 0; if (n) this.sel.clear(); if (left) { this.sel.set(key(one.g, HOME), { g: one.g, to: HOME, n: Math.min(left, n) }); this.last = { g: one.g, to: HOME }; } else if (n) this.last = null; return { n, no };
  }
  // Somebody is tapped: that's where the picked creatures go, or where the next ones will.
  point(to) { if (this.sel.size) return this.send(to); if (!this.solo && to !== HOME) { this.aim = this.aim === to ? null : to; this.last = null; } return { n: 0, no: null }; }
  drop(k, to) { const p = this.find(k); if (!p) return { n: 0, no: null }; if (p.take) return this.send(to); const n = this.move(p.g, p.to, to); if (n) this.last = null; return { n, no: n || p.to === to ? null : this.bars(p.g, to) }; }
  // The number on the group you touched last: how many of it are picked, or how many are going.
  get dial() { const l = this.last; if (!l) return null; if (this.to) { const n = this.at(l.g, this.to), max = n + this.at(l.g, HOME); return max > 1 ? { g: l.g, to: this.to, n, max, min: 0, live: true } : null; } const s = this.sel.get(key(l.g, l.to)); return s && this.at(l.g, l.to) > 1 ? { g: l.g, to: l.to, n: s.n, max: this.at(l.g, l.to), min: 1 } : null; }
  turn(n) { const d = this.dial; if (!d) return; this.step = key(d.g, d.to); n = Math.max(d.min, Math.min(d.max, Math.round(n) || 0)); if (!d.live) { this.sel.get(key(d.g, d.to)).n = n; return; } if (n > d.n) this.move(d.g, HOME, d.to, n - d.n); else this.move(d.g, d.to, HOME, d.n - n); }
  // Everyone at home is picked up, or goes at once when it's clear where to. A second time puts them down.
  all() { this.last = null; if (this.to) { let n = 0; for (const x of this.groups) n += this.move(x.g, HOME, this.to); return n; } const l = this.groups.filter(x => this.at(x.g, HOME)), full = l.length && l.every(x => this.sel.get(key(x.g, HOME))?.n === this.at(x.g, HOME)); this.sel.clear(); if (!full) for (const x of l) this.sel.set(key(x.g, HOME), { g: x.g, to: HOME, n: this.at(x.g, HOME) }); return full ? 0 : this.home; }
  // The picked creatures, or everyone when none are, shared out so each player gets as many as the next. A group is split before the count is evened up.
  // `plenty(g, to)` is for hordes so big that moving each one takes the table a while: everybody gets that many, and the rest go where the most are needed.
  split(who = this.foes, plenty) {
    const take = this.sel.size ? [...this.sel.values()] : this.groups.flatMap(x => [HOME, ...this.foes].map(to => ({ g: x.g, to, n: this.at(x.g, to) }))).filter(s => s.n), pool = new Map(), load = new Map(who.map(t => [t, 0])); let done = 0;
    for (const s of take) { this.move(s.g, s.to, HOME, s.n); pool.set(s.g, (pool.get(s.g) || 0) + s.n); } for (const t of who) load.set(t, this.sent(t));
    for (const [g, n] of [...pool].sort((a, b) => b[1] - a[1])) { const ok = who.filter(t => !this.bars(g, t)); if (!ok.length) continue; const each = Math.floor(n / ok.length), few = plenty && n > HUGE && ok.length > 1 && new Map(ok.map(t => [t, Math.min(each, plenty(g, t))]));
      if (few && [...few.values()].some(k => k < each)) { const most = ok.reduce((a, b) => (few.get(b) > few.get(a) ? b : a)); for (const t of ok) this.move(g, HOME, t, t === most ? n - ok.reduce((a, o) => a + (o === most ? 0 : few.get(o)), 0) : few.get(t)); this.heap = most; done += n; continue; }
      if (each) for (const t of ok) { this.move(g, HOME, t, each); load.set(t, load.get(t) + each); } done += n; for (let i = each * ok.length; i < n; i++) { const t = ok.reduce((a, b) => (load.get(b) < load.get(a) ? b : a)); this.move(g, HOME, t, 1); load.set(t, load.get(t) + 1); } }
    this.sel.clear(); this.last = null; return done;
  }
  // Changing your mind: `was` is the plan before the last change. Turning one number, however long it takes, is one change.
  note(was) { const s = this.step; this.step = null; if (s && this.past.at(-1)?.s === s) return; this.past.push({ s, l: was }); if (this.past.length > 60) this.past.shift(); }
  // One change back. Creatures that have left or joined since then are taken as they are now.
  back() {
    const w = this.past.pop(); if (!w) return false; const l = new Map(w.l); this.sel.clear(); this.last = null; this.heap = null;
    for (const x of this.groups) { const r = {}; let left = x.n; for (const [t, n] of Object.entries(l.get(x.g) || {})) { const k = this.foes.includes(t) && !this.bars(x.g, t) ? Math.min(left, n) : 0; if (k) { r[t] = k; left -= k; } } this.plan.set(x.g, r); } return true;
  }
  clear() { for (const x of this.groups) this.plan.set(x.g, {}); this.sel.clear(); this.last = null; }
  // The table said no: that group can't go there. It comes back home, and isn't sent there again.
  refuse(g, to, why) { this.no.set(key(g, to), why || 'That isn’t allowed.'); const n = this.at(g, to), r = this.plan.get(g); if (n) delete r[to]; return n; }

  // The orders, for the table: [[group, { target: how many }]].
  orders() { return [...this.plan].filter(([, r]) => Object.keys(r).length).map(([g, r]) => [g, { ...r }]); }
  same(b) { return JSON.stringify(this.orders()) === JSON.stringify(b); }
  // The attack in terms of the cards you can see. `size(iid)` is how many a card stands for.
  list(size = () => 1) {
    const out = []; for (const x of this.groups) { const heap = x.ids.map(i => [i, size(i)]), r = Object.entries(this.plan.get(x.g) || {}); for (let [t, n] of r) while (n > 0 && heap.length) { const h = heap[0], k = Math.min(n, h[1]); out.push({ iid: h[0], target: t, n: k }); n -= k; if (!(h[1] -= k)) heap.shift(); } } return out;
  }
}
