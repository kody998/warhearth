// The power grade: what it reads on cards, what the official bracket rules say, and whether strong decks come out above weak ones.
import test, { before } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { gunzipSync } from 'node:zlib';
import { grade, read, combos, setCombos, setGameChangers, gameChangers, markOfficial, toFit, match, bandOf, opening } from '../shared/power.js';
import { createState, addPlayer, act, view } from '../shared/engine.js';
let box, decks; const deck = id => box.decks[id].cards.map(([c, q, k]) => ({ q, commander: !!k, def: box.cards[c] })), card = (name, type, text = '', cost = '', cmc = 0, o = {}) => ({ id: name, oid: name, name, cmc, ci: [], faces: [{ name, type, text, cost }], ...o });
const plus = (cards, l) => { const out = cards.map(c => ({ ...c })), basic = out.filter(c => /^Basic/.test(c.def.faces[0].type)).sort((a, b) => b.q - a.q)[0]; basic.q -= l.length; return [...out, ...l.map(def => ({ q: 1, def }))]; };
before(async () => { box = JSON.parse(gunzipSync(await readFile(new URL('../server/data/official.json.gz', import.meta.url)))); setCombos(JSON.parse(await readFile(new URL('../shared/combos.json', import.meta.url)))); decks = Object.keys(box.decks); });

test('cards are read for what they do', () => {
  const ring = read(card('Sol Ring', 'Artifact', '{T}: Add {C}{C}.', '{1}', 1)), elf = read(card('Llanowar Elves', 'Creature — Elf Druid', '{T}: Add {G}.', '{G}', 1)), tutor = read(card('Demonic Tutor', 'Sorcery', 'Search your library for a card, put that card into your hand, then shuffle.', '{1}{B}', 2)), walk = read(card('Time Warp', 'Sorcery', 'Target player takes an extra turn after this one.', '{3}{U}{U}', 5)), no = read(card('Counterspell', 'Instant', 'Counter target spell.', '{U}{U}', 2));
  assert.deepEqual([ring.make, ring.how], [2, 'rock']); assert.equal(elf.how, 'dork'); assert.ok(tutor.tutor && tutor.any && tutor.gc); assert.ok(walk.turn); assert.ok(no.counter && no.quick); assert.ok(read(card('Armageddon', 'Sorcery', 'Destroy all lands.', '{3}{W}', 4)).deny); assert.ok(read(card('Mana Vault', 'Artifact', '{T}: Add {C}{C}{C}.', '{1}', 1)).fast); assert.ok(!read(card('Forest', 'Basic Land — Forest')).make);
});
test('every official deck gets a grade in the range they are known for', () => {
  const l = decks.map(id => { const c = deck(id); markOfficial(c); return grade(c); }); assert.ok(l.every(Boolean)); const n = l.map(g => g.power).sort((a, b) => a - b); assert.ok(n[0] >= 2 && n.at(-1) <= 6, `${n[0]} to ${n.at(-1)}`); assert.ok(Math.abs(n[n.length >> 1] - 3) < .3); assert.ok(l.every(g => g.bracket <= 3)); assert.ok(l.every(g => Object.values(g.bars).every(b => b >= 1 && b <= 10)));
});
test('the official rules set the lowest bracket a deck fits', () => {
  const base = deck('ReignOfDragons_FDC'), gc = n => gameChangers().filter(x => !['Mana Vault', 'Chrome Mox'].includes(x)).slice(20, 20 + n).map(x => card(x, 'Sorcery', 'You gain 1 life.', '{4}{R}', 5)), at = l => grade(plus(base, l)); markOfficial(base);
  assert.equal(grade(base).floor, 2); assert.equal(at(gc(1)).floor, 3); assert.equal(at(gc(3)).floor, 3); assert.equal(at(gc(4)).floor, 4); assert.equal(at(gc(7)).floor, 5);
  assert.equal(at([card('Mana Vault', 'Artifact', '{T}: Add {C}{C}{C}.', '{1}', 1)]).floor, 4); const warp = n => card('Warp ' + n, 'Sorcery', 'Take an extra turn after this one.', '{3}{R}{R}', 5); assert.equal(at([warp(1)]).floor, 2); assert.equal(at([warp(1), warp(2)]).floor, 4); const geddon = at([card('Armageddon', 'Sorcery', 'Destroy all lands.', '{3}{W}', 4)]); assert.equal(geddon.floor, 5); assert.ok(geddon.plays < 4 && geddon.why[0].k === 'deny');
  assert.deepEqual(toFit(at(gc(5)), 3).map(r => [r.k, r.out]), [['gc', 2]]);
});
test('a two-card combo is found, counted, and put in the reasons', async () => {
  const j = JSON.parse(await readFile(new URL('../shared/combos.json', import.meta.url))), row = j.rows.find(r => r.length === 3 && r[0] >> 4 === 3 && j.does[r[0] & 15] === 'wins' && r[1] >= 0 && r[2] >= 0), two = [1, 2].map(i => card('Half ' + i, 'Artifact', '', '{3}', 3, { oid: j.cards.slice(row[i] * 8, row[i] * 8 + 8) + '-0000' })), base = deck('ReignOfDragons_FDC');
  assert.ok(!combos(plus(base, two.slice(0, 1))).some(x => x.cards.length === 2 && x.hard === 3)); const g = grade(plus(base, two)); assert.equal(g.floor, 4); assert.ok(g.two.some(x => x.cards.every(c => /^Half/.test(c.name)))); assert.ok(g.power > grade(base).power + .5);
});
test('stronger cards raise the grade, and grading is steady and quick', () => {
  const base = deck('ReignOfDragons_FDC'), a = grade(base), rocks = ['Mana Crypt', 'Mox Ruby', 'Jeweled Lotus', 'Sol Talisman'].map(n => card(n, 'Artifact', '{T}: Add {C}{C}.', '{1}', 1)), b = grade(plus(base, rocks)); assert.ok(b.power > a.power + .4 && b.bars.speed > a.bars.speed); assert.deepEqual(opening(base), opening(base.map(c => ({ ...c })))); assert.equal(grade(base), grade(base.map(c => ({ ...c }))), 'the same list is only graded once');
  const t = performance.now(); for (const id of decks.slice(0, 40)) grade(plus(deck(id), [card('Odd card', 'Artifact')])); assert.ok((performance.now() - t) / 40 < 60); assert.equal(grade(base.slice(0, 5)), null, 'too few cards to say anything');
});
test('tables compare decks, and a new list of Game Changers counts at once', () => {
  assert.equal(match([{ n: 3 }, { n: 3.9 }]).level, 'even'); assert.equal(match([{ n: 3 }, { n: 5.5 }, { n: 5 }]).level, 'near'); assert.equal(match([{ n: 3 }, { n: 9 }]).level, 'far'); assert.equal(match([{ n: 3 }, {}]), null); assert.deepEqual([4.4, 4.5, 6.5, 8.5].map(bandOf), [2, 3, 4, 5]);
  const was = gameChangers(), base = plus(deck('ReignOfDragons_FDC'), [card('Brand New Bomb', 'Sorcery', 'You win a little.', '{5}{R}', 6)]); assert.equal(grade(base).floor, 2); setGameChangers([...was, 'Brand New Bomb']); assert.equal(grade(base).floor, 3); setGameChangers(['only one']); assert.equal(gameChangers().length, was.length + 1, 'a broken list is ignored'); setGameChangers(was);
});
test('the lobby shows everyone each deck’s grade, worked out by the server', () => {
  const s = createState('ABCDE'); addPlayer(s, 'a', { name: 'Ana' }); addPlayer(s, 'b', { name: 'Bo' }); act(s, 'a', { a: 'setDeck', deck: { name: 'Dragons', cards: deck('ReignOfDragons_FDC'), power: { n: 1, b: 1 } } }); const p = view(s, 'b').view.players.a.deck.power; assert.ok(p.n > 2 && p.b >= 2);
});

test('what the scale says a bracket allows is what the grade goes by', async () => {
  const { room, toFit } = await import('../shared/power.js'); const g = { rules: [['gc', 4], ['fast', 4], ['two', 4], ['turn', 4], ['deny', 5]].map(([k, b]) => ({ k, b, list: Array(9).fill({}) })) };
  for (const b of [2, 3]) for (const r of toFit(g, b)) assert.equal(r.keep, room(r.k, b)); assert.deepEqual(['gc', 'fast', 'two', 'turn', 'deny'].map(k => room(k, 2)), [0, 0, 0, 1, 0]); assert.equal(room('gc', 3), 3); assert.equal(room('gc', 4), 6); assert.equal(room('fast', 4), 3); assert.equal(room('deny', 4), 0); assert.equal(room('deny', 5), Infinity);
});
