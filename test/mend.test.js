// Fixing a mistake by agreement: what can be asked for, and how it's said. The part with the real engine is in test/forge/mend.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { vet, words, COMMON } from '../shared/mend.js';
const table = () => ({ rules: true, status: 'playing', players: { a: { name: 'Ana', life: 40 }, b: { name: 'Ben', life: 31 }, c: { name: 'Cy', life: 0, out: true } }, cards: { x: { iid: 'x', zone: 'battlefield', ctrl: 'a', counters: { '+1/+1': 1 }, tapped: false }, y: { iid: 'y', zone: 'graveyard', ctrl: 'a', counters: {} } } });
test('only small, clear changes to what everybody can see are possible', () => {
  const v = table(), no = m => assert.equal(typeof vet(v, m), 'string', JSON.stringify(m)), yes = m => { const r = vet(v, m); assert.equal(typeof r, 'object', `${JSON.stringify(m)}: ${r}`); return r; };
  assert.equal(yes({ k: 'life', pid: 'b', n: 28 }).was, 31); assert.equal(yes({ k: 'counters', iid: 'x', c: '+1/+1', n: 3 }).was, 1); yes({ k: 'tap', iid: 'x', on: true }); yes({ k: 'exile', iid: 'x' });
  for (const m of [null, undefined, 'life', {}, { k: 'win', pid: 'a' }, { k: 'life', pid: 'zz', n: 3 }, { k: 'life', pid: 'c', n: 3 }, { k: 'life', pid: 'b', n: 31 }, { k: 'life', pid: 'b', n: 'many' }, { k: 'life', pid: 'b', n: NaN }, { k: 'life', pid: 'b', n: Infinity }, { k: 'life', pid: '__proto__', n: 3 }, { k: 'counters', iid: 'x', c: '+1/+1', n: 1 }, { k: 'counters', iid: 'x', c: '+1/+1', n: -1 }, { k: 'tap', iid: 'x', on: false }, { k: 'tap', iid: 'y', on: true }, { k: 'exile', iid: 'y' }, { k: 'exile', iid: 'constructor' }]) no(m);
});
test('nothing else that was sent along gets through', () => { const r = vet(table(), { k: 'life', pid: 'b', n: 28, was: 999, cmd: 'winGame', iid: 'x' }); assert.deepEqual(Object.keys(r).sort(), ['k', 'n', 'pid', 'was']); assert.equal(r.was, 31); });
test('it’s said in words that name the person, the card and both numbers', () => {
  assert.equal(words({ k: 'life', pid: 'b', n: 28, was: 31 }, 'Ben'), 'Set Ben’s life from 31 to 28'); assert.match(words({ k: 'counters', iid: 'x', c: '+1/+1', n: 3, was: 1 }, 'Ana', 'Grizzly Bears'), /^Give Ana’s Grizzly Bears 3 \+1\/\+1 counters instead of 1$/); assert.match(words({ k: 'exile', iid: 'x' }, 'Ana', 'Grizzly Bears'), /off the table/);
  for (const m of [{ k: 'life', pid: 'b', n: 1, was: 2 }, ...COMMON.map(c => ({ k: 'counters', iid: 'x', c, n: 0, was: 2 })), { k: 'tap', iid: 'x', on: true }, { k: 'tap', iid: 'x', on: false }, { k: 'exile', iid: 'x' }]) assert.doesNotMatch(words(m, 'Ana'), /undefined|null|NaN/);
});
