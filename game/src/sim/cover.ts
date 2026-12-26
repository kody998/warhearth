import { type V3, v3, dist } from './math';
import type { Collision } from './collision';
import type { Nav } from './nav';
const N = 16,
  CELL = 3,
  STEP = 1.3,
  REACH = 1.15;
export interface Nook {
  p: V3;
  /** One bit for each of 16 directions: is there something solid within arm's reach, at crouching and at standing height? */
  lo: number;
  hi: number;
}
/** Every standing place on the map and what it hides you from. Worked out once per map from the navmesh and the collision world. */
export class Cover {
  nooks: Nook[] = [];
  private grid = new Map<string, number[]>();
  constructor(nav: Nav, col: Collision, b: { x: number; z: number }) {
    for (const y of [0.1, 2.6, 3.4, 5.9])
      for (let x = -b.x + 1; x < b.x; x += STEP)
        for (let z = -b.z + 1; z < b.z; z += STEP) {
          const p = nav.near(v3(x, y, z), { x: 0.45, y: 0.5, z: 0.45 });
          if (!p || this.at(p, 0.7)) continue;
          let lo = 0,
            hi = 0;
          for (let i = 0; i < N; i++) {
            const a = (i / N) * Math.PI * 2,
              d = v3(Math.cos(a), 0, Math.sin(a));
            if (col.cast(v3(p.x, p.y + 0.8, p.z), d, REACH)) lo |= 1 << i;
            if (col.cast(v3(p.x, p.y + 1.55, p.z), d, REACH)) hi |= 1 << i;
          }
          const k = this.key(p.x, p.z);
          (this.grid.get(k) || this.grid.set(k, []).get(k)!).push(this.nooks.length);
          this.nooks.push({ p, lo, hi });
        }
  }
  private key(x: number, z: number) {
    return Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
  }
  private at(p: V3, r: number) {
    return this.near(p, r).length > 0;
  }
  near(p: V3, r: number): Nook[] {
    const out: Nook[] = [];
    for (let x = Math.floor((p.x - r) / CELL); x <= Math.floor((p.x + r) / CELL); x++)
      for (let z = Math.floor((p.z - r) / CELL); z <= Math.floor((p.z + r) / CELL); z++)
        for (const i of this.grid.get(x + ',' + z) || []) if (dist(this.nooks[i].p, p) < r) out.push(this.nooks[i]);
    return out;
  }
  /** 0: open towards that place. 1: hides a crouching soldier. 2: hides a standing one. */
  static from(n: Nook, t: V3) {
    const a = Math.atan2(t.z - n.p.z, t.x - n.p.x),
      i = ((Math.round((a / (Math.PI * 2)) * N) % N) + N) % N,
      m = 1 << i;
    return n.hi & m ? 2 : n.lo & m ? 1 : 0;
  }
}
