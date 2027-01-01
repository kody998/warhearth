// Worlds under the glass: what the 3D playmats, card backs and dice are made of. This is the workshop; the worlds themselves are in worlds.js.
// A world is a small landscape with real depth. Its ground is one picture laid over hills and hollows (blender/deep.py), and what lives in it is made of
// parts on hinges (blender/creatures.py) and of bodies that follow a line. All of it is lit by looking things up, so a phone can draw six of them.
import * as THREE from 'three';
import { NOISE } from './ease.js';
import { loadPic } from './ready.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k), LAMPS = 4, BONES = 30, DIR = 'assets/deep/', HIGH = new Set(['arms', 'grab', 'up', 'breath', 'roots']); // what may come out over the glass

// ---- the files. Every one is fetched once, however many players have it on the table.
const got = new Map(), once = (k, f) => { if (!got.has(k)) got.set(k, f().catch(e => { got.delete(k); throw e; })); return got.get(k); };
const bytes = u => once(u, () => fetch(DIR + u).then(r => { if (!r.ok) throw new Error(u); return r.arrayBuffer(); })), pic = u => once(u, () => loadPic(DIR + u));
// What creatures.py wrote: a few words about the parts, then their points.
const cast = async u => {
  const b = await bytes(u), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), N = head.n, g = new THREE.BufferGeometry(); let at = 4 + n; const take = (T, k, norm) => { const a = new T(b, at, N * k); at += a.byteLength; return new THREE.BufferAttribute(a, k, norm); };
  g.setAttribute('position', take(Int16Array, 4, true)); g.setAttribute('normal', take(Int8Array, 4, true)); g.setAttribute('aC', take(Uint8Array, 4, true)); g.setAttribute('aK', take(Uint8Array, 4, false)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, at, head.i), 1)); g.boundingSphere = new THREE.Sphere(V(), 1e3); return { g, head };
};
// The ground: how deep it is at every spot of a grid, and its picture on top.
const ground = async (u, nx, ny, w, d) => {
  const h = new Uint16Array(await bytes(u)), g = new THREE.PlaneGeometry(w, d, nx - 1, ny - 1).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, -h[i] / 1000); g.computeVertexNormals(); g.boundingSphere = new THREE.Sphere(V(), 1e3); return g;
};

// ---- the light. Every surface ends here: lamps that move, mist that gets thicker further down, and the dark when a player is out.
const LIT = `uniform vec4 uL[${LAMPS}];uniform vec3 uLC[${LAMPS}];uniform vec3 uFog;uniform vec2 uDeep;uniform float uDim,uT;
vec3 lamps(vec3 p,vec3 n){vec3 s=vec3(0.);for(int i=0;i<${LAMPS};i++){vec3 d=uL[i].xyz-p;float r=dot(d,d);s+=uLC[i]*(.3+.7*max(dot(d,n)/sqrt(r+.01),0.))/(1.+r*uL[i].w);}return s;}
vec3 settle(vec3 c,vec3 p){float k=clamp((-p.y-uDeep.x)*uDeep.y,0.,1.);return mix(c,uFog,k*k*(3.-2.*k))*uDim;}`;
const END = 'gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}';
// Light is added to what's there. It leaves the picture as see-through as it was, or on a page every spark would have a black edge.
export const GLOW = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
// Cards lie on the glass, so whatever lives below it stays below, unless it's coming out for a moment.
const UNDER = 'uniform float uTop;vec3 under(vec3 p){p.y=min(p.y,uTop)+max(p.y-uTop,0.)*.03;return p;}';
// A lit ball per finish, four by four. The way a surface faces says where on the ball to look.
const BALL = `uniform sampler2D uFin;vec3 finish(float k,vec3 n,vec3 v){vec3 x=normalize(vec3(v.z,0.,-v.x)),y=cross(v,x);vec2 u=vec2(dot(x,n),dot(y,n))*.465+.5;k=floor(k+.5);vec2 c=vec2(mod(k,4.),3.-floor(k/4.));return texture2D(uFin,(c+u)*.25).rgb;}`;
// An eye, painted where it is round: the pupil is a slit that opens in the dark and narrows when it sees you.
const EYE = `uniform vec3 uE0,uE1;uniform vec2 uEy;vec3 eyeball(vec3 o,vec3 v,vec3 n){vec3 q=normalize(o);float r=acos(clamp(q.x,-1.,1.)),a=atan(q.y,q.z+1e-5);float sl=mix(length(q.yz),length(vec2(q.y*.28,q.z/max(uEy.x,.03)*.3)),uEy.y),pu=smoothstep(.30,.24,sl),iris=smoothstep(.98,.86,r),f=.82+.18*sin(a*17.+sin(a*5.)*2.)*smoothstep(.25,.6,r);
vec3 c=mix(vec3(.05,.012,.01),mix(uE1,uE0,smoothstep(.85,.25,r))*f,iris);c*=1.-pu*.97;c*=smoothstep(1.15,.9,r)*.35+.65;return c+pow(max(dot(n,normalize(v+vec3(-.5,.75,.2))),0.),90.)*1.6;}`;

export class World {
  // `host` is a table or a page: { renderer, time, calm, low }. `spec` comes from worlds.js. `size` is the hole it's seen through.
  constructor(host, spec, { w, d, r = .28, rim = true, part = null } = {}) {
    this.s = host; this.spec = spec; this.w = w; this.d = d; this.g = new THREE.Group(); this.in = new THREE.Group(); this.g.add(this.in); this.k = part?.k || Math.max(w / spec.w, d / spec.d); this.in.scale.setScalar(this.k); if (part) { this.part = part; this.in.rotation.y = part.turn || 0; this.in.position.set(-part.at[0], 0, -part.at[1]).multiplyScalar(this.k).applyEuler(this.in.rotation); } this.t = 0; this.lamp = []; this.runs = []; this.parts = {}; this.ours = []; this.look = V(0, 0, 0); this.v = {}; this.to = {};
    this.U = { uT: { value: 0 }, uFog: { value: C(spec.fog) }, uDeep: { value: new THREE.Vector2(...spec.deep) }, uDim: { value: 1 }, uL: { value: [...Array(LAMPS)].map(() => new THREE.Vector4(0, 9, 0, 1)) }, uLC: { value: [...Array(LAMPS)].map(() => new THREE.Color(0, 0, 0)) }, uFin: { value: null }, uE0: { value: C('#ffc024', 2) }, uE1: { value: C('#ff3a08', 1.4) }, uEy: { value: new THREE.Vector2(.5, 1) }, uTop: { value: -.07 } };
    this.shape = [w, d, r]; this.rim = rim;
  }
  mine(x) { this.ours.push(x); return x; }
  mat(vs, fs, more = {}, o = {}) { const { rest = {}, ...u } = { rest: o, ...more }; return this.mine(new THREE.ShaderMaterial({ uniforms: { ...this.U, ...u }, vertexShader: vs, fragmentShader: fs, ...rest })); }
  add(g, m, order, to = this.in) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.raycast = () => { /* cards and toys are for touching, this isn't */ }; to.add(o); return o; }
  // Fetches everything and builds it. Nothing is shown before it's all there.
  async build() {
    const { spec, s } = this, tex = (i, o = {}) => { const t = new THREE.Texture(i); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = o.mip !== false; t.minFilter = o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.anisotropy = s.low ? 2 : 8; t.needsUpdate = true; return this.mine(s.give ? s.give(t) : t); };
    const [fin, top, land, ...crew] = await Promise.all([pic('finish.webp'), spec.ground && pic(spec.ground.pic + (s.low || s.small ? '-s' : '') + '.webp'), spec.ground && once(`g:${spec.ground.pic}`, () => ground(spec.ground.pic + '.bin', ...spec.ground.grid)), ...(spec.cast || []).map(c => once(`c:${c}`, () => cast(c + '-cast.bin')))]); if (this.gone) return null;
    this.U.uFin.value = tex(fin, { mip: false }); if (this.rim) this.hole(); if (top) this.land(land, tex(top)); crew.forEach(c => this.crew(c)); spec.make(this); this.part?.make?.(this); this.poses(); return this;
  }

  // ---- what it's made of
  outline(n = 10, inset = 0) { const [w, d, r] = this.shape, W = w / 2 - inset, D = d / 2 - inset, q = Math.max(.02, r - inset), P = []; for (const [x, z, a] of [[W - q, D - q, 0], [-W + q, D - q, 1], [-W + q, -D + q, 2], [W - q, -D + q, 3]]) for (let i = 0; i <= n; i++) { const t = (a + i / n) * Math.PI / 2; P.push([x + Math.cos(t) * q, z + Math.sin(t) * q, Math.cos(t), Math.sin(t)]); } return P; }
  // A hole in the table: it wipes out how near the wood is, so that whatever lies deeper can be drawn there and nowhere else.
  hole() {
    const P = this.outline(), s = new THREE.Shape(P.map(p => new THREE.Vector2(p[0], -p[1]))), g = this.mine(new THREE.ShapeGeometry(s, 1).rotateX(-Math.PI / 2)); this.add(g, this.mat('void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}', `uniform vec3 uFog;uniform float uDim;void main(){vec3 c=uFog*uDim;${END}`, {}, { depthFunc: THREE.AlwaysDepth }), -1.9, this.g); this.pane(g); this.frame(P);
  }
  // The rim around it and the wall that goes down from there, drawn in one go along the outline.
  frame(P) {
    const R = this.spec.rim, prof = [[.16, .0], [.15, .035], [.07, .062], [-.03, .062], [-.1, .03], [-.19, .022], [-.23, -.05], [-.23, -.6], [-.23, -3.6]].slice(0, this.spec.ground?.sky ? 7 : 9), p = [], n = [], u = [], ix = [], m = prof.length, N = P.length; let len = 0; const L = P.map((q, i) => { const o = P[(i + N - 1) % N]; return i ? len += Math.hypot(q[0] - o[0], q[1] - o[1]) : 0; }); len += Math.hypot(P[0][0] - P[N - 1][0], P[0][1] - P[N - 1][1]);
    for (let i = 0; i <= N; i++) { const q = P[i % N], l = i === N ? len : L[i]; prof.forEach(([o, y], j) => { const a = prof[Math.max(0, j - 1)], b = prof[Math.min(m - 1, j + 1)], dx = b[0] - a[0], dy = b[1] - a[1], k = Math.hypot(dx, dy) || 1; p.push(q[0] + q[2] * o, y, q[1] + q[3] * o); n.push(-dy / k * q[2] * -1, -dx / k, -dy / k * q[3] * -1); u.push(l, j); }); }
    for (let i = 0; i < N; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = this.mine(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix);
    this.add(g, this.mat('varying vec3 vN,vV,vL,vA,vB;varying vec2 vU;void main(){vL=position;vU=uv;vec4 m=modelViewMatrix*vec4(position,1.);vV=-m.xyz;vN=normalMatrix*normal;vec3 a=vec3(-normal.z,0.,normal.x);vA=normalMatrix*(length(a)<.05?vec3(1.,0.,0.):normalize(a));vB=normalMatrix*vec3(0.,1.,0.);gl_Position=projectionMatrix*m;}',
      `${NOISE}varying vec3 vN,vV,vL,vA,vB;varying vec2 vU;${LIT}${BALL}uniform vec3 uG;uniform float uOn;void main(){vec3 n=normalize(vN),v=normalize(vV);float u=vU.x,w=vU.y,e=0.,ao=1.;vec2 b=vec2(0.);${R.carve || ''}n=normalize(n+normalize(vA)*b.x+normalize(vB)*b.y);float wall=smoothstep(5.,6.2,w);if(w>5.9){${R.stone || 'float br=floor(vL.y*1.25),bx=u*.62+mod(br,2.)*.5;vec2 bq=abs(fract(vec2(bx,vL.y*1.25))-.5),bi=vec2(floor(bx),br);float bs=max(smoothstep(.5,.475,bq.x)*smoothstep(.5,.44,bq.y),0.),bn=fbm(vec2(u*3.,vL.y*3.)+h21(bi)*9.);ao=(.25+.75*bs)*(.55+.5*h21(bi+3.))*(.55+.8*bn);b=vec2(bn-.5,vn(vec2(u*4.+9.,vL.y*4.))-.5)*1.1;'}}vec3 c=finish(mix(${R.top.toFixed(1)},${R.wall.toFixed(1)},step(.5,wall)),n,v)*ao;c*=mix(1.,.5+.35*fbm(vec2(u*1.7,vL.y*2.3)),wall);c+=c*lamps(vL/${this.k.toFixed(4)},vec3(0.,0.,0.))*.8+uG*e*(.25+uOn*1.9);if(w>6.)c=settle(c,vL/${this.k.toFixed(4)});else c*=uDim;${END}`, { uG: { value: C(R.glow || '#ffb050') }, uOn: this.lit = { value: 0 } }, { side: THREE.DoubleSide }), -1.5, this.g);
  }
  // The glass on top. It's darker along the rim, it gleams when you move, and it cracks and heals again.
  pane(g) {
    const m = this.mat('varying vec3 vL,vW;void main(){vL=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', `${NOISE}varying vec3 vL,vW;uniform vec2 uH;uniform vec4 uCr,uRp[3];uniform vec3 uG;uniform float uT,uDim,uCk;
float cell(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 o=vec2(float(x),float(y)),h=vec2(vn(i+o+.37),vn(i+o+91.7))*.9;float d=length(o+h-f);if(d<a){b=a;a=d;}else b=min(b,d);}return b-a;}
void main(){vec2 q=uH-abs(vL.xz);float e=min(q.x,q.y),sh=.62*exp(-e*2.1)+.16;vec3 V=normalize(cameraPosition-vW);float a=vW.x*.34+vW.z*.21,g=pow(max(.5+.5*cos(a+V.x*5.+V.z*4.),0.),30.)+.5*pow(max(.5+.5*cos(a*2.3-V.x*6.+1.),0.),60.);vec3 c=vec3(.75,.85,1.)*g*.045;
if(uCr.w>.004){vec2 d=vL.xz-uCr.xy;float r=length(d),t=atan(d.y,d.x+1e-5),k=smoothstep(uCr.z,uCr.z*.55,r)*uCr.w;if(k>.001){float l=smoothstep(.05,.0,cell(vec2(t*2.2,log(r+.25)*2.6)+uCk))+.6*smoothstep(.035,.0,cell(vec2(t*4.1,log(r+.2)*4.4)+uCk+7.));c+=(vec3(.8,.9,1.)*.5+uG*.9)*l*k;c+=uG*exp(-r*r*1.5)*k*.5;sh+=.25*l*k;}}
for(int i=0;i<3;i++)if(uRp[i].w>.004){float r=distance(vL.xz,uRp[i].xy),x=r-uRp[i].z;c+=(uG*.55+.18)*uRp[i].w*exp(-x*x*14.)*(.5+.5*sin(x*14.));}
gl_FragColor=vec4(c*uDim,clamp(sh,0.,.85));\n#include <colorspace_fragment>\n}`, { uH: { value: new THREE.Vector2(this.w / 2, this.d / 2) }, uG: { value: C(this.spec.rim.glow || '#ffb050') }, uCr: this.cracks = { value: new THREE.Vector4(0, 0, 1, 0) }, uCk: this.crackAt = { value: 0 }, uRp: this.rings = { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0)) } }, { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); const o = this.glass = this.add(g, m, -.5, this.g); o.position.y = .016;
  }
  // Space has no floor: what you see there depends on where you look from, and goes on for ever.
  // It's as deep as where you'd look through to just above the hall's floor: behind everything that hangs in it, in front of the floor.
  sky(map) {
    const S = this.spec.ground.sky, g = this.mine(new THREE.PlaneGeometry(this.spec.w + 1, this.spec.d + 1).rotateX(-Math.PI / 2)); map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
    this.add(g, this.mat('uniform vec3 uCam;varying vec3 vL,vR;void main(){vL=position;vR=position-uCam;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);vec4 q=projectionMatrix*modelViewMatrix*vec4(position+vR*(9.2/max(.4,-vR.y)),1.);gl_Position.z=min(.99995,q.z/q.w)*gl_Position.w;}', `${NOISE}varying vec3 vL,vR;uniform sampler2D map;${LIT}float stars(vec2 p,float k){vec2 i=floor(p),f=fract(p)-.5;float h=h21(i),b=step(k,h);vec2 o=vec2(h21(i+3.7),h21(i+9.1))-.5;float d=length(f-o*.7);return b*exp(-d*d*130.)*(.6+.4*sin(uT*(1.+3.*fract(h*71.))+h*90.));}void main(){vec3 R=vR/max(.05,-vR.y);vec2 p=vL.xz+R.xz*${S.toFixed(1)},u=p*vec2(1.,-1.)/vec2(21.,14.6)+.5;${this.spec.ground.bend || ''}vec3 c=texture2D(map,u).rgb*${(this.spec.ground.lit ?? 1).toFixed(2)};vec2 q=vL.xz+R.xz*3.4;c+=vec3(1.,.95,.9)*stars(q*1.5,.8);q=vL.xz+R.xz*6.;c+=vec3(.7,.85,1.2)*stars(q*2.3+40.,.75)*.7;q=vL.xz+R.xz*1.4;c+=vec3(1.1,1.,.85)*stars(q*.8+90.,.9)*1.2;c*=uDim;${END}`, { map: { value: map }, uCam: this.cam = { value: V(0, 30, 10) } }), -1.7).onBeforeRender = (_, __, cam) => { this.in.worldToLocal(this.cam.value.setFromMatrixPosition(cam.matrixWorld)); };
  }
  land(g, map) { const G = this.spec.ground; if (G.sky) return this.sky(map); this.add(g, this.mat('varying vec3 vL,vN,vW;varying vec2 vU;void main(){vL=position;vN=normal;vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', `${NOISE}varying vec3 vL,vN,vW;varying vec2 vU;uniform sampler2D map;${LIT}${G.head || ''}void main(){vec3 n=normalize(vN),V=normalize(cameraPosition-vW);vec2 u=vU;${G.bend || ''}vec3 a=texture2D(map,u).rgb,c=a*${(G.lit ?? 1).toFixed(2)};c+=a*lamps(vL,n)*${(G.take ?? 3).toFixed(2)};${G.paint || ''}c=settle(c,vL);${END}`, { map: { value: map }, ...(G.u?.(this) || {}) }), -1.7); }
  // The cast: many parts, one drawing. Every part has its own place and turn.
  crew({ g, head }) {
    const bones = [...Array(BONES)].map(() => new THREE.Matrix4()), m = head.m.toFixed(5); Object.entries(head.parts).forEach(([name, pin], i) => { this.parts[name] = { i, pin: V(...pin), m: bones[i], p: V(...pin), q: new THREE.Quaternion(), s: V(1, 1, 1), up: null, show: true }; });
    const mesh = this.add(g, this.mat(`attribute vec4 aC,aK;${UNDER}uniform mat4 uB[${BONES}];varying vec3 vN,vV,vL,vO,vM;varying vec4 vC;varying float vK;void main(){int b=int(aK.y+.5);vC=aC;vK=aK.x;vec4 o=uB[b]*vec4(position.xyz*${m},1.);o.xyz=under(o.xyz);vL=o.xyz;vM=normalize(mat3(uB[b])*normal.xyz);vN=normalize(normalMatrix*vM);vO=normal.xyz;vec4 v=modelViewMatrix*o;vV=-v.xyz;gl_Position=projectionMatrix*v;}`,
      `${NOISE}varying vec3 vN,vV,vL,vO,vM;varying vec4 vC;varying float vK;${LIT}${BALL}${EYE}uniform vec3 uGl;void main(){vec3 n=normalize(vN),v=normalize(vV),t=vC.rgb*vC.rgb*2.,c;if(vK>200.5){vec3 o=normalize(vO);float f=fbm(o.xy*3.+o.z*2.+vec2(uT*.12,-uT*.09))+.5*fbm(o.zx*7.-uT*.2),e=1.-max(dot(n,v),0.);c=mix(vec3(1.9,.5,.05),vec3(3.2,2.1,.8),smoothstep(.35,.95,f))+vec3(2.2,.7,.12)*e*e;}else if(vK>199.)c=eyeball(vO,v,n);else{vec3 a=finish(vK,n,v)*t,m=normalize(vM);${this.spec.shade || 'c=a+a*lamps(vL,m)*1.6;'}c+=uGl*vC.a;}${this.spec.touch || ''}c=settle(c,vL);${END}`, { uB: { value: bones }, uGl: this.ember = { value: C(this.spec.ember || '#000000') } }), -1.6); mesh.bones = bones; mesh.head = head; (this.crews ||= []).push(mesh); return mesh;
  }
  // Parts hang on other parts: { p: where, q: how it's turned, up: whose part it is }.
  poses() { const M = new THREE.Matrix4(), one = new THREE.Matrix4(), done = new Set(), run = x => { if (done.has(x)) return; done.add(x); x.m.compose(x.p, x.q, x.show ? x.s : x.s.clone().setScalar(1e-4)).multiply(one.makeTranslation(-x.pin.x, -x.pin.y, -x.pin.z)); const u = x.up && this.parts[x.up]; if (u) { run(u); x.m.premultiply(M.copy(u.m)); } }; for (const x of Object.values(this.parts)) run(x); }
  // Bodies that follow a line: a dragon's coils, tentacles, roots. `n` of them in one drawing, each led by `pts` points that can move all the time.
  tubes({ n = 1, pts, rings = 120, seg = 20, skin, cell, tint = '#ffffff', order = -1.65, shape = '' }) {
    const g = this.mine(new THREE.InstancedBufferGeometry()), p = [], ix = []; for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) p.push(i / rings, j / seg, 0); for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = n; g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array([...Array(n).keys()]), 1)); g.boundingSphere = new THREE.Sphere(V(), 1e3);
    const P = [...Array(n * pts)].map(() => new THREE.Vector4(0, -9, 0, .01)), up = [...Array(n)].map(() => V(0, 1, 0)), len = new Float32Array(n).fill(1), slide = { value: 0 }, u = { uP: { value: P }, uUp: { value: up }, uLen: { value: len }, uSl: slide, uTint: { value: C(tint) } };
    const LINE = `uniform vec4 uP[${n * pts}];uniform vec3 uUp[${n}];uniform float uLen[${n}],uSl;vec4 cp(int i,int k){return uP[k*${pts}+clamp(i,0,${pts - 1})];}void line(float s,int k,out vec4 p,out vec3 d){float x=clamp(s,0.,1.)*${(pts - 1).toFixed(1)};int i=int(min(floor(x),${(pts - 2).toFixed(1)}));float t=x-float(i);vec4 a=cp(i-1,k),b=cp(i,k),c=cp(i+1,k),e=cp(i+2,k);p=.5*((2.*b)+(c-a)*t+(2.*a-5.*b+4.*c-e)*t*t+(3.*b-a-3.*c+e)*t*t*t);d=normalize(((c-a)+2.*(2.*a-5.*b+4.*c-e)*t+3.*(3.*b-a-3.*c+e)*t*t).xyz+1e-5);}`;
    this.add(g, this.mat(`attribute float aI;${UNDER}${LINE}uniform float uT;varying vec3 vN,vV,vL,vA,vB;varying vec2 vU;varying float vS,vI;void main(){int k=int(aI+.5);vec4 c;vec3 d;line(position.x,k,c,d);vec3 a=normalize(cross(d,uUp[k])),b=cross(a,d);float w=position.y*6.28318,s=position.x,r=c.w;vU=vec2(s*uLen[k]-uSl,position.y);vS=s;vI=aI;${shape}vec3 o=a*cos(w)+b*sin(w),q=under(c.xyz+o*r);vL=q;vN=normalMatrix*o;vA=normalMatrix*d;vB=normalMatrix*(b*cos(w)-a*sin(w));vec4 v=modelViewMatrix*vec4(q,1.);vV=-v.xyz;gl_Position=projectionMatrix*v;}`,
      `${NOISE}varying vec3 vN,vV,vL,vA,vB;varying vec2 vU;varying float vS,vI;uniform vec3 uTint;${LIT}${BALL}void main(){vec3 n=normalize(vN),v=normalize(vV),t=uTint,e=vec3(0.);vec2 b=vec2(0.);float k=${cell.toFixed(1)},ao=1.,up=sin(vU.y*6.28318);{${skin}}n=normalize(n+normalize(vA)*b.x+normalize(vB)*b.y);vec3 a=finish(k,n,v)*t*ao;vec3 c=a+a*lamps(vL,vec3(0.,1.,0.))*1.6+e;c=settle(c,vL);${END}`, u), order);
    return { P, up, len, slide, LINE, u, at: (i, k, x, y, z, r) => P[k * pts + i].set(x, y, z, r) };
  }
  // Things that sit along such a line, like the spikes on a back. They wander with it.
  studs(tube, geo, { n, on = 1, both = false, cell, place, tint = '#ffffff', order = -1.62 }) {
    const g = this.mine(new THREE.InstancedBufferGeometry()); g.index = geo.index; g.attributes = { ...geo.attributes }; g.instanceCount = n; g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array([...Array(n).keys()].map(i => (Math.floor(i / on) + (i % on) / on) / Math.ceil(n / on))), 1)); g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array([...Array(n).keys()].map(i => i % on)), 1)); g.boundingSphere = new THREE.Sphere(V(), 1e3);
    this.add(g, this.mat(`attribute float aS,aI;${UNDER}${tube.LINE}uniform float uT;varying vec3 vN,vV,vL;varying float vY;void main(){int k=int(aI+.5);float s=fract(aS+uSl/uLen[k]);vec4 c;vec3 d;line(s,k,c,d);vec3 a=normalize(cross(d,uUp[k])),b=cross(a,d);vec3 p=position;${place}vec3 q=under(c.xyz+d*p.x+b*p.y+a*p.z);vL=q;vY=position.y;vN=normalMatrix*(d*normal.x+b*normal.y+a*normal.z);vec4 v=modelViewMatrix*vec4(q,1.);vV=-v.xyz;gl_Position=projectionMatrix*v;}`, `varying vec3 vN,vV,vL;varying float vY;uniform vec3 uTint;${LIT}${BALL}void main(){vec3 n=normalize(vN),v=normalize(vV),a=finish(${cell.toFixed(1)},n,v)*uTint*(.35+.65*smoothstep(0.,.5,vY));vec3 c=a+a*lamps(vL,vec3(0.,1.,0.))*1.6;c=settle(c,vL);${END}`, tube.u, { side: both ? THREE.DoubleSide : THREE.FrontSide }), order);
  }
  // Sparks, bubbles, fireflies: each knows its own way from a number and the time, so nobody has to move them.
  motes(n, { way, size = 1, u = {}, look = 'float d=length(vP);vec3 c=vC*(exp(-d*d*9.)+.25*smoothstep(1.,0.,d))*vA2;', order = -.4, add = true }) {
    if (this.s.low) n = Math.ceil(n * .5); const g = this.mine(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; g.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array([...Array(n * 4)].map(() => Math.random())), 4)); g.boundingSphere = new THREE.Sphere(V(), 1e3); const on = { value: 1 };
    const own = Object.entries(u).map(([k, { value: v }]) => `uniform ${v?.isVector3 || v?.isColor ? 'vec3' : v?.isVector4 ? 'vec4' : v?.isVector2 ? 'vec2' : 'float'} ${k};`).join(''), o = this.add(g, this.mat(`${NOISE}attribute vec4 aR;uniform float uT,uOn;${own}varying vec2 vP;varying vec3 vC;varying float vA2,vQ;void main(){vP=position.xy;vec3 p=vec3(0.),col=vec3(1.);float s=.1,a=1.,spin=0.,t=uT;vQ=aR.w;{${way}}vC=col;vA2=a;vec4 v=modelViewMatrix*vec4(p,1.);vec2 q=position.xy;float cs=cos(spin),sn=sin(spin);q=mat2(cs,sn,-sn,cs)*q;v.xy+=q*s*${(size * this.k).toFixed(4)};gl_Position=projectionMatrix*v;}`, `${NOISE}varying vec2 vP;varying vec3 vC;varying float vA2,vQ;uniform float uDim,uT;void main(){float al=1.;${look}gl_FragColor=vec4(c*uDim,al);\n#include <colorspace_fragment>\n}`, { uOn: on, ...u }, { transparent: true, depthWrite: false, ...(add ? { ...GLOW } : {}) }), order); return { on, o };
  }

  // Mist that drifts, flat, at some depth.
  mist(y, c, much, grain = .35, order = -.9) { const g = this.mine(new THREE.PlaneGeometry(this.spec.w + .6, this.spec.d + .6).rotateX(-Math.PI / 2)), on = { value: much }; this.add(g, this.mat('varying vec3 vL;void main(){vL=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', `${NOISE}varying vec3 vL;uniform vec3 uMi;uniform float uT,uOn,uDim;void main(){vec2 p=vL.xz*${grain.toFixed(3)}+vec2(uT*.035,uT*.012);float n=fbm(p+fbm(p*1.7-uT*.03)*1.3);gl_FragColor=vec4(uMi*uDim,smoothstep(.38,.85,n)*uOn);\n#include <colorspace_fragment>\n}`, { uMi: { value: C(c) }, uOn: on }, { transparent: true, depthWrite: false }), order).position.y = y; return on; }

  // ---- what it does
  // A value that follows where it should be, never in a jump.
  ease(k, goal, speed, dt) { const a = this.v[k] ?? goal; return this.v[k] = a + (goal - a) * (1 - Math.exp(-speed * dt)); }
  // Something that happens once. f gets how far along it is, and how many seconds have gone by.
  run(name, dur, f, done) { const r = { name, dur, t: 0, f, done }; this.runs = this.runs.filter(x => x.name !== name); this.runs.push(r); return r; }
  light(i, p, c, power, reach = .5) { this.U.uL.value[i].set(p.x, p.y, p.z, reach); this.U.uLC.value[i].set(c).multiplyScalar(power); }
  ring(x, z, power = .7, dur = 1.3, far = 5) { const i = this.nr = ((this.nr ?? -1) + 1) % 3, r = this.rings?.value[i]; if (r) this.run('ring' + i, dur, q => r.set(x * this.k, z * this.k, (.2 + q * far) * this.k, power * (1 - q) ** 1.5)); }
  crack(x, z, power = 1) { if (!this.cracks) return; const c = this.cracks.value, size = (1.1 + power * .55) * this.k; this.crackAt.value = Math.random() * 50; this.run('crack', 3.4, (q, t) => c.set(x * this.k, z * this.k, size * Math.min(1, t * 9), Math.min(1, power * .7) * (1 - Math.max(0, (q - .25) / .75)) ** 1.6)); }
  // Something happened in the game. The same words for every world: turn, attack, hurt, heal, boss, cast, death, win, out.
  react(what, o = {}) { if (this.s.calm && what !== 'out' && what !== 'turn') return; const k = this.k; if (o.x != null) o = { ...o, x: o.x / k, z: o.z / k }; if (what === 'hurt') this.crack(o.x ?? 0, o.z ?? -this.spec.d * .3, Math.min(2.4, .5 + (o.n || 1) * .16)); if (what === 'out') this.to.dead = 1; this.spec.react?.(this, what, o); }
  // Where it should be looking: at the card that was just played, or at your finger.
  gaze(x, z) { this.look.set(x / this.k, .4, z / this.k); this.seen = this.t; }
  tick(dt) {
    if (this.gone) return; dt = Math.min(dt, .05); if (!this.s.calm) this.t += dt; this.U.uT.value = this.t + 7; const d = this.ease('dead', this.to.dead || 0, 1.1, dt); this.U.uDim.value = 1 - .93 * d; if (this.lit) this.lit.value = this.ease('mine', this.to.mine || 0, 2.5, dt);
    for (const r of this.runs) { r.t += dt; const q = Math.min(1, r.t / r.dur); r.f(q, r.t, dt); if (q >= 1) { r.over = true; r.done?.(); } } if (this.runs.some(r => r.over)) this.runs = this.runs.filter(r => !r.over); const up = this.runs.some(r => HIGH.has(r.name)); this.U.uTop.value = this.ease('top', up ? 7 : -.07, up ? 14 : 4, dt); this.spec.tick(this, this.t, dt); this.poses();
  }
  dispose() { this.gone = true; this.g.removeFromParent(); for (const x of this.ours) x.dispose?.(); this.ours = []; }
}
// A card back that's a window: a part of a world, seen through a hole the size of a card. Whoever looks moves a little from side to side, so you can tell it's deep.
export const CARD = [7.16, 10, .36];
export class Window {
  constructor(host, spec, [w, d, r] = CARD) { const o = .1; this.w = new World(host, spec, { w, d, r, part: w < d ? spec.back : null }); this.scene = new THREE.Scene(); this.scene.add(this.w.g); this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = true; this.half = [w / 2 + o, d / 2 + o]; this.x = this.y = 0; this.far = Math.max(w, d) * 1.7; }
  async build() { const ok = await this.w.build(); if (!ok) return null; this.w.react('turn', { on: true }); this.look(0, 0); this.w.tick(.016); return this; }
  // From here. The frame stays where it is, and everything behind it shifts.
  look(x, y) { const c = this.cam, [W, D] = this.half, h = this.far, n = 1, k = n / h; this.x = x; this.y = y; c.position.set(x, h, y); c.quaternion.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); c.updateMatrixWorld(); c.near = n; c.far = h + 30; c.projectionMatrix.makePerspective((-W - x) * k, (W - x) * k, (D + y) * k, (-D + y) * k, n, h + 30, c.coordinateSystem, c.reversedDepth); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); }
  // From a real place: what you see through the opening is exactly what you'd see through a hole in the card.
  from(x, h, y) { const c = this.cam, [W, D] = this.half, n = Math.max(h * .12, h - 9), f = h + 30, k = n / h; c.position.set(x, h, y); c.quaternion.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); c.updateMatrixWorld(); c.near = n; c.far = f; c.projectionMatrix.makePerspective((-W - x) * k, (W - x) * k, (D + y) * k, (-D + y) * k, n, f, c.coordinateSystem, c.reversedDepth); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); }
  tick(dt) { const t = this.t = (this.t || 0) + dt; if (t > (this.next || 0)) { this.next = t + 1.6 + Math.random() * 3; const a = this.w.part?.at || [0, 0]; this.w.gaze((a[0] + (Math.random() - .5) * 5) * this.w.k, (a[1] + (Math.random() - .5) * 5) * this.w.k); } this.w.tick(dt); }
  dispose() { this.w.dispose(); }
}
// A spike, a claw, a leaf: small shapes made here, so they needn't be fetched.
export function spike(seg = 7, rows = 6, bend = .7) { const p = [], n = [], ix = []; for (let i = 0; i <= rows; i++) { const t = i / rows, r = .5 * (1 - t) ** .8; for (let j = 0; j < seg; j++) { const a = j / seg * 6.28318; p.push(Math.cos(a) * r * 1.3 - bend * t * t, t, Math.sin(a) * r * .5); n.push(Math.cos(a) * .6, .35, Math.sin(a)); } } for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; ix.push(a, a + seg, b, b, a + seg, b + seg); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g; }
// The length of a line through some points.
export const along = P => { let l = 0; for (let i = 1; i < P.length; i++) l += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); return l; };
