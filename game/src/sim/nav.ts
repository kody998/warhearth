import { init, NavMeshQuery, type NavMesh } from '@recast-navigation/core';
import { generateSoloNavMesh } from '@recast-navigation/generators';
import { quat } from './collision-math';
import type { Solid } from './solids';
import type { MapData } from './mapkit';
import { type V3, v3, dist } from './math';
const EXT = { x: 1.2, y: 1.4, z: 1.2 };
/** Turns the collision solids into a triangle soup, so bots walk on exactly what the physics stands on. */
function soup(solids: Solid[]) {
  const pos: number[] = [],
    idx: number[] = [];
  for (const s of solids) {
    if (!s.nav) continue;
    const base = pos.length / 3,
      q = quat(s.yaw, s.pitch);
    const rot = (x: number, y: number, z: number) => {
      const ix = q.w * x + q.y * z - q.z * y,
        iy = q.w * y + q.z * x - q.x * z,
        iz = q.w * z + q.x * y - q.y * x,
        iw = -q.x * x - q.y * y - q.z * z;
      pos.push(
        s.c.x + ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
        s.c.y + iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
        s.c.z + iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x,
      );
    };
    if (s.kind === 'box') {
      for (let i = 0; i < 8; i++) rot(i & 1 ? s.h.x : -s.h.x, i & 2 ? s.h.y : -s.h.y, i & 4 ? s.h.z : -s.h.z);
      for (const [a, b, c, d] of [
        [2, 6, 7, 3],
        [0, 1, 5, 4],
        [0, 2, 3, 1],
        [4, 5, 7, 6],
        [0, 4, 6, 2],
        [1, 3, 7, 5],
      ])
        idx.push(base + a, base + b, base + c, base + a, base + c, base + d);
    } else {
      const n = 12;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        rot(Math.cos(a) * s.h.x, -s.h.y, Math.sin(a) * s.h.x);
        rot(Math.cos(a) * s.h.x, s.h.y, Math.sin(a) * s.h.x);
      }
      for (let i = 0; i < n; i++) {
        const a = base + i * 2,
          b = base + ((i + 1) % n) * 2;
        idx.push(a, a + 1, b + 1, a, b + 1, b);
        if (i > 1) idx.push(base + 1, base + i * 2 + 1, base + (i - 1) * 2 + 1);
      }
    }
  }
  return { pos, idx };
}
export class Nav {
  private q: NavMeshQuery;
  mesh: NavMesh;
  static ready: Promise<void> | null = null;
  static init() {
    return (Nav.ready ??= init());
  }
  constructor(solids: Solid[], map: Pick<MapData, 'bounds' | 'drops'>) {
    const { pos, idx } = soup(solids),
      cs = 0.16,
      ch = 0.1;
    const r = generateSoloNavMesh(pos, idx, {
      cs,
      ch,
      walkableRadius: Math.ceil(0.4 / cs),
      walkableHeight: Math.ceil(1.8 / ch),
      walkableClimb: Math.floor(0.4 / ch),
      walkableSlopeAngle: 48,
      maxEdgeLen: 40,
      maxSimplificationError: 1.1,
      minRegionArea: 20,
      mergeRegionArea: 30,
      bounds: [
        [-map.bounds.x - 1, -1, -map.bounds.z - 1],
        [map.bounds.x + 1, 9, map.bounds.z + 1],
      ],
      offMeshConnections: map.drops.map(([a, b]) => ({
        startPosition: v3(...a),
        endPosition: v3(...b),
        radius: 0.6,
        bidirectional: false,
        flags: 1,
      })),
    });
    if (!r.success) throw new Error('navmesh: ' + r.error);
    this.mesh = r.navMesh;
    this.q = new NavMeshQuery(this.mesh, { maxNodes: 4096 });
  }
  near(p: V3, ext = EXT): V3 | null {
    const r = this.q.findClosestPoint(p, { halfExtents: ext });
    return r.success && r.polyRef ? r.point : null;
  }
  /** Corner points from a to b, or null when b cannot be reached. */
  path(a: V3, b: V3): V3[] | null {
    const r = this.q.computePath(a, b, { halfExtents: EXT, maxPathPolys: 512, maxStraightPathPoints: 96 });
    if (!r.success || r.path.length < 1) return null;
    const e = r.path[r.path.length - 1];
    if (Math.hypot(e.x - b.x, e.z - b.z) > 1.3 || Math.abs(e.y - b.y) > 1.6) return null;
    return r.path.map((p) => v3(p.x, p.y, p.z));
  }
  static length(p: V3[]) {
    let l = 0;
    for (let i = 1; i < p.length; i++) l += dist(p[i - 1], p[i]);
    return l;
  }
}
