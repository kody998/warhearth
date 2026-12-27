import * as THREE from 'three/webgpu';
import { S, type N } from './tsl';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { MapData, Mat } from '../../sim/map';
import { facesOf, LIGHT, type Face } from '../../shared/faces';
import { quat } from '../../sim/collision-math';
import sky from '../../sim/sky.json';
import { type Assets, noiseTexture, BASE } from './assets';
import { Baked, LitMaterial, MapMaterial, setBaked } from './lighting';
const {
  Fn,
  Loop,
  int,
  reference,
  interleavedGradientNoise,
  screenCoordinate,
  frameId,
  vogelDiskSample,
  length,
  texture,
  uv,
  attribute,
  positionWorld,
  normalWorldGeometry,
  vec2,
  vec3,
  vec4,
  float,
  normalMap,
  transformNormalToView,
  cameraViewMatrix,
  normalize,
  mix,
  smoothstep,
  clamp,
  max,
  min,
  step,
  shadow: shadowNode,
  uniform,
  positionLocal,
  abs,
  dot,
  pow,
  time,
} = S;
export const LAYER = { STATIC: 1, DYNAMIC: 2 };
/** Metres one texture repeat covers, bevel radius, normal strength, tint. */
const RECIPE: Record<
  Mat,
  { m: number; bevel: number; ns: number; tint: [number, number, number]; rough?: number; wear?: number }
> = {
  brick: { m: 1.28, bevel: 0.02, ns: 1.2, tint: [0.74, 0.7, 0.7] },
  concrete: { m: 2.6, bevel: 0.025, ns: 0.9, tint: [0.95, 0.94, 0.92] },
  slab: { m: 2.3, bevel: 0.02, ns: 1, tint: [0.9, 0.9, 0.9] },
  plaster: { m: 2.1, bevel: 0.02, ns: 1, tint: [1.02, 0.98, 0.9] },
  floor: { m: 4.4, bevel: 0, ns: 0.8, tint: [2.1, 2.2, 2.6] },
  corrugated: { m: 2.7, bevel: 0, ns: 1, tint: [1.4, 1.4, 1.4] },
  corrugated_worn: { m: 2.1, bevel: 0, ns: 1, tint: [0.8, 0.8, 0.8] },
  rust: { m: 1.1, bevel: 0.008, ns: 0.8, tint: [1.0, 1.0, 1.0], wear: 1 },
  tread: { m: 0.8, bevel: 0.006, ns: 1, tint: [2.6, 2.9, 3.4] },
  green: { m: 1.4, bevel: 0.015, ns: 0.8, tint: [1.2, 1.2, 1.2], wear: 1 },
  planks: { m: 1.8, bevel: 0.012, ns: 1, tint: [0.9, 0.88, 0.86] },
  shutter: { m: 2, bevel: 0.01, ns: 1, tint: [1, 1, 1] },
  asphalt: { m: 3, bevel: 0, ns: 1, tint: [1, 1, 1] },
  rubble: { m: 2, bevel: 0, ns: 1, tint: [1, 1, 1] },
  mud: { m: 1.3, bevel: 0, ns: 1, tint: [1, 1, 1] },
  tiles: { m: 1.5, bevel: 0.01, ns: 1.2, tint: [0.8, 0.8, 0.82] },
  render: { m: 3.1, bevel: 0.012, ns: 1, tint: [1.18, 1.14, 1.04] },
  turf: { m: 2.4, bevel: 0, ns: 1, tint: [1, 1, 1] },
  pave: { m: 1.8, bevel: 0.01, ns: 1, tint: [0.95, 0.95, 0.95] },
  paper: { m: 2.5, bevel: 0, ns: 0.8, tint: [1.05, 1, 0.92] },
};
import { buildDressing, lampGlass } from './dressing';
import { Breaks, type Slot } from './breaks';
export interface Level {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  dyn: THREE.DirectionalLight;
  baked: Baked;
  noise: THREE.Texture;
  lampGlow: THREE.Object3D[];
  sunShadow: N;
  domeRot: number;
  /** 1 on a map in full colour, 0 on a drab one. */
  vivid: number;
  breaks: Breaks;
  /** Takes everything of this map off the scene and the graphics card. Shared textures and models stay loaded. */
  dispose(): void;
}
/** Which edges of a face are real corners (1) rather than seams with a neighbour or a wall it runs into (0). */
function freeEdges(map: MapData, faces: Face[]) {
  const cell = 4,
    grid = new Map<string, number[]>();
  const boxes = map.boxes.map((b) => {
    const q = quat(b.yaw || 0, b.pitch || 0),
      r = Math.hypot(...b.s) / 2;
    return { c: b.c, h: [b.s[0] / 2, b.s[1] / 2, b.s[2] / 2], q, r, ok: !b.hidden && !b.clip };
  });
  boxes.forEach((b, i) => {
    if (!b.ok) return;
    for (let x = Math.floor((b.c[0] - b.r) / cell); x <= Math.floor((b.c[0] + b.r) / cell); x++)
      for (let z = Math.floor((b.c[2] - b.r) / cell); z <= Math.floor((b.c[2] + b.r) / cell); z++) {
        const k = x + ',' + z;
        (grid.get(k) || grid.set(k, []).get(k)!).push(i);
      }
  });
  const inside = (x: number, y: number, z: number, skip: number) => {
    if (y < 0) return true;
    for (const i of grid.get(Math.floor(x / cell) + ',' + Math.floor(z / cell)) || []) {
      if (i === skip) continue;
      const b = boxes[i],
        X = x - b.c[0],
        Y = y - b.c[1],
        Z = z - b.c[2],
        q = b.q,
        ix = q.w * X - q.y * Z + q.z * Y,
        iy = q.w * Y - q.z * X + q.x * Z,
        iz = q.w * Z - q.x * Y + q.y * X,
        iw = q.x * X + q.y * Y + q.z * Z;
      if (
        Math.abs(ix * q.w + iw * q.x + iy * q.z - iz * q.y) < b.h[0] &&
        Math.abs(iy * q.w + iw * q.y + iz * q.x - ix * q.z) < b.h[1] &&
        Math.abs(iz * q.w + iw * q.z + ix * q.y - iy * q.x) < b.h[2]
      )
        return true;
    }
    return false;
  };
  return faces.map((f) => {
    if (f.box < 0) return [0, 0, 0, 0];
    const e = 0.02,
      U = { x: f.u.x / f.w, y: f.u.y / f.w, z: f.u.z / f.w },
      V = { x: f.v.x / f.h, y: f.v.y / f.h, z: f.v.z / f.h };
    const test = (s: number, t: number, ds: number, dt: number) => {
      const x = f.o.x + f.u.x * s + f.v.x * t + U.x * ds * e + V.x * dt * e,
        y = f.o.y + f.u.y * s + f.v.y * t + U.y * ds * e + V.y * dt * e,
        z = f.o.z + f.u.z * s + f.v.z * t + U.z * ds * e + V.z * dt * e;
      return (
        !inside(x - f.n.x * e, y - f.n.y * e, z - f.n.z * e, f.box) &&
        !inside(x + f.n.x * e, y + f.n.y * e, z + f.n.z * e, f.box)
      );
    };
    return [test(0, 0.5, -1, 0), test(1, 0.5, 1, 0), test(0.5, 0, 0, -1), test(0.5, 1, 0, 1)].map((b) => (b ? 1 : 0));
  });
}
let sharedNoise: THREE.Texture | null = null,
  sharedEnv: Promise<THREE.Texture> | null = null;
/** The sky as prefiltered reflections: loaded as an HDRI, blurred once per roughness step, then the source is let go. */
async function environment(r: THREE.WebGPURenderer): Promise<THREE.Texture> {
  const hdr = await new HDRLoader().loadAsync(BASE + 'assets/sky/env.hdr'),
    gen = new THREE.PMREMGenerator(r);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const t = gen.fromEquirectangular(hdr).texture;
  hdr.dispose();
  return t;
}
/** Samples in each sun-shadow lookup; set by the quality preset. */
/** Average brightness of each texture that takes paint, so a coat keeps the grain but lands on the colour asked for. */
const GREY: Partial<Record<Mat, number>> = {
  planks: 0.119,
  plaster: 0.158,
  corrugated: 0.097,
  shutter: 0.227,
  tiles: 0.196,
};
export const shadowTaps = uniform(9, 'int') as N;
/** 1 under the clear sky of a seaside map. The dome outlives a map change, so this is set each time a map is built. */
const fair = uniform(0) as N;
/** Soft PCF: a disc of depth comparisons, turned per pixel and per frame so temporal AA resolves it to a smooth penumbra. */
const softShadow = Fn(({ depthTexture, shadowCoord, shadow }: N) => {
  const r = reference('radius', 'float', shadow).div(reference('mapSize', 'vec2', shadow).x),
    turn = interleavedGradientNoise(screenCoordinate.xy.add(float(frameId.mod(32)).mul(5.588238))).mul(Math.PI * 2),
    lit = float(0).toVar();
  Loop({ start: int(0), end: shadowTaps, type: 'int', condition: '<' }, ({ i }: N) => {
    const at = shadowCoord.xy.add(vogelDiskSample(i, shadowTaps, turn).mul(r));
    lit.addAssign(texture(depthTexture, at).compare(shadowCoord.z));
  });
  return lit.div(float(shadowTaps));
});
export async function buildLevel(
  map: MapData,
  A: Assets,
  scene: THREE.Scene,
  q: { shadow: number; props: boolean },
): Promise<Level> {
  const { faces, width, height } = facesOf(map),
    group = new THREE.Group();
  scene.add(group);
  const noise = (sharedNoise ??= noiseTexture());
  const mats = [...new Set(faces.map((f) => f.mat))].filter((m) => m !== 'ground') as Mat[];
  const [baked, sets, asphalt, rubble, mud, turf, pave, env, dome] = await Promise.all([
    Baked.load(`${BASE}assets/light/${map.id}/`, width, height),
    Promise.all(mats.map((m) => A.set(m))),
    A.set('asphalt'),
    A.set('rubble'),
    map.deck ? A.set('mud') : null,
    map.close ? A.set('turf') : null,
    map.close ? A.set('pave') : null,
    (sharedEnv ??= environment(A.r)),
    A.image('assets/sky/dome.webp', false),
  ]);
  setBaked(baked);
  fair.value = map.sea === undefined ? 0 : 1;
  // ---- architecture ----
  const edges = freeEdges(map, faces);
  const geo = (list: number[], lm: boolean, coat = false) => {
    const n = list.length,
      P = new Float32Array(n * 12),
      Nn = new Float32Array(n * 12),
      UV = new Float32Array(n * 8),
      L = new Float32Array(n * 8),
      S = new Float32Array(n * 16),
      E = new Uint8Array(n * 16),
      T = new Float32Array(n * 16),
      I = new Uint32Array(n * 6),
      K = new Float32Array(coat ? n * 16 : 0);
    list.forEach((fi, k) => {
      const f = faces[fi],
        c = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ];
      c.forEach(([s, t], j) => {
        const i = k * 4 + j;
        P.set([f.o.x + f.u.x * s + f.v.x * t, f.o.y + f.u.y * s + f.v.y * t, f.o.z + f.u.z * s + f.v.z * t], i * 3);
        Nn.set([f.n.x, f.n.y, f.n.z], i * 3);
        UV.set([f.uo + f.w * s, f.vo + f.h * t], i * 2);
        S.set([s * f.w, t * f.h, f.w, f.h], i * 4);
        T.set([f.u.x / f.w, f.u.y / f.w, f.u.z / f.w, 1], i * 4);
        E.set(
          edges[fi].map((v) => v * 255),
          i * 4,
        );
        if (coat) K.set(f.paint ? [...f.paint, 1] : [0, 0, 0, 0], i * 4);
        if (f.lm)
          L.set([(f.lm.x + 0.5 + s * (f.lm.nx - 1)) / width, (f.lm.y + 0.5 + t * (f.lm.ny - 1)) / height], i * 2);
      });
      I.set(
        [0, 1, 2, 0, 2, 3].map((v) => v + k * 4),
        k * 6,
      );
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    g.setAttribute('st', new THREE.BufferAttribute(S, 4));
    g.setAttribute('udir', new THREE.BufferAttribute(T, 4));
    g.setAttribute('edge', new THREE.BufferAttribute(E, 4, true));
    if (lm) g.setAttribute('lmuv', new THREE.BufferAttribute(L, 2));
    if (coat) g.setAttribute('paint', new THREE.BufferAttribute(K, 4));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    return g;
  };
  const statics = (o: THREE.Object3D) =>
    o.traverse((m) => {
      m.layers.enable(LAYER.STATIC);
      const x = m as THREE.Mesh;
      if (x.isMesh) {
        x.castShadow = x.receiveShadow = true;
      }
      m.matrixAutoUpdate = false;
      m.updateMatrix();
    });
  const nz = (p: N, s: number): N => texture(noise, p.mul(s)),
    slots: (Slot | undefined)[] = [];
  mats.forEach((mat, mi) => {
    const r = RECIPE[mat],
      t = sets[mi];
    for (const lm of [true, false]) {
      const list = faces.map((_, i) => i).filter((i) => faces[i].mat === mat && !!faces[i].lm === lm);
      if (!list.length) continue;
      const coat = list.some((i) => faces[i].paint);
      const m = lm ? new MapMaterial() : new LitMaterial();
      if (!lm) m.probeOffset = 0.15;
      const U = uv().div(r.m),
        wp = positionWorld,
        wall = float(1).sub(abs(normalWorldGeometry.y)),
        P2 = mix(wp.xz, vec2(wp.x.add(wp.z), wp.y), step(0.5, wall));
      const big = nz(P2, 0.043).toVar(),
        mid = nz(P2, 0.19).toVar(),
        streak = nz(vec2(P2.x, P2.y.mul(0.12)), 0.31).toVar();
      const arm = texture(t.arm, U).toVar();
      const st = attribute('st', 'vec4') as N,
        ed = attribute('edge', 'vec4') as N;
      const far = float(9);
      const dl = st.x.add(far.mul(ed.x.oneMinus())),
        dr = st.z.sub(st.x).add(far.mul(ed.y.oneMinus())),
        db = st.y.add(far.mul(ed.z.oneMinus())),
        dt = st.w.sub(st.y).add(far.mul(ed.w.oneMinus()));
      const near = min(min(dl, dr), min(db, dt));
      const grime = smoothstep(1.3, 0, wp.y.add(mid.g.mul(0.9)))
        .mul(wall)
        .mul(0.5)
        .add(smoothstep(0.58, 0.9, streak.b).mul(wall).mul(0.3));
      const wear = r.bevel
        ? smoothstep(r.bevel * 1.7, r.bevel * 0.3, near.add(mid.r.sub(0.5).mul(r.bevel * 2.2)))
        : float(0);
      m.colorNode = Fn(() => {
        const raw = texture(t.diff, U).rgb.toVar();
        let c: N = raw.mul(vec3(...r.tint));
        if (coat) {
          // Gloss paint gone chalky: the grain shows through, and it has flaked off in patches and along the edges.
          const p = attribute('paint', 'vec4') as N,
            grain = dot(raw, vec3(0.2126, 0.7152, 0.0722)).div(GREY[mat] ?? 0.15),
            flake = smoothstep(0.66, 0.73, mid.b.mul(0.55).add(streak.g.mul(0.25)).add(grain.mul(0.16)));
          c = mix(c, p.rgb.mul(clamp(grain.mul(0.45).add(0.55), 0.45, 1.3)).mul(1.08), p.a.mul(flake.oneMinus()));
        }
        c = c.mul(mix(0.7, 1.22, big.r)).mul(mix(0.88, 1.1, mid.g));
        c = c.mul(mix(vec3(1), vec3(0.42, 0.38, 0.33), grime));
        if (r.bevel) c = mix(c, r.wear ? vec3(0.3, 0.29, 0.27) : c.mul(1.45).add(0.02), wear.mul(r.wear ? 0.55 : 0.5));
        return vec4(clamp(c, 0, 0.9), 1);
      })();
      m.roughnessNode = clamp(arm.g.mul(mix(0.82, 1.12, mid.b)).sub(wear.mul(r.wear ? 0.25 : 0)), 0.16, 1);
      m.metalnessNode = /corrugated|rust|tread|green|shutter/.test(mat) ? arm.b : float(0);
      m.aoNode = arm.r;
      const nm: N = normalMap(texture(t.nor, U), vec2(r.ns));
      if (r.bevel) {
        const u = (attribute('udir', 'vec4') as N).xyz,
          v = normalWorldGeometry.cross(u),
          k = (d: N) => smoothstep(r.bevel, 0, d);
        m.normalNode = normalize(
          nm.add(cameraViewMatrix.mul(vec4(u.mul(k(dr).sub(k(dl))).add(v.mul(k(dt).sub(k(db)))), 0)).xyz.mul(0.9)),
        );
      } else m.normalNode = nm;
      if (coat && !r.wear)
        m.roughnessNode = (m.roughnessNode as N).mul(mix(float(1), float(0.72), (attribute('paint', 'vec4') as N).a));
      const mesh = new THREE.Mesh(geo(list, lm, coat), m);
      mesh.name = `map:${mat}${lm ? '' : ':trim'}`;
      list.forEach((fi, k) => (slots[fi] = { mesh, k, coat }));
      statics(mesh);
      group.add(mesh);
    }
  });
  // ---- a pier: weathered boards, dark where the spray gets to them, with the sea all round ----
  if (map.sea !== undefined) {
    const m = new MapMaterial(),
      B = await A.set('planks'),
      p = positionWorld.xz,
      U = p.div(2.3),
      n1 = nz(p, 0.033).toVar(),
      n2 = nz(p, 0.17).toVar(),
      arm = texture(B.arm, U).toVar(),
      wet = smoothstep(0.55, 0.72, n1.r.mul(0.7).add(n2.g.mul(0.3))).toVar();
    m.colorNode = Fn(() => {
      const c = texture(B.diff, U).rgb.toVar(),
        g = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // Sun and salt bleach the colour out of deck boards.
      const w = mix(vec3(g), c, 0.42)
        .mul(vec3(2.05, 1.92, 1.72))
        .mul(mix(0.74, 1.2, n1.b))
        .mul(mix(0.86, 1.12, n2.r));
      return vec4(w.mul(mix(float(1), float(0.5), wet)), 1);
    })();
    m.roughnessNode = mix(arm.g, float(0.42), wet);
    m.metalnessNode = float(0);
    m.film = wet.mul(0.55);
    m.finish();
    m.aoNode = arm.r;
    m.normalNode = normalMap(texture(B.nor, U), vec2(1.1));
    const deck = new THREE.Mesh(geo([0], true), m);
    deck.name = 'map:ground';
    statics(deck);
    deck.castShadow = false;
    group.add(deck);
    const w = new LitMaterial(),
      wave = (s: number, dx: number, dz: number) =>
        texture(noise, p.mul(s).add(vec2(dx, dz).mul(time))).rg.sub(0.5) as N,
      far = smoothstep(150, 25, length(p)),
      tilt = wave(0.021, 0.006, 0.004)
        .mul(0.55)
        .add(wave(0.083, -0.012, 0.015).mul(0.4))
        .add(wave(0.31, 0.03, -0.022).mul(0.24).mul(far));
    w.colorNode = vec4(mix(vec3(0.012, 0.115, 0.14), vec3(0.03, 0.26, 0.27), smoothstep(0.35, 0.75, n1.g)), 1);
    w.roughnessNode = mix(float(0.3), float(0.1), far);
    w.metalness = 0;
    w.normalNode = transformNormalToView(normalize(vec3(tilt.x, 1, tilt.y)));
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), w);
    sea.name = 'map:sea';
    sea.position.y = -map.sea;
    statics(sea);
    sea.castShadow = false;
    group.add(sea);
  }
  // ---- ground: cracked asphalt with ballast or silt where the map has it, puddles in the low spots ----
  else {
    const g = geo([0], true),
      m = new MapMaterial(),
      wp = positionWorld,
      p = wp.xz;
    const n1 = nz(p, 0.031).toVar(),
      n2 = nz(p, 0.13).toVar(),
      n3 = nz(p, 0.9).toVar();
    // A closed road, as distances: the ring of tarmac, the green inside it, the pavement round it and the road leading in.
    const K = map.close,
      cd = K ? length(p.sub(vec2(K.x, K.z))) : null,
      off = K && cd ? min(cd.sub(K.r), max(abs(p.x).sub(K.road), float(K.z).sub(p.y))) : null,
      lawn =
        K && cd && off
          ? max(step(cd, K.green), smoothstep(K.path - 0.05, K.path + 0.12, off.add(n3.r.sub(0.5).mul(0.3)))).toVar()
          : null,
      walk = K && cd && off ? step(0, off).mul(step(K.green, cd)).toVar() : null;
    const gravel = clamp(
      (map.deck
        ? step(abs(wp.x), 5.2)
        : lawn
          ? lawn
          : smoothstep(map.dirtZ + 0.2, map.dirtZ - 1.6, wp.z.add(n2.r.sub(0.5).mul(3)))
      ).add(smoothstep(0.72, 0.84, n1.g.add(n2.b.mul(0.16))).mul(map.close ? 0 : 0.85)),
      0,
      1,
    ).toVar();
    const U = p.div(3.1),
      R = p.div(1.9);
    const h = texture(asphalt.arm, U).r;
    const w = smoothstep(0.35, 0.65, gravel.add(h.oneMinus().mul(0.4)).sub(n3.r.sub(0.5).mul(0.35))).toVar();
    // The chamber floor never dried out, so water stands wherever it is low.
    const low = map.deck ? step(abs(wp.x), 5.2) : float(0);
    const wet = smoothstep(
        float(0.63).add(low.mul(0.02)),
        float(0.7).add(low.mul(0.09)),
        n1.r.mul(0.72).add(n2.g.mul(0.28)),
      )
        .mul(w.oneMinus().mul(0.85).add(0.12).max(low))
        .mul(
          map.deck
            ? step(abs(wp.x), 5.2).mul(0.55).add(0.45)
            : smoothstep(-9.4, -10.4, wp.z)
                .add(smoothstep(9.4, 10.4, wp.z))
                .add(smoothstep(17.4, 18.4, abs(wp.x)))
                .clamp(0, 1),
        )
        .toVar(),
      pool = smoothstep(0.45, 0.85, wet.add(n3.g.mul(0.12))).toVar();
    const loose = mud || turf || rubble;
    const aa = texture(asphalt.arm, U),
      ra = texture(loose.arm, R),
      arm = mix(aa, ra, w).toVar();
    m.colorNode = Fn(() => {
      const a = texture(asphalt.diff, U).rgb.mul(vec3(1.35, 1.3, 1.24)),
        b = texture(loose.diff, R).rgb.mul(
          mud ? vec3(0.62, 0.58, 0.5) : turf ? vec3(0.82, 0.86, 0.72) : vec3(0.62, 0.57, 0.52),
        );
      const hard = pave && walk ? mix(a, texture(pave.diff, p.div(1.8)).rgb.mul(0.9), walk) : a;
      let c: N = mix(hard, b, w);
      c = c.mul(mix(0.66, 1.28, n1.b)).mul(mix(0.86, 1.12, n2.r));
      const oil = smoothstep(0.7, 0.86, n2.g.add(n3.b.mul(0.12)));
      c = c.mul(mix(float(1), float(0.6), oil.mul(w.oneMinus())));
      return vec4(c.mul(mix(float(1), float(0.42), wet)), 1);
    })();
    m.roughnessNode = mix(mix(arm.g, float(0.5), wet), float(0.3), pool);
    m.metalnessNode = float(0);
    m.film = pool;
    m.finish();
    m.aoNode = mix(arm.r, float(1), pool);
    m.normalNode = normalize(
      mix(
        normalMap(mix(texture(asphalt.nor, U), texture(loose.nor, R), w) as N, vec2(1.05)),
        transformNormalToView(vec3(0, 1, 0)),
        pool.mul(0.96),
      ),
    );
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'map:ground';
    statics(mesh);
    mesh.castShadow = false;
    group.add(mesh);
  }
  // Land outside the walls, only ever seen between buildings.
  if (map.sea === undefined) {
    const m = new LitMaterial();
    m.colorNode = vec4(0.09, 0.08, 0.065, 1);
    m.roughness = 1;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), m);
    g.position.y = -0.06;
    statics(g);
    g.castShadow = false;
    group.add(g);
  }
  // ---- sky ----
  const az = (x: number, z: number) => Math.atan2(z, x),
    domeRot = az(LIGHT.sunDir.x, LIGHT.sunDir.z) - az(sky.sun[0], sky.sun[2]);
  {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
    dome.wrapS = THREE.RepeatWrapping;
    dome.generateMipmaps = false;
    dome.minFilter = THREE.LinearFilter;
    const d = normalize(positionLocal);
    m.colorNode = Fn(() => {
      const u = (d as N).z
          .atan(d.x)
          .sub(domeRot)
          .div(Math.PI * 2)
          .add(0.5),
        el = d.y.clamp(-1, 1).asin(),
        E0 = (24 * Math.PI) / 180,
        S0 = Math.asin(sky.sun[1]);
      const e = mix(
        el.mul(S0 / E0),
        float(S0).add(el.sub(E0).mul((Math.PI / 2 - S0) / (Math.PI / 2 - E0))),
        step(E0, el),
      );
      const v = float(0.5).sub(e.div(Math.PI)).div(sky.domeV).clamp(0.001, 0.999);
      const t = texture(dome, vec2(u, v.oneMinus())).level(0).rgb;
      const haze = pow(clamp(d.y.oneMinus(), 0, 1), 9);
      let sun: N = t
        .mul(t)
        .mul(sky.domeK * LIGHT.skyGain)
        .min(28);
      // Fair weather at the seaside: the thin parts of the cloud open onto blue.
      const L = dot(sun, vec3(0.2126, 0.7152, 0.0722));
      sun = mix(
        sun,
        mix(vec3(0.62, 0.95, 1.35), vec3(0.2, 0.5, 1.12), smoothstep(0.05, 0.75, d.y)).mul(L.mul(0.55).add(0.42)),
        fair.mul(smoothstep(2.1, 0.7, L)).mul(0.86),
      );
      return vec4(mix(sun, vec3(1.15, 1.12, 1.1), haze.mul(0.55)), 1);
    })();
    const s = new THREE.Mesh(new THREE.SphereGeometry(330, 64, 32), m);
    s.name = 'sky';
    s.renderOrder = -10;
    s.frustumCulled = false;
    s.onBeforeRender = () => {};
    if (!scene.getObjectByName('sky')) scene.add(s);
  }
  scene.environment = env;
  scene.environmentIntensity = LIGHT.skyGain;
  scene.environmentRotation.set(0, -domeRot, 0);
  // ---- props, instanced by model ----
  if (q.props) await Promise.all([placeProps(map, A, group, statics), buildDressing(map, A, noise, group, statics)]);
  // ---- sun: one big shadow map drawn once, one small one for things that move ----
  const mk = (sz: number, layer: number) => {
    const l = new THREE.DirectionalLight(0xffffff, 1);
    l.color.setRGB(LIGHT.sun[0] / 10, LIGHT.sun[1] / 10, LIGHT.sun[2] / 10);
    l.intensity = 10;
    l.castShadow = true;
    l.shadow.mapSize.set(sz, sz);
    l.shadow.camera.layers.set(layer);
    return l;
  };
  const dir = new THREE.Vector3(LIGHT.sunDir.x, LIGHT.sunDir.y, LIGHT.sunDir.z);
  const sun = mk(q.shadow, LAYER.STATIC),
    dyn = mk(1024, LAYER.DYNAMIC);
  (sun.shadow as N).filterNode = (dyn.shadow as N).filterNode = softShadow;
  {
    const c = sun.shadow.camera;
    sun.position.copy(dir).multiplyScalar(90);
    sun.target.position.set(0, 0, 0);
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    const vw = new THREE.Matrix4()
      .lookAt(sun.position, sun.target.position, new THREE.Vector3(0, 1, 0))
      .setPosition(sun.position)
      .invert();
    const b = new THREE.Box3();
    const X = map.bounds.x + 1,
      Z = map.bounds.z + 1;
    for (const x of [-X, X])
      for (const y of [0, 12]) for (const z of [-Z, Z]) b.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(vw));
    c.left = b.min.x;
    c.right = b.max.x;
    c.bottom = b.min.y;
    c.top = b.max.y;
    c.near = Math.max(0.5, -b.max.z - 60);
    c.far = -b.min.z + 5;
    c.updateProjectionMatrix();
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true;
    sun.shadow.normalBias = 0.035;
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 3;
  }
  {
    const c = dyn.shadow.camera;
    c.left = c.bottom = -15;
    c.right = c.top = 15;
    c.near = 1;
    c.far = 80;
    c.updateProjectionMatrix();
    dyn.shadow.normalBias = 0.03;
    dyn.shadow.bias = -0.0006;
    dyn.shadow.radius = 2.2;
  }
  const sunShadow = shadowNode(sun, sun.shadow) as N;
  (sun.shadow as N).shadowNode = sunShadow.mul(shadowNode(dyn, dyn.shadow));
  scene.add(sun, sun.target);
  dyn.updateMatrixWorld();
  const breaks = new Breaks(map, faces, slots, edges, { width, height }, group, statics, sun);
  const dispose = () => {
    scene.remove(group, sun, sun.target);
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      // Model geometry belongs to the asset cache; only what this map built goes.
      if (!m.name.startsWith('prop:')) m.geometry.dispose();
      else (m as THREE.InstancedMesh).dispose?.();
      (m.material as THREE.Material).dispose();
    });
    for (const l of [sun, dyn]) l.shadow.map?.dispose();
    baked.lightmap.dispose();
  };
  return {
    group,
    sun,
    dyn,
    baked,
    noise,
    lampGlow: [],
    sunShadow,
    domeRot,
    vivid: map.sea === undefined ? 0 : 1,
    breaks,
    dispose,
  };
}
async function placeProps(map: MapData, A: Assets, group: THREE.Group, statics: (o: THREE.Object3D) => void) {
  const file: Record<string, [string, string?]> = {
    dumpster_a: ['dumpster', 'dumpster_a'],
    dumpster_b: ['dumpster', 'dumpster_b'],
    dodgem_g: ['dodgem', 'dodgem_g'],
    dodgem_y: ['dodgem', 'dodgem_y'],
    dodgem_r: ['dodgem', 'dodgem_r'],
    pallet_a: ['pallets', 'pallet_a'],
    pallet_b: ['pallets', 'pallet_b'],
    weed_a: ['weed', 'weed_a'],
    weed_b: ['weed', 'weed_b'],
    weed_c: ['weed', 'weed_c'],
    crane_beam: ['crane', 'crane_beam'],
    crane_winch: ['crane', 'crane_winch'],
    shutter_door: ['shutter_door', 'shutter_door'],
    shutter_window: ['shutter_window', 'shutter_window'],
  };
  const by = new Map<string, typeof map.props>();
  for (const p of map.props) (by.get(p.id) || by.set(p.id, []).get(p.id)!).push(p);
  const mats = new Map<THREE.Material, LitMaterial>();
  await Promise.all(
    [...by].map(async ([id, list]) => {
      const [f, node] = file[id] || [id];
      const g = await A.model(f);
      const root = node ? g.scene.getObjectByName(node) : g.scene;
      if (!root) throw new Error(`${f}.glb has no node ${node}`);
      g.scene.updateMatrixWorld(true);
      const inv = new THREE.Matrix4();
      // Parts are built standing on their own origin. Only the crane keeps the offsets of the whole it was cut from.
      if (f === 'crane') inv.setPosition(new THREE.Vector3().setFromMatrixPosition(root.matrixWorld).negate());
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const src = m.material as THREE.MeshStandardMaterial;
        let mat = mats.get(src);
        if (!mat) {
          mats.set(src, (mat = LitMaterial.from(src)));
          mat.probeOffset = 0.3;
          if (id.startsWith('weed')) {
            mat.side = THREE.DoubleSide;
            mat.alphaTest = 0.4;
            mat.transparent = false;
            mat.probeOffset = 0.1;
          }
          if (id === 'security_light') lampGlass(mat, m.geometry);
        }
        const big = /building|container|freight|truck|tank/.test(id);
        const M = list.map((p) =>
          new THREE.Matrix4()
            .compose(
              new THREE.Vector3(...p.p),
              new THREE.Quaternion().setFromEuler(
                p.tilt ? new THREE.Euler(p.tilt[0], p.yaw, p.tilt[2], 'YXZ') : new THREE.Euler(0, p.yaw, 0),
              ),
              new THREE.Vector3().setScalar(p.s || 1),
            )
            .multiply(inv)
            .multiply(m.matrixWorld),
        );
        if (big || list.length < 3)
          for (const x of M) {
            const o2 = new THREE.Mesh(m.geometry, mat);
            o2.name = 'prop:' + id;
            o2.matrixAutoUpdate = false;
            x.decompose(o2.position, o2.quaternion, o2.scale);
            statics(o2);
            o2.matrixAutoUpdate = false;
            group.add(o2);
          }
        else {
          const I = new THREE.InstancedMesh(m.geometry, mat, M.length);
          I.name = 'prop:' + id;
          M.forEach((x, i) => I.setMatrixAt(i, x));
          I.computeBoundingSphere();
          statics(I);
          group.add(I);
        }
      });
    }),
  );
}
