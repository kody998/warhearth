// The things on the tables, and the tables themselves: real shapes and surfaces from Blender (blender/things.py, arenatables.py), lit here, now, by the light in shine.js.
import * as THREE from 'three';
import { SHINE, CALM, GRAIN, ofKind } from './shine.js';
// One file for every table: three things, each in parts that hang on their own hinge. Every point knows its color, how open it lies, its own light (and the light of the fires around it) and what it's made of.
export async function loadThings(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), N = head.n; let at = 4 + n; const take = (T, k) => { const a = new T(b, at, k); at += a.byteLength; return a; };
  const pos = take(Float32Array, N * 3), nor = take(Int8Array, N * 4), col = take(Uint8Array, N * 4), own = take(Uint8Array, N * 4), ix = take(Uint16Array, head.i), loot = {}, info = {};
  for (const [kind, k] of Object.entries(head.kinds)) { let o = null; info[kind] = { flames: k.flames, hinge: k.hinge }; for (const [p, [a, m, i, l]] of Object.entries(k.parts)) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos.slice(a * 3, (a + m) * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor.slice(a * 4, (a + m) * 4), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(col.slice(a * 4, (a + m) * 4), 4, true)); g.setAttribute('aE', new THREE.BufferAttribute(own.slice(a * 4, (a + m) * 4), 4, false)); g.setIndex(new THREE.BufferAttribute(ix.slice(i, i + l), 1)); g.computeBoundingSphere(); const x = new THREE.Mesh(g); if (!o) { o = x; o.name = kind; } else { x.name = `${kind}_${p}`; x.position.set(...k.hinge[p]); o.add(x); } } loot[kind] = o; }
  return { loot, info };
}
// kit: from shine.js. uTurn: how the room stands, seen from your chair. uFire, uHue: how brightly its own light burns, and in what color if somebody changed it. uTone: the light of the place.
export const thingLook = (kit, tone, dim) => new THREE.ShaderMaterial({ uniforms: { ...kit, uTone: tone, uDim: dim, uFire: { value: 1 }, uHue: { value: new THREE.Vector4(1, .42, .08, 0) } },
  vertexShader: 'attribute vec4 aC,aE;centroid varying vec3 vN,vV,vP,vO;flat varying vec3 vA,vB;flat varying vec2 vK;varying vec4 vC;varying vec3 vE;void main(){vC=vec4(aC.rgb*aC.rgb,aC.a);vE=aE.rgb*aE.rgb/16256.25;vK=vec2(mod(aE.a,64.),step(63.5,aE.a));vO=normal.xyz;vP=position;vec4 v=modelViewMatrix*vec4(position,1.);vV=-v.xyz;vN=normalize(normalMatrix*normal.xyz);vA=normalize(normalMatrix*vec3(1.,0.,0.));vB=normalize(normalMatrix*vec3(0.,1.,0.));gl_Position=projectionMatrix*v;}',
  fragmentShader: `centroid varying vec3 vN,vV,vP,vO;flat varying vec3 vA,vB;flat varying vec2 vK;varying vec4 vC;varying vec3 vE;uniform vec3 uTone;uniform vec4 uHue;uniform float uDim,uFire;${CALM}${SHINE}void main(){int k=int(vK.x+.5);vec3 g=normalize(vN),v=normalize(vV),c;float ao=clamp(vC.a,.04,1.);
#ifdef LITE
vec4 q=vec4(0.,0.,0.,.62);
#else
vec4 q=grain3(k,vP*1.5,normalize(vO));
#endif
vec3 n=normalize(g+vA*q.x+vB*q.y+cross(vA,vB)*q.z),t=vC.rgb/max(AL[k],vec3(.004));
if(k==12)c=gem(g,v,vC.rgb*2.2+.05,vP);else c=surf(k,n,g,v,t,ao,q.w);c*=uTone;
#ifdef LITE
c*=.66;
#endif
vec3 e=vE*uFire;if(uHue.w>0.)e=mix(e,max(e.r,max(e.g,e.b))*uHue.rgb*1.15,uHue.w);if(vK.y>.5)e*=smoothstep(.80,.30,q.w)*1.5+(1.-ao)*(1.-ao)*1.4;c+=e;c=mix(c,c*vec3(.38,.48,.95),uDim);gl_FragColor=vec4(calm(c,1.5),1.);\n#include <colorspace_fragment>\n}` });
// The top of the table. Its picture has the color and the light of its own fires. What the second picture knows (where there's metal, which way every spot leans) makes it answer your eye: gold that mirrors the room as you move, stone and wood you could feel.
// uKin: the grain of what it's made of besides metal (which one, its size, how much), and how much of it a big flat table can carry. uRoom: how the room stands in the world.
export const TOP = `${CALM}${SHINE}uniform vec4 uKin;uniform mat3 uRoom;uniform vec3 uTone;
vec3 top(vec3 c,vec3 s,vec3 w,vec2 u,vec3 V,vec3 G){G=normalize(G);vec2 l=s.gb*2.-1.;float m=s.r*s.r*(3.-2.*s.r);vec3 N=normalize(vec3(l.x,sqrt(max(1.-dot(l,l),.04)),-l.y));G*=dot(G,V)<-.25?-1.:1.;float e=smoothstep(.85,.1,abs(G.y));N=normalize(mix(N,G,e));c*=1.-.45*e;bool gold=m>.5;vec4 k=gold?${ofKind(0)}:uKin;float z_=(gold?.5:.34)*k.y;vec3 q=textureGrad(uGrain,vec3(u*z_,k.x),dFdx(u)*z_,dFdy(u)*z_).rgb;q.xy=(q.xy*2.-1.)*vec2(1.,-1.)*k.z;vec3 n=normalize(N+vec3(q.x,0.,-q.y)*mix(uKin.w,.55,m)*(1.-.85*smoothstep(.42,.75,max(c.r,max(c.g,c.b)))*(1.-m)));
float lum=dot(c,vec3(.3,.5,.2)),open=clamp(lum*3.4,0.,1.),nv=clamp(dot(n,V),.05,1.);const vec3 K=vec3(-.46,.74,.49);float d=dot(uRoom*n,K)-dot(uRoom*N,K);
vec3 o=c*clamp(1.+d*1.25,.35,1.9)*mix(.74,1.16,q.z);vec3 R=uRoom*reflect(-V,n);float f=.04+.96*pow(1.-nv,5.);if(m<.99)o+=textureLod(uEnv,R,5.*sqrt(clamp(.46-.12*q.z,.1,1.))).rgb*f*(.25+.75*open)*uTone*.85;
if(m>.01){float h=max(c.r,max(c.g,c.b));vec3 t=mix(c/max(h,.02),vec3(1.),.08)*.92;vec3 z=textureLod(uEnv,R,5.*sqrt(clamp(.16+(1.-q.z)*.30,.05,1.))).rgb*t*(.18+.82*open)*uTone+c*.34;o=mix(o,z,m);}return o;}`;
// What the base of every table is made of.
export const KIN = Object.fromEntries(Object.entries({ vault: 6, ember: 5, tide: 5, crypt: 5, grove: 6, dawn: 14 }).map(([p, k]) => [p, new THREE.Vector4(...GRAIN[k].slice(0, 3), { 5: .62, 14: .3 }[k] ?? 1)]));
