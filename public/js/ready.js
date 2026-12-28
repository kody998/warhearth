// Getting things ready before they're needed, so nothing stutters on a phone. Pictures are handed to the graphics chip a frame at a
// time, and the look of every effect is built once, while the game loads, and kept. (The 3D library throws away a look that nobody
// uses, and building it again takes a phone long enough to notice.)
import * as THREE from 'three';
const plain = t => { const q = new THREE.DataTexture(new Uint8Array(4), 1, 1); q.colorSpace = t.colorSpace; q.channel = t.channel; return q; }, wait = ms => new Promise(r => setTimeout(r, ms));
// A picture, unpacked before anyone needs it.
export const loadPic = async u => { const i = new Image(); i.crossOrigin = 'anonymous'; await new Promise((ok, no) => { i.onload = ok; i.onerror = no; i.src = u; }); await i.decode?.().catch(() => { /* it's drawn all the same */ }); return i; };
export class Ready {
  constructor(stage) { this.s = stage; this.jobs = []; this.names = new Set(); this.kept = []; }
  // A few milliseconds of work per frame, always at least one job.
  soon(f) { return new Promise((ok, no) => this.jobs.push(() => { try { ok(f()); } catch (e) { no(e); } })); }
  frame() { const t = performance.now(); while (this.jobs.length) { this.jobs.shift()(); if (performance.now() - t > 3) return; } }
  give(t) { this.s.renderer.initTexture(t); return t; }
  // Builds the looks of everything in `o`, the way they'll be drawn at this table. The device does it in the background.
  build(o) { const s = this.s, r = s.renderer, was = r.getRenderTarget(); if (s.lost) return; r.setRenderTarget(s.composer ? s.composer.readBuffer : null); try { r.compile(o, s.camera, s.scene); } finally { r.setRenderTarget(was); } }
  // Keeps a copy of a look for as long as the table stands. Its pictures aren't kept, only how it's drawn.
  keep(name, o) {
    if (this.names.has(name)) return; this.names.add(name); o.traverse(m => { if (!m.material) return; const c = new (m.isInstancedMesh ? THREE.InstancedMesh : m.isPoints ? THREE.Points : THREE.Mesh)(m.geometry, null, 1); if (m.instanceColor) c.instanceColor = m.instanceColor; c.material = [m.material].flat().map(M => { const U = M.uniforms; if (U) M.uniforms = {}; const q = M.clone(); if (U) M.uniforms = U; for (const k in q) if (q[k]?.isTexture) q[k] = plain(q[k]); q.onBeforeCompile = M.onBeforeCompile; return q; }); if (!Array.isArray(m.material)) c.material = c.material[0]; this.kept.push(c); this.build(c); });
  }
  again() { for (const c of this.kept) this.build(c); }
  // Everything `o` needs, before it's shown: its looks and its pictures. Never waits longer than a moment.
  async prep(o, ms = 1500) {
    const T = new Set(), L = new Set(); o.traverse(m => { for (const M of [m.material].flat()) if (M) { L.add(M); for (const k in M) if (M[k]?.isTexture) T.add(M[k]); for (const u of Object.values(M.uniforms || {})) if (u?.value?.isTexture) T.add(u.value); } }); let late = false; const left = () => [...L].some(M => this.s.renderer.properties.get(M).currentProgram?.isReady?.() === false);
    this.build(o); await Promise.race([wait(ms).then(() => { late = true; }), (async () => { for (const t of T) { if (t.image?.decode) await t.image.decode().catch(() => { /* fine */ }); await this.soon(() => this.give(t)); } while (!late && this.s.on && left()) await wait(12); })()]);
  }
}
