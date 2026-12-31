// The ready-made ways to see the game, and the colors that stay apart.
import test from 'node:test'; import assert from 'node:assert/strict';
import { PRESETS, KEYS, patch, current, fresh, hue, swatches, TEXT, UI, CAM } from '../shared/comfort.js';
const USUAL = { phone: ['view', 'chat', 'quick', 'life'], wide: [] }, wear = (p, o) => { const q = { ...p, ...o }; for (const k in q) if (q[k] === undefined) delete q[k]; return q; };
test('a ready-made way is recognised after choosing it, whatever was set before', () => {
  for (const kind of ['phone', 'wide']) { let p = { name: 'Umbra', arena: 'forge', view: 'top', cam: 'wide', text: 'xl', bold: true, hud: { phone: { off: ['log'], hand: 's' }, wide: { off: ['log'], hand: 'l' } } }; assert.equal(current(p, kind, USUAL[kind]), ''); for (const a of Object.keys(PRESETS)) for (const b of Object.keys(PRESETS)) { p = wear(wear(p, patch(a, kind, p)), patch(b, kind, p)); assert.equal(current(p, kind, USUAL[kind]), b, `${kind}: ${a} then ${b}`); assert.equal(p.name, 'Umbra'); assert.equal(p.arena, 'forge'); } }
});
test('changing one thing makes it a mix of your own, and changing it back brings the name back', () => {
  let p = wear({}, patch('clear', 'wide', {})); p = wear(p, { text: 'xl' }); assert.equal(current(p, 'wide'), ''); p = wear(p, { text: 'l' }); assert.equal(current(p, 'wide'), 'clear'); assert.equal(current({ view: 'mid', watch: true, follow: true, quality: '', bold: false }, 'wide'), 'usual', 'spelled-out defaults are still the defaults');
  assert.equal(current(wear(p, { hues: 'safe', side: 'left' }), 'wide'), 'clear', 'colors and the side of the buttons are yours, whichever way you choose');
});
test('one kind of screen at a time: the phone’s layout stays when the Mac’s changes', () => {
  const p = { hud: { phone: { off: ['log'], hand: 's' } } }, q = wear(p, patch('show', 'wide', p)); assert.deepEqual(q.hud.phone, p.hud.phone); assert.ok(q.hud.wide.off.length); assert.deepEqual(wear(q, fresh(q, 'wide')).hud, p.hud); assert.equal(wear({ hud: { wide: { hand: 'l' } } }, fresh({ hud: { wide: { hand: 'l' } } }, 'wide')).hud, undefined);
});
test('putting everything back leaves only what isn’t about the screen', () => {
  const p = wear({ name: 'Umbra', deck: 'd', arena: 'forge' }, { ...patch('clear', 'wide', {}), hues: 'safe', side: 'left', ui: 's', cam: 'wide', noGlow: true }), q = wear(p, fresh(p, 'wide')); assert.deepEqual(q, { name: 'Umbra', deck: 'd', arena: 'forge' }); for (const k of KEYS) assert.ok(!(k in q), k);
});
test('player colors: there and back, six that differ in lightness or in blue against yellow', () => {
  for (const c of swatches()) { const d = hue(c, true); assert.notEqual(d, c); assert.equal(hue(d, false), c); assert.equal(hue(d, true), d); assert.equal(hue(c, false), c); } assert.equal(hue('#123456', true), '#123456'); assert.equal(hue(undefined, true), undefined); assert.equal(new Set(swatches(true)).size, 6);
  // How the colors look without red or without green (Viénot 1999), and how far apart they stay in OKLab.
  const lin = c => [1, 3, 5].map(i => { const x = parseInt(c.slice(i, i + 2), 16) / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }), sims = { full: x => x, noRed: ([r, g, b]) => [.11238 * r + .88762 * g, .11238 * r + .88762 * g, .00401 * r - .00401 * g + b], noGreen: ([r, g, b]) => [.29275 * r + .70725 * g, .29275 * r + .70725 * g, -.02234 * r + .02234 * g + b] };
  const lab = ([r, g, b]) => { const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(Math.max(0, .0883024619 * r + .2817188376 * g + .6299787005 * b)); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
  const least = (set, f) => { let m = 9; set.forEach((a, i) => set.slice(i + 1).forEach(b => { const [x, y] = [a, b].map(c => lab(f(lin(c)))); m = Math.min(m, Math.hypot(...x.map((v, k) => v - y[k])) * 100); })); return m; }; const say = Object.fromEntries(Object.entries(sims).map(([k, f]) => [k, [least(swatches(), f), least(swatches(true), f)].map(x => +x.toFixed(1))])); console.log(JSON.stringify(say)); for (const k of ['noRed', 'noGreen']) assert.ok(say[k][1] > say[k][0], `${k}: ${say[k]}`); assert.ok(Math.min(...Object.values(say).map(x => x[1])) >= 7, JSON.stringify(say));
});
test('sizes and camera only ever name what the page offers', () => { for (const [k, x] of Object.entries(PRESETS)) for (const kind of ['phone', 'wide']) { const o = x.set(kind); assert.ok((o.text || '') in TEXT && (o.ui || '') in UI && (o.cam || '') in CAM, k); } });
