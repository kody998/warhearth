// The word about an opening hand has to be true, whatever the cards are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handNote, within, landBack, early, isLand, mullSays } from '../shared/hand.js';
const card = (type, o = {}) => ({ name: 'x', cmc: 3, layout: 'normal', faces: [{ type, text: '' }], ...o }), L = card('Basic Land — Forest', { cmc: 0 }), C = card('Creature — Bear'), n = (d, k) => Array(k).fill(d);
const both = { name: 'b', cmc: 4, layout: 'modal_dfc', faces: [{ type: 'Sorcery', text: '' }, { type: 'Land', text: '{T}: Add {G}.' }] }, flip = { name: 'f', cmc: 3, layout: 'transform', faces: [{ type: 'Legendary Artifact', text: '' }, { type: 'Land', text: '' }] }, ring = card('Artifact', { cmc: 1, faces: [{ type: 'Artifact', text: '{T}: Add {C}{C}.' }] }), elf = card('Creature — Elf Druid', { cmc: 1, faces: [{ type: 'Creature — Elf Druid', text: '{T}: Add {G}.' }] });
const deck = [{ q: 37, def: L }, { q: 62, def: C }];
test('what counts as a land, and what makes mana early', () => {
  assert.ok(isLand(L) && !isLand(both) && landBack(both), 'a land on the back can be played'); assert.ok(!landBack(flip), 'one that only turns into a land can’t'); assert.ok(early(ring) && early(elf) && !early(C)); assert.ok(!early(card('Artifact', { cmc: 4, faces: [{ type: 'Artifact', text: '{T}: Add {C}.' }] })), 'four mana isn’t early'); assert.ok(!early(card('Instant', { cmc: 1, faces: [{ type: 'Instant', text: 'Add {R}{R}{R}.' }] })), 'a ritual works once'); assert.ok(!early(card('Artifact', { cmc: 2, faces: [{ type: 'Artifact', text: 'Create a token with "{T}: Add {C}."' }] })), 'nor does something that only talks about it');
});
test('the chances are the real ones', () => {
  assert.equal(within(0, 90, 3), 0); assert.equal(within(90, 90, 3), 1); assert.ok(Math.abs(within(37, 92, 3) - (1 - (55 * 54 * 53) / (92 * 91 * 90))) < 1e-12); assert.equal(within(1, 2, 3), 1); assert.ok(Math.abs(within(1, 4, 3) - .75) < 1e-12);
});
test('it says what’s there, and only gives chances when they matter', () => {
  assert.deepEqual([handNote([...n(L, 3), ...n(C, 4)], { deck }).say, handNote([...n(L, 3), ...n(C, 4)]).level], ['3 lands in these 7 cards.', 'fine']); assert.equal(handNote(n(C, 7), { deck }).say, 'No lands in these 7 cards. Your next 3 draws bring a land about 8 times in 10.'); assert.equal(handNote([L, ...n(C, 6)], { deck }).say, '1 land in these 7 cards. Your next 3 draws bring another land about 8 times in 10.');
  assert.equal(handNote([L, L, both, ring, ...n(C, 3)], { deck }).say, '2 lands in these 7 cards. One more can be played as a land. One cheap card makes mana.'); assert.equal(handNote([L, L, both, ...n(C, 4)]).level, 'fine'); assert.equal(handNote(n(L, 7)).say, 'All 7 cards are lands.'); assert.equal(handNote([...n(L, 6), C]).level, 'high'); assert.equal(handNote(n(C, 7)).say, 'No lands in these 7 cards.', 'no chances without the deck'); assert.equal(handNote([]), null); assert.equal(handNote([null, C]), null);
  assert.equal(handNote([ring, elf, ...n(C, 5)], { deck: [{ q: 99, def: C }] }).say, 'No lands in these 7 cards. 2 cheap cards make mana. Your next 3 draws bring a land hardly ever.');
});
test('only the first mulligan at a full table is called free, and each one after says what it costs', () => { assert.deepEqual([0, 1, 2, 3].map(n => mullSays(n, 1)), ['Mulligan (first is free)', 'Mulligan (down to six)', 'Mulligan (down to five)', 'Mulligan (down to four)']); assert.deepEqual([0, 1].map(n => mullSays(n, 0)), ['Mulligan (down to six)', 'Mulligan (down to five)']); assert.deepEqual([0, 1, 6, 7].map(n => mullSays(n, 1, true)), ['Mulligan (free)', 'Mulligan (6 cards)', 'Mulligan (1 card)', 'Mulligan (0 cards)']); });
