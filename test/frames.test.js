// The frames round a sleeve: which ones there are, what a choice means, and that it travels with a player like the rest of their look.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, statSync } from 'node:fs'; import { gzipSync } from 'node:zlib';
import { FRAMES, THICK, frameNamed, shellOk, ownFrame, frameOf, splitShell } from '../shared/frames.js';
import { createState, addPlayer, act, view } from '../shared/engine.js';
const at = f => new URL('../public/assets/frames/' + f, import.meta.url);
test('every frame has its model and its picture, small enough for a phone, and the model is whole', () => {
  for (const f of FRAMES) { const b = readFileSync(at(f.id + '.bin')), n = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + n)); assert.ok(gzipSync(b).length < 225e3, `${f.id}: what has to be fetched`); assert.ok(statSync(at(f.id + '.webp')).size < 60e3, f.id); assert.equal(b.length, 4 + n + head.n * (8 + 4 + 4 + 4) + head.i * 2, `${f.id} is as long as it says`); assert.equal(head.i % 3, 0); assert.ok(head.n * 2 < 65536, 'both halves can be counted'); assert.ok((head.hubs || []).length <= 12);
    const ix = new Uint16Array(b.buffer.slice(b.byteOffset + b.length - head.i * 2, b.byteOffset + b.length)); assert.ok(ix.every(i => i < head.n)); assert.ok(f.name && f.say && /^#[0-9a-f]{6}$/.test(f.glow) && /^#[0-9a-f]{6}$/.test(f.ring)); }
  assert.equal(new Set(FRAMES.map(f => f.id)).size, FRAMES.length); assert.deepEqual(THICK.map(t => t[0]), [1, 2, 3]);
});
test('a choice is a frame and a thickness, and nothing else gets through', () => {
  for (const v of ['', 'own.1', 'own.3', 'none.2', ...FRAMES.map(f => f.id + '.2')]) assert.ok(shellOk(v), v); for (const v of ['own', 'own.0', 'own.4', 'brass', 'brass.22', 'wood.2', 'none', '__proto__.1', 'BRASS.1', ' own.2', 'own.2 ', null, undefined, 2, {}, ['own.2']]) assert.ok(!shellOk(v), String(v));
  assert.deepEqual(frameOf('', 'deep:clockwork'), { id: 'brass', t: 2 }); assert.deepEqual(frameOf('own.3', 'deep:dragon'), { id: 'hoard', t: 3 }); assert.deepEqual(frameOf('', 'live:lava'), { id: 'gilt', t: 2 }); assert.equal(frameOf('', 'classic'), null, 'the original card back is left as it is'); assert.equal(frameOf('own.3', '#112233'), null); assert.equal(frameOf('none.3', 'deep:kraken'), null); assert.deepEqual(frameOf('stone.1', 'classic'), { id: 'stone', t: 1 }); assert.deepEqual(frameOf('nonsense', 'deep:stars'), { id: 'night', t: 2 }, 'a strange choice counts as none');
  for (const s of ['clockwork', 'grove', 'kraken', 'boneyard', 'stars', 'dragon']) assert.ok(frameNamed(ownFrame('deep:' + s)), s); assert.deepEqual(splitShell(''), { k: 'own', t: 2 }); assert.deepEqual(splitShell('hide.3'), { k: 'hide', t: 3 }); assert.deepEqual(splitShell('bad'), { k: 'own', t: 2 });
});
test('it travels with you: everybody sees it, nobody can send rubbish, and a take-back leaves it alone', () => {
  const s = createState('FRAME'), h = []; for (const i of ['a', 'b']) { addPlayer(s, i, { name: i, bot: i === 'b' }); act(s, i, { a: 'setDeck', deck: { name: 'x', commanders: [], cards: [{ q: 99, def: { id: 'f', name: 'Forest', faces: [{ name: 'Forest', type: 'Basic Land — Forest' }] } }] } }); } assert.equal(s.players.a.shell, '');
  act(s, 'a', { a: 'profile', shell: 'oak.3' }, h); assert.equal(view(s, 'b').view.players.a.shell, 'oak.3'); for (const bad of ['oak', 'x.1', 7, {}, 'oak.3;']) act(s, 'a', { a: 'profile', shell: bad }, h); assert.equal(s.players.a.shell, 'oak.3'); act(s, 'a', { a: 'start' }, h); act(s, 'a', { a: 'keep', bottom: [] }, h);
  act(s, 'a', { a: 'draw' }, h); act(s, 'a', { a: 'profile', shell: 'bone.1' }, h); act(s, 'a', { a: 'undo' }, h); assert.equal(s.players.a.shell, 'bone.1'); act(s, 'a', { a: 'profile', shell: '' }, h); assert.equal(s.players.a.shell, '', 'and back to the one that goes with the sleeve');
});
