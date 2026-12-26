import * as THREE from 'three/webgpu';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
export const BASE = import.meta.env.BASE_URL;
export class Assets {
  private gltf: GLTFLoader;
  private ktx: KTX2Loader;
  private models = new Map<string, Promise<GLTF>>();
  private tex = new Map<string, Promise<THREE.Texture>>();
  done = 0;
  total = 0;
  onProgress = (_d: number, _t: number, _n: string) => {};
  constructor(
    readonly r: THREE.WebGPURenderer,
    private aniso: number,
  ) {
    this.ktx = new KTX2Loader().setTranscoderPath(BASE + 'basis/').detectSupport(r as never);
    this.gltf = new GLTFLoader().setKTX2Loader(this.ktx).setMeshoptDecoder(MeshoptDecoder);
  }
  private track<T>(name: string, p: Promise<T>) {
    this.total++;
    return p.then(
      (v) => {
        this.done++;
        this.onProgress(this.done, this.total, name);
        return v;
      },
      (e) => {
        throw new Error(`Could not load ${name}: ${e?.message || e}`);
      },
    );
  }
  model(n: string) {
    let p = this.models.get(n);
    if (!p) this.models.set(n, (p = this.track(n, this.gltf.loadAsync(`${BASE}assets/models/${n}.glb`))));
    return p;
  }
  ktx2(n: string, srgb: boolean) {
    let p = this.tex.get(n);
    if (!p)
      this.tex.set(
        n,
        (p = this.track(
          n,
          this.ktx.loadAsync(`${BASE}assets/textures/${n}.ktx2`).then((t) => {
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.anisotropy = this.aniso;
            t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            t.needsUpdate = true;
            return t;
          }),
        )),
      );
    return p;
  }
  image(path: string, srgb = true) {
    let p = this.tex.get(path);
    if (!p)
      this.tex.set(
        path,
        (p = this.track(
          path,
          new THREE.TextureLoader().loadAsync(BASE + path).then((t) => {
            t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            t.anisotropy = this.aniso;
            return t;
          }),
        )),
      );
    return p;
  }
  async set(n: string) {
    const [diff, arm, nor] = await Promise.all([
      this.ktx2(n + '_diff', true),
      this.ktx2(n + '_arm', false),
      this.ktx2(n + '_nor', false),
    ]);
    return { diff, arm, nor };
  }
}
/** Tileable value noise, four independent octaves in RGBA. */
export function noiseTexture(size = 256) {
  const d = new Uint8Array(size * size * 4);
  let s = 1234567;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const layer = (cells: number) => {
    const g = Float32Array.from({ length: cells * cells }, rnd);
    return (x: number, y: number) => {
      const u = (x / size) * cells,
        v = (y / size) * cells,
        i = Math.floor(u),
        j = Math.floor(v),
        f = u - i,
        h = v - j,
        a = f * f * (3 - 2 * f),
        b = h * h * (3 - 2 * h),
        G = (p: number, q: number) => g[(q % cells) * cells + (p % cells)];
      return (G(i, j) * (1 - a) + G(i + 1, j) * a) * (1 - b) + (G(i, j + 1) * (1 - a) + G(i + 1, j + 1) * a) * b;
    };
  };
  for (let c = 0; c < 4; c++) {
    const o = [4, 8, 16, 32, 64].map((k) => layer(((k * (c % 2 ? 1 : 2)) / 2) | 0 || 2));
    let lo = 1,
      hi = 0;
    const v = new Float32Array(size * size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        let t = 0,
          w = 0,
          a = 1;
        for (const f of o) {
          t += f(x, y) * a;
          w += a;
          a *= 0.55;
        }
        t /= w;
        v[y * size + x] = t;
        lo = Math.min(lo, t);
        hi = Math.max(hi, t);
      }
    for (let i = 0; i < v.length; i++) d[i * 4 + c] = (255 * (v[i] - lo)) / (hi - lo);
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
