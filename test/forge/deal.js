// Opening hands with the real engine: what a mulligan costs at a full table and between two, and that nobody is asked to put nothing back.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Table, open, shut, HOME } from './table.js';
const skip = !existsSync(join(HOME, 'engine.jar')) && 'the rules engine isn’t here'; before(async () => { if (!skip) await open(); }); after(() => { if (!skip) shut(); });
const hand = s => s.me().zones.hand.length, of = (T, who, at) => T.seen.filter(x => x.who === who && x.at === at);
test('with three at the table the first mulligan is free, and only that one', { skip, timeout: 120000 }, async () => {
  const T = await Table.deals({ Ada: 1, Ben: 3 }, 'Ada', 'Ben', 'Cy'), [ada, ben, cy] = T.seats;
  const bare = T.seen.filter((x, i) => x.at === 'bottom' && /\b0 card/.test(x.text) && T.seen[i - 1]?.at !== 'bottom'); assert.deepEqual(bare, [], 'nobody is asked to put 0 cards back'); assert.equal(of(T, 'Ada', 'bottom').length, 0, 'a free one has nothing to put back'); assert.deepEqual(of(T, 'Ben', 'bottom').map(x => +/\d+/.exec(x.text)[0]), [1, 0, 2, 1, 0], 'the second costs one card, the third two, and each waits for Done');
  // Whoever starts may have drawn for the turn already.
  const first = s => (s.view.turn.active === s.pid ? 1 : 0); assert.equal(hand(ada) - first(ada), 7); assert.equal(hand(ben) - first(ben), 5); assert.equal(hand(cy) - first(cy), 7);
  assert.deepEqual([...new Set(of(T, 'Ben', 'keep').map(x => x.mulls))], [0, 1, 2, 3], 'the screen is told how many were taken, also after a reconnect'); T.close();
});
test('between two players the first one already costs a card', { skip, timeout: 120000 }, async () => {
  const T = await Table.deals({ Ada: 1 }, 'Ada', 'Ben'), [ada] = T.seats; assert.deepEqual(of(T, 'Ada', 'bottom').map(x => +/\d+/.exec(x.text)[0]), [1, 0], 'one to choose, then Done'); assert.match(of(T, 'Ada', 'bottom')[0].text, /\b1 card/); assert.equal(hand(ada), 6 + (ada.view.turn.active === ada.pid && ada.view.turn.n > 1 ? 1 : 0)); T.close();
});
