// Matchmaking and leagues: who is put together, what happens when somebody doesn't answer, and how a season ends.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Matcher } from '../server/match.js';
import { LEAGUES, boardOf, carry, monthsBetween, seasonEnds, seasonName, seasonOf } from '../shared/seasons.js';
import { bandOf } from '../shared/power.js';
import { newKey } from '../shared/ranks.js';
import * as L from '../server/league.js';
const rig = (o = {}) => { let t = 1e6; const tables = [], M = new Matcher({ now: () => t, seat: g => { if (o.full) return null; tables.push(g.map(e => e.id).sort().join('')); return 'T' + tables.length; }, free: o.free }), said = {}, heard = id => said[id]?.at(-1); const look = (id, power = 5, x = {}) => M.look({ id, power, band: bandOf(power), want: 'any', tell: m => (said[id] ||= []).push(m), ...x }); return { M, tables, said, heard, look, wait: s => { for (let i = 0; i < s; i++) { t += 1000; M.tick(); } }, yes: (...l) => l.forEach(i => M.answer(i, true)) }; };

test('four from the same league are matched at once, and the game starts when all say yes', () => {
  const r = rig(); for (const i of 'abcd') r.look(i); r.look('x', 8); r.M.tick(); assert.equal(r.heard('a').t, 'offer'); assert.equal(r.heard('a').n, 4); assert.equal(r.heard('x').t, 'look'); r.yes('a', 'b', 'c'); assert.equal(r.heard('d').yes, 3); assert.equal(r.tables.length, 0); r.yes('d'); assert.deepEqual(r.tables, ['abcd']); assert.deepEqual(r.heard('d'), { t: 'go', code: 'T1' }); assert.equal(r.M.line.size, 1);
});
test('fewer players wait a little for others, a duel doesn’t', () => {
  const r = rig(); r.look('a'); r.look('b'); r.wait(28); assert.equal(r.heard('a').t, 'look'); r.wait(3); assert.equal(r.heard('a').t, 'offer'); const s = rig(); s.look('a', 5, { want: 'duel' }); s.look('b', 5, { want: 'duel' }); s.wait(1); assert.equal(s.heard('b').n, 2);
  const p = rig(); p.look('a', 5, { want: 'pod' }); p.look('b', 5, { want: 'pod' }); p.wait(200); assert.equal(p.heard('a').t, 'look', 'someone who wants a full table isn’t given a duel'); p.look('c'); p.wait(1); assert.equal(p.heard('c').n, 3);
});
test('leagues don’t mix unless both sides said a neighbor is fine', () => {
  const r = rig(); r.look('a', 5, { want: 'duel', near: true }); r.look('b', 8, { want: 'duel' }); r.wait(60); assert.equal(r.heard('a').t, 'look'); r.look('b', 8, { want: 'duel', near: true }); r.wait(1); assert.deepEqual(r.heard('a').bands, [3, 4]); const s = rig(); s.look('a', 3, { want: 'duel', near: true }); s.look('b', 9, { want: 'duel', near: true }); s.wait(90); assert.equal(s.heard('a').t, 'look', 'never two leagues apart');
});
test('the closest decks go together, and people who fell out don’t', () => {
  const r = rig(), o = { want: 'duel' }; r.look('a', 4.6, o); r.look('b', 6.4, o); r.look('c', 4.7, o); r.wait(1); assert.equal(r.heard('c').t, 'offer'); assert.equal(r.heard('b').t, 'look'); const s = rig(); s.look('a', 5, { ...o, blocked: new Set('b') }); s.look('b', 5, o); s.wait(90); assert.equal(s.heard('b').t, 'look');
});
test('someone who doesn’t answer loses their place, the others keep theirs', () => {
  const r = rig(); for (const i of 'abc') r.look(i, 5, { want: 'pod' }); r.wait(16); r.yes('a', 'b'); r.wait(21); assert.equal(r.heard('c').why, 'missed'); assert.equal(r.heard('a').note, 'again'); assert.ok(r.heard('a').waited > 30e3); assert.equal(r.M.line.size, 2);
  const s = rig(); for (const i of 'abcd') s.look(i); s.wait(1); s.yes('a', 'b', 'c'); s.M.answer('d', false); assert.deepEqual(s.tables, ['abc'], 'three can play without the fourth'); const q = rig(); for (const i of 'abcd') q.look(i); q.wait(1); q.yes('a', 'b'); q.wait(21); assert.deepEqual(q.tables, ['ab']);
});
test('a lost connection keeps its place for half a minute', () => { const r = rig(); r.look('a'); r.M.drop('a'); assert.deepEqual(r.M.counts(), {}); r.wait(20); r.look('a'); assert.deepEqual(r.M.counts(), { 3: 1 }); assert.ok(r.heard('a').waited >= 20e3); r.M.drop('a'); r.wait(31); assert.equal(r.M.line.size, 0); });
test('with no room for another game everyone waits', () => { let ok = false; const r = rig({ free: () => ok }); for (const i of 'abcd') r.look(i); r.wait(5); assert.equal(r.heard('a').t, 'look'); ok = true; r.wait(1); assert.equal(r.heard('a').t, 'offer'); const f = rig({ full: true }); for (const i of 'abcd') f.look(i); f.wait(1); f.yes(...'abcd'); assert.equal(f.heard('a').note, 'full'); assert.equal(f.M.line.size, 4); });

// ---- seasons
let dir; const real = Date.now, ids = Array.from({ length: 5 }, () => L.idOf(newKey())), [a, b, c, d, e] = ids, at = iso => { Date.now = () => Date.parse(iso); };
before(async () => { dir = await mkdtemp(join(tmpdir(), 'wh-')); at('2027-01-10T12:00:00Z'); await L.initLeague(dir); ['Ana', 'Bo', 'Cy', 'Dee', 'Eve'].forEach((name, i) => L.touch(ids[i], { name })); });
after(async () => { Date.now = real; process.removeAllListeners('exit'); await rm(dir, { recursive: true, force: true }); });
const play = (league, ...order) => L.record({ board: 'real', league, winner: 'p' + order[0], turn: 20, mins: 30, seats: order.map((id, i) => ({ pid: 'p' + id, id, name: 'x', place: i + 1 })) });

test('league names, months and halves', () => { assert.deepEqual(LEAGUES.map(l => l.b), [2, 3, 4, 5]); assert.equal(boardOf('l4').name, 'Amethyst'); assert.equal(boardOf('real'), null); assert.equal(boardOf('l9'), null); assert.equal(seasonOf(Date.parse('2026-12-31T23:59:59Z')), '2026-12'); assert.equal(seasonEnds('2026-12'), Date.parse('2027-01-01T00:00:00Z')); assert.equal(seasonName('2027-01', true), 'January 2027'); assert.equal(monthsBetween('2026-11', '2027-02'), 3); assert.equal(carry(101), 50); assert.equal(carry(100, 3), 12); });
test('a league game moves the league and the all-time rank, each by its own points', () => {
  const r = play(4, a, b, c); assert.ok(r['p' + a].lg.d > 0); assert.equal(r['p' + a].lg.b, 4); assert.equal(r['p' + a].lg.first, true); assert.equal(r['p' + a].lg.now, r['p' + a].now); play(null, a, b); const h = L.home(a).me; assert.ok(h.real.p > h.lg[4].p); assert.equal(h.real.n, 2); assert.equal(h.lg[4].n, 1); assert.equal(h.lg[3], undefined);
  const t = L.board('l4', 'all', b); assert.equal(t.rows[0].name, 'Ana'); assert.equal(t.rows[0].l4.w, 1); assert.equal(t.total, 3); assert.equal(t.season, '2027-01'); assert.equal(L.board('l3', 'all', b).total, 0); assert.equal(L.ranks(a, 4).lg, h.lg[4].p); assert.equal(L.ranks(d, 4).lg, 0); assert.equal(L.profile(a, a).log.at(-1).l, 4);
});
test('at the end of the month the best three get trophies and everyone keeps half', () => {
  play(4, a, b, c); play(4, a, c, b); play(4, d, e); const was = L.home(a).me.lg[4].p; at('2027-02-01T00:00:05Z'); const h = L.home(a).me; assert.deepEqual(h.cups, [{ s: '2027-01', b: 4, at: 1, p: was }]); assert.equal(h.lg[4].p, Math.floor(was / 2)); assert.equal(h.lg[4].n, 0); assert.equal(L.home(d).me.cups, undefined, 'one game isn’t enough for a trophy');
  const t = L.board('l4', 'all', a); assert.equal(t.total, 0, 'only people who played this month are listed'); assert.equal(t.last.top[0].name, 'Ana'); assert.equal(t.last.top[0].won.w, 3); play(4, b, a); assert.equal(L.board('l4', 'all', a).total, 2);
  at('2027-05-03T00:00:00Z'); assert.equal(L.board('l4', 'all', a).last, undefined, 'three quiet months later there are no champions'); assert.ok(L.home(a).me.lg[4] === undefined || L.home(a).me.lg[4].p <= was / 8); assert.equal(L.home(a).me.cups.length, 1);
});
