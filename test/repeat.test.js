// Finding "the same card" and "the same answer" again in the next round of a combo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { alike, look, reply } from '../server/rules/loops.js';
// A made-up table: key -> [name, tapped, token, power, zone]
const table = o => ({ at(k) { if (k >= 1000) return this.states[k]; const c = o[k]; return c && { CurrentState: 1000 + +k, Controller: { ref: 7 }, Zone: c[4] || 'Battlefield', Token: !!c[2], Tapped: !!c[1], Sickness: false }; }, states: Object.fromEntries(Object.entries(o).map(([k, c]) => [1000 + +k, { Name: c[0], Power: c[3] ?? 1, Toughness: 1 }])) });
const refs = (...l) => l.map(ref => ({ ref })), opts = (...l) => l.map(label => ({ label })), card = (label, ref) => ({ label, card: { ref } });
test('the same card again, or the one that took its place', () => {
  const M = table({ 1: ['Kiki-Jiki', false], 2: ['Zealous Conscripts', true], 3: ['Zealous Conscripts', true, true], 4: ['Zealous Conscripts', false, true], 5: ['Zealous Conscripts', false, false, 1, 'Hand'], 6: ['Forest', false] });
  assert.equal(alike(M, { key: 1, who: look(M, 1) }, refs(1, 2, 3)), 1, 'itself, while it’s there'); assert.equal(alike(M, { key: 9, who: look(M, 1) }, refs(2, 3, 6)), null, 'nothing like it is left');
  assert.equal(alike(M, { key: 9, who: { ...look(M, 4), sick: false } }, refs(1, 2, 3, 4, 5)), 4, 'a token like it, untapped as it was'); assert.equal(alike(M, { key: 3, fresh: true, who: look(M, 3) }, refs(3, 4), 3), 4, 'made during the round: the newest one'); assert.equal(alike(M, { key: 9, who: look(M, 2) }, refs(5)), null, 'one in hand isn’t one on the table');
});
test('a card face down has no name to look for', () => { const M = table({ 1: ['', false], 2: ['', false] }); assert.equal(alike(M, { key: 1, who: look(M, 1) }, refs(1, 2)), 1); assert.equal(alike(M, { key: 9, who: look(M, 1) }, refs(1, 2)), null); });
test('the same answer to the same question', () => {
  const M = table({ 1: ['Goblin', false, true], 2: ['Goblin', false, true], 3: ['Bear', false] }), say = (m, value, now, more) => reply(M, { m, value, ...more }, now);
  assert.deepEqual(say({ kind: 'choices', options: opts('Add {G}', 'Untap') }, [1], { kind: 'choices', options: opts('Untap', 'Add {G}') }), [0], 'by what it says, not by where it stands'); assert.equal(say({ kind: 'choices', options: opts('Add {G}', 'Untap') }, [1], { kind: 'choices', options: opts('Add {G}') }), undefined, 'not offered any more');
  assert.deepEqual(say({ kind: 'choices', options: [card('Goblin', 1), card('Bear', 3)] }, [0], { kind: 'choices', options: [card('Bear', 3), card('Goblin', 2)] }, { who: [look(M, 1)] }), [1], 'another goblin does as well'); assert.equal(say({ kind: 'choices', options: [card('Goblin', 1)] }, [0], { kind: 'choices', options: [card('Bear', 3)] }, { who: [look(M, 1)] }), undefined, 'a bear doesn’t');
  assert.equal(say({ kind: 'option', labels: ['Yes', 'No'] }, 0, { kind: 'option', labels: ['No', 'Yes'] }), 1); assert.equal(say({ kind: 'option', labels: ['Yes', 'No'] }, 0, { kind: 'option', labels: ['No'] }), undefined);
  assert.equal(say({ kind: 'number', min: 0, max: 5 }, 4, { kind: 'number', min: 0, max: 9 }), 4); assert.equal(say({ kind: 'number', min: 0, max: 5 }, 4, { kind: 'number', min: 0, max: 3 }), undefined, 'more than is allowed now'); assert.equal(say({ kind: 'choices', options: opts('a') }, null, { kind: 'choices', options: opts('a') }), null, 'choosing nothing stays choosing nothing');
  assert.deepEqual(say({ kind: 'order', min: 2, options: opts('a', 'b') }, { indices: [0, 1] }, { kind: 'order', min: 3, options: opts('a', 'b', 'c') }), { indices: [0, 1, 2] }, 'all of them, as they come'); assert.equal(say({ kind: 'order', min: 2, options: opts('a', 'b') }, { indices: [1, 0] }, { kind: 'order', min: 3, options: opts('a', 'b', 'c') }), undefined, 'an order of their own only fits the same things');
});
