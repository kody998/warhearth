// Online rooms: each one owns a game state, its connected sockets and any practice bots.
import { lean, sent } from '../shared/pick.js';
import { scene, lastWords } from './reports.js';
import { mkdir, readFile, writeFile, readdir, unlink, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createState, addPlayer, removePlayer, act, view, uid, log, rolling, cleanDeck } from '../shared/engine.js';
import { someDie } from '../shared/dice.js';
import { mayWear } from '../shared/rewards.js';
import { botMove, botName } from '../shared/bot.js';
import { dwell, paceOf, stops, mixing } from '../shared/pace.js';
import { MEMORY, TABLES, SPARE, SOLOS } from './rules/engine.js';
import { idle } from './rules/dummy.js';
import { totalmem, freemem, availableParallelism } from 'node:os';
import { RulesGame, rulesOn } from './rules/game.js';
import { unknownCards } from './rules/table.js';
import { resolveCards, search } from './cards.js';
import { VoiceTable } from './voice.js';
import { safely } from './mishap.js';
import { travel, touch as played, placeOf } from '../shared/arenas.js';
import { fold, foldEvents, unfold } from '../shared/pile.js';
import { touch, ranks, record, setWhere, guest, feat } from './league.js';
import { whoIs } from './accounts.js';
import { counts } from '../shared/ranks.js';
import { grade, bandOf, brief } from '../shared/power.js';
import { SAYINGS } from '../shared/seasons.js';
const rooms = new Map(), called = new Map(), ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let dir;
// Each rules game is a program of its own, so the memory at hand sets how many can run side by side.
const AWAY = Number(process.env.RULES_AWAY_MS) || 18e4, SIT = Number(process.env.MATCH_SIT_MS) || 25e3, IDLE = Number(process.env.SOLO_IDLE_MS) || 5 * 6e4, GONE = Number(process.env.SOLO_GONE_MS) || 2e4; let running = 0;
// A game that can make room for others: everybody has been gone from it for a while, or it's somebody alone with a dummy who hasn't touched it for minutes.
const yields = (now = Date.now()) => [...rooms.values()].filter(r => r.rules && (!r.socks.size && now - r.left > AWAY || r.s.solo && now - (r.did || 0) > IDLE)).sort((a, b) => !!b.s.solo - !!a.s.solo || a.left - b.left);
// How the latest enforced game's start went, step by step, so a slow or failing host can be understood from outside. No names in it.
export let lastStart = null; const mb = n => Math.round(n / 2 ** 20);
const note = (g, t, e) => { lastStart = { ok: !e, seconds: (Date.now() - t) / 1000, engine: g.up, heap: g.engine?.memory, steps: g.table?.steps, error: e?.message }; };
export const machine = () => ({ limit: Math.round(MEMORY), total: mb(totalmem()), free: mb(freemem()), node: mb(process.memoryUsage().rss), cpus: availableParallelism(), tables: TABLES, running, played: [...rooms.values()].filter(r => r.rules && r.socks.size).length }); // running: games open. played: the ones somebody is sitting at right now.
const SLEPT = 'This test game was closed because nothing had happened in it for a while.';
// Closes games everybody has walked away from. It goes by when the last person left, not by the last move, because a game can carry on for a while without them.
export function tidy(now = Date.now()) { for (const [k, r] of rooms) { if (r.s.solo && r.rules && (r.socks.size ? now - r.did > 30 * 6e4 : now - r.left > 5 * 6e4)) r.end(SLEPT); if (r.socks.size) continue; if (r.rules && now - r.left > 27 * 6e4) { if (r.alone()) r.settle(r.rules, true); r.end('Everyone left, so the game was closed.'); } if (now - r.at > 6 * 36e5) { clearInterval(r.timer); rooms.delete(k); } } }
export async function initRooms(dataDir) {
  dir = join(dataDir, 'rooms'); await mkdir(dir, { recursive: true });
  for (const f of await readdir(dir)) if (Date.now() - (await stat(join(dir, f))).mtimeMs > 3 * 864e5) await unlink(join(dir, f)).catch(() => {});
  setInterval(tidy, 3e5).unref();
}
// What's wrong with a deck, in words a player can act on.
export function friendly(p) {
  p = String(p || '').trim(); let m; if ((m = /color identity:\s*([\s\S]+)/.exec(p))) { const l = m[1].split('\n').map(x => x.trim()).filter(Boolean); return `${l.slice(0, 4).join(', ')}${l.length > 4 ? ` and ${l.length - 4} more` : ''} ${l.length > 1 ? 'don’t' : 'doesn’t'} match the commander’s colors.`; }
  if (/at least \d+ cards|at most \d+ cards|exactly \d+ cards/.test(p)) return 'the deck needs exactly 100 cards, counting the commander.'; if ((m = /more than (\d+) copies of the card (.+)/.exec(p))) return `only ${m[1] === '1' ? 'one copy' : m[1] + ' copies'} of ${m[2]} allowed.`; return p[0]?.toLowerCase() === p[0] ? 'the deck ' + p : p;
}
class Room {
  constructor(code, s, tokens = {}, who = {}, open = false) { Object.assign(this, { code, s, tokens, who, open, socks: new Map(), left: Date.now(), piles: new Map(), hist: [], mem: {}, at: Date.now(), seq: 0, due: 0 }); this.voice = new VoiceTable(this); this.timer = setInterval(() => this.bots(), 250); this.timer.unref(); }
  save() { this.at = Date.now(); if (this.saving) return; this.saving = setTimeout(() => { this.saving = null; writeFile(join(dir, this.code + '.json'), JSON.stringify({ s: this.s, tokens: this.tokens, who: this.who, open: this.open, rules: !!this.rules })).catch(() => {}); }, 2000); this.saving.unref(); }
  send(events = []) {
    if (this.rules && this.s.status !== 'lobby') { for (const pid of new Set(this.socks.values())) this.push(pid, []); return this.save(); }
    // Identical tokens travel as one pile with a number on it, and each player's piles are remembered so their moves can be read.
    const out = new Map(); for (const [ws, pid] of this.socks) { let o = out.get(pid); if (!o) { const { view: v, need } = view(this.s, pid), was = this.piles.get(pid), now = fold(v, this.s.defs); this.piles.set(pid, now); out.set(pid, o = { v: now.view, need, ev: was ? foldEvents(events, was, now) : events }); o.v.canRule = rulesOn(); o.v.hold = !!this.wait; if (this.odd && this.s.status === 'lobby') o.v.odd = Object.fromEntries(Object.entries(this.odd).filter(([i]) => i === pid || pid === this.s.host && this.s.players[i]?.bot)); } this.post(ws, o.v, o.need, this.s.defs, o.ev); }
    this.save();
  }
  // A rules game keeps a view per seat. Each phone is sent only what changed since its last one.
  push(pid, events) {
    const seat = this.rules?.table?.seats.get(pid); if (!seat?.pile) return; const v = seat.pile.view; for (const id of v.order) if (this.s.players[id]) v.players[id].connected = this.s.players[id].connected; if (this.s.next) v.next = this.s.next; v.host = this.s.host; this.at = Date.now();
    for (const [ws, id] of this.socks) if (id === pid) {
      const had = ws.had, first = had?.game !== this.rules, now = new Map(), cards = {}; for (const [i, c] of Object.entries(v.cards)) { const j = JSON.stringify(c); now.set(i, j); if (first || had.cards.get(i) !== j) cards[i] = c; }
      const gone = first ? [] : [...had.cards.keys()].filter(i => !now.has(i)), from = first ? 0 : had.log; const list = first ? null : had.list; ws.had = { game: this.rules, cards: now, log: v.log.at(-1)?.i || from, list: sent(v) }; this.post(ws, { ...lean(v, list), cards, log: v.log.filter(l => l.i > from) }, seat.need, this.rules.names.defs, events, first ? undefined : { gone });
    }
  }
  post(ws, view, need, all, events, delta) { const defs = {}; for (const id of need) if (!ws.known.has(id) && all[id]) { defs[id] = all[id]; ws.known.add(id); } if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'state', view, defs, events, delta })); }
  // What the table looks like to everyone, for a report about something that went wrong. The seat's own key opens it.
  scene(token) { const pid = this.tokens[token]; if (!pid || !this.s.players[pid]) return null; const seats = this.rules?.table?.seats, v = this.s.status === 'lobby' ? null : seats ? seats.get(pid)?.view : view(this.s, pid).view; return v ? scene(v, seats ? this.rules.names.defs : this.s.defs, seats ? [...seats].filter(([i]) => i !== pid && !this.s.players[i]?.bot).map(([, x]) => x.log) : []) : null; }
  tell(pid, message, kind) { for (const [ws, id] of this.socks) if (id === pid && ws.readyState === 1) ws.send(JSON.stringify({ t: 'note', message, kind })); }
  // Hands the table to the rules engine.
  async rule(pid) {
    const s = this.s, fail = m => { s.starting = false; delete s.again; delete s.match; s.problems = [].concat(m); this.send(); };
    if (s.host !== pid) return 'Only the host can start the game.'; if (s.starting) return; if (s.order.length < 2) return 'Commander needs at least two players. Add a practice opponent, or invite someone.'; if (s.order.some(i => !s.players[i].deck)) return 'Everyone needs a deck first.'; // A game everyone has walked away from gives up its place when somebody else wants to play.
    const left = running >= TABLES && yields().find(r => r !== this);
    if (running >= TABLES && !left) return 'This server is already running as many enforced games as it can. Try again when one finishes, or turn off “Enforce the rules”.'; if (left) left.end(left.s.solo ? 'People were waiting to play each other, so this test game made room for them.' : 'Everyone had left, so this game made room for another table.');
    s.starting = true; travel(s.settings); s.problems = []; s.result = null; this.send(); if (left) await new Promise(r => setTimeout(r, 1500)); const lost = []; for (const id of s.order) for (const n of await unknownCards(s.players[id].deck)) lost.push(`${s.players[id].name}: the rules engine doesn’t have “${n}” yet. Swap it, or turn off “Enforce the rules”.`); if (lost.length) return void fail(lost.slice(0, 8));
    running++; const g = this.rules = this.place(), t0 = Date.now();
    try { await g.start(); note(g, t0); if (this.rules !== g) return; s.starting = false; delete s.again; s.status = 'playing'; this.send(); } catch (e) { note(g, t0, e); g.close(); if (this.rules === g) this.rules = null; if (!e.decks) console.error('rules:', e.message, e.notes || '', g.engine?.tail.slice(-25).join('\n') || ''); fail(e.decks ? e.decks.map(d => `${d.name}: ${friendly(d.problem)}`) : 'The rules engine couldn’t start. Try again, or turn off “Enforce the rules”.'); }
  }
  // One place among the games that can run beside each other. It's free again once the game in it closes.
  place() { const g = new RulesGame(this, { find: resolveCards, search }), close = g.close.bind(g); g.close = () => { close(); if (!g.counted) { g.counted = true; running--; } }; return g; }
  // Somebody trying out a deck alone, against a dummy that never does a thing. The first time the engine has to wake up; after that it deals again at once.
  async solo(pid, a) {
    const s = this.s, no = m => { s.problems = [m]; this.send(); }; if (s.starting) return; if (a.deck) { const r = act(s, pid, { a: 'setDeck', deck: a.deck }); if (r.error) return no(r.error); act(s, pid, { a: 'settings', arena: a.arena, table: a.table, rules: true, ranked: false }); s.solo.deck = typeof a.id === 'string' ? a.id.slice(0, 80) : null; } if (!s.players[pid].deck) return no('Choose a deck first.');
    if (!s.players.dummy) { addPlayer(s, 'dummy', { name: 'Dummy', bot: true }); act(s, 'dummy', { a: 'profile', mat: { id: 'gang' } }); Object.assign(s.players.dummy, { name: 'Dummy', dummy: true, face: 'wiz:dummy', ready: true, deck: await idle(resolveCards) }); }
    const old = this.rules; if (!old) { if (!soloFree()) return no(FULL); return this.rule(pid); }
    return this.redeal(old, pid);
  }
  // The same people with the same decks: the engine that's already running deals the next game, in a fraction of the time. If it can't, a fresh one does.
  async redeal(old, pid) {
    const s = this.s; s.starting = true; const g = this.rules = this.place(); old.counted = true;
    try { await g.start(old); s.starting = false; s.status = 'playing'; this.send(); } catch { s.starting = false; old.close(); g.close(); if (this.rules !== g || this.gone()) return; this.rules = null; s.status = 'lobby'; return this.rule(pid); }
  }
  // ---- Another game with the same people. Everybody says so on the results screen, with the deck they had or another one, and it starts once there's nobody left to wait for.
  // Nobody is taken along who didn't ask: whoever leaves, or stays away, gives up the seat.
  rematch(pid, a) {
    const s = this.s, p = s.players[pid]; if (!this.done() || s.solo || !p || p.bot) return; if (a.deck) { const d = cleanDeck(a.deck); if (!d?.size) return 'That deck has no cards.'; (this.swaps ||= {})[pid] = { deck: a.deck, name: d.name }; }
    s.next = { ...s.next, [pid]: { in: a.on !== false, deck: this.swaps?.[pid]?.name || p.deck?.name } }; this.nextAt = 0; this.send(); this.renew();
  }
  done() { return this.s.status === 'ended' || !!this.rules?.over; }
  renew(now = Date.now()) {
    const s = this.s; if (!this.done() || !s.next || s.starting) return; const people = s.order.filter(i => !s.players[i].bot), bots = s.order.filter(i => s.players[i].bot), away = i => (s.players[i].connected ? 0 : now - (this.lost?.[i] || 0)), gone = i => this.quit?.has(i), yes = i => s.next[i]?.in;
    const stay = people.filter(i => !gone(i) && yes(i) && away(i) < 6e4), wait = people.filter(i => !gone(i) && !yes(i) && away(i) < 2e4); if (!stay.length || wait.length || stay.length + bots.length < 2) { this.nextAt = 0; return; }
    // A moment to see that everyone's in, or to change your mind. Against computers alone there's nobody to wait for.
    if (stay.length > 1) { this.nextAt ||= now + 1600; if (now < this.nextAt) return; } this.nextAt = 0; this.deal(stay);
  }
  deal(stay) {
    const s = this.s, swaps = this.swaps || {}, old = this.rules, same = old?.over && !old.closed && s.settings.rules !== false && s.order.every(i => s.players[i].bot || stay.includes(i)) && !stay.some(i => swaps[i]) && old.table.players.every(p => s.players[p.id]?.name === p.name); this.swaps = null; if (!stay.includes(s.host)) s.host = stay[0]; const host = s.host;
    if (s.match) s.settings.ranked = false; delete s.match; /* strangers who go again do it for fun */ act(s, host, { a: 'toLobby' }); for (const i of [...s.order]) if (!s.players[i].bot && !stay.includes(i)) { removePlayer(s, i); for (const [k, v] of Object.entries(this.tokens)) if (v === i) delete this.tokens[k]; for (const [ws, id] of this.socks) if (id === i) this.socks.delete(ws); } this.voice.tidy();
    s.problems = []; for (const i of stay) { const d = swaps[i] && act(s, i, { a: 'setDeck', deck: swaps[i].deck }); if (d?.error) s.problems.push(`${s.players[i].name}: ${d.error}`); s.players[i].ready = true; } if (!same) { this.rules = null; old?.close(); } if (s.problems.length) return this.send();
    // `again` tells the screens that this isn't the lobby, only the shuffling in between.
    s.again = true; if (same) { s.starting = true; travel(s.settings); s.result = null; this.send(); return this.redeal(old, host).finally(() => { delete s.again; }); } this.send(); const e = this.act(host, { a: 'start', met: true }); if (typeof e === 'string') s.problems = [e]; if (!s.starting) { delete s.again; this.send(); }
  }
  end(reason) { const g = this.rules; this.rules = null; if (this.s.match) this.s.settings.ranked = false; delete this.s.match; g?.close(); if (this.s.status === 'playing' || this.s.starting) { this.s.starting = false; act(this.s, this.s.host, { a: 'toLobby' }); if (this.s.status !== 'lobby') this.s.status = 'lobby'; if (reason) this.s.problems = [reason]; } this.send(); }
  // Who sat down here: their id in the rankings, and what they've earned so far. Others see the id, never the key.
  seat(pid, key) { const p = this.s.players[pid], id = whoIs(key), known = p && id && touch(id, { name: p.name, face: p.face }); if (!p) return; if (!known) { p.name = guest(p.name); return; } p.name = known.name; this.who[pid] = id; p.uid = id; p.rank = ranks(id); }
  // A game is over, or its last person walked out of it. Works out who came where and has it written down.
  settle(g, walked) {
    if (!g?.began || g.settled || this.s.solo) return; g.settled = true; const s = this.s, order = g.order.filter(i => s.players[i]), people = order.filter(i => !s.players[i].bot), board = people.length > 1 ? 'real' : 'npc', ids = people.map(i => this.who[i]), down = g.down.map(l => [...l]); if (!people.length) return;
    if (walked) for (const i of [...g.gave, ...people]) if (!down.flat().includes(i)) down.push([i]); const won = walked ? null : g.winner, out = down.flat(), groups = [[won], order.filter(i => i !== won && !out.includes(i)), ...down.reverse().map(l => l.filter(i => i !== won))].filter(l => l[0]), place = {}; let n = 1; for (const l of groups) { for (const i of l) place[i] = n; n += l.length; }
    const fun = board === 'real' && (!!s.match?.casual || s.settings.ranked !== true); // a friendly game: it's in everybody's record, and no rank moves
    const why = board === 'npc' && Date.now() - called.get(ids[0]) < 12e4 ? 'match' : s.mended ? 'mended' : board === 'npc' && s.settings.tally === false ? 'off' : ids.some(i => !i) && !(fun && ids.some(Boolean)) ? 'guest' : new Set(ids.filter(Boolean)).size < ids.filter(Boolean).length ? 'same' : (!s.match || fun) && !counts(g.turnN || 0, order.length, g.gave.length) ? 'short' : null; /* leaving a ranked match early still costs you; any other game has to get going first */ if (why) { s.result = { board, place, why }; return; }
    s.result = { board, place, ...(fun && { fun: s.match ? 'casual' : 'friends' }), players: record({ board, fun, league: fun ? null : this.league(order), winner: won, turn: g.turnN || 0, mins: Math.max(1, Math.round((Date.now() - s.startedAt) / 6e4)), seats: order.map(i => { const p = s.players[i], c = p.deck?.cards.find(x => x.commander)?.def; return { pid: i, id: this.who[i], name: p.name, bot: p.bot, place: place[i], cmd: c?.name, pic: c?.faces[0].img }; }) }) }; for (const i of people) s.players[i].rank = ranks(this.who[i], s.match?.band);
  }
  // The league a table plays in: everybody's deck has to be from the same one, with nobody but people at it.
  league(order = this.s.order) { const l = order.map(i => this.s.players[i]), b = new Set(l.map(p => { const g = p.deck && grade(p.deck.cards); return g ? bandOf(g.power) : null; })); return l.length > 1 && !l.some(p => p.bot || !p.deck) && b.size === 1 ? [...b][0] : null; }
  // Strangers who were matched. Their seats and decks are settled, so nobody can change the table under them.
  meet(group) { const s = this.s; const casual = group.every(e => e.casual); s.match = { band: !casual && new Set(group.map(e => e.band)).size === 1 ? group[0].band : null, n: group.length, ...(casual && { casual }) }; Object.assign(s.settings, { rules: rulesOn(), ranked: !casual, arena: 'any' }); delete s.settings.table; this.due2 = { who: new Map(group.map(e => [e.id, e])), until: Date.now() + SIT }; return this.code; }
  came(pid, key) {
    const m = this.due2, id = whoIs(key), e = m?.who.get(id); if (!e) return; act(this.s, pid, { a: 'setDeck', deck: e.deck }); this.s.players[pid].ready = true; this.s.players[pid].rank = ranks(id, this.s.match.band); if (new Set(Object.values(this.who)).size >= m.who.size) this.off();
  }
  // Everyone sat down, or the wait for the last one is over.
  off() { if (!this.due2) return; this.due2 = null; if (this.s.order.length > 1) { const go = () => { if (this.s.status === 'lobby' && !this.s.starting && this.s.order.length > 1) this.act(this.s.host, { a: 'start', met: true }); else if (this.s.order.length < 2) this.again(); }; setTimeout(go, 2500).unref(); } else this.again(); }
  again() { for (const ws of this.socks.keys()) if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'again' })); }
  // A prize is only for whoever has won it. Anything else is left as it was.
  fair(id, a) { const r = feat(id); for (const k of ['mat', 'sleeve', 'die']) if (a[k] && !mayWear(k, a[k], r)) { a = { ...a }; delete a[k]; } return a; }
  act(pid, a) {
    if (a?.a === 'profile') a = this.fair(this.who[pid], a);
    if (this.s.solo) { this.did = Date.now(); if (a?.a === 'solo') return void this.solo(pid, a).catch(e => console.error('solo:', e.message)); if (!this.rules || !['r', 'auto', 'roll', 'profile', 'settings', 'mend'].includes(a?.a)) return; }
    if (a?.a === 'rematch') return this.rematch(pid, a); if (this.s.match) { if (a?.a === 'chat' && !SAYINGS.includes(a.text)) return 'In a match you can use the phrases in the log.'; if (this.s.status === 'lobby' && !['chat', 'profile', 'ready'].includes(a?.a) && !a?.met) return 'The game set this table up, so it stays as it is.'; if (this.s.status !== 'lobby' && (a?.a === 'eliminate' || a?.a === 'toLobby' && this.s.status !== 'ended')) return 'Nobody can call off a match. You can leave it, which counts as a loss.'; }
    if (a?.a === 'addBot') { if (this.s.host !== pid || this.s.status !== 'lobby') return 'Only the host can add practice opponents.'; const id = 'b' + uid(6), used = Object.values(this.s.players).map(p => p.name), r = addPlayer(this.s, id, { name: botName(used, a.name), bot: true }); if (r.error) return r.error; act(this.s, id, { a: 'setDeck', deck: a.deck }); act(this.s, id, { a: 'profile', mat: { id: a.mat }, die: someDie() }); this.s.players[id].ready = true; this.vet(id); this.send(); return; }
    if (a?.a === 'start' && !a.met && this.s.settings.ranked && this.s.settings.rules !== false && rulesOn()) { const late = this.s.order.filter(i => i !== this.s.host && !this.s.players[i].bot && !this.s.players[i].ready).map(i => this.s.players[i].name); if (late.length) return `This is a ranked game, so ${late.join(' and ')} ${late.length > 1 ? 'have' : 'has'} to say they’re ready first.`; }
    if (a?.a === 'start' && this.s.settings.rules !== false && rulesOn() && this.s.status === 'lobby') { this.rule(pid).then(e => { if (!e) return; this.tell(pid, e, 'bad'); if (this.s.match) { delete this.s.match; this.s.problems = [e]; this.send(); } }); return; }
    if (a?.a === 'next') { if (this.wait) { this.wait = false; this.due = Date.now() + 250; this.send(); } return; } if (a?.a === 'settings' && this.rules && this.s.host === pid) { act(this.s, pid, { a: 'settings', pace: a.pace, ...(!this.s.match && { arena: a.arena, table: a.table }) }); if (a.arena || a.table) this.rules.refresh(); return; }
    if (this.s.starting && a?.a !== 'chat') return 'The game is starting.'; if (this.rules && this.s.status !== 'lobby') { if (a?.a === 'toLobby') { if (this.s.host !== pid) return 'Only the host can do that.'; if (!this.rules.over && this.alone()) this.settle(this.rules, true); this.s.status = 'ended'; act(this.s, pid, a); return this.end(); } if (a?.a === 'profile') { act(this.s, pid, a); this.known(pid); this.rules.refresh(); return; } return this.rules.act(pid, a || {}); }
    a = unfold(a, this.piles.get(pid)); if (a?.a === 'start') a = { a: 'start', roll: true }; if (['setDeck', 'editBot', 'settings', 'kick'].includes(a?.a)) this.s.problems = []; const r = act(this.s, pid, a, this.hist); if (r.error) return r.soft ? r : r.error; if (a.a === 'profile') this.known(pid); if (a.a === 'start') this.s.result = null; if (a.a === 'setDeck' || a.a === 'editBot') this.vet(a.a === 'editBot' ? a.pid : pid);
    if (a.a === 'kick') { this.voice.tidy(); for (const [ws, id] of this.socks) if (!this.s.players[id]) { this.socks.delete(ws); if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'error', message: 'The host removed you from the table.', fatal: true })); } } if (a.a === 'start') this.hist.length = 0; this.wait = false; if (r.events.length) this.due = Date.now() + 1100;
    this.after(r.events); this.send(r.events);
  }
  // Everyone pressed Leave, so nobody is coming back. A dropped connection doesn't count: a phone may just have locked.
  gone() { return Object.values(this.s.players).every(p => p.bot || this.quit?.has(p.id)); }
  alone() { return Object.values(this.s.players).filter(p => !p.bot).length === 1; }
  // A table needs somebody who can start the next game. If the host leaves, or has been gone for a minute, the next person there takes over.
  handOn(now = Date.now()) { const s = this.s, h = s.players[s.host]; if (h?.connected) { this.away = 0; return; } this.away ||= now; const next = s.order.find(i => !s.players[i].bot && s.players[i].connected); if (!next || s.starting || h && !this.quit?.has(s.host) && now - this.away < 6e4) return; s.host = next; this.away = 0; const say = 'looks after the table now'; log(s, say, next); for (const x of this.rules?.table?.seats.values() || []) this.rules.line(x, { pid: next, kind: 'sys', text: say }); this.rules?.refresh(); this.send(); }
  // Cards the rules engine doesn't know are named as soon as a deck is picked, not once everyone is waiting to begin.
  async vet(pid) { const d = this.s.players[pid]?.deck, odd = this.odd ||= {}; if (!d || !rulesOn()) return; const l = await unknownCards(d); if (this.s.players[pid]?.deck !== d) return; const had = odd[pid]; if (l.length) odd[pid] = l.slice(0, 8); else delete odd[pid]; if (had || l.length) this.send(); }
  known(pid) { const p = this.s.players[pid]; p.name = (this.who[pid] && touch(this.who[pid], { name: p.name, face: p.face })?.name) || guest(p.name); } // a name is changed in the player's own record first, and the table only repeats it
  after(events) { for (const e of [...events]) if (e.e === 'danger' && this.s.players[e.pid]?.bot && !this.s.players[e.pid].out) events.push(...act(this.s, e.pid, { a: 'concede' }, this.hist).events); }
  bots() { // practice opponents only move while someone is watching
    this.handOn(); if (this.s.next) this.renew();
    if (this.due2 && Date.now() > this.due2.until) this.off();
    if (this.s.first && this.s.status === 'playing' && this.socks.size) { if (this.rules) return this.rules.rolling(); const ev = rolling(this.s); if (ev) { this.due = Date.now() + 1500; this.after(ev); this.send(ev); } return; }
    if (this.rules || !this.socks.size || this.s.status !== 'playing' || this.wait || Date.now() < this.due) return;
    for (const id of this.s.order) { if (!this.s.players[id].bot) continue; const m = botMove(this.s, id, (this.mem[id] ||= {})); if (!m) continue; let r = act(this.s, id, m, this.hist); if (r.error) r = act(this.s, id, { a: 'nextTurn', force: true }, this.hist); this.after(r.events);
      const pace = paceOf(this.s.settings.pace); this.wait = pace === 'step' && stops(r.events, this.s); this.due = Date.now() + Math.max(pace === 'fast' ? 1100 : 1500, dwell(r.events, pace, 60), mixing(r.events, pace, null, this.s.turn.n)); this.send(r.events); return; }
  }
}
// Is there room for one more person alone with a deck? The last places are for people who want to play each other.
const FULL = 'All the places with the full rules are taken right now.'; 
// Is there a place to test a deck? A test game whose player closed the page makes room, but only when somebody else needs the place.
function soloFree() {
  if (!rulesOn()) return false; const all = () => [...rooms.values()].filter(r => r.s.solo && r.rules); for (;;) { const l = all(); if (running < TABLES - SPARE && l.length < SOLOS) return true; const r = l.filter(r => !r.socks.size && Date.now() - r.left > GONE).sort((a, b) => a.left - b.left)[0]; if (!r) return false; r.end('Somebody else wanted to test a deck while you were away, so this test game made room for them.'); }
}
export function createSolo() { if (!soloFree()) return null; const r = createRoom(false); r.s.solo = { deck: null, n: 0 }; r.did = Date.now(); return r; }
export function createRoom(open) { let code; do code = Array.from({ length: 5 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); while (rooms.has(code)); const r = new Room(code, createState(code), {}, {}, !!open); rooms.set(code, r); return r; }
// The table somebody is sitting at right now.
setWhere(id => { for (const r of rooms.values()) for (const pid of new Set(r.socks.values())) if (r.who[pid] === id && r.s.players[pid]) return { code: r.code, status: r.s.status, n: r.s.order.length, open: r.open && !r.s.match && r.s.status === 'lobby' && r.s.order.length < 6 }; return null; });
// What somebody with the code may see before they sit down: who's there, how strong the decks are, and how the table plays. Nothing from a hand, and no keys.
// `seat`: the key of a seat you already had there, which tells whether it's still yours.
export async function peek(code, seat) {
  const r = await getRoom(code), s = r?.s; if (!r) return null; const me = typeof seat === 'string' && Object.hasOwn(r.tokens, seat) && r.tokens[seat], mine = me && s.players[me] ? r.quit?.has(me) || s.players[me].out ? 'left' : 'in' : undefined; if (s.solo) return { code: r.code, solo: true, mine }; const deck = p => { const c = p.deck?.cards.filter(x => x.commander) || []; return p.deck && { cmd: c.map(x => x.def.name).join(' and ') || p.deck.name, img: c[0]?.def.faces[0].small || c[0]?.def.faces[0].img || null, power: brief(grade(p.deck.cards)) }; };
  return { code: r.code, mine, state: s.status, starting: !!s.starting, match: !!s.match, host: s.players[s.host]?.name, free: 6 - s.order.length, seats: s.order.map(i => { const p = s.players[i]; return { name: p.name, color: p.color, bot: !!p.bot, here: !!(p.bot || p.connected), ready: !!p.ready, deck: deck(p) || null }; }), rules: rulesOn() && s.settings.rules !== false, ranked: s.settings.ranked === true, life: s.settings.life, pace: s.settings.pace || 'normal', arena: placeOf(s.settings) };
}
// A table for people who were matched. Null when the server has no room for another game.
export const roomFor = extra => running + extra < TABLES || yields().length > 0;
export function meetAt(group) { for (const e of group) called.set(e.id, Date.now()); for (const [k, t] of called) if (Date.now() - t > 6e5) called.delete(k); return createRoom(false).meet(group); }
export async function getRoom(code) {
  code = String(code || '').toUpperCase(); if (!/^[A-Z2-9]{5}$/.test(code)) return null; if (rooms.has(code)) return rooms.get(code);
  try { const j = JSON.parse(await readFile(join(dir, code + '.json'), 'utf8')); if (rooms.has(code)) return rooms.get(code); for (const p of Object.values(j.s.players)) p.connected = p.bot; delete j.s.match; delete j.s.next; delete j.s.again; j.s.settings.ranked = false; if (j.rules || j.s.starting) { j.s.starting = false; if (j.s.status !== 'lobby') { j.s.status = 'ended'; act(j.s, j.s.host, { a: 'toLobby' }); j.s.problems = ['The game server restarted, so that game couldn’t be finished. Everyone’s decks are still here.']; } } const r = new Room(code, j.s, j.tokens, j.who, j.open); rooms.set(code, r); return r; } catch { return null; }
}
export async function onSocket(ws) {
  ws.known = new Set(); ws.alive = true; let room = null, pid = null, budget = 60; const refill = setInterval(() => { budget = Math.min(60, budget + 12); }, 1000);
  const err = (m, fatal) => ws.readyState === 1 && ws.send(JSON.stringify({ t: 'error', message: m, fatal }));
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', safely('a table', async (raw, sound) => {
    if (sound) return room?.voice.frame(ws, raw); let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return; if (--budget < 0) return err('Slow down a little.');
    if (m.t === 'join' && !room) {
      const r = await getRoom(m.code); if (!r) return err('No table has that code. Check it with whoever invited you.', true);
      const token = typeof m.token === 'string' && /^[a-z0-9]{16,40}$/.test(m.token) ? m.token : uid(24); let id = r.tokens[token];
      if (id && r.s.players[id]) { r.s.players[id].connected = true; r.quit?.delete(id); if (m.profile && r.s.status === 'lobby') act(r.s, id, { ...r.fair(whoIs(m.key), m.profile), a: 'profile' }); log(r.s, 'is back', id); }
      else { if (r.s.solo && Object.keys(r.tokens).length) return err('That’s somebody trying out a deck alone, so there’s no seat there.', true); if (r.s.match && r.s.status === 'lobby' && !r.due2?.who.has(whoIs(m.key))) return err('Those seats are for the players who were matched.', true); id = uid(8); const a = addPlayer(r.s, id, { name: m.name }); if (a.error) return err(a.error, true); r.tokens[token] = id; if (m.profile) act(r.s, id, { ...r.fair(whoIs(m.key), m.profile), a: 'profile' }); }
      if (r.s.status === 'lobby' || !r.who[id]) r.seat(id, m.key); if (r.due2) r.came(id, m.key); if (ws.readyState !== 1) return; room = r; pid = id; const words = lastWords(m.died); if (words) console.warn('a page died mid-game', JSON.stringify(words)); r.socks.set(ws, id); ws.send(JSON.stringify({ t: 'joined', code: r.code, pid: id, token })); if (r.voice.on.size) r.voice.tell(ws); return r.send();
    }
    if (m.t === 'act' && room) { const e = room.act(pid, m.act); if (e?.soft) ws.send(JSON.stringify({ t: 'error', message: e.error, soft: true, act: e.a })); else if (e) err(e); }
    if (m.t === 'voice' && room && !room.s.match) room.voice.set(ws, pid, m);
    // Somebody played with a thing on the table: the others see it too. Two a second are plenty.
    if (m.t === 'poke' && room && room.s.status !== 'lobby') { const p = played(m), now = Date.now(); ws.pokes = (ws.pokes || []).filter(x => now - x < 2000); if (!p || ws.pokes.length >= 4) return; ws.pokes.push(now); const s = JSON.stringify({ t: 'poke', pid, ...p }); for (const [o, id] of room.socks) if (id !== pid && o.readyState === 1) o.send(s); }
    if (m.t === 'leave' && room) { room.voice.drop(ws); if (room.rules && room.s.status === 'playing' && !room.s.solo) room.rules.act(pid, { a: 'concede' }); removePlayer(room.s, pid); (room.quit ||= new Set()).add(pid); if (room.done()) room.s.next = { ...room.s.next, [pid]: { left: true } }; if (room.s.status === 'lobby') for (const [k, v] of Object.entries(room.tokens)) if (v === pid) delete room.tokens[k]; room.socks.delete(ws); if (!room.socks.size) room.left = room.gone() ? 0 : Date.now(); if (!room.socks.size && room.rules && room.gone()) { room.settle(room.rules, true); room.end(); } else room.send(); room = null; }
  }));
  ws.on('close', () => { clearInterval(refill); if (!room) return; room.voice.drop(ws); room.socks.delete(ws); if (!room.socks.size) room.left = Date.now(); if (![...room.socks.values()].includes(pid) && room.s.players[pid]) { room.s.players[pid].connected = false; (room.lost ||= {})[pid] = Date.now(); room.send(); } });
  ws.on('error', () => {});
}
