// Sleeved cards on a page, as real things: you can turn them round, tilt them and tap them. One hidden drawing surface draws them all and each gets a copy,
// so a page full of them asks no more of a phone than one. Used in Setup, for the prizes, in the pickers and for the close-up during a game.
import * as THREE from 'three';
import { Window, GLOW } from './deep.js';
import { WORLDS } from './worlds.js';
import { LiveBack } from './living3.js';
import { setOf, deepOf } from './living.js';
import { backCanvas } from './art.js';
import { loadPic } from './ready.js';
import { prefs } from './store.js';
import { still } from './comfort.js';
import { frameNamed } from '../shared/frames.js';
import { shine, SHINE, CALM } from './shine.js';
import { CARDW as W, CARDH as H, TALL, SUNK, OUT, LASTS, antics, frameGeo, frameLook, bodyGeo } from './frame3d.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), soft = (k, dt) => 1 - Math.exp(-k * dt), THIN = .16;
// A picture behind glass: it's lit from the front, and a window's light slides over it when it turns.
const PIC = { vs: 'varying vec2 vU;centroid varying vec3 vN,vV;void main(){vU=uv;vec4 v=modelViewMatrix*vec4(position,1.);vV=-v.xyz;vN=normalMatrix*normal;gl_Position=projectionMatrix*v;}', fs: `uniform sampler2D map;uniform float uGl,uSh,uDim;varying vec2 vU;centroid varying vec3 vN,vV;${CALM}${SHINE}void main(){vec3 n=normalize(vN),v=normalize(vV),c=texture2D(map,vU).rgb;vec2 e=min(vU,1.-vU)*vec2(7.16,10.);float in_=smoothstep(0.,.55,min(e.x,e.y)),nv=max(dot(n,v),.05);c*=mix(.45,1.,in_)*(.62+.42*max(dot(n,KEY),0.)+.12*n.z);float f=.04+.96*pow(1.-nv,5.);c=c*(1.-f*.8)+max(sky(reflect(-v,n),.14)-.10,0.)*f*uGl*(.4+.6*in_);float d=(vU.x*.6+vU.y*.8-.7)*1.7-uSh;c+=(c*.8+.06)*exp(-d*d*26.);gl_FragColor=vec4(calm(c,1.05)*uDim,1.);\n#include <colorspace_fragment>\n}` };
const RIM = `centroid varying vec3 vN,vV;uniform vec3 uC;uniform float uDim;${CALM}${SHINE}void main(){vec3 n=normalize(vN),v=normalize(vV);float nv=max(dot(n,v),.05),f=.05+.95*pow(1.-nv,4.);vec3 c=uC*(sky(n,1.)*1.4+max(dot(n,KEY),0.)*.9)+sky(reflect(-v,n),.22)*f;gl_FragColor=vec4(calm(c,1.05)*uDim,1.);\n#include <colorspace_fragment>\n}`;
const corner = () => { const s = new THREE.Shape(), r = .36, a = W / 2, b = H / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2); s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5); return s; };
let faceG, backG; const faces = () => { if (!faceG) { const g = new THREE.ShapeGeometry(corner(), 6), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / W + .5, p.getY(i) / H + .5); backG = g.clone().rotateX(-Math.PI / 2); faceG = g.clone().rotateX(-Math.PI / 2).rotateZ(Math.PI); } return [faceG, backG]; };

// ---- what draws them all
let studio = null;
const C0 = new THREE.PerspectiveCamera();
class Studio {
  // on: somebody else's drawing surface, for a show of its own (see sleeve.js).
  constructor(on) {
    const r = this.r = this.renderer = on || new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true, powerPreference: 'low-power' }); r.outputColorSpace = THREE.SRGBColorSpace; r.autoClear = false; if (!on) { r.setPixelRatio(1); r.setSize(16, 16, false); } this.W = this.H = 16; this.views = new Set(); this.kept = new Map(); this.low = prefs.quality === 'low'; this.small = true; this.q = this.low ? 'low' : 'medium'; this.t = 20; this.time = { value: 20 }; this.last = performance.now(); this.n = 0; this.dots = 768; this.k = Math.min(this.low ? 1.25 : 3, devicePixelRatio || 1); this.sum = this.cnt = 0;
    this.ready = { soon: async f => f(), give: t => this.give(t), prep: async () => { /* drawn when it's there */ } }; r.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); this.end(true); });
this.fin = shine(r, this.low); this.fin.catch(() => { /* no frames then */ });
  }
  get calm() { return still(); }
  give(t) { if (!this.dead) this.r.initTexture(t); return t; }
  // The device works out in the background how everything in `o` is drawn, so nothing stops when it's first shown. Never waits longer than a moment.
  async warm(o) { if (this.dead || !o) return; const L = new Set(); o.traverse(m => { for (const M of [m.material].flat()) if (M) L.add(M); }); try { this.r.compile(o, C0); } catch { return; } const t = performance.now(), busy = () => [...L].some(M => this.r.properties.get(M).currentProgram?.isReady?.() === false); while (!this.dead && performance.now() - t < 2500 && busy()) await new Promise(ok => setTimeout(ok, 12)); }
  // Something several views look at: made once, thrown away when nobody looks any more.
  use(k, make) { let e = this.kept.get(k); if (!e) { e = { n: 0, p: make() }; this.kept.set(k, e); e.p.then(v => { e.v = v; if (e.n <= 0) this.toss(k, e); }).catch(() => this.kept.delete(k)); } e.n++; return e; }
  done(k) { const e = this.kept.get(k); if (e && --e.n <= 0) setTimeout(() => { if (e.n <= 0 && this.kept.get(k) === e) this.toss(k, e); }, 900); }
  toss(k, e) { if (!('v' in e)) return; this.kept.delete(k); e.v?.dispose?.(); }
  add(v) { this.views.add(v); eye?.observe(v.el); if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(n => this.frame(n)); } }
  drop(v) { this.views.delete(v); eye?.unobserve(v.el); if (!this.views.size) setTimeout(() => { if (!this.views.size) this.end(); }, 1500); }
  end(lost) { if (this.dead) return; this.dead = true; cancelAnimationFrame(this.raf); const l = [...this.views]; this.views.clear(); for (const v of l) v.lost?.(); for (const e of this.kept.values()) e.v?.dispose?.(); this.kept.clear(); this.r.dispose(); if (!lost) this.r.forceContextLoss?.(); if (studio === this) studio = null; }
  frame(now) {
    this.raf = requestAnimationFrame(n => this.frame(n)); const dt = Math.min(.05, (now - this.last) / 1000); if (this.low && dt < .03) return; this.last = now; if (document.hidden) { this.sum = this.cnt = 0; return; } this.step(dt); this.pace(dt);
  }
  // A phone that can't keep up gets slightly coarser pictures, in steps nobody sees.
  pace(dt) { if (this.calm || !this.busy || dt > .045) return; this.sum += dt; if (++this.cnt < 50) return; const a = this.sum / this.cnt; this.sum = this.cnt = 0; if (a < .0215 || this.k <= 1.25) return; if (this.tried && a > this.tried * .92) { this.k = this.was; this.busy = false; this.pace = () => { /* it's something else, so sharp it stays */ }; } else { this.tried = a; this.was = this.k; this.k = Math.max(1.25, this.k * .8); } for (const v of this.views) v.size(); }
  step(dt) {
    this.n++; if (!this.calm) this.t += dt; this.time.value = this.t; let w = this.W, h = this.H; const on = []; for (const v of this.views) { if (!v.el.isConnected) { if (v.was) v.dispose(); continue; } v.was = true; if (v.seen === false || !v.body?.ready) continue; v.gap += dt; if (this.calm ? v.fresh : v.small && !v.hot ? this.n % 2 === v.turn : true) { on.push(v); w = Math.max(w, v.pw); h = Math.max(h, v.ph); } }
    this.busy = on.length > 0; if (!on.length) return; if (w > this.W || h > this.H) { this.W = w; this.H = h; this.r.setSize(w, h, false); } for (const e of this.kept.values()) e.v?.tick?.(dt, this); for (const v of on) { v.pose(v.gap); v.gap = 0; v.fresh = false; this.draw(v); }
  }
  draw(v) {
    const { r } = this, { pw: w, ph: h } = v; r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h); r.setScissorTest(true); r.clear(true, true, true); v.paint(r); v.g.clearRect(0, 0, w, h); v.g.drawImage(r.domElement, 0, this.H - h, w, h, 0, 0, w, h); if (!v.shown) { v.shown = true; v.el.classList.add('on'); v.onshow?.(); }
  }
}
const eye = globalThis.IntersectionObserver && new IntersectionObserver(l => { for (const e of l) if (e.target.view3d) { e.target.view3d.seen = e.isIntersecting; e.target.view3d.fresh = true; } }, { rootMargin: '40px' });
const get = () => (studio && !studio.dead ? studio : studio = new Studio());

// ---- one sleeved card: what's on its back, what's on its front, and what goes round it
const A = new THREE.PerspectiveCamera(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), N1 = V();
// The world behind a card back: it may only be seen through the card, so it marks the opening first and stays inside it.
async function world(s, set) {
  const w = new Window(s, WORLDS[set.id]); if (!await w.build()) return null; w.w.glass && (w.w.glass.visible = true); let hole = null; w.w.g.traverse(o => { if (o.material && (!hole || o.renderOrder < hole.renderOrder)) hole = o; }); w.w.g.traverse(o => { if (!o.material) return; const m = o.material; m.stencilWrite = true; m.stencilRef = 1; if (o === hole) { m.stencilFunc = THREE.AlwaysStencilFunc; m.stencilZPass = m.stencilZFail = THREE.ReplaceStencilOp; } else m.stencilFunc = THREE.EqualStencilFunc; }); await s.warm(w.scene); w.tick_ = w.tick; return { scene: w.scene, w: w.w, tick: dt => w.tick_(dt), dispose: () => w.dispose() };
}
const canvas = (s, v) => new Promise(ok => { let t; const c = backCanvas(v, () => { if (t) { t.needsUpdate = true; for (const x of s.views) x.fresh = true; } }); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ok({ t, dispose: () => t.dispose() }); });
class Body {
  // sleeve: what's on the back. frame: { id, t } or nothing. face: the picture on the front.
  constructor(s, { sleeve, frame, face }) {
    this.s = s; this.keys = []; this.bin = []; this.g = new THREE.Group(); this.frame = frame; this.tall = frame ? TALL[frame.t] : THIN; this.sunk = frame ? SUNK : 0; this.sheen = { value: -9 }; this.dim = { value: 1 }; this.on = { value: 1 }; this.go = { value: 0 }; this.spin = .5; const [fg, bg] = faces(), deep = deepOf(sleeve), live = setOf(sleeve), keep = (k, f) => { this.keys.push(k); return s.use(k, f).p; }, pic = t => this.mine(new THREE.ShaderMaterial({ vertexShader: PIC.vs, fragmentShader: PIC.fs, uniforms: { ...this.kit, map: { value: t }, uGl: { value: 1 }, uSh: this.sheen, uDim: this.dim } }));
    const add = (g, m, o = 0) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = o; this.g.add(x); return x; };
    this.load = s.fin.then(kit => { this.kit = kit; return Promise.all([
      deep ? keep('w:' + deep.id, () => world(s, deep)).then(w => { if (!w || this.dead) return; this.w = w; const seal = add(bg, this.mine(new THREE.MeshBasicMaterial({ colorWrite: false })), -9); seal.position.y = this.tall / 2 - this.sunk; }) : live ? keep('l:' + live.id, async () => { const b = new LiveBack(s, live); b.tick = () => b.draw(); b.dispose = () => b.rt.dispose(); await Promise.race([b.up, new Promise(r => setTimeout(r, 6000))]); return b; }).then(b => { if (this.dead) return; this.live = b; add(bg, pic(b.t)).position.y = this.tall / 2 - this.sunk; }) : keep('c:' + sleeve, () => canvas(s, sleeve)).then(c => { if (!this.dead) add(bg, pic(c.t)).position.y = this.tall / 2 - this.sunk; }),
      frame ? Promise.all([frameGeo(frame.id), s.fin]).then(([g, fin]) => { if (this.dead) return; const m = this.fm = this.mine(frameLook(g, frame.id, fin, this.tall)); m.uniforms.uSh = this.sheen; m.uniforms.uDim = this.dim; m.uniforms.uOn = this.on; m.uniforms.uGo = this.go; add(g, m, 1); }) : Promise.resolve(add(bodyGeo(0), this.mine(new THREE.ShaderMaterial({ vertexShader: PIC.vs.replace('vU=uv;', 'vU=vec2(0.);'), fragmentShader: RIM, uniforms: { ...this.kit, uC: { value: new THREE.Color('#2a2624') }, uDim: this.dim } })), 1)),
      this.front(face, fg, add, pic),
    ]); }).then(() => this.dead ? 0 : s.warm(this.g)).then(() => { this.ready = !this.dead; for (const v of s.views) v.fresh = true; });
  }
  mine(x) { this.bin.push(x); return x; }
  async front(u, g, add, pic) { let t = null; if (u) try { const i = await loadPic(u), c = document.createElement('canvas'); c.width = this.s.low ? 488 : clamp(i.naturalWidth || i.width, 488, 745); c.height = Math.round(c.width * 680 / 488); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); t = new THREE.CanvasTexture(c); } catch { /* it stays dark */ } if (this.dead) return; if (!t) { const c = document.createElement('canvas'); c.width = 64; c.height = 90; const x = c.getContext('2d'); x.fillStyle = '#17110e'; x.fillRect(0, 0, 64, 90); t = new THREE.CanvasTexture(c); } t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.mine(t); add(g, pic(t)).position.y = -this.tall / 2 + this.sunk; }
  // Something wakes it up. What it does depends on what lives in it.
  poke(what, o = {}) { if (this.s.calm) return; this.shine = 0; this.glow = 1; if (this.w) this.w.w.react(what, o); if (this.live) this.live.stir?.(); }
  tick(dt) { if (this.shine != null) { this.shine += dt * 1.25; this.sheen.value = this.shine * 2.6 - 1.3; if (this.shine > 1.1) { this.shine = null; this.sheen.value = -9; } } this.glow = Math.max(0, (this.glow || 0) - dt * .7); this.on.value = .85 + .25 * Math.sin(this.s.t * 1.7) + 2.6 * this.glow * this.glow; if (!this.s.calm) this.go.value += dt * (this.spin + 5 * this.glow); }
  // The world first, seen through the card, then everything that's really there.
  behind(r, cam) { if (!this.w) return; this.g.updateWorldMatrix(true, false); M1.copy(this.g.matrixWorld).multiply(M2.makeTranslation(0, this.tall / 2 - this.sunk, 0)); N1.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(M2.copy(M1).invert()); if (N1.y <= .05) return; A.projectionMatrix.copy(cam.projectionMatrix); A.projectionMatrixInverse.copy(cam.projectionMatrixInverse); A.near = cam.near; A.far = cam.far; A.coordinateSystem = cam.coordinateSystem; A.matrixAutoUpdate = A.matrixWorldAutoUpdate = false; A.matrixWorld.copy(M2).multiply(cam.matrixWorld); A.matrixWorldInverse.copy(A.matrixWorld).invert(); this.w.w.U.uDim.value = this.dim.value; r.render(this.w.scene, A); }
  dispose() { if (this.dead) return; this.dead = true; this.g.removeFromParent(); for (const k of this.keys) this.s.done(k); for (const x of this.bin) x.dispose(); }
}

// A few of the same sleeves in one drawing, for the cards under the top one. Where they lie is up to whoever asks.
export async function layers(s, b, n) { const g = b.frame ? await frameGeo(b.frame.id) : bodyGeo(0), m = b.frame ? frameLook(g, b.frame.id, await s.fin, b.tall) : new THREE.ShaderMaterial({ vertexShader: PIC.vs.replace('vU=uv;', 'vU=vec2(0.);').replace('modelViewMatrix', 'modelViewMatrix*instanceMatrix').replace('normalMatrix*normal', 'normalMatrix*mat3(instanceMatrix)*normal'), fragmentShader: RIM, uniforms: { ...await s.fin, uC: { value: new THREE.Color('#3b3531') }, uDim: { value: 1 } } }); if (b.dead) { m.dispose(); return null; } b.mine(m); const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; await s.warm(i); return i; }
export const MOST = { 1: 8, 2: 4, 3: 3 }, room = b => b.tall + (b.frame ? .13 : 0); // how many a deck shows, and how much height each takes
// The same thing on somebody else's drawing surface: they say where it is and when to draw it.
export async function guest(r, o) { const s = new Studio(r), b = new Body(s, o); await b.load; return { s, b, tick(dt) { if (!s.calm) s.t += dt; s.time.value = s.t; for (const e of s.kept.values()) e.v?.tick?.(dt, s); b.tick(dt); }, end() { b.dispose(); s.dead = true; for (const e of s.kept.values()) e.v?.dispose?.(); s.kept.clear(); } }; }

// ---- a view: one picture on the page with one card in it
// What a tap can set off. Each world has its own way of doing these.
export const DOES = [['attack', 'Attack', 'sword'], ['boss', 'Commander', 'crown'], ['hurt', 'Damage', 'heart'], ['win', 'Win', 'trophy']];
const ORDER = ['boss', 'attack', 'win', 'hurt'];
const O = {};
export class View {
  constructor({ w, h = Math.round(w * 1.36), cls = '', small = false, drag = false, tilt = 0, label = '', zoom = 1 }) {
    const s = this.s = get(); this.w = w; this.h = h; this.pw = Math.round(w * s.k); this.ph = Math.round(h * s.k); this.small = small; this.turn = s.views.size % 2; this.gap = 0; this.fresh = true; this.t = Math.random() * 9; this.tilt = tilt; const el = this.el = document.createElement('canvas'); el.width = this.pw; el.height = this.ph; el.className = `s3d ${cls}`; el.style.width = w + 'px'; el.style.height = h + 'px'; el.view3d = this; this.g = el.getContext('2d'); if (label) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', label); } else el.setAttribute('aria-hidden', 'true');
    this.scene = new THREE.Scene(); this.up = new THREE.Group(); this.hold = new THREE.Group(); this.hold.rotation.x = Math.PI / 2; this.up.add(this.hold); this.scene.add(this.up); this.cam = new THREE.PerspectiveCamera(24, w / h, 4, 90); const need = Math.max((H + OUT * 2 + .5) * 1.06, (W + OUT * 2 + .5) * 1.1 * h / w) / zoom; this.cam.position.z = need / 2 / Math.tan(12 * Math.PI / 180); this.yaw = this.ty = 0; this.pit = this.tp = tilt; this.vy = this.vp = 0; if (drag) this.touch(); s.add(this);
  }
  // As many dots as this phone can manage.
  size() { const w = Math.round(this.w * this.s.k), h = Math.round(this.h * this.s.k); if (w === this.pw && h === this.ph) return; this.pw = this.el.width = w; this.ph = this.el.height = h; if (this.fly) this.fly.material.uniforms.uS.value = h / 13; this.fresh = true; }
  // Another sleeve, another frame. The old one stays until the new one is there.
  set(o) { const k = JSON.stringify(o); if (this.key === k) return this.coming; this.key = k; this.face0 = o.face; const b = new Body(this.s, o), was = this.body; this.next?.dispose(); this.next = b; return this.coming = b.load.then(() => { if (this.dead || this.next !== b) return b.dispose(); this.next = null; this.hold.add(b.g); this.body = b; was?.dispose(); this.fresh = true; if (was) b.poke('heal'); this.s.step?.(0); }, () => b.dispose()); }
  pose(dt) {
    const calm = this.s.calm, free = !this.held && !calm; this.t += dt; if (!this.held) { this.ty += this.vy * dt; this.tp += this.vp * dt; const k = Math.exp(-dt * 2.6); this.vy *= k; this.vp *= k; this.tp += (this.tilt - this.tp) * soft(.5, dt); }
    const sy = free ? Math.sin(this.t * .62) * (this.small ? .42 : .34) : 0, sp = free ? Math.sin(this.t * .47 + 1) * .13 : 0; this.yaw += (this.ty + sy - this.yaw) * (calm ? 1 : soft(this.held ? 16 : 6, dt)); this.pit += (this.tp + sp - this.pit) * (calm ? 1 : soft(this.held ? 16 : 6, dt));
    // What a tap set off, on top of that.
    const a = O; antics('', 1, 0, 0, a); if (this.act) { const q = (this.act.t += dt) / LASTS[this.act.what]; if (q >= 1) this.act = null; else antics(this.act.what, q, this.px, this.py, a); } this.up.rotation.set(this.pit + a.pitch, this.yaw + a.yaw, a.roll, 'YXZ'); this.up.position.set(a.x, -a.y, a.up); this.body.tick(dt); this.sparks(dt);
  }
  // Light that flies off it, in the color of its frame.
  burst(n = 34) { const N = 60; if (!this.fly) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(N), 1)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...GLOW, uniforms: { uC: { value: new THREE.Color() }, uS: { value: this.ph / 13 } }, vertexShader: 'attribute float aA;varying float vA;uniform float uS;void main(){vA=aA;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=uS*(.25+.5*aA)*30./-v.z;}', fragmentShader: 'varying float vA;uniform vec3 uC;void main(){float d=length(gl_PointCoord-.5)*2.;if(vA<=0.||d>1.)discard;float k=pow(1.-d,2.5);gl_FragColor=vec4(mix(uC,vec3(1.),k*.6)*1.4,k*min(1.,vA*1.6));\n#include <colorspace_fragment>\n}' }); this.fly = new THREE.Points(g, m); this.fly.frustumCulled = false; this.fly.renderOrder = 9; this.scene.add(this.fly); this.bits = [...Array(N)].map(() => ({ a: 0, p: V(), v: V() })); } this.fly.material.uniforms.uC.value.set(this.body?.frame ? frameNamed(this.body.frame.id).glow : '#ffd99a'); let k = 0; for (const b of this.bits) if (b.a <= 0 && k++ < n) { const t = Math.random() * 4, e = t % 1 - .5, l = Math.floor(t); b.p.set(l < 2 ? e * W : (l === 2 ? -1 : 1) * W * .54, l < 2 ? (l ? 1 : -1) * H * .53 : e * H, .5); b.v.copy(b.p).multiplyScalar(.5).add(V((Math.random() - .5) * 3, 1.5 + Math.random() * 3, 2 + Math.random() * 5)); b.a = .7 + Math.random() * .6; } }
  sparks(dt) { if (!this.fly) return; const P = this.fly.geometry.attributes.position, A_ = this.fly.geometry.attributes.aA; let n = 0; this.bits.forEach((b, i) => { if (b.a > 0) { b.a -= dt * .95; b.v.y -= dt * 5; b.p.addScaledVector(b.v, dt); n++; } P.setXYZ(i, b.p.x, b.p.y, b.p.z); A_.setX(i, Math.max(0, b.a)); }); P.needsUpdate = A_.needsUpdate = true; this.fly.visible = n > 0; }
  paint(r) { this.scene.updateMatrixWorld(); this.cam.updateMatrixWorld(); this.body.behind(r, this.cam); r.clearDepth(); r.render(this.scene, this.cam); }
  get front() { return Math.cos(this.ty) < 0; }
  flip() { this.ty = (Math.round(this.ty / Math.PI) + 1) * Math.PI; this.vy = 0; if (!this.s.calm) this.act = { what: 'hop', t: 0 }; this.px = this.py = 0; this.fresh = true; }
  poke(what, x = 0, y = 0) { this.px = x; this.py = y; const tap = !what; what ||= ORDER[this.at = ((this.at ?? -1) + 1) % ORDER.length]; if (!this.s.calm) { this.act = { what: tap ? 'hop' : LASTS[what] ? what : 'hop', t: 0 }; this.burst(what === 'win' ? 60 : tap ? 22 : 34); } this.body?.poke(what, { dx: x * .5, dz: 1, n: 7, x: x * 2, z: y * 3 }); this.fresh = true; return what; }
  touch() {
    const el = this.el; el.style.touchAction = 'none'; el.tabIndex = 0; el.addEventListener('pointerdown', e => { if (e.button) return; this.held = { x: e.clientX, y: e.clientY, far: 0, at: e.timeStamp }; this.hot = true; this.vy = this.vp = 0; try { el.setPointerCapture(e.pointerId); } catch { /* gone already */ } });
    el.addEventListener('pointermove', e => { const q = this.held; if (!q) return; const dx = e.clientX - q.x, dy = e.clientY - q.y, dt = Math.max(.004, (e.timeStamp - q.at) / 1000); q.far += Math.abs(dx) + Math.abs(dy); const ky = 3.4 / this.w, kp = 2.6 / this.h; this.ty += dx * ky; this.tp = clamp(this.tp + dy * kp, -1.15, 1.15); this.vy += (dx * ky / dt - this.vy) * .35; this.vp += (dy * kp / dt - this.vp) * .35; q.x = e.clientX; q.y = e.clientY; q.at = e.timeStamp; this.fresh = true; });
    const end = tap => e => { const q = this.held; if (!q) return; this.held = null; this.hot = false; if (e.timeStamp - q.at > 90) this.vy = this.vp = 0; this.vy = clamp(this.vy, -9, 9); this.vp = clamp(this.vp, -4, 4); if (tap && q.far < 9) { const b = el.getBoundingClientRect(); this.ontap?.(this.poke(null, (e.clientX - b.left) / b.width * 2 - 1, (e.clientY - b.top) / b.height * 2 - 1)); } }; el.addEventListener('pointerup', end(true)); el.addEventListener('pointercancel', end(false));
    el.addEventListener('keydown', e => { const k = { ArrowLeft: [-.35, 0], ArrowRight: [.35, 0], ArrowUp: [0, -.25], ArrowDown: [0, .25] }[e.key]; if (k) { e.preventDefault(); this.ty += k[0]; this.tp = clamp(this.tp + k[1], -1.15, 1.15); this.fresh = true; } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.ontap?.(this.poke()); } });
  }
  lost() { this.onlost?.(); this.dispose(); }
  dispose() { if (this.dead) return; this.dead = true; this.s.drop(this); this.body?.dispose(); this.next?.dispose(); this.fly?.geometry.dispose(); this.fly?.material.dispose(); this.el.remove(); }
}
// o: w, h, drag, small, tilt, label, and what's in it: sleeve, frame, face.
export function sleeveView({ sleeve = 'classic', frame = null, face = null, ...o }) { const v = new View(o); v.set({ sleeve, frame, face }); return v; }
// ---- a whole deck in its sleeves, lying on the table of the Setup page. The page draws that table with CSS, so this looks at it from exactly the same place.
export class Pile extends View {
  // tab: the table. deck: where the deck lies on it. o: what CSS does to the table: how far the eye is, how far it's tipped, around where.
  constructor(tab, deck, { eye: far = 1150, tip = 27, at = .78, ...o } = {}) { super({ w: 10, h: 10, ...o, cls: 'supile' }); Object.assign(this, { tab, deck, far, tip: tip * Math.PI / 180, at }); this.lying = new THREE.Group(); this.scene.remove(this.up); this.scene.add(this.lying); this.lying.add(this.up); this.rest = V(); this.leanX = this.leanY = 0; this.place(); this.ro = new ResizeObserver(() => this.place()); this.ro.observe(tab); tab.append(this.el); }
  place() {
    const T = this.tab, D = this.deck, TW = T.clientWidth, TH = T.clientHeight; if (!TW || !D.offsetHeight) return; const k = D.offsetHeight / H, a = T.getBoundingClientRect(), b = D.getBoundingClientRect(), L = b.left - a.left, P = b.top - a.top, mx = b.width * .5, x0 = Math.round(Math.max(-a.left, L - mx)), y0 = Math.round(P - b.height * .75), x1 = Math.round(Math.min(innerWidth - a.left, L + b.width + mx)), y1 = Math.round(P + b.height * 1.2);
    this.w = x1 - x0; this.h = y1 - y0; const q = this.s.k; this.pw = Math.round(this.w * q); this.ph = Math.round(this.h * q); Object.assign(this.el, { width: this.pw, height: this.ph }); Object.assign(this.el.style, { width: this.w + 'px', height: this.h + 'px', left: x0 + 'px', top: y0 + 'px' });
    const c = this.cam, d = this.far / k; c.fov = 2 * Math.atan(TH / 2 / this.far) * 180 / Math.PI; c.aspect = TW / TH; c.near = d * .4; c.far = d * 2; c.setViewOffset(TW, TH, x0, y0, this.w, this.h); c.position.set(0, 0, d); this.lying.position.set(0, (TH / 2 - TH * this.at) / k, 0); this.lying.rotation.x = -this.tip; this.rest.set((D.offsetLeft + D.offsetWidth / 2 - TW / 2) / k, (TH * this.at - D.offsetTop - D.offsetHeight / 2) / k, 0); this.fresh = true; if (this.fly) this.fly.material.uniforms.uS.value = this.ph / 9;
  }
  // The cards under the top one: the same sleeves, each lying a little differently.
  set(o) { const k = this.key, c = super.set(o); if (k === this.key) return c; return this.coming = c.then(async () => { const b = this.body; if (!b || this.dead || b.under) return; const t = room(b), n = b.frame ? MOST[b.frame.t] : 13, i = await layers(this.s, b, n), M = new THREE.Matrix4(), rnd = j => Math.sin(j * 91.7 + 3) * .5; if (!i) return; for (let j = 0; j < n; j++) i.setMatrixAt(j, M.makeRotationY(rnd(j) * .05).setPosition(rnd(j + 7) * .16, t * (j + .5), rnd(j + 13) * .12)); const hold = b.under = new THREE.Group(); hold.rotation.x = Math.PI / 2; hold.add(i); const e = this.s.use('c:' + o.sleeve, () => canvas(this.s, o.sleeve)); b.keys.push('c:' + o.sleeve); const v = await e.p; if (b.dead) return; const top = new THREE.Mesh(faces()[1], b.mine(new THREE.ShaderMaterial({ vertexShader: PIC.vs, fragmentShader: PIC.fs, uniforms: { ...b.kit, map: { value: v.t }, uGl: { value: .6 }, uSh: { value: -9 }, uDim: { value: .5 } } }))); top.position.set(rnd(n + 6) * .16, t * n - .13 * !!b.frame - b.sunk - (b.frame ? 0 : .002), rnd(n + 12) * .12); top.rotation.y = rnd(n - 1) * .05; hold.add(top); b.high = t * n; this.heap?.removeFromParent(); this.heap = hold; hold.position.copy(this.rest); this.lying.add(hold); this.fresh = true; }); }
  size() { this.place(); }
  lean(x, y) { this.leanX = x; this.leanY = y; }
  // The top card floats a little above the others, and looks at whoever points at it.
  pose(dt) {
    const calm = this.s.calm, b = this.body; this.t += dt; const a = antics('', 1, 0, 0, O); if (this.act) { const q = (this.act.t += dt) / LASTS[this.act.what]; if (q >= 1) this.act = null; else antics(this.act.what, q, this.px, this.py, a); } this.heap?.position.copy(this.rest); const k = soft(5, dt), live = calm ? 0 : 1; this.yaw += ((this.leanX ? this.leanX * .34 : Math.sin(this.t * .7) * .1) * live - this.yaw) * k; this.pit += ((this.leanY ? this.leanY * .26 : Math.sin(this.t * .53 + 1) * .07) * live - this.pit) * k;
    const H0 = (b.high || 0) + b.tall / 2 + live * (.55 + .18 * Math.sin(this.t * 1.1)) + (b.frame ? .06 : 0); this.up.rotation.set(this.pit + a.pitch, this.yaw + a.yaw, a.roll, 'YXZ'); this.up.position.set(this.rest.x + a.x, this.rest.y - a.y, H0 + a.up * 1.15 + Math.abs(Math.sin(a.yaw)) * 2.4); if (this.fly) { this.fly.position.copy(this.up.position); this.fly.rotation.x = -this.tip; } b.tick(dt); this.sparks(dt);
  }
  dispose() { if (this.dead) return; this.ro?.disconnect(); super.dispose(); }
}
// For the tests, and for anyone who wonders how it's going.
export const inspect = () => studio && { views: studio.views.size, kept: [...studio.kept.keys()], size: [studio.W, studio.H], frames: studio.n };
