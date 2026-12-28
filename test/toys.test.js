// The main menu's table: coins and dice always come to rest somewhere sensible, and never on a button.
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { World, R, H } from '../shared/tumble.js';
const seed = s => () => (s = (s * 16807) % 2147483647) / 2147483647, run = (w, max = 14) => { let t = 0; while (t < max && w.step(1 / 60)) t += 1 / 60; return t; };

test('a flipped coin is fair and always lands', () => {
  const w = new World(seed(7)), n = { heads: 0, tails: 0, edge: 0 }; w.on = (k, b, x) => { if (k === 'lies') n[x]++; else if (k === 'edge') n.edge++; }; const c = w.lay(0, 0); for (let i = 0; i < 1000; i++) { w.flip(c); assert.ok(run(w) < 6, 'comes to rest'); assert.ok(c.p.every(Number.isFinite)); }
  assert.ok(n.heads > 430 && n.tails > 430, JSON.stringify(n)); assert.ok(n.edge < 20, 'hardly ever on its edge');
});
test('a thrown die always shows a number, and every number turns up', () => {
  const w = new World(seed(3)), n = Array(21).fill(0); w.on = (k, b, x) => { if (k === 'rolled') n[x]++; }; const d = w.add({ kind: 'die', p: [0, 2, 0], L: [1, 1, 1] }); run(w); n.fill(0); for (let i = 0; i < 400; i++) { w.roll(d); assert.ok(run(w) < 6); } assert.equal(n.reduce((a, b) => a + b), 400); assert.ok(n.slice(1).every(k => k > 5), n.join(' '));
});
test('nothing comes to rest on the buttons, the candles or off the screen', () => {
  for (const s of [5, 11, 23]) { const w = new World(seed(s)); w.blocks = [{ x0: -5, x1: 5, z0: -4, z1: 4, h: .5 }, { x: -8, z: -4, r: 1.9, h: .4 }]; w.home = [8, .5, -4]; for (let i = 0; i < 30; i++) w.add({ p: [w.between(-8, 8), w.between(1, 5), w.between(-5, 5)], u: [w.between(-9, 9), w.between(3, 14), w.between(-9, 9)], L: [w.between(-.8, .8), 0, w.between(-.8, .8)] }); for (let i = 0; i < 3; i++) w.add({ kind: 'die', p: [w.between(-6, 6), 3, 0], u: [w.between(-9, 9), 6, 3], L: [1, 0, 1] }); run(w); for (const b of w.b) { assert.ok(b.asleep); assert.ok(w.blocks.every(k => w.sd(k, b.p[0], b.p[2])[0] > -.05), 'not on a button'); assert.ok(b.p[0] > w.room[0] && b.p[0] < w.room[1] && b.p[2] > w.room[2] && b.p[2] < w.room[3], 'on the screen'); } }
});
test('coins stack, and the stack drops when the bottom one is knocked out', () => {
  const w = new World(seed(9)), a = w.lay(0, 0), levels = () => w.b.map(b => Math.round((b.p[1] / H - 1) / 2)); for (let i = 0; i < 6; i++) { const b = w.lay(3, 2); w.lift(b); b.to = [.1, 1.6, .05]; for (let k = 0; k < 30; k++) w.step(1 / 60); w.release(b, [0, 0, 0]); run(w); } assert.deepEqual(levels(), [0, 1, 2, 3, 4, 5, 6]); w.wake(a); a.u = [12, 0, 0]; w.stir(a); run(w); assert.ok(a.p[0] > R * 2); assert.deepEqual(levels().slice(1), [0, 1, 2, 3, 4, 5]);
});
test('the wizard has a voice for every fortune', () => { const F = fs.readFileSync(new URL('../public/js/fortunes.js', import.meta.url), 'utf8').match(/^ {2}'.*',$/gm).length, V = JSON.parse(fs.readFileSync(new URL('../public/assets/sfx/voice.json', import.meta.url))); for (let i = 1; i <= F; i++) assert.ok(JSON.stringify(V).includes(`omen${i}`), 'omen' + i); for (const k of ['gang', 'edge', 'dark']) assert.ok(JSON.stringify(V).includes(k)); });

test('a coin and a die are heard every time they land, however long they have been moving', () => {
  const w = new World(seed(5)); let hits = 0, down = 0, soft = 0; w.on = (k, b, x) => { if (k === 'hit') { hits++; if (x < 1.1) soft++; } else if (k === 'down') down++; }; const run = () => { let n = 0; while (w.step(1 / 60) && n++ < 900); };
  const c = w.lay(0, 0); for (let i = 0; i < 20; i++) { hits = 0; w.flip(c); run(); assert.ok(hits > 0, 'a flip nobody heard'); assert.equal(c.wob, false); } assert.ok(down >= 20);
  const d = w.add({ kind: 'die', p: [3, 2, 0] }); run(); soft = 0; for (let i = 0; i < 20; i++) { hits = 0; w.roll(d); run(); assert.ok(hits >= 3, 'a die lands more than once or twice'); } assert.ok(soft > 10, 'its last little rocks count too');
});
test('every sound the table asks for is in its box, and the box has no gaps', () => {
  const m = JSON.parse(readFileSync(new URL('../public/assets/sfx/table.json', import.meta.url))), js = readFileSync(new URL('../public/js/toys.js', import.meta.url), 'utf8'); for (const n of ['dieA', 'dieB', 'dieC', 'dice', 'coinA', 'coinB', 'coinC', 'clink', 'glass', 'slide', ...[...js.matchAll(/audio\.knock\('(\w+)'/g)].map(x => x[1])]) assert.ok(m[n]?.length, n); for (const n of ['dieA', 'dieB', 'dieC', 'coinA', 'coinB', 'clink']) assert.ok(m[n].length >= 8, n + ' would repeat itself');
  const all = Object.entries(m).filter(e => e[0] !== 'mark').flatMap(e => e[1]).sort((a, b) => a[0] - b[0]); for (let i = 1; i < all.length; i++) assert.ok(all[i][0] >= all[i - 1][0] + all[i - 1][1] - .001); assert.ok(all[0][0] > m.mark + .05);
});

test('a die never rattles about for long in a gap it does not fit in', () => {
  const w = new World(seed(9)); w.room = [-4.4, 4.4, -8, 8]; w.blocks = [{ x0: -4.12, x1: 4.12, z0: -4, z1: 4.9, h: .5 }, { x: -3, z: -6.16, r: 1.79, h: .35 }, { x: 2.9, z: -6.1, r: 1.5, h: .9 }, { x: -3.2, z: 6, r: .9, h: .22 }]; const d = w.add({ kind: 'die', p: [1, 2, 6] }); let worst = 0, late = 0, got = 0; w.on = k => { if (k === 'rolled') got++; };
  for (let i = 0; i < 200; i++) { w.roll(d); let n = 0; while (w.step(1 / 60) && n < 1800) n++; worst = Math.max(worst, n / 60); if (n > 360) late++; } assert.ok(worst < 10, `one took ${worst} s`); assert.ok(late <= 4, `${late} took over 6 s`); assert.ok(got >= 200, 'every throw says what it rolled');
});

test('a die tapped while it hops out of a gap is thrown again', () => {
  const w = new World(seed(4)), d = w.add({ kind: 'die', p: [0, 1, 0] }); run(w); let got = 0; w.on = k => { if (k === 'rolled') got++; }; w.hop(d, [2, .5, 1]); for (let i = 0; i < 10; i++) w.step(1 / 60); assert.equal(d.st, 'home'); w.roll(d); assert.equal(d.st, 'free'); run(w); assert.equal(got, 1); assert.ok(d.asleep);
});
