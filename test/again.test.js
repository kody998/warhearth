import test from 'node:test';
import assert from 'node:assert/strict';
import { MOST, about, begins, rounds, stepsOf } from '../shared/again.js';
const KIKI = ['Use Kiki-Jiki, Mirror Breaker', 'Target Zealous Conscripts', 'Pass priority', 'Target Kiki-Jiki, Mirror Breaker', 'Pass priority'], list = l => l.map((x, i) => `${i + 1}. ${x}`);
test('the steps of a round, as people say them', () => {
  assert.deepEqual(stepsOf(list(KIKI)).map(s => s.t), ['Kiki-Jiki, Mirror Breaker', 'targets Zealous Conscripts', 'targets Kiki-Jiki, Mirror Breaker']); assert.deepEqual(stepsOf(list(KIKI), 3), [{ i: 3, t: 'targets Kiki-Jiki, Mirror Breaker', n: 1 }], 'from a later step on, with its place in the engine’s own list');
  assert.deepEqual(stepsOf(['1. Use Devoted Druid', '2. Make a choice', '3. Use Devoted Druid', '4. Pass priority']), [{ i: 0, t: 'Devoted Druid', n: 2 }], 'the same thing twice is one line'); assert.deepEqual(stepsOf(['1. Pass priority', '', '2. Pay mana']), []); assert.equal(stepsOf(['...and 12 more steps'])[0].t, 'and 12 more');
  assert.equal(stepsOf(['1. Activate Walking Ballista: remove a counter'])[0].t, 'Walking Ballista'); assert.equal(stepsOf(['3. Choose Ben'])[0].t, 'chooses Ben');
});
test('where one round begins', () => {
  assert.equal(begins(list(['Use Sol Ring', ...KIKI, ...KIKI])), 6, 'done twice in a row: the second time'); assert.equal(begins(list(['Pass priority', 'Pass priority', 'Use Forest', ...KIKI]), 3), 3, 'done once: what the engine thinks');
  // The mana ability doesn't use the stack, so the engine would leave it out. The two rounds are the same but for the passes in between.
  assert.equal(begins(list(['Use Devoted Druid', 'Make a choice', 'Use Devoted Druid', 'Pass priority', 'Pass priority', 'Use Devoted Druid', 'Make a choice', 'Use Devoted Druid', 'Pass priority']), 7), 5); assert.equal(begins([], 0), 0);
});
test('the same twice in a row', () => { assert.equal(rounds(['a', 'b', 'a', 'b']), 2); assert.equal(rounds(['x', 'a', 'a']), 1); assert.equal(rounds(['a', 'b', 'a']), 0); assert.equal(rounds([]), 0); assert.equal(rounds(['-', '-'], x => x !== '-'), 0, 'nothing but passing isn’t a round'); });
test('how long is left', () => { assert.equal(about(2), 'a few seconds left'); assert.equal(about(12), 'about 15 seconds left'); assert.equal(about(70), 'about a minute left'); assert.equal(about(200), 'about 3 minutes left'); assert.equal(MOST, 1000); });
