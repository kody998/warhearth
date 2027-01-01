// The dice: every throw settles in the tray on the right number, and the roll for the first turn is fair and always ends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DICE, NUMBERS, FACES, NORMALS, TRAY, toss, tidy, fling, dress, turn, faceUp, headOf, rollOff, throwDie, rollTick } from '../shared/dice.js';
import { createState, addPlayer, act, view, rolling } from '../shared/engine.js';

const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const card = (i, type = 'Creature — Bear') => ({ id: 'c' + i, name: 'Card ' + i, cmc: 2, ci: [], faces: [{ name: 'Card ' + i, type, text: '', cost: '{2}', p: '2', t: '2' }] });
const deck = () => ({ name: 'Test', cards: [{ q: 1, def: card(0, 'Legendary Creature — Bear'), commander: true }, { q: 99, def: card(1) }] });
const table = n => { const s = createState('DICE'), ids = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n); for (const i of ids) { addPlayer(s, i, { name: i.toUpperCase(), bot: i !== 'a' }); act(s, i, { a: 'setDeck', deck: deck() }); act(s, i, { a: 'ready', v: true }); } return s; };

test('a real d20: opposite sides add up to 21', () => { FACES.forEach((_, i) => { const o = NORMALS.findIndex(n => n.every((x, k) => Math.abs(x + NORMALS[i][k]) < 1e-6)); assert.equal(NUMBERS[i] + NUMBERS[o], 21); }); assert.equal(new Set(DICE.map(d => d.id)).size, DICE.length); });
test('whatever the hand does, the die ends flat in the tray with the promised number on top, the right way up', () => {
  const wild = [[0, 9, 14, 999, -999, 999, 99, 99, 99, 1, 0, 0, 0], [9, 1, 9, 46, 0, 46, 0, 0, 0, 0, 0, 0, 1], [0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], [NaN, 'x', null, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]].map(tidy);
  for (let i = 0; i < 240; i++) { const v = wild[i] || toss(), n = 1 + i % 20, others = i % 3 ? [] : [[1, 1]], room = i % 4 ? TRAY : 3.95, r = fling(v, others, room), q = qmul(r.q, dress(r, n)), f = faceUp(q); assert.equal(NUMBERS[f], n); assert.ok(turn(q, NORMALS[f])[1] > .9999); assert.ok(turn(q, headOf(f))[2] < -.45, 'reads upright'); assert.ok(Math.hypot(...r.at) < room - .5, 'inside'); assert.ok(r.time < 4 && r.path.flat().every(Number.isFinite)); }
});
test('the same throw tumbles the same way on every screen', () => { const v = toss(); assert.deepEqual(fling(v), fling(JSON.parse(JSON.stringify(v)))); });
test('nobody has an edge in the roll for the first turn', () => {
  const O = ['a', 'b', 'c', 'd'], won = { a: 0, b: 0, c: 0, d: 0 }; for (let i = 0; i < 8000; i++) { const { rounds, winner } = rollOff(O); won[winner]++; let who = O; for (const r of rounds) { assert.deepEqual(Object.keys(r).sort(), [...who].sort()); const top = Math.max(...Object.values(r)); who = who.filter(p => r[p] === top); } assert.deepEqual(who, [winner]); } for (const n of Object.values(won)) assert.ok(n > 1800 && n < 2200, JSON.stringify(won));
  for (const w of O) assert.equal(rollOff(O, w).winner, w);
});
test('the first turn: everyone throws, ties throw again, the highest starts, and hands come after', () => {
  for (let g = 0; g < 40; g++) {
    const s = table(2 + g % 5), seen = []; let r = act(s, 'a', { a: 'start', roll: true }); assert.ok(!r.error); assert.equal(s.turn.n, 0); assert.equal(s.players.a.zones.hand.length, 0); assert.match(act(s, 'a', { a: 'keep' }).error, /rolls/); assert.equal(view(s, 'b').view.first.rounds, undefined);
    let t = Date.now(); act(s, 'a', { a: 'tray' }); for (let i = 0; s.first && i < 4000; i++, t += 250) { if (s.first.who.includes('a') && !s.first.got.a && !s.first.done && t >= (s.first.open || 0) && Date.now() >= (s.first.open || 0)) { const mine = view(s, 'a').view.first.mine; r = act(s, 'a', { a: 'throw', v: toss() }); assert.ok(!r.error, r.error); assert.equal(r.events[0].r, mine); seen.push(...r.events); } const ev = rolling(s, t); if (ev) seen.push(...ev); }
    assert.equal(s.first, null); const last = seen.filter(e => e.e === 'throw'), k = Math.max(...last.map(e => e.k)), end = last.filter(e => e.k === k), top = Math.max(...end.map(e => e.r)), win = end.filter(e => e.r === top); assert.equal(win.length, 1); assert.equal(seen.find(e => e.e === 'first').pid, win[0].pid); assert.equal(s.order[0], win[0].pid); assert.equal(s.players.a.zones.hand.length, 7);
    r = act(s, 'a', { a: 'keep' }); assert.ok(!r.error); assert.equal(s.turn.active, win[0].pid); assert.equal(s.turn.n, 1);
  }
});
test('somebody who never throws, or gives up, does not hold the table up', () => {
  const s = table(3); act(s, 'a', { a: 'start', roll: true }); let t = Date.now(); for (let i = 0; s.first && i < 2000; i++) rolling(s, t += 250); assert.equal(s.first, null); assert.ok(t - Date.now() < 4e5);
  const q = table(3); act(q, 'a', { a: 'start', roll: true }); act(q, 'a', { a: 'concede' }); t = Date.now(); for (let i = 0; q.first && i < 2000; i++) rolling(q, t += 250); assert.equal(q.first, null); assert.notEqual(q.turn.active, 'a'); assert.equal(q.turn.n, 1);
});
test('computer players who tie roll again by themselves, even when no screen is showing the dice', () => {
  const s = table(3); act(s, 'a', { a: 'start', roll: true }); Object.assign(s.first, { rounds: [{ a: 2, b: 9, c: 9 }, { b: 4, c: 17 }], winner: 'c', k: 0, who: ['a', 'b', 'c'] }); let t = Date.now(); const t0 = t; for (let i = 0; s.first && i < 2000; i++) rolling(s, t += 250); assert.equal(s.first, null); assert.equal(s.turn.active, 'c'); assert.ok(t - t0 < 12e4);
});
test('after a tie, a throw counts as soon as the screen has put the die back in your hand', () => {
  const src = readFileSync(new URL('../public/js/roller.js', import.meta.url), 'utf8'), hand = +src.match(/this\.s\.wait\(f\.k \? ([\d.]+) : /)[1] * 1000; assert.ok(hand >= 300);
  const s = table(2); act(s, 'a', { a: 'start', roll: true }); const [a, b] = s.order; Object.assign(s.first, { rounds: [{ [a]: 9, [b]: 9 }, { [a]: 4, [b]: 17 }], winner: b, k: 0, who: [a, b] }); let t = Date.now(); throwDie(s, a, toss(), [], t); throwDie(s, b, toss(), [], t); while (!s.first.k) rollTick(s, [], t += 200);
  const ev = []; assert.match(throwDie(s, a, toss(), ev, t + 50), /picked up/); assert.ok(!throwDie(s, a, toss(), ev, t + hand - 200)); assert.equal(ev[0].r, 4);
});
test('a die rolled by hand carries the throw, and a chosen die is seen by all', () => { const s = table(2); act(s, 'a', { a: 'start' }); act(s, 'a', { a: 'keep' }); const v = toss(), e = act(s, 'a', { a: 'roll', sides: 20, v }).events[0]; assert.equal(e.v.length, 1); assert.ok(e.v[0].every((x, i) => Math.abs(x - v[i]) < .003)); assert.ok(e.r[0] >= 1 && e.r[0] <= 20); act(s, 'a', { a: 'profile', die: 'storm' }); act(s, 'a', { a: 'profile', die: 'nonsense' }); assert.equal(view(s, 'b').view.players.a.die, 'storm'); });
