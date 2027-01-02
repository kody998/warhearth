// The animation of a deck being sleeved: nothing jumps, nothing falls through the table, and every card ends up in its sleeve.
import test from 'node:test'; import assert from 'node:assert/strict';
import { sleevingPlan, turn, SLEEVE } from '../shared/sleeving.js';
const all = []; for (const aspect of [.46, .75, 1.6, 2.2]) for (const face of [true, false]) for (const off of [true, false]) all.push({ aspect, face, off });
test('every card starts bare, slides into its own sleeve, and stays there', () => {
  for (const o of all.filter(o => !o.off)) { const p = sleevingPlan(o), y = [0, 0, 0]; p.at(0); for (let i = 0; i < p.n; i++) { assert.ok(Math.abs(p.cP[i * 3] - p.A[0]) < .1); assert.ok(Math.abs(p.sP[i * 3] - p.B[0]) < .1); }
    for (let t = 0; t <= p.end; t += 1 / 60) { p.at(t); for (let i = 1; i < p.n; i++) { const u = (t - p.start(i)) / p.len(i), d = [0, 1, 2].map(j => p.cP[i * 3 + j] - p.sP[i * 3 + j]); if (u > .7) assert.ok(Math.hypot(...d) < 1e-4, `card ${i} is in at ${t}`); else if (u > .47) { turn(y, p.sQ.subarray(i * 4, i * 4 + 4), 0, 1, 0); const along = d.reduce((s, x, j) => s + x * y[j], 0); assert.ok(along > -1e-3 && along < SLEEVE[1] * 1.06 && Math.hypot(...d.map((x, j) => x - along * y[j])) < 1e-3, 'straight in through the top'); } } }
    p.at(p.landed + .1); for (let i = 1; i < p.n; i++) assert.ok(p.sP[i * 3 + 1] > p.sP[i * 3 - 2], 'the deck is stacked in order'); }
});
test('nothing jumps and nothing goes through the table, on any screen', () => {
  for (const o of all) { const p = sleevingPlan(o); let was; for (let t = 0; t <= p.end; t += 1 / 120) { p.at(t); for (const a of [p.cP, p.sP, p.cQ, p.sQ, p.cX, p.sX, p.shP, p.shO]) for (const x of a) assert.ok(Number.isFinite(x)); const now = [Float32Array.from(p.cP), Float32Array.from(p.sP)]; for (const a of now) for (let i = 1; i < a.length; i += 3) assert.ok(a[i] > 0 && a[i] < p.eye[1] + 1); if (was) for (let k = 0; k < 2; k++) for (let i = 0; i < now[k].length; i += 3) { const d = Math.hypot(now[k][i] - was[k][i], now[k][i + 1] - was[k][i + 1], now[k][i + 2] - was[k][i + 2]); assert.ok(d < 1.1, `${JSON.stringify(o)} ${k ? 'sleeve' : 'card'} ${i / 3} jumps ${d.toFixed(2)} at ${t.toFixed(2)}`); } was = now; } assert.ok(p.shades <= p.shO.length); assert.ok(p.end > 2 && p.end < 5, `${p.end}`); }
});
test('taking the sleeves off leaves bare cards on one side and empty sleeves on the other', () => { const p = sleevingPlan({ off: true }); p.at(0); assert.ok(Math.abs(p.cP[30] - p.D[0]) < .1 && Math.abs(p.sP[30] - p.D[0]) < .1); p.at(p.landed); for (let i = 0; i < p.n; i++) { assert.ok(Math.abs(p.cP[i * 3] - p.A[0]) < .1, 'card ' + i); assert.ok(Math.abs(p.sP[i * 3] - p.B[0]) < .1, 'sleeve ' + i); } });
test('a creature on the sleeves gets a moment to show itself once the deck is held up, and nothing else changes', () => {
  for (const o of all.filter(o => !o.off)) { const p = sleevingPlan({ ...o, alive: true }), bare = sleevingPlan(o); assert.equal(p.shown, bare.shown); assert.ok(p.wakes > p.shown && p.end > p.wakes + 1.8 && p.end - bare.end < 1.6, `${p.wakes} ${p.end}`); }
  assert.equal(sleevingPlan({}).wakes, -1);
});
