export interface V3 {
  x: number;
  y: number;
  z: number;
}
export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const copy = (a: V3): V3 => ({ x: a.x, y: a.y, z: a.z });
export const set = (o: V3, a: V3) => {
  o.x = a.x;
  o.y = a.y;
  o.z = a.z;
  return o;
};
export const add = (a: V3, b: V3): V3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const mul = (a: V3, s: number): V3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const mad = (a: V3, b: V3, s: number): V3 => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s });
export const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: V3, b: V3): V3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
export const len = (a: V3) => Math.hypot(a.x, a.y, a.z);
export const dist = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const dist2d = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.z - b.z);
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const approach = (x: number, to: number, d: number) => (x < to ? Math.min(to, x + d) : Math.max(to, x - d));
export const wrap = (a: number) => {
  a = (a + Math.PI) % (Math.PI * 2);
  return a < 0 ? a + Math.PI : a - Math.PI;
};
/** yaw 0 looks along -Z, positive yaw turns left (same convention as three.js cameras). */
export const dirFrom = (yaw: number, pitch: number): V3 => {
  const c = Math.cos(pitch);
  return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c };
};
export const anglesTo = (from: V3, to: V3) => {
  const d = sub(to, from);
  return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
};
export class Rng {
  constructor(private s = 1) {
    this.s = s >>> 0 || 1;
  }
  next() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) {
    return a + (b - a) * this.next();
  }
  int(n: number) {
    return Math.floor(this.next() * n);
  }
  pick<T>(a: readonly T[]): T {
    return a[this.int(a.length)];
  }
  gauss() {
    return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(6.283185 * this.next());
  }
}
/** Closest approach between segment p→p+d and a capsule a-b of radius r. Returns the entry fraction along d or -1. */
export function segCapsule(p: V3, d: V3, a: V3, b: V3, r: number): number {
  const ba = sub(b, a),
    oa = sub(p, a),
    baba = dot(ba, ba),
    bard = dot(ba, d),
    baoa = dot(ba, oa),
    rdoa = dot(d, oa),
    oaoa = dot(oa, oa),
    dd = dot(d, d);
  const A = baba * dd - bard * bard,
    B = baba * rdoa - baoa * bard,
    C = baba * oaoa - baoa * baoa - r * r * baba;
  let h = B * B - A * C;
  if (h >= 0 && A > 1e-9) {
    const t = (-B - Math.sqrt(h)) / A,
      y = baoa + t * bard;
    if (y > 0 && y < baba && t >= 0 && t <= 1) return t;
  }
  let best = -1;
  for (const c of [a, b]) {
    const oc = sub(p, c),
      b2 = dot(d, oc),
      c2 = dot(oc, oc) - r * r;
    h = b2 * b2 - dd * c2;
    if (h > 0) {
      const t = (-b2 - Math.sqrt(h)) / dd;
      if (t >= 0 && t <= 1 && (best < 0 || t < best)) best = t;
    }
  }
  return best;
}
