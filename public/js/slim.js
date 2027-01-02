// The body of a sleeved card: as thin as a card is, with a soft edge that catches the light. And how a card moves when something wakes it.
import * as THREE from 'three';
// Everything is measured in the units of the worlds: a card is 7.16 wide and 10 high.
export const CARDW = 7.16, CARDH = 10, THIN = .16;
// The rim: the outline of a card, pulled round a few steps, back and front. The back looks up, along y.
let body = null;
export function bodyGeo() {
  if (body) return body; const T = THIN / 2, r = .36, n = 8, a = CARDW / 2 - r, b = CARDH / 2 - r, O = [], P = [], N = [], I = [], prof = [[-.02, T, 0, 1], [.05, T, .3, .95], [.085, T - .05, 1, .2]]; for (const [x, y, q] of [[a, b, 0], [-a, b, 1], [-a, -b, 2], [a, -b, 3]]) for (let i = 0; i <= n; i++) { const w = (q + i / n) * Math.PI / 2; O.push([x, y, Math.cos(w), Math.sin(w)]); }
  const m = O.length, put = (p, o, z, no, nz) => { const k = Math.hypot(no, nz) || 1; P.push(p[0] + p[2] * (r + o), p[1] + p[3] * (r + o), z); N.push(p[2] * no / k, p[3] * no / k, nz / k); };
  for (const s of [1, -1]) { const o = P.length / 3; for (const [d, z, no, nz] of prof) for (const p of O) put(p, d, z * s, no, nz * s); for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < m; i++) { const A = o + j * m + i, B = o + j * m + (i + 1) % m, C = A + m, D = B + m; s > 0 ? I.push(A, C, D, A, D, B) : I.push(A, D, C, A, B, D); } }
  { const d = prof.at(-1), o = P.length / 3; for (const s of [1, -1]) for (const p of O) put(p, d[0], d[1] * s, 1, 0); for (let i = 0; i < m; i++) { const A = o + i, B = o + (i + 1) % m; I.push(A, A + m, B + m, A, B + m, B); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.rotateX(Math.PI / 2); return body = g;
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
