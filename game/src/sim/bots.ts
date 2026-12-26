import {
  type V3,
  v3,
  add,
  sub,
  mad,
  dist,
  dist2d,
  clamp,
  lerp,
  wrap,
  approach,
  anglesTo,
  dirFrom,
  dot,
  norm,
  type Rng,
} from './math';
import { type World, TICK } from './world';
import { Nav } from './nav';
import type { Soldier } from './soldier';
import { BTN, type SimEvent } from './types';
import type { Poi } from './map';
export interface Skill {
  name: string;
  react: number;
  err0: number;
  errMin: number;
  settle: number;
  turn: number;
  fov: number;
  sight: number;
  burst: number;
  comp: number;
}
/** Recruit → Elite. Reaction in seconds, aim error in degrees. */
export const SKILLS: Skill[] = [
  {
    name: 'Recruit',
    react: 0.62,
    err0: 8.5,
    errMin: 1.7,
    settle: 1.1,
    turn: 4.2,
    fov: 1.0,
    sight: 55,
    burst: 0.6,
    comp: 0.45,
  },
  {
    name: 'Regular',
    react: 0.42,
    err0: 6.2,
    errMin: 1.05,
    settle: 1.7,
    turn: 5.6,
    fov: 1.15,
    sight: 75,
    burst: 0.8,
    comp: 0.65,
  },
  {
    name: 'Veteran',
    react: 0.3,
    err0: 4.6,
    errMin: 0.68,
    settle: 2.5,
    turn: 7.5,
    fov: 1.25,
    sight: 95,
    burst: 1,
    comp: 0.8,
  },
  {
    name: 'Elite',
    react: 0.2,
    err0: 3.2,
    errMin: 0.42,
    settle: 3.6,
    turn: 10,
    fov: 1.35,
    sight: 120,
    burst: 1.15,
    comp: 0.92,
  },
];
interface Memory {
  aware: number;
  seen: number;
  visible: boolean;
  pos: V3;
  vel: V3;
  head: boolean;
}
const laneOf = (z: number) => (z < -10.5 ? 0 : z > 9.5 ? 2 : 1);
type Mode = 'roam' | 'hold' | 'engage' | 'hunt' | 'cover';
export class Bot {
  mode: Mode = 'roam';
  mem = new Map<number, Memory>();
  target = -1;
  path: V3[] = [];
  pi = 0;
  goal: V3 | null = null;
  private think = 0;
  private yaw = 0;
  private pitch = 0;
  private spinY = 0;
  private spinP = 0;
  private errY = 0;
  private errP = 0;
  private err = 1;
  private lockT = 0;
  private strafe = 0;
  private strafeT = 0;
  private burst = 0;
  private rest = 0;
  private holdT = 0;
  private poi: Poi | null = null;
  private stuck = 0;
  private last: V3 = v3();
  private scan = 0;
  private scanT = 0;
  private crouch = false;
  private jump = 0;
  private alert: { p: V3; t: number } | null = null;
  private wasAlive = false;
  private semi = 0;
  private coverT = -9;
  private peek = 0;
  private sprintOk = true;
  private wanderT = 0;
  private repathT = 0;
  /** Flank preference for this life: rail yard, hall, or street. */ private lane = 0;
  skill: Skill;
  constructor(
    private w: World,
    private nav: Nav,
    public s: Soldier,
    private rng: Rng,
    skill: Skill,
  ) {
    const j = () => 0.85 + rng.next() * 0.3;
    this.skill = {
      ...skill,
      react: skill.react * j(),
      err0: skill.err0 * j(),
      errMin: skill.errMin * j(),
      turn: skill.turn * j(),
    };
    this.think = rng.next() * 0.1;
  }
  get sniper() {
    return this.s.loadout === 'marksman';
  }

  hear(e: SimEvent) {
    const s = this.s;
    if (!s.alive) return;
    if (e.type === 'hit' && e.who === s.id && e.by !== s.id) {
      const o = this.w.soldiers[e.by];
      const m = this.recall(o);
      m.aware = Math.max(m.aware, 0.75);
      m.pos = this.fuzz(o.pos, 2.2);
      m.seen = this.w.time;
      this.alert = { p: m.pos, t: this.w.time };
      this.think = Math.min(this.think, 0.03);
      return;
    }
    if (e.type !== 'shot' && e.type !== 'step') return;
    const o = this.w.soldiers[e.who];
    if (o.team === s.team || !o.alive) return;
    const d = dist(o.pos, s.pos),
      r = e.type === 'shot' ? 48 : 15 * e.loud;
    if (d > r) return;
    const m = this.recall(o);
    if (m.visible) return;
    if (this.rng.next() > (e.type === 'shot' ? 0.5 : 0.35)) return;
    m.pos = this.fuzz(o.pos, d * 0.14);
    m.seen = Math.max(m.seen, this.w.time - (e.type === 'shot' ? 1.5 : 0.5));
    m.aware = Math.max(m.aware, 0.35);
    if (!this.alert || this.w.time - this.alert.t > 1 || dist(this.alert.p, s.pos) > d)
      this.alert = { p: m.pos, t: this.w.time };
  }
  private fuzz(p: V3, r: number) {
    return { x: p.x + this.rng.gauss() * r * 0.5, y: p.y, z: p.z + this.rng.gauss() * r * 0.5 };
  }
  private recall(o: Soldier) {
    let m = this.mem.get(o.id);
    if (!m)
      this.mem.set(o.id, (m = { aware: 0, seen: -99, visible: false, pos: { ...o.pos }, vel: v3(), head: false }));
    return m;
  }

  update() {
    const s = this.s,
      c = s.cmd,
      w = this.w;
    if (!s.alive) {
      this.wasAlive = false;
      c.buttons = 0;
      c.mx = c.mz = 0;
      return;
    }
    if (!this.wasAlive) {
      this.wasAlive = true;
      this.mem.clear();
      this.path = [];
      this.mode = 'roam';
      this.target = -1;
      this.yaw = s.yaw;
      this.pitch = 0;
      this.poi = null;
      this.goal = null;
      this.alert = null;
      this.holdT = 0;
      this.last = { ...s.pos };
      this.stuck = 0;
      this.crouch = false;
      this.pickLane();
    }
    this.pitch += w.foldRecoil(s);
    this.think -= TICK;
    if (this.think <= 0) {
      this.think = 0.09 + this.rng.next() * 0.03;
      this.sense(0.105);
      this.decide();
    }
    this.act();
  }

  // ---- perception, ~10 Hz ----
  private sense(dt: number) {
    const s = this.s,
      w = this.w,
      eye = s.eye(),
      look = dirFrom(this.yaw, 0),
      k = this.skill;
    for (const o of w.soldiers) {
      if (o.team === s.team || o === s) continue;
      const m = this.recall(o);
      if (!o.alive) {
        m.visible = false;
        m.aware = 0;
        m.seen = -99;
        continue;
      }
      const d = dist(o.pos, s.pos),
        to = norm(sub(o.pos, s.pos)),
        ang = Math.acos(clamp(dot(look, norm(v3(to.x, 0, to.z))), -1, 1));
      const range = this.sniper ? k.sight * 1.5 : k.sight;
      let vis = false;
      if (d < range && (ang < k.fov || d < 2.6 || (m.aware > 0.8 && ang < 1.9))) {
        const chest = v3(o.pos.x, o.pos.y + o.height * 0.68, o.pos.z),
          head = v3(o.pos.x, o.pos.y + o.height - 0.16, o.pos.z);
        const cb = w.col.blocked(eye, chest),
          hb = cb ? w.col.blocked(eye, head) : false;
        vis = !cb || !hb;
        m.head = cb && !hb;
      }
      if (vis) {
        const mv = Math.hypot(o.vel.x, o.vel.z),
          noticing =
            (ang < 0.5 ? 1 : 0.55) *
            (mv > 5 ? 1.25 : mv < 1 ? 0.75 : 1) *
            (o.crouch > 0.5 ? 0.75 : 1) *
            (w.time - o.lastShot < 0.5 ? 2 : 1) *
            clamp(1.5 - d / range, 0.3, 1.35);
        m.aware = Math.min(1, m.aware + (dt / k.react) * noticing);
        m.pos = { ...o.pos };
        m.vel = { ...o.vel };
        if (m.aware >= 0.35) m.seen = w.time;
      } else if (w.time - m.seen > 1.2) m.aware = Math.max(0, m.aware - dt * 0.12);
      m.visible = vis;
    }
  }

  private decide() {
    const s = this.s,
      w = this.w,
      t = w.time;
    let best = -1,
      bs = 0;
    for (const [id, m] of this.mem) {
      if (!m.visible || m.aware < 1) continue;
      const o = w.soldiers[id],
        d = dist(o.pos, s.pos);
      let v =
        60 / (d + 5) +
        (id === this.target ? 1.2 : 0) +
        (s.lastHurtBy === id && t - s.lastHurt < 2 ? 2 : 0) +
        (o.health < 60 ? 0.5 : 0);
      for (const mate of w.soldiers)
        if (mate.team === s.team && mate !== s && mate.alive && (mate as Soldier & { aimAt?: number }).aimAt === id)
          v -= 0.5;
      if (v > bs) {
        bs = v;
        best = id;
      }
    }
    if (best !== this.target) {
      if (best >= 0) {
        this.err = 1;
        this.lockT = 0;
        this.newError();
        this.burst = 0;
        this.rest = 0;
      }
      this.target = best;
    }
    (s as Soldier & { aimAt?: number }).aimAt = best;
    const lowAmmo = s.slot.ammo === 0 || s.wstate === 'reload';
    const hurt = s.health < 45 && t - s.lastHurt < 2.5;
    const threat = this.lastThreat();
    if (this.target >= 0) {
      if ((lowAmmo && s.slots[s.cur ^ 1].ammo === 0) || (hurt && this.rng.next() < 0.22)) {
        if (t - this.coverT > 4 && this.takeCover(this.mem.get(this.target)!.pos)) return;
      }
      if (this.mode !== 'cover' || t - this.coverT > 1.6) this.mode = 'engage';
      return;
    }
    if (this.mode === 'cover') {
      if (t - this.coverT < 5 && (s.wstate === 'reload' || s.health < 70)) return;
      this.mode = 'roam';
      this.goal = null;
      this.path = [];
    }
    if (threat && t - threat.seen < 7 && threat.aware > 0.3 && !(this.mode === 'hold' && this.sniper)) {
      if (
        s.slot.ammo < s.def.mag * 0.35 &&
        s.slot.reserve > 0 &&
        t - threat.seen > 0.6 &&
        s.wstate === 'ready' &&
        t - this.coverT > 4
      ) {
        this.takeCover(threat.pos);
        return;
      }
      if (this.mode !== 'hunt' || t > this.repathT) {
        this.repathT = t + 1.1 + this.rng.next() * 0.5;
        if (this.sniper && dist(threat.pos, s.pos) > 25) {
          this.mode = 'hold';
          this.path = [];
          this.goal = null;
          this.holdT = t + 3;
        } else if (this.go(threat.pos)) this.mode = 'hunt';
      }
      if (this.mode === 'hunt' && dist2d(threat.pos, s.pos) < 1.6) {
        threat.seen = -99;
        threat.aware = 0;
        this.mode = 'roam';
        this.goal = null;
      }
      return;
    }
    if (this.mode === 'engage' || this.mode === 'hunt') {
      this.mode = 'roam';
      this.goal = null;
    }
    if (this.mode === 'hold') {
      if (t < this.holdT) return;
      this.mode = 'roam';
      this.goal = null;
      this.poi = null;
    }
    if (!this.goal || this.pi >= this.path.length) {
      if (this.poi && this.goal && dist2d(this.goal, s.pos) < 1.6) {
        const kind = this.poi.kind,
          stay =
            kind === 'sniper'
              ? this.sniper
                ? 9 + this.rng.next() * 9
                : 1.5
              : kind === 'hold'
                ? 3 + this.rng.next() * 5
                : this.rng.next() * 1.6;
        if (stay > 0.8) {
          this.mode = 'hold';
          this.holdT = t + stay;
          this.crouch = kind !== 'hot' && this.rng.next() < 0.55;
          this.goal = null;
          return;
        }
      }
      this.pickGoal();
    }
  }
  private pickLane() {
    const n = [0, 0, 0];
    for (const o of this.w.soldiers) if (o !== this.s && o.alive && o.team === this.s.team) n[laneOf(o.pos.z)]++;
    const v = n.map((k, i) => (i === 1 ? 0.4 : 0) - k * 0.5 + this.rng.next() * 1.6);
    this.lane = v.indexOf(Math.max(...v));
  }
  private lastThreat() {
    let b: Memory | null = null,
      v = -1;
    for (const m of this.mem.values()) {
      const k = m.aware * 2 + m.seen * 0.5 - dist(m.pos, this.s.pos) * 0.03;
      if (m.aware > 0.3 && (!b || k > v)) {
        b = m;
        v = k;
      }
    }
    return b;
  }
  private pickGoal() {
    const s = this.s,
      w = this.w,
      L = w.map.pois;
    let best: Poi | null = null,
      bv = -1e9;
    const front = this.frontline();
    for (const p of L) {
      if (p === this.poi) continue;
      const q = v3(...p.p),
        d = dist(q, s.pos);
      if (d < 5) continue;
      let v =
        this.rng.next() * 16 -
        d * 0.22 -
        dist(q, front) * 0.16 +
        (laneOf(q.z) === this.lane ? 15 : 0) +
        (q.y > 2 ? 15 : 0);
      if (p.kind === 'sniper') v += this.sniper ? 22 : -5;
      if (p.kind === 'hold') v += this.sniper ? 4 : 1;
      if (p.kind === 'hot') v += this.sniper ? -8 : 5;
      for (const b of w.soldiers)
        if (
          b !== s &&
          b.team === s.team &&
          b.alive &&
          (b as Soldier & { goalAt?: V3 }).goalAt &&
          dist((b as Soldier & { goalAt?: V3 }).goalAt!, q) < 4
        )
          v -= 14;
      if (v > bv) {
        bv = v;
        best = p;
      }
    }
    if (best) {
      if (this.rng.next() < 0.3) this.pickLane();
      this.poi = best;
      this.crouch = false;
      const r = best.kind === 'hot' ? 1.4 : 0.25;
      if (!this.go(add(v3(...best.p), v3((this.rng.next() - 0.5) * r * 2, 0, (this.rng.next() - 0.5) * r * 2))))
        this.go(v3(...best.p));
    }
  }
  /** Where the fight is: the average of enemy positions, blurred, like a radio callout rather than a wallhack. */
  private frontline() {
    let n = 0,
      x = 0,
      z = 0;
    for (const o of this.w.soldiers)
      if (o.alive && o.team !== this.s.team) {
        x += o.pos.x;
        z += o.pos.z;
        n++;
      }
    return n ? v3((x / n) * 0.75 + this.rng.gauss() * 6, 0, (z / n) * 0.75 + this.rng.gauss() * 6) : v3();
  }
  private go(p: V3) {
    const q = this.nav.near(p);
    if (!q) return false;
    const path = this.nav.path(this.s.pos, q);
    if (!path) return false;
    this.path = path;
    this.pi = 1;
    this.goal = q;
    (this.s as Soldier & { goalAt?: V3 }).goalAt = q;
    return true;
  }
  private takeCover(from: V3) {
    const s = this.s,
      w = this.w,
      eye = add(from, v3(0, 1.6, 0));
    let best: V3[] | null = null,
      bl = 14;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283 + this.rng.next(),
        r = 2 + (i % 3) * 2.6;
      const q = this.nav.near(v3(s.pos.x + Math.cos(a) * r, s.pos.y, s.pos.z + Math.sin(a) * r), {
        x: 0.5,
        y: 0.8,
        z: 0.5,
      });
      if (!q || !w.col.blocked(add(q, v3(0, 1.0, 0)), eye)) continue;
      const p = this.nav.path(s.pos, q);
      if (!p) continue;
      const l = Nav.length(p) + (w.col.blocked(add(q, v3(0, 1.6, 0)), eye) ? 0 : 2);
      if (l < bl) {
        bl = l;
        best = p;
      }
    }
    if (!best) return false;
    this.path = best;
    this.pi = 1;
    this.goal = best[best.length - 1];
    this.mode = 'cover';
    this.coverT = w.time;
    return true;
  }
  private newError() {
    const a = this.rng.next() * 6.283;
    this.errY = Math.cos(a);
    this.errP = Math.sin(a) * 0.55;
  }

  // ---- hands, every tick ----
  private act() {
    const s = this.s,
      w = this.w,
      c = s.cmd,
      k = this.skill,
      def = s.def,
      t = w.time;
    let b = 0,
      wantYaw = this.yaw,
      wantPitch = 0,
      turn = k.turn * 0.62;
    let mx = 0,
      mz = 0;
    const tm = this.target >= 0 ? this.mem.get(this.target)! : null,
      to = this.target >= 0 ? w.soldiers[this.target] : null;
    const primary = s.cur === 0;
    // Where do my feet want to go?
    let dir: V3 | null = null;
    const moving =
      this.pi < this.path.length &&
      this.mode !== 'hold' &&
      (this.mode !== 'engage' || (this.sniper ? false : dist(tm?.pos || s.pos, s.pos) > 24));
    if (moving) {
      let p = this.path[this.pi];
      while (dist2d(p, s.pos) < 0.4 && Math.abs(p.y - s.pos.y) < 1.3 && ++this.pi < this.path.length)
        p = this.path[this.pi];
      if (this.pi < this.path.length) dir = norm(v3(p.x - s.pos.x, 0, p.z - s.pos.z));
    }
    const remain = dir && this.goal ? dist2d(this.goal, s.pos) : 0;
    if (to && tm && to.alive) {
      // Engaged: converge on the target, lead it, fire in bursts.
      const d = dist(to.pos, s.pos),
        eye = s.eye();
      this.lockT += TICK;
      if (tm.visible) this.err = Math.max(0, this.err - this.err * k.settle * TICK * (s.ads > 0.8 ? 1.25 : 0.8));
      this.err = Math.min(
        1,
        this.err + (Math.abs(s.vel.x) + Math.abs(s.vel.z)) * 0.02 * TICK + (t - s.lastHurt < 0.15 ? 0.9 * TICK : 0),
      );
      if (this.rng.next() < TICK * 1.6) this.newError();
      let crowd = 0;
      for (const o of w.soldiers)
        if (o !== s && o.isBot && o.team === s.team && o.alive && (o as Soldier & { aimAt?: number }).aimAt === to.id)
          crowd++;
      const errDeg =
        (k.errMin + (k.err0 - k.errMin) * this.err) *
        (1 + crowd * 0.22) *
        (this.sniper && primary ? 0.55 : 1) *
        clamp(12 / d, 0.55, 1.6);
      const lead = d / def.velocity + 0.02,
        aimH = tm.head
          ? to.height - 0.17
          : this.sniper
            ? to.height * 0.72
            : to.height * (0.66 + 0.1 * Math.sin(this.lockT * 2)),
        aim = v3(
          to.pos.x + to.vel.x * lead,
          to.pos.y + aimH + 0.5 * def.drop * lead * lead,
          to.pos.z + to.vel.z * lead,
        ),
        a = anglesTo(eye, aim),
        E = (errDeg * Math.PI) / 180;
      wantYaw = a.yaw + this.errY * E - s.recY * k.comp;
      wantPitch = a.pitch + this.errP * E - s.recP * k.comp;
      turn = k.turn * 1.6;
      const off = Math.hypot(wrap(a.yaw - s.aimYaw()), a.pitch - s.aimPitch()),
        size = Math.atan2(this.sniper && primary ? 0.24 : 0.42, d) + E * 0.8;
      const wantAds = primary ? (this.sniper ? d > 5 : d > 5.5) : d > 9;
      if (wantAds) b |= BTN.ADS;
      const ready = !wantAds || s.ads > (this.sniper ? 0.98 : 0.75);
      if (this.sniper && s.ads > 0.9) b |= BTN.STEADY;
      if (d < 1.9 && s.meleeCd <= 0) b |= BTN.MELEE;
      this.rest -= TICK;
      if (tm.visible && ready && off < size && s.wstate === 'ready' && this.rest <= 0) {
        if (def.auto) {
          if (this.burst <= 0) this.burst = (d < 12 ? 9 : d < 28 ? 5 : 3) * k.burst * (0.7 + this.rng.next() * 0.7);
          b |= BTN.FIRE;
          this.burst -= (def.rpm / 60) * TICK;
          if (this.burst <= 0) this.rest = (d < 12 ? 0.06 : 0.16 + d * 0.005) * (1.6 - k.burst * 0.5);
        } else {
          this.semi -= TICK;
          if (this.semi <= 0) {
            b |= BTN.FIRE;
            this.semi = def.bolt ? 0.1 : (0.16 + 0.12 * this.rng.next()) * (1.7 - k.burst * 0.6);
            if (this.sniper && primary) this.rest = 0.15;
          }
        }
      }
      if (s.slot.ammo === 0 && primary && s.slots[1].ammo > 0 && d < 22 && s.next < 0) b |= BTN.SECONDARY;
      // Footwork: strafe in the open, close distance indoors, plant for long shots.
      this.strafeT -= TICK;
      if (this.strafeT <= 0) {
        this.strafeT = 0.35 + this.rng.next() * 0.8;
        this.strafe = this.rng.pick([-1, -1, 1, 1, 0]);
        this.crouch = d > 16 && this.rng.next() < 0.3;
      }
      const side = this.sniper && primary && d > 14 ? 0 : this.strafe * (d > 35 ? 0.4 : 1);
      if (dir && this.mode !== 'engage') {
        const r = this.local(dir);
        mx = r.x;
        mz = r.z;
      } else {
        mx = side;
        mz = d < 5 ? -0.4 : d > 16 && !this.sniper && d < 34 ? 0.35 : 0;
        if (this.offLedge(mx, mz)) {
          mx = -mx;
          mz = 0;
          this.strafe = -this.strafe;
          if (this.offLedge(mx, 0)) mx = 0;
        }
      }
    } else {
      this.burst = 0;
      if (!primary && s.next < 0 && s.wstate === 'ready') b |= BTN.PRIMARY;
      const threat = this.lastThreat(),
        hot = threat && t - threat.seen < 5;
      if (
        s.wstate === 'ready' &&
        primary &&
        s.slot.ammo < def.mag * 0.6 &&
        s.slot.reserve > 0 &&
        (!hot || this.mode === 'cover') &&
        t - s.lastShot > 1.2
      )
        b |= BTN.RELOAD;
      this.scanT -= TICK;
      if (this.scanT <= 0) {
        this.scanT = 0.7 + this.rng.next() * 1.5;
        this.scan = this.rng.gauss() * (this.mode === 'hold' ? 0.42 : 0.3);
      }
      if (dir) {
        const ahead = this.ahead(5.5),
          a = anglesTo(s.eye(), add(ahead, v3(0, 1.5, 0)));
        wantYaw = a.yaw + this.scan * (remain > 10 ? 0.5 : 1);
        wantPitch = clamp(a.pitch, -0.6, 0.6);
        if (hot) {
          const h = anglesTo(s.eye(), add(threat!.pos, v3(0, 1.3, 0)));
          if (Math.abs(wrap(h.yaw - a.yaw)) < 1.5 || dist(threat!.pos, s.pos) < 9) {
            wantYaw = h.yaw + this.scan * 0.3;
            wantPitch = clamp(h.pitch, -0.7, 0.7);
            if (dist(threat!.pos, s.pos) < 14 && this.mode === 'hunt') b |= BTN.ADS;
          }
        }
        const r = this.local(dir);
        mx = r.x;
        mz = r.z;
        if (
          r.z > 0.8 &&
          s.wstate !== 'reload' &&
          (!hot || this.mode === 'cover' || dist(threat!.pos, s.pos) > 18) &&
          remain > 3
        )
          b |= BTN.SPRINT;
        if (
          b & BTN.SPRINT &&
          this.mode === 'roam' &&
          remain > 9 &&
          s.sprinting &&
          s.slideCd <= 0 &&
          this.rng.next() < TICK * 0.06 * k.burst
        )
          b |= BTN.CROUCH;
        if (s.sliding > 0) b |= BTN.CROUCH;
      } else {
        const p = this.poi,
          look = this.alert && t - this.alert.t < 4 ? this.alert.p : p ? v3(p.look[0], 0, p.look[1]) : null;
        if (look) {
          const a = anglesTo(s.eye(), add(look, v3(0, 1.3, 0)));
          wantYaw = a.yaw + this.scan;
          wantPitch = clamp(a.pitch, -0.7, 0.5);
        }
        if (this.sniper && this.mode === 'hold') {
          b |= BTN.ADS;
          turn *= 0.5;
        }
      }
    }
    if ((this.crouch && (this.mode === 'hold' || this.mode === 'engage')) || (this.mode === 'cover' && !dir))
      b |= BTN.CROUCH;
    // Shoulder past team mates, then try harder if a corner has caught me.
    if (dir || mx || mz) {
      for (const o of w.soldiers)
        if (o !== s && o.alive && Math.abs(o.pos.y - s.pos.y) < 1.4) {
          const dx = s.pos.x - o.pos.x,
            dz = s.pos.z - o.pos.z,
            d2 = Math.hypot(dx, dz);
          if (d2 < 1.2 && d2 > 0.01) {
            const r = this.local(v3(dx / d2, 0, dz / d2)),
              q = (1.2 - d2) * 0.9;
            mx += r.x * q + (r.z < -0.5 ? q * (s.id > o.id ? 0.8 : -0.8) : 0);
            mz += r.z * q;
          }
        }
    }
    if (dir && w.phase === 'live') {
      this.stuck += TICK;
      if (dist(s.pos, this.last) > 0.5) {
        this.last = { ...s.pos };
        this.stuck = 0;
      }
      if (this.stuck > 0.55 && this.stuck < 2.2) {
        b |= Math.sin(this.stuck * 14) > 0.2 ? BTN.JUMP : 0;
        b &= ~BTN.CROUCH;
        mx += Math.sin(this.stuck * 5 + s.id) * 0.8;
      }
      if (this.stuck > 2.2) {
        this.stuck = 0;
        this.goal = null;
        this.path = [];
        this.poi = null;
        const n = this.nav.near(s.pos, { x: 2, y: 2, z: 2 });
        if (n) {
          this.path = [s.pos, n];
          this.pi = 1;
        }
      }
    } else this.stuck = 0;
    // Turn like a wrist: it takes a moment to get going, is fast far away, and lands softly.
    const dy = wrap(wantYaw - this.yaw),
      dp = wantPitch - this.pitch,
      top = turn * 1.4,
      gain = turn * 2.1,
      grip = 1 - Math.exp(-TICK / 0.02);
    this.spinY += (clamp(dy * gain, -top, top) - this.spinY) * grip;
    this.spinP += (clamp(dp * gain, -turn, turn) - this.spinP) * grip;
    this.yaw = wrap(this.yaw + this.spinY * TICK);
    this.pitch = clamp(this.pitch + this.spinP * TICK, -1.4, 1.4);
    c.yaw = this.yaw;
    c.pitch = this.pitch;
    const l = Math.hypot(mx, mz);
    c.mx = l > 1 ? mx / l : mx;
    c.mz = l > 1 ? mz / l : mz;
    c.buttons = b;
  }
  /** World direction → stick axes for the way I am facing. */
  private local(d: V3) {
    const sn = Math.sin(this.yaw),
      cs = Math.cos(this.yaw);
    return { x: d.x * cs - d.z * sn, z: -d.x * sn - d.z * cs };
  }
  private offLedge(mx: number, mz: number) {
    if (!mx && !mz) return false;
    const sn = Math.sin(this.yaw),
      cs = Math.cos(this.yaw),
      p = v3(this.s.pos.x + (mx * cs - mz * sn) * 0.8, this.s.pos.y + 0.5, this.s.pos.z + (-mx * sn - mz * cs) * 0.8);
    return !this.w.col.cast(p, v3(0, -1, 0), 1.3);
  }
  private ahead(r: number) {
    let p = this.s.pos,
      left = r;
    for (let i = this.pi; i < this.path.length; i++) {
      const d = dist(p, this.path[i]);
      if (d > left) return mad(p, norm(sub(this.path[i], p)), left);
      left -= d;
      p = this.path[i];
    }
    return p === this.s.pos ? mad(p, dirFrom(this.yaw, 0), 3) : mad(p, norm(sub(p, this.s.pos)), left);
  }
}
