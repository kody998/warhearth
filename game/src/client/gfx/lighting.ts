import * as THREE from 'three/webgpu';
import { S, type N } from './tsl';
import { PROBES } from '../../shared/faces';
import type { V3 } from '../../sim/math';
const {
  length,
  min,
  pow,
  transformNormalToView,
  Fn,
  texture,
  texture3D,
  attribute,
  positionWorld,
  normalWorld,
  normalWorldGeometry,
  vec3,
  vec4,
  float,
  uniform,
  max,
  dot,
  clamp,
  luminance,
  mix,
  smoothstep,
} = S;
/** Baked light: an HDR lightmap for big surfaces and an L1 probe lattice for everything else. */
export class Baked {
  lightmap!: THREE.DataTexture;
  probes: THREE.Data3DTexture[];
  private cpu: Float32Array;
  readonly envGain = uniform(1);
  private constructor() {
    const { nx, ny, nz } = PROBES,
      m = nx * ny * nz;
    this.cpu = new Float32Array(m * 3);
    this.probes = [0, 1, 2].map(() => {
      const q = new THREE.Data3DTexture(new Uint16Array(m * 4) as never, nx, ny, nz);
      q.format = THREE.RGBAFormat;
      q.type = THREE.HalfFloatType;
      q.minFilter = q.magFilter = THREE.LinearFilter;
      return q;
    });
  }
  /** Swaps in another map's light. The probe textures keep their identity, so guns and soldiers never need new materials. */
  private fill(lm: Uint16Array, w: number, h: number, pv: Uint16Array) {
    const px = new Uint16Array(w * h * 4),
      n = w * h;
    for (let i = 0; i < n; i++) {
      px[i * 4] = lm[i];
      px[i * 4 + 1] = lm[n + i];
      px[i * 4 + 2] = lm[2 * n + i];
      px[i * 4 + 3] = 0x3c00;
    }
    const t = (this.lightmap = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.HalfFloatType));
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    const { nx, ny, nz } = PROBES,
      m = nx * ny * nz;
    this.probes.forEach((q, c) => {
      const d = q.image.data as unknown as Uint16Array;
      for (let y = 0; y < ny; y++)
        for (let z = 0; z < nz; z++)
          for (let x = 0; x < nx; x++) {
            const s = (y * nz + z) * nx + x,
              o = (z * ny + y) * nx + x;
            for (let k = 0; k < 4; k++) d[o * 4 + k] = pv[(c * 4 + k) * m + s];
            this.cpu[s * 3 + c] = THREE.DataUtils.fromHalfFloat(pv[c * 4 * m + s]);
          }
      q.needsUpdate = true;
    });
  }
  private static one: Baked | null = null;
  static async load(base: string, w: number, h: number) {
    const get = async (f: string) => {
      const r = await fetch(base + f);
      if (!r.ok) throw new Error(`${f}: ${r.status}`);
      const raw = new Uint8Array(await r.arrayBuffer());
      const b =
        raw[0] === 0x1f && raw[1] === 0x8b
          ? new Uint8Array(
              await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
            )
          : raw;
      const n = b.length / 2,
        o = new Uint16Array(n);
      for (let i = 0; i < n; i++) o[i] = b[i] | (b[n + i] << 8);
      return o;
    };
    const [lm, pv] = await Promise.all([get('lightmap.bin'), get('probes.bin')]);
    if (lm.length !== w * h * 3) throw new Error('Lightmap is out of date; run npm run bake');
    const b = (Baked.one ??= new Baked());
    b.fill(lm, w, h, pv);
    return b;
  }
  /** Irradiance at P for a surface facing n, from the probe lattice. */
  probe(P: N, n: N): N {
    const q = PROBES,
      uvw = P.sub(vec3(q.x0, q.y0, q.z0))
        .div(vec3(q.dx, q.dy, q.dz))
        .add(0.5)
        .div(vec3(q.nx, q.ny, q.nz));
    const ch = (t: THREE.Data3DTexture) => {
      const s = texture3D(t, uvw).toVar();
      // Non-linear L1 reconstruction: the side facing away from the light keeps the bounce it would really get.
      const mean = max(s.x.mul(0.25), 1e-5),
        v = s.yzw.mul(0.25),
        l = max(length(v), 1e-6),
        k = min(l.div(mean), 0.92).toVar(),
        a = k.oneMinus().div(k.add(1)),
        q = clamp(dot(v.div(l), n).mul(0.5).add(0.5), 0, 1),
        e = k.mul(2).add(1);
      return mean.mul(a.add(a.oneMinus().mul(e.add(1)).mul(pow(q, e))));
    };
    return vec3(ch(this.probes[0]), ch(this.probes[1]), ch(this.probes[2]));
  }
  /** CPU-side ambient brightness, used for exposure. */
  ambient(p: V3) {
    const q = PROBES,
      x = Math.round((p.x - q.x0) / q.dx),
      y = Math.round((p.y - q.y0) / q.dy),
      z = Math.round((p.z - q.z0) / q.dz);
    const c = (v: number, n: number) => Math.min(n - 1, Math.max(0, v));
    const i = ((c(y, q.ny) * q.nz + c(z, q.nz)) * q.nx + c(x, q.nx)) * 3;
    return (this.cpu[i] * 0.3 + this.cpu[i + 1] * 0.59 + this.cpu[i + 2] * 0.11) * 0.25;
  }
}
let baked: Baked;
export const setBaked = (b: Baked) => {
  baked = b;
};
class OccludedEnv extends (THREE as N).EnvironmentNode {
  static get type() {
    return 'OccludedEnv';
  }
  occ: N;
  constructor(env: N, occ: N) {
    super(env);
    this.occ = occ;
  }
  setup(b: N) {
    super.setup(b);
    b.context.radiance.mulAssign(this.occ);
    b.context.lightingModel.clearcoatRadiance?.mulAssign(this.occ);
    b.context.iblIrradiance.assign(vec3(0));
  }
}
type Finish = Partial<
  Pick<
    THREE.MeshPhysicalNodeMaterial,
    | 'clearcoat'
    | 'clearcoatRoughness'
    | 'sheen'
    | 'sheenRoughness'
    | 'iridescence'
    | 'iridescenceIOR'
    | 'anisotropy'
    | 'specularIntensity'
    | 'ior'
  >
> & { sheenTint?: [number, number, number]; metalness?: number };
/** What each real surface has on top of its base colour: lacquer, gun oil, cloth nap, coated glass. Matched on material name. */
const FINISH: [RegExp, Finish][] = [
  [/accesories_glass/, { clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.5, iridescenceIOR: 1.7, ior: 1.52 }],
  [/_glass|^Glasses|_windows/, { clearcoat: 1, clearcoatRoughness: 0.04, ior: 1.52 }],
  [/^bolt_action_rifle_7_62$/, { clearcoat: 0.55, clearcoatRoughness: 0.32 }],
  [/^ar15_1|^service_pistol|7_62_accesories$/, { clearcoat: 0.3, clearcoatRoughness: 0.4 }],
  [/^0[23]___Default$/, { metalness: 0.45, clearcoat: 0.1, clearcoatRoughness: 0.5 }],
  [/^Kar98k/, { clearcoat: 0.3, clearcoatRoughness: 0.4 }],
  [/^ar_15_2/, { clearcoat: 0.12, clearcoatRoughness: 0.55 }],
  [/^PackedMaterial/, { sheen: 0.55, sheenRoughness: 0.62, sheenTint: [0.42, 0.4, 0.34] }],
  [/^arms$/, { sheen: 0.25, sheenRoughness: 0.5, sheenTint: [0.3, 0.32, 0.36] }],
  [/^covered_car|^sofa/, { sheen: 0.6, sheenRoughness: 0.55, sheenTint: [0.36, 0.36, 0.36] }],
  [/^Sandbags|^cement_bag/, { sheen: 0.35, sheenRoughness: 0.8, sheenTint: [0.4, 0.36, 0.28] }],
  [/^trashbag/, { clearcoat: 0.6, clearcoatRoughness: 0.28 }],
  [
    /^hull|^Ural|forklift_body|^portable_generator$|^metal_tool_chest|^propane|^Barrel_0/,
    { clearcoat: 0.4, clearcoatRoughness: 0.35 },
  ],
  [/^garden_gnome|^painted_wooden/, { clearcoat: 0.35, clearcoatRoughness: 0.3 }],
  [
    /^(Green|Yellow|Red)Car$|^m_carousel|^Pintura|^iceCream_tex|^Scene_-_Root|^solidShader2|^lifebuoyshader/,
    { clearcoat: 0.5, clearcoatRoughness: 0.22 },
  ],
];
/** Physical PBR lit by the bake: indirect diffuse from lightmap or probes, sky reflections dimmed where the sky is hidden. */
export class LitMaterial extends THREE.MeshPhysicalNodeMaterial {
  static get type() {
    return 'LitMaterial';
  }
  get lightmapped() {
    return false;
  }
  private irr: N = null;
  /** Pushes the probe lookup off the surface so walls do not leak. */ probeOffset = 0.4;
  private light(): N {
    return (this.irr ??= Fn(() => {
      const g = normalWorldGeometry,
        n = normalWorld;
      const E = baked.probe(positionWorld.add(g.mul(this.probeOffset)), n).toVar();
      if (this.lift) E.addAssign(vec3(1, 0.97, 0.92).mul(LitMaterial.fill.mul(this.lift).mul(n.y.mul(0.35).add(0.65))));
      if (this.lightmapped) {
        const G = baked.probe(positionWorld.add(g.mul(this.probeOffset)), g),
          l = texture(baked.lightmap, attribute('lmuv', 'vec2')).rgb;
        return l.mul(clamp(luminance(E).div(max(luminance(G), 1e-3)), 0.45, 1.9));
      }
      return E;
    })());
  }
  setupLightMap(): N {
    return new (THREE as N).IrradianceNode(this.light());
  }
  setupEnvironment(b: N): N {
    const env = (THREE.NodeMaterial.prototype as N).setupEnvironment.call(this, b) || b.environmentNode;
    if (!env) return null;
    const l = luminance(this.light());
    return new OccludedEnv(
      env,
      smoothstep(0, 2.4, l)
        .mul(0.85)
        .add(clamp(l.mul(0.35), this.lift * 0.17, 0.15))
        .mul(baked.envGain),
    );
  }
  /** Top layers cost an extra reflection lobe each, so the low preset goes without. */
  private static layered = new Set<LitMaterial>();
  private static rich = true;
  static setRich(on: boolean) {
    if (on === LitMaterial.rich) return;
    LitMaterial.rich = on;
    for (const m of LitMaterial.layered) m.finish();
  }
  /** One over the exposure, so the fill below looks equally strong in any light. */
  static readonly fill = uniform(1) as N;
  /** Fill light on the weapon in hand and on soldiers, who must stay readable in a dark room. 0 for the world. */
  lift = 0;
  customProgramCacheKey() {
    return `${super.customProgramCacheKey()}:${this.probeOffset}:${this.lift}`;
  }
  /** A film of water: its strength at each point. */
  film: N = null;
  /** Adds the top layer this surface would really have. */
  finish() {
    const f = FINISH.find(([re]) => re.test(this.name))?.[1];
    if (!f && !this.film) return this;
    const on = LitMaterial.rich;
    LitMaterial.layered.add(this);
    if (f) {
      const { sheenTint, ...rest } = f;
      for (const [k, v] of Object.entries(rest)) (this as N)[k] = on || /^ior|ough|IOR|^metal/.test(k) ? v : 0;
      if (sheenTint) this.sheenColor.setRGB(...sheenTint);
    }
    if (this.film) {
      this.clearcoatNode = on ? this.film : null;
      this.clearcoatRoughnessNode = on ? float(0.05) : null;
      this.clearcoatNormalNode = on ? transformNormalToView(vec3(0, 1, 0)) : null;
    }
    this.needsUpdate = true;
    return this;
  }
  copy(m: this) {
    super.copy(m);
    this.probeOffset = m.probeOffset;
    this.lift = m.lift;
    this.irr = null;
    return this.finish();
  }
  dispose() {
    LitMaterial.layered.delete(this);
    super.dispose();
  }
  static from(m: THREE.MeshStandardMaterial): LitMaterial {
    const o = new this();
    o.name = m.name;
    o.color.copy(m.color);
    o.map = m.map;
    o.normalMap = m.normalMap;
    o.normalScale.copy(m.normalScale);
    o.roughness = m.roughness;
    o.metalness = m.metalness;
    o.roughnessMap = m.roughnessMap;
    o.metalnessMap = m.metalnessMap;
    o.aoMap = m.aoMap;
    o.emissive.copy(m.emissive);
    o.emissiveMap = m.emissiveMap;
    o.side = m.side;
    o.alphaTest = m.alphaTest;
    o.transparent = m.transparent;
    o.opacity = m.opacity;
    o.finish();
    if (m.transparent && m.alphaTest === 0 && m.opacity >= 1) {
      o.transparent = false;
      o.alphaTest = 0.5;
    }
    return o;
  }
}
export class MapMaterial extends LitMaterial {
  static get type() {
    return 'MapMaterial';
  }
  get lightmapped() {
    return true;
  }
}
