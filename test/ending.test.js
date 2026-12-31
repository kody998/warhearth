// The short story of how a game ended.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ending } from '../shared/ending.js';
const line = (k, t, o = {}) => ({ k, t, who: 'a', turn: 9, on: 'a', ...o }), v = {};
test('it tells the last turn only, in the order things happened', () => {
  const e = ending([line('cast', 'Old news', { turn: 8, on: 'b' }), line('cast', 'You cast Stampede'), line('attack', 'You attack Ben with twelve'), line('hit', 'You hit Ben for 41'), line('out', 'Ben is out of the game')], v); assert.equal(e.n, 9); assert.equal(e.on, 'a'); assert.deepEqual(e.lines.map(l => l.t), ['You cast Stampede', 'You attack Ben with twelve', 'You hit Ben for 41', 'Ben is out of the game']);
});
test('of a long turn it keeps what decided it, four lines at most, and nothing twice', () => {
  const e = ending([...Array.from({ length: 30 }, (_, i) => line('trigger', `Trigger ${i}`)), line('token', 'You make a Goblin'), line('attack', 'You attack Ben with nine'), line('hit', 'You hit Ben for 20'), line('hit', 'You hit Ben for 20'), line('out', 'Ben is out of the game'), line('out', 'Cy is out of the game')], v); assert.deepEqual(e.lines.map(l => l.t), ['You attack Ben with nine', 'You hit Ben for 20', 'Ben is out of the game', 'Cy is out of the game']);
});
test('whispers and small things don’t count, and with nothing to tell it says nothing', () => { assert.equal(ending([line('draw', 'You draw', { small: true }), line('cast', 'hidden', { quiet: true })], v), null); assert.equal(ending([], v), null); assert.equal(ending(undefined, v), null); assert.equal(ending([line('out', 'The dummy is out')], { solo: { n: 3 } }), null); });
