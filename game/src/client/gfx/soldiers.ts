import * as THREE from 'three/webgpu';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { BASE, type Assets } from './assets';
import { LitMaterial } from './lighting';
import { S, type N } from './tsl';
import { LAYER } from './level';
import { Gait, newPose } from './gait';
import { Ragdoll, J } from './ragdoll';
import { SPEC } from './viewmodel';
import type { Soldier } from '../../sim/soldier';
import type { WeaponId } from '../../sim/weapons';
import type { Collision } from '../../sim/collision';
import type { V3 } from '../../sim/math';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  Q = () => new THREE.Quaternion(),
  X = V(1),
  Y = V(0, 1),
  Z = V(0, 0, 1),
  sat = (x: number) => Math.min(1, Math.max(0, x)),
  ease = (t: number) => t * t * (3 - 2 * t),
  damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const ax = (a: THREE.Vector3, r: number) => Q().setFromAxisAngle(a, r);
const MAIN = [
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'LeftToeBase',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
  'RightToeBase',
] as const;
type B = (typeof MAIN)[number];
const PAR: Partial<Record<B, B>> = {
  Spine: 'Hips',
  Spine1: 'Spine',
  Spine2: 'Spine1',
  Neck: 'Spine2',
  Head: 'Neck',
  LeftShoulder: 'Spine2',
  LeftArm: 'LeftShoulder',
  LeftForeArm: 'LeftArm',
  LeftHand: 'LeftForeArm',
  RightShoulder: 'Spine2',
  RightArm: 'RightShoulder',
  RightForeArm: 'RightArm',
  RightHand: 'RightForeArm',
  LeftUpLeg: 'Hips',
  LeftLeg: 'LeftUpLeg',
  LeftFoot: 'LeftLeg',
  LeftToeBase: 'LeftFoot',
  RightUpLeg: 'Hips',
  RightLeg: 'RightUpLeg',
  RightFoot: 'RightLeg',
  RightToeBase: 'RightFoot',
};
interface Bone {
  o: THREE.Object3D;
  p: THREE.Vector3;
  q: THREE.Quaternion;
  pq: THREE.Quaternion;
  D: THREE.Quaternion;
  P: THREE.Vector3;
  off: THREE.Vector3;
}
const basis = (d: THREE.Vector3, up: THREE.Vector3) => {
  const x = d.clone().normalize(),
    z = x.clone().cross(up).normalize(),
    y = z.clone().cross(x);
  return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
};
const muls = (...q: THREE.Quaternion[]) => q.reduce((a, b) => a.multiply(b), Q());
export interface SoldierFrame {
  dt: number;
  time: number;
  pos: V3;
  yaw: number;
  pitch: number;
  near: boolean;
}
const DARK = new THREE.Vector4();
/** A line of light along the edge of whatever you can see of a soldier, in a colour each one carries. Walls hide it like anything else. */
function edge(m: LitMaterial) {
  const { uniform, normalView, positionViewDirection, dot, clamp, pow, vec3, positionView, smoothstep } = S,
    c: N = uniform(new THREE.Vector4()).onObjectUpdate(
      (f: { object: THREE.Object3D }) => (f.object.userData.rim as THREE.Vector4 | undefined) ?? DARK,
    ),
    f = pow(clamp(dot(normalView, positionViewDirection), 0, 1).oneMinus(), 2.6),
    // Broader with distance, where a thin line would be lost.
    far = smoothstep(9, 45, positionView.z.negate()),
    // A team-mate at your shoulder needs no help, and a wide glow there looks like a ghost.
    near = smoothstep(1.2, 6.5, positionView.z.negate()).mul(0.72).add(0.28);
  m.emissiveNode = vec3(c.xyz)
    .mul(c.w)
    .mul(f.mul(far.mul(0.9).add(1.15)).add(far.mul(0.13)).add(0.02))
    .mul(near)
    .mul(LitMaterial.fill);
}
export class SoldierView {
  root = new THREE.Group();
  /** Colour of the edge, and how strong. */
  rim = new THREE.Vector4();
  private b = {} as Record<B, Bone>;
  private inv = new THREE.Matrix4();
  private phase = Math.random();
  private pose = newPose();
  private vl = 0;
  private vf = 0;
  private run = 0;
  private ads = 0;
  private air = 0;
  private slide = 0;
  private crouch = 0;
  private kick = 0;
  private flinch = 0;
  private flinchDir = V();
  private flinchHead = 0;
  private flinchTwist = 0;
  private flinchLeg = 0;
  private flinchT = 9;
  private leanF = 0;
  private leanS = 0;
  doll: Ragdoll | null = null;
  guns = {} as Record<WeaponId, THREE.Group>;
  private cur: WeaponId | null = null;
  muzzle = V();
  private mag: Partial<Record<WeaponId, THREE.Object3D>> = {};
  /** The rocket sticking out of the front of its launcher. */
  private nose: Partial<Record<WeaponId, THREE.Object3D>> = {};
  private gunP = V();
  private gunQ = Q();
  dead = 0;
  private pitchS = 0;
  private floorL = 0;
  private floorR = 0;
  constructor(
    model: THREE.Object3D,
    private gait: Gait,
    guns: Record<WeaponId, THREE.Object3D>,
  ) {
    this.root.add(model);
    model.updateMatrixWorld(true);
    for (const n of MAIN) {
      let o: THREE.Object3D | null = null;
      model.traverse((x) => {
        if (!o && new RegExp(`^mixamorig:?${n}_`).test(x.name)) o = x;
      });
      if (!o) throw new Error('soldier rig: missing ' + n);
      const O = o as THREE.Object3D;
      this.b[n] = {
        o: O,
        p: O.getWorldPosition(V()),
        q: O.getWorldQuaternion(Q()),
        pq: O.parent!.getWorldQuaternion(Q()),
        D: Q(),
        P: V(),
        off: V(),
      };
    }
    for (const n of MAIN) {
      const p = PAR[n];
      if (p) this.b[n].off.copy(this.b[n].p).sub(this.b[p].p);
    }
    this.inv.copy(this.b.Hips.o.parent!.matrixWorld).invert();
    // Hands close around the grip once; they never need to open at this distance.
    for (const s of ['Left', 'Right'] as const) {
      const d = s === 'Left' ? X.clone() : X.clone().negate(),
        c = d.clone().cross(V(0, -1, 0));
      model.traverse((o) => {
        const m = new RegExp(`^mixamorig:?${s}Hand(Thumb|Index|Middle|Ring|Pinky)([123])_`).exec(o.name);
        if (!m) return;
        const wq = o.getWorldQuaternion(Q()),
          pq = o.parent!.getWorldQuaternion(Q()),
          th = m[1] === 'Thumb';
        o.userData.set = pq
          .clone()
          .invert()
          .multiply(
            ax(
              th ? Y.clone().multiplyScalar(s === 'Left' ? -1 : 1) : c,
              th ? (m[2] === '1' ? -0.1 : 0.5) : m[1] === 'Index' && s === 'Right' ? 0.8 : [1, 1.25, 0.8][+m[2] - 1],
            ),
          )
          .multiply(wq);
      });
      model.traverse((o) => {
        if (o.userData.set) {
          o.quaternion.copy(o.userData.set);
          delete o.userData.set;
        }
      });
    }
    for (const k in guns) {
      const w = k as WeaponId,
        sp = SPEC[w],
        g = new THREE.Group(),
        t = new THREE.Group(),
        src = guns[w].clone(true);
      t.rotation.y = sp.turn;
      t.add(src);
      t.position.set(-sp.origin[0], -sp.origin[1], -sp.origin[2]);
      g.add(t);
      g.visible = false;
      this.root.add(g);
      this.guns[w] = g;
      src.traverse((o) => {
        if (o.name === 'mag') this.mag[w] = o;
        if (o.name === 'round' && w === 'rocket') this.nose[w] = o;
      });
    }
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        m.layers.enable(LAYER.DYNAMIC);
        if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
          m.frustumCulled = false;
          m.userData.rim = this.rim;
        }
      }
    });
  }
  shot(w: WeaponId) {
    const k = SPEC[w].kick;
    this.kick = w === 'sniper' ? 1.6 : SPEC[w].play ? THREE.MathUtils.clamp(k.up * 9 + k.z * 11, 0.7, 2.2) : 1;
  }
  /** Rocks the body away from the round: hard hits fold it, head hits snap the head back, limb hits drop that side. */
  hit(dir: V3, dmg = 30, part = 'torso') {
    this.flinch = Math.min(1.7, this.flinch * 0.5 + 0.8 + dmg / 45);
    this.flinchHead = part === 'head' ? 1 : 0.35;
    this.flinchTwist = (Math.random() < 0.5 ? -1 : 1) * (part === 'limb' ? 1.5 : 0.7);
    this.flinchLeg = part === 'limb' ? 1 : 0;
    this.flinchT = 0;
    const c = Math.cos(-this.root.rotation.y),
      s = Math.sin(-this.root.rotation.y);
    this.flinchDir.set(dir.x * c + dir.z * s, 0, -dir.x * s + dir.z * c);
  }
  spawn() {
    this.doll = null;
    this.dead = 0;
    this.vl = this.vf = 0;
    this.air = this.slide = this.crouch = 0;
  }
  private fk(n: B) {
    const b = this.b[n],
      p = PAR[n]!;
    b.P.copy(b.off).applyQuaternion(this.b[p].D).add(this.b[p].P);
  }
  private limb(a: B, m: B, e: B, target: THREE.Vector3, pole: THREE.Vector3, bendBind: THREE.Vector3) {
    const A = this.b[a],
      M = this.b[m],
      E = this.b[e];
    this.fk(a);
    const l1 = M.off.length(),
      l2 = E.off.length(),
      to = target.clone().sub(A.P),
      L = THREE.MathUtils.clamp(to.length(), 0.08, (l1 + l2) * 0.9985),
      d = to.normalize(),
      ang = Math.acos(THREE.MathUtils.clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1)),
      pd = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const el = A.P.clone()
        .addScaledVector(d, Math.cos(ang) * l1)
        .addScaledVector(pd, Math.sin(ang) * l1),
      wr = A.P.clone().addScaledVector(d, L);
    this.segments(a, m, e, A.P, el, wr, pd, bendBind);
  }
  private segments(
    a: B,
    m: B,
    e: B,
    P0: THREE.Vector3,
    P1: THREE.Vector3,
    P2: THREE.Vector3,
    bend: THREE.Vector3,
    bendBind: THREE.Vector3,
  ) {
    const M = this.b[m],
      E = this.b[e];
    this.b[a].D.copy(basis(P1.clone().sub(P0), bend)).multiply(basis(M.off, bendBind).invert());
    M.D.copy(basis(P2.clone().sub(P1), bend)).multiply(basis(E.off, bendBind).invert());
    M.P.copy(P1);
    E.P.copy(P2);
  }
  private write() {
    const h = this.b.Hips;
    h.o.position.copy(h.P).applyMatrix4(this.inv);
    for (const n of MAIN) {
      const b = this.b[n],
        p = PAR[n];
      const pw = p ? this.b[p].D.clone().multiply(this.b[p].q) : b.pq.clone();
      b.o.quaternion.copy(pw.invert()).multiply(b.D).multiply(b.q);
    }
  }
  update(s: Soldier, f: SoldierFrame) {
    const w = s.def.id,
      dt = f.dt;
    if (w !== this.cur) {
      for (const k in this.guns) this.guns[k as WeaponId].visible = k === w;
      this.cur = w;
    }
    if (this.doll) return this.updateDoll(f);
    const b = this.b,
      yaw = f.yaw,
      sy = Math.sin(yaw),
      cy = Math.cos(yaw);
    this.root.position.set(f.pos.x, f.pos.y, f.pos.z);
    this.root.rotation.set(0, yaw + Math.PI, 0);
    const fw = -s.vel.x * sy - s.vel.z * cy,
      lf = -(s.vel.x * cy - s.vel.z * sy);
    const pl = this.vl,
      pf = this.vf;
    this.vl = damp(this.vl, lf, 13, dt);
    this.vf = damp(this.vf, fw, 13, dt);
    if (dt > 0) {
      this.leanF = damp(this.leanF, THREE.MathUtils.clamp(((this.vf - pf) / dt) * 0.012, -0.14, 0.16), 8, dt);
      this.leanS = damp(this.leanS, THREE.MathUtils.clamp(((this.vl - pl) / dt) * 0.01, -0.13, 0.13), 8, dt);
    }
    const sp = Math.hypot(this.vl, this.vf),
      runW = sat((sp - 1.8) / 1.8);
    this.run = damp(this.run, s.sprintT, 12, dt);
    this.ads = damp(this.ads, s.ads, 18, dt);
    this.air = damp(this.air, s.grounded || s.mantle ? 0 : 1, 12, dt);
    this.slide = damp(this.slide, s.sliding > 0 ? 1 : 0, 12, dt);
    this.crouch = damp(this.crouch, s.crouch * (1 - this.slide), 16, dt);
    this.kick = damp(this.kick, 0, 14, dt);
    // Struck at once, held for a beat, then the body catches itself.
    this.flinchT += dt;
    this.flinch = damp(this.flinch, 0, this.flinchT < 0.07 ? 1.5 : 7.5, dt);
    this.pitchS = damp(this.pitchS, f.pitch, 30, dt);
    if (s.grounded && s.sliding <= 0) this.phase = (this.phase + dt / this.gait.period(sp, runW)) % 1;
    const g = this.gait.sample(this.phase, f.time + s.id * 1.7, this.vl, this.vf, this.pose),
      cr = this.crouch,
      sl = this.slide,
      air = this.air,
      pitch = this.pitchS,
      still = 1 - sat(sp / 1.2);
    // Legs: captured footfalls, reshaped for crouch, slide and jumps.
    const hip = g.hip;
    hip.y -= cr * 0.4 + sl * 0.56;
    hip.z -= cr * 0.08 + sl * 0.12;
    const feet = g.foot,
      knees = g.knee;
    if (cr > 0.01) {
      feet[0].z += cr * still * 0.2;
      feet[1].z -= cr * still * 0.3;
      feet[1].y += cr * still * 0.07;
      feet[0].x += 0.04 * cr;
      feet[1].x -= 0.05 * cr;
      knees[0].x += 0.25 * cr;
      knees[1].x -= 0.3 * cr;
    }
    if (sl > 0.01) {
      feet[0].lerp(V(0.1, 0.1, 0.72), sl);
      feet[1].lerp(V(-0.12, 0.1, 0.3), sl);
      knees[0].lerp(V(0.1, 1, 0.3), sl);
      knees[1].lerp(V(-0.6, 0.8, 0.2), sl);
    }
    if (air > 0.01) {
      feet[0].lerp(V(0.11, 0.3, 0.12), air);
      feet[1].lerp(V(-0.11, 0.2, -0.24), air);
    }
    if (f.near && s.grounded && sl < 0.5) {
      this.floorL = damp(this.floorL, this.floor(feet[0], f, sy, cy), 18, dt);
      this.floorR = damp(this.floorR, this.floor(feet[1], f, sy, cy), 18, dt);
    } else {
      this.floorL = damp(this.floorL, 0, 10, dt);
      this.floorR = damp(this.floorR, 0, 10, dt);
    }
    feet[0].y += this.floorL;
    feet[1].y += this.floorR;
    hip.y += Math.min(this.floorL, this.floorR, 0);
    b.Hips.P.copy(hip);
    b.Hips.D.copy(g.hipR)
      .slerp(ax(Y, -0.25), 0.35 * still)
      .premultiply(muls(ax(Z, -this.leanS * 0.5), ax(X, this.leanF * 0.5 - sl * 0.5 + cr * 0.12)));
    // Torso: rifle stance bladed to the right, bent into the aim.
    const hold = s.def.hold,
      short = hold === 'short',
      bl = short ? -0.12 : hold === 'shoulder' ? -0.4 : -0.52,
      stance = Q().slerp(g.chest, 0.5);
    const aimT = muls(
      ax(Z, -this.leanS),
      ax(X, -pitch * 0.72 + this.leanF + 0.1 + this.run * 0.2 + cr * 0.1 - sl * 0.1),
      ax(Y, bl * (1 - this.run * 0.6)),
      ax(X, -this.kick * 0.045),
    );
    const away = V(this.flinchDir.z, 0, -this.flinchDir.x).normalize();
    if (this.flinch > 0.01) {
      aimT.premultiply(ax(away, this.flinch * 0.3));
      aimT.premultiply(ax(Y, this.flinch * 0.16 * this.flinchTwist));
      b.Hips.P.y -= this.flinch * (0.06 + 0.09 * this.flinchLeg);
      b.Hips.P.x += this.flinchDir.x * this.flinch * 0.07;
      b.Hips.P.z += this.flinchDir.z * this.flinch * 0.07;
    }
    const chest = aimT.multiply(Q().slerp(stance, 0.55));
    b.Spine2.D.copy(chest);
    b.Spine.D.copy(b.Hips.D).slerp(chest, 0.3);
    b.Spine1.D.copy(b.Hips.D).slerp(chest, 0.68);
    const look = muls(
      ax(X, -pitch * 0.95 + 0.04),
      ax(Z, 0.16 * (1 - this.run) * (short || hold === 'shoulder' ? 0.2 : 1)),
    );
    if (this.flinch > 0.01) look.premultiply(ax(away, this.flinch * 0.6 * this.flinchHead));
    b.Head.D.copy(look);
    b.Neck.D.copy(chest).slerp(look, 0.55);
    for (const n of ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftUpLeg', 'RightUpLeg'] as B[]) this.fk(n);
    b.LeftShoulder.D.copy(chest).multiply(ax(Y, -0.18));
    b.RightShoulder.D.copy(chest).multiply(ax(Z, 0.1));
    this.fk('LeftShoulder');
    this.fk('RightShoulder');
    this.fk('RightArm');
    this.fk('LeftArm');
    (['Left', 'Right'] as const).forEach((S, i) => {
      const up = `${S}UpLeg` as B,
        lo = `${S}Leg` as B,
        ft = `${S}Foot` as B,
        toe = `${S}ToeBase` as B;
      this.limb(up, lo, ft, feet[i], knees[i], Z);
      b[ft].D.copy(g.rot[i]).slerp(Q(), 0.15 + sl * 0.6);
      if (air > 0.01) b[ft].D.multiply(ax(X, 0.5 * air));
      b[toe].D.copy(b[ft].D);
    });
    // Weapon: stock in the shoulder, sights on the eye line.
    const S2 = SPEC[w],
      aimQ = muls(ax(X, -pitch), ax(Y, Math.PI)),
      eye = b.Head.P.clone().add(V(0, 0.075, 0.1).applyQuaternion(look)),
      F = Z.clone().applyQuaternion(ax(X, -pitch)),
      U = Y.clone().applyQuaternion(ax(X, -pitch));
    const sightY = S2.sight[1] - S2.origin[1];
    const at = eye
      .clone()
      .addScaledVector(U, -sightY - (1 - this.ads) * 0.055)
      .addScaledVector(F, short ? 0.5 : S2.butt ? S2.butt - 0.11 : w === 'sniper' ? 0.19 : 0.16)
      .addScaledVector(X, -0.045 - (short ? -0.03 : hold === 'shoulder' ? 0.075 : 0.02));
    const q = aimQ.clone();
    {
      const r = ease(this.run);
      if (r > 0.01) {
        at.lerp(
          b.Spine2.P.clone().add(
            V(-0.12, short ? -0.02 : hold === 'shoulder' ? 0.02 : -0.12, 0.3).applyQuaternion(ax(Y, bl * 0.3)),
          ),
          r,
        );
        q.slerp(
          muls(
            ax(X, short ? 0.9 : hold === 'shoulder' ? 0.2 : 0.45),
            ax(Y, Math.PI + (short ? 0.1 : hold === 'shoulder' ? 0.5 : 0.95)),
            ax(Z, 0.3),
          ),
          r,
        );
      }
    }
    at.addScaledVector(F, -this.kick * 0.035);
    q.premultiply(ax(X, -this.kick * 0.05));
    if (this.flinch > 0.01) {
      // The rifle is knocked off line with the shoulder behind it.
      at.addScaledVector(this.flinchDir, this.flinch * 0.05).addScaledVector(Y, -this.flinch * 0.035);
      q.premultiply(ax(X, this.flinch * 0.2)).premultiply(ax(Y, this.flinch * 0.2 * this.flinchTwist));
    }
    let lOff = 0,
      magV = true;
    if (s.wstate === 'reload' && s.wdur > 0) {
      const u = s.wt / s.wdur,
        k = ease(sat(u * 6)) * ease(sat((1 - u) * 5));
      q.premultiply(ax(X, -0.32 * k)).multiply(ax(Z, -0.5 * k));
      at.addScaledVector(U, -0.05 * k);
      lOff = w === 'sniper' || w === 'iron' ? 0 : ease(sat((u - 0.1) * 6)) * ease(sat((0.62 - u) * 5));
      magV = !(u > 0.24 && u < 0.4) || w === 'sniper';
    }
    if (s.wstate === 'raise' || s.wstate === 'lower') {
      const u = s.wdur ? s.wt / s.wdur : 1,
        k = s.wstate === 'raise' ? 1 - ease(u) : ease(u);
      at.addScaledVector(Y, -0.28 * k);
      q.premultiply(ax(X, 0.7 * k));
    }
    if (s.wstate === 'melee') {
      const k = Math.sin(sat(s.wt / 0.45) * Math.PI);
      at.addScaledVector(F, 0.22 * k);
      q.multiply(ax(Y, -0.9 * k));
    }
    if (this.mag[w]) this.mag[w]!.visible = magV;
    if (this.nose[w]) this.nose[w]!.visible = s.slot.ammo > 0;
    this.gunP.copy(at);
    this.gunQ.copy(q);
    const G = this.guns[w];
    G.position.copy(at);
    G.quaternion.copy(q);
    const o = V(...(S2.origin as [number, number, number])),
      wp = (p: THREE.Vector3) => p.clone().sub(o).applyQuaternion(q).add(at),
      wd = (p: THREE.Vector3) => p.clone().applyQuaternion(q);
    this.muzzle
      .set(...(S2.muzzle as [number, number, number]))
      .sub(o)
      .applyQuaternion(q)
      .add(at);
    const hand = S2.play?.turn,
      bolt =
        (w === 'sniper' || w === 'iron' || (hand && s.wstate === 'bolt')) &&
        (s.wstate === 'bolt' || s.wstate === 'reload')
          ? Math.sin(sat(s.wt / Math.max(0.1, s.wdur)) * Math.PI)
          : 0,
      rp = wp(S2.R.p);
    if (bolt)
      rp.lerp(wp(hand ? V(hand.knob[0] + 0.02, hand.knob[1] + 0.01, hand.knob[2] + 0.04) : V(0.06, 0.03, 0.3)), bolt);
    this.hand('Right', rp, wd(S2.R.d), wd(S2.R.n), V(-0.8, -0.7, -0.15));
    const left = S2.brace || S2.L,
      lp = wp(left.p);
    if (lOff > 0) lp.lerp(b.Hips.P.clone().add(V(0.2, 0.1, 0.16)), lOff);
    this.hand('Left', lp, wd(left.d), wd(left.n), V(0.55, -1, 0.1));
    this.write();
  }
  /** Height of the ground under a foot, relative to the soldier's own feet. */
  probe: ((x: number, y: number, z: number) => number) | null = null;
  private floor(p: THREE.Vector3, f: SoldierFrame, sy: number, cy: number) {
    if (!this.probe) return 0;
    const x = f.pos.x - p.x * cy - p.z * sy,
      z = f.pos.z + p.x * sy - p.z * cy,
      h = this.probe(x, f.pos.y + 0.5, z);
    return THREE.MathUtils.clamp(h - f.pos.y, -0.34, 0.36);
  }
  private hand(S: 'Left' | 'Right', p: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, pole: THREE.Vector3) {
    const N = n.clone().addScaledVector(d, -n.dot(d)).normalize(),
      bd = X.clone().multiplyScalar(S === 'Left' ? 1 : -1),
      wrist = p.clone().addScaledVector(d, -0.095).addScaledVector(N, -0.028),
      h = `${S}Hand` as B,
      fa = `${S}ForeArm` as B;
    this.limb(`${S}Arm` as B, fa, h, wrist, pole, V(0, -0.35, -1));
    this.b[h].D.copy(basis(d, N)).multiply(basis(bd, V(0, -1, 0)).invert());
    const Df = this.b[fa].D,
      ax0 = this.b[h].off.clone().applyQuaternion(Df).normalize(),
      nn = V(0, -1, 0).applyQuaternion(Df),
      sw = Q().setFromUnitVectors(bd.clone().applyQuaternion(Df), d);
    nn.applyQuaternion(sw);
    const a = Math.atan2(nn.clone().cross(N).dot(d), nn.dot(N));
    Df.premultiply(ax(ax0, a * 0.5));
  }
  /** Turns the current pose into a falling body. */
  die(s: Soldier, hit: V3, dir: V3, force: number, col: Collision) {
    this.root.updateMatrixWorld(true);
    const m = this.root.matrixWorld,
      w = (n: B) => this.b[n].P.clone().applyMatrix4(m),
      top = this.b.Head.P.clone()
        .add(V(0, 0.13, 0.03).applyQuaternion(this.b.Head.D))
        .applyMatrix4(m);
    const j = [
      top,
      w('Neck'),
      w('Spine2'),
      w('Hips'),
      w('LeftArm'),
      w('RightArm'),
      w('LeftForeArm'),
      w('RightForeArm'),
      w('LeftHand'),
      w('RightHand'),
      w('LeftUpLeg'),
      w('RightUpLeg'),
      w('LeftLeg'),
      w('RightLeg'),
      w('LeftFoot'),
      w('RightFoot'),
    ];
    this.doll = new Ragdoll(j, s.vel, hit, dir, force, col);
    this.dead = 0;
    const g = this.guns[s.def.id];
    g.updateMatrixWorld(true);
    const gm = g.matrixWorld.clone();
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.root.updateMatrixWorld(true);
    gm.decompose(g.position, g.quaternion, g.scale);
    this.drop = {
      v: V(s.vel.x * 0.7 + dir.x * 0.8, 1.1, s.vel.z * 0.7 + dir.z * 0.8),
      w: V(Math.random() * 4 - 2, Math.random() * 5 - 2.5, Math.random() * 6 - 3),
      rest: false,
      col,
    };
  }
  private drop: { v: THREE.Vector3; w: THREE.Vector3; rest: boolean; col: Collision } | null = null;
  private updateDoll(f: SoldierFrame) {
    const R = this.doll!,
      d = this.drop!,
      g = this.guns[this.cur!];
    this.dead += f.dt;
    if (R.asleep && d.rest) return;
    R.update(f.dt);
    const v = (i: number) => V(R.p[i * 3], R.p[i * 3 + 1], R.p[i * 3 + 2]),
      b = this.b;
    const neck = v(J.neck),
      hips = v(J.hips),
      hl = v(J.hpL),
      hr = v(J.hpR),
      sl = v(J.shL),
      sr = v(J.shR),
      hf = (u: THREE.Vector3, l: THREE.Vector3) => {
        const y = u.clone().normalize(),
          x = l.clone().addScaledVector(y, -l.dot(y)).normalize();
        return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
      };
    const hd = hf(v(J.chest).sub(hips), hl.clone().sub(hr)),
      cd = hf(
        neck.clone().sub(v(J.chest)).multiplyScalar(0.6).add(neck.clone().sub(hips).multiplyScalar(0.4)),
        sl.clone().sub(sr),
      );
    b.Hips.P.copy(hips);
    b.Hips.D.copy(hd);
    b.Spine2.D.copy(cd);
    b.Spine.D.copy(hd).slerp(cd, 0.3);
    b.Spine1.D.copy(hd).slerp(cd, 0.7);
    const top = v(J.head),
      nk = top.clone().sub(neck),
      hq = hf(nk, sl.clone().sub(sr));
    b.Head.D.copy(cd).slerp(hq, 0.8);
    b.Neck.D.copy(cd).slerp(hq, 0.45);
    for (const n of ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] as B[]) this.fk(n);
    b.LeftShoulder.D.copy(cd);
    b.RightShoulder.D.copy(cd);
    this.fk('LeftShoulder');
    this.fk('RightShoulder');
    const seg = (S: 'Left' | 'Right', arm: boolean, A: number, M: number, E: number) => {
      const n = (arm ? [S + 'Arm', S + 'ForeArm', S + 'Hand'] : [S + 'UpLeg', S + 'Leg', S + 'Foot']) as B[];
      this.fk(n[0]);
      const P0 = b[n[0]].P.clone(),
        P1 = v(M),
        P2 = v(E),
        mid = v(A).lerp(P2, 0.5),
        fr = Z.clone().applyQuaternion(arm ? cd : hd),
        bend = P1.clone()
          .sub(mid)
          .addScaledVector(fr, arm ? -0.05 : 0.05);
      this.segments(n[0], n[1], n[2], P0, P1, P2, bend.normalize(), arm ? V(0, -0.35, -1) : Z);
      b[n[2]].D.copy(b[n[1]].D);
      if (!arm) {
        b[n[2]].D.multiply(ax(X, 0.55));
        b[(S + 'ToeBase') as B].D.copy(b[n[2]].D);
      }
      this.fk(n[1]);
      this.fk(n[2]);
    };
    seg('Left', true, J.shL, J.elL, J.haL);
    seg('Right', true, J.shR, J.elR, J.haR);
    seg('Left', false, J.hpL, J.knL, J.ftL);
    seg('Right', false, J.hpR, J.knR, J.ftR);
    this.write();
    if (!d.rest) {
      const dt = Math.min(f.dt, 0.04),
        step = d.v.clone().multiplyScalar(dt),
        L = step.length();
      d.v.y -= 9.81 * dt;
      const c = d.col.cast(
        g.position,
        L > 1e-6 ? { x: step.x / L, y: step.y / L, z: step.z / L } : { x: 0, y: -1, z: 0 },
        L + 0.06,
        false,
      );
      if (c) {
        const n = V(c.n.x, c.n.y, c.n.z),
          vn = d.v.dot(n);
        if (vn < 0) d.v.addScaledVector(n, -1.25 * vn);
        d.v.multiplyScalar(0.55);
        d.w.multiplyScalar(0.5);
        if (n.y > 0.5) {
          const side = X.clone().applyQuaternion(g.quaternion),
            t = Q().setFromUnitVectors(side, n.clone().multiplyScalar(Math.sign(side.dot(n)) || 1));
          g.quaternion.premultiply(Q().slerp(t, 0.45));
          if (d.v.length() < 0.35 && Math.abs(side.dot(n)) > 0.97) {
            d.rest = true;
            g.position.y = c.p.y + 0.035;
          }
        }
      } else g.position.add(step);
      const wl = d.w.length();
      if (wl > 0.01) g.quaternion.premultiply(ax(d.w.clone().normalize(), wl * dt));
      if (this.dead > 5) d.rest = true;
    }
  }
}
/** Loads both factions' uniforms once and hands out animated copies. */
export class SoldierFactory {
  private models: THREE.Object3D[] = [];
  private guns = {} as Record<WeaponId, THREE.Object3D>;
  private gait!: Gait;
  async load(A: Assets) {
    const conv = new Map<THREE.Material, LitMaterial>(),
      lit = (src: THREE.MeshStandardMaterial) => {
        let d = conv.get(src);
        if (!d) {
          conv.set(src, (d = LitMaterial.from(src)));
          d.probeOffset = 0.15;
          d.lift = 0.22;
        }
        return d;
      };
    const W = Object.keys(SPEC) as WeaponId[];
    const [a, b, m, ...g] = await Promise.all([
      A.model('soldier_a'),
      A.model('soldier_b'),
      fetch(BASE + 'assets/moves.json').then((r) => {
        if (!r.ok) throw new Error('Could not load moves.json');
        return r.json();
      }),
      ...W.flatMap((w) => [A.model(SPEC[w].model), A.model(SPEC[w].model + '_lod')]),
    ]);
    this.gait = new Gait(m);
    for (const s of [a, b]) {
      s.scene.traverse((o) => {
        const x = o as THREE.Mesh;
        if (x.isMesh) edge((x.material = lit(x.material as THREE.MeshStandardMaterial)));
      });
      this.models.push(s.scene);
    }
    W.forEach((w, i) => {
      const hi = g[i * 2].scene,
        lo = g[i * 2 + 1].scene,
        mats = new Map<string, THREE.Material>();
      hi.traverse((o) => {
        const x = o as THREE.Mesh;
        // The first-person view may have added parts of its own by now; those are named and stay with it.
        if (x.isMesh && x.name !== 'bore') {
          const mm = x.material as THREE.Material;
          // Never the first-person material itself: that one wears the player's paint.
          const c = lit(mm as THREE.MeshStandardMaterial);
          if (mm instanceof LitMaterial) c.maskNode = mm.maskNode;
          mats.set(mm.name, c);
        }
      });
      lo.traverse((o) => {
        const x = o as THREE.Mesh;
        if (x.isMesh) x.material = mats.get((x.material as THREE.Material).name) || x.material;
        if ((o.name === 'round' || o.name === 'rounds') && w !== 'rocket') o.visible = false;
        if (w === 'pistol' && o.name === 'mag') o.position.x += 0.0925;
      });
      this.guns[w] = lo;
    });
  }
  make(team: number) {
    return new SoldierView(SkeletonUtils.clone(this.models[team]), this.gait, this.guns);
  }
}
