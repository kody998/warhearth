// A room's game while the rules engine is in charge. The engine decides what is legal and what happens;
// this keeps one view per seat, passes each player's choices back, and turns every change into something to animate.
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { findEngine, Engine, heapFor } from './engine.js';
import { RulesTable, loadNames } from './table.js';
import { Names } from './names.js';
import { buildView, diffEvents, plain } from './view.js';
import { holdRolls, openRolls, atTray, throwDie, rollTick, toss, tidy } from '../../shared/dice.js';

const rid = () => Math.random().toString(36).slice(2, 11).padEnd(9, '0'), LOG = { STACK_ADD: 'cast', STACK_RESOLVE: 'cast', DAMAGE: 'dmg', LIFE: 'life', COMBAT: 'dmg' }, QUIET = new Set(['MANA', 'PHASE', 'TURN', 'MULLIGAN', 'GAME_OUTCOME', 'MATCH_RESULTS']);
const COLOR = { W: 1, U: 2, B: 4, R: 8, G: 16, C: 32 }, STOPS = ['UPKEEP', 'DRAW', 'MAIN1', 'COMBAT_BEGIN', 'COMBAT_DECLARE_ATTACKERS', 'COMBAT_DECLARE_BLOCKERS', 'COMBAT_DAMAGE', 'COMBAT_END', 'MAIN2', 'END_OF_TURN'];
let where; export async function rulesReady(home) { where = await findEngine(home); if (where) await loadNames(home); return !!where; }
export const rulesOn = () => !!where;
const live = new Set(); export const closeAll = () => { for (const g of live) g.close(); };
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { closeAll(); setTimeout(() => process.exit(0), 150); }); process.once('exit', closeAll);

export class RulesGame {
  // room: { s, push(pid, view, need, events), end(reason) }. lookup reaches the card database.
  constructor(room, lookup) { Object.assign(this, { room, lookup, tags: new Map(), keys: new Map(), over: false, winner: null, closed: false, down: [], gave: [], turnN: 0 }); }
  async start() {
    const s = this.room.s, people = s.order.filter(i => !s.players[i].bot), bots = s.order.filter(i => s.players[i].bot), ids = [...people, ...bots], deckOf = i => s.players[i].deck;
    this.names = new Names(Object.fromEntries(ids.map(i => [i, deckOf(i)])), this.lookup, () => this.refresh()); live.add(this);
    const engine = this.engine = new Engine({ ...where, dir: join(process.env.RULES_DIR || tmpdir(), `warhearth-${process.pid}-${rid()}`), memory: heapFor(ids.length) }); engine.onExit = () => { if (!this.closed) { this.close(); this.room.end('The rules engine stopped, so this game can’t go on.'); } };
    try {
      const t = Date.now(); await engine.start(); this.up = Date.now() - t; if (this.closed) throw new Error('The table closed.'); this.table = new RulesTable(engine, ids.map(id => ({ id, name: s.players[id].name, ai: s.players[id].bot, deck: deckOf(id) })), (id, m, seat) => this.hear(id, m, seat));
      this.pids = Object.fromEntries(this.table.players.map(p => [p.name, p.id])); await this.table.start();
    } catch (e) { this.close(); throw e; }
    this.began = true; s.startedAt = Date.now(); for (const seat of this.table.seats.values()) { Object.assign(seat, { log: seat.log || [], castFrom: seat.castFrom || {}, auto: seat.auto ?? true }); this.setAuto(seat); } this.order = this.table.host.mirror.list(this.table.host.mirror.game.Players).map(p => this.pids[p.LobbyPlayerName]); s.order = [...this.order]; if (s.order.length > 1) { holdRolls(s); this.held = Date.now(); } this.refresh();
  }
  close() { if (this.closed) return; this.closed = true; live.delete(this); clearInterval(this.watch); clearTimeout(this.casting); for (const x of this.table?.seats.values() || []) clearTimeout(x.passing), clearTimeout(x.later); if (this.table) this.table.close(); else this.engine?.stop(); }
  // Cards get names of their own, so nobody can work out a hidden card from the engine's numbering.
  tag(k) { let t = this.tags.get(k); if (!t) { t = 'c' + rid(); this.tags.set(k, t); this.keys.set(t, k); } return t; }
  stackTag(M, r) { const k = r.ref ?? r, it = M.at(k); return it && !it.Ability && it.SourceCard && M.at(it.SourceCard) ? this.tag(it.SourceCard.ref) : 's' + k; }
  pidOf(M, r) { const p = M.at(r); return p ? this.pids[p.LobbyPlayerName] || null : null; }
  hear(id, m, seat) {
    seat.log ||= []; seat.castFrom ||= {}; seat.hints ||= { sacrifice: 0, destroy: 0 }; seat.raw ||= []; seat.promptN ||= 1;
    switch (m.t) {
      case 'state': for (const e of m.events) { if (e.kind === 'cardMoved' && e.to?.zone === 'Stack' && e.from) seat.castFrom[this.tag(e.card.ref)] = e.from.zone.toLowerCase(); if (e.kind === 'shuffled') this.reshuffle(seat, e.player); } seat.raw.push(...m.events); if (m.events.length) this.flush(seat); else this.soon(seat); break;
      case 'playable': seat.playable = m; if (seat.busy && seat.fromPriority && !m.cards.length) seat.cleared = true; this.soon(seat); break;
      // Right after a choice the engine first clears the old prompt's cards and repeats it. That echo isn't a new prompt.
      case 'prompt': { const face = JSON.stringify([m.message, m.ok, m.cancel, m.priority]); if (seat.cleared && face === seat.face) seat.cleared = false; else { seat.face = face; this.free(seat, true); } this.soon(seat); break; } case 'request': case 'controls': if (m.t === 'controls') seat.controls = m; this.soon(seat); break;
      case 'sound': if (m.name in seat.hints) seat.hints[m.name]++; break;
      case 'log': for (const { entry } of m.entries || []) this.write(seat, entry); this.soon(seat); break;
      case 'gameOver': this.finish(seat); break;
      case 'notice': if (this.began && m.message && !this.cast(seat, m)) this.room.tell(id, plain(m.message)); break; case 'flash': this.free(seat, false); this.room.tell(id, null, 'no'); break;
    }
  }
  // ---- dice
  // Everyone rolls for the first turn. The engine has already drawn who starts, at random, and that player's die comes up highest.
  // If it drew a person it asks them who should begin. The highest roll begins, so that is answered for them.
  leader() {
    const s = this.room.s, drew = id => { if (id && s.first && !s.first.rounds) { openRolls(s, id); this.refresh(); } };
    for (const seat of this.table.seats.values()) {
      const p = seat.prompt, M = seat.mirror; if (!p || !M.ready || seat.busy) continue; if (p.starterChoice) { const me = M.list(M.game.Players).find(x => this.pids[x.LobbyPlayerName] === seat.p.id); if (!me) continue; if (p.ok?.enabled && p.highlighted?.includes(me.$key)) this.send(seat, 'ok'); else if (p.selectablePlayers?.length && !p.highlighted?.includes(me.$key)) this.send(seat, 'selectPlayer', { key: me.$key }); return drew(seat.p.id); }
      const x = /^(.+?),? (?:is|are|you are) going first/i.exec(plain(p.message)); if (x) return drew(this.pids[x[1]] || (/^you$/i.test(x[1]) ? seat.p.id : null));
    }
  }
  rolling() {
    const s = this.room.s; if (!this.began || this.closed || !s.first) return; if (this.over) { s.first = null; return; } this.leader(); if (!s.first.rounds) { if (Date.now() - this.held > 12000) { s.first = null; this.refresh(); } return; }
    const ev = []; rollTick(s, ev); if (ev.length) this.share(ev);
  }
  share(ev) { for (const x of this.table.seats.values()) { for (const e of ev) if (e.e === 'throw') this.line(x, { pid: e.pid, kind: 'roll', text: `rolls ${e.r} for the first turn` }); else if (e.e === 'first') this.line(x, { pid: e.pid, kind: 'turn', text: 'goes first' }); this.flush(x, ev); } }
  // A card made somebody roll. The engine only says so in a note, just before it acts on the number, so the dice go out ahead of the result.
  cast(seat, m) {
    const x = /^(.+) rolled (\d+(?:(?:, and |, | and )\d+)*)\.?$/.exec(plain(m.message)), pid = x && this.pids[x[1]]; if (!pid) return false; if (seat !== this.table.host) return true;
    const name = plain(m.title), ref = /\((\d+)\)\s*$/.exec(m.title || '')?.[1], text = Object.values(this.names.defs).find(d => d.name === name || d.faces.some(f => f.name === name))?.faces.map(f => f.text).join('\n') || '', r = x[2].match(/\d+/g).map(Number).slice(0, 6), top = Math.max(...r), sides = [+/\bd(\d+)\b/.exec(text)?.[1], 20, 100].find(n => n >= top) || 100;
    (this.dice ||= []).push({ e: 'roll', pid, sides, r, by: name, ...(ref && { src: this.tag(+ref) }), ...(sides === 20 && { v: r.map(() => toss(Math.random, .9)) }) }); clearTimeout(this.casting); this.casting = setTimeout(() => this.letGo(), 140); return true;
  }
  letGo() { clearTimeout(this.casting); const l = this.dice; this.dice = null; if (l?.length && !this.closed) for (const x of this.table.seats.values()) if (x.view) this.room.push(x.p.id, l); }
  // A shuffled library's cards lose their old names, so nobody can follow one through the shuffle.
  reshuffle(seat, who) { if (seat !== this.table?.host) return; for (const r of seat.mirror.at(who)?.Library || []) { const t = this.tags.get(r.ref); if (t) { (this.old ||= new Map()).set(r.ref, t); this.tags.delete(r.ref); this.keys.delete(t); } } }
  write(seat, e) { if (!e || QUIET.has(e.type)) return; let text = plain(e.message), pid = null; for (const [n, id] of Object.entries(this.pids || {})) if (text.startsWith(n + ' ')) { pid = id; text = text.slice(n.length + 1); break; } if (text) this.line(seat, { pid, kind: LOG[e.type] || 'sys', text }); }
  line(seat, l) { seat.log.push({ i: seat.logN = (seat.logN || 0) + 1, t: Date.now(), ...l }); if (seat.log.length > 250) seat.log.shift(); }
  say(pid, text) { for (const x of this.table.seats.values()) { this.line(x, { pid, kind: 'chat', text }); this.flush(x, [{ e: 'chat', pid, text }]); } }
  soon(seat) { if (!this.began || seat.later) return; seat.later = setTimeout(() => { seat.later = null; this.flush(seat); }, 35); }
  refresh() { if (this.began && !this.closed) for (const x of this.table.seats.values()) this.flush(x); }
  flush(seat, more = []) {
    if (this.dice?.length) this.letGo();
    if (!this.began || this.closed || !seat.mirror.ready || !seat.mirror.game.Players) return; clearTimeout(seat.later); seat.later = null;
    const g = seat.mirror.game, p = seat.prompt, sig = JSON.stringify([g.Turn, g.Phase, (g.Stack || []).map(r => r.ref), p?.message, p?.ok, p?.cancel, (p?.selectable || []).length, p?.highlighted]); if (seat.sig !== sig) { seat.sig = sig; seat.promptN++; } if (g.GameOver && !this.over) this.finish(seat, true);
    const was = seat.view, { view, need } = buildView(this, seat); this.fall(view); const ev = was ? diffEvents(this, seat, was, view, seat.raw, seat.hints) : [{ e: 'start' }]; seat.raw = []; if (ev.some(e => e.e === 'move' || e.e === 'wipe')) seat.hints = { sacrifice: 0, destroy: 0 }; seat.view = view; seat.need = need; this.room.push(seat.p.id, [...ev, ...more]); if (!this.grant(seat)) this.autopass(seat);
  }
  // Who is out, in the order it happened. Two who fall in the same moment share it.
  fall(v) { if (this.settled) return; this.turnN = Math.max(this.turnN, v.turn.n); const had = this.down.flat(), now = v.order.filter(i => v.players[i].out && !had.includes(i)); if (now.length) this.down.push(now); }
  gives(pid) { if (!this.gave.includes(pid)) this.gave.push(pid); }
  crown(seat) { this.winner = this.pids[seat.mirror.game.WinningPlayerName] || null; this.room.s.winner = this.winner; }
  finish(seat, quiet) { if (this.over || !this.began) return; this.over = true; seat ||= this.table.host; this.crown(seat); this.fall({ order: this.order, turn: { n: seat.mirror.game.Turn || 0 }, players: Object.fromEntries(this.order.map(i => { const p = seat.mirror.list(seat.mirror.game.Players).find(x => this.pids[x.LobbyPlayerName] === i); return [i, { out: !p || !!p.HasLost }]; })) }); this.room.settle?.(this); this.room.s.status = 'ended'; if (!quiet) this.refresh(); else for (const x of this.table.seats.values()) if (x !== seat) this.soon(x); }
  // Between a choice and the engine's next prompt, the old prompt is still on file. Nothing may be pressed or skipped then.
  send(seat, what, data) { clearTimeout(seat.freeing); seat.busy = true; seat.cleared = seat.live = false; seat.fromPriority = !!seat.prompt?.priority; seat.link.send(what, data); seat.freeing = setTimeout(() => this.free(seat, false), data ? 1200 : 6000); this.soon(seat); }
  free(seat, live) { if (live) seat.live = true; clearTimeout(seat.freeing); if (seat.busy) { seat.busy = false; seat.promptN++; this.soon(seat); } }
  pick(seat, k) { seat.lastKey = k; this.send(seat, 'selectCard', { key: k, menu: false, x: 0, y: 0 }); }
  // Quick hands: a card chosen while the engine was still busy with the last one waits its turn, as long as the question hasn't changed.
  grant(seat) {
    const a = seat.view.ask, now = Date.now(); if (!seat.wishes?.length || a.busy) return false; if (a.request || seat.asks.size) seat.wishes = [];
    while (seat.wishes.length) { const w = seat.wishes[0], t = this.tag(w.k), same = w.kind === a.kind && now - w.at < 2500, ok = ['attack', 'block'].includes(a.kind) || (a.kind === 'pick' ? a.cards.includes(t) && !a.chosen.includes(t) : a.playable.includes(t) || a.kind === 'pay' && a.cards.includes(t)); if (same && ok) { seat.wishes.shift(); this.pick(seat, w.k); return true; } if (same && now - w.at < 700) return false; seat.wishes.shift(); }
    return false;
  }
  // Skips the moments where a player has nothing to do, unless they asked to be stopped every time.
  autopass(seat) {
    const a = seat.view.ask, v = seat.view; if (!a || a.request || a.busy || !seat.live || a.kind !== 'priority' || !seat.auto || !a.ok?.enabled || a.playable.length || v.players[v.me]?.out) return; if (v.turn.active === v.me && !v.stack.length && (v.turn.raw === 'MAIN1' || v.turn.raw === 'MAIN2')) return;
    if (seat.passing) return; const n = seat.promptN; seat.passing = setTimeout(() => { seat.passing = null; if (this.closed || seat.promptN !== n || seat.asks.size || seat.busy) return this.closed || this.autopass(seat); this.send(seat, 'ok'); }, v.stack.length ? 420 : 120);
  }
  setAuto(seat) { seat.link.send('setSetting', { key: 'autoPassNoActions', value: 'false' }); }
  // One player's choice. Only their own seat hears it, and the engine checks that it is allowed.
  act(pid, a) {
    const seat = this.table?.seats.get(pid); if (!seat) return 'You’re watching this game.'; if (a.a === 'chat') { const t = String(a.text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 240); if (t) this.say(pid, t); return; } if (a.a === 'roll') { const e = { e: 'roll', pid, sides: 20, r: [1 + Math.floor(Math.random() * 20)], v: [tidy(a.v) || toss()], fun: true }; for (const x of this.table.seats.values()) { this.line(x, { pid, kind: 'roll', text: `rolls a d20: ${e.r[0]}` }); this.flush(x, [e]); } return; }
    if (this.over) return; if (this.room.s.first) { if (a.a === 'tray') atTray(this.room.s, pid); else if (a.a === 'throw') { const ev = [], no = throwDie(this.room.s, pid, a.v, ev); if (no) return no; this.share(ev); } if (a.a !== 'concede') return; } const L = seat.link, key = i => (typeof i === 'string' ? this.keys.get(i) : null), M = seat.mirror;
    if (a.a === 'concede') { this.gives(pid); L.send('concede'); return; }
    if (a.a === 'auto') { seat.auto = !!a.v; this.flush(seat); return; }
    if (a.a === 'eliminate') { const p = this.room.s.players[a.pid], other = this.table.seats.get(a.pid); if (pid !== this.room.s.host || !other || p.connected) return 'You can only do that for someone who has lost their connection.'; this.gives(a.pid); other.link.send('concede'); return; }
    if (a.a !== 'r') return 'The rules handle that. Tap a glowing card to play it.';
    const stale = a.n !== seat.promptN; switch (a.do) {
      case 'ok': case 'cancel': case 'endTurn': if (stale || seat.busy) return; this.send(seat, a.do); return;
      // Taking a move back is open to everyone's eyes: each seat gets the news, and it stays in the log.
      case 'undo': { if (seat.busy) return; if (!/^Undo/.test(seat.prompt?.cancel?.label || '')) return 'There’s nothing to take back right now. Once a card is drawn or revealed, or someone else has acted, it stays as it is.'; const last = seat.log.findLast(l => l.pid === pid && !['chat', 'undo'].includes(l.kind) && !/^triggered/.test(l.text))?.text, what = last ? last.slice(0, 120) : 'their last move'; this.send(seat, 'undo', {}); for (const x of this.table.seats.values()) { this.line(x, { pid, kind: 'undo', text: `takes back: ${what}` }); this.flush(x, [{ e: 'undo', pid, what }]); } return; }
      case 'card': { const k = key(a.iid); if (k == null || seat.asks.size) return; if (seat.busy) { if (!stale && k !== seat.lastKey) seat.wishes = [...(seat.wishes || []).filter(w => w.k !== k), { k, kind: seat.view?.ask.kind, at: Date.now() }].slice(-5); return; } this.pick(seat, k); return; }
      case 'player': { const p = M.list(M.game.Players).find(x => this.pids[x.LobbyPlayerName] === a.pid); if (p && !seat.asks.size && !seat.busy) this.send(seat, 'selectPlayer', { key: p.$key }); return; }
      case 'stack': { const c = seat.view.cards[a.iid]; if (c?.key && !seat.asks.size && !seat.busy) this.send(seat, 'selectStackItem', { key: c.key }); return; }
      case 'mana': if (COLOR[a.c] && !seat.busy) this.send(seat, 'useMana', { color: COLOR[a.c] }); return;
      case 'reply': { const q = seat.asks.get(a.id); if (!q || JSON.stringify(a.value ?? null).length > 20000) return; seat.asks.delete(a.id); this.send(seat, 'reply', { id: a.id, value: a.value ?? null }); this.soon(seat); return; }
      case 'stops': L.send('setStops', { mine: !!a.mine, phases: Array.isArray(a.phases) ? a.phases.filter(p => STOPS.includes(p)) : null }); return;
    }
  }
}
