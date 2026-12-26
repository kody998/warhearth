// Dev-only: renders a contact sheet of built models. ?m=a,b,c&view=side|iso|front&node=name
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const q = new URLSearchParams(location.search),
  names = (q.get('m') || '').split(','),
  view = q.get('view') || 'iso',
  cols = +(q.get('cols') || 4),
  W = +(q.get('w') || 320),
  H = +(q.get('h') || 240);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
const rows = Math.ceil(names.length / cols);
r.setSize(W * cols, H * rows);
document.body.append(r.domElement);
r.setScissorTest(true);
r.toneMapping = THREE.ACESFilmicToneMapping;
const L = new GLTFLoader()
  .setKTX2Loader(new KTX2Loader().setTranscoderPath('/basis/').detectSupport(r))
  .setMeshoptDecoder(MeshoptDecoder);
const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment()).texture;
let i = 0;
for (const n of names) {
  const [m, node] = n.split(':');
  const s = new THREE.Scene();
  s.environment = env;
  s.background = new THREE.Color(0x667078);
  const g = await L.loadAsync('/assets/models/' + m + '.glb');
  let o: THREE.Object3D = g.scene;
  if (node) o = g.scene.getObjectByName(node)!;
  s.add(o);
  s.add(new THREE.DirectionalLight(0xffffff, 2).translateX(2).translateY(3));
  s.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o, true),
    c = b.getCenter(new THREE.Vector3()),
    z = b.getSize(new THREE.Vector3());
  const R = z.length() / 2;
  const cam = new THREE.PerspectiveCamera(30, W / H, R / 50, R * 50);
  const d = ({ iso: [1, 0.6, 1.2], side: [0, 0, 1], front: [1, 0, 0], back: [-1, 0.3, -1], top: [0, 1, 0.001] } as any)[
    view
  ];
  cam.position
    .copy(c)
    .add(
      new THREE.Vector3(...(d as [number, number, number]))
        .normalize()
        .multiplyScalar(R * (view === 'side' ? 2.6 : 3.6)),
    );
  cam.lookAt(c);
  const x = (i % cols) * W,
    y = (rows - 1 - ((i / cols) | 0)) * H;
  r.setViewport(x, y, W, H);
  r.setScissor(x, y, W, H);
  r.render(s, cam);
  const t = document.createElement('div');
  t.textContent = `${n} ${z
    .toArray()
    .map((v) => v.toFixed(2))
    .join('x')}`;
  t.style.cssText = `position:absolute;left:${x + 4}px;top:${((i / cols) | 0) * H + 2}px;color:#ff0;font:11px sans-serif`;
  document.body.append(t);
  i++;
}
document.title = 'ready';
