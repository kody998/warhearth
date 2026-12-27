// Dev-only: viewmodel contact sheet under plain light. ak+holo+grip~sand@hip adds parts and a finish. f=ak@hip shows another gun in that cell. ?w=rifle&f=hip,ads,reload:0.5,bolt:0.3,sprint&cam=side
import * as THREE from 'three/webgpu';
import { createRenderer } from '../src/client/gfx/renderer';
import { Assets } from '../src/client/gfx/assets';
import { Viewmodel, SPEC } from '../src/client/gfx/viewmodel';
import { setBaked, Baked } from '../src/client/gfx/lighting';
import { facesOf } from '../src/shared/faces';
import { buildMap } from '../src/sim/map';
import { Soldier } from '../src/sim/soldier';
import { WEAPONS, type WeaponId } from '../src/sim/weapons';
import { legal } from '../src/sim/builds';
import type { FinishId } from '../src/client/finishes';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
const q = new URLSearchParams(location.search),
  fail = (e: unknown) => {
    console.error(e);
    document.title = 'error';
  };
addEventListener('error', (e) => fail(e.error));
addEventListener('unhandledrejection', (e) => fail(e.reason));
const { r } = await createRenderer(document.getElementById('c') as HTMLCanvasElement, true);
const f = (q.get('f') || 'hip,ads').split(','),
  cols = +(q.get('cols') || 2),
  CW = (innerWidth / cols) | 0,
  CH = (innerHeight / Math.ceil(f.length / cols)) | 0;
r.setSize(innerWidth, innerHeight);
r.toneMapping = THREE.ACESFilmicToneMapping;
r.toneMappingExposure = 1.0;
const A = new Assets(r, 4);
const lay = facesOf(buildMap());
setBaked(await Baked.load('/assets/light/brennick/', lay.width, lay.height));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x59636b);
const h = await new HDRLoader().loadAsync('/assets/sky/env.hdr');
h.mapping = THREE.EquirectangularReflectionMapping;
scene.environment = h;
const at = new THREE.Vector3(-30, 1.6, 0);
const sun = new THREE.DirectionalLight(0xffe2c0, 5);
sun.position.set(-32, 4, 3);
sun.target.position.copy(at);
scene.add(sun, sun.target);
const cam = new THREE.PerspectiveCamera(60, CW / CH, 0.01, 50);
cam.position.copy(at);
scene.add(cam);
const vm = new Viewmodel();
await vm.load(A);
cam.add(vm.root);
const first = (q.get('w') || 'rifle') as WeaponId;
let s = new Soldier(0, 0, 'x', false, [first, first]);
s.arm();
const side = q.get('cam');
r.autoClear = false;
r.setScissorTest(true);
let i = 0;
for (const st of f) {
  const [what, state] = st.includes('@') ? st.split('@') : [first, st],
    [kit, coat] = what.split('~'),
    [gun, ...parts] = kit.split(/[+ ]/) as [WeaponId, ...string[]],
    build = legal(gun, Object.fromEntries(parts.map((p, i) => [i, p])) as never),
    [n, tt] = state.split(':'),
    id = gun;
  s = new Soldier(0, 0, 'x', false, [id, id], [build, build]);
  vm.finishOf = () => (coat || 'factory') as FinishId;
  s.arm();
  if (n[0] === 'H') {
    /* H.x.y.z.rx.ry.rz in mm / mrad: hips= */ const v = n.slice(1).split('_').map(Number);
    SPEC[id].hip.p = v.slice(0, 3).map((x) => x / 1000) as never;
    SPEC[id].hip.r = v.slice(3).map((x) => x / 1000) as never;
  }
  const w = WEAPONS[id];
  s.wstate = 'ready';
  s.sprintT = 0;
  let ads = 0;
  s.wdur = 1;
  s.wt = 0;
  s.reloadEmpty = false;
  if (n === 'ads') ads = 1;
  if (n === 'aim') ads = +tt;
  if (n === 'sprint') s.sprintT = 1;
  if (n === 'reload' || n === 'empty') {
    s.wstate = 'reload';
    s.reloadEmpty = n === 'empty';
    s.wdur = s.reloadEmpty ? w.reloadEmpty : w.reload;
    s.wt = +tt * s.wdur;
    s.slot.ammo = s.reloadEmpty ? 0 : 1;
    if (w.shells) s.feed = 1;
  }
  if (n === 'bolt') {
    s.wstate = 'bolt';
    s.wdur = w.boltTime;
    s.wt = +tt * s.wdur;
  }
  if (n === 'melee') {
    s.wstate = 'melee';
    s.wdur = 0.55;
    s.wt = +tt * 0.55;
  }
  s.crouch = 0;
  cam.fov = 60;
  cam.position.copy(at);
  cam.rotation.set(0, 0, 0);
  cam.updateProjectionMatrix();
  for (let k = 0; k < 80; k++)
    vm.update({
      dt: 1 / 60,
      s,
      wt: s.wt,
      ads,
      push: [0, 0],
      lookX: 0,
      lookY: 0,
      speed: 0,
      side: 0,
      bob: 0,
      vy: 0,
      fovCam: 60,
      time: 0,
    });
  if (n === 'flash') {
    vm.shot(id);
    vm.update({
      dt: 0.001,
      s,
      wt: 0,
      ads: 0,
      push: [0, 0],
      lookX: 0,
      lookY: 0,
      speed: 0,
      side: 0,
      bob: 0,
      vy: 0,
      fovCam: 60,
      time: 0,
    });
  }
  const X = (i % cols) * CW,
    Y = ((i / cols) | 0) * CH;
  r.setViewport(X, Y, CW, CH);
  r.setScissor(X, Y, CW, CH);
  let c: THREE.Camera = cam;
  cam.updateMatrixWorld(true);
  if (side) {
    const c2 = new THREE.PerspectiveCamera(32, CW / CH, 0.01, 50);
    const o = new THREE.Vector3(0, -0.05, -0.17).applyMatrix4(cam.matrixWorld);
    const d = (
      {
        left: [-1, 0.15, 0],
        right: [1, 0.15, 0],
        top: [0.001, 1, 0],
        under: [-0.6, -0.6, -0.4],
        front: [-0.5, 0.2, -1],
      } as Record<string, number[]>
    )[side];
    o.x += +(q.get('ox') || 0);
    o.y += +(q.get('oy') || 0);
    o.z += +(q.get('oz') || 0);
    c2.position
      .copy(o)
      .add(new THREE.Vector3(...(d as [number, number, number])).normalize().multiplyScalar(+(q.get('dist') || 0.75)));
    c2.lookAt(o);
    c2.updateMatrixWorld();
    c = c2;
  }
  (r as any)._nodes.nodeFrame.update();
  r.clear();
  r.render(scene, c);
  i++;
}
(window as any).vm = vm;
await new Promise((f) => setTimeout(f, 200));
document.title = 'ready';
