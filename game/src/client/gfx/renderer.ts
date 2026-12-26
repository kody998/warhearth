import * as THREE from 'three/webgpu';
export type Quality = 'low' | 'medium' | 'high';
export interface Preset {
  pixel: number;
  shadow: number;
  aniso: number;
  /** Ambient-occlusion samples per pixel, 0 for none. */
  ao: number;
  /** Depth samples in each sun-shadow lookup. */
  soft: number;
  /** Clearcoat, sheen and water films. */
  rich: boolean;
  taa: boolean;
  bloom: boolean;
  rays: number;
  fx: number;
}
export const PRESETS: Record<Quality, Preset> = {
  low: { pixel: 0.75, shadow: 2048, aniso: 2, ao: 0, soft: 5, rich: false, taa: false, bloom: false, rays: 0, fx: 0.5 },
  medium: { pixel: 1, shadow: 4096, aniso: 4, ao: 8, soft: 8, rich: true, taa: true, bloom: true, rays: 6, fx: 0.8 },
  high: { pixel: 1, shadow: 4096, aniso: 8, ao: 14, soft: 14, rich: true, taa: true, bloom: true, rays: 14, fx: 1 },
};
/** WebGPU when the browser has a working adapter, otherwise the same renderer on WebGL2. */
export async function createRenderer(canvas: HTMLCanvasElement, forceGL: boolean) {
  let gl = forceGL || !('gpu' in navigator);
  if (!gl)
    try {
      const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!a) gl = true;
    } catch {
      gl = true;
    }
  const make = (f: boolean) =>
    new THREE.WebGPURenderer({
      canvas,
      antialias: false,
      forceWebGL: f,
      powerPreference: 'high-performance',
      trackTimestamp: false,
    });
  let r = make(gl);
  try {
    await r.init();
  } catch (e) {
    if (gl) throw e;
    console.warn('WebGPU failed to start, using WebGL2', e);
    r = make((gl = true));
    await r.init();
  }
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  // ACES filmic tone mapping runs at the end of the post chain, after bloom, so the renderer itself applies none.
  r.toneMapping = THREE.NoToneMapping;
  const name = (r.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
  return { r, api: name as 'WebGPU' | 'WebGL2' };
}
