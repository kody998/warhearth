import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { offer, tally, take, prices, total, pricedAt, initPrices } from '../server/prices.js';
import { BUDGETS, byPrice, slotFor, fits, ticks, reach } from '../shared/money.js';
import { affiliate, via, cartLink, cardLink, sealedLink } from '../shared/shop.js';
const C = (id, oracle_id, usd, more = {}) => ({ id, oracle_id, name: oracle_id, lang: 'en', games: ['paper'], set_type: 'expansion', border_color: 'black', layout: 'normal', tcgplayer_id: Number(id.replace(/\D/g, '')), prices: { usd }, ...more });

test('the cheapest way to buy a printing', () => {
  assert.deepEqual(offer(C('p1', 'a', '1.25')), [125, 1]); assert.equal(offer(C('p1', 'a', null)), null); assert.equal(offer(C('p1', 'a', '1.25', { tcgplayer_id: undefined })), null);
  assert.deepEqual(offer(C('p1', 'a', null, { prices: { usd: '3.00', usd_foil: '2.10' } })), [210, 1]); assert.deepEqual(offer(C('p1', 'a', null, { tcgplayer_etched_id: 77, prices: { usd_etched: '0.90' } })), [90, 77]);
});
test('a day of prices keeps the cheapest real card, in English first', async () => {
  const rows = [C('p1', 'a', '5.00'), C('p2', 'a', '2.00'), C('p3', 'a', '0.10', { digital: true }), C('p4', 'a', '0.20', { border_color: 'gold' }), C('p5', 'a', '0.30', { set_type: 'memorabilia' }), C('p6', 'a', '0.40', { lang: 'ja' }), C('p7', 'b', '9.00', { lang: 'ja' }), C('p8', undefined, '4.00', { card_faces: [{ oracle_id: 'c' }] }), C('p9', 'd', null)];
  const t = await tally(['[', ...rows.map(r => JSON.stringify(r) + ','), '{"broken', ']']); assert.deepEqual(t.any, { a: [200, 2], b: [900, 7], c: [400, 8] }); assert.deepEqual(Object.keys(t.one), ['p1', 'p2', 'p6', 'p7', 'p8']);
});
test('the day’s prices are kept in normal and in foil, for the history', async () => {
  const t = await tally([C('p1', 'a', '5.00', { prices: { usd: '5.00', usd_foil: '9.50' } }), C('p2', 'a', null, { prices: { usd_etched: '3.10' } }), C('p3', 'b', '1.00', { digital: true }), C('p4', 'b', null)].map(r => JSON.stringify(r))); assert.deepEqual(t.day, { p1: [500, 950], p2: [0, 310] });
});
test('a budget keeps to decks that fit it, and the chart keeps things in proportion', () => {
  assert.ok(BUDGETS.every(([k]) => fits(k, 60) === (k === '' || k === '100' || k === '200' || k === '500'))); assert.ok(fits('500+', 500) && !fits('500', 500)); assert.ok(!fits('50', undefined) && !fits('50', 0), 'a deck without a price fits no budget'); assert.ok(fits('', undefined));
  assert.deepEqual(ticks(3480, 4240), [3500, 4000]); assert.ok(ticks(0, 9).length > 1); const [a, b] = reach([3886, 3890]); assert.ok(b - a >= 3890 * .2 - 1, 'a price that hardly moved looks like it'); assert.ok(reach([5, 5])[0] >= 0); assert.deepEqual(reach([100, 1000]), [0, 1108]);
});
test('decks are added up, and broken or old prices are never used', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'wh-')); await initPrices(dir); const L = (q, oid, id, type = 'Artifact') => ({ q, def: { oid, id, faces: [{ type }] } }), any = Object.fromEntries(Array.from({ length: 20 }, (_, i) => ['o' + i, [100 + i, i + 1]]));
  assert.equal(total([L(1, 'o1', 'x')]), undefined, 'nothing to show before the first prices'); take({ any, one: { x1: [700, 99] } }); assert.ok(pricedAt()); assert.equal(pricedAt(Date.now() + 6 * 864e5), 0, 'prices from last week aren’t shown');
  assert.equal(total([L(1, 'o0', 'x'), L(2, 'o10', 'y'), L(30, 'o1', 'z', 'Basic Land — Swamp')]), 3); assert.equal(total([L(1, 'o0', 'x'), L(1, 'nobody', 'y')]), undefined, 'half a deck without prices has no total');
  assert.deepEqual(prices([['x1', 'o3'], ['nope', 'o3'], ['x1', 'nobody'], ['nope', 'nobody']]), [[103, 4, 700, 99], [103, 4, 0, 0], [700, 99, 700, 99], null]); assert.throws(() => take({ any: { o1: [1, 1] }, one: {} }), /incomplete/); assert.throws(() => take({ any: {} }), /incomplete/); await rm(dir, { recursive: true, force: true });
});
test('buy links carry the whole deck, and the affiliate link once there is one', () => {
  assert.equal(cartLink([[1, 7357], [2, 12], [1, 12], [1, 0], [0, 5]]), 'https://www.tcgplayer.com/massentry?productline=Magic&c=1-7357||3-12'); assert.equal(cartLink([]), ''); assert.ok(cartLink(Array.from({ length: 100 }, (_, i) => [1, 700000 + i])).length < 2000);
  const mine = 'https://partner.tcgplayer.com/c/1234567/1830156/21018'; for (const s of [mine, mine + '/', mine + '?u=https%3A%2F%2Fwww.tcgplayer.com', ` ${mine}\n`]) assert.equal(affiliate(s), mine); assert.equal(affiliate('https://partner.tcgplayer.com/AbC123'), 'https://partner.tcgplayer.com/AbC123');
  for (const s of ['', null, 'https://example.com/c/1/2/3', 'https://partner.tcgplayer.com.evil.com/c/1/2/3', 'javascript:alert(1)', 'http://partner.tcgplayer.com/c/1/2/3', mine + '/"><script>']) assert.equal(affiliate(s), '', String(s));
  for (const u of [cartLink([[1, 7357]], mine), cardLink(7357, mine), sealedLink('Token Triumph', mine)]) { const x = new URL(u); assert.equal(x.origin + x.pathname, mine); assert.ok(x.searchParams.get('u').startsWith('https://www.tcgplayer.com/')); assert.equal(x.searchParams.get('subId1'), 'manamob'); } assert.equal(new URL(cartLink([[1, 7357]], mine)).searchParams.get('u'), cartLink([[1, 7357]])); assert.equal(via('https://www.tcgplayer.com/', 'nonsense'), 'https://www.tcgplayer.com/');
});
test('decks go in order of price, either way, and one without a price comes last', () => {
  const l = [{ n: 'a', c: 5000 }, { n: 'b', c: 0 }, { n: 'c', c: 1200 }, { n: 'd', c: 5000 }, { n: 'e' }, { n: 'f', c: 90000 }], by = k => byPrice(l, k, d => d.c).map(d => d.n).join('');
  assert.equal(by('low'), 'cadfbe'); assert.equal(by('high'), 'fadcbe'); assert.equal(by(''), 'abcdef'); assert.equal(by('odd'), 'abcdef'); assert.equal(l.map(d => d.n).join(''), 'abcdef');
  // Decks that come in one at a time end up in the same order.
  for (const k of ['low', 'high']) { const got = []; for (const d of l) got.splice(slotFor(got.map(x => x.c || 0), k, d.c || 0), 0, d); assert.equal(got.map(d => d.n).join(''), by(k)); }
});
