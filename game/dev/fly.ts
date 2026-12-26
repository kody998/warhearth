// Dev-only: fixed-camera look at the level. ?p=x,y,z&a=yaw,pitch(deg)&fov=80&gl=1&q=high&n=frames
import * as THREE from 'three/webgpu';
import { createRenderer, PRESETS, type Quality } from '../src/client/gfx/renderer';
import { Assets } from '../src/client/gfx/assets';
import { buildLevel } from '../src/client/gfx/level';
import { Post } from '../src/client/gfx/post';
import { buildMap } from '../src/sim/map';
const q = new URLSearchParams(location.search);
const num = (k: string, d: number[]) => q.get(k)?.split(',').map(Number) || d;
const W = innerWidth,
  H = innerHeight;
const log = (e: unknown) => {
  console.error(e);
  document.title = 'error';
};
addEventListener('error', (e) => log(e.error));
addEventListener('unhandledrejection', (e) => log(e.reason));
const grab = () => {
  const s = document.getElementById('c') as HTMLCanvasElement,
    d = document.createElement('canvas');
  d.width = s.width;
  d.height = s.height;
  d.getContext('2d')!.drawImage(s, 0, 0);
  d.style.cssText = 'position:absolute;inset:0;z-index:2';
  document.body.append(d);
};
const { r, api } = await createRenderer(document.getElementById('c') as HTMLCanvasElement, q.has('gl'));
const P = PRESETS[(q.get('q') || 'high') as Quality];
r.setPixelRatio(1);
r.setSize(W, H);
const scene = new THREE.Scene(),
  cam = new THREE.PerspectiveCamera(num('fov', [55])[0], W / H, 0.04, 360);
const t0 = performance.now();
const L = await buildLevel(buildMap(), new Assets(r, P.aniso), scene, { shadow: P.shadow, props: !q.has('noprops') });
console.log(api, 'level', (performance.now() - t0) | 0);
for (const v of (q.get('v') || '')
  .split(';')
  .filter(Boolean)
  .concat(q.has('p') ? [q.get('p') + ',' + (q.get('a') || '0,0')] : [])
  .slice(0, 1)) {
  const [x, y, z, a, b] = v.split(',').map(Number);
  cam.position.set(x, y, z);
  cam.rotation.set((b * Math.PI) / 180, (a * Math.PI) / 180, 0, 'YXZ');
}
cam.updateMatrixWorld();
const small = new THREE.RenderTarget(8, 8);
r.setRenderTarget(small);
r.render(scene, cam);
r.setRenderTarget(null);
console.log('first', (performance.now() - t0) | 0);
if (q.has('raw')) {
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = +(q.get('e') || 0.35);
  r.render(scene, cam);
  r.render(scene, cam);
  grab();
} else {
  const post = new Post(r, scene, cam, L, { ...P, scale: 1 });
  const amb = L.baked.ambient(cam.position);
  const exp = +(q.get('e') || 0) || THREE.MathUtils.clamp(0.52 / Math.pow(amb + 0.12, 0.55), 0.3, 1.5);
  console.log('ambient', amb.toFixed(3), 'exposure', exp.toFixed(3));
  for (let i = 0; i < +(q.get('n') || 10); i++) {
    post.render(exp);
    if (i === +(q.get('n') || 10) - 1) grab();
    await new Promise((f) => setTimeout(f, 0));
  }
}
console.log(
  'done',
  (performance.now() - t0) | 0,
  JSON.stringify({ calls: r.info.render.drawCalls, tris: r.info.render.triangles }),
);
const dev = (r.backend as unknown as { device?: GPUDevice }).device;
if (dev) {
  dev.lost.then((i) => console.log('LOST', i.reason, i.message));
  await dev.queue.onSubmittedWorkDone();
  console.log('gpu idle', (performance.now() - t0) | 0);
}
await new Promise((f) => setTimeout(f, 300));
document.title = 'ready';
