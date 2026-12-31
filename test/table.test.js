// Before you sit down: what a link shows about a table, and a casual line that never mixes with the ranked one.
process.env.RULES_HOME = '/nonexistent';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newKey } from '../shared/ranks.js';
import { Matcher } from '../server/match.js';
import { STARTERS } from './starters.js';
const { initRooms, meetAt, createRoom, createSolo, onSocket, getRoom, peek } = await import('../server/rooms.js'), L = await import('../server/league.js');
let dir; const wait = ms => new Promise(r => setTimeout(r, ms));
class Sock extends EventEmitter { constructor() { super(); this.readyState = 1; this.got = []; } send(t) { if (typeof t === 'string') this.got.push(JSON.parse(t)); } close() { this.readyState = 3; this.emit('close'); } ping() {} say(m) { this.emit('message', Buffer.from(JSON.stringify(m)), false); } last(t) { return this.got.filter(m => m.t === t).at(-1); } }
const sit = async (code, name, key) => { const ws = new Sock(); onSocket(ws); ws.say({ t: 'join', code, name, ...(key && { key, profile: { name } }) }); await wait(20); return ws; }, act = (ws, a) => ws.say({ t: 'act', act: a });
before(async () => { dir = await mkdtemp(join(tmpdir(), 'wh-')); await L.initLeague(dir); await initRooms(dir); });
after(async () => { process.removeAllListeners('exit'); await rm(dir, { recursive: true, force: true }); setTimeout(() => process.exit(0), 50); });

test('a link shows who’s there, what they play and how the table plays, and nothing that’s hidden', async () => {
  assert.equal(await peek('ZZZZZ'), null); assert.equal(await peek('no'), null); assert.equal(await peek({}), null);
  const { code } = createRoom(true); let t = await peek(code); assert.deepEqual([t.state, t.free, t.seats.length, t.mine], ['lobby', 6, 0, undefined], 'nobody has sat down yet');
  const a = await sit(code, 'Rowan'), key = a.last('joined').token; act(a, { a: 'setDeck', deck: STARTERS[0] }); act(a, { a: 'addBot', deck: STARTERS[1] }); act(a, { a: 'settings', life: 30 }); await wait(20);
  t = await peek(code.toLowerCase()); const boss = d => d.cards.filter(c => c.commander).map(c => c.def.name).join(' and '); assert.deepEqual(t.seats.map(s => [s.bot, s.here, s.deck.cmd]), [[false, true, boss(STARTERS[0])], [true, true, boss(STARTERS[1])]]);
  assert.deepEqual([t.host, t.free, t.rules, t.life, t.pace], [t.seats[0].name, 4, false, 30, 'normal']); const all = JSON.stringify(t); assert.ok(!all.includes(key), 'no keys'); assert.ok(!/hand|library|token|"id"/.test(all), 'no cards and no ids'); assert.ok(all.length < 2500);
  assert.equal((await peek(code, key)).mine, 'in'); assert.equal((await peek(code, 'constructor')).mine, undefined); assert.equal((await peek(code, 'x'.repeat(24))).mine, undefined); a.say({ t: 'leave' }); await wait(20); assert.equal((await peek(code, key)).mine, undefined, 'after leaving, the seat is anybody’s');
});
test('a deck being tested alone and a match say so, and show nothing else', async () => {
  const s = createSolo(); if (s) assert.deepEqual(await peek(s.code), { code: s.code, solo: true, mine: undefined }); const k = newKey(), id = L.idOf(k); L.touch(id, { name: 'Ana' });
  const code = meetAt([{ id, name: 'Ana', band: 3, deck: STARTERS[0], casual: true }, { id: 'other', name: 'Ben', band: 4, deck: STARTERS[1], casual: true }]), t = await peek(code); assert.equal(t.match, true);
  const a = await sit(code, 'Ana', k), v = a.last('state').view; assert.equal(v.match.casual, true); assert.equal(v.match.band, null); assert.equal(v.settings.ranked, false); assert.equal((await getRoom(code)).s.settings.ranked, false); a.close();
});
test('casual and ranked never meet, and casual keeps decks within a league of each other', () => {
  let now = 0; const said = {}, M = new Matcher({ seat: g => { M.sat = g.map(e => e.id); return 'ABCDE'; }, now: () => now }), look = (id, o) => M.look({ id, name: id, points: 0, band: 3, power: 5, want: 'duel', tell: m => { (said[id] ||= []).push(m); }, ...o });
  look('r', {}); look('c', { casual: true }); now = 6e4; M.tick(); assert.ok(!said.r.some(m => m.t === 'offer') && !said.c.some(m => m.t === 'offer')); assert.deepEqual(M.counts(), { 3: 1, c: 1 });
  look('far', { casual: true, band: 5, power: 9 }); now += 6e4; M.tick(); assert.ok(!said.far.some(m => m.t === 'offer'), 'two leagues apart'); look('d', { casual: true, band: 4, power: 6 }); M.tick(); const o = said.c.at(-1); assert.equal(o.t, 'offer'); assert.equal(o.casual, true); assert.equal(said.d.at(-1).t === 'offer' || said.far.at(-1).t === 'offer', true);
  assert.equal(said.r.some(m => m.t === 'offer'), false); const who = [...M.offers][0].who.map(e => e.id); for (const i of who) M.answer(i, true); assert.deepEqual([...M.sat].sort(), who.sort()); assert.deepEqual(said.c.at(-1), { t: 'go', code: 'ABCDE' });
  // Changing your mind from one line to the other while an offer is up says no to that offer.
  look('e', { casual: true }); look('f', { casual: true }); M.tick(); assert.equal(said.e.at(-1).t, 'offer'); look('e', { casual: false }); assert.equal(said.f.at(-1).state, 'looking');
});
