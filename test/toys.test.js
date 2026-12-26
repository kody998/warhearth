// The main menu's table: coins and dice always come to rest somewhere sensible, and never on a button.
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
