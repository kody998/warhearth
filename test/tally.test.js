// Quick taps on a life total, long lists to choose from, and what a page says after it died.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Tally } from '../shared/tally.js';
import { PAGE, likely, letters, search, under, plainList, lean, sent, refill } from '../shared/pick.js';
import { lastWords } from '../server/reports.js';
const view = (a = 40, b = 40) => ({ players: { a: { life: a }, b: { life: b } } }), life = (pid, d) => [{ e: 'life', pid, d }];

test('taps on a life total are never lost and never counted twice', () => {
  const t = new Tally(); t.add('a', -1); assert.equal(t.on(view()).players.a.life, 39, 'shown at once'); t.add('a', -1); assert.deepEqual(t.take(), [['a', -2]], 'and they go out as one move'); assert.deepEqual(t.take(), []); assert.equal(t.on(view()).players.a.life, 38, 'still shown while it’s on its way');
  t.heard(life('a', -2)); assert.equal(t.on(view(38)).players.a.life, 38, 'the game has it, so it’s not added again');
  t.add('a', 1); t.take(); t.add('a', 1); assert.equal(t.on(view(38)).players.a.life, 40); t.heard(life('a', 1)); assert.equal(t.on(view(39)).players.a.life, 40); t.take(); t.heard(life('a', 1)); assert.equal(t.on(view(40)).players.a.life, 40);
});
test('a hit that lands between taps isn’t taken for a tap', () => {
  const t = new Tally(); t.add('a', -1); t.take(); t.heard(life('a', 3)); assert.equal(t.of('a'), -1, 'a gain'); t.heard(life('b', -1)); assert.equal(t.of('a'), -1, 'somebody else'); assert.equal(t.on(view(43)).players.a.life, 42); t.heard(life('a', -1)); assert.equal(t.of('a'), 0);
  const o = view(); assert.equal(t.on(o), o, 'with nothing on its way the table is left as it is'); assert.equal(new Tally().on(o), o);
});
test('after a dropped connection the game’s own number counts', () => {
  const t = new Tally(); t.add('a', -5); t.take(); assert.equal(t.lost(), true); assert.equal(t.on(view(35)).players.a.life, 35); assert.equal(t.lost(), false); t.add('b', 2); assert.equal(t.drop(), true); assert.equal(t.on(view()).players.b.life, 40); assert.equal(t.drop(), false);
  t.add('c', 1); assert.doesNotThrow(() => t.on(view()), 'somebody who isn’t at the table'); const v = view(); v.players.a.out = true; t.add('a', 4); assert.equal(t.on(v).players.a.life, 40, 'somebody who’s out keeps their number');
});
test('finding one of hundreds of creature types or card names', () => {
  const l = plainList(['Wizard', 'Elf', 'Assembly-Worker', 'Cave Elf', 'Elfkin', 'Lim-Dûl', 'Shelf', 'Urza’s Saga', '+2 Mace']), hit = q => search(l, q).map(i => l[i]); assert.deepEqual(hit('elf'), ['elf', 'elfkin', 'cave elf', 'shelf']); assert.deepEqual(hit('worker'), ['assembly-worker']); assert.deepEqual(hit('lim-dul'), ['lim-dul']); assert.deepEqual(hit("urza's"), ["urza's saga"]); assert.deepEqual(hit('+2'), ['+2 mace']); assert.deepEqual(hit('(('), []); assert.equal(hit('').length, l.length);
  assert.deepEqual(letters(l), ['A', 'C', 'E', 'L', 'S', 'U', 'W', '#']); assert.deepEqual(under(l, 'E').map(i => l[i]), ['elf', 'elfkin']); assert.deepEqual(under(l, '#').map(i => l[i]), ['+2 mace']); assert.equal(likely(plainList(['Wizard', 'Goblin', 'Advisor', 'Bear', 'Cat', 'Zombie'])), 2, 'the ones in your own deck come before the alphabet'); assert.equal(likely(plainList(['Advisor', 'Bear', 'Cat'])), 0); assert.ok(PAGE <= 60);
});
test('a long list goes to a phone once, and the phone puts it back itself', () => {
  const options = Array.from({ length: 383 }, (_, i) => ({ label: 'Type ' + i })), v = () => ({ ask: { request: { id: 7, options: [...options] } } }), first = v(); assert.equal(sent(first), 7); assert.equal(lean(first, null), first); const again = lean(v(), 7); assert.equal(again.ask.request.options, undefined); assert.ok(JSON.stringify(again).length < 200); assert.equal(refill(again, first).ask.request.options.length, 383);
  assert.equal(lean(v(), 6).ask.request.options.length, 383, 'another question goes whole'); const short = { ask: { request: { id: 8, options: options.slice(0, 5) } } }; assert.equal(sent(short), null); assert.equal(lean(short, 8), short); assert.deepEqual(lean({ ask: null }, 7), { ask: null });
  const cards = { ask: { request: { id: 9, options: options.map((o, i) => ({ ...o, iid: 'c' + i })) } } }; assert.equal(lean(cards, 9), cards, 'cards change while they’re being looked at, so they always go whole');
});
test('what a page says about its own end is tidied before it’s written down', () => {
  for (const x of [undefined, null, 5, 'x', [], {}]) assert.doesNotThrow(() => lastWords(x)); assert.ok(!lastWords(undefined)); const r = lastWords({ at: Date.now() - 5000, junk: 'x'.repeat(9999), name: 'somebody' }); assert.ok(!r || JSON.stringify(r).length < 1500); assert.doesNotMatch(JSON.stringify(r || {}), /somebody|xxxxx/);
});
