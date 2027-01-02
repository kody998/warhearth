// How things look solid: metal that mirrors the room, gems with light inside, bone, skin and bark with a grain you could feel.
// Every 3D sleeve, frame and creature is lit by this. The room it all mirrors is made here once, and blurred for the rougher surfaces; the grain comes from blender/grain.py.
import * as THREE from 'three';
import { loadPic } from './ready.js';
const SIDE = 256, LAYERS = 8, DIR = 'assets/deep/';
// A dark hall: a tall warm window high on the left, a cold one on the right, a strip of light behind, embers low down and a crowd of candles.
const ROOM = `varying vec3 vD;
float pane(vec3 d,vec3 c,vec3 x,vec2 s,float k){c=normalize(c);x=normalize(x-c*dot(x,c));vec3 y=cross(c,x);float z=dot(d,c);if(z<=.02)return 0.;vec2 p=vec2(dot(d,x),dot(d,y))/z,q=abs(p)-s;float e=length(max(q,0.))+min(max(q.x,q.y),0.);return smoothstep(k,-k,e);}
float h1(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
void main(){vec3 d=normalize(vD);float u=d.y*.5+.5;
vec3 c=mix(vec3(.030,.018,.014),vec3(.115,.105,.125),smoothstep(0.,.75,u));c+=vec3(.16,.13,.12)*smoothstep(.45,1.,d.z)*.7;
float w=pane(d,vec3(-.62,.66,.62),vec3(1.,0.,.6),vec2(.40,.52),.035),b=pane(d,vec3(-.62,.66,.62),vec3(1.,0.,.6),vec2(.022,.6),.02);c+=vec3(1.,.90,.74)*7.*w*(1.-.75*b);
c+=vec3(.50,.66,1.)*4.6*pane(d,vec3(.93,.10,.34),vec3(0.,0.,1.),vec2(.17,.72),.05);
c+=vec3(1.,.95,.9)*1.9*pane(d,vec3(.18,.94,-.22),vec3(1.,0.,0.),vec2(.95,.12),.08);
c+=vec3(1.,.42,.14)*1.9*pane(d,vec3(-.75,-.62,.25),vec3(1.,0.,0.),vec2(.34,.18),.16);
c+=vec3(.55,.35,1.)*.9*pane(d,vec3(.55,-.72,.4),vec3(1.,0.,0.),vec2(.4,.12),.2);
vec3 g=d*9.,i=floor(g+.5);float h=h1(i);vec3 o=normalize(i+(vec3(h1(i+3.),h1(i+7.),h1(i+13.))-.5)*.7);float s=1.-dot(d,o);c+=vec3(1.,.62,.28)*7.*smoothstep(.0011,.0003,s)*step(.80,h)*smoothstep(-.5,-.1,d.y)*smoothstep(.75,.3,d.y);
gl_FragColor=vec4(c,1.);}`;
const rooms = new WeakMap();
// The room, ready to be looked up at any roughness. One for every drawing surface.
export function room(r) {
  let t = rooms.get(r); if (t) return t; const P = new THREE.PMREMGenerator(r), s = new THREE.Scene(), g = new THREE.SphereGeometry(5, 48, 32), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: ROOM }); s.add(new THREE.Mesh(g, m)); const rt = P.fromScene(s, 0, .1, 20, { size: SIDE }); t = rt.texture; t.userData.end = () => { rt.dispose(); rooms.delete(r); }; rooms.set(r, t); P.dispose(); g.dispose(); m.dispose(); return t;
}
// The same room as six pictures of its walls, sharp on top and softer further down, so that a look at it costs next to nothing. That's what the sleeves and the worlds mirror.
const WALL = 128, SOFTER = 5, domes = new WeakMap();
export function dome(r) {
  if (domes.has(r)) return domes.get(r).texture; const rt = new THREE.WebGLCubeRenderTarget(WALL, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); const all = Math.log2(WALL) + 1; rt.texture.mipmaps = Array.from({ length: all }, () => ({})); /* down to a single dot, or it can't be drawn into */ paint(r, rt); domes.set(r, rt); return rt.texture;
}
// A device that took its graphics back and gave them again has forgotten the room.
export function relight(r) { rooms.get(r)?.userData.end(); const rt = domes.get(r); if (rt) paint(r, rt); }
function paint(r, rt) {
  const t = room(r), all = rt.texture.mipmaps.length, m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { uEnv: { value: t }, uF: { value: 0 }, uR: { value: 0 } }, vertexShader: 'in vec3 position;out vec2 vP;void main(){vP=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `precision highp float;precision highp int;#define saturate(a) clamp(a,0.,1.)
#define texture2D texture
#define ENVMAP_TYPE_CUBE_UV
#define CUBEUV_TEXEL_WIDTH ${(1 / (3 * SIDE)).toFixed(10)}
#define CUBEUV_TEXEL_HEIGHT ${(1 / (4 * SIDE)).toFixed(10)}
#define CUBEUV_MAX_MIP ${Math.log2(SIDE).toFixed(1)}
${THREE.ShaderChunk.cube_uv_reflection_fragment}
in vec2 vP;out vec4 o;uniform sampler2D uEnv;uniform int uF;uniform float uR;void main(){float s=vP.x,t=vP.y;vec3 d=uF==0?vec3(1.,-t,-s):uF==1?vec3(-1.,-t,s):uF==2?vec3(s,1.,t):uF==3?vec3(s,-1.,-t):uF==4?vec3(s,-t,1.):vec3(-s,-t,-1.);o=vec4(textureCubeUV(uEnv,normalize(d),uR).rgb,1.);}`.replace('int;#define', 'int;\n#define') });
  const s = new THREE.Scene(), g = new THREE.PlaneGeometry(2, 2), q = new THREE.Mesh(g, m), cam = new THREE.Camera(), was = [r.getRenderTarget(), r.getActiveCubeFace(), r.getActiveMipmapLevel(), r.autoClear, r.xr.enabled]; q.frustumCulled = false; s.add(q); r.autoClear = false;
  for (let l = 0; l < all; l++) for (let f = 0; f < 6; f++) { m.uniforms.uF.value = f; m.uniforms.uR.value = Math.min(1, l / SOFTER) ** 2; rt.viewport.set(0, 0, WALL >> l, WALL >> l); rt.scissor.set(0, 0, WALL >> l, WALL >> l); r.setRenderTarget(rt, f, l); r.render(s, cam); }
  r.autoClear = was[3]; r.setRenderTarget(was[0], was[1], was[2]); g.dispose(); m.dispose();
}
// The same idea for a place with a picture of its own: wrapped round once, and lit by lamps that are really brighter than white, so that gold and glass glint. lamps: [x, y, z, width, color, how bright]
export function wrap(r, pic, lamps) {
  const P = new THREE.PMREMGenerator(r), s = new THREE.Scene(), t = new THREE.CanvasTexture(pic); t.colorSpace = THREE.SRGBColorSpace; const g = new THREE.SphereGeometry(10, 48, 32).scale(-1, 1, 1), m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), all = [g, m, t]; s.add(new THREE.Mesh(g, m));
  for (const [x, y, z, w, c, k] of lamps) { const a = new THREE.PlaneGeometry(w, w * 1.3), b = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false, side: THREE.DoubleSide }), o = new THREE.Mesh(a, b); o.position.set(x, y, z).normalize().multiplyScalar(8); o.lookAt(0, 0, 0); s.add(o); all.push(a, b); }
  const rt = P.fromScene(s, .012, .1, 30); P.dispose(); for (const x of all) x.dispose(); return rt;
}
// The grain: eight small pictures that repeat. If a device can't read them back, everything is just smooth.
let raw = null; const grains = new WeakMap();
const read = async () => { const i = await loadPic(DIR + 'grain.webp'), n = i.width, c = document.createElement('canvas'); c.width = n; c.height = n; const x = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(n * n * 4 * LAYERS); for (let k = 0; k < LAYERS; k++) { x.drawImage(i, 0, k * n, n, n, 0, 0, n, n); d.set(x.getImageData(0, 0, n, n).data, k * n * n * 4); } if (!d[3]) throw new Error('blank'); return { d, n }; };
const flat = () => { const d = new Uint8Array(4 * LAYERS); for (let i = 0; i < LAYERS; i++) d.set([128, 128, 210, 255], i * 4); return { d, n: 1 }; };
export function grain(r, low) {
  let p = grains.get(r); if (!p) { p = (low ? Promise.resolve(flat()) : raw ||= read().catch(() => { raw = null; return flat(); })).then(({ d, n }) => { const t = new THREE.DataArrayTexture(d, n, n, LAYERS); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }); grains.set(r, p); } return p;
}
// What a material needs to use the words below. uTurn: for pictures of things that will be seen from somewhere else, so that they mirror the room from there.
export async function shine(r, low = false) { const g = await grain(r, low); return { uEnv: { value: dome(r) }, uGrain: { value: g }, uTurn: { value: new THREE.Matrix3() } }; }

// ---- the surfaces: gold, brass, steel, iron, bone, scale, horn, flesh, skin, stone, bark, leaf, glass, obsidian, pearl, clay
const C = h => new THREE.Color(h), v3 = h => { const c = C(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; }, v4 = a => `vec4(${a.map(x => x.toFixed(3)).join()})`;
//              color      rough metal coat soft | grain, size, how much, how it changes the shine | color along the edges
const KINDS = [['#ffc45c', .20, 1, 0, 0, /**/ 0, .62, .30, .22, '#000000'], ['#d08a48', .30, 1, 0, 0, /**/ 0, .55, .42, .30, '#04140e'], ['#cfd6e0', .20, 1, 0, 0, /**/ 0, .60, .32, .24, '#000000'], ['#54525a', .40, 1, 0, 0, /**/ 1, .42, .70, .25, '#000000'],
  ['#d9c49a', .48, 0, .25, .5, /**/ 2, .40, .80, .20, '#1a0c04'], ['#9a1c12', .34, .15, .75, .15, /**/ 4, .55, .34, .18, '#5a1206'], ['#34231a', .30, 0, .8, .1, /**/ 2, .55, .60, .15, '#2a1608'], ['#31566c', .52, 0, .28, .45, /**/ 4, .42, .62, .2, '#0e4038'],
  ['#c98a90', .42, 0, .5, .7, /**/ 4, .50, .55, .2, '#4a1a14'], ['#7d8186', .74, 0, 0, 0, /**/ 5, .30, .95, .2, '#000000'], ['#5f4024', .70, 0, .08, .1, /**/ 6, .34, .95, .2, '#120a02'], ['#558a28', .46, 0, .35, .8, /**/ 7, .80, .55, .2, '#2a3a08'],
  ['#a8d8f0', .05, 0, 1, 1, /**/ 0, .50, .06, .04, '#0a1418'], ['#0a0a10', .07, 0, 1, 0, /**/ 0, .50, .10, .08, '#0c0828'], ['#ece6f2', .22, 0, .9, .8, /**/ 4, .30, .12, .05, '#1c2438'], ['#b8b4ae', .58, 0, .15, .2, /**/ 5, .45, .60, .15, '#000000'],
  // ...and what the unbound sleeves are made of: hide, feathers, what's wet, paper, leather, wood. Their color comes with them.
  ['#8a1a10', .50, 0, .34, .30, /**/ 4, .55, .30, .16, '#3a1006'], ['#e8e2d6', .60, 0, .10, .75, /**/ 2, .40, .22, .12, '#3a3020'], ['#a02a30', .28, 0, .95, .7, /**/ 4, .60, .40, .15, '#4a1210'], ['#d8c49a', .82, 0, 0, .3, /**/ 5, .55, .18, .1, '#201808'], ['#4a2a18', .46, 0, .30, .2, /**/ 4, .60, .55, .25, '#180a04'], ['#6a4424', .56, 0, .18, .1, /**/ 6, .30, .35, .2, '#140a04']];
// The grain of each kind: which picture, its size, how much, how it changes the shine.
export const GRAIN = KINDS.map(k => k.slice(5, 9)), ofKind = k => v4(GRAIN[k]);
// Bright things keep their color instead of turning white all at once.
export const CALM = `vec3 calm(vec3 c,float top){float m=max(c.r,max(c.g,c.b)),a=.62;if(m<=a)return c;float n=a+(top-a)*(1.-exp(-(m-a)/(top-a))),w=clamp((m-n)*.09,0.,.34);return mix(c*(n/m),vec3(n),w);}`;
export const SHINE = `
uniform samplerCube uEnv;uniform highp sampler2DArray uGrain;uniform mat3 uTurn;
const vec3 AL[${KINDS.length}]=vec3[${KINDS.length}](${KINDS.map(k => v3(k[0])).join()});const vec4 RM[${KINDS.length}]=vec4[${KINDS.length}](${KINDS.map(k => v4(k.slice(1, 5))).join()}),GR[${KINDS.length}]=vec4[${KINDS.length}](${KINDS.map(k => v4(k.slice(5, 9))).join()});const vec3 RI[${KINDS.length}]=vec3[${KINDS.length}](${KINDS.map(k => v3(k[9])).join()});
const vec3 KEY=vec3(-.5369,.5846,.6084);
vec3 sky(vec3 d,float r){return textureLod(uEnv,uTurn*d,5.*sqrt(r)).rgb;}
// The grain, laid on from three sides. p: where on the thing, on: which way it faces there. Gives which way it leans, and how deep it lies.
vec4 grain3(int k,vec3 p,vec3 on){vec4 g=GR[k];p*=g.y;vec3 w=abs(on);w*=w;w*=w;w*=w;w/=(w.x+w.y+w.z+1e-5);w=max(w-.07,0.);w/=(w.x+w.y+w.z+1e-5);vec3 x=dFdx(p),y=dFdy(p);vec4 o=vec4(0.);
if(w.x>0.){vec3 t=textureGrad(uGrain,vec3(p.zy,g.x),x.zy,y.zy).rgb;vec2 q=t.xy*2.-1.;o+=w.x*vec4(0.,-q.y,q.x,t.z);}if(w.y>0.){vec3 t=textureGrad(uGrain,vec3(p.xz,g.x),x.xz,y.xz).rgb;vec2 q=t.xy*2.-1.;o+=w.y*vec4(q.x,0.,-q.y,t.z);}if(w.z>0.){vec3 t=textureGrad(uGrain,vec3(p.xy,g.x),x.xy,y.xy).rgb;vec2 q=t.xy*2.-1.;o+=w.z*vec4(q.x,-q.y,0.,t.z);}o.xyz*=g.z;return o;}
vec3 grain2(int k,vec2 u){vec4 g=GR[k];vec3 t=texture(uGrain,vec3(u*g.y,g.x)).rgb;return vec3((t.xy*2.-1.)*vec2(1.,-1.)*g.z,t.z);}
// One spot of a surface. n: which way it faces with its grain, g: without it. tint: its color on top of what it's made of. ao: how much of the room it sees. d: how deep in the grain.
vec3 surf(int k,vec3 n,vec3 g,vec3 v,vec3 tint,float ao,float d){vec4 m=RM[k];vec3 a=min(AL[k]*tint,vec3(1.));d=clamp(d*1.25,0.,1.);float dd=d*d;vec3 fx=dFdx(n),fy=dFdy(n);float ro=clamp(m.x+(1.-d)*GR[k].w*1.6,.04,1.);ro=sqrt(sqrt(ro*ro*ro*ro+min(.35*(dot(fx,fx)+dot(fy,fy)),.16)));float nv=clamp(dot(n,v),.06,1.);
vec3 f0=mix(vec3(.045),a,m.y);vec4 r=ro*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a4=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;vec2 ab=vec2(-1.04,1.04)*a4+r.zw;float so=clamp(pow(nv+ao,exp2(-16.*ro-1.))-1.+ao,0.,1.);
vec3 R=reflect(-v,n);float hz=clamp(1.+1.6*dot(R,g),0.,1.);vec3 c=sky(R,ro)*(f0*ab.x+ab.y)*so*hz*hz*mix(.45+.55*d,1.,.3);if(m.y>.5)c=c*1.18+a*sky(n,1.)*.10*ao;
else{vec3 N=normalize(mix(n,g,m.w*.45)),e=sky(N,1.)*.80;float l=dot(uTurn*N,KEY);e+=vec3(1.,.93,.82)*1.15*mix(max(l,0.),pow(l*.5+.5,2.2),m.w*.45)*mix(.25,1.,ao);c+=a*(1.-m.y)*e*ao*mix(.35,1.,dd);c+=RI[k]*pow(1.-nv,2.2)*(ao*1.3);}
if(m.z>.01){vec3 M=normalize(mix(g,n,.45)),Q=reflect(-v,M);float gv=clamp(dot(M,v),.05,1.),f=(.045+.75*pow(1.-gv,5.))*m.z,hq=clamp(1.+1.6*dot(Q,g),0.,1.);c=c*(1.-f)+sky(Q,clamp(.08+m.x*.55+dot(fx,fx)*.5+dot(fy,fy)*.5,.1,.5))*f*hq*hq*(.25+.75*ao);}return c;}
// A cut stone. What you see in it is the room, turned round by the facets at its back.
vec3 gem(vec3 n,vec3 v,vec3 tint,vec3 p){vec3 a=clamp(tint,0.,1.5),q=refract(-v,n,.60);vec2 u=q.xy*1.9+.37;float fq=clamp(1.3-length(fwidth(u))*13.,0.,1.);vec3 s=vec3(0.);for(int i=0;i<3;i++){float t=float(i)*2.0944+.4;vec2 d=vec2(cos(t),sin(t));float w=dot(u,d)*(1.+.35*float(i)),f=abs(fract(w)-.5)*2.-.5;vec3 b=normalize(vec3(d*f*1.7*fq,.75));s+=sky(reflect(q,-b),mix(.5,.14,fq));}
float nv=clamp(dot(n,v),0.,1.),l=dot(s,vec3(.34));vec3 in_=pow(max(s*.42,0.),vec3(1.25)),c=a*(.035+in_)*.9+a*a*.16*(1.-nv)+smoothstep(2.2,5.,l)*.5;return c+max(sky(reflect(-v,n),.06)-.05,0.)*(.05+.95*pow(1.-nv,5.));}
`;
