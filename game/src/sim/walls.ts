import type { Box, MapData } from './mapkit';
import type { V3 } from './math';
/** What a wall is built of decides how much it takes to open it up. */
export type WallKind = 'board' | 'timber' | 'plaster' | 'brick';
/** Strength of one cell, in points of damage. Brick is safe from small arms in practice, not from a launcher. */
export const TOUGH: Record<WallKind, number> = { board: 42, timber: 78, plaster: 58, brick: 420 };
/** How easily a round passes, on top of what the surface itself allows. */
export const GIVE: Record<WallKind, number> = { board: 1.6, timber: 1.7, plaster: 1.5, brick: 0.9 };
const CELL = 0.5;
/** A wall that can be broken: one box of the map seen as a grid of cells, `nx` along it and `ny` up it. */
export interface Wall {
  id: number;
  box: number;
  kind: WallKind;
  nx: number;
  ny: number;
  /** The box axis the wall runs along: 0 is its x, 2 its z. */
  axis: 0 | 2;
  len: number;
  high: number;
  thick: number;
  c: V3;
  /** Unit vector along the wall, level. */
  u: V3;
  yaw: number;
  /** Cells that hang on to something other than this wall. */
  tied: Uint8Array;
}
const kindOf = (b: Box, t: number): WallKind | null =>
  b.mat === 'planks'
    ? t <= 0.1
      ? 'board'
      : 'timber'
    : b.mat === 'paper' || b.mat === 'plaster'
      ? 'plaster'
      : b.mat === 'brick' || b.mat === 'render'
        ? 'brick'
        : null;
const cache = new WeakMap<MapData, Wall[]>();
/** Every wall of a map that can come down: thin, upright, inside the bounds, and not steel or poured concrete. */
export function wallsOf(map: MapData): Wall[] {
  const had = cache.get(map);
  if (had) return had;
  const out: Wall[] = [];
  map.boxes.forEach((b, box) => {
    if (b.ghost || b.hidden || b.clip || b.pitch) return;
    const [x, high, z] = b.s,
      thick = Math.min(x, z),
      len = Math.max(x, z),
      kind = kindOf(b, thick);
    if (!kind || thick > 0.32 || len < 0.85 || high < 0.75) return;
    if (Math.abs(b.c[0]) > map.bounds.x - 0.7 || Math.abs(b.c[2]) > map.bounds.z - 0.7) return;
    const axis = x >= z ? 0 : 2,
      yaw = b.yaw || 0,
      cs = Math.cos(yaw),
      sn = Math.sin(yaw),
      u = axis === 0 ? { x: cs, y: 0, z: -sn } : { x: sn, y: 0, z: cs },
      nx = Math.max(2, Math.round(len / CELL)),
      ny = Math.max(2, Math.round(high / CELL));
    out.push({
      id: out.length,
      box,
      kind,
      nx,
      ny,
      axis,
      len,
      high,
      thick,
      c: { x: b.c[0], y: b.c[1], z: b.c[2] },
      u,
      yaw,
      tied: new Uint8Array(nx * ny),
    });
  });
  for (const w of out) tie(map, w);
  cache.set(map, out);
  return out;
}
/** Finds the edge cells with ground, a neighbour or a ceiling to hold on to. */
function tie(map: MapData, w: Wall) {
  const r = Math.hypot(w.len, w.high) / 2 + 0.2,
    near = map.boxes.filter(
      (b, i) =>
        i !== w.box &&
        !b.ghost &&
        !b.clip &&
        Math.hypot(b.c[0] - w.c.x, b.c[1] - w.c.y, b.c[2] - w.c.z) < r + Math.hypot(...b.s) / 2,
    ),
    solid = (s: number, h: number) => {
      const p = [w.c.x + w.u.x * s, w.c.y + h, w.c.z + w.u.z * s];
      if (p[1] < 0.05) return true;
      return near.some((b) => {
        const dx = p[0] - b.c[0],
          dz = p[2] - b.c[2],
          c = Math.cos(b.yaw || 0),
          n = Math.sin(b.yaw || 0);
        return (
          Math.abs(p[1] - b.c[1]) < b.s[1] / 2 + 0.02 &&
          Math.abs(dx * c - dz * n) < b.s[0] / 2 + 0.02 &&
          Math.abs(dx * n + dz * c) < b.s[2] / 2 + 0.02
        );
      });
    };
  for (let j = 0; j < w.ny; j++)
    for (let i = 0; i < w.nx; i++) {
      const s = ((i + 0.5) / w.nx - 0.5) * w.len,
        h = ((j + 0.5) / w.ny - 0.5) * w.high;
      if (
        (j === 0 && solid(s, -w.high / 2 - 0.05)) ||
        (j === w.ny - 1 && solid(s, w.high / 2 + 0.05)) ||
        (i === 0 && solid(-w.len / 2 - 0.05, h)) ||
        (i === w.nx - 1 && solid(w.len / 2 + 0.05, h))
      )
        w.tied[j * w.nx + i] = 1;
    }
}
/** Middle of a cell, in the world. */
export const cellAt = (w: Wall, k: number): V3 => {
  const s = (((k % w.nx) + 0.5) / w.nx - 0.5) * w.len,
    h = ((Math.floor(k / w.nx) + 0.5) / w.ny - 0.5) * w.high;
  return { x: w.c.x + w.u.x * s, y: w.c.y + h, z: w.c.z + w.u.z * s };
};
/** The cell a point on the wall belongs to. */
export const cellOf = (w: Wall, p: V3) => {
  const s = (p.x - w.c.x) * w.u.x + (p.z - w.c.z) * w.u.z,
    f = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(v * n)));
  return f((p.y - w.c.y) / w.high + 0.5, w.ny) * w.nx + f(s / w.len + 0.5, w.nx);
};
/** The state of one wall during a match. */
export class Broken {
  hp: Float32Array;
  gone: Uint8Array;
  left: number;
  constructor(public wall: Wall) {
    const n = wall.nx * wall.ny;
    this.hp = new Float32Array(n).fill(TOUGH[wall.kind]);
    this.gone = new Uint8Array(n);
    this.left = n;
  }
  /** Takes out the cells worn through since last time, and any that no longer hang on to anything. Returns them. */
  settle(): number[] {
    const { nx, ny, tied } = this.wall,
      out: number[] = [];
    for (let k = 0; k < this.hp.length; k++)
      if (!this.gone[k] && this.hp[k] <= 0) {
        this.gone[k] = 1;
        out.push(k);
      }
    if (!out.length) return out;
    const held = new Uint8Array(this.gone.length),
      todo: number[] = [];
    for (let k = 0; k < held.length; k++)
      if (tied[k] && !this.gone[k]) {
        held[k] = 1;
        todo.push(k);
      }
    while (todo.length) {
      const k = todo.pop()!,
        i = k % nx,
        j = (k - i) / nx;
      for (const [a, b] of [
        [i - 1, j],
        [i + 1, j],
        [i, j - 1],
        [i, j + 1],
      ]) {
        const q = b * nx + a;
        if (a < 0 || b < 0 || a >= nx || b >= ny || held[q] || this.gone[q]) continue;
        held[q] = 1;
        todo.push(q);
      }
    }
    for (let k = 0; k < held.length; k++)
      if (!held[k] && !this.gone[k]) {
        this.gone[k] = 1;
        this.hp[k] = 0;
        out.push(k);
      }
    this.left -= out.length;
    return out;
  }
}
