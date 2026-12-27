import * as THREE from 'three/webgpu';
import { S, type N } from './tsl';
import { grip } from './arms';
import type { Assets } from './assets';
import type { Spec } from './viewmodel';
import type { Build, PartSlot } from '../../sim/builds';
import { FINISHES, type FinishDef, type FinishId } from '../finishes';
import type { WeaponId } from '../../sim/weapons';
type N3 = [number, number, number];
/** Where parts bolt on, in gun space: metres, muzzle toward -Z. */
interface Mounts {
  /** Middle of the bore at the crown, and how big the part is made to match the barrel. */
  muzzle?: [...N3, number?];
  /** Rail height and the back edge of the sight. */
  optic?: [number, number];
  /** Underside of the forend, and how far along it. */
  under?: [number, number];
  /** Middle of the laser's inner face, the turn about the barrel (0 sits on the left, 90 on top, -90 below) and size. */
  laser?: [...N3, number, number];
  /** Top of the part of the magazine that shows, and how much longer the long one and the quick one are. */
  mag?: [number, number, number?];
}
export const MOUNTS: Partial<Record<WeaponId, Mounts>> = {
  rifle: { muzzle: [0, -0.0025, -0.471], under: [-0.033, -0.29], laser: [-0.03, 0, -0.33, 0, 0.8], mag: [-0.07, 1.42] },
  ak: {
    muzzle: [0.0005, 0.204, 0],
    under: [0.183, 0.34],
    laser: [-0.02, 0.225, 0.275, 0, 0.72],
    optic: [0.247, 0.55],
    mag: [0.13, 1.4],
  },
  burst: { laser: [-0.016, 0.222, 0.31, 0, 0.62], mag: [0.09, 1.4] },
  smg: {
    muzzle: [0, 0.2305, 0, 0.95],
    laser: [-0.009, 0.205, 0.045, 0, 0.72],
    mag: [0.12, 1.42],
  },
  pdw: { muzzle: [0, 0.0845, 0, 0.95], laser: [-0.02, 0.095, 0.07, 0, 0.62] },
  pump: { muzzle: [0, 0.171, 0, 1.5], optic: [0.187, 0.56], laser: [-0.013, 0.133, 0.1, 0, 0.72] },
  auto12: { muzzle: [0, 0.162, 0, 1.5], optic: [0.189, 0.53], laser: [-0.013, 0.135, 0.1, 0, 0.72] },
  lmg: { muzzle: [0.002, 0.1695, 0], optic: [0.208, 0.615], under: [0.097, 0.33], laser: [-0.017, 0.14, 0.28, 0, 0.8] },
  dmr: { muzzle: [0, 0.1325, 0], under: [0.107, 0.5], laser: [-0.016, 0.135, 0.42, 0, 0.8], mag: [0.09, 1.45] },
  sniper: { muzzle: [0, 0.058, -0.6, 1.1], laser: [-0.017, 0.035, -0.1, 0, 0.72] },
  scout: { muzzle: [0, 0.134, 0, 1.05], laser: [-0.0155, 0.115, 0.3, 0, 0.72], mag: [0.088, 1.6, 1.15] },
  match: { muzzle: [-0.0005, 0.1305, 0, 1.1], mag: [0.088, 2.1, 1.3] },
  heavy: { laser: [-0.033, 0.19, 0.5, 0, 0.9], mag: [0.144, 1.45, 1.1] },
  pistol: { muzzle: [0, 0.061, -0.174, 0.92], laser: [0, 0.006, -0.08, -90, 0.52], mag: [-0.03, 1.32, 1.06] },
  magnum: { laser: [0, 0.1, 0.06, -90, 0.55], mag: [0.03, 1.32, 1.06] },
  mpistol: { muzzle: [-0.0025, 0.21, 0, 0.92], laser: [-0.022, 0.215, 0.05, 0, 0.5], mag: [0.13, 1.35, 1.06] },
};
const PIECES = ['suppressor', 'brake', 'grip', 'laser', 'holo'] as const;
type Piece = (typeof PIECES)[number];
/** Length of each piece from the thread or clamp forward, metres. */
const LONG = { suppressor: 0.2, brake: 0.072, holo: 0.095, laser: 0.09, grip: 0.042 };
export type Pieces = Record<Piece, THREE.Object3D>;
export async function loadPieces(A: Assets): Promise<Pieces> {
  const L = await Promise.all(PIECES.map((p) => A.model('att_' + p)));
  return Object.fromEntries(PIECES.map((p, i) => [p, L[i].scene])) as unknown as Pieces;
}
/** A gun parts can be put on: the first-person one or the one on the bench. */
export interface Dressable {
  id: WeaponId;
  /** The gun as it comes. */
  stock: Spec;
  /** The gun as it stands now. */
  spec: Spec;
  model: THREE.Group;
  part: Record<string, THREE.Object3D>;
  home: Record<string, THREE.Vector3>;
  reticle?: THREE.Object3D;
  added?: THREE.Object3D[];
  mag0?: { y: number; s: number };
}
const has = (b: Build, p: string) => Object.values(b).includes(p as never);
/** Takes off whatever was on, puts this build on, and works out where the muzzle, the eye and the left hand now go. */
export function dress(g: Dressable, b: Build, P: Pieces, mark: (at: number[]) => THREE.Object3D) {
  const M = MOUNTS[g.id] || {};
  for (const o of g.added || []) o.removeFromParent();
  g.added = [];
  if (g.reticle && !g.stock.dot && g.id !== 'rifle') {
    g.reticle.removeFromParent();
    g.reticle = undefined;
  }
  const spec: Spec = (g.spec = { ...g.stock }),
    put = (o: THREE.Object3D) => {
      g.model.add(o);
      g.added!.push(o);
      return o;
    },
    piece = (n: Piece, k: number) => {
      const o = P[n].clone(true);
      o.name = 'att_' + n;
      o.scale.multiplyScalar(k);
      return o;
    };
  const tip = has(b, 'suppressor') ? 'suppressor' : has(b, 'brake') ? 'brake' : null;
  if (tip && M.muzzle) {
    // Modelled thread forward, so it goes on turned about.
    const [x, y, z, k = 1] = M.muzzle,
      o = piece(tip, k),
      over = tip === 'suppressor' ? 0.012 : 0.02;
    o.rotation.y = Math.PI;
    o.position.set(x, y - (tip === 'suppressor' ? 0.0145 : 0.0095) * k, z + over * k);
    put(o);
    spec.muzzle = [x, y, z - (LONG[tip] - over) * k];
    if (tip === 'suppressor') spec.flash = g.stock.flash * 0.3;
  }
  if (has(b, 'grip') && M.under) {
    const [y, z] = M.under,
      o = piece('grip', 0.95);
    o.position.set(0, y - 0.115 * 0.95 + 0.012, z - LONG.grip / 2);
    put(o);
    spec.L = grip(
      [-0.004, y - 0.048, z + 0.002],
      [0.04, -0.1, -0.98],
      [1, 0.05, 0],
      [1.1, 1.2, 1.25, 1.25, 1],
      [0.9, 0.45, 0.5],
    );
    spec.brace = undefined;
  }
  if (has(b, 'laser') && M.laser) {
    const [x, y, z, a, k] = M.laser,
      h = new THREE.Group(),
      o = piece('laser', k);
    // The box is built standing on its edge: its middle goes to the mount, its thickness outward.
    o.position.set(-0.023 * k + 0.002, -0.0375 * k, -LONG.laser * k * 0.5);
    h.add(o);
    h.position.set(x, y, z);
    h.rotation.z = (-a * Math.PI) / 180;
    put(h);
  }
  if (has(b, 'holo') && M.optic) {
    const [y, z] = M.optic,
      o = piece('holo', 1);
    o.position.set(0, y, z - LONG.holo);
    o.traverse((q) => {
      if (q.name === 'lens') q.visible = false;
    });
    put(o);
    const eye = y + 0.0455;
    spec.sight = [0, eye, z];
    spec.relief = 0.17;
    g.reticle = put(mark([0, eye, z - 0.045, 0.0135]));
  }
  const m = g.part.mag;
  if (m && M.mag) {
    g.mag0 ??= { y: g.home.mag.y, s: m.scale.y };
    const [top, long, quick = 1.1] = M.mag,
      k = has(b, 'bigmag') ? long : has(b, 'quickmag') ? quick : 1;
    m.scale.y = g.mag0.s * k;
    g.home.mag.y = top + (g.mag0.y - top) * k;
    m.position.y = g.home.mag.y;
  }
  return spec;
}
// ---------------------------------------------------------------- finishes
const { uniform, attribute, materialColor, materialMetalness, materialRoughness, mx_noise_float, vec3, luminance } = S,
  { mix, smoothstep, step, fract, dot, clamp, max, pow, Fn, If, texture, uv, floor, float } = S;
/** One gun's coat of paint: live values its materials read. */
export class Paint {
  k = uniform(0);
  kind = uniform(0);
  a = uniform(new THREE.Color());
  b = uniform(new THREE.Color());
  c = uniform(new THREE.Color());
  rough = uniform(0.5);
  metal = uniform(0);
  fine = uniform(1);
  /** Front of the gun and its length, for finishes laid out along it. */
  run = uniform(new THREE.Vector2(0, 1));
  id: FinishId = 'factory';
  set(id: FinishId) {
    const f: FinishDef = FINISHES[id];
    this.id = id;
    this.k.value = id === 'factory' ? 0 : 1;
    this.kind.value = f.kind;
    this.a.value.setHex(f.a);
    this.b.value.setHex(f.b ?? f.a);
    this.c.value.setHex(f.c ?? f.a);
    this.rough.value = f.rough;
    this.metal.value = f.metal ?? 0;
    this.fine.value = f.fine ?? 1;
  }
  /** Lays the coat over what the gun already looks like: scratches, grime and bare edges stay. */
  coat(m: THREE.MeshPhysicalNodeMaterial) {
    const g: N = attribute('gp', 'vec4'),
      // Colour only: with its alpha along, every brightness below would read one too high.
      base: N = materialColor.rgb,
      // Compared with its own surroundings, so only wear and seams come through and not the colours underneath.
      mean: N = PALE[m.name]
        ? vec3(PALE[m.name], PALE[m.name], PALE[m.name])
        : m.map
          ? texture(m.map, uv()).level(5).rgb.mul(uniform(m.color))
          : base,
      ratio: N = clamp(luminance(base).div(max(luminance(mean), 0.015)), 0, 2.6),
      worn: N = smoothstep(1.9, 2.6, ratio).mul(0.5),
      on: N = this.k.mul(g.w);
    const tint: N = Fn(() => {
      const P = g.xyz.mul(this.fine).toVar(),
        c = vec3(this.a).toVar();
      If(this.kind.equal(1), () => {
        const n1 = mx_noise_float(P.mul(vec3(17, 17, 9.5))).add(mx_noise_float(P.mul(41)).mul(0.3)),
          n2 = mx_noise_float(P.mul(vec3(23, 23, 13)).add(11.7)).add(mx_noise_float(P.mul(47)).mul(0.3));
        c.assign(mix(c, vec3(this.b), smoothstep(0.03, 0.06, n1)));
        c.assign(mix(c, vec3(this.c), smoothstep(0.2, 0.23, n2)));
      })
        .ElseIf(this.kind.equal(2), () => {
          const zig = (d1: N3, d2: N3, f: number, h: number) =>
            fract(
              dot(P, vec3(...d1))
                .mul(f)
                .add(
                  fract(dot(P, vec3(...d2)).mul(h))
                    .sub(0.5)
                    .abs()
                    .mul(1.1),
                )
                .add(floor(dot(P, vec3(...d2)).mul(h)).mul(0.37)),
            );
          c.assign(mix(c, vec3(this.b), step(0.52, zig([0.2, 0.55, 1], [0.1, 1, -0.45], 9, 13))));
          c.assign(mix(c, vec3(this.c), step(0.74, zig([0.2, 1, -0.6], [0.15, 0.4, 1], 11, 8))));
        })
        .ElseIf(this.kind.equal(3), () => {
          const t = g.z.add(g.y.mul(0.45)).sub(this.run.x).div(this.run.y),
            band = (lo: number, hi: number) => step(lo, t).mul(step(t, hi));
          c.assign(mix(c, vec3(this.b), clamp(band(0.4, 0.47).add(band(0.485, 0.497)).add(band(0.512, 0.518)), 0, 1)));
        });
      return c;
    })();
    const deep: N = pow(max(ratio, 0.02), 0.55).mul(0.62).add(0.36);
    m.colorNode = mix(base, mix(tint.mul(deep), base, worn), on);
    m.metalnessNode = mix(materialMetalness, mix(this.metal, materialMetalness, worn), on);
    m.roughnessNode = mix(
      materialRoughness,
      clamp(this.rough.add(float(1).sub(ratio).mul(0.12)), 0.16, 0.95),
      on.mul(worn.oneMinus()),
    );
  }
}
/** Pale parts on a sheet with dark gaps between the pieces: their surroundings would make them look like bare metal. How bright they are. */
const PALE: Record<string, number> = { Base: 0.34, Butt: 0.34, Cartridge: 0.34 };
/** Glass, scopes, ammunition and rubber keep their own colour. */
const BARE_MAT = /glass|lens|scope|zoom|optic|colim|accesories/i,
  BARE_PART = /round|shell|belt|optic|scope|bore|shroud/;
/** One gun's stock and scope are a single material, so its scope is told apart by height. */
const BARE_ABOVE: Record<string, number> = { '02___Default': 0.162 };
/** Gives every vertex its place on the gun, and whether paint sticks to it. Shared geometry is only done once. */
export function gunSpace(model: THREE.Object3D, paint: Paint) {
  model.updateMatrixWorld(true);
  const inv = model.matrixWorld.clone().invert(),
    v = new THREE.Vector3(),
    box = new THREE.Box3();
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || o.userData.mark) return;
    const p = m.geometry.getAttribute('position');
    let gp = m.geometry.getAttribute('gp') as THREE.BufferAttribute | undefined;
    if (!gp) {
      const mat = (m.material as THREE.Material).name,
        top = BARE_ABOVE[mat] ?? Infinity;
      let bare = BARE_MAT.test(mat);
      for (let q: THREE.Object3D | null = o; q && q !== model; q = q.parent) if (BARE_PART.test(q.name)) bare = true;
      const M = inv.clone().multiply(m.matrixWorld),
        a = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(M);
        a.set([v.x, v.y, v.z, bare || v.y > top ? 0 : 1], i * 4);
      }
      gp = new THREE.BufferAttribute(a, 4);
      m.geometry.setAttribute('gp', gp);
    }
    for (let i = 0; i < gp.count; i += 7) box.expandByPoint(v.set(gp.getX(i), gp.getY(i), gp.getZ(i)));
  });
  paint.run.value.set(box.min.z, Math.max(0.05, box.max.z - box.min.z));
  return box;
}
/** Where a part goes on this gun, for pointing at it on the bench. */
export function mountPoint(g: Dressable, s: PartSlot): THREE.Vector3 | null {
  const M = MOUNTS[g.id];
  if (!M) return null;
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  if (s === 'muzzle') return M.muzzle ? at(M.muzzle[0], M.muzzle[1], M.muzzle[2]) : null;
  if (s === 'optic') return M.optic ? at(0, M.optic[0] + 0.03, M.optic[1] - 0.05) : null;
  if (s === 'under') return M.under ? at(0, M.under[0], M.under[1]) : null;
  if (s === 'laser') return M.laser ? at(M.laser[0], M.laser[1], M.laser[2]) : null;
  const m = g.part.mag;
  if (!m) return null;
  const inv = g.model.matrixWorld.clone().invert(),
    b = new THREE.Box3().setFromObject(m, true);
  return at((b.min.x + b.max.x) / 2, b.min.y * 0.7 + b.max.y * 0.3, (b.min.z + b.max.z) / 2).applyMatrix4(inv);
}
