// Thick sleeves on the table. Every card in one has a real body: a frame that stands up around it, on both sides.
// Your own deck is the whole model from Blender. Everything else gets a light body with a picture of that model on it, taken once as the table is laid.
// The window on top of a deck is drawn from where you really are, so you look into it, past the frame, however the table turns.
import * as THREE from 'three';
import { shine } from './shine.js';
import { CARDW, CARDH, TALL, SUNK, OUT, EDGE, LASTS, antics, frameGeo, frameLook, bodyGeo } from './frame3d.js';
import { frameOf, frameNamed } from '../shared/frames.js';
import { prefs } from './store.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), RW = CARDW + EDGE * 2, RH = CARDH + EDGE * 2, soft = (k, dt) => 1 - Math.exp(-k * dt);
export const LIP = .11, FIT = .94; // how far a frame stands up above what's in it. A card in one is a touch smaller, so the cards beside it keep their room.
// Where on the picture of the frame: cards say where they are on themselves, and the frame reaches over the edge.
export const RINGS = `uniform sampler2D uRing;uniform vec4 uGlw;vec4 rim4(vec2 u){return texture2D(uRing,(u-.5)*vec2(${(CARDW / RW).toFixed(5)},${(CARDH / RH).toFixed(5)})+.5);}
vec3 frameC(vec2 u,float f,float nl,float gl){vec4 q=rim4(u);float k=clamp(q.a*1.25-.25,0.,1.);vec3 c=mix(vec3(.035,.03,.028),q.rgb,smoothstep(.02,.16,q.a))*mix(.5,1.15,smoothstep(-.3,.85,nl));if(f>4.5)c=c*.62;c+=gl*.22*vec3(1.,.9,.72)*(.3+c);return c+uGlw.rgb*k*uGlw.a*(f>4.5?.35:1.);}`;
const NONE = new THREE.DataTexture(new Uint8Array([60, 50, 44, 60]), 1, 1); NONE.needsUpdate = true; export const bare = () => ({ uRing: { value: NONE }, uGlw: { value: new THREE.Vector4(0, 0, 0, 0) } });
// For hands and decks: the same body, many times over in one drawing. f: what part it is (see bodyGeo).
const MANY_VS = `attribute float aF;varying vec2 vU;varying vec3 vN,vW;varying float vF;void main(){vU=uv;vF=aF;mat4 m=modelMatrix;\n#ifdef USE_INSTANCING\nm=m*instanceMatrix;\n#endif\nvec4 w=m*vec4(position,1.);vW=w.xyz;mat3 q=mat3(m);vN=normalize(q*(normal/vec3(dot(q[0],q[0]),dot(q[1],q[1]),dot(q[2],q[2]))));gl_Position=projectionMatrix*viewMatrix*w;}`;
const MANY_FS = `uniform sampler2D uBack;uniform float uNight,uSh,uWet;varying vec2 vU;varying vec3 vN,vW;varying float vF;${RINGS}void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW),L=normalize(vec3(4.,17.,-3.)-vW),R=reflect(-V,N);float nl=dot(N,L);vec3 c;
if(vF>2.5){c=frameC(vU,vF,nl,pow(max(dot(R,normalize(vec3(.22,1.,-.6))),0.),24.));}
else if(vF>1.5)c=mix(vec3(.05,.045,.042),vec3(.34,.30,.26),smoothstep(-.4,.8,nl))+pow(max(dot(R,normalize(vec3(.22,1.,-.6))),0.),12.)*.25;else if(vF<.5)c=vec3(.03,.025,.022);
else{c=texture2D(uBack,vU).rgb*mix(.72,1.04,smoothstep(-.25,.85,nl));vec2 e=min(vU,1.-vU)*vec2(7.16,10.);if(uGlw.a>0.)c*=mix(.5,1.,smoothstep(.1,.75,min(e.x,e.y)));c+=(pow(max(dot(R,normalize(vec3(.22,1.,-.6))),0.),34.)*.17+pow(max(dot(R,normalize(vec3(-.55,1.,-.1))),0.),70.)*.10)*vec3(1.,.84,.6)*uWet;}
float d=(vU.x*.6+vU.y*.8-.7)*1.7-uSh;c+=(c*1.1+.05)*exp(-d*d*22.);c=mix(c,c*vec3(.62,.7,1.),uNight*.55);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}`;
const many = (board, back, f, wet = 1) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uBack: { value: back }, uWet: { value: wet }, uNight: board.s.dim, uSh: { value: -9 }, ...(f ? { uRing: { value: f.ring.texture }, uGlw: f.glw } : bare()) }, vertexShader: MANY_VS, fragmentShader: MANY_FS });
// A card that lies with its back up, measured in card units: how the body of a card is laid down there.
const FLAT = new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0, -1), V(0, 1, 0)), DOWN = new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, 0, -1), V(0, -1, 0)), I = new THREE.Matrix4(), EYE = V(), A = {};

export class Skins {
  constructor(board) { this.b = board; this.m = new Map(); }
  // What goes round this player's cards: { id, t, ... }, or nothing. `where`: 'deck' for decks and hands, 'card' for the cards in play.
  of(p, where = 'card') { const k = prefs.frames || (this.b.s.thin > 1 ? 'deck' : ''); if (!p || k === 'off' || k === 'deck' && where === 'card' || k === 'mine' && p.id !== this.b.view?.me) return null; const f = frameOf(p.shell, p.sleeve); if (!f) return null; const e = this.get(f.id); return e.ready ? { ...e, t: f.t, tall: TALL[f.t], geo: this.body(f.t) } : null; }
  body(t) { return bodyGeo(t, [1 / CARDW, 1 / CARDH, 1 / CARDH], true); }
  get(id) {
    let e = this.m.get(id); if (e) return e; const s = this.b.s, W = { high: 768, medium: 576, low: 240 }[s.q], c = new THREE.Color(frameNamed(id).glow); e = { id, ready: false, glw: { value: new THREE.Vector4(c.r, c.g, c.b, .8) }, ring: new THREE.WebGLRenderTarget(W, Math.round(W * RH / RW), { depthBuffer: true, samples: s.q === 'low' ? 0 : 4, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) }; e.ring.texture.anisotropy = s.q === 'low' ? 2 : 8; this.m.set(id, e);
    Promise.all([frameGeo(id), this.fin ||= shine(s.renderer, s.q === 'low')]).then(async ([g, fin]) => {
      e.model = g; e.fin = fin; const M = frameLook(g, id, fin, TALL[2]); M.defines = { ...M.defines, BAKE: 1 }; M.blending = THREE.NoBlending; M.transparent = false; const m = new THREE.Mesh(g, M); m.frustumCulled = false; e.scene = new THREE.Scene(); e.scene.add(m); e.cam = new THREE.OrthographicCamera(-RW / 2, RW / 2, RH / 2, -RH / 2, 1, 30); e.cam.position.y = 12; e.cam.up.set(0, 0, -1); e.cam.lookAt(0, 0, 0); g.setDrawRange(0, Infinity); await s.ready.prep(e.scene); if (!s.on) return; this.bake(e); const all = new THREE.Group(), body = this.body(2), M2 = many(this.b, NONE, e), look = frameLook(g, id, fin); all.add(new THREE.Mesh(body, M2), new THREE.InstancedMesh(body, M2, 1), new THREE.Mesh(g, look)); await s.ready.prep(all); if (!s.on) return; this.warm = all; e.ready = true; this.b.reskin();
    }).catch(err => { console.warn('frame:', err.message); }); return e;
  }
  bake(e) { const r = this.b.s.renderer, was = r.getRenderTarget(), a = r.getClearAlpha(); r.getClearColor(COL); r.setRenderTarget(e.ring); r.setClearColor(0, 0); r.clear(); r.render(e.scene, e.cam); r.setRenderTarget(was); r.setClearColor(COL, a); }
  // What glows, breathes. The pictures are taken again when a phone has lost them.
  frame() { for (const e of this.m.values()) if (e.ready) { e.glw.value.w = .75 + (this.b.s.calm ? 0 : .3 * Math.sin(this.b.s.t * 1.7 + e.id.length)); if (this.again && !this.b.s.lost) this.bake(e); } this.again = this.b.s.lost; }
  dispose() { for (const e of this.m.values()) e.ring.dispose(); this.m.clear(); }
  // wet: how much it shines. A window has its own glass in its picture already.
  many(back, f, wet) { return many(this.b, back, f, wet); }
}
const COL = new THREE.Color(), BOX = new THREE.BoxGeometry(1, 1, 1);
// How many sleeves you see of a deck, and how high it is, in card units.
const MOST = { 1: 11, 2: 6, 3: 4 }; export const heap = (n, f) => { const k = n ? Math.min(n, Math.max(1, Math.ceil(n * MOST[f.t] / 100))) : 0, step = f.tall + LIP * 1.5; return { k, step, h: k * step }; };
// One player's deck.
export class Deck {
  constructor(board, pid, seat) { this.b = board; this.pid = pid; this.s = seat; this.g = new THREE.Group(); seat.lib.add(this.g); this.cap = new THREE.Group(); this.facing = new THREE.Matrix3(); this.g.add(this.cap); this.box = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial()); this.box.visible = false; this.box.userData.pile = { pid, zone: 'library' }; seat.lib.add(this.box); this.sheen = { value: -9 }; this.on = { value: 1 }; this.go = { value: 0 }; this.dim = { value: 1 }; this.glow = 0; this.t = Math.random() * 9; this.yaw = this.pit = 0; this.out = false; this.top = 0; }
  // The size of a card unit here.
  get u() { return this.b.ch * this.b.ps / CARDH; }
  update(p) {
    const b = this.b, n = p.zones.library, f = b.skins.of(p, 'deck'), q = b.s.q, mine = this.s.k === 0, fine = !!f && q !== 'low' && b.s.thin < 1 && (mine || q === 'high' && b.n < 5), key = [p.sleeve, f?.id, f?.t, fine, b.ps, b.cw].join(), u = this.u; this.n = n; this.f = f;
    if (key !== this.key) { this.key = key; this.build(p, f, fine); } const H = f ? heap(n, f) : null, h = f ? H.h * u : Math.max(.001, n * .0085); this.h = h; if (this.under) this.under.count = Math.max(0, H.k - 1); this.cap.visible = n > 0; this.base = f ? (H.h - H.step / 2) * u : h + .018; this.box.scale.set(b.cw * b.ps, h + .04, b.ch * b.ps); this.box.position.y = h / 2; this.show(!this.out); this.settle(); return h;
  }
  build(p, f, fine) {
    const b = this.b, u = this.u, x = b.cw * b.ps / CARDW, back = b.backTex(p.sleeve), deep = b.backs.get(p.sleeve); this.clear(); const k = f ? FIT : 1; this.g.scale.set(x * k, u, u * k); const port = this.port = deep?.port?.(this, b.s.q === 'low' ? 1 : this.s.k === 0 ? 2 : 1) || null, tex = port ? port.t : back; this.cap.clear();
    const put = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 2; this.cap.add(o); return o; }, place = (o, f) => { const M = new THREE.Matrix4(), rnd = j => Math.sin(j * 91.7 + 3) * .5; for (let j = 0; j < 12; j++) { M.makeRotationY(rnd(j) * .05).setPosition(rnd(j + 7) * .16, heap(99, f).step * (j + .5), rnd(j + 13) * .12); M.multiply(DOWN).multiply(I.makeScale(CARDW, CARDH, CARDH)); o.setMatrixAt(j, M); } o.frustumCulled = false; o.renderOrder = 2; this.g.add(o); return o; };
    if (!f) { const m = this.mine(b.skins.many(tex, null, port ? .15 : 1)); m.uniforms.uSh = this.sheen; const o = put(b.slab, m); o.matrixAutoUpdate = false; o.matrix.copy(DOWN).multiply(I.makeScale(CARDW, CARDH, 1 / u)); this.plane = .018 / u; return; }
    this.plane = f.tall / 2 - SUNK; if (!fine) { const m = this.mine(b.skins.many(tex, f, port ? .15 : 1)), o = put(f.geo, m); m.uniforms.uSh = this.sheen; o.matrixAutoUpdate = false; o.matrix.copy(DOWN).multiply(I.makeScale(CARDW, CARDH, CARDH)); this.under = place(new THREE.InstancedMesh(f.geo, this.mine(b.skins.many(back, f)), 12), f); return; }
    const m = this.mine(frameLook(f.model, f.id, f.fin, f.tall)); Object.assign(m.uniforms, { uOn: this.on, uGo: this.go, uSh: this.sheen, uDim: this.dim }); put(f.model, m); const mid = this.mine(b.skins.many(tex, f, port ? .15 : 1)); mid.uniforms.uSh = this.sheen; const o = put(f.geo, mid); o.matrixAutoUpdate = false; o.matrix.copy(DOWN).multiply(I.makeScale(CARDW, CARDH, CARDH)); mid.fragmentShader = mid.fragmentShader.replace('if(vF>2.5){', 'if(vF>1.5||vF<.5)discard;if(vF>2.5){'); this.under = place(new THREE.InstancedMesh(f.geo, this.mine(b.skins.many(back, f)), 12), f);
  }
  mine(x) { (this.bin ||= []).push(x); return x; }
  clear() { for (const x of this.bin || []) x.dispose(); this.bin = []; this.under?.removeFromParent(); this.under?.dispose(); this.under = null; this.port?.end(); this.port = null; }
  // While a deck is being shuffled it isn't lying here.
  show(on) { this.out = !on; const s = this.s; this.g.visible = on && this.n > 0; s.stackM.visible = on && this.n > 0 && !this.f; if (s.tray) s.tray.visible = !this.f; }
  // Wakes it up: the top card does something, its frame lights up, and whatever lives in it stirs.
  stir(act, what = act) { if (this.b.s.calm) return; this.act = { what: LASTS[act] ? act : 'hop', t: 0 }; this.react(what); this.b.s.moved = true; }
  react(what, o = {}) { if (this.b.s.calm) return; this.shine = 0; this.glow = 1; this.port?.react(what, { dx: 0, dz: -1, n: 6, ...o }); }
  settle() { this.cap.position.set(0, this.base / this.u, 0); }
  frame(dt) {
    if (!this.g.visible) return; const calm = this.b.s.calm; if (this.shine != null) { this.shine += dt * 1.25; this.sheen.value = this.shine * 2.6 - 1.3; if (this.shine > 1.1) { this.shine = null; this.sheen.value = -9; } } this.glow = Math.max(0, this.glow - dt * .7); this.dim.value = 1 - .32 * (this.b.s.dim?.value || 0); this.on.value = .85 + (calm ? 0 : .25 * Math.sin(this.b.s.t * 1.7)) + 2.4 * this.glow * this.glow; if (!calm) this.go.value += dt * (.5 + 5 * this.glow);
    const a = A, c = this.cap; antics('', 1, 0, 0, a); if (this.act) { const q = (this.act.t += dt) / LASTS[this.act.what]; if (q >= 1) this.act = null; else { antics(this.act.what, q, 0, 0, a); this.b.s.moved = true; } }
    // Nobody may see what's on the front, so here a whole turn is made lying flat.
    const big = Math.abs(a.yaw) > 1 || this.act?.what === 'boss' || this.act?.what === 'win'; c.rotation.set(a.pitch * .8, big ? a.yaw : 0, big ? a.roll : -a.yaw, 'YXZ'); c.position.set(a.x, this.base / this.u + a.up * 1.7, a.y * -.8);
  }
  // Where the window on top is, and whether it's in sight: for whoever draws what's behind it. And how it's turned, so that what shines in it mirrors the room from here.
  eye(cam) { const c = this.cap; if (!this.g.visible || !c.visible) return null; c.updateWorldMatrix(true, false); I.copy(c.matrixWorld).invert(); EYE.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(I); EYE.y -= this.plane; if (EYE.y <= .2) return null; I.multiplyMatrices(cam.matrixWorldInverse, c.matrixWorld).multiply(FLAT); this.facing.setFromMatrix4(I); const e = this.facing.elements; for (let i = 0; i < 9; i += 3) { const k = 1 / Math.hypot(e[i], e[i + 1], e[i + 2]); e[i] *= k; e[i + 1] *= k; e[i + 2] *= k; } return EYE; }
  get near() { const b = this.b; return b.focus ? b.focus === this.pid : b.watch ? b.watch === this.pid : this.s.k === 0; }
  dispose() { this.clear(); this.g.removeFromParent(); }
}
