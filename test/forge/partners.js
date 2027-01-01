// Two commanders, one pair for every way the cards allow it: each pair is accepted, starts in the command zone together, and both can be cast.
// It needs the rules engine (./rules, or RULES_HOME) and the card search.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Table, HOME, open, shut } from './table.js';
import { problems } from '../../shared/legal.js';
const skip = !existsSync(join(HOME, 'engine.jar')) && 'the rules engine isn’t here'; before(() => skip || open()); after(() => skip || shut());
const PAIRS = { Ana: ['Thrasios, Triton Hero', 'Tymna the Weaver', 'Island'], Ben: ['Pir, Imaginative Rascal', 'Toothy, Imaginary Friend', 'Forest'], Cleo: ['Wilson, Refined Grizzly', 'Raised by Giants', 'Forest'], Dov: ['The Tenth Doctor', 'Rose Tyler', 'Island'], Eve: ['Wernog, Rider\'s Chaplain', 'Cecily, Haunted Mage', 'Plains'], Fay: ['Amy Pond', 'Rory Williams', 'Mountain'] };
test('six pairs of commanders, one of every kind, begin a game together', { skip, timeout: 110000 }, async () => {
  const T = await Table.led(PAIRS, ...Object.keys(PAIRS)); for (const n in PAIRS) assert.deepEqual(problems(T.decks[n]), [], n); const [a] = T.seats;
  for (const s of T.seats) { const z = s.view.players[s.pid].zones, want = PAIRS[s.name].slice(0, 2).sort(); assert.deepEqual(z.command.map(i => s.name1(i)).sort(), want, s.name); assert.ok(z.command.every(i => s.view.cards[i].commander)); assert.equal(z.library.length ?? z.library, 98 - z.hand.length, `${s.name} has 98 other cards`); for (const n of want) assert.ok(a.all(n, 'command').length, `everybody sees ${n}`); }
  T.close();
});
test('a commander and its Background are both cast from the command zone, and the Background does its work', { skip, timeout: 90000 }, async () => {
  const T = await Table.led({ Ana: PAIRS.Cleo }, 'Ana', 'Ben'), [A, B] = T.seats; await T.board([{ battlefield: Array(8).fill('Forest'), command: ['Wilson, Refined Grizzly|IsCommander', 'Raised by Giants|IsCommander'] }, {}]);
  await A.play('Wilson, Refined Grizzly', { zone: 'command' }); await T.clear(); const w = () => { const c = B.card('Wilson, Refined Grizzly'); return c?.pt?.map(Number); }; assert.deepEqual(w(), [2, 2]); await A.play('Raised by Giants', { zone: 'command' }); await T.clear(); await T.until(() => w()?.[0] === 10, 5000, () => 'Wilson is still ' + w()); assert.deepEqual(w(), [10, 10]); assert.ok(B.card('Raised by Giants').commander); T.close();
});
