import type { V3 } from '../../sim/math';
import type { Collision } from '../../sim/collision';
/** Joint order shared with soldiers.ts. */
export const J = {
  head: 0,
  neck: 1,
  chest: 2,
  hips: 3,
  shL: 4,
  shR: 5,
  elL: 6,
  elR: 7,
  haL: 8,
  haR: 9,
  hpL: 10,
  hpR: 11,
  knL: 12,
  knR: 13,
  ftL: 14,
  ftR: 15,
} as const;
const BONES: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [1, 4],
  [1, 5],
  [2, 4],
  [2, 5],
  [4, 5],
  [3, 10],
  [3, 11],
  [10, 11],
  [2, 10],
  [2, 11],
  [4, 10],
  [5, 11],
  [4, 11],
  [5, 10],
  [0, 4],
  [0, 5],
  [0, 2],
  [1, 3],
  [4, 6],
  [5, 7],
  [6, 8],
  [7, 9],
  [10, 12],
  [11, 13],
  [12, 14],
  [13, 15],
];
const KEEP: [number, number, number][] = [
  [12, 13, 0.16],
  [14, 15, 0.18],
  [14, 10, 0.38],
  [15, 11, 0.38],
  [8, 4, 0.24],
  [9, 5, 0.24],
  [6, 3, 0.2],
  [7, 3, 0.2],
  [12, 4, 0.3],
  [13, 5, 0.3],
  [8, 9, 0.1],
  [0, 12, 0.45],
  [0, 13, 0.45],
];
const RAD = [0.11, 0.08, 0.14, 0.13, 0.1, 0.1, 0.06, 0.06, 0.05, 0.05, 0.12, 0.12, 0.075, 0.075, 0.07, 0.07];
/** Verlet body: falls, folds, slides down walls and stairs, then goes to sleep. */
export class Ragdoll {
  p: Float32Array;
  private q: Float32Array;
  private len: number[];
  private pose: [number, number, number][] = [];
  private t = 0;
  private acc = 0;
  asleep = false;
  private still = 0;
  constructor(
    joints: V3[],
    vel: V3,
    hit: V3,
    dir: V3,
    force: number,
    private col: Collision,
  ) {
    const n = joints.length,
      dt = 1 / 60;
    this.p = new Float32Array(n * 3);
    this.q = new Float32Array(n * 3);
    joints.forEach((j, i) => {
      this.p.set([j.x, j.y, j.z], i * 3);
      const d = Math.hypot(j.x - hit.x, j.y - hit.y, j.z - hit.z),
        k = force * Math.exp(-d * d * 7),
        up = force * 0.1 * Math.exp(-d * d * 7),
        r = () => (Math.random() - 0.5) * 0.5;
      this.q.set(
        [
          j.x - (vel.x * 0.85 + dir.x * k + r()) * dt,
          j.y - (vel.y * 0.5 + dir.y * k * 0.5 + up) * dt,
          j.z - (vel.z * 0.85 + dir.z * k + r()) * dt,
        ],
        i * 3,
      );
    });
    const D = (a: number, b: number) =>
      Math.hypot(joints[a].x - joints[b].x, joints[a].y - joints[b].y, joints[a].z - joints[b].z);
    this.len = BONES.map(([a, b]) => D(a, b));
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++)
        if (!BONES.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) this.pose.push([a, b, D(a, b)]);
  }
  update(dt: number) {
    if (this.asleep) return;
    this.acc = Math.min(this.acc + dt, 0.08);
    while (this.acc >= 1 / 60) {
      this.acc -= 1 / 60;
      this.step();
    }
  }
  private pull(a: number, b: number, L: number, k: number, min = false) {
    const p = this.p,
      i = a * 3,
      j = b * 3,
      x = p[j] - p[i],
      y = p[j + 1] - p[i + 1],
      z = p[j + 2] - p[i + 2],
      d = Math.hypot(x, y, z) || 1e-5;
    if (min && d > L) return;
    const f = ((d - L) / d) * 0.5 * k;
    p[i] += x * f;
    p[i + 1] += y * f;
    p[i + 2] += z * f;
    p[j] -= x * f;
    p[j + 1] -= y * f;
    p[j + 2] -= z * f;
  }
  private step() {
    const { p, q } = this,
      n = p.length / 3,
      h = 1 / 60;
    this.t += h;
    const o = new Float32Array(p);
    let move = 0;
    for (let i = 0; i < n * 3; i += 3) {
      for (let c = 0; c < 3; c++) {
        const v = (p[i + c] - q[i + c]) * 0.992;
        q[i + c] = p[i + c];
        p[i + c] += v;
      }
      p[i + 1] -= 9.81 * h * h * 1.15;
    }
    const stiff = Math.max(0, 0.34 * (1 - this.t / 0.55));
    for (let it = 0; it < 7; it++) {
      if (stiff > 0) for (const [a, b, L] of this.pose) this.pull(a, b, L, stiff * 0.16);
      for (let k = 0; k < BONES.length; k++) this.pull(BONES[k][0], BONES[k][1], this.len[k], 1);
      for (const [a, b, L] of KEEP) this.pull(a, b, L, 0.6, true);
      this.hinge(10, 12, 14, 1);
      this.hinge(11, 13, 15, 1);
      this.hinge(4, 6, 8, -1);
      this.hinge(5, 7, 9, -1);
    }
    for (let i = 0; i < n; i++) {
      const k = i * 3,
        r = RAD[i];
      let sx = o[k],
        sy = o[k + 1],
        sz = o[k + 2];
      for (let pass = 0; pass < 2; pass++) {
        const dx = p[k] - sx,
          dy = p[k + 1] - sy,
          dz = p[k + 2] - sz,
          L = Math.hypot(dx, dy, dz);
        if (L < 1e-5) break;
        const d = { x: dx / L, y: dy / L, z: dz / L },
          c = this.col.cast({ x: sx, y: sy, z: sz }, d, L + r, false);
        if (!c) break;
        this.contact(k, c.p, c.n, r);
      }
      const g = this.col.cast({ x: p[k], y: p[k + 1] + 0.25, z: p[k + 2] }, { x: 0, y: -1, z: 0 }, 0.25 + r, false);
      if (g && g.n.y > 0.3) this.contact(k, g.p, g.n, r);
      move = Math.max(move, Math.hypot(p[k] - o[k], p[k + 1] - o[k + 1], p[k + 2] - o[k + 2]));
    }
    this.still = move < 0.0035 ? this.still + h : 0;
    if (this.still > 0.35 || this.t > 7) this.asleep = true;
  }
  private contact(k: number, pt: V3, m: V3, r: number) {
    const { p, q } = this,
      pen = r - ((p[k] - pt.x) * m.x + (p[k + 1] - pt.y) * m.y + (p[k + 2] - pt.z) * m.z);
    if (pen <= 0) return;
    p[k] += m.x * pen;
    p[k + 1] += m.y * pen;
    p[k + 2] += m.z * pen;
    const vx = p[k] - q[k],
      vy = p[k + 1] - q[k + 1],
      vz = p[k + 2] - q[k + 2],
      vn = vx * m.x + vy * m.y + vz * m.z,
      fr = 0.55;
    q[k] = p[k] - (vx - vn * m.x) * fr;
    q[k + 1] = p[k + 1] - (vy - vn * m.y) * fr;
    q[k + 2] = p[k + 2] - (vz - vn * m.z) * fr;
  }
  /** Knees fold back and elbows fold forward relative to the chest. */
  private hinge(a: number, b: number, c: number, s: number) {
    const f = this.front(),
      p = this.p,
      A = a * 3,
      B = b * 3,
      C = c * 3,
      mx = (p[A] + p[C]) / 2,
      my = (p[A + 1] + p[C + 1]) / 2,
      mz = (p[A + 2] + p[C + 2]) / 2,
      d = ((p[B] - mx) * f[0] + (p[B + 1] - my) * f[1] + (p[B + 2] - mz) * f[2]) * s;
    if (d < 0.015) {
      const k = (0.015 - d) * 0.35 * s;
      for (let i = 0; i < 3; i++) {
        p[B + i] += f[i] * k;
        p[A + i] -= f[i] * k * 0.5;
        p[C + i] -= f[i] * k * 0.5;
      }
    }
  }
  private front(): [number, number, number] {
    const p = this.p,
      g = (i: number, c: number) => p[i * 3 + c],
      ux = g(1, 0) - g(3, 0),
      uy = g(1, 1) - g(3, 1),
      uz = g(1, 2) - g(3, 2),
      rx = g(4, 0) - g(5, 0) + g(10, 0) - g(11, 0),
      ry = g(4, 1) - g(5, 1) + g(10, 1) - g(11, 1),
      rz = g(4, 2) - g(5, 2) + g(10, 2) - g(11, 2),
      x = ry * uz - rz * uy,
      y = rz * ux - rx * uz,
      z = rx * uy - ry * ux,
      l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  }
}
