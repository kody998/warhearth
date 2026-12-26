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
// Dark leather, old wood, weathered stone and worn bronze.
const MOOD = { stone: '#6d6459', coral: '#4c1518', slate: '#17141b', felt: '#17110f', rock: '#38303a', turf: '#2f3329', wood: '#4a2d1b', brass: '#a87b3d', steel: '#b9bcc4', gem: '#ffffff' };
// Real grain on every surface. The models carry no layout for pictures, so each face takes the one it points at.
const GRAIN = { felt: ['leather', 17, 2.5, 2.3, 2.1], slate: ['wood', 13, 1.5, 1.35, 1.2], wood: ['wood', 11, 1.7, 1.5, 1.3], stone: ['stone', 12, .8, .74, .66], rock: ['stone', 14, .5, .45, .42] }, tiles = {}, tile = n => { if (!tiles[n]) { const t = tiles[n] = new THREE.TextureLoader().load(`assets/tex/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; } return tiles[n]; };
const grain = (o, k = 1) => { const G = GRAIN[o.material.name], g = o.geometry; if (!G || !g.attributes.normal) return; if (!g.attributes.uv) { const p = g.attributes.position, n = g.attributes.normal, u = new Float32Array(p.count * 2), v = new THREE.Vector3(), d = new THREE.Vector3(), N = new THREE.Matrix3().getNormalMatrix(o.matrix); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrix); d.fromBufferAttribute(n, i).applyMatrix3(N); const x = Math.abs(d.x), y = Math.abs(d.y), z = Math.abs(d.z); u[i * 2] = (y >= x && y >= z ? v.x : x > z ? v.z : v.x) / G[1] * k; u[i * 2 + 1] = (y >= x && y >= z ? v.z : v.y) / G[1] * k; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); } o.material.map = tile(G[0]); o.material.color.setRGB(G[2], G[3], G[4]); o.material.needsUpdate = true; };
const worn = m => { if (MOOD[m.name]) m.color.set(MOOD[m.name]); if (m.metalness > .3) { m.metalness = .55; m.roughness = .4; m.emissive = m.color.clone().multiplyScalar(.13); } return m; };
export class Stage {
  constructor(host) {
    this.host = host; this.q = prefs.quality || (matchMedia('(pointer:coarse)').matches ? 'medium' : 'high'); this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: this.q !== 'low', powerPreference: 'high-performance' }); r.outputColorSpace = THREE.SRGBColorSpace; host.append(r.domElement); r.domElement.className = 'gl';
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog('#1e1410', 80, 340); this.camera = new THREE.PerspectiveCamera(38, 1, .5, 700); this.scene.add(this.camera);
    this.ticks = new Set(); this.t = 0; this.shake = 0; this.pad = { top: 0, bottom: 0 }; this.padNow = { top: 0, bottom: 0 }; this.thrift = matchMedia('(pointer:coarse)').matches; this.rig = { az: 0, pol: .72, d: 30, x: 0, z: 6, fov: 46 }; this.goal = { ...this.rig }; this.moved = true; this.time = { value: 0 };
    this.hemi = new THREE.HemisphereLight('#cdbfd4', '#2a1f22', 1.6); this.scene.add(this.hemi); const s = this.sun = new THREE.DirectionalLight('#ffc48a', 2.2); s.position.set(-30, 46, -28); this.scene.add(s); this.fire = new THREE.PointLight('#ffa45c', 70, 26, 1.7); this.fire.position.set(0, 2.2, 0); this.scene.add(this.fire);
    this.sky(); this.flame(); this.buildComposer(); this.resize(); this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host); this.on = true; this.last = performance.now(); this.slow = 0; r.domElement.addEventListener('webglcontextlost', e => e.preventDefault()); r.domElement.addEventListener('webglcontextrestored', () => { this.buildComposer(); this.resize(); });
    this.loop = now => { if (!this.on) return; this.raf = requestAnimationFrame(this.loop); this.frame(now); }; this.raf = requestAnimationFrame(this.loop);
  }
  async load(progress) {
    const L = new GLTFLoader(), get = (u, a, b) => L.loadAsync(u, e => e.total && progress?.(a + (b - a) * e.loaded / e.total)); const [t, p] = await Promise.all([get('assets/table.glb', 0, .9), get('assets/props.glb', .9, 1)]);
    t.scene.traverse(o => { if (!o.isMesh) return; o.matrixAutoUpdate = false; o.updateMatrix(); this.clear(o); const m = o.material; if (/coal|glow/.test(m.name)) { o.material = new THREE.MeshBasicMaterial({ name: m.name, color: /coal/.test(m.name) ? '#e0702a' : '#ffcf8a' }); return; } worn(m).vertexColors = !!o.geometry.attributes.color; grain(o); });
    this.scene.add(t.scene); this.props = {}; p.scene.traverse(o => { if (o.name && ['crown', 'tomb', 'gem', 'sword', 'tray', 'coin'].includes(o.name)) this.props[o.name] = o; }); progress?.(1);
  }
  // The old fire pit's fittings in the middle give way to the life counter.
  clear(o) { const g = o.geometry, p = g.attributes.position, ix = g.index; if (!ix) return; const keep = [], v = new THREE.Vector3(), low = i => { v.fromBufferAttribute(p, i).applyMatrix4(o.matrix); return Math.hypot(v.x, v.z) < 4.4 && v.y > .02; }; for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (!t.every(low)) keep.push(...t); } if (keep.length < ix.count) g.setIndex(keep); }
  night(k) { this.dark = k; const mix = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), k); this.sun.intensity = 2.2 - 1.2 * k; this.sun.color.copy(mix('#ffc48a', '#8fb0ff')); this.hemi.intensity = 1.6 - .5 * k; this.hemi.color.copy(mix('#cdbfd4', '#8c9be0')); this.scene.fog.color.copy(mix('#1e1410', '#10131f')); this.pano.color.copy(mix('#ffffff', '#6f82c4')); this.up.color.copy(mix('#140f18', '#0a0d18')); this.skyU.uNight.value = k; this.onnight?.(); }
  prop(n) { const o = this.props?.[n]?.clone(true); if (o) { o.position.set(0, 0, 0); o.traverse(m => { if (m.isMesh) { worn(m.material); grain(m, 5); } }); } return o; }
  // A volcano burning on the horizon, painted in 1770s Naples, and smoke far below.
  sky() {
    const u = this.skyU = { uT: this.time, uNight: { value: 0 } }; this.up = new THREE.MeshBasicMaterial({ color: '#140f18', side: THREE.BackSide, depthWrite: false, fog: false }); const dome = new THREE.Mesh(new THREE.SphereGeometry(440, 24, 16), this.up); dome.renderOrder = -10; this.scene.add(dome);
    const tex = new THREE.TextureLoader().load('assets/gang/pano.webp', () => { this.pano.map = tex; this.pano.needsUpdate = true; this.pano.visible = true; }); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(-3, 1); tex.anisotropy = 4; this.pano = new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, visible: false }); const R = 400, H = 2 * Math.PI * R / 3 / 4, wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 64, 1, true), this.pano); wall.position.y = H / 2 - 62; wall.renderOrder = -9; this.scene.add(wall);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(398, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ depthWrite: false, uniforms: u, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `${NOISE}varying vec3 vP;uniform float uT,uNight;void main(){vec2 p=vP.xz*.03;float n=fbm(p+vec2(uT*.012,0.)+fbm(p*1.6)*.6);vec3 c=mix(vec3(.075,.052,.045),vec3(.20,.135,.105),smoothstep(.28,.78,n));c=mix(c,vec3(.10,.068,.06),smoothstep(150.,390.,length(vP.xz)));c=mix(c,c*vec3(.6,.75,1.35),uNight);gl_FragColor=vec4(pow(c,vec3(2.2)),1.);\n#include <colorspace_fragment>\n}` })); sea.position.y = -40; sea.renderOrder = -8; this.scene.add(sea);
  }
  flame() {
    const g = new THREE.PlaneGeometry(3.2, 4.2).translate(0, 1.9, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: this.time, uC: this.flameC = { value: new THREE.Color('#93490f') }, uP: this.flameP = { value: 1 } }, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `${NOISE}varying vec2 vU;uniform float uT,uP;uniform vec3 uC;void main(){vec2 p=vU;float x=(p.x-.5)*2.;float n=fbm(vec2(p.x*3.4,p.y*2.6-uT*1.7));x+=(n-.45)*.8*p.y;float w=mix(.62,.05,pow(p.y,.7));float f=smoothstep(w,w*.15,abs(x))*smoothstep(1.,.25,p.y+(n-.4)*.5)*smoothstep(0.,.09,p.y);vec3 c=mix(uC,vec3(1.,.9,.55),smoothstep(.35,1.,f*(1.25-p.y)));gl_FragColor=vec4(c*f*1.15*uP,f);}` });
    this.flameM = new THREE.Mesh(g, m); this.flameM.scale.setScalar(.8); this.flameM.renderOrder = 4; this.flameM.visible = false; this.scene.add(this.flameM);
  }
  buildComposer() { this.composer?.dispose(); this.composer = null; if (this.q === 'low') return; const c = this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.q === 'high' ? 4 : 2 })); c.addPass(new RenderPass(this.scene, this.camera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .3, .45, 1.1); c.addPass(this.bloom); c.addPass(new OutputPass()); }
  setQuality(q) { this.q = q; this.buildComposer(); this.resize(); }
  resize() { const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1, cap = { high: 2, medium: 1.6, low: 1.15 }[this.q], pr = this.pr = Math.min(devicePixelRatio || 1, cap); this.w = w; this.h = h; this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h); if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); this.bloom.resolution.set(w * pr / 2, h * pr / 2); } this.camera.aspect = w / h; this.project(); this.onresize?.(); if (this.raf) this.draw(); }
  draw() { if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }
  // The room the interface takes. The picture slides over to its new middle instead of jumping.
  setPad(top, bottom, soft) { this.pad = { top, bottom }; if (!soft || this.calm) this.padNow = { top, bottom }; this.project(); }
  project() { const c = this.camera; c.fov = this.rig.fov; c.updateProjectionMatrix(); c.projectionMatrix.elements[9] -= (this.padNow.bottom - this.padNow.top) / this.h; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); this.moved = true; }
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
    const P = this.pad, N = this.padNow, pd = Math.abs(P.top - N.top) + Math.abs(P.bottom - N.bottom); if (pd > .3) { N.top += (P.top - N.top) * k; N.bottom += (P.bottom - N.bottom) * k; } if (pd > .3 || Math.abs(this.camera.fov - r.fov) > .01) this.project();
    if (this.moved) { const c = this.camera, sp = Math.sin(r.pol), sh = this.calm ? 0 : this.shake; c.position.set(r.x + r.d * sp * Math.sin(r.az) + (Math.random() - .5) * sh, r.d * Math.cos(r.pol) + (Math.random() - .5) * sh, r.z + r.d * sp * Math.cos(r.az) + (Math.random() - .5) * sh); c.lookAt(r.x, 0, r.z); c.updateMatrixWorld(); }
    const was = this.moved; this.moved = false;
    this.shake *= Math.exp(-dt * 7); this.flameM.rotation.y = r.az; this.fire.intensity = (34 + 6 * Math.sin(this.t * 9) * Math.sin(this.t * 5.3)) * this.flameP.value; for (const t of [...this.ticks]) t.f(this.t); this.onframe?.(dt, was); if (m > .0004 || this.shake > .001) this.moved = true;
    // On a phone a still table is drawn half as often, which keeps it cool and saves battery.
    if (this.thrift && !was && !this.moved && !this.ticks.size && (this.skip = !this.skip)) return; this.draw();
    if (!prefs.quality && document.visibilityState === 'visible') { this.slow = dt > .045 ? this.slow + 1 : Math.max(0, this.slow - 2); if (this.slow > 90 && this.q !== 'low') { this.slow = 0; this.setQuality(this.q === 'high' ? 'medium' : 'low'); } }
  }
  screen(v) { const p = v.clone().project(this.camera); return { x: (p.x + 1) * this.w / 2, y: (1 - p.y) * this.h / 2, ok: p.z < 1 }; }
  dispose() { this.on = false; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.composer?.dispose(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}
export const easeOut = x => 1 - (1 - x) ** 3, easeIn = x => x * x * x, linear = x => x, inOut = x => (x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2), back = x => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
