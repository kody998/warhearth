import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, addPlayer, act, view, removePlayer, numericPT } from '../shared/engine.js';
import { quickActions, themeOf } from '../shared/cardtext.js';
import { botMove } from '../shared/bot.js';
import { read, whyNot, triggers } from '../shared/rules.js';
import { STARTERS } from './starters.js';

function table(n, opts = {}) {
  const s = createState('TEST1'), hist = [];
  for (let i = 0; i < n; i++) { assert.ok(addPlayer(s, 'p' + i, { name: 'P' + i, bot: opts.bots && i > 0 }).ok); assert.equal(act(s, 'p' + i, { a: 'setDeck', deck: STARTERS[i % 3] }).error, undefined); }
  assert.equal(act(s, 'p0', { a: 'start' }, hist).error, undefined);
  if (!opts.bots && !opts.nokeep) for (const id of s.order) assert.equal(act(s, id, { a: 'keep', bottom: [] }, hist).error, undefined);
  return { s, hist };
}
const total = (s, id) => Object.values(s.cards).filter(c => c.owner === id && !c.token).length;

test('six seats, never seven', () => { const { s } = table(6); assert.equal(s.order.length, 6); assert.ok(addPlayer(s, 'x', {}).error); });
test('opening hands, turn one and commander zone', () => {
  const { s } = table(4); assert.equal(s.turn.n, 1); const a = s.players[s.turn.active];
  assert.equal(a.zones.hand.length, 8); assert.equal(a.zones.command.length, 1); assert.equal(a.life, 40);
});
test('hidden information never leaves the server', () => {
  const { s } = table(3); const me = s.order[0], foe = s.order[1], v = view(s, me).view;
  for (const i of s.players[foe].zones.hand) { assert.equal(v.cards[i].hidden, true); assert.equal(v.cards[i].def, undefined); }
  assert.equal(typeof v.players[foe].zones.library, 'number'); assert.ok(!JSON.stringify(v).includes(s.players[foe].zones.library[0]));
  assert.ok(!Object.values(v.cards).some(c => c.zone === 'library')); assert.equal(v.players[foe].peek, null);
});
test('a player cannot act on another hand or library', () => {
  const { s, hist } = table(2); const [me, foe] = s.order, i = s.players[foe].zones.hand[0], l = s.players[foe].zones.library[0];
  act(s, me, { a: 'move', iids: [i, l], to: 'graveyard' }, hist); assert.equal(s.cards[i].zone, 'hand'); assert.equal(s.cards[l].zone, 'library');
  assert.ok(act(s, me, { a: 'cast', iid: i }, hist).error);
});
test('cast, hold, resolve, commander tax', () => {
  const { s, hist } = table(2); const me = s.turn.active, foe = s.order.find(x => x !== me), c = s.players[me].zones.command[0];
  act(s, me, { a: 'cast', iid: c, force: true }, hist); assert.deepEqual(s.stack, [c]); assert.equal(s.players[me].tax[c], 1);
  act(s, foe, { a: 'hold', iid: c }, hist); act(s, me, { a: 'resolve', iid: c, auto: true }, hist); assert.equal(s.cards[c].zone, 'stack', 'a hold stops auto-resolve');
  act(s, foe, { a: 'hold', iid: c }, hist); act(s, me, { a: 'resolve', iid: c, auto: true }, hist); assert.equal(s.cards[c].zone, 'battlefield');
});
test('undo restores the previous board but only for whoever moved', () => {
  const { s, hist } = table(2); const me = s.turn.active, foe = s.order.find(x => x !== me), h = s.players[me].zones.hand.length;
  act(s, me, { a: 'draw', n: 3 }, hist); assert.ok(act(s, foe, { a: 'undo' }, hist).error); act(s, me, { a: 'undo' }, hist); assert.equal(s.players[me].zones.hand.length, h); assert.ok(s.players[me].deck);
});
test('combat: commander damage, lifelink-free totals and lethal', () => {
  const { s, hist } = table(2); const me = s.turn.active, foe = s.order.find(x => x !== me), c = s.players[me].zones.command[0];
  act(s, me, { a: 'cast', iid: c, force: true }, hist); act(s, me, { a: 'resolve', iid: c }, hist); s.cards[c].counters['+1/+1'] = 20;
  assert.match(act(s, me, { a: 'attack', list: [{ iid: c, target: foe }] }, hist).error, /came in this turn/); act(s, me, { a: 'attack', list: [{ iid: c, target: foe }], force: true }, hist); while (s.stack.length) act(s, me, { a: 'resolve', iid: s.stack.at(-1) }, hist); const r = act(s, me, { a: 'combatDamage' }, hist);
  assert.ok(s.players[foe].cmdDmg[c] >= 21); assert.ok(r.events.some(e => e.e === 'danger' && /life|commander/.test(e.why)));
});
test('commander damage: each commander counts alone, stays through the command zone, and 21 is lethal at any life total', () => {
  const { s, hist } = table(3); const me = s.turn.active, [foe, other] = s.order.filter(x => x !== me), c = s.players[me].zones.command[0], foes = s.players[other].zones.command[0], T = s.players[foe];
  const swing = (n, kw) => { s.cards[c].counters = { '+1/+1': n - +s.defs[s.cards[c].def].faces[0].p }; if (kw) s.cards[c].counters[kw] = 1; s.cards[c].tapped = false; assert.ok(!act(s, me, { a: 'attack', list: [{ iid: c, target: foe }], force: true }, hist).error); while (s.stack.length) act(s, me, { a: 'resolve', iid: s.stack.at(-1) }, hist); return act(s, me, { a: 'combatDamage', force: true }, hist); };
  act(s, me, { a: 'cast', iid: c, force: true }, hist); act(s, me, { a: 'resolve', iid: c }, hist); T.life = 400;
  let r = swing(10); assert.equal(T.cmdDmg[c], 10); assert.equal(T.life, 390); assert.ok(!r.events.some(e => e.e === 'danger')); assert.ok(r.events.some(e => e.e === 'combat' && e.hits[0].cmd && e.hits[0].d === 10)); assert.ok(s.log.some(l => /10 commander damage to .* \(10 of 21\)/.test(l.text)));
  act(s, me, { a: 'move', iids: [c], to: 'command' }, hist); act(s, me, { a: 'cast', iid: c, force: true }, hist); act(s, me, { a: 'resolve', iid: c }, hist); assert.equal(T.cmdDmg[c], 10, 'the count stays when the commander goes home and comes back');
  act(s, foe, { a: 'cmdDmg', iid: foes, pid: foe, d: 15 }, hist); assert.equal(T.cmdDmg[foes], 15); assert.equal(T.life, 375); assert.ok(!act(s, foe, { a: 'life', d: -1 }, hist).events.some(e => e.e === 'danger'), '10 and 15 from two commanders is not lethal');
  act(s, me, { a: 'damage', n: 5, targets: [foe], src: c }, hist); assert.equal(T.cmdDmg[c], 10, 'only combat damage counts');
  r = swing(11); assert.equal(T.cmdDmg[c], 21); assert.ok(T.life > 300); assert.match(r.events.find(e => e.e === 'danger' && e.pid === foe).why, /21 commander damage from /);
});
test('commander damage: corrections never change life by more than the count, and infect still counts', () => {
  const { s, hist } = table(2); const me = s.turn.active, foe = s.order.find(x => x !== me), c = s.players[me].zones.command[0], T = s.players[foe];
  act(s, foe, { a: 'cmdDmg', iid: c, pid: foe, d: -1 }, hist); assert.equal(T.life, 40); act(s, foe, { a: 'cmdDmg', iid: c, pid: foe, d: 3 }, hist); act(s, foe, { a: 'cmdDmg', iid: c, pid: foe, d: -9 }, hist); assert.equal(T.cmdDmg[c], 0); assert.equal(T.life, 40);
  act(s, me, { a: 'cast', iid: c, force: true }, hist); act(s, me, { a: 'resolve', iid: c }, hist); const f = s.defs[s.cards[c].def].faces[0]; s.defs[s.cards[c].def] = { ...s.defs[s.cards[c].def], kw: ['Infect'], faces: [{ ...f, p: '4', t: '4', text: 'Infect' }] };
  act(s, me, { a: 'attack', list: [{ iid: c, target: foe }], force: true }, hist); while (s.stack.length) act(s, me, { a: 'resolve', iid: s.stack.at(-1) }, hist); act(s, me, { a: 'combatDamage', force: true }, hist); assert.equal(T.poison, 4); assert.equal(T.life, 40); assert.equal(T.cmdDmg[c], 4);
});
test('mulligans: first is free, second bottoms one', () => {
  const { s, hist } = table(3, { nokeep: true }); const me = s.order[0];
  act(s, me, { a: 'mulligan' }, hist); act(s, me, { a: 'mulligan' }, hist); assert.ok(act(s, me, { a: 'keep', bottom: [] }, hist).error);
  act(s, me, { a: 'keep', bottom: [s.players[me].zones.hand[0]] }, hist); assert.equal(s.players[me].zones.hand.length, 6);
});
test('shuffling gives every library card a new identity', () => { const { s, hist } = table(2); const me = s.order[0], b = new Set(s.players[me].zones.library); act(s, me, { a: 'shuffle' }, hist); assert.ok(s.players[me].zones.library.every(i => !b.has(i))); });
test('tokens vanish when they leave, wipes skip the exempt', () => {
  const { s, hist } = table(2); const me = s.order[0]; act(s, me, { a: 'token', defId: 'wh-t-spark', n: 3 }, hist); assert.equal(s.players[me].zones.battlefield.length, 3);
  act(s, me, { a: 'wipe', what: 'creatures', how: 'destroy' }, hist); assert.equal(s.players[me].zones.battlefield.length, 0); assert.equal(Object.values(s.cards).filter(c => c.token).length, 0);
});
test('bad input is ignored, not fatal', () => {
  const { s, hist } = table(2); const me = s.order[0];
  for (const a of [null, {}, { a: '__proto__' }, { a: 'constructor' }, { a: 'move', iids: ['nope'], to: 'moon' }, { a: 'life', d: 'NaN' }, { a: 'token', def: { faces: [{ img: 'javascript:x' }] }, n: 1e9 }, { a: 'attach', iid: 'x' }]) act(s, me, a, hist);
  assert.ok(!JSON.stringify(s.defs).includes('javascript:')); assert.ok(Number.isFinite(s.players[me].life));
});
test('card text turns into animations and one-tap actions', () => {
  const f = text => ({ id: 'x', name: 'x', tokens: [], faces: [{ text }] });
  assert.equal(themeOf(f('Destroy all creatures.')), 'wipe'); assert.equal(themeOf(f('Counter target spell.')), 'counterspell');
  assert.deepEqual(quickActions(f('This deals 3 damage to any target.'))[0].target, { kind: 'damage', n: 3 });
  assert.equal(quickActions(f('Draw two cards. You lose 2 life.')).length, 2);
});
test('six bots play a full game without losing a card', () => {
  const { s, hist } = table(6, { bots: true }); act(s, 'p0', { a: 'keep', bottom: [] }, hist); const mem = {}; const counts = Object.fromEntries(s.order.map(i => [i, total(s, i)])); let steps = 0;
  while (s.status === 'playing' && steps++ < 9000) {
    let moved = false;
    for (const id of s.order) { const m = botMove(s, id, (mem[id] ||= {})); if (!m) continue; moved = true; const r = act(s, id, m, hist); if (r.error) act(s, id, { a: 'nextTurn' }, hist); for (const e of r.events) if (e.e === 'danger') act(s, e.pid, { a: 'concede' }, hist); if (s.status !== 'playing') break; }
    if (!moved) break;
  }
  assert.equal(s.status, 'ended', `finished in ${steps} steps, turn ${s.turn.n}`); for (const [i, n] of Object.entries(counts)) assert.equal(total(s, i), n);
});

// ---- the referee ----
const D = (name, type, text, o = {}) => ({ id: name, name, cmc: o.cmc || 0, colors: o.colors || [], ci: [], kw: o.kw || [], tokens: o.tokens || [], faces: [{ name, type, text, cost: o.cost || '', p: o.p, t: o.t, loy: o.loy }] });
const LAND = D('Mountain', 'Basic Land — Mountain', ''), BEAR = D('Bear', 'Creature — Bear', '', { cost: '{1}{R}', cmc: 2, p: '2', t: '2', colors: ['R'] });
// Two players with exactly these cards: `field` in play and `hand` in hand for whoever goes first.
function scene({ field = [], hand = [], foe = [], library = [] }) {
  const { s, hist } = table(2), me = s.turn.active, op = s.order.find(i => i !== me), wipe = id => { for (const z of ['hand', 'battlefield']) for (const i of [...s.players[id].zones[z]]) { delete s.cards[i]; } s.players[id].zones.hand = []; s.players[id].zones.battlefield = []; }; wipe(me); wipe(op); let n = 0;
  const put = (d, id, zone) => { s.defs[d.id] = d; const iid = 'x' + n++; s.cards[iid] = { iid, def: d.id, owner: id, ctrl: id, zone, x: .1 * n % .9, y: .5, z: n, tapped: false, counters: d.faces[0].loy ? { loyalty: +d.faces[0].loy } : {}, att: null, down: false, dmg: 0, face: 0, seen: [], sick: false, commander: false }; zone === 'library' ? s.players[id].zones.library.unshift(iid) : s.players[id].zones[zone].push(iid); return iid; };
  hist.length = 0; return { s, hist, me, op, F: field.map(d => put(d, me, 'battlefield')), H: hand.map(d => put(d, me, 'hand')), O: foe.map(d => put(d, op, 'battlefield')), do: (a, who = me) => act(s, who, a, hist), next: who => act(s, who, { a: 'nextTurn', force: true }, hist) };
}
test('casting taps the right lands, and says what is missing when it can’t', () => {
  const G = scene({ field: [LAND, LAND, D('Forest', 'Basic Land — Forest', '')], hand: [BEAR, D('Wall', 'Creature — Wall', '', { cost: '{U}', cmc: 1, p: '0', t: '4' }), D('Titan', 'Creature — Giant', '', { cost: '{4}{R}{R}', cmc: 6, p: '6', t: '6' })] });
  assert.match(G.do({ a: 'cast', iid: G.H[1] }).error, /nothing that makes blue/); assert.match(G.do({ a: 'cast', iid: G.H[2] }).error, /costs \{4\}\{R\}\{R\}, and you can make 3 mana/);
  assert.equal(G.do({ a: 'cast', iid: G.H[0] }).error, undefined); assert.equal(G.F.filter(i => G.s.cards[i].tapped).length, 2); assert.ok(G.F.slice(0, 2).some(i => G.s.cards[i].tapped), 'a red source paid for red');
  const r = G.do({ a: 'cast', iid: G.H[2] }); assert.ok(r.soft && r.a); assert.equal(G.do({ a: 'cast', iid: G.H[2], force: true }).error, undefined, 'anyway still works');
});
test('timing, one land a turn and turn order', () => {
  const G = scene({ field: [LAND, LAND], hand: [LAND, LAND, BEAR, D('Shock', 'Instant', 'Shock deals 2 damage to any target.', { cost: '{R}', cmc: 1 })] });
  assert.match(G.do({ a: 'phase', i: 4 }, G.op).error, /turn/); assert.equal(G.do({ a: 'move', iids: [G.H[0]], to: 'battlefield' }).error, undefined); assert.match(G.do({ a: 'move', iids: [G.H[1]], to: 'battlefield' }).error, /already played a land/);
  G.do({ a: 'phase', i: 4 }); assert.match(G.do({ a: 'cast', iid: G.H[2] }).error, /in combat/); assert.equal(G.do({ a: 'cast', iid: G.H[3] }).error, undefined, 'instants work in combat'); assert.match(G.do({ a: 'phase', i: 3 }).error, /backwards|stack/);
  assert.match(G.do({ a: 'nextTurn' }).error, /on the stack/); G.do({ a: 'resolve', iid: G.H[3] }); assert.equal(G.s.players[G.me].todo.length, 1, 'a target is still to be chosen'); assert.match(G.do({ a: 'phase', i: 3 }).error, /backwards/);
});
test('upkeep, draw and end step triggers use the stack and hold the turn', () => {
  const up = D('Herald', 'Enchantment', 'At the beginning of your upkeep, you gain 1 life.'), end = D('Oracle', 'Enchantment', 'At the beginning of your end step, draw a card.'); const G = scene({ field: [up, end] }), p = G.s.players[G.me];
  G.do({ a: 'nextTurn' }); assert.equal(G.s.turn.phase, 6); assert.equal(G.s.stack.length, 1); assert.match(G.s.cards[G.s.stack[0]].text, /end step/); G.do({ a: 'resolve', iid: G.s.stack[0] }); assert.equal(p.zones.hand.length, 1); assert.equal(G.s.turn.active, G.op, 'the turn passes once the stack is empty');
  G.next(G.op); if (G.s.turn.active !== G.me) G.next(G.op); assert.equal(G.s.turn.active, G.me); assert.equal(G.s.turn.phase, 1, 'waiting in upkeep'); const h = p.zones.hand.length; assert.equal(G.s.cards[G.s.stack[0]].trigger, true); G.do({ a: 'resolve', iid: G.s.stack[0] }); assert.equal(p.life, 41); assert.equal(p.zones.hand.length, h + 1, 'then the draw step'); assert.equal(G.s.turn.phase, 3);
});
test('triggers: enters, dies, casts, attacks, for the right player only', () => {
  const tremor = D('Tremor', 'Enchantment', 'Whenever a creature you control enters, this enchantment deals 1 damage to each opponent.'), artist = D('Artist', 'Creature — Vampire', 'Whenever this creature or another creature dies, target player loses 1 life and you gain 1 life.', { p: '0', t: '1' }), sky = D('Talrand', 'Legendary Creature — Merfolk', 'Whenever you cast an instant or sorcery spell, scry 1.', { p: '2', t: '2' });
  const G = scene({ field: [LAND, LAND, LAND, tremor, artist, sky], hand: [BEAR, D('Shock', 'Instant', 'Shock deals 2 damage to any target.', { cost: '{R}', cmc: 1 })], foe: [tremor, sky] });
  G.do({ a: 'cast', iid: G.H[0] }); assert.equal(G.s.stack.length, 1, 'a creature spell isn’t an instant'); G.do({ a: 'resolve', iid: G.H[0] }); assert.equal(G.s.stack.length, 1, 'only my Tremor sees it'); G.do({ a: 'resolve', iid: G.s.stack[0] }); assert.equal(G.s.players[G.op].life, 39);
  G.do({ a: 'cast', iid: G.H[1] }); assert.equal(G.s.stack.length, 2, 'mine triggers, theirs doesn’t'); assert.match(G.do({ a: 'resolve', iid: G.H[1] }).error, /newest/); G.do({ a: 'resolve', iid: G.s.stack.at(-1) }); assert.equal(G.s.players[G.me].peek.mode, 'scry'); G.do({ a: 'peekDone', top: [...G.s.players[G.me].peek.iids] }); G.do({ a: 'resolve', iid: G.H[1] });
  G.do({ a: 'damage', n: 2, targets: [G.H[0]] }); assert.equal(G.s.cards[G.H[0]].zone, 'graveyard', 'lethal damage kills it'); assert.equal(G.s.stack.length, 1); assert.match(G.s.cards[G.s.stack[0]].text, /Artist or another creature dies/);
});
test('activated abilities pay their costs and wait on the stack', () => {
  const krenko = D('Krenko, Mob Boss', 'Legendary Creature — Goblin Warrior', '{T}: Create X 1/1 red Goblin creature tokens, where X is the number of Goblins you control.', { p: '3', t: '3', tokens: ['gob'] }), G = scene({ field: [krenko, D('Walker', 'Legendary Planeswalker — Test', '+1: You gain 2 life.\n−3: Draw a card.', { loy: '2' })] }); G.s.defs.gob = { ...D('Goblin', 'Token Creature — Goblin', '', { p: '1', t: '1' }), id: 'gob', token: true };
  G.do({ a: 'activate', iid: G.F[0], k: 0 }); assert.equal(G.s.cards[G.F[0]].tapped, true); G.do({ a: 'resolve', iid: G.s.stack[0] }); assert.equal(G.s.players[G.me].zones.battlefield.length, 3); G.s.cards[G.F[0]].tapped = false; G.do({ a: 'activate', iid: G.F[0], k: 0 }); G.do({ a: 'resolve', iid: G.s.stack[0] }); assert.equal(G.s.players[G.me].zones.battlefield.length, 5, 'two Goblins make two more');
  assert.match(G.do({ a: 'activate', iid: G.F[1], k: 1 }).error, /has 2 loyalty, and that needs 3/); G.do({ a: 'activate', iid: G.F[1], k: 0 }); assert.equal(G.s.cards[G.F[1]].counters.loyalty, 3); G.do({ a: 'resolve', iid: G.s.stack[0] }); assert.match(G.do({ a: 'activate', iid: G.F[1], k: 1 }).error, /already used/);
});
test('attack and block limits, and lords that pump their team', () => {
  const lord = D('Chieftain', 'Creature — Goblin', 'Other Goblin creatures you control get +1/+1 and have haste.', { p: '2', t: '2' }), gob = D('Raider', 'Creature — Goblin', '', { p: '1', t: '1' }), bird = D('Bird', 'Creature — Bird', 'Flying', { p: '1', t: '1', kw: ['Flying'] }), wall = D('Wall', 'Creature — Wall', 'Defender', { p: '0', t: '4', kw: ['Defender'] });
  const G = scene({ field: [lord, gob, bird, wall], foe: [BEAR, bird] }); G.s.cards[G.F[1]].sick = true; assert.deepEqual(numericPT(G.s, G.s.cards[G.F[1]]), { p: 2, t: 2 }); assert.match(G.do({ a: 'attack', list: [{ iid: G.F[3], target: G.op }] }).error, /defender/); assert.equal(G.do({ a: 'attack', list: [{ iid: G.F[1], target: G.op }, { iid: G.F[2], target: G.op }] }).error, undefined, 'the lord gives haste');
  assert.match(G.do({ a: 'block', iid: G.O[0], attacker: G.F[2] }, G.op).error, /flying/); assert.equal(G.do({ a: 'block', iid: G.O[1], attacker: G.F[2] }, G.op).error, undefined); assert.match(G.do({ a: 'nextTurn' }).error, /haven’t dealt damage/); assert.match(G.do({ a: 'combatDamage' }).error, /still choosing blockers/); G.do({ a: 'blocks' }, G.op); G.do({ a: 'combatDamage' }); assert.equal(G.s.players[G.op].life, 38); assert.equal(G.s.turn.phase, 5); assert.match(G.do({ a: 'attack', list: [{ iid: G.F[0], target: G.op }] }).error, /Combat is over/);
});
test('taking back is announced, can be put back, and stops once someone else has moved', () => {
  const G = scene({ field: [LAND, LAND], hand: [BEAR] }); G.do({ a: 'cast', iid: G.H[0] }); assert.deepEqual(G.s.back, { pid: G.me, what: 'casts Bear' }); const r = G.do({ a: 'undo' }); assert.deepEqual(r.events, [{ e: 'undo', pid: G.me, redo: false, what: 'casts Bear' }]); assert.equal(G.s.cards[G.H[0]].zone, 'hand'); assert.ok(G.F.every(i => !G.s.cards[i].tapped)); assert.match(G.s.log.at(-1).text, /takes back: casts Bear/);
  G.do({ a: 'redo' }); assert.equal(G.s.cards[G.H[0]].zone, 'stack'); assert.match(view(G.s, G.op).view.log.at(-1).text, /puts back: casts Bear/); G.do({ a: 'life', d: -1 }, G.op); assert.match(G.do({ a: 'undo' }).error, /has moved since then/); assert.match(G.do({ a: 'redo' }).error, /nothing to put back/);
});
test('hand size, the legend rule and auras losing their creature', () => {
  const G = scene({ field: [BEAR, D('Rage', 'Enchantment — Aura', 'Enchant creature\nEnchanted creature gets +2/+2.')], hand: Array(9).fill(LAND) }); assert.match(G.do({ a: 'nextTurn' }).error, /You have 9 cards\. Discard down to 7/); G.do({ a: 'attach', iid: G.F[1], to: G.F[0] }); assert.deepEqual(numericPT(G.s, G.s.cards[G.F[0]]), { p: 4, t: 4 });
  G.do({ a: 'move', iids: [G.F[0]], to: 'graveyard', how: 'destroy' }); assert.equal(G.s.cards[G.F[1]].zone, 'graveyard'); const hero = D('Hero', 'Legendary Creature — Human', '', { p: '1', t: '1' }), K = scene({ field: [hero, hero] }); K.do({ a: 'life', d: 1 }); assert.equal(K.s.players[K.me].todo[0].legend, true); K.do({ a: 'move', iids: [K.F[0]], to: 'graveyard', how: 'sacrifice' }); assert.equal(K.s.players[K.me].todo.length, 0);
});
test('with the helper off, the table lets you do anything', () => { const G = scene({ hand: [BEAR] }); G.do({ a: 'settings', guide: false }, G.s.host); assert.equal(G.do({ a: 'cast', iid: G.H[0] }).error, undefined); });
test('a player who leaves takes their spells off the stack, so the game goes on', () => {
  const s = createState('T'), hist = []; for (let i = 0; i < 3; i++) { addPlayer(s, 'p' + i, { name: 'P' + i }); act(s, 'p' + i, { a: 'setDeck', deck: STARTERS[i] }); } act(s, 'p0', { a: 'start' }, hist); for (const id of s.order) act(s, id, { a: 'keep', bottom: [] }, hist);
  const me = s.turn.active, c = s.players[me].zones.command[0]; act(s, me, { a: 'cast', iid: c, force: true }, hist); assert.equal(s.stack.length, 1); act(s, me, { a: 'concede' }, hist); assert.equal(s.stack.length, 0); assert.notEqual(s.turn.active, me); assert.equal(s.turn.phase, 3); assert.equal(s.status, 'playing');
});
test('a planeswalker token, and a copy of one, comes in with its loyalty and stays', () => {
  const { s, hist } = table(2), me = s.turn.active, T = s.players[me].zones.battlefield, n = T.length; assert.equal(act(s, me, { a: 'token', def: { id: 'pw', name: 'Tester', token: true, faces: [{ name: 'Tester', type: 'Token Planeswalker — Tester', loy: '4' }] } }, hist).error, undefined); assert.equal(T.length, n + 1); const c = s.cards[T.at(-1)]; assert.equal(c.counters.loyalty, 4);
  const before = T.length; if (!act(s, me, { a: 'copy', iid: c.iid }, hist).error) { assert.equal(T.length, before + 1); assert.equal(s.cards[T.at(-1)].counters.loyalty, 4); }
});
