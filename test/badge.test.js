// The numbers on the plate of a card on the table are the same ones the card panel, the attack picker and combat use, and the plate is redrawn whenever they change.
import './browser.js'; import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { badge } from '../shared/badge.js'; import { numericPT } from '../shared/engine.js';
const { Lesson } = await import('../public/js/lesson.js'), defs = JSON.parse(readFileSync(new URL('../public/assets/learn/cards.json', import.meta.url)));
const FACE = { name: 'Bear', type: 'Creature — Bear', p: '2', t: '2' }, table = (o = {}, f = FACE) => { const c = { iid: 'c1', def: 'd', zone: 'battlefield', counters: {}, ...o }; return [{ defs: { d: { id: 'd', faces: [f] } }, cards: { c1: c } }, c, f]; }, says = (o, f) => badge(...table(o, f));

test('in the last chapter of the lesson Overrun shows on every creature, and is gone when the turn ends', async () => {
  const net = new Lesson(structuredClone(defs), { name: 'Test' }, { quick: true }), seen = []; net.on('coach', l => l.next && setTimeout(() => net.read(), 0)); let asked = 0;
  net.on('state', v => {
    const rs = { ...v, defs: net.defs }, now = {}; for (const p of Object.values(v.players)) for (const i of p.zones.battlefield) { const c = v.cards[i], f = net.defs[c.def].faces[c.face || 0]; if (!/Creature/.test(c.type || f.type)) continue; const pt = numericPT(rs, c), b = badge(rs, c, f), shown = b?.text || `${f.p}/${f.t}`; assert.equal(shown, `${pt.p}/${pt.t}`, `${f.name} on the table and in its panel`); now[f.name] = { shown, plus: c.counters?.['+1/+1'] || 0 }; }
    seen.push({ n: v.turn.n, ch: net.chapter, now }); const a = v.ask; if (!a || a.kind === 'wait' || a.n === asked) return; asked = a.n;
    setTimeout(() => { const good = [{ do: 'ok' }, { do: 'endTurn' }, ...[...a.playable, ...a.cards].map(iid => ({ do: 'card', iid }))].filter(x => net.allows(x)); net.act({ a: 'r', n: a.n, ...(good.find(x => x.do === 'card' && !v.combat.some(c => c.iid === x.iid || c.blocks.includes(x.iid)) && a.kind !== 'pay') || good.find(x => x.do !== 'card') || good[0]) }); }, 0);
  });
  await new Promise((ok, no) => { net.on('graduate', ok); setTimeout(() => no(new Error('the lesson never finished')), 8000).unref(); net.push(); net.run(0); });
  const last = seen.filter(x => x.ch === 6), at = last.find(x => x.now['Marwyn, the Nurturer']?.shown === '7/7'); assert.ok(at, 'Marwyn reads 7/7'); assert.equal(at.now['Marwyn, the Nurturer'].plus, 3); assert.equal(at.now['Evolution Sage'].shown, '6/5'); assert.ok(last.some(x => x.now['Marwyn, the Nurturer']?.shown === '4/4'), 'and 4/4 just before');
  const grown = seen.findIndex(x => x.ch < 6 && Object.values(x.now).some(c => c.shown === '4/4' && c.plus < 1)); if (grown >= 0) assert.ok(seen.slice(grown).some(x => x.n > seen[grown].n && Object.values(x.now).every(c => c.plus || !/^4\/4$/.test(c.shown))), 'a spell that lasts a turn is gone after it');
});
test('an equipment, an aura, a boost or a curse shows without any counter, and goes away with it', () => {
  assert.equal(says({ type: 'Creature — Bear', pt: [2, 2] }), null); const on = says({ pt: [5, 4] }), worse = says({ pt: [1, 1] }); assert.equal(on.text, '5/4'); assert.equal(worse.text, '1/1'); assert.notEqual(on.sig, worse.sig); assert.equal(says({ pt: [0, 0] }).text, '0/0'); assert.equal(says({ pt: [-1, 2] }).text, '-1/2');
});
test('the numbers changing is enough to redraw, with the same counters and the same damage', () => {
  const o = { counters: { '+1/+1': 3 }, dmg: 1 }, a = says({ ...o, pt: [4, 4] }), b = says({ ...o, pt: [7, 7] }), c = says({ ...o, pt: [4, 4] }); assert.notEqual(a.sig, b.sig); assert.equal(a.sig, c.sig); assert.deepEqual([a.text, b.text, a.hurt], ['4/4', '7/7', true]); assert.deepEqual(b.ks, [['+1/+1', 3]]);
  for (let i = 0; i < 400; i++) { const r = () => ({ pt: [Math.floor(Math.random() * 4), 1 + Math.floor(Math.random() * 4)], dmg: Math.floor(Math.random() * 2), counters: Math.random() < .5 ? {} : { '+1/+1': 1 + Math.floor(Math.random() * 2) } }), x = says(r()), y = says(r()); if (x && y) assert.equal(x.sig === y.sig, x.text === y.text && x.hurt === y.hurt && JSON.stringify(x.ks) === JSON.stringify(y.ks)); }
});
test('power that is counted, animated lands and face-down cards', () => {
  const star = { name: 'Goyf', type: 'Creature — Lhurgoyf', p: '*', t: '1+*' }; assert.equal(says({ pt: [4, 5] }, star).text, '4/5'); assert.equal(says({}, star), null, 'without the rules engine a star is the players’ business');
  assert.equal(says({ type: 'Land Creature — Elemental', pt: [3, 3] }, { name: 'Mutavault', type: 'Land' }).text, '3/3'); assert.equal(says({ type: 'Land' }, { name: 'Mutavault', type: 'Land' }), null);
  assert.equal(says({ down: true, pt: [2, 2] }), null); assert.equal(says({ down: true, hidden: true, pt: [5, 5] }).text, '5/5'); assert.equal(says({ hidden: true, zone: 'battlefield' }), null);
});
test('a table without the rules engine agrees too', () => {
  const g = says({ counters: { '+1/+1': 2, '-1/-1': 1 } }); assert.equal(g.text, '3/3'); assert.equal(says({ dmg: 1 }).text, '2/2', 'damage doesn’t make it smaller'); assert.equal(says({ dmg: 1 }).hit, '−1'); assert.equal(says({ note: 'chosen: Elf' }).note, 'chosen: Elf'); assert.equal(says({ counters: { charge: 2 } }, { name: 'Vial', type: 'Artifact' }).text, '');
});
test('the table really uses it', () => { const s = readFileSync(new URL('../public/js/hud.js', import.meta.url), 'utf8'); assert.match(s, /badge\(this\.rs, c,/); });
// The full-rules table is the ordinary one with some parts of its own. A part that takes over another by accident, because the two share a name, leaves something empty or dead.
test('the full-rules table only takes over what it means to', () => {
  const of = f => new Set([...readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8').matchAll(/^  (?:async |get |set |static )?([a-zA-Z_$][\w$]*)\([^)]*(?:\([^)]*\)[^)]*)*\) \{/gm)].map(m => m[1])), base = of('hud.js'), own = of('ruled.js'); base.delete('constructor');
  const meant = 'act drawBack drawTodo steps away tuckKey defend mustBlock why canMove canFling source valid fling setMode army marched charge aim peek update drawAll pick type tap tapHand play dropCard library targets drawHand drawMe drawChips playerSheet combat stepTap due drawTurn fight clashTap clashBack clashDrop mulligan stackFoot groups panelKey zoneCard danger over menu tableSet help keys if'.split(' ');
  assert.ok(own.size > 60); assert.deepEqual([...own].filter(n => base.has(n) && !meant.includes(n)), []);
});
