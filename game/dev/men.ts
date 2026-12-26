// Dev-only: soldier contact sheet. ?f=run,sprint,walkads,left,back,idle,crouch,cwalk,slide,jump,reload,die:0.6&t=phase&team=0&w=rifle&view=side
import * as THREE from 'three/webgpu';
import { createRenderer } from '../src/client/gfx/renderer';
import { Assets } from '../src/client/gfx/assets';
import { SoldierFactory } from '../src/client/gfx/soldiers';
import { setBaked, Baked } from '../src/client/gfx/lighting';
import { facesOf } from '../src/shared/faces';
import { Match } from '../src/sim/match';
import { Soldier } from '../src/sim/soldier';
import { WEAPONS, type WeaponId } from '../src/sim/weapons';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { LAYER } from '../src/client/gfx/level';
const q = new URLSearchParams(location.search),
  fail = (e: unknown) => {
    console.error(e);
    document.title = 'error';
  };
addEventListener('error', (e) => fail(e.error));
addEventListener('unhandledrejection', (e) => fail(e.reason));
const { r } = await createRenderer(document.getElementById('c') as HTMLCanvasElement, true);
const f = (q.get('f') || 'run,idle').split(','),
  cols = +(q.get('cols') || 4),
  CW = (innerWidth / cols) | 0,
  CH = (innerHeight / Math.ceil(f.length / cols)) | 0;
r.setSize(innerWidth, innerHeight);
r.toneMapping = THREE.ACESFilmicToneMapping;
const A = new Assets(r, 4);
const { map } = await Match.load();
const M = new Match({
  seed: 1,
  difficulty: 1,
  scoreLimit: 9,
  timeLimit: 99,
  playerLoadout: 'rifleman',
  playerTeam: 0,
  teamSize: 1,
  warmup: 1,
});
const lay = facesOf(map);
setBaked(await Baked.load('/assets/light/', lay.width, lay.height));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x59636b);
const h = await new HDRLoader().loadAsync('/assets/sky/env.hdr');
h.mapping = THREE.EquirectangularReflectionMapping;
scene.environment = h;
const F = new SoldierFactory();
await F.load(A);
const id = (q.get('w') || 'rifle') as WeaponId,
  at = { x: 9.4, y: 0, z: 29.3 },
  sun = new THREE.DirectionalLight(0xffe2c0, 5);
sun.position.set(at.x + 3, 6, at.z - 5);
sun.target.position.set(at.x, 0, at.z);
scene.add(sun, sun.target);
const grid = new THREE.GridHelper(8, 16, 0x222222, 0x445055);
grid.position.set(at.x, 0.003, at.z);
scene.add(grid);
r.autoClear = false;
r.setScissorTest(true);
let i = 0;
for (const st of f) {
  const [n, tt] = st.split(':'),
    s = new Soldier(3, 0, 'x', true, id === 'sniper' ? 'marksman' : 'rifleman'),
    w = WEAPONS[id];
  s.arm();
  s.cur = id === 'pistol' ? 1 : 0;
  s.pos = { ...at };
  s.grounded = true;
  s.wstate = 'ready';
  let pitch = 0;
  const v = (x: number, z: number) => {
    s.vel = { x, y: 0, z: -z };
  };
  if (n === 'run') v(0, 4.7);
  if (n === 'sprint') {
    v(0, 7);
    s.sprintT = 1;
  }
  if (n === 'walkads') {
    v(0, 2.8);
    s.ads = 1;
  }
  if (n === 'left') v(-4.7, 0);
  if (n === 'right') v(4.7, 0);
  if (n === 'diag') v(3.3, 3.3);
  if (n === 'back') v(0, -4.2);
  if (n === 'ads') s.ads = 1;
  if (n === 'crouch') {
    s.crouch = 1;
    s.ads = 1;
  }
  if (n === 'cwalk') {
    s.crouch = 1;
    v(0, 2.5);
  }
  if (n === 'slide') {
    s.sliding = 0.5;
    s.crouch = 1;
    v(0, 9);
  }
  if (n === 'jump') {
    s.grounded = false;
    v(0, 5);
  }
  if (n === 'up') {
    pitch = 0.7;
    s.ads = 1;
  }
  if (n === 'down') {
    pitch = -0.7;
    s.ads = 1;
  }
  if (n === 'reload') {
    s.wstate = 'reload';
    s.wdur = w.reload;
    s.wt = +(tt || 0.3) * w.reload;
  }
  const sv = F.make(+(q.get('team') || 0));
  sv.root.traverse((o) => o.layers.enable(LAYER.STATIC));
  scene.add(sv.root);
  const fr = { dt: 1 / 60, time: 1, pos: s.pos, yaw: 0, pitch, near: false };
  for (let k = 0; k < 90; k++) sv.update(s, fr);
  if (tt && n !== 'reload' && n !== 'die') {
    (sv as any).phase = +tt;
    sv.update(s, { ...fr, dt: 1e-5 });
  }
  if (n === 'die') {
    s.vel = { x: 0, y: 0, z: -+(q.get('v') || 3) };
    sv.die(s, { x: at.x, y: 1.35, z: at.z - 0.2 }, { x: 0.2, y: 0, z: 1 }, 5, M.world.col);
    for (let k = 0; k < +(tt || 0.6) * 60; k++) sv.update(s, fr);
  }
  const X = (i % cols) * CW,
    YY = ((i / cols) | 0) * CH;
  r.setViewport(X, YY, CW, CH);
  r.setScissor(X, YY, CW, CH);
  const c = new THREE.PerspectiveCamera(28, CW / CH, 0.05, 100),
    vw = q.get('view') || 'side',
    d = (
      {
        side: [-1, 0.12, 0],
        front: [0.25, 0.12, -1],
        quarter: [-0.8, 0.25, -0.8],
        back: [0.3, 0.15, 1],
        rside: [1, 0.12, 0],
        top: [0, 1, 0.3],
      } as Record<string, number[]>
    )[vw];
  const o = new THREE.Vector3(at.x, 0.92, at.z);
  c.position
    .copy(o)
    .addScaledVector(new THREE.Vector3(...(d as [number, number, number])).normalize(), +(q.get('dist') || 4.4));
  c.lookAt(o);
  c.updateMatrixWorld();
  (r as any)._nodes.nodeFrame.update();
  r.clear();
  r.render(scene, c);
  scene.remove(sv.root);
  i++;
}
await new Promise((f) => setTimeout(f, 200));
document.title = 'ready';
