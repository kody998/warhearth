// Renderer, sky-sanctuary environment, camera rig and frame loop.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { prefs } from './store.js';
const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}`;
export { NOISE };
// Flat color, three steps of shade and an ink line around everything, like the emblem.
export const INK = '#140c3c';
const MOOD = { stone: '#9a8cf0', coral: '#ef3b63', slate: '#3a2c96', felt: '#33278a', rock: '#5a4bc4', turf: '#8a4bdc', wood: '#6a35bd', brass: '#ffbe1c', steel: '#d9e2ff', gem: '#ffffff' };
const STEPS = new THREE.DataTexture(new Uint8Array([118, 118, 118, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1); STEPS.needsUpdate = true;
const toons = new Map(), toon = m => { if (!toons.has(m)) toons.set(m, new THREE.MeshToonMaterial({ name: m.name, color: MOOD[m.name] || m.color, gradientMap: STEPS })); return toons.get(m); };
// The ink line: the same shape in one dark color, pushed out along its corners and seen from the inside.
export function inked(o, w) {
  const g = o.geometry.clone(), p = g.attributes.position, n = g.attributes.normal, sum = new Map(), key = i => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`; for (let i = 0; i < p.count; i++) { const k = key(i), v = sum.get(k) || sum.set(k, [0, 0, 0]).get(k); v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i); }
  const s = 1 / (Math.cbrt(Math.abs(o.matrixWorld.determinant())) || 1); for (let i = 0; i < p.count; i++) { const v = sum.get(key(i)), l = Math.hypot(...v) || 1; p.setXYZ(i, p.getX(i) + v[0] / l * w * s, p.getY(i) + v[1] / l * w * s, p.getZ(i) + v[2] / l * w * s); }
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, fog: false })); m.userData.ink = true; return m;
}
export class Stage {
  constructor(host) {
    this.host = host; this.q = prefs.quality || (matchMedia('(pointer:coarse)').matches ? 'medium' : 'high'); this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: this.q !== 'low', powerPreference: 'high-performance' }); r.outputColorSpace = THREE.SRGBColorSpace; host.append(r.domElement); r.domElement.className = 'gl';
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog('#857bdc', 90, 420); this.camera = new THREE.PerspectiveCamera(38, 1, .5, 700); this.scene.add(this.camera);
    this.ticks = new Set(); this.t = 0; this.shake = 0; this.pad = { top: 0, bottom: 0 }; this.rig = { az: 0, pol: .72, d: 30, x: 0, z: 6, fov: 46 }; this.goal = { ...this.rig }; this.moved = true; this.time = { value: 0 };
    this.hemi = new THREE.HemisphereLight('#ffffff', '#8f86e6', 1.7); this.scene.add(this.hemi); const s = this.sun = new THREE.DirectionalLight('#fff4dc', 1.9); s.position.set(-30, 46, -28); this.scene.add(s); this.fire = new THREE.PointLight('#c78bff', 40, 18, 1.7); this.fire.position.set(0, 2.2, 0); this.scene.add(this.fire);
    this.sky(); this.flame(); this.buildComposer(); this.resize(); this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host); this.on = true; this.last = performance.now(); this.slow = 0; r.domElement.addEventListener('webglcontextlost', e => e.preventDefault()); r.domElement.addEventListener('webglcontextrestored', () => { this.buildComposer(); this.resize(); });
    this.loop = now => { if (!this.on) return; this.raf = requestAnimationFrame(this.loop); this.frame(now); }; this.raf = requestAnimationFrame(this.loop);
  }
  async load(progress) {
    const L = new GLTFLoader(), get = (u, a, b) => L.loadAsync(u, e => e.total && progress?.(a + (b - a) * e.loaded / e.total)); const inks = [], [t, p] = await Promise.all([get('assets/table.glb', 0, .9), get('assets/props.glb', .9, 1)]);
    t.scene.traverse(o => { if (!o.isMesh) return; o.matrixAutoUpdate = false; o.updateMatrix(); this.clear(o); const m = o.material; if (/coal|glow/.test(m.name)) { o.material = new THREE.MeshBasicMaterial({ name: m.name, color: /coal/.test(m.name) ? '#b96bff' : '#ffe27a' }); return; } o.material = toon(m); inks.push(o); });
    t.scene.updateMatrixWorld(true); for (const o of inks) o.add(inked(o, .045));
    this.scene.add(t.scene); this.props = {}; p.scene.traverse(o => { if (o.name && ['crown', 'tomb', 'gem', 'sword', 'tray', 'coin'].includes(o.name)) this.props[o.name] = o; }); progress?.(1);
  }
  // The old fire pit's fittings in the middle give way to the life counter.
  clear(o) { const g = o.geometry, p = g.attributes.position, ix = g.index; if (!ix) return; const keep = [], v = new THREE.Vector3(), low = i => { v.fromBufferAttribute(p, i).applyMatrix4(o.matrix); return Math.hypot(v.x, v.z) < 4.4 && v.y > .02; }; for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (!t.every(low)) keep.push(...t); } if (keep.length < ix.count) g.setIndex(keep); }
  night(k) { this.dark = k; const mix = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), k); this.sun.intensity = 1.9 - .9 * k; this.sun.color.copy(mix('#fff4dc', '#a8b4ff')); this.hemi.intensity = 1.7 - .55 * k; this.hemi.color.copy(mix('#ffffff', '#a79cff')); this.scene.fog.color.copy(mix('#857bdc', '#37298c')); this.pano.color.copy(mix('#ffffff', '#6a55c8')); this.up.color.copy(mix('#7468d4', '#2f2378')); this.skyU.uNight.value = k; this.onnight?.(); }
  prop(n) { const o = this.props?.[n]?.clone(true); if (o) { o.position.set(0, 0, 0); o.updateMatrixWorld(true); const L = []; o.traverse(m => { if (m.isMesh && !m.userData.ink) L.push(m); }); for (const m of L) { m.material = toon(m.material); m.add(inked(m, n === 'coin' ? .012 : .02)); } } return o; }
  // A drawn sky: castles and clouds all the way round, and a floor of flat cloud far below.
  sky() {
    const u = this.skyU = { uT: this.time, uNight: { value: 0 } }; this.up = new THREE.MeshBasicMaterial({ color: '#7468d4', side: THREE.BackSide, depthWrite: false, fog: false }); const dome = new THREE.Mesh(new THREE.SphereGeometry(440, 24, 16), this.up); dome.renderOrder = -10; this.scene.add(dome);
    const tex = new THREE.TextureLoader().load('assets/gang/pano.webp', () => { this.pano.map = tex; this.pano.needsUpdate = true; this.pano.visible = true; }); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(-3, 1); tex.anisotropy = 4; this.pano = new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, visible: false }); const R = 400, H = 2 * Math.PI * R / 3 / 4, wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 64, 1, true), this.pano); wall.position.y = H / 2 - 62; wall.renderOrder = -9; this.scene.add(wall);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(398, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ depthWrite: false, uniforms: u, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `${NOISE}varying vec3 vP;uniform float uT,uNight;void main(){vec2 p=vP.xz*.03;float n=fbm(p+vec2(uT*.012,0.)),e=fwidth(n)*1.2;vec3 c=mix(vec3(.271,.224,.627),vec3(.361,.314,.741),smoothstep(.40-e,.40+e,n));c=mix(c,vec3(.447,.400,.812),smoothstep(.50-e,.50+e,n));c=mix(c,vec3(.545,.506,.886),smoothstep(.60-e,.60+e,n));c=mix(c,c*vec3(.42,.34,.8),uNight);gl_FragColor=vec4(pow(c,vec3(2.2)),1.);\n#include <colorspace_fragment>\n}` })); sea.position.y = -40; sea.renderOrder = -8; this.scene.add(sea);
  }
  flame() {
    const g = new THREE.PlaneGeometry(3.2, 4.2).translate(0, 1.9, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: this.time, uC: this.flameC = { value: new THREE.Color('#b96bff') }, uP: this.flameP = { value: 1 } }, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `${NOISE}varying vec2 vU;uniform float uT,uP;uniform vec3 uC;void main(){vec2 p=vU;float x=(p.x-.5)*2.;float n=fbm(vec2(p.x*3.4,p.y*2.6-uT*1.7));x+=(n-.45)*.8*p.y;float w=mix(.62,.05,pow(p.y,.7));float f=smoothstep(w,w*.15,abs(x))*smoothstep(1.,.25,p.y+(n-.4)*.5)*smoothstep(0.,.09,p.y);vec3 c=mix(uC,vec3(1.,.9,.55),smoothstep(.35,1.,f*(1.25-p.y)));gl_FragColor=vec4(c*f*1.15*uP,f);}` });
    this.flameM = new THREE.Mesh(g, m); this.flameM.scale.setScalar(.8); this.flameM.renderOrder = 4; this.flameM.visible = false; this.scene.add(this.flameM);
  }
  buildComposer() { this.composer?.dispose(); this.composer = null; if (this.q === 'low') return; const c = this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.q === 'high' ? 4 : 2 })); c.addPass(new RenderPass(this.scene, this.camera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .3, .45, 1.1); c.addPass(this.bloom); c.addPass(new OutputPass()); }
  setQuality(q) { this.q = q; this.buildComposer(); this.resize(); }
  resize() { const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1, cap = { high: 2, medium: 1.6, low: 1.15 }[this.q], pr = this.pr = Math.min(devicePixelRatio || 1, cap); this.w = w; this.h = h; this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h); if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); this.bloom.resolution.set(w * pr / 2, h * pr / 2); } this.camera.aspect = w / h; this.project(); this.onresize?.(); if (this.raf) this.draw(); }
  draw() { if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }
  setPad(top, bottom) { this.pad = { top, bottom }; this.project(); }
  project() { const c = this.camera; c.fov = this.rig.fov; c.updateProjectionMatrix(); c.projectionMatrix.elements[9] -= (this.pad.bottom - this.pad.top) / this.h; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); this.moved = true; }
  // Distance needed to see a w x d area lying on the table, allowing for the interface around it.
  fit(w, d, pol, fov = 38) { const c = this.camera, f = Math.tan(fov * Math.PI / 360), free = Math.max(.35, 1 - (this.pad.top + this.pad.bottom) / this.h); return Math.max(w / 2 / (f * c.aspect) + d * .35 * Math.sin(pol), (d * Math.cos(pol) / 2 + 1) / (f * free) + d * .2); }
  // The view from a chair: your own mat along the bottom edge, the table stretching away, and the far side still in sight.
  // `near`, `far` and `wide` describe the table; `pol` is how far you lean back and `fov` how much you take in.
  seat({ near, far, wide }, pol, fov) {
    const t = Math.tan(fov * Math.PI / 360), a = Math.atan(Math.max(.3, 1 - (this.pad.top + this.pad.bottom) / this.h) * t), asp = this.w / this.h; const at = d => { const y = d * Math.cos(pol), cz = near + y * Math.tan(pol - a); return { y, cz, z: cz - d * Math.sin(pol) }; };
    const ok = d => { const { y, cz } = at(d), dep = Math.hypot(cz - near, y) * Math.cos(a); return dep * t * asp >= wide / 2 && Math.atan((cz - far) / y) <= pol + a; }; let lo = 6, hi = 90; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; } return { az: 0, pol, d: hi, x: 0, z: at(hi).z, fov };
  }
  look(g, snap) { for (const k in g) if (Number.isFinite(g[k])) this.goal[k] = g[k]; if (g.pol != null && g.fov == null && g.d != null) this.goal.fov = 38; const d = this.goal.az - this.rig.az; this.rig.az += Math.round(d / (2 * Math.PI)) * 2 * Math.PI; if (snap || this.calm) Object.assign(this.rig, this.goal); this.moved = true; }
  anim(dur, fn, ease = easeOut, delay = 0) { return new Promise(res => { const t0 = this.t + delay, k = { f: t => { const x = (t - t0) / dur; if (x < 0) return; fn(ease(Math.min(1, x)), Math.min(1, x)); if (x >= 1) { this.ticks.delete(k); res(); } } }; this.ticks.add(k); }); }
  wait(s) { return this.anim(s, () => {}); }
  frame(now) {
    const dt = Math.min(.1, (now - this.last) / 1000); this.last = now; this.t += Math.min(dt, .05); this.time.value = this.t;
    const r = this.rig, g = this.goal, k = 1 - Math.exp(-dt * 5.2); let m = 0; for (const a in g) { const d = g[a] - r[a]; if (!Number.isFinite(d)) { if (Number.isFinite(g[a])) r[a] = g[a]; else g[a] = r[a]; m++; continue; } m += Math.abs(d); r[a] += d * k; } if (m > .0004 || this.shake > .001) this.moved = true;
    if (Math.abs(this.camera.fov - r.fov) > .01) this.project();
    if (this.moved) { const c = this.camera, sp = Math.sin(r.pol), sh = this.calm ? 0 : this.shake; c.position.set(r.x + r.d * sp * Math.sin(r.az) + (Math.random() - .5) * sh, r.d * Math.cos(r.pol) + (Math.random() - .5) * sh, r.z + r.d * sp * Math.cos(r.az) + (Math.random() - .5) * sh); c.lookAt(r.x, 0, r.z); c.updateMatrixWorld(); }
    const was = this.moved; this.moved = false;
    this.shake *= Math.exp(-dt * 7); this.flameM.rotation.y = r.az; this.fire.intensity = (34 + 6 * Math.sin(this.t * 9) * Math.sin(this.t * 5.3)) * this.flameP.value; for (const t of [...this.ticks]) t.f(this.t); this.onframe?.(dt, was); if (m > .0004 || this.shake > .001) this.moved = true;
    this.draw();
    if (!prefs.quality && document.visibilityState === 'visible') { this.slow = dt > .045 ? this.slow + 1 : Math.max(0, this.slow - 2); if (this.slow > 90 && this.q !== 'low') { this.slow = 0; this.setQuality(this.q === 'high' ? 'medium' : 'low'); } }
  }
  screen(v) { const p = v.clone().project(this.camera); return { x: (p.x + 1) * this.w / 2, y: (1 - p.y) * this.h / 2, ok: p.z < 1 }; }
  dispose() { this.on = false; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.composer?.dispose(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}
export const easeOut = x => 1 - (1 - x) ** 3, easeIn = x => x * x * x, linear = x => x, inOut = x => (x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2), back = x => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
