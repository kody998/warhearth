// Rankings and friends: how points move, what others may see, and what happens when the server's disk is wiped.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as R from '../shared/ranks.js';
import * as L from '../server/league.js';
import * as DB from '../server/db.js';
let dir; const keys = Array.from({ length: 7 }, R.newKey), [a, b, c, d, e, f, g] = keys.map(L.idOf); let sat = {};
const seat = (id, place, o = {}) => ({ pid: 'p' + (id || o.name), id, name: o.name || 'x', place, bot: !!o.bot, cmd: o.cmd, pic: o.pic }), bot = (n, place) => seat(null, place, { name: 'bot' + n, bot: true });
before(async () => { dir = await mkdtemp(join(tmpdir(), 'wh-')); await L.initLeague(dir); L.setWhere(id => sat[id] || null); [['Ana', a], ['Bo', b], ['Cy', c], ['Dee', d], ['Umbra', e]].forEach(([name, id]) => L.touch(id, { name })); });
after(async () => { process.removeAllListeners('exit'); await rm(dir, { recursive: true, force: true }); });

test('ranks climb in even steps to the Shadow Wizard', () => {
  assert.equal(R.rankOf(0).title, 'Apprentice III'); assert.equal(R.rankOf(299).title, 'Apprentice I'); assert.equal(R.rankOf(300).title, 'Conjurer III'); assert.equal(R.rankOf(1800).title, 'Shadow Wizard'); assert.equal(R.rankOf(9999).next, null); assert.equal(R.rankOf(250).into, .5);
  let last = -1; for (let p = 0; p <= 2000; p += 50) { const l = R.rankOf(p).level; assert.ok(l >= last && l - last <= 1); last = l; }
});
test('beating stronger players is worth more, bigger tables are worth more, and beginners lose nothing', () => {
  const duel = (x, y) => R.scoreReal([{ id: 'x', p: x, place: 1 }, { id: 'y', p: y, place: 2 }], 'x'); assert.ok(duel(900, 1500).x.d > duel(900, 900).x.d); assert.ok(duel(900, 900).x.d > duel(900, 300).x.d); assert.equal(duel(900, 900).x.d, -duel(900, 900).y.d); assert.equal(duel(500, 100).y.d, 0); assert.ok(duel(5000, 0).x.d >= 10); assert.ok(duel(0, 5000).y.d >= -50);
  const pod = n => R.scoreReal(Array.from({ length: n }, (_, i) => ({ id: i, p: 900, place: i + 1 })), 0); assert.ok(pod(4)[0].d > pod(3)[0].d && pod(3)[0].d > pod(2)[0].d); assert.ok(pod(4)[1].d > pod(4)[3].d); assert.ok(Math.abs(Object.values(pod(4)).reduce((n, x) => n + x.d, 0)) <= 2);
  assert.ok(R.scoreNpc(0, true, 3).d > R.scoreNpc(0, true, 1).d); assert.equal(R.scoreNpc(0, false, 3).d, 0); assert.ok(R.scoreNpc(900, false, 3).d < 0); assert.equal(R.scoreNpc(900, false, 3, true).d, 0);
});
test('a game somebody quits early doesn’t count, and a quick win does', () => { assert.equal(R.counts(5, 4, true), false); assert.equal(R.counts(9, 4, true), true); assert.equal(R.counts(5, 4, false), true); });
test('games against people and games against the computer are kept apart', () => {
  const r = L.record({ board: 'real', winner: 'p' + a, turn: 20, mins: 40, seats: [seat(a, 1, { name: 'Ana', cmd: 'Krenko, Mob Boss', pic: 'https://cards.scryfall.io/normal/front/a/b/x.jpg' }), seat(b, 2, { name: 'Bo' }), seat(c, 3, { name: 'Cy' }), bot(1, 4)] }); assert.equal(r['p' + a].won, true); assert.ok(r['p' + a].d > 0 && r['p' + a].first); assert.equal(r['p' + b].d, 0);
  L.record({ board: 'npc', winner: 'p' + a, turn: 20, mins: 12, seats: [seat(a, 1), bot(1, 2), bot(2, 3), bot(3, 4)] }); L.record({ board: 'npc', winner: 'pbot1', turn: 20, mins: 12, seats: [seat(a, 3), bot(1, 1), bot(2, 2), bot(3, 4)] });
  const p = L.profile(a, a); assert.deepEqual([p.real.n, p.real.w, p.npc.n, p.npc.w, p.npc.run, p.npc.best], [1, 1, 2, 1, -1, 1]); assert.equal(p.npc.p, 35); assert.equal(p.log.length, 3); assert.equal(p.cmds.real[0].name, 'Krenko, Mob Boss'); assert.deepEqual(p.rivals.map(x => x.vs), [[1, 1, 0], [1, 1, 0]]);
  assert.deepEqual(L.board('real', 'all', a).rows.map(x => x.name), ['Ana', 'Bo', 'Cy']); assert.deepEqual(L.board('npc', 'all', b).rows.map(x => x.name), ['Ana']); assert.equal(L.profile(b, b).real.run, -1);
});
test('a commander with a strange name can’t reach into the server', () => { L.record({ board: 'npc', winner: 'p' + e, turn: 20, mins: 1, seats: [seat(e, 1, { cmd: '__proto__' }), bot(1, 2)] }); assert.equal({}[0], undefined); assert.equal(L.profile(e, e).npc.n, 1); });
test('friends: ask, answer, see each other, and part again', () => {
  assert.equal(L.befriend(a, b, 'add'), 'out'); assert.equal(L.home(b).asks[0].name, 'Ana'); assert.equal(L.home(a).friends.length, 0); assert.equal(L.befriend(b, a, 'yes'), 'yes'); assert.equal(L.home(a).friends[0].name, 'Bo'); assert.deepEqual(L.board('real', 'friends', a).rows.map(x => x.name), ['Ana', 'Bo']);
  L.befriend(c, a, 'add'); L.befriend(a, c, 'no'); assert.equal(L.home(a).asks.length, 0); L.befriend(c, a, 'drop'); L.befriend(c, a, 'add'); assert.equal(L.home(a).asks.length, 0, 'someone turned down can’t keep asking'); assert.equal(L.home(c).sent.length, 1); assert.equal(L.befriend(a, c, 'add'), 'yes', 'but can still be added later');
  L.befriend(a, c, 'drop'); assert.equal(L.home(c).friends.length, 0); assert.throws(() => L.befriend(a, a, 'add'), /you/); assert.throws(() => L.befriend(a, 'nobody', 'add'), /any more/);
});
test('players are found by name or friend code', () => { assert.equal(L.find('umb', a)[0].name, 'Umbra'); assert.equal(L.find(L.codeOf(e).toLowerCase(), a)[0].id, e); assert.equal(L.find('ana', a).length, 0); assert.equal(L.find('u', a).length, 0); });
test('a photo is only for friends, and nobody is shown a key', () => {
  L.touch(a, { face: '/uploads/abc123.jpg' }); assert.equal(L.profile(a, b).face, '/uploads/abc123.jpg'); assert.ok(!/uploads/.test(L.profile(a, d).face)); assert.ok(!/uploads/.test(L.board('real', 'all', d).rows[0].face)); L.touch(a, { face: 'https://evil.example/x.jpg' }); assert.ok(!/evil/.test(L.profile(a, a).face));
  const all = JSON.stringify([L.home(a), L.home(b), L.profile(a, b), L.profile(a, a), L.board('real', 'all', a), L.find('ana', b)]); for (const k of keys) assert.ok(!all.includes(k)); assert.equal(L.profile(a, d).log, undefined, 'strangers don’t see someone’s games');
});
test('friends can be called to a table, and a private table keeps its code', () => {
  assert.throws(() => L.call(a, b), /table/); sat[a] = { code: 'ABCDE', status: 'lobby', n: 1, open: false }; L.call(a, b); assert.equal(L.home(b).calls[0].table, 'ABCDE'); assert.equal(L.home(b).friends[0].table.code, undefined); sat[a].open = true; assert.equal(L.home(b).friends[0].table.code, 'ABCDE');
  assert.throws(() => L.call(a, d), /friends/); L.uncall(b, a); assert.equal(L.home(b).calls.length, 0); L.call(a, b); sat[a].status = 'playing'; assert.equal(L.home(b).calls.length, 0); sat = {};
});
test('after the disk is wiped, players’ devices bring everything back', async () => {
  Object.assign(process.env, { RAILWAY_SERVICE_ID: 's1', RAILWAY_PROJECT_ID: 'p1', RAILWAY_ENVIRONMENT_ID: 'e1' }); await new Promise(r => setTimeout(r, 1000)); await L.initLeague(dir); const rank0 = L.profile(a, a).real; L.record({ board: 'real', fun: true, winner: 'p' + a, turn: 20, mins: 5, seats: [seat(a, 1), seat(c, 2)] }); assert.deepEqual([L.profile(a, a).real, L.profile(a, a).fun.w], [rank0, 1], 'a friendly game leaves the rank alone'); const early = L.sealed(a).data; L.record({ board: 'real', winner: 'p' + b, turn: 20, mins: 5, seats: [seat(b, 1), seat(a, 2)] }); const late = L.sealed(b).data, was = L.profile(b, b), id0 = L.stamp().ledger;
  const d2 = await mkdtemp(join(tmpdir(), 'wh-')); await L.initLeague(d2); assert.notEqual(L.stamp().ledger, id0); assert.equal(L.home(a).me, null); L.touch(b, { name: 'Bo B' }); assert.ok(L.restore(early) >= 5); assert.equal(L.profile(a, a).real.w, 1); assert.equal(L.profile(a, a).fun.w, 1); assert.equal(L.profile(a, a).log.filter(g => g.f).length, 1); assert.equal(L.profile(b, b).name, 'Bo B', 'a newer name stays');
  L.restore(late); const now = L.profile(b, b); assert.deepEqual([now.real.n, now.real.w, now.real.p], [was.real.n, was.real.w, was.real.p], 'the newer copy wins'); assert.equal(L.home(a).friends[0].id, b);
  L.record({ board: 'npc', winner: 'p' + a, turn: 20, mins: 5, seats: [seat(a, 1), bot(1, 2)] }); const n = L.profile(a, a).npc.n; L.restore(early); L.restore(late); assert.equal(L.profile(a, a).npc.n, n, 'a record in use is never replaced'); assert.equal(L.restore('AAAA' + late.slice(4)), 0); assert.equal(L.restore('rubbish'), 0); await rm(d2, { recursive: true, force: true });
});
test('with storage of its own the server keeps the file, and a damaged one falls back to the last good copy', async () => {
  process.env.RAILWAY_VOLUME_MOUNT_PATH = '/data'; const d3 = await mkdtemp(join(tmpdir(), 'wh-')); await L.initLeague(d3); L.touch(f, { name: 'Fay' }); L.touch(g, { name: 'Gus' }); L.befriend(f, g, 'add'); await new Promise(r => setTimeout(r, 1000)); const s = L.stamp(); await L.initLeague(d3); assert.equal(L.stamp().ledger, s.ledger); assert.equal(L.home(g).asks.length, 1); assert.equal(L.keeps().lasting, true);
  const raw = async () => Buffer.concat(await Promise.all((await readdir(d3)).map(f => readFile(join(d3, f))))); assert.ok(!(await raw()).includes(keys[5]));
  DB.backup(); DB.closeDb(); for (const f of await readdir(d3)) if (/-(wal|shm)$/.test(f)) await rm(join(d3, f)); await writeFile(join(d3, 'game.db'), 'this is no database at all, '.repeat(400)); const said = console.error; console.error = () => {}; try { await L.initLeague(d3); } finally { console.error = said; } assert.equal(L.home(g).asks.length, 1); assert.ok((await readdir(d3)).some(f => /broken/.test(f)), 'the damaged one is kept'); await rm(d3, { recursive: true, force: true });
});
test('someone can take themselves out of the rankings for good', () => { L.forget(g); assert.equal(L.home(g).me, null); assert.equal(L.home(f).sent.length, 0); assert.equal(L.find('gus', f).length, 0); assert.throws(() => L.profile(g, f), /any more/); });
test('the one file from before there was a database moves over with everything in it, and people with the same name are told apart', async () => {
  const d4 = await mkdtemp(join(tmpdir(), 'wh-')), who = 'abcde'.split('').map(x => x.repeat(20)), P = (id, name, n, at) => ({ id, name, face: '', pic: '', at, seen: Date.now(), rev: 1, real: { p: 0, top: 0, n, w: 0, run: 0, best: 0, cmd: {} }, npc: { p: 0, top: 0, n: 0, w: 0, run: 0, best: 0, cmd: {} }, friends: {}, vs: {}, log: [] });
  await writeFile(join(d4, 'league.json'), JSON.stringify({ id: 'old1', born: 1, rev: 5, lock: 'ab'.repeat(32), season: '2027-01', players: Object.fromEntries([P(who[0], 'Mike', 1, 1), P(who[1], 'mike', 9, 2), P(who[2], 'M i k e', 0, 3), P(who[3], 'Rosa', 0, 4), P(who[4], 'Mike 2', 0, 5)].map(p => [p.id, p])) }));
  for (let again = 0; again < 2; again++) { await L.initLeague(d4); assert.deepEqual(who.map(L.nameOf), ['Mike 3', 'mike', 'M i k e 4', 'Rosa', 'Mike 2'], 'whoever played most keeps the name'); assert.equal(L.stamp(who[0]).ledger, 'old1'); L.touch(who[3], { face: 'wiz:red' }); await new Promise(r => setTimeout(r, 900)); } await rm(d4, { recursive: true, force: true });
});
test('the ranks go from apprentice to Shadow Wizard, with Archmage right below the top, and each has its badge', async () => {
  assert.deepEqual(R.TIERS.map(t => t.name), ['Apprentice', 'Conjurer', 'Sorcerer', 'Warlock', 'Necromancer', 'Archmage', 'Shadow Wizard']); assert.equal(R.rankOf(1200).title, 'Necromancer III'); assert.equal(R.rankOf(1799).title, 'Archmage I');
  for (const t of R.TIERS) assert.ok((await readFile(new URL('../public/' + R.badgeUrl(t.id), import.meta.url))).length > 5000, t.id);
});
