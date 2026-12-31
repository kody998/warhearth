// Trying a deck alone, the piles of the card view, and the screen you lay out yourself.
import './browser.js';
import test from 'node:test'; import assert from 'node:assert/strict';
import { createState, addPlayer, act, view } from '../shared/engine.js';
import { STARTERS } from './starters.js';
globalThis.document ??= { addEventListener() {}, querySelector: () => null }; globalThis.addEventListener ??= () => {}; globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { piles, lay, WAYS } = await import('../public/js/spread.js'), { odds } = await import('../public/js/practice.js'), { layout, named, LAYOUTS, PARTS } = await import('../public/js/tidy.js');
const alone = () => { const s = createState('SOLO'); addPlayer(s, 'me', { name: 'You' }); addPlayer(s, 'dummy', { name: 'Dummy', bot: true, dummy: true }); assert.ok(!act(s, 'me', { a: 'setDeck', deck: STARTERS[0] }).error); assert.ok(!act(s, 'me', { a: 'start' }).error); return s; };
test('alone at the table you go first, draw on turn one, and every turn is yours', () => {
  for (let i = 0; i < 12; i++) assert.deepEqual(alone().order, ['me', 'dummy']); const s = alone(); assert.equal(s.rolls, undefined); act(s, 'me', { a: 'keep', bottom: [] }); assert.equal(s.turn.n, 1); assert.equal(s.players.me.zones.hand.length, 8);
  for (let n = 2; n < 6; n++) { act(s, 'me', { a: 'move', iids: s.players.me.zones.hand.slice(7), to: 'graveyard' }); act(s, 'me', { a: 'nextTurn' }); if (s.turn.n < n) act(s, 'me', { a: 'nextTurn' }); assert.equal(s.turn.n, n); assert.equal(s.turn.active, 'me'); } assert.equal(s.players.dummy.zones.hand.length, 0); assert.equal(s.status, 'playing');
});
test('starting over deals a fresh game on the spot', () => {
  const s = alone(); act(s, 'me', { a: 'keep', bottom: [] }); act(s, 'me', { a: 'life', pid: 'dummy', d: -30 }); act(s, 'me', { a: 'nextTurn' }); assert.ok(!act(s, 'me', { a: 'toLobby' }).error); assert.ok(!act(s, 'me', { a: 'start' }).error);
  const v = view(s, 'me').view; assert.equal(v.players.dummy.life, 40); assert.equal(v.players.dummy.face, 'wiz:dummy'); assert.equal(s.players.me.zones.hand.length, 7); assert.equal(s.turn.n, 0);
});
test('two real players still skip the first draw', () => { const s = createState('TWO'); for (const i of ['a', 'b']) { addPlayer(s, i, { name: i }); act(s, i, { a: 'setDeck', deck: STARTERS[0] }); } act(s, 'a', { a: 'start' }); for (const i of s.order) act(s, i, { a: 'keep', bottom: [] }); assert.equal(s.players[s.turn.active].zones.hand.length, 7); });
test('the odds of the next card add up', () => { const l = STARTERS[0].cards.flatMap(c => Array(c.q).fill(c.def)), o = odds(l); assert.equal(o[0][0], 'Land'); assert.equal(o.reduce((n, x) => n + x[1], 0), l.length); assert.ok(Math.abs(o.reduce((n, x) => n + x[2], 0) - 1) < 1e-9); assert.deepEqual(odds([])[0], ['Land', 0, 0]); });
test('every card is in one pile, whichever way they are sorted, with the commander first', () => {
  for (const d of STARTERS) for (const w of Object.keys(WAYS)) { const p = piles(d.cards, w), all = p.flatMap(x => x.cards); assert.equal(all.length, d.cards.length, w); assert.equal(new Set(all).size, d.cards.length, w); assert.match(p[0].name, /^Commander/); assert.equal(p.reduce((n, x) => n + x.n, 0), d.cards.reduce((n, c) => n + c.q, 0)); for (const x of p.slice(1)) assert.ok(WAYS[w][2].includes(x.name), `${w}: ${x.name} has a place in the order`);
    for (const cols of [1, 2, 4]) { const l = lay(p, cols); assert.equal(l.length, cols); assert.equal(l.flat().flatMap(x => x.cards).length, d.cards.length); assert.ok(l.flat().every(x => x.cards.length <= 14)); } }
});
test('phones start on the clean screen, computers on the full one, and each keeps its own', () => {
  assert.equal(named(layout('phone', {}).off), 'clean'); assert.equal(named(layout('wide', {}).off), 'full'); const all = { phone: { off: ['steps', 'nonsense'], hand: 'l' }, wide: { off: [], hand: 'huge' } }; assert.deepEqual(layout('phone', all), { off: ['steps'], hand: 'l' }); assert.deepEqual(layout('wide', all), { off: [], hand: 'm' }); assert.equal(named(['steps']), '');
  for (const [, l] of Object.values(LAYOUTS)) for (const k of l) assert.ok(k in PARTS || ['calls', 'tips'].includes(k), k);
});
