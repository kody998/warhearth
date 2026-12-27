// Path-traces indirect light for the level: lightmaps for large surfaces, L1 probes for everything else.
// Usage: npm run bake -- <map> [samples]. Writes public/assets/light/<map>/{lightmap,probes}.bin (gzipped, byte-planed half floats).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { BufferGeometry, BufferAttribute, Ray, Vector3, DoubleSide, DataUtils } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import sharp from 'sharp';
import { buildMap, type MapId } from '../src/sim/map';
import { solidsOf } from '../src/sim/solids';
import { facesOf, PROBES, LIGHT, type Face } from '../src/shared/faces';
import { quat } from '../src/sim/collision-math';
import { TEXTURES } from './asset-config.mjs';
type C = [number, number, number];
const ID = (isMainThread ? process.argv[2] || 'brennick' : workerData.id) as MapId,
  SPP = +((isMainThread ? process.argv[3] : workerData.spp) || 64);
const map = buildMap(ID),
  { faces, width, height } = facesOf(map);
const SURF: Record<string, C> = {
  metal: [0.16, 0.13, 0.11],
  wood: [0.24, 0.18, 0.12],
  concrete: [0.32, 0.3, 0.28],
  brick: [0.25, 0.15, 0.11],
  dirt: [0.2, 0.17, 0.13],
  cloth: [0.17, 0.17, 0.13],
  flesh: [0.3, 0.2, 0.2],
};
function scene(alb: Record<string, C>) {
  const pos: number[] = [],
    col: C[] = [];
  const quad = (o: Vector3, u: Vector3, v: Vector3, c: C) => {
    const a = o,
      b = o.clone().add(u),
      d = o.clone().add(v),
      e = b.clone().add(v);
    for (const p of [a, b, e, a, e, d]) pos.push(p.x, p.y, p.z);
    col.push(c, c);
  };
  // Drawn faces carry their texture's colour; thin trim is skipped, props come in as their collision volumes.
  for (const f of faces) {
    if (f.mat !== 'ground' && Math.min(f.w, f.h) < 0.1) continue;
    const V = (p: { x: number; y: number; z: number }) => new Vector3(p.x, p.y, p.z);
    if (f.mat === 'ground') {
      if (map.sea !== undefined) {
        quad(V(f.o), V(f.u), V(f.v), alb.planks);
        quad(new Vector3(-90, -map.sea, 90), new Vector3(180, 0, 0), new Vector3(0, 0, -180), [0.02, 0.07, 0.085]);
        continue;
      }
      if (map.close) {
        const n = 2;
        for (let x = -36; x < 36; x += n)
          for (let z = -36; z < 36; z += n)
            quad(
              new Vector3(x, 0, z + n),
              new Vector3(n, 0, 0),
              new Vector3(0, 0, -n),
              alb[map.dirt(x + n / 2, z + n / 2) ? 'turf' : 'asphalt'],
            );
        continue;
      }
      for (const [x0, x1, z0, z1, m] of map.deck
        ? ([
            [-60, -5, -40, 40, 'asphalt'],
            [-5, 5, -40, 40, 'mud'],
            [5, 60, -40, 40, 'asphalt'],
          ] as const)
        : ([
            [-60, 60, -32, map.dirtZ, 'rubble'],
            [-60, 60, map.dirtZ, 32, 'asphalt'],
          ] as const))
        quad(new Vector3(x0, 0, z1), new Vector3(x1 - x0, 0, 0), new Vector3(0, 0, z0 - z1), alb[m]);
    } else quad(V(f.o), V(f.u), V(f.v), f.paint || alb[f.mat]);
  }
  const n = map.boxes.filter((b) => !b.ghost).length;
  solidsOf(map)
    .slice(n)
    .concat(
      solidsOf(map)
        .slice(0, n)
        .filter((_, i) => map.boxes.filter((b) => !b.ghost)[i].hidden && i > 0),
    )
    .forEach((s) => {
      if (!s.bullets) return;
      const q = quat(s.yaw, s.pitch),
        R = (x: number, y: number, z: number) => {
          const v = new Vector3(x, y, z);
          v.applyQuaternion({ x: q.x, y: q.y, z: q.z, w: q.w } as never);
          return v;
        };
      const { x: X, y: Y, z: Z } = s.h,
        O = new Vector3(s.c.x, s.c.y, s.c.z),
        c = SURF[s.surface];
      for (const [o, u, v] of [
        [
          [X, -Y, Z],
          [0, 0, -2 * Z],
          [0, 2 * Y, 0],
        ],
        [
          [-X, -Y, -Z],
          [0, 0, 2 * Z],
          [0, 2 * Y, 0],
        ],
        [
          [-X, Y, Z],
          [2 * X, 0, 0],
          [0, 0, -2 * Z],
        ],
        [
          [-X, -Y, -Z],
          [2 * X, 0, 0],
          [0, 0, 2 * Z],
        ],
        [
          [-X, -Y, Z],
          [2 * X, 0, 0],
          [0, 2 * Y, 0],
        ],
        [
          [X, -Y, -Z],
          [-2 * X, 0, 0],
          [0, 2 * Y, 0],
        ],
      ])
        quad(R(o[0], o[1], o[2]).add(O), R(u[0], u[1], u[2]), R(v[0], v[1], v[2]), c);
    });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  const idx = new Uint32Array(pos.length / 3);
  for (let i = 0; i < idx.length; i++) idx[i] = i;
  g.setIndex(new BufferAttribute(idx, 1));
  const src = Float32Array.from(pos);
  const bvh = new MeshBVH(g, { indirect: true, maxLeafSize: 6 } as never);
  return { bvh, col, src };
}
/** Radiance .hdr reader for our own 512x256 sky. */
function readHdr(p: string) {
  const b = readFileSync(p);
  let i = b.indexOf('\n\n') + 2;
  const nl = b.indexOf('\n', i),
    m = /-Y (\d+) \+X (\d+)/.exec(b.toString('latin1', i, nl))!;
  const h = +m[1],
    w = +m[2];
  i = nl + 1;
  const out = new Float32Array(w * h * 3),
    row = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    if (b[i] === 2 && b[i + 1] === 2 && !(b[i + 2] & 0x80)) {
      i += 4;
      for (let c = 0; c < 4; c++)
        for (let x = 0; x < w;) {
          let n = b[i++];
          if (n > 128) {
            n -= 128;
            const v = b[i++];
            while (n--) row[x++ * 4 + c] = v;
          } else while (n--) row[x++ * 4 + c] = b[i++];
        }
    } else {
      for (let x = 0; x < w * 4; x++) row[x] = b[i++];
    }
    for (let x = 0; x < w; x++) {
      const e = row[x * 4 + 3],
        f = e ? 2 ** (e - 136) : 0;
      for (let c = 0; c < 3; c++) out[(y * w + x) * 3 + c] = row[x * 4 + c] * f;
    }
  }
  return { w, h, d: out };
}
if (!isMainThread) {
  const { bvh, col, src } = scene(workerData.alb),
    hdr = workerData.hdr as { w: number; h: number; d: Float32Array },
    S = new Vector3(LIGHT.sunDir.x, LIGHT.sunDir.y, LIGHT.sunDir.z),
    rot = workerData.skyRot as number;
  let seed = 1;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const sky = (d: Vector3, o: C, k: number) => {
    if (d.y < -0.02) {
      o[0] += k * 0.25;
      o[1] += k * 0.22;
      o[2] += k * 0.2;
      return;
    }
    let u = Math.atan2(d.z, d.x) / (2 * Math.PI) + 0.5 + rot;
    u -= Math.floor(u);
    const v = Math.acos(Math.min(1, Math.max(-1, d.y))) / Math.PI,
      x = Math.min(hdr.w - 1, (u * hdr.w) | 0),
      y = Math.min(hdr.h - 1, (v * hdr.h) | 0),
      i = (y * hdr.w + x) * 3,
      g = k * LIGHT.skyGain;
    o[0] += hdr.d[i] * g;
    o[1] += hdr.d[i + 1] * g;
    o[2] += hdr.d[i + 2] * g;
  };
  const ray = new Ray(),
    cast = (o: Vector3, d: Vector3, far = 300) => {
      ray.origin.copy(o);
      ray.direction.copy(d);
      return bvh.raycastFirst(ray, DoubleSide, 0, far) as { distance: number; faceIndex: number } | null;
    };
  const N = new Vector3(),
    P = new Vector3(),
    D = new Vector3(),
    T = new Vector3(),
    Bt = new Vector3(),
    E1 = new Vector3(),
    E2 = new Vector3(),
    L = new Vector3();
  const hemi = (n: Vector3, u1: number, u2: number, out: Vector3) => {
    const r = Math.sqrt(u1),
      a = 6.28318 * u2;
    T.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0)
      .cross(n)
      .normalize();
    Bt.crossVectors(n, T);
    return out
      .copy(T)
      .multiplyScalar(r * Math.cos(a))
      .addScaledVector(Bt, r * Math.sin(a))
      .addScaledVector(n, Math.sqrt(1 - u1));
  };
  const lamps = map.lamps.map((l) => ({
    p: new Vector3(l.p[0] + Math.sin(l.yaw || 0) * 0.28, l.p[1] - 0.12, l.p[2] + Math.cos(l.yaw || 0) * 0.28),
    c: l.color.map((v) => v * l.power * LIGHT.lamp) as C,
    f: new Vector3(Math.sin(l.yaw || 0) * 0.45, -0.9, Math.cos(l.yaw || 0) * 0.45).normalize(),
  }));
  /** Lamp irradiance on a surface. all=false picks one lamp at random, for bounces. */
  const lampE = (
    p: Vector3,
    n: Vector3 | null,
    o: C,
    k: number,
    all: boolean,
    dir?: (d: Vector3, c: C, k: number) => void,
  ) => {
    const near = lamps.filter((l) => l.p.distanceToSquared(p) < 260);
    if (!near.length) return;
    const list = all ? near : [near[Math.floor(rnd() * near.length)]],
      m = all ? 1 : near.length;
    for (const l of list) {
      L.copy(l.p);
      L.x += (rnd() - 0.5) * 0.16;
      L.z += (rnd() - 0.5) * 0.16;
      L.sub(p);
      const d2 = L.lengthSq(),
        d = Math.sqrt(d2);
      L.multiplyScalar(1 / d);
      const c = n ? L.dot(n) : 1;
      if (c <= 0) continue;
      const spot = Math.max(0.12, Math.min(1, (-L.dot(l.f) + 0.25) * 1.1)),
        fall = Math.max(0, 1 - (d2 / 260) ** 2) ** 2;
      const h = cast(p, L.clone(), d - 0.22);
      if (h) continue;
      const e = (k * m * c * spot * fall) / Math.max(0.1, d2);
      if (dir) dir(L, l.c, e);
      else {
        o[0] += l.c[0] * e;
        o[1] += l.c[1] * e;
        o[2] += l.c[2] * e;
      }
    }
  };
  /** Radiance arriving at p from direction d. */
  const trace = (p: Vector3, d: Vector3, o: C) => {
    let t0 = 1,
      t1 = 1,
      t2 = 1;
    P.copy(p);
    D.copy(d);
    for (let b = 0; b < 4; b++) {
      const h = cast(P, D);
      if (!h) {
        const s: C = [0, 0, 0];
        sky(D, s, 1);
        o[0] += s[0] * t0;
        o[1] += s[1] * t1;
        o[2] += s[2] * t2;
        return b === 0 ? -1 : 0;
      }
      const i = h.faceIndex,
        c = col[i];
      E1.set(src[i * 9 + 3] - src[i * 9], src[i * 9 + 4] - src[i * 9 + 1], src[i * 9 + 5] - src[i * 9 + 2]);
      E2.set(src[i * 9 + 6] - src[i * 9], src[i * 9 + 7] - src[i * 9 + 1], src[i * 9 + 8] - src[i * 9 + 2]);
      N.crossVectors(E1, E2).normalize();
      if (N.dot(D) > 0) N.negate();
      P.addScaledVector(D, h.distance).addScaledVector(N, 0.004);
      t0 *= c[0];
      t1 *= c[1];
      t2 *= c[2];
      const n = N.clone(),
        e: C = [0, 0, 0],
        sc = n.dot(S);
      if (sc > 0 && !cast(P, S)) {
        e[0] += LIGHT.sun[0] * sc;
        e[1] += LIGHT.sun[1] * sc;
        e[2] += LIGHT.sun[2] * sc;
      }
      lampE(P, n, e, 1, false);
      o[0] += (e[0] * t0) / Math.PI;
      o[1] += (e[1] * t1) / Math.PI;
      o[2] += (e[2] * t2) / Math.PI;
      if (b > 0) {
        const q = Math.max(t0, t1, t2) * 1.6;
        if (q < 1) {
          if (rnd() > q) return 0;
          t0 /= q;
          t1 /= q;
          t2 /= q;
        }
      }
      hemi(n, rnd(), rnd(), D);
    }
    return 0;
  };
  /** Inside a solid when most rays first meet the back of a wall. */
  const solids = solidsOf(map)
    .filter((s) => s.bullets)
    .map((s) => {
      const q = quat(-s.yaw, 0),
        qp = quat(0, -s.pitch);
      return { s, q, qp };
    });
  const v = new Vector3();
  const inside = (p: Vector3, e = 0) =>
    solids.some(({ s, q, qp }) => {
      v.copy(p).sub(s.c as Vector3);
      if (v.lengthSq() > 9000) return false;
      v.applyQuaternion(q as never);
      if (s.pitch) v.applyQuaternion(qp as never);
      return s.kind === 'box'
        ? Math.abs(v.x) < s.h.x + e && Math.abs(v.y) < s.h.y + e && Math.abs(v.z) < s.h.z + e
        : Math.hypot(v.x, v.z) < s.h.x + e && Math.abs(v.y) < s.h.y + e;
    });
  parentPort!.on('message', (job: { face?: number; layer?: number }) => {
    const p = new Vector3(),
      d = new Vector3();
    if (job.face !== undefined) {
      const f: Face = faces[job.face],
        { nx, ny } = f.lm!,
        out = new Float32Array(nx * ny * 4),
        n = new Vector3(f.n.x, f.n.y, f.n.z),
        g = Math.ceil(Math.sqrt(SPP));
      seed = job.face * 7919 + 13;
      const eu = Math.min(0.5, 0.05 / f.w),
        ev = Math.min(0.5, 0.05 / f.h);
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const k = (j * nx + i) * 4,
            o: C = [0, 0, 0];
          const u = Math.min(1 - eu, Math.max(eu, i / (nx - 1))),
            w = Math.min(1 - ev, Math.max(ev, j / (ny - 1)));
          p.set(
            f.o.x + f.u.x * u + f.v.x * w,
            f.o.y + f.u.y * u + f.v.y * w,
            f.o.z + f.u.z * u + f.v.z * w,
          ).addScaledVector(n, 0.015);
          if (inside(p, -0.002)) continue;
          let m1 = 0,
            m2 = 0;
          for (let a = 0; a < g; a++)
            for (let b = 0; b < g; b++) {
              hemi(n, (a + rnd()) / g, (b + rnd()) / g, d);
              const e: C = [0, 0, 0];
              trace(p, d.clone(), e);
              const L0 = e[0] + e[1] + e[2],
                cl = L0 > 30 ? 30 / L0 : 1;
              for (let c = 0; c < 3; c++) o[c] += e[c] * cl;
              m1 += L0 * cl;
              m2 += (L0 * cl) ** 2;
            }
          const s = Math.PI / (g * g),
            N = g * g,
            vr = (Math.max(0, m2 / N - (m1 / N) ** 2) / N) * Math.PI * Math.PI,
            l: C = [0, 0, 0];
          lampE(p, n, l, 0.5, true);
          lampE(p, n, l, 0.5, true);
          out[k] = o[0] * s + l[0];
          out[k + 1] = o[1] * s + l[1];
          out[k + 2] = o[2] * s + l[2];
          out[k + 3] = 1 + vr;
        }
      parentPort!.postMessage({ ...job, out }, [out.buffer]);
    } else {
      const y = job.layer!,
        q = PROBES,
        out = new Float32Array(q.nx * q.nz * 13);
      seed = 99991 * (y + 1);
      const M = SPP * 2;
      for (let z = 0; z < q.nz; z++)
        for (let x = 0; x < q.nx; x++) {
          const k = (z * q.nx + x) * 13;
          p.set(q.x0 + x * q.dx, q.y0 + y * q.dy, q.z0 + z * q.dz);
          if (inside(p, 0.03)) continue;
          const add = (dv: Vector3, c: C, w: number) => {
            for (let c3 = 0; c3 < 3; c3++) {
              const e = c[c3] * w;
              out[k + c3 * 4] += e;
              out[k + c3 * 4 + 1] += e * dv.x;
              out[k + c3 * 4 + 2] += e * dv.y;
              out[k + c3 * 4 + 3] += e * dv.z;
            }
          };
          const r0 = rnd(),
            r1 = rnd();
          for (let i = 0; i < M; i++) {
            const cz = 1 - 2 * ((i + r0) / M),
              sz = Math.sqrt(1 - cz * cz),
              a = 2.399963 * i + r1 * 6.283;
            d.set(Math.cos(a) * sz, cz, Math.sin(a) * sz);
            const o: C = [0, 0, 0];
            trace(p, d.clone(), o);
            add(d, o, (4 * Math.PI) / M);
          }
          lampE(p, null, [0, 0, 0], 1, true, add);
          out[k + 12] = 1;
        }
      parentPort!.postMessage({ ...job, out }, [out.buffer]);
    }
  });
  parentPort!.postMessage({ ready: true });
} else {
  const alb: Record<string, C> = {};
  for (const [k, id] of Object.entries(TEXTURES as Record<string, string>)) {
    alb[k] = await avg(k, id);
  }
  const sj = JSON.parse(readFileSync('src/sim/sky.json', 'utf8')) as { sun: C };
  const az = (x: number, z: number) => Math.atan2(z, x) / (2 * Math.PI);
  const skyRot = az(sj.sun[0], sj.sun[2]) - az(LIGHT.sunDir.x, LIGHT.sunDir.z);
  const hdr = readHdr('public/assets/sky/env.hdr');
  let m = 0;
  for (const v of hdr.d) m += v;
  console.log(
    'sky mean',
    (m / hdr.d.length).toFixed(3),
    'lightmap',
    width,
    height,
    'albedo',
    Object.entries(alb)
      .map(([k, v]) => k + ':' + v.map((x) => x.toFixed(2)).join('/'))
      .join(' '),
  );
  const lm = new Float32Array(width * height * 4),
    q = PROBES,
    pr = new Float32Array(q.nx * q.ny * q.nz * 13);
  const jobs: { face?: number; layer?: number }[] = [];
  for (let y = 0; y < q.ny; y++) jobs.push({ layer: y });
  faces
    .map((f, i) => ({ i, a: f.lm ? f.lm.nx * f.lm.ny : 0 }))
    .filter((f) => f.a)
    .sort((a, b) => b.a - a.a)
    .forEach((f) => jobs.push({ face: f.i }));
  const total = jobs.length,
    t0 = Date.now();
  let done = 0,
    tex = 0;
  await new Promise<void>((res, rej) => {
    for (let i = 0; i < Math.min(cpus().length, 8); i++) {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { alb, hdr, skyRot, spp: SPP, id: ID } });
      w.on('error', rej);
      w.on('message', (r) => {
        if (r.out) {
          if (r.face !== undefined) {
            const { x, y, nx, ny } = faces[r.face].lm!;
            const s = smooth(r.out, nx, ny);
            for (let j = 0; j < ny; j++) lm.set(s.subarray(j * nx * 4, (j + 1) * nx * 4), ((y + j) * width + x) * 4);
            tex += nx * ny;
          } else pr.set(r.out, r.layer * q.nx * q.nz * 13);
          if (++done % 200 === 0 || done < 14)
            console.log(done, '/', total, (((Date.now() - t0) / 1000) | 0) + 's', tex);
        }
        const j = jobs.shift();
        if (j) w.postMessage(j);
        else {
          w.terminate();
          if (done === total) res();
        }
      });
    }
  });
  // Fill probes that sit inside walls from their valid neighbours.
  for (let pass = 0; pass < 8; pass++) {
    const src = pr.slice();
    let left = 0;
    for (let y = 0; y < q.ny; y++)
      for (let z = 0; z < q.nz; z++)
        for (let x = 0; x < q.nx; x++) {
          const k = ((y * q.nz + z) * q.nx + x) * 13;
          if (src[k + 12]) continue;
          let n = 0;
          const a = new Float64Array(12);
          for (const [dx, dy, dz] of [
            [1, 0, 0],
            [-1, 0, 0],
            [0, 0, 1],
            [0, 0, -1],
            [0, 1, 0],
            [0, -1, 0],
          ]) {
            const X = x + dx,
              Y = y + dy,
              Z = z + dz;
            if (X < 0 || Y < 0 || Z < 0 || X >= q.nx || Y >= q.ny || Z >= q.nz) continue;
            const m2 = ((Y * q.nz + Z) * q.nx + X) * 13;
            if (!src[m2 + 12]) continue;
            n++;
            for (let c = 0; c < 12; c++) a[c] += src[m2 + c];
          }
          if (n) {
            for (let c = 0; c < 12; c++) pr[k + c] = a[c] / n;
            pr[k + 12] = 1;
          } else left++;
        }
    if (!left) break;
  }
  const pack = (vals: Float32Array) => {
    const h = new Uint8Array(vals.length * 2);
    for (let i = 0; i < vals.length; i++) {
      const v = DataUtils.toHalfFloat(vals[i]);
      h[i] = v & 255;
      h[vals.length + i] = v >> 8;
    }
    return gzipSync(h, { level: 9 });
  };
  const out = `public/assets/light/${ID}`;
  mkdirSync(out, { recursive: true });
  const rgb = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i++) for (let c = 0; c < 3; c++) rgb[c * width * height + i] = lm[i * 4 + c];
  const pv = new Float32Array(q.nx * q.ny * q.nz * 12);
  for (let c = 0; c < 12; c++)
    for (let i = 0; i < q.nx * q.ny * q.nz; i++) pv[c * q.nx * q.ny * q.nz + i] = pr[i * 13 + c];
  const a = pack(rgb),
    b = pack(pv);
  writeFileSync(`${out}/lightmap.bin`, a);
  writeFileSync(`${out}/probes.bin`, b);
  console.log(
    'done',
    (((Date.now() - t0) / 1000) | 0) + 's',
    'lightmap',
    a.length >> 10,
    'KB probes',
    b.length >> 10,
    'KB',
  );
  if (process.env.PREVIEW) {
    const px = Buffer.alloc(width * height * 3);
    for (let i = 0; i < width * height * 3; i++)
      px[i] = Math.min(255, 255 * Math.min(1, lm[((i / 3) | 0) * 4 + (i % 3)] / 5) ** 0.4545);
    await sharp(px, { raw: { width, height, channels: 3 } })
      .png()
      .toFile(process.env.PREVIEW);
  }
}
async function avg(k: string, id: string): Promise<C> {
  const { readdirSync } = await import('node:fs');
  const dir = `assets-src/polyhaven/textures/${id}`;
  const f = readdirSync(dir).find((n) => /diff|_col/i.test(n));
  if (!f) throw new Error('no albedo source for ' + k);
  const { data } = await sharp(`${dir}/${f}`).resize(32, 32).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const o: C = [0, 0, 0];
  for (let i = 0; i < data.length; i++) o[i % 3] += (data[i] / 255) ** 2.2 / (data.length / 3);
  return o;
}
/** Fills texels buried in geometry, then an edge-aware blur to take out the last of the noise. */
function smooth(a: Float32Array, nx: number, ny: number) {
  let s = a;
  for (let p = 0; p < 40; p++) {
    let left = 0;
    const o = s.slice();
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const k = (y * nx + x) * 4;
        if (s[k + 3]) continue;
        let n = 0,
          r = 0,
          g = 0,
          b = 0;
        for (let dy = -1; dy < 2; dy++)
          for (let dx = -1; dx < 2; dx++) {
            const X = x + dx,
              Y = y + dy;
            if (X < 0 || Y < 0 || X >= nx || Y >= ny) continue;
            const m = (Y * nx + X) * 4;
            if (s[m + 3]) {
              n++;
              r += s[m];
              g += s[m + 1];
              b += s[m + 2];
            }
          }
        if (n) {
          o[k] = r / n;
          o[k + 1] = g / n;
          o[k + 2] = b / n;
          o[k + 3] = 1.0001;
        } else left++;
      }
    s = o;
    if (!left) break;
  }
  // Edge stopping is scaled by each texel's own estimated error, so noise is averaged away while real shadow edges stay.
  let v = new Float32Array(nx * ny);
  for (let i = 0; i < nx * ny; i++) v[i] = Math.max(0, s[i * 4 + 3] - 1);
  v = box(v, nx, ny, 2);
  for (const step of [1, 2, 4]) {
    const o = s.slice(),
      nv = v.slice();
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x,
          k = i * 4,
          l = s[k] + s[k + 1] + s[k + 2],
          tol = 2.6 * Math.sqrt(v[i]) + l * 0.02 + 0.002;
        let w = 0,
          r = 0,
          g = 0,
          b = 0,
          vv = 0;
        for (let dy = -2; dy < 3; dy++)
          for (let dx = -2; dx < 3; dx++) {
            const X = x + dx * step,
              Y = y + dy * step;
            if (X < 0 || Y < 0 || X >= nx || Y >= ny) continue;
            const m = (Y * nx + X) * 4,
              q = Math.abs(s[m] + s[m + 1] + s[m + 2] - l) / tol,
              e = Math.exp(-q * q - (dx * dx + dy * dy) * 0.32);
            w += e;
            r += s[m] * e;
            g += s[m + 1] * e;
            b += s[m + 2] * e;
            vv += v[m / 4] * e * e;
          }
        o[k] = r / w;
        o[k + 1] = g / w;
        o[k + 2] = b / w;
        nv[i] = vv / (w * w);
      }
    s = o;
    v = nv;
  }
  return s;
}
function box(a: Float32Array, nx: number, ny: number, R: number) {
  const o = a.slice();
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      let t = 0,
        n = 0;
      for (let dy = -R; dy <= R; dy++)
        for (let dx = -R; dx <= R; dx++) {
          const X = x + dx,
            Y = y + dy;
          if (X < 0 || Y < 0 || X >= nx || Y >= ny) continue;
          t += a[Y * nx + X];
          n++;
        }
      o[y * nx + x] = t / n;
    }
  return o;
}
