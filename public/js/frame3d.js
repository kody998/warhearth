// The body of a sleeve: a frame with real thickness, back and front. Up close it's the whole model from Blender (blender/frames.py).
// On the table every card gets a simple body with a picture of that model on it, so a hundred of them cost a phone next to nothing.
import * as THREE from 'three';
import { SHINE, CALM } from './shine.js';
import { frameNamed } from '../shared/frames.js';
// Everything is measured in the units of the worlds: a card is 7.16 wide and 10 high. TALL: how thick each choice is. OUT: how far a frame stands out. DEEP: how far down the card lies in it.
export const CARDW = 7.16, CARDH = 10, TALL = { 1: .2, 2: .55, 3: 1 }, OUT = .46, SUNK = .07, EDGE = .62;
const DIR = 'assets/frames/', got = new Map();
// The front half comes from a file, the back half is its mirror image. aK: finish, how far it goes along with the thickness, which half, what it turns with.
export function frameGeo(id) {
  if (!got.has(id)) got.set(id, (async () => {
    const r = await fetch(`${DIR}${id}.bin`); if (!r.ok) throw new Error(id); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), N = head.n; let at = 4 + n; const take = (T, k) => { const a = new T(b, at, N * k); at += a.byteLength; return a; }, two = (a, T, f) => { const o = new T(a.length * 2); o.set(a); o.set(a, a.length); for (let i = 0; i < N; i++) f(o, (N + i) * 4); return o; };
    const pos = two(take(Int16Array, 4), Int16Array, (o, i) => { o[i + 1] = -o[i + 1]; }), nor = two(take(Int8Array, 4), Int8Array, (o, i) => { o[i + 1] = -o[i + 1]; }), col = two(take(Uint8Array, 4), Uint8Array, () => { /* the same */ }), kind = two(take(Uint8Array, 4), Uint8Array, (o, i) => { o[i + 2] = 1; }), half = new Uint16Array(b, at, head.i), ix = new Uint16Array(head.i * 2); ix.set(half); for (let i = 0; i < half.length; i += 3) { ix[head.i + i] = half[i] + N; ix[head.i + i + 1] = half[i + 2] + N; ix[head.i + i + 2] = half[i + 1] + N; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aK', new THREE.BufferAttribute(kind, 4, false)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12); g.userData = { m: head.m, hubs: head.hubs || [], front: head.i }; return g;
  })().catch(e => { got.delete(id); throw e; })); return got.get(id);
}
const HUBS = 12;
// uTh: how thick. uGo: how far its wheels have turned. uGl: how bright what glows is. uSh: a sheen that passes over it. kit: the light, from shine.js. Works for one of them, and for a pile of them in one drawing.
export function frameLook(geo, id, kit, tall = TALL[2]) {
  const f = frameNamed(id), clear = id === 'glass'; return new THREE.ShaderMaterial({
    transparent: clear, ...(clear ? { premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : {}), defines: clear ? { CLEAR: 1 } : {}, uniforms: { ...kit, uTh: { value: tall }, uM: { value: geo.userData.m }, uHub: { value: [...Array(HUBS)].map((_, i) => new THREE.Vector3(...(geo.userData.hubs[i] || [0, 0, 0]))) }, uGo: { value: 0 }, uGl: { value: new THREE.Color(f?.glow || '#ffffff') }, uOn: { value: 1 }, uSh: { value: -9 }, uDim: { value: 1 } },
    vertexShader: `attribute vec4 aC,aK;uniform float uTh,uM,uGo;uniform vec3 uHub[${HUBS}];centroid varying vec3 vN,vV,vL,vP,vO;flat varying vec3 vA,vB;varying vec4 vC;varying float vK;void main(){vC=aC;vK=aK.x;float s=1.-2.*aK.z;vec3 p=position.xyz*uM,n=normal.xyz,a=vec3(1.,0.,0.),b=vec3(0.,1.,0.);vO=n;vP=p;int i=int(aK.w+.5);if(i>0){vec3 h=uHub[i-1];float t=uGo*h.z,c=cos(t),q=sin(t);mat2 r=mat2(c,q,-q,c);p.xz=h.xy+r*(p.xz-h.xy);n.xz=r*n.xz;a.xz=r*a.xz;}p.y+=s*aK.y/255.*uTh*.5;vL=p;
mat4 m=modelViewMatrix;mat3 nm=normalMatrix;\n#ifdef USE_INSTANCING\nm=m*instanceMatrix;nm=mat3(m);\n#endif\nvec4 v=m*vec4(p,1.);vV=-v.xyz;vN=normalize(nm*n);vA=normalize(nm*a);vB=normalize(nm*b);gl_Position=projectionMatrix*v;}`,
    fragmentShader: `centroid varying vec3 vN,vV,vL,vP,vO;flat varying vec3 vA,vB;varying vec4 vC;varying float vK;uniform vec3 uGl;uniform float uOn,uSh,uDim;${CALM}${SHINE}void main(){int k=int(vK+.5);vec3 g=normalize(vN),v=normalize(vV),t=vC.rgb*vC.rgb*2.2,c;float ao=clamp(max(t.r,max(t.g,t.b))*1.15,.2,1.);vec4 q=grain3(k,vP,normalize(vO));vec3 n=normalize(g+vA*q.x+vB*q.y+cross(vA,vB)*q.z);
#ifndef CLEAR
if(k==12)c=gem(g,v,t,vP);else
#endif
c=surf(k,n,g,v,t,ao,q.w);c+=uGl*vC.a*uOn;float d=(vL.x*.6-vL.z*.8)*.16-uSh;c+=(c*1.3+.05)*exp(-d*d*26.);float a=1.;
#ifdef CLEAR
if(k==12){float nv=clamp(dot(n,v),.02,1.),e=1.-nv,f=.05+.95*e*e*e*e*e;a=.10+.55*e*e*e;c=sky(refract(-v,n,.72),.30)*vec3(.80,.93,1.)*(.05+.30*e*e)+sky(reflect(-v,n),.04)*f*1.5+(c*0.);float d2=(vL.x*.6-vL.z*.8)*.16-uSh;c+=.10*exp(-d2*d2*26.);}
#endif

#ifdef BAKE
c-=uGl*vC.a*uOn;
#ifdef CLEAR
c=mix(c,vec3(.50,.55,.60),.55);
#endif
a=.2+.8*vC.a;
#endif
gl_FragColor=vec4(calm(c,1.06)*uDim,a);\n#include <colorspace_fragment>\n}` });
}
// The simple body: the outline of a card, pulled round a few steps. t 0 is an ordinary thin sleeve: soft plastic that stands out a little.
// uv: where on the card. aF: 0 the front, 1 the back, 2 the edge of a thin one, 3 and 4 the frame on the front and the back, 5 its side. s: how its measures are turned into yours.
const bodies = new Map();
export function bodyGeo(t, [sx, sy, sz] = [1, 1, 1], flat = false) {
  const key = [t, sx, sy, sz, flat].join(); if (bodies.has(key)) return bodies.get(key); const T = (t ? TALL[t] : .16) / 2, r = .36, n = 8, a = CARDW / 2 - r, b = CARDH / 2 - r, O = [], P = [], U = [], N = [], F = [], I = []; for (const [x, y, q] of [[a, b, 0], [-a, b, 1], [-a, -b, 2], [a, -b, 3]]) for (let i = 0; i <= n; i++) { const w = (q + i / n) * Math.PI / 2; O.push([x, y, Math.cos(w), Math.sin(w)]); }
  const at = (p, o) => [p[0] + p[2] * (r + o), p[1] + p[3] * (r + o)], put = (x, y, z, nx, ny, nz, f, u = x, v = y) => { P.push(x * sx, y * sy, z * sz); const k = Math.hypot(nx / sx, ny / sy, nz / sz) || 1; N.push(nx / sx / k, ny / sy / k, nz / sz / k); U.push(u / CARDW + .5, v / CARDH + .5); F.push(f); return F.length - 1; }, m = O.length;
  // On the page (flat false) the back looks up, along y. On the table it looks away from you, along -z, the way the cards there lie.
  const prof = t ? [[-.17, T - .07, 0, 1], [-.17, T + .03, -.6, .8], [-.02, T + .11, 0, 1], [.28, T + .11, 0, 1], [.43, T + .03, .8, .6], [OUT, T - .08, 1, 0]] : [[-.02, T, 0, 1], [.05, T, .3, .95], [.085, T - .05, 1, .2]];
  const ring = (s, f) => { const o = P.length / 3; prof.forEach(([d, z, no, nz]) => O.forEach(p => { const [x, y] = at(p, d); { const [a_, b_] = d > .36 ? at(p, .36) : [x, y]; put(x, y, z * s, p[2] * no, p[3] * no, nz * s, f, a_ * s, b_); } })); for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < m; i++) { const A = o + j * m + i, B = o + j * m + (i + 1) % m, C = A + m, D = B + m; s > 0 ? I.push(A, C, D, A, D, B) : I.push(A, D, C, A, B, D); } };
  ring(1, t ? 3 : 2); ring(-1, t ? 4 : 2); { const d = prof[prof.length - 1], o = P.length / 3; for (const s of [1, -1]) O.forEach(p => { const [x, y] = at(p, d[0]); put(x, y, d[1] * s, p[2], p[3], 0, t ? 5 : 2, ...at(p, .36)); }); for (let i = 0; i < m; i++) { const A = o + i, B = o + (i + 1) % m; I.push(A, A + m, B + m, A, B + m, B); } }
  if (flat) for (const s of [1, -1]) { const z = (t ? T - SUNK : T) * s, o = P.length / 3; put(0, 0, z, 0, 0, s, s > 0 ? 0 : 1); O.forEach(p => { const [x, y] = at(p, 0); put(x, y, z, 0, 0, s, s > 0 ? 0 : 1, x * s); }); for (let i = 0; i < m; i++) { const A = o + 1 + i, B = o + 1 + (i + 1) % m; s > 0 ? I.push(o, A, B) : I.push(o, B, A); } }
  const g = new THREE.BufferGeometry(); for (const [k, v, c] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['aF', F, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, c)); g.setIndex(I); if (!flat) g.rotateX(Math.PI / 2); bodies.set(key, g); return g;
}
// ---- what a sleeve does when something wakes it: a hop, a lunge, a shudder, a turn on the spot, a dance. q goes from 0 to 1.
// Gives back how far it's turned (yaw, pitch, roll), where it went (x, y: along the card) and how high it is (up). On the page and on the table alike.
export const LASTS = { hop: .62, attack: .75, hurt: .7, boss: 1.35, win: 2.1 };
const ease = x => x * x * (3 - 2 * x), bell = (q, a, b) => ease(Math.min(1, q / a)) * (1 - ease(Math.max(0, (q - b) / (1 - b))));
export function antics(what, q, px = 0, py = 0, o = {}) {
  o.yaw = o.pitch = o.roll = o.x = o.y = o.up = 0; if (q <= 0 || q >= 1) return o; const s = Math.sin(q * Math.PI);
  if (what === 'attack') { o.up = 2.9 * bell(q, .45, .5); o.pitch = -.5 * bell(q, .3, .3) + .62 * bell(Math.max(0, (q - .32) / .68), .2, .35); o.y = 1.5 * bell(Math.max(0, (q - .35) / .65), .2, .3); }
  else if (what === 'hurt') { const k = Math.exp(-q * 4.2) * (1 - q); o.yaw = Math.sin(q * 44) * .3 * k; o.x = Math.sin(q * 51 + 1) * .55 * k; o.roll = Math.sin(q * 37) * .09 * k; o.pitch = -.22 * bell(q, .1, .3); }
  else if (what === 'boss') { o.yaw = Math.PI * 2 * ease(q); o.up = 2.6 * s; }
  else if (what === 'win') { o.yaw = Math.PI * 4 * ease(q); o.up = 3.1 * s ** .7 + .35 * Math.sin(q * 22) * s; o.roll = .16 * Math.sin(q * 12.5) * s; }
  else { o.up = 2.1 * s * Math.exp(-q * .9); o.yaw = .32 * px * s; o.pitch = .2 * py * s; } return o;
}
