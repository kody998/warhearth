// What a card says about itself, on the table without the rules engine: size, cost, how it comes in, what it can counter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, addPlayer, act, view, numericPT } from '../shared/engine.js';
import { price4, whyNot, pay, recount } from '../shared/rules.js';
import { amount, arrival, counters, rebate, star, starless } from '../shared/count.js';
import { quickActions } from '../shared/cardtext.js';
import { badge } from '../shared/badge.js';

const card = (name, type, text = '', o = {}) => ({ id: 'x' + name.toLowerCase().replace(/[^a-z]+/g, ''), name, cmc: o.cmc ?? 0, ci: o.colors || [], colors: o.colors || [], kw: o.kw || [], faces: [{ name, type, text, cost: o.cost || '', p: o.p, t: o.t }], tokens: o.tokens, token: o.token });
const C = {
  island: card('Island', 'Basic Land — Island', '({T}: Add {U}.)'), forest: card('Forest', 'Basic Land — Forest', '({T}: Add {G}.)'),
  thopter: card('Thopter', 'Token Artifact Creature — Thopter', 'Flying', { p: '1', t: '1', kw: ['Flying'], token: true }),
  sai: card('Sai, Master Thopterist', 'Legendary Creature — Human Artificer', 'Whenever you cast an artifact spell, create a 1/1 colorless Thopter artifact creature token with flying.\n{1}{U}, Sacrifice two artifacts: Draw a card.', { p: '1', t: '4', cost: '{2}{U}', cmc: 3, colors: ['U'], tokens: ['xthopter'] }),
  stone: card('Mind Stone', 'Artifact', '{T}: Add {C}.\n{1}, {T}, Sacrifice this artifact: Draw a card.', { cost: '{2}', cmc: 2 }),
  negate: card('Negate', 'Instant', 'Counter target noncreature spell.', { cost: '{1}{U}', cmc: 2, colors: ['U'] }),
  pierce: card('Spell Pierce', 'Instant', 'Counter target noncreature spell unless its controller pays {2}.', { cost: '{U}', cmc: 1, colors: ['U'] }),
  swan: card('Swan Song', 'Instant', 'Counter target enchantment, instant, or sorcery spell. Its controller creates a 2/2 blue Bird creature token with flying.', { cost: '{U}', cmc: 1, colors: ['U'] }),
  stifle: card('Stifle', 'Instant', 'Counter target activated or triggered ability. (Mana abilities can’t be targeted.)', { cost: '{U}', cmc: 1, colors: ['U'] }),
  carnage: card('Carnage Tyrant', 'Creature — Dinosaur', 'This spell can’t be countered.\nTrample, hexproof', { p: '7', t: '6', cost: '{4}{G}{G}', cmc: 6, colors: ['G'] }),
  essence: card('Essence Scatter', 'Instant', 'Counter target creature spell.', { cost: '{1}{U}', cmc: 2, colors: ['U'] }),
  remote: card('Remote Isle', 'Land', 'This land enters tapped.\n{T}: Add {U}.\nCycling {2} ({2}, Discard this card: Draw a card.)'),
  slow: card('Deserted Beach', 'Land', 'This land enters tapped unless you control two or more other lands.\n{T}: Add {W} or {U}.'),
  fast: card('Seachrome Coast', 'Land', 'This land enters tapped unless you control two or fewer other lands.\n{T}: Add {W} or {U}.'),
  check: card('Glacial Fortress', 'Land', 'This land enters tapped unless you control a Plains or an Island.\n{T}: Add {W} or {U}.'),
  shock: card('Hallowed Fountain', 'Land — Plains Island', '({T}: Add {W} or {U}.)\nAs this land enters, you may pay 2 life. If you don’t, it enters tapped.'),
  bond: card('Sea of Clouds', 'Land', 'This land enters tapped unless you have two or more opponents.\n{T}: Add {W} or {U}.'),
  odd: card('Odd Land', 'Land', 'This land enters tapped unless a purple cow is watching.\n{T}: Add {C}.'),
  blind: card('Blind Obedience', 'Enchantment', 'Artifacts and creatures your opponents control enter tapped.', { cost: '{1}{W}', cmc: 2, colors: ['W'] }),
  star: card('Broodstar', 'Creature — Beast', 'Affinity for artifacts (This spell costs {1} less to cast for each artifact you control.)\nFlying\nBroodstar’s power and toughness are each equal to the number of artifacts you control.', { p: '*', t: '*', cost: '{8}{U}{U}', cmc: 10, colors: ['U'], kw: ['Flying', 'Affinity'] }),
  steel: card('Steel Overseer', 'Artifact Creature — Construct', '{T}: Put a +1/+1 counter on each artifact creature you control.', { p: '1', t: '1', cost: '{2}', cmc: 2 }),
  crawler: card('Scrawling Crawler', 'Artifact Creature — Phyrexian Construct', 'At the beginning of your upkeep, each player draws a card.\nWhenever an opponent draws a card, that player loses 1 life.', { p: '3', t: '2', cost: '{3}', cmc: 3 }),
  shimmer: card('Shimmer Myr', 'Artifact Creature — Myr', 'Flash\nYou may cast artifact spells as though they had flash.', { p: '2', t: '2', cost: '{3}', cmc: 3 }),
  goyf: card('Tarmogoyf', 'Creature — Lhurgoyf', 'Tarmogoyf’s power is equal to the number of card types among cards in all graveyards and its toughness is equal to that number plus 1.', { p: '*', t: '1+*', cost: '{1}{G}', cmc: 2, colors: ['G'] }),
  mystery: card('Mystery Beast', 'Creature — Beast', 'Mystery Beast’s power is equal to the number of colors of the sky.', { p: '*', t: '3', cost: '{G}', cmc: 1, colors: ['G'] }),
  plating: card('Cranial Plating', 'Artifact — Equipment', 'Equipped creature gets +1/+0 for each artifact you control.\nEquip {1}', { cost: '{2}', cmc: 2 }),
  ballista: card('Walking Ballista', 'Artifact Creature — Construct', 'This creature enters with X +1/+1 counters on it.', { p: '0', t: '0', cost: '{X}{X}', cmc: 0 }),
  vessel: card('Oil Vessel', 'Artifact', 'This artifact enters with X charge counters on it.', { cost: '{X}', cmc: 0 })
};
const deck = l => ({ name: 'T', cards: [...l.map(([q, k]) => ({ q, def: C[k] })), { q: 1, def: C.sai, commander: true }], tokens: [C.thopter] });
const go = (s, p, a) => { const r = act(s, p, a); assert.equal(r.error, undefined, JSON.stringify(a) + ' ' + r.error); return r; };
// A game in its first turns, with nothing in play and whatever the test asks for on the table or in hand.
function table(list, { lone = false, opp = [[80, 'forest']] } = {}) {
  const s = createState('T'); addPlayer(s, 'a', { name: 'Ana' }); addPlayer(s, 'b', { name: 'Ben', dummy: lone }); if (lone) s.solo = { n: 1 };
  go(s, 'a', { a: 'setDeck', deck: deck(list) }); go(s, 'b', { a: 'setDeck', deck: deck(opp) }); go(s, 'a', { a: 'start' });
  s.first = null; for (const p of Object.values(s.players)) { p.keep = true; p.todo = []; } s.turn = { n: 5, active: 'a', phase: 3 }; s.stack = [];
  const p = s.players.a, take = (k, pid = 'a') => Object.values(s.cards).find(c => c.def === C[k].id && c.owner === pid && ['library', 'hand', 'command'].includes(c.zone));
  const put = (k, zone, pid = 'a') => { const c = take(k, pid), z = s.players[pid].zones; assert.ok(c, k); z[c.zone].splice(z[c.zone].indexOf(c.iid), 1); c.zone = zone; c.sick = false; z[zone].push(c.iid); recount(s); return c; };
  for (const i of [...p.zones.hand]) { const c = s.cards[i]; p.zones.hand.splice(p.zones.hand.indexOf(i), 1); c.zone = 'library'; p.zones.library.push(i); }
  return { s, p, put, tokens: n => { go(s, 'a', { a: 'token', defId: 'xthopter', n }); const l = p.zones.battlefield.slice(-n).map(i => s.cards[i]); l.forEach(c => { c.sick = false; }); return l; } };
}
const top = s => s.cards[s.stack.at(-1)], calm = s => { while (s.stack.length) go(s, top(s).cast.by, { a: 'resolve', iid: top(s).iid, force: true }); };

test('Negate counters the spell it was aimed at, never the trigger above it', () => {
  const { s, p, put } = table([[1, 'stone'], [1, 'negate'], [60, 'island']]); put('sai', 'battlefield'); for (let i = 0; i < 4; i++) put('island', 'battlefield'); const stone = put('stone', 'hand'), no = put('negate', 'hand');
  go(s, 'a', { a: 'cast', iid: stone.iid }); assert.equal(s.stack.length, 2); assert.ok(top(s).ability, 'Sai’s trigger is on top');
  assert.match(whyNot(s, 'a', { a: 'cast', iid: no.iid, aim: s.stack[1] }), /can’t counter that/, 'a trigger is no target'); go(s, 'a', { a: 'cast', iid: no.iid }); assert.equal(no.cast.aim, stone.iid);
  assert.equal(p.zones.battlefield.filter(i => s.cards[i].tapped).length, 4, 'paid four in all'); calm(s);
  assert.equal(stone.zone, 'graveyard'); assert.equal(no.zone, 'graveyard'); assert.equal(p.zones.battlefield.filter(i => s.cards[i].def === 'xthopter').length, 1); assert.equal(p.todo.length, 0);
});
test('Negate is refused, unpaid, when only a trigger or a creature is there to counter', () => {
  const { s, p, put } = table([[1, 'stone'], [1, 'negate'], [1, 'crawler'], [60, 'island']]); put('sai', 'battlefield'); for (let i = 0; i < 9; i++) put('island', 'battlefield'); const st = put('stone', 'hand'), no = put('negate', 'hand'); go(s, 'a', { a: 'cast', iid: st.iid }); s.stack.shift(); st.zone = 'exile';
  const r = act(s, 'a', { a: 'cast', iid: no.iid }); assert.match(r.error, /can only counter a noncreature spell/); assert.equal(no.zone, 'hand'); assert.equal(p.zones.battlefield.filter(i => s.cards[i].tapped).length, 2);
  s.stack = []; const cr = put('crawler', 'hand'); go(s, 'a', { a: 'cast', iid: cr.iid }); assert.match(act(s, 'a', { a: 'cast', iid: no.iid }).error, /noncreature/);
});
test('every kind of counterspell knows its targets, and a spell that is gone is not swapped for another', () => {
  const { s, put } = table([[2, 'stone'], [1, 'negate'], [1, 'essence'], [1, 'stifle'], [1, 'swan'], [1, 'crawler'], [60, 'island']]); put('sai', 'battlefield'); for (let i = 0; i < 20; i++) put('island', 'battlefield');
  const cr = put('crawler', 'hand'), st = put('stone', 'hand'), H = k => counters(s, 'a', put(k, 'hand'), C[k].faces[0]).list.map(c => (c.ability ? 'ability' : s.defs[c.def].name));
  go(s, 'a', { a: 'cast', iid: cr.iid }); go(s, 'a', { a: 'cast', iid: st.iid, force: true }); const n = H('negate'); assert.deepEqual(n, ['Mind Stone']); assert.deepEqual(H('essence'), ['Scrawling Crawler']); assert.deepEqual(H('stifle'), ['ability', 'ability']); assert.deepEqual(H('swan'), []);
  const no = Object.values(s.cards).find(c => c.def === C.negate.id); go(s, 'a', { a: 'cast', iid: no.iid, aim: st.iid }); go(s, 'a', { a: 'counterSpell', iid: st.iid }); go(s, 'a', { a: 'resolve', iid: no.iid }); assert.equal(cr.zone, 'stack', 'the creature stays'); assert.ok(s.log.some(l => /nothing left to counter/.test(l.text)));
});
test('“unless its controller pays” asks that player, and nothing resolves before they answer', () => {
  for (const yes of [true, false]) {
    const { s, put } = table([[1, 'stone'], [60, 'island']], { opp: [[2, 'pierce'], [60, 'island']] }); for (let i = 0; i < 4; i++) put('island', 'battlefield'); put('island', 'battlefield', 'b'); const st = put('stone', 'hand'), no = put('pierce', 'hand', 'b');
    go(s, 'a', { a: 'cast', iid: st.iid }); go(s, 'b', { a: 'cast', iid: no.iid }); go(s, 'b', { a: 'resolve', iid: no.iid }); const t = s.players.a.todo[0]; assert.equal(t.toll, '{2}'); assert.match(act(s, 'a', { a: 'resolve', iid: st.iid }).error, /decides first/);
    go(s, 'a', { a: 'did', id: t.id, yes }); assert.equal(s.players.a.todo.length, 0); if (yes) { assert.equal(s.players.a.zones.battlefield.filter(i => s.cards[i].tapped).length, 4); go(s, 'a', { a: 'resolve', iid: st.iid }); } assert.equal(st.zone, yes ? 'battlefield' : 'graveyard');
  }
  const { s, put } = table([[1, 'stone'], [60, 'island']], { opp: [[1, 'pierce'], [60, 'island']] }); put('island', 'battlefield'); put('island', 'battlefield'); put('island', 'battlefield', 'b'); const st = put('stone', 'hand'), no = put('pierce', 'hand', 'b'); go(s, 'a', { a: 'cast', iid: st.iid }); go(s, 'b', { a: 'cast', iid: no.iid }); go(s, 'b', { a: 'resolve', iid: no.iid }); assert.equal(st.zone, 'graveyard', 'nobody asks a player who can’t pay');
});
test('a spell that can’t be countered isn’t', () => {
  const { s, put } = table([[1, 'carnage'], [60, 'forest']], { opp: [[1, 'essence'], [60, 'island']] }); for (let i = 0; i < 6; i++) put('forest', 'battlefield'); put('island', 'battlefield', 'b'); put('island', 'battlefield', 'b'); const big = put('carnage', 'hand'), no = put('essence', 'hand', 'b');
  go(s, 'a', { a: 'cast', iid: big.iid }); go(s, 'b', { a: 'cast', iid: no.iid }); go(s, 'b', { a: 'resolve', iid: no.iid }); assert.equal(big.zone, 'stack'); go(s, 'a', { a: 'resolve', iid: big.iid }); assert.equal(big.zone, 'battlefield');
});

test('lands come in the way they say: Remote Isle as the fourth land leaves three of four ready', () => {
  const { s, p, put } = table([[1, 'remote'], [60, 'island']]); for (let i = 0; i < 3; i++) put('island', 'battlefield'); const r = put('remote', 'hand'); go(s, 'a', { a: 'move', iids: [r.iid], to: 'battlefield' });
  assert.equal(r.tapped, true); const l = p.zones.battlefield.map(i => s.cards[i]); assert.equal(l.length, 4); assert.equal(l.filter(c => !c.tapped).length, 3); assert.equal(pay(s, 'a', '{9}').have, 3);
});
test('“enters tapped unless” is counted without the land itself', () => {
  const how = (k, lands, o) => { const { s, put } = table([[1, k], [40, 'island'], [30, 'forest']], o); for (const l of lands) put(l, 'battlefield'); const c = put(k, 'hand'); s.players.a.lands = 0; go(s, 'a', { a: 'move', iids: [c.iid], to: 'battlefield' }); return c.tapped; };
  assert.equal(how('slow', ['island']), true); assert.equal(how('slow', ['island', 'forest']), false); assert.equal(how('fast', ['island', 'forest']), false); assert.equal(how('fast', ['island', 'forest', 'forest']), true);
  assert.equal(how('check', ['forest', 'forest']), true); assert.equal(how('check', ['island']), false); assert.equal(how('bond', []), true, 'one opponent'); assert.equal(how('bond', [], { lone: true }), false, 'alone, as at a full table');
});
test('a land with a choice asks, and one that nobody can judge asks too', () => {
  for (const yes of [true, false]) { const { s, p, put } = table([[1, 'shock'], [60, 'island']]), c = put('shock', 'hand'), life = p.life; go(s, 'a', { a: 'move', iids: [c.iid], to: 'battlefield' }); assert.equal(c.tapped, true); assert.equal(p.todo[0].life, 2); go(s, 'a', { a: 'did', id: p.todo[0].id, yes }); assert.equal(c.tapped, !yes); assert.equal(p.life, life - (yes ? 2 : 0)); assert.equal(p.todo.length, 0); }
  const { s, p, put } = table([[1, 'odd'], [60, 'island']]), c = put('odd', 'hand'); go(s, 'a', { a: 'move', iids: [c.iid], to: 'battlefield' }); assert.equal(c.tapped, false); assert.match(p.todo[0].text, /purple cow/); go(s, 'a', { a: 'did', id: p.todo[0].id }); assert.equal(c.tapped, true);
});
test('another player’s card can make yours come in tapped, tokens too', () => {
  const { s, put, tokens } = table([[1, 'crawler'], [60, 'island']], { opp: [[1, 'blind'], [60, 'forest']] }); put('blind', 'battlefield', 'b'); for (let i = 0; i < 5; i++) put('island', 'battlefield'); assert.ok(tokens(3).every(c => c.tapped)); const c = put('crawler', 'hand'); go(s, 'a', { a: 'cast', iid: c.iid }); calm(s); assert.equal(c.tapped, true);
});
test('X counters are the kind the card names', () => {
  const { s, put } = table([[1, 'ballista'], [1, 'vessel'], [60, 'island']]); for (let i = 0; i < 9; i++) put('island', 'battlefield'); const b = put('ballista', 'hand'), v = put('vessel', 'hand'); go(s, 'a', { a: 'cast', iid: b.iid, x: 3 }); calm(s); go(s, 'a', { a: 'cast', iid: v.iid, x: 2 }); calm(s); assert.deepEqual(b.counters, { '+1/+1': 3 }); assert.deepEqual(v.counters, { charge: 2 }); assert.equal(b.zone, 'battlefield');
});

test('Broodstar with five artifacts costs {3}{U}{U} and is a 5/5, and grows with every one', () => {
  const { s, put, tokens } = table([[1, 'star'], [1, 'steel'], [60, 'island']]); tokens(4); put('steel', 'battlefield'); for (let i = 0; i < 5; i++) put('island', 'battlefield'); const b = put('star', 'hand'), q = price4(s, 'a', b, { a: 'cast' });
  assert.equal(q.cut, 5); assert.equal(q.loose, false); assert.equal(pay(s, 'a', q.cost, q).total, 5); go(s, 'a', { a: 'cast', iid: b.iid }); calm(s); assert.deepEqual(numericPT(s, b), { p: 5, t: 5 }); tokens(2); assert.deepEqual(numericPT(s, b), { p: 7, t: 7 });
  const V = view(s, 'a').view; assert.equal(badge({ ...V, defs: s.defs }, V.cards[b.iid], C.star.faces[0]).text, '7/7', 'the same number on the table');
  const poor = table([[1, 'star'], [60, 'island']]); for (let i = 0; i < 5; i++) poor.put('island', 'battlefield'); const c = poor.put('star', 'hand'); assert.match(whyNot(poor.s, 'a', { a: 'cast', iid: c.iid }), /costs \{8\}\{U\}\{U\}/);
});
test('nine artifacts: Sai, Crawler, two Thopters and Broodstar hit for fifteen', () => {
  const { s, put, tokens } = table([[1, 'star'], [1, 'crawler'], [6, 'stone'], [60, 'island']]); const sai = put('sai', 'battlefield'), cr = put('crawler', 'battlefield'), b = put('star', 'battlefield'), [x, y] = tokens(2); for (let i = 0; i < 6; i++) put('stone', 'battlefield');
  assert.equal(amount(s, 'a', b, 'artifacts you control'), 9); assert.deepEqual(numericPT(s, b), { p: 9, t: 9 }); s.turn.phase = 4; go(s, 'a', { a: 'attack', list: [sai, cr, x, y, b].map(c => ({ iid: c.iid, target: 'b' })) }); const was = s.players.b.life; go(s, 'b', { a: 'blocks' }); go(s, 'a', { a: 'combatDamage' }); assert.equal(was - s.players.b.life, 15);
});
test('Steel Overseer puts one counter on each of eight artifact creatures and asks for no target', () => {
  const { s, p, put, tokens } = table([[1, 'steel'], [1, 'crawler'], [1, 'shimmer'], [1, 'stone'], [60, 'island']]); const all = [...tokens(5), put('crawler', 'battlefield'), put('shimmer', 'battlefield'), put('steel', 'battlefield')], sai = put('sai', 'battlefield'), st = put('stone', 'battlefield'), o = all.at(-1);
  go(s, 'a', { a: 'activate', iid: o.iid, k: 0 }); calm(s); assert.equal(o.tapped, true); assert.equal(p.todo.length, 0); assert.ok(all.every(c => c.counters['+1/+1'] === 1)); assert.ok(!sai.counters['+1/+1'] && !st.counters['+1/+1']);
  const q = quickActions(C.steel)[0]; assert.equal(q.target, undefined); assert.equal(q.act.each, 'artifact creature you control'); assert.equal(quickActions(card('A', 'Instant', 'Put a +1/+1 counter on target creature.'))[0].target.kind, 'counter');
  assert.match(quickActions(card('B', 'Instant', 'Put two +1/+1 counters on each other creature you control.'))[0].label, /2 \+1\/\+1 counters/);
});
test('stars, boosts and prices that count are right, and ones that can’t be counted stay with the players', () => {
  const { s, put, tokens } = table([[1, 'goyf'], [1, 'mystery'], [1, 'plating'], [1, 'negate'], [1, 'stone'], [60, 'island']]); put('stone', 'graveyard'); put('negate', 'graveyard'); put('island', 'graveyard'); const g = put('goyf', 'battlefield'), m = put('mystery', 'battlefield'), e = put('plating', 'battlefield'), [t] = tokens(3); e.att = t.iid; go(s, 'a', { a: 'tap', iids: [m.iid] });
  assert.deepEqual(numericPT(s, g), { p: 3, t: 4 }); assert.equal(starless(s, g), false); assert.equal(starless(s, m), true); assert.deepEqual(star(s, m), { p: null, t: null }); assert.deepEqual(numericPT(s, t), { p: 5, t: 1 }, 'three Thopters and the Plating itself'); assert.equal(amount(s, 'a', g, 'creatures with flying you control'), 3); assert.equal(amount(s, 'a', g, 'the greatest power among creatures you control'), 5); assert.equal(amount(s, 'a', g, 'tapped creatures you control'), 1); assert.equal(amount(s, 'a', g, 'the number of artifacts you control plus the number of cards in your graveyard'), 7);
  assert.equal(rebate(s, 'a', g, { text: 'This spell costs {1} less to cast for each opinion.' }).sure, false); assert.deepEqual(rebate(s, 'a', g, { text: 'This spell costs {2} less to cast for each artifact you control.' }), { cut: 8, sure: true }); assert.deepEqual(rebate(s, 'a', g, { text: 'This spell costs {3} less to cast if you control a Wizard.' }), { cut: 0, sure: true });
  for (const x of ['basking lizards you control', 'colors of the sky', 'creatures with banding you control', 'enchanted creatures you control', 'creatures that died this turn']) assert.equal(amount(s, 'a', g, x), null, x);
  assert.equal(arrival(s, 'a', { ...g, face: 0 }, 0).tapped, false);
});
test('the log speaks to you in the second person', async () => {
  const { toYou } = await import('../shared/tell.js'); for (const [a, who, b] of [['casts Sol Ring', 'You', 'cast Sol Ring'], ['counters Mind Stone', 'You', 'counter Mind Stone'], ['searches their library', 'You', 'search your library'], ['copies Bear', 'You', 'copy Bear'], ['takes back: a move', 'You', 'take back: a move'], ['doesn’t block', 'You', 'don’t block'], ['goes first', 'You', 'go first'], ['mills 3 from their own library', 'You', 'mill 3 from your own library'], ['passes', 'You', 'pass'], ['left the table', 'You', 'left the table'], ['Sai triggers: Create a Thopter', 'Your', 'Sai triggers: Create a Thopter'], ['gains 3 life (43)', 'You', 'gain 3 life (43)']]) assert.deepEqual(toYou(a), [who, b]);
});
