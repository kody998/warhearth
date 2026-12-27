import * as THREE from 'three/webgpu';
import { S, type N } from './tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { LitMaterial } from './lighting';
import { dress, gunSpace, mountPoint, Paint, type Dressable } from './fit';
import type { FinishId } from '../finishes';
import type { Viewmodel } from './viewmodel';
import type { Build, PartSlot } from '../../sim/builds';
import type { WeaponId } from '../../sim/weapons';
const { pass, uniform, vec2, vec3, vec4, float, screenUV, smoothstep, mix, clamp, pow, max, exp, length } = S,
  { acesFilmicToneMapping, sRGBTransferOETF, luminance, fract, sin, dot, screenCoordinate, positionWorld, Fn } = S;
/** The same surfaces as in the field, under bench lights instead of baked daylight. */
class StudioMaterial extends LitMaterial {
  static get type() {
    return 'StudioMaterial';
  }
  setupLightMap(b?: N): N {
    return (THREE.NodeMaterial.prototype as N).setupLightMap.call(this, b);
  }
  setupEnvironment(b: N): N {
    return (THREE.MeshStandardNodeMaterial.prototype as N).setupEnvironment.call(this, b);
  }
}
interface Bench extends Dressable {
  root: THREE.Group;
  paint: Paint;
  box: THREE.Box3;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
/** A dark bench with one gun on it, turned by hand. Shares models and textures with the match, never its scene. */
export class Showroom {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(26, 16 / 9, 0.05, 30);
  on = false;
  private guns = new Map<WeaponId, Bench>();
  private cur: Bench | null = null;
  private pieces: ReturnType<Viewmodel['bench']>['pieces'];
  private pipe: THREE.RenderPipeline;
  private glow: N;
  private pass: N;
  private u = {
    aspect: uniform(1.78),
    fade: uniform(1),
    seam: uniform(0.5),
    room: uniform(1),
    mask: uniform(0),
    floor: uniform(0.33),
    x: uniform(0.11),
  };
  /** Where the gun sits on the screen, -1 to 1 right and up from the middle, and how much of the width it may fill. */
  place = { x: 0.22, y: 0.02, fill: 0.62, floor: 0.33 };
  /** The most of the width even the longest gun may take, when there are panels either side of it. */
  room = 1;
  /** How far a suppressor or brake sticks out past the bare gun. */
  private nose = 0;
  private at = { x: 0.22, y: 0.02, fill: 0.62, floor: 0.33 };
  private yaw = 0;
  private pitch = 0;
  private wantYaw = 0;
  private wantPitch = 0;
  private spin = 0;
  private idle = 0;
  private zoom = 1;
  private wantZoom = 1;
  private focus = V();
  private wantFocus = V();
  private swap = 1;
  /** Off for pictures. */
  sway = true;
  constructor(
    private r: THREE.WebGPURenderer,
    private vm: Viewmodel,
  ) {
    this.pieces = vm.bench('rifle').pieces;
    this.scene.environment = this.lights();
    this.scene.environmentIntensity = 2.5;
    const key = new THREE.DirectionalLight(0xfff1df, 7.5),
      rim = new THREE.DirectionalLight(0xff9a4a, 9),
      cool = new THREE.DirectionalLight(0x9fc4ff, 4);
    key.position.set(-1.6, 2.6, 3.4);
    rim.position.set(2.4, 1.1, -2.6);
    cool.position.set(-2.6, 0.2, -2);
    this.scene.add(key, rim, cool, key.target, rim.target, cool.target);
    const p = (this.pass = pass(this.scene, this.cam, { samples: 4 }) as N),
      tex = p.getTextureNode('output');
    this.glow = bloom(tex, 0.22, 0.6, 1.3);
    const u = this.u;
    this.pipe = new THREE.RenderPipeline(r);
    this.pipe.outputColorTransform = false;
    this.pipe.outputNode = Fn(() => {
      const q = screenUV.sub(0.5).mul(vec2(u.aspect, 1)).toVar(),
        // The room: near black, a cold wash behind the gun, and a line of molten metal along the floor.
        wash = exp(length(q.sub(vec2(u.x.mul(u.aspect).add(0.1), -0.08)).mul(vec2(1.05, 1.7))).mul(-2.6)),
        line = q.y.sub(u.floor).abs(),
        heat = exp(line.mul(-26))
          .mul(0.2)
          .add(exp(line.mul(-300)).mul(0.75))
          .mul(smoothstep(0.95, 0.1, q.x.sub(u.x.mul(u.aspect).add(0.08)).abs()))
          .mul(u.seam),
        room = vec3(0.0052, 0.006, 0.0068)
          .add(vec3(0.045, 0.055, 0.066).mul(wash))
          .add(vec3(1, 0.27, 0.035).mul(heat)),
        t = tex.toVar();
      let c: N = room.mul(u.room).mul(t.a.oneMinus()).add(t.rgb).add(this.glow.rgb);
      c = acesFilmicToneMapping(c, float(1.0));
      c = mix(vec3(luminance(c)), c, 1.08);
      c = pow(max(c, 0), vec3(0.96));
      c = mix(c, vec3(t.a), u.mask);
      const l = luminance(c),
        n = fract(sin(dot(screenCoordinate.xy, vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5);
      return vec4(
        sRGBTransferOETF(clamp(c, 0, 1))
          .add(n.mul(0.012).mul(l.oneMinus()).mul(u.room))
          .mul(u.fade),
        1,
      );
    })();
  }
  /** Soft boxes in a dark room, for metal to reflect. */
  private lights() {
    const s = new THREE.Scene(),
      box = (c: number, k: number, w: number, h: number, p: [number, number, number]) => {
        const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
        m.colorNode = vec3(new THREE.Color(c) as N).mul(k);
        const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
        o.position.set(...p);
        o.lookAt(0, 0, 0);
        s.add(o);
      },
      m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
    m.colorNode = mix(vec3(0.035, 0.034, 0.033), vec3(0.11, 0.125, 0.145), smoothstep(-4, 6, positionWorld.y));
    s.add(new THREE.Mesh(new THREE.SphereGeometry(12, 24, 12), m));
    box(0xfff4e6, 9, 7, 1.5, [-1, 5.5, 2.5]);
    box(0xcfe2ff, 5, 1.1, 5, [-6, 1.5, 2]);
    box(0xffb67a, 6, 0.8, 5, [6, 1, -2.5]);
    box(0xfff4e6, 2.6, 6, 0.5, [0, 1.2, 7]);
    box(0xff7a1a, 2.2, 9, 0.6, [0, -4.5, -3]);
    const g = new THREE.PMREMGenerator(this.r as never),
      t = g.fromScene(s as never, 0.02).texture;
    s.traverse((o) => {
      const q = o as THREE.Mesh;
      q.geometry?.dispose();
      (q.material as THREE.Material | undefined)?.dispose();
    });
    return t;
  }
  private get(id: WeaponId) {
    let g = this.guns.get(id);
    if (g) return g;
    const src = this.vm.bench(id),
      model = src.model,
      root = new THREE.Group(),
      paint = new Paint(),
      conv = new Map<THREE.Material, THREE.Material>(),
      part: Record<string, THREE.Object3D> = {},
      home: Record<string, THREE.Vector3> = {};
    this.studio(model, conv, paint);
    model.traverse((o) => {
      if (o.name && !part[o.name]) part[o.name] = o;
      o.frustumCulled = false;
    });
    for (const n in part) home[n] = part[n].position.clone();
    root.add(model);
    root.visible = false;
    this.scene.add(root);
    const box = gunSpace(model, paint);
    g = { id, stock: src.stock, spec: src.stock, model, root, part, home, paint, box, reticle: src.reticle };
    this.guns.set(id, g);
    return g;
  }
  private studio(o: THREE.Object3D, conv: Map<THREE.Material, THREE.Material>, paint?: Paint) {
    o.traverse((x) => {
      const m = x as THREE.Mesh,
        src = m.material as LitMaterial;
      if (!m.isMesh || !(src instanceof LitMaterial) || src instanceof StudioMaterial) return;
      let d = conv.get(src) as StudioMaterial | undefined;
      if (!d) {
        conv.set(src, (d = StudioMaterial.from(src as never) as StudioMaterial));
        const card = src.userData.card as THREE.Texture | undefined;
        if (card) {
          const e = S.texture(card, S.uv());
          d.maskNode = max(e.r, max(e.g, e.b)).lessThan(0.25);
        }
        paint?.coat(d);
      }
      m.material = d;
    });
  }
  private shared = new Map<THREE.Material, THREE.Material>();
  private asked = 0;
  /** Starts building pipelines and hands the renderer straight back, so frames can go on being drawn meanwhile. */
  private compile(): Promise<void> {
    const r = this.r as N,
      was = r.getRenderTarget(),
      mrt = r.getMRT();
    r.setRenderTarget(this.pass.renderTarget);
    r.setMRT(null);
    const p = r.compileAsync(this.scene, this.cam);
    r.setRenderTarget(was);
    r.setMRT(mrt);
    return p;
  }
  /** Puts a gun on the bench as built and painted. A gun seen for the first time is made ready first, so the picture never stalls. */
  async show(id: WeaponId, build: Build, finish: FinishId) {
    const n = ++this.asked,
      had = this.guns.has(id),
      g = this.get(id);
    dress(g, build, this.pieces, (at) => this.vm.reticle(at));
    this.studio(g.model, this.shared);
    g.model.traverse((o) => (o.frustumCulled = false));
    if (g.paint.id !== finish) g.paint.set(finish);
    if (!had && this.cur) {
      this.cur.root.visible = false;
      g.root.visible = true;
      const ready = this.compile().catch(() => {});
      g.root.visible = false;
      this.cur.root.visible = true;
      await ready;
      if (n !== this.asked) return;
    }
    if (this.cur === g) return;
    if (this.cur) this.cur.root.visible = false;
    this.cur = g;
    g.root.visible = true;
    this.swap = 0;
  }
  /** Comes up from black. */
  enter() {
    this.u.fade.value = 0;
    this.swap = 0;
    for (const k of ['x', 'y', 'fill', 'floor'] as const) this.at[k] = this.place[k];
    this.reset();
  }
  /** Turns the gun: radians from side-on. */
  turn(dx: number, dy: number) {
    this.wantYaw += dx;
    this.wantPitch = THREE.MathUtils.clamp(this.wantPitch + dy, -0.75, 0.85);
    this.spin = dx;
    this.idle = 0;
  }
  /** Drops the room and leaves the gun on black, or only its outline in white, for cutting it out. */
  bare(on: boolean, outline = false) {
    this.u.room.value = on ? 0 : 1;
    this.u.mask.value = outline ? 1 : 0;
  }
  reset() {
    this.wantYaw = Math.round(this.wantYaw / (Math.PI * 2)) * Math.PI * 2;
    this.wantPitch = 0.1;
    this.wantFocus.set(0, 0, 0);
    this.wantZoom = 1;
  }
  scale(k: number) {
    this.wantZoom = THREE.MathUtils.clamp(this.wantZoom * k, 0.7, 2.6);
    this.idle = 0;
  }
  /** Leans in on one mount, or back out for the whole gun. */
  look(slot: PartSlot | null) {
    const p = slot && this.cur ? mountPoint(this.cur, slot) : null;
    this.idle = 0;
    if (!p || !this.cur) return this.reset();
    const c = this.cur.box.getCenter(V());
    this.wantFocus.copy(p).sub(c).multiplyScalar(0.4);
    this.wantZoom = 1.16;
    this.wantYaw =
      Math.round(this.wantYaw / (Math.PI * 2)) * Math.PI * 2 +
      { optic: 0.75, muzzle: -0.5, under: -0.2, mag: 0.15, laser: -0.45 }[slot!];
    this.wantPitch = { optic: 0.32, muzzle: 0.12, under: -0.25, mag: -0.05, laser: 0.1 }[slot!];
  }
  /** Screen position of each mount, in CSS pixels. */
  anchors(slots: PartSlot[]) {
    const g = this.cur;
    if (!g) return [];
    g.root.updateMatrixWorld(true);
    this.cam.updateMatrixWorld();
    return slots.flatMap((s) => {
      const p = mountPoint(g, s);
      if (!p) return [];
      p.applyMatrix4(g.model.matrixWorld).project(this.cam);
      return [{ slot: s, x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight }];
    });
  }
  /** Lays the gun out for this frame. */
  update(dt: number) {
    const g = this.cur,
      c = this.cam;
    if (!g) return;
    this.idle += dt;
    this.wantYaw += this.spin * Math.exp(-this.idle * 5) * dt * 6;
    this.yaw = damp(this.yaw, this.wantYaw, 9, dt);
    this.pitch = damp(this.pitch, this.wantPitch, 9, dt);
    this.zoom = damp(this.zoom, this.wantZoom, 7, dt);
    this.focus.lerp(this.wantFocus, 1 - Math.exp(-7 * dt));
    this.swap = Math.min(1, this.swap + dt * 3.4);
    for (const k of ['x', 'y', 'fill', 'floor'] as const) this.at[k] = damp(this.at[k], this.place[k], 8, dt);
    this.nose = damp(this.nose, Math.max(0, g.box.min.z - (g.spec.muzzle?.[2] ?? 0)), 9, dt);
    const size = g.box.getSize(V()),
      mid = g.box.getCenter(V()),
      long = Math.max(size.z + this.nose, 0.34),
      e = 1 - (1 - this.swap) ** 3,
      // Short guns come closer, but not so close that a pistol looks like a cannon.
      wide = Math.max(THREE.MathUtils.lerp(long, 1.1, 0.42) / this.at.fill, long / this.room) / this.zoom;
    mid.z -= this.nose / 2;
    c.aspect = innerWidth / innerHeight;
    const half = Math.tan((c.fov * Math.PI) / 360),
      dist = wide / 2 / half / c.aspect;
    g.model.position.copy(mid).add(this.focus).negate();
    const drift = this.sway && this.idle > 1.5 ? Math.sin(performance.now() / 2600) * 0.05 : 0;
    // Side-on with the muzzle to the left, seen from the shooter's left.
    g.root.rotation.set(this.pitch, Math.PI / 2 + this.yaw + drift + (1 - e) * 0.5, 0, 'XYZ');
    g.root.position.set(0, 0, (1 - e) * -0.4);
    c.position.set(0, 0, dist);
    c.rotation.set(0, 0, 0);
    c.updateProjectionMatrix();
    // Shifts the picture rather than the gun, so it is seen straight on wherever it sits.
    c.projectionMatrix.elements[8] = -this.at.x;
    c.projectionMatrix.elements[9] = -this.at.y;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.u.aspect.value = c.aspect;
    this.u.floor.value = this.at.floor;
    this.u.x.value = this.at.x / 2;
    this.u.fade.value = Math.min(1, this.u.fade.value + dt * 4);
  }
  render() {
    this.pipe.render();
  }
  /** Compiles what the first look needs. */
  async warm(id: WeaponId, build: Build, finish: FinishId) {
    await this.show(id, build, finish);
    this.update(0);
    await this.compile();
  }
}
