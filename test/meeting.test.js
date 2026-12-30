// A match, over the network: from standing in line to sitting at a table nobody else can change.
process.env.MATCH_SIT_MS = '900'; process.env.RULES_HOME = '/nonexistent';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newKey } from '../shared/ranks.js';
import { SAYINGS } from '../shared/seasons.js';
const { initRooms, meetAt, onSocket, getRoom } = await import('../server/rooms.js'), L = await import('../server/league.js'), { Matcher, seeker } = await import('../server/match.js');
let dir; const wait = ms => new Promise(r => setTimeout(r, ms)), key = Object.fromEntries('abcx'.split('').map(k => [k, newKey()])), id = k => L.idOf(key[k]);
const def = (name, type = 'Creature') => ({ id: name, name, colors: [], ci: [], faces: [{ name, type, text: '', img: '' }] }), deck = n => ({ name: 'Deck ' + n, cards: [{ q: 1, commander: true, def: def('Boss ' + n, 'Legendary Creature') }, { q: 99, def: def('Wastes', 'Basic Land') }] });
class Sock extends EventEmitter { constructor() { super(); this.readyState = 1; this.got = []; } send(t) { if (typeof t === 'string') this.got.push(JSON.parse(t)); } close() { this.readyState = 3; this.emit('close'); } ping() {} say(m) { this.emit('message', Buffer.from(JSON.stringify(m)), false); return this; } last(t) { return this.got.filter(m => m.t === t).at(-1); } }
const sit = async (code, k) => { const ws = new Sock(); onSocket(ws); ws.say({ t: 'join', code, key: key[k], name: k.toUpperCase(), profile: { name: k.toUpperCase() } }); await wait(30); return ws; }, entry = k => ({ id: id(k), name: k, band: 3, deck: deck(k) });
before(async () => { dir = await mkdtemp(join(tmpdir(), 'wh-')); await L.initLeague(dir); await initRooms(dir); for (const k of 'abcx') L.touch(id(k), { name: k.toUpperCase() }); });
after(async () => { process.removeAllListeners('exit'); await rm(dir, { recursive: true, force: true }); setTimeout(() => process.exit(0), 50); });

test('the matched players sit down with the decks they came with, and nobody else can', async () => {
  const code = meetAt([entry('a'), entry('b')]), a = await sit(code, 'a'), x = await sit(code, 'x'); assert.match(x.last('error').message, /matched/); assert.equal(x.last('error').fatal, true); let v = a.last('state').view; assert.deepEqual(v.match, { band: 3, n: 2 }); assert.equal(v.players[v.me].deck.name, 'Deck a'); assert.equal(v.players[v.me].ready, true);
  for (const m of [{ a: 'setDeck', deck: deck('z') }, { a: 'addBot', deck: deck('z') }, { a: 'settings', life: 1 }, { a: 'start' }, { a: 'kick', pid: 'x' }]) { a.say({ t: 'act', act: m }); assert.match(a.last('error').message, /stays as it is/); }
  a.say({ t: 'act', act: { a: 'chat', text: 'write anything' } }); assert.match(a.last('error').message, /phrases/); const n = a.got.filter(m => m.t === 'error').length; a.say({ t: 'act', act: { a: 'chat', text: SAYINGS[0] } }); assert.equal(a.got.filter(m => m.t === 'error').length, n);
  const b = await sit(code, 'b'); assert.equal(b.last('state').view.order.length, 2); await wait(2700); v = a.last('state').view; assert.equal(v.status, 'playing', 'it starts by itself'); a.say({ t: 'act', act: { a: 'toLobby' } }); assert.match(a.last('error').message, /call off/); a.say({ t: 'act', act: { a: 'eliminate', pid: v.order.find(i => i !== v.me) } }); assert.match(a.last('error').message, /call off/); a.close(); b.close();
});
test('whoever comes alone is sent back to look again, and three of four can play', async () => {
  const a = await sit(meetAt([entry('a'), entry('b')]), 'a'); await wait(1300); assert.ok(a.last('again')); a.close();
  const code = meetAt([entry('a'), entry('b'), entry('c'), entry('x')]), l = [await sit(code, 'a'), await sit(code, 'b'), await sit(code, 'c')]; await wait(3900); assert.equal(l[2].last('state').view.status, 'playing'); assert.equal((await getRoom(code)).s.order.length, 3); l.forEach(w => w.close());
});
test('one connection per person: the newest one counts, and a bad deck says why', async () => {
  const M = new Matcher({ seat: () => 'ABCDE' }), go = seeker(M, async m => { await wait(5); if (m.bad) throw Object.assign(new Error('Pick a deck first.'), { code: 400 }); return { id: m.id, power: 5, band: 3, want: 'duel' }; }), open = async m => { const w = new Sock(); go(w); w.say({ t: 'look', ...m }); await wait(15); return w; };
  const bad = await open({ bad: 1 }); assert.deepEqual([bad.last('look').state, bad.last('look').message], ['stopped', 'Pick a deck first.']); const one = await open({ id: 'p' }), two = await open({ id: 'p' }); assert.equal(M.line.size, 1); one.close(); assert.deepEqual(M.counts(), { 3: 1 }, 'an old tab closing changes nothing'); one.say({ t: 'stop' }); assert.equal(M.line.size, 1);
  const q = await open({ id: 'q' }); M.tick(); assert.equal(two.last('offer').n, 2); two.say({ t: 'answer', yes: true }); q.say({ t: 'answer', yes: true }); assert.equal(q.last('go').code, 'ABCDE'); assert.equal(M.line.size, 0);
});
test('blocked players are never matched and can’t ask to be friends', () => {
  L.befriend(id('a'), id('b'), 'add'); L.befriend(id('b'), id('a'), 'yes'); assert.equal(L.befriend(id('a'), id('b'), 'block'), null); assert.ok(L.blockedBy(id('a')).has(id('b'))); assert.equal(L.home(id('b')).friends.length, 0); L.befriend(id('b'), id('a'), 'add'); assert.equal(L.home(id('a')).asks.length, 0); assert.equal(L.profile(id('b'), id('a')).blocked, true); assert.equal(L.profile(id('a'), id('b')).blocked, undefined, 'they aren’t told');
  L.befriend(id('b'), id('a'), 'unblock'); assert.ok(L.blockedBy(id('a')).has(id('b')), 'only whoever blocked can undo it'); L.befriend(id('a'), id('b'), 'unblock'); assert.equal(L.blockedBy(id('a')).size, 0);
});
