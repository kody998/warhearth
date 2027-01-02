// The worlds themselves: what each one is made of, how it breathes, and what it does when something happens in the game. The tools are in deep.js.
import * as THREE from 'three';
import { V, spike, along } from './deep.js';
const GOLD = 0, BRASS = 1, STEEL = 2, IRON = 3, BONE = 4, SCALE = 5, HORN = 6, FLESH = 7, SKIN = 8, STONE = 9, BARK = 10, LEAF = 11, GLASS = 12, OBSID = 13, PEARL = 14, CLAY = 15;
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), turn = (a, x) => new THREE.Quaternion().setFromAxisAngle(a, x), toward = d => new THREE.Quaternion().setFromUnitVectors(X, d.clone().normalize()), sin = Math.sin, cos = Math.cos, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Up, held, and down again, over the time something takes.
const swell = (q, a = .2, b = .7) => smooth(0, a, q) * (1 - smooth(b, 1, q));
const GRID = [176, 122, 17.6, 12.2], MAT = { w: 16.4, d: 11 };
// Overlapping scales, the way roof tiles lie: along the body and around it.
const SCALES = `vec2 g=vec2(vU.x*SX,vU.y*SY);float e0=0.,lo=1.;vec2 q=vec2(0.);{float r=floor(g.x)-1.,y=g.y+mod(r,2.)*.5,j=floor(y+.5),u2=(g.x-r)/1.5,h=sqrt(max(1.-u2*u2,0.))*.66,dy=abs(y-j);if(dy<h&&u2<1.){q=vec2(u2,y-j);e0=min((h-dy)*3.,(1.-u2)*5.);}else{float s=min(dy-h,1.);r+=1.;y=g.y+mod(r,2.)*.5;j=floor(y+.5);u2=(g.x-r)/1.5;q=vec2(u2,y-j);e0=1.;lo=.28+.72*smoothstep(0.,.3,max(s,u2*.0));}}b=vec2((q.x-.45)*.55,-q.y*1.15);ao=lo*(.45+.55*smoothstep(0.,.35,e0));`;

// One leaf, folded along the middle.
function leafy() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, .32, .1, .26, .7, .12, .2, 1, .04, 0, .7, .12, -.2, .32, .1, -.26, .5, .03, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, -.1, .9, -.4, 0, .9, -.4, 0, 1, 0, 0, .9, .4, -.1, .9, .4, 0, 1, 0], 3)); g.setIndex([0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 6]); return g; }
export const WORLDS = {
  // ---- the last one to be earned: somebody lies on all this gold, and it isn't dead
  dragon: {
    air: [1.12,.86,.68], ...MAT, back: { at: [-2.5, .15], cut: [-7.85, -3.81, 2.85, 4.11], turn: -Math.PI / 2, k: 1.02 }, fog: '#140503', deep: [1.1, .42], ember: '#ff5a10', cast: ['dragon'], rim: { top: BRASS, wall: STONE, glow: '#ff7a24', carve: 'if(w<5.5){float r=floor(u*2.4),x=fract(u*2.4)-.5,y=(w-2.4)*.42,d=length(vec2(x*1.15,y*.9+abs(x)*.55));b=vec2(x*1.1,y*.5)*smoothstep(.62,.3,d);ao=mix(.3,1.05,smoothstep(.60,.44,d));e=smoothstep(.13,.02,abs(y+.05))*smoothstep(.16,.02,abs(x))*1.6;}' },
    ground: { pic: 'hoard', grid: GRID, lit: .78, take: 2.6, paint: 'vec2 k=floor(vU*vec2(420.,290.));float h=h21(k),f=h21(k+7.3);c+=a*step(.93,h)*pow(.5+.5*sin(uT*(.7+f)+f*40.+V.x*30.+V.z*24.),18.)*7.;' },
    coil: [[-5.6, 1.4, .98], [-7.0, 2.8, 1.02], [-6.2, 4.35, 1.05], [-3.2, 4.6, 1.1], [.8, 4.2, 1.12], [4.6, 4.5, 1.1], [7.2, 3.2, 1.05], [7.1, .2, 1.0], [7.3, -2.7, .92], [5.3, -4.4, .82], [1.6, -4.2, .7], [-1.9, -4.6, .56], [-4.9, -3.9, .4], [-6.8, -2.7, .25], [-7.0, -1.0, .1], [-6.2, .1, .03]],
    // The back of the head gets narrower, so that it slips into the neck instead of ending like a box.
    mend(g, h) { const p = g.attributes.position, k = g.attributes.aK; for (let i = 0; i < p.count; i++) { if (k.getY(i) || Math.round(k.getX(i)) !== SCALE) continue; const x = p.getX(i) * h.m, q = smooth(-1.1, -2.2, x) * .24; if (q <= 0) continue; p.setY(i, p.getY(i) * (1 - q) - .1 * q / h.m); p.setZ(i, p.getZ(i) * (1 - q)); } },
    make(w) {
      const P = this.coil, b = w.body = w.tubes({ pts: P.length, rings: w.s.low ? 130 : 200, seg: 18, cell: SCALE, skin: SCALES.replace('SX', '2.1').replace('SY', '15.') + 'float back=smoothstep(.2,.95,up);t*=mix(vec3(1.25,.95,.7),vec3(.62,.5,.55),back)*(.75+.5*q.x);t+=vec3(.5,.22,.02)*smoothstep(.12,.0,abs(q.y))*.35*back;' }); b.len[0] = along(P.map(p => [p[0], 0, p[1]]));
      w.studs(b, spike(6, 5, .9), { n: 46, cell: HORN, tint: '#c0a890', place: 'float r=c.w;p*=vec3(r*.55,r*.7,r*.55);p.y+=r*.86;' });
      w.motes(70, { u: { uGo: w.puff = { value: 0 } }, way: 'float k=fract(aR.x+t*(.05+.06*aR.y));vec2 b=(aR.zw-.5)*vec2(15.4,10.);p=vec3(b.x+sin(t*.9+aR.x*40.)*.5,-1.6+k*4.2,b.y+cos(t*.7+aR.y*40.)*.5);col=mix(vec3(2.6,.9,.14),vec3(1.9,.28,.04),k);s=.05+.06*aR.y;a=smoothstep(0.,.12,k)*smoothstep(1.,.55,k)*(.5+.5*sin(t*9.*aR.z+aR.w*40.));' });
      w.fire = { at: { value: V() }, dir: { value: V(0, 0, -1) }, on: { value: 0 }, t: { value: 0 } };
      w.motes(64, { u: { uAt: w.fire.at, uDi: w.fire.dir, uF: w.fire.on, uFt: w.fire.t }, order: 7.5, way: 'float k=fract(aR.x+uFt*(1.25+.35*aR.y));vec3 z=normalize(vec3(-uDi.z,0.,uDi.x)),j=vec3(aR.y,aR.z,aR.w)-.5;p=uAt+uDi*(k*9.5)+(z*j.x*3.4+vec3(0.,j.y*1.7+k*.8,0.))*k;s=.22+k*1.5;spin=aR.z*6.+t*2.*(aR.w-.5);a=uF*smoothstep(0.,.06,k)*pow(1.-k,1.3);col=mix(vec3(3.4,2.2,.8),vec3(2.2,.36,.04),smoothstep(.0,.55,k));', look: 'float n=fbm(vP*1.7+vec2(vQ*30.,-uT*2.2)),d=length(vP)+(.5-n)*.9;vec3 c=vC*smoothstep(.85,.1,d)*vA2*.55;' });
      const H = w.parts.head; H.s.setScalar(1.15); for (const k of ['jaw', 'eyeL', 'eyeR', 'lidL', 'lidR', 'tongue']) w.parts[k].up = 'head'; w.parts.tongue.up = 'jaw'; w.v.wake = 0; w.to.wake = 0; w.v.turn = 0; w.nap = 0;
    },
    tick(w, t, dt) {
      const P = this.coil, b = w.body, wake = w.ease('wake', w.to.wake, 2.2, dt), rear = w.ease('rear', w.to.rear || 0, 4.5, dt), br = sin(t * .95) * (1 - wake * .35), crawl = w.slid = (w.slid || 0) + dt * (.05 + .22 * (w.to.mine || 0) + 1.5 * (w.to.win || 0)); b.slide.value = crawl;
      P.forEach((p, i) => { const r = p[2] * (1 + .035 * sin(t * .95 - i * .55)), s = smooth(0, 3, i); b.at(i, 0, p[0] + sin(t * .35 + i) * .09 * s, -1.74 + r * .1 + sin(t * .5 + i * 1.3) * .06 + (i < 2 ? rear * .5 * (1 - i * .5) : 0), p[1] + cos(t * .31 + i * .9) * .09 * s, r); });
      // The head lies on the gold and breathes. Its eyes open when it's your turn, and follow what you play.
      const L = w.look, hx = -3.05, hz = .28, want = Math.atan2(-(L.z - hz), L.x - hx), home = .42, aim = w.to.aim ?? null, a = w.ease('turn', aim ?? home + clamp(want - home, -.32, .32) * wake, aim == null ? 1.6 : 5, dt), H = w.parts.head;
      H.p.set(hx + cos(a) * rear * .5, -1.05 + br * .05 + wake * .16 + rear * 1.25, hz - sin(a) * rear * .5); H.q.copy(turn(Y, a)).multiply(turn(Z, br * .012 + rear * .22 + wake * .03 - (w.v.jaw || 0) * .1)).multiply(turn(X, sin(t * .4) * .03 * wake));
      H.m.compose(H.p, H.q, H.s); const nk = V(-1.35, -.1, 0).applyMatrix4(H.m), nj = V(-3.1, -.35, 0).applyMatrix4(H.m); b.at(0, 0, nk.x, nk.y, nk.z, .88); b.P[1].x = mix(P[1][0], nj.x, .35); b.P[1].z = mix(P[1][1], nj.z, .35); // the neck goes where the head goes
      const J = w.ease('jaw', w.to.jaw || 0, 9, dt); w.parts.jaw.q.copy(turn(Z, -J * .62 - Math.max(0, br) * .02)); w.parts.tongue.q.copy(turn(Z, J * .2 + sin(t * 7) * .05 * J));
      const bl = w.blink = Math.max(0, (w.blink || 0) - dt * 5); if (wake > .5 && Math.random() < dt * .22) w.blink = 1; const open = clamp(wake * 1.15 - bl * 1.3), near = clamp(1 - w.U.uEy.value.x);
      for (const [n, s] of [['L', -1], ['R', 1]]) { const g = V(.5 + sin(t * .23) * .12, .72, s * .62 + clamp((L.z - hz) * .05, -.25, .25)); w.parts['eye' + n].q.copy(toward(g)); w.parts['lid' + n].q.copy(turn(X, s * (.8 - open * 2.1))); } w.U.uEy.value.x = w.ease('slit', .28 + .4 * (1 - wake) + .2 * rear, 3, dt); void near;
      const glow = wake * (.8 + .2 * sin(t * 2.3)), f = w.fire, on = f.on.value = w.ease('fire', w.to.fire || 0, 10, dt); f.t.value += dt * (on > .02 ? 1 : 0); const m = V(2.15, -.05, 0).applyMatrix4(H.m); f.at.value.copy(m); f.dir.value.set(cos(a), .1, -sin(a)).normalize();
      w.light(0, V(.5, .5, 0).applyMatrix4(H.m), '#ff8a2a', 1.3 * glow + on * 2, .6); w.light(1, m.clone().add(f.dir.value.clone().multiplyScalar(1.6)), '#ff6a18', on * 9 + .5 * Math.max(0, br) * (1 - wake), .22); w.light(2, V(sin(t * .3) * 6, -.6, cos(t * .23) * 3.5), '#ff9a3a', .5, .3); w.light(3, V(5, -.4, -3), '#7a4cff', .35, .2);
    },
    react(w, what, o) {
      if (what === 'turn') { w.to.mine = o.on ? 1 : 0; w.to.wake = o.on ? 1 : .0; if (o.on) w.ring(-3, .3, .5); }
      if (what === 'attack' || what === 'boss') { w.to.wake = 1; w.to.aim = what === 'attack' && o.dx != null ? Math.atan2(-o.dz, o.dx) : null; w.to.rear = 1; w.run('breath', what === 'boss' ? 2.1 : 1.7, (q, s) => { w.to.jaw = swell(q, .25, .8); w.to.fire = q > .26 && q < .74 ? 1 : 0; }, () => { w.to.rear = w.to.jaw = w.to.fire = 0; w.to.aim = null; if (!w.to.mine) w.to.wake = 0; }); }
      if (what === 'hurt' || what === 'death') { w.to.wake = 1; w.run('growl', 1.2, q => { w.to.jaw = .4 * swell(q, .15, .5); w.to.rear = .25 * swell(q); }, () => { w.to.jaw = w.to.rear = 0; if (!w.to.mine) w.to.wake = 0; }); }
      if (what === 'win') { w.to.win = 1; w.to.wake = w.to.mine = 1; this.react(w, 'boss', {}); }
    },
  },
  // ---- a ship lies on the sea floor, and so does the reason
  kraken: {
    // Plum-colored skin that goes blotchy and pale, as an octopus does.
    paint: 'if(k==7){float f=fbm(vO.xz*2.+vP.xz*1.3),h=smoothstep(.35,.7,f);t=min(t,vec3(1.1))*mix(vec3(2.1,.14,.42),vec3(2.9,.50,.52),h);}', air: [.60,.98,.95], ...MAT, back: { at: [-2.7, .1], cut: [-8.58, -4.24, 3.18, 4.44], turn: -Math.PI / 2, k: .92 }, fog: '#04252c', deep: [.9, .4], cast: ['kraken'], rim: { top: BRASS, wall: STONE, glow: '#3fe8d0', carve: 'if(w<5.5){float x=fract(u*1.7+w*.16)-.5;b=vec2(x*1.5,(w-2.4)*.16);ao=mix(.3,1.05,smoothstep(.5,.34,abs(x)));float v=fbm(vec2(u*2.,w*.8));ao*=.7+.6*v;e=smoothstep(.07,.0,abs(x))*.5;}' },
    ground: { pic: 'drowned', grid: GRID, lit: 1, take: 2.4, bend: 'u+=vec2(sin(vL.z*2.3+uT*1.1),cos(vL.x*2.1+uT*.9))*.0016;', paint: 'vec2 q=vL.xz*.85+vec2(uT*.1,-uT*.07);float w1=vn(q+vn(q*1.7+uT*.3)*1.4),w2=vn(q*1.31+5.+vn(q*2.1-uT*.27)*1.3);float ca=pow(1.-abs(w1-w2),14.);c+=a*ca*vec3(.9,1.8,1.6)*1.1;' },
    make(w) {
      w.U.uE0.value.set('#ffe9a0').multiplyScalar(1.8); w.U.uE1.value.set('#16c8a0').multiplyScalar(1.3); w.n = 8; w.np = 10;
      w.arms = w.tubes({ n: 8, pts: 10, rings: w.s.low ? 46 : 64, seg: 16, cell: FLESH, shape: 'w+=s*4.5+sin(uT*.7+aI*2.)*.9;r*=1.+.03*sin(s*uLen[k]*9.);', skin: 'float m=fbm(vec2(vU.x*2.3,vU.y*9.)+vI*7.);t=mix(vec3(2.1,.14,.42),vec3(2.9,.50,.52),smoothstep(.35,.7,m))*(.75+.4*m);float z=abs(vU.y-.75);if(z<.135){k=8.;t=vec3(.95,.72,.8);float sx=vU.x*(4.2+vS*5.),row=step(.75,vU.y);vec2 q=vec2(fract(sx+row*.5)-.5,(fract((vU.y-.615)/.135)-.5))*vec2(1.,1.05);float d=length(q);b=q*(d<.36?-2.4*smoothstep(.36,.1,d)+1.2:1.6*smoothstep(.5,.36,d));ao=mix(.45,1.05,smoothstep(.5,.4,d))*mix(.35,1.,smoothstep(.02,.2,d));}ao*=.8+.2*smoothstep(.135,.17,z);' });
      w.arms.len.fill(9); w.motes(46, { way: 'float k=fract(aR.x+t*(.08+.1*aR.y));vec2 b=(aR.zw-.5)*vec2(15.4,10.);p=vec3(b.x+sin(t*2.+aR.x*40.)*.1,-2.7+k*2.65,b.y+cos(t*1.7+aR.y*40.)*.1);s=.035+.09*aR.y*aR.y;a=smoothstep(0.,.1,k)*smoothstep(1.,.94,k);col=vec3(.5,1.,.95);', look: 'float d=length(vP);vec3 c=vC*(smoothstep(.12,.0,abs(d-.8))*.7+smoothstep(.35,.0,length(vP-vec2(-.35,.4)))*.9)*vA2;' });
      w.blast = { at: { value: V() }, t: { value: 9 } }; w.motes(40, { u: { uAt: w.blast.at, uBt: w.blast.t }, order: 7.5, way: 'float an=aR.x*6.283,k=uBt*(1.+aR.w*.5);p=uAt+vec3(cos(an)*k*(2.+3.*aR.y),k*(4.+6.*aR.z)-k*k*9.,sin(an)*k*(2.+3.*aR.y));s=.07+.1*aR.w;a=.5*smoothstep(1.1,.3,k)*step(p.y,9.);col=vec3(.5,1.1,1.05);' });
      const H = w.parts.head; H.s.setScalar(1.2); for (const k of ['mantle', 'eyeL', 'eyeR', 'lidL', 'lidR']) w.parts[k].up = 'head'; w.v.wake = .0; w.fl = [...Array(7)].map((_, i) => ({ a: i * .9, r: 1.5 + (i % 4) * .75, h: -1.5 + (i % 3) * .42, v: .32 + (i % 5) * .05 }));
    },
    tick(w, t, dt) {
      const wake = w.ease('wake', w.to.wake || 0, 1.8, dt), H = w.parts.head, L = w.look, fear = w.ease('fear', w.to.fear || 0, 6, dt), br = sin(t * .8), yaw = w.ease('yaw', -.12 + clamp((L.z) * -.05, -.25, .25) * wake, 1.2, dt); H.p.set(-3.35, -1.78 + br * .05 + wake * .22 - fear * .3, .1); H.q.copy(turn(Y, yaw)).multiply(turn(Z, .06 + br * .012)); w.parts.mantle.s.set(1 + br * .03, 1 + br * .07 - fear * .12, 1 + br * .05 - fear * .1);
      const bl = w.blink = Math.max(0, (w.blink || 0) - dt * 4); if (wake > .5 && Math.random() < dt * .18) w.blink = 1; const open = clamp(wake * 1.1 + .12 - bl * 1.3); for (const [n, s] of [['L', -1], ['R', 1]]) { w.parts['eye' + n].q.copy(toward(V(.35 + sin(t * .3) * .1 + clamp(L.x * .03, -.15, .25), .95, s * .42 + clamp(L.z * .05, -.2, .2)))).multiply(turn(X, 1.57)); w.parts['lid' + n].q.copy(turn(X, s * (.35 - open * 1.9))); } w.U.uEy.value.x = w.ease('slit', .5 - .22 * wake + fear * .5, 3, dt);
      const A = w.arms, N = 10, cs = cos(yaw), sn = sin(yaw);
      for (let i = 0; i < 8; i++) {
        const a0 = -2.25 + 4.5 * i / 7, up = w.rise?.[i] || 0, D = w.goTo || V(0, 0, -1), len = 8.3 - Math.abs(i - 3.5) * .55, curl = (i % 2 ? 1 : -1) * (1.1 + .5 * sin(i * 2.3)) + (i - 3.5) * .28; let x = -2.55 + cos(a0) * 1.05 * 1.15 * cs, z = .1 + sin(a0) * 1.1, y = -2.1, an = a0 + yaw * .2; const bx = x, bz = z, st = len / 9 * (1 - fear * .45);
        const R2 = .5 * (1 - .06 * Math.abs(i - 3.5)), ux = D.x + (i % 2 ? .28 : -.28), uz = D.z, ul = Math.hypot(ux, uz) || 1, w1 = w.slam || 0;
        for (let j = 0; j < N; j++) {
          const s = j / 9, r = R2 * (1 - s) ** .75 + .035; let px = clamp(x, -7.75, 7.75), pz = clamp(z, -5.05, 5.05), py = y + .3 * s + .22 * sin(t * .8 + i - s * 4) * s + r * .3; an += (curl * s * .62 + .2 * sin(t * (.55 + .2 * w.v.wake) + i * 1.7 - s * 3.4)) * .42 * (.3 + s); x += cos(an) * st; z += sin(an) * st;
          if (up > .001) { const h = Math.sin(Math.min(1, s * 1.25) * 1.5708) * 4.6, reach = mix(s * s * 2.2, s * 7.2, w1), hi = mix(h + .5 * sin(t * 3 + i) * s, sin(s * 3.05) * 2.7 + .18 - s * .1, w1), e = up * smooth(0, .22, s); px = mix(px, clamp(bx + 1.4, -3, 7) + ux / ul * reach + (i - 3.5) * .5 * (1 - w1 * .4), e); pz = mix(pz, mix(bz, -2.4, .7) + uz / ul * reach, e); py = mix(py, -1.9 + hi * (1 + s * .0) + (1 - w1) * .4 * s, e); }
          A.at(j, i, px, py, pz, r * (1 + up * .12)); } A.up[i].set(up * .9, 1 - up * .75, 0).normalize();
      }
      w.fl.forEach((f, i) => { f.a += dt * f.v * (1 + 5 * fear); const c = cos(f.a), s = sin(f.a), F = w.parts['fish' + i], rx = f.r * 1.45 + fear * 2; F.p.set(3.1 + c * rx, f.h + sin(t + i) * .12, -.6 + s * f.r); F.q.copy(turn(Y, -Math.atan2(c * f.r, -s * rx) + sin(t * 9 + i * 2) * .22)); });
      w.light(0, V(-2.9, -.4, .1), '#25e0b8', .5 + 1.6 * wake, .35); w.light(1, V(3.6, -.9, .6), '#2a8cff', .55, .2); w.light(2, V(1.2, -1.4, 2), '#ffd070', .7 + .2 * sin(t * 1.7), .6); w.blast.t.value += dt;
    },
    react(w, what, o) {
      const arms = (l, dur, slam) => { w.rise ||= new Float32Array(8); w.run('arms', dur, q => { const u = smooth(0, .26, q) * (1 - smooth(.72, 1, q)); for (let i = 0; i < 8; i++) w.rise[i] = l.includes(i) ? u : w.rise[i] * .9; w.slam = slam ? smooth(.36, .47, q) * (1 - smooth(.68, .8, q)) : 0; if (slam && q > .46 && !w.hit) { w.hit = true; const D = w.goTo, x = clamp(D.x * 5, -5, 5); w.blast.at.value.set(x, .1, -5.4); w.blast.t.value = 0; w.ring(x, -5, 1, .9); } }, () => { w.rise.fill(0); w.slam = 0; w.hit = false; }); };
      if (what === 'turn') { w.to.mine = w.to.wake = o.on ? 1 : 0; if (o.on) w.ring(-3, 0, .6, 1.6); }
      if (what === 'attack') { w.goTo = V(o.dx ?? 0, 0, o.dz ?? -1).normalize(); arms([2, 3], 1.9, true); }
      if (what === 'boss' || what === 'win') { w.goTo = V(0, 0, -1); w.to.wake = 1; arms(what === 'win' ? [0, 1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5], what === 'win' ? 5 : 2.8, false); w.blast.at.value.set(-1, -.2, -1.5); w.blast.t.value = 0; w.ring(-2, 0, 1, 1.6, 9); }
      if (what === 'hurt' || what === 'death') w.run('fear', what === 'hurt' ? 1.3 : .8, q => { w.to.fear = swell(q, .08, .3) * (what === 'hurt' ? 1 : .5); }, () => { w.to.fear = 0; });
      if (what === 'heal') w.ring(o.x ?? 0, o.z ?? 0, .6);
    },
  },

  // ---- the works of a clock as big as a table. The hands tell the right time.
  clockwork: {
    air: [1.08,.96,.82], ...MAT, back: { at: [-5, 0], cut: [-8.8, -5.26, -1.11, 5.26], k: 1.04 }, fog: '#1a0f08', deep: [2.2, .4], cast: ['clockwork'], ember: '#ff3018', rim: { top: GOLD, wall: BRASS, glow: '#ffc060', carve: 'if(w<5.5){float x=fract(u*1.15)-.5,y=(w-2.4)*.3,d=length(vec2(x*1.4,y));b=d<.2?vec2(x,y)*4.:vec2(0.);ao=d<.2?1.1:mix(.45,.85,smoothstep(.2,.3,d));float g2=step(.42,abs(fract(u*9.2)-.5))*step(3.5,w);ao*=1.-.5*g2;e=smoothstep(.06,.0,d)*1.2;}', stone: 'float bx=fract(u*.42);vec2 rv=vec2(fract(u*1.26)-.5,fract(vL.y*1.4)-.5);ao=(.35+.65*smoothstep(.0,.02,bx))*(1.5+.7*fbm(vec2(u*.9,vL.y*6.)));float d=length(rv*vec2(.8,.72));if(d<.1){b=rv*7.;ao=1.1;}' },
    ground: { pic: 'clockwork', grid: GRID, lit: 1.35, take: 3 },
    make(w) {
      w.gears = w.crews[0].head.train.map(([n, by, a], i) => ({ n, by, a, p: w.parts['g' + i], th: 0 })); w.spin = 0; w.beat = 0;
      w.steam = { on: { value: 0 } }; w.motes(42, { u: { uSt: w.steam.on }, order: -.3, way: 'float c6=floor(aR.x*6.),k=fract(aR.y+t*(.35+.2*aR.z));float px=c6<3.?-7.3+c6*1.4:4.+(c6-3.)*1.4;p=vec3(px+(aR.z-.5)*.5*(.2+k)+sin(k*5.+aR.w*9.)*.2*k,-1.5+k*(2.2+2.*uSt),4.65+(aR.w-.5)*.5*(.2+k));if(c6>=3.)p.z=4.6+(aR.w-.5)*.5*k;s=.14+.5*k;spin=aR.w*6.;a=(.07+.3*uSt)*smoothstep(0.,.1,k)*(1.-k);col=vec3(1.,.86,.72)*.6;', look: 'float n=fbm(vP*1.5+vQ*20.),d=length(vP)+(.5-n)*.7;vec3 c=vC*smoothstep(.9,.2,d)*vA2*.5;' });
      w.zap = { at: { value: V() }, t: { value: 9 }, n: { value: 1 } }; w.motes(56, { u: { uAt: w.zap.at, uBt: w.zap.t, uDi: w.zap.dir = { value: V() } }, order: 7.5, way: 'float an=aR.x*6.283,k=uBt*(.8+aR.w*.6);vec3 v=vec3(cos(an),0.,sin(an))*(1.5+4.*aR.y)+uDi*(3.+5.*aR.w);p=uAt+v*k+vec3(0.,(2.+5.*aR.z)*k-7.*k*k,0.);s=.05+.05*aR.w;a=smoothstep(1.,.2,k);col=mix(vec3(3.,1.9,.7),vec3(2.2,.5,.06),k);' });
      w.v.rate = 1;
    },
    tick(w, t, dt) {
      const rate = w.ease('rate', w.to.rate ?? (1 + (w.to.mine || 0) * 1.1), 3.2, dt), G = w.gears; w.clock = (w.clock || 0) + dt * (rate > 3 || rate < 0 ? 0 : .9 + .5 * rate); const b = Math.floor(w.clock * 2), f = w.clock * 2 - b; w.spin += dt * (Math.abs(rate) > 3 || rate < 0 ? rate * .28 : 0); const step = (b + smooth(0, .34, f) * 1.0 + (f < .5 ? sin(f * 28) * .09 * (1 - f * 2) : 0)) * (Math.PI / 40), base = step + w.spin;
      G.forEach((g, i) => { if (!i) g.th = base; else { const d = G[g.by]; g.th = g.a + Math.PI - Math.PI / g.n + (g.a - d.th) * d.n / g.n; } g.p.q.copy(turn(Y, g.th)); });
      const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60, h = d.getHours() % 12 + m / 60, wild = w.ease('wild', w.to.wild || 0, 2.4, dt); w.fling = (w.fling || 0) + dt * wild * 9; if (wild < .02) w.fling *= .9; w.parts.minute.q.copy(turn(Y, Math.PI / 2 - m / 60 * 6.28318 - w.fling)); w.parts.hour.q.copy(turn(Y, Math.PI / 2 - h / 12 * 6.28318 - w.fling * .4));
      w.parts.balance.q.copy(turn(Y, sin(t * 3.1 * (1 + .6 * (w.to.mine || 0))) * 2.1)); const hit = w.v.strike = Math.max(0, (w.v.strike || 0) - dt * 2.4); w.parts.hammer.q.copy(turn(Y, hit > .0 ? sin(Math.min(1, hit * 1.6) * 3.14) * .5 : 0)); w.parts.bell.q.copy(turn(Z, sin(t * 26) * .05 * hit)); w.parts.bell.s.setScalar(1 + sin(t * 40) * .012 * hit);
      for (let i = 0; i < 6; i++) w.parts['rod' + i].p.y = -2.3 + .34 * sin(base * 20 + i * 1.7) * clamp(.4 + Math.abs(rate) * .25, 0, 1);
      w.steam.on.value = w.ease('steam', w.to.steam || 0, 4, dt); w.zap.t.value += dt; w.light(0, V(-5, -1, 0), '#ffb050', .5 + .5 * (w.to.mine || 0) + hit * 2.4, .35); w.light(1, V(5.4, -1.6, 3.9), '#ff6a20', .8 + .35 * sin(t * 7) * sin(t * 4.3) + w.steam.on.value * 2, .5); w.light(2, V(-5.9, -1.6, 3.9), '#ff6a20', .8 + .3 * sin(t * 6.1) * sin(t * 3.7) + w.steam.on.value * 2, .5); w.light(3, V(4.6, -.6, -.4), '#ffd9a0', .9, .16);
    },
    react(w, what, o) {
      const spark = (x, z, dx = 0, dz = 0) => { w.zap.at.value.set(x, -.9, z); w.zap.dir.value.set(dx, 0, dz); w.zap.t.value = 0; }, strike = n => w.run('strike', .62 * n, (q, s) => { const k = Math.floor(s / .62); if (k !== w.struck) { w.struck = k; w.v.strike = 1; w.ring(-.9, -3.5, .9, 1.2, 7); } }, () => { w.struck = null; });
      if (what === 'turn') { w.to.mine = o.on ? 1 : 0; if (o.on) strike(1); }
      if (what === 'attack') { spark(-.5, -2.2, o.dx ?? 0, o.dz ?? -1); w.run('race', 1.7, q => { w.to.rate = q < .75 ? 16 : 2; w.to.steam = swell(q, .1, .6); }, () => { w.to.rate = null; w.to.steam = 0; }); }
      if (what === 'boss') { strike(3); w.run('race', 2.3, q => { w.to.rate = q < .7 ? 10 : 2; w.to.wild = q < .6 ? 1 : 0; w.to.steam = swell(q); }, () => { w.to.rate = null; w.to.steam = w.to.wild = 0; }); }
      if (what === 'hurt') { spark(o.x ?? 0, o.z ?? -2); w.run('race', 1.1, q => { w.to.rate = q < .5 ? -6 : .2; }, () => { w.to.rate = null; }); } if (what === 'death') { spark(o.x ?? 2, o.z ?? 0); }
      if (what === 'win') { strike(8); w.to.rate = 14; w.to.wild = 1; w.to.steam = 1; }
    },
  },

  // ---- the oldest tree there is. It listens.
  grove: {
    air: [.86,1.05,.74], ...MAT, back: { at: [-3.45, .25], cut: [-7.88, -5.76, 0.98, 6.1], k: .9 }, fog: '#060d06', deep: [1.5, .42], ember: '#ffd070', cast: ['grove'], rim: { top: BARK, wall: BARK, glow: '#a8ff5a', carve: 'if(w<5.5){float r1=fbm(vec2(u*1.2,w*.9)),x=sin(u*3.2+w*1.3+r1*5.);b=vec2(x*.5,cos(w*2.2+u*.7)*.7);ao=(.45+.7*r1)*(.75+.35*x);e=smoothstep(.78,.9,fbm(vec2(u*2.3,w*.5+9.)))*1.5;}', stone: 'float rn=fbm(vec2(u*2.6,vL.y*.55)),rb=abs(sin(u*5.+rn*7.));b=vec2(cos(u*5.+rn*7.)*.7,0.);ao=(.3+.7*rb)*(.5+.8*rn);' },
    ground: { pic: 'grove', grid: GRID, lit: .95, take: 2.6, paint: 'vec2 q=(vL.xz-vec2(3.6,.5))/vec2(2.25,1.6);float pd=length(q);if(pd<1.05){float n=fbm(vL.xz*1.6+vec2(uT*.1,sin(uT*.2)))+.5*vn(vL.xz*5.-uT*.5);float rg=.5+.5*sin(pd*16.-uT*1.6);c+=vec3(.02,.5,.42)*smoothstep(1.05,.6,pd)*(.25+.9*pow(n,2.))+vec3(.1,.7,.6)*pow(rg,10.)*.12*smoothstep(1.,.5,pd);}' },
    make(w) {
      w.U.uE0.value.set('#c8ff5a').multiplyScalar(1.5); w.U.uE1.value.set('#2a8a14').multiplyScalar(.9); w.U.uEy.value.y = 0; w.arms = w.tubes({ n: 7, pts: 9, rings: w.s.low ? 44 : 60, seg: 10, cell: BARK, tint: '#e8d8b8', shape: 'r*=1.+.16*sin(w*3.+s*26.+aI)+.1*sin(s*60.+w);', skin: 'float n=fbm(vec2(vU.x*1.6,vU.y*11.)+vI*5.),g1=abs(fract(vU.y*7.+n*1.3)-.5);ao=(.4+1.1*n)*(.45+1.1*g1);b=vec2(0.,(fract(vU.y*7.+n*1.3)-.5)*1.3);t=mix(t,vec3(.6,1.2,.35),smoothstep(.55,.75,fbm(vec2(vU.x*.9,vU.y*3.)+vI))*step(0.,up));' }); w.arms.len.fill(8);
      const lf = leafy(); w.mine(lf); w.studs(w.arms, lf, { n: w.s.low ? 70 : 126, on: 7, both: true, cell: LEAF, tint: '#d8ffb0', place: 'float h=fract(aS*71.3+aI*.37),q0=h*6.283+aS*40.,z0=.34+.3*fract(h*9.);z0*=smoothstep(.02,.12,c.w*3.)*smoothstep(0.,.1,s);p=vec3(p.x*cos(q0)-p.z*sin(q0),p.y,p.x*sin(q0)+p.z*cos(q0))*z0;p.y+=c.w*.8+.05*sin(uT*1.4+aS*50.)*z0;' });
      w.motes(54, { way: 'vec2 b=(aR.xy-.5)*vec2(15.,9.6);p=vec3(b.x+sin(t*.4+aR.z*30.)*1.1,-1.5+aR.z*1.7+sin(t*.7+aR.x*20.)*.35,b.y+cos(t*.33+aR.w*30.)*1.);s=.07+.05*aR.w;a=pow(.5+.5*sin(t*(1.1+aR.w*1.4)+aR.x*50.),3.);col=mix(vec3(1.5,1.6,.35),vec3(.5,1.7,.9),step(.7,aR.z));' });
      w.petal = { value: 0 }; w.motes(44, { u: { uPe: w.petal }, order: 7.4, add: false, way: 'float k=fract(aR.x+t*(.1+.07*aR.y));vec2 b=(aR.zw-.5)*vec2(15.,10.);p=vec3(b.x+sin(t+aR.x*30.)*.7,2.6-k*3.6,b.y+cos(t*.8+aR.y*30.)*.6);s=.1+.07*aR.w;spin=t*(1.+aR.z*2.)+aR.x*9.;a=uPe*smoothstep(0.,.1,k)*smoothstep(1.,.85,k);col=mix(vec3(1.,.62,.74),vec3(1.,.9,.86),aR.y);', look: 'float d=length(vec2(vP.x*1.7,vP.y+vP.x*vP.x*.4));vec3 c=vC*(.7+.4*vP.y);al=smoothstep(.95,.8,d)*vA2;' });
      const F = w.parts.face; F.s.setScalar(1.22); for (const k of ['jaw', 'eyeL', 'eyeR', 'lidL', 'lidR', 'crownL', 'crownR', 'bloom']) w.parts[k].up = 'face'; w.v.wake = 0;
    },
    lines: [[[-8.4, -3.6], [-6.4, -4.4], [-3.6, -4.0], [-1.0, -4.5], [1.6, -3.9]], [[-8.4, 4.0], [-6.2, 4.5], [-3.5, 4.1], [-.8, 4.5], [1.9, 4.0]], [[8.4, -4.2], [6.4, -3.6], [4.2, -4.3], [2.2, -3.6], [.6, -4.0]], [[8.4, 4.3], [6.6, 4.0], [4.6, 4.5], [2.6, 3.9], [.9, 3.6]], [[8.4, -.6], [7.3, -1.6], [6.6, -2.7], [5.0, -2.5], [4.0, -3.0]], [[-.9, -5.6], [-.4, -4.2], [.7, -3.1], [.3, -1.9], [1.1, -1.0]], [[8.4, 1.6], [7.2, 2.3], [6.9, 3.2], [5.4, 3.0], [4.3, 3.5]]],
    tick(w, t, dt) {
      const wake = w.ease('wake', w.to.wake || 0, 1.5, dt), F = w.parts.face, L = w.look, br = sin(t * .6), J = w.ease('jaw', w.to.jaw || 0, 5, dt); F.p.set(-3.45, -1.5 + br * .035 + wake * .14, .0); F.q.copy(turn(X, .34 + br * .01)).multiply(turn(Z, sin(t * .23) * .03 + clamp(L.x * -.006, -.05, .05) * wake)); w.parts.jaw.q.copy(turn(X, -J * .3 - Math.max(0, br) * .025));
      const bl = w.blink = Math.max(0, (w.blink || 0) - dt * 2.6); if (wake > .5 && Math.random() < dt * .16) w.blink = 1; const open = clamp(wake * 1.15 - bl * 1.25); for (const [n, s] of [['L', 1], ['R', -1]]) { w.parts['eye' + n].q.copy(toward(V(clamp((L.x + 3.4) * .05, -.3, .42), 1, clamp(L.z * .07, -.3, .35) + .05))); w.parts['lid' + n].q.copy(turn(X, 1.25 - open * .92)); w.parts['crown' + n].q.copy(turn(Y, s * (sin(t * .5 + s) * .05 + .1 * J))).multiply(turn(Z, sin(t * .43 + s * 2) * .04)); } w.U.uEy.value.x = .5;
      const bloom = w.ease('bloom', w.to.bloom ?? .42 + .2 * wake, 2.2, dt); w.parts.bloom.s.setScalar(.72 + .36 * bloom); w.ember.value.set('#ffb8c8').multiplyScalar(bloom * .9); w.petal.value = w.ease('petal', w.to.petal || 0, 1.5, dt);
      const g = w.ease('grow', w.to.grow ?? .74 + .26 * (w.to.mine || 0), 1.1, dt), lift = w.lift || 0, D = w.goTo || V(0, 0, -1);
      this.lines.forEach((l, i) => { const act = lift && (i === 0 || i === 2 || i === 5), n = l.length - 1; for (let j = 0; j < 9; j++) { const s = j / 8, q = s * n * g, k = Math.min(n - 1, Math.floor(q)), f = q - k, a = l[k], b = l[k + 1], r = (.34 - .03 * i % .1) * (1 - s) ** .7 + .03; let x = mix(a[0], b[0], f) + sin(t * .5 + i * 2 - s * 4) * .22 * s, z = mix(a[1], b[1], f) + cos(t * .44 + i - s * 5) * .22 * s, y = -1.72 + .25 * sin(s * 7 + i) + .12 * sin(t * .6 + i + s * 3); if (act) { const e = lift * smooth(.15, .5, s), sx = i === 5 ? 0 : i ? 3.4 : -3.4; x = mix(x, sx + D.x * s * 3 + sin(s * 5 + i) * .4, e); z = mix(z, -3.7 - s * 3.4, e); y = mix(y, -1.4 + sin(Math.min(1, s * 1.05) * 2.7) * 3.1, e); } w.arms.at(j, i, x, y, z, r); } w.arms.up[i].set(0, 1, act ? lift * .7 : .0).normalize(); });
      w.light(0, V(3.6, -1.4, .5), '#22ffc8', 1.1 + .3 * sin(t * .9), .22); w.light(1, V(-3.4, -.2, .2), '#b8ff50', 1.5 * wake + .25, .4); w.light(2, V(sin(t * .31) * 6, -.7, cos(t * .27) * 3.6), '#ffe07a', .5, .5); w.light(3, V(-3.4, .2, -2), '#ff9ac0', bloom * .8 * (w.to.petal || 0) + .1, .3);
    },
    react(w, what, o) {
      if (what === 'turn') { w.to.mine = w.to.wake = o.on ? 1 : 0; }
      if (what === 'attack') { w.goTo = V(o.dx ?? 0, 0, o.dz ?? -1); w.to.wake = 1; w.run('roots', 1.8, q => { w.lift = swell(q, .22, .68); w.to.jaw = swell(q, .2, .6); if (q > .2 && !w.hit) { w.hit = true; w.ring(0, -4, .9, 1, 6); } }, () => { w.lift = 0; w.hit = false; w.to.jaw = 0; if (!w.to.mine) w.to.wake = 0; }); }
      if (what === 'boss' || what === 'heal' || what === 'win') { w.to.wake = 1; w.run('spring', what === 'heal' ? 3.2 : what === 'win' ? 12 : 5, q => { const k = swell(q, .12, .7); w.to.bloom = .5 + k; w.to.petal = k; w.to.jaw = what === 'heal' ? 0 : .7 * swell(q, .06, .25); w.to.grow = 1; }, () => { w.to.bloom = w.to.grow = null; w.to.petal = w.to.jaw = 0; if (!w.to.mine) w.to.wake = 0; }); w.ring(-3.4, 0, .9, 1.8, 9); }
      if (what === 'hurt' || what === 'death') { w.to.wake = 1; w.run('pain', 1.3, q => { w.to.jaw = swell(q, .1, .4); w.to.bloom = .1; w.to.grow = .5; }, () => { w.to.jaw = 0; w.to.bloom = w.to.grow = null; if (!w.to.mine) w.to.wake = 0; }); }
    },
  },

  // ---- graves nobody closed
  boneyard: {
    air: [.72,1.02,.84], ...MAT, back: { at: [-3.3, .1], cut: [-6.73, -4.52, 0.13, 4.72], k: 1.2, make(w) { w.hands = [['L', -5.2, 3.2, 1.2], ['R', -1.5, 3.1, 1.9]]; } }, fog: '#050b0a', deep: [1.6, .45], cast: ['boneyard'], rim: { top: BONE, wall: STONE, glow: '#38ff9a', carve: 'if(w<5.5){float x=fract(u*1.5)-.5,y=(w-2.4)*.34,d=length(vec2(x*1.25,y));b=vec2(x*1.9,y*1.2)*smoothstep(.55,.2,d);ao=mix(.16,1.02,smoothstep(.56,.4,d))*(.75+.4*fbm(vec2(u*4.,w)));e=smoothstep(.5,.49,abs(x))*0.+smoothstep(.07,.0,abs(abs(x)-.5))*1.1;}' },
    ground: { pic: 'boneyard', grid: GRID, lit: 1, take: 3 },
    make(w) {
      const S = w.parts.skull; S.s.setScalar(1.3); w.parts.jaw.up = 'skull'; w.hands = [['L', 3.2, -3.1, .15], ['R', 4.25, 2.7, -.2]]; for (const [h] of w.hands) { w.parts['palm' + h].s.setScalar(1.45); for (let i = 0; i < 4; i++) { w.parts[`f${h}${i}a`].up = 'palm' + h; w.parts[`f${h}${i}b`].up = `f${h}${i}a`; } }
      w.mist(-1.75, '#3f5f58', .5, .3); w.fog2 = w.mist(-.75, '#4d6f66', .26, .22, -.7);
      w.soul = { l: { value: V() }, r: { value: V() }, on: { value: 0 } }; w.motes(44, { u: { uA: w.soul.l, uBe: w.soul.r, uF: w.soul.on }, order: -.6, way: 'float k=fract(aR.x+t*(.7+.5*aR.y));vec3 o=aR.w>.5?uA:uBe;p=o+vec3((aR.y-.5)*.42*(1.-k*.5)+sin(t*3.+aR.z*20.)*.06*k,k*1.05,(aR.z-.5)*.32-k*.35);s=.2*(1.-k*.55);a=.34*uF*smoothstep(0.,.12,k)*(1.-k);col=mix(vec3(.35,1.9,.9),vec3(.05,1.1,.45),k);', look: 'float n=vn(vP*2.+vec2(vQ*20.,-uT*3.)),d=length(vP)+(.5-n)*.6;vec3 c=vC*smoothstep(.95,.1,d)*vA2*.6;' });
      w.motes(26, { way: 'vec2 b=(aR.xy-.5)*vec2(14.,9.);p=vec3(b.x+sin(t*.3+aR.z*30.)*1.5,-1.3+aR.z*1.4+sin(t*.6+aR.x*20.)*.3,b.y+cos(t*.27+aR.w*30.)*1.3);s=.1+.1*aR.w;a=.35+.35*sin(t*(1.+aR.w)+aR.x*50.);col=vec3(.12,1.15,.62);' });
      w.ghost = { at: { value: V() }, t: { value: 9 } }; w.motes(48, { u: { uAt: w.ghost.at, uBt: w.ghost.t }, order: 7.5, way: 'float k=uBt*(.55+.25*aR.y)-aR.x*.35,an=aR.z*6.283+k*5.;float r=(.25+.75*k)*(.4+aR.w*.7);p=uAt+vec3(cos(an)*r,k*4.6,sin(an)*r);s=.24+.5*k;a=k<0.?0.:smoothstep(0.,.12,k)*smoothstep(1.,.35,k);col=mix(vec3(.5,2.,1.2),vec3(.1,.8,.55),k);', look: 'float n=fbm(vP*1.4+vec2(vQ*20.,-uT*1.6)),d=length(vP)+(.5-n)*.9;vec3 c=vC*smoothstep(.95,.1,d)*vA2*.4;' }); w.v.wake = 0;
    },
    tick(w, t, dt) {
      const wake = w.ease('wake', w.to.wake || 0, 1.6, dt), S = w.parts.skull, L = w.look, J = w.ease('jaw', w.to.jaw || 0, 14, dt), rise = w.ease('rise', w.to.rise || 0, 4, dt); S.p.set(-3.3, -2.05 + .55 * wake + sin(t * .9) * .03 + rise * .8, .05); S.q.copy(turn(X, .34 - .1 * wake - rise * .1)).multiply(turn(Y, clamp((L.x + 3.3) * .035, -.28, .32) * wake)).multiply(turn(Z, sin(t * .31) * .04)); S.m.compose(S.p, S.q, S.s);
      w.parts.jaw.q.copy(turn(X, -.05 - J * .5 - (wake > .4 ? .03 * Math.max(0, sin(t * 1.1)) : 0))); w.soul.l.value.set(-.42, .45, -.05).applyMatrix4(S.m); w.soul.r.value.set(.42, .45, -.05).applyMatrix4(S.m); w.soul.on.value = w.ease('glow', .14 + wake * .95 + rise, 3, dt);
      const grab = w.ease('grab', w.to.grab || 0, 5, dt), claw = w.ease('claw', w.to.claw ?? .35 + .2 * wake, 6, dt), D = w.goTo;
      w.hands.forEach(([h, x, z, a], i) => { const P = w.parts['palm' + h], c = i ? 1 : -1, g = grab * (w.who == null || w.who === i ? 1 : .15), lean = D && g > .01 ? mix(.3, -.15, g) : .3, tx = D && w.reach ? clamp(w.reach.x, -6, 7) : x, tz = D && w.reach ? w.reach.z : z; P.p.set(mix(x, tx, g * .8) + sin(t * .7 + i * 2) * .08, -1.95 + .22 * wake + sin(t * .8 + i * 1.7) * .07 + g * 2.3, mix(z, tz, g * .8)); const yaw = a + c * .2 + sin(t * .5 + i) * .12; P.q.copy(turn(Y, yaw + (D && w.reach ? g * Math.atan2(-(D.z), D.x) : 0))).multiply(turn(Z, mix(1.12 + lean * .2 + sin(t * .6 + i * 3) * .07, .12, g * (w.slamH || 0)))); for (let j = 0; j < 4; j++) { const cu = claw * (.75 + .5 * sin(t * 1.3 + j * .7 + i * 2)) + J * .0; w.parts[`f${h}${j}a`].q.copy(turn(Z, -cu * .75)).premultiply(turn(Y, (j - 1.5) * .04)); w.parts[`f${h}${j}b`].q.copy(turn(Z, -cu * 1.15)); } });
      w.ghost.t.value += dt; w.light(0, V(-3.3, -.5, .3), '#22ff8c', .25 + 2.1 * wake + rise * 2, .45); w.light(1, V(3.6, -1.6, 0), '#2aff96', .55 + .2 * sin(t * 2.3) + grab, .35); w.light(2, V(sin(t * .3) * 6, -.9, cos(t * .22) * 3.5), '#1fe0a0', .6, .5); w.light(3, V(-6, .5, -5), '#8fa8ff', .5, .1);
    },
    react(w, what, o) {
      const clack = n => w.run('clack', .17 * n, (q, s) => { w.to.jaw = .5 + .5 * Math.cos(s / .17 * 6.283) < .5 ? .7 : 0; }, () => { w.to.jaw = 0; }), ghost = (x, z) => { w.ghost.at.value.set(x, -1.2, z); w.ghost.t.value = 0; };
      if (what === 'turn') { w.to.mine = w.to.wake = o.on ? 1 : 0; if (o.on) clack(3); }
      if (what === 'attack') { w.goTo = V(o.dx ?? 0, 0, o.dz ?? -1).normalize(); w.who = null; w.reach = V(w.goTo.x * 4 + 1.5, 0, -4.4); w.to.wake = 1; clack(5); w.run('grab', 1.7, q => { w.to.grab = q < .7 ? 1 : 0; w.slamH = smooth(.3, .45, q) * (1 - smooth(.66, .8, q)); w.to.claw = q < .3 ? .05 : 1.1; if (q > .42 && !w.hit) { w.hit = true; w.ring(w.reach.x, -4.6, .9, 1, 5); } }, () => { w.to.grab = 0; w.to.claw = null; w.reach = w.goTo = null; w.hit = false; w.slamH = 0; if (!w.to.mine) w.to.wake = 0; }); }
      if (what === 'death') { const x = o.x ?? 3.5, z = o.z ?? 0; ghost(x, z); w.who = z < 0 ? 0 : 1; w.goTo = V(0, 0, -1); w.reach = V(x - .8, 0, z); w.run('grab', 1.5, q => { w.to.grab = q < .5 ? .62 : 0; w.to.claw = q < .35 ? .05 : 1.25; }, () => { w.to.grab = 0; w.to.claw = null; w.reach = w.goTo = null; }); }
      if (what === 'hurt') clack(4); if (what === 'heal') ghost(o.x ?? 2, o.z ?? 1);
      if (what === 'boss' || what === 'win') { w.to.wake = 1; w.who = null; w.goTo = null; clack(what === 'win' ? 30 : 9); ghost(-3.3, 0); w.ring(-3.3, 0, 1, 1.6, 9); w.run('up', what === 'win' ? 6 : 2.4, q => { w.to.rise = swell(q, .2, .75); w.to.claw = 1.1 * Math.abs(sin(q * 20)); }, () => { w.to.rise = 0; w.to.claw = null; if (!w.to.mine) w.to.wake = 0; }); }
    },
  },

  // ---- a hole in the table, and everything there is behind it
  stars: {
    air: [.86,.86,1.14], ...MAT, back: { at: [-3.4, -.2], k: .86 }, fog: '#020108', deep: [2.6, .25], cast: ['stars'], rim: { top: OBSID, wall: OBSID, glow: '#9a7bff', carve: 'if(w<5.5){vec2 q=vec2(fract(u*1.9)-.5,(w-2.4)*.34);float h=h21(vec2(floor(u*1.9),3.)),d=length(q-vec2(h-.5,h*.4-.2)*.5);e=smoothstep(.09,.0,d)*(1.4+sin(uT*2.+h*40.))+smoothstep(.02,.0,abs(q.y-(h-.5)*.3))*.18;ao=.9;}', stone: 'ao=.12;float st=step(.985,h21(floor(vec2(u*9.,vL.y*9.))));e=st*.6;' },
    shade: 'if(vK>14.5||vK>8.5&&vK<9.5){vec3 sd=uL[0].xyz-vL;float df=max(dot(m,normalize(sd)),0.),bk=vK>14.5?1.:1.;c=t*(vec3(.035,.04,.085)+vec3(1.25,1.08,.9)*pow(df,.8))*bk+pow(1.-max(dot(n,v),0.),3.)*vec3(.12,.2,.5)*(.2+df);}else c=a*.75+a*lamps(vL,m)*1.2;',
    ground: { pic: 'stars', grid: GRID, lit: .5, sky: 7, bend: 'u+=vec2(sin(uT*.021),cos(uT*.017))*.03;' },
    make(w) {
      w.motes(60, { way: 'p=vec3((aR.x-.5)*16.6,-3.1+aR.z*2.8,(aR.y-.5)*11.2);s=.03+.06*aR.w*aR.w;a=.55+.45*sin(t*(1.+3.*aR.w)+aR.x*60.);col=mix(vec3(1.5,1.3,1.),vec3(.8,1.1,2.),aR.y);', order: -.8 });
      w.sunAt = { value: V(-3.4, -1.7, -.2) }; w.flare = { value: 1 }; w.motes(2, { u: { uAt: w.sunAt, uF: w.flare }, order: -.55, way: 'p=uAt;s=aR.x*0.+3.1*uF;a=1.;col=vec3(1.5,.72,.22);', look: 'float d=length(vP),an=atan(vP.y,vP.x+1e-5),r=fbm(vec2(an*2.5,uT*.15))*.35+.8;vec3 c=vC*(exp(-d*d*9.)*.34+exp(-d*5.*r)*.3)*smoothstep(1.,.5,d)*.42;' });
      w.tail = { at: { value: V(0, -9, 0) }, dir: { value: V(1, 0, 0) }, on: { value: 0 } }; w.motes(60, { u: { uAt: w.tail.at, uDi: w.tail.dir, uF: w.tail.on }, order: 7.5, way: 'float k=aR.x*aR.x;vec3 j=aR.yzw-.5;p=uAt-uDi*k*5.2+j*k*1.5;s=mix(.34,.12,sqrt(k))*(.6+.6*aR.y);a=.45*uF*(1.-k)*(.7+.3*sin(t*20.+aR.y*40.));col=mix(vec3(2.6,2.4,2.2),mix(vec3(.3,.9,2.6),vec3(1.3,.4,2.2),aR.z),smoothstep(0.,.3,k));' });
      w.orb = [[0, 1.75, .55, .4], [1, 2.45, .4, 2.1], [2, 3.25, .31, 4.2], [3, 4.1, .24, 5.6], [4, 5.5, .15, .7], [5, 7.1, .1, .12], [6, 8.4, .075, 5.9]]; w.parts.rock.show = false; w.v.fast = 1;
    },
    tick(w, t, dt) {
      const fast = w.ease('fast', w.to.fast ?? 1 + 1.2 * (w.to.mine || 0), 2, dt), S = w.sunAt.value, tilt = turn(X, .07), line = w.ease('line', w.to.line || 0, 2.5, dt); w.age = (w.age || 0) + dt * fast; const sun = 1 + .03 * sin(t * 1.7) + .12 * (w.to.mine || 0); w.flare.value = w.ease('flare', w.to.flare || 1, 3, dt) * sun; w.parts.sun.p.copy(S); w.parts.sun.s.setScalar(.82 * (1 + (w.flare.value - 1) * .25)); w.parts.sun.q.copy(turn(Y, t * .2));
      w.parts.orbits.p.copy(S); w.parts.orbits.q.copy(tilt); w.parts.belt.p.copy(S); w.parts.belt.q.copy(tilt).multiply(turn(Y, w.age * .05)); w.parts.arm0.p.copy(S); w.parts.arm0.q.copy(turn(X, w.age * .5)).multiply(turn(Z, .6)); w.parts.arm1.p.copy(S); w.parts.arm1.q.copy(turn(Z, w.age * .37 + 1)).multiply(turn(X, .5));
      for (const [i, r, v, a0] of w.orb) { const P = w.parts['p' + i], a = mix(w.age * v * .55 + a0, -.06 - i * .02 + Math.round((w.age * v * .55 + a0) / 6.28318) * 6.28318, line), q = V(cos(a) * r, 0, -sin(a) * r).applyQuaternion(tilt); P.p.copy(S).add(q); P.q.copy(turn(X, .25 + i * .07)).multiply(turn(Y, t * (.5 - i * .04))); if (i === 2) { const M = w.parts.moon, b = t * 1.1; M.p.set(P.p.x + cos(b) * .62, P.p.y + sin(b) * .18, P.p.z + sin(b) * .62); } }
      w.light(0, S, '#ffb870', 1.6 * w.flare.value, .3); w.light(1, w.tail.at.value, '#8fc0ff', w.tail.on.value * 5, .25); w.light(2, V(5, -1, 3), '#8a5cff', .5, .2); w.light(3, V(4, -1, -4), '#3aa0ff', .4, .2);
    },
    react(w, what, o) {
      if (what === 'turn') { w.to.mine = o.on ? 1 : 0; if (o.on) { w.ring(-3.4, -.2, .8, 1.8, 10); w.run('wink', 1, q => { w.to.flare = 1 + .5 * swell(q, .1, .2); }, () => { w.to.flare = 1; }); } }
      if (what === 'attack') { const D = V(o.dx ?? 0, 0, o.dz ?? -1).normalize(), from = V(7.6, -2.4, 4.6), mid = V(-5.2, -1.0, 1.4), mid2 = V(-2.0, -.1, -2.6), to = V(D.x * 9, 2.2, -5 + D.z * 6), c = new THREE.CatmullRomCurve3([from, V(1.5, -1.8, 3.6), mid, mid2, to]), p = w.tail.at.value, last = V(); w.run('comet', 1.55, q => { last.copy(p); c.getPoint(q * q * (1.6 - .6 * q), p); if (q > .02) w.tail.dir.value.copy(p).sub(last).normalize(); w.tail.on.value = smooth(0, .08, q) * (1 - smooth(.9, 1, q)); }, () => { w.tail.on.value = 0; p.y = -9; }); }
      if (what === 'hurt') { const K = w.parts.rock, x = o.x ?? 0, z = o.z ?? -3, a = V(x + 3, 5.5, z - 4), b = V(x, .0, z); w.run('rock', .5, q => { K.show = true; K.p.lerpVectors(a, b, q * q); K.q.copy(turn(X, q * 9)).multiply(turn(Z, q * 7)); w.tail.at.value.copy(K.p); w.tail.dir.value.copy(b).sub(a).normalize(); w.tail.on.value = .5; }, () => { K.show = false; w.tail.on.value = 0; w.tail.at.value.y = -9; w.ring(x, z, 1, 1, 5); }); }
      if (what === 'boss' || what === 'win') w.run('align', what === 'win' ? 9 : 3.4, q => { w.to.line = swell(q, .3, .75); w.to.flare = 1 + 1.3 * swell(q, .4, .6); w.to.fast = q < .3 ? 5 : .2; if (q > .4 && !w.hit) { w.hit = true; w.ring(-3.4, -.2, 1, 2.2, 14); } }, () => { w.to.line = 0; w.to.flare = 1; w.to.fast = null; w.hit = false; });
      if (what === 'heal') w.ring(o.x ?? 0, o.z ?? 0, .7); if (what === 'death') w.ring(o.x ?? 0, o.z ?? 0, .9, .8, 3);
    },
  },
};
