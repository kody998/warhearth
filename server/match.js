// Finds opponents. People wait in line with one deck, and whoever has waited longest is matched first, with decks from the same league.
import { WANTS } from '../shared/seasons.js';
import { safely } from './mishap.js';
const ASK = 20e3, BACK = 30e3; // how long to say yes, and how long a dropped connection keeps its place
// A full table of four goes at once. Smaller ones wait a moment, in case more people come.
export const PATIENCE = { 4: 0, 3: 15e3, 2: 30e3 };
export class Matcher {
  // seat(group): sets a table for them and returns its code, or null if there's no room. free(): can another game start?
  constructor({ seat, free = () => true, now = () => Date.now() }) { Object.assign(this, { seat, free, now, line: new Map(), offers: new Set() }); }
  // e: { id, name, points, band, power, deck, want, near, casual, blocked: Set of ids, tell }. The same person asking again keeps their place.
  look(e) {
    const had = this.line.get(e.id); if (had) { if (had.offer && (had.band !== e.band || !had.casual !== !e.casual)) this.answer(e.id, false); Object.assign(had, e, { away: 0 }); if (!this.line.has(e.id)) this.line.set(e.id, had); if (had.offer) this.show(had.offer, had); else this.news(had); return had; }
    const n = { ...e, since: this.now(), away: 0, offer: null }; this.line.set(e.id, n); this.all(); return n;
  }
  stop(id, why) { const e = this.line.get(id); if (!e) return; this.line.delete(id); const o = e.offer; e.offer = null; if (why) e.tell({ t: 'look', state: 'stopped', why }); if (o) this.without(o, e); this.all(); }
  drop(id) { const e = this.line.get(id); if (e) { e.away = this.now(); this.all(); } }
  answer(id, yes) { const e = this.line.get(id), o = e?.offer; if (!o) return; if (!yes) return this.stop(id, 'no'); o.yes.add(e); if (o.yes.size === o.who.length) return this.begin(o); for (const x of o.who) this.show(o, x); }
  get here() { return [...this.line.values()].filter(e => !e.away); }
  counts() { const n = {}; for (const e of this.here) { const k = e.casual ? 'c' : e.band; n[k] = (n[k] || 0) + 1; } return n; }
  // Those who play for fun meet each other only, one league up or down at most, so nobody is run over.
  suits(a, b) { return !a.casual === !b.casual && !a.blocked?.has(b.id) && !b.blocked?.has(a.id) && (a.casual ? Math.abs(a.band - b.band) < 2 : a.band === b.band || !!a.near && !!b.near && Math.abs(a.band - b.band) === 1); }
  // The best table for somebody: as many players as they like, with decks as close to theirs as there are.
  group(e) {
    const now = this.now(), far = x => Math.abs(x.power - e.power) + Math.abs((x.points || 0) - (e.points || 0)) / 400 + (x.band === e.band ? 0 : 3) - (now - x.since) / 3e4, l = this.here.filter(x => x !== e && !x.offer && this.suits(e, x)).sort((a, b) => far(a) - far(b));
    for (const n of WANTS[e.want]) { const g = [e]; for (const x of l) if (g.length < n && WANTS[x.want].includes(n) && g.every(y => this.suits(x, y))) g.push(x); if (g.length < n) continue; const first = Math.min(...g.map(x => x.since)); if (g.every(x => WANTS[x.want][0] === n) || now - first >= PATIENCE[n]) return g; } return null;
  }
  tick() {
    const now = this.now(); for (const e of [...this.line.values()]) if (e.away && now - e.away > BACK) this.stop(e.id);
    for (const o of [...this.offers]) if (now > o.until) { const late = o.who.filter(e => !o.yes.has(e)); this.offers.delete(o); for (const e of o.who) e.offer = null; for (const e of late) { this.line.delete(e.id); e.tell({ t: 'look', state: 'stopped', why: 'missed' }); } this.settle([...o.yes], true); }
    if (!this.free(this.offers.size)) return; for (const e of [...this.here].sort((a, b) => a.since - b.since)) { if (e.offer || !this.line.has(e.id)) continue; const g = this.group(e); if (!g) continue; const o = { who: g, yes: new Set(), until: now + ASK }; this.offers.add(o); for (const x of g) x.offer = o; for (const x of g) this.show(o, x); if (!this.free(this.offers.size)) break; }
  }
  fits(l) { return l.length > 1 && l.every(e => WANTS[e.want].includes(l.length)); }
  // Somebody left before the game began. The others play on without them, if there are enough.
  without(o, e) { o.who = o.who.filter(x => x !== e); o.yes.delete(e); if (this.fits(o.who)) { if (o.yes.size === o.who.length) return this.begin(o); for (const x of o.who) this.show(o, x); return; } this.offers.delete(o); for (const x of o.who) x.offer = null; for (const x of o.who) this.news(x, 'again'); }
  settle(l, sure) { if (sure && this.fits(l)) { const o = { who: l, yes: new Set(l), until: Infinity }; this.offers.add(o); for (const e of l) e.offer = o; return this.begin(o); } for (const e of l) this.news(e, 'again'); }
  begin(o) {
    this.offers.delete(o); for (const e of o.who) e.offer = null; let code = null; try { code = this.seat(o.who); } catch (x) { console.error('match:', x.message); }
    if (!code) { for (const e of o.who) this.news(e, 'full'); return; } for (const e of o.who) { this.line.delete(e.id); e.tell({ t: 'go', code }); } this.all();
  }
  show(o, e) { e.tell({ t: 'offer', n: o.who.length, yes: o.yes.size, mine: o.yes.has(e), ms: Math.max(0, o.until - this.now()), bands: [...new Set(o.who.map(x => x.band))].sort(), ...(e.casual && { casual: true }) }); }
  news(e, note) { e.tell({ t: 'look', state: 'looking', waited: this.now() - e.since, band: e.band, power: e.power, ...(e.casual && { casual: true }), here: this.counts(), ...(note && { note }) }); }
  all() { for (const e of this.line.values()) if (!e.offer && !e.away) this.news(e); }
}

// ---- over the network
// One connection for as long as somebody is looking. `ready(message)` checks who they are and what they bring.
export function seeker(matcher, ready) {
  return ws => {
    let id = null, n = 0; ws.alive = true; ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {}); const tell = m => ws.readyState === 1 && ws.send(JSON.stringify(m)), mine = () => matcher.line.get(id)?.ws === ws;
    ws.on('message', safely('the search for a match', async (raw, bin) => {
      if (bin) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return; if (m.t === 'stop' && mine()) return matcher.stop(id, 'you'); if (m.t === 'answer' && mine()) return matcher.answer(id, !!m.yes); if (m.t !== 'look') return; const my = ++n;
      try { const e = await ready(m); if (my !== n || ws.readyState !== 1) return; id = e.id; matcher.look({ ...e, ws, tell }); } catch (x) { tell({ t: 'look', state: 'stopped', why: 'bad', message: x.code ? x.message : 'Something went wrong. Try again.' }); if (!x.code) console.error('match:', x); }
    }));
    ws.on('close', () => { n++; if (id && mine()) matcher.drop(id); });
  };
}
