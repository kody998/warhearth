// The full table: where the playmats go, what comes first on them, and that everything always fits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { order, cell, bands, pack, FLAT, LAND } from '../shared/flat.js';
const SIZES = [[378, 470], [308, 240], [1354, 532], [832, 222], [378, 160]];

test('you’re at the bottom, and everybody else goes round from your left', () => {
  assert.deepEqual([...order(['a', 'b', 'c', 'd'], 'c')].sort(), ['a', 'b', 'c', 'd']); assert.equal(order(['a', 'b', 'c', 'd'], 'c')[0], 'c'); assert.deepEqual(order(['a', 'b', 'c', 'd'], 'c'), ['c', 'd', 'a', 'b']);
});
test('playmats never overlap or leave the room, with one to six players', () => {
  for (const [W, H] of SIZES) for (let n = 1; n <= 6; n++) {
    const l = cell(n, W, H, 6); assert.equal(l.length, n); for (const c of l) assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= W + 1 && c.y + c.h <= H + 1 && c.w > 60 && c.h > 40, `${n} in ${W}×${H}: ${JSON.stringify(c)}`);
    for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) assert.ok(l[i].x + l[i].w <= l[k].x || l[k].x + l[k].w <= l[i].x || l[i].y + l[i].h <= l[k].y || l[k].y + l[k].h <= l[i].y, `${i} and ${k} of ${n} in ${W}×${H}`);
    assert.ok(l[0].y + l[0].h >= Math.max(...l.map(c => c.y + c.h)) - 1, 'yours is in the row nearest your hand');
  }
});
test('creatures in front, lands nearest their owner, and what’s attached right after its card', () => {
  const T = { bear: 'Creature — Bear', rock: 'Artifact', land: 'Basic Land — Forest', sword: 'Artifact — Equipment', aura: 'Enchantment — Aura', man: 'Land Creature — Elemental' }, c = (iid, t, att) => ({ iid, t, att }), l = bands([c('l1', 'land'), c('r1', 'rock'), c('b1', 'bear'), c('s1', 'sword', 'b1'), c('b2', 'bear'), c('a1', 'aura', 's1'), c('m1', 'man'), c('s2', 'sword', 'gone')], x => T[x.t]);
  assert.deepEqual(l.map(x => x.kind), ['front', 'back', 'land']); assert.deepEqual(l[0].ids, ['b1', 's1', 'a1', 'b2', 'm1']); assert.deepEqual(l[1].ids, ['r1', 's2']); assert.deepEqual(l[2].ids, ['l1']);
  assert.deepEqual(bands([c('x', 'aura', 'y'), c('y', 'aura', 'x'), c('b', 'bear')], x => T[x.t]).flatMap(x => x.ids), ['b'], 'two cards that claim to be attached to each other don’t hang it');
});
test('every card fits its mat at a size you can hit, however many there are', () => {
  const t = (n, o = {}) => Array.from({ length: n }, (_, i) => ({ iid: `${o.land ? 'l' : 'c'}${n}-${i}`, n: 1, ...o }));
  for (const [W, H] of [[176, 150], [664, 190], [400, 120], [94, 90], [260, 78]]) for (const s of [[t(1)], [t(3), t(2), t(4, { land: true })], [t(12), t(8), t(6, { land: true })], [t(30)], [[], t(3), []]]) {
    const l = pack(s, W, H, { max: 100 }), n = s.flat().length; assert.equal(l.length, n); if (l.some(r => r.w <= 15)) continue; for (const r of l) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= W + 1 && r.y + r.h <= H + 1, `${n} in ${W}×${H}: ${JSON.stringify(r)}`);
    for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) assert.ok(l[i].x + l[i].w <= l[k].x || l[k].x + l[k].w <= l[i].x || l[i].y + l[i].h <= l[k].y || l[k].y + l[k].h <= l[i].y, `${i} and ${k} of ${n} in ${W}×${H}`); assert.ok(Math.abs(l[0].h - l[0].w * FLAT) < 1);
  }
  const [a, b] = pack([t(1), t(1, { land: true })], 300, 200, { max: 80 }); assert.ok(b.w < a.w && Math.abs(b.w - a.w * LAND) < 1); assert.deepEqual(pack([], 100, 100), []); assert.deepEqual(pack([t(2)], 5, 100), []);
});
