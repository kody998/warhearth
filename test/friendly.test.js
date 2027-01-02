// What a game counts for: nobody's rank moves unless they chose a ranked game, and everything else is still in their record.
// The rules engine isn't here. A finished game is handed to the table the way the engine would.
process.env.RULES_HOME = new URL('.', import.meta.url).pathname;
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newKey } from '../shared/ranks.js';
import { PRIZES, pointsOf, won } from '../shared/rewards.js';
import { STARTERS } from './starters.js';
const { initRooms, meetAt, createRoom, onSocket, getRoom, peek } = await import('../server/rooms.js'), L = await import('../server/league.js');
let dir; const wait = ms => new Promise(r => setTimeout(r, ms)), eq = assert.deepEqual, keys = Array.from({ length: 6 }, newKey), ids = keys.map(L.idOf), [ana, ben] = ids;
class Sock extends EventEmitter { constructor() { super(); this.readyState = 1; this.got = []; } send(t) { if (typeof t === 'string') this.got.push(JSON.parse(t)); } close() { this.readyState = 3; this.emit('close'); } ping() {} say(m) { this.emit('message', Buffer.from(JSON.stringify(m)), false); } last(t) { return this.got.filter(m => m.t === t).at(-1); } }
const sit = async (code, name, key, deck = 0) => { const ws = new Sock(); onSocket(ws); ws.say({ t: 'join', code, name, ...(key && { key, profile: { name } }) }); await wait(20); ws.pid = ws.last('joined').pid; ws.act = a => ws.say({ t: 'act', act: a }); ws.act({ a: 'setDeck', deck: STARTERS[deck] }); await wait(10); return ws; };
// The end of a game at this table, as the engine reports it.
const play = async (code, winner, o = {}) => { const r = await getRoom(code), s = r.s; s.startedAt = Date.now() - 6e5; r.settle({ began: true, order: [...s.order], gave: [], down: s.order.filter(i => i !== winner).map(i => [i]), winner, turnN: 30, ...o }); const x = s.result; s.result = null; return x; };
const points = id => { const p = L.profile(id, id); return [p.real.p, p.real.n, p.npc.p, p.npc.n, p.fun?.n || 0, p.fun?.w || 0]; };
before(async () => { dir = await mkdtemp(join(tmpdir(), 'wh-')); await L.initLeague(dir); await initRooms(dir); }); after(async () => { process.removeAllListeners('exit'); await rm(dir, { recursive: true, force: true }); setTimeout(() => process.exit(0), 50); });

test('a table with friends is friendly: it’s in the record, it wins prizes, and no rank moves. For somebody new and for somebody who comes back', async () => {
  const { code } = createRoom(true), a = await sit(code, 'Ana', keys[0]), b = await sit(code, 'Ben', keys[1], 1); assert.equal(a.last('state').view.settings.ranked, false); eq([(await peek(code)).ranked, points(ana)], [false, [0, 0, 0, 0, 0, 0]]);
  let r = await play(code, a.pid); eq([r.fun, r.why, r.board], ['friends', undefined, 'real']); eq([r.players[a.pid].fun, r.players[a.pid].n, r.players[a.pid].w, r.players[a.pid].won, r.players[a.pid].d], [1, 1, 1, true, undefined]); eq([points(ana), points(ben)], [[0, 0, 0, 0, 1, 1], [0, 0, 0, 0, 1, 0]]); assert.equal((await getRoom(code)).s.players[a.pid].rank.real, null, 'still without a rank');
  a.close(); await wait(10); const a2 = await sit(createRoom(true).code, 'Ana', keys[0]); assert.equal(a2.last('state').view.settings.ranked, false, 'coming back changes nothing'); a2.close(); b.close(); const me = L.home(ana).me; assert.equal(pointsOf(me), 3, 'a win against a person is a win'); assert.ok(won(me).length >= 1 && PRIZES.length); assert.equal(L.board('real', 'all', ana).total, 0, 'and nobody is on the ladder for it'); assert.equal(L.profile(ana, ana).log[0].f, 1); eq(L.profile(ben, ana).vs, [1, 1, 0], 'you and them is still counted');
});
test('ranked is the host’s choice, and then everybody else has to say so again', async () => {
  const { code } = createRoom(true), a = await sit(code, 'Ana', keys[0]), b = await sit(code, 'Ben', keys[1], 1), s = (await getRoom(code)).s, before = points(ana); b.act({ a: 'ready', v: true }); await wait(10); assert.equal(s.players[b.pid].ready, true); b.act({ a: 'settings', ranked: true }); await wait(10); assert.equal(s.settings.ranked, false, 'only the host can');
  a.act({ a: 'settings', ranked: true }); await wait(10); eq([s.settings.ranked, s.players[b.pid].ready, (await peek(code)).ranked], [true, false, true]); a.act({ a: 'settings', life: 40 }); b.act({ a: 'ready', v: true }); a.act({ a: 'settings', ranked: true }); await wait(10); assert.equal(s.players[b.pid].ready, true, 'saying it twice doesn’t ask twice');
  const r = await play(code, b.pid); assert.equal(r.fun, undefined); assert.ok(r.players[b.pid].d > 0); eq([points(ben)[1], points(ana)[1]], [1, before[1] + 1]); a.act({ a: 'settings', ranked: false }); await wait(10); const now = points(ben); await play(code, b.pid); eq(points(ben).slice(0, 2), now.slice(0, 2), 'and it can be taken back');
  a.close(); b.close();
});
test('against the computer: a board of its own, which can be switched off, and never the real ladder', async () => {
  const k = keys[2], { code } = createRoom(true), a = await sit(code, 'Cy', k), s = (await getRoom(code)).s; a.act({ a: 'addBot', deck: STARTERS[1] }); await wait(10); eq([s.settings.ranked, s.settings.tally], [false, true]); let r = await play(code, a.pid); eq([r.board, r.fun], ['npc', undefined]); const p = points(ids[2]); eq([p[0], p[1], p[3], p[4]], [0, 0, 1, 0]); assert.ok(p[2] > 0);
  a.act({ a: 'settings', ranked: true }); await wait(10); await play(code, a.pid); eq(points(ids[2]).slice(0, 2), [0, 0], 'whatever the table says'); a.act({ a: 'settings', tally: false }); await wait(10); r = await play(code, a.pid); assert.equal(r.why, 'off'); assert.equal(points(ids[2])[3], 2); a.close();
});
test('a ranked match counts, going again with the same people is for fun, and so is Casual', async () => {
  const at = (casual) => meetAt([3, 4].map((i, n) => ({ id: ids[i], name: ['Dee', 'Eve'][n], band: 3, deck: STARTERS[n], ...(casual && { casual }) }))); [3, 4].forEach((i, n) => L.touch(ids[i], { name: ['Dee', 'Eve'][n] }));
  let code = at(false), d = await sit(code, 'Dee', keys[3]), e = await sit(code, 'Eve', keys[4], 1), room = await getRoom(code); assert.equal(room.s.settings.ranked, true); let r = await play(code, d.pid); assert.ok(r.players[d.pid].d > 0 && !r.fun); const was = points(ids[3]);
  room.s.status = 'ended'; room.act = () => null; room.deal([d.pid, e.pid]); eq([room.s.match, room.s.settings.ranked], [undefined, false]); r = await play(code, d.pid); eq([r.fun, points(ids[3]).slice(0, 2)], ['friends', was.slice(0, 2)]); d.close(); e.close();
  code = at(true); d = await sit(code, 'Dee', keys[3]); e = await sit(code, 'Eve', keys[4], 1); r = await play(code, e.pid, { turnN: 2, gave: [d.pid] }); eq([r.why, r.players], ['short', undefined], 'giving up at once wins the other one nothing'); r = await play(code, e.pid); assert.equal(r.fun, 'casual'); eq(points(ids[3]).slice(0, 2), was.slice(0, 2)); d.close(); e.close();
});
test('somebody without a name doesn’t spoil a friendly game for the others, but a ranked one counts for nobody then', async () => {
  const { code } = createRoom(true), a = await sit(code, 'Ana', keys[0]), g = await sit(code, 'Guest', null, 1), s = (await getRoom(code)).s, was = points(ana); let r = await play(code, a.pid); eq([r.fun, !!r.players[a.pid], !!r.players[g.pid]], ['friends', true, false]); assert.equal(points(ana)[4], was[4] + 1);
  s.settings.ranked = true; r = await play(code, a.pid); eq([r.why, r.players], ['guest', undefined]); r = await play(code, a.pid, { turnN: 2, gave: [g.pid] }); assert.ok(r.why); s.settings.ranked = false; r = await play(code, a.pid, { turnN: 2, gave: [g.pid] }); assert.equal(r.why, 'short', 'walking out early wins nobody a prize'); a.close(); g.close();
});
test('a table from before, when every game was ranked, wakes up friendly', async () => {
  const s = { ...(await getRoom(createRoom(true).code)).s, settings: { life: 40, rules: true, ranked: true } }; await writeFile(join(dir, 'rooms', 'ABCDE.json'), JSON.stringify({ s, tokens: {}, who: {}, open: false }));
  const r = await getRoom('ABCDE'); assert.ok(r, 'it’s found'); assert.equal(r.s.settings.ranked, false); assert.equal((await peek('ABCDE')).ranked, false);
});
test('a finished game is counted once, however often its end comes in, and one that was given up early isn’t counted at all', async () => {
  const { code } = createRoom(true), a = await sit(code, 'Ana', keys[0]), b = await sit(code, 'Ben', keys[1], 1), r = await getRoom(code), n = () => points(ana)[4], was = n(), g = { began: true, order: [...r.s.order], gave: [], down: [[b.pid]], winner: a.pid, turnN: 30 }; r.s.startedAt = Date.now() - 6e5;
  r.settle(g); r.settle(g); r.settle(g, true); assert.equal(n(), was + 1); r.s.result = null; await play(code, a.pid, { turnN: 2, gave: [b.pid] }); assert.equal(n(), was + 1, 'two turns and somebody left: that wasn’t a game'); r.s.result = null; r.settle({ ...g, began: false }); assert.equal(n(), was + 1, 'it never began'); a.close(); b.close();
});
