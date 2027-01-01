// A real table for checking the rules: our own server, the real engine, and people who do exactly as they're told.
// The engine can set up any board for a test. The game itself never passes that on, so nobody can do it at a real table.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { toss } from '../../shared/dice.js';
import { refill } from '../../shared/pick.js';
import { mishaps } from '../../server/mishap.js';
export const HOME = process.env.RULES_HOME || join(import.meta.dirname, '../../rules'), wait = ms => new Promise(r => setTimeout(r, ms));
const PORT = 21000 + Math.floor(Math.random() * 20000), base = `http://127.0.0.1:${PORT}`; let S, dir;
export const at = () => base;
export const room = c => S.getRoom(c);
export async function open() { dir = mkdtempSync(join(tmpdir(), 'wh-forge-')); Object.assign(process.env, { PORT: String(PORT), DATA_DIR: dir, QUIET: '1', RULES_HOME: HOME, RULES_TABLES: '2' }); const { server } = await import('../../server/index.js'), { getRoom } = await import('../../server/rooms.js'); await new Promise(r => (server.listening ? r() : server.once('listening', r))); S = { server, getRoom }; }
export function shut() { if (mishaps.length) { console.error('MISHAPS', mishaps); process.exitCode = 1; } S?.server.close(); S?.server.closeAllConnections?.(); rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(), 300).unref(); }

export class Seat {
  constructor(T, name) { Object.assign(this, { T, name, defs: {}, view: null, notes: [], at: 0 }); }
  join(code) { return new Promise((ok, no) => { const ws = this.ws = new WebSocket(base.replace('http', 'ws') + '/ws'); ws.on('error', no); ws.on('open', () => ws.send(JSON.stringify({ t: 'join', code, name: this.name, token: this.token }))); ws.on('message', b => { const m = JSON.parse(b); if (m.t === 'joined') { this.pid = m.pid; this.token = m.token; ok(this); } if (m.message) this.notes.push(m.message); if (m.t === 'state') this.take(m); }); }); }
  take(m) {
    Object.assign(this.defs, m.defs); if (m.delta && this.view) { const c = { ...this.view.cards }; for (const g of m.delta.gone) delete c[g]; Object.assign(c, m.view.cards); m.view.cards = c; m.view.log = [...this.view.log, ...m.view.log]; refill(m.view, this.view); } this.view = m.view; this.at = Date.now();
    const f = m.view.first; if (f) { if (this.sat !== f.id) { this.sat = f.id; this.act({ a: 'tray' }); } if (!f.wait && f.who.includes(this.pid) && !f.got[this.pid] && this.rolled !== f.id + '.' + f.k) { this.rolled = f.id + '.' + f.k; setTimeout(() => this.act({ a: 'throw', v: toss() }), f.k ? 1300 : 50); } }
  }
  // The line drops, and the same player comes back to the same seat.
  async drop(ms = 300) { this.ws.close(); await wait(ms); this.defs = {}; this.view = null; await this.join(this.T.code); await this.T.until(() => this.view?.ask, 9000, () => `${this.name} never got the table back`); }
  act(a) { this.ws.send(JSON.stringify({ t: 'act', act: a })); }
  r(o) { this.act({ a: 'r', n: this.view.ask.n, ...o }); }
  get ask() { return this.view?.ask; }
  name1(i) { const c = this.view.cards[i]; return c && this.defs[c.def]?.faces[c.face || 0]?.name || null; }
  // Everything of that name in a zone, whoever owns it unless `of` says so.
  all(name, zone = 'battlefield', of) { return this.view.order.filter(i => !of || i === of.pid).flatMap(i => this.view.players[i].zones[zone]).filter(i => this.name1(i) === name); }
  card(name, zone, of) { const i = this.all(name, zone, of)[0]; return i && this.view.cards[i]; }
  me(p = this) { return this.view.players[p.pid]; }
  // An attack drawn up in one go: { name of a creature: { name of who it attacks: how many } }. Waits until the table stands that way, or says what it wouldn't have.
  async army(plan, go, ms = 15000) { const q = this.ask.army, who = n => this.view.order.find(i => this.view.players[i].name === n) || this.all(n)[0], p = this.armyN = (this.armyN || 0) + 1; this.act({ a: 'r', do: 'army', n: this.ask.n, p, go, plan: Object.entries(plan).map(([n, to]) => [q.groups.find(g => this.name1(g.ids[0]) === n)?.g, Object.fromEntries(Object.entries(to).map(([t, k]) => [who(t), k]))]) }); await this.T.until(() => (go ? this.ask?.request || this.ask?.kind !== 'attack' || this.ask.army?.p === p : this.ask?.army?.p === p && !this.ask.busy), ms, () => `${this.name}'s army never set out: ${JSON.stringify(this.ask).slice(0, 400)}`); await this.T.calm(); }
  // How it stands: { name of a creature: { name of who it attacks: how many } }.
  get war() { const r = {}; for (const x of this.view.combat) { const n = this.name1(x.iid), t = this.view.players[x.target]?.name || this.name1(x.target); ((r[n] ||= {})[t] ||= 0); r[n][t] += x.n || 1; } return r; }
  asks(k, ms = 9000) { return this.T.until(() => this.ask && !this.ask.busy && (k instanceof Function ? k(this.ask) : this.ask.kind === k), ms, () => `${this.name} waiting for ${k}; has ${this.ask?.kind} ${this.ask?.request?.kind || ''} "${this.ask?.text || ''}"`); }
  async does(o, ms = 9000) { const n = this.ask.n, r = this.ask.request?.id; this.r(o); await this.T.until(() => !this.ask || this.ask.n !== n || this.ask.request?.id !== r, ms, () => `${this.name}: nothing came of ${JSON.stringify(o)} at ${this.ask?.kind} "${this.ask?.text}" ${this.notes.at(-1) || ''}`); await this.T.calm(); }
  // Plays or uses a card, pays for it, and picks what it's asked about: names of cards or people for targets, a function for a question.
  async play(name, { zone = 'hand', pick = [], choose = [] } = {}) {
    await this.asks('priority'); for (let k = 0; k < 30 && zone !== 'battlefield' && !this.all(name, zone, zone === 'hand' || zone === 'command' ? this : null).some(i => this.ask?.playable?.includes(i)); k++) await wait(50); /* the list of what can be played may come a moment later */ const i = this.all(name, zone, zone === 'hand' || zone === 'command' ? this : null).find(i => zone === 'battlefield' || this.ask.playable.includes(i)); if (!i) throw new Error(`${this.name} can’t play ${name} from ${zone}: ${this.ask.playable.map(x => this.name1(x))}; ${this.view.turn.raw}, hand ${this.view.players[this.pid].zones.hand.map(x => this.name1(x))}, table ${this.view.players[this.pid].zones.battlefield.map(x => this.name1(x) + (this.view.cards[x].tapped ? ' tapped' : ''))}, log ${this.view.log.slice(-5).map(l => l.text)}`); const size = this.view.stack.length; await this.does({ do: 'card', iid: i }); await this.settle({ pick, choose, until: () => this.view.stack.length > size || this.ask?.kind === 'priority' });
  }
  async settle({ pick = [], choose = [], until, most = 60, used }) {
    if (!used) { pick = [...pick]; choose = [...choose]; } for (let k = 0; k < most; k++) {
      await this.T.calm(); const a = this.ask; if (!a || a.busy) { await wait(60); continue; } if (a.request) { const q = a.request, c = choose.shift(); await this.does({ do: 'reply', id: q.id, value: typeof c === 'function' ? c(q) : c ?? q.default ?? (q.kind === 'choices' ? [...Array(Math.max(q.min, 1)).keys()] : 0) }); continue; }
      if (a.kind === 'pay') { if (!a.ok?.enabled && used && a.cancel?.enabled) { await this.does({ do: 'cancel' }); continue; } if (!a.ok?.enabled) throw new Error(`${this.name} can’t pay: ${a.text}`); await this.does({ do: 'ok' }); continue; }
      if (a.kind === 'pick' && a.ok?.enabled && ![...a.cards, ...a.players, ...a.stack].length) { await this.does({ do: 'ok' }); continue; } // yes or no
      if (a.kind === 'pick' && !a.ok?.enabled && ![...a.cards, ...a.players, ...a.stack].length) { await wait(60); continue; } // still being drawn
      if (a.kind === 'pick') { const want = pick.shift(); if (want == null) { if (a.ok?.enabled) { await this.does({ do: 'ok' }); continue; } throw new Error(`${this.name} is asked to pick: ${a.text} from ${a.cards.map(x => this.name1(x))} ${a.players}`); } if (want === 'done') { await this.does({ do: 'ok' }); continue; } const p = want instanceof Seat ? want.pid : null, x = p || [...a.stack, ...a.cards].find(i => (typeof want === 'function' ? want(this.view.cards[i], this.name1(i)) : this.name1(i) === want) && !a.chosen?.includes(i)); if (!x) throw new Error(`${this.name} can’t pick ${want}: ${a.cards.map(x => this.name1(x))}`); await this.does(p ? { do: 'player', pid: p } : a.stack.includes(x) ? { do: 'stack', iid: x } : { do: 'card', iid: x }); continue; }
      if (!until || until()) return; await wait(50);
    }
  }
}

export class Table {
  static async of(...names) { const T = new Table(); await T.start(names); return T; }
  // The same, where some people send hands back first: { name: how many times }. `seen` has every question the opening hands brought, as it was asked.
  static async deals(again, ...names) { const T = new Table(); T.again = { ...again }; T.seen = []; await T.start(names); return T; }
  // The same, with decks of their own for some: { name: [the cards that lead, then the land that fills it up] }.
  static async led(lead, ...names) { const T = new Table(); T.lead = lead; await T.start(names); return T; }
  async until(f, ms, why) { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('Took too long: ' + (why?.() || f)); await wait(12); } }
  // Nothing has moved for a moment, on any screen.
  async calm(ms = 90) { await this.until(() => this.seats.every(s => Date.now() - s.at > ms), 9000, () => 'the table never settled'); }
  async start(names) {
    const { code } = await (await fetch(base + '/api/rooms', { method: 'POST' })).json(); this.code = code; this.room = await S.getRoom(code); this.seats = [];
    const make = async (...names) => { const land = names.pop(), lines = [...names.map(name => ({ q: 1, name, commander: true })), { q: 100 - names.length, name: land }], look = async () => (await fetch(base + '/api/resolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lines }) })).json(); let got = await look(); for (let k = 0; k < 4 && got.error; k++) { await wait(1500); got = await look(); } const defs = (got.cards || got.defs || []).map(c => c?.def || c), tokens = got.tokens; if (defs.length < lines.length || !defs.every(d => d?.faces)) throw new Error('The test cards couldn’t be looked up: ' + JSON.stringify(got).slice(0, 300)); return { name: 'Test', cards: lines.map((l, i) => ({ q: l.q, commander: l.commander, def: defs[i] })), tokens: tokens || [] }; }, deck = await make('Isamaru, Hound of Konda', 'Plains'), own = {}; for (const n in this.lead) own[n] = await make(...this.lead[n]); this.decks = own;
    // A name that starts with @ is a computer player. A function brings somebody in some other way, such as a real browser.
    for (const n of names) { if (typeof n === 'function') { await n(this); continue; } if (n[0] === '@') { this.seats[0].act({ a: 'addBot', deck }); await wait(60); continue; } const s = new Seat(this, n); await s.join(code); s.act({ a: 'setDeck', deck: own[n] || deck }); s.act({ a: 'ready', v: true }); this.seats.push(s); } await wait(200); this.seats[0].act({ a: 'start' }); await this.until(() => this.seats.every(s => s.view?.rules && !s.view.first && s.ask), 60000, () => 'the game never started: ' + this.seats[0].view?.problems);
    const guest = names.some(n => typeof n === 'function') && (() => [...this.room.rules.table.seats.values()].some(s => s.view?.ask?.kind === 'priority' && !s.view.ask.opening)); /* a guest may be the one who begins */ const ready = () => (this.seats.some(s => s.ask?.kind === 'priority' && !s.ask.busy && !s.ask.opening) || guest && guest()) && !this.seats.some(s => ['opening', 'starter'].includes(s.ask?.kind));
    for (let k = 0; k < (names.some(n => typeof n === 'function') ? 300 : 90) && !ready(); k++) { for (const s of this.seats) { const a = s.ask; if (!a || a.busy || a.done || !['opening', 'starter'].includes(a.kind)) continue; if (this.again) { const k = [s.name, a.opening || a.kind, a.mulls, a.text].join('|'); if (this.seen.at(-1)?.k !== k) this.seen.push({ k, who: s.name, at: a.opening || a.kind, mulls: a.mulls, text: a.text, hand: s.view.players[s.pid].zones.hand.length }); if (a.opening === 'bottom' && !a.ok?.enabled) { s.r({ do: 'card', iid: s.view.players[s.pid].zones.hand.find(i => !a.chosen.includes(i)) }); continue; } if (a.opening === 'keep' && this.again[s.name] > a.mulls) { s.r({ do: 'cancel' }); continue; } } if (a.ok?.enabled) s.r({ do: 'ok' }); } await wait(150); } if (!ready()) throw new Error('The first turn never came: ' + this.seats.map(s => s.ask?.kind) + (this.seen ? JSON.stringify([this.seen, this.seats.map(s => s.ask), this.seats[0].notes]) : '')); await this.calm();
    this.rules = this.room.rules; this.host = this.rules.table.host; this.host.link.send('setSetting', { key: 'devMode', value: 'true' }); for (const s of this.seats) s.act({ a: 'auto', v: false }); return this;
  }
  // Lays out a board. `o` has a line for each player, in the order they sit, and then one for each computer player: { life, hand, battlefield, graveyard, library, exile, command, mana }.
  async board(players, { active = 0 } = {}) {
    // The engine hands the turn over properly only when the player it goes to is the one to act.
    const hero = this.seats[active]; if (this.seats.some(s => s.ask?.kind === 'attack')) { await this.seats.find(s => s.ask?.kind === 'attack').does({ do: 'ok' }); await this.fight(); } // an attack that was only half declared
    for (let k = 0; k < 60 && !(hero.ask?.kind === 'priority' && !hero.ask.busy); k++) { const s = this.seats.find(s => s !== hero && s.ask && !s.ask.busy && s.ask.ok?.enabled); if (s) await s.does({ do: 'ok' }); else { this.nudge(); await wait(60); } }
    const sit = this.rules.order, bots = players.slice(this.seats.length), at = sit.map(id => { const i = this.seats.findIndex(s => s.pid === id); return (i < 0 ? bots.shift() : players[i]) || {}; }), lines = [`activeplayer=p${sit.indexOf(hero.pid)}`, 'activephase=DRAW', 'removesummoningsickness=true']; const z = { hand: 'hand', battlefield: 'battlefield', graveyard: 'graveyard', library: 'library', exile: 'exile', command: 'command' };
    at.forEach((p, i) => { lines.push(`p${i}life=${p.life ?? 40}`); for (const k in z) lines.push(`p${i}${z[k]}=${(p[k] ?? (k === 'library' ? ['Plains', 'Plains', 'Plains', 'Plains', 'Plains'] : [])).join(';')}`); if (p.more) lines.push(...p.more.map(x => `p${i}${x}`)); }); const told = this.seats.map(s => s.notes.length);
    // It's laid out in the draw step, and the engine goes on to the main phase by itself, so every question on the screens is a fresh one. A screen may still show the old
    // main phase, or half of the new table: everybody has their new hand, life and cards when it's really there. The engine's developer tool
    // sometimes shows it to the host alone. Then the one whose turn it is moves on, and with that everybody gets it.
    let drew = false; const eye = () => { if (this.host.mirror.game?.Phase === 'DRAW') drew = true; }, ws = this.seats[0].ws, size = (v, s, i) => v.players[s.pid].zones.hand.length === (players[i]?.hand || []).length && v.players[s.pid].life === (players[i]?.life ?? 40), hosts = () => drew && this.seats.every((s, i) => size(this.seats[0].view, s, i)), own = this.seats.map((s, i) => [s, (players[i]?.battlefield || []).map(x => x.split('|')[0]).filter(n => !/^t:/i.test(n))]),
      dealt = () => hosts() && this.seats.every((s, i) => size(s.view, s, i)) && own.every(([s, l]) => !l.length || s.view.players[s.pid].zones.battlefield.some(i => l.includes(s.name1(i)))), there = () => dealt() && this.seats.every(s => s.view.turn.raw === 'MAIN1') && hero.ask?.kind === 'priority' && !hero.ask.busy;
    ws.on('message', eye); let ok = false; for (let go = 0; go < 7 && !ok; go++) { drew = false; this.host.link.send('dev', { action: 'setupGameState', text: lines.join('\n') }); await wait(350); for (let k = 0, lag = 0; k < 90; k++) { if (there()) { await this.calm(250); if (there()) break; } const s = this.seats.find(s => s.ask?.kind === 'priority' && !s.ask.busy); lag = hosts() && this.seats[0].view.turn.raw !== 'MAIN1' ? lag + 1 : 0; if (s && (s.view.turn.raw !== 'MAIN1' || lag > 6)) { lag = 0; await s.does({ do: 'ok' }); } else { if (k % 8 === 7) this.nudge(); await wait(60); } } ok = there(); if (go && process.env.LATE) console.log('laid out again', go); } ws.off('message', eye); if (!ok && process.env.LATE) console.log('never quite there', this.seats.map((s, i) => [s.view.turn.raw, size(s.view, s, i), own[i][1].join()]), hero.ask?.kind);
    const names = players.flatMap((p, i) => (p.battlefield || []).filter(x => !i || !/\|FaceDown/.test(x))).map(x => x.split('|')[0]).filter(n => !/^t:/i.test(n)); await this.until(() => names.every(n => this.seats[0].card(n)), 5000, () => `the board was never laid out: ${names.filter(n => !this.seats[0].card(n))} missing; ${this.seats.flatMap((s, i) => s.notes.slice(told[i]))}`); await this.calm(250); if (players[active]?.hand?.length) for (let k = 0; k < 20 && !hero.ask?.playable?.length; k++) await wait(60); // what can be played comes a moment later
  }
  // From the main phase to combat. `to` is who gets attacked.
  async toAttack(by) { await by.asks('priority'); await by.does({ do: 'ok' }); for (let k = 0; k < 40 && by.ask?.kind !== 'attack'; k++) { const s = this.seats.find(s => s.ask?.kind === 'priority' && !s.ask.busy); if (s) await s.does({ do: 'ok' }); else { this.nudge(); await wait(50); } } await by.asks('attack'); }
  async attack(names, to, by = this.seats[0]) {
    await this.toAttack(by);
    if (to && by.view.order.length > 2) { by.r({ do: 'player', pid: to.pid }); await this.calm(200); } for (const n of names) { const i = by.ask.playable.find(i => by.name1(i) === n) || by.view.combat.map(c => c.iid).find(i => by.name1(i) === n); if (!i) throw new Error(`${n} can’t attack: ${JSON.stringify(by.ask).slice(0, 700)}`); if (!by.view.combat.some(c => c.iid === i)) await by.does({ do: 'card', iid: i }); } await by.does({ do: 'ok' });
  }
  // Each pair is a blocker and what it blocks. Goes on until the fight is over.
  async block(by, pairs = [], o) {
    if (!pairs.length) return this.fight(o); // with nobody who could block, the engine doesn't ask
    for (let k = 0; k < 40 && by.ask?.kind !== 'block'; k++) { const s = this.seats.find(s => s.ask?.kind === 'priority' && !s.ask.busy); if (s && !this.over()) await s.does({ do: 'ok' }); else await wait(50); } await by.asks('block');
    for (const [b, a] of pairs) { const at = by.view.combat.map(c => c.iid).find(i => by.name1(i) === a); if (by.ask.attacker !== at) await by.does({ do: 'card', iid: at }); await by.does({ do: 'card', iid: [...by.ask.playable, ...by.ask.cards].find(i => by.name1(i) === b && by.view.cards[i].ctrl === by.pid && !by.view.combat.some(c => c.blocks.includes(i))) }); } await by.does({ do: 'ok' }); await this.fight(o);
  }
  // Somebody in a real browser who has nothing to do now passes, the way the others here do.
  nudge() { for (const [pid, s] of this.rules.table.seats) if (!this.seats.some(x => x.pid === pid) && !this.room.s.players[pid]?.bot && s.view?.ask?.kind === 'priority' && !s.view.ask.busy) this.rules.act(pid, { a: 'r', do: 'ok', n: s.view.ask.n }); }
  over() { return ['MAIN2', 'END_OF_TURN', 'CLEANUP', 'COMBAT_END'].includes(this.seats[0].view.turn.raw) || this.seats[0].view.status !== 'playing'; }
  async fight(o) { for (let k = 0; k < 60 && !this.over(); k++) { const s = this.seats.find(s => s.ask && !s.ask.busy && (s.ask.request || ['priority', 'pick', 'block', 'attack'].includes(s.ask.kind))); if (!s) { await wait(50); continue; } if (s.ask.request || s.ask.kind === 'pick') await s.settle({ ...o, most: 1 }); else await s.does({ do: 'ok' }); } await this.calm(); }
  // On to somebody's next main phase.
  async turn(of) { const n = this.seats[0].view.turn.n; for (let k = 0; k < 160 && !(this.seats[0].view.turn.n > n && of.view.turn.raw === 'MAIN1' && of.view.turn.active === of.pid && of.ask?.kind === 'priority'); k++) { const s = this.seats.find(s => s.ask && !s.ask.busy && (s.ask.request || ['priority', 'attack', 'block', 'pick'].includes(s.ask.kind))); if (!s) { await wait(40); continue; } if (s.ask.request || s.ask.kind === 'pick') await s.settle({ most: 1 }); else await s.does({ do: 'ok' }); } await this.calm(); }
  // Everybody lets the top of the stack happen.
  async resolve(n = 1, o = {}) { for (let k = 0; k < n; k++) { const size = this.seats[0].view.stack.length; if (!size) return; for (let g = 0; g < 40 && this.seats[0].view.stack.length >= size && this.seats[0].view.stack.length; g++) { const s = this.seats.find(s => s.ask && !s.ask.busy && s.ask.kind !== 'wait' && (s.ask.request || ['priority', 'pick', 'pay'].includes(s.ask.kind))); if (!s) { await wait(60); continue; } if (s.ask.kind === 'priority' && !s.ask.request) await s.does({ do: 'ok' }); else await s.settle({ ...o, most: 1 }); } } await this.calm(); }
  // ... until nothing is left on the stack and nobody has a question open.
  async clear(o = {}) { const asked = () => this.seats.find(s => s.ask && !s.ask.busy && (s.ask.request || ['pick', 'pay'].includes(s.ask.kind))); o = { pick: [...(o.pick || [])], choose: [...(o.choose || [])] }; const live = () => this.seats[0].view.status !== 'playing' || this.seats.some(s => s.ask && !s.ask.busy && s.ask.kind && (s.ask.request || s.ask.kind !== 'wait')); for (let k = 0; k < 40 && (await this.until(live, 6000, () => 'nobody is asked anything'), this.seats[0].view.stack.length || asked()); k++) { const s = asked(); if (s) await s.settle({ ...o, most: 1, used: o }); else await this.resolve(1, { ...o, used: o }); } }
  close() { for (const s of this.seats) s.ws.close(); this.room.end(); }
}
