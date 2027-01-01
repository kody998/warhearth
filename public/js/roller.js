// Picking dice up and throwing them. Tray is the physical part and works on any 3D scene. Roller brings it to the table:
// the roll for the first turn, a d20 a card asks for, and one you throw just because.
import * as THREE from 'three';
import { h, icon, btn, ibtn, sheet } from './ui.js';
import { inOut, easeIn } from './scene.js';
import { makeDie, makeTray, makeShade, shade, putAway, studio } from './dice.js';
import { DICE, LIVE, given, dieOf, fling, toss, tidy, dress, SIZE, INNER, TRAY } from '../shared/dice.js';
import { prefs } from './store.js';
import { spoken } from './crier.js';
import { isMine, mine, myDie } from './pics.js';
import { wearHere, worn } from './look.js';
import * as audio from './audio.js';
import { L } from './league.js';
import { prizeSheet } from './prizes.js';
import { has, howTo, prizeOf } from '../shared/rewards.js';
import { still as lessMotion } from './comfort.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), R = (a, b) => a + Math.random() * (b - a), LOW = SIZE * INNER, HOLD = 3.4, SMALL = .64, PARK = 4.55;
const small = () => matchMedia('(max-width:600px),(max-height:480px)').matches, say = (n, s = 0) => { if (spoken()) setTimeout(() => audio.voice(n, true), s * 1000); };
export const dieUrl = id => (isMine(id) && myDie(id)?.thumb) || `assets/dice/${given(id)?.id || 'shadow'}.webp`, byHand = () => prefs.handDice !== false;

export class Tray {
  // scene, camera, canvas and quality come from whoever owns the picture. `y` is how high the floor of the tray lies.
  constructor(o) { Object.assign(this, { y: 0, room: TRAY, calm: false, q: 'medium', dice: [], t: 0, trail: [], pace: .016 }, o); this.g = new THREE.Group(); this.g.position.y = this.y; }
  async load() { this.body = await makeTray(); this.g.add(this.body); if (!this.gone) this.scene.add(this.g); return this; }
  async add(o) {
    const mesh = await makeDie(o.die, this.q); if (this.gone) return null; const d = { a: 0, state: 'wait', size: 1, pos: V(), q: Q().random(), w: V(.3, .7, .2), mesh, seed: R(0, 9), ...o }; d.turn = Q().setFromAxisAngle(UP, d.a); d.shade = makeShade(this.body); d.pos.copy(this.spot(d, 0, 2.2, 6)); this.g.add(mesh); this.dice.push(d); return d;
  }
  async repaint(d, die) { const m = await makeDie(die, this.q); if (this.gone || !this.dice.includes(d)) return; d.mesh.removeFromParent(); d.mesh = m; d.die = die; this.g.add(m); }
  remove(d) { d.mesh.removeFromParent(); d.shade.removeFromParent(); this.dice = this.dice.filter(x => x !== d); if (this.mine === d) this.mine = null; }
  // A place in front of one player: x to their right, z towards them.
  spot(d, x, y, z) { return V(x, y, z).applyQuaternion(d.turn); }
  // Your own die, ready to be picked up. `rest` says where on the screen it waits.
  hand(d, rest) { d.state = 'hand'; this.mine = d; this.rest = rest; this.held = null; d.pos.y = HOLD; }
  // Where a finger is, on the level the die is carried at.
  under(x, y) { const r = this.canvas.getBoundingClientRect(), c = this.camera, v = V((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2, .5).unproject(c).sub(c.position).normalize(), k = (this.g.position.y + HOLD - c.position.y) / Math.min(-.05, v.y), p = v.multiplyScalar(k).add(c.position); p.sub(this.g.position); const l = Math.hypot(p.x, p.z), m = Math.min(1, 12.5 / (l || 1)); return V(p.x * m, HOLD, p.z * m); }
  grab(e) { const d = this.mine; if (d?.state !== 'hand' || this.held) return false; this.held = { id: e.pointerId, lift: e.pointerType === 'mouse' ? 0 : 44, at: e.timeStamp, x: e.clientX, y: e.clientY, far: 0, p: null }; this.trail = []; this.drag(e); audio.sfx('grab'); return true; }
  drag(e) { const k = this.held; if (!k || e.pointerId !== k.id) return; k.far = Math.max(k.far, Math.hypot(e.clientX - k.x, e.clientY - k.y)); k.p = this.under(e.clientX, e.clientY - k.lift); const now = e.timeStamp; this.trail.push({ t: now, p: k.p }); while (this.trail.length > 2 && now - this.trail[0].t > Math.max(110, this.pace * 2600)) this.trail.shift(); }
  // Let go. However the hand was moving is how the die flies.
  drop(e) {
    const k = this.held, d = this.mine; if (!k || e.pointerId !== k.id) return; this.held = null; if (e.type === 'pointercancel') return; const now = e.timeStamp, T = this.trail, a = T[0], b = T.at(-1), dt = (b.t - a.t) / 1000, u = V(); if (dt > .008 && now - b.t < Math.max(90, this.pace * 2200)) u.copy(b.p).sub(a.p).divideScalar(dt); u.y = 0; let v = u.length();
    if (k.far < 12 && now - k.at < 320) return this.onthrow?.(d, toss()); const inside = Math.hypot(d.pos.x, d.pos.z) < 4.6; if (v < 7 && !inside) return this.onweak?.(); if (v > 42) { u.multiplyScalar(42 / v); v = 42; }
    const w = V().crossVectors(UP, u).multiplyScalar(.85).add(V(R(-7, 7), R(-7, 7), R(-7, 7))); if (w.length() < 9) w.setLength(9); this.onthrow?.(d, tidy([d.pos.x, d.pos.y, d.pos.z, u.x, Math.min(7, v * .14), u.z, w.x, w.y, w.z, d.q.x, d.q.y, d.q.z, d.q.w]));
  }
  // Off it goes. The number may still be on its way from the server; the die slows down in the air until it's there.
  cast(d, v, n = null) {
    const back = -d.a, c = Math.cos(back), s = Math.sin(back), others = this.dice.filter(o => o !== d && o.end && !o.parked).map(o => [o.end.x * c + o.end.z * s, -o.end.x * s + o.end.z * c]); d.from = d.pos.clone(); d.r = fling(v, others, this.room); d.end = V(d.r.at[0], LOW, d.r.at[1]).applyQuaternion(d.turn); d.state = 'fly'; d.clock = this.calm ? d.r.time : 0; d.hit = 0; d.parked = false; d.size = 1; d.n = null; d.mesh.userData.mood = 0; d.fix = Q(); if (n) this.number(d, n); return d.landed = new Promise(r => { d.done = r; });
  }
  number(d, n) { d.n = n; d.fix = Q().fromArray(dress(d.r, n, d.turn.toArray())); }
  // Glides somewhere and stays there.
  move(d, to, size = 1, dur = .55, arc = .8) { const p = d.pos.clone(), s = d.size, t0 = this.t, id = d.mv = Math.random(); d.state = 'rest'; return new Promise(done => { (this.tweens ||= new Set()).add(() => { if (d.mv !== id) return true; const x = Math.min(1, (this.t - t0) / dur), k = inOut(x); d.pos.lerpVectors(p, to, k); d.pos.y += Math.sin(x * Math.PI) * arc; d.size = s + (size - s) * k; if (x >= 1) done(); return x >= 1; }); }); }
  tick(dt) {
    this.pace += (Math.min(dt, .2) - this.pace) * .1; dt = Math.min(dt, .05); this.t += dt; for (const f of this.tweens || []) if (f()) this.tweens.delete(f); const q = Q();
    for (const d of this.dice) {
      if (d.state === 'wait') { const to = this.spot(d, 0, 2.15 + Math.sin(this.t * 1.6 + d.seed) * .14, 5.9); d.pos.lerp(to, 1 - Math.exp(-dt * 7)); d.size += (.86 - d.size) * dt * 6; }
      if (d.state === 'hand') {
        const k = this.held, was = d.pos.clone(), to = k?.p || this.rest?.() || V(0, HOLD, 8); d.pos.lerp(to, 1 - Math.exp(-dt * (k ? 26 : 9))); if (!k) d.pos.y = HOLD + Math.sin(this.t * 2.1) * .16; const u = d.pos.clone().sub(was).divideScalar(dt || .016); d.size += (1.06 - d.size) * dt * 8;
        if (k) { const push = V().crossVectors(UP, u).multiplyScalar(.7); d.w.lerp(push, 1 - Math.exp(-dt * 9)); if (d.w.length() < 1.2) d.w.addScaledVector(V(.4, 1, .2), dt * 3); if (this.u && u.dot(this.u) < 0 && u.length() > 9 && performance.now() - (this.rat || 0) > 120) { this.rat = performance.now(); audio.sfx('rattle', { v: Math.min(1, u.length() / 30), rate: R(.92, 1.1) }); d.w.add(V(R(-9, 9), R(-9, 9), R(-9, 9))); } this.u = u; } else { d.w.lerp(V(.35, .8, .2), 1 - Math.exp(-dt * 2.4)); this.u = null; }
      }
      if (d.state === 'wait' || d.state === 'hand') { const l = d.w.length(); if (l > .001) d.q.premultiply(q.setFromAxisAngle(d.w.clone().divideScalar(l), l * dt)).normalize(); }
      if (d.state === 'fly') {
        const r = d.r, end = r.time; d.clock = d.n ? d.clock + dt : Math.min(end * .42, d.clock + dt); while (d.hit < r.hits.length && r.hits[d.hit].t <= d.clock) { const x = r.hits[d.hit++]; d.mesh.userData.hit = Math.min(1, x.power / 15); this.onhit?.(d, x.power); if (!this.calm) audio.sfx('clack', { v: Math.min(1, .12 + x.power / 17), rate: (x.kind === 1 ? .84 : x.kind === 2 ? 1.18 : 1) * R(.93, 1.08) }); }
        const x = Math.min(r.path.length - 1.001, d.clock / r.step), i = Math.floor(x), k = x - i, a = r.path[i], b = r.path[i + 1]; d.pos.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k).applyQuaternion(d.turn); if (d.clock < .13 && !this.calm) d.pos.lerpVectors(d.from, d.pos, d.clock / .13); d.q.set(a[3], a[4], a[5], a[6]).slerp(q.set(b[3], b[4], b[5], b[6]), k).multiply(d.fix).premultiply(d.turn);
        if (d.clock >= end && d.n) { d.state = 'rest'; d.pos.copy(d.end); d.mesh.userData.mood = d.n === 20 ? 1 : d.n === 1 ? -1 : 0; this.onland?.(d); d.done(d); }
      }
      d.mesh.position.copy(d.pos); d.mesh.quaternion.copy(d.q); d.mesh.scale.setScalar(SIZE * d.size); shade(d.shade, d.pos, d.size);
    }
  }
  dispose() { this.gone = true; this.g.removeFromParent(); this.body?.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.body?.userData.blob.dispose(); for (const d of this.dice) { d.shade.geometry.dispose(); d.shade.material.dispose(); } this.dice = []; }
}

// color, second color, kind of spark, how they fall, kind of ring, sound
const LAND = { 'deep-dragon': ['R', '#ffb13a', 1, -2.2, 5, 'burst'], 'deep-kraken': ['U', '#8ff4ff', 0, 9, 3, 'water'], 'deep-clockwork': ['#ffb64a', '#fff0c0', 1, 7, 2, 'clash'], 'deep-grove': ['G', '#ffc2d8', 0, 1.1, 1, 'heal'], 'deep-boneyard': ['#3dffa0', '#c8ffe2', 2, -2.6, 1, 'bones'], 'deep-stars': ['#a78bff', '#ffffff', 1, 0, 2, 'exile'] };
export class Roller {
  constructor(game) { this.g = game; this.mode = null; this.jobs = []; }
  get s() { return this.g.stage; } get v() { return this.g.view; }
  get busy() { return !!this.mode || this.jobs.length > 0; }
  // How much room the words above and below the tray take.
  pads() { const { w, h } = this.s; return w / h < .8 ? [Math.min(120, h * .16), Math.min(190, h * .25)] : h < 480 ? [4, 4] : [98, 146]; }
  shot() {
    const { w, h } = this.s, port = w / h < .8, low = h < 480, pol = port ? .44 : low ? .34 : .5, d = low ? 23.5 : this.s.fit(port ? 13.6 : 14.8, port ? 13 : 12.6, pol), e = this.eye; return e ? { az: 0, pol: pol * .82, d: d * e.k, x: e.x, z: e.z, fov: 38 } : { az: 0, pol, d, x: 0, z: low ? .6 : .3, fov: 38 };
  }
  // The game says what's going on. Everything the screen shows follows from it.
  hear(v, events) {
    if (v.first && v.status === 'playing') { if (this.mode !== 'first') { if (this.mode) this.end(true); this.start(v); } else if (this.up) this.follow(v); }
    else if (this.mode === 'first' && !this.won) { const e = events.find(x => x.e === 'first'); if (e && this.up && !this.s.calm) this.crown(e.pid); else this.end(); }
    const rolls = events.filter(e => e.e === 'roll' && e.sides === 20 && e.v); if (rolls.length && v.status !== 'lobby') this.asked(rolls);
  }
  // Does this news belong to the dice? Then the words for it wait until they've landed.
  takes(e) { return e.e === 'roll' && e.sides === 20 && !!e.v; }

  // ---- setting up and clearing away
  async set(mode) {
    const g = this.g, s = this.s; this.mode = mode; this.up = false; this.eye = null; this.stage = s; g.root.classList.add('rolling'); document.querySelectorAll('.sheetwrap').forEach(x => x.remove()); this.labs = new Map(); g.panel.hidden || g.select?.(null);
    this.el = h('div.rolls', this.head = h('div.rhead', { role: 'status', 'aria-live': 'polite' }), this.tags = h('div.rtags'), this.foot = h('div.rfoot')); g.root.append(this.el); const T = this.tray = new Tray({ scene: s.scene, camera: s.camera, canvas: s.renderer.domElement, q: s.q, y: .95, calm: s.calm, room: mode === 'first' ? 3.95 : TRAY, onland: d => this.landed(d), onhit: (d, k) => this.hit(d, k) }); T.g.visible = false;
    this.el.addEventListener('pointerdown', e => { if (e.target.closest('button') || !this.up) return; if (T.grab(e)) { e.preventDefault(); try { this.el.setPointerCapture(e.pointerId); } catch { /* the pointer has gone already */ } this.el.classList.add('held'); } }); this.el.addEventListener('pointermove', e => T.drag(e)); for (const k of ['pointerup', 'pointercancel']) this.el.addEventListener(k, e => { this.el?.classList.remove('held'); T.drop(e); });
    T.onweak = () => { this.hint?.classList.remove('nudge'); this.hint?.offsetWidth; this.hint?.classList.add('nudge'); }; T.onthrow = (d, v) => this.thrown(d, v); this.key = e => { if (e.target.matches?.('input,textarea,button') || !T.mine || ![' ', 'Enter'].includes(e.key)) return; e.preventDefault(); e.stopImmediatePropagation(); this.auto(); }; addEventListener('keydown', this.key, true); g.net.gate?.(true); await T.load(); return T;
  }
  // Before it comes down, everything on it is handed to the graphics chip, so it falls without a hitch.
  primed(T) { this.s.ready.keep('tray' + T.dice.map(d => d.mesh.material.type).sort().at(-1), T.g); return this.s.ready.prep(T.g); }
  // The tray comes down onto the table.
  async drop(T) { T.g.visible = true; this.g.board.back = null; this.g.pads(true); this.el.classList.add('on'); if (this.s.calm) return; const y = T.y; T.g.position.y = y + 16; audio.sfx('tray'); await this.s.anim(.42, x => { T.g.position.y = y + 16 * (1 - x); }, easeIn); this.s.slam(.7); this.g.fx.burst(V(0, .3, 0), { color: '#b99a78', n: 40, speed: 9, flat: true, dur: 1, grav: 0, size: .7, hdr: .28, r: 6 }); this.s.anim(.26, (_, x) => { T.g.position.y = y + Math.sin(x * Math.PI) * .28; }); }
  async end(now) {
    if (!this.mode) return; const T = this.tray, el = this.el, s = this.stage, g = this.g; this.mode = null; this.tray = null; this.won = false; this.up = false; this.eye = null; removeEventListener('keydown', this.key, true); g.root.classList.remove('rolling'); el?.classList.remove('on'); setTimeout(() => el?.remove(), now ? 0 : 350);
    if (g.stage === s && s.on) { g.pads(true); g.board.relook(); } if (!now && T && !s.calm && s.on) { this.leaving = T; await s.anim(.4, x => { T.g.position.y = T.y + 17 * x; }, easeIn); this.leaving = null; } T?.dispose(); if (!this.mode) putAway(); const f = this.after; this.after = null; f?.forEach(x => x());
    if (this.mode) return; if (this.jobs.length) return this.next(); g.net.gate?.(false); if (g.stage?.on && g.ready) g.drawAll();
  }
  destroy() { removeEventListener('keydown', this.key, true); this.jobs = []; this.mode = null; this.tray?.dispose(); this.tray = null; putAway(); }
  frame(dt) {
    this.leaving?.tick(dt); const T = this.tray, s = this.s; if (!T?.body) return; T.tick(dt); s.moved = true; if (!this.el.classList.contains('on')) return; Object.assign(s.goal, this.shot()); this.g.board.arriving = null;
    for (const [d, e] of this.labs) { const p = s.screen(d.pos.clone().add(T.g.position).add(V(0, d.state === 'wait' ? -.9 : 0, d.state === 'wait' ? .4 : SIZE * d.size * 1.12))), hide = d.state === 'hand' || d.state === 'fly' || !p.ok || this.pop?.some(x => x.d === d); e.classList.toggle('off', hide); const w = Math.min(s.w - 52, Math.max(52, p.x)); e.style.transform = `translate(${w.toFixed(1)}px,${p.y.toFixed(1)}px) translateX(-50%)`; }
    if (this.pop) for (const x of this.pop) { const p = s.screen(x.d.pos.clone().add(T.g.position)); x.el.style.left = p.x + 'px'; x.el.style.top = p.y + 'px'; }
  }
  resting(T) { const { w, h } = this.s, low = h < 480; return T.under(w / 2, low ? h * .87 : h - this.pads()[1] * (w / h < .8 ? 1.06 : 1.14)); }
  title(a, b) { this.head.replaceChildren(h('h2', a), b ? h('p', b) : ''); this.head.classList.remove('in'); this.head.offsetWidth; this.head.classList.add('in'); }
  tag(d, name, color) { const e = h('div.rtag', { style: { '--pc': color } }, h('span', name)); this.labs.set(d, e); this.tags.append(e); return e; }
  seatAngle(pid) { return this.g.board.seats.get(pid)?.a || 0; }
  // Your die is in your hand.
  ready(d, more) { const T = this.tray; /* the tray it lies over, which may be on its way out already */ T.hand(d, () => this.resting(T)); this.foot.replaceChildren(this.hint = h('p.rhint', h('b', 'Throw your die'), h('span', matchMedia('(pointer:coarse)').matches ? 'Drag it, then flick it into the tray' : 'Drag it, then let go as you swing')), h('div.row.mid', btn('Roll it for me', 'swirl', () => this.auto(), 'sm quiet'), more)); this.foot.classList.add('on'); }
  auto() { const T = this.tray, d = T?.mine; if (d?.state === 'hand' && this.up) { T.held = null; this.thrown(d, toss()); } }
  thrown(d, v) { if (!d || d.state !== 'hand') return; this.foot.classList.remove('on'); this.tray.mine = null; audio.sfx('whoosh', { v: .5, rate: 1.15 }); this.release?.(d, v); }
  // Dice with somebody in them leave something behind wherever they hit, and land in their own way.
  hit(d, k) { const A = LAND[d.die]; if (!A || k < 3 || this.s.calm) return; const p = d.pos.clone().add(this.tray.g.position); p.y = Math.max(1.02, p.y - SIZE * .7); this.g.fx.burst(p, { color: A[0], n: Math.min(26, 6 + k * 1.4 | 0), speed: 1.6 + k * .22, up: 1, dur: .7, kind: A[2], size: .2, grav: A[3] }); }
  // A die has come to rest.
  landed(d) {
    const s = this.s, fx = this.g.fx, p = d.pos.clone().add(this.tray.g.position), col = this.v.players[d.pid]?.color || '#edbb5c', me = d.pid === this.v.me; const e = this.labs.get(d); if (e) { e.querySelector('b')?.remove(); e.append(h('b', String(d.n))); e.classList.toggle('crit', d.n === 20); e.classList.toggle('fail', d.n === 1); }
    const A = LAND[d.die]; if (A && !s.calm) { const q = p.clone().setY(1.04), big = d.n === 20 ? 1.7 : 1; fx.ring(q, { color: A[0], r: 2.4 * big, mode: A[4], dur: .9, hdr: .75 }); fx.burst(p, { color: A[1], n: 46 * big | 0, speed: 3.4 * big, up: 1.6, dur: 1.3, kind: A[2], size: .24, grav: A[3] }); fx.light(p, A[0], 160 * big, .6); if (d.n !== 20 && d.n !== 1) audio.sfx(A[5], { v: .42 }); }
    if (d.n === 20) { audio.sfx('nat20'); if (me || this.solo) say('nat20', .5); fx.burst(p, { color: 'M', n: 120, speed: 9, up: 1.4, dur: 1.2, kind: 1 }); fx.ring(p.clone().setY(1.05), { color: 'M', r: 4.6, dur: .9 }); fx.beam(p.clone().setY(.95), { color: 'M', r: 1.1, h: 16, dur: 1.3 }); s.slam(1.1); fx.light(p, 'M', 300, .8); } else if (d.n === 1) { audio.sfx('nat1'); if (me || this.solo) say('nat1', .5); fx.burst(p, { color: '#4a2030', n: 60, speed: 2, up: 1.8, grav: -1.4, dur: 1.5, size: .6 }); } else { audio.sfx('settle', { v: me || this.solo ? 1 : .55 }); fx.ring(p.clone().setY(1.02), { color: col, r: 2.4, dur: .55 }); }
    if (me || this.solo) { const el = h('div.rnum', { class: d.n === 20 ? 'crit' : d.n === 1 ? 'fail' : '', 'aria-hidden': 'true' }, String(d.n)); this.tags.append(el); (this.pop ||= []).push({ d, el }); const eye = this.eye = { x: d.pos.x * .8, z: d.pos.z * .8, k: small() ? .74 : .66 }; s.wait(1.15).then(() => { el.classList.add('off'); setTimeout(() => el.remove(), 400); this.pop = this.pop?.filter(x => x.el !== el); if (this.eye === eye && this.mode === 'first') this.eye = null; }); }
  }

  // ---- who goes first
  async start(v) {
    const g = this.g, id = v.first.id, loading = (this.solo = false, this.set('first')), my = this.el; const T = await loading; if (this.el !== my) return; const ids = [v.me, ...v.order.filter(i => i !== v.me)].filter(i => v.players[i]); this.of = new Map(); this.k = v.first.k;
    for (const pid of ids) { const p = this.v.players[pid], d = await T.add({ pid, die: p.die, a: this.seatAngle(pid) }); if (this.el !== my || !d) return; d.mesh.visible = false; this.of.set(pid, d); this.tag(d, pid === v.me ? 'You' : p.name, p.color).classList.add('hid'); await new Promise(r => setTimeout(r, 16)); }
    await this.primed(T); await g.vs; if (this.el !== my) return; if (this.v.first?.id !== id) return this.end(); this.title('Roll for the first turn', 'Everyone throws. The highest number starts.'); say('rollfirst', .2); await this.drop(T); if (this.el !== my) return; for (const d of this.of.values()) { d.mesh.visible = true; this.labs.get(d).classList.remove('hid'); d.pos.y += 5; }
    // A throw that never got through (a dropped line, say) is sent once more when the die has landed, so nobody waits for it.
    this.release = (d, x) => { const n = this.v.first?.mine, k = d.sent = this.k; g.act({ a: 'throw', v: x }); T.cast(d, x, n).then(() => { const f = this.v.first; if (this.el === my && f?.id === id && f.k === k && !f.wait && !f.got[v.me]) g.act({ a: 'throw', v: x }); this.park(d); }); }; this.up = true; this.dealt = null; g.act({ a: 'tray' }); this.follow(this.v);
  }
  follow(v) {
    const f = v.first, T = this.tray; if (!f || !T) return; for (const [pid, d] of this.of) if (d.die !== dieOf(v.players[pid].die).id && !d.busy) { d.busy = true; T.repaint(d, dieOf(v.players[pid].die).id).then(() => { d.busy = false; }); }
    if (f.k !== this.k) { this.k = f.k; const names = f.who.map(i => (i === v.me ? 'you' : v.players[i].name)), list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0]; this.title('A tie!', `${list[0].toUpperCase() + list.slice(1)} roll again.`); say('tie'); audio.sfx('knock'); for (const [pid, d] of this.of) { const e = this.labs.get(d), on = f.who.includes(pid); if (on) { e.querySelector('b')?.remove(); e.classList.remove('crit', 'fail'); d.end = null; d.parked = false; d.mv = 0; d.state = 'wait'; d.sent = null; } else { e.classList.add('lost'); } } this.dealt = null; }
    if (f.wait) return; const mine = this.of.get(v.me); if (this.dealt !== f.k && f.who.includes(v.me) && !f.got[v.me]) { this.dealt = f.k; const go = () => { if (this.k !== f.k || !mine || mine.state === 'fly' || this.v.first?.got[v.me]) return; byHand() ? this.ready(mine, btn('Change die', 'die', () => this.swap(), 'sm quiet')) : this.release(mine, toss()); }; this.s.wait(f.k ? .7 : .35).then(go); }
    for (const pid of f.who) { const d = this.of.get(pid); if (!d || !f.got[pid] || d.sent === f.k) continue; d.sent = f.k; if (d === mine) { this.foot.classList.remove('on'); T.mine = null; T.held = null; } T.cast(d, f.thrown[pid], f.got[pid]).then(() => this.park(d)); }
  }
  async park(d) { const T = this.tray, k = this.k; await this.s.wait(d.pid === this.v.me ? 1.15 : .75); if (this.tray !== T || this.k !== k || d.state !== 'rest' || this.won) return; d.parked = true; T.move(d, T.spot(d, 0, LOW * SMALL, PARK), SMALL); }
  swap() { const f = this.v.first; if (!f || f.got[this.v.me]) return; const app = this.g.app || globalThis.warhearth; dieSheet({ now: worn(app, 'die'), quick: true, pick: id => wearHere(app, 'die', id) }); }
  async crown(pid) {
    const T = this.tray, d = this.of.get(pid), v = this.v, p = v.players[pid], me = pid === v.me, my = this.el; this.won = true; this.foot.classList.remove('on'); this.eye = null; this.title(me ? 'You go first' : `${p.name} goes first`, d?.n ? `With a ${d.n}.` : ''); this.el.classList.add('won'); this.el.style.setProperty('--pc', p.color); audio.sfx('banner'); if (me) say('gofirst', .25);
    for (const [q, e] of this.labs) e.classList.toggle('lost', q !== d); if (d) { d.mv = 0; d.parked = true; for (const o of T.dice) if (o !== d && o.end && !o.parked) { o.parked = true; T.move(o, T.spot(o, 0, LOW * SMALL, PARK), SMALL); } await T.move(d, V(0, LOW * 1.45, 0), 1.45, .6, 2); if (this.el !== my) return; const at = V(0, 1.1, 0), fx = this.g.fx; fx.ring(at, { color: 'M', r: 5, dur: .9 }); fx.burst(at.clone().setY(2.4), { color: 'M', n: 90, speed: 8, up: 1.3, dur: 1.3, kind: 1 }); fx.burst(at, { color: p.color, n: 60, speed: 6, flat: true, dur: 1.1, grav: 0 }); this.s.slam(.8); audio.sfx('coins', { v: .6 }); }
    await this.s.wait(1.9); if (this.el === my) this.end();
  }

  // ---- a card, or a player, asks for a d20
  asked(rolls) {
    const mine = this.own && rolls.find(e => e.pid === this.v.me); if (mine && this.mode === 'card') { const d = this.own; this.own = null; this.tray.number(d, mine.r[0]); return; } this.jobs.push(rolls); this.g.net.gate?.(true); if (!this.mode) this.next();
  }
  async next() {
    const job = this.jobs.shift(); if (!job) return; const g = this.g, v = this.v, me = v.me, my = {}, e0 = job[0], list = job.flatMap(e => e.r.map((n, i) => ({ pid: e.pid, n, v: e.v[i] || toss(), by: e.by, i }))).slice(0, 6), who = [...new Set(list.map(x => x.pid))], names = who.length > 2 ? 'Everyone rolls' : who.map(i => (i === me ? 'You' : v.players[i].name)).join(' and ') + (who.length > 1 || who[0] === me ? ' roll' : ' rolls'); this.run = my; this.solo = list.length === 1;
    const T = await this.set('card'); for (const x of list) { x.d = await T.add({ pid: x.pid, die: v.players[x.pid]?.die, a: this.seatAngle(x.pid) }); if (!x.d) return; x.d.mesh.visible = false; if (who.length > 1) this.tag(x.d, x.pid === me ? 'You' : v.players[x.pid].name, v.players[x.pid].color); } await this.primed(T); if (this.run !== my || this.mode !== 'card') return;
    this.title(e0.by || `${names} a d20`, e0.by ? `${names} a d20.` : ''); await this.drop(T); if (this.tray !== T) return; for (const x of list) x.d.mesh.visible = true; this.up = true; const hand = byHand() && !e0.fun && !this.s.calm && list.find(x => x.pid === me), all = []; list.filter(x => x !== hand).forEach((x, i) => { all.push(this.s.wait(.15 + i * .22).then(() => T.cast(x.d, x.v, x.n))); });
    if (hand) all.push(new Promise(ok => { this.release = (d, t) => T.cast(d, t, hand.n).then(ok); this.ready(hand.d); setTimeout(() => { if (this.tray === T && hand.d.state === 'hand') this.auto(); }, 25000); })); await Promise.all(all); await this.s.wait(small() ? 1.5 : 1.3); if (this.tray === T) this.end();
  }
  // Throwing your own die, just because. The number comes back from the table while it's in the air.
  async mineNow() {
    if (this.busy) return; this.solo = true; const g = this.g, v = this.v, T = await this.set('card'), d = await T.add({ pid: v.me, die: v.players[v.me].die, a: 0 }); await this.primed(T); if (!d || this.tray !== T) return; d.mesh.visible = false; this.title('Roll a d20'); await this.drop(T); if (this.tray !== T) return; d.mesh.visible = true; this.up = true;
    await new Promise(ok => { this.release = (x, t) => { this.own = d; const p = T.cast(d, t); g.act({ a: 'roll', sides: 20, v: t }); p.then(ok); setTimeout(() => { if (!d.n) { this.own = null; ok(); } }, 6000); }; this.ready(d, btn('Never mind', 'close', () => ok(), 'sm quiet')); }); await this.s.wait(d.n ? 1.4 : 0); if (this.tray === T) this.end();
  }
  later(f) { (this.after ||= []).push(f); }
}

// ---- choosing your die
// The pictures come from the same models. With `live`, the die you tap lies in a tray above them, and you can throw it as often as you like.
// Your own dice come first, with a way to make another. `quick` leaves that out while others are waiting for your throw.
// `top` says what the choice is for, and `again` opens the same sheet once more after a visit to the workshop.
export function dieSheet({ now, pick, live, quick, top = '', app = globalThis.warhearth, again = () => dieSheet({ now: prefs.die, pick, live, app }), on = sheet } = {}) {
  let cur = isMine(now) ? (myDie(now) ? now : 'shadow') : dieOf(now).id, shop; const nm = h('b'), nt = h('span'), acts = h('div.dacts'), say1 = h('p.dsay', nm, nt), box = live ? h('div.dtry', h('p.dtip', 'Give it a throw')) : null;
  const tile = d => h('button.dpick', { type: 'button', dataset: { id: d.id }, 'aria-label': d.name, onclick: () => take(d.id) }, h('img', { src: dieUrl(d.id), alt: '', loading: 'lazy' }), h('span', d.name)), take = id => { cur = id; audio.sfx('knock', { v: .7 }); draw(); shop?.show(cur); if (!live) s.close(); pick(cur); };
  const make = async o => { const was = cur; s.close(); const got = await (await import('./workshop.js')).workshop({ app, ...o }); if (got?.gone) { if (o.id === was) pick('shadow', true); } else if (got) pick(got); if (live || got?.gone) again(); };
  const yours = [...(quick ? [] : [h('button.dpick.dnew', { type: 'button', onclick: () => make({}) }, h('i', icon('plus')), h('span', 'Make your own'))]), ...mine('die').map(x => (live || quick ? tile(x) : h('div.dmine', tile(x), ibtn(`Change ${x.name}`, 'edit', () => make({ id: x.id }), 'dpen'))))], r = L.me, live2 = LIVE.map(d => [d, prizeOf('die', d.id)]), grid = h('div.dgrid', { role: 'group', 'aria-label': 'Dice' }, yours, live2.filter(([, p]) => has(p, r)).map(([d]) => tile(d)), DICE.map(tile), quick ? null : live2.filter(([, p]) => !has(p, r)).map(([d, p]) => h('button.dpick.lock', { type: 'button', title: howTo(p), 'aria-label': `${d.name}. ${howTo(p)}`, onclick: () => prizeSheet(app, p) }, h('img', { src: dieUrl(d.id), alt: '', loading: 'lazy' }), h('span', howTo(p)), h('i.pzl', icon('lock'))))), draw = () => { const m = myDie(cur), d = m || dieOf(cur); nm.textContent = d.name; nt.textContent = m ? 'Made by you.' : d.note; nt.hidden = !!live && innerWidth < 600; if (live) acts.replaceChildren(...(m ? [btn('Change it', 'edit', () => make({ id: m.id }), 'small'), btn('Make a copy', 'plus', () => make({ from: m.id }), 'small quiet')] : d.id.startsWith('deep-') ? [] : [btn('Make it my own', 'edit', () => make({ from: d.id }), 'small')])); for (const b of s.el.querySelectorAll('.dpick[data-id]')) { const on = b.dataset.id === cur; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } };
  const s = on('Your die', [top, h('div.dtop', { class: live ? '' : 'flat' }, box, say1, live ? acts : null), grid], { wide: true, cls: 'dshop', onclose: () => shop?.dispose() }); draw(); if (live) try { shop = new Shop(box, cur); } catch { box.remove(); }
  const old = quick ? [] : mine('die').filter(x => !x.v && Object.keys(x.sides || {}).length); if (old.length) import('./workshop.js').then(m => m.reshoot(old, (id, u) => { const i = grid.querySelector(`[data-id="${id}"] img`); if (i) i.src = u; })); return s;
}
// A little table of its own, for trying dice.
class Shop {
  constructor(host, die) {
    this.host = host; const r = this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.outputColorSpace = THREE.SRGBColorSpace; r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); host.prepend(r.domElement); this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, .5, 200); studio(r, this.scene); this.tray = new Tray({ scene: this.scene, camera: this.cam, canvas: r.domElement, q: matchMedia('(pointer:coarse)').matches ? 'medium' : 'high', calm: lessMotion() });
    const T = this.tray, end = e => { host.classList.remove('held'); T.drop(e); }; host.addEventListener('pointerdown', e => { if (T.grab(e)) { e.preventDefault(); host.classList.add('held', 'used'); try { host.setPointerCapture(e.pointerId); } catch { /* gone already */ } } else if (T.mine === null && this.d?.state === 'rest') this.again(); }); host.addEventListener('pointermove', e => T.drag(e)); host.addEventListener('pointerup', end); host.addEventListener('pointercancel', end);
    T.onthrow = (d, v) => { T.mine = null; clearTimeout(this.back); T.cast(d, v, 1 + Math.floor(Math.random() * 20)).then(() => { audio.sfx(d.n === 20 ? 'nat20' : d.n === 1 ? 'nat1' : 'settle'); this.back = setTimeout(() => this.again(), 1700); }); }; T.load().then(() => this.show(die)); this.ro = new ResizeObserver(() => this.size()); this.ro.observe(host); this.size(); this.last = performance.now(); const loop = t => { if (this.dead) return; this.raf = requestAnimationFrame(loop); T.tick(Math.min(.05, (t - this.last) / 1000)); this.last = t; r.render(this.scene, this.cam); }; this.raf = requestAnimationFrame(loop);
  }
  size() { const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1; this.r.setSize(w, h); this.cam.aspect = w / h; const d = Math.max(25.5, 30.5 / Math.max(.4, w / h)), p = .6; this.cam.position.set(0, d * Math.cos(p), d * Math.sin(p) + 1); this.cam.lookAt(0, 0, 1); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); }
  async show(id) { clearTimeout(this.back); const my = this.want = id, d = await this.tray.add({ pid: 'me', die: id }); if (!d) return; if (this.want !== my) return this.tray.remove(d); if (this.d) this.tray.remove(this.d); this.d = d; d.pos.set(0, HOLD + 4, 8); this.again(); }
  again() { const d = this.d; if (!d || this.dead) return; d.end = null; this.tray.hand(d, () => V(0, HOLD, this.host.clientWidth / this.host.clientHeight > 1.6 ? 5.6 : 7)); }
  dispose() { this.dead = true; clearTimeout(this.back); cancelAnimationFrame(this.raf); this.ro.disconnect(); this.tray.dispose(); putAway(this.scene); this.r.dispose(); this.r.forceContextLoss?.(); this.r.domElement.remove(); }
}
