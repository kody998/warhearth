// The life counter in the middle of the table: one panel per player, facing their seat, with numbers upright for whoever is looking.
import * as THREE from 'three';
import { iconPath } from './ui.js';
import { hot, lethal, worst } from './cmdr.js';
const S = 1024, H = S / 2, HEAD = '"Londrina", Impact, sans-serif';
export class Dial {
  constructor(stage) {
    this.s = stage; this.g = new THREE.Group(); this.c = document.createElement('canvas'); this.c.width = this.c.height = S; this.bg = document.createElement('canvas'); this.bg.width = this.bg.height = S; this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const iron = new THREE.MeshBasicMaterial({ color: '#140c3c' }), gold = new THREE.MeshBasicMaterial({ color: '#ffbe1c' });
    const lathe = (pts, m) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 96), m); this.body = lathe([[0, 0], [1.16, 0], [1.2, .02], [1.2, .05], [1.15, .1], [1.03, .115], [1.02, .1], [0, .1]], iron); this.rim = lathe([[1.0, .098], [1.012, .118], [1.034, .124], [1.05, .114], [1.056, .1]], gold); this.rim2 = lathe([[1.185, .03], [1.21, .045], [1.205, .062], [1.18, .066]], gold);
    this.face = new THREE.Mesh(new THREE.CircleGeometry(1.0, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.tex, fog: false })); this.face.position.y = .106; this.face.userData.dial = true; this.body.userData.dial = true;
    // Embers glow around it, and take the color of the spell being cast.
    this.halo = new THREE.Mesh(new THREE.RingGeometry(1.16, 1.62, 96, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: stage.time, uC: stage.flameC, uP: stage.flameP }, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 vP;uniform float uT,uP;uniform vec3 uC;float h(float n){return fract(sin(n)*43758.5453);}void main(){float r=length(vP.xz),a=atan(vP.z,vP.x);float k=smoothstep(1.62,1.18,r);float f=0.;for(int i=0;i<3;i++){float q=float(i)+1.;f+=.5+.5*sin(a*(5.+q*4.)+uT*(.5+q*.3)*(i==1?-1.:1.));}f/=3.;gl_FragColor=vec4(uC*(k*k*(.5+f*.9))*uP*1.1,1.);}' })); this.halo.position.y = .012; this.halo.renderOrder = 1;
    this.g.add(this.body, this.rim, this.rim2, this.face, this.halo); this.life = {}; this.flash = {}; stage.scene.add(this.g); document.fonts?.load('900 60px Londrina').then(() => { this.sig = null; if (this.v) this.update(this.v); });
  }
  size(R) { if (this.R === R) return; this.R = R; this.g.scale.set(R, R * .82, R); }
  wedge(g, i, n, gap = 5) { const a = this.at(i, n), w = Math.PI / n, r0 = H * .235, r1 = H * .985, d0 = gap / r0, d1 = gap / r1; g.beginPath(); g.arc(H, H, r1, a - w + d1, a + w - d1); g.arc(H, H, r0, a + w - d0, a - w + d0, true); g.closePath(); }
  at(i, n) { return Math.PI / 2 + i * 2 * Math.PI / n; }
  // Painted panels change rarely, so they are kept on their own canvas.
  back(v, ids) {
    const sig = JSON.stringify(ids.map(i => [i, v.players[i].color, v.players[i].out])); if (this.bgSig === sig) return; this.bgSig = sig; const n = ids.length, g = this.bg.getContext('2d');
    const paint = () => { g.clearRect(0, 0, S, S); g.fillStyle = '#140c3c'; g.fillRect(0, 0, S, S); ids.forEach((id, i) => { const p = v.players[id], a = this.at(i, n), cx = H + Math.cos(a) * H * .62, cy = H + Math.sin(a) * H * .62, col = p.out ? '#5b5488' : p.color; g.save(); this.wedge(g, i, n, 7); g.clip(); g.fillStyle = col; g.fillRect(0, 0, S, S); g.fillStyle = 'rgba(255,255,255,.17)'; for (let q = 0; q < 16; q++) { const t = q / 16 * Math.PI * 2; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, S, t, t + Math.PI / 16); g.fill(); } g.restore(); }); };
    paint();
  }
  update(v) {
    this.v = v; if (v.status === 'lobby') return; const i0 = Math.max(0, v.order.indexOf(v.me)), ids = this.ids = [...v.order.slice(i0), ...v.order.slice(0, i0)]; this.back(v, ids); let moved = false;
    for (const id of ids) { const p = v.players[id], was = this.life[id]; if (was != null && was !== p.life && v.turn.n) { const f = this.flash[id] ||= { d: 0 }; f.d = (f.until > this.s.t ? f.d : 0) + p.life - was; f.at = this.s.t; f.until = this.s.t + 1.8; moved = true; } this.life[id] = p.life; }
    const sig = JSON.stringify([ids.map(i => { const p = v.players[i]; return [p.name, p.life, p.poison, p.energy, p.cmdDmg, p.out, p.connected]; }), v.turn.active, v.turn.n, v.day, v.monarch, v.initiative, this.bgSig]); if (sig === this.sig && !moved) return; this.sig = sig; this.draw(); if (moved && !this.running) { this.running = true; let k = 0; this.s.anim(1.85, () => { if (k++ % 3 === 0) this.draw(); }).then(() => { this.running = false; this.draw(); }); }
  }
  draw() {
    const v = this.v, ids = this.ids, n = ids.length, g = this.c.getContext('2d'), t = this.s.t; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.drawImage(this.bg, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle'; const big = { 1: 330, 2: 300, 3: 232, 4: 214, 5: 172, 6: 150 }[n] || 150;
    ids.forEach((id, i) => {
      const p = v.players[id], a = this.at(i, n), r = H * (n > 4 ? .66 : .62), x = H + Math.cos(a) * r, y = H + Math.sin(a) * r * (n < 3 ? .94 : 1), on = v.turn.active === id && !p.out, f = this.flash[id], k = f && t < f.until ? 1 - (t - f.at) / 1.8 : 0;
      g.save(); if (on) { this.wedge(g, i, n, 8); g.lineJoin = 'round'; g.strokeStyle = '#140c3c'; g.lineWidth = 34; g.stroke(); g.strokeStyle = '#ffe267'; g.lineWidth = 20; g.stroke(); } if (k > 0) { this.wedge(g, i, n); g.fillStyle = f.d < 0 ? `rgba(255,40,20,${k * .5})` : `rgba(130,255,140,${k * .38})`; g.fill(); } g.restore();
      // Stretched upright, so it reads true from a chair instead of from above.
      g.save(); g.translate(x, y); g.scale(1, 1.22); g.lineJoin = 'round'; g.strokeStyle = '#140c3c'; g.fillStyle = p.out ? '#b3addf' : '#ffffff'; const say = (t, x, y, w) => { g.lineWidth = w; g.strokeText(t, x, y); g.fillText(t, x, y); }; if (p.out) { g.font = `900 ${big * .42}px ${HEAD}`; say('Out', 0, 0, big * .1); } else { const s = big * (1 + k * k * .22) * (String(p.life).length > 2 ? .78 : 1); g.font = `900 ${s}px ${HEAD}`; say(p.life, 0, 0, s * .2); }
      const nm = Math.max(34, big * .22); g.font = `900 ${nm}px ${HEAD}`; let name = p.name; while (name.length > 3 && g.measureText(name).width > S * (n > 4 ? .27 : .36)) name = name.slice(0, -1); if (name !== p.name) name += '…'; say(name, 0, -big * .5 - nm * .3, nm * .26);
      const cd = worst(p), bits = [cd > 0 && ['sword', `${cd}/${lethal(v)}`, hot(v, cd) ? '#ff8aa0' : '#ffd94a'], p.poison > 0 && ['skull', p.poison], p.energy > 0 && ['bolt', p.energy]].filter(Boolean); if (v.monarch === id) bits.unshift(['crown', '']); if (bits.length && !p.out) { const ws = bits.map(b => nm * .98 + (b[1] === '' ? 0 : g.measureText(b[1]).width + nm * .3)); let x0 = -(ws.reduce((a, b) => a + b, 0) + nm * .22 * (bits.length - 1)) / 2; bits.forEach(([ic, q, col = '#fff'], j) => { const tw = ws[j] - nm * .98; g.save(); g.translate(x0, big * .47); g.scale(nm / 26, nm / 26); const P = new Path2D(iconPath(ic)); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#140c3c'; g.lineWidth = 8; g.stroke(P); g.strokeStyle = col; g.lineWidth = 2.6; g.stroke(P); g.restore(); g.fillStyle = col; say(q, x0 + nm * .98 + tw / 2, big * .47 + nm * .48, nm * .26); g.fillStyle = '#fff'; x0 += ws[j] + nm * .22; }); }
      if (k > 0 && f.d) { g.globalAlpha = Math.min(1, k * 2); g.font = `900 ${big * .42}px ${HEAD}`; g.fillStyle = f.d < 0 ? '#ff5877' : '#b6f44e'; say((f.d > 0 ? '+' : '−') + Math.abs(f.d), big * .78, -big * .2 - (1 - k) * 34, big * .09); } g.restore();
    });
    g.save(); g.translate(H, H); const disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, H * r, 0, 7); g.fill(); }; disc(.243, '#140c3c'); disc(.224, '#ffcf2e'); g.save(); g.beginPath(); g.arc(0, 0, H * .224, 0, 7); g.clip(); g.fillStyle = '#ffa51a'; g.beginPath(); g.arc(0, 0, H * .3, .35, Math.PI - .35); g.fill(); g.restore(); disc(.182, '#140c3c'); disc(.172, '#ffd94a'); g.scale(1, 1.2); g.lineJoin = 'round'; g.fillStyle = '#140c3c'; g.font = `900 34px ${HEAD}`; g.fillText(v.day ? (v.day === 'night' ? 'Night' : 'Day') : 'Turn', 0, -44); g.font = `900 98px ${HEAD}`; g.fillText(v.turn.n || '–', 0, 20); g.restore(); this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); this.g.removeFromParent(); }
}
