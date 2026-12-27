import * as THREE from 'three/webgpu';
import { S, type N } from './tsl';
import { LitMaterial } from './lighting';
import { LAYER, type Level } from './level';
import { LIGHT } from '../../shared/faces';
import type { Assets } from './assets';
import type { Collision } from '../../sim/collision';
import type { V3 } from '../../sim/math';
import type { Surface } from '../../sim/types';
import { BOLT_GUNS, WEAPONS, type WeaponId } from '../../sim/weapons';
import { SPEC } from './viewmodel';
import { cellOf, type Wall, type WallKind } from '../../sim/walls';
import type { Round } from '../../sim/world';
const {
  attribute,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  float,
  Fn,
  cos,
  sin,
  mix,
  cross,
  normalize,
  cameraPosition,
  cameraWorldMatrix,
  smoothstep,
  length,
  varying,
  mrt,
  floor,
  mod,
  select,
  max,
} = S;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  R = (a = 1, b = 0) => b + Math.random() * (a - b),
  S1 = () => Math.random() * 2 - 1;
/** See-through materials must not overwrite the normals and motion vectors of what is behind them. */
export const ghost = <T extends THREE.NodeMaterial>(m: T): T => {
  const extra = mrt({ normal: vec4(0, 0, 0, 0), velocity: vec4(0, 0, 0, 0) }),
    n = m as N,
    setup = n.setup;
  // On Low there is only a colour target. Leaving the extra outputs on would then give a shader with no outputs at all.
  n.mrtNode = extra;
  n.setup = function (b: N) {
    this.mrtNode = b.renderer.getMRT() ? extra : null;
    try {
      return setup.call(this, b);
    } finally {
      this.mrtNode = extra;
    }
  };
  return m;
};
interface P {
  p: THREE.Vector3;
  v: THREE.Vector3;
  s: number;
  grow: number;
  life: number;
  age: number;
  c: [number, number, number];
  a: number;
  rot: number;
  spin: number;
  frame: number;
  g: number;
  drag: number;
  st: number;
  fin: number;
}
/** Cuts the bullet off a cartridge, leaving the empty case that gets thrown out. `keep` is the case's share of the length. */
function spent(geo: THREE.BufferGeometry, keep: number) {
  geo.computeBoundingBox();
  const b = geo.boundingBox!,
    sz = b.getSize(V()),
    ax = sz.x > sz.y && sz.x > sz.z ? 0 : sz.y > sz.z ? 1 : 2,
    u = (ax + 1) % 3,
    w = (ax + 2) % 3,
    c = b.getCenter(V()).toArray(),
    lo = b.min.toArray()[ax],
    len = sz.toArray()[ax],
    a = geo.attributes.position,
    at = (i: number, k: number) => a.array[i * 3 + k];
  let near = 0,
    far = 0;
  for (let i = 0; i < a.count; i++) {
    const t = (at(i, ax) - lo) / len,
      r = Math.hypot(at(i, u) - c[u], at(i, w) - c[w]);
    if (t < 0.08) near = Math.max(near, r);
    if (t > 0.92) far = Math.max(far, r);
  }
  const flip = near < far,
    t = (i: number) => {
      const v = (at(i, ax) - lo) / len;
      return flip ? 1 - v : v;
    },
    ix = geo.index!,
    out: number[] = [];
  for (let i = 0; i < ix.count; i += 3) {
    const q = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
    if ((t(q[0]) + t(q[1]) + t(q[2])) / 3 < keep) out.push(...q);
  }
  for (let i = 0; i < a.count; i++)
    if (t(i) > keep) (a.array as Float32Array)[i * 3 + ax] = lo + len * (flip ? 1 - keep : keep);
  geo.setIndex(out);
  geo.setDrawRange(0, Infinity);
  geo.boundingBox = null;
  const used = new Set(out),
    ex = out[0];
  for (let i = 0; i < a.count; i++)
    if (!used.has(i)) for (let k = 0; k < 3; k++) (a.array as Float32Array)[i * 3 + k] = at(ex, k);
}
/** Camera-facing quads in one draw call. st > 0 stretches a sprite along its velocity. */
class Sprites {
  mesh: THREE.Mesh;
  private list: P[] = [];
  private pos: THREE.InstancedBufferAttribute;
  private col: THREE.InstancedBufferAttribute;
  private dir: THREE.InstancedBufferAttribute;
  private ex: THREE.InstancedBufferAttribute;
  private geo: THREE.InstancedBufferGeometry;
  constructor(
    private cap: number,
    tex: THREE.Texture | null,
    cells: number,
    additive: boolean,
  ) {
    const g = (this.geo = new THREE.InstancedBufferGeometry()),
      q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index;
    g.setAttribute('position', q.attributes.position);
    g.setAttribute('uv', q.attributes.uv);
    g.setAttribute('normal', q.attributes.normal);
    const mk = (n: string) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(n, a);
      return a;
    };
    this.pos = mk('aPos');
    this.col = mk('aCol');
    this.dir = mk('aDir');
    this.ex = mk('aEx');
    g.instanceCount = 0;
    const m = ghost(
      new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        fog: false,
        side: THREE.DoubleSide,
      }),
    );
    const aP = attribute('aPos', 'vec4'),
      aC = attribute('aCol', 'vec4'),
      aD = attribute('aDir', 'vec4'),
      aE = attribute('aEx', 'vec4'),
      pl = attribute('position', 'vec3');
    m.positionNode = Fn(() => {
      const c = cos(aE.x),
        s = sin(aE.x),
        x = pl.x.mul(c).sub(pl.y.mul(s)),
        y = pl.x.mul(s).add(pl.y.mul(c)),
        right = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz,
        up = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz;
      const bill = right.mul(x).add(up.mul(y)).mul(aP.w),
        side = normalize(cross(aD.xyz, cameraPosition.sub(aP.xyz)).add(vec3(1e-5, 0, 0))),
        str = side.mul(pl.x.mul(aP.w)).add(aD.xyz.mul(pl.y.mul(aD.w)));
      return aP.xyz.add(select(aD.w.greaterThan(0), str, bill));
    })();
    const col = varying(aC),
      ex = varying(aE);
    m.colorNode = Fn(() => {
      const near = smoothstep(0.12, 0.7, length(S.positionWorld.sub(cameraPosition)));
      if (!tex) {
        const p = uv().sub(0.5).mul(2),
          e = smoothstep(1, 0, p.x.abs()).mul(smoothstep(1, 0.55, p.y.abs()));
        return additive ? vec4(col.rgb.mul(e.mul(col.a).mul(near)), 1) : vec4(col.rgb, col.a.mul(e).mul(near));
      }
      const n = float(cells),
        f = floor(ex.y.add(0.5)),
        t = texture(
          tex,
          uv()
            .add(vec2(mod(f, n), floor(f.div(n))))
            .div(n),
        );
      return additive
        ? vec4(t.rgb.mul(col.rgb).mul(col.a.mul(near)), 1)
        : vec4(t.rgb.mul(col.rgb), t.a.mul(col.a).mul(near));
    })() as N;
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 4 : 3;
  }
  add(o: Partial<P> & { p: THREE.Vector3; s: number; life: number }) {
    if (this.list.length >= this.cap) this.list.shift();
    this.list.push({
      v: V(),
      grow: 0,
      age: 0,
      c: [1, 1, 1],
      a: 1,
      rot: R(6.28),
      spin: 0,
      frame: 0,
      g: 0,
      drag: 0,
      st: 0,
      fin: 0,
      ...o,
    });
  }
  update(dt: number, sortFrom: THREE.Vector3 | null, col: Collision | null) {
    const L = this.list;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.v.y -= p.g * dt;
      const d = Math.exp(-p.drag * dt);
      p.v.multiplyScalar(d);
      if (col && p.g > 2 && p.v.lengthSq() > 0.2) {
        const l = p.v.length() * dt,
          h = l > 0.004 ? col.cast(p.p, { x: (p.v.x * dt) / l, y: (p.v.y * dt) / l, z: (p.v.z * dt) / l }, l) : null;
        if (h) {
          const vn = p.v.x * h.n.x + p.v.y * h.n.y + p.v.z * h.n.z;
          p.v.x -= 1.35 * vn * h.n.x;
          p.v.y -= 1.35 * vn * h.n.y;
          p.v.z -= 1.35 * vn * h.n.z;
          p.v.multiplyScalar(0.45);
          p.p.set(h.p.x + h.n.x * 0.01, h.p.y + h.n.y * 0.01, h.p.z + h.n.z * 0.01);
        }
      }
      p.p.addScaledVector(p.v, dt);
      p.s += p.grow * dt;
      p.grow *= Math.exp(-3 * dt);
      p.rot += p.spin * dt;
      L[n++] = p;
    }
    L.length = n;
    if (sortFrom) L.sort((a, b) => b.p.distanceToSquared(sortFrom) - a.p.distanceToSquared(sortFrom));
    const P0 = this.pos.array as Float32Array,
      C = this.col.array as Float32Array,
      D = this.dir.array as Float32Array,
      E = this.ex.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const p = L[i],
        k = i * 4,
        u = p.age / p.life,
        fade = (p.fin > 0 ? Math.min(1, p.age / p.fin) : 1) * Math.min(1, (1 - u) * (p.st ? 3 : 1.6));
      P0[k] = p.p.x;
      P0[k + 1] = p.p.y;
      P0[k + 2] = p.p.z;
      P0[k + 3] = p.s;
      C[k] = p.c[0];
      C[k + 1] = p.c[1];
      C[k + 2] = p.c[2];
      C[k + 3] = p.a * fade;
      const sp = p.st ? p.v.length() : 0;
      D[k + 3] = sp > 0.3 ? Math.max(p.s, sp * p.st) : 0;
      if (sp > 0.3) {
        D[k] = p.v.x / sp;
        D[k + 1] = p.v.y / sp;
        D[k + 2] = p.v.z / sp;
      }
      E[k] = p.rot;
      E[k + 1] = p.frame;
    }
    this.geo.instanceCount = n;
    this.mesh.visible = n > 0;
    for (const a of [this.pos, this.col, this.dir, this.ex]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * 4);
      a.needsUpdate = n > 0;
    }
  }
}
interface Trace {
  id: number;
  head: THREE.Vector3;
  dir: THREE.Vector3;
  gone: number;
  len: number;
  off: THREE.Vector3;
  end: boolean;
  age: number;
  /** seconds since the simulation last moved it */ idle: number;
  hot: number;
  w: number;
}
/** How much bigger than a carbine a gun's flash, smoke and strikes are. */
const heft = (w: WeaponId) => (w === 'sniper' ? 1.7 : SPEC[w].flash),
  bite = (w: WeaponId) => {
    const d = WEAPONS[w];
    return w === 'heavy'
      ? 2.3
      : BOLT_GUNS.includes(w)
        ? 1.6
        : d.pellets
          ? 0.6
          : d.cls === 'smg' || w === 'pistol' || w === 'mpistol'
            ? 0.75
            : w === 'dmr' || w === 'magnum' || w === 'revolver'
              ? 1.3
              : 1;
  };
const DUST: Record<Surface, [number, number, number]> = {
  concrete: [0.52, 0.5, 0.47],
  brick: [0.5, 0.33, 0.26],
  metal: [0.35, 0.34, 0.33],
  wood: [0.5, 0.38, 0.25],
  dirt: [0.33, 0.27, 0.2],
  cloth: [0.42, 0.4, 0.34],
  flesh: [0.3, 0.02, 0.015],
};
/** A lump of wall: brick and plaster break into blocks, wood into splinters. */
interface Chunk {
  p: THREE.Vector3;
  v: THREE.Vector3;
  q: THREE.Quaternion;
  w: THREE.Vector3;
  s: THREE.Vector3;
  low: number;
  rest: boolean;
  age: number;
  hits: number;
}
const RUBBLE: Record<'brick' | 'plaster' | 'wood', { set: string; cap: number; tint: [number, number, number] }> = {
  brick: { set: 'brick', cap: 150, tint: [0.95, 0.86, 0.82] },
  plaster: { set: 'plaster', cap: 90, tint: [1, 0.97, 0.92] },
  wood: { set: 'planks', cap: 150, tint: [1.25, 1.15, 1] },
};
const kin = (k: WallKind) => (k === 'brick' ? 'brick' : k === 'plaster' ? 'plaster' : 'wood');
/** An irregular lump: a box with every corner knocked about, in one of the wall's own textures. */
function lump(long: number, seed: number) {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2),
    a = g.attributes.position,
    r = (x: number, y: number, z: number, k: number) => {
      const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 19.19 + seed * 7.3) * 43758.5453;
      return (v - Math.floor(v) - 0.5) * 2;
    };
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i),
      e = Math.abs(x) + Math.abs(y) + Math.abs(z) > 1.2 ? 0.17 : 0.1,
      taper = long > 1.5 ? 1 - 0.55 * Math.abs(x) * (0.6 + 0.4 * r(x, 0, 0, 9)) : 1;
    a.setXYZ(i, (x + r(x, y, z, 1) * e) * long, (y + r(x, y, z, 2) * e) * taper, (z + r(x, y, z, 3) * e) * taper);
  }
  g.computeVertexNormals();
  return g;
}
export class Effects {
  group = new THREE.Group();
  private smoke!: Sprites;
  private bits!: Sprites;
  private glow!: Sprites;
  private spark!: Sprites;
  private flash!: Sprites;
  private side!: Sprites;
  private vapor!: Sprites;
  private traces = new Map<number, Trace>();
  private traceMesh!: Sprites;
  private red!: Sprites;
  private decals!: THREE.InstancedMesh;
  private dFrame!: THREE.InstancedBufferAttribute;
  private dn = 0;
  private shells: {
    m: THREE.InstancedMesh;
    list: {
      p: THREE.Vector3;
      v: THREE.Vector3;
      q: THREE.Quaternion;
      w: THREE.Vector3;
      rest: boolean;
      age: number;
      hits: number;
    }[];
  }[] = [];
  private lamps: { l: THREE.PointLight; t: number; peak: number; hold: number }[] = [];
  private rubble = {} as Record<'brick' | 'plaster' | 'wood', { m: THREE.InstancedMesh; list: Chunk[] }>;
  /** Rounds in the air: a model each, kept between shots. */
  private flying = new Map<number, { o: THREE.Object3D; off: THREE.Vector3; trail: number; kind: string }>();
  private spare: Record<string, THREE.Object3D[]> = {};
  private noseCone!: THREE.Object3D;
  private slug!: THREE.Object3D;
  private dAt = new Float32Array(360 * 3);
  onChunk: (p: THREE.Vector3, k: 'brick' | 'plaster' | 'wood', v: number) => void = () => {};
  onShell: (p: THREE.Vector3, n: number) => void = () => {};
  density = 1;
  constructor(
    public col: Collision,
    public level: Level,
    private lights: number,
  ) {}
  async load(A: Assets) {
    const [flash, side, smoke, bits, dec, sn, pi, pu] = await Promise.all([
        A.image('assets/fx/flash.webp'),
        A.image('assets/fx/flashside.webp'),
        A.image('assets/fx/smoke.webp'),
        A.image('assets/fx/debris.webp'),
        A.image('assets/fx/decals.webp'),
        A.model('gun_sniper'),
        A.model('gun_pistol'),
        A.model('gun_pump'),
      ]),
      [launcher, grenade, ...sets] = await Promise.all([
        A.model('gun_rocket'),
        A.model('shell_40'),
        ...Object.values(RUBBLE).map((r) => A.set(r.set as never)),
      ]);
    this.smoke = new Sprites(420, smoke, 2, false);
    this.bits = new Sprites(300, bits, 2, false);
    this.glow = new Sprites(90, flash, 2, true);
    this.spark = new Sprites(420, null, 1, true);
    this.flash = new Sprites(40, flash, 2, true);
    this.side = new Sprites(40, side, 2, true);
    this.vapor = new Sprites(60, null, 1, false);
    this.traceMesh = new Sprites(80, null, 1, true);
    this.red = new Sprites(1, flash, 2, true);
    for (const s of [
      this.smoke,
      this.bits,
      this.glow,
      this.spark,
      this.flash,
      this.side,
      this.vapor,
      this.traceMesh,
      this.red,
    ])
      this.group.add(s.mesh);
    const m = ghost(
      new LitMaterial({
        transparent: true,
        depthWrite: false,
        roughness: 0.92,
        metalness: 0,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    const g = new THREE.PlaneGeometry(1, 1),
      CAP = 360;
    this.dFrame = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1);
    g.setAttribute('aF', this.dFrame);
    const f = varying(attribute('aF', 'float')),
      t = texture(
        dec,
        uv()
          .add(vec2(mod(floor(f.add(0.5)), 2), floor(floor(f.add(0.5)).div(2)).oneMinus()))
          .div(2),
      );
    m.colorNode = vec4(t.rgb, t.a) as N;
    m.probeOffset = 0.2;
    this.decals = new THREE.InstancedMesh(g, m, CAP);
    this.decals.count = 0;
    this.decals.frustumCulled = false;
    this.decals.receiveShadow = true;
    this.decals.renderOrder = 1;
    this.group.add(this.decals);
    for (const [i, [src, name, len]] of (
      [
        [pi, 'round', 0.021],
        [sn, 'round', 0.052],
        [sn, 'round', 0.043],
        [pu, 'round', 0.064],
      ] as const
    ).entries()) {
      let mesh: THREE.Mesh | null = null;
      src.scene.traverse((o) => {
        if (o.name === name) mesh = ((o as THREE.Mesh).isMesh ? o : o.children[0]) as THREE.Mesh;
      });
      const geo = (mesh! as THREE.Mesh).geometry.clone();
      {
        const a = geo.attributes.position,
          p = new Float32Array(a.count * 3);
        for (let i = 0; i < a.count; i++) {
          p[i * 3] = a.getX(i);
          p[i * 3 + 1] = a.getY(i);
          p[i * 3 + 2] = a.getZ(i);
        }
        geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
      }
      if (i < 3) spent(geo, i === 0 ? 0.64 : 0.7);
      geo.computeBoundingBox();
      const b = geo.boundingBox!,
        sz = b.getSize(V()),
        c = b.getCenter(V());
      geo.translate(-c.x, -c.y, -c.z);
      const L = Math.max(sz.x, sz.y, sz.z);
      geo.scale(len / L, len / L, len / L);
      const mat = (mesh! as THREE.Mesh).material as THREE.MeshStandardMaterial,
        im = new THREE.InstancedMesh(
          geo,
          (() => {
            const m = (mat instanceof LitMaterial ? mat.clone() : LitMaterial.from(mat)) as LitMaterial;
            m.side = THREE.DoubleSide;
            return m;
          })(),
          36,
        );
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = true;
      im.receiveShadow = true;
      im.layers.enable(LAYER.DYNAMIC);
      this.group.add(im);
      this.shells.push({ m: im, list: [] });
    }
    // What comes out of a wall, in the wall's own material.
    (Object.keys(RUBBLE) as (keyof typeof RUBBLE)[]).forEach((k, i) => {
      const r = RUBBLE[k],
        t = sets[i] as Awaited<ReturnType<Assets['set']>>,
        mat = new LitMaterial(),
        U = uv()
          .mul(k === 'wood' ? vec2(0.5, 0.12) : vec2(0.16, 0.16))
          .add(varying(attribute('aU', 'vec2'))),
        geo = lump(k === 'wood' ? 4.5 : k === 'brick' ? 1.5 : 1.2, i),
        off = new Float32Array(r.cap * 2).map(() => Math.random());
      geo.setAttribute('aU', new THREE.InstancedBufferAttribute(off, 2));
      mat.colorNode = vec4(texture(t.diff, U).rgb.mul(vec3(...r.tint)), 1) as N;
      mat.roughness = 0.95;
      mat.metalness = 0;
      const m = new THREE.InstancedMesh(geo, mat, r.cap);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = m.receiveShadow = true;
      m.layers.enable(LAYER.DYNAMIC);
      this.group.add(m);
      this.rubble[k] = { m, list: [] };
    });
    const lone = (src: THREE.Object3D, only: string | null, len: number) => {
      const g = new THREE.Group(),
        c = src.clone(true);
      c.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        let q: THREE.Object3D | null = o,
          ok = !only;
        for (; q; q = q.parent) if (q.name === only) ok = true;
        m.visible = ok;
        m.material = LitMaterial.from(m.material as THREE.MeshStandardMaterial);
        m.castShadow = m.receiveShadow = true;
        m.layers.enable(LAYER.DYNAMIC);
      });
      const b = new THREE.Box3();
      c.updateMatrixWorld(true);
      c.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.visible) b.expandByObject(o, true);
      });
      const z = b.getSize(V()),
        k = len / Math.max(z.x, z.y, z.z);
      c.position.sub(b.getCenter(V())).multiplyScalar(k);
      c.scale.multiplyScalar(k);
      g.add(c);
      return g;
    };
    this.noseCone = lone(launcher.scene, 'round', 0.82);
    this.slug = lone(grenade.scene, null, 0.095);
    for (let i = 0; i < this.lights; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 11, 1.8);
      this.group.add(l);
      this.lamps.push({ l, t: 9, peak: 0, hold: 0.055 });
    }
  }
  /** How much light a puff of dust would catch here. */
  private light(p: V3): number {
    const amb = this.level.baked.ambient(p as THREE.Vector3),
      s = LIGHT.sunDir,
      h = this.col.cast(p, s, 90);
    return amb * 0.95 + (h ? 0 : 2.1);
  }
  private puff(
    p: THREE.Vector3,
    v: THREE.Vector3,
    c: number[],
    L: number,
    s: number,
    grow: number,
    life: number,
    a: number,
    o: Partial<P> = {},
  ) {
    this.smoke.add({
      p: p.clone(),
      v,
      s,
      grow,
      life,
      a,
      c: [c[0] * L, c[1] * L, c[2] * L],
      frame: (Math.random() * 4) | 0,
      spin: S1() * 0.7,
      drag: 3.2,
      fin: 0.02,
      ...o,
    });
  }
  pointLight(p: V3, power: number, hold = 0.055) {
    if (!this.lamps.length) return;
    let b = this.lamps[0];
    for (const l of this.lamps) if (l.t > b.t) b = l;
    b.t = 0;
    b.peak = power;
    b.hold = hold;
    b.l.position.set(p.x, p.y, p.z);
  }
  /** Third-person muzzle blast. */
  muzzle(p: THREE.Vector3, dir: V3, w: WeaponId, fp: boolean, scoped = false, quiet = false) {
    const d0 = WEAPONS[w],
      k = heft(w) * (quiet && !d0.quiet ? 0.6 : 1);
    if (d0.round) return this.lob(p, dir, w, fp);
    this.pointLight({ x: p.x + dir.x * 0.3, y: p.y + dir.y * 0.3, z: p.z + dir.z * 0.3 }, 26 * k * (quiet ? 0.12 : 1));
    if (!fp && !quiet) {
      const d = V(dir.x, dir.y, dir.z);
      this.flash.add({
        p: p.clone().addScaledVector(d, 0.1),
        s: R(0.62, 0.42) * k,
        life: 0.045,
        frame: (Math.random() * 4) | 0,
        c: [7, 7, 7],
      });
      this.side.add({
        p: p.clone().addScaledVector(d, 0.22 * k),
        v: d.clone(),
        st: 0.75 * k,
        s: 0.42 * k,
        life: 0.045,
        frame: (Math.random() * 4) | 0,
        c: [6, 6, 6],
        drag: 0,
      });
    }
    const L = this.light(p);
    const n = scoped ? 1 : Math.ceil((d0.bolt || d0.pellets ? 5 : fp ? 1 : 2) * this.density);
    for (let i = 0; i < n; i++)
      this.puff(
        V(p.x + dir.x * 0.12, p.y + dir.y * 0.12, p.z + dir.z * 0.12),
        V(dir.x * R(3.4, 0.6) + S1() * 0.3, dir.y * 2 + R(0.5, 0.1), dir.z * R(3.4, 0.6) + S1() * 0.3),
        [0.6, 0.6, 0.6],
        L,
        0.05 * k,
        R(1.1, 0.5) * k,
        R(0.7, 0.35) * k,
        (scoped ? 0.025 : fp ? 0.09 : 0.16) * Math.min(k, 1.4),
      );
  }
  /** A grenade leaving its barrel is a puff; a rocket leaving its tube fills the space behind it. */
  private lob(p: THREE.Vector3, dir: V3, w: WeaponId, fp: boolean) {
    const L = this.light(p),
      D = V(dir.x, dir.y, dir.z),
      tube = WEAPONS[w].hold === 'shoulder',
      den = this.density;
    this.pointLight(
      { x: p.x + dir.x * 0.3, y: p.y + dir.y * 0.3, z: p.z + dir.z * 0.3 },
      tube ? 70 : 14,
      tube ? 0.11 : 0.055,
    );
    for (let i = 0; i < (tube ? 9 : 5) * den; i++)
      this.puff(
        p.clone().addScaledVector(D, 0.2),
        D.clone()
          .multiplyScalar(R(tube ? 6 : 4, 0.6))
          .add(V(S1() * 0.7, R(0.7, -0.1), S1() * 0.7)),
        [0.66, 0.65, 0.63],
        L,
        0.09,
        R(tube ? 2.2 : 1.2, 0.7),
        R(tube ? 1.5 : 0.8, 0.4),
        fp ? 0.16 : 0.34,
      );
    if (!tube) return;
    // Back-blast, from a metre behind the shooter.
    const back = p.clone().addScaledVector(D, fp ? -1.7 : -1.5);
    for (let i = 0; i < 26 * den; i++)
      this.puff(
        back.clone().add(V(S1() * 0.12, S1() * 0.12, S1() * 0.12)),
        D.clone()
          .multiplyScalar(-R(17, 4))
          .add(V(S1() * 2.4, S1() * 1.6 + 0.4, S1() * 2.4)),
        [0.6, 0.58, 0.54],
        L,
        0.22,
        R(3.6, 1.6),
        R(2.4, 1),
        0.42,
        { drag: 3.6 },
      );
    if (!fp)
      for (let i = 0; i < 2; i++)
        this.flash.add({
          p: back.clone().addScaledVector(D, -0.3 * i),
          s: R(1.1, 0.7),
          life: 0.06,
          frame: (Math.random() * 4) | 0,
          c: [10, 6, 3],
        });
    const f = this.col.cast(back, { x: 0, y: -1, z: 0 }, 2.2);
    if (f) this.dust(f.p as V3, f.surface, 1.6);
  }
  /** A round off a hard surface: a fan of sparks the way it goes, and a scuff. */
  ricochet(p: V3, n: V3, dir: V3, sf: Surface, w: WeaponId) {
    const P = V(p.x, p.y, p.z),
      Nn = V(n.x, n.y, n.z),
      D = V(dir.x, dir.y, dir.z),
      L = this.light(V(p.x + n.x * 0.12, p.y + n.y * 0.12, p.z + n.z * 0.12)),
      k = bite(w),
      c = DUST[sf],
      hot = sf === 'metal' ? 1.4 : 1;
    // The bullet itself is gone in a frame or two. What the eye follows is a scrap of hot jacket on the same line.
    const free = this.col.cast(V(p.x + n.x * 0.02, p.y + n.y * 0.02, p.z + n.z * 0.02), dir, 26)?.t ?? 26,
      fast = 62 + 30 * Math.random();
    if (free > 0.8)
      this.spark.add({
        p: P.clone().addScaledVector(D, 0.1),
        v: D.clone().multiplyScalar(fast),
        s: 0.03 * Math.sqrt(k),
        life: Math.min(0.34, (free - 0.4) / fast),
        g: 2,
        drag: 0.4,
        st: 0.034,
        c: [22, 13, 5],
        a: 1,
      });
    for (let i = 0; i < R(26, 15) * k * hot * this.density; i++)
      this.spark.add({
        p: P.clone().addScaledVector(Nn, 0.012),
        v: D.clone()
          .multiplyScalar(R(17, 4) * k)
          .add(V(S1(), S1(), S1()).multiplyScalar(R(2.6, 0.6))),
        s: R(0.021, 0.009),
        life: R(0.42, 0.1),
        g: 10,
        drag: 1.6,
        st: 0.024,
        c: [15, 7.5 + R(2), 2.2],
        a: 1,
      });
    this.glow.add({
      p: P.clone().addScaledVector(Nn, 0.03),
      s: R(0.3, 0.2) * k,
      life: 0.05,
      frame: (Math.random() * 3) | 0,
      c: [3.8, 3, 2.2],
    });
    for (let i = 0; i < 4 * this.density; i++)
      this.puff(
        P.clone().addScaledVector(Nn, 0.05),
        D.clone().multiplyScalar(R(3.4, 1)).addScaledVector(Nn, R(1.2, 0.3)),
        c,
        L,
        0.07 * k,
        R(1.3, 0.7) * k,
        R(0.9, 0.4),
        0.42,
        { drag: 4 },
      );
    this.decal(P, Nn, sf === 'metal' ? 1 : 0, (sf === 'metal' ? 0.1 : 0.17) * k);
  }
  /** Bullet flight as reported by the simulation; the streak is drawn between render frames. */
  path(
    e: { id: number; from: V3; to: V3; first: boolean; end: boolean; weapon: WeaponId },
    muzzle: THREE.Vector3 | null,
    hot: boolean,
  ) {
    let t = this.traces.get(e.id);
    const d = V(e.to.x - e.from.x, e.to.y - e.from.y, e.to.z - e.from.z),
      l = d.length();
    if (l > 1e-5) d.divideScalar(l);
    if (!t) {
      t = {
        id: e.id,
        head: V(e.from.x, e.from.y, e.from.z),
        dir: d,
        gone: 0,
        len: BOLT_GUNS.includes(e.weapon) ? 16 : WEAPONS[e.weapon].pellets ? 4 : 7.5,
        off: muzzle ? muzzle.clone().sub(e.from as THREE.Vector3) : V(),
        end: false,
        age: 0,
        idle: 0,
        hot: (hot ? 1 : 0.16) * (WEAPONS[e.weapon].quiet ? 0.35 : WEAPONS[e.weapon].pellets ? 0.5 : 1),
        w: BOLT_GUNS.includes(e.weapon)
          ? e.weapon === 'heavy'
            ? 0.05
            : 0.035
          : WEAPONS[e.weapon].pellets
            ? 0.014
            : 0.022,
      };
      this.traces.set(e.id, t);
    }
    t.head.set(e.to.x, e.to.y, e.to.z);
    if (l > 1e-3 && !e.first && t.dir.dot(d) < 0.995) {
      // Knocked onto a new line: the streak starts again from there, bright enough to follow.
      t.gone = 0;
      t.off.set(0, 0, 0);
      t.hot = 1.2;
      t.len = Math.max(t.len, 6);
    }
    if (l > 1e-5) t.dir.copy(d);
    t.gone += l;
    t.idle = 0;
    if (e.end) t.end = true;
  }
  trail(a: THREE.Vector3, b: V3) {
    const d = V(b.x - a.x, b.y - a.y, b.z - a.z),
      l = d.length();
    if (l < 2) return;
    d.divideScalar(l);
    const L = Math.min(2.2, this.light(a) * 0.55 + 0.35),
      n = Math.min(14, Math.ceil(l / 9));
    for (let i = 0; i < n; i++) {
      const seg = l / n,
        c = a.clone().addScaledVector(d, seg * (i + 0.5));
      this.vapor.add({
        p: c,
        v: d.clone().multiplyScalar(0.5),
        st: seg * 2 * 1.12,
        s: 0.035,
        grow: 0.09,
        life: R(1.25, 0.95),
        a: 0.34,
        c: [0.8 * L, 0.84 * L, 0.9 * L],
        drag: 0,
      });
    }
  }
  impact(p: V3, n: V3, dir: V3, sf: Surface, w: WeaponId, exit: boolean) {
    const P = V(p.x, p.y, p.z),
      Nn = V(n.x, n.y, n.z),
      k = bite(w),
      L = this.light(V(p.x + n.x * 0.12, p.y + n.y * 0.12, p.z + n.z * 0.12)),
      D = V(dir.x, dir.y, dir.z),
      refl = D.clone().addScaledVector(Nn, -2 * D.dot(Nn)),
      c = DUST[sf],
      // Nine pellets land at once; each brings its share.
      den = this.density * (WEAPONS[w].pellets ? 0.4 : 1);
    const out = (sp: number, spread: number) =>
      Nn.clone()
        .multiplyScalar(R(1, 0.5) * sp)
        .add(V(S1(), S1(), S1()).multiplyScalar(spread))
        .addScaledVector(refl, sp * 0.3);
    if (sf === 'flesh') {
      this.blood(P, D, k);
      return;
    }
    if (sf === 'metal') {
      const m = Math.ceil(R(21, 12) * k * den);
      for (let i = 0; i < m; i++)
        this.spark.add({
          p: P.clone().addScaledVector(Nn, 0.01),
          v: out(6.5 * k, 3.4),
          s: R(0.015, 0.008),
          life: R(0.5, 0.12),
          g: 11,
          drag: 1.2,
          st: 0.022,
          c: [13, 6.2 + R(2), 1.7],
          a: 1,
        });
      this.glow.add({
        p: P.clone().addScaledVector(Nn, 0.03),
        s: R(0.26, 0.16) * k,
        life: 0.05,
        frame: (Math.random() * 3) | 0,
        c: [3.4, 2.8, 2.2],
      });
      this.puff(P.clone().addScaledVector(Nn, 0.04), out(0.7, 0.2), c, L, 0.05, 0.5, 0.5, 0.22);
    } else {
      const dirt = sf === 'dirt',
        m = Math.ceil((dirt ? 5 : 4) * den * k);
      for (let i = 0; i < m; i++)
        this.puff(
          P.clone().addScaledVector(Nn, 0.05),
          out((dirt ? 2.4 : 1.9) * k, 0.35).add(V(0, dirt ? 1 : 0.2, 0)),
          c,
          L,
          R(0.16, 0.08) * k,
          R(1.9, 1) * k,
          R(1.7, 0.7),
          dirt ? 0.66 : 0.56,
          { drag: 4 },
        );
      this.puff(
        P.clone().addScaledVector(Nn, 0.09),
        Nn.clone()
          .multiplyScalar(5.5 * k)
          .add(V(0, dirt ? 1.4 : 0, 0)),
        c,
        L,
        0.06,
        1.9 * k,
        0.34,
        0.8,
        { drag: 6 },
      );
      const b = Math.ceil(R(14, 8) * k * den);
      for (let i = 0; i < b; i++)
        this.bits.add({
          p: P.clone().addScaledVector(Nn, 0.02),
          v: out(4.4 * k, 2.1).add(V(0, 1.2, 0)),
          s: R(sf === 'wood' ? 0.09 : 0.075, 0.02),
          life: R(1.2, 0.55),
          g: 9.8,
          drag: 0.4,
          spin: S1() * 14,
          frame: (Math.random() * 4) | 0,
          c: [c[0] * L * 0.8, c[1] * L * 0.8, c[2] * L * 0.8],
        });
      if (sf === 'concrete' && Math.random() < 0.5)
        for (let i = 0; i < 3; i++)
          this.spark.add({
            p: P.clone(),
            v: out(5, 3),
            s: 0.008,
            life: R(0.2, 0.06),
            g: 10,
            st: 0.02,
            c: [10, 5.5, 2],
          });
    }
    if (exit)
      for (let i = 0; i < 3 * den; i++)
        this.puff(
          P.clone().addScaledVector(Nn, 0.06),
          D.clone()
            .multiplyScalar(R(3.4, 1.2))
            .add(V(S1() * 0.4, S1() * 0.4, S1() * 0.4)),
          c,
          L,
          0.08,
          1.2,
          R(0.9, 0.5),
          0.42,
        );
    if (sf !== 'cloth')
      this.decal(
        P,
        Nn,
        sf === 'metal' ? 1 : sf === 'wood' ? 2 : 0,
        (sf === 'metal' ? 0.11 : sf === 'dirt' ? 0.14 : 0.2) * k * R(1.15, 0.85),
      );
  }
  /** The blow itself, on top of the blood: dust and lint beaten out of clothing and webbing, which is what reads at range. */
  slap(p: V3, dir: V3, k: number, killed: boolean, head = false) {
    const P = V(p.x, p.y, p.z),
      D = V(dir.x, dir.y, dir.z),
      L = this.light(P),
      c = [0.4, 0.36, 0.3],
      n = Math.ceil((head ? 2 : killed ? 6 : 4) * this.density),
      // Clear of the arms and webbing, which would otherwise hide it from whoever fired.
      out = head ? 0.12 : 0.36;
    for (let i = 0; i < n; i++)
      this.puff(
        P.clone().addScaledVector(D, -out),
        D.clone()
          .multiplyScalar(-R(3.4, 1.2) * k)
          .add(V(S1() * 2.4, S1() * 1.8 + 0.5, S1() * 2.4)),
        c,
        L,
        R(0.26, 0.15) * k,
        R(2.6, 1.5) * k,
        R(0.42, 0.22),
        0.5,
        { drag: 8 },
      );
    for (let i = 0; i < 9 * k * this.density; i++)
      this.bits.add({
        p: P.clone().addScaledVector(D, -out),
        v: D.clone()
          .multiplyScalar(-R(2.4, 0.6))
          .add(V(S1() * 1.8, R(1.9, 0), S1() * 1.8)),
        s: R(0.045, 0.014),
        life: R(0.8, 0.35),
        g: 7,
        drag: 1.8,
        frame: (Math.random() * 4) | 0,
        spin: S1() * 10,
        c: [0.1 * L, 0.1 * L, 0.075 * L],
      });
  }
  /** An explosion. `r` is how far it hurts, `n` the surface it burst on. */
  blast(p: V3, r = 9, n: V3 = { x: 0, y: 1, z: 0 }) {
    const Nn = V(n.x, n.y, n.z),
      k = THREE.MathUtils.clamp(r / 9, 0.42, 1),
      P = V(p.x, p.y, p.z).addScaledVector(Nn, 0.4 * k),
      L = this.light({ x: P.x + n.x * 0.5, y: P.y + n.y * 0.5 + 0.3, z: P.z + n.z * 0.5 }),
      den = Math.max(0.6, this.density) * (0.45 + 0.55 * k),
      up = () => {
        const d = V(S1(), S1(), S1()).normalize();
        const a = d.dot(Nn);
        // Out from the surface, never into it.
        return a < 0.05 ? d.addScaledVector(Nn, 0.05 - a + R(0.4)).normalize() : d;
      };
    this.pointLight({ x: P.x + n.x * 0.8, y: P.y + n.y * 0.8, z: P.z + n.z * 0.8 }, 900 * k * k, 0.09);
    for (let i = 0; i < 6; i++)
      this.flash.add({
        p: P.clone().add(V(S1() * 0.7, S1() * 0.5, S1() * 0.7).multiplyScalar(k)),
        s: R(6, 3.4) * k,
        life: R(0.12, 0.07),
        frame: (Math.random() * 4) | 0,
        c: [15, 10, 5],
      });
    // Fire that goes to soot, then a column that hangs about.
    for (let i = 0; i < 26 * den; i++)
      this.puff(
        P.clone(),
        up().multiplyScalar(R(15, 4) * k),
        [4.5, 1.7, 0.45],
        1.4,
        0.5 * k,
        R(3.4, 1.8) * k,
        R(0.36, 0.18),
        0.8,
        { drag: 5.5 },
      );
    for (let i = 0; i < 34 * den; i++)
      this.puff(
        P.clone().add(V(S1(), S1() * 0.4 + 0.2, S1()).multiplyScalar(k)),
        up().multiplyScalar(R(11, 2) * k),
        [0.16, 0.145, 0.13],
        L,
        0.7 * k,
        R(5.5, 2.8) * k,
        R(4.2, 1.8) * (0.55 + 0.45 * k),
        0.72,
        { drag: 2.6 },
      );
    // A ring of dust running out along the surface.
    const a0 = Math.abs(Nn.y) > 0.7 ? V(1, 0, 0) : V(0, 1, 0),
      e1 = a0.cross(Nn).normalize(),
      e2 = Nn.clone().cross(e1);
    for (let i = 0; i < 22 * den; i++) {
      const a = R(6.283),
        d = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a));
      this.puff(
        V(p.x, p.y, p.z).addScaledVector(Nn, 0.15).addScaledVector(d, k),
        d.multiplyScalar(R(13, 7) * k).addScaledVector(Nn, R(1.2)),
        [0.42, 0.38, 0.32],
        L,
        0.5 * k,
        R(3, 1.8) * k,
        R(1.8, 0.9),
        0.5,
        { drag: 3.4 },
      );
    }
    for (let i = 0; i < 60 * den; i++)
      this.bits.add({
        p: P.clone(),
        v: up().multiplyScalar(R(19, 5) * (0.5 + 0.5 * k)),
        s: R(0.2, 0.04) * (0.5 + 0.5 * k),
        life: R(2.4, 1),
        g: 9.8,
        drag: 0.3,
        spin: S1() * 16,
        frame: (Math.random() * 4) | 0,
        c: [0.2 * L, 0.18 * L, 0.16 * L],
      });
    for (let i = 0; i < 90 * den; i++)
      this.spark.add({
        p: P.clone(),
        v: up().multiplyScalar(R(24, 8) * (0.5 + 0.5 * k)),
        s: R(0.03, 0.012),
        life: R(1.1, 0.3),
        g: 11,
        drag: 1,
        st: 0.03,
        c: [14, 6.5, 1.8],
        a: 1,
      });
    // Scorch where it burst, and on the ground if that is close under it.
    const hit = this.col.cast(P, { x: -n.x, y: -n.y, z: -n.z }, 1);
    if (hit) this.decal(V(hit.p.x, hit.p.y, hit.p.z), V(hit.n.x, hit.n.y, hit.n.z), 0, R(3, 2) * k);
    const f = this.col.cast({ x: P.x, y: P.y + 0.1, z: P.z }, { x: 0, y: -1, z: 0 }, 1.6);
    if (f)
      for (let i = 0; i < (k > 0.8 ? 3 : 1); i++)
        this.decal(V(f.p.x + S1() * 0.5 * k, f.p.y, f.p.z + S1() * 0.5 * k), V(f.n.x, f.n.y, f.n.z), 0, R(4, 2.4) * k);
  }
  /** Cells of a wall coming out: lumps of it, dust in its colour, and no bullet holes left hanging in the air. */
  crumble(w: Wall, cells: number[], at: (cell: number) => V3, dir: V3, hard: number) {
    const kind = kin(w.kind),
      box = this.rubble[kind],
      cap = RUBBLE[kind].cap,
      wood = kind === 'wood',
      cw = w.len / w.nx,
      ch = w.high / w.ny,
      c = DUST[kind === 'plaster' ? 'concrete' : kind],
      D = V(dir.x, dir.y, dir.z),
      each = Math.max(2, Math.min(wood ? 6 : 7, Math.round((60 * this.density) / Math.max(4, cells.length)) + 1)),
      L = this.light(V(at(cells[0]).x, at(cells[0]).y, at(cells[0]).z).addScaledVector(D, -(w.thick / 2 + 0.2)));
    cells.forEach((cell, i) => {
      const m = at(cell);
      for (let j = 0; j < each; j++) {
        if (box.list.length >= cap) box.list.shift();
        const s = wood ? R(0.05, 0.022) : R(0.17, 0.06) * Math.min(1.2, 0.6 + w.thick * 2);
        const v = D.clone()
          .multiplyScalar(R(1, 0.15) * (1.4 + hard * 7))
          .add(V(S1() * (0.8 + hard * 2), R(1.6 + hard * 2, -0.3), S1() * (0.8 + hard * 2)));
        // Some always falls back towards whoever broke it.
        if (Math.random() < 0.3) v.addScaledVector(D, -(1.4 + hard * 4));
        box.list.push({
          p: V(m.x + w.u.x * S1() * cw * 0.45, m.y + S1() * ch * 0.45, m.z + w.u.z * S1() * cw * 0.45),
          v,
          q: new THREE.Quaternion().random(),
          w: V(S1() * 9, S1() * 9, S1() * 9),
          s: wood
            ? V(R(1.5, 0.8) * s, s * R(1.2, 0.7), s * R(0.9, 0.4))
            : V(s * R(1.3, 0.8), s * R(1, 0.6), s * R(1.1, 0.7)),
          low: s * 0.42,
          rest: false,
          age: 0,
          hits: 0,
        });
      }
      if (i < 26)
        for (let j = 0; j < Math.max(1, Math.round((wood ? 1.4 : 3) * this.density)); j++)
          this.puff(
            V(m.x + S1() * 0.2, m.y + S1() * 0.2, m.z + S1() * 0.2),
            D.clone()
              .multiplyScalar(S1() * (1 + hard * 3.5))
              .add(V(S1() * 0.7, R(0.7, -0.2), S1() * 0.7)),
            c,
            L,
            R(0.34, 0.2),
            R(2.2, 1.1),
            R(wood ? 1.3 : 2.8, wood ? 0.6 : 1.2),
            wood ? 0.34 : 0.55,
            { drag: 2.8 },
          );
    });
    // Marks on the parts that are gone go with them.
    const dead = new Set(cells),
      nx = w.u.z,
      nz = -w.u.x,
      M = new THREE.Matrix4().makeScale(0, 0, 0);
    let any = false;
    for (let i = 0; i < this.decals.count; i++) {
      const x = this.dAt[i * 3] - w.c.x,
        y = this.dAt[i * 3 + 1],
        z = this.dAt[i * 3 + 2] - w.c.z;
      if (Math.abs(x * nx + z * nz) > w.thick / 2 + 0.06) continue;
      if (Math.abs(x * w.u.x + z * w.u.z) > w.len / 2 || Math.abs(y - w.c.y) > w.high / 2) continue;
      if (!dead.has(cellOf(w, { x: x + w.c.x, y, z: z + w.c.z }))) continue;
      this.decals.setMatrixAt(i, M);
      any = true;
    }
    if (any) this.decals.instanceMatrix.needsUpdate = true;
  }
  /** Moves the models of rounds in the air. `k` is how far the picture is between the last two ticks. */
  rounds(list: Round[], k: number, tick: number, dt: number, from: (r: Round) => THREE.Vector3 | null) {
    const seen = new Set<number>();
    for (const r of list) {
      seen.add(r.id);
      const d = WEAPONS[r.w].round!,
        tube = d.push > 0 || !d.fall || WEAPONS[r.w].hold === 'shoulder',
        kind = tube ? 'nose' : 'slug',
        p = V(r.p.x - r.v.x * tick * (1 - k), r.p.y - r.v.y * tick * (1 - k), r.p.z - r.v.z * tick * (1 - k)),
        sp = Math.hypot(r.v.x, r.v.y, r.v.z);
      let f = this.flying.get(r.id);
      if (!f) {
        const o = (this.spare[kind] ??= []).pop() || (tube ? this.noseCone : this.slug).clone(true),
          m = from(r);
        o.traverse((q) => (q.frustumCulled = false));
        this.group.add(o);
        f = { o, off: m ? m.sub(p) : V(), trail: 0, kind };
        if (f.off.length() > 3) f.off.set(0, 0, 0);
        this.flying.set(r.id, f);
      }
      // It leaves the barrel on screen and settles onto its true line over the first metres.
      const at = p.clone().addScaledVector(f.off, Math.max(0, 1 - r.gone / 9) ** 2),
        D = sp > 0.5 ? V(r.v.x, r.v.y, r.v.z).divideScalar(sp) : V(0, 0, -1);
      f.o.position.copy(at);
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), D);
      if (tube) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), r.age * 9));
      else if (sp > 0.5 && d.hop) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), r.age * 14));
      f.o.quaternion.copy(q);
      f.trail += sp * dt;
      const step = tube ? 0.42 : 1.1,
        L = f.trail > step ? this.light(at) : 0;
      let n = 0;
      while (f.trail > step && n++ < 14) {
        f.trail -= step;
        const b = at.clone().addScaledVector(D, -f.trail - (tube ? 0.5 : 0.05));
        if (tube)
          this.puff(
            b,
            D.clone()
              .multiplyScalar(-R(2.4, 0.4))
              .add(V(S1() * 0.35, S1() * 0.35 + 0.1, S1() * 0.35)),
            [0.62, 0.6, 0.57],
            L,
            0.12,
            R(1.1, 0.6),
            R(2.1, 1.1),
            0.5,
            { drag: 2.4 },
          );
        else this.puff(b, V(S1() * 0.15, 0.1, S1() * 0.15), [0.6, 0.6, 0.6], L, 0.03, 0.25, R(0.6, 0.35), 0.2);
      }
      if (n >= 14) f.trail = 0;
      if (tube && r.gone > 1) {
        const b = at.clone().addScaledVector(D, -0.5);
        this.glow.add({ p: b, s: R(0.62, 0.42), life: 0.03, frame: (Math.random() * 3) | 0, c: [9, 5.4, 2.4] });
        this.side.add({
          p: b.clone().addScaledVector(D, -0.25),
          v: D.clone().negate(),
          st: 0.7,
          s: 0.24,
          life: 0.03,
          frame: (Math.random() * 4) | 0,
          c: [6, 3.6, 1.6],
          drag: 0,
        });
      }
    }
    for (const [id, f] of this.flying)
      if (!seen.has(id)) {
        this.group.remove(f.o);
        this.spare[f.kind].push(f.o);
        this.flying.delete(id);
      }
  }
  blood(p: THREE.Vector3, d: THREE.Vector3, k: number) {
    const L = this.light(p),
      c = [0.11, 0.006, 0.005];
    for (let i = 0; i < 8 * this.density; i++)
      this.puff(
        p.clone(),
        d
          .clone()
          .multiplyScalar(R(3.6, 0.5) * k)
          .add(V(S1() * 0.5, S1() * 0.45, S1() * 0.5)),
        c,
        L,
        R(0.24, 0.13) * k,
        R(2.4, 1.3) * k,
        R(0.42, 0.24),
        0.8,
        { drag: 5, g: 4 },
      );
    for (let i = 0; i < 5; i++)
      this.puff(
        p.clone().addScaledVector(d, -0.34),
        d
          .clone()
          .multiplyScalar(-R(2.2, 0.4) * k)
          .add(V(S1() * 1.5, R(1.5, -0.6), S1() * 1.5)),
        c,
        L,
        R(0.2, 0.11) * k,
        R(2, 1.1) * k,
        R(0.34, 0.2),
        0.85,
        { drag: 7, g: 4 },
      );
    for (let i = 0; i < 9 * this.density; i++)
      this.bits.add({
        p: p.clone().addScaledVector(d, -0.32),
        v: d
          .clone()
          .multiplyScalar(-R(2.6, 0.5) * k)
          .add(V(S1() * 2.2, R(2.6, -0.2), S1() * 2.2)),
        s: R(0.036, 0.012),
        life: R(0.55, 0.3),
        g: 9.8,
        drag: 0.8,
        frame: (Math.random() * 4) | 0,
        spin: S1() * 8,
        c: [0.075 * L, 0.004 * L, 0.004 * L],
      });
    for (let i = 0; i < 15 * this.density; i++)
      this.bits.add({
        p: p.clone(),
        v: d
          .clone()
          .multiplyScalar(R(5.6, 0.9) * k)
          .add(V(S1() * 1.2, R(1.8, -0.4), S1() * 1.2)),
        s: R(0.032, 0.01),
        life: R(0.65, 0.3),
        g: 9.8,
        drag: 0.5,
        frame: (Math.random() * 4) | 0,
        spin: S1() * 8,
        c: [0.05 * L, 0.003 * L, 0.0025 * L],
      });
    const h = this.col.cast(p, d, 4.2);
    if (h && h.surface !== 'flesh') this.decal(V(h.p.x, h.p.y, h.p.z), V(h.n.x, h.n.y, h.n.z), 3, R(0.95, 0.5) * k);
    else {
      const f = this.col.cast({ x: p.x + d.x * 0.8, y: p.y, z: p.z + d.z * 0.8 }, { x: 0, y: -1, z: 0 }, 2.6);
      if (f) this.decal(V(f.p.x, f.p.y, f.p.z), V(f.n.x, f.n.y, f.n.z), 3, R(0.55, 0.25));
    }
  }
  pool(p: V3) {
    const f = this.col.cast({ x: p.x, y: p.y + 0.5, z: p.z }, { x: 0, y: -1, z: 0 }, 2);
    if (f) this.decal(V(f.p.x, f.p.y, f.p.z), V(f.n.x, f.n.y, f.n.z), 3, R(1.15, 0.85));
  }
  dust(p: V3, sf: Surface, k: number) {
    if (sf === 'metal') return;
    const L = this.light({ x: p.x, y: p.y + 0.2, z: p.z });
    for (let i = 0; i < 3 * k * this.density; i++)
      this.puff(
        V(p.x + S1() * 0.2, p.y + 0.06, p.z + S1() * 0.2),
        V(S1() * 0.8, R(0.4, 0.1), S1() * 0.8),
        DUST[sf],
        L,
        0.12,
        0.8 * k,
        R(0.9, 0.5),
        0.26 * k,
      );
  }
  private decal(p: THREE.Vector3, n: THREE.Vector3, frame: number, size: number) {
    const i = this.dn++ % this.decals.instanceMatrix.count,
      q = new THREE.Quaternion()
        .setFromUnitVectors(V(0, 0, 1), n)
        .multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), frame === 2 ? S1() * 0.15 : R(6.28)));
    this.decals.setMatrixAt(
      i,
      new THREE.Matrix4().compose(p.clone().addScaledVector(n, 0.003 + (i % 8) * 0.0004), q, V(size, size, 1)),
    );
    this.dFrame.setX(i, frame);
    this.dAt.set([p.x, p.y, p.z], i * 3);
    this.dFrame.needsUpdate = true;
    this.decals.instanceMatrix.needsUpdate = true;
    this.decals.count = Math.min(this.dn, this.decals.instanceMatrix.count);
  }
  /** Throws out an empty case: 0 pistol, 1 full-power rifle, 2 carbine, 3 shotgun. */
  shell(p: THREE.Vector3, v: THREE.Vector3, size: number) {
    const s = this.shells[size];
    if (s.list.length >= 36) s.list.shift();
    s.list.push({
      p: p.clone(),
      v: v.clone(),
      q: new THREE.Quaternion().random(),
      w: V(S1() * 18, S1() * 18, S1() * 18),
      rest: false,
      age: 0,
      hits: 0,
    });
  }
  /** A laser's dot, for one frame. It widens with range so it never shrinks to nothing. */
  laser(p: THREE.Vector3, d: number) {
    const f = LitMaterial.fill.value as number;
    this.red.add({ p, s: 0.05 + d * 0.0042, life: 0.05, c: [9 * f, 0.5 * f, 0.35 * f], rot: 0 });
  }
  update(dt: number, cam: THREE.Vector3) {
    this.smoke.update(dt, cam, null);
    this.bits.update(dt, null, this.col);
    this.glow.update(dt, null, null);
    this.spark.update(dt, null, this.col);
    this.flash.update(dt, null, null);
    this.side.update(dt, null, null);
    this.vapor.update(dt, null, null);
    (this.traceMesh as unknown as { list: P[] }).list.length = 0;
    for (const t of this.traces.values()) {
      t.age += dt;
      t.idle += dt;
      const L = Math.min(t.len, t.gone),
        k = Math.max(0, 1 - Math.max(0, t.gone - L * 0.5) / 22),
        mid = t.head
          .clone()
          .addScaledVector(t.dir, -L * 0.5)
          .addScaledVector(t.off, k * k),
        hd = t.head.clone().addScaledVector(t.off, Math.max(0, 1 - t.gone / 22) ** 2),
        tl = t.head
          .clone()
          .addScaledVector(t.dir, -L)
          .addScaledVector(t.off, Math.max(0, 1 - (t.gone - L) / 22) ** 2),
        dd = hd.clone().sub(tl),
        dl = dd.length();
      if (dl > 0.2 && t.gone > 2) {
        dd.divideScalar(dl);
        const far = 1 + mid.distanceTo(cam) * 0.022;
        this.traceMesh.add({ p: mid, v: dd, st: dl, s: t.w * far, life: 1, a: t.hot, c: [15, 8.2, 3.2], drag: 0 });
      }
      if (t.end || t.age > 1.2 || t.idle > Math.max(0.04, dt * 1.5)) this.traces.delete(t.id);
    }
    this.traceMesh.update(0, null, null);
    this.red.update(dt, null, null);
    for (const [bi, s] of this.shells.entries()) {
      const m = new THREE.Matrix4(),
        one = V(1, 1, 1);
      s.list.forEach((c, i) => {
        c.age += dt;
        if (!c.rest) {
          c.v.y -= 9.81 * dt;
          const st = c.v.clone().multiplyScalar(dt),
            l = st.length(),
            h = l > 1e-5 ? this.col.cast(c.p, { x: st.x / l, y: st.y / l, z: st.z / l }, l + 0.006) : null;
          if (h) {
            const vn = c.v.x * h.n.x + c.v.y * h.n.y + c.v.z * h.n.z;
            c.v.addScaledVector(h.n as THREE.Vector3, -1.38 * vn);
            c.v.multiplyScalar(0.62);
            c.w.multiplyScalar(0.6).add(V(S1() * 6, S1() * 6, S1() * 6));
            if (c.hits++ < 2 && vn < -0.6) this.onShell(c.p, bi);
            if (h.n.y > 0.7 && c.v.length() < 0.45) {
              c.rest = true;
              c.p.y = h.p.y + 0.005;
              c.q.setFromEuler(new THREE.Euler(0, R(6.28), 0));
              if (bi === 0) c.q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1), Math.PI / 2));
            }
          } else c.p.add(st);
          const wl = c.w.length();
          if (wl > 0.1 && !c.rest)
            c.q.premultiply(new THREE.Quaternion().setFromAxisAngle(c.w.clone().divideScalar(wl), wl * dt));
        }
        s.m.setMatrixAt(i, m.compose(c.p, c.q, one));
      });
      s.m.count = s.list.length;
      if (s.list.length) s.m.instanceMatrix.needsUpdate = true;
    }
    for (const kind of ['brick', 'plaster', 'wood'] as const) {
      const { m: mesh, list } = this.rubble[kind],
        m = new THREE.Matrix4();
      let live = false;
      list.forEach((c) => {
        c.age += dt;
        if (c.rest) return;
        live = true;
        c.v.y -= 9.81 * dt;
        const st = c.v.clone().multiplyScalar(dt),
          l = st.length(),
          h = l > 1e-5 ? this.col.cast(c.p, { x: st.x / l, y: st.y / l, z: st.z / l }, l + c.low) : null;
        if (h) {
          const vn = c.v.x * h.n.x + c.v.y * h.n.y + c.v.z * h.n.z;
          c.v.addScaledVector(h.n as THREE.Vector3, -1.26 * vn).multiplyScalar(0.55);
          c.w.multiplyScalar(0.5);
          if (c.hits++ < 1 && vn < -1.5) this.onChunk(c.p, kind, -vn);
          if ((h.n.y > 0.7 && c.v.length() < 0.6) || c.hits > 9) {
            c.rest = true;
            if (h.n.y > 0.7) c.p.y = h.p.y + c.low;
          }
        } else c.p.add(st);
        const wl = c.w.length();
        if (wl > 0.1 && !c.rest)
          c.q.premultiply(new THREE.Quaternion().setFromAxisAngle(c.w.clone().divideScalar(wl), wl * dt));
        if (c.p.y < -6) c.rest = true;
      });
      if (live || mesh.count !== list.length) {
        list.forEach((c, i) => mesh.setMatrixAt(i, m.compose(c.p, c.q, c.s)));
        mesh.count = list.length;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    for (const l of this.lamps) {
      l.t += dt;
      l.l.intensity = l.t < l.hold ? l.peak * (1 - l.t / l.hold) : 0;
    }
  }
  clear() {
    this.decals.count = 0;
    this.dn = 0;
    this.traces.clear();
    for (const s of this.shells) s.list.length = 0;
    for (const r of Object.values(this.rubble)) r.list.length = 0;
    this.rounds([], 0, 0, 0, () => null);
  }
}
