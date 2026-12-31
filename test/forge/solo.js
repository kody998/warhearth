// Trying out a deck alone, with the real engine: who goes first, what stays hidden, dealing again, and leaving places for people who play each other.
// Run it with: npm run test:rules   (it needs the rules engine in ./rules, or RULES_HOME)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { mishaps } from '../../server/mishap.js';
const HOME = process.env.RULES_HOME || join(import.meta.dirname, '../../rules'), skip = !existsSync(join(HOME, 'engine.jar')) && 'the rules engine isn’t here', wait = ms => new Promise(r => setTimeout(r, ms));
const PORT = 21000 + Math.floor(Math.random() * 20000), base = `http://127.0.0.1:${PORT}`, json = async (u, body) => (await fetch(base + u, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined)).json(); let S, dir, deck; const seats = [];
before(async () => {
  if (skip) return; dir = mkdtempSync(join(tmpdir(), 'wh-solo-')); Object.assign(process.env, { PORT: String(PORT), DATA_DIR: dir, QUIET: '1', RULES_HOME: HOME, RULES_TABLES: '4' }); const { server } = await import('../../server/index.js'), { getRoom } = await import('../../server/rooms.js'); S = { server, getRoom, codes: [] }; if (!server.listening) await new Promise(r => server.once('listening', r));
  const got = await json('/api/resolve', { lines: [{ q: 1, name: 'Isamaru, Hound of Konda', commander: true }, { q: 40, name: 'Plains' }, { q: 59, name: 'Hare Apparent' }] }); deck = { name: 'Test', cards: got.cards, tokens: got.tokens || {} };
});
after(async () => { if (skip) return; if (mishaps.length) { console.error('MISHAPS', mishaps); process.exitCode = 1; } for (const s of seats) s.ws.close(); for (const c of S.codes) (await S.getRoom(c))?.end?.(); S.server.close(); S.server.closeAllConnections?.(); rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(), 600); });
class Me {
  constructor() { this.defs = {}; this.notes = []; this.raw = []; seats.push(this); }
  async join(code) { const ws = this.ws = new WebSocket(base.replace('http', 'ws') + '/ws'); await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); }); ws.on('message', b => this.take(JSON.parse(b), String(b))); ws.send(JSON.stringify({ t: 'join', code, name: 'Ana', token: this.token })); await this.until(() => this.pid || this.notes.length); return this; }
  take(m, raw) { if (m.t === 'joined') { this.pid = m.pid; this.token = m.token; } if (m.message) this.notes.push(m.message); if (m.t !== 'state') return; this.raw.push(raw); Object.assign(this.defs, m.defs); if (m.delta && this.v) { const c = { ...this.v.cards }; for (const g of m.delta.gone) delete c[g]; Object.assign(c, m.view.cards); m.view.cards = c; if (!m.view.players) m.view.players = this.v.players; } this.v = m.view; }
  act(a) { this.ws.send(JSON.stringify({ t: 'act', act: a })); }
  async until(f, ms = 25000, why = '') { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`Took too long ${why}: ${f} ${JSON.stringify({ st: this.v?.status, solo: this.v?.solo?.n, turn: this.v?.turn, ask: this.v?.ask?.kind, text: this.v?.ask?.text, no: this.v?.problems })}`); await wait(12); } }
  zone(z, p = this.pid) { return this.v.players[p].zones[z]; } name(i) { const c = this.v.cards[i]; return c && this.defs[c.def]?.faces[0].name; }
  // A new seven, however it came about.
  async deal(n) { await this.until(() => this.v?.solo?.n === n && this.v.ask?.opening && !this.v.ask.busy); }
  async keep() { const n = this.v.ask.n; this.act({ a: 'r', n, do: 'ok' }); await this.until(() => this.v.turn.active === this.pid && this.v.turn.raw === 'MAIN1' && this.v.ask?.kind === 'priority' && !this.v.ask.busy); }
}
const check = (name, f) => test(name, { skip, timeout: 60000 }, f), solo = async () => { const { code } = await json('/api/rooms', { solo: true }); if (code) S.codes.push(code); return code; }, mine = () => S.getRoom(S.codes[0]);
let me;
check('alone at the table: the dummy goes first and does nothing, and your first turn has its draw', async () => {
  me = await new Me().join(await solo()); me.act({ a: 'solo', id: 'd1', deck }); await me.deal(1); assert.equal(me.zone('hand').length, 7); assert.match(me.v.ask.text, /keep/i); assert.equal(me.v.solo.deck, 'd1'); assert.ok(me.v.solo.rules);
  await me.keep(); assert.equal(me.v.turn.n, 1, 'turns are counted as yours'); assert.equal(me.zone('hand').length, 8, 'a draw on the first turn, as at a full table'); assert.deepEqual([me.zone('battlefield', 'dummy'), me.zone('command', 'dummy')].map(z => z.length), [0, 0]);
});
check('alone at the table: the odds add up to your library, and nothing says what’s on top of it', async () => {
  assert.equal(me.v.solo.left.reduce((s, x) => s + x[1], 0), me.zone('library')); assert.equal(me.zone('library', 'dummy'), 92); assert.deepEqual(me.zone('hand', 'dummy').filter(i => me.v.cards[i]?.def), []); assert.ok(!me.raw.some(r => r.includes('Dragon’s Approach') || r.includes("Dragon's Approach")), 'not even what the dummy plays');
});
check('alone at the table: the real rules are at work', async () => {
  const land = me.zone('hand').find(i => me.name(i) === 'Plains'); if (land == null) return; me.act({ a: 'r', n: me.v.ask.n, do: 'card', iid: land }); await me.until(() => me.zone('battlefield').includes(land)); const other = me.zone('hand').find(i => me.name(i) === 'Plains'); await me.until(() => me.v.ask?.kind === 'priority' && !me.v.ask.busy); assert.ok(!me.v.ask.playable.includes(other), 'one land a turn');
});
check('alone at the table: another seven comes at once, over and over, from the same engine', async () => {
  const was = (await mine()).rules.table, hands = new Set(); for (let n = 2; n <= 6; n++) { const t = Date.now(); me.act({ a: 'solo' }); await me.deal(n); assert.ok(Date.now() - t < 4000, `${Date.now() - t} ms`); assert.equal(me.zone('hand').length, 7); assert.equal(me.zone('library'), 92); assert.equal(me.zone('battlefield').length, 0); assert.equal(me.v.players[me.pid].life, 40); hands.add(me.zone('hand').map(i => me.name(i)).join()); }
  assert.equal((await mine()).rules.table, was, 'still the same engine'); assert.ok(hands.size > 1, 'and not the same cards'); await me.keep(); assert.equal(me.v.turn.n, 1);
});
check('alone at the table: the line drops, and everything is still there', async () => {
  const hand = me.zone('hand').map(i => me.name(i)).sort(), n = me.v.solo.n; me.ws.close(); await wait(200); me.v = null; me.pid = null; await me.join(S.codes[0]); await me.until(() => me.v?.ask); assert.deepEqual(me.zone('hand').map(i => me.name(i)).sort(), hand); assert.equal(me.v.solo.n, n);
});
check('alone at the table: nobody else can sit down, and nothing else can be changed', async () => {
  const b = await new Me().join(S.codes[0]); assert.ok(!b.pid); assert.match(b.notes[0], /alone/); me.act({ a: 'life', d: -5 }); me.act({ a: 'addBot' }); me.act({ a: 'concede' }); await wait(300); assert.equal(me.v.players[me.pid].life, 40); assert.equal(me.v.order.length, 2); assert.equal(me.v.status, 'playing');
});
check('two people alone is the most for four places, so the others stay free for games together', async () => {
  const b = await new Me().join(await solo()); b.act({ a: 'solo', id: 'd2', deck }); await b.deal(1); assert.deepEqual(await json('/api/rooms', { solo: true }), { busy: true }); assert.equal((await json('/api/health')).solo ?? 2, 2); b.ws.send(JSON.stringify({ t: 'leave' })); let code; for (let k = 0; k < 40 && !code; k++) { await wait(200); code = await solo(); } assert.ok(code, 'their place is free again');
});
check('a deck the engine can’t use says why, and the seat stays open for another try', async () => {
  const made = { id: 'made-up', name: 'Totally Invented Card', ci: ['W'], colors: ['W'], cmc: 1, kw: [], faces: [{ name: 'Totally Invented Card', cost: '{W}', type: 'Creature — Bear', text: '', p: '1', t: '1' }] }, b = await new Me().join(await solo()); b.act({ a: 'solo', id: 'bad', deck: { name: 'Bad', cards: [...deck.cards.slice(0, -1), { ...deck.cards.at(-1), n: 1, q: 1, def: made }], tokens: {} } }); await b.until(() => b.v?.problems?.length); assert.ok(!b.v.starting); b.act({ a: 'solo', id: 'd1', deck }); await b.deal(1);
});
