// Paintings that move, for the playmats and card backs you win. The painting stays one picture. A small map beside it (made by blender/living.py)
// says what drifts and where to, what glows, ripples, flashes, throws sparks or gleams. It costs a phone about as much as drawing the picture three times.
import { SETS, DEEP, POPS } from '../shared/rewards.js';
import { still as lessMotion } from './comfort.js';
// Three panes side by side: drift x, drift y, glow | ripple, flash, sparks | gleam. Nothing moves is exactly 128.
export const GLSL = `uniform sampler2D uPic,uMap;uniform vec4 uHow;uniform vec3 uSpark;uniform vec2 uGrain;
float lh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float bolt(float t){float k=floor(t/6.5),x=t-k*6.5-lh(vec2(k,3.))*3.6-.6;return x<0.?0.:exp(-x*5.)*.75+(x>.42?exp(-(x-.42)*3.4):0.);}
vec3 living(vec2 uv,float t){vec2 q=vec2(uv.x/3.,uv.y);vec3 A=texture2D(uMap,q).rgb,B=texture2D(uMap,q+vec2(.3333333,0.)).rgb;float G=texture2D(uMap,q+vec2(.6666667,0.)).r;
vec2 d=(A.rg-.50196)*2.;d*=step(.012,abs(d))*uHow.x;d.y=-d.y;vec2 w=B.r*vec2(sin(uv.y*230.+t*2.3+sin(uv.x*27.+t*.9)*1.6),.4*sin(uv.x*60.-uv.y*170.+t*1.8))*.0032;
float n=.5+.25*sin(uv.x*8.3+uv.y*5.1)+.25*sin(uv.y*10.7-uv.x*3.7+2.),p=fract(t*.105+n),z=fract(p+.5),k=abs(1.-2.*p);
vec3 c=mix(texture2D(uPic,uv+w-d*(p-.5)).rgb,texture2D(uPic,uv+w-d*(z-.5)).rgb,k);
float f=.5+.25*sin(t*3.1+uv.x*11.+n*9.)+.25*sin(t*5.3-uv.y*15.+uv.x*7.);c+=c*A.b*(.2+1.35*f)+uSpark*A.b*A.b*(.06+.34*f);
c+=(c*1.7+vec3(.035,.05,.085))*B.g*bolt(t+uHow.w)*uHow.y;
if(B.r>.02){vec2 g=(uv+w*2.)*vec2(62.,210.)*uGrain;g.x+=lh(vec2(floor(g.y),7.))*9.+t*.12;float h=lh(floor(g)+3.);vec2 o=abs(fract(g)-.5);c+=c*B.r*step(.5,h)*smoothstep(.5,.12,o.x)*smoothstep(.5,.15,o.y)*pow(.5+.5*sin(t*(1.2+2.4*fract(h*31.))+h*60.),5.)*1.25;}
if(uHow.z>0.&&B.b>.01)for(int i=0;i<2;i++){float s=float(i);vec2 g=uv*(i==0?vec2(24.,15.):vec2(41.,25.))*uGrain;g.y-=t*(1.1-.35*s);g.x+=.35*sin(t*.8+floor(g.y)*2.1+s);vec2 e=floor(g);float h=lh(e+s*19.);vec2 o=fract(g)-.5-.55*(vec2(h,fract(h*17.3))-.5);c+=uSpark*smoothstep(.13,.0,length(o))*step(.7,h)*(.55+.45*sin(t*7.*h+h*50.))*B.b*uHow.z;}
float b=uv.x*.75-uv.y*.35-(fract(t*.085+uHow.w*.13)*3.4-1.);c+=(c*2.2+.02)*G*exp(-b*b*60.);return c;}`;
export const setOf = v => SETS.find(s => 'live:' + s.id === v) || null, deepOf = v => DEEP.find(s => 'deep:' + s.id === v) || null, popOf = v => POPS.find(s => 'pop:' + s.id === v) || null;
// What the shader needs to know about one of them: how far things drift, how hard it flashes, how bright the sparks are, and a different clock for each.
export const how = (s, back) => ({ uHow: [back ? .075 : .05, s.flash || 0, s.sparks || 0, s.id.length * 1.7 + (back ? 2.3 : 0)], uSpark: s.spark || [1, .5, .15], uGrain: back ? [.6, 1.25] : [1, 1] });
export const files = (s, back) => (back ? { pic: `assets/living/${s.id}-back.webp`, map: `assets/living/${s.id}-back.png` } : { pic: `assets/mats/${s.id}.jpg`, map: `assets/living/${s.id}.png` });
// The worlds have pictures too, for wherever they can't be drawn for real: seen from above, and as a card.
export const popPic = (s, out) => `assets/pop/${s.id}-${out ? 'pop' : 'back'}.webp`; // `out`: with everything that sticks out past the card, half as big again
export const deepPic = (s, back) => `assets/deep/${s.id}-${back ? 'back' : 'mat'}.webp`;
export const skinOf = v => setOf(v) || deepOf(v) || popOf(v);
const still = () => lessMotion();

// ---- on a page: small moving pictures, all drawn by one hidden canvas and copied out, so a page full of them is still only one 3D surface.
const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}', FS = `precision highp float;varying vec2 v;uniform float uT;${GLSL}void main(){gl_FragColor=vec4(living(v,uT),1.);}`;
let eng = null; const shown = new Set(), pics = new Map(), img = u => { if (!pics.has(u)) pics.set(u, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { pics.delete(u); no(new Error(u)); }; i.src = u; })); return pics.get(u); };
function engine() {
  if (eng) return eng; const c = document.createElement('canvas'), g = c.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power' }); if (!g) return eng = { dead: true };
  const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS) && !g.isContextLost()) console.error('living:', g.getShaderInfoLog(o)); return o; }, P = g.createProgram(); g.attachShader(P, sh(g.VERTEX_SHADER, VS)); g.attachShader(P, sh(g.FRAGMENT_SHADER, FS)); g.bindAttribLocation(P, 0, 'p'); g.linkProgram(P); g.useProgram(P);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['uT', 'uPic', 'uMap', 'uHow', 'uSpark', 'uGrain'].map(k => [k, g.getUniformLocation(P, k)])); g.uniform1i(U.uPic, 0); g.uniform1i(U.uMap, 1); return eng = { c, g, U, tex: new Map(), last: 0 };
}
// A picture of the size it's shown at is plenty, and phones hand out only so much room for them.
async function textures(E, key, s, back, W) {
  if (E.tex.has(key)) return E.tex.get(key); const { g } = E, f = files(s, back), [a, b] = await Promise.all([img(f.pic), img(f.map)]), up = (i, w) => { const k = Math.min(1, w / i.width), t = g.createTexture(); let src = i; if (k < 1) { src = document.createElement('canvas'); src.width = Math.round(i.width * k); src.height = Math.round(i.height * k); const x = src.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, src.width, src.height); } g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, src); for (const [p, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, p, v); if (src !== i) src.width = 0; return t; };
  const t = { a: up(a, W), b: up(b, 4096) }; E.tex.set(key, t); return t;
}
function frame(now) {
  if (!shown.size || !eng || eng.dead) { eng && (eng.raf = 0); return; } eng.raf = requestAnimationFrame(frame); if (now - eng.last < 30) return; eng.last = now; const { c, g, U } = eng; if (g.isContextLost()) return;
  for (const o of shown) {
    if (!o.el.isConnected && o.was) { off(o); continue; } if (!o.el.isConnected || !o.seen || !o.t) continue; o.was = true; const { width: w, height: h } = o.el; if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
    g.viewport(0, 0, w, h); g.uniform1f(U.uT, o.still ? 1 : now / 1000 + 20); g.uniform4fv(U.uHow, o.how.uHow); g.uniform3fv(U.uSpark, o.how.uSpark); g.uniform2fv(U.uGrain, o.how.uGrain); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, o.t.a); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, o.t.b); g.drawArrays(g.TRIANGLES, 0, 3); o.g.drawImage(c, 0, c.height - h, w, h, 0, 0, w, h); if (!o.drawn) { o.drawn = true; o.el.classList.add('on'); }
    if (o.still) shown.delete(o);
  }
}
const eye = globalThis.IntersectionObserver && new IntersectionObserver(l => { for (const e of l) if (e.target.live) e.target.live.seen = e.isIntersecting; }, { rootMargin: '60px' });
// Nothing left to draw: the surface is given back, because a phone only has a few.
function off(o) { shown.delete(o); eye?.unobserve(o.el); if (!shown.size) setTimeout(() => { if (shown.size || !eng || eng.dead) return; eng.g.getExtension('WEBGL_lose_context')?.loseContext(); eng.c.width = 0; eng = null; }, 1500); }
// A moving picture for a page, `w` pixels wide where it stands. Until it's ready, and where there's no 3D, the still one shows through.
export function moving(s, back, w, cls = '') {
  if (POPS.includes(s)) return Object.assign(document.createElement('img'), { className: 'livep on popp ' + cls, src: popPic(s, true), alt: '', draggable: false, loading: 'lazy' });
  if (DEEP.includes(s)) return Object.assign(document.createElement('img'), { className: 'livep on ' + cls, src: deepPic(s, back), alt: '', draggable: false, loading: 'lazy' });
  const k = Math.min(2, devicePixelRatio || 1), W = Math.round(w * k), el = Object.assign(document.createElement('canvas'), { className: 'livep ' + cls, width: W, height: Math.round(W * (back ? 765 / 549 : 1120 / 1920)) }), E = engine(), f = files(s, back); el.setAttribute('aria-hidden', 'true'); el.style.backgroundImage = `url("${back ? f.pic : `assets/mats/s/${s.id}.jpg`}")`; if (E.dead) return el;
  const o = el.live = { el, g: el.getContext('2d', { alpha: false }), how: how(s, back), seen: !eye, still: still() }, W2 = Math.min(back ? 549 : 1920, W * 1.15); el.g = o.g; o.g.clearRect(0, 0, 1, 1); shown.add(o); eye?.observe(el); textures(E, `${s.id}${back ? 1 : 0}${Math.ceil(W2 / 160)}`, s, back, W2).then(t => { o.t = t; }).catch(() => off(o)); if (!E.raf) E.raf = requestAnimationFrame(frame); return el;
}
