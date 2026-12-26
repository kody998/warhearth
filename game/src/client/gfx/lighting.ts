import * as THREE from 'three/webgpu';
import { S, type N } from './tsl';
import { PROBES } from '../../shared/faces';
import type { V3 } from '../../sim/math';
const {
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
      return max(s.x.mul(0.25).add(dot(s.yzw, n).mul(0.5)), s.x.mul(0.05));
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
    b.context.iblIrradiance.assign(vec3(0));
  }
}
/** Standard PBR lit by the bake: indirect diffuse from lightmap or probes, sky reflections dimmed where the sky is hidden. */
export class LitMaterial extends THREE.MeshStandardNodeMaterial {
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
        .add(clamp(l.mul(0.35), 0, 0.15))
        .mul(baked.envGain),
    );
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
