// Dice are painted on a few canvases that are used again and again: a phone gives a page only so much canvas, and dice past that came out blank or in the wrong colors.
import test from 'node:test'; import assert from 'node:assert/strict'; import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`const V = ${JSON.stringify(new URL('../public/vendor/three/', import.meta.url).href)}; export const resolve = (s, c, next) => next(s === 'three' ? V + 'three.module.js' : s.startsWith('../shared/') && c.parentURL.includes('/public/js/') ? new URL('../../shared/' + s.slice(10), c.parentURL).href : s, c);`));
let made = [], blank = 0; const held = () => made.reduce((a, c) => a + c.width * c.height * 4, 0) / 1048576;
class Canvas { constructor() { this.width = 300; this.height = 150; made.push(this); } getContext() { const c = this, fill = blank > 0 ? (blank--, 0) : 200; return this.g ||= new Proxy({ canvas: c, measureText: () => ({ width: 10 }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(fill) }) }, { get: (o, k) => (k in o ? o[k] : k === 'isContextLost' ? undefined : () => {}), set: () => true }); } }
globalThis.ImageData = class { constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); } }; globalThis.Image = class { set src(v) { queueMicrotask(() => this.onload?.()); } };
globalThis.document = { createElement: () => new Canvas(), createElementNS: () => new Canvas() };
const THREE = await import('three'), D = await import('../public/js/dice.js'), { DICE } = await import('../shared/dice.js');

test('all forty dice share a few canvases, and only the last few dice are kept', async () => {
  const scene = new THREE.Scene(), first = await D.makeDie('shadow', 'low'); scene.add(first); let gone = 0; const maps = new Set();
  for (const d of DICE) { const m = await D.makeDie(d.id, 'low'); if (!maps.has(m.material.map)) { maps.add(m.material.map); m.material.map.addEventListener('dispose', () => gone++); } }
  assert.equal(DICE.length, 40); assert.ok(made.length <= 4, `${made.length} canvases`); assert.ok(held() < 6, `${held()} MB`); assert.ok(maps.size - gone <= 9, `${maps.size - gone} dice kept`);
  assert.equal((await D.makeDie('shadow', 'low')).material, first.material, 'one that lies on the table is never painted anew'); assert.ok(first.material.map.image.data.length > 0);
  const other = new THREE.Scene(), b = await D.makeDie('vault', 'low'); other.add(b); let lost = 0; b.material.addEventListener('dispose', () => lost++); D.putAway(scene); assert.equal(lost, 0, 'closing one view leaves the dice of another alone'); D.putAway(other); assert.equal(lost, 1); assert.equal(held(), 0, 'and with no dice out, nothing is held');
});
test('a canvas that comes back blank is thrown away and the die painted again', async () => { made = []; blank = 1; const m = await D.makeDie('money', 'low'); assert.ok(m.material.map.image.data[3] > 0); assert.ok(made.length > 3, 'on fresh ones'); D.putAway(); });
test('a pixel that is not a number falls back to the die’s own color', async () => {
  const m = (await D.makeDie('pearl', 'high')).material, s = { fragmentShader: THREE.ShaderLib.physical.fragmentShader }; m.onBeforeCompile(s); assert.match(s.fragmentShader, /bool odd\(vec3 v\)/); assert.match(s.fragmentShader, /if\(odd\(normal\)\)normal=nonPerturbedNormal/); assert.match(s.fragmentShader, /if\(odd\(outgoingLight\)\)/); D.putAway();
});
