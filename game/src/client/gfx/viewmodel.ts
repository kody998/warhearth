import * as THREE from 'three/webgpu';
import { S, type N } from './tsl';
import { ARSENAL } from './arsenal';
import { animate, track, type Play } from './plays';
import { Arms, grip, mixGrip, moveGrip, type Grip } from './arms';
import { LitMaterial } from './lighting';
import { ghost } from './effects';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { dress, gunSpace, loadPieces, Paint, type Dressable, type Pieces } from './fit';
import type { FinishId } from '../finishes';
import type { Assets } from './assets';
import type { Build } from '../../sim/builds';
import type { WeaponId } from '../../sim/weapons';
import type { Soldier } from '../../sim/soldier';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  clamp = THREE.MathUtils.clamp,
  lerp = THREE.MathUtils.lerp,
  ease = (t: number) => t * t * (3 - 2 * t);
class Spring {
  x = 0;
  v = 0;
  constructor(
    public k: number,
    public d: number,
  ) {}
  step(dt: number, to = 0) {
    const n = Math.max(1, Math.ceil(dt / 0.004)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += ((to - this.x) * this.k - this.v * this.d) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}
interface Pose {
  p: number[];
  r: number[];
}
export interface Spec {
  model: string;
  turn: number;
  origin: number[];
  hip: Pose;
  sprint: Pose;
  low: Pose;
  sight: number[];
  relief: number;
  muzzle: number[];
  eject: number[];
  R: Grip;
  L: Grip;
  /** Where others see the left hand, if its own grip sits too far back for a soldier's arm to reach. */
  brace?: Grip;
  kick: { z: number; up: number; roll: number; k: number; d: number };
  flash: number;
  /** Lens the gun is drawn with when aimed, degrees. */
  fov?: number;
  /** Radius of the clear view cut through an optic when aimed, as a view tangent. */
  hole?: number;
  /** Trims that view to the glass of a square sight: half width, up and down from the mark, as view tangents, and how much it widens downward. */
  pane?: [number, number, number, number];
  /** An eyepiece big enough to fill the view as it comes up: it clears early. */ wide?: boolean;
  /** A lit mark of our own in the optic: x, y, z and size. */
  dot?: number[];
  /** Metres from the shooting hand back to the end of the stock, or to the shoulder rest. */
  butt?: number;
  /** A loose round the model did not come with: part name, and where its middle sits when loaded. */
  extra?: [string, number, number, number];
  /** The dark of the bore, for a barrel modelled with a solid end: the part it rides on, its middle, its radius. */
  bore?: [string, number, number, number, number];
  /** How its parts move. The first three guns have theirs written out below. */
  play?: Play;
}
// Gun space: metres, muzzle toward -Z, origin where the web of the shooting hand sits.
export const SPEC: Record<WeaponId, Spec> = {
  ...ARSENAL,
  rifle: {
    model: 'gun_rifle',
    turn: 0,
    origin: [0, -0.075, 0.085],
    hip: { p: [0.112, -0.17, -0.21], r: [0.028, 0.042, -0.05] },
    sprint: { p: [0.045, -0.13, -0.29], r: [-0.12, 0.8, 0.22] },
    low: { p: [0.1, -0.34, -0.2], r: [-0.7, 0.35, 0.3] },
    sight: [-0.0016, 0.0757, 0.06],
    relief: 0.085,
    muzzle: [0, 0, -0.485],
    eject: [0.024, -0.002, -0.08],
    R: grip(
      [0.004, -0.118, 0.092],
      [-0.04, -0.24, -0.97],
      [-1, 0.05, 0],
      [0.85, 1.22, 1.28, 1.25, 1],
      [0.9, 0.45, 0.5],
    ),
    L: grip(
      [-0.006, -0.036, -0.235],
      [0.62, 0.22, -0.75],
      [0.18, 0.95, 0.1],
      [0.72, 0.78, 0.84, 0.88, 1],
      [0.35, 0.1, 0.15],
    ),
    kick: { z: 0.034, up: 0.028, roll: 0.02, k: 420, d: 26 },
    flash: 1,
  },
  sniper: {
    model: 'gun_sniper',
    turn: Math.PI / 2,
    origin: [0, -0.01, 0.345],
    hip: { p: [0.112, -0.155, -0.19], r: [0.035, 0.05, -0.05] },
    sprint: { p: [0.05, -0.12, -0.3], r: [-0.08, 0.72, 0.2] },
    low: { p: [0.1, -0.36, -0.18], r: [-0.7, 0.3, 0.3] },
    sight: [-0.007, 0.0715, 0.262],
    relief: 0.07,
    muzzle: [0, 0.058, -0.61],
    eject: [0.02, 0.05, 0.2],
    R: grip(
      [0.012, -0.03, 0.372],
      [-0.16, -0.42, -0.9],
      [-0.93, 0.3, 0.05],
      [0.95, 1.08, 1.12, 1.1, 1],
      [0.5, 0.1, 0.3],
    ),
    L: grip([-0.004, -0.03, 0.02], [0.6, 0.2, -0.77], [0.15, 0.97, 0.1], [0.72, 0.8, 0.86, 0.9, 1], [0.4, 0.1, 0.15]),
    kick: { z: 0.085, up: 0.075, roll: 0.03, k: 190, d: 17 },
    flash: 1.5,
  },
  pistol: {
    model: 'gun_pistol',
    turn: Math.PI / 2,
    origin: [0, 0.035, 0.02],
    hip: { p: [0.078, -0.092, -0.33], r: [0.01, 0.04, -0.03] },
    sprint: { p: [0.07, -0.13, -0.28], r: [-0.55, 0.35, 0.1] },
    low: { p: [0.08, -0.32, -0.24], r: [-0.9, 0.2, 0.2] },
    sight: [-0.0015, 0.0845, 0.03],
    relief: 0.3,
    muzzle: [0, 0.063, -0.185],
    eject: [0.014, 0.068, -0.045],
    R: grip(
      [0.008, -0.002, 0.026],
      [-0.1, -0.06, -0.99],
      [-1, 0.02, 0.05],
      [0.62, 1.2, 1.3, 1.28, 1],
      [0.15, 0.1, 0.1],
    ),
    L: grip(
      [-0.018, -0.02, 0.016],
      [0.5, -0.3, -0.81],
      [0.84, 0.12, 0.5],
      [1.05, 1.1, 1.14, 1.18, 1],
      [-0.1, 0.1, 0.05],
    ),
    kick: { z: 0.03, up: 0.11, roll: 0.025, k: 330, d: 21 },
    flash: 0.8,
  },
};
/** The gun is drawn this much nearer than it is, so it does not poke into walls. */
const DEPTH = 0.5;
/** Names the asset build gives to pieces that move. */
const PARTS =
  'body mag rounds round bolt trigger pump ramp barrel lever shellL shellR ejector cover belt charge slide hammer drum crane optic shroud'.split(
    ' ',
  );
export interface Gun extends Dressable {
  root: THREE.Group;
  paint: Paint;
  build: Build | null;
  /** Resting turn of each moving part. */
  rest: Record<string, THREE.Quaternion>;
  mid: THREE.Vector3 | null;
  reticle?: THREE.Mesh;
}
export interface VmFrame {
  dt: number;
  s: Soldier;
  wt: number;
  ads: number;
  lookX: number;
  lookY: number;
  speed: number;
  side: number;
  /** Change of speed the hands have not caught up with yet, m/s: ahead and to the right. */
  push: [number, number];
  bob: number;
  vy: number;
  fovCam: number;
  time: number;
}
/** First-person gun and arms. Reads simulation state, never changes it. */
export class Viewmodel {
  private pane = S.uniform(new THREE.Vector4(9, 9, 9, 0));
  /** Clear cone through the prism sight: centre x, y and radius as view tangents. */ private hole = S.uniform(
    new THREE.Vector3(0, 0, 0),
  );
  root = new THREE.Group();
  private rig = new THREE.Group();
  private arms!: Arms;
  guns = {} as Record<WeaponId, Gun>;
  private cur: WeaponId = 'rifle';
  private kz = new Spring(420, 26);
  private ku = new Spring(420, 26);
  private kr = new Spring(300, 20);
  private sx = new Spring(140, 17);
  private sy = new Spring(140, 17);
  private lean = new Spring(90, 14);
  private dip = new Spring(170, 15);
  private roll = new Spring(90, 13);
  private cyc = 9;
  private sprint = 0;
  private slide = 0;
  private flashT = 9;
  private flashS = 1;
  flash!: THREE.Group;
  muzzle = V();
  eject = V();
  ejectDir = V(1, 0, 0);
  hide = false;
  magDrop: ((m: THREE.Object3D) => void) | null = null;
  private crouch = 0;
  private fire = 0;
  private mantle = 0;
  private pieces!: Pieces;
  /** The coat of paint each gun should wear. */
  finishOf: (w: WeaponId) => FinishId = () => 'factory';
  async load(A: Assets) {
    const conv = new Map<THREE.Material, LitMaterial>();
    const lit = (o: THREE.Object3D, hole = false, paint?: Paint) =>
      o.traverse((x) => {
        const m = x as THREE.Mesh;
        if (!m.isMesh) return;
        const src = m.material as THREE.MeshStandardMaterial;
        let d = conv.get(src);
        if (!d) {
          conv.set(src, (d = LitMaterial.from(src)));
          d.probeOffset = 0.05;
          d.lift = 0.8;
          if (hole) {
            const { positionView, length, vec2 } = S;
            let keep: N = length(
              vec2(positionView.x, positionView.y).div(positionView.z.negate()).sub(this.hole.xy),
            ).greaterThan(this.hole.z);
            {
              const q = vec2(positionView.x, positionView.y).div(positionView.z.negate()).sub(this.hole.xy);
              keep = keep
                .or(q.x.abs().greaterThan(this.pane.x.sub(q.y.mul(this.pane.w))))
                .or(q.y.greaterThan(this.pane.y))
                .or(q.y.lessThan(this.pane.z.negate()));
            }
            // The sight model carries a glowing card of its own inside the tube. We draw our own mark, so it goes.
            if (src.emissiveMap) {
              const { texture, uv, max } = S,
                e = texture(src.emissiveMap, uv());
              keep = keep.and(max(e.r, max(e.g, e.b)).lessThan(0.25));
              d.userData.card = src.emissiveMap;
              d.emissiveMap = null;
              d.emissive.setRGB(0, 0, 0);
            }
            d.maskNode = keep;
          }
          paint?.coat(d);
        }
        m.material = d;
        m.castShadow = false;
        m.receiveShadow = true;
        m.frustumCulled = false;
      });
    const [pieces, arms, loose, ...models] = await Promise.all([
      loadPieces(A),
      A.model('fp_arms'),
      A.model('shell_40'),
      ...(Object.keys(SPEC) as WeaponId[]).map((k) => A.model(SPEC[k].model)),
    ]);
    lit(arms.scene, true);
    lit(loose.scene);
    this.pieces = pieces;
    for (const p of Object.values(pieces)) lit(p);
    // Its maker left it half bare; ours is black all over.
    pieces.suppressor.traverse((o) => {
      // Hard edges at the ends, or the whole tube shades like a sausage.
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry = toCreasedNormals((o as THREE.Mesh).geometry, 0.6);
      const m = (o as THREE.Mesh).material as THREE.MeshPhysicalNodeMaterial | undefined;
      if (!m) return;
      m.map = m.metalnessMap = null;
      m.vertexColors = m.transparent = false;
      m.opacity = 1;
      m.color.setHex(0x232527);
      m.metalness = 0.4;
      m.roughness = 0.5;
    });
    this.arms = new Arms(arms.scene);
    this.rig.add(this.arms.object);
    this.root.add(this.rig);
    this.rig.name = 'viewmodel';
    (Object.keys(SPEC) as WeaponId[]).forEach((k, i) => {
      const spec = SPEC[k],
        root = new THREE.Group(),
        model = new THREE.Group(),
        turn = new THREE.Group();
      const src = models[i].scene;
      const paint = new Paint();
      lit(src, k === 'rifle' || !!spec.hole, paint);
      turn.rotation.y = spec.turn;
      turn.add(src);
      model.add(turn);
      model.position.set(-spec.origin[0], -spec.origin[1], -spec.origin[2]);
      root.add(model);
      root.visible = false;
      this.rig.add(root);
      const part: Record<string, THREE.Object3D> = {},
        home: Record<string, THREE.Vector3> = {};
      src.traverse((o) => {
        if (o.name && !part[o.name]) part[o.name] = o;
      });
      if (spec.extra) {
        const [name, ...at] = spec.extra,
          o = loose.scene.clone(true);
        o.name = name;
        o.scale.set(1.75, 1.75, 1);
        const c = new THREE.Box3().setFromObject(o, true).getCenter(V());
        o.position.add(V(...at).sub(c));
        src.add(o);
        part[name] = o;
      }
      if (spec.bore) {
        const [name, x, y, z, r] = spec.bore,
          o = new THREE.Mesh(new THREE.CircleGeometry(r, 28), this.boreMat());
        o.name = 'bore';
        o.position.set(x, y, z);
        o.frustumCulled = false;
        o.receiveShadow = true;
        src.add(o);
        src.updateMatrixWorld(true);
        part[name].attach(o);
      }
      if (k === 'pistol') {
        part.mag.position.x += 0.0925;
        part.round && (part.round.visible = false);
      }
      if (k === 'sniper') part.round && (part.round.visible = false);
      for (const n in part) home[n] = part[n].position.clone();
      const rest: Record<string, THREE.Quaternion> = {};
      if (spec.play) for (const n of PARTS) if (part[n]) rest[n] = part[n].quaternion.clone();
      root.updateMatrixWorld(true);
      const mid = part.round
        ? model.worldToLocal(new THREE.Box3().setFromObject(part.round, true).getCenter(V()))
        : null;
      const g: Gun = (this.guns[k] = {
        id: k,
        stock: spec,
        spec,
        root,
        model,
        part,
        home,
        rest,
        mid,
        paint,
        build: null,
      });
      gunSpace(model, paint);
      if (k === 'rifle') this.rifleOptic(g);
      if (spec.dot) model.add((g.reticle = this.reticle(spec.dot)));
    });
    this.flash = this.makeFlash(await A.image('assets/fx/flash.webp'));
    this.rig.add(this.flash);
  }
  /** Looking into an open breech: steel at the lip, black further in. */
  private boreMat() {
    const m = new THREE.MeshBasicNodeMaterial({ fog: false }),
      { uv, vec3, length, smoothstep, mix } = S,
      r = length(uv().sub(0.5).mul(2));
    m.colorNode = mix(vec3(0.003), vec3(0.04, 0.042, 0.046), smoothstep(0.72, 0.98, r).pow(2));
    return m;
  }
  /** The prism sight's glass goes clear and gets a small amber reticle of our own. */
  private rifleOptic(g: Gun) {
    g.part.optic?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material as THREE.Material).name.includes('glass')) m.visible = false;
    });
    g.model.add((g.reticle = this.reticle([-0.0016, 0.0757, -0.06, 0.0105])));
  }
  /** A copy of a gun at rest with nothing added, for the bench. */
  bench(w: WeaponId) {
    const g = this.guns[w],
      worn = g.build;
    dress(g, {}, this.pieces, (at) => this.reticle(at));
    for (const n in g.rest) {
      g.part[n].position.copy(g.home[n]);
      g.part[n].quaternion.copy(g.rest[n]);
    }
    for (const n in g.part) g.part[n].visible = !/^rounds?$/.test(n) || !!g.stock.extra || n === 'rounds';
    if (g.part.round && w !== 'rocket') g.part.round.visible = false;
    if (g.stock.play?.kind === 'clip') g.part.rounds.visible = false;
    const model = g.model.clone(true);
    let reticle: THREE.Object3D | undefined;
    model.traverse((o) => {
      if (o.userData.mark) reticle = o;
    });
    if (worn) this.fit(w, worn);
    return { model, reticle, stock: g.stock, pieces: this.pieces };
  }
  /** Puts parts and paint on a gun. Cheap enough to do as it is raised. */
  fit(w: WeaponId, build: Build) {
    const g = this.guns[w];
    g.build = build;
    dress(g, build, this.pieces, (at) => this.reticle(at));
    g.model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.frustumCulled = false;
    });
  }
  /** Our own amber reticle, floating in the optic. */
  reticle(at: number[]) {
    const m = (this.glow ??= this.amber()),
      q = new THREE.Mesh(new THREE.PlaneGeometry(at[3], at[3]), m);
    q.position.set(at[0], at[1], at[2]);
    q.renderOrder = 5;
    q.userData.mark = true;
    return q;
  }
  private glow: THREE.Material | null = null;
  private amber() {
    const m = ghost(
      new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    const { uv, Fn, vec4, vec3, length, smoothstep, abs, max } = S;
    m.colorNode = Fn(() => {
      const p = uv().sub(0.5).mul(2).toVar(),
        r = length(p),
        dot = smoothstep(0.1, 0.06, r),
        ring = smoothstep(0.05, 0.02, abs(r.sub(0.62))).mul(smoothstep(0.1, 0.22, abs(p.x))),
        post = smoothstep(0.045, 0.02, abs(p.x))
          .mul(smoothstep(-0.42, -0.5, p.y))
          .mul(smoothstep(-1, -0.96, p.y));
      const a = max(dot, max(ring.mul(0.75), post.mul(0.7)));
      return vec4(vec3(5, 1.5, 0.25).mul(a), a);
    })();
    return m;
  }
  private makeFlash(tex: THREE.Texture) {
    const g = new THREE.Group();
    const mk = (w: number, h: number, f: number) => {
      const m = ghost(
        new THREE.MeshBasicNodeMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          fog: false,
        }),
      );
      const { texture, uv, vec2, vec4, float } = S;
      const t = texture(
        tex,
        uv()
          .mul(vec2(0.5, 0.5))
          .add(vec2((f % 2) * 0.5, f > 1 ? 0.5 : 0)),
      );
      m.colorNode = vec4(t.rgb.mul(float(7)), t.a) as N;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      p.frustumCulled = false;
      return p;
    };
    for (let f = 0; f < 4; f++) {
      const p = mk(0.24, 0.24, f);
      p.name = 'f' + f;
      g.add(p);
    }
    g.visible = false;
    return g;
  }
  gun() {
    return this.guns[this.cur];
  }
  shot(w: WeaponId) {
    const k = SPEC[w].kick,
      r = Math.random() - 0.5;
    this.kz.k = this.ku.k = k.k;
    this.kz.d = this.ku.d = k.d;
    this.kz.v += k.z * Math.sqrt(k.k) * 1.6;
    this.ku.v += k.up * Math.sqrt(k.k) * 1.5;
    this.kr.v += r * k.roll * 40;
    this.cyc = 0;
    this.flashT = 0;
    const f = this.flash;
    f.children.forEach((c, i) => (c.visible = i === ((Math.random() * 4) | 0)));
    if (!f.children.some((c) => c.visible)) f.children[0].visible = true;
    f.rotation.z = Math.random() * 6.28;
    this.flashS = this.guns[w].spec.flash * (0.8 + Math.random() * 0.5);
  }
  land(v: number) {
    this.dip.v -= clamp(v * 0.13, 0.25, 1.9);
    this.kr.v += (Math.random() < 0.5 ? -1 : 1) * clamp(v * 0.05, 0.1, 0.7);
  }
  /** The legs shove off and the gun is left behind for a moment. */
  jump() {
    this.dip.v -= 0.42;
  }
  /** A boot coming down. */
  step(k: number) {
    this.dip.v -= 0.15 * k;
  }
  swing() {
    this.roll.v += 3;
  }
  /** Lays everything out for this frame. fovVm is the lens the gun is drawn with, independent of the player's field of view. */
  update(f: VmFrame) {
    const { s, dt } = f,
      w = s.def.id;
    if (w !== this.cur) {
      this.guns[this.cur].root.visible = false;
      this.cur = w;
    }
    const g = this.guns[w];
    if (g.build !== s.slot.build) this.fit(w, s.slot.build);
    const coat = this.finishOf(w);
    if (g.paint.id !== coat) g.paint.set(coat);
    const sp = g.spec,
      ads = ease(f.ads),
      hip = 1 - ads;
    g.root.visible = true;
    this.cyc += dt;
    this.flashT += dt;
    const kz = this.kz.step(dt),
      ku = this.ku.step(dt),
      kr = this.kr.step(dt);
    const sprinting = s.sprintT;
    this.sprint = lerp(this.sprint, sprinting, 1 - Math.exp(-14 * dt));
    this.slide = lerp(this.slide, s.sliding > 0 ? 1 : 0, 1 - Math.exp(-12 * dt));
    this.crouch = lerp(this.crouch, s.crouch, 1 - Math.exp(-9 * dt));
    this.mantle = lerp(this.mantle, s.mantle ? 1 : 0, 1 - Math.exp(-13 * dt));
    // A machine gun swings late and settles slowly; a pistol goes where the hand goes.
    const mass = clamp((1.02 - s.def.moveMul) / 0.15, 0, 1);
    this.sx.k = this.sy.k = lerp(200, 84, mass);
    this.sx.d = this.sy.d = lerp(22, 12.5, mass);
    this.lean.k = lerp(110, 62, mass);
    this.lean.d = lerp(16, 11, mass);
    this.dip.k = lerp(190, 125, mass);
    this.dip.d = lerp(17, 12.5, mass);
    const big = lerp(0.9, 1.4, mass),
      late = lerp(0.8, 1.35, mass) * (hip * 0.88 + 0.12);
    const sx = big * this.sx.step(dt, clamp(f.lookX * 0.011, -0.055, 0.055)),
      sy = big * this.sy.step(dt, clamp(f.lookY * 0.011, -0.045, 0.045)),
      lean = this.lean.step(dt, f.side),
      dip = this.dip.step(dt),
      rollX = this.roll.step(dt);
    // Base pose: hip → sprint → aimed.
    const P = V(...(sp.hip.p as [number, number, number])),
      R = V(...(sp.hip.r as [number, number, number]));
    const A = V(
      -(sp.sight[0] - sp.origin[0]),
      -(sp.sight[1] - sp.origin[1]),
      -(sp.sight[2] - sp.origin[2]) - sp.relief,
    );
    const run = ease(this.sprint) * (1 - ads);
    P.lerp(V(...(sp.sprint.p as [number, number, number])), run);
    R.lerp(V(...(sp.sprint.r as [number, number, number])), run);
    P.lerp(A, ads);
    R.multiplyScalar(1 - ads);
    // Walk cycle, breathing, look lag.
    const mv = clamp(f.speed / 4.7, 0, 1.5) * (s.grounded && s.sliding <= 0 ? 1 : 0.1),
      ph = f.bob * Math.PI,
      amp = lerp(0.0062, 0.0007, ads) * mv * (1 + run * 2.4);
    P.x += Math.sin(ph) * amp * 1.25;
    P.y -= Math.abs(Math.cos(ph)) * amp * 1.5;
    R.z += Math.sin(ph) * amp * 1.6;
    R.y += Math.sin(ph) * amp * 1.5 * hip;
    R.x += Math.cos(ph * 2) * amp * 0.8;
    const br = f.time * 1.35;
    P.y += Math.sin(br) * 0.0011 * hip;
    R.x += Math.sin(br + 0.6) * 0.0022 * hip;
    P.x += sx * 0.32 * (hip * 0.85 + 0.15) - lean * 0.008 * hip;
    P.y += sy * 0.28 * (hip * 0.85 + 0.15) + dip * 0.5 * (hip * 0.75 + 0.25);
    P.z += f.push[0] * 0.0038 * late;
    P.y -= Math.abs(f.push[0]) * 0.0011 * late;
    P.x -= f.push[1] * 0.0034 * late;
    R.x += f.push[0] * 0.0052 * late;
    R.z += f.push[1] * 0.0095 * late;
    R.y += sx * (hip * 0.9 + 0.22);
    R.x += -sy * (hip * 0.9 + 0.22) + dip * 1.05 * (hip * 0.85 + 0.15);
    R.z += sx * 0.7 * hip - lean * 0.055 * (hip * 0.8 + 0.2) + rollX * 0.02 + kr * (hip * 0.7 + 0.3);
    P.y -= this.crouch * 0.008 * hip;
    P.x -= this.crouch * 0.008 * hip;
    R.z += this.crouch * 0.06 * hip + this.slide * 0.28 * hip;
    P.x -= this.slide * 0.03 * hip;
    P.y -= clamp(f.vy * 0.0036, -0.034, 0.02) * hip;
    R.x -= clamp(f.vy * 0.0045, -0.05, 0.03) * hip;
    P.z += kz * lerp(1, 0.55, ads);
    R.x += ku * lerp(1, s.def.hold === 'short' ? 0.5 : 0.16, ads);
    P.y += ku * 0.1 * hip;
    // State animation: offsets in gun space plus where the left (or right) hand is.
    let L = 0,
      Lg = sp.L,
      Rg = sp.R,
      magOn = 1;
    const t = f.wt,
      u = s.wdur ? t / s.wdur : 1,
      part = g.part,
      home = g.home;
    for (const n of ['bolt', 'mag', 'charge', 'slide', 'trigger', 'cover', 'hammer', 'shroud', 'rounds'])
      if (!sp.play && part[n]) {
        part[n].position.copy(home[n]);
        part[n].rotation.set(0, 0, 0);
        part[n].visible = true;
      }
    if (sp.play)
      for (const n in g.rest) {
        part[n].position.copy(home[n]);
        part[n].quaternion.copy(g.rest[n]);
        part[n].visible = true;
      }
    if (part.round) part.round.visible = false;
    const low = (k: number) => {
      P.lerp(V(...(sp.low.p as [number, number, number])), k);
      R.lerp(V(...(sp.low.r as [number, number, number])), k);
    };
    if (s.wstate === 'raise') low(1 - ease(clamp(u * 1.1, 0, 1)));
    else if (s.wstate === 'lower') low(ease(clamp(u, 0, 1)));
    if (this.mantle > 0.01) low(this.mantle * 0.8);
    if (s.wstate === 'melee') {
      const [z, x, ry, rz, rx] = track(t, [
        [0, 0, 0, 0, 0, 0],
        [0.09, 0.05, 0.03, -0.5, -0.3, 0.15],
        [0.17, -0.2, -0.1, 0.9, 0.5, 0.1],
        [0.26, -0.17, -0.08, 0.8, 0.45, 0.05],
        [0.55, 0, 0, 0, 0, 0],
      ]);
      P.z += z;
      P.x += x;
      R.y += ry;
      R.z += rz;
      R.x += rx;
    }
    const boltBack = this.cyc < 0.055 ? Math.sin((this.cyc / 0.055) * Math.PI) : 0;
    if (w === 'rifle') {
      const empty = s.slot.ammo === 0 && s.wstate !== 'reload';
      let back = empty && this.cyc > 0.03 ? 1 : boltBack;
      if (s.wstate === 'reload') {
        const e = s.reloadEmpty,
          D = s.wdur,
          k = ((t / (e ? 2.45 : 1.95)) * (e ? 2.45 : 1.95)) / D;
        const T = k * (e ? 2.45 : 1.95);
        const [px, py, pz, rx, ry, rz] = track(
          T,
          e
            ? [
                [0, 0, 0, 0, 0, 0, 0],
                [0.3, -0.05, 0.062, -0.06, 0.3, 0.3, -0.42],
                [0.56, -0.052, 0.055, -0.06, 0.27, 0.32, -0.46],
                [0.95, -0.05, 0.06, -0.065, 0.3, 0.3, -0.44],
                [1.0, -0.05, 0.08, -0.06, 0.37, 0.29, -0.42],
                [1.12, -0.05, 0.066, -0.06, 0.32, 0.3, -0.4],
                [1.42, -0.035, 0.05, -0.05, 0.16, 0.2, -0.3],
                [1.5, -0.03, 0.046, -0.04, 0.14, 0.17, -0.34],
                [1.62, -0.03, 0.05, -0.05, 0.15, 0.18, -0.27],
                [2.45, 0, 0, 0, 0, 0, 0],
              ]
            : [
                [0, 0, 0, 0, 0, 0, 0],
                [0.28, -0.05, 0.062, -0.06, 0.3, 0.3, -0.42],
                [0.55, -0.052, 0.055, -0.06, 0.27, 0.32, -0.46],
                [0.94, -0.05, 0.06, -0.065, 0.3, 0.3, -0.44],
                [1.0, -0.05, 0.08, -0.06, 0.37, 0.29, -0.42],
                [1.12, -0.05, 0.064, -0.06, 0.31, 0.3, -0.4],
                [1.17, -0.05, 0.072, -0.06, 0.34, 0.3, -0.4],
                [1.32, -0.04, 0.055, -0.05, 0.24, 0.22, -0.3],
                [1.95, 0, 0, 0, 0, 0, 0],
              ],
        );
        P.x += px;
        P.y += py;
        P.z += pz;
        R.x += rx;
        R.y += ry;
        R.z += rz;
        const mg = grip(
          [-0.004, -0.17, -0.092],
          [0.35, 0.5, -0.79],
          [0.93, -0.3, 0.2],
          [0.75, 0.8, 0.85, 0.9, 1],
          [0.45, 0.1, 0.2],
        );
        const [my, mz, mrx] = track(T, [
          [0.3, 0, 0, 0],
          [0.48, -0.16, 0.02, 0.25],
          [0.58, -0.4, 0.12, 0.5],
          [0.7, -0.4, 0.12, 0.45],
          [0.93, -0.05, 0.012, 0.1],
          [1.0, 0, 0, 0],
        ]);
        part.mag.position.y += my;
        part.mag.position.z += mz;
        part.mag.rotation.x = mrx;
        if (part.rounds) {
          part.rounds.position.y += my;
          part.rounds.position.z += mz;
          part.rounds.rotation.x = mrx;
          part.rounds.visible = false;
        }
        const held: Grip = { ...mg, p: mg.p.clone().add(V(0, my, mz)) };
        if (T < 0.3) {
          Lg = mixGrip(sp.L, held, ease(clamp(T / 0.27, 0, 1)));
        } else if (T < 1.06) Lg = held;
        else if (e) {
          const catchG = grip(
            [-0.028, -0.045, -0.05],
            [0.3, 0.15, -0.94],
            [0.95, 0.1, 0.25],
            [0.5, 0.7, 0.8, 0.85, 1],
            [0.2, 0, 0.1],
          );
          if (T < 1.42) Lg = mixGrip(held, catchG, ease((T - 1.06) / 0.36));
          else if (T < 1.68) {
            Lg = {
              ...catchG,
              p: catchG.p.clone().add(
                V(
                  track(T, [
                    [1.42, -0.02],
                    [1.5, 0.004],
                    [1.68, -0.012],
                  ])[0],
                  0,
                  0,
                ),
              ),
            };
          } else Lg = mixGrip(catchG, sp.L, ease(clamp((T - 1.68) / 0.4, 0, 1)));
        } else {
          const tap = track(T, [
            [1.06, 0],
            [1.12, -0.03],
            [1.18, 0],
          ])[0];
          const h2 = { ...held, p: held.p.clone().add(V(0, tap, 0)) };
          Lg = mixGrip(h2, sp.L, ease(clamp((T - 1.2) / 0.42, 0, 1)));
        }
        back = e && T < 1.5 ? 1 : 0;
      }
      part.bolt.position.z += back * 0.058;
      part.cover.rotation.z = -1.5 * 0;
    }
    if (w === 'sniper') {
      const kb = (o: number, l: number) => {
        part.bolt.rotation.x = -l * 1.15;
        part.bolt.position.x -= o * 0.09;
        part.shroud.position.x -= o * 0.09;
      };
      const bg = grip(
        [0.05, 0.028, 0.262],
        [-0.55, 0.1, -0.83],
        [-0.45, -0.86, 0.2],
        [0.62, 0.75, 0.85, 0.95, 1],
        [0.35, 0.1, 0.3],
      );
      if (s.wstate === 'bolt') {
        const T = u * 1.08;
        const [lift, open] = track(T, [
          [0.17, 0, 0],
          [0.3, 1, 0],
          [0.45, 1, 1],
          [0.52, 1, 1],
          [0.68, 1, 0],
          [0.8, 0, 0],
        ]);
        kb(open, lift);
        const [py, pz, rx, rz, ry] = track(T, [
          [0, 0, 0, 0, 0, 0],
          [0.22, -0.008, 0.015, 0.035, 0.13, 0.04],
          [0.45, -0.014, 0.035, 0.075, 0.16, 0.06],
          [0.68, -0.006, 0.0, 0.02, 0.1, 0.03],
          [0.82, 0, 0.008, 0.0, 0.03, 0],
          [1.08, 0, 0, 0, 0, 0],
        ]);
        P.y += py;
        P.z += pz;
        R.x += rx;
        R.z += rz;
        R.y += ry;
        const hand: Grip = { ...bg, p: bg.p.clone().add(V(-0.008 * lift, 0.03 * lift, open * 0.09)) };
        Rg =
          T < 0.2
            ? mixGrip(sp.R, hand, ease(T / 0.2))
            : T < 0.8
              ? hand
              : mixGrip(hand, sp.R, ease(clamp((T - 0.8) / 0.22, 0, 1)));
      }
      if (s.wstate === 'reload') {
        const T = u * 2.7;
        const [lift, open] = track(T, [
          [0.2, 0, 0],
          [0.34, 1, 0],
          [0.5, 1, 1],
          [2.0, 1, 1],
          [2.18, 1, 0],
          [2.3, 0, 0],
        ]);
        kb(open, lift);
        const [px, py, pz, rx, ry, rz] = track(T, [
          [0, 0, 0, 0, 0, 0, 0],
          [0.45, -0.03, -0.03, -0.04, 0.2, 0.16, -0.2],
          [1.9, -0.034, -0.026, -0.04, 0.21, 0.17, -0.22],
          [2.3, -0.01, 0.0, 0.0, 0.06, 0.05, -0.06],
          [2.7, 0, 0, 0, 0, 0, 0],
        ]);
        P.x += px;
        P.y += py;
        P.z += pz;
        R.x += rx;
        R.y += ry;
        R.z += rz;
        const hand: Grip = { ...bg, p: bg.p.clone().add(V(-0.008 * lift, 0.03 * lift, open * 0.09)) };
        const dy = track(T, [
            [0.96, 0.05],
            [1.08, -0.01],
            [1.2, 0.05],
            [1.32, -0.01],
            [1.44, 0.05],
            [1.56, -0.012],
            [1.7, 0.04],
          ])[0],
          feed = grip(
            [0.022, 0.1, 0.215],
            [-0.62, -0.5, -0.6],
            [-0.5, -0.6, 0.62],
            [0.62, 0.8, 1, 1.1, 1],
            [0.5, 0.2, 0.35],
          ),
          fg: Grip = { ...feed, p: feed.p.clone().add(V(0.35 * dy, dy, 0.3 * dy)) },
          far: Grip = { ...feed, p: V(0.13, -0.17, 0.3) };
        Rg =
          T < 0.2
            ? mixGrip(sp.R, hand, ease(T / 0.2))
            : T < 0.54
              ? hand
              : T < 0.76
                ? mixGrip(hand, far, ease((T - 0.54) / 0.22))
                : T < 1
                  ? mixGrip(far, fg, ease((T - 0.76) / 0.24))
                  : T < 1.66
                    ? fg
                    : T < 1.96
                      ? mixGrip(fg, hand, ease((T - 1.66) / 0.3))
                      : T < 2.32
                        ? hand
                        : mixGrip(hand, sp.R, ease(clamp((T - 2.32) / 0.3, 0, 1)));
        if (T > 0.98 && T < 1.6) {
          part.round.visible = true;
          part.round.position.set(-0.2, 0.05 + dy, 0);
        }
      }
    }
    if (w === 'pistol') {
      const empty = s.slot.ammo === 0 && s.wstate !== 'reload';
      let back = empty && this.cyc > 0.03 ? 1 : this.cyc < 0.075 ? Math.sin((this.cyc / 0.075) * Math.PI) : 0;
      if (s.wstate === 'reload') {
        const e = s.reloadEmpty,
          T = u * (e ? 1.75 : 1.45);
        const [px, py, pz, rx, ry, rz] = track(T, [
          [0, 0, 0, 0, 0, 0, 0],
          [0.18, -0.04, 0.035, 0.0, 0.22, 0.3, -0.4],
          [0.8, -0.042, 0.037, 0.0, 0.24, 0.3, -0.42],
          [0.88, -0.042, 0.055, 0.0, 0.3, 0.3, -0.4],
          [1.05, -0.02, 0.02, 0.0, 0.12, 0.12, -0.12],
          [e ? 1.75 : 1.45, 0, 0, 0, 0, 0, 0],
        ]);
        P.x += px;
        P.y += py;
        P.z += pz;
        R.x += rx;
        R.y += ry;
        R.z += rz;
        const [my, on] = track(T, [
          [0.12, 0, 1],
          [0.3, -0.34, 1],
          [0.31, -0.34, 0],
          [0.5, -0.3, 0],
          [0.51, -0.26, 1],
          [0.8, -0.02, 1],
          [0.86, 0, 1],
        ]);
        part.mag.position.y += my;
        part.mag.position.x += my * -0.12;
        magOn = on;
        const mg = grip(
            [-0.006, -0.075, 0.03],
            [0.4, 0.35, -0.85],
            [0.8, 0.55, 0.2],
            [0.8, 0.85, 0.9, 0.95, 1],
            [0.45, 0.1, 0.2],
          ),
          held: Grip = { ...mg, p: mg.p.clone().add(V(0, my, my * -0.12)) },
          off: Grip = { ...mg, p: V(-0.09, -0.3, 0.1) };
        Lg =
          T < 0.3
            ? mixGrip(sp.L, off, ease(T / 0.3))
            : T < 0.52
              ? mixGrip(off, held, ease((T - 0.3) / 0.22))
              : T < 0.9
                ? held
                : mixGrip(held, sp.L, ease(clamp((T - 0.9) / 0.3, 0, 1)));
        back = e && T < 1.08 ? 1 : 0;
      }
      part.slide.position.x -= back * 0.036;
      part.mag.visible = magOn > 0.5;
    }
    if (sp.play) {
      const h = animate({ play: sp.play, s, u, cyc: this.cyc, part, home, mid: g.mid, P, R, L: Lg, Rg });
      Lg = h.L;
      Rg = h.R;
    } else if (part.trigger) {
      this.fire = lerp(this.fire, this.cyc < 0.09 ? 1 : 0, 1 - Math.exp(-50 * dt));
      part.trigger.rotation[sp.turn ? 'z' : 'x'] = (sp.turn ? -1 : -1) * this.fire * 0.3;
    }
    // Assemble. The whole rig is shrunk toward the eye so it never clips walls, and widened to its own lens.
    g.root.position.copy(P);
    g.root.rotation.set(R.x, R.y, R.z, 'YXZ');
    g.root.updateMatrix();
    const M = g.root.matrix
      .clone()
      .multiply(new THREE.Matrix4().makeTranslation(-sp.origin[0], -sp.origin[1], -sp.origin[2]));
    const rg = moveGrip(Rg, M),
      lg = moveGrip(Lg, M);
    const fovVm = lerp(52, sp.fov ?? (w === 'rifle' ? 40 : 46), ads),
      k = Math.tan((f.fovCam * Math.PI) / 360) / Math.tan((fovVm * Math.PI) / 360),
      Z = DEPTH;
    this.rig.scale.set(1, 1, 1);
    this.rig.updateMatrixWorld(true);
    this.arms.object.updateMatrixWorld(true);
    const up = -0.02 * hip;
    const back = s.def.hold === 'short' ? 0.16 : 0;
    this.arms.solve('R', rg, V(0.2 + back * 0.4, -0.27 + up - back * 0.35, 0.1 + back), V(0.75, -0.75, 0.05));
    this.arms.solve('L', lg, V(-0.17 - back * 0.4, -0.27 + up - back * 0.35, 0.02 + back), V(-0.7, -0.8, 0.1));
    this.root.scale.set(k * Z, k * Z, Z);
    L = 0;
    void L;
    {
      const c = V(sp.sight[0], sp.sight[1], sp.sight[2] + 0.02).applyMatrix4(M);
      this.hole.value.set(
        (c.x / -c.z) * k,
        (c.y / -c.z) * k,
        w === 'rifle' || sp.hole ? (sp.hole ?? 0.166) * k * clamp((f.ads - (sp.wide ? 0.3 : 0.72)) / 0.28, 0, 1) : 0,
      );
    }
    const pn = sp.pane ?? [9, 9, 9, 0];
    this.pane.value.set(pn[0] * k, pn[1] * k, pn[2] * k, pn[3]);
    this.muzzle.set(...(sp.muzzle as [number, number, number])).applyMatrix4(M);
    this.eject.set(...(sp.eject as [number, number, number])).applyMatrix4(M);
    this.flash.position.copy(this.muzzle);
    this.flash.position.z -= 0.03;
    this.flash.scale.setScalar(this.flashS * lerp(1, 0.46, f.ads)); // smaller through the sight, so the target stays in view
    this.flash.visible = this.flashT < 0.034 && !this.hide;
    this.rig.visible = !this.hide;
  }
  /** Where the ejection port would be if the gun were not drawn close up: same spot on screen, true distance. */
  port() {
    return this.eject.clone().divideScalar(DEPTH).applyMatrix4(this.root.matrixWorld);
  }
  /** Rig space → world, for tracers and shells. */
  world(p: THREE.Vector3) {
    return p.clone().applyMatrix4(this.root.matrixWorld);
  }
}
