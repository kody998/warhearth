// A room's game while the rules engine is in charge. The engine decides what is legal and what happens;
// this keeps one view per seat, passes each player's choices back, and turns every change into something to animate.
import { refusal, tidyLine } from './words.js';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { findEngine, Engine, heapFor } from './engine.js';
import { RulesTable, loadNames } from './table.js';
import { Names } from './names.js';
import { buildView, diffEvents, kindOf, missed, plain } from './view.js';
import { Loops } from './loops.js';
import { Same } from './same.js';
import { Mend } from './mend.js';
import { Back } from './back.js';
import { Absent, plainest } from './absent.js';
import { fold, foldEvents, members, alike } from '../../shared/pile.js';
import { arrange } from '../../shared/layout.js';
import { holdRolls, openRolls, atTray, throwDie, rollTick, toss, tidy } from '../../shared/dice.js';

// The same question, whatever numbers it shows this time.
const unnumbered = s => String(s || '').replace(/\d+/g, '#');
const rid = () => Math.random().toString(36).slice(2, 11).padEnd(9, '0'), LOG = { STACK_ADD: 'cast', STACK_RESOLVE: 'cast', DAMAGE: 'dmg', LIFE: 'life', COMBAT: 'dmg' }, QUIET = new Set(['MANA', 'PHASE', 'TURN', 'MULLIGAN', 'GAME_OUTCOME', 'MATCH_RESULTS']);
const COLOR = { W: 1, U: 2, B: 4, R: 8, G: 16, C: 32 }, STOPS = ['UPKEEP', 'DRAW', 'MAIN1', 'COMBAT_BEGIN', 'COMBAT_DECLARE_ATTACKERS', 'COMBAT_DECLARE_BLOCKERS', 'COMBAT_DAMAGE', 'COMBAT_END', 'MAIN2', 'END_OF_TURN'];
let where; export async function rulesReady(home) { where = await findEngine(home); if (where) await loadNames(home); return !!where; }
export const rulesOn = () => !!where;
const OPEN = ['battlefield', 'graveyard', 'exile', 'command', 'stack']; /* where everybody can see a card */
const live = new Set(); export const closeAll = () => { for (const g of live) g.close(); };
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { closeAll(); setTimeout(() => process.exit(0), 150); }); process.once('exit', closeAll);

const LIMIT = { think: 75, again: 20, rope: 30, gone: 60, ...JSON.parse(process.env.MATCH_LIMITS || '{}') };
export class RulesGame {
  // room: { s, push(pid, view, need, events), end(reason) }. lookup reaches the card database.
  constructor(room, lookup) { Object.assign(this, { room, lookup, tags: new Map(), keys: new Map(), over: false, winner: null, closed: false, down: [], gave: [], turnN: 0, steps: new WeakMap() }); this.loops = new Loops(this); this.same = new Same(this); this.mend = new Mend(this); this.back = new Back(this); this.absent = new Absent(this); }
  // `prev`: the game this one follows, whose engine deals again.
  async start(prev) {
    const s = this.room.s, people = s.order.filter(i => !s.players[i].bot), bots = s.order.filter(i => s.players[i].bot), ids = [...people, ...bots], deckOf = i => s.players[i].deck;
    this.names = new Names(Object.fromEntries(ids.map(i => [i, deckOf(i)])), this.lookup, () => this.refresh()); live.add(this);
    const engine = this.engine = prev?.engine || new Engine({ ...where, dir: join(process.env.RULES_DIR || tmpdir(), `warhearth-${process.pid}-${rid()}`), memory: heapFor(ids.length, !!s.solo), ...(s.solo && { lean: true }) });
    // Should the engine ever trip over a mistake of its own, the table hears about it at once and can start again. A match that ends like this counts for nobody.
    engine.onFall = () => { if (this.closed || this.over || !this.began) return; this.mourn('tripped'); this.close(); this.room.end('The rules engine tripped over something and can’t go on with this game. It doesn’t count for anyone, and your decks are still chosen, so you can start again right away.'); };
    engine.onExit = code => { if (!this.closed) { this.mourn(code); this.close(); this.room.end(engine.burst ? 'There was more on the table than the rules engine could hold, so this game had to stop. Turning off “Enforce the rules” lets a table hold thousands of tokens.' : 'The rules engine stopped, so this game can’t go on.'); } };
    engine.onFull = x => this.loops.full(x);
    try {
      const t = Date.now(), hear = (id, m, seat) => this.hear(id, m, seat); if (prev) { prev.still(); this.up = 0; this.table = prev.table; this.table.onSeat = hear; } else { await engine.start(); this.up = Date.now() - t; if (this.closed) throw new Error('The table closed.'); this.table = new RulesTable(engine, ids.map(id => ({ id, name: s.players[id].name, ai: s.players[id].bot, deck: deckOf(id) })), hear); }
      this.pids = Object.fromEntries(this.table.players.map(p => [p.name, p.id])); await (prev ? this.table.again() : this.table.start());
    } catch (e) { this.close(); throw e; }
    this.began = true; delete s.mended; s.startedAt = Date.now(); for (const seat of this.table.seats.values()) { Object.assign(seat, { log: seat.log || [], castFrom: seat.castFrom || {}, auto: seat.auto ?? true }); this.setAuto(seat); } this.order = this.table.host.mirror.list(this.table.host.mirror.game.Players).map(p => this.pids[p.LobbyPlayerName]); s.order = [...this.order]; if (s.solo) s.solo.n = (s.solo.n || 0) + 1; else if (s.order.length > 1) { holdRolls(s); this.held = Date.now(); } this.refresh();
    this.ticks = setInterval(() => (s.match ? this.clock() : this.absent.tick()), 1000); this.ticks.unref();
    // A very big board can keep the engine thinking for a while. People hear about it instead of wondering.
    this.watch = setInterval(() => { if (this.over || this.told || !(this.asked > this.heard) || Date.now() - this.asked < 9000) return; this.told = true; for (const i of this.order) this.room.tell?.(i, 'There’s a lot on the table, so the rules need a moment. Hang on.'); }, 3000); this.watch.unref();
  }
  // The engine stopped in the middle of a game. Nobody at the table can say why, so this is written down for the owner, without names.
  mourn(code) {
    const e = this.engine, who = this.table?.players.map(p => p.name).filter(Boolean) || [], plain = l => who.reduce((t, n, i) => t.split(n).join(`Player ${i + 1}`), String(l).split(e.token).join('…')).slice(0, 300);
    console.error('rules stopped mid-game', JSON.stringify({ code, burst: e.burst, turn: this.turnN, seats: this.order?.length, up: Math.round((Date.now() - this.room.s.startedAt) / 1000) || 0, asks: [...(this.table?.seats.values() || [])].map(s => { const q = s.view?.ask; return q?.request ? `${q.request.kind} of ${q.request.options?.length || 0}` : q?.kind || ''; }), said: e.tail.filter(l => /Exception|Error|^\s+at |Killed|memory/i.test(l)).slice(-14).map(plain) }));
  }
  // In a match nobody is kept waiting for good. After a while without a move a rope burns, and then the game goes on without that choice.
  // The third time, or once someone has been gone for too long, they lose. LIMIT is in seconds: to think, the rope itself, and for a lost connection.
  clock(now = Date.now()) {
    if (!this.room.s.match || this.over || this.closed || !this.began || this.room.s.first) return; let rope = null;
    for (const seat of this.table.seats.values()) {
      const id = seat.p.id, p = this.room.s.players[id], a = seat.view?.ask?.request?.look ? { ...seat.view.ask, request: null } : seat.view?.ask, owes = a && !seat.view.players[id]?.out && !this.gave.includes(id) && (a.request || !a.busy && a.kind && a.kind !== 'wait'); if (!owes) { seat.asked = null; continue; }
      const key = a.request ? 'q' + a.request.id : a.n; if (seat.asked?.key !== key) seat.asked = { key, at: now }; const t = (now - Math.max(seat.asked.at, seat.did || 0)) / 1000, gone = !p?.connected, think = gone ? LIMIT.gone : seat.slips ? LIMIT.again : LIMIT.think; if (t < think) continue;
      const until = Math.max(seat.asked.at, seat.did || 0) + (think + LIMIT.rope) * 1000; if (now < until) { if (!rope || until < rope.until) rope = { pid: id, until }; continue; }
      seat.slips = (seat.slips || 0) + 1; seat.asked = null; if (gone || seat.slips > 2 || a.request || !['priority', 'attack', 'block', 'opening', 'starter'].includes(a.kind) || !a.ok?.enabled) { this.quits(id); for (const i of this.order) this.room.tell?.(i, i === id ? 'You took too long, so you’re out of this match.' : `${this.room.s.players[id].name} ${gone ? 'lost their connection' : 'took too long'} and is out of the match.`); } else { this.send(seat, 'ok'); this.room.tell?.(id, `Time ran out, so the game went on. ${seat.slips > 1 ? 'Next time you’re out of the match.' : 'Keep an eye on the clock.'}`); }
    }
    if (rope?.pid !== this.rope?.pid || rope?.until !== this.rope?.until) { this.rope = rope; this.refresh(); }
  }
  // Everything stops here except the engine itself, which may be needed for another game.
  still() { this.closed = true; clearTimeout(this.after); live.delete(this); clearInterval(this.watch); clearInterval(this.ticks); clearTimeout(this.casting); this.loops.end(); this.mend.end(); for (const x of this.table?.seats.values() || []) clearTimeout(x.passing), clearTimeout(x.later); }
  close() { if (this.closed) return; this.still(); if (this.table) this.table.close(); else this.engine?.stop(); }
  // Cards get names of their own, so nobody can work out a hidden card from the engine's numbering.
  tag(k) { let t = this.tags.get(k); if (!t) { t = 'c' + rid(); this.tags.set(k, t); this.keys.set(t, k); } return t; }
  stackTag(M, r) { const k = r.ref ?? r, it = M.at(k); return it && !it.Ability && it.SourceCard && M.at(it.SourceCard) ? this.tag(it.SourceCard.ref) : 's' + k; }
  pidOf(M, r) { const p = M.at(r); return p ? this.pids[p.LobbyPlayerName] || null : null; }
  hear(id, m, seat) {
    if (seat.march) seat.march.news = Date.now(); // still working through the taps
    this.heard = Date.now(); this.told = false; this.loops.near(seat, m);
    if (this.mend.on && this.mend.hears(seat, m)) return; seat.log ||= []; seat.castFrom ||= {}; seat.hints ||= { sacrifice: 0, destroy: 0 }; seat.raw ||= []; seat.promptN ||= 1;
    switch (m.t) {
      case 'state': this.rewound(seat, m); for (const e of m.events) { if (e.kind === 'cardMoved' && e.to?.zone === 'Stack' && e.from) seat.castFrom[this.tag(e.card.ref)] = e.from.zone.toLowerCase(); if (e.kind === 'shuffled') this.reshuffle(seat, e.player); } for (const e of m.events) seat.raw.push(e); this.loops.watch(seat); this.runOn(seat); this.step(seat); if (m.events.length) this.flow(seat); else this.soon(seat); break;
      case 'playable': seat.playable = m; if (seat.busy && (seat.fromPriority || seat.fromPay) && !m.cards.length) seat.cleared = true; this.soon(seat); break;
      // Right after a choice or a payment the engine first clears the old prompt's cards and repeats it. That echo isn't a new prompt: a double tap on Pay would count as OK to whatever comes next.
      case 'prompt': { seat.promptAt = Date.now(); if (!this.leads) this.leads = this.begins(seat, m); if (this.room.s.solo && m.starterChoice && m.cancel?.enabled) { if (!(Date.now() - seat.second < 3000)) { seat.second = Date.now(); this.send(seat, 'cancel'); } break; } /* alone with a dummy, it always begins, so your first turn has a draw, as at a full table */ if (m.opening === 'bottom') { const n = this.mulls?.[seat.p.id] || 0; if (seat.tucked === n) break; /* the engine says it once more after the answer */ if (n === 1 && m.ok?.enabled && this.room.s.order.length > 2) { this.send(seat, 'ok'); break; } } /* after the free mulligan there's nothing to put back, so nobody is asked */ if (this.loops.prompt(seat)) { this.soon(seat); break; } if (seat.march?.now && !m.ok?.enabled) seat.march.now.heard = true; const face = JSON.stringify([m.message, m.ok, m.cancel, m.priority]); if (seat.cleared && face === seat.face) seat.cleared = false; else { seat.face = face; if (seat.march) this.step(seat); else if (seat.run) this.runOn(seat); else { this.free(seat, true); if (this.letBe(seat)) { this.flow(seat); break; } } } this.soon(seat); break; } case 'request': case 'controls': if (m.t === 'request') { seat.askedAt = Date.now(); if (this.began && (this.loops.asks(seat, m) || this.same.answers(seat, m))) break; if (m.kind === 'reveal' && this.looks(seat, m)) break; for (const x of this.table?.seats.values() || []) if (x !== seat) this.soon(x); } if (m.t === 'request' && m.kind === 'order' && m.options?.length > 1 && m.min === m.options.length && m.options.every(o => !o.card && plain(o.label) === plain(m.options[0].label))) { seat.asks.delete(m.id); seat.link.send('reply', { id: m.id, value: { indices: m.default?.indices?.length ? m.default.indices : m.options.map((_, i) => i), remember: false } }); break; } // a hundred of the same trigger, in any order
        if (m.t === 'controls') seat.controls = m; this.soon(seat); break;
      case 'sound': if (m.name in seat.hints) seat.hints[m.name]++; break;
      case 'log': for (const { entry } of m.entries || []) this.write(seat, entry); this.soon(seat); break;
      case 'gameOver': this.finish(seat); break;
      case 'notice': if (this.began && m.message && !this.cast(seat, m)) this.room.tell(id, refusal(plain(m.message), [...this.table.seats.values()].map(x => x.p.name))); if (['attack', 'block'].includes(kindOf(seat.prompt || { message: '' }))) this.reopen(seat); break; case 'flash': this.free(seat, false); this.room.tell(id, null, 'no'); break;
    }
  }
  // What was lying open on the table a moment ago is no news: a land that goes back to its owner's hand needs no window, a line in the history is enough.
  // Now and then the engine names a card without saying which one it is. If its owner has one of that name lying in the open, it's that one.
  known(seat, options, who, at) {
    if (who && at !== 'hand' && options.length && options.every(o => / Token(?: \(\d+\))?$/.test(plain(o.label)))) return true; /* a token that has left the table is nobody's secret, and it's gone for good */
    const used = new Set(options.map(o => o.iid)); if (who) options = options.map(o => { if (o.iid) return o; const n = plain(o.label).replace(/ \(\d+\)$/, ''), i = Object.keys(seat.view?.cards || {}).find(i => { const c = seat.view.cards[i]; return c.def && !c.down && c.owner === who && OPEN.includes(c.zone) && !used.has(i) && this.names.defs[c.def]?.name === n; }); used.add(i); return { ...o, iid: i }; });
    const l = options.map(o => o.iid), now = Date.now(); if (!l.length || !l.every(i => i && (now - (seat.left?.get(i) || 0) < 9000 || seat.view?.cards[i]?.def && OPEN.includes(seat.view.cards[i].zone)))) return false;
    const n = options.map(o => plain(o.label).replace(/ \(\d+\)$/, '')); const all = n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0]; if (who && at === 'hand') this.line(seat, { pid: who, kind: 'move', text: `took ${all} back to their hand` }); return true; /* anywhere else everybody sees for themselves */
  }
  // Cards that are shown to somebody. The engine would hold up the whole table until each of them has closed the window, even someone who is away from their phone.
  // So it's told right away that they've looked. They still get to see the cards for as long as they like, and the names are in their history.
  looks(seat, m) {
    if (!this.began || !seat.mirror.ready || !m.options?.length) return false; const asks = seat.asks; let q; try { seat.asks = new Map([[m.id, m]]); const { view } = buildView(this, seat); q = view.ask?.request; const [, name, at] = q && /^Looking at cards in (.+?)['’]s? (hand|command|graveyard|exile|battlefield)$/.exec(q.message) || []; if (q && this.known(seat, q.options, this.pids[name], at)) { asks.delete(m.id); seat.link.send('reply', { id: m.id, value: true }); return true; } if (q) q = { ...q, look: true, options: q.options.map(o => { const c = o.iid && view.cards[o.iid]; return c?.def ? { label: c.down ? this.names.defs[c.def]?.name || o.label : o.label, def: c.def } : o; }) }; } finally { seat.asks = asks; } if (!q) return false;
    asks.delete(m.id); seat.link.send('reply', { id: m.id, value: true }); this.shown(seat, q); this.soon(seat); return true;
  }
  shown(seat, q) {
    const n = q.options.map(o => plain(o.label).replace(/ \(\d+\)$/, '')); if (Date.now() - (seat.saw?.at || 0) < 9000 && n.every(x => seat.saw.n.includes(x))) return; seat.saw = { at: Date.now(), n };
    seat.looks = [...(seat.looks || []), q].slice(-3); this.line(seat, { pid: null, kind: 'reveal', text: `Shown to you: ${n.length > 8 ? `${n.slice(0, 8).join(', ')} and ${n.length - 8} more` : n.join(', ')}` });
  }
  // The same for somebody's hand: there the engine lays the cards open and waits for OK.
  peeks(seat, view) {
    const a = view.ask, x = a && a.kind === 'pick' && !seat.asks.size && !a.busy && seat.live && a.ok?.enabled && !a.cards.length && /^Looking at cards in (.+?)(?:['’]s?) (\w+)/.exec(a.text || ''), pid = x && this.pids[x[1]]; if (!pid) return;
    const l = Object.values(view.cards).filter(c => c.zone === x[2] && (c.owner === pid || c.ctrl === pid) && c.def && !c.hidden).map(c => ({ label: this.names.defs[c.def]?.name || '', def: c.def, iid: c.iid })); if (l.length && !this.known(seat, l, pid, x[2])) this.shown(seat, { kind: 'reveal', min: -1, max: -1, selected: [], default: [], id: 'look-' + rid(), message: a.text, options: l.map(({ iid, ...o }) => o), look: true });
    this.send(seat, 'ok'); Object.assign(a, { kind: 'wait', text: '', ok: undefined, cancel: undefined, request: a.request || seat.looks?.[0] });
  }
  // ---- dice
  // Everyone rolls for the first turn. The engine has already drawn who starts, at random, and that player's die comes up highest.
  // If it drew a person it asks them who should begin. The highest roll begins, so that is answered for them.
  begins(seat, p) { const x = /^(.+?),? (?:is|are|you are) going first/i.exec(plain(p.message)); return x ? this.pids[x[1]] || (/^you$/i.test(x[1]) ? seat.p.id : null) : null; }
  leader() {
    const s = this.room.s, drew = id => { if (id && s.first && !s.first.rounds) { openRolls(s, id); this.refresh(); } };
    for (const seat of this.table.seats.values()) {
      const p = seat.prompt, M = seat.mirror; if (!p || !M.ready || seat.busy) continue; if (p.starterChoice) { const me = M.list(M.game.Players).find(x => this.pids[x.LobbyPlayerName] === seat.p.id); if (!me) continue; if (p.ok?.enabled && p.highlighted?.includes(me.$key)) this.send(seat, 'ok'); else if (p.selectablePlayers?.length && !p.highlighted?.includes(me.$key)) this.send(seat, 'selectPlayer', { key: me.$key }); return drew(seat.p.id); }
      const id = this.begins(seat, p); if (id) return drew(id);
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
  write(seat, e) { if (!e || QUIET.has(e.type) || /due to Dev Cheats/.test(e.message)) return; const off = /^(.+?) - \[Couldn't add to stack, failed to target\]/.exec(plain(e.message)); if (off) { /* it went back to the hand, so only its owner may hear its name */ const n = off[1], c = Object.values(seat.view?.cards || {}).find(c => c.ctrl === seat.p.id && ['hand', 'command'].includes(c.zone) && this.names.defs[c.def]?.name === n); if (c) this.line(seat, { pid: seat.p.id, kind: 'sys', text: `had nothing to aim ${n} at, so it wasn’t cast` }); return; } for (const raw of plain(e.message).split('\n')) { let text = tidyLine(e.type, raw), pid = null; for (const [n, id] of Object.entries(this.pids || {})) if (text.startsWith(n + ' ')) { pid = id; text = text.slice(n.length + 1); break; } if (!pid) { const m = / (didn't block|blocks) /.exec(text), c = m && Object.values(seat.view?.cards || {}).find(c => c.zone === 'battlefield' && /Planeswalker|Battle/.test(c.type || '') && this.names.defs[c.def]?.name === text.slice(0, m.index)); if (c) { pid = c.ctrl; text = text.slice(m.index + 1); } } /* it's the player who blocks or doesn't, never the planeswalker under attack */ if (text) this.line(seat, { pid, kind: LOG[e.type] || 'sys', text }); } }
  // The game has gone back a step. The engine doesn't say so, but it sends that player every single thing on the table again. Until then nobody is told: the move may just have gone through.
  rewound(seat, m) {
    const w = this.rewind; if (!w || w.seat !== seat) return; if (Date.now() - w.at > 8000) { this.rewind = null; return; } if (Object.keys(m.newObjects || {}).length < seat.mirror.o.size * .6) return; this.rewind = null; if (w.last) this.steps.delete(w.last); /* the next one they take back is the one before it */
    for (const x of this.table.seats.values()) { this.line(x, { pid: w.pid, kind: 'undo', text: `takes back: ${w.what}` }); this.flush(x, [{ e: 'undo', pid: w.pid, what: w.what }]); }
  }
  // Nothing can be taken back once its step is over, so each line remembers the step it was written in.
  phase(seat) { const g = seat.mirror?.game; return `${g?.Turn} ${g?.Phase}`; }
  line(seat, l) { const x = { i: seat.logN = (seat.logN || 0) + 1, t: Date.now(), ...l }; seat.log.push(x); (this.steps ||= new WeakMap()).set(x, this.phase(seat)); if (seat.log.length > 250) seat.log.shift(); }
  say(pid, text) { for (const x of this.table.seats.values()) { this.line(x, { pid, kind: 'chat', text }); this.flush(x, [{ e: 'chat', pid, text }]); } }
  soon(seat, ms = 35) { if (!this.began || seat.later) return; seat.later = setTimeout(() => { seat.later = null; this.flush(seat); }, Math.max(ms, this.rest(seat))); }
  // A view of thousands of cards takes a while to put together, so with a board like that several changes go out as one.
  rest(seat) { if (this.loops.on) return Math.max(0, 500 + Math.min(500, (seat.cost || 0) * 7) - (Date.now() - (seat.at || 0))); return seat.cost > 7 || seat.run || seat.march || seat.let ? Math.max(0, Math.min(500, Math.max(seat.run || seat.march ? 500 : 120, (seat.cost || 0) * 7)) - (Date.now() - (seat.at || 0))) : 0; }
  flow(seat) { const ms = this.rest(seat); if (ms) this.soon(seat, ms); else this.flush(seat); }
  refresh() { if (this.began && !this.closed) for (const x of this.table.seats.values()) this.flush(x); }
  flush(seat, more = []) {
    if (this.dice?.length) this.letGo();
    if (!this.began || this.closed || !seat.mirror.ready || !seat.mirror.game.Players) return; clearTimeout(seat.later); seat.later = null; const t0 = performance.now();
    const g = seat.mirror.game, p = seat.prompt, sig = JSON.stringify([g.Turn, g.Phase, (g.Stack || []).map(r => r.ref), p?.message, p?.ok, p?.cancel, (p?.selectable || []).length, p?.highlighted]); if (seat.sig !== sig) { seat.sig = sig; seat.promptN++; } seat.shown = p && { kind: kindOf(p), says: unnumbered(p.message) }; if (g.GameOver && !this.over) this.finish(seat, true);
    const was = seat.view, { view, need } = buildView(this, seat); this.peeks(seat, view); this.fall(view); view.mend = this.mend.news(); view.absent = this.absent.news(); if (this.mend.on && view.ask) Object.assign(view.ask, { kind: 'wait', text: 'Putting it right…', busy: true, request: undefined, playable: [], cards: [], players: [], stack: [], chosen: [] }); view.mended = this.room.s.mended; const ev = was ? this.mend.hush(diffEvents(this, seat, was, view, seat.raw, seat.hints)) : [{ e: 'start' }]; if (was) for (const x of missed(ev, was, view)) { const c = view.cards[x.iid] || was.cards[x.iid], n = this.names.defs[c.def]?.name; if (n && !c.down) this.line(seat, { pid: null, kind: 'sys', text: `${n} ${x.text}` }); } seat.raw = []; if (was) for (const i in was.cards) { const o = was.cards[i]; if (o.def && OPEN.includes(o.zone) && view.cards[i]?.zone !== o.zone) (seat.left ||= new Map()).set(i, Date.now()); } if (ev.some(e => e.e === 'move' || e.e === 'wipe')) seat.hints = { sacrifice: 0, destroy: 0 }; seat.view = view; seat.need = need;
    // Big groups of the same card go out as one pile each. seat.view keeps them all, seat.pile is what the player gets to see.
    const f = fold(view), all = [...ev, ...more], out = seat.pile ? foldEvents(all, seat.pile, f) : all; for (const id of view.order) arrange(f.view.players[id].zones.battlefield.map(i => f.view.cards[i]), c => c.type);
    seat.pile = f; this.room.push(seat.p.id, out); seat.cost = performance.now() - t0; seat.at = Date.now(); if (this.gave.length) this.partings(); if (this.mend.open?.ready) this.mend.near(); this.back.look(seat); this.pointTo(seat); if (seat.asks.size) this.waive(seat); if (!this.mend.on && this.loops.on?.seat !== seat && !this.bows(seat) && !this.grant(seat) && !this.same.step(seat)) this.autopass(seat); if (this.absent.sits.has(seat.p.id)) this.absent.stand(seat);
  }
  // Who is out, in the order it happened. Two who fall in the same moment share it.
  fall(v) { if (this.settled) return; this.turnN = Math.max(this.turnN, v.turn.n); const had = this.down.flat(), now = v.order.filter(i => v.players[i].out && !had.includes(i)); if (now.length) this.down.push(now); }
  gives(pid) { if (!this.gave.includes(pid)) this.gave.push(pid); if (this.loops.on?.seat.p.id === pid) this.loops.end(); }
  // Somebody gave up and the engine hasn't been told yet. Once it has, it takes them out as soon as anybody makes a move.
  leaving() { return [...this.table.seats.values()].some(s => this.gave.includes(s.p.id) && !s.gone && s.view && !s.view.players[s.p.id]?.lost); }
  // The other player who has something to decide right now, and telling the rest when that changes.
  asking(seat) { return [...this.table.seats.values()].find(s => s !== seat && !s.busy && s.prompt && !s.prompt.opening && !s.prompt.starterChoice && kindOf(s.prompt) !== 'wait' && !this.gave.includes(s.p.id)); }
  pointTo(seat) { if (!this.began || seat.busy || !seat.prompt || seat.prompt.opening || kindOf(seat.prompt) === 'wait') return; const n = `Waiting for ${this.room.s.players[seat.p.id].name}...`; for (const x of this.table.seats.values()) if (x !== seat && x.view?.ask?.kind === 'wait' && !x.asks.size && x.view.ask.text && x.view.ask.text !== n && !x.point) { x.point = setTimeout(() => { x.point = null; if (!this.closed && x.view?.ask?.kind === 'wait' && !x.asks.size) this.soon(x); }, 150); x.point.unref?.(); } }
  // Somebody who's out has nothing left to decide, but the engine still asks: whoever leaves shows their face-down cards to all, and it waits until each player has looked.
  waive(seat) { if (this.closed || this.over || !seat.view?.players[seat.p.id]?.lost) return; for (const [id, q] of [...seat.asks]) { if (q.ours) continue; seat.asks.delete(id); seat.link.send('reply', { id, value: q.kind === 'reveal' ? true : plainest(q) }); } }
  // Somebody else has a window open that came after this player's last prompt.
  elsewhere(seat) { return [...this.table.seats.values()].some(s => s !== seat && s.asks.size && s.askedAt > (seat.promptAt || 0)); }
  // Somebody gives up, leaves, or is let go. Everyone sees it at once, but the engine is only told when nobody is in the middle of a choice:
  // it takes all their cards away on the spot, and a question about cards that are gone can never be answered. When nobody has a move to make, it's in the middle of something too.
  quits(pid) { if (!this.order) return; this.gives(pid); this.refresh(); this.partings(); }
  partings() {
    const seats = [...this.table.seats.values()], left = this.order.filter(i => !this.gave.includes(i) && !this.down.flat().includes(i)), going = seats.filter(s => this.gave.includes(s.p.id) && !s.gone && s.view && !s.view.players[s.p.id]?.lost); if (this.closed || this.over || this.loops.on && !this.loops.on.rest) return; // a repeat gets to the end of its round first
    // Only one player is left, so it's over. Goodbyes that crossed inside the engine can leave it waiting all the same, so the last one is said again until it has understood.
    if (!going.length) { const s = left.length < 2 && this.gave.length && seats.filter(s => s.gone).sort((a, b) => a.gone - b.gone).at(-1); if (!s) return; if ((this.pleas = (this.pleas || 0) + 1) > 5) return this.lost(left[0]); if (Date.now() - s.gone > 1500) { s.gone = Date.now(); s.link.send('concede'); this.soon(s, 250); } return this.later(800); }
    const free = s => !s.asks.size && !s.busy && (!s.prompt || ['wait', 'priority', 'attack', 'block'].includes(kindOf(s.prompt))); const live = s => s.prompt && kindOf(s.prompt) !== 'wait'; if (left.length > 1 && !(seats.every(free) && seats.some(live) && !this.room.s.first)) return;
    // One at a time: two who leave in the same instant could otherwise trip each other up inside the engine. Whoever is next gets their turn as soon as the first is really gone.
    if (this.parting()) return this.later(400);
    // Taking somebody out happens alongside whatever the engine is doing, and the two trip over each other when it's busy: its game stops for good. So it has to be waiting for somebody. A computer that's thinking gets a few seconds.
    const rests = left.length > 1 || Date.now() - this.heard > 220 && seats.some(s => !s.busy && live(s) && !/^Waiting for/.test(s.prompt.message) || [...s.asks.values()].some(q => !q.ours)); if (!rests && (this.waits = (this.waits || 0) + 1) < 40) return this.later(150); /* with more than one left, that's been seen to above */
    // While the opening hands are dealt, whoever takes the first turn is the last to go: without them the engine would look for its first player for ever. A window still open at the end of it would do the same.
    const early = !seats.some(s => s.view?.turn.n > 0), lead = early && going.find(s => s.p.id === this.leads); if (early && (this.patient = (this.patient || 0) + 1) < 25) { if (!this.leads && going.length > 1) return this.later(200); const open = lead && going.length === 1 && seats.filter(s => [...s.asks.values()].some(q => !q.ours)); if (open?.length) { for (const s of open) for (const [id, q] of [...s.asks]) if (!q.ours) { s.asks.delete(id); this.send(s, 'reply', { id, value: plainest(q) }); } return this.later(300); } }
    const l = lead && going.length > 1 ? going.filter(s => s !== lead) : going, s = l.find(live) || l[0]; s.gone = Date.now(); s.link.send('concede'); this.soon(s, 250); if (going.length > 1 || left.length < 2) this.later(400);
  }
  // It's decided, and the engine still doesn't say so: then its game has come to a stop, and nobody should have to wait for it. The next game gets a new engine.
  lost(winner) { if (this.over || this.closed || !this.began) return; console.error('rules never ended a game that was over', JSON.stringify({ turn: this.turnN, said: this.engine.tail.filter(l => /Exception|^\s+at /.test(l)).slice(-6).map(l => l.slice(0, 160)) })); this.stays = winner || null; this.finish(); this.engine.onExit = null; this.table.close(); }
  later(ms) { clearTimeout(this.after); this.after = setTimeout(() => this.partings(), ms); this.after.unref(); }
  // Somebody has said goodbye, and the engine hasn't cleared their place yet. It only does so when the player it's waiting for makes a move.
  parting() { return [...this.table.seats.values()].some(s => s.gone && !s.view?.players[s.p.id]?.lost && Date.now() - s.gone < (this.order.filter(i => !this.gave.includes(i) && !this.down.flat().includes(i)).length > 1 ? 4000 : 900)); } // with one player left it's decided anyway
  // The engine would also wait for the one who left to move the game on, so whatever it still asks them is passed on, called off or answered somehow.
  bows(seat) {
    const id = seat.p.id, out = () => this.closed || this.over || seat.view.players[id]?.lost; if (!this.gave.includes(id)) return false; if (out()) { if (!this.closed && !this.over && !seat.asks.size && seat.promptN !== seat.nudge && (seat.nudges = (seat.nudges || 0) + 1) < 12 && seat.prompt?.ok?.enabled && kindOf(seat.prompt) !== 'wait') { seat.nudge = seat.promptN; seat.link.send('ok'); } return true; } /* in case it had just turned to them */ if (seat.bowing) return true;
    seat.bowing = setTimeout(() => {
      seat.bowing = null; const a = seat.view.ask; if (out() || !a || this.room.s.first) return; if (!seat.asks.size && (a.busy || !a.kind || a.kind === 'wait')) return; const n = seat.bowed = (seat.bowed || 0) + 1; if (n > 80) return; if (n > 40 && !seat.gone) { seat.gone = Date.now(); seat.link.send('concede'); }
      seat.looks = null; if (seat.asks.size) { const q = [...seat.asks.values()][0]; seat.asks.delete(q.id); this.send(seat, 'reply', { id: q.id, value: q.default ?? null }); return; } if (!seat.gone && ['priority', 'attack', 'block'].includes(a.kind) && !this.parting()) return this.partings(); // if someone else is on their way out, this one passes first, or both would wait for each other
      const any = [...(a.cards || []), ...(a.stack || [])].filter(i => !a.chosen?.includes(i)).map(i => this.keys.get(i)).find(k => k != null), order = ['pay', 'pick'].includes(a.kind) ? ['cancel', 'ok'] : ['ok', 'cancel'], can = order.filter(k => a[k]?.enabled); seat.let = null; seat.wishes = [];
      if (can.length) this.send(seat, can[n % 4 === 0 ? can.length - 1 : 0]); else if (any != null) this.pick(seat, any); else if (a.players?.length) this.act(id, { a: 'r', do: 'player', pid: a.players[0], n: seat.promptN });
    }, 180); return true;
  }
  crown(seat) { this.winner = this.pids[seat.mirror.game.WinningPlayerName] || this.stays || null; this.room.s.winner = this.winner; }
  finish(seat, quiet) { if (this.over || !this.began) return; this.over = true; seat ||= this.table.host; this.crown(seat); const sp = this.table.host.spin; if (!this.winner && (sp?.on || Date.now() - sp?.was < 6000)) this.why = 'loop'; /* on a busy server the end comes a little after the loop */ this.fall({ order: this.order, turn: { n: seat.mirror.game.Turn || 0 }, players: Object.fromEntries(this.order.map(i => { const p = seat.mirror.list(seat.mirror.game.Players).find(x => this.pids[x.LobbyPlayerName] === i); return [i, { out: !p || !!p.HasLost }]; })) }); this.room.settle?.(this); this.room.s.status = 'ended'; if (!quiet) this.refresh(); else for (const x of this.table.seats.values()) if (x !== seat) this.soon(x); }
  // Between a choice and the engine's next prompt, the old prompt is still on file. Nothing may be pressed or skipped then.
  send(seat, what, data, q) { this.asked = Date.now(); if (what === 'cancel' && seat.prompt?.opening === 'keep' && !seat.busy) (this.mulls ||= {})[seat.p.id] = (this.mulls[seat.p.id] || 0) + 1; if (what === 'ok' && seat.prompt?.opening === 'bottom') seat.tucked = this.mulls?.[seat.p.id] || 0; this.loops.heard(seat, what, q ? data.value : data, q); clearTimeout(seat.freeing); seat.busy = true; seat.cleared = seat.live = false; seat.fromPriority = !!seat.prompt?.priority; seat.fromPay = !!seat.prompt?.paying; this.back.heard(seat, what); seat.link.send(what, data); seat.freeing = setTimeout(() => this.free(seat, false), (data ? 1200 : 6000) * this.weight(seat)); this.soon(seat); }
  // The last card a choice allows ends it by itself, and the next question is there at once. An OK that was meant for the one before reaches a button that's off: the engine says nothing, and the player would wait for an answer that never comes. So it isn't passed on.
  fits(seat, what) { const p = seat.prompt, was = seat.shown; if (!p || !was) return true; return !!p[what]?.enabled && kindOf(p) === was.kind && (was.kind !== 'pick' || unnumbered(p.message) === was.says); }
  // The engine turns down an attack or a block it doesn't allow with a few words, and then just waits: it doesn't ask again. So the buttons come back as soon as no news follows.
  reopen(seat) { if (!seat.busy) return; clearTimeout(seat.freeing); seat.freeing = setTimeout(() => this.free(seat, false), 300); }
  // The more there is on the table, the longer the engine may take to answer.
  weight(seat) { return Math.min(12, 1 + Math.floor(seat.mirror.o.size / 700)); }
  free(seat, live) { if (live) seat.live = true; clearTimeout(seat.freeing); if (seat.busy) { seat.busy = false; seat.promptN++; this.soon(seat); } }
  pick(seat, k) { seat.lastKey = k; seat.used = seat.view?.cards?.[this.tag(k)]; this.loops.used(seat, k); this.send(seat, 'selectCard', { key: k, menu: false, x: 0, y: 0 }); }
  // Some or all of a pile: its cards are chosen one after another, for as long as the engine keeps asking the same thing.
  // Each choice has to show before the next goes out. The engine can miss one that comes on the heels of another.
  choose(seat, keys, kind = kindOf(seat.prompt)) { if (keys.length < 2 || !['attack', 'block', 'pick'].includes(kind)) { if (keys.length) this.pick(seat, keys.at(-1)); return; } seat.wishes = []; seat.run = { kind, keys, all: keys.length, ask: kind === 'pick' ? unnumbered(seat.prompt.message) : null, tries: 0 };
    // Most of a big pile: it's quicker to send everyone and call the others back.
    const mine = kind === 'attack' && keys.length > 24 && seat.prompt.cancel?.enabled && !this.charging(seat).size ? Object.values(seat.view.cards).filter(c => c.ctrl === seat.p.id && c.zone === 'battlefield' && /Creature/.test(c.type) && !c.tapped && !c.sick).length : Infinity;
    if (mine - keys.length + 8 < keys.length) { Object.assign(seat.run, { want: new Set(keys), keys: [], all: mine - keys.length || 1 }); this.send(seat, 'cancel'); seat.freeing && clearTimeout(seat.freeing); seat.freeing = setTimeout(() => seat.run?.want && this.runOff(seat), 9000 * this.weight(seat)); return; }
    this.runOn(seat);
  }
  charging(seat) { return new Set((seat.mirror.game.CombatView || []).flatMap(b => (b.attackers || []).map(a => a.ref))); }
  chosen(seat, k, kind, back) { if (back) return !this.charging(seat).has(k); const M = seat.mirror, p = seat.prompt; if (kind === 'pick') return !!p.highlighted?.includes(k) || !p.selectable?.some(r => (r.ref ?? r) === k); for (const b of M.game.CombatView || []) if (((kind === 'attack' ? b.attackers : b.blockers || b.plannedBlockers) || []).some(r => r.ref === k)) return true; return kind === 'block' && p.message.includes(`(${k})`); }
  runOn(seat) {
    const r = seat.run, p = seat.prompt; if (!r) return false; if (seat.asks.size || kindOf(p) !== r.kind || r.ask && unnumbered(p.message) !== r.ask) return this.runOff(seat);
    if (r.want) { const on = this.charging(seat); if (!on.size) return true; r.keys = [...on].filter(k => !r.want.has(k)); r.back = true; r.want = null; }
    if (r.now != null) { if (!this.chosen(seat, r.now, r.kind, r.back)) return true; r.now = null; r.tries = 0; } while (r.keys.length && this.chosen(seat, r.keys[0], r.kind, r.back)) r.keys.shift(); if (!r.keys.length) return this.runOff(seat);
    r.now = r.keys.shift(); clearTimeout(seat.freeing); seat.busy = true; seat.cleared = seat.live = false; seat.fromPriority = seat.fromPay = false; seat.lastKey = r.now; if (!r.back) this.loops.heard(seat, 'selectCard', { key: r.now }); seat.link.send('selectCard', { key: r.now, menu: false, x: 0, y: 0 });
    seat.freeing = setTimeout(() => { if (seat.run !== r) return; if (r.tries++ > 2) this.runOff(seat); else { r.keys.unshift(r.now); r.now = null; this.runOn(seat); } }, 900 * this.weight(seat)); return true;
  }
  runOff(seat) { seat.run = null; clearTimeout(seat.freeing); this.free(seat, true); this.flow(seat); return false; }
  // ---- an army's orders: who goes for whom, worked off toward what was asked for last
  // The creatures that can attack, gathered by what they are. A group keeps its name and its creatures for as long as the question is open, wherever they're sent.
  roll(seat, view) {
    if (/attack as a band/i.test(seat.prompt.message)) return seat.army = null; // bands are put together one tap at a time, straight at the engine
    const q = seat.army ||= { groups: [], has: new Set(), no: [], p: 0 }, own = i => view.cards[i]?.ctrl === seat.p.id && view.cards[i].zone === 'battlefield' && /Creature/.test(view.cards[i].type), at = new Map(view.combat.map(x => [x.iid, x.target]));
    const can = new Set([...(seat.prompt.selectable || []).map(r => this.tag(r.ref ?? r)), ...(seat.busy ? [] : seat.playable?.cards || []).map(r => this.tag(r.ref ?? r)), ...at.keys()].filter(own)), fresh = (view.players[seat.p.id]?.zones.battlefield || []).filter(i => can.has(i) && !q.has.has(i));
    for (const ids of alike(view, fresh)) { q.groups.push({ g: ids[0], ids }); for (const i of ids) q.has.add(i); }
    const groups = q.groups.map(x => ({ g: x.g, ids: x.ids.filter(own) })).filter(x => x.ids.length).map(x => { const to = {}; for (const i of x.ids) if (at.get(i)) to[at.get(i)] = (to[at.get(i)] || 0) + 1; return { ...x, n: x.ids.length, at: to }; });
    return { p: q.p, left: seat.march?.left || 0, groups, no: q.no, ...(!groups.length && !seat.playable && { wait: true }) };
  }
  places(seat) { const r = new Map(); for (const b of seat.mirror.game.CombatView || []) for (const a of b.attackers || []) r.set(a.ref, b.defender?.ref ?? null); return r; }
  // Who can be attacked, by the name they have here. A player who is out, or a card that isn't there, can't.
  foe(seat, t) { const v = seat.view, M = seat.mirror; if (v.players[t]) return t === seat.p.id || v.players[t].out ? null : M.list(M.game.Players).find(x => this.pids[x.LobbyPlayerName] === t)?.$key ?? null; const c = v.cards[t]; return c?.zone === 'battlefield' && c.ctrl !== seat.p.id && /Planeswalker|Battle/.test(c.type) ? this.keys.get(t) ?? null : null; }
  campaign(seat, a) {
    const q = seat.army; if (!q || kindOf(seat.prompt) !== 'attack' || seat.asks.size || seat.busy && !seat.march || !Array.isArray(a.plan)) return;
    const plan = new Map(a.plan.slice(0, 3000).filter(x => Array.isArray(x) && x[1] && typeof x[1] === 'object')), where = this.places(seat), want = new Map(), group = new Map();
    for (const x of q.groups) {
      const need = new Map(), rest = []; for (const [t, n] of Object.entries(plan.get(x.g) || {}).slice(0, 40)) { const k = this.foe(seat, t); if (k != null && n > 0 && !q.no.some(o => o[0] === x.g && o[1] === t)) need.set(k, Math.min(x.ids.length, Math.floor(n))); }
      // Whoever is where they should be stays there, and those still at home go before anyone is sent from one player to another.
      for (const i of x.ids) { const k = this.keys.get(i), t = where.get(k); if (k == null) continue; group.set(k, x.g); if (need.get(t) > 0) { need.set(t, need.get(t) - 1); want.set(k, t); } else rest.push(k); } rest.sort((m, n) => where.has(m) - where.has(n));
      for (const [t, n] of need) for (let i = 0; i < n && rest.length; i++) want.set(rest.shift(), t); for (const k of rest) want.set(k, null);
    }
    seat.wishes = []; seat.march = Object.assign(seat.march || { now: null, tries: 0 }, { want, group, p: Math.floor(a.p) || 0, go: !!a.go, bad: false, skip: null, single: false, rush: 0, sure: false, last: null, hold: 0 }); if (!seat.march.now) this.step(seat);
  }
  // The engine takes creatures one at a time. The first of a kind has to show before the next goes out; once it does, the rest of its kind follow in one go.
  step(seat) {
    const r = seat.march, p = seat.prompt; if (!r) return; if (seat.asks.size || kindOf(p) !== 'attack') return this.halt(seat); const at = this.places(seat), w = r.now, get = k => at.get(k) ?? null;
    if (w?.many) {
      const miss = w.many.filter(k => get(k) !== w.to).length, t = Date.now(); if (miss < w.miss) { w.gap = Math.max(w.gap * .8, t - w.since); w.since = t; } w.miss = miss;
      if (miss < 30 && w.next.length) { const more = w.next.splice(0, 60); w.many.push(...more); w.miss += more.length; w.since = t; this.tapAll(seat, more); return; }
      if (w.next.length || get(w.many.at(-1)) !== w.to) { if (t - w.since < Math.max(260, w.gap * 3)) return; if (miss === w.many.length) r.single = true; } if (++r.rush > 9) r.single = true;
      r.now = null; r.tries = 0; clearTimeout(r.clock);
    } else if (w) {
      const there = w.all ? at.size > 0 : w.none ? !at.size : w.aim != null ? p.highlighted?.some(k => (k.ref ?? k) === w.aim) : get(w.k) === w.to;
      if (!there) { const why = w.late || w.heard && p.ok?.enabled && w.k != null && w.to != null && plain(p.message).split(/\n\s*\n/)[1]; if (!why) return; this.deny(seat, w, why === true ? '' : why); } r.now = null; r.tries = 0; clearTimeout(r.clock);
    }
    const left = [...r.want].filter(([k, t]) => get(k) !== t && !r.skip?.has(k)); r.left = left.length; const sure = [...r.want].find(([, t]) => t != null); if (left.length > 1) r.sure = false; if (!left.length && (r.sure || !r.rush || !sure)) { if (r.go && !r.bad && !p.ok?.enabled && r.hold++ < 60) { clearTimeout(r.clock); r.clock = setTimeout(() => seat.march === r && !this.closed && this.step(seat), 50); return; } return this.halt(seat, true); }
    const go = (now, what, data) => { r.now = now; clearTimeout(seat.freeing); clearTimeout(r.clock); seat.busy = true; seat.cleared = seat.live = false; seat.fromPriority = seat.fromPay = false; seat.link.send(what, data); const wait = () => { if (seat.march !== r || r.now !== now || this.closed) return; const calm = Date.now() - r.news, need = 700 + 250 * this.weight(seat); if (calm < need) r.clock = setTimeout(wait, need - calm + 20); else if (r.tries++ > 3) { now.late = true; this.step(seat); } else go(now, what, data); }; r.news = Date.now(); r.clock = setTimeout(wait, 900); this.soon(seat); }, face = t => go({ aim: t }, this.players(seat).has(t) ? 'selectPlayer' : 'selectCard', this.players(seat).has(t) ? { key: t } : { key: t, menu: false, x: 0, y: 0 });
    const facing = t => p.highlighted?.some(k => (k.ref ?? k) === t), sum = new Map(); for (const t of r.want.values()) if (t != null) sum.set(t, (sum.get(t) || 0) + 1); const sent = [...sum.values()].reduce((a, n) => a + n, 0);
    // When most of them go for the same player, it's quicker to send everyone there and put the others right. Calling everybody back is one move too.
    if (sent > 4 && !at.size && !r.dash && p.cancel?.kind === 'alphaStrike' && p.cancel.enabled) { const [t, n] = [...sum].sort((a, b) => b[1] - a[1])[0]; if (r.want.size - n + 1 < sent) { if (!facing(t)) return face(t); r.dash = true; return go({ all: true }, 'cancel'); } }
    if (at.size > 3 && !sent && p.cancel?.kind === 'callBack' && p.cancel.enabled) return go({ none: true }, 'cancel');
    // After a rush, one of them steps back and forth once more. That makes the engine tell the whole truth again, before anyone counts on it.
    if (!left.length) { const [k, t] = r.last && r.want.get(r.last) != null ? [r.last, r.want.get(r.last)] : sure; r.last = k; if (!facing(t)) return face(t); r.sure = true; r.last = null; return go({ k, to: null }, 'selectCard', { key: k, menu: false, x: 0, y: 0 }); }
    if (r.again) { r.again = false; return go({ none: true }, 'cancel'); }
    // A tap on somebody already attacking the player in question calls them back, so that player has to be the one in question.
    const by = ([k, t]) => t ?? get(k), [k, t] = left.find(x => facing(by(x))) || left[0], to = by([k, t]); if (!facing(to)) return face(to);
    const g = r.group.get(k), same = !r.single && (t == null || [...at].some(([o, d]) => d === t && r.group.get(o) === g)) ? left.filter(x => x[1] === t && by(x) === to && r.group.get(x[0]) === g).map(x => x[0]) : [];
    if (same.length < 3) return go({ k, to: t }, 'selectCard', { key: k, menu: false, x: 0, y: 0 });
    // In the rush a tap can get lost, and the engine can be late to say where the last ones went. Its answer about the very last one has the whole truth in it, so that's when they're counted, and whoever is missing is asked again.
    const next = same.slice(), many = next.splice(0, 60), now = r.now = { many, next, to: t, miss: many.length, since: Date.now(), gap: 120 * this.weight(seat) }, look = () => { if (seat.march !== r || r.now !== now || this.closed) return; this.step(seat); if (r.now === now) r.clock = setTimeout(look, 60); };
    clearTimeout(seat.freeing); clearTimeout(r.clock); seat.busy = true; seat.cleared = seat.live = false; seat.fromPriority = seat.fromPay = false; this.tapAll(seat, many); r.clock = setTimeout(look, 60); this.soon(seat);
  }
  tapAll(seat, keys) { for (const k of keys) seat.link.send('selectCard', { key: k, menu: false, x: 0, y: 0 }); }
  players(seat) { return new Set(seat.mirror.list(seat.mirror.game.Players).map(x => x.$key)); }
  // The engine won't have it. Everyone like that one is spared the asking and comes home (sending everybody at once puts them at somebody else), and the player hears why.
  deny(seat, w, why) {
    const r = seat.march, q = seat.army, name = k => (this.players(seat).has(k) ? this.pidOf(seat.mirror, k) : this.tag(k)); if (w.k != null && w.to == null && !r.redone) { r.redone = r.again = true; return; } r.bad = true; r.skip ||= new Set(); if (w.aim != null) { for (const [k, t] of r.want) if (t === w.aim) r.skip.add(k); return; } if (w.k == null) return;
    const g = r.group.get(w.k); for (const [k, t] of r.want) if (r.group.get(k) === g && t === w.to) w.to == null ? r.skip.add(k) : r.want.set(k, null); if (why && w.to != null && name(w.to) && !q.no.some(o => o[0] === g && o[1] === name(w.to))) q.no.push([g, name(w.to), why]);
  }
  halt(seat, done) { const r = seat.march; seat.march = null; clearTimeout(r.clock); if (seat.army) seat.army.p = r.p; if (done && r.go && !r.bad && seat.prompt.ok?.enabled) return this.send(seat, 'ok'); this.free(seat, true); this.flow(seat); }
  // A long run of the same trigger, let through in one go: every time the engine asks about the next one, the answer is already there.
  sig(M, it) { return it && `${it.ActivatingPlayer?.ref}|${it.Ability}|${M.at(M.at(it.SourceCard)?.CurrentState)?.Name}|${unnumbered(it.Description)}`; }
  top(seat) { const M = seat.mirror, it = M.at(M.game.Stack?.[0]); return it && { key: it.$key, trigger: it.SourceTrigger > 0, sig: this.sig(M, it), n: M.game.Stack.length }; }
  letBe(seat) {
    const l = seat.let, p = seat.prompt; if (!l) return false; const t = this.top(seat), k = /^Waiting for/.test(p.message) ? 'wait' : kindOf(p); if (t && t.sig !== l.sig || seat.asks.size || !['priority', 'wait'].includes(k) || !l.forced && !seat.auto) { seat.let = null; return false; }
    if (k === 'wait' || !p.ok?.enabled || !t || l.key === t.key && Date.now() - l.at < 900 * this.weight(seat)) return true; l.key = t.key; l.at = Date.now(); this.send(seat, 'ok'); return true;
  }
  // Quick hands: a card chosen while the engine was still busy with the last one waits its turn, as long as the question hasn't changed.
  grant(seat) {
    const a = seat.view.ask, now = Date.now(); if (!seat.wishes?.length || a.busy) return false; if (seat.asks.size) seat.wishes = [];
    while (seat.wishes.length) { const w = seat.wishes[0], t = this.tag(w.k), same = w.kind === a.kind && now - w.at < 2500, ok = ['attack', 'block'].includes(a.kind) || (a.kind === 'pick' ? a.cards.includes(t) && !a.chosen.includes(t) : a.playable.includes(t) || a.kind === 'pay' && a.cards.includes(t)); if (same && ok) { seat.wishes.shift(); this.pick(seat, w.k); return true; } if (same && now - w.at < 700) return false; seat.wishes.shift(); }
    return false;
  }
  // Skips the moments where a player has nothing to do, unless they asked to be stopped every time.
  // Is there anything this player could do right now, by the engine's newest word?
  able(seat) { return (seat.playable?.cards || []).some(r => seat.view.cards[this.tag(typeof r === 'number' ? r : r.ref)]); }
  autopass(seat) {
    const a = seat.view.ask, v = seat.view; if (this.loops.on?.seat === seat || !a || a.request && !a.request.look || a.busy || !seat.live || a.kind !== 'priority' || !a.ok?.enabled || !seat.let?.forced && !this.loops.calmed(seat) && (!seat.auto || a.playable.length) || v.players[v.me]?.out) return; if (v.turn.active === v.me && !v.stack.length && (v.turn.raw === 'MAIN1' || v.turn.raw === 'MAIN2')) return;
    if (seat.passing) return; const n = seat.promptN; const t = v.stack.length && this.top(seat), many = t && seat.pile.has.has(seat.pile.of.get(v.stack.at(-1))); seat.passing = setTimeout(() => { seat.passing = null; if (this.closed || seat.promptN !== n || seat.asks.size || seat.busy || !this.fits(seat, 'ok')) return this.closed || this.autopass(seat); if (!seat.let?.forced && !this.loops.calmed(seat) && this.able(seat)) return; /* something to play has come in since */ if (many) seat.let = { sig: t.sig, key: t.key, at: Date.now() }; this.send(seat, 'ok'); }, this.loops.on ? 15 : seat.spin?.on ? 40 : v.stack.length ? 420 : 120);
  }
  setAuto(seat) { seat.link.send('setSetting', { key: 'autoPassNoActions', value: 'false' }); }
  // One player's choice. Only their own seat hears it, and the engine checks that it is allowed.
  act(pid, a) {
    const seat = this.table?.seats.get(pid); if (!seat) return 'You’re watching this game.'; if (a.a === 'chat') { const t = String(a.text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 240); if (t) this.say(pid, t); return; } if (a.a === 'roll') { const e = { e: 'roll', pid, sides: 20, r: [1 + Math.floor(Math.random() * 20)], v: [tidy(a.v) || toss()], fun: true }; for (const x of this.table.seats.values()) { this.line(x, { pid, kind: 'roll', text: `rolls a d20: ${e.r[0]}` }); this.flush(x, [e]); } return; }
    if (this.over) return; seat.did = Date.now(); if (a.a === 'r' && !['hold', 'stops'].includes(a.do)) seat.slips = 0; if (this.room.s.first) { if (a.a === 'tray') atTray(this.room.s, pid); else if (a.a === 'throw') { const ev = [], no = throwDie(this.room.s, pid, a.v, ev); if (no) return no; this.share(ev); } if (a.a !== 'concede') return; } const L = seat.link, key = i => (typeof i === 'string' ? this.keys.get(i) : null), M = seat.mirror;
    if (a.a === 'concede') { this.quits(pid); return; }
    if (a.a === 'sitout') return this.absent.act(pid, a); if (a.a === 'mend') return this.mend.act(pid, a); if (a.a === 'r' && this.mend.on) return; /* the table is being put right this very moment */
    if (a.a === 'auto') { seat.auto = !!a.v; this.flush(seat); return; }
    if (a.a === 'eliminate') { const p = this.room.s.players[a.pid], other = this.table.seats.get(a.pid); if (pid !== this.room.s.host || !other || p.connected) return 'You can only do that for someone who has lost their connection.'; this.quits(a.pid); return; }
    if (a.a !== 'r') return 'The rules handle that. Tap a glowing card to play it.';
    if (this.loops.on?.seat === seat && a.do !== 'again') return; // their hands are busy repeating
    const stale = a.n !== seat.promptN; switch (a.do) {
      case 'ok': case 'cancel': case 'endTurn': if (stale || seat.busy) return; if (a.do !== 'endTurn' && !this.fits(seat, a.do)) return void this.soon(seat); if (a.do === 'ok' && a.all && seat.view.stack.length) { const t = this.top(seat); if (t) seat.let = { sig: t.sig, key: t.key, at: Date.now(), forced: true }; } if (a.do !== 'endTurn') this.same.pressed(seat, a.do); this.send(seat, a.do); return;
      case 'army': this.campaign(seat, a); return;
      case 'again': return a.stop ? this.loops.stop(seat) : 'calm' in a ? this.loops.calm(seat, !!a.calm) : this.loops.start(seat);
      case 'hold': seat.let = null; this.soon(seat); return; // stop letting a pile of triggers go by
      // Taking a move back is open to everyone's eyes: each seat gets the news, and it stays in the log.
      case 'undo': { if (seat.busy) return; if (!/^Undo/.test(seat.prompt?.cancel?.label || '')) return 'There’s nothing to take back right now. Once a card is drawn or revealed, or someone else has acted, it stays as it is.'; const now = this.phase(seat), last = seat.log.findLast(l => l.pid === pid && !['chat', 'undo'].includes(l.kind) && !/^triggered/.test(l.text) && this.steps.get(l) === now), what = last ? last.text.slice(0, 120) : 'their last move'; this.rewind = { seat, pid, last, what, at: Date.now() }; this.send(seat, 'undo', {}); return; }
      case 'card': {
        // On a pile, a tap means one of its cards, or as many as they asked for. Tapping again before the last tap got through means the next one.
        const pile = seat.pile?.has.get(a.iid); if (pile && !seat.asks.size) { const many = Math.floor(a.many) || 1, l = members(seat.pile, a.iid, many).map(key).filter(k => k != null); if (many > 1) { if (stale || seat.busy) return; if (a.each) { const at = members(seat.pile, seat.view.combat.find(x => x.iid === seat.view.ask.attacker) ? seat.pile.of.get(seat.view.ask.attacker) ?? seat.view.ask.attacker : '', Infinity).map(key).filter(k => k != null); return void this.choose(seat, l.slice(0, at.length).flatMap((b, i) => [at[i], b])); } return void this.choose(seat, l); } }
        const k = key(pile ? pile.findLast(i => { const k = this.keys.get(i); return !seat.busy || k !== seat.lastKey && !seat.wishes?.some(w => w.k === k); }) || a.iid : a.iid); if (k == null || seat.asks.size) return; if (seat.busy) { if (!stale && k !== seat.lastKey) seat.wishes = [...(seat.wishes || []).filter(w => w.k !== k), { k, kind: seat.view?.ask.kind, at: Date.now() }].slice(-5); return; } this.same.chose(seat, k); this.pick(seat, k); return; }
      case 'player': { const p = M.list(M.game.Players).find(x => this.pids[x.LobbyPlayerName] === a.pid); if (p && !seat.asks.size && !seat.busy) { this.same.chose(seat, p.$key); this.send(seat, 'selectPlayer', { key: p.$key }); } return; }
      case 'same': return this.same.keep(seat, !!a.on);
      case 'stack': { const c = seat.view.cards[seat.pile ? members(seat.pile, a.iid)[0] : a.iid]; if (c?.key && !seat.asks.size && !seat.busy) this.send(seat, 'selectStackItem', { key: c.key }); return; }
      case 'mana': if (COLOR[a.c] && !seat.busy) this.send(seat, 'useMana', { color: COLOR[a.c] }); return;
      case 'reply': { if (seat.looks?.some(l => l.id === a.id)) { seat.looks = seat.looks.filter(l => l.id !== a.id); this.soon(seat); return; } const q = seat.asks.get(a.id); if (!q || JSON.stringify(a.value ?? null).length > 120000) return; seat.asks.delete(a.id); if (this.loops.answer(seat, q, a.value)) return void this.refresh(); this.same.said(seat, q, a.value); this.send(seat, 'reply', { id: a.id, value: a.value ?? null }, q); if (/legal attacks/i.test(q.labels?.[1])) this.reopen(seat); this.refresh(); return; }
      case 'stops': L.send('setStops', { mine: !!a.mine, phases: Array.isArray(a.phases) ? a.phases.filter(p => STOPS.includes(p)) : null }); return;
    }
  }
}
