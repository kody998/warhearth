// A playmat, a card back and a die for each deck, and your usual ones for the rest.
import test from 'node:test'; import assert from 'node:assert/strict';
import { register } from 'node:module';
// In a browser the shared files sit next to the page's own.
register('data:text/javascript,' + encodeURIComponent("export const resolve = (s, c, next) => next(s.startsWith('../shared/') ? new URL('../../shared/' + s.slice(10), c.parentURL).href : s, c)"));
const store = await import('../public/js/store.js'), { dress, dressed, lookOf, chosen, keepDie, drop, solid, wire, mine, myDie, pack, unpack, outfit } = await import('../public/js/pics.js');

test('a deck keeps its own playmat, and the others keep the usual one', async () => {
  store.savePrefs({ mat: 'gang', sleeve: 'classic' }); const a = await store.saveDeck({ id: 'a', name: 'Dragons', cards: [] }), b = await store.saveDeck({ id: 'b', name: 'Elves', cards: [] }); await dress(a, 'mat', 'wildhunt');
  assert.equal(lookOf(a, 'mat'), 'wildhunt'); assert.equal(lookOf(b, 'mat'), 'gang'); assert.equal(lookOf(a, 'sleeve'), 'classic'); assert.equal(store.prefs.mat, 'gang', 'your usual playmat is left alone');
  assert.equal((await store.decks()).find(d => d.id === 'a').mat, 'wildhunt', 'and it is saved with the deck'); store.savePrefs({ deck: 'a' }); assert.equal(lookOf(await chosen(), 'mat'), 'wildhunt');
  await dress(a, 'mat', null); assert.equal(lookOf(a, 'mat'), 'gang'); assert.ok(!('mat' in (await store.decks()).find(d => d.id === 'a')));
});
test('an official deck can have one too, without a copy of the deck', async () => {
  const d = { id: 'of-1', name: 'Official', starter: true, cards: [] }; await dress(d, 'mat', 'avenger'); await dress(d, 'sleeve', '#1c3f73'); assert.equal(lookOf(d, 'mat'), 'avenger'); assert.equal(lookOf(d, 'sleeve'), '#1c3f73'); assert.ok(!(await store.decks()).some(x => x.id === 'of-1'));
  store.savePrefs({ deck: 'of-1' }); assert.equal(lookOf(await chosen(), 'mat'), 'avenger'); await dress(d, 'mat', null); assert.equal(dressed(d, 'mat'), null); assert.equal(lookOf(d, 'sleeve'), '#1c3f73');
});
test('a picture that is gone from this device gives way to the usual one', () => { assert.equal(lookOf({ id: 'x', mat: 'my-gone' }, 'mat'), 'gang'); assert.deepEqual(lookOf({ id: 'x', mat: { url: 'https://x/y.jpg' } }, 'mat'), { url: 'https://x/y.jpg' }); assert.equal(lookOf(null, 'mat'), 'gang'); });
test('a transfer brings the looks along, and keeps the ones chosen here', async () => { const j = await store.exportAll(); assert.equal(j.prefs.looks['of-1'].sleeve, '#1c3f73'); await store.importAll({ v: 1, decks: [], prefs: { looks: { 'of-1': { sleeve: 'gang' }, 'of-2': { mat: 'dragonslayer' } } } }); assert.equal(store.prefs.looks['of-1'].sleeve, '#1c3f73'); assert.equal(store.prefs.looks['of-2'].mat, 'dragonslayer'); });
const PNG = 'data:image/png;base64,iVBORw0KGgo=', die = o => ({ name: 'Star', d: { p: 'smooth', a: '#1a1a55', b: '#c9a0ff', n: '#ffffff', t: '#e8c766', f: 'gloss', s: 'old', o: 2, m: 'n', k: 0, url: '' }, big: null, sides: {}, sheet: '', thumb: PNG, ...o });
test('a die of your own is kept, changed in place, and thrown away', async () => {
  const id = await keepDie(die()); assert.ok(id.startsWith('my-')); assert.equal(solid(id), 'own:smooth.1a1a55.c9a0ff.ffffff.e8c766.gloss.old.2'); await keepDie({ ...myDie(id), name: 'Comet' }); assert.deepEqual(mine('die').map(x => x.name), ['Comet']);
  store.savePrefs({ die: id }); assert.equal((await outfit(false)).die, solid(id)); await drop('die', id); assert.equal(store.prefs.die, 'shadow'); assert.equal(solid(id), 'shadow'); assert.equal(await wire('die', id, true), 'shadow'); assert.equal(await wire('die', 'vault', true), 'vault');
});
test('its pictures go to the table with it, and it still goes when they can’t', async () => {
  const id = await keepDie(die({ d: { ...die().d, m: 'b', k: 1 << 19 }, big: PNG, sides: { 20: PNG }, sheet: PNG })); assert.equal(await wire('die', id, false), `own:smooth.1a1a55.c9a0ff.ffffff.e8c766.gloss.old.2.b80000.${PNG}`);
  const real = globalThis.fetch; globalThis.fetch = async () => { throw new Error('offline'); }; try { const w = await wire('die', id, true); assert.ok(w.failed); assert.equal(w.plain, 'own:smooth.1a1a55.c9a0ff.ffffff.e8c766.gloss.old.2'); } finally { globalThis.fetch = real; }
  const box = pack([id]); assert.equal(box.die.length, 1); await drop('die', id); await unpack({ die: [...box.die, die({ id: 'my-x', d: { p: 'evil' } }), die({ id: 'my-y', thumb: 'javascript:1' }), die({ id: 'z' }), null, 7] }); assert.deepEqual(mine('die').map(x => x.id), [id]); await unpack(box); assert.equal(mine('die').length, 1, 'never twice');
});
test('a deck can roll its own die, ready-made or yours, and the others roll the usual one', async () => {
  store.savePrefs({ die: 'vault' }); const a = await store.saveDeck({ id: 'da', name: 'Dragons', cards: [] }), of = { id: 'of-9', name: 'Official', starter: true, cards: [] }; await dress(a, 'die', 'dragon'); await dress(of, 'die', 'frost'); assert.equal(lookOf(a, 'die'), 'dragon'); assert.equal(lookOf(of, 'die'), 'frost'); assert.equal(lookOf({ id: 'q' }, 'die'), 'vault'); assert.equal((await store.decks()).find(d => d.id === 'da').die, 'dragon');
  store.savePrefs({ deck: 'da' }); assert.equal((await outfit(false)).die, 'dragon', 'it is on the table from the start'); store.savePrefs({ deck: 'of-9' }); assert.equal((await outfit(false)).die, 'frost'); assert.equal((await outfit(false, null, true)).die, 'vault');
  const id = await keepDie(die()); await dress(a, 'die', id); store.savePrefs({ deck: 'da' }); assert.equal((await outfit(false)).die, solid(id)); await drop('die', id); assert.equal(dressed(a, 'die'), null, 'thrown away'); assert.equal((await outfit(false)).die, 'vault', 'the usual one takes over');
});
