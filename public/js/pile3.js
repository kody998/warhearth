// Somebody's deck on the table. What's on its sleeves is alive there too: a world you look down into, or a creature that comes out of the top card and past its edges.
import * as THREE from 'three';
import { CARDW, CARDH, LASTS, antics } from './slim.js';
import { popOf } from './living.js';
import { prefs } from './store.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// The top card: its back, the light of the room on it, and a sheen that passes over.
const TOP_VS = 'attribute float aF;varying vec2 vU;varying vec3 vN,vW;varying float vF;void main(){vU=uv;vF=aF;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;mat3 q=mat3(modelMatrix);vN=normalize(q*(normal/vec3(dot(q[0],q[0]),dot(q[1],q[1]),dot(q[2],q[2]))));gl_Position=projectionMatrix*viewMatrix*w;}';
const TOP_FS = `uniform sampler2D uBack;uniform float uNight,uSh,uWet;varying vec2 vU;varying vec3 vN,vW;varying float vF;void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW),L=normalize(vec3(4.,17.,-3.)-vW),R=reflect(-V,N);float nl=dot(N,L);vec3 c;
if(vF>1.5)c=mix(vec3(.05,.045,.042),vec3(.34,.30,.26),smoothstep(-.4,.8,nl))+pow(max(dot(R,normalize(vec3(.22,1.,-.6))),0.),12.)*.25;else if(vF<.5)c=vec3(.03,.025,.022);
else{c=texture2D(uBack,vU).rgb*mix(.72,1.04,smoothstep(-.25,.85,nl));c+=(pow(max(dot(R,normalize(vec3(.22,1.,-.6))),0.),34.)*.17+pow(max(dot(R,normalize(vec3(-.55,1.,-.1))),0.),70.)*.10)*vec3(1.,.84,.6)*uWet;}
float d=(vU.x*.6+vU.y*.8-.7)*1.7-uSh;c+=(c*1.1+.05)*exp(-d*d*22.);c=mix(c,c*vec3(.62,.7,1.),uNight*.55);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}`;
// A card that lies with its back up, measured in card units.
const FLAT = new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0, -1), V(0, 1, 0)), DOWN = new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, 0, -1), V(0, -1, 0)), I = new THREE.Matrix4(), EYE = V(), A = {}, BOX = new THREE.BoxGeometry(1, 1, 1);
// What a creature on a sleeve notices of the game. Everything else it lets pass, or it would never lie still.
const FELT = new Set(['attack', 'hurt', 'boss', 'win']);

export class Deck {
  constructor(board, pid, seat) { this.b = board; this.pid = pid; this.s = seat; this.g = new THREE.Group(); seat.lib.add(this.g); this.cap = new THREE.Group(); this.facing = new THREE.Matrix3(); this.g.add(this.cap); this.box = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial()); this.box.visible = false; this.box.userData.pile = { pid, zone: 'library' }; seat.lib.add(this.box); this.sheen = { value: -9 }; this.out = false; }
  // The size of a card unit here.
  get u() { return this.b.ch * this.b.ps / CARDH; }
  update(p) {
    const b = this.b, n = p.zones.library, key = [p.sleeve, this.alive(p), b.ps, b.cw].join(); this.n = n; if (key !== this.key) { this.key = key; this.build(p); }
    const h = this.h = Math.max(.001, n * .0085); this.cap.visible = n > 0; this.base = h + .018; this.box.scale.set(b.cw * b.ps, h + .04, b.ch * b.ps); this.box.position.y = h / 2; this.show(!this.out); this.settle(); return h;
  }
  // How much of a creature there's room for on this screen: 2 is a good look at it, 1 is the simple one, 0 is a picture.
  alive(p) { const b = this.b, q = b.s.q, mine = this.s.k === 0; if (!popOf(p.sleeve) || prefs.beasts === 'off' || prefs.beasts === 'mine' && !mine || b.s.thin > 1 && !mine) return 0; return q === 'low' ? +mine : mine || q === 'high' && b.n < 5 ? 2 : 1; }
  build(p) {
    const b = this.b, u = this.u, back = b.backTex(p.sleeve), deep = b.backs.get(p.sleeve); this.clear(); this.pop = popOf(p.sleeve); this.g.scale.set(b.cw * b.ps / CARDW, u, u); const port = this.port = deep?.port?.(this, b.s.q === 'low' ? 1 : this.s.k === 0 ? 2 : 1) || null; this.cap.clear(); this.plane = .018 / u;
    const m = this.mine(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uBack: { value: port ? port.t : back }, uWet: { value: port ? .15 : 1 }, uNight: b.s.dim, uSh: this.sheen }, vertexShader: TOP_VS, fragmentShader: TOP_FS })), o = this.card = new THREE.Mesh(b.slab, m); o.frustumCulled = false; o.renderOrder = 2; o.matrixAutoUpdate = false; o.matrix.copy(DOWN).multiply(I.makeScale(CARDW, CARDH, 1 / u)); this.cap.add(o); if (this.alive(p)) this.hatch(p);
  }
  // Somebody lives on it. Until they're there, and where there's no room for them, their picture is.
  async hatch(p) {
    const { s } = this.b, key = this.key, lod = this.alive(p); let w = null; try {
      const { Beast } = await import('./unbound.js'); w = new Beast({ renderer: s.renderer, get calm() { return s.calm; }, low: lod < 2, small: true, give: t => s.ready.give(t) }, this.pop.id); this.egg = w; if (!await w.build()) return; w.lead = true; await s.ready.prep(w.g); if (this.key !== key || this.egg !== w || !s.on) return w.dispose();
      this.egg = null; this.beast = w; w.g.position.y = this.plane + .012; this.cap.add(w.g); this.awake = false; this.acc = .016; this.b.dirty = s.moved = true;
    } catch (e) { w?.dispose(); if (this.key === key) console.warn('sleeve:', e.message); }
  }
  mine(x) { (this.bin ||= []).push(x); return x; }
  clear() { for (const x of this.bin || []) x.dispose(); this.bin = []; this.port?.end(); this.port = null; this.egg?.dispose(); this.beast?.g.removeFromParent(); this.beast?.dispose(); this.egg = this.beast = null; }
  // While a deck is being shuffled it isn't lying here.
  show(on) { this.out = !on; const s = this.s; this.g.visible = on && this.n > 0; s.stackM.visible = on && this.n > 0; }
  // Wakes it up: the top card moves, and whatever lives in it does something. A creature has moves of its own, so its card only hops.
  stir(act, what = act) { if (this.b.s.calm) return; this.act = { what: this.beast ? 'hop' : LASTS[act] ? act : 'hop', t: 0 }; this.shine = 0; this.react(what); this.b.s.moved = true; }
  react(what, o = {}) { if (this.b.s.calm) return; this.port?.react(what, { dx: 0, dz: -1, n: 6, ...o }); this.beast?.react(what, o); }
  // Something happened in the game.
  feel(what) { if (this.b.s.calm) return; this.port?.react(what, { dx: 0, dz: -1, n: 5 }); if (FELT.has(what)) this.beast?.react(what); }
  settle() { this.cap.position.set(0, this.base / this.u, 0); }
  frame(dt) {
    const { s } = this.b; if (!this.g.visible) return; if (this.shine != null) { this.shine += dt * 1.25; this.sheen.value = this.shine * 2.6 - 1.3; if (this.shine > 1.1) { this.shine = null; this.sheen.value = -9; } }
    const a = A, c = this.cap; antics('', 1, 0, 0, a); if (this.act) { const q = (this.act.t += dt) / LASTS[this.act.what]; if (q >= 1) this.act = null; else { antics(this.act.what, q, 0, 0, a); s.moved = true; } }
    // Nobody may see what's on the front, so here a whole turn is made lying flat.
    const big = Math.abs(a.yaw) > 1 || this.act?.what === 'boss' || this.act?.what === 'win', k = this.beast ? .35 : 1; c.rotation.set(a.pitch * .8, big ? a.yaw : 0, big ? a.roll : -a.yaw, 'YXZ'); c.position.set(a.x, this.base / this.u + a.up * 1.7 * k, a.y * -.8);
    // Your own creature moves with every frame, or every other one on a weak phone. The others take turns, and where a deck is only a few dots wide its picture will do.
    const w = this.beast; if (!w) return; this.acc += dt; const on = w.g.visible = this.near || this.across() > (w.g.visible ? 21 : 25); if (!on) { this.awake = false; return; } if (this.awake && (s.calm || (this.beat = (this.beat ?? this.s.k) + 1) % (s.q === 'low' ? 2 : this.near ? 1 : s.q === 'high' ? 2 : 3)) || !this.seen()) return;
    this.awake = true; w.tick(this.acc); this.acc = 0; w.U.uDim.value = 1 - .3 * (s.dim?.value || 0); w.g.updateWorldMatrix(true, true); w.shadow(s.renderer, s.camera, w.g, true); s.moved = true;
  }
  // How wide the deck is on the screen, in dots.
  across() { const b = this.b, c = b.s.camera; return b.cw * b.ps * b.s.h / (2 * Math.tan(c.fov * Math.PI / 360) * Math.max(.1, EYE.setFromMatrixPosition(this.cap.matrixWorld).distanceTo(c.position))); }
  // Is any of it on the screen?
  seen() { const p = EYE.setFromMatrixPosition(this.cap.matrixWorld).project(this.b.s.camera); return p.z < 1 && Math.abs(p.x) < 1.25 && Math.abs(p.y) < 1.3; }
  // Where the window on top is, and whether it's in sight: for whoever draws what's behind it. And how it's turned, so that what shines in it mirrors the room from here.
  eye(cam) { const c = this.cap; if (!this.g.visible || !c.visible) return null; c.updateWorldMatrix(true, false); I.copy(c.matrixWorld).invert(); EYE.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(I); EYE.y -= this.plane; if (EYE.y <= .2) return null; I.multiplyMatrices(cam.matrixWorldInverse, c.matrixWorld).multiply(FLAT); this.facing.setFromMatrix4(I); const e = this.facing.elements; for (let i = 0; i < 9; i += 3) { const k = 1 / Math.hypot(e[i], e[i + 1], e[i + 2]); e[i] *= k; e[i + 1] *= k; e[i + 2] *= k; } return EYE; }
  get near() { const b = this.b; return b.focus ? b.focus === this.pid : b.watch ? b.watch === this.pid : this.s.k === 0; }
  dispose() { this.key = null; this.clear(); this.g.removeFromParent(); }
}
