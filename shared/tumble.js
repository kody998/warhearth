// The loose things on the main menu: gold coins and dice that slide, flip, roll on their edge, stack and knock into each other.
// Only the physics. x is to the right, z toward you, y up from the table. One unit is about the width of a coin. toys.js draws it.
import { CORNERS, NORMALS, NUMBERS, INNER, faceUp, turn, between } from './dice.js';
export const R = .42, H = .034, S = .6; // a coin: radius and half its thickness. A die: middle to corner
const G = 46, DT = 1 / 240, IA = .5 * R * R, ID = .25 * R * R + H * H / 3, IS = .4 * S * S * .8, FLAT = Math.sqrt(1 - INNER * INNER);
const AXIS = [.839, .28, .466], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], add = (a, b, k = 1) => { a[0] += b[0] * k; a[1] += b[1] * k; a[2] += b[2] * k; }, len = a => Math.sqrt(dot(a, a)), sum = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const norm = q => { const l = Math.hypot(...q) || 1; for (let i = 0; i < 4; i++) q[i] /= l; return q; }, spun = (q, w, t) => { const d = mul([w[0], w[1], w[2], 0], q); return norm([q[0] + d[0] * t / 2, q[1] + d[1] * t / 2, q[2] + d[2] * t / 2, q[3] + d[3] * t / 2]); };
const toward = (a, b, k) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return norm(a.map((x, i) => x + (b[i] * s - x) * k)); }, about = (axis, a) => [axis[0] * Math.sin(a / 2), axis[1] * Math.sin(a / 2), axis[2] * Math.sin(a / 2), Math.cos(a / 2)];
const thin = (n, L) => { const a = dot(L, n), o = [L[0] / ID, L[1] / ID, L[2] / ID]; add(o, n, a / IA - a / ID); return o; }; // how fast a coin turns with this much spin

export class World {
  constructor(rnd = Math.random) { this.rnd = rnd; this.b = []; this.blocks = []; this.room = [-10, 10, -6, 6]; this.on = () => {}; this.rest = 0; this.clock = 0; this.hand = null; this.home = null; }
  // Things standing on the table: { x, z, r, h } is round, { x0, x1, z0, z1, h } has corners. `pile` swallows coins that land in the middle of it.
  sd(k, x, z) {
    if (k.r) { const dx = x - k.x, dz = z - k.z, l = Math.hypot(dx, dz) || 1e-6; return [l - k.r, dx / l, dz / l]; }
    const cx = Math.max(k.x0, Math.min(k.x1, x)), cz = Math.max(k.z0, Math.min(k.z1, z)), dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz); if (l > 0) return [l, dx / l, dz / l];
    // Over it. The way off is the nearest side with room beside it.
    const [a, b, c, d] = this.room, m = R * 2.2, o = [[x - k.x0, -1, 0, k.x0 - a > m], [k.x1 - x, 1, 0, b - k.x1 > m], [z - k.z0, 0, -1, k.z0 - c > m], [k.z1 - z, 0, 1, d - k.z1 > m]], w = o.filter(e => e[3]); const e = (w.length ? w : o).reduce((p, q) => (q[0] < p[0] ? q : p)); return [-e[0], e[1], e[2]];
  }
  between(a, b) { return a + this.rnd() * (b - a); }
  add(o) { const b = { kind: 'coin', p: [0, 1, 0], u: [0, 0, 0], L: [0, 0, 0], q: [0, 0, 0, 1], st: 'free', t: 0, over: 0, id: (this.n = (this.n || 0) + 1), ...o }; this.b.push(b); this.rest = 0; return b; }
  remove(b) { this.b = this.b.filter(x => x !== b); }
  // A coin lying flat, one side or the other up.
  lay(x, z, up = this.rnd() < .5, more) { const b = this.add({ p: [x, H, z], st: 'flat', ...more }); b.q = mul(about([0, 1, 0], this.between(-3, 3)), up ? [0, 0, 0, 1] : [1, 0, 0, 0]); b.asleep = true; return b; }
  side(b) { return turn(b.q, [0, 1, 0])[1] > 0 ? 'heads' : 'tails'; }
  number(b) { return NUMBERS[faceUp(b.q)]; }
  wake(b) { b.asleep = false; b.still = 0; this.rest = 0; }
  // ---- what a hand does
  lift(b) { this.wake(b); b.st = 'held'; b.over = 0; b.u = [0, 0, 0]; b.w = [0, 0, 0]; b.to = [b.p[0], 2, b.p[2]]; this.stir(b); }
  // Let go of. Slowly: it drops where it is, on top of a pile if there is one. Fast: it flies.
  release(b, u) {
    if (b.st !== 'held') return; b.st = 'free'; b.t = b.slow = 0; b.thrown = true; let v = Math.hypot(u[0], u[2]); if (v > 34) { u = u.map(x => x * 34 / v); v = 34; } b.u = [u[0], Math.min(9, v * .3), u[2]]; if (b.kind === 'die') { const w = cross([0, 1, 0], b.u); b.L = w.map(x => (x * 1.2 + (v > 3 ? this.between(-7, 7) : this.between(-2, 2))) * IS); return; }
    if (v < 3) { b.thrown = false; const on = this.b.filter(o => o !== b && o.kind === 'coin' && o.st === 'flat' && Math.hypot(o.p[0] - b.p[0], o.p[2] - b.p[2]) < R * .75).sort((x, y) => y.p[1] - x.p[1])[0]; if (on) { b.p[0] = on.p[0] + this.between(-.03, .03); b.p[2] = on.p[2] + this.between(-.03, .03); b.u = [0, 0, 0]; } this.level(b); return; }
    b.L = [u[2] * .5 * ID, this.between(-1, 1) * v * IA, -u[0] * .5 * ID].map(x => x * this.between(.6, 1.3));
  }
  level(b) { const n = turn(b.q, [0, 1, 0]); b.q = mul(between(n, [0, n[1] > 0 ? 1 : -1, 0]), b.q); b.q = mul(about([this.between(-1, 1), 0, this.between(-1, 1)], .02), b.q); b.L = [0, 0, 0]; }
  // Up in the air it goes, turning over and over.
  flip(b, k = 1) { if (b.st === 'held' || b.st === 'home') return; this.wake(b); this.stir(b); const a = this.rnd() * 6.283, w = this.between(21, 44) * (this.rnd() < .5 ? -1 : 1); b.st = 'free'; b.t = 0; b.flipped = b.thrown = true; b.u = [this.between(-.9, .9), this.between(19, 22) * k, this.between(-.9, .9)]; b.p[1] += .05; b.L = [Math.cos(a) * w * ID, this.between(-3, 3) * IA, Math.sin(a) * w * ID]; }
  roll(b, dir = this.rnd() * 6.283, v = this.between(9, 14)) { if (b.st === 'held' || b.st === 'home') return; this.wake(b); this.stir(b); b.st = 'free'; b.t = b.slow = 0; b.thrown = true; b.u = [Math.cos(dir) * v, this.between(10, 13), Math.sin(dir) * v]; const w = cross([0, 1, 0], b.u); b.L = w.map(x => (x * 1.1 + this.between(-9, 9)) * IS); }
  // Hops through the air to a place, or back into the pile it came from.
  hop(b, to, gone) { this.wake(b); b.st = 'home'; b.t = 0; b.from = [...b.p]; b.to = to; b.gone = gone; b.time = Math.min(.75, .34 + Math.hypot(to[0] - b.p[0], to[2] - b.p[2]) * .03); b.slow = 0; b.end = null; if (b.kind === 'die') { b.q0 = b.q; const q = mul(about(AXIS, 10.7 * b.time), b.q); b.end = between(turn(q, NORMALS[faceUp(q)]), [0, 1, 0]); } } // a die comes down flat on whichever side that turn brings up
  spot(r = R, near = null, me = null) { // somewhere free to lie down
    const [a, b, c, d] = this.room; let best = null, k = -99; for (let i = 0; i < (r > R ? 300 : 90); i++) { const x = this.between(a + r, b - r), z = this.between(c + r, d - r); let m = 1.2; for (const o of this.blocks) m = Math.min(m, this.sd(o, x, z)[0] - r); for (const o of this.b) if (o !== me && o.st !== 'held') m = Math.min(m, Math.hypot(o.p[0] - x, o.p[2] - z) - r - (o.kind === 'die' ? S : R)); const v = (m < -.08 ? m * 8 - 2 : m) - (near ? Math.hypot(x - near[0], z - near[1]) * .12 : 0); if (v > k) { k = v; best = [x, z]; } } return best;
  }
  stir(b) { for (const o of this.b) if (o.asleep && o.p[1] > b.p[1] && Math.hypot(o.p[0] - b.p[0], o.p[2] - b.p[2]) < R * 1.4) this.wake(o); }

  // ---- time passing. Says whether anything is still moving.
  step(dt) {
    const n = Math.min(14, Math.max(1, Math.round(dt / DT))); for (let i = 0; i < n; i++) this.tick(); const go = this.b.some(b => !b.asleep) || !!this.hand; this.rest = go ? 0 : this.rest + dt; return go;
  }
  tick() {
    this.clock += DT;
    for (const b of [...this.b]) { if (b.asleep) continue; b.t += DT; if (b.st === 'free') b.kind === 'die' ? this.die(b) : this.free(b); else if (b.st === 'flat') this.flat(b); else if (b.st === 'home') this.fly(b); else if (b.st === 'held') this.held(b); } this.meet();
  }
  held(b) { const f = 1 - Math.exp(-DT * 22), v = [0, 1, 2].map(i => (b.to[i] - b.p[i]) * f / DT); add(b.p, v, DT); const w = cross([0, 1, 0], v).map(x => x * (b.kind === 'die' ? .55 : .1)); b.w = b.w.map((x, i) => x + (w[i] - x) * (1 - Math.exp(-DT * 10))); b.q = spun(b.q, b.w, DT); if (b.kind === 'coin') { const n = turn(b.q, [0, 1, 0]), lean = [b.w[2] * -.05, n[1] > 0 ? 1 : -1, b.w[0] * .05]; const l = len(lean); b.q = toward(b.q, mul(between(n, lean.map(x => x / l)), b.q), 1 - Math.exp(-DT * 9)); } }
  fly(b) { const x = Math.min(1, b.t / b.time), k = x * x * (3 - 2 * x); for (const i of [0, 2]) b.p[i] = b.from[i] + (b.to[i] - b.from[i]) * k; b.p[1] = b.from[1] + (b.to[1] - b.from[1]) * k + Math.sin(x * Math.PI) * 2.4; b.q = b.end ? mul(toward([0, 0, 0, 1], b.end, x), mul(about(AXIS, 10.7 * b.time * x), b.q0)) : spun(b.q, [9, 3, 5], DT); if (x < 1) return; if (b.gone) { this.remove(b); this.on('home', b); return; } b.st = 'free'; b.t = 0; b.quiet = 0; b.u = [0, 0, 0]; b.L = [0, 0, 0]; if (b.kind === 'coin') { b.thrown = false; this.level(b); } else b.u[1] = -2.8; }
  // How high the ground is under something, and which way it slopes: whatever stands on the table has a rounded top, so nothing stays up there.
  ground(b, low) { let h = 0, sx = 0, sz = 0, on = null; for (const k of this.blocks) { const [d, nx, nz] = this.sd(k, b.p[0], b.p[2]); if (d < 0 && low > k.h - .3) { if (k.h > h) h = k.h; sx += nx; sz += nz; on = k; } } b.up = on; b.slope = on ? [sx, sz] : null; return h; }
  sides(b, r, bounce) { // walls: the edges of the screen, and the sides of things
    const [x0, x1, z0, z1] = this.room, e = Math.min(r, .5); for (const [i, lo, hi] of [[0, x0 + e, x1 - e], [2, z0 + e, z1 - e]]) { const s = b.p[i] < lo ? 1 : b.p[i] > hi ? -1 : 0; if (!s) continue; b.p[i] += ((s > 0 ? lo : hi) - b.p[i]) * .4; if (b.u[i] * s < 0) { this.bump(b, Math.abs(b.u[i]), 'wall'); b.u[i] *= -bounce; } }
    for (const k of this.blocks) { if (b.p[1] > k.h) continue; const [d, nx, nz] = this.sd(k, b.p[0], b.p[2]); if (d >= r) continue; const v = b.u[0] * nx + b.u[2] * nz, out = (r - d) * .25; b.p[0] += nx * out; b.p[2] += nz * out; if (v < 0) { this.bump(b, -v, 'side', k); b.u[0] -= nx * v * (1 + bounce); b.u[2] -= nz * v * (1 + bounce); } }
  }
  // Something knocked into something. `on` is the thing standing on the table that it hit. A die is heard down to its last little rock.
  bump(b, power, what, on) { const die = b.kind === 'die'; if (b.t < (b.quiet || 0)) b.quiet = 0; if (power > (die ? .45 : 1.1) && b.t - (b.quiet || 0) > (die ? .02 : .03)) { b.quiet = b.t; this.on('hit', b, power, what, on); } }
  tired(b, max = 2.4) { b.over += DT; if (b.over < max) return false; b.over = 0; b.kind === 'die' ? this.hop(b, ((s) => [s[0], S * INNER + .02, s[1]])(this.spot(S, [b.p[0], b.p[2]], b))) : this.home ? this.hop(b, this.home, true) : this.remove(b); return true; }

  // A coin in the air, on its edge, or wobbling down. It touches the table with the lowest point of its rim.
  free(b) {
    b.u[1] -= G * DT; add(b.p, b.u, DT); let n = turn(b.q, [0, 1, 0]); b.q = spun(b.q, thin(n, b.L), DT); n = turn(b.q, [0, 1, 0]); const c = n[1], s = Math.sqrt(Math.max(0, 1 - c * c)), g = Math.max(this.ground(b, b.p[1]), this.pile(b)), r = s > 1e-4 ? [n[0] * c / s * R, -s * R, n[2] * c / s * R] : [0, 0, 0]; add(r, n, c > 0 ? -H : H); const y = b.p[1] + r[1] - g;
    if (b.up?.pile && y < .05 && this.home && this.sd(b.up, b.p[0], b.p[2])[0] < -.5) return this.sink(b);
    if (y < 0) {
      const w = thin(n, b.L), at = sum(b.u, cross(w, r)); if (at[1] < 0) {
        const K = 1 + cross(thin(n, cross(r, [0, 1, 0])), r)[1], j = -at[1] * (1 + (at[1] < -2.4 ? .4 : at[1] < -1 ? .18 : 0)) / K, t = [at[0], 0, at[2]], v = len(t); this.bump(b, -at[1], g > .01 && !b.up ? 'coin' : 'wood', b.up); const J = [0, j, 0]; if (v > 1e-3) { const d = [-t[0] / v, 0, -t[2] / v], kt = 1 + dot(cross(thin(n, cross(r, d)), r), d); add(J, d, Math.min(.22 * j, v / kt)); } add(b.u, J); add(b.L, cross(r, J));
      }
      b.p[1] -= y * .6; const k = 1 - DT * (s < .3 ? 5 : 1.1) - (b.t > 3 ? DT * 3 : 0); b.L = b.L.map(x => x * k); b.u[0] *= 1 - DT * .8; b.u[2] *= 1 - DT * .8; if (b.t > 2.6 && s > .3) { if (!b.tip) { b.tip = c < 0 ? -1 : 1; if (s > .99 && b.flipped) this.on('edge', b); } add(b.L, cross(n, [0, b.tip, 0]), ID * 75 * DT); } // once in a few hundred throws it stands on its edge, but not for ever
      if (!b.wob && s < .5 && Math.abs(b.u[1]) < 2.2) { b.wob = true; this.on('wobble', b, s); } // the last of it: round and round on its rim, faster and faster
      if (b.slope) { b.u[0] += b.slope[0] * 26 * DT; b.u[2] += b.slope[1] * 26 * DT; }
      if (s < .13 && Math.abs(b.u[1]) < 1.6) { b.st = 'flat'; b.tip = 0; b.ease = mul(between(n, [0, c > 0 ? 1 : -1, 0]), b.q); b.spin = thin(n, b.L)[1]; b.u[1] = 0; b.L = [0, 0, 0]; b.still = 0; b.t = 0; b.wob = false; this.on('down', b); if (b.flipped || b.thrown) { this.on('lies', b, c > 0 ? 'heads' : 'tails', !!b.flipped); b.flipped = b.thrown = false; } return; }
    }
    this.sides(b, R * Math.max(.35, Math.abs(c)), .45); if (b.up ? this.tired(b) : b.t > 7 && this.tired(b, 0)) return;
  }
  sink(b) { this.remove(b); this.on('home', b); }
  // Other coins under this one, close enough to the middle to carry it.
  pile(b) { let h = 0; for (const o of this.b) if (o !== b && o.kind === 'coin' && o.st === 'flat') { const top = o.p[1] + H; if (top > h && top <= b.p[1] + (b.st === 'flat' ? -H + .03 : .02) && Math.hypot(o.p[0] - b.p[0], o.p[2] - b.p[2]) < R * 1.12) h = top; } return h; }
  // Lying flat, and perhaps sliding.
  flat(b) {
    if (b.ease) { b.q = toward(b.q, b.ease, 1 - Math.exp(-DT * 45)); if (b.t > .14) { b.q = b.ease; b.ease = null; } } const g = Math.max(this.ground(b, b.p[1]), this.pile(b)), drop = b.p[1] - H - g;
    if (drop > .2) { b.st = 'free'; b.t = 0; b.ease = null; const v = Math.hypot(b.u[0], b.u[2]) || 1; b.L = [b.u[2] / v * 5 * ID, 0, -b.u[0] / v * 5 * ID]; b.u[1] = 0; return; } if (drop > 0) b.p[1] = Math.max(g + H, b.p[1] - 2.2 * DT); else b.p[1] = g + H;
    let v = Math.hypot(b.u[0], b.u[2]); if (b.up) { if (b.up.pile && this.home && this.sd(b.up, b.p[0], b.p[2])[0] < -.5) return this.sink(b); b.u[0] += b.slope[0] * 24 * DT; b.u[2] += b.slope[1] * 24 * DT; if (this.tired(b)) return; } else { const k = Math.max(0, v - 15 * DT) / (v || 1); b.u[0] *= k; b.u[2] *= k; }
    b.p[0] += b.u[0] * DT; b.p[2] += b.u[2] * DT; if (b.spin) { b.spin *= 1 - DT * 2.4; b.spin -= Math.sign(b.spin) * Math.min(Math.abs(b.spin), DT * 9); const t = about([0, 1, 0], b.spin * DT); b.q = mul(t, b.q); if (b.ease) b.ease = mul(t, b.ease); } this.sides(b, R, .4); if (v > .05) this.stir(b);
    if (v < .03 && !b.spin && !b.up && !b.ease && drop <= 1e-4) { b.still = (b.still || 0) + 1; if (b.still > 20) { b.asleep = true; b.u = [0, 0, 0]; b.over = 0; } } else { b.still = 0; if (b.t > 5 && this.tired(b, 0)) return; }
  }

  // ---- a die: twelve corners, like the ones in the tray, but on open wood
  die(b) {
    b.u[1] -= G * DT; add(b.p, b.u, DT); let w = b.L.map(x => x / IS); b.q = spun(b.q, w, DT); const g = this.ground(b, b.p[1] - S * .4), P = CORNERS.map(c => { const r = turn(b.q, c); return [r[0] * S, r[1] * S, r[2] * S]; }); let low = 0, touch = 0;
    for (let k = 0; k < 4; k++) for (const r of P) {
      const y = b.p[1] + r[1] - g; if (y > .008) continue; low = Math.min(low, y); if (!k) touch++; const at = sum(b.u, cross(w, r)); if (at[1] >= 0) continue; const rn = cross(r, [0, 1, 0]), j = -(1 + (at[1] < -3 ? .5 : 0)) * at[1] / (1 + dot(rn, rn) / IS), J = [0, j, 0], v = Math.hypot(at[0], at[2]); this.bump(b, -at[1], 'wood', b.up);
      if (v > 1e-4) { const d = [-at[0] / v, 0, -at[2] / v], rd = cross(r, d); add(J, d, Math.min(.3 * j, v / (1 + dot(rd, rd) / IS))); } add(b.u, J); add(w, cross(r, J), 1 / IS);
    }
    if (low < 0) b.p[1] -= low * .4; if (touch) { const k = 1 - DT * 1.1; w = w.map(x => x * k); b.u[0] *= 1 - DT * .7; b.u[2] *= 1 - DT * .7; }
    if (b.slope && touch) { b.u[0] += b.slope[0] * 30 * DT; b.u[2] += b.slope[1] * 30 * DT; } else if (touch && dot(w, w) < 60 && dot(b.u, b.u) < 22) { const n = turn(b.q, NORMALS[faceUp(b.q)]); w = w.map(x => x * (1 - DT * 3)); add(w, cross(n, [0, 1, 0]), 120 * DT); }
    // Caught where it can't lie, in a gap that's too narrow or half on a dish: out it hops, before it has rattled there for long.
    if (dot(b.u, b.u) < 9 && b.p[1] < S * 1.5) { b.slow = (b.slow || 0) + DT; if (b.slow > .9 && this.tired(b, 0)) return; }
    b.L = w.map(x => x * IS); this.sides(b, S * .9, .5); if (b.up ? this.tired(b) : b.t > 8 && this.tired(b, 0)) return;
    b.still = !b.up && touch >= 2 && dot(b.u, b.u) < .12 && dot(w, w) < .5 ? (b.still || 0) + 1 : 0; if (b.still < 16) return; const f = faceUp(b.q), n = turn(b.q, NORMALS[f]); if (n[1] < .99) return; b.q = mul(between(n, [0, 1, 0]), b.q); b.p[1] = S * INNER; b.u = [0, 0, 0]; b.L = [0, 0, 0]; b.asleep = true; b.over = b.slow = 0; if (b.thrown) { b.thrown = false; this.on('rolled', b, NUMBERS[f]); }
  }

  // ---- things knocking into each other
  meet() {
    const B = this.b, hand = this.hand; for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      let a = B[i], b = B[j]; if (a.asleep && b.asleep || a.st === 'held' || b.st === 'held' || a.st === 'home' || b.st === 'home') continue; const dx = b.p[0] - a.p[0], dz = b.p[2] - a.p[2]; if (Math.abs(dx) > 1.3 || Math.abs(dz) > 1.3) continue; const d = Math.hypot(dx, dz) || 1e-4, nx = dx / d, nz = dz / d, dy = b.p[1] - a.p[1], dice = (a.kind === 'die') + (b.kind === 'die'); let r, ma = 1, mb = 1;
      if (dice === 2) { const l = Math.hypot(d, dy); if (l >= S * 1.9) continue; r = Math.sqrt(Math.max(0, S * S * 3.6 - dy * dy)); } else if (dice) { const D = a.kind === 'die' ? a : b, C = D === a ? b : a, lie = C.st === 'flat', gap = Math.abs(D.p[1] - C.p[1]); if (gap > S * .95 + (lie ? 0 : R * .5)) continue; r = lie ? R + S * FLAT * .95 : R * .7 + S * .8; if (D === a) ma = .12; else mb = .12; } else { if (a.st !== 'flat' || b.st !== 'flat' || Math.abs(dy) > H * 1.7) continue; r = R * 2; }
      if (d >= r) continue; const over = r - d, t = ma + mb, v = (b.u[0] - a.u[0]) * nx + (b.u[2] - a.u[2]) * nz, push = Math.min(.03, over * .3); if (a.asleep && over > .004) this.wake(a); if (b.asleep && over > .004) this.wake(b); a.p[0] -= nx * push * ma / t; a.p[2] -= nz * push * ma / t; b.p[0] += nx * push * mb / t; b.p[2] += nz * push * mb / t; if (v >= 0) continue; const J = -v * 1.62 / t; a.u[0] -= nx * J * ma; a.u[2] -= nz * J * ma; b.u[0] += nx * J * mb; b.u[2] += nz * J * mb;
      const side = ((b.u[0] - a.u[0]) * -nz + (b.u[2] - a.u[2]) * nx) * .5; if (a.st === 'flat') a.spin = (a.spin || 0) + side; if (b.st === 'flat') b.spin = (b.spin || 0) + side; this.bump(a, -v, dice === 2 ? 'die' : dice ? 'mixed' : 'coin');
    }
    // A finger drawn across the table sweeps whatever lies in its way.
    if (hand) for (const b of B) { if (b.st !== 'flat' && !(b.kind === 'die' && b.st === 'free')) continue; const r = (b.kind === 'die' ? S * .8 : R) + .34, dx = b.p[0] - hand.x, dz = b.p[2] - hand.z, d = Math.hypot(dx, dz) || 1e-4; if (d >= r) continue; const nx = dx / d, nz = dz / d, v = Math.min(22, Math.max(0, hand.u * nx + hand.v * nz)); if (v < .4) continue; this.wake(b); b.p[0] += nx * (r - d) * .5; b.p[2] += nz * (r - d) * .5; const k = v * 1.05 - (b.u[0] * nx + b.u[2] * nz); if (k > 0) { b.u[0] += nx * k; b.u[2] += nz * k; if (b.kind === 'die') { b.t = 0; b.thrown = b.thrown || v > 5; const w = cross([0, 1, 0], b.u); b.L = w.map(x => x * IS); } this.stir(b); } }
  }
}
