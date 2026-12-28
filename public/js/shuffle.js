// Shuffling, the way it's done at a real table: the deck is split, riffled together, bridged, cut and squared up.
// One deck is a single drawing of a few dozen cards. Each bends by itself, so nothing here is a film: every shuffle falls differently.
import * as THREE from 'three';
import { easeOut, easeIn, inOut } from './scene.js';
import { sfx } from './audio.js';
import { prefs } from './store.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), at = (u, a, b) => Math.min(1, Math.max(0, (u - a) / (b - a))), mix = (a, b, k) => a + (b - a) * k;
// iA: along the card, up, across, twist. iB: how far the inner end is lifted, which half it's in, how high it arches, its shade.
const VS = `attribute vec4 iA,iB;attribute float aF;uniform float uW,uL,uTh,uArch;varying vec2 vU;varying vec3 vN,vW;varying float vF,vK,vL;void main(){vU=uv;vF=aF;vK=iB.w;vL=(iB.x+iB.z)/uL;float c=cos(iA.w),s=sin(iA.w);vec2 q=vec2(position.x*uW,position.y*uL);q=vec2(c*q.x-s*q.y,s*q.x+c*q.y);
float k=clamp(.5-iB.y*q.y/uL,0.,1.),up=iB.x*k*k,sl=-iB.y*2.*iB.x*k/uL;q.y*=1.-.30*vL*vL;float al=(q.y+iA.x)/uArch;up+=iB.z*max(0.,1.-al*al);sl+=abs(al)<1.?-2.*iB.z*al/uArch:0.;float n=1./sqrt(1.+sl*sl),h=iA.y+position.z*uTh;
vec3 p=vec3(q.x+iA.z,up+n*h,-(q.y+iA.x-sl*n*h));vec3 N=aF>1.5?vec3(normal.x,0.,-normal.y):vec3(0.,n,sl*n)*(aF<.5?1.:-1.);vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*N);gl_Position=projectionMatrix*viewMatrix*w;}`;
const FS = `uniform sampler2D uBack;uniform vec3 uC;uniform float uGlow,uNight;varying vec2 vU;varying vec3 vN,vW;varying float vF,vK,vL;void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW),L=normalize(vec3(4.,17.,-3.)-vW),R=reflect(-V,N);float nl=dot(N,L);vec3 c;if(vF>1.5)c=mix(vec3(.20,.14,.085),vec3(.60,.50,.36),vK)*(.62+.38*smoothstep(-.2,.9,nl))+uC*uGlow*(.05+.55*vL);else if(vF>.5)c=vec3(.085,.072,.066);else{c=texture2D(uBack,vU).rgb*mix(.58,1.04,smoothstep(-.25,.85,nl));
float g=pow(max(dot(R,normalize(vec3(.22,1.,-.6))),0.),34.),g2=pow(max(dot(R,normalize(vec3(-.55,1.,-.1))),0.),70.);c+=(g*.20+g2*.12)*vec3(1.,.84,.6);}c=mix(c,c*vec3(.62,.7,1.),uNight*.55);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}`;
// A card cut into strips across its length, so it can curl.
let base; function strips() {
  if (base) return base; const end = [[.5, .452], [.49, .486], [.466, .5]], rows = [...end.map(([y, w]) => [-y, w]), ...Array.from({ length: 9 }, (_, i) => [-.466 + .932 * (i + 1) / 10, .5]), ...end.map(([y, w]) => [y, w]).reverse()], P = [], U = [], N = [], F = [], I = [], put = (x, y, z, n, f) => { P.push(x, y, z); U.push(x + .5, y + .5); N.push(...n); F.push(f); return F.length - 1; }, quad = (a, b, c, d) => I.push(a, b, c, a, c, d);
  for (let i = 0; i < rows.length - 1; i++) { const [y0, w0] = rows[i], [y1, w1] = rows[i + 1]; quad(put(-w0, y0, .5, [0, 0, 1], 0), put(w0, y0, .5, [0, 0, 1], 0), put(w1, y1, .5, [0, 0, 1], 0), put(-w1, y1, .5, [0, 0, 1], 0)); quad(put(w0, y0, -.5, [0, 0, -1], 1), put(-w0, y0, -.5, [0, 0, -1], 1), put(-w1, y1, -.5, [0, 0, -1], 1), put(w1, y1, -.5, [0, 0, -1], 1)); for (const s of [1, -1]) { const n = [s, 0, 0]; quad(put(s * w0, y0, -.5, n, 2), put(s * w1, y1, -.5, n, 2), put(s * w1, y1, .5, n, 2), put(s * w0, y0, .5, n, 2)); } }
  for (const s of [1, -1]) { const w = rows[0][1], n = [0, s, 0]; quad(put(-w, s * .5, -.5, n, 2), put(w, s * .5, -.5, n, 2), put(w, s * .5, .5, n, 2), put(-w, s * .5, .5, n, 2)); } return base = { P, U, N, F, I };
}
// Which place each card falls into when the halves meet: mostly one from each side, now and then two or three together.
export function weave(K, half, rnd = Math.random) { const F = []; let r = 0, l = half, f = 0, right = rnd() < .5; while (r < half || l < K) { for (let n = 1 + (rnd() < .28) + (rnd() < .08); n > 0; n--) if (right ? r < half : l < K) F[right ? r++ : l++] = f++; right = !right; } return F; }
// What the cards look like while they're shuffled, for getting it ready early.
export const mixLook = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: VS, fragmentShader: FS });
const pace = () => (prefs.pace === 'fast' ? 1.35 : 1);

// Shuffles one player's library in the middle of their mat. high: during the game, floating clear of whatever they have in play.
export function shuffleDeck(b, pid, { high = false, rounds = 2, delay = 0, loud = 1, rate = 1 } = {}) {
  const s = b.seats.get(pid), p = b.view.players[pid], st = b.s, n = p?.zones.library || 0; if (!s?.stackM || n < 3) return Promise.resolve(); if (s.mixing) return s.mixing;
  const W = b.cw * b.ps, L = b.ch * b.ps, H = n * .0085, K = Math.min(n, { high: 54, medium: 44 }[st.q] || 28), th = H / K, half = K >> 1, S = L * .53, OV = L * .33, IN = L * .24, LIFT = L * .36, ARCH = L * .40, top = K - Math.round(K * .42), g = new THREE.BufferGeometry(), src = strips();
  for (const [k, a, z] of [['position', src.P, 3], ['uv', src.U, 2], ['normal', src.N, 3], ['aF', src.F, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, z)); const G = new THREE.InstancedBufferGeometry(); G.index = new THREE.BufferAttribute(new Uint16Array(src.I), 1); Object.assign(G.attributes, g.attributes); G.instanceCount = K;
  const iA = new THREE.InstancedBufferAttribute(new Float32Array(K * 4), 4).setUsage(THREE.DynamicDrawUsage), iB = new THREE.InstancedBufferAttribute(new Float32Array(K * 4), 4).setUsage(THREE.DynamicDrawUsage); G.setAttribute('iA', iA); G.setAttribute('iB', iB); const shade = Array.from({ length: K }, () => .35 + Math.random() * .65);
  const M = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uW: { value: W }, uL: { value: L }, uTh: { value: th * .92 }, uArch: { value: OV + L / 2 }, uBack: { value: b.backTex(p.sleeve) }, uC: { value: new THREE.Color(p.color) }, uGlow: { value: 0 }, uNight: st.dim }, vertexShader: VS, fragmentShader: FS }), m = new THREE.Mesh(G, M), dark = new THREE.Mesh(b.shadow.geometry, new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: b.shadow.material.alphaMap, transparent: true, opacity: 0, depthWrite: false, fog: false })), floor = new THREE.Group(); m.frustumCulled = dark.frustumCulled = false; m.renderOrder = 4; dark.renderOrder = 1; dark.rotation.x = -Math.PI / 2; floor.add(dark); m.visible = floor.visible = false; s.g.add(m, floor);
  // Where it happens: the deck's own spot, and the place it's lifted to. During the game yours stays as near the middle as the cards in your hand allow.
  const seen = f => { const p = st.screen(s.g.localToWorld(V(0, 1.2, b.r0 + b.D * f + W * .8))); return p.y < st.h - st.pad.bottom - 6; }, up = !high || s.k || b.watch ? .5 : [.5, .43, .36, .29, .22].find(seen) ?? .16;
  const h0 = s.lib.position.clone().add(V(0, .02, 0)), h1 = high ? V(0, s.k ? 1.7 : 1.2, b.r0 + b.D * up) : V(0, .05, b.r0 + b.D * .5), big = Math.min(1.55, b.W * .60 / (L * 2.06)), turn = s.k && Math.random() < .5 ? -1 : 1, spot = () => s.g.localToWorld(m.position.clone()), fx = b.fx, mine = pid === b.view.me, snd = (k, v = 1, rate = 1) => sfx(k, { v: v * loud, rate });
  const put = (i, a, y, w, tw, lift, side, arch) => { iA.setXYZW(i, a, y, w, tw); iB.setXYZW(i, lift, side, arch, shade[i]); }, still = (u, w = 0) => { for (let i = 0; i < K; i++) put(i, 0, (i + .5) * th, w, 0, 0, 1, 0); }, wide = x => { dark.scale.set(W * 1.25, (L + x * 2) * .98, 1); };
  const acts = [], add = (d, f, begin) => acts.push({ d, f, begin }); let F, J, w1 = 0;
  add(.46, u => { const k = inOut(u); m.position.lerpVectors(h0, h1, k); m.position.y += Math.sin(u * Math.PI) * (high ? .7 : 1.5); m.rotation.y = turn * Math.PI / 2 * k; m.scale.setScalar(mix(1, big, k)); M.uniforms.uGlow.value = k * .55; still(); wide(0); }, () => snd('grab', .7));
  for (let q = 0; q < rounds; q++) { const v = 1 + q * .22;
    // Split: the top half swings over to the other side, and both inner ends are bent up under the thumbs.
    add(.24 / v, u => { const k = inOut(u), l = LIFT * easeIn(u); for (let i = 0; i < K; i++) { const R = i < half, r = R ? i : i - half; put(i, (R ? 1 : -1) * S * k, mix((i + .5) * th, (r + .5) * th, k) + (R ? 0 : Math.sin(u * Math.PI) * L * .22), 0, 0, l, R ? 1 : -1, 0); } M.uniforms.uArch.value = OV + L / 2; wide(S * k); }, () => { F = weave(K, half); J = F.map(() => (Math.random() - .5) * .075); if (q) snd('tap2', .5); });
    // Riffle: the cards slip off the thumbs one by one and lace together.
    add(.80 / v, u => { let dr = 0, dl = 0; const T = F.map(f => f / K * .80), done = i => at(u, T[i], T[i] + .20); for (let i = 0; i < K; i++) if (u > T[i] + .1) i < half ? dr++ : dl++; for (let i = 0; i < K; i++) { const R = i < half, r = (R ? i : i - half) - (R ? dr : dl), k = done(i), e = easeIn(k), sd = R ? 1 : -1; put(i, sd * mix(S, OV, easeOut(k)), mix((Math.max(0, r) + .5) * th, (F[i] + .5) * th, k), 0, J[i] * k, LIFT * (1 - e), sd, 0); } wide(mix(S, OV, u)); if (Math.random() < .5) fx.burst(spot().add(V(0, H * big * u + .15, 0)), { color: p.color, n: 1, speed: 2.4, up: 1.2, dur: .7, size: .2, grav: -1.2, kind: 1 }); }, () => snd('riffle', 1.5, v));
    // Bridge: the laced halves are bowed up between the hands, then let go from the bottom so they fall flat in a wave.
    add(.62 / v, u => { const up = inOut(at(u, 0, .30)); for (let i = 0; i < K; i++) { const f = F[i], sd = i < half ? 1 : -1, t = .30 + .46 * f / K, k = at(u, t, t + .20), dn = 1 - k * k * (1 + .5 * Math.sin(k * Math.PI)); put(i, sd * mix(mix(OV, IN, up), 0, inOut(k)), (f + .5) * th, 0, J[i] * (1 - k), 0, sd, ARCH * up * Math.max(0, dn)); } M.uniforms.uArch.value = mix(OV, IN, up) + L / 2; wide(mix(OV, 0, u)); }, () => { snd('bridge', 1.4, v); });
  }
  // Cut: the top goes down beside the rest, and the rest goes on top of it.
  add(.44, u => { const a = inOut(at(u, 0, .48)), c = inOut(at(u, .42, .94)); w1 = W * 1.1; for (let i = 0; i < K; i++) i >= top ? put(i, 0, mix((i + .5) * th, (i - top + .5) * th, a) + Math.sin(a * Math.PI) * L * .20, w1 * a, 0, 0, 1, 0) : put(i, 0, mix((i + .5) * th, (i + K - top + .5) * th, c) + Math.sin(c * Math.PI) * L * .26, w1 * c, 0, 0, 1, 0); floor.userData.w = w1 * Math.max(a, c) * .5; }, () => snd('tap2', .9));
  add(.42, u => { const k = inOut(u); m.position.lerpVectors(h1, h0, k); m.position.y += Math.sin(u * Math.PI) * (high ? .6 : 1.3); m.rotation.y = turn * Math.PI / 2 * (1 - k); m.scale.setScalar(mix(big, 1, k)); M.uniforms.uGlow.value = (1 - k) * .55; still(u, w1 * (1 - easeOut(u))); floor.userData.w = 0; wide(0); });
  const show = on => { s.stackM.visible = s.top.visible = on && (b.view?.players[pid]?.zones.library || 0) > 0; };
  return s.mixing = new Promise(ok => {
    let last = st.last, clock = -delay, i = -1, from = 0; const tick = { f: () => {
      clock += Math.min(.25, (st.last - last) / 1000) * rate * pace() * (b.mixRate || 1); last = st.last; // by the clock on the wall, so a slow phone drops frames instead of time
      if (clock < 0) return; if (i < 0) { i = 0; m.visible = floor.visible = s.aloft = true; show(false); acts[0].begin?.(); } while (i < acts.length && clock - from >= acts[i].d) { acts[i].f(1); from += acts[i].d; if (++i < acts.length) acts[i].begin?.(); }
      if (i < acts.length) { acts[i].f((clock - from) / acts[i].d); iA.needsUpdate = iB.needsUpdate = true; floor.position.set(m.position.x, .032, m.position.z); floor.rotation.y = m.rotation.y; floor.scale.setScalar(m.scale.x); dark.position.x = floor.userData.w || 0; dark.material.opacity = .46 / (1 + m.position.y * .5); st.moved = true; return; }
      st.ticks.delete(tick); m.removeFromParent(); floor.removeFromParent(); G.dispose(); M.dispose(); dark.material.dispose(); s.mixing = null; s.aloft = false; show(true); const c = s.g.localToWorld(h0.clone()); snd('tap2', 1.1, .9); { fx.ring(c.clone().setY(.08), { color: p.color, r: L * .85, dur: .55, hdr: 1 }); fx.burst(c.clone().setY(.12), { color: '#b99a78', n: 16, speed: 3.2, flat: true, dur: .8, grav: 0, size: .5, hdr: .26 }); } if (mine) b.cb.mixed?.(); ok();
    } }; st.ticks.add(tick);
  });
}

// Before the first turn everyone shuffles at once, and any hands already drawn are dealt out card by card.
export async function shuffleUp(b, fast) {
  const v = b.view, st = b.s, k0 = Math.max(0, v.order.indexOf(v.me)), ids = [...v.order.slice(k0), ...v.order.slice(0, k0)].filter(i => !v.players[i].out); b.mixRate = 1; fast?.(() => { b.mixRate = 7; });
  await Promise.all(ids.map((id, i) => shuffleDeck(b, id, { delay: .1 + i * .16, loud: id === v.me ? 1 : .22 }))); if (!st.on || b.view?.status !== 'playing') return;
  const jobs = [], hands = ids.map(id => b.view.players[id].zones.hand.length), most = Math.max(...hands); for (let r = 0; r < most; r++) ids.forEach((id, i) => { if (r < hands[i]) jobs.push([id, jobs.length]); }); const step = Math.min(.055, 1.5 / Math.max(1, jobs.length)) / (b.mixRate > 1 ? 4 : 1);
  await Promise.all(jobs.map(([id, k]) => st.wait(k * step).then(() => { const s = b.seats.get(id); if (!s || !st.on) return; if (k % 3 === 0) sfx('draw', { v: .55 }); const c = b.ghost({ iid: 'd' + k, owner: id, hidden: true }, b.pilePos(id, 'library', 1), b.lying(id)); return b.glide(c, { p: id === v.me ? b.world(id, .5, 1.3, 2.4) : b.handPos(id), q: c.quaternion.clone(), s: .8 }, .34, .9, inOut).then(() => { b.drop(c); if (s.dealt != null && s.hand) s.hand.count = Math.min(16, ++s.dealt); }); }))); for (const s of b.seats.values()) s.dealt = null;
}
