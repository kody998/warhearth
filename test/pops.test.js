import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, statSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { POPS, PRIZES, mayWear, nextPop } from '../shared/rewards.js';
import { createState, addPlayer, act, view } from '../shared/engine.js';
const at = f => new URL('../public/assets/pop/' + f, import.meta.url), PACK = { wyrm: ['wyrm'], lurker: ['lurker', 'lurker-arm'], lich: ['lich'], hydra: ['hydra'], seraph: ['seraph', 'seraph-plume'], mimic: ['mimic', 'mimic-eye', 'mimic-coin'], tome: ['tome', 'tome-page'] };
test('every living sleeve has its shapes and pictures, in three sizes, each smaller than the last', () => {
  assert.deepEqual(POPS.map(p => p.id).sort(), Object.keys(PACK).sort());
  for (const { id, name, say, glow } of POPS) {
    assert.ok(name && say && /^#[0-9a-f]{6}$/.test(glow), id);
    for (const c of PACK[id]) { const n = ['', '-m', '-s'].map(l => { const b = readFileSync(at(`${c}-cast${l}.bin`)), h = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()); assert.ok(h.n > 0 && h.i % 3 === 0 && h.m > 0, c + l); assert.equal(b.length, 4 + b.readUInt32LE(0) + h.n * (8 + 4 + 4 + 4) + h.i * (h.wide ? 4 : 2), c + l); return h.i / 3; }); assert.ok(n[0] >= n[1] && n[1] >= n[2], `${c}: ${n}`); assert.ok(n[1] <= 46000 && n[2] <= 18000, `a phone can draw it: ${c} ${n}`); }
    for (const f of ['skin', 'form']) for (const l of ['', '-m', '-s']) assert.ok(statSync(at(`${id}-${f}${l}.webp`)).size < 1.1e6, id + f + l); for (const f of ['back', 'pop']) assert.ok(statSync(at(`${id}-${f}.webp`)).size < 2e5, id + f);
  }
});
test('each one is earned by games or by rank, and can’t be worn before', () => {
  const n = k => ({ real: { n: 0, pts: 0 }, npc: { n: 0, pts: 0 }, fun: { n: k } }); for (const { id } of POPS) { const p = PRIZES.find(x => x.v === 'pop:' + id); assert.ok(p && p.pop && p.kind === 'sleeve' && p.need.games > 0 && p.need.rank > 0, id); assert.equal(mayWear('sleeve', p.v, n(p.need.games - 1)), false, id); assert.equal(mayWear('sleeve', p.v, n(p.need.games)), true, id); }
  assert.equal(nextPop(n(0)).need.games, Math.min(...PRIZES.filter(p => p.pop).map(p => p.need.games))); assert.equal(nextPop(n(1000)), null);
});
test('the table takes a living sleeve by name, and nothing that only looks like one', () => {
  const s = createState('POPS'), h = []; for (const i of ['a', 'b']) addPlayer(s, i, { name: i, bot: i === 'b' }); act(s, 'a', { a: 'profile', sleeve: 'pop:wyrm' }, h); assert.equal(view(s, 'b').view.players.a.sleeve, 'pop:wyrm');
  for (const bad of ['pop:', 'pop:nobody', 'pop:wyrm/../x', 'pop:WYRM']) { act(s, 'a', { a: 'profile', sleeve: bad }, h); assert.equal(view(s, 'b').view.players.a.sleeve, 'pop:wyrm', bad); }
});
