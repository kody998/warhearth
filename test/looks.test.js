// A playmat and a card back for each deck, and your usual ones for the rest.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as store from '../public/js/store.js';
import { dress, dressed, lookOf, chosen } from '../public/js/pics.js';

test('a deck keeps its own playmat, and the others keep the usual one', async () => {
  store.savePrefs({ mat: 'gang', sleeve: 'classic' }); const a = await store.saveDeck({ id: 'a', name: 'Dragons', cards: [] }), b = await store.saveDeck({ id: 'b', name: 'Elves', cards: [] }); await dress(a, 'mat', 'wildhunt');
  assert.equal(lookOf(a, 'mat'), 'wildhunt'); assert.equal(lookOf(b, 'mat'), 'gang'); assert.equal(lookOf(a, 'sleeve'), 'classic'); assert.equal(store.prefs.mat, 'gang', 'your usual playmat is left alone');
  assert.equal((await store.decks()).find(d => d.id === 'a').mat, 'wildhunt', 'and it is saved with the deck'); store.savePrefs({ deck: 'a' }); assert.equal(lookOf(await chosen(), 'mat'), 'wildhunt');
  await dress(a, 'mat', null); assert.equal(lookOf(a, 'mat'), 'gang'); assert.ok(!('mat' in (await store.decks()).find(d => d.id === 'a')));
});
test('an official deck can have one too, without a copy of the deck', async () => {
  const d = { id: 'of-1', name: 'Official', starter: true, cards: [] }; await dress(d, 'mat', 'avenger'); await dress(d, 'sleeve', '#1c3f73'); assert.equal(lookOf(d, 'mat'), 'avenger'); assert.equal(lookOf(d, 'sleeve'), '#1c3f73'); assert.ok(!(await store.decks()).some(x => x.id === 'of-1'));
  store.savePrefs({ deck: 'of-1' }); assert.equal(lookOf(await chosen(), 'mat'), 'avenger'); await dress(d, 'mat', null); assert.equal(dressed(d, 'mat'), null); assert.equal(lookOf(d, 'sleeve'), '#1c3f73');
});
test('a picture that is gone from this device gives way to the usual one', () => { assert.equal(lookOf({ id: 'x', mat: 'my-gone' }, 'mat'), 'gang'); assert.deepEqual(lookOf({ id: 'x', mat: { url: 'https://x/y.jpg' } }, 'mat'), { url: 'https://x/y.jpg' }); assert.equal(lookOf(null, 'mat'), 'gang'); });
test('a transfer brings the looks along, and keeps the ones chosen here', async () => { const j = await store.exportAll(); assert.equal(j.prefs.looks['of-1'].sleeve, '#1c3f73'); await store.importAll({ v: 1, decks: [], prefs: { looks: { 'of-1': { sleeve: 'gang' }, 'of-2': { mat: 'dragonslayer' } } } }); assert.equal(store.prefs.looks['of-1'].sleeve, '#1c3f73'); assert.equal(store.prefs.looks['of-2'].mat, 'dragonslayer'); });
