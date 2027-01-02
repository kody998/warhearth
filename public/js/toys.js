// The main menu's table is there to be played with: coins to flip, flick and stack, dice to throw, candles to blow out, a crystal ball
// that knows your future, and cards to draw. Nothing here matters to a game, and nothing ever covers a button for long.
import * as THREE from 'three';
import { h, sym } from './ui.js';
import { prefs, savePrefs } from './store.js';
import { faceUrl, backImg } from './art.js';
import { makeDie, putAway } from './dice.js';
import { soften, wipe } from './light.js';
import { wrap } from './shine.js';
import { dieOf, DICE } from '../shared/dice.js';
import { solid, ready } from './pics.js';
import { World, R, H, S } from '../shared/tumble.js';
import { FORTUNES } from './fortunes.js';
import { spoken } from './crier.js';
import * as audio from './audio.js';
import { still as lessMotion } from './comfort.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), any = l => l[Math.floor(Math.random() * l.length)], still = () => lessMotion(), touch = () => matchMedia('(pointer:coarse)').matches, wait = ms => new Promise(r => setTimeout(r, ms)), say = (n, s = 0) => { if (spoken()) setTimeout(() => audio.voice(n, true), s * 1000); };
const FAR = 24, MAX = 64; // how high above the table you are, in coins

// Where things stand in the painted table (blender/menuparts.py), from the middle of the picture: x to the right, y up.
const PLACES = {
  l: { w: 24, h: 15, candles: [[-9.4, 4.7, 2.49], [11.4, .3, 1.78], [8.03, -4.51, .8]], hoard: [9.2, 4.8, 2.35], orb: [10.155, -4.75, 1.02], blocks: [[8.05, -4.5, 1.3, .6], [8.28, -6.26, .66, .6]], pack: [-6.35, -5.9, -.18], fan: [-8.6, -4.2, .38, 6], coins: [[-6.7, 1.7, 8], [6.9, 1.2, 7], [-10.6, -1.2, 2], [7.4, -7, 1]], dice: [[-6.4, -2], [-10.6, .6], [6.6, -2]] },
  p: { w: 10, h: 21, candles: [[-3.4, 6.9, 2], [-.49, -7.05, .62], [-4.4, -11.6, 1.78]], hoard: [3.3, 6.8, 1.72], orb: [1.03, -7.37, .76], blocks: [[-.45, -7.05, .95, .5], [-.35, -8.35, .5, .5]], pack: [-3.6, -6.72, .3], coins: [[2.6, -6.4, 5], [3.4, -7.4, 3], [-1.5, 4.9, 2]], dice: [[4, -6.3], [-1.75, -6.4]] },
};
let kept = null, met = false, open = null; const lit = [true, true, true]; // what was lying where, while you were on another screen
export const theTable = () => open; // for tests
export const clearTable = () => { open?.close(); open = null; };
export function setTable(home, app) { clearTable(); const t = new Toys(home, app); open = t; t.start().catch(() => { /* the menu works without them */ }); return t; }

// ---- how a coin looks: one height picture for both faces, turned into colour and relief
const coinArt = {}; const relief = u => (coinArt[u] ||= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `assets/menu/${u}.webp`; }).then(img => {
  const w = img.width, k = img.height, c = document.createElement('canvas'); c.width = w; c.height = k; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const a = g.getImageData(0, 0, w, k), n = g.createImageData(w, k), at = (x, y) => a.data[(Math.min(k - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4] / 255, C = [[0, [52, 32, 8]], [.3, [138, 98, 28]], [.55, [214, 170, 62]], [1, [255, 238, 160]]], hgt = new Float32Array(w * k); for (let y = 0; y < k; y++) for (let x = 0; x < w; x++) hgt[y * w + x] = at(x, y);
  for (let y = 0; y < k; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = hgt[y * w + x], q = Math.max(1, C.findIndex(e => e[0] >= v)), [p0, c0] = C[q - 1], [p1, c1] = C[q], f = (v - p0) / (p1 - p0); for (let j = 0; j < 3; j++) a.data[i + j] = c0[j] + (c1[j] - c0[j]) * f; const m = 2.6, dx = (hgt[y * w + Math.max(0, x - 1)] - hgt[y * w + Math.min(w - 1, x + 1)]) * m, dy = (hgt[Math.min(k - 1, y + 1) * w + x] - hgt[Math.max(0, y - 1) * w + x]) * m, l = Math.hypot(dx, dy, 1); n.data[i] = (dx / l * .5 + .5) * 255; n.data[i + 1] = (dy / l * .5 + .5) * 255; n.data[i + 2] = (1 / l * .5 + .5) * 255; n.data[i + 3] = 255; }
  g.putImageData(a, 0, 0); const d = document.createElement('canvas'); d.width = w; d.height = k; d.getContext('2d').putImageData(n, 0, 0); return [c, d];
}));
function coinShape() {
  const P = [[0, .032], [.33, .032], [.345, .038], [.395, .038], [R, .02], [R, -.02], [.395, -.038], [.345, -.038], [.33, -.032], [0, -.032]].map(p => new THREE.Vector2(...p)), g = new THREE.LatheGeometry(P.reverse(), 72).toNonIndexed(), p = g.attributes.position, u = g.attributes.uv; g.computeVertexNormals(); const N = g.attributes.normal;
  // Smooth round the edge, flat on the faces, and each face with its own half of the picture.
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, z) || 1, ny = N.getY(i), out = Math.sqrt(Math.max(0, 1 - ny * ny)); N.setXYZ(i, x / l * out, ny, z / l * out); y > 0 ? u.setXY(i, .25 + x / R * .249, .5 - z / R * .498) : u.setXY(i, .75 + x / R * .249, .5 + z / R * .498); } return g;
}
// What gold mirrors: warm light from straight above and a few candles, dark further out.
function light(renderer, scene) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), f = g.createLinearGradient(0, 0, 0, 128); for (const [k, v] of [[0, '#c79a63'], [.14, '#9a6c42'], [.32, '#4a2c22'], [.5, '#1c1016'], [1, '#120a10']]) f.addColorStop(k, v); g.fillStyle = f; g.fillRect(0, 0, 256, 128); for (const [x, y, w, k, q] of [[40, 22, 34, 16, '#fff3d2'], [96, 30, 18, 12, '#ffd08a'], [170, 24, 26, 14, '#a994ff'], [222, 34, 16, 10, '#ffe0a8'], [10, 44, 12, 10, '#ffbf70']]) soften(g, 4, q, () => g.fillRect(x, y, w, k));
  scene.environment = wrap(renderer, c, [[-.5, 1, .35, 3.2, '#ffe2b0', 5], [.75, .8, -.3, 1.8, '#a994ff', 3.5], [.1, .7, -.9, 1.1, '#ffb45e', 6], [-.9, .35, -.4, .7, '#ff9a40', 8], [.9, .3, .5, .6, '#ffb060', 8]]).texture; wipe(c);
}

class Toys {
  constructor(home, app) { Object.assign(this, { home, app, world: new World(), hands: new Map(), dice: [], pops: h('div.tpops', { 'aria-hidden': 'true' }), streak: 0, said: [], off: [], calm: still() }); home.append(this.pops); }
  listen(t, k, f, o) { t.addEventListener(k, f, o); this.off.push(() => t.removeEventListener(k, f, o)); }
  async start() {
    const el = this.home; for (let i = 0; i < 40 && !el.isConnected; i++) await wait(25); if (this.dead || !el.isConnected) return; this.hall = document.querySelector('.hall'); this.lay(); this.fan(); this.candles(); this.world.on = (...a) => this.heard(...a); audio.wantTable();
    this.listen(el, 'pointerdown', e => this.down(e)); this.listen(el, 'pointermove', e => this.move(e)); for (const k of ['pointerup', 'pointercancel']) this.listen(el, k, e => this.up(e)); this.listen(el, 'pointerleave', () => this.look(null)); this.listen(el, 'dragstart', e => e.preventDefault()); this.listen(globalThis, 'resize', () => { clearTimeout(this.rs); this.rs = setTimeout(() => this.lay(true), 120); }); this.listen(globalThis, 'mydie', () => this.newDie()); this.listen(globalThis, 'keydown', e => { if (e.key === 'Escape') { this.putBack(); this.hush(); } });
    try { await this.stage(); } catch { this.unstage(); } if (this.dead) return this.unstage(); this.ready = true; if (this.r) await this.fill(); if (!prefs.toyed && this.r) this.hint();
  }

  // ---- where everything is on this screen
  lay(again) {
    const el = this.home, W = el.clientWidth, K = el.clientHeight; if (!W || !K) return; const desk = this.desk = [...this.hall.querySelectorAll('.desk')].find(d => d.offsetWidth) || this.hall.querySelector('.desk'), up = desk.classList.contains('up'), P = this.P = PLACES[up ? 'p' : 'l'], q = desk.offsetWidth * (this.calm ? 1 : 1.02) / P.w, U = this.U = Math.max(38, q * (up ? 1.12 : 1)); this.W = W; this.K = K; this.at = (x, y) => [x * q / U, -y * q / U]; this.q = q;
    const w = this.world, B = w.blocks = [], round = (x, y, r, o) => { const [X, Z] = this.at(x, y); B.push({ x: X, z: Z, r: r * q / U, ...o }); return B.at(-1); }, box = el.querySelector('.box'), u = box.offsetWidth / 10.4, cx = (box.offsetLeft + box.offsetWidth / 2 - W / 2) / U, cy = (box.offsetTop + box.offsetHeight / 2 - K / 2) / U, k = u / U, st = parseFloat(getComputedStyle(el).getPropertyValue('--stpx')) || 0; w.room = [-W / 2 / U, W / 2 / U, (-K / 2 + st) / U, K / 2 / U];
    B.push({ x0: cx - 5.2 * k, x1: cx + 5.2 * k, z0: cy - 3.45 * k, z1: cy + 6.73 * k, h: .5, box: true }, { x: cx, z: cy - 4.38 * k, r: 2.38 * k, h: .6 }); this.crest = [cx, cy - 4.4 * k, 1.75 * k];
    for (const [x, y, r] of P.candles) if (r > 1.5) round(x, y, r, { h: .35, is: 'dish' }); this.hoard = round(...P.hoard, { h: .9, pile: true, is: 'gold' }); this.orb = round(...P.orb, { h: 1.2, is: 'glass' }); for (const [x, y, r, t] of P.blocks) round(x, y, r, { h: t, is: 'dish' }); round(P.pack[0], P.pack[1], 1.02, { h: .22, is: 'cards' }); w.home = [this.hoard.x, .9, this.hoard.z];
    const rect = (e, h) => { const r = e?.getBoundingClientRect(); if (r?.width) B.push({ x0: (r.left - W / 2) / U, x1: (r.right - W / 2) / U, z0: (r.top - K / 2) / U, z1: (r.bottom - K / 2) / U, h }); }; rect(el.querySelector('.mename'), .3); rect(el.querySelector('.hr'), .3); rect(el.querySelector('.hbar .legal'), .12);
    if (this.r) { this.r.setSize(W, K, false); this.cam.aspect = W / K; this.cam.fov = 2 * Math.atan(K / U / 2 / FAR) * 180 / Math.PI; this.cam.updateProjectionMatrix(); for (let i = 0; i < 3; i++) { const [x, y] = P.candles[i], [X, Z] = this.at(x, y); this.flame[i].position.set(X, 1.6, Z); } this.glowing.position.set(this.orb.x, 1.6, this.orb.z); }
    if (again) for (const b of w.b) { w.wake(b); if (b.st === 'home') continue; const [x0, x1, z0, z1] = w.room, bad = b.p[0] < x0 || b.p[0] > x1 || b.p[2] < z0 || b.p[2] > z1 || B.some(k => w.sd(k, b.p[0], b.p[2])[0] < 0); if (bad) { const s = w.spot(b.kind === 'die' ? S : R); w.hop(b, [s[0], b.kind === 'die' ? .5 : H, s[1]]); } } this.fanFix?.(); this.run();
  }
  xy(e) { const r = (this.cv || this.home).getBoundingClientRect(); return [(e.clientX - r.left - r.width / 2) / this.U, (e.clientY - r.top - r.height / 2) / this.U]; }
  px(x, z, y = 0) { const k = FAR / (FAR - y); return [this.W / 2 + x * k * this.U, this.K / 2 + z * k * this.U]; }

  // ---- the picture
  async stage() {
    const cv = this.cv = h('canvas.toys', { 'aria-hidden': 'true' }); this.home.querySelector('.box').after(cv); const low = prefs.quality === 'low', r = this.r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'low-power' }); r.outputColorSpace = THREE.SRGBColorSpace; r.setPixelRatio(low ? 1 : Math.min(2, devicePixelRatio || 1)); this.listen(cv, 'webglcontextlost', e => { e.preventDefault(); this.unstage(); });
    const s = this.scene = new THREE.Scene(), c = this.cam = new THREE.PerspectiveCamera(30, 1, 1, FAR + 6); c.up.set(0, 0, -1); c.position.set(0, FAR, 0); c.lookAt(0, 0, 0); light(r, s); this.sun = new THREE.DirectionalLight('#ffecc8', 2.3); this.sun.position.set(-7, 15, -9); this.moon = new THREE.DirectionalLight('#8f7cff', .8); this.moon.position.set(11, 12, 9); this.sky = new THREE.HemisphereLight('#ffe9cf', '#3a2430', .75); s.add(this.sun, this.moon, this.sky);
    this.flame = [0, 1, 2].map(i => { const l = new THREE.PointLight('#ff9d4a', i === 2 ? 5 : 13, 9, 1.6); s.add(l); return l; }); this.glowing = new THREE.PointLight('#8a5cff', 0, 9, 1.4); s.add(this.glowing);
    const [col, nor] = await relief('coin'); if (this.dead) return; const tex = (q, srgb) => { const t = new THREE.CanvasTexture(q); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }; this.coins = new THREE.InstancedMesh(coinShape(), new THREE.MeshStandardMaterial({ map: tex(col, true), normalMap: tex(nor), normalScale: new THREE.Vector2(1.1, 1.1), metalness: .62, roughness: .34 }), MAX); this.coins.frustumCulled = false; s.add(this.coins);
    const b = document.createElement('canvas'); b.width = b.height = 64; const x = b.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [k, a] of [[0, .95], [.5, .8], [.72, .42], [1, 0]]) g.addColorStop(k, `rgba(0,0,0,${a})`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const m = new THREE.MeshBasicMaterial({ map: tex(b), transparent: true, depthWrite: false, color: '#000' }); m.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.a *= vColor.r;'); };
    this.spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m, MAX + 8); this.spots.setColorAt(0, new THREE.Color(1, 1, 1)); this.spots.frustumCulled = false; this.spots.renderOrder = 1; this.coins.renderOrder = 2; s.add(this.spots); this.mood(true); this.lay();
  }
  unstage() { audio.rubbing(); cancelAnimationFrame(this.raf); this.raf = 0; const r = this.r; this.r = null; this.world.b = []; this.cv?.remove(); this.cv = null; if (r) { this.coins?.geometry.dispose(); r.dispose(); r.forceContextLoss?.(); putAway(this.scene); } }
  run() { if (this.raf || !this.r || !this.spots || this.dead) return; this.last = performance.now(); const go = t => { this.raf = 0; if (this.dead || !this.r) return; if (!this.home.isConnected) return clearTable(); const dt = Math.min(.058, Math.max(.001, (t - this.last) / 1000)); this.last = t; this.from = this.world.clock; const busy = this.world.step(dt); this.rub(busy); this.draw(dt); if (busy || this.world.rest < .4 || this.fading > 0) this.raf = requestAnimationFrame(go); }; this.raf = requestAnimationFrame(go); }
  draw(dt = 0) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V(), k = V(), C = new THREE.Color(), w = this.world; let n = 0, m = 0; if (this.fading > 0) { this.fading -= dt; this.mood(false, dt); }
    for (const b of w.b) {
      const die = b.kind === 'die', big = b.st === 'held' ? 1.1 : b === this.near ? 1.07 : 1; b.big = (b.big || 1) + (big - (b.big || 1)) * Math.min(1, dt * 14 || 1); p.set(...b.p); q.set(...b.q); const g = die ? w.ground(b, b.p[1] - S * .4) : Math.max(w.ground(b, b.p[1]), w.pile(b)), up = Math.max(0, b.p[1] - g - (die ? S * .8 : H)), tall = die ? 1 : 0;
      if (die) { if (b.mesh) { b.mesh.position.copy(p); b.mesh.quaternion.copy(q); b.mesh.scale.setScalar(S * b.big); } } else if (n < MAX) this.coins.setMatrixAt(n++, M.compose(p, q, k.setScalar(b.big)));
      if (m < MAX + 8) { const wd = (die ? S * 2.35 : R * 2.42) * (1 + up * .1); this.spots.setMatrixAt(m, M.compose(p.set(b.p[0] + .05 + tall * .1 + up * .34, g + .004 + m * 1e-5, b.p[2] + .06 + tall * .13 + up * .44), q.identity(), k.set(wd, 1, wd))); this.spots.setColorAt(m++, C.setRGB(.92 / (1 + up * .55), 0, 0)); }
    }
    this.coins.count = n; this.spots.count = m; this.coins.instanceMatrix.needsUpdate = this.spots.instanceMatrix.needsUpdate = this.spots.instanceColor.needsUpdate = true; this.r.render(this.scene, this.cam);
  }
  // The light on coins and dice follows the candles.
  mood(now, dt = 0) { const k = lit.filter(Boolean).length / 3, f = now ? 1 : Math.min(1, dt * 7), to = (o, key, v) => { o[key] += (v - o[key]) * f; }; to(this.sun, 'intensity', .3 + 2 * k); to(this.sky, 'intensity', .22 + .53 * k); to(this.scene, 'environmentIntensity', .3 + .85 * k); this.flame.forEach((l, i) => to(l, 'intensity', lit[i] ? (i === 2 ? 5 : 13) : 0)); to(this.glowing, 'intensity', k ? 0 : 26); this.sun.color.set(k ? '#ffecc8' : '#93a6ff'); }

  // ---- laying the table
  get max() { return this.P.w === 10 ? 26 : 44; }
  coin(x, z, more) { const w = this.world, all = w.b.filter(b => b.kind === 'coin'); if (all.length >= this.max) { const o = all.find(b => b.asleep && !b.fresh); o ? w.hop(o, w.home, true) : w.remove(all[0]); } return w.add({ p: [x, 1, z], ...more }); }
  // While the first dice and coins tumble in they pass under the menu, so nothing on it is ever hidden. Once they lie still, or somebody picks one up, they're back on top.
  under() { const box = this.home.querySelector('.box'), t0 = performance.now(); if (!box || !this.cv) return; box.before(this.cv); this.low = true; const see = () => { if (!this.low || this.dead) return; const t = performance.now() - t0; if (t > 5000 || (t > 1500 && this.world.b.every(b => b.asleep))) this.atop(); else setTimeout(see, 200); }; setTimeout(see, 1500); }
  atop() { if (!this.low) return; this.low = false; if (this.cv?.isConnected) this.home.querySelector('.box')?.after(this.cv); }
  async fill() {
    await ready; if (this.dead || !this.r) return; const w = this.world, P = this.P, ids = kept?.dice.map(d => d.die) || [dieOf(solid(prefs.die)).id]; while (ids.length < P.dice.length) ids.push(any(DICE.filter(d => !ids.includes(d.id))).id); ids.length = P.dice.length; const back = kept, same = back && back.W === this.W && back.K === this.K, quick = back || this.calm;
    if (same) for (const c of back.coins) { const b = w.lay(c.x, c.z, true); b.p[1] = c.y; b.q = c.q; } else { let n = 0; const all = P.coins.flatMap(([x, y, k]) => Array.from({ length: k }, () => { const a = rnd(0, 6.283), d = 1.15 * Math.sqrt(Math.random()), [X, Z] = this.at(x, y); return [X + d * Math.cos(a), Z + d * Math.sin(a)]; })); for (const [x, z] of all) { const s = this.free(x, z) ? [x, z] : w.spot(R, [x, z]); if (quick) { w.lay(...s); w.wake(w.b.at(-1)); } else setTimeout(() => { if (this.dead || !this.r) return; this.spill(1, s); }, 260 + n++ * 55); } }
    this.run(); if (!quick) { this.under(); setTimeout(() => audio.knock('pour', { v: .5 }), 300); }
    for (let i = 0; i < ids.length; i++) { const mesh = await makeDie(ids[i], prefs.quality === 'low' ? 'low' : 'medium'); if (this.dead || !this.r) return; mesh.renderOrder = 3; this.scene.add(mesh); const old = back?.dice[i], [x, y] = P.dice[i], [X, Z] = this.at(x, y), s = same && old ? [old.x, old.z] : this.free(X, Z, S) ? [X, Z] : w.spot(S, [X, Z]); const b = w.add({ kind: 'die', die: ids[i], mesh, p: [s[0], S, s[1]], q: old?.q || new THREE.Quaternion().random().toArray() }); this.dice.push(b); if (!quick) { b.p[1] = 7 + i; b.L = [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]; } this.run(); await wait(quick ? 0 : 90); }
    met = true;
  }
  free(x, z, r = R) { const w = this.world, [a, b, c, d] = w.room; return x > a + r && x < b - r && z > c + r && z < d - r && !w.blocks.some(k => w.sd(k, x, z)[0] < r); }
  // Coins jump out of the hoard. With `to`, one of them aims for a place.
  spill(n, to) {
    const w = this.world, o = this.hoard; for (let i = 0; i < n; i++) { let a, v, up = rnd(11, 16); const x = o.x + rnd(-.5, .5) * o.r, z = o.z + rnd(-.5, .5) * o.r, T = 2 * up / 46; if (to) { const t = T * 1.12; a = Math.atan2(to[1] - z, to[0] - x); v = Math.hypot(to[0] - x, to[1] - z) / t * .84; } else { a = Math.atan2(rnd(-.3, .8) * this.K / this.U / 2 - z, rnd(-.8, .55) * this.W / this.U / 2 - x); v = rnd(5, 13); } const b = this.coin(x, z, { p: [x, 1.3, z], u: [Math.cos(a) * v, up, Math.sin(a) * v], L: [rnd(-1, 1), rnd(-.4, .4), rnd(-1, 1)], fresh: true }); setTimeout(() => { b.fresh = false; }, 2500); } this.run();
  }
  async newDie() { const b = this.dice[0], id = dieOf(solid(prefs.die)).id; if (!b || b.die === id) return; const m = await makeDie(id, prefs.quality === 'low' ? 'low' : 'medium'); if (this.dead || !this.r) return; b.mesh?.removeFromParent(); b.die = id; b.mesh = m; m.renderOrder = 3; this.scene.add(m); this.world.wake(b); this.run(); }

  // ---- fingers and the mouse
  pick([x, z], pad) { let best = null, k = 9; for (const b of this.world.b) { if (b.st === 'home' && b.kind !== 'die') continue; const f = FAR / (FAR - b.p[1]), d = Math.hypot(b.p[0] * f - x, b.p[2] * f - z) - (b.kind === 'die' ? S * .92 : R), v = d < pad ? Math.max(0, d) - b.p[1] * .5 - (b.kind === 'die' ? .2 : 0) : 9; if (v < k) { k = v; best = b; } } return best; }
  over([x, z]) {
    const near = (o, r) => Math.hypot(x - o[0], z - o[1]) < r, c = this.P.candles.findIndex(([a, b, r]) => near(this.at(a, b), r * this.q / this.U)); if (near([this.orb.x, this.orb.z], this.orb.r)) return { k: 'orb' }; if (c >= 0) return { k: 'candle', i: c }; if (near([this.hoard.x, this.hoard.z], this.hoard.r)) return { k: 'hoard' }; if (near(this.crest, this.crest[2]) && this.home.querySelector('.seal')?.offsetWidth) return { k: 'crest', s: (x - this.crest[0]) / this.crest[2] };
    const f = this.onFan(x, z); if (f >= 0) return { k: 'fan', i: f }; const [px, py, a] = this.P.pack, [X, Z] = this.at(px, py), g = this.q / this.U, dx = x - X, dz = z - Z, u = dx * Math.cos(a) - dz * Math.sin(a), v = dx * Math.sin(a) + dz * Math.cos(a); if (Math.abs(u) < .82 * g && Math.abs(v) < 1.14 * g) return { k: 'pack' }; return null;
  }
  down(e) {
    this.atop();
    if (e.button || !this.ready || e.target.closest('button,a,input')) return; if (this.card) return this.putBack(); const p = this.xy(e), b = this.pick(p, e.pointerType === 'mouse' ? .04 : .3), H1 = { x: e.clientX, y: e.clientY, t: e.timeStamp, trail: [], far: 0, lift: e.pointerType === 'mouse' ? 0 : 30 / this.U }; if (this.hands.size > 5) return; e.preventDefault(); try { this.home.setPointerCapture(e.pointerId); } catch { /* the pointer has gone already */ } this.hands.set(e.pointerId, H1); this.used();
    if (b) { H1.b = b; H1.hold = setTimeout(() => this.raise(H1, p), 170); } else if ((H1.o = this.over(p))) { if (H1.o.k === 'fan') this.lean(H1.o.i); } else { H1.sweep = true; this.world.hand = { x: p[0], z: p[1], u: 0, v: 0 }; H1.trail.push([e.timeStamp, ...p]); this.run(); }
  }
  raise(a, p) { clearTimeout(a.hold); if (a.up || !a.b || !this.world.b.includes(a.b)) return; a.up = true; this.world.lift(a.b); a.b.kind === 'die' ? audio.sfx('grab', { v: .4, rate: 1.1 }) : audio.knock('lift', { v: .8, pan: this.pan(a.b) }); this.carry(a, p); this.home.classList.add('carrying'); }
  carry(a, p) { const f = 1 - 2 / FAR; a.b.to = [p[0] * f, 2, (p[1] - a.lift) * f]; this.run(); }
  move(e) {
    const a = this.hands.get(e.pointerId), p = this.xy(e); if (!a) { if (e.pointerType === 'mouse') this.look(e.target.closest('button,a,input') ? null : p); return; } a.far = Math.max(a.far, Math.hypot(e.clientX - a.x, e.clientY - a.y)); a.trail.push([e.timeStamp, ...p]); while (a.trail.length > 2 && e.timeStamp - a.trail[0][0] > 100) a.trail.shift();
    if (a.b) { if (a.far > 6) this.raise(a, p); if (a.up) this.carry(a, p); } else if (a.o?.k === 'fan') { const i = this.onFan(...p); if (i >= 0) { a.o.i = i; this.lean(i); } } else if (a.sweep) { const [u, v] = this.speed(a, e.timeStamp); Object.assign(this.world.hand || {}, { x: p[0], z: p[1], u, v }); this.run(); }
  }
  speed(a, now) { const T = a.trail, f = T[0], l = T.at(-1), dt = (l[0] - f[0]) / 1000; return dt > .006 && now - l[0] < 90 ? [(l[1] - f[1]) / dt, (l[2] - f[2]) / dt] : [0, 0]; }
  up(e) {
    const a = this.hands.get(e.pointerId); if (!a) return; this.hands.delete(e.pointerId); clearTimeout(a.hold); const gone = e.type === 'pointercancel', w = this.world; if (a.sweep) { w.hand = null; return; } if (!this.hands.size) this.home.classList.remove('carrying');
    if (a.b) { if (!w.b.includes(a.b)) return; if (a.up) { const [u, v] = gone ? [0, 0] : this.speed(a, e.timeStamp); w.release(a.b, [u, 0, v]); } else if (!gone) this.tap(a.b); this.run(); return; }
    if (a.o && !gone && a.far < 14 || a.o?.k === 'fan' && !gone) this.use(a.o);
  }
  tap(b) { if (b.st === 'held') return; if (b.kind === 'coin') { this.world.flip(b); audio.knock('flip', { v: .9, pan: this.pan(b) }); } else { this.world.roll(b, Math.atan2(-b.p[2] * .8, -b.p[0] * .8) + rnd(-.9, .9)); audio.knock('dieC', { v: .4, pan: this.pan(b) }); } }
  // The mouse is over something: it says so.
  look(p) { const b = p && this.pick(p, .04), o = p && !b && this.over(p); if (b !== this.near) { this.near = b; this.fading = Math.max(this.fading || 0, .3); this.run(); } this.home.classList.toggle('graspable', !!b); this.home.classList.toggle('usable', !!o); if (!this.hands.size) this.lean(o?.k === 'fan' ? o.i : -1); }

  // ---- what happens on the table
  // Everything is heard where it is and as hard as it hits: a die's first knock, its last little rocks, a coin on wood, on gold or on glass.
  pan(b) { return b.p[0] / (this.W / 2 / this.U) * .6; }
  heard(k, b, x, y, on) {
    if (k === 'hit') this.knock(b, x, y, on?.is);
    else if (k === 'wobble') { if (this.world.b.filter(o => o.hum).length < 3) b.hum = audio.knock('wobble', { v: .34, pan: this.pan(b), rate: rnd(.92, 1.06) }); }
    else if (k === 'down') { b.hum?.end(.12, .02); b.hum = null; }
    else if (k === 'lies') { if (!y) return; const same = this.side === x; this.streak = same ? this.streak + 1 : 1; this.side = x; this.pop(b, x === 'heads' ? 'Heads' : 'Tails', this.streak > 2 ? `${this.streak} in a row` : ''); } else if (k === 'edge') { this.pop(b, 'On its edge!', 'One in two hundred'); say('edge', .2); audio.sfx('trigger'); }
    else if (k === 'rolled') { this.pop(b, String(x), '', x === 20 ? 'crit' : x === 1 ? 'fail' : ''); if (x === 20) { audio.sfx('nat20'); say('nat20', .5); this.rain(); } else if (x === 1) { audio.sfx('nat1'); say('nat1', .5); const i = lit.lastIndexOf(true); if (i >= 0) setTimeout(() => !this.dead && this.snuff(i), 900); } }
    else if (k === 'home') { b.hum?.end(); audio.knock('heap', { v: .45, pan: this.pan(b) }); }
  }
  knock(b, x, y, is) {
    const at = Math.max(0, this.world.clock - this.from), pan = this.pan(b), die = b.kind === 'die', k = die ? Math.min(1.45, 1.45 * (x / 11) ** .85) : Math.min(1.25, 1.25 * (x / 20) ** .8), go = (n, v = 1, rate = 1, lp = die ? 2400 + x * 1500 : 5000 + x * 1100) => audio.knock(n, { v: k * v, rate, pan, at, lp }), wood = (v, rate, lp) => (die ? go(x > 6 ? 'dieA' : x > 2.4 ? 'dieB' : 'dieC', v, rate, lp) : go(x > 10 ? 'coinA' : x > 4 ? 'coinB' : 'coinC', v, rate, lp));
    if (y === 'die') return go('dice', .8); if (y === 'mixed') { go('clink', .5); return go('dieB', .5); } if (y === 'coin' || is === 'gold') { go('clink', die ? .7 : .85); return die && go('dieC', .5); }
    if (is === 'glass') return go('glass', die ? .8 : .7, die ? .85 : 1); if (is === 'dish') return wood(.6, .72, 1900); if (is === 'cards') return wood(.4, .8, 900); wood(y === 'wall' ? .7 : 1, y === 'wall' ? .88 : 1);
  }
  // Coins that slide are heard for as long as they slide, the fastest one most.
  rub(busy) { let top = 0, all = 0, x = 0; if (busy) for (const b of this.world.b) { if (b.kind !== 'coin' || b.st !== 'flat' || b.asleep || b.p[1] > .2) continue; const v = Math.hypot(b.u[0], b.u[2]) + Math.min(4, Math.abs(b.spin || 0)) * .12; if (v < .35) continue; all += v; x += this.pan(b) * v; top = Math.max(top, v); } audio.rubbing(all && Math.min(.85, .62 * (top / 14) ** .8 * (all / top) ** .3), .82 + Math.min(18, top) / 18 * .4, all && x / all); }
  pop(b, t, small, cls = '') { const [x, y] = this.px(b.p[0], b.p[2], b.p[1]), e = h('div.tpop', { class: cls + (t.length < 3 ? ' num' : '') }, h('b', t), small && h('small', small)); e.style.left = Math.min(this.W - 46, Math.max(46, x)) + 'px'; e.style.top = Math.max(64, y - (b.kind === 'die' ? S : R) * this.U) + 'px'; this.pops.append(e); while (this.pops.children.length > 6) this.pops.firstChild.remove(); setTimeout(() => e.remove(), 1900); }
  // A natural 20: it rains money.
  rain() { const n = this.P.w === 10 ? 10 : 18, w = this.world, [a, b, c, d] = w.room; for (let i = 0; i < n; i++) setTimeout(() => { if (this.dead || !this.r) return; const o = this.coin(0, 0, { p: [rnd(a * .9, b * .9), 13, rnd(c * .9, d * .9)], u: [rnd(-2, 2), -4, rnd(-2, 2)], L: [rnd(-1.4, 1.4), 0, rnd(-1.4, 1.4)], fresh: true }); setTimeout(() => { o.fresh = false; }, 3000); this.run(); }, 350 + i * 70); setTimeout(() => audio.knock('rain', { v: 1.2 }), 500); }
  use(o) {
    if (o.k === 'candle') lit[o.i] ? this.snuff(o.i) : this.kindle(o.i); else if (o.k === 'hoard') { audio.knock('pour', { v: 1, pan: this.pan({ p: [this.hoard.x] }) }); this.r && this.spill(touch() ? 5 : 7); } else if (o.k === 'orb') this.ask(); else if (o.k === 'pack' || o.k === 'fan') this.deal(o); else if (o.k === 'crest') this.gang(o.s);
  }

  // ---- candles. Behind each there's the same table without its light, let through where that candle stood.
  candles() { this.hall.querySelectorAll('.desk').forEach(d => { if (d.querySelector('.dark')) return; const P = PLACES[d.classList.contains('up') ? 'p' : 'l'], src = `url(assets/menu/desk${d.classList.contains('up') ? 'pd' : 'd'}.webp)`; d.prepend(...P.candles.map(([x, y, r], i) => h('i.dark', { dataset: { c: i }, style: { backgroundImage: src, '--x': 50 + x / P.w * 100 + '%', '--y': 50 - y / P.h * 100 + '%', '--r': (r > 1.5 ? 46 : 26) * (P.w === 10 ? 1.5 : 1) + '%' } })), h('i.dark.all', { style: { backgroundImage: src } })); }); this.glows(); }
  glows() { const all = !lit.some(Boolean); this.hall.classList.toggle('dim', all); this.home.classList.toggle('dim', all); this.hall.querySelectorAll('.dark[data-c]').forEach(e => e.classList.toggle('on', !lit[e.dataset.c])); this.hall.querySelectorAll('.glow[data-c]').forEach(e => e.classList.toggle('out', !lit[e.dataset.c])); this.fading = 1.4; this.run(); return all; }
  // Candles off the edge of a small screen go with the ones you can see.
  others() { const see = this.P.candles.map(([x, y]) => { const [a, b] = this.px(...this.at(x, y)); return a > -20 && a < this.W + 20 && b > -20 && b < this.K + 20; }), on = lit.some((l, i) => l && see[i]); see.forEach((s, i) => { if (!s) lit[i] = on; }); }
  snuff(i) { lit[i] = false; this.others(); audio.sfx('blow'); audio.sfx('puff', { v: .5, at: .08 }); this.smoke(i); if (this.glows()) { say('dark', .9); this.stare(6000); } }
  kindle(i) { lit[i] = true; this.others(); audio.sfx('flame'); this.glows(); }
  smoke(i) { if (this.calm) return; const [x, y, r] = this.P.candles[i], [X, Z] = this.at(x, y), big = r > 1.5, at = big ? [[-.55, -.5], [.55, -.62], [.15, .55], [-1.05, .45], [1.15, .35]] : [[0, 0]]; for (const [a, b] of at) for (let k = 0; k < 2; k++) { const f = r / 2.22 * this.q / this.U, [px, py] = this.px(X + a * f, Z + b * f), e = h('i.wisp', { style: { left: px + 'px', top: py + 'px', animationDelay: k * 260 + 'ms', '--dx': rnd(-26, 26) + 'px' } }); this.pops.append(e); setTimeout(() => e.remove(), 2700); } }

  // ---- the crystal ball
  ask() {
    this.hush(); this.said = this.said.length >= FORTUNES.length - 3 ? this.said.slice(-3) : this.said; const i = any(FORTUNES.map((_, k) => k).filter(k => !this.said.includes(k))); this.said.push(i); audio.sfx('orb'); const [x, y, r] = this.P.orb, P = this.P, face = any(['W', 'U', 'B', 'R', 'G']); const fx = h('i.orbfx', { style: { left: 50 + x / P.w * 100 + '%', top: 50 - y / P.h * 100 + '%', width: r * 1.72 / P.w * 100 + '%' } }, h('i'), h('span.osym', sym(face))); this.desk.append(fx); const my = this.vision = { fx };
    setTimeout(() => { if (this.vision !== my || this.dead) return; const [X, Y] = this.px(this.orb.x, this.orb.z), b = my.b = h('div.omen', { role: 'status' }, h('p', FORTUNES[i])); this.home.append(b); const w = b.offsetWidth, k = b.offsetHeight, R0 = this.orb.r * this.U; b.style.left = Math.min(this.W - w - 10, Math.max(10, X - w * .72)) + 'px'; b.style.top = Math.max(10, Y - R0 - k - 14) + 'px'; b.style.setProperty('--ax', X - b.offsetLeft + 'px'); say('omen' + (i + 1)); my.t = setTimeout(() => this.vision === my && this.hush(), 5600); }, this.calm ? 60 : 900);
  }
  hush() { const v = this.vision; if (!v) return; this.vision = null; clearTimeout(v.t); v.fx.classList.add('off'); v.b?.classList.add('off'); setTimeout(() => { v.fx.remove(); v.b?.remove(); }, 450); }

  // ---- cards: a fan of them where there's room, and a deck
  fan() { document.querySelectorAll('.desk .fcard').forEach(e => e.remove()); const P = PLACES.l, [x, y, a, n] = P.fan, d = this.hall.querySelector('.desk:not(.up)'); this.cards = Array.from({ length: n }, (_, i) => { const t = a + (i - (n - 1) / 2) * .24, X = x - 2.6 * Math.sin(t) + 2.6 * Math.sin(a), Y = y + 2.6 * Math.cos(t) - 2.6 * Math.cos(a), e = h('i.fcard', { style: { left: 50 + X / P.w * 100 + '%', top: 50 - Y / P.h * 100 + '%', '--a': -t + 'rad' } }); d.append(e); return { e, X, Y, t }; });
    // Real card backs lie on the pack that's painted on the table.
    for (const d of this.hall.querySelectorAll('.desk')) { const P = PLACES[d.classList.contains('up') ? 'p' : 'l'], [x, y, a] = P.pack; d.append(h('i.fcard.fpack', { style: { left: 50 + x / P.w * 100 + '%', top: 50 - y / P.h * 100 + '%', width: 163 / P.w + '%', '--a': -a + 'rad' } })); } this.hall.querySelectorAll('.fcard').forEach(e => e.replaceChildren(backImg('classic', ''))); }
  onFan(x, z) { if (!this.P.fan) return -1; const g = this.q / this.U; for (let i = this.cards.length - 1; i >= 0; i--) { const c = this.cards[i], [X, Z] = this.at(c.X, c.Y), dx = x - X, dz = z - Z, u = dx * Math.cos(c.t) - dz * Math.sin(c.t), v = dx * Math.sin(c.t) + dz * Math.cos(c.t); if (Math.abs(u) < .82 * g && v > -1.14 * g - (this.leaning === i ? 0 : 0) && v < (this.leaning === i ? 1.5 : 1.14) * g) return i; } return -1; }
  lean(i) { if (i === this.leaning) return; this.leaning = i; this.cards?.forEach((c, k) => c.e.classList.toggle('up', k === i)); if (i >= 0) audio.sfx('hover', { v: .5 }); }
  // Draws a real card, from one of the decks on this device.
  async deal(o) {
    if (this.card) return this.putBack(); const my = { at: performance.now() }, g = this.q, fan = o.k === 'fan' ? this.cards[o.i] : null, [px, py, pa] = fan ? [fan.X, fan.Y, fan.t] : o.k === 'crest' ? [0, 0, .4] : this.P.pack, [X, Z] = o.k === 'crest' ? [this.crest[0] - this.crest[2] * .9, this.crest[1] + this.crest[2] * .4] : this.at(px, py), [x, y] = this.px(X, Z), w = Math.min(320, this.W * .74, (this.K - 120) * .717), face = h('img.tface', { alt: '', draggable: false }), name = h('b'), el = h('button.tcard', { type: 'button', 'aria-label': 'Put the card back', style: { width: w + 'px', '--fx': x - this.W / 2 + 'px', '--fy': y - this.K / 2 + 'px', '--fa': -pa + 'rad', '--fs': 1.63 * (o.k === 'crest' ? .5 * g : g) / w }, onclick: () => performance.now() - my.at > 350 && this.putBack() }, h('i.tin', backImg('classic', 'tback'), face), h('span', name, h('small', 'Tap to put it back')));
    my.el = el; my.from = fan?.e; this.card = my; this.hush(); this.home.append(el); fan?.e.classList.add('gone'); this.lean(-1); audio.sfx('draw'); el.offsetWidth; el.classList.add('on');
    try { const ds = await (this.pool ||= this.app.decks()), l = any(ds.filter(d => d.cards?.length)).cards.filter(c => !/Basic Land/.test(c.def.faces?.[0]?.type || c.def.type || '')), c = any(l), url = await faceUrl(c.def, 0); face.src = url; await Promise.race([face.decode(), wait(6000)]).catch(() => {}); await wait(this.calm ? 0 : 260); if (this.card !== my) return; name.textContent = c.def.name || c.def.faces?.[0]?.name || ''; face.alt = name.textContent; el.classList.add('shown'); audio.sfx('tap2'); if (c.commander || /Legendary/.test(c.def.faces?.[0]?.type || '')) audio.sfx('trigger', { at: .2, v: .7 }); } catch { if (this.card === my) this.putBack(); }
  }
  putBack() { const c = this.card; if (!c) return; this.card = null; c.el.classList.remove('shown', 'on'); audio.sfx('draw', { v: .7, rate: .9 }); setTimeout(() => { c.el.remove(); c.from?.classList.remove('gone'); }, this.calm ? 60 : 420); }

  // ---- the seal. Its left side deals a card, its right side throws a die, and the middle pays out coins. The stones all light up.
  stare(ms = 900) { const e = this.home.querySelector('.seal'); if (!e) return; e.classList.add('flare'); clearTimeout(this.st); this.st = setTimeout(() => e.classList.remove('flare'), Math.min(ms, 1600)); }
  gang(s) {
    this.stare(1300); audio.sfx('trigger', { v: .6 }); if (s < -.42) return this.deal({ k: 'crest' }); if (!this.r) return; const w = this.world, [x, z, r] = this.crest;
    if (s > .42) { const b = this.dice.filter(d => d.st !== 'held').sort((a, c) => (c.asleep || 0) - (a.asleep || 0))[0]; if (!b) return; w.wake(b); w.stir(b); b.st = 'free'; b.t = 0; b.thrown = true; b.p = [x + r * .9, 1.6, z + r * .4]; const v = rnd(8, 13), a = rnd(.2, 1.1); b.u = [Math.cos(a) * v, 9, Math.sin(a) * v]; b.L = [b.u[2] * .18, rnd(-1, 1), -b.u[0] * .18]; audio.knock('dieC', { v: .4 }); return this.run(); }
    for (let i = 0; i < 6; i++) { const a = rnd(0, 6.283), v = rnd(7, 13), b = this.coin(x, z, { p: [x, 1.2, z + r * .5], u: [Math.cos(a) * v, rnd(10, 16), Math.sin(a) * v], L: [rnd(-1, 1), 0, rnd(-1, 1)], fresh: true }); setTimeout(() => { b.fresh = false; }, 2500); } audio.knock('pour', { v: .7 }); say('gang', .15); this.run();
  }

  // ---- the first time, two small signs say what to do
  used() { if (prefs.toyed) return; savePrefs({ toyed: true }); this.pops.querySelectorAll('.tsign').forEach(e => { e.classList.add('off'); setTimeout(() => e.remove(), 400); }); }
  async hint() { await wait(this.calm ? 300 : 3000); if (this.dead || prefs.toyed || !this.r) return; const c = this.world.b.filter(b => b.kind === 'coin' && b.asleep).sort((a, b) => Math.abs(b.p[0]) - Math.abs(a.p[0]))[0], narrow = this.P.w === 10, signs = narrow ? [[this.dice[0], 'Throw me']] : [[this.dice[0], 'Throw me'], [c, touch() ? 'Tap me' : 'Flip me']]; for (const [b, t] of signs) if (b) { const [x, y] = this.px(b.p[0], b.p[2]), e = h('div.tsign', { class: narrow ? 'side' : '' }, t); e.style.left = narrow ? x - S * this.U - 8 + 'px' : Math.min(this.W - 50, Math.max(50, x)) + 'px'; e.style.top = narrow ? y + 'px' : y - (b.kind === 'die' ? S : R) * this.U - 6 + 'px'; this.pops.append(e); if (!narrow && this.hides(e)) e.remove(); else if (narrow && this.hides(e)) { e.classList.remove('side'); e.style.left = Math.min(this.W - 50, Math.max(50, x)) + 'px'; e.style.top = y - S * this.U - 6 + 'px'; if (this.hides(e)) e.remove(); } } }
  // Is something people need to read or press under this sign?
  hides(e) { const a = e.getBoundingClientRect(); return [...this.home.querySelectorAll('.box,.hbar .mename,.hbar .ibtn')].some(o => { const b = o.getBoundingClientRect(); return a.left < b.right && a.right > b.left && a.top < b.bottom - 4 && a.bottom > b.top; }); }

  close() {
    if (this.dead) return; this.dead = true; if (open === this) open = null; if (this.r && met) kept = { W: this.W, K: this.K, coins: this.world.b.filter(b => b.kind === 'coin' && b.asleep).map(b => ({ x: b.p[0], y: b.p[1], z: b.p[2], q: b.q })), dice: this.dice.map(b => ({ die: b.die, x: b.p[0], z: b.p[2], q: b.asleep ? b.q : null })) };
    this.off.forEach(f => f()); clearTimeout(this.rs); clearTimeout(this.st); this.vision?.fx.remove(); this.vision?.b?.remove(); this.card?.el.remove(); this.cards?.forEach(c => c.e.classList.remove('gone', 'up')); lit.fill(true); this.hall?.classList.remove('dim'); this.hall?.querySelectorAll('.dark').forEach(e => e.classList.remove('on')); this.hall?.querySelectorAll('.glow').forEach(e => e.classList.remove('out')); this.unstage(); this.pops.remove();
  }
}
