import test from 'node:test';
import assert from 'node:assert/strict';
import { amount, brief, exact, shownSays, stats } from '../shared/brief.js';
test('big numbers in a few letters, never more than there is', () => {
  for (const [n, s] of [[0, '0'], [40, '40'], [-3, '-3'], [999, '999'], [9999, '9999'], [10000, '10K'], [40000, '40K'], [12345, '12.3K'], [99998, '99.9K'], [100000, '100K'], [999999, '999K'], [1000000, '1M'], [1234567, '1.23M'], [-1234567, '-1.23M'], [987654321, '987M'], [2147483647, '2.14B'], [1e12, '1T'], ['7', '7'], ['*', '*'], ['', ''], [null, ''], [undefined, '']]) assert.equal(brief(n), s, String(n));
  for (let n = 10000; n < 3e9; n = Math.floor(n * 1.37) + 1) { const s = brief(n), v = parseFloat(s) * { K: 1e3, M: 1e6, B: 1e9 }[s.at(-1)]; assert.ok(s.length <= 5, `${n}: ${s}`); assert.ok(v <= n && v > n * .989, `${n}: ${s}`); }
  assert.equal(exact(1234567), '1,234,567'); assert.equal(exact(40), '40'); assert.equal(exact('*'), '*'); assert.equal(stats(99999, 100000), '99.9K/100K'); assert.equal(stats('*', '*'), '*/*');
});
test('what people type becomes the number they mean', () => {
  for (const [t, now, n] of [['250', 40, 250], ['+40', 40, 80], ['-3', 40, 37], ['−3', 40, 37], ['1m', 40, 1e6], ['+1.5M', 40, 1500040], ['2k', 0, 2000], ['1,234,567', 0, 1234567], ['1 000', 5, 1000], ['9b', 0, 1e9], ['-100', 40, 0], ['', 40, null], ['lots', 40, null], ['1e9', 40, null], [null, 1, null]]) assert.equal(amount(t, now), n, String(t));
  assert.equal(amount('-100', 40, -1e9), -60);
});
test('cards that are only shown say whose they are, and ask for nothing', () => {
  assert.deepEqual(shownSays('Looking at cards in Pim\'s library', 2), { title: '2 cards from Pim’s library', line: 'Shown to you. There’s nothing to choose.' }); assert.equal(shownSays('Looking at cards in your library', 1).title, 'A card from your library');
  assert.deepEqual(shownSays('Chrome Courier: Looking at cards in Old Tallow\'s library', 2), { title: '2 cards from Old Tallow’s library', line: 'Shown by Chrome Courier. There’s nothing to choose.' }); assert.equal(shownSays('Agnès’ - Looking at cards in Boris\' hand', 3)?.title, '3 cards from Boris’ hand');
  for (const m of ['Choose a card', 'Revealed for Explore', '', null]) assert.equal(shownSays(m, 1), null);
});
