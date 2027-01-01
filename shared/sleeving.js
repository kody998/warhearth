// Sleeving a deck: where every card and every sleeve is at any moment. Only numbers, so it can be checked without a screen.
// Bare cards lie in one pile and empty sleeves in another. The first card is sleeved up close, the rest follow in a flurry,
// and the finished deck is held up. Taking sleeves off is the same flurry played backwards. Nothing is created while it runs,
// so a phone never has to stop and tidy up its memory halfway.
export const CARD = [2.5, 3.49], SLEEVE = [2.64, 3.68], FOV = 34;
const at = (u, a, b) => (u <= a ? 0 : u >= b ? 1 : (u - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k, inOut = k => k * k * (3 - 2 * k), out = k => 1 - (1 - k) ** 3, L = SLEEVE[1], RAD = Math.PI / 180;
const quat = () => new Float64Array(4), vec = () => new Float64Array(3), axis = (o, i, a) => { o[0] = o[1] = o[2] = 0; o[i] = Math.sin(a / 2); o[3] = Math.cos(a / 2); return o; };
const mul = (o, a, b) => { const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b; o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx; o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o; };
const slerp = (o, a, b, k) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } let p = 1 - k, q = k; if (d < .9995) { const t = Math.acos(d), n = Math.sin(t); p = Math.sin(p * t) / n; q = Math.sin(q * t) / n; } let l = 0; for (let i = 0; i < 4; i++) { o[i] = a[i] * p + b[i] * q * s; l += o[i] * o[i]; } l = 1 / Math.sqrt(l); for (let i = 0; i < 4; i++) o[i] *= l; return o; };
export const turn = (o, q, x, y, z) => { const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[0] = x + w * tx + b * tz - c * ty; o[1] = y + w * ty + c * tx - a * tz; o[2] = z + w * tz + a * ty - b * tx; return o; };
// n: how many cards are drawn (a deck of a hundred looks no thicker for drawing them all). face: the first card has a picture to show. off: sleeves come off.
// clad: how many thick frames the finished deck gets while it's held up. 1 is only the top card waking up.
export function sleevingPlan({ n = 44, aspect = 1.6, face = false, off = false, clad = 0, seed = 5 } = {}) {
  let r = seed; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, tall = aspect < .9, T = Math.tan(FOV * RAD / 2);
  const thB = .9 / n, thS = 1.3 / n, X = tall ? 1.78 : 4.1, A = [-X, tall ? -2.5 : -.7], B = [X, tall ? -2.5 : -.7], D = [0, tall ? 2.5 : .9], e = (tall ? 60 : 50) * RAD, wide = tall ? 7.3 : 12.4, deep = tall ? 11 : 9.6, far = Math.max(wide / 2 / (T * aspect), deep / 2 / T) + 1.5, look = [0, .5, tall ? .1 : .15], eye = [0, look[1] + far * Math.sin(e), look[2] + far * Math.cos(e)], qc = axis(quat(), 0, -e), F = axis(quat(), 0, -Math.PI / 2);
  // A spot in front of the camera: x and y across the picture, d away from it. big: how far away a card fills this much of the height.
  const front = (o, x, y, d) => { o[0] = x; o[1] = eye[1] + y * Math.cos(e) - d * Math.sin(e); o[2] = eye[2] - y * Math.sin(e) - d * Math.cos(e); return o; }, big = (h, w) => L / (2 * T * Math.min(h, w * aspect * L / SLEEVE[0]));
  const jit = Array.from({ length: n }, () => [(rnd() - .5) * .1, (rnd() - .5) * .1, (rnd() - .5) * .07]), lane = Array.from({ length: n }, (_, i) => { const a = i * 2.4; return [Math.sin(a) * (tall ? .75 : 1.5), 2.5 + (i * .618 % 1) * 1.7, D[1] - 1.1 + Math.cos(a) * .7, (rnd() - .5) * .5]; });
  const drop = face ? 1.74 : 1.2, S0 = off ? .16 : drop + .12, SPAN = 1.1, start = i => S0 + SPAN * ((off ? i : Math.max(0, i - 1)) / (n - 1)) ** .7, len = i => .62 - .14 * i / n, done = start(n - 1) + len(n - 1), flow = off ? done + .2 : 0, F0 = off ? flow : done + .04, UP = F0 + .1, SHOWN = UP + .52, LAND = SHOWN + (clad > 1 ? .78 : .1), end = clad ? LAND + 1.15 : SHOWN + .8;
  const cP = new Float32Array(n * 3), cQ = new Float32Array(n * 4), cX = new Float32Array(n * 4), sP = new Float32Array(n * 3), sQ = new Float32Array(n * 4), sX = new Float32Array(n * 4), shP = new Float32Array((n * 2 + 3) * 4), shO = new Float32Array(n * 2 + 3); for (let i = 0; i < n; i++) cX[i * 4 + 3] = sX[i * 4 + 3] = rnd(); cX[2] = sX[2] = 1;
  const p1 = vec(), p2 = vec(), p3 = vec(), h = vec(), q1 = quat(), q2 = quat(), q3 = quat(), q4 = quat(), y1 = vec(), G = vec(), Gq = quat(), Gi = quat(), sh = quat(), plan = { n, off, end, eye, look, A, B, D, thB, thS, far, cP, cQ, cX, sP, sQ, sX, shP, shO, shades: 0, sweep: -1, all: false, seat: off ? -1 : 1.06, flow: S0, landed: F0, shown: SHOWN, start, len, clad, clasped: clad ? LAND : -1 };
  // Frame number j, from the bottom up: how far it has come in from the side, and how far it's down around the deck. The last one brings the top card.
  plan.ring = (t, j) => { const last = j === clad - 1, a = last ? LAND - .5 : SHOWN - .12 + (LAND - .62 - SHOWN + .12) * (clad > 2 ? j / (clad - 2) : 0), u = at(t, a, a + .5); return clad === 1 ? { on: t >= SHOWN - .12, slide: 1, drop: 1 } : { on: u > 0, slide: out(at(u, 0, .62)), drop: at(u, .56, 1) ** 2.2, land: a + .5 }; };
  const lie = (q, i, k) => mul(q, F, axis(q4, 2, jit[i][2] * k)), spot = (p, at, i, y, k) => { p[0] = at[0] + jit[i][0] * k; p[1] = y; p[2] = at[1] + jit[i][1] * k; return p; }, go = (p, a, b, k, up) => { for (let j = 0; j < 3; j++) p[j] = mix(a[j], b[j], k); p[1] += Math.sin(Math.PI * k) * up; return p; };
  const set = (P, Q, i, p, q) => { P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2]; Q[i * 4] = q[0]; Q[i * 4 + 1] = q[1]; Q[i * 4 + 2] = q[2]; Q[i * 4 + 3] = q[3]; };
  const dark = (x, y, z, k = 1, w = SLEEVE[0], l = L, o = .5) => { const j = plan.shades++; shP[j * 4] = x + y * .1; shP[j * 4 + 1] = z + y * .05; shP[j * 4 + 2] = w * (1 + y * .06); shP[j * 4 + 3] = l * (1 + y * .06); shO[j] = o * k / (1 + y * .55); };
  // The sleeve and the card of number i while they meet: `a` how far they've come, `s` how far the card is in, `d` how far down onto the deck.
  const pair = (i, a, s, d, mid, qm, sq, up) => {
    turn(y1, qm, 0, 1, 0); const o = L * 1.05 * (1 - s); for (let j = 0; j < 3; j++) h[j] = mid[j] + y1[j] * o;
    if (d > 0) { spot(p1, D, i, (i + .5) * thS, 1 - sq); go(p2, mid, p1, d, 0); lie(q1, i, 1 - sq); slerp(q2, qm, q1, inOut(Math.min(1, d * 1.15))); set(sP, sQ, i, p2, q2); set(cP, cQ, i, p2, q2); if (d < 1) dark(p2[0], p2[1], p2[2]); return; }
    lie(q1, i, 1); const b = n - 1 - i; go(p2, spot(p1, B, i, (b + .5) * thS * .3, 1), mid, a, up); slerp(q2, q1, qm, a); set(sP, sQ, i, p2, q2); if (a > 0) dark(p2[0], p2[1], p2[2]);
    go(p3, spot(p1, A, i, (b + .5) * thB, 1), h, a, up); slerp(q3, q1, qm, a); set(cP, cQ, i, p3, q3); if (a > 0) dark(p3[0], p3[1], p3[2]);
  };
  const near = d => Math.min(d, far - 3.4), DA = near(big(.42, .62)), DB = near(big(.58, .60)), DF = near(big(.54, .56) + .8);
  plan.at = t => {
    t = Math.max(0, Math.min(end, t)); plan.shades = 0; const x = off ? done + .02 - t : t, sq = off ? 0 : out(at(t, F0, F0 + .14)); let left = 0, inn = 0;
    for (let i = 0; i < n; i++) {
      if (!i && !off) { // up close
        const k = inOut(at(t, .56, 1.06)), slip = .13 * out(at(t, .52, .7)) + .87 * inOut(at(t, .68, 1.06)), spin = face ? inOut(at(t, 1.12, 1.46)) * Math.PI + inOut(at(t, drop, drop + .42)) * Math.PI : 0, a = inOut(at(t, .06, .56)); front(p3, 0, mix(-.5 * L, .02, k), mix(DA, DB, k)); G.set(p3); mul(q3, qc, axis(q1, 1, mix(-.36, .12, k) - .16 * at(t, 1.06, drop) + spin)); mul(sh, q3, axis(q1, 0, mix(.44, .06, k))); pair(0, a, slip, inOut(at(t, drop, drop + .42)), G, sh, sq, .6);
        sX[0] = .36 * at(t, .3, .56) * (1 - inOut(at(t, .78, 1.08))); sX[1] = -.12 * Math.sin(Math.PI * at(t, 1.06, 1.26)); cX[1] = t > 1.06 ? sX[1] : .16 * Math.sin(Math.PI * at(t, .08, .54)); if (t <= .06) left++; if (t >= drop + .42) inn++; continue;
      }
      const u = at(x, start(i), start(i) + len(i)), l = lane[i]; G[0] = l[0]; G[1] = l[1]; G[2] = l[2]; mul(sh, axis(q1, 0, -.62), axis(q2, 2, l[3])); pair(i, inOut(at(u, 0, .46)), inOut(at(u, .34, .68)), at(u, .62, 1) ** 1.7, G, sh, sq, 1.1);
      sX[i * 4] = .3 * at(u, .1, .34) * (1 - at(u, .5, .7)); sX[i * 4 + 1] = .16 * Math.sin(Math.PI * at(u, .7, 1)); cX[i * 4 + 1] = u > .7 ? sX[i * 4 + 1] : .22 * Math.sin(Math.PI * at(u, 0, .38)); if (u <= 0) left++; if (u >= 1) inn++;
    }
    // Squared up, the finished deck is lifted to the camera and turned in the light.
    const up = inOut(at(t, UP, SHOWN)), P0 = off ? A : D, hh = (off ? thB : thS) * n / 2; if (up > 0) {
      front(p3, 0, .1, DF); mul(q1, qc, axis(q2, 1, mix(-.62, .3, out(at(t, UP + .1, end))))); mul(q3, q1, axis(q2, 0, -.2)); Gi[0] = -F[0]; Gi[3] = F[3]; mul(sh, q3, Gi); slerp(Gq, axis(q1, 0, 0), sh, up); G[0] = P0[0]; G[1] = hh; G[2] = P0[1]; for (let j = 0; j < 3; j++) h[j] = mix(G[j], p3[j], up);
      for (let i = 0; i < n; i++) for (const [P, Q] of off ? [[cP, cQ]] : both) { turn(y1, Gq, P[i * 3] - G[0], P[i * 3 + 1] - G[1], P[i * 3 + 2] - G[2]); q1[0] = Q[i * 4]; q1[1] = Q[i * 4 + 1]; q1[2] = Q[i * 4 + 2]; q1[3] = Q[i * 4 + 3]; mul(q2, Gq, q1); p2[0] = h[0] + y1[0]; p2[1] = h[1] + y1[1]; p2[2] = h[2] + y1[2]; set(P, Q, i, p2, q2); }
    }
    const pile = (at0, k, y) => { if (k > 0) dark(at0[0], y, at0[1], Math.min(1, .45 + k), SLEEVE[0] + .5, L + .5, .8); }, lifted = up * 6; pile(A, left / n, off ? lifted : 0); pile(B, left / n, 0); pile(D, inn / n, off ? 0 : lifted);
    plan.all = up > 0; plan.held = up; plan.sweep = up > 0 ? mix(-.5, 2.1, at(t, SHOWN - .22, SHOWN + .5)) : off ? -1 : mix(-.5, 2.1, at(t, 1.0, 1.5)); return plan;
  }; const both = [[cP, cQ], [sP, sQ]]; return plan;
}
