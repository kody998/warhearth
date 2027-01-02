// The moving paintings on the 3D table. A playmat is painted straight onto its cloth. A card back is painted once per frame into a small picture
// that every card with that back shares, so decks, hands and shuffles all come alive for the price of one card.
import * as THREE from 'three';
import { GLSL, how, files, setOf, deepPic } from './living.js';
import { loadPic } from './ready.js';
export { setOf };
// The painting is mixed as it looks on a page, and only then turned into light.
const LIGHT = 'pow(clamp(living(LU,uLT),0.,1.5),vec3(2.2))';
const texture = async (stage, u, map) => { const i = await loadPic(u); return stage.ready.soon(() => { const t = new THREE.Texture(i); if (map) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } else t.anisotropy = stage.q === 'low' ? 2 : 8; t.needsUpdate = true; return stage.ready.give(t); }); };
const uniforms = (s, back, map, stage) => { const H = how(s, back); return { uMap: { value: map }, uHow: { value: new THREE.Vector4(...H.uHow) }, uSpark: { value: new THREE.Vector3(...H.uSpark) }, uGrain: { value: new THREE.Vector2(...H.uGrain) }, uLT: stage.calm ? { value: 1 } : stage.time }; };
// What the cloth of a mat needs: the painting, and what moves in it.
export async function liveMat(stage, s) { const f = files(s), [pic, map] = await Promise.all([texture(stage, f.pic), texture(stage, f.map, true)]); return { pic, map, U: uniforms(s, false, map, stage) }; }
// Goes into the shader of an ordinary picture in place of just looking the picture up.
export const weave = fs => fs.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\nuniform float uLT;\n${GLSL.replace('uPic,', '').replaceAll('uPic', 'map')}`).replace('#include <map_fragment>', `diffuseColor.rgb*=${LIGHT.replace('LU', 'vMapUv')};`);
const TIP = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationX(-.4)); // how a card usually lies in front of you
// The backs that are windows. One for everybody who has that back, drawn every other frame; the camera sways, so the card looks deep in your hand.
// How many dots across a back is painted. A phone's table gets by with fewer than a close-up on a page.
const wide = s => s.q === 'low' ? 256 : s.dots || (s.q === 'high' ? 640 : 512);
export class DeepBack {
  constructor(stage, set) {
    this.s = stage; const big = stage.q !== 'low', W = wide(stage); this.rt = new THREE.WebGLRenderTarget(W, Math.round(W * 1.396), { depthBuffer: true, samples: big ? 2 : 0, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.rt.texture.anisotropy = big ? 8 : 2; this.t = this.rt.texture; this.n = this.at = 0; this.ports = new Set();
    Promise.all([import('./deep.js'), import('./worlds.js')]).then(async ([{ Window }, { WORLDS }]) => { const w = new Window({ renderer: stage.renderer, get calm() { return stage.calm; }, low: !big, small: true, give: t => stage.ready.give(t) }, WORLDS[set.id]); if (!await w.build()) return; await stage.ready.prep(w.scene); this.win = w; this.now = true; stage.moved = true; }).catch(() => this.still(set));
  }
  async still(set) { try { const pic = await texture(this.s, deepPic(set, true)); pic.colorSpace = THREE.SRGBColorSpace; const g = new THREE.PlaneGeometry(2, 2), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: pic, depthTest: false })); this.win = { scene: new THREE.Scene().add(m), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), tick() {}, look() {} }; this.now = this.s.moved = true; } catch { /* a dark back stays */ } }
  // The window on top of somebody's deck gets a picture of its own, drawn from where you really are. So it's as deep as the playmat, and as smooth.
  port(deck, k = 1) { const W = this.s.q === 'low' ? 256 : k > 1 ? (this.s.q === 'high' ? 768 : 576) : 384, rt = new THREE.WebGLRenderTarget(W, Math.round(W * 1.396), { depthBuffer: true, samples: this.s.q === 'low' ? 0 : k > 1 ? 4 : 2, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), p = { rt, t: rt.texture, deck, now: true, react: (what, o) => this.win?.w?.react?.(what, o), end: () => { this.ports.delete(p); rt.dispose(); } }; rt.texture.anisotropy = k > 1 ? 8 : 4; this.ports.add(p); return p; }
  draw() {
    const w = this.win, s = this.s, low = s.q === 'low'; if (!w || s.lost) return; const n = ++this.n, first = this.now, list = []; this.now = false; if (first || !s.calm && n % (low ? 4 : this.ports.size ? 3 : 2) === 0) list.push(null);
    // The nearest deck every frame. The others take turns, and one that's out of sight waits.
    let i = 0; for (const p of this.ports) { const near = p.deck.near; i++; if (!(first || p.now || (s.calm ? s.moved || s.drift : near ? !low || n & 1 : (n + i) % (low ? 6 : 3) === 0))) continue; const e = p.deck.eye(s.camera); if (!e) continue; list.push([p, e.x, e.y, e.z]); }
    if (!list.length) return; const dt = first ? .016 : Math.min(.1, s.t - this.at); this.at = s.t; if (!s.calm || first) w.tick(dt); const r = s.renderer, was = r.getRenderTarget(); for (const q of list) { w.w?.U.uTurn.value.copy(q ? q[0].deck.facing || TIP : TIP); if (!q) { if (!s.calm) w.look(Math.sin(s.t * .6) * 2.6, Math.cos(s.t * .43) * 1.6); } else { q[0].now = false; w.from ? w.from(q[1], q[2], q[3]) : 0; } r.setRenderTarget(q ? q[0].rt : this.rt); r.clear(); r.render(w.scene, w.cam); } r.setRenderTarget(was);
  }
}
export class LiveBack {
  constructor(stage, s) {
    this.s = stage; const big = stage.q !== 'low', W = wide(stage); this.rt = new THREE.WebGLRenderTarget(W, Math.round(W * 1.396), { depthBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.rt.texture.anisotropy = big ? 8 : 2; this.t = this.rt.texture; this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); this.n = 0;
    const f = files(s, true); this.up = Promise.all([texture(stage, f.pic), texture(stage, f.map, true)]).then(([pic, map]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...uniforms(s, true, map, stage), uPic: { value: pic } }, vertexShader: 'varying vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 vU;uniform float uLT;\n${GLSL}\nvoid main(){gl_FragColor=vec4(min(${LIGHT.replace('LU', 'vU')},1.),1.);}` })); m.frustumCulled = false; this.scene.add(m); this.now = true; stage.moved = true; }).catch(() => { /* a dark back stays */ });
  }
  draw() { if (!this.mesh || !this.now && (this.s.calm || this.s.q === 'low' && this.n++ & 1)) return; this.now = false; const r = this.s.renderer, was = r.getRenderTarget(); r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(was); }
}
