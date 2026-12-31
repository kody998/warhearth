// Sending an army: the plan on your own screen, and sharing out a pile that stands for many creatures.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Army, HOME, HUGE } from '../shared/army.js'; import { alike } from '../shared/pile.js';
const eq = assert.deepEqual, of = (n, k = 'c') => Array.from({ length: n }, (_, i) => k + i);
const three = () => new Army(['ben', 'cy', 'di']).muster([{ g: 'c0', ids: of(30), n: 30, at: {} }, { g: 'a0', ids: ['a0'], n: 1, at: {} }, { g: 'b0', ids: of(2, 'b'), n: 2, at: {} }], ['ben', 'cy', 'di']);

test('Tap creatures, then tap who they attack', () => {
  const a = three(); eq([a.home, a.sent(), a.picked], [33, 0, 0]); a.tap('c0|'); eq([a.picked, a.dial], [30, { g: 'c0', to: HOME, n: 30, max: 30, min: 1 }]); a.turn(10); eq(a.point('ben'), { n: 10, no: null });
  eq([a.at('c0', 'ben'), a.home, a.picked], [10, 23, 10], 'the next ten are already picked'); a.point('cy'); a.point('di'); eq(a.orders(), [['c0', { ben: 10, cy: 10, di: 10 }]]); eq([a.picked, a.home], [0, 3]);
});
test('Or tap a player first, then the creatures', () => {
  const a = three(); a.point('cy'); eq([a.aim, a.to], ['cy', 'cy']); a.tap('a0|'); a.tap('b0|'); eq([a.sent('cy'), a.home], [3, 30]); a.tap('a0|cy'); eq([a.sent('cy'), a.at('a0', HOME)], [2, 1], 'a second tap brings it home'); a.point('cy'); eq(a.aim, null);
});
test('Creatures move from one player to another, and home again', () => { const a = three(); a.tap('c0|'); a.point('ben'); a.tap('c0|ben'); a.turn(12); a.point('di'); eq(a.orders(), [['c0', { ben: 18, di: 12 }]]); a.tap('c0|di'); a.point(HOME); eq(a.orders(), [['c0', { ben: 18 }]]); a.clear(); eq([a.orders(), a.home], [[], 33]); });
test('One change back at a time, and turning a number is one change', () => {
  const a = three(), did = f => { a.step = null; const w = a.orders(), x = JSON.stringify(w); f(); if (JSON.stringify(a.orders()) !== x) a.note(w); }; did(() => a.tap('c0|')); did(() => a.turn(12)); did(() => a.point('ben')); did(() => { a.sel.clear(); a.last = null; a.aim = 'cy'; a.tap('b0|'); }); a.aim = null; did(() => a.tap('c0|ben')); did(() => a.turn(2)); did(() => a.point('di')); eq(a.orders(), [['c0', { ben: 10, di: 2 }], ['b0', { cy: 2 }]]);
  eq(a.back(), true); eq(a.orders(), [['c0', { ben: 12 }], ['b0', { cy: 2 }]]); eq(a.picked, 0); a.back(); eq(a.orders(), [['c0', { ben: 12 }]]); a.back(); eq([a.orders(), a.back()], [[], false]);
  const b = new Army(['ben']).muster([{ g: 'c0', ids: of(9), n: 9, at: {} }], ['ben']), go = f => { b.step = null; const w = b.orders(); f(); if (JSON.stringify(w) !== JSON.stringify(b.orders())) b.note(w); }; go(() => b.tap('c0|')); for (const n of [8, 7, 6, 5, 4]) go(() => b.turn(n)); eq(b.sent(), 4); b.back(); eq(b.sent(), 9, 'the whole turn of the number'); go(() => b.clear()); b.back(); eq(b.sent(), 9, 'clearing can be undone too');
  b.muster([{ g: 'c0', ids: of(3), n: 3, at: { ben: 3 } }], ['ben']); go(() => b.clear()); b.past[0].l = [['c0', { ben: 9 }]]; b.back(); eq(b.sent(), 3, 'never more than are there');
});
test('With one player to attack, a tap is enough', () => { const a = new Army(['ben']).muster([{ g: 'c0', ids: of(5), n: 5, at: {} }], ['ben']); eq(a.solo, 'ben'); a.tap('c0|'); eq(a.sent('ben'), 5); a.turn(2); eq([a.sent('ben'), a.home], [2, 3]); a.all(); eq(a.home, 0); });
test('Split evenly shares out every group, then evens up the count', () => { const a = three(); a.split(); eq([a.sent('ben'), a.sent('cy'), a.sent('di'), a.home], [11, 11, 11, 0]); eq(a.plan.get('c0'), { ben: 10, cy: 10, di: 10 }); a.split(); eq([a.sent('ben'), a.sent('cy'), a.sent('di')], [11, 11, 11], 'again changes nothing'); });
test('Split evenly with some picked leaves the rest at home', () => { const a = three(); a.tap('c0|'); a.turn(9); a.split(); eq([a.sent('ben'), a.sent('cy'), a.sent('di'), a.home], [3, 3, 3, 24]); });
test('A horde too big to move one by one: enough for everyone, the rest at one player', () => {
  const n = 1000, a = new Army(['ben', 'cy', 'di']).muster([{ g: 'c0', ids: of(n), n, at: {} }], ['ben', 'cy', 'di']), need = { ben: 52, cy: 60, di: 25 }; a.split(undefined, (g, t) => need[t]); eq(a.plan.get('c0'), { ben: 52, cy: n - 77, di: 25 }); eq([a.heap, a.home], ['cy', 0]);
  const b = new Army(['ben', 'cy']).muster([{ g: 'c0', ids: of(HUGE), n: HUGE, at: {} }], ['ben', 'cy']); b.split(undefined, () => 5); eq(b.plan.get('c0'), { ben: HUGE / 2, cy: HUGE / 2 }, 'smaller ones are shared out exactly'); eq(b.heap, null);
});
test('What the table refuses comes home and is not sent there again', () => { const a = three(); a.tap('c0|'); a.point('di'); a.refuse('c0', 'di', 'Blazing Archon'); eq([a.home, a.bars('c0', 'di')], [33, 'Blazing Archon']); a.tap('c0|'); eq(a.point('di'), { n: 0, no: 'Blazing Archon' }); a.sel.clear(); a.split(); eq([a.at('c0', 'di'), a.at('c0', 'ben'), a.home], [0, 15, 0]); });
test('News from the table keeps the plan while it is still being carried out', () => {
  const a = three(); a.tap('c0|'); a.turn(10); a.point('ben'); const news = [{ g: 'c0', ids: of(30), n: 30, at: { ben: 3 } }]; a.muster(news, a.foes, true); eq(a.at('c0', 'ben'), 10); a.muster(news, a.foes); eq(a.at('c0', 'ben'), 3);
  a.muster([{ g: 'c0', ids: of(2), n: 2, at: { ben: 2 } }], ['cy', 'di']); eq([a.sent(), a.home], [0, 2], 'someone who is out is nobody’s target');
});
test('The cards you can see are handed out without using one twice', () => { const a = new Army(['ben', 'cy']).muster([{ g: 'p', ids: ['p', 'q'], n: 12, at: { ben: 7, cy: 4 } }], ['ben', 'cy']); eq(a.list(i => ({ p: 10, q: 2 }[i])), [{ iid: 'p', target: 'ben', n: 7 }, { iid: 'p', target: 'cy', n: 3 }, { iid: 'q', target: 'cy', n: 1 }]); });
test('Only creatures that are exactly alike share a number', () => {
  const c = (iid, x = {}) => [iid, { iid, name: 'Goblin', ctrl: 'me', owner: 'me', zone: 'battlefield', type: 'Creature — Goblin', token: true, p: 1, t: 1, counters: {}, ...x }], v = { me: 'me', players: {}, combat: [], cards: Object.fromEntries([c('a'), c('b'), c('c', { counters: { '+1/+1': 1 } }), c('d', { commander: true }), c('e', { commander: true }), c('f')]) };
  eq(alike(v, ['a', 'b', 'c', 'd', 'e', 'f']).map(l => l.join('')).sort(), ['abf', 'c', 'd', 'e']);
});
