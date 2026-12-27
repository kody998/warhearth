import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openHouse } from '../server/house.js';
import { CARDS, PACK, STARTER } from '../shared/cards.js';
import { MOST } from '../shared/engine.js';
import * as F from '../shared/fair.js';

const fresh = () => { const h = openHouse(':memory:'); const add = n => h.join(n).id; return { h, a: add('Ana'), b: add('Bo') }; }, chips = (h, id) => h.home(id).chips, sound = h => assert.deepEqual(h.ledger.audit(), { ok: true, total: 0, off: [] });

test('a pot: stakes are set aside, the winner is paid, the house takes 5%', () => {
  const { h, a, b } = fresh(), m = h.open(10, a, b); assert.equal(chips(h, a), 2000 - 10 * MOST); sound(h);
  assert.deepEqual(h.settle(m, { put: [5, 5], winner: 0, how: 'power', round: 3 }), { pot: 100, fee: 5, net: [45, -50] });
  assert.deepEqual([chips(h, a), chips(h, b)], [2045, 1950]); assert.equal(h.books().earned.table, 5); assert.equal(h.books().wagered, 100); assert.equal(h.books().held, 0); sound(h);
});
test('a bet nobody called goes back before the fee', () => { const { h, a, b } = fresh(), m = h.open(50, a, b); assert.deepEqual(h.settle(m, { put: [2, 4], winner: 1, how: 'fold', round: 1 }), { pot: 200, fee: 10, net: [-100, 90] }); sound(h); });
test('no fee on a tie or a first-round fold', () => { const { h, a, b } = fresh(); assert.equal(h.settle(h.open(50, a, b), { put: [7, 7], winner: null, how: 'tie', round: 3 }).fee, 0); assert.deepEqual([chips(h, a), chips(h, b)], [2000, 2000]); assert.equal(h.settle(h.open(50, a, b), { put: [1, 2], winner: 1, how: 'fold', round: 0 }).fee, 0); sound(h); });
test('a match pays once, whatever happens next', () => { const { h, a, b } = fresh(), m = h.open(10, a, b), r = { put: [3, 3], winner: 0, how: 'power', round: 3 }; h.settle(m, r); assert.throws(() => h.settle(m, r), /already/); h.refund(m); assert.deepEqual([chips(h, a), chips(h, b)], [2027, 1970]); sound(h); });
test('nobody can sit without the chips, or at two tables', () => { const { h, a, b } = fresh(); assert.throws(() => h.open(250, a, b), /aside/); assert.throws(() => h.open(11, a, b), /no table/); h.open(10, a, b); assert.throws(() => h.open(10, a, b), /already/); assert.equal(chips(h, a), 2000 - 130); sound(h); });
test('a failed move leaves nothing behind, and the ledger refuses to invent chips', () => {
  const { h, a, b } = fresh(), { ledger } = h, moves = () => ledger.db.prepare('SELECT COUNT(*) n FROM legs').get().n, n = moves();
  assert.throws(() => ledger.move('x', '1', [['p:' + b, 5000], ['p:' + a, -5000]]), /enough/); assert.throws(() => ledger.move('x', '2', [['p:' + a, 1]]), /Unbalanced/); assert.throws(() => ledger.move('x', '3', [['p:' + a, .5], ['mint', -.5]]), /Unbalanced/);
  assert.equal(moves(), n); ledger.move('x', '4', [['p:' + a, -1], ['p:' + b, 1]]); assert.throws(() => ledger.move('x', '4', [['p:' + a, -1], ['p:' + b, 1]]), /UNIQUE/); assert.equal(chips(h, a), 1999); sound(h);
});
test('if the server stops during a match, everyone gets their stake back', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ante-')), f = join(dir, 'a.db'); let h = openHouse(f); const a = h.join('Ana'), b = h.join('Bo'); h.open(50, a.id, b.id); assert.equal(chips(h, a.id), 1350); h.ledger.close();
  h = openHouse(f); assert.deepEqual([chips(h, a.id), chips(h, b.id)], [2000, 2000]); assert.equal(h.who(a.token), a.id); assert.equal(h.who('nope'), undefined); sound(h); h.ledger.close(); rmSync(dir, { recursive: true });
});
test('packs: paid for once, five real cards, and close to the odds on the label', () => {
  const { h, a } = fresh(); h.openPack(a); h.openPack(a); assert.throws(() => h.openPack(a), /no packs/); h.buyPack(a); assert.equal(chips(h, a), 2000 - PACK.price); assert.equal(h.books().earned.packs, PACK.price); assert.equal(h.openPack(a).length, 5);
  h.ledger.db.prepare('UPDATE players SET packs = 1200 WHERE id = ?').run(a); const got = { common: 0, rare: 0, crown: 0 }; h.ledger.all(() => { for (let i = 0; i < 1200; i++) for (const { card } of h.openPack(a)) got[CARDS.find(c => c.id === card).rarity]++; });
  for (const k in got) assert.ok(Math.abs(got[k] / 6000 - PACK.odds[k]) < .035, `${k} ${got[k] / 6000}`); assert.equal(Object.values(h.owned(a)).reduce((x, y) => x + y), 12 + 15 + 6000); sound(h);
});
test('the market: the card moves, the seller is paid, the house takes 5%', () => {
  const { h, a, b } = fresh(); h.ledger.db.prepare("INSERT INTO owned VALUES (?, 'deep', 1)").run(a); h.offer(a, 'deep', 101); assert.equal(h.owned(a).deep, undefined); const o = h.market(b)[0]; assert.equal(o.name, 'Ana'); assert.equal(o.seller, undefined);
  assert.throws(() => h.take(b, o.id, 1), /price/); h.take(b, o.id, 101); assert.equal(h.owned(b).deep, 1); assert.deepEqual([chips(h, a), chips(h, b)], [2095, 1899]); assert.throws(() => h.take(b, o.id, 101), /gone/); sound(h);
  h.offer(b, 'deep', 5000); assert.throws(() => h.take(a, h.market(a)[0].id, 5000), /enough/); assert.equal(h.market(a).length, 1, 'a sale that fails leaves the card for sale'); h.take(b, h.market(b)[0].id); assert.equal(h.owned(b).deep, 1); assert.equal(chips(h, b), 1899);
  assert.throws(() => h.offer(a, STARTER[0], 5), /starter/); for (const p of [0, -5, 1.5, '5', null, NaN]) assert.throws(() => h.offer(b, 'deep', p), /price/); assert.throws(() => h.offer(a, 'colossus', 5), /own/);
});
test('limits: tighter now, looser tomorrow, and a break can’t be cut short', () => {
  const { h, a, b } = fresh(); h.setCap(a, 200); h.settle(h.open(10, a, b), { put: [8, 8], winner: 1, how: 'power', round: 3 }); assert.equal(h.home(a).limits.lost, 80); assert.throws(() => h.maySit(a, 10), /limit/);
  h.setCap(a, null); assert.equal(h.home(a).limits.cap, 200); assert.throws(() => h.maySit(a, 10), /limit/); h.setCap(a, 100); assert.equal(h.home(a).limits.next, null); assert.equal(h.home(a).limits.cap, 100);
  h.setCap(b, 500); h.setCap(b, 900); h.ledger.db.prepare('UPDATE players SET next_at = 1 WHERE id = ?').run(b); assert.equal(h.home(b).limits.cap, 900);
  h.stepAway(b, 7); const till = h.home(b).limits.away; h.stepAway(b, 1); assert.equal(h.home(b).limits.away, till); assert.throws(() => h.maySit(b, 10), /break/);
});
test('free chips only when nearly out, and once a day', () => { const { h, a, b } = fresh(); assert.throws(() => h.topUp(a), /nearly/); h.ledger.move('t', '1', [['p:' + a, -1990], ['p:' + b, 1990]]); h.topUp(a); assert.equal(chips(h, a), 1000); h.ledger.move('t', '2', [['p:' + a, -900], ['p:' + b, 900]]); assert.throws(() => h.topUp(a), /ready/); sound(h); });
test('names are cleaned', () => { const { h } = fresh(); assert.equal(h.home(h.join('  <b>Zoë</b>  ').id).name, 'bZoëb'); assert.throws(() => h.join('<>'), /name/); });

test('shuffles can be checked, and any tampering shows', async () => {
  const secret = F.newSeed(), seed = F.newSeed(), print = await F.fingerprint(secret), order = await F.shuffle(STARTER, secret, seed), p = { secret, seed, print, deck: STARTER, order };
  assert.ok(await F.check(p)); assert.deepEqual([...order].sort(), [...STARTER].sort()); const swapped = [...order]; [swapped[0], swapped[5]] = [swapped[5], swapped[0]];
  assert.ok(!await F.check({ ...p, order: swapped })); assert.ok(!await F.check({ ...p, secret: F.newSeed() })); assert.ok(!await F.check({ ...p, seed: F.newSeed() }));
});
test('every card is equally likely to be on top', async () => {
  const n = 6000, top = {}, first = [0, 0]; await Promise.all(Array.from({ length: n }, async () => { const o = await F.shuffle(STARTER, F.newSeed(), F.newSeed()); top[o[0]] = (top[o[0]] || 0) + 1; first[await F.coin([F.newSeed(), F.newSeed()], [F.newSeed(), F.newSeed()])]++; }));
  const chi = STARTER.reduce((x, id) => x + (top[id] - n / 12) ** 2 / (n / 12), 0); assert.ok(chi < 38, `chi-squared ${chi}`); assert.ok(Math.abs(first[0] / n - .5) < .035);
});

test('the spare SHA-256, for pages without https, agrees with Node’s own at every length', async () => {
  const { createHash, createHmac, randomBytes } = await import('node:crypto'), { hmac, sha256 } = await import('../shared/sha256.js'), hex = b => Buffer.from(b).toString('hex');
  for (let n = 0; n < 300; n++) { const b = randomBytes(n), k = randomBytes((n * 7) % 200); assert.equal(hex(sha256(b)), createHash('sha256').update(b).digest('hex')); assert.equal(hex(hmac(k, b)), createHmac('sha256', k).update(b).digest('hex')); }
});
