// Hundreds of the same token: one pile on the table, exact numbers underneath.
import test from 'node:test'; import assert from 'node:assert/strict';
import { createState, addPlayer, act, view } from '../shared/engine.js';
import { fold, foldEvents, unfold, members, thaw } from '../shared/pile.js';
import { tell } from '../shared/tell.js';

const card = (id, type, o = {}) => ({ id, name: o.name || id, cmc: 0, colors: ['R'], faces: [{ name: o.name || id, type, text: o.text || '', cost: '', p: o.p, t: o.t }] });
const GOB = card('goblin', 'Token Creature — Goblin', { name: 'Goblin', p: '1', t: '1' }), deck = { name: 'T', cards: [{ q: 1, commander: true, def: card('boss', 'Legendary Creature — Goblin', { p: '2', t: '2' }) }, { q: 99, def: card('rock', 'Basic Land — Mountain') }] };
// Two people at a free table, on their first turn, seeing it the way the game shows it: folded, and with their moves unfolded.
function table(guide = false) {
  const s = createState('T'), seen = {}; for (const i of ['a', 'b']) { addPlayer(s, i, { name: i === 'a' ? 'Umbra' : 'Ana' }); act(s, i, { a: 'setDeck', deck }); act(s, i, { a: 'ready', v: true }); } act(s, 'a', { a: 'settings', settings: { guide } }); act(s, 'a', { a: 'start' }); for (const i of s.order) act(s, i, { a: 'keep', bottom: [] }); s.settings.guide = guide; const me = s.turn.active, foe = s.order.find(i => i !== me);
  const look = i => fold(structuredClone(view(s, i).view), s.defs), go = (a, i = me) => { const was = seen[i] || look(i), old = structuredClone(was.view), r = act(s, i, unfold(a, was)); const now = seen[i] = look(i); r.told = r.events && foldEvents(r.events, was, now); if (r.told) { thaw(old, r.told); r.lines = tell(r.told, old, now.view, s.defs, i, {}).map(l => l.t); } return r; }; for (const i of s.order) seen[i] = look(i);
  const field = (i = me, who = me) => { const v = (seen[i] = look(i)).view; return v.players[who].zones.battlefield.map(k => v.cards[k]); }; return { s, me, foe, go, field, seen, look };
}
const goblins = n => ({ a: 'token', n, def: GOB }), sum = l => l.reduce((n, c) => n + (c.n || 1), 0);

test('a hundred tokens are one card with a number, and a few stay side by side', () => {
  const t = table(); t.go(goblins(6)); assert.equal(t.field().length, 6); const r = t.go(goblins(94)); assert.deepEqual(t.field().map(c => c.n), [100]); assert.equal(Object.values(t.s.cards).filter(c => c.token).length, 100);
  assert.ok(r.lines.some(l => /94 Goblin tokens/.test(l)), r.lines.join()); assert.equal(t.field(t.foe).at(0).n, 100, 'the other player sees the same pile'); assert.ok(JSON.stringify(t.look(t.me).view).length < 9000);
});
test('some of a pile can be tapped, and the rest stays as it was', () => {
  const t = table(); t.go(goblins(100)); const [p] = t.field(), r = t.go({ a: 'tap', iids: [p.iid], many: 30 }), l = t.field(); assert.deepEqual(l.map(c => [c.n, !!c.tapped]).sort(), [[30, true], [70, false]]); assert.equal(l.find(c => c.n === 70).iid, p.iid, 'the pile keeps its place'); assert.ok(r.told.some(e => e.e === 'pile'), 'the table is told that a pile came apart'); assert.ok(Math.abs(l[0].x - l[1].x) > .06 || Math.abs(l[0].y - l[1].y) > .1, 'and shows them beside each other');
  t.go({ a: 'untapAll' }); assert.deepEqual(t.field().map(c => c.n), [100]);
});
test('attackers and blockers are counted one by one', () => {
  const t = table(); t.go(goblins(100)); t.go(goblins(50), t.foe); for (const c of Object.values(t.s.cards)) c.sick = false; t.go({ a: 'phase', i: 4 }); const [p] = t.field(); t.go({ a: 'attack', list: [{ iid: p.iid, target: t.foe, many: 40 }] }); assert.equal(t.s.combat.length, 40); t.field(t.foe); const v = t.seen[t.foe].view; assert.deepEqual(v.combat.map(x => x.n), [40]);
  const mine = v.players[t.foe].zones.battlefield.map(i => v.cards[i]).find(c => c.n > 1); t.go({ a: 'block', iid: mine.iid, attacker: v.combat[0].iid, many: 15, each: true }, t.foe); assert.equal(t.s.combat.filter(x => x.blocks.length === 1).length, 15); assert.equal(new Set(t.s.combat.flatMap(x => x.blocks)).size, 15);
  t.go({ a: 'blocks' }, t.foe); const life = t.s.players[t.foe].life; t.go({ a: 'combatDamage' }); assert.equal(t.s.players[t.foe].life, life - 25);
});
test('a number is never more than the pile, and never less than one', () => {
  const t = table(); t.go(goblins(20)); const [p] = t.field(); assert.equal(members(t.seen[t.me], p.iid, 1e9).length, 20); assert.equal(members(t.seen[t.me], p.iid, -4).length, 1); t.go({ a: 'move', iids: [p.iid], to: 'graveyard', many: 'lots' }); assert.equal(sum(t.field()), 19); t.go({ a: 'move', iids: [t.field()[0].iid], to: 'graveyard', many: 1e6 }); assert.equal(sum(t.field()), 0);
});
test('a hundred of the same trigger wait as one, and go together', () => {
  const t = table(true); t.go({ a: 'token', n: 1, def: card('tremors', 'Enchantment', { name: 'Impact Tremors', text: 'Whenever a creature you control enters, Impact Tremors deals 1 damage to each opponent.' }) }); const r = t.go(goblins(100)); assert.equal(t.s.stack.length, 100); const v = t.look(t.me).view; assert.equal(v.stack.length, 1); assert.equal(v.cards[v.stack[0]].n, 100); assert.ok(r.lines.some(l => /100 times/.test(l)), r.lines.join());
  t.go({ a: 'resolve', iid: v.stack[0], all: true }); assert.equal(t.s.stack.length, 0); assert.equal(t.s.players[t.foe].life, -60); assert.ok(t.s.log.length < 40, 'one line in the log, not a hundred');
});
test('there is a limit, and it is said out loud', () => {
  const t = table(); assert.ok(!t.go(goblins(5000)).error); assert.equal(Object.values(t.s.cards).filter(c => c.token).length, 1000); t.go(goblins(1000)); t.go(goblins(1000)); assert.match(t.go(goblins(1)).error, /3,000/); assert.deepEqual(t.field().map(c => c.n), [3000]);
});
test('copies are made as many at a time as asked', () => {
  const t = table(); t.go(goblins(1)); const r = t.go({ a: 'copy', iid: t.field()[0].iid, n: 200 }); assert.ok(!r.error, r.error); assert.equal(sum(t.field()), 201); assert.ok(t.field().length <= 2);
});
test('a card with something on it, or your commander, never hides in a pile', () => {
  const t = table(); t.go(goblins(30)); const first = t.field()[0].iid; t.go({ a: 'token', n: 1, def: card('sword', 'Artifact — Equipment') }); const sword = t.field().find(c => c.def === 'sword'); t.go({ a: 'attach', iid: sword.iid, to: first }); const l = t.field(); assert.deepEqual(l.map(c => c.n || 1).sort((a, b) => a - b), [1, 1, 29]); const on = l.find(c => c.def === 'sword').att; assert.ok(l.some(c => c.iid === on && !c.n));
});
test('lands and creatures pile by their own numbers', () => {
  const t = table(); t.go({ a: 'token', n: 12, def: card('forest', 'Basic Land — Forest') }); assert.equal(t.field().length, 12); t.go({ a: 'token', n: 1, def: card('forest', 'Basic Land — Forest') }); assert.deepEqual(t.field().map(c => c.n), [13]);
});
test('a question with a hundred of the same answer offers it once', () => {
  const options = [...Array.from({ length: 100 }, () => ({ label: 'Goblin', def: 'g' })), { label: 'Dragon', def: 'd' }], v = { order: [], players: {}, cards: {}, stack: [], combat: [], ask: { request: { kind: 'choices', min: 0, max: 5, options } } }, q = fold(v).view.ask.request; assert.equal(q.options.length, 2); assert.equal(q.options[0].at.length, 100); assert.deepEqual(q.options[1].at, [100]); assert.equal(q.all, 101); assert.equal(fold({ ...v, ask: { request: { kind: 'manipulate', options } } }).view.ask.request.options.length, 101, 'the order of a library is never folded');
});
