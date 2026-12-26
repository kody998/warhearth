import * as THREE from 'three/webgpu';
interface Clip {
  time: number;
  vel: [number, number];
  hip: number[][];
  hipR: number[][];
  chest: number[][];
  head: number[][];
  footL: number[][];
  footR: number[][];
  rotL: number[][];
  rotR: number[][];
  kneeL: number[][];
  kneeR: number[][];
}
export interface GaitPose {
  hip: THREE.Vector3;
  hipR: THREE.Quaternion;
  chest: THREE.Quaternion;
  foot: [THREE.Vector3, THREE.Vector3];
  rot: [THREE.Quaternion, THREE.Quaternion];
  knee: [THREE.Vector3, THREE.Vector3];
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  Q = () => new THREE.Quaternion(),
  lerp = THREE.MathUtils.lerp,
  sat = (x: number) => Math.min(1, Math.max(0, x));
type Vk = 'hip' | 'footL' | 'footR' | 'kneeL' | 'kneeR';
type Qk = 'hipR' | 'chest' | 'rotL' | 'rotR';
export const newPose = (): GaitPose => ({
  hip: V(),
  hipR: Q(),
  chest: Q(),
  foot: [V(), V()],
  rot: [Q(), Q()],
  knee: [V(), V()],
});
const t1 = V(),
  t2 = V(),
  q1 = Q(),
  q2 = Q();
/** Blends captured gait cycles by direction and speed, and stretches each stride so planted feet match the ground exactly. */
export class Gait {
  constructor(private clips: Record<string, Clip>) {}
  private vec(c: Clip, k: Vk, t: number, o: THREE.Vector3) {
    const a = c[k],
      n = a.length,
      x = t * n,
      i = ((Math.floor(x) % n) + n) % n,
      j = (i + 1) % n,
      f = x - Math.floor(x);
    return o.set(lerp(a[i][0], a[j][0], f), lerp(a[i][1], a[j][1], f), lerp(a[i][2], a[j][2], f));
  }
  private rot(c: Clip, k: Qk, t: number, o: THREE.Quaternion) {
    const a = c[k],
      n = a.length,
      x = t * n,
      i = ((Math.floor(x) % n) + n) % n,
      j = (i + 1) % n;
    return o.fromArray(a[i] as never).slerp(q2.fromArray(a[j] as never), x - Math.floor(x));
  }
  /** Seconds for one full cycle at this local velocity (left, forward). */
  period(speed: number, run: number) {
    const r = this.clips.run_f,
      w = this.clips.walk_f;
    return lerp(
      w.time * Math.pow(Math.max(speed, 0.5) / 1.14, -0.45),
      r.time * Math.pow(Math.max(speed, 1.5) / 2.7, -0.36),
      run,
    );
  }
  sample(phase: number, idleT: number, vl: number, vf: number, out: GaitPose) {
    const sp = Math.hypot(vl, vf),
      move = sat(sp / 0.9),
      run = sat((sp - 1.8) / 1.8),
      T = this.period(sp, run);
    out.hip.set(0, 0, 0);
    out.hipR.set(0, 0, 0, 0);
    out.chest.set(0, 0, 0, 0);
    for (const i of [0, 1]) {
      out.foot[i].set(0, 0, 0);
      out.rot[i].set(0, 0, 0, 0);
      out.knee[i].set(0, 0, 0);
    }
    const add = (o: THREE.Quaternion, q: THREE.Quaternion, w: number) => {
      const s = o.x * q.x + o.y * q.y + o.z * q.z + o.w * q.w < 0 ? -w : w;
      o.set(o.x + q.x * s, o.y + q.y * s, o.z + q.z * s, o.w + q.w * s);
    };
    const mix = (n: string, w: number, t: number) => {
      if (w < 0.002) return;
      const c = this.clips[n],
        cs = Math.hypot(c.vel[0], c.vel[1]);
      let k = 1,
        turn = 0;
      if (cs > 0.1) {
        k = Math.min((sp * T) / (cs * c.time), 2.3);
        turn = Math.atan2(vl, vf) - Math.atan2(c.vel[0], c.vel[1]);
        while (turn > Math.PI) turn -= 2 * Math.PI;
        while (turn < -Math.PI) turn += 2 * Math.PI;
        turn = THREE.MathUtils.clamp(turn, -0.8, 0.8);
      }
      const dx = cs > 0.1 ? vl / Math.max(sp, 0.01) : 0,
        dz = cs > 0.1 ? vf / Math.max(sp, 0.01) : 0,
        cy = Math.cos(turn),
        sy = Math.sin(turn);
      out.hip.addScaledVector(this.vec(c, 'hip', t, t1), w);
      add(out.hipR, this.rot(c, 'hipR', t, q1), w);
      add(out.chest, this.rot(c, 'chest', t, q1), w);
      (['footL', 'footR'] as const).forEach((f, i) => {
        this.vec(c, f, t, t1);
        const nx = i ? -0.1 : 0.1;
        if (cs > 0.1) {
          const ox = t1.x - nx,
            oz = t1.z,
            rx = ox * cy + oz * sy,
            rz = -ox * sy + oz * cy,
            along = rx * dx + rz * dz;
          t1.x = nx + rx + dx * along * (k - 1);
          t1.z = rz + dz * along * (k - 1);
          t1.y = 0.1 + (t1.y - 0.1) * (1 + (k - 1) * 0.35);
        }
        out.foot[i].addScaledVector(t1, w);
        add(out.rot[i], this.rot(c, i ? 'rotR' : 'rotL', t, q1), w);
        out.knee[i].addScaledVector(this.vec(c, i ? 'kneeR' : 'kneeL', t, t2), w);
      });
    };
    if (move < 1) mix('idle', 1 - move, (idleT / 8) % 1);
    if (move > 0) {
      const a = Math.atan2(vl, vf),
        fw = Math.max(0, Math.cos(a)),
        bk = Math.max(0, -Math.cos(a)),
        l = Math.max(0, Math.sin(a)),
        r = Math.max(0, -Math.sin(a)),
        s = fw + bk + l + r;
      for (const [d, w] of [
        ['f', fw],
        ['b', bk],
        ['l', l],
        ['r', r],
      ] as const) {
        mix('run_' + d, (w / s) * move * run, phase);
        mix('walk_' + d, (w / s) * move * (1 - run), phase);
      }
    }
    out.hipR.normalize();
    out.chest.normalize();
    for (const i of [0, 1]) {
      out.rot[i].normalize();
      out.knee[i].normalize();
    }
    return out;
  }
}
