// Who lives on the unbound sleeves: how each one breathes, what it does when you touch it, and what it does when something happens in the game.
import * as THREE from 'three';
import { V } from './deep.js';
const GOLD = 0, BRASS = 1, STEEL = 2, IRON = 3, BONE = 4, SCALE = 5, HORN = 6, FLESH = 7, SKIN = 8, STONE = 9, BARK = 10, LEAF = 11, GLASS = 12, OBSID = 13, PEARL = 14, CLAY = 15;
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), Q = (a, x) => new THREE.Quaternion().setFromAxisAngle(a, x), sin = Math.sin, cos = Math.cos, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// How something is turned whose nose points along `f` and whose top is toward `u`.
const BX = V(), BY = V(), BZ = V(), BM = new THREE.Matrix4(), face = (f, u) => { BX.copy(f).normalize(); BZ.copy(BX).cross(u).normalize(); BY.copy(BZ).cross(BX); return new THREE.Quaternion().setFromRotationMatrix(BM.makeBasis(BX, BY, BZ)); };
const swell = (q, a = .2, b = .7) => smooth(0, a, q) * (1 - smooth(b, 1, q)), L0 = [], T0 = V(), U0 = V(), cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
// A neck or a tail along some points: every hinge gets its place on the line, and turns the way the line goes. `up`: which way its back looks, at the start and at the end.
const SAM = 28, chain = (parts, name, n, P, u0, u1 = u0, fat = 1) => {
  const m = P.length; let l = 0; for (let i = 0; i <= SAM; i++) { const x = i / SAM * (m - 1), k = Math.min(m - 2, Math.floor(x)), t = x - k, a = P[Math.max(0, k - 1)], b = P[k], c = P[k + 1], d = P[Math.min(m - 1, k + 2)], q = L0[i] ||= { p: V(), l: 0 }; q.p.set(cr(a.x, b.x, c.x, d.x, t), cr(a.y, b.y, c.y, d.y, t), cr(a.z, b.z, c.z, d.z, t)); if (i) l += q.p.distanceTo(L0[i - 1].p); q.l = l; }
  for (let i = 0, j = 0; i < n; i++) { const at = i / (n - 1) * l; while (j < SAM - 1 && L0[j + 1].l < at) j++; const a = L0[j], b = L0[j + 1], k = (at - a.l) / Math.max(1e-5, b.l - a.l), x = parts[name + i]; x.p.copy(a.p).lerp(b.p, clamp(k)); T0.copy(L0[Math.min(SAM, j + 2)].p).sub(L0[Math.max(0, j - 1)].p); U0.copy(u0).lerp(u1, i / (n - 1)); x.q.copy(face(T0, U0)); x.s.set(1, fat, fat); } return l;
};
export const BEASTS = {
  // ---- red: it was asleep under the rock
  wyrm: {
    cast: ['wyrm'], ember: '#ff6a18', glow: '#ff6a20', thin: true, reach: 9, far: ['rear', .30], inside: /^(neck|tail|arm)/,
    plate: { lit: 1, deep: 1.2, paint: 'float beat=.78+.22*sin(uT*1.7-length(vL.xz-vec2(0.,-.9))*1.1)+.5*uHit;float fl=fbm(vU*vec2(9.,12.6)+fbm(vU*vec2(5.,7.)-uT*.05)*1.6+vec2(uT*.04,-uT*.07)),he=clamp(em*beat*(.35+1.15*fl),0.,1.4);vec3 fire=mix(vec3(.55,.018,.002),vec3(1.9,.24,.02),smoothstep(.05,.42,he));fire=mix(fire,vec3(3.2,1.15,.16),smoothstep(.38,.75,he));fire=mix(fire,vec3(4.2,2.9,1.),smoothstep(.72,1.2,he));c=mix(c,vec3(0.),smoothstep(.1,.5,em)*.9)+fire*smoothstep(.0,.35,he);em=0.;' },
    make(w) {
      const P = w.parts; for (const k of ['jaw', 'eyeL', 'eyeR', 'lidL', 'lidR']) P[k].up = 'head'; P.tongue.up = 'jaw'; for (const k of ['R', 'L']) { for (let i = 0; i < 4; i++) { P[`f${k}${i}`].up = 'arm' + k; P[`w${k}${i}`].up = 'w' + k; } }
      w.neck = [V(0, -.9, -.9), V(0, .3, -.95), V(0, 1.6, -1.2), V(0, 2.2, -1.1), V(0, 2.4, -.6)]; w.tail = [V(-1.15, -.7, 3.7), V(-1.2, .55, 3.85), V(-1.2, 1.0, 4.9), V(-.3, .45, 5.9), V(1.5, .15, 6.1), V(3.1, .30, 5.75), V(4.2, .8, 5.2), V(3.9, 1.3, 4.35)]; w.tail0 = w.tail.map(p => p.clone()); w.chips = [...Array(10)].map((_, i) => ({ a: i * .63 + .3, r: 1.9 + (i * .37 % 1) * 1.6, h: .5 + (i * .61 % 1) * .7, v: 0 })); this.fx(w);
    },
    fx(w) {
      w.fire = { at: { value: V() }, dir: { value: V(0, 1, 0) }, on: { value: 0 }, t: { value: 0 } };
      w.motes(90, { u: { uAt: w.fire.at, uDi: w.fire.dir, uF: w.fire.on, uFt: w.fire.t }, order: 7.5, way: 'float k=fract(aR.x+uFt*(1.5+.4*aR.y));vec3 z=normalize(cross(uDi,vec3(0.,0.,1.))+1e-4),y=cross(z,uDi),j=vec3(aR.y,aR.z,aR.w)-.5;p=uAt+uDi*(k*8.5)+(z*j.x*4.2+y*j.y*4.2)*k*k;p.z-=k*k*.8;s=.16+k*1.9;spin=aR.z*6.+t*2.*(aR.w-.5);a=uF*smoothstep(0.,.05,k)*pow(1.-k,1.25);col=mix(vec3(3.6,2.5,1.),vec3(2.4,.38,.04),smoothstep(.0,.5,k));', look: 'float n=fbm(vP*1.7+vec2(vQ*30.,-uT*2.2)),d=length(vP)+(.5-n)*.9;float q=smoothstep(.85,.1,d)*vA2;vec3 c=vC*q*.17*(1.+1.2*smoothstep(.45,.75,n));' });
      w.motes(46, { u: { uGo: w.hit }, way: 'float k=fract(aR.x+t*(.10+.12*aR.y)),q=aR.z*6.283;float r=.3+1.1*aR.w;p=vec3(cos(q)*r+sin(t*.9+aR.x*40.)*.35*k,.1+k*(3.2+uGo*4.),-.9+sin(q)*r-k*1.1+cos(t*.7+aR.y*40.)*.3*k);col=mix(vec3(3.2,1.5,.3),vec3(2.2,.3,.04),k);s=.035+.05*aR.y;a=smoothstep(0.,.08,k)*smoothstep(1.,.5,k)*(.5+.5*sin(t*9.*aR.z+aR.w*40.))*(1.+2.*uGo);' });
    },
    tick(w, t, dt) {
      const P = w.parts, H = P.head, br = sin(t * 1.15), wake = w.ease('wake', w.to.wake, 3, dt), rear = w.ease('rear', w.to.rear || 0, 7, dt), L = w.look, yaw = w.ease('yaw', clamp(L.x * .11, -.5, .5) + sin(t * .43) * .16, 3, dt), nod = w.ease('nod', clamp(L.z * .05, -.25, .3) + sin(t * .61 + 1) * .05, 3, dt), open = w.ease('open', w.to.open ?? .12, 6, dt), J = w.ease('jaw', w.to.jaw ?? .18, 11, dt);
      H.s.setScalar(1.32); H.p.set(sin(yaw) * 1.1 + sin(t * .43) * .1, 2.25 + br * .07 + rear * 1.5, -.55 - rear * .55 + nod * .6); const f = V(sin(yaw) * .9, .80 - nod * .5 + rear * .2, .62 + nod * .6 - rear * .35), u = V(sin(yaw) * .2 + sin(t * .37) * .05, .55, -.85); H.q.copy(face(f, u)); H.m.compose(H.p, H.q, H.s);
      const a = V(-1.2, -.04, 0).applyMatrix4(H.m), b = V(-2.0, -.10, 0).applyMatrix4(H.m), N = w.neck; N[4].copy(a); N[3].copy(b); N[0].set(0, -1.2, -1.0); N[1].set(b.x * .12, .35, -1.15); N[2].set(mix(0, b.x, .5), mix(.35, b.y, .58), Math.min(-1.5, b.z - .45)); chain(P, 'neck', 7, N, V(0, 0, -1), u, 1 + br * .025);
      P.jaw.q.copy(Q(Z, -J - Math.max(0, br) * .03)); P.tongue.q.copy(Q(Z, J * .25 + sin(t * 6) * .05 * J)); const bl = w.blink = Math.max(0, (w.blink || 0) - dt * 5); if (Math.random() < dt * .22) w.blink = 1; for (const [n, s] of [['L', -1], ['R', 1]]) { P['eye' + n].q.copy(face(V(.80 + sin(t * .3) * .06, .26 - nod * .2, s * .55 - yaw * .25), Y)); P['lid' + n].q.copy(Q(X, s * (-1.25 + bl * 1.3))); } w.U.uEy.value.x = w.ease('slit', .22 + .4 * rear, 4, dt);
      w.tail.forEach((p, i) => { const q = w.tail0[i], k = smooth(1, 7, i), h = w.v.whip || 0; p.set(q.x + sin(t * .9 - i * .8) * .55 * k, q.y + (.25 * sin(t * 1.1 - i * .7) + h * 1.5) * k, q.z + cos(t * .8 - i * .6) * .35 * k); }); w.ease('whip', w.to.whip || 0, 8, dt); chain(P, 'tail', 10, w.tail, V(0, 1, .3), V(.3, 1, 0));
      for (const [k, s] of [['R', 1], ['L', -1]]) {
        const grip = w.v['grip' + k] = Math.max(0, (w.v['grip' + k] || 0) - dt * 2.2); P['arm' + k].q.copy(Q(Z, s * -.02 * br)); P['arm' + k].p.y = br * .03; for (let i = 0; i < 4; i++) { const tap = Math.max(0, sin((t * .5 + (s > 0 ? 0 : .37)) % 1 * 14 - i * .8)) * ((t * .5 + (s > 0 ? 0 : .37)) % 3 < .9 ? .22 : 0); P[`f${k}${i}`].q.copy(Q(Z, s * (tap + .5 * rear - grip * .2))); }
        const fl = w.v.flap || 0, o = open, W_ = P['w' + k]; W_.q.copy(Q(Y, s * ((1 - o) * -.50 + .06 * br * (1 - o)))).multiply(Q(Z, s * (.10 + .55 * fl))).multiply(Q(X, -.15 * o)); [[-176, .0], [-144, .05], [-109, .10], [-72, .16]].forEach(([d, h], i) => { const F = P[`w${k}${i}`]; F.q.copy(Q(Y, s * (d * (1 - o) * .0174533 + .03 * sin(t * 1.3 + i) * (1 - o * .5)))).multiply(Q(X, .0)).premultiply(Q(Z, s * (-h * .5 * (1 - o) + fl * .35 * (.4 + i * .2)))); });
      }
      w.chips.forEach((c, i) => { const x = P['chip' + i], k = w.v.boom || 0, r = c.r + k * 3.6; x.p.set(cos(c.a + t * .05) * r, c.h + .18 * sin(t * .9 + i * 2) + k * (2 + i % 3), -.9 + sin(c.a + t * .05) * r * 1.15); x.q.setFromEuler(E1.set(t * .3 + i, t * .23 * (1 + k * 2), i * 2 + k * 3)); }); w.ease('boom', w.to.boom || 0, w.to.boom ? 10 : 1.8, dt);
      const m = V(2.1, -.2, 0).applyMatrix4(H.m), on = w.ease('fire', w.to.fire || 0, 12, dt); w.fire.at.value.copy(m); w.fire.dir.value.copy(f).normalize(); w.fire.on.value = on; w.fire.t.value += on > .02 ? dt : 0; w.light(0, V(0, .55, -.7), '#ff5a14', 1.5 + .35 * br + 3 * (w.v.boom || 0), .55); w.light(1, V(0, .7, 2.9), '#ff6a20', .35, .5); w.light(2, m.addScaledVector(w.fire.dir.value, 1.2), '#ff8a2a', on * 4.5, .16); w.light(3, V(0, 3, 6), '#ffb070', .25, .04);
    },
    react(w, what) {
      const roar = (dur, fire) => w.run('roar', dur, q => { const k = swell(q, .18, .78); w.to.rear = k; w.to.jaw = mix(.18, .78, swell(q, .26, .8)); w.to.open = mix(.12, 1, swell(q, .22, .72)); w.to.whip = k; w.to.fire = fire && q > .28 && q < .72 ? 1 : 0; w.to.boom = q < .5 ? swell(q, .2, .4) : 0; w.v.flap = sin(q * 20) * .5 * swell(q, .3, .7); }, () => { w.to.rear = w.to.whip = w.to.fire = w.to.boom = 0; w.to.jaw = .18; w.to.open = .12; w.v.flap = 0; });
      if (what === 'hurt') w.run('growl', 1, q => { w.to.jaw = .18 + .35 * swell(q, .1, .5); w.to.rear = -.25 * swell(q, .1, .4); w.v.gripR = w.v.gripL = 1; }, () => { w.to.jaw = .18; w.to.rear = 0; }); else if (what === 'win') roar(4.2, true); else roar(what === 'boss' ? 3 : 2.4, what !== 'heal');
    },
  },
  // ---- blue: it came to see who was knocking
  lurker: {
    cast: ['lurker', 'lurker-arm'], pack: [1, 8], ember: '#39d8ff', glow: '#22c8e8', reach: 8, far: ['wide', .12], inside: /^(a\d|flesh)/,
    plate: { lit: 1, deep: 1.3, paint: 'if(em>.01){vec2 p=vL.xz;float r=length(p),a=atan(p.y,p.x)+r*1.1-uT*.35;float w=fbm(vec2(a*2.2,r*2.4-uT*.5))+.5*fbm(p*3.+uT*.2);vec3 s=mix(vec3(.004,.05,.07),vec3(.05,.75,.95),smoothstep(.55,1.15,w*(.6+em)));c+=s*em*(1.+1.8*uHit);em=0.;}' },
    // rings that light up along its arms, one after the other
    paint: 'if(k==7&&vO.y>-.35){vec3 p=vP*vec3(1.75,1.75,1.75),b=floor(p-.5);float d0=9.,h0=0.;for(int i=0;i<8;i++){vec3 e=b+vec3(float(i&1),float((i>>1)&1),float(i>>2));float h=fract(sin(dot(e,vec3(12.99,78.23,37.72)))*43758.5);vec3 o=e+.5+(vec3(h,fract(h*17.3),fract(h*31.7))-.5)*.5;float d=distance(p,o);if(d<d0){d0=d;h0=h;}}float w=.20+.10*h0,g=smoothstep(.065,.0,abs(d0-w))*smoothstep(-.3,.25,vO.y)*step(.25,h0);a=mix(a,a*.35,smoothstep(w,w-.06,d0)*step(.25,h0)*smoothstep(-.3,.25,vO.y));ring=g*(.28+.55*pow(.5+.5*sin(uT*2.1-vP.x*1.3+h0*2.),3.)+uHit);}', shine: 'e+=ring;',
    // where each arm goes: out of the hole, over the edge, and for some round to the front
    way: [[[.9, -.6, -1.2], [1.5, .55, -1.9], [2.7, .95, -2.5], [3.75, .75, -2.9], [4.02, -.05, -3.1], [3.3, -.55, -3.2], [2.0, -.50, -2.9], [1.2, -.52, -2.3]], [[1.3, -.6, .5], [1.9, .55, .9], [2.9, .95, 1.5], [3.8, .70, 2.0], [4.0, -.10, 2.2], [3.2, -.55, 2.5], [2.1, -.50, 2.9], [1.7, -.52, 3.6]], [[-.9, -.6, -1.1], [-1.5, .55, -1.5], [-2.7, .95, -1.7], [-3.8, .75, -1.6], [-4.02, -.05, -1.4], [-3.2, -.55, -1.1], [-2.0, -.50, -1.3], [-1.3, -.52, -1.9]], [[-1.2, -.6, .6], [-1.8, .55, 1.3], [-2.7, .95, 2.3], [-3.7, .75, 3.0], [-4.0, -.05, 3.3], [-3.2, -.55, 3.7], [-2.1, -.50, 3.6], [-1.4, -.52, 3.0]],
      [[-.3, -.6, -1.3], [-.6, .7, -2.0], [-1.3, 1.3, -3.4], [-2.2, 1.4, -4.9], [-3.3, 1.5, -5.9], [-4.2, 1.9, -5.3], [-3.9, 2.3, -4.4], [-3.3, 2.3, -4.6]], [[.3, -.6, -1.3], [.5, .7, -2.1], [.7, 1.4, -3.6], [1.3, 1.6, -5.3], [2.4, 1.8, -6.4], [3.5, 2.2, -6.0], [3.5, 2.6, -5.0], [2.8, 2.5, -4.9]], [[-.3, -.6, 1.2], [-.5, .7, 1.9], [-.9, 1.3, 3.3], [-1.2, 1.3, 4.9], [-.6, 1.4, 6.2], [.6, 1.8, 6.5], [1.1, 2.2, 5.6], [.4, 2.3, 5.2]], [[.5, -.6, 1.1], [.9, .6, 1.8], [1.4, 1.0, 3.2], [1.7, .85, 4.6], [1.9, .0, 5.3], [2.2, -.55, 4.6], [2.3, -.5, 3.4], [1.6, -.5, 2.6]]],
    make(w) {
      w.U.uE0.value.set('#ffb52e').multiplyScalar(1.5); w.U.uE1.value.set('#a8360a').multiplyScalar(1.1); w.U.uE2.value.set('#fff0b0'); const P = w.parts; for (const k of ['lidU', 'lidD']) P[k].up = 'flesh'; w.arms = w.packs[1].all; w.ln = this.way.map(l => l.map(p => V(...p))); w.at = this.way.map(l => l.map(p => V(...p)));
      w.motes(70, { u: { uGo: w.burst = { value: 9 } }, way: 'float an=aR.x*6.283,k=uGo*(1.+aR.w*.6);float r=1.5+k*(1.2+3.2*aR.y);p=vec3(cos(an)*r,.3+k*(5.+7.*aR.z)-k*k*8.5,sin(an)*r);s=.05+.10*aR.w*aR.w;a=.75*smoothstep(1.5,.5,k)*step(.0,k)*step(uGo,3.);col=vec3(.45,1.,1.15);', look: 'float d=length(vP);vec3 c=vC*(smoothstep(.15,.0,abs(d-.75))*.8+smoothstep(.4,.0,length(vP-vec2(-.35,.4)))*1.2+.10*smoothstep(1.,.8,d))*vA2;' });
      w.motes(26, { way: 'float k=fract(aR.x+t*(.10+.10*aR.y)),q=aR.z*6.283,r=1.7+.5*aR.w;p=vec3(cos(q)*r+sin(t*1.7+aR.x*40.)*.08,k*2.6,sin(q)*r-k*.5);s=.04+.07*aR.y*aR.y;a=smoothstep(0.,.1,k)*smoothstep(1.,.9,k)*.8;col=vec3(.5,1.,1.05);', look: 'float d=length(vP);vec3 c=vC*(smoothstep(.12,.0,abs(d-.8))*.7+smoothstep(.35,.0,length(vP-vec2(-.35,.4)))*.9)*vA2;' });
    },
    tick(w, t, dt) {
      const P = w.parts, L = w.look, br = sin(t * .9), wide = w.ease('wide', w.to.wide || 0, 9, dt), slam = w.v.slam || 0, squeeze = w.ease('squeeze', w.to.squeeze || 0, 6, dt); P.flesh.p.set(0, br * .05 - .05 + wide * .22, 0); P.flesh.s.set(1 + br * .012, 1 + br * .05 + wide * .10, 1 + br * .012);
      if (t > (w.dart || 0)) { w.dart = t + .9 + Math.random() * 2.4; w.go = [(Math.random() - .5) * .5, (Math.random() - .5) * .4]; } const gx = w.ease('gx', clamp(L.x * .16, -.62, .62) + (w.go?.[0] || 0) * (1 - wide), 11, dt), gz = w.ease('gz', clamp(L.z * .13, -.5, .5) + (w.go?.[1] || 0) * (1 - wide), 11, dt), shake = wide * .03 * sin(t * 61);
      P.eye.p.set(0, .55 + P.flesh.p.y, 0); P.eye.q.copy(face(V(gx + shake, 1, gz), V(0, .2, -1))); P.eye.s.setScalar(1 + wide * .04); w.U.uEy.value.set(w.ease('slit', .55 - .34 * wide + .05 * br, 7, dt), 1);
      const bl = w.blink = Math.max(0, (w.blink || 0) - dt * 3.6); if (bl <= 0 && Math.random() < dt * .24) w.blink = 1; const shut = w.ease('shut', w.to.shut || 0, 14, dt), c = Math.max(sin(bl * Math.PI), shut), o = .60 + .40 * wide - gz * .22; P.lidU.p.y = P.lidD.p.y = .55; P.lidU.q.copy(Q(X, -(o * (1 - c)) * .92 + .10 * c)); P.lidD.q.copy(Q(X, (.66 + .34 * wide + gz * .2) * (1 - c) + .02 * c)); P.planks.p.y = wide * .05;
      w.arms.forEach((A, i) => { const free = i > 3 && i < 7, a = w.at[i], b = w.ln[i], up = i > 3 ? slam : slam * .55; a.forEach((p, j) => { const s = j / 7, q = b[j], wob = free ? s * s : s * (1 - s) * 1.1; p.set(q.x + (sin(t * .8 + i * 1.7 - j * .9) * .75 + sin(t * 7 - j + i) * .3 * wide) * wob, q.y + cos(t * .7 + i * 2.1 - j * .8) * .42 * wob, q.z + cos(t * .9 + i - j * .7) * .6 * wob);
        // they let go, rear up, and come down hard
        if (up > .001) { const e = up * smooth(.08, .5, s), an = Math.atan2(b[3].z, b[3].x); p.lerp(S0.set(cos(an) * (1.3 + s * 2.4) + sin(t * 9 + i) * .2 * s, .4 + sin(Math.min(1, s * 1.15) * 1.57) * 5.4, sin(an) * (1.3 + s * 3.1) - 1.2 * s), e); } else if (!free) { const e = squeeze * (1 - Math.abs(s - .5) * 2); p.x -= Math.sign(q.x) * .16 * e; p.y -= .12 * e; } });
        chain(A, 'a', 9, a, U1.set(0, 1, i % 2 ? .9 : -.9), free ? U2.set(i === 5 ? -1 : 1, -.5, i === 6 ? .8 : -.8) : U2.set(Math.sign(b[3].x) * .6, -1, i % 2 ? 1 : -1), 1 + squeeze * .08); });
      w.burst.value += dt * .9; w.light(0, V(0, 2.6, .8), '#8fe8ff', .28, .05); w.light(1, V(0, -.05, 1.9), '#16c8f0', .9 + 1.6 * wide, .8); w.light(2, V(0, -.05, -1.9), '#16c8f0', .9 + 1.6 * wide, .8); w.light(3, V(-2, .5, 0), '#16a0f0', .4 + wide, .9);
    },
    react(w, what) {
      if (what === 'hurt') return w.run('flinch', 1, q => { w.to.shut = q < .5 ? 1 : 0; w.to.squeeze = swell(q, .1, .5); }, () => { w.to.shut = w.to.squeeze = 0; });
      w.run('slam', what === 'win' ? 3.4 : 2.1, (q, s) => { w.to.wide = swell(q, .08, .8); const k = smooth(.06, .36, q) * (1 - smooth(.52, .60, q)); w.v.slam = k; w.to.squeeze = q > .58 && q < .8 ? 1.6 : 0; if (q > .575 && !w.hitting) { w.hitting = true; w.burst.value = 0; w.onslam?.(); } void s; }, () => { w.to.wide = w.to.squeeze = 0; w.v.slam = 0; w.hitting = false; });
    },
  },
  // ---- black: the lid was on for a reason
  lich: {
    cast: ['lich'], ember: '#3dff8e', glow: '#35e07c', reach: 8, inside: /^(chest|v\d)/,
    plate: { lit: 1, deep: 1.2, paint: 'if(em>.01){vec2 p=vL.xz-vec2(0.,.35);float r=length(p);float w=fbm(p*1.5+vec2(0.,uT*.35))+.6*fbm(p*4.+vec2(uT*.1,uT*.6));vec3 s=mix(vec3(.002,.03,.015),vec3(.10,1.25,.48),smoothstep(.55,1.2,w*(.55+em)));c+=s*em*(1.05+1.9*uHit);em=0.;}' },
    make(w) {
      const P = w.parts; for (const k of ['jaw', 'fireL', 'fireR']) P[k].up = 'skull'; for (const k of 'RL') { P['hand' + k].q.identity(); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) P[`h${i}${j}${k}`].up = j ? `h${i}${j - 1}${k}` : 'hand' + k; }
      w.eye2 = [{ value: V() }, { value: V() }]; w.palm = { at: { value: V() }, on: { value: 0 } }; w.nk = [...Array(5)].map(() => V()); w.chips = [...Array(9)].map((_, i) => ({ a: i * .7 + .2, r: 2.0 + (i * .41 % 1) * 1.5, h: .45 + (i * .57 % 1) * .6 }));
      const flame = 'float n=fbm(vP*vec2(1.9,1.3)+vec2(vQ*30.,-uT*2.6)),d=length(vP*vec2(1.25,1.))+(.5-n)*.95;float q=smoothstep(.8,.1,d)*vA2;vec3 c=vC*q*.34;';
      w.motes(34, { u: { uA: w.eye2[0], uB: w.eye2[1], uG: w.hit }, order: 7, way: 'float k=fract(aR.x+t*(1.1+.5*aR.y));vec3 b=aR.w<.5?uA:uB;p=b+vec3((aR.y-.5)*.16,(aR.z-.5)*.16,0.)*(1.-k*.4)+vec3(sin(t*5.+aR.x*30.)*.07*k,.10+.22*k,-k*(.42+uG*.9));s=.17*(1.-k*.65)*(1.+uG*.6);a=smoothstep(0.,.12,k)*smoothstep(1.,.35,k);col=mix(vec3(.75,2.3,1.2),vec3(.06,1.1,.38),k);', look: flame });
      w.motes(40, { u: { uA: w.palm.at, uF: w.palm.on }, order: 7.4, way: 'float k=fract(aR.x+t*(.9+.4*aR.y));p=uA+vec3((aR.y-.5)*.75*(1.-k*.5)+sin(t*4.+aR.x*30.)*.12*k,.2+k*.9+(aR.w-.5)*.4,-k*2.3+(aR.z-.5)*.5);s=(.55-.28*k)*(.3+.7*uF);a=.28*uF*smoothstep(0.,.1,k)*smoothstep(1.,.3,k);col=mix(vec3(.7,2.4,1.2),vec3(.04,1.,.36),k);', look: flame });
      w.motes(34, { u: { uG: w.hit }, way: 'float k=fract(aR.x+t*(.07+.07*aR.y)),q=aR.z*6.283;float r=1.1+1.3*aR.w;p=vec3(cos(q)*r+sin(t*.8+aR.x*40.)*.3,.15+k*(2.2+uG*3.),.35+sin(q)*r-k*2.);s=.03+.05*aR.y;a=smoothstep(0.,.1,k)*smoothstep(1.,.5,k)*(.6+.4*sin(t*5.*aR.z+aR.w*40.));col=vec3(.25,1.6,.7);' });
    },
    limb(w, k, S, T, pole, hf, hu) { const P = w.parts, A = 1.75, B = 1.6, d = T0.copy(T).sub(S), L = Math.min(d.length(), A + B - .02); d.normalize(); const a = (A * A - B * B + L * L) / (2 * L), h = Math.sqrt(Math.max(0, A * A - a * a)), sd = U0.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), E = S.clone().addScaledVector(d, a).addScaledVector(sd, h), wr = S.clone().addScaledVector(d, L), up = sd.clone(); P['ua' + k].p.copy(S); P['ua' + k].q.copy(face(E.clone().sub(S), up)); P['fa' + k].p.copy(E); P['fa' + k].q.copy(face(wr.clone().sub(E), up)); P['hand' + k].p.copy(wr); P['hand' + k].q.copy(face(hf, hu)); P['hand' + k].s.setScalar(1.3); P['ua' + k].s.set(1, 1.45, 1.45); P['fa' + k].s.set(1, 1.4, 1.4); },
    tick(w, t, dt) {
      const P = w.parts, L = w.look, br = sin(t * .8), up = w.ease('up', w.to.up || 0, 6, dt), J = w.ease('jaw', w.to.jaw ?? .05, 16, dt), yaw = w.ease('yaw', clamp(L.x * .12, -.6, .6) + sin(t * .37) * .14, 2.6, dt), nod = w.ease('nod', clamp(L.z * .05, -.25, .35) + sin(t * .53) * .05, 2.6, dt), ha = w.v.laugh || 0;
      const C = P.chest; C.p.set(0, .55 + br * .05 + up * .55, -.35 - up * .15); C.q.copy(face(V(yaw * .25, .62 + up * .1, .78), V(0, .72, -.68))); C.s.setScalar(1.12); C.m.compose(C.p, C.q, C.s);
      const S = P.skull, f = V(sin(yaw) * .95, .86 - nod * .5 - ha * .12, .46 + nod * .8 - up * .3), u = V(sin(yaw) * .15 + sin(t * .31) * .09 + ha * .12 * sin(t * 9), .46, -.88); S.s.setScalar(1.28); S.p.set(sin(yaw) * .55, 2.15 + br * .05 + up * .75 + ha * .10, -1.15 - up * .25); S.q.copy(face(f, u)); S.m.compose(S.p, S.q, S.s);
      // the crown is a little too big. When he laughs it comes off, and lands again
      const hop = w.v.hop || 0; P.crown.p.copy(V(-.24 - .03 * sin(t * .7), 0, 0).add(V(0, .98 + hop * 1.7, 0)).applyMatrix4(S.m)); P.crown.q.copy(S.q).multiply(Q(Z, .17)).multiply(Q(X, .05 * sin(t * .5))).multiply(Q(Y, (w.v.spin || 0) * 6.283 + .2)); P.crown.s.setScalar(1.24);
      const click = (t * .23) % 1 < .07 ? Math.abs(sin(t * 34)) * .08 : 0; P.jaw.q.copy(Q(Z, -J - click)); for (const [k, i] of [['fireL', 0], ['fireR', 1]]) { P[k].s.setScalar(1 + .25 * sin(t * 7 + i) + up * .4); w.eye2[i].value.copy(V(.62, .235, i ? .345 : -.345).applyMatrix4(S.m)); }
      const N = w.nk; N[0].copy(V(-.5, .22, 0).applyMatrix4(C.m)); N[4].copy(V(-.42, -.02, 0).applyMatrix4(S.m)); N[1].copy(V(-.45, .55, 0).applyMatrix4(C.m)); N[3].copy(V(-.42, -.35, 0).applyMatrix4(S.m)); N[2].copy(N[1]).lerp(N[3], .5); chain(P, 'v', 6, N, V(0, .6, .8), f, 1.1);
      for (const [k, s] of [['R', 1], ['L', -1]]) {
        const sh = V(-.05, .14, -s * 1.30).applyMatrix4(C.m), cast = s < 0 ? w.ease('cast', w.to.cast || 0, 7, dt) : 0, g = V(s * 2.62, .92 + br * .02, s > 0 ? 1.75 : 1.35), T = g.clone().lerp(V(-1.95 + sin(t * 2.1) * .15, 3.3, 1.9 + cos(t * 1.7) * .1), cast); P['pad' + k].p.copy(sh).addScaledVector(V(0, .18, 0), 1); P['pad' + k].q.copy(C.q).multiply(Q(X, s * .35)); P['pad' + k].s.setScalar(1.12);
        this.limb(w, k, sh, T, V(s * .9, .9, .15).lerp(V(-1, .3, .9), cast), V(s, -.30, .06).lerp(V(.25, .75, .35), cast), V(s * .14, 1, 0).lerp(V(-.5, .1, .85), cast));
        for (let i = 0; i < 5; i++) { const dr = (t * .45 + (s > 0 ? 0 : .5)) % 2 < .5 ? Math.max(0, sin(t * 11 - i * .9)) * .28 : 0, c = [[.50, 1.05, .9], [.46, 1.10, .9], [.46, 1.10, .9], [.52, 1.05, .9], [.10, .25, .4]][i]; for (let j = 0; j < 3; j++) P[`h${i}${j}${k}`].q.copy(Q(Z, -mix(c[j] * 1. - (j ? 0 : dr), .22 + .12 * sin(t * 3 + i + j), cast))); }
        if (s < 0) { w.palm.at.value.copy(V(.45, .5 * -1 + .9 * cast, 0).applyQuaternion(P.handL.q).add(P.handL.p)).add(V(0, .35, -.25)); w.palm.on.value = cast > .3 ? w.ease('flame', w.to.cast || 0, 6, dt) : w.ease('flame', 0, 9, dt); }
      }
      w.chips.forEach((c, i) => { const x = P['chip' + i], k = w.v.boom || 0, r = c.r + k * 3.2; x.p.set(cos(c.a + t * .04) * r, c.h + .16 * sin(t * .8 + i * 2) + k * (2.2 + i % 3), .35 + sin(c.a + t * .04) * r * 1.2); x.q.setFromEuler(E1.set(t * .25 + i, t * .2 * (1 + k * 2), i * 2 + k * 3)); }); w.ease('boom', w.to.boom || 0, w.to.boom ? 10 : 1.7, dt);
      w.light(0, V(0, .3, .5), '#2cf07c', 1.3 + .3 * br + 2.4 * (w.v.boom || 0), .5); w.light(1, w.palm.at.value, '#4dffa0', w.palm.on.value * 2.6, .16); w.light(2, V(0, .9, -1), '#2cf07c', .5, .5); w.light(3, V(0, 3, 6), '#a8b8ff', .22, .04);
    },
    react(w, what) {
      if (what === 'hurt') return w.run('rattle', 1, q => { w.v.laugh = -.6 * swell(q, .1, .5); w.to.jaw = .05 + .3 * Math.abs(sin(q * 22)) * (1 - q); }, () => { w.v.laugh = 0; w.to.jaw = .05; });
      w.run('laugh', what === 'win' ? 4 : 2.8, q => { const k = swell(q, .12, .8); w.to.up = k; w.to.cast = q > .08 && q < .80 ? 1 : 0; const h = swell(q, .25, .8); w.v.laugh = h * Math.abs(sin(q * 30)); w.to.jaw = .05 + .42 * h * (.45 + .55 * Math.abs(sin(q * 30))); w.to.boom = q < .3 ? swell(q / .3, .2, .7) : 0; const c = clamp((q - .22) / .42); w.v.hop = 4 * c * (1 - c); w.v.spin = smooth(0, 1, c) * 2; }, () => { w.to.up = w.to.cast = w.to.boom = 0; w.v.laugh = w.v.hop = w.v.spin = 0; w.to.jaw = .05; });
    },
  },
  // ---- green: every time you touch it there's one more
  hydra: {
    cast: ['hydra'], pack: [5], ember: '#b8ff3a', glow: '#5fd83a', thin: true, reach: 9, inside: /^neck/,
    plate: { lit: 1, deep: 1.2, paint: 'if(em>.01){vec2 p=vL.xz-vec2(0.,.25);float r=length(p);float w=fbm(p*1.3+vec2(uT*.15,uT*.1))+.5*fbm(p*3.4-uT*.2)+.16*sin(r*9.-uT*3.);vec3 s=mix(vec3(.004,.03,.012),vec3(.30,.85,.08),smoothstep(.55,1.2,w*(.5+em)));c+=s*em*(1.+1.6*uHit);em=0.;}' },
    home: [[0, 3.0, -2.5], [-2.75, 2.5, -.1], [2.75, 2.7, .3], [-2.2, 2.4, -4.3], [2.5, 2.2, -4.1]],
    make(w) {
      w.U.uE0.value.set('#ffe23a').multiplyScalar(1.5); w.U.uE1.value.set('#b84a0a'); w.heads = w.packs[0].all.map((P, i) => { for (const k of ['jaw', 'eyeL', 'eyeR', 'lidL', 'lidR', 'frL', 'frR']) P[k].up = 'head'; P.tongue.up = 'jaw'; return { P, N: [...Array(6)].map(() => V()), at: V(...this.home[i]), grow: i < 3 ? 1 : 0, go: i < 3 ? 1 : 0, bite: 9, blink: 0, yaw: 0, nod: 0 }; }); w.many = 3; w.calmAt = 0;
      w.motes(60, { u: { uGo: w.burst = { value: 9 } }, way: 'float an=aR.x*6.283,k=uGo*(1.+aR.w*.5);float r=.6+k*(1.+2.6*aR.y);p=vec3(cos(an)*r,.2+k*(5.+6.*aR.z)-k*k*9.,.25+sin(an)*r);s=.05+.09*aR.w*aR.w;a=.8*smoothstep(1.3,.5,k)*step(0.,k)*step(uGo,3.);col=vec3(.55,1.2,.25);', look: 'float d=length(vP);vec3 c=vC*(smoothstep(.2,.0,abs(d-.7))*.6+smoothstep(.45,.0,length(vP-vec2(-.3,.35)))*1.1+.15*smoothstep(1.,.7,d))*vA2;' });
      w.motes(26, { way: 'float k=fract(aR.x+t*(.06+.05*aR.y)),q=aR.z*6.283;float r=1.2+2.4*aR.w;p=vec3(cos(q)*r+sin(t*.7+aR.x*40.)*.5,.4+1.9*aR.y+.3*sin(t+aR.x*20.),.2+sin(q)*r*1.3+cos(t*.6+aR.y*40.)*.5);s=.04+.04*aR.y;a=smoothstep(0.,.2,k)*smoothstep(1.,.7,k)*pow(.5+.5*sin(t*3.+aR.w*40.),3.);col=vec3(1.1,1.6,.25);' });
    },
    tick(w, t, dt) {
      const L = w.look; if (w.many > 3 && t > w.calmAt) { w.many--; w.calmAt = t + 1.6; }
      w.heads.forEach((h, i) => {
        h.go = i < w.many ? 1 : 0; h.grow += clamp(h.go - h.grow, -dt * 1.1, dt * 1.5); const P = h.P, g = h.grow, on = g > .003, ph = i * 2.1, e = 1 - Math.pow(1 - g, 3), over = g < 1 && h.go ? 1 + .18 * sin(g * 3.14) : 1, br = sin(t * 1.3 + ph); h.bite += dt; const b = h.bite, st = b < .9 ? smooth(0, .22, b) * (1 - smooth(.34, .9, b)) : 0, back = b < .24 ? sin(b / .24 * 3.14) * .5 : 0, roar = w.v.roar || 0;
        const H = P.head, c = h.at, lx = sin(t * .5 + ph) * .35, lz = cos(t * .43 + ph) * .28, out = c.x * .16; H.s.setScalar(.70 * (i ? 1 : 1.12) * Math.max(.02, e * over)); H.p.set(c.x * e + lx + (L.x * .10), c.y * e + br * .14 + st * 1.5 - back * .8 + roar * .5 - (1 - e) * 1.5, mix(.25, c.z, e) + lz + st * .7 + L.z * .05 - back * .4);
        const look = V(clamp(out + L.x * .07 + sin(t * .7 + ph * 1.3) * .30, -1, 1), .62 + st * .35 - roar * .1, .62 - c.z * .02 + sin(t * .6 + ph) * .18 + L.z * .05 - roar * .5), u = V(-c.x * .06 + sin(t * .4 + ph) * .12, .6, -.8); H.q.copy(face(look, u)); H.m.compose(H.p, H.q, H.s);
        const N = h.N, a = V(-.9, -.06, 0).applyMatrix4(H.m), d = V(-2.3, -.15, 0).applyMatrix4(H.m), s = i * 1.256 + .4, r = .55; N[0].set(cos(s) * r, -1.6, .25 + sin(s) * r); N[1].set(cos(s) * r * 1.2, -.3, .25 + sin(s) * r * 1.2); N[2].set(mix(N[1].x, d.x, .42) + sin(t * .8 + ph) * .22, mix(N[1].y, d.y, .62) + .35, mix(N[1].z, d.z, .35) + .35); N[3].copy(d).lerp(N[2], .35); N[4].copy(d); N[5].copy(a); chain(P, 'neck', 9, N, V(0, .3, -1), u, (i ? 1 : 1.1) * Math.max(.02, e) * .86 * (1 + br * .03));
        if (!on) for (let j = 0; j < 9; j++) P['neck' + j].s.setScalar(.001);
        const J = Math.max(.10 + .05 * br, roar * .75, b < .30 ? smooth(0, .18, b) * .95 : b < .9 ? .1 : 0, (t * .21 + ph) % 1 < .12 ? .5 * sin(((t * .21 + ph) % 1) / .12 * 3.14) : 0); P.jaw.q.copy(Q(Z, -J)); P.tongue.q.copy(Q(Z, J * .3 + .08 * sin(t * 9 + ph) * J)); const fr = clamp(.25 + .2 * br + roar + st * 1.2); P.frL.q.copy(Q(Y, -mix(.85, -.15, fr))); P.frR.q.copy(Q(Y, mix(.85, -.15, fr)));
        h.blink = Math.max(0, h.blink - dt * 5); if (Math.random() < dt * .25) h.blink = 1; for (const [n, q] of [['L', -1], ['R', 1]]) { P['eye' + n].q.copy(face(V(.85, .22, q * .5), Y)); P['lid' + n].q.copy(Q(X, q * (-1.25 + h.blink * 1.3))); }
      });
      w.U.uEy.value.x = w.ease('slit', .2 + .25 * (w.v.roar || 0), 4, dt); w.burst.value += dt; w.light(0, V(0, .3, .25), '#9dff3a', .9 + 1.4 * (w.v.roar || 0), .5); w.light(1, V(0, 3.2, 6), '#ffe8a0', .22, .04); w.light(2, V(-4, 2, -3), '#8affc0', .18, .06);
    },
    react(w, what) {
      if (what === 'hurt') return w.heads.forEach(h => { h.bite = .3 + Math.random() * .2; }); if (w.many < 5) { w.burst.value = 0; w.many++; } w.calmAt = w.t + 9; w.heads.forEach((h, i) => { h.bite = -i * .11; });
      if (w.many > 4 || what === 'win' || what === 'boss') w.run('roar', what === 'win' ? 3.4 : 2.2, q => { w.v.roar = swell(q, .2, .75); }, () => { w.v.roar = 0; });
    },
  },
  // ---- white: they stay closed until you ask
  seraph: {
    cast: ['seraph', 'seraph-plume'], pack: [1, 152], ember: '#ffd98a', glow: '#ffd27a', thin: true, reach: 9, far: ['open', .5],
    plate: { lit: .35, deep: .7 },
    paint: 'if(k==17){float u=vP.x,sd=abs(vP.z),sl=u-sd*1.7,b=.5+.5*sin(sl*150.);float w=max(fwidth(sl)*150.,.001);b=mix(b,.5,smoothstep(1.2,3.2,w));a*=.80+.20*b;float tip=smoothstep(.60,.98,u+sd*.3);vec3 tc=vIn.y<.5?vec3(.95,.60,.17):vec3(.90,.72,.40);a=mix(a,a*tc,tip*(vIn.y<.5?.85:.45));n=normalize(n+vB*(b-.5)*.18*step(.01,sd)*sign(vP.z));}',
    // the bones of a wing, closed and open: shoulder, elbow, wrist, tip
    pose: [[[.55, -2.0], [2.15, -2.5], [2.75, -4.5], [3.25, -3.0]], [[.55, -2.0], [2.5, -3.1], [4.5, -4.7], [6.5, -5.3]]],
    make(w) {
      w.F = []; const all = w.packs[1].all, c = w.packs[1], add = (q, row, i, n, seg, a, b) => { const j = w.F.length; if (j >= 140) return; c.D[((j * c.N) * 4 + 3) * 4 + 1] = row < 3 ? 0 : 1; w.F.push({ P: all[j], q, row, i, n, seg, a, b, ph: j * .7 }); };
      for (const q of [1, -1]) { // where on the wing, how it points closed and open (degrees from down, away from the middle), how long
        for (let i = 0; i < 10; i++) { const u = i / 9; add(q, 0, i, 10, [2, mix(.05, 1, u)], [mix(-4, -15, u), mix(5.2, 6.9, u) * (1 - .10 * u)], [mix(28, 104, u), mix(4.2, 5.2, sin(u * 2.2))]); }
        for (let i = 0; i < 10; i++) { const u = i / 9; add(q, 1, i, 10, [1, mix(0, .96, u)], [mix(2, -3, u), mix(3.9, 5.3, u)], [mix(4, 24, u), mix(3.1, 3.9, u)]); }
        for (let i = 0; i < 4; i++) { const u = i / 3; add(q, 1, i, 4, [0, mix(.3, .95, u)], [mix(8, 2, u), mix(2.6, 3.7, u)], [mix(-10, 2, u), mix(2.2, 3.0, u)]); }
        for (let i = 0; i < 15; i++) { const u = i / 14; add(q, 3, i, 15, [-1, mix(.10, .99, u)], [mix(6, -8, u), mix(1.8, 2.9, u)], [mix(-4, 84, u * u), mix(1.6, 2.3, u)]); }
        for (let i = 0; i < 16; i++) { const u = i / 15; add(q, 4, i, 16, [-1, mix(.06, .97, u)], [mix(10, -2, u), mix(1.2, 1.7, u)], [mix(2, 92, u * u), mix(1.05, 1.45, u)]); }
        for (let i = 0; i < 15; i++) { const u = i / 14; add(q, 5, i, 15, [-1, mix(.04, .95, u)], [mix(16, 6, u), mix(.85, 1.0, u)], [mix(10, 100, u * u), .9]); }
      }
      w.fall = [...Array(12)].map((_, i) => ({ P: all[140 + i], k: i / 12, x: (i * .381 % 1) * 9 - 4.5, s: .9 + (i * .27 % 1) * .8, r: 0 })); w.fall.forEach((f, i) => { c.D[((140 + i) * c.N * 4 + 3) * 4 + 1] = 1; });
      w.sun = { value: 0 }; const g = w.mine(new THREE.PlaneGeometry(26, 26)); g.rotateX(-Math.PI / 2); const m = w.add(g, w.mat('varying vec2 vU;void main(){vU=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,.16,position.z-.9,1.);}', 'varying vec2 vU;uniform float uOn,uT;void main(){float r=length(vU),a=atan(vU.y,vU.x);float q=.5+.5*sin(a*11.+uT*.35)*sin(a*17.-uT*.23+1.);q=pow(q,2.)+.35*pow(.5+.5*sin(a*31.+uT*.5),6.);float k=smoothstep(1.3,2.2,r)*exp(-max(r-2.,0.)*.34)*smoothstep(13.,8.,r);vec3 c=vec3(1.5,1.02,.42)*q*k*uOn*.9+vec3(1.3,.95,.5)*exp(-abs(r-1.95)*3.)*uOn*.30;gl_FragColor=vec4(c,0.);}', { uOn: w.sun }, { transparent: true, premultipliedAlpha: true, blending: THREE.AdditiveBlending, depthWrite: false }), 6.5); void m;
      w.motes(46, { u: { uG: w.sun }, order: 7, way: 'float k=fract(aR.x+t*(.05+.06*aR.y)),q=aR.z*6.283;float r=.6+2.8*aR.w*(1.+uG);p=vec3(cos(q+t*.1)*r,.3+1.8*aR.y+k*1.2,-.9+sin(q+t*.1)*r);s=.03+.05*aR.y;a=smoothstep(0.,.2,k)*smoothstep(1.,.6,k)*(.35+.65*uG)*(.5+.5*sin(t*4.*aR.z+aR.w*40.));col=vec3(1.9,1.35,.6);' });
    },
    tick(w, t, dt) {
      const P = w.parts, L = w.look, o = w.ease('open', w.to.open ?? .0, 4.2, dt), br = sin(t * .9), fl = w.v.flap || 0, sun = w.sun.value = w.ease('sun', w.to.sun ?? .10, 5, dt), [A, B] = this.pose, peek = .05 + .035 * br + clamp(1 - Math.hypot(L.x, L.z) / 9) * .04, k0 = clamp(o + peek); w.turn = (w.turn || 0) + dt * (.25 + 2.6 * sun);
      P.sword.p.set(0, .62 + .07 * br + sun * 1.1, -1.95 - sun * .5); P.sword.q.setFromEuler(E1.set(-.05 * sun + .03 * sin(t * .7), L.x * -.012 + .03 * sin(t * .5), L.x * .03)); P.sword.s.setScalar(.92 + .10 * sun);
      for (let i = 0; i < 3; i++) { const R = P['ring' + i], a = w.turn * (i % 2 ? -1 : 1) * (1 - i * .2), lean = (.10 + .55 * sun) * (i === 0 ? 1 : i === 1 ? -1 : .25); R.p.set(0, .42 + .16 * i + sun * (.9 + i * .25), -.9); R.q.setFromEuler(E1.set(lean * sin(w.turn * .6 + i), a, lean * cos(w.turn * .6 + i * 1.3))); R.s.setScalar(1 + sun * .12); }
      const p = [V(), V(), V(), V()];
      for (const f of w.F) {
        const { q, seg, u = seg[1], i, n } = f, late = f.row === 0 ? 0 : 0, kk = clamp(k0 * 1.12 - late), e = kk * kk * (3 - 2 * kk) * .6 + kk * .4; for (let m = 0; m < 4; m++) p[m].set(mix(A[m][0], B[m][0], e), 0, mix(A[m][1], B[m][1], e) + (m ? (1 - e) * .04 * br * m : 0) - fl * .28 * m * e);
        let s = seg[0], v = u; if (s < 0) { const z = u * 3; s = Math.min(2, Math.floor(z)); v = z - s; } const a = p[s], b = p[s + 1], x = mix(a.x, b.x, v), z = mix(a.z, b.z, v), wob = .8 * sin(t * 1.1 + f.ph * .4 + f.row) + fl * 9 * (f.row === 0 ? 1 : .5) * (i / n), deg = (mix(f.a[0], f.b[0], e) + wob) * .0174533, ln = mix(f.a[1], f.b[1], e), F = f.P.f, base = [.34, .46, 0, .60, .74, .86][f.row] + i * .010;
        F.p.set(q * x, base + (1 - e) * (.25 + .28 * sin(clamp(x / 3.6) * 2.6)) + e * .5 + fl * .5 * (x / 6) * e, z); const dx = sin(deg), dz = cos(deg); F.q.copy(face(V(q * dx, f.row === 0 ? .05 - .10 * (1 - e) : f.row > 2 ? -.10 : -.03, dz), V(q * .10, 1, -.05))); const wd = ln * [.72, .84, 0, 1.15, 1.35, 1.6][f.row]; F.s.set(ln, ln * .55, wd * .86);
      }
      for (const f of w.fall) { const on = sun > .3 ? 1 : 0; f.r = clamp(f.r + (on ? dt * 2 : 0)); f.k += dt * .16 * f.s; if (f.k > 1) { f.k -= 1; if (!on) f.r = 0; } const F = f.P.f, k = f.k; if (f.r <= 0) { F.s.setScalar(.001); continue; } F.s.set(f.s, f.s, f.s).multiplyScalar(f.r * smooth(0, .1, k) * smooth(1, .85, k)); F.p.set(f.x + sin(t * 1.3 + f.s * 9) * .7, 1.6 + f.s + .6 * sin(t + f.x), -6 + k * 13); F.q.setFromEuler(E1.set(sin(t * 1.5 + f.x) * .7, t * .6 + f.x, cos(t * 1.1 + f.x) * .8)); }
      w.light(0, V(0, 1.4, -.9), '#ffd98a', .35 + .55 * sun, .12); w.light(1, V(-5, 3, -5), '#bfd4ff', .35, .03); w.light(2, V(4, 3, 6), '#ffe2b0', .25, .03);
    },
    react(w, what) {
      if (what === 'hurt') return w.run('shut', 1, q => { w.v.flap = .5 * sin(q * 18) * (1 - q); }, () => { w.v.flap = 0; });
      w.run('open', what === 'win' ? 5 : 3.6, q => { w.to.open = q > .03 && q < .74 ? 1 : 0; w.to.sun = swell(q, .22, .72); w.v.flap = sin(q * 24) * .55 * swell(q, .3, .6); }, () => { w.to.open = 0; w.to.sun = .10; w.v.flap = 0; });
    },
  },
  // ---- gold: somebody left a chest here
  mimic: {
    cast: ['mimic', 'mimic-eye', 'mimic-coin'], pack: [1, 2, 26], ember: '#ffb43a', glow: '#ffb02a', reach: 8, pit: true, inside: /^$/,
    plate: { lit: 1.6, deep: 1.1, split: -.30 },
    paint: 'ao*=exp(min(vL.y+.1,0.)*.34);',
    make(w) {
      w.U.uE0.value.set('#ffd23a').multiplyScalar(1.6); w.U.uE1.value.set('#d8480a').multiplyScalar(1.1); w.U.uE2.value.set('#fff0a0'); w.eyes = w.packs[1].all.map((P, i) => ({ P, N: [V(), V(), V(), V()], q: i ? 1 : -1, blink: 0 })); w.coins = w.packs[2].all.map((P, i) => ({ P, p: V(0, -3, 0), v: V(), k: 9, s: .26 + (i * .37 % 1) * .14, a: i * 2.4 })); w.T = [...Array(7)].map(() => V()); w.wet = 0;
      w.motes(20, { way: 'float k=fract(aR.x+t*(.10+.08*aR.y));p=vec3((aR.y-.5)*5.6,.15+k*1.6,.3+(aR.z-.5)*.5-k*.6);s=.03+.04*aR.w;a=smoothstep(0.,.15,k)*smoothstep(1.,.5,k)*pow(.5+.5*sin(t*5.*aR.z+aR.w*40.),2.);col=vec3(2.2,1.4,.3);' });
    },
    tick(w, t, dt) {
      const P = w.parts, L = w.look, br = sin(t * 1.05), chew = w.v.chew || 0, gape = w.ease('gape', w.to.gape ?? .17, w.v.snap ? 34 : 9, dt), g = Math.max(.02, gape + .035 * br + chew), up = g * 1.0, dn = g * .55; w.lid.set(up, dn); P.lidU.p.set(0, .05, -5); P.lidU.q.copy(Q(X, -up)); P.lidD.p.set(0, .05, 5); P.lidD.q.copy(Q(X, dn));
      P.hoard.p.set(0, .1 * (w.v.chew || 0) + w.ease('heap', gape * .9, 4, dt), 0); w.light(0, V(0, -1.2, .8), '#ffb030', .8 + 1.6 * gape, .28); w.light(1, V(0, 1.2, .5), '#ffcf7a', .25 + .6 * gape, .2); w.light(2, V(-4, 4, -4), '#cfd8ff', .15, .02);
      // the tongue: over the lower teeth and past the edge, and it can't keep still
      const out = w.ease('out', w.to.out ?? .55, w.v.snap ? 20 : 6, dt), sw = sin(t * 1.5) * .9 + sin(t * .63) * .7 + clamp(L.x * .3, -1.4, 1.4), lash = w.v.lash || 0, T = w.T, ez = .30 + 4.7 * (1 - cos(dn)); T[0].set(0, -3.4, -.6); T[1].set(0, -1.5, -.1); T[2].set(sw * .05, mix(-.55, .55, clamp(out * 1.6)) + gape * .4, .25);
      const rest = [V(sw * .3, .55 + gape * .9, 1.7), V(sw * .7, .62 + gape * .7, 3.3), V(sw * 1.25 + .4 * sin(t * 2.3), .42 + .2 * br, 4.7), V(sw * 1.9 + .7 * sin(t * 2.3 - .7), .45 + .5 * Math.max(0, sin(t * 2.3)), 5.7)], far = [V(sw * .3, 2.0, .7), V(sw * .9, 3.9, .9), V(sw * 1.5 + sin(t * 17) * .5, 5.6, .5), V(sw * 2 + sin(t * 17 - 1) * 1.1, 6.6, -.6)], back = [V(0, -.9, .5), V(0, -.8, 1.0), V(.1, -.8, 1.5), V(.2, -.8, 1.9)]; for (let i = 0; i < 4; i++) T[3 + i].copy(back[i]).lerp(rest[i], clamp(out * 1.82)).lerp(far[i], lash); chain(P, 'tongue', 11, T, V(0, .4, -1), V(0, 1, .2), 1); for (let i = 0; i < 11; i++) P['tongue' + i].s.multiplyScalar(1.05); void ez;
      for (const e of w.eyes) { const q = e.q, rise = w.ease('rise', w.to.rise ?? 0, 7, dt), N = e.N, S = e.P, wob = sin(t * 1.7 + q) * .18; N[0].set(q * 1.0, -2.6, -2.6); N[1].set(q * 1.15, -1.6 + rise * 1.1, -1.5); N[2].set(q * 1.25 + wob * rise, mix(-.80, 1.5, rise), mix(-.55, -.5, rise)); N[3].set(q * (1.18 + .35 * rise) + wob * rise, mix(-.42, 2.9, rise) + .05 * sin(t * 2 + q), mix(-.18, -.2, rise)); chain(S, 's', 6, N, V(0, 0, -1), V(0, 0, -1), 1); S.ball.p.copy(N[3]); S.cap.p.copy(N[3]);
        const f = V(clamp(L.x * .10, -.6, .6) + .25 * sin(t * .8 + (rise > .3 ? q * 2 : 0)), 1, clamp(L.z * .08, -.3, .5) + .12 * sin(t * .67)); S.ball.q.copy(face(f, V(0, .1, -1))); e.blink = Math.max(0, e.blink - dt * 4); if (Math.random() < dt * .2) e.blink = 1; S.cap.q.copy(Q(X, -1.75 + 1.65 * sin(e.blink * 3.14) + .25 * (1 - rise))); const s = .92 + .25 * rise; S.ball.s.setScalar(s); S.cap.s.setScalar(s); }
      w.U.uEy.value.set(.55 - .25 * gape, .8);
      for (const c of w.coins) { const F = c.P.c; if (c.k > 2.4) { F.s.setScalar(.001); continue; } c.k += dt; c.v.y -= 15 * dt; c.v.z += 5 * dt; c.p.addScaledVector(c.v, dt); F.p.copy(c.p); F.q.setFromEuler(E1.set(c.a + c.k * 9, c.a * 2, c.k * 7)); F.s.setScalar(c.s * smooth(0, .1, c.k) * smooth(2.4, 1.9, c.k)); }
    },
    spit(w, n) { let i = 0; for (const c of w.coins) { if (i++ >= n) break; c.k = -(i % 5) * .03; c.p.set((Math.random() - .5) * 3, .2, .4 + Math.random() * .5); c.v.set((Math.random() - .5) * 9, 7 + Math.random() * 5, -3 + (Math.random() - .5) * 7); } },
    react(w, what) {
      if (what === 'hurt') return w.run('bite', .8, q => { w.to.gape = q < .4 ? .02 : .17; w.v.snap = q < .4; }, () => { w.v.snap = false; w.to.gape = .17; });
      let spat = false; w.run('chomp', what === 'win' ? 3.6 : 2.7, q => { const open = q < .56; w.to.gape = open ? .95 * smooth(0, .18, q) : q < .70 ? .0 : .17; w.to.rise = q > .14 && q < .54 ? 1 : 0; w.v.lash = smooth(.20, .32, q) * (1 - smooth(.46, .56, q)); w.to.out = open ? .9 : q < .72 ? .55 : .55; w.v.snap = !open && q < .72; w.v.chew = q > .66 && q < .92 ? .10 * Math.abs(sin((q - .66) * 48)) : 0; if (q > .2 && !spat) { spat = true; this.spit(w, 26); } }, () => { w.to.gape = .17; w.to.rise = 0; w.to.out = .55; w.v.lash = w.v.chew = 0; w.v.snap = false; });
    },
  },
  // ---- no color at all: a book that reads you
  tome: {
    cast: ['tome', 'tome-page'], pack: [1, 16], ember: '#a56bff', glow: '#9a5cff', thin: true, reach: 8, far: ['open', .42, -2.6], pit: true, inside: /^$/,
    plate: { lit: 1.5, deep: .8, door: true },
    // writing nobody has to understand: signs in rows, and a wheel drawn by somebody who meant it
    paint: 'float aa=fwidth(vP.z)*.8;if(k==19&&abs(vO.y)>.6&&vC.b>.1&&vC.b<.86){vec2 q=vec2(vP.x-3.3*float(PACK>0),vP.z);float ink=0.;vec2 o=q-vec2(0.,-2.1);float r=length(o),an=atan(o.y,o.x),W=.02+aa;ink=1.-smoothstep(.022,.022+W,abs(r-1.55));ink=max(ink,1.-smoothstep(.010,.010+W,abs(r-1.38)));ink=max(ink,1.-smoothstep(.016,.016+W,abs(r-.50)));ink=max(ink,1.-smoothstep(.014,.014+W,abs(r*cos(mod(an,1.2566)-.6283)-.62)));ink=max(ink,(1.-smoothstep(.014,.014+W,abs(r*cos(mod(an+.6283,1.2566)-.6283)-.86)))*step(r,1.38));vec2 cell=vec2(.33,.47),g=vec2((q.x+2.64)/cell.x,(q.y-.12)/cell.y),i=floor(g),f=(fract(g)-.5)*cell;if(q.y>.12&&q.y<4.34&&abs(q.x)<2.64){float h=fract(sin(dot(i,vec2(12.98,78.23)))*437.58),d=9.;for(int j=0;j<4;j++){float J=float(j);vec2 A=(floor(fract(vec2(h*17.3+J*.37,h*23.9+J*.61))*3.)-1.)*vec2(.09,.13),E=(floor(fract(vec2(h*31.7+J*.53,h*47.1+J*.29))*3.)-1.)*vec2(.09,.13),e=E-A+1e-4;float u=clamp(dot(f-A,e)/dot(e,e),0.,1.);d=min(d,length(f-A-e*u));}ink=max(ink,(1.-smoothstep(.014,.014+W,d))*step(.14,h)*min(1.,.05/(.014+W)));}a=mix(a,vec3(.035,.012,.03),ink*.88);ring=ink*(.05+uHit*1.3+.5*vIn.y);}', shine: 'e+=ring;',
    make(w) {
      w.U.uE0.value.set('#6ff0ff').multiplyScalar(1.3); w.U.uE1.value.set('#4a1f9a').multiplyScalar(1.3); w.U.uE2.value.set('#e8c8ff'); const P = w.parts; for (const k of ['eye', 'lidU', 'lidD']) P[k].up = 'cover'; w.pin = { eye: P.eye.p.clone() }; w.pages = w.packs[1].all.map((P, i) => { for (let j = 1; j < 4; j++) P['p' + j].up = 'p' + (j - 1); w.packs[1].D[((i * w.packs[1].N) * 4 + 3) * 4 + 1] = i < 8 ? 0 : 1; return { P, fly: i >= 8, k: (i - 8) / 8, r: 0, a: i * 2.1 }; }); w.out = { value: 0 }; w.flip = 0;
      w.motes(54, { u: { uF: w.out }, order: 7.3, way: 'float k=fract(aR.x+t*(.22+.14*aR.y)),q=aR.z*6.283+k*5.+t*.4;float r=(.5+1.9*aR.w)*(1.+k*.9);p=vec3(.2+cos(q)*r,.1+k*6.,sin(q)*r*1.2);s=.20+.15*aR.w;a=uF*smoothstep(0.,.1,k)*smoothstep(1.,.6,k);col=mix(vec3(.62,.25,1.5),vec3(.1,.95,1.5),aR.y);', add: false, look: 'vec2 q=vP*1.5;float h=vQ*97.;float d=9.;for(int i=0;i<4;i++){vec2 a=floor(fract(vec2(h*1.7+float(i)*.37,h*2.3+float(i)*.61))*3.)-1.,b=floor(fract(vec2(h*3.1+float(i)*.53,h*4.7+float(i)*.29))*3.)-1.;a*=.62;b*=.62;vec2 e=b-a+1e-3;float u=clamp(dot(q-a,e)/dot(e,e),0.,1.);d=min(d,length(q-a-e*u));}float in_=smoothstep(.15,.05,d);al=clamp(in_+exp(-d*4.)*.5,0.,1.)*smoothstep(1.,.7,max(abs(vP.x),abs(vP.y)))*min(1.,vA2);vec3 c=mix(vC*.7,mix(vC,vec3(1.),.62),in_);' });
      w.motes(26, { way: 'float k=fract(aR.x+t*(.08+.06*aR.y));p=vec3(3.3+.7*aR.w+sin(t+aR.x*30.)*.15,.05+k*1.2,(aR.z-.5)*8.6);s=.03+.04*aR.y;a=smoothstep(0.,.15,k)*smoothstep(1.,.5,k)*.8;col=vec3(1.1,.6,2.6);' });
    },
    tick(w, t, dt) {
      const P = w.parts, L = w.look, br = sin(t * 1.1), open = w.ease('open', w.to.open || 0, w.v.slam ? 22 : 6, dt), cl = w.ease('clasp', w.to.clasp || 0, w.v.slam ? 20 : 11, dt), a = open * 2.55 + .018 + .012 * br + (w.v.rattle || 0), lit = w.out.value = w.ease('lit', w.to.lit || 0, 5, dt); w.lid.x = a; P.cover.q.copy(Q(Z, a)); P.cover.p.set(-3.55, .05, 0); P.spine.p.y = .03;
      for (let i = 0; i < 2; i++) { P['clasp' + i].q.copy(Q(Z, -cl * 2.5 - .02 * br)); P['clasp' + i].p.y = .05; }
      if (t > (w.dart || 0)) { w.dart = t + .8 + Math.random() * 2.2; w.go = [(Math.random() - .5) * .7, (Math.random() - .5) * .35]; } const gx = w.ease('gx', clamp(L.x * .17, -.7, .7) + (w.go?.[0] || 0) * (1 - open), 12, dt), gz = w.ease('gz', clamp(L.z * .12, -.4, .4) + (w.go?.[1] || 0) * (1 - open), 12, dt), wide = w.ease('wide', w.to.wide || 0, 10, dt); P.eye.q.copy(face(V(gx, 1, gz), V(0, .2, -1))); w.U.uEy.value.set(w.ease('slit', .34 - .16 * wide, 7, dt), .9);
      const bl = w.blink = Math.max(0, (w.blink || 0) - dt * 3.8); if (bl <= 0 && Math.random() < dt * .26) w.blink = 1; const c = Math.max(sin(bl * Math.PI), w.ease('shut', w.to.shut || 0, 14, dt)), o = .52 + .42 * wide - gz * .25; for (const k of ['eye', 'lidU', 'lidD']) P[k].s.setScalar(open > .45 ? .001 : 1); P.lidU.q.copy(Q(X, -o * (1 - c) + .10 * c)); P.lidD.q.copy(Q(X, (.50 + .34 * wide + gz * .2) * (1 - c) + .02 * c));
      w.flip += dt * (w.to.lit || 0) * 1.5; for (const [i, g] of w.pages.entries()) {
        const S = g.P; if (!g.fly) { const u = clamp(w.flip * 1.25 - i * .17) * (open > .5 ? 1 : 0), e = u * u * (3 - 2 * u), on = open > .05 || i === 0, th = Math.min(a - .06 - i * .012, e * (2.40 - i * .02) + (on ? .02 * (8 - i) * open : 0)); g.P.p0.p.set(-3.45, .02 - i * .004 - .10 * (1 - open), 0); S.p0.q.copy(Q(Z, Math.max(0, th))); const cu = sin(e * 3.14) * .55; for (let j = 1; j < 4; j++) S['p' + j].q.copy(Q(Z, -cu + .05 * sin(t * 3 + j + i) * open)); S.p0.s.setScalar(on ? 1 : .001); continue; }
        g.r = clamp(g.r + (lit > .25 ? dt * 1.6 : -dt * 1.2)); g.k = (g.k + dt * .30) % 1; if (g.r <= 0) { S.p0.s.setScalar(.001); continue; } const k = g.k, q = g.a + k * 6 + t * .5, r = .6 + k * 3.6, s = .20 * g.r * smooth(0, .12, k) * smooth(1, .85, k); S.p0.p.set(cos(q) * r, .2 + k * 6, sin(q) * r * 1.15 - k); S.p0.q.setFromEuler(E1.set(t * 1.3 + g.a, q, sin(t * 2 + g.a) * .8)); S.p0.s.setScalar(s); for (let j = 1; j < 4; j++) S['p' + j].q.copy(Q(Z, .35 * sin(t * 5 + j * 1.1 + g.a)));
      }
      w.light(0, V(.3, .9, 0), '#9a5cff', .25 + 2.2 * lit, .14); w.light(1, V(3.6, .2, 0), '#8a5cff', .35, .5); w.light(2, V(0, 3, 6), '#ffe0c0', .2, .04);
    },
    react(w, what) {
      if (what === 'hurt') return w.run('rattle', 1, q => { w.v.rattle = .10 * Math.abs(sin(q * 26)) * (1 - q); w.to.shut = q < .5 ? 1 : 0; }, () => { w.v.rattle = 0; w.to.shut = 0; });
      w.flip = 0; w.run('read', what === 'win' ? 5 : 3.4, q => { w.v.slam = q > .72; w.to.clasp = q > .05 && q < .84 ? 1 : 0; w.to.open = q > .13 && q < .74 ? 1 : 0; w.to.lit = q > .18 && q < .70 ? 1 : 0; w.to.wide = q < .14 || q > .86 ? 1 : 0; w.v.rattle = q > .80 && q < .90 ? .05 * Math.abs(sin(q * 90)) : 0; }, () => { w.to.clasp = w.to.open = w.to.lit = w.to.wide = 0; w.v.slam = false; w.v.rattle = 0; });
    },
  },
};
const E1 = new THREE.Euler(), S0 = V(), U1 = V(), U2 = V();
