import * as THREE from 'three/webgpu';
import type { MapData } from '../../sim/map';
import type { Face } from '../../shared/faces';
import { cellAt, wallsOf, type Wall, type WallKind } from '../../sim/walls';
/** Where a face of the level sits inside its merged mesh. */
export interface Slot {
  mesh: THREE.Mesh;
  k: number;
  coat: boolean;
}
type P2 = [number, number];
/** How far a break wanders off the grid, in cells, and how many teeth it has along one cell. */
const TEAR: Record<WallKind, { a: number; m: number }> = {
  board: { a: 0.3, m: 5 },
  timber: { a: 0.32, m: 5 },
  plaster: { a: 0.14, m: 3 },
  brick: { a: 0.12, m: 4 },
};
/** The same number every time for the same corner, so both sides of a break and both skins of a wall agree. */
const rnd = (...k: number[]) => {
  let h = 2166136261;
  for (const v of k) h = Math.imul(h ^ (v + 101), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
};
class Buf {
  p: number[] = [];
  n: number[] = [];
  uv: number[] = [];
  st: number[] = [];
  ud: number[] = [];
  ed: number[] = [];
  lm: number[] = [];
  pa: number[] = [];
  ix: number[] = [];
  constructor(public slot: Slot) {}
  get count() {
    return this.p.length / 3;
  }
  tri(a: number, b: number, c: number) {
    this.ix.push(a, b, c);
  }
  build(lit: boolean) {
    const g = new THREE.BufferGeometry(),
      f = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k));
    f('position', this.p, 3);
    f('normal', this.n, 3);
    f('uv', this.uv, 2);
    f('st', this.st, 4);
    f('udir', this.ud, 4);
    g.setAttribute('edge', new THREE.BufferAttribute(new Uint8Array(this.ed), 4, true));
    if (lit) f('lmuv', this.lm, 2);
    if (this.slot.coat) f('paint', this.pa, 4);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.ix), 1));
    return g;
  }
}
/** A strip of trim fixed to a wall: slices of it go with the cells behind them. */
interface Trim {
  faces: number[];
  /** True when it runs along the wall, false when it stands upright. */
  along: boolean;
  cuts: number[];
  cells: number[];
}
/** Draws broken walls. A wall still whole is part of the level's merged meshes; once broken it is cut out of them and redrawn as what is left. */
export class Breaks {
  walls: Wall[];
  private open = new Map<number, THREE.Mesh[]>();
  private cut = new Map<number, number[]>();
  private byBox = new Map<number, number[]>();
  private trims = new Map<number, Trim[]>();
  private stale = false;
  private wait = 0;
  constructor(
    private map: MapData,
    private faces: Face[],
    private slots: (Slot | undefined)[],
    private edges: number[][],
    private size: { width: number; height: number },
    private group: THREE.Group,
    private statics: (o: THREE.Object3D) => void,
    private sun: THREE.DirectionalLight,
  ) {
    this.walls = wallsOf(map);
    faces.forEach((f, i) => {
      if (f.box < 0) return;
      const l = this.byBox.get(f.box);
      if (l) l.push(i);
      else this.byBox.set(f.box, [i]);
    });
  }
  /** Takes a face out of the merged mesh, or puts it back. */
  private face(i: number, on: boolean) {
    const s = this.slots[i];
    if (!s) return;
    const ix = s.mesh.geometry.index!,
      a = ix.array as Uint32Array,
      v = s.k * 4;
    a.set(on ? [v, v + 1, v + 2, v, v + 2, v + 3] : [v, v, v, v, v, v], s.k * 6);
    ix.addUpdateRange(s.k * 6, 6);
    ix.needsUpdate = true;
  }
  private put(b: Buf, fi: number, p: THREE.Vector3, n?: THREE.Vector3, raw = false, duv: P2 = [0, 0]) {
    const f = this.faces[fi],
      dx = p.x - f.o.x,
      dy = p.y - f.o.y,
      dz = p.z - f.o.z,
      S = (dx * f.u.x + dy * f.u.y + dz * f.u.z) / (f.w * f.w),
      T = (dx * f.v.x + dy * f.v.y + dz * f.v.z) / (f.h * f.h),
      e = raw ? [0, 0, 0, 0] : this.edges[fi];
    b.p.push(p.x, p.y, p.z);
    if (n) b.n.push(n.x, n.y, n.z);
    else b.n.push(f.n.x, f.n.y, f.n.z);
    b.uv.push(f.uo + f.w * S + duv[0], f.vo + f.h * T + duv[1]);
    b.st.push(S * f.w, T * f.h, f.w, f.h);
    b.ud.push(f.u.x / f.w, f.u.y / f.w, f.u.z / f.w, 1);
    b.ed.push(e[0] * 255, e[1] * 255, e[2] * 255, e[3] * 255);
    // Paint stops at the skin: a break shows bare stuff.
    if (f.paint && !raw) b.pa.push(...f.paint, 1);
    else b.pa.push(0, 0, 0, 0);
    if (f.lm)
      b.lm.push(
        (f.lm.x + 0.5 + Math.min(1, Math.max(0, S)) * (f.lm.nx - 1)) / this.size.width,
        (f.lm.y + 0.5 + Math.min(1, Math.max(0, T)) * (f.lm.ny - 1)) / this.size.height,
      );
    else b.lm.push(0, 0);
    return b.count - 1;
  }
  /** Part of one rectangle of the level. */
  private piece(b: Buf, fi: number, s0: number, s1: number, t0: number, t1: number) {
    const f = this.faces[fi],
      at = (s: number, t: number) =>
        this.put(
          b,
          fi,
          new THREE.Vector3(
            f.o.x + f.u.x * s + f.v.x * t,
            f.o.y + f.u.y * s + f.v.y * t,
            f.o.z + f.u.z * s + f.v.z * t,
          ),
        ),
      q = [at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)];
    b.tri(q[0], q[1], q[2]);
    b.tri(q[0], q[2], q[3]);
  }
  /** Finds the trim fixed to a wall, once. */
  private trimOf(w: Wall): Trim[] {
    const had = this.trims.get(w.id);
    if (had) return had;
    const out: Trim[] = [],
      nx = w.u.z,
      nz = -w.u.x;
    this.map.boxes.forEach((b, bi) => {
      if (!b.ghost || !this.byBox.has(bi) || b.pitch) return;
      const dx = b.c[0] - w.c.x,
        dz = b.c[2] - w.c.z,
        s = dx * w.u.x + dz * w.u.z,
        d = dx * nx + dz * nz,
        h = b.c[1] - w.c.y,
        c = Math.cos(b.yaw || 0),
        n = Math.sin(b.yaw || 0),
        // Half sizes of the strip seen along the wall and through it.
        hs = (Math.abs(c * w.u.x - n * w.u.z) * b.s[0] + Math.abs(n * w.u.x + c * w.u.z) * b.s[2]) / 2,
        hd = (Math.abs(c * nx - n * nz) * b.s[0] + Math.abs(n * nx + c * nz) * b.s[2]) / 2,
        hh = b.s[1] / 2;
      if (Math.abs(d) - hd > w.thick / 2 + 0.05 || Math.abs(d) > w.thick / 2 + 0.35) return;
      if (Math.abs(s) > w.len / 2 + 0.05 || Math.abs(h) > w.high / 2 + 0.12) return;
      const along = hs >= hh,
        half = along ? hs : hh,
        mid = along ? s : h,
        full = along ? w.len : w.high,
        N = along ? w.nx : w.ny,
        cuts = [0],
        cells: number[] = [],
        clampI = (v: number, m: number) => Math.min(m - 1, Math.max(0, Math.floor(v * m)));
      for (let i = 1; i < N; i++) {
        const t = ((i / N - 0.5) * full - (mid - half)) / (2 * half);
        if (t > 0.02 && t < 0.98) cuts.push(t);
      }
      cuts.push(1);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const q = mid - half + (cuts[i] + cuts[i + 1]) * half,
          a = clampI((along ? q : s) / w.len + 0.5, w.nx),
          j = clampI((along ? h : q) / w.high + 0.5, w.ny);
        cells.push(j * w.nx + a);
      }
      out.push({ faces: this.byBox.get(bi)!, along, cuts, cells });
    });
    this.trims.set(w.id, out);
    return out;
  }
  /** Redraws one wall with the given cells missing. */
  show(id: number, gone: Uint8Array) {
    const w = this.walls[id],
      fs = this.byBox.get(w.box);
    if (!fs) return;
    const cutNow = this.cut.get(id) || [],
      hide = (i: number) => {
        if (cutNow.includes(i)) return;
        cutNow.push(i);
        this.face(i, false);
      };
    this.cut.set(id, cutNow);
    for (const i of fs) hide(i);
    const bufs = new Map<THREE.Mesh, Buf>(),
      buf = (fi: number) => {
        const s = this.slots[fi];
        if (!s) return null;
        let b = bufs.get(s.mesh);
        if (!b) bufs.set(s.mesh, (b = new Buf(s)));
        return b;
      },
      { nx, ny, u } = w,
      N = new THREE.Vector3(u.z, 0, -u.x),
      cw = w.len / nx,
      ch = w.high / ny,
      { a: A, m: M } = TEAR[w.kind],
      live = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && !gone[j * nx + i];
    const corner = (i: number, j: number, side: number): P2 => {
      const x = i > 0 && i < nx,
        y = j > 0 && j < ny,
        k = x && y ? 0.07 : 0;
      return [
        (i / nx - 0.5) * w.len + (x ? (rnd(id, i, j, 1) * 0.24 + rnd(id, i, j, 3, side) * k) * cw : 0),
        (j / ny - 0.5) * w.high + (y ? (rnd(id, i, j, 2) * 0.24 + rnd(id, i, j, 4, side) * k) * ch : 0),
      ];
    };
    /** The line between two neighbouring corners, torn. `up` runs up the wall, otherwise along it. */
    const line = (i: number, j: number, up: boolean, side: number): P2[] => {
      const a = corner(i, j, side),
        b = up ? corner(i, j + 1, side) : corner(i + 1, j, side);
      if (up ? i === 0 || i === nx : j === 0 || j === ny) return [a, b];
      const out = [a];
      for (let q = 1; q <= M; q++) {
        const t = (q + rnd(id, i, j, +up, q, 7) * 0.3) / (M + 1),
          o = (rnd(id, i, j, +up, q, 5) * A + rnd(id, i, j, +up, q, 6, side) * 0.05) * (up ? cw : ch);
        out.push([a[0] + (b[0] - a[0]) * t + (up ? o : 0), a[1] + (b[1] - a[1]) * t + (up ? 0 : o)]);
      }
      out.push(b);
      return out;
    };
    const at = (p: P2, side: number) =>
      new THREE.Vector3(
        w.c.x + u.x * p[0] + N.x * side * (w.thick / 2),
        w.c.y + p[1],
        w.c.z + u.z * p[0] + N.z * side * (w.thick / 2),
      );
    const skin: Record<number, number> = {};
    for (const fi of fs) {
      const f = this.faces[fi],
        d = f.n.x * N.x + f.n.z * N.z,
        e = f.n.x * u.x + f.n.z * u.z,
        b = buf(fi);
      if (!b) continue;
      if (Math.abs(d) > 0.9) {
        const side = Math.sign(d);
        skin[side] = fi;
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++) {
            if (!live(i, j)) continue;
            const ring = [
              ...line(i, j, false, side).slice(0, -1),
              ...line(i + 1, j, true, side).slice(0, -1),
              ...line(i, j + 1, false, side)
                .reverse()
                .slice(0, -1),
              ...line(i, j, true, side).reverse().slice(0, -1),
            ];
            const c: P2 = [0, 0];
            for (const q of ring) {
              c[0] += q[0] / ring.length;
              c[1] += q[1] / ring.length;
            }
            const m = this.put(b, fi, at(c, side)),
              v = ring.map((q) => this.put(b, fi, at(q, side)));
            // Along u then up is anticlockwise seen from the side N points away from.
            v.forEach((q, k) => {
              const r = v[(k + 1) % v.length];
              if (side < 0) b.tri(m, q, r);
              else b.tri(m, r, q);
            });
          }
      } else if (Math.abs(e) > 0.9) {
        // The two ends of the wall, row by row.
        const i = e > 0 ? nx - 1 : 0,
          I = e > 0 ? nx : 0;
        for (let j = 0; j < ny; j++) {
          if (!live(i, j)) continue;
          const f0 = (corner(I, j, 0)[1] + w.high / 2) / w.high,
            f1 = (corner(I, j + 1, 0)[1] + w.high / 2) / w.high;
          this.piece(b, fi, 0, 1, f0, f1);
        }
      } else {
        const j = f.n.y > 0 ? ny - 1 : 0,
          J = f.n.y > 0 ? ny : 0,
          byU = Math.abs(f.u.x * u.x + f.u.z * u.z) / f.w > 0.9,
          fwd = byU ? f.u.x * u.x + f.u.z * u.z > 0 : f.v.x * u.x + f.v.z * u.z > 0;
        for (let i = 0; i < nx; i++) {
          if (!live(i, j)) continue;
          let a = (corner(i, J, 0)[0] + w.len / 2) / w.len,
            z = (corner(i + 1, J, 0)[0] + w.len / 2) / w.len;
          if (!fwd) [a, z] = [1 - z, 1 - a];
          if (byU) this.piece(b, fi, a, z, 0, 1);
          else this.piece(b, fi, 0, 1, a, z);
        }
      }
    }
    // The thickness of the wall, seen round the edge of a hole.
    const front = skin[1],
      back = skin[-1];
    if (front !== undefined && back !== undefined) {
      const b = buf(front)!;
      const rim = (i: number, j: number, up: boolean, sign: number) => {
        const F = line(i, j, up, 1),
          B = line(i, j, up, -1);
        for (let k = 0; k + 1 < F.length; k++) {
          const e = [F[k + 1][0] - F[k][0], F[k + 1][1] - F[k][1]],
            l = Math.hypot(e[0], e[1]) || 1;
          // Square to the tear, towards the side that is gone.
          let ns = e[1] / l,
            nh = -e[0] / l;
          if ((up ? ns : nh) * sign < 0) {
            ns = -ns;
            nh = -nh;
          }
          const n = new THREE.Vector3(u.x * ns, nh, u.z * ns),
            off: P2 = [ns * w.thick, nh * w.thick],
            p = [at(F[k], 1), at(F[k + 1], 1), at(B[k + 1], -1), at(B[k], -1)],
            q = [
              this.put(b, front, p[0], n, true),
              this.put(b, front, p[1], n, true),
              this.put(b, back, p[2], n, true, off),
              this.put(b, back, p[3], n, true, off),
            ],
            g = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));
          if (g.dot(n) > 0) {
            b.tri(q[0], q[1], q[2]);
            b.tri(q[0], q[2], q[3]);
          } else {
            b.tri(q[0], q[2], q[1]);
            b.tri(q[0], q[3], q[2]);
          }
        }
      };
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          if (i && live(i - 1, j) !== live(i, j)) rim(i, j, true, live(i, j) ? -1 : 1);
          if (j && live(i, j - 1) !== live(i, j)) rim(i, j, false, live(i, j) ? -1 : 1);
        }
    }
    for (const t of this.trimOf(w)) {
      if (!t.cells.some((c) => gone[c])) continue;
      for (const fi of t.faces) {
        const f = this.faces[fi],
          b = buf(fi);
        hide(fi);
        if (!b) continue;
        const run = (v: Face['u'], l: number) => (t.along ? (v.x * u.x + v.z * u.z) / l : v.y / l),
          a = run(f.u, f.w),
          z = run(f.v, f.h);
        t.cells.forEach((c, k) => {
          if (gone[c]) return;
          let [p, q] = [t.cuts[k], t.cuts[k + 1]];
          if (Math.abs(a) > 0.9) {
            if (a < 0) [p, q] = [1 - q, 1 - p];
            this.piece(b, fi, p, q, 0, 1);
          } else if (Math.abs(z) > 0.9) {
            if (z < 0) [p, q] = [1 - q, 1 - p];
            this.piece(b, fi, 0, 1, p, q);
          } else {
            const n = t.along ? f.n.x * u.x + f.n.z * u.z : f.n.y;
            if (k === (n > 0 ? t.cells.length - 1 : 0)) this.piece(b, fi, 0, 1, 0, 1);
          }
        });
      }
    }
    const old = this.open.get(id) || [],
      now: THREE.Mesh[] = [];
    for (const [src, b] of bufs) {
      if (!b.ix.length) continue;
      const g = b.build(!!src.geometry.attributes.lmuv),
        had = old.find((m) => m.material === src.material);
      if (had) {
        had.geometry.dispose();
        had.geometry = g;
        now.push(had);
      } else {
        const m = new THREE.Mesh(g, src.material);
        m.name = 'map:broken';
        this.statics(m);
        this.group.add(m);
        now.push(m);
      }
    }
    for (const m of old)
      if (!now.includes(m)) {
        this.group.remove(m);
        m.geometry.dispose();
      }
    this.open.set(id, now);
    this.stale = true;
  }
  /** Every wall whole again. */
  mend() {
    if (!this.cut.size) return;
    for (const l of this.cut.values()) for (const i of l) this.face(i, true);
    this.cut.clear();
    this.drop();
    this.stale = true;
    this.wait = 0;
  }
  private drop() {
    for (const l of this.open.values())
      for (const m of l) {
        this.group.remove(m);
        m.geometry.dispose();
      }
    this.open.clear();
  }
  /** Lets sunlight through new holes. The sun's map covers the whole level, so it is redrawn a few times a second at most. */
  update(dt: number) {
    this.wait -= dt;
    if (!this.stale || this.wait > 0) return;
    this.stale = false;
    this.wait = 0.3;
    this.sun.shadow.needsUpdate = true;
  }
  dispose() {
    this.drop();
  }
  middle(wall: number, cell: number) {
    return cellAt(this.walls[wall], cell);
  }
}
