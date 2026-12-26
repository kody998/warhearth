// The rules side of the table, without starting the engine: names, layout, wording and what each player may see.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Names } from '../server/rules/names.js';
import { arrange } from '../shared/layout.js';
import { deckText, engineName, loadNames, unknownCards } from '../server/rules/table.js';
import { Mirror } from '../server/rules/mirror.js';
import { friendly } from '../server/rooms.js';
import { PREFS } from '../server/rules/engine.js';
const def = (id, name, o = {}) => ({ id, name, layout: 'normal', faces: name.split(' // ').map(n => ({ name: n, type: 'Creature' })), ...o });

test('decks go to the engine by the names it knows', () => {
  assert.equal(engineName(def('1', 'Fire // Ice', { layout: 'split' })), 'Fire // Ice'); assert.equal(engineName(def('2', 'Delver of Secrets // Insectile Aberration', { layout: 'transform' })), 'Delver of Secrets');
  const t = deckText({ cards: [{ q: 1, commander: true, def: def('a', 'Isamaru, Hound of Konda') }, { q: 99, def: def('b', 'Plains') }] }, 'Dogs'); assert.match(t, /\[Commander\]\n1 Isamaru, Hound of Konda\n\[Main\]\n99 Plains/);
});
test('unknown cards are named, and renamed cards are recognised', async () => {
  const d = await mkdtemp(join(tmpdir(), 'wh-')); await writeFile(join(d, 'cards.txt'), 'E. Honda, Sumo Champion\nPlains\n'); await writeFile(join(d, 'aliases.txt'), 'Baldin, Century Herdmaster\tE. Honda, Sumo Champion\n'); await loadNames(d);
  assert.deepEqual(await unknownCards({ cards: [{ def: def('a', 'Baldin, Century Herdmaster') }, { def: def('b', 'Plains') }, { def: def('c', 'Made Up Card') }] }), ['Made Up Card']); await rm(d, { recursive: true });
});
test('everyone keeps the printing they chose', () => {
  const mine = def('mine', 'Sol Ring'), theirs = def('theirs', 'Sol Ring'), n = new Names({ a: { cards: [{ q: 1, def: mine }] }, b: { cards: [{ q: 1, def: theirs }] } }, {}); assert.equal(n.card('a', { Name: 'Sol Ring' }).def.id, 'mine'); assert.equal(n.card('b', { Name: 'Sol Ring' }).def.id, 'theirs');
});
test('a full board stays on the mat', () => {
  const list = Array.from({ length: 60 }, (_, i) => ({ iid: 'c' + i, def: i < 25 ? 'land' : 'd' + i, tapped: false, counters: {}, type: i < 25 ? 'Basic Land' : i < 45 ? 'Creature' : 'Artifact' })); arrange(list, c => c.type); for (const c of list) assert.ok(c.x >= 0 && c.x <= 1 && c.y >= 0 && c.y <= 1, `${c.iid} at ${c.x},${c.y}`);
});
test('a refused deck is explained in plain words', () => {
  assert.equal(friendly('contains one or more cards that do not match the commanders color identity:\nLightning Bolt'), 'Lightning Bolt doesn’t match the commander’s colors.'); assert.match(friendly('should have at least 99 cards'), /exactly 100 cards/); assert.equal(friendly('must not contain more than 1 copies of the card Sol Ring'), 'only one copy of Sol Ring allowed.');
});
test('the mirror starts empty and does not claim to be ready', () => { const m = new Mirror(); assert.ok(!m.ready); });

// The engine only says which cards can be played when these are on. Left off, a game could go by with no land or spell playable.
test('the engine is told to say which cards can be played', () => { for (const k of ['UI_SHOW_ACTIONABLE_HIGHLIGHTS', 'UI_SHOW_AUTOTAP_PREVIEW']) assert.ok(PREFS.split('\n').includes(k + '=true'), k); });

// Git and some copy tools drop empty folders, and a hosted server may not be allowed to make them again.
test('no folder the rules engine needs is empty', async () => {
  const { readdir } = await import('node:fs/promises'), empty = [];
  const walk = async d => { const all = await readdir(d, { withFileTypes: true }); if (!all.length) empty.push(d); for (const e of all) if (e.isDirectory() && e.name !== 'java') await walk(`${d}/${e.name}`); };
  await walk(new URL('../rules', import.meta.url).pathname.replace(/%20/g, ' ')); assert.deepEqual(empty, []);
});
