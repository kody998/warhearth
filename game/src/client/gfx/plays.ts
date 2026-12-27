import * as THREE from 'three/webgpu';
import { grip, mixGrip, type Grip } from './arms';
import type { Soldier } from '../../sim/soldier';
const clamp = THREE.MathUtils.clamp,
  ease = (t: number) => {
    const k = clamp(t, 0, 1);
    return k * k * (3 - 2 * k);
  };
export type Key = [number, ...number[]];
/** Smoothly interpolated keyframes: [time, ...values]. */
export const track = (t: number, k: Key[]): number[] => {
  if (t <= k[0][0]) return k[0].slice(1);
  for (let i = 1; i < k.length; i++)
    if (t < k[i][0]) {
      const a = k[i - 1],
        b = k[i],
        f = ease((t - a[0]) / (b[0] - a[0]));
      return a.slice(1).map((v, j) => v + (b[j + 1] - v) * f);
    }
  return k[k.length - 1].slice(1);
};
type N3 = [number, number, number];
/** How a gun's own parts move, in gun space. Everything here is measured off the model. */
export interface Play {
  kind: 'mag' | 'clip' | 'shells' | 'break' | 'belt' | 'wheel' | 'tube';
  /** Offset of the whole gun while hands are busy: x, y, z, pitch, yaw, roll. */
  tip: number[];
  /** What cycles with each shot, how far back, how long it takes, and whether it stays open on empty. */
  bolt?: { parts: string[]; dz: number; ms: number; hold?: boolean };
  /** What the left hand carries, where it holds it, and the way it comes out: y, z, tilt. */
  mag?: { parts: string[]; hand: N3; out: N3; top?: boolean };
  /** Handle worked after loading from empty, and how far it travels. */
  rack?: { hand: N3; dz: number };
  /** A bolt worked by the right hand: its parts, the knob, a point on its axis, how far it turns up and how far it comes back. */
  turn?: { parts: string[]; knob: N3; axis: N3; lift: number; dz: number };
  /** Pump: the forend, and its travel. */
  pump?: { parts: string[]; dz: number };
  /** Loading port, for guns fed one shell at a time. */
  port?: N3;
  /** How far a clip of rounds is pressed down into the port. */
  press?: number;
  /** Pivot of a barrel, a cover or a cylinder, and how far it swings, radians. */
  hinge?: N3;
  swing?: number;
  /** Parts that ride on the hinge, and those of them that are ammunition. */
  on?: string[];
  ammo?: string[];
  /** Rockets: where the hand holds the round, and how far ahead of the muzzle it starts. */
  nose?: { hand: N3; dz: number };
}
export interface PlayCtx {
  play: Play;
  s: Soldier;
  /** Progress through the current state, 0 to 1, and seconds since the last shot. */
  u: number;
  cyc: number;
  part: Record<string, THREE.Object3D>;
  home: Record<string, THREE.Vector3>;
  /** Middle of the loose round, for guns fed one at a time. */
  mid: THREE.Vector3 | null;
  P: THREE.Vector3;
  R: THREE.Vector3;
  L: Grip;
  Rg: Grip;
}
const V = (p: N3 | number[]) => new THREE.Vector3(p[0], p[1], p[2]);
const shift = (g: Grip, x: number, y: number, z: number): Grip => ({
  ...g,
  p: g.p.clone().add(new THREE.Vector3(x, y, z)),
});
/** Hand cupped under or around something it carries. */
const carry = (p: N3): Grip =>
  grip(p, [0.35, 0.5, -0.79], [0.93, -0.3, 0.2], [0.75, 0.8, 0.85, 0.9, 1], [0.45, 0.1, 0.2]);
/** Palm-down hook over a handle. */
const hook = (p: N3): Grip =>
  grip(p, [0.45, 0.1, -0.89], [0.75, -0.6, 0.25], [0.7, 0.85, 0.95, 1, 1], [0.35, 0.1, 0.3]);
/** Fingers wrapped over the knob of a bolt. */
const knob = (p: N3): Grip =>
  grip(
    [p[0] + 0.01, p[1] + 0.008, p[2]],
    [-0.55, 0.1, -0.83],
    [-0.45, -0.86, 0.2],
    [0.62, 0.75, 0.85, 0.95, 1],
    [0.35, 0.1, 0.3],
  );
/** Pinched between thumb and fingers, for a single shell. */
const pinch = (p: N3): Grip =>
  grip(p, [0.55, 0.45, -0.7], [0.55, 0.75, 0.35], [0.55, 0.7, 0.95, 1.05, 1], [0.7, 0.2, 0.4]);
const AXIS = { x: new THREE.Vector3(1, 0, 0), z: new THREE.Vector3(0, 0, 1) };
/** Moves the parts and hands of one gun for this frame, and returns where the hands go. */
export function animate(c: PlayCtx): { L: Grip; R: Grip } {
  const { play: A, s, u, part, home, P, R, cyc } = c;
  let L = c.L,
    Rg = c.Rg;
  const reload = s.wstate === 'reload',
    ammo = s.slot.ammo,
    each = (names: string[] | undefined, fn: (o: THREE.Object3D, n: string) => void) => {
      for (const n of names || []) if (part[n]) fn(part[n], n);
    },
    slide = (names: string[] | undefined, x: number, y: number, z: number) =>
      each(names, (o) => {
        o.position.x += x;
        o.position.y += y;
        o.position.z += z;
      }),
    /** Turns parts about a point, on top of where they already are. */
    turn = (names: string[] | undefined, at: THREE.Vector3, axis: 'x' | 'z', a: number) => {
      const q = new THREE.Quaternion().setFromAxisAngle(AXIS[axis], a);
      each(names, (o) => {
        o.position.sub(at).applyQuaternion(q).add(at);
        o.quaternion.premultiply(q);
      });
    },
    show = (names: string[] | undefined, on: boolean) => each(names, (o) => (o.visible = on)),
    tip = (k: number, jolt = 0) => {
      const t = A.tip;
      P.x += t[0] * k;
      P.y += t[1] * k + jolt * 0.016;
      P.z += t[2] * k;
      R.x += t[3] * k + jolt * 0.06;
      R.y += t[4] * k;
      R.z += t[5] * k;
    },
    /** A knock that dies away after `at`. */
    knock = (at: number, len = 0.05) => (u < at || u > at + len ? 0 : Math.sin(((u - at) / len) * Math.PI));
  void home;
  // The action cycling with each shot.
  if (A.bolt) {
    const b = A.bolt,
      t = cyc / (b.ms / 1000),
      open = b.hold && ammo === 0 && !reload && cyc > 0.02,
      waiting = b.hold && reload && s.reloadEmpty && u < (A.rack ? 0.7 : 0.62);
    slide(b.parts, 0, 0, b.dz * (open || waiting ? 1 : t < 1 ? Math.sin(t * Math.PI) : 0));
  }
  // Racking a pump between shots, the left hand riding the forend.
  if (A.pump && s.wstate === 'bolt') {
    const k = track(u, [
      [0.12, 0],
      [0.42, 1],
      [0.5, 1],
      [0.84, 0],
    ])[0];
    slide(A.pump.parts, 0, 0, A.pump.dz * k);
    slide(A.bolt?.parts, 0, 0, (A.bolt?.dz || 0) * k);
    L = shift(L, 0, 0, A.pump.dz * k);
    P.y -= 0.012 * k;
    R.x += 0.05 * k;
    R.z -= 0.09 * k;
  }
  // A bolt worked by hand: up, back, forward, down, with the right hand riding the knob.
  const B = A.turn,
    crank = (lift: number, open: number): Grip => {
      const b = B!,
        ax = V(b.axis),
        a = b.lift * lift;
      turn(b.parts, ax, 'z', a);
      slide(b.parts, 0, 0, b.dz * open);
      const k = V(b.knob).sub(ax).applyAxisAngle(AXIS.z, a).add(ax);
      return knob([k.x - 0.006 * lift, k.y, k.z + b.dz * open]);
    },
    /** The right hand's trip: from the grip to `h`, held between `on` and `off`, and home again. */
    trip = (t: number, h: Grip, on: number, off: number, len = 0.17) =>
      t < on
        ? mixGrip(c.Rg, h, ease((t - on + len) / len))
        : t < off
          ? h
          : mixGrip(h, c.Rg, ease((t - off) / (len * 1.15)));
  if (A.kind === 'clip') show(['rounds'], false);
  if (B && s.wstate === 'bolt') {
    const [lift, open] = track(u, [
      [0.157, 0, 0],
      [0.278, 1, 0],
      [0.417, 1, 1],
      [0.481, 1, 1],
      [0.63, 1, 0],
      [0.741, 0, 0],
    ]);
    Rg = trip(u, crank(lift, open), 0.18, 0.745);
    const [py, pz, rx, rz, ry] = track(u, [
        [0, 0, 0, 0, 0, 0],
        [0.2, 0.034, -0.045, 0.035, 0.15, 0.05],
        [0.42, 0.04, -0.062, 0.085, 0.2, 0.08],
        [0.63, 0.036, -0.075, 0.02, 0.13, 0.05],
        [0.76, 0.022, -0.03, 0, 0.04, 0.01],
        [1, 0, 0, 0, 0, 0],
      ]),
      // Kept low and steady when the eye stays behind the sights.
      k = 1 - 0.72 * s.ads;
    P.y += py * (1 - s.ads) - 0.02 * s.ads * (lift * 0.4 + open * 0.6);
    P.z += pz * (1 - s.ads) + 0.012 * s.ads * open;
    R.x += rx * k;
    R.z += rz * k;
    R.y += ry * k;
    return { L, R: Rg };
  }
  if (A.kind === 'tube' && part.round) part.round.visible = ammo > 0;
  if (!reload) {
    if (A.kind === 'wheel' && cyc < 0.22) turn(A.ammo, V(A.hinge!), 'z', 0);
    return { L, R: Rg };
  }
  const hand = L,
    down: Grip = { ...carry([-0.12, -0.02, 0]), p: c.Rg.p.clone().add(new THREE.Vector3(-0.13, -0.2, -0.06)) };
  /** Runs the left hand through a list of grips: [time it arrives, grip]. */
  const go = (list: [number, Grip][]) => {
    if (u <= list[0][0]) return list[0][1];
    for (let i = 1; i < list.length; i++)
      if (u < list[i][0])
        return mixGrip(list[i - 1][1], list[i][1], ease((u - list[i - 1][0]) / (list[i][0] - list[i - 1][0])));
    return list[list.length - 1][1];
  };
  if (A.kind === 'mag') {
    const m = A.mag!,
      e = s.reloadEmpty && !!A.rack,
      hand2 = s.reloadEmpty && !!B,
      end = e ? 0.62 : 0.6;
    tip(ease(u / 0.13) * ease((1 - u) / 0.3), knock(0.2) * -0.6 + knock(0.46, 0.06) + (e ? knock(0.7, 0.05) : 0));
    const [k, far] = track(u, [
      [0.15, 0, 0],
      [0.22, 1, 0],
      [0.27, 1, 1],
      [0.35, 1, 1],
      [0.43, 0.25, 0],
      [0.475, 0, 0],
    ]);
    const y = m.out[0] * k + (m.top ? -0.3 : -0.24) * far,
      z = m.out[1] * k + (m.top ? -0.12 : 0.05) * far,
      x = m.top ? -0.03 * k - 0.16 * far : -0.03 * far;
    const at = V(m.hand);
    turn(m.parts, at, 'x', m.out[2] * k);
    slide(m.parts, x, y, z);
    if (part.rounds && m.parts.includes('rounds')) part.rounds.visible = u > 0.31 || !s.reloadEmpty;
    const held = shift(carry(m.hand), x, y, z),
      rest = carry(m.hand);
    if (u < 0.13)
      L = go([
        [0.0, hand],
        [0.12, rest],
      ]);
    else if (u < 0.5) L = held;
    else if (e) {
      const r = A.rack!,
        pull = track(u, [
          [0.62, 0],
          [0.69, 1],
          [0.7, 1],
          [0.735, 0.05],
        ])[0],
        h = hook(r.hand);
      if (!A.bolt?.hold) slide(A.bolt?.parts, 0, 0, r.dz * (u > 0.62 && u < 0.71 ? pull : 0));
      L =
        u < 0.62
          ? go([
              [0.5, rest],
              [0.61, h],
            ])
          : u < 0.76
            ? shift(h, 0, 0, r.dz * pull)
            : go([
                [0.76, h],
                [0.92, hand],
              ]);
    } else
      L = go([
        [0.5, rest],
        [end, shift(rest, 0, -0.03, 0)],
        [0.82, hand],
      ]);
    if (hand2) {
      // Loaded from empty: the first round still has to be fed by hand.
      const [lift, open] = track(u, [
        [0.63, 0, 0],
        [0.68, 1, 0],
        [0.755, 1, 1],
        [0.785, 1, 1],
        [0.85, 1, 0],
        [0.895, 0, 0],
      ]);
      Rg = u < 0.53 ? c.Rg : trip(u, crank(lift, open), 0.635, 0.9, 0.09);
    }
  } else if (A.kind === 'clip') {
    // Open the bolt, press five rounds down off a clip, and close on the first of them.
    tip(
      ease(u / 0.14) * ease((1 - u) / 0.22),
      knock(0.19, 0.05) * 0.5 + knock(0.42, 0.05) * -0.7 + knock(0.55, 0.09) * -0.9 + knock(0.755, 0.05),
    );
    const [lift, open] = track(u, [
        [0.08, 0, 0],
        [0.13, 1, 0],
        [0.2, 1, 1],
        [0.7, 1, 1],
        [0.77, 1, 0],
        [0.82, 0, 0],
      ]),
      h = crank(lift, open),
      // Down off the clip: 1 is out of sight below, 0 is standing in its guide; then pressed in.
      [far, down1, out] = track(u, [
        [0.3, 1, 0, 0],
        [0.42, 0, 0, 0],
        [0.47, 0, 0.18, 0],
        [0.52, 0, 0.18, 0],
        [0.62, 0, 1, 0],
        [0.645, 0, 1, 0],
        [0.7, 0, 1, 1],
      ]),
      mid = V(A.port!),
      dx = 0.12 * far + 0.02 * out,
      dy = -0.27 * far + 0.012 * (1 - down1) - (A.press ?? 0.07) * down1,
      dz = 0.08 * far,
      // Clip pinched from the right, thumb over the top round.
      top = grip(
        [mid.x + 0.052, mid.y + 0.012, mid.z + 0.05],
        [-0.72, 0.02, -0.7],
        [-0.55, -0.62, 0.56],
        [0.6, 0.72, 0.95, 1.05, 1],
        [0.55, 0.25, 0.4],
      ),
      press = shift(top, dx, dy + 0.02 * (1 - down1), dz);
    if (part.rounds) {
      part.rounds.visible = u > 0.3 && u < 0.66;
      slide(['rounds'], dx, dy, dz);
    }
    Rg =
      u < 0.21
        ? trip(u, h, 0.085, 1)
        : u < 0.3
          ? mixGrip(h, shift(top, 0.12, -0.27, 0.08), ease((u - 0.21) / 0.09))
          : u < 0.625
            ? press
            : u < 0.7
              ? mixGrip(press, h, ease((u - 0.625) / 0.075))
              : trip(u, h, 0.7, 0.825, 0.13);
  } else if (A.kind === 'shells') {
    const f = s.feed,
      k = f === 0 ? ease(u) : f === 1 ? 1 : 1 - ease(u);
    tip(k, f === 1 ? knock(0.62, 0.22) * 0.7 : 0);
    const p = A.port!,
      low = pinch([p[0] - 0.07, p[1] - 0.2, p[2] + 0.06]),
      at = pinch([p[0] - 0.004, p[1] - 0.028, p[2] + 0.012]);
    if (f === 0) L = mixGrip(hand, low, ease(u));
    else if (f === 2) L = mixGrip(low, hand, ease(u * 1.1));
    else {
      const [t, inn] = track(u, [
        [0, 0, 0],
        [0.42, 1, 0],
        [0.68, 1, 1],
        [0.76, 1, 1],
        [1, 0, 1],
      ]);
      L = shift(mixGrip(low, at, t), 0, inn * 0.012 * t, -inn * 0.05 * t);
      if (part.round) {
        part.round.visible = u < 0.7;
        // Held at the fingertips, then thumbed up into the port.
        const o = L.p.clone().addScaledVector(L.d, 0.058).addScaledVector(L.n, 0.028);
        o.lerp(new THREE.Vector3(p[0], p[1] + 0.012, p[2] - 0.04), inn);
        if (c.mid) part.round.position.add(o.sub(c.mid));
      }
      slide(['ramp'], 0, 0.006 * inn, 0);
    }
  } else if (A.kind === 'break') {
    const open = track(u, [
        [0.1, 0],
        [0.24, 1],
        [0.28, 0.94],
        [0.72, 1],
        [0.84, 0],
      ])[0],
      pivot = V(A.hinge!),
      a = -(A.swing || 0.6) * open;
    tip(ease(u / 0.12) * ease((1 - u) / 0.24), knock(0.23, 0.08) * -0.7 + knock(0.83, 0.07));
    // Spent cases jump out, fresh ones go in, all before the barrel swings.
    const [out, back] = track(u, [
      [0.25, 0, 0],
      [0.36, 1, 0],
      [0.37, 1, 1],
      [0.5, 1, 1],
      [0.66, 0, 1],
    ]);
    const spent = back < 0.5;
    if (A.ammo) {
      slide(A.ammo, 0, spent ? out * 0.1 : 0, out * (spent ? 0.24 : 0.15));
      show(A.ammo, spent ? out < 0.98 : u > 0.5);
    }
    slide(['ejector'], 0, 0, 0.012 * open);
    if (part.lever) turn(['lever'], V([0, A.hinge![1] + 0.03, A.hinge![2] + 0.12]), 'z', 0);
    turn(A.on, pivot, 'x', a);
    turn(A.ammo, pivot, 'x', a);
    const q = new THREE.Quaternion().setFromAxisAngle(AXIS.x, a),
      ride = (g: Grip): Grip => ({
        ...g,
        p: g.p.clone().sub(pivot).applyQuaternion(q).add(pivot),
        d: g.d.clone().applyQuaternion(q),
        n: g.n.clone().applyQuaternion(q),
      }),
      port = V(A.port!),
      load = ride(shift(pinch([port.x - 0.02, port.y - 0.045, port.z + 0.03]), 0, -out * 0.05, out * 0.1));
    L =
      u < 0.3
        ? ride(hand)
        : u < 0.72
          ? go([
              [0.3, ride(hand)],
              [0.42, down],
              [0.52, load],
              [0.66, load],
              [0.72, ride(hand)],
            ])
          : ride(hand);
  } else if (A.kind === 'belt') {
    const lid = track(u, [
        [0.1, 0],
        [0.19, 1],
        [0.62, 1],
        [0.69, 0],
      ])[0],
      [k, far] = track(u, [
        [0.22, 0, 0],
        [0.29, 1, 0],
        [0.34, 1, 1],
        [0.42, 1, 1],
        [0.5, 0.2, 0],
        [0.54, 0, 0],
      ]),
      m = A.mag!,
      cov = V(A.hinge!);
    tip(
      ease(u / 0.09) * ease((1 - u) / 0.16),
      knock(0.18, 0.04) * 0.6 + knock(0.535, 0.05) + knock(0.685, 0.04) * 1.3 + knock(0.82, 0.04),
    );
    turn(A.on, cov, 'x', (A.swing || 1.2) * lid);
    const y = m.out[0] * k - 0.3 * far,
      x = -0.1 * k - 0.08 * far;
    slide(m.parts, x, y, 0.02 * k);
    slide(A.ammo, x, y, 0.02 * k);
    show(A.ammo, u > 0.4 || !s.reloadEmpty);
    const top = hook([-0.02, cov.y + 0.03, cov.z - 0.17]),
      up: Grip = shift(top, -0.05, 0.05, 0.0),
      box = shift(carry(m.hand), x, y, 0.02 * k),
      belt = pinch([-0.035, cov.y - 0.02, cov.z - 0.2]),
      r = hook(A.rack!.hand),
      pull = track(u, [
        [0.78, 0],
        [0.83, 1],
        [0.87, 0],
      ])[0];
    slide(['charge'], 0, 0, A.rack!.dz * pull);
    L =
      u < 0.21
        ? go([
            [0, hand],
            [0.1, top],
            [0.17, up],
            [0.21, carry(m.hand)],
          ])
        : u < 0.55
          ? box
          : u < 0.78
            ? go([
                [0.55, carry(m.hand)],
                [0.6, belt],
                [0.63, up],
                [0.69, top],
                [0.77, r],
              ])
            : u < 0.88
              ? shift(r, 0, 0, A.rack!.dz * pull)
              : go([
                  [0.88, r],
                  [0.97, hand],
                ]);
  } else if (A.kind === 'wheel') {
    const open = track(u, [
        [0.08, 0],
        [0.17, 1],
        [0.74, 1],
        [0.82, 0],
      ])[0],
      hinge = V(A.hinge!),
      a = (A.swing || 1.35) * open,
      cyl = [...(A.on || []), ...(A.ammo || [])];
    tip(
      ease(u / 0.1) * ease((1 - u) / 0.2),
      knock(0.16, 0.05) * 0.5 + knock(0.3, 0.05) * -0.8 + knock(0.62, 0.05) * 0.6 + knock(0.81, 0.06),
    );
    const [out, back] = track(u, [
      [0.24, 0, 0],
      [0.33, 1, 0],
      [0.34, 1, 1],
      [0.5, 1, 1],
      [0.62, 0, 1],
    ]);
    const spent = back < 0.5;
    slide(A.ammo, spent ? -out * 0.02 : 0, spent ? -out * 0.16 : 0, out * (spent ? 0.14 : 0.09));
    show(A.ammo, spent ? out < 0.98 : u > 0.5);
    turn(cyl, hinge, 'z', a);
    const q = new THREE.Quaternion().setFromAxisAngle(AXIS.z, a),
      port = V(A.port!).sub(hinge).applyQuaternion(q).add(hinge),
      side = carry([port.x - 0.035, port.y - 0.02, port.z - 0.03]),
      load = shift(pinch([port.x - 0.02, port.y - 0.02, port.z + 0.055]), 0, 0, out * 0.09);
    L = go([
      [0, hand],
      [0.1, side],
      [0.3, side],
      [0.42, down],
      [0.53, load],
      [0.63, shift(load, 0, 0, -0.02)],
      [0.72, side],
      [0.82, shift(side, 0.05, 0.02, 0)],
      [0.95, hand],
    ]);
  } else {
    // A rocket goes in at the front; a spent tube is thrown down and a fresh one comes up.
    const n = A.nose;
    if (!n) P.y -= 0.42 * ease((u - 0.2) / 0.16) * ease((0.66 - u) / 0.18);
    tip(ease(u / 0.16) * ease((1 - u) / 0.2), knock(0.6, 0.07));
    if (n && part.round) {
      const k = track(u, [
        [0.3, 1],
        [0.42, 1],
        [0.6, 0],
      ])[0];
      part.round.visible = u > 0.3;
      const far = track(u, [
        [0.3, 1],
        [0.42, 0],
      ])[0];
      slide(['round'], -0.12 * far, -0.3 * far, -n.dz * k);
      const h = shift(carry(n.hand), -0.12 * far, -0.3 * far, -n.dz * k);
      L =
        u < 0.3
          ? go([
              [0, hand],
              [0.28, shift(carry(n.hand), -0.12, -0.3, -n.dz)],
            ])
          : u < 0.62
            ? h
            : go([
                [0.62, carry(n.hand)],
                [0.86, hand],
              ]);
    } else {
      const g = carry(A.port!);
      L = go([
        [0, hand],
        [0.2, down],
        [0.44, shift(g, -0.06, -0.12, 0.05)],
        [0.6, g],
        [0.68, shift(g, 0, -0.01, 0)],
        [0.88, hand],
      ]);
    }
  }
  return { L, R: Rg };
}
