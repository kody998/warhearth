import type { MapData, Mat } from '../sim/map';
import type { V3 } from '../sim/math';
import { quat } from '../sim/collision-math';
/** One drawn rectangle of the level. The light baker and the renderer both build from this list, so lightmap coordinates always agree. */
export interface Face {
  mat: Mat | 'ground';
  o: V3;
  u: V3;
  v: V3;
  n: V3;
  w: number;
  h: number;
  /** origin of the material's UVs, in metres */ uo: number;
  vo: number;
  box: number;
  paint?: [number, number, number];
  lm: { x: number; y: number; nx: number; ny: number } | null;
}
export const LM_WIDTH = 2048;
/** The lit ground plane: the playable area and a little beyond it. */
export const groundOf = (map: MapData) => {
  const more = map.deck || map.close ? 8 : 1,
    x = map.bounds.x + more,
    z = map.bounds.z + more;
  return { x0: -x, z0: -z, w: x * 2, d: z * 2 };
};
const DENS = 8;
export function facesOf(map: MapData): { faces: Face[]; width: number; height: number } {
  const GROUND = groundOf(map);
  const faces: Face[] = [
    {
      mat: 'ground',
      o: { x: GROUND.x0, y: 0, z: GROUND.z0 + GROUND.d },
      u: { x: GROUND.w, y: 0, z: 0 },
      v: { x: 0, y: 0, z: -GROUND.d },
      n: { x: 0, y: 1, z: 0 },
      w: GROUND.w,
      h: GROUND.d,
      uo: 0,
      vo: 0,
      box: -1,
      lm: null,
    },
  ];
  map.boxes.forEach((b, bi) => {
    if (b.hidden || b.clip) return;
    const q = quat(b.yaw || 0, b.pitch || 0),
      [sx, sy, sz] = b.s,
      // Walls that share a direction share one run of brickwork, whichever way they are turned.
      straight = !b.pitch;
    const rot = (x: number, y: number, z: number): V3 => {
      const ix = q.w * x + q.y * z - q.z * y,
        iy = q.w * y + q.z * x - q.x * z,
        iz = q.w * z + q.x * y - q.y * x,
        iw = -q.x * x - q.y * y - q.z * z;
      return {
        x: ix * q.w - iw * q.x - iy * q.z + iz * q.y,
        y: iy * q.w - iw * q.y - iz * q.x + ix * q.z,
        z: iz * q.w - iw * q.z - ix * q.y + iy * q.x,
      };
    };
    const X = sx / 2,
      Y = sy / 2,
      Z = sz / 2;
    const F: [number[], number[], number[], number[]][] = [
      [
        [X, -Y, Z],
        [0, 0, -sz],
        [0, sy, 0],
        [1, 0, 0],
      ],
      [
        [-X, -Y, -Z],
        [0, 0, sz],
        [0, sy, 0],
        [-1, 0, 0],
      ],
      [
        [-X, Y, Z],
        [sx, 0, 0],
        [0, 0, -sz],
        [0, 1, 0],
      ],
      [
        [-X, -Y, -Z],
        [sx, 0, 0],
        [0, 0, sz],
        [0, -1, 0],
      ],
      [
        [-X, -Y, Z],
        [sx, 0, 0],
        [0, sy, 0],
        [0, 0, 1],
      ],
      [
        [X, -Y, -Z],
        [-sx, 0, 0],
        [0, sy, 0],
        [0, 0, -1],
      ],
    ];
    F.forEach(([o, u, v, n]) => {
      const c = rot(o[0], o[1], o[2]),
        O = { x: b.c[0] + c.x, y: b.c[1] + c.y, z: b.c[2] + c.z },
        U = rot(u[0], u[1], u[2]),
        V = rot(v[0], v[1], v[2]),
        N = rot(n[0], n[1], n[2]),
        w = Math.hypot(U.x, U.y, U.z),
        h = Math.hypot(V.x, V.y, V.z);
      if (N.y < -0.9 && O.y < 0.05) return;
      if (w < 0.004 || h < 0.004) return;
      const uo = straight ? (O.x * U.x + O.y * U.y + O.z * U.z) / w : (bi * 0.37) % 3,
        vo = straight ? (O.x * V.x + O.y * V.y + O.z * V.z) / h : (bi * 0.61) % 2;
      // Trim is built flush with the wall it dresses; stand it a hair proud so the two never flicker through each other.
      if (b.ghost) {
        O.x += N.x * 0.004;
        O.y += N.y * 0.004;
        O.z += N.z * 0.004;
      }
      faces.push({
        mat: b.mat,
        o: O,
        u: U,
        v: V,
        n: N,
        w,
        h,
        uo,
        vo,
        box: bi,
        ...(b.paint ? { paint: b.paint } : {}),
        lm: null,
      });
    });
  });
  // Out over the water only the pier itself is worth lightmap space; the far shore makes do with probes.
  const far = (f: Face) =>
    map.sea !== undefined &&
    f.box >= 0 &&
    (f.o.y < -0.02 ||
      Math.abs(map.boxes[f.box].c[0]) > map.bounds.x + 2 ||
      Math.abs(map.boxes[f.box].c[2]) > map.bounds.z + 2);
  const big = faces.filter((f) => f.w * f.h > 0.7 && Math.min(f.w, f.h) > 0.28 && f.o.y < 9.5 && !far(f));
  const dims = (f: Face) => {
    const k = Math.abs(f.n.y) > 0.9 && f.o.y > 8 ? 2 : DENS;
    return [Math.max(2, Math.round(f.w * k) + 1), Math.max(2, Math.round(f.h * k) + 1)];
  };
  const list = big
    .map((f, i) => ({ f, i, d: dims(f) }))
    .sort((a, b) => b.d[1] - a.d[1] || b.d[0] - a.d[0] || a.i - b.i);
  let x = 0,
    y = 0,
    row = 0;
  for (const { f, d } of list) {
    if (x + d[0] > LM_WIDTH) {
      x = 0;
      y += row;
      row = 0;
    }
    f.lm = { x, y, nx: d[0], ny: d[1] };
    x += d[0];
    row = Math.max(row, d[1]);
  }
  return { faces, width: LM_WIDTH, height: Math.ceil((y + row) / 4) * 4 };
}
/** Irradiance probe lattice, metres. Points sit on whole metres so wall centres land inside walls and get filtered out. */
export const PROBES = { x0: -47, y0: 0.3, z0: -33, nx: 95, ny: 11, nz: 67, dx: 1, dy: 0.95, dz: 1 };
/** Scene light in one place, shared by the bake and the live sun. Radiometric units are arbitrary but consistent. */
export const LIGHT = {
  sunDir: (() => {
    const e = (24 * Math.PI) / 180,
      h = Math.hypot(0.55, 0.72);
    return { x: (-0.55 / h) * Math.cos(e), y: Math.sin(e), z: (0.72 / h) * Math.cos(e) };
  })(),
  sun: [10.5, 8.1, 5.7] as [number, number, number],
  lamp: 1.15,
  skyGain: 1,
};
