import * as THREE from 'three/webgpu';
type Side = 'L' | 'R';
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Where a hand goes: palm centre, finger direction, palm normal, and how closed it is. */
export interface Grip {
  p: THREE.Vector3;
  d: THREE.Vector3;
  n: THREE.Vector3;
  curl: number[];
  thumb: number[];
}
/** curl = [index, middle, ring, pinky, tip bias]; thumb = [oppose, flex, tip] in radians. */
export const grip = (p: number[], d: number[], n: number[], curl: number[], thumb: number[]): Grip => {
  const D = V(d[0], d[1], d[2]).normalize(),
    N = V(n[0], n[1], n[2]);
  N.addScaledVector(D, -N.dot(D)).normalize();
  return { p: V(p[0], p[1], p[2]), d: D, n: N, curl, thumb };
};
export const mixGrip = (a: Grip, b: Grip, t: number): Grip => {
  const D = a.d.clone().lerp(b.d, t).normalize(),
    N = a.n.clone().lerp(b.n, t);
  N.addScaledVector(D, -N.dot(D)).normalize();
  return {
    p: a.p.clone().lerp(b.p, t),
    d: D,
    n: N,
    curl: a.curl.map((c, i) => c + (b.curl[i] - c) * t),
    thumb: a.thumb.map((c, i) => c + (b.thumb[i] - c) * t),
  };
};
export const moveGrip = (g: Grip, m: THREE.Matrix4): Grip => ({
  p: g.p.clone().applyMatrix4(m),
  d: g.d.clone().transformDirection(m),
  n: g.n.clone().transformDirection(m),
  curl: g.curl,
  thumb: g.thumb,
});
interface Bone {
  o: THREE.Object3D;
  q: THREE.Quaternion;
  p: THREE.Vector3;
  pq: THREE.Quaternion;
}
interface Hand {
  arm: Bone;
  elbow: Bone;
  wrist: Bone;
  palm: Bone;
  fingers: Bone[][];
  thumb: Bone[];
  d: THREE.Vector3;
  n: THREE.Vector3;
  across: THREE.Vector3;
  l1: number;
  l2: number;
  bend: THREE.Vector3;
  palmOff: THREE.Vector3;
}
const basis = (d: THREE.Vector3, up: THREE.Vector3) => {
  const x = d.clone().normalize(),
    z = x.clone().cross(up).normalize(),
    y = z.clone().cross(x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
};
const qAxis = (a: THREE.Vector3, r: number) => new THREE.Quaternion().setFromAxisAngle(a, r);
/** Drives a two-arm skeleton from palm targets. Works in deltas from the bind pose, so odd bone axes in the source rig do not matter. */
export class Arms {
  private hands: Record<Side, Hand>;
  readonly scale: number;
  readonly object: THREE.Object3D;
  constructor(scene: THREE.Object3D, scale = 0.0098) {
    this.scale = scale;
    const flip = new THREE.Group();
    flip.rotation.y = Math.PI;
    flip.scale.setScalar(scale);
    flip.add(scene);
    this.object = new THREE.Group();
    this.object.add(flip);
    this.object.updateMatrixWorld(true);
    const find = (re: RegExp) => {
      let r: THREE.Object3D | null = null;
      scene.traverse((o) => {
        if (!r && re.test(o.name)) r = o;
      });
      if (!r) throw new Error('fp_arms: missing joint ' + re);
      return r as THREE.Object3D;
    };
    const bone = (re: RegExp): Bone => {
      const o = find(re);
      return {
        o,
        q: o.getWorldQuaternion(new THREE.Quaternion()),
        p: o.getWorldPosition(V(0, 0, 0)),
        pq: o.parent!.getWorldQuaternion(new THREE.Quaternion()),
      };
    };
    const make = (s: Side): Hand => {
      const b = (n: string) => bone(new RegExp(`^${s}_${n}_`));
      const arm = b('arm'),
        elbow = b('elbow'),
        wrist = b('wrist'),
        palm = b('palm'),
        fingers = ['point', 'middle', 'ring', 'pink'].map((f) => [1, 2, 3].map((i) => b(f + i))),
        thumb = [1, 2, 3].map((i) => b('thumb' + i));
      const d = fingers[1][0].p.clone().sub(wrist.p).normalize(),
        across = fingers[3][0].p.clone().sub(fingers[0][0].p);
      across.addScaledVector(d, -across.dot(d)).normalize();
      const n = d
        .clone()
        .cross(across)
        .multiplyScalar(s === 'L' ? -1 : 1)
        .normalize();
      const th = thumb[0].p.clone().sub(wrist.p);
      if (th.dot(n) < 0) n.negate();
      return {
        arm,
        elbow,
        wrist,
        palm,
        fingers,
        thumb,
        d,
        n,
        across,
        l1: arm.p.distanceTo(elbow.p),
        l2: elbow.p.distanceTo(wrist.p),
        bend: elbow.p.clone().sub(arm.p.clone().lerp(wrist.p, 0.45)).normalize(),
        palmOff: V(0, 0, 0),
      };
    };
    this.hands = { L: make('L'), R: make('R') };
  }
  private set(b: Bone, D: THREE.Quaternion, parentD: THREE.Quaternion) {
    b.o.quaternion.copy(b.pq).invert().multiply(parentD.clone().invert()).multiply(D).multiply(b.q);
  }
  /** shoulder and pole are in the space of `object`'s parent. */
  solve(side: Side, g: Grip, shoulder: THREE.Vector3, pole: THREE.Vector3) {
    const h = this.hands[side],
      S = this.scale * 100,
      wrist = g.p
        .clone()
        .addScaledVector(g.d, -0.082 * S)
        .addScaledVector(g.n, -0.026 * S);
    const to = wrist.clone().sub(shoulder),
      L = Math.min(to.length(), (h.l1 + h.l2) * 0.999),
      dir = to.clone().normalize(),
      reach = to.length() - L;
    const a = Math.acos(THREE.MathUtils.clamp((h.l1 * h.l1 + L * L - h.l2 * h.l2) / (2 * h.l1 * L), -1, 1));
    const pd = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const base = shoulder.clone().addScaledVector(dir, Math.max(0, reach)),
      elbow = base
        .clone()
        .addScaledVector(dir, Math.cos(a) * h.l1)
        .addScaledVector(pd, Math.sin(a) * h.l1);
    const id = new THREE.Quaternion();
    const upB = h.elbow.p.clone().sub(h.arm.p),
      loB = h.wrist.p.clone().sub(h.elbow.p);
    const Da = basis(elbow.clone().sub(base), pd).multiply(basis(upB, h.bend).invert());
    const Dh = basis(g.d, g.n).multiply(basis(h.d, h.n).invert());
    const fd = wrist.clone().sub(elbow);
    let De = basis(fd, pd).multiply(basis(loB, h.bend).invert());
    {
      const swing = new THREE.Quaternion().setFromUnitVectors(h.d.clone().applyQuaternion(De), g.d),
        tw = swing.multiply(De),
        nn = h.n.clone().applyQuaternion(tw),
        ang = Math.atan2(nn.clone().cross(g.n).dot(g.d), nn.dot(g.n));
      De = qAxis(fd.clone().normalize(), ang * 0.55).multiply(De);
      Da.premultiply(qAxis(elbow.clone().sub(base).normalize(), ang * 0.12));
    }
    const parentP = h.arm.o.parent!;
    h.arm.o.position.copy(base).applyMatrix4(
      parentP.matrixWorld
        .clone()
        .premultiply(this.object.parent ? this.object.parent.matrixWorld.clone().invert() : new THREE.Matrix4())
        .invert(),
    );
    this.set(h.arm, Da, id);
    this.set(h.elbow, De, Da);
    this.set(h.wrist, Dh, De);
    const back = h.across.clone().negate(),
      so = Math.sign(h.d.clone().cross(back).dot(h.n)),
      sf = Math.sign(h.n.clone().cross(back).dot(h.d));
    const curlAxis = h.d.clone().cross(h.n).normalize();
    this.set(h.palm, qAxis(curlAxis, 0.05), id);
    h.palm.o.quaternion.copy(h.palm.pq).invert().multiply(qAxis(curlAxis, 0)).multiply(h.palm.q);
    h.fingers.forEach((f, i) => {
      const c = g.curl[i],
        bias = g.curl[4] ?? 1;
      [c, c * 1.15 * bias, c * 0.75 * bias].forEach((r, j) => {
        f[j].o.quaternion.copy(f[j].pq).invert().multiply(qAxis(curlAxis, r)).multiply(f[j].q);
      });
    });
    h.thumb.forEach((b, j) => {
      const q =
        j === 0 ? qAxis(h.d, so * g.thumb[0]).multiply(qAxis(h.n, sf * g.thumb[1])) : qAxis(h.n, sf * g.thumb[2]);
      b.o.quaternion.copy(b.pq).invert().multiply(q).multiply(b.q);
    });
  }
}
