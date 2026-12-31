import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pack, unpack, lay, line, dayOf, addDay, cardsIn, printings, past, initHistory, closeHistory, pastOf, historyFile } from '../server/history.js';

test('a line of prices comes back as it went in, and a still price takes one byte', () => {
  for (const v of [[125], [125, 125, 130, 0, 0, 99, 100000, 1], [1, 0, 1], [4999999, 1, 4999999]]) assert.deepEqual(unpack(pack({ from: 20818, v })), { from: 20818, v });
  assert.equal(pack({ from: 20818, v: new Array(90).fill(1599) }).length, 2 + 2 + 89); assert.equal(unpack(null), null); assert.equal(unpack(new Uint8Array()), null);
});
test('new days are laid over old ones, holes stay holes, and only the last 400 are kept', () => {
  assert.deepEqual(lay({ from: 10, v: [5, 6, 7] }, { from: 12, v: [9, 0, 11] }), { from: 10, v: [5, 6, 9, 0, 11] }); assert.deepEqual(lay({ from: 10, v: [5] }, { from: 13, v: [8] }), { from: 10, v: [5, 0, 0, 8] }); assert.deepEqual(lay({ from: 10, v: [5] }, { from: 8, v: [3] }), { from: 8, v: [3, 0, 5] });
  assert.deepEqual(lay(null, { from: 3, v: [0, 4, 0] }), { from: 4, v: [4] }); assert.equal(lay(null, null), null); const l = lay({ from: 1, v: new Array(400).fill(2) }, { from: 401, v: [3] }); assert.equal(l.v.length, 400); assert.equal(l.from, 2); assert.equal(l.v.at(-1), 3);
  assert.deepEqual(line({ '1970-01-04': 1.255, '1970-01-02': .1, '1970-01-03': null }), { from: 1, v: [10, 0, 125] }); assert.equal(line({}), null); assert.equal(line(undefined), null);
});
const BOOK = JSON.stringify({ meta: { date: '2026-12-30', version: '5' }, data: { u1: { mtgo: { cardhoarder: { currency: 'USD', retail: { normal: { '2026-12-01': 9 } } } }, paper: { cardkingdom: { currency: 'USD', retail: { normal: { '2026-12-01': 7 } } }, tcgplayer: { currency: 'USD', buylist: {}, retail: { normal: { '2026-12-01': 1.5, '2026-12-03': 1.75 }, foil: { '2026-12-03': 12 } } } } }, u2: {}, u3: { paper: { tcgplayer: { currency: 'USD', retail: { etched: { '2026-12-02': 3 } } } } }, stranger: { paper: { tcgplayer: { currency: 'USD', retail: { normal: { '2026-12-02': 3 } } } } } } });
const A = 'aaaaaaaa-0000-4000-8000-000000000001', B = 'aaaaaaaa-0000-4000-8000-000000000003', D = s => dayOf(Date.parse(s));
test('the price file is read card by card, however it’s cut up', async () => {
  const who = await printings(['uuid,x,scryfallId', `u1,1,${A}`, `u3,1,${B}`, 'u4,1,']); assert.equal(who.size, 2); await assert.rejects(printings(['id,name']), /changed/);
  for (const size of [1, 7, 64, 9999]) {
    const buf = Buffer.from(BOOK), chunks = async function* () { for (let i = 0; i < buf.length; i += size) yield buf.subarray(i, i + size); }, keys = []; for await (const [k, s] of cardsIn(chunks())) { keys.push(k); JSON.parse(s); } assert.deepEqual(keys, ['u1', 'u2', 'u3', 'stranger'], 'in pieces of ' + size);
    const l = []; for await (const r of past(chunks(), who)) l.push(r); assert.deepEqual(l, [[A, { from: D('2026-12-01'), v: [150, 0, 175] }, { from: D('2026-12-03'), v: [1200] }], [B, null, { from: D('2026-12-02'), v: [300] }]]);
  }
});
test('every day adds to the past, on disk', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'wh-')); try {
    initHistory(dir); assert.deepEqual(pastOf(A), {}); const f = historyFile(); assert.equal(await addDay(f, D('2026-12-01'), { [A]: [150, 0], [B]: [0, 900] }), 2); await addDay(f, D('2026-12-02'), { [A]: [160, 1100] }); await addDay(f, D('2026-12-02'), { [A]: [165, 1100] }); await addDay(f, D('2026-12-04'), { [A]: [150, 0] });
    assert.deepEqual(pastOf(A), { n: { from: '2026-12-01', v: [150, 165, 0, 150] }, f: { from: '2026-12-02', v: [1100] } }); assert.deepEqual(pastOf(B), { f: { from: '2026-12-01', v: [900] } }); assert.deepEqual(pastOf('nobody'), {});
    closeHistory(); assert.deepEqual(pastOf(A), {}); assert.equal(historyFile(), null);
  } finally { closeHistory(); await rm(dir, { recursive: true, force: true }); }
});
