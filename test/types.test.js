import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TYPES, LEVELS, typeOf, typesOf, fromTags, trail } from '../shared/types.js';
import { bandOf } from '../shared/power.js';
import { initCards, ship, resolveCards } from '../server/cards.js';
import { initPrecons, bundled, precon } from '../server/precons.js';

test('every type has its own name, id and tag', () => { for (const k of ['id', 'name', 'tag']) assert.equal(new Set(TYPES.map(t => t[k].toLowerCase())).size, TYPES.length, k); assert.equal(typeOf('nope'), null); assert.ok(typeOf('dragon').herd); });
test('owners’ tags become types, creatures first', () => { assert.deepEqual(fromTags(['Tokens', { name: 'vampires' }, 'Rule Zero', 'Tokens']), ['vampire', 'tokens']); assert.deepEqual(fromTags(null), []); });
test('the power buttons match the numbers on the gems', () => { const near = n => LEVELS.find(([b]) => b === bandOf(n))[1].split('–').map(Number); for (let n = 10; n <= 100; n++) { const x = n / 10, [a, b] = near(x), shown = Math.floor(x + .5); assert.ok(shown >= a && shown <= b, `${x} is shown as ${shown}, not in ${a}–${b}`); } });
test('a search looks in the likeliest brackets first and everywhere last', () => { assert.deepEqual(trail([]), ['']); assert.deepEqual(trail([3]), ['3', '4', '']); assert.deepEqual(trail([4]), ['4', '']); assert.deepEqual(trail([2, 5]), ['2', '5', '4', '']); });
test('official decks are read right from their cards', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'wh-')), box = await bundled(); ship(box.cards); await Promise.all([initCards(dir), initPrecons(dir, box)]); const of = async name => { const id = Object.entries(box.decks).find(([, d]) => d.name === name)[0], { cards } = await precon(id), defs = await resolveCards(cards); return typesOf(cards.map((c, i) => ({ ...c, def: defs[i] })).filter(c => c.def)); };
  for (const [name, ...want] of [['Reign of Dragons', 'dragon'], ['Undead Unleashed', 'zombie', 'sac'], ['Vampiric Bloodline', 'vampire'], ['Merciless Rage', 'discard'], ['Buckle Up', 'vehicles', 'artifacts'], ['Faceless Menace', 'hidden'], ['Corrupting Influence', 'poison'], ['Planeswalker Party', 'walkers'], ['Land\'s Wrath', 'lands'], ['Call for Backup', 'counters'], ['Elven Empire', 'elf'], ['Prismari Performance', 'spells']]) { const got = await of(name); for (const t of want) assert.ok(got.includes(t), `${name} should be ${t}, not ${got}`); }
  assert.ok(!(await of('Buckle Up')).some(t => typeOf(t).herd)); await rm(dir, { recursive: true, force: true });
});
test('searching passes the filters on, and grades are kept until the deck changes', async () => {
  const real = globalThis.fetch, dir = await mkdtemp(join(tmpdir(), 'wh-')), asked = [], day = n => new Date(Date.now() + n * 864e5).toISOString(); let full = false, changed = day(-3);
  const card = (name, q, cat) => ({ quantity: q, categories: [cat], card: { uid: name, oracleCard: { uid: 'o' + name, name, cmc: 2, colorIdentity: ['Red'], superTypes: [], types: ['Creature'], subTypes: [], text: '', manaCost: '{1}{R}' } } });
  globalThis.fetch = async u => { asked.push(String(u)); if (full) return new Response('', { status: 429, headers: { 'retry-after': '60' } }); return Response.json(/v3/.test(u) ? { next: null, results: [{ id: 7, name: 'Seven', size: 100, viewCount: 5, tags: ['Dragons', 'Big Mana'], updatedAt: changed, colors: { R: 9 }, owner: { username: 'x' } }] } : { name: 'Seven', categories: [], cards: [card('Boss', 1, 'Commander'), card('Other', 99, 'Creature')] }); };
  try {
    await writeFile(join(dir, 'decks.json'), JSON.stringify({ 5: { t: Date.now() - 864e5, who: [{ id: 'a', name: 'A' }], power: { n: 5, b: 3 } }, 6: { t: Date.now() - 99 * 864e5, who: [], power: null } })); const { discover, leaders, initLeaders, resting } = await import('../server/imports.js'); await initLeaders(dir);
    const r = await discover({ commander: 'Boss', type: 'dragon', bracket: '4', page: 2 }), q = new URL(asked[0]).searchParams; assert.deepEqual([q.get('commanderName'), q.get('deckTagName'), q.get('edhBracket'), q.get('page')], ['Boss', 'Dragons', '4', '2']); assert.deepEqual(r.decks[0].types, ['dragon', 'mana']);
    await discover({ type: 'constructor', bracket: '9&x=1' }); const p = new URL(asked[1]).searchParams; assert.ok(!p.has('deckTagName') && !p.has('edhBracket')); asked.length = 0;
    assert.equal((await leaders(['5']))[0].power.n, 5); assert.equal(asked.length, 0, 'a saved grade needs no question'); const [x, y] = await leaders(['7', '7']); assert.equal(x.who[0].name, 'Boss'); assert.ok(x.power.n >= 1); assert.equal(y, x); await leaders(['7']); assert.equal(asked.length, 1);
    changed = day(1); await discover({}); await leaders(['7']); assert.equal(asked.length, 3, 'a changed deck is graded again');
    full = true; assert.deepEqual(await leaders(['8']), [null]); assert.ok(resting()); const n = asked.length; assert.deepEqual(await leaders(['9']), [null]); assert.equal(asked.length, n, 'no more questions while it rests'); await assert.rejects(discover({}), /Try again in a minute/); assert.equal((await leaders(['5']))[0].power.n, 5);
  } finally { globalThis.fetch = real; await rm(dir, { recursive: true, force: true }); }
});
