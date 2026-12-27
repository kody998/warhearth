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
import { Cover, type Nook } from './cover';
import type { Order } from './modes';
import type { Soldier } from './soldier';
import { BTN, type SimEvent } from './types';
import { WEAPONS } from './weapons';
import type { Poi } from './mapkit';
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
  /** 0 to 1: how often a bot makes the clever choice (cover, flanks, angles, patience). */
  wits: number;
  /** Seconds before a team mate's sighting reaches this bot. */
  radio: number;
  /** Share of fights in which it goes for the head. */
  head: number;
}
/** Recruit → Merciless. Reaction in seconds, aim error in degrees. */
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
    wits: 0.12,
    radio: 4,
    head: 0,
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
    wits: 0.45,
    radio: 2,
    head: 0.04,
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
    wits: 0.75,
    radio: 1.1,
    head: 0.12,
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
    wits: 0.95,
    radio: 0.6,
    head: 0.28,
  },
  {
    name: 'Merciless',
    react: 0.14,
    err0: 2.3,
    errMin: 0.27,
    settle: 5,
    turn: 13,
    fov: 1.45,
    sight: 130,
    burst: 1.25,
    comp: 0.97,
    wits: 1,
    radio: 0.3,
    head: 0.45,
  },
];
/** What one side knows. Sightings go in as they happen and reach team mates after a moment, like a shouted callout. */
export class Squad {
  seen = new Map<number, { p: V3; t: number; by: number }>();
}
interface Memory {
  aware: number;
  seen: number;
  visible: boolean;
  pos: V3;
  vel: V3;
  head: boolean;
  /** Heard about, not seen or heard first hand. */
  tip: boolean;
}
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
  /** Flank preference for this life: north, middle or south. */ private lane = 0;
  /** Where the eyes rest while moving: the far end of what can be seen along the route. */ private gaze: V3 | null =
    null;
  private goHead = false;
  private lost = -9;
  private chaseT = 0;
  private spot: { key: string; until: number } | null = null;
  private shotsHere = 0;
  private holdLook: V3 | null = null;
  private using = false;
  /** When the launcher may next come off the back, and when it came off last. */
  private boomT = 0;
  private upT = 0;
  skill: Skill;
  constructor(
    private w: World,
    private nav: Nav,
    public s: Soldier,
    private rng: Rng,
    skill: Skill,
    private squad: Squad | null = null,
    private cover: Cover | null = null,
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
  private laneOf(z: number) {
    const b = this.w.map.bounds.z;
    return z < -b * 0.34 ? 0 : z > b * 0.31 ? 2 : 1;
  }
  get sniper() {
    const g = this.s.slots[0];
    return !!g && WEAPONS[g.id].scoped;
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
      m.tip = false;
      this.alert = { p: m.pos, t: this.w.time };
      this.think = Math.min(this.think, 0.03);
      return;
    }
    if (e.type === 'boom') {
      if (dist(e.p, s.pos) < 26 && !this.alert) this.alert = { p: { ...e.p }, t: this.w.time };
      return;
    }
    if (e.type !== 'shot' && e.type !== 'step') return;
    const o = this.w.soldiers[e.who];
    if (!this.w.foe(o, s) || !o.alive) return;
    const d = dist(o.pos, s.pos),
      r = e.type === 'shot' ? (WEAPONS[e.weapon].quiet ? 17 : 48) : 15 * e.loud;
    if (d > r) return;
    const m = this.recall(o);
    if (m.visible) return;
    if (this.rng.next() > (e.type === 'shot' ? 0.5 : 0.35)) return;
    m.pos = this.fuzz(o.pos, d * (0.2 - 0.1 * this.skill.wits));
    m.tip = false;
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
      this.mem.set(
        o.id,
        (m = { aware: 0, seen: -99, visible: false, pos: { ...o.pos }, vel: v3(), head: false, tip: false }),
      );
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
      this.gaze = null;
      this.spot = null;
      this.holdLook = null;
      this.shotsHere = 0;
      this.using = false;
      this.boomT = w.time + 3 + this.rng.next() * 12;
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
      if (!w.foe(o, s)) continue;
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
        m.tip = false;
        if (m.aware >= 0.35) m.seen = w.time;
        if (m.aware >= 1) this.squad?.seen.set(o.id, { p: { ...o.pos }, t: w.time, by: s.id });
      } else if (w.time - m.seen > 1.2) m.aware = Math.max(0, m.aware - dt * 0.12);
      m.visible = vis;
    }
    if (this.squad)
      for (const [id, r] of this.squad.seen) {
        const age = w.time - r.t;
        if (r.by === s.id || age < k.radio || age > 5 || !w.soldiers[id].alive) continue;
        const m = this.recall(w.soldiers[id]);
        if (m.visible || m.seen >= r.t) continue;
        m.pos = this.fuzz(r.p, 1.5 + k.radio);
        m.seen = r.t;
        m.tip = true;
        m.aware = Math.max(m.aware, 0.34);
      }
    this.look();
  }
  /** Walks the route ahead with the eyes and stops at the last place in view: that is the corner someone will come round. */
  private look() {
    const s = this.s,
      eye = s.eye();
    this.gaze = null;
    if (this.pi >= this.path.length || this.skill.wits < this.rng.next() * 0.3) return;
    const reach = 5 + 13 * this.skill.wits;
    let g: V3 | null = null;
    for (let r = 3; r <= reach; r += 2.5) {
      const p = add(this.ahead(r), v3(0, 1.45, 0));
      if (this.w.col.blocked(eye, p)) {
        g = p;
        break;
      }
      g = p;
    }
    this.gaze = g;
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
        if (mate !== s && mate.alive && !w.foe(mate, s) && (mate as Soldier & { aimAt?: number }).aimAt === id)
          v -= 0.5;
      if (v > bs) {
        bs = v;
        best = id;
      }
    }
    if (best !== this.target) {
      if (best >= 0) {
        // Turning onto someone who was already half expected starts closer to on target than a surprise does.
        this.err = Math.min(
          1,
          0.45 + Math.abs(wrap(anglesTo(s.eye(), this.w.soldiers[best].pos).yaw - this.yaw)) * 1.2,
        );
        this.lockT = 0;
        this.newError();
        this.burst = 0;
        this.rest = 0;
        this.goHead = this.rng.next() < this.skill.head;
      } else {
        this.lost = t;
        this.chaseT = 0;
      }
      this.target = best;
    }
    (s as Soldier & { aimAt?: number }).aimAt = best;
    const k = this.skill,
      dry = s.slot.ammo === 0 || s.wstate === 'reload',
      empty = s.slots.every((q) => q.ammo + q.reserve === 0),
      threat = this.lastThreat(),
      order = (s.order = w.phase === 'live' ? w.rules.order(s) : null),
      rush = order?.rush ?? 0;
    this.using = false;
    if (this.target >= 0) {
      const m = this.mem.get(this.target)!,
        d = dist(m.pos, s.pos);
      let seen = 0;
      for (const q of this.mem.values()) if (q.visible && q.aware > 0.6) seen++;
      const losing = s.health < 30 + 32 * k.wits && t - s.lastHurt < 1.2 && w.soldiers[this.target].health > s.health,
        back =
          !empty &&
          rush < 0.8 &&
          ((dry && (d > 6 || s.slots[s.cur ^ 1].ammo === 0)) ||
            losing ||
            (seen > 1 && d > 9 && this.rng.next() < k.wits * 0.5) ||
            (this.sniper && s.needBolt && d > 10 && this.rng.next() < k.wits * 0.5));
      if (back && this.mode !== 'cover' && t - this.coverT > 2.6 && this.rng.next() < 0.12 + 0.88 * k.wits)
        if (this.takeCover(m.pos)) return;
      if (this.mode !== 'cover' || t - this.coverT > 1.8 || this.pi >= this.path.length) {
        if (this.mode !== 'engage') this.shotsHere = s.shotsFired;
        this.mode = 'engage';
      }
      if (rush >= 0.6 && order && this.pi >= this.path.length) this.go(order.p);
      return;
    }
    // Nobody in sight. Mend and reload first if somebody was just there.
    if (this.mode === 'cover') {
      const mend = s.health < 55 + 30 * k.wits && t - s.lastHurt < 6,
        load = s.wstate === 'reload' || (s.slot.ammo < s.def.mag * 0.5 && s.slot.reserve > 0);
      if (t - this.coverT < 6.5 && (mend || load) && rush < 0.8) return;
      this.mode = 'roam';
      this.goal = null;
      this.path = [];
      // Come back from a different place than the one they saw me leave.
      if (threat && t - threat.seen < 9 && rush < 0.5 && this.rng.next() < k.wits && this.repeek(threat.pos)) return;
    }
    if (this.mode === 'engage') {
      // They stepped out of view. Hold the corner a moment, or go after them.
      this.mode = 'roam';
      this.path = [];
      this.goal = null;
      if (threat && !threat.tip && rush < 0.5 && !empty) {
        const wait = this.sniper || this.rng.next() < 0.25 + 0.35 * k.wits;
        if (wait) {
          this.mode = 'hold';
          this.holdLook = { ...threat.pos };
          this.holdT = t + (this.sniper ? 2.5 : 0.8) + this.rng.next() * 1.8;
          this.crouch = this.rng.next() < 0.3;
          return;
        }
      }
    }
    const near = threat ? dist(threat.pos, s.pos) : 99,
      mates = threat && threat.tip ? this.chasing(threat.pos) : 0,
      chase =
        !!threat &&
        t - threat.seen < 7 &&
        threat.aware > 0.3 &&
        !(this.mode === 'hold' && (this.sniper || t < this.holdT)) &&
        (threat.tip ? near < 22 && mates < 2 : true) &&
        (order ? near < 16 - 14 * rush : true);
    if (chase) {
      if (
        s.slot.ammo < s.def.mag * 0.35 &&
        s.slot.reserve > 0 &&
        t - threat!.seen > 0.6 &&
        s.wstate === 'ready' &&
        t - this.coverT > 4 &&
        this.takeCover(threat!.pos)
      )
        return;
      if (this.mode !== 'hunt' || t > this.repathT) {
        this.repathT = t + 1.2 + this.rng.next() * 0.6;
        if (this.sniper && near > 18) {
          this.mode = 'hold';
          this.path = [];
          this.goal = null;
          this.holdLook = { ...threat!.pos };
          this.holdT = t + 3;
        } else if (this.approach(threat!.pos)) this.mode = 'hunt';
      }
      if (this.mode === 'hunt' && dist2d(threat!.pos, s.pos) < 1.8) {
        threat!.seen = -99;
        threat!.aware = 0;
        this.mode = 'roam';
        this.goal = null;
      }
      return;
    }
    if (this.mode === 'hunt') {
      this.mode = 'roam';
      this.goal = null;
    }
    if (order) {
      this.obey(order);
      return;
    }
    if (this.mode === 'hold') {
      if (t < this.holdT) return;
      this.mode = 'roam';
      this.goal = null;
      this.poi = null;
      this.holdLook = null;
    }
    if (!this.goal || this.pi >= this.path.length) {
      if (this.poi && this.goal && dist2d(this.goal, s.pos) < 1.6) {
        const kind = this.poi.kind,
          stay =
            kind === 'sniper'
              ? this.sniper
                ? 7 + this.rng.next() * 9
                : 1.2
              : kind === 'hold'
                ? 2 + this.rng.next() * 4 * (0.5 + k.wits)
                : this.rng.next() * 1.4;
        if (stay > 0.8) {
          this.mode = 'hold';
          this.holdLook = null;
          this.holdT = t + stay;
          this.crouch = kind !== 'hot' && this.rng.next() < 0.55;
          this.goal = null;
          return;
        }
      }
      this.pickGoal();
    }
  }
  /** Does the job the mode has handed out. */
  private obey(o: Order) {
    const s = this.s,
      t = this.w.time,
      d = dist2d(s.pos, o.p),
      level = Math.abs(s.pos.y - o.p.y) < 1.7,
      fresh = this.spot?.key !== o.key,
      there = this.pi >= this.path.length;
    if (o.act === 'use') {
      if (d < o.r && level) {
        this.mode = 'hold';
        this.path = [];
        this.goal = null;
        this.crouch = true;
        this.using = true;
        this.holdLook = null;
        this.holdT = t + 0.5;
        this.spot = { key: o.key, until: t + 9 };
        return;
      }
      if (fresh || there || !this.goal || dist(this.goal, o.p) > 2.5) {
        this.spot = { key: o.key, until: t + 9 };
        this.mode = 'roam';
        if (!this.go(this.scatter(o.p, o.r * 0.6))) this.go(o.p);
      }
      return;
    }
    if (o.act === 'grab') {
      if (fresh || there || !this.goal || dist(this.goal, o.p) > 1.2) {
        this.spot = { key: o.key, until: t + 9 };
        this.mode = 'roam';
        this.poi = null;
        if (!this.go(o.p)) this.pickGoal();
      }
      return;
    }
    if (o.act === 'go') {
      const inside = d < o.r * 0.85 && level;
      if (inside && this.mode === 'hold' && t < this.holdT) return;
      if (inside && there) {
        this.mode = 'hold';
        this.holdLook = this.watch(o);
        this.holdT = t + 1.2 + this.rng.next() * 2;
        this.crouch = this.rng.next() < 0.6;
        this.goal = null;
        this.spot = { key: o.key, until: t + 9 };
        return;
      }
      if (fresh || there || !this.goal) {
        this.spot = { key: o.key, until: t + 9 };
        this.mode = 'roam';
        this.poi = null;
        const n = this.nook(o.p, 0, o.r * 0.8, o.face, false);
        if (!n || !this.go(n.p)) if (!this.go(this.scatter(o.p, o.r * 0.6))) this.go(o.p);
      }
      return;
    }
    // Guard: a covered place near by, facing where trouble comes from. Move on after a while.
    if (!fresh && t < this.spot!.until) {
      if (there && this.mode !== 'hold') {
        this.mode = 'hold';
        this.holdLook = this.watch(o);
        this.holdT = this.spot!.until;
        this.crouch = this.rng.next() < 0.5;
        this.goal = null;
      } else if (this.mode === 'hold' && this.rng.next() < 0.03) this.holdLook = this.watch(o);
      return;
    }
    this.spot = { key: o.key, until: t + 7 + this.rng.next() * 8 };
    this.mode = 'roam';
    this.poi = null;
    const n = this.nook(o.p, 1.5, o.r, o.face, true);
    if (!n || !this.go(n.p)) this.go(this.scatter(o.p, o.r * 0.7));
  }
  private scatter(p: V3, r: number) {
    return add(p, v3((this.rng.next() - 0.5) * r * 2, 0, (this.rng.next() - 0.5) * r * 2));
  }
  /** Something worth watching from an objective: the way in, or the thing itself. */
  private watch(o: Order): V3 | null {
    const s = this.s;
    if (o.act === 'guard' && this.rng.next() < 0.35 && dist(o.p, s.pos) > 3) return { ...o.p };
    const back = o.face ? this.nav.path(s.pos, o.face) : null;
    if (!back || back.length < 2) return o.face || null;
    let left = 6 + this.rng.next() * 5,
      p = back[0];
    for (let i = 1; i < back.length; i++) {
      const d = dist(p, back[i]);
      if (d >= left) return mad(p, norm(sub(back[i], p)), left);
      left -= d;
      p = back[i];
    }
    return p;
  }
  /** The best covered place between r0 and r1 of p. */
  private nook(p: V3, r0: number, r1: number, face: V3 | undefined, spread: boolean): Nook | null {
    if (!this.cover) return null;
    let best: Nook | null = null,
      bv = -1e9;
    for (const n of this.cover.near(p, r1)) {
      if (Math.abs(n.p.y - p.y) > 1.7 && !spread) continue;
      const d = dist(n.p, p);
      if (d < r0) continue;
      let v = this.rng.next() * (2.2 - this.skill.wits) - dist(n.p, this.s.pos) * 0.03;
      if (face) v += [0, 1.3, 0.5][Cover.from(n, face)];
      if (n.lo) v += 0.4;
      for (const m of this.w.soldiers) {
        const g = (m as Soldier & { goalAt?: V3 }).goalAt;
        if (m !== this.s && m.alive && !this.w.foe(m, this.s) && (dist(m.pos, n.p) < 2.4 || (g && dist(g, n.p) < 2.4)))
          v -= 2.5;
      }
      if (v > bv) {
        bv = v;
        best = n;
      }
    }
    return best;
  }
  private chasing(p: V3) {
    let n = 0;
    for (const m of this.w.soldiers) {
      const g = (m as Soldier & { goalAt?: V3 }).goalAt;
      if (m !== this.s && m.alive && !this.w.foe(m, this.s) && g && dist(g, p) < 5) n++;
    }
    return n;
  }
  /** Goes for a known enemy, round the side when there is a way that keeps out of their view. */
  private approach(p: V3) {
    const s = this.s,
      d = dist(p, s.pos);
    if (this.cover && d > 11 && this.rng.next() < this.skill.wits * (this.chasing(p) ? 0.9 : 0.5)) {
      const from = add(p, v3(0, 1.5, 0)),
        base = Math.atan2(s.pos.z - p.z, s.pos.x - p.x);
      let best: V3[] | null = null,
        bl = d * 2.1 + 6,
        tries = 0;
      const L = this.cover.near(p, 13);
      for (let i = 0; i < 26 && tries < 5 && L.length; i++) {
        const n = L[this.rng.int(L.length)],
          a = Math.abs(wrap(Math.atan2(n.p.z - p.z, n.p.x - p.x) - base));
        if (a < 0.8 || a > 2.4 || dist(n.p, p) < 5 || !this.w.col.blocked(add(n.p, v3(0, 1.4, 0)), from)) continue;
        tries++;
        const p1 = this.nav.path(s.pos, n.p),
          p2 = p1 && this.nav.path(n.p, p);
        if (!p1 || !p2) continue;
        const l = Nav.length(p1) + Nav.length(p2);
        if (l < bl) {
          bl = l;
          best = [...p1, ...p2.slice(1)];
        }
      }
      if (best) {
        this.path = best;
        this.pi = 1;
        this.goal = best[best.length - 1];
        (s as Soldier & { goalAt?: V3 }).goalAt = this.goal;
        this.repathT = this.w.time + 3.5;
        return true;
      }
    }
    return this.go(p);
  }
  /** After mending: look at the same spot from a few steps to the side. */
  private repeek(p: V3) {
    if (!this.cover) return false;
    const from = add(p, v3(0, 1.4, 0));
    let best: Nook | null = null,
      bv = 0.4;
    for (const n of this.cover.near(this.s.pos, 6.5)) {
      const d = dist(n.p, this.s.pos);
      if (d < 1.6 || this.w.col.blocked(add(n.p, v3(0, 1.6, 0)), from)) continue;
      const v = this.rng.next() + [0, 1.2, 0.2][Cover.from(n, p)] - d * 0.05;
      if (v > bv) {
        bv = v;
        best = n;
      }
    }
    if (!best || !this.go(best.p)) return false;
    this.mode = 'hunt';
    this.repathT = this.w.time + 2.4;
    return true;
  }
  private pickLane() {
    const n = [0, 0, 0];
    for (const o of this.w.soldiers) if (o.alive && !this.w.foe(o, this.s) && o !== this.s) n[this.laneOf(o.pos.z)]++;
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
        (this.laneOf(q.z) === this.lane ? 15 : 0) +
        (q.y > 2 && w.map.deck === 0 ? 15 : 0);
      if (p.kind === 'sniper') v += this.sniper ? 22 : -5;
      if (p.kind === 'hold') v += this.sniper ? 4 : 1;
      if (p.kind === 'hot') v += this.sniper ? -8 : 5;
      for (const b of w.soldiers)
        if (
          b !== s &&
          b.alive &&
          !w.foe(b, s) &&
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
      if (o.alive && this.w.foe(o, this.s)) {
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
  /** The nearest place that puts something solid between me and them, that I can reach without crossing their view for long. */
  private takeCover(from: V3) {
    const s = this.s,
      w = this.w,
      eye = add(from, v3(0, 1.6, 0));
    let best: V3[] | null = null,
      bl = 13,
      tries = 0;
    const L = (this.cover?.near(s.pos, 8.5) || [])
      .map((n) => ({ n, k: Cover.from(n, from), d: dist(n.p, s.pos) }))
      .filter((q) => q.d > 0.9)
      .sort((a, b) => a.d - a.k * 1.2 - (b.d - b.k * 1.2));
    for (const { n, k } of L) {
      if (tries > 7) break;
      if (!w.col.blocked(add(n.p, v3(0, 1.0, 0)), eye)) continue;
      tries++;
      const p = this.nav.path(s.pos, n.p);
      if (!p) continue;
      const tall = w.col.blocked(add(n.p, v3(0, 1.6, 0)), eye),
        l = Nav.length(p) + (tall ? 0 : 1.5) - k * 0.6 + (dist(n.p, from) < 5 ? 5 : 0);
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
      (this.mode !== 'engage' ||
        (s.order?.rush ?? 0) >= 0.6 ||
        (this.sniper ? false : dist(tm?.pos || s.pos, s.pos) > clamp(def.reach, 7, 24)));
    if (moving) {
      let p = this.path[this.pi];
      while (dist2d(p, s.pos) < 0.4 && Math.abs(p.y - s.pos.y) < 1.3 && ++this.pi < this.path.length)
        p = this.path[this.pi];
      // Knocked off the route onto a lower level: find another way.
      if (
        this.pi < this.path.length &&
        p.y - s.pos.y > 1.7 &&
        dist2d(p, s.pos) < 1.4 &&
        s.grounded &&
        this.goal &&
        t > this.wanderT
      ) {
        this.wanderT = t + 1;
        this.go(this.goal);
        p = this.path[this.pi] || p;
      }
      if (this.pi < this.path.length) dir = norm(v3(p.x - s.pos.x, 0, p.z - s.pos.z));
    }
    const remain = dir && this.goal ? dist2d(this.goal, s.pos) : 0;
    if (to && tm && to.alive) {
      // Engaged: converge on the target, lead it, fire in bursts.
      const at = tm.visible ? to.pos : tm.pos,
        d = dist(at, s.pos),
        eye = s.eye(),
        dry = s.slots.every((q) => q.ammo === 0) && s.slots.every((q) => q.reserve === 0);
      this.lockT += TICK;
      if (tm.visible) this.err = Math.max(0, this.err - this.err * k.settle * TICK * (s.ads > 0.8 ? 1.25 : 0.8));
      this.err = Math.min(
        1,
        this.err + (Math.abs(s.vel.x) + Math.abs(s.vel.z)) * 0.02 * TICK + (t - s.lastHurt < 0.15 ? 0.9 * TICK : 0),
      );
      if (this.rng.next() < TICK * 1.6) this.newError();
      let crowd = 0;
      for (const o of w.soldiers)
        if (o !== s && o.isBot && !w.foe(o, s) && o.alive && (o as Soldier & { aimAt?: number }).aimAt === to.id)
          crowd++;
      const errDeg =
        (k.errMin + (k.err0 - k.errMin) * this.err) *
        (1 + crowd * 0.22) *
        (def.scoped ? (def.bolt ? 0.55 : 0.7) : def.round ? 0.7 : 1) *
        clamp(12 / d, 0.55, 1.6);
      const shell = def.round,
        // Never near enough to catch its own blast.
        clear = shell ? Math.max(shell.arm + 1.5, shell.radius * 0.8) : 0,
        lead = d / def.velocity + 0.02,
        aimH = shell
          ? // At the feet, where the blast reaches whoever it misses; at whatever hides someone who has ducked away.
            tm.visible && d > clear
            ? to.height * (shell.hop === undefined ? 0.2 : 0.45)
            : 1.1
          : tm.head
            ? to.height - 0.17
            : this.sniper
              ? to.height * 0.72
              : this.goHead
                ? to.height - 0.2
                : to.height * (0.66 + 0.1 * Math.sin(this.lockT * 2)),
        aim = v3(
          at.x + (tm.visible ? to.vel.x * lead : 0),
          at.y + aimH + 0.5 * def.drop * lead * lead,
          at.z + (tm.visible ? to.vel.z * lead : 0),
        ),
        a = anglesTo(eye, aim),
        E = (errDeg * Math.PI) / 180;
      wantYaw = a.yaw + this.errY * E - s.recY * k.comp;
      wantPitch = a.pitch + this.errP * E - s.recP * k.comp;
      turn = k.turn * 1.6;
      const off = Math.hypot(wrap(a.yaw - s.aimYaw()), a.pitch - s.aimPitch()),
        size = Math.atan2(def.scoped ? 0.24 : def.pellets ? 0.55 : 0.42, d) + E * 0.8;
      const wantAds = d > (def.scoped ? 5 : def.reach > 20 ? 5.5 : 9);
      if (wantAds) b |= BTN.ADS;
      const ready = !wantAds || s.ads > (def.scoped ? 0.98 : 0.75);
      if (def.scoped && s.ads > 0.9) b |= BTN.STEADY;
      if (d < (dry ? 2.3 : 1.9) && s.meleeCd <= 0) b |= BTN.MELEE;
      this.rest -= TICK;
      const shown = shell
        ? (tm.visible || t - tm.seen < 4.5) &&
          d > clear &&
          (w.col.cast(eye, dirFrom(s.aimYaw(), s.aimPitch()), 9)?.t ?? 9) > Math.min(d - 1.5, shell.radius)
        : (tm.visible || t - tm.seen < 0.1 + 0.22 * k.wits) && !(def.pellets && d > 27);
      if (shown && ready && off < size && s.wstate === 'ready' && this.rest <= 0) {
        if (def.auto) {
          if (this.burst <= 0) this.burst = (d < 12 ? 9 : d < 28 ? 5 : 3) * k.burst * (0.7 + this.rng.next() * 0.7);
          b |= BTN.FIRE;
          this.burst -= (def.rpm / 60) * TICK;
          if (this.burst <= 0) this.rest = (d < 12 ? 0.06 : 0.16 + d * 0.005) * (1.6 - k.burst * 0.5);
        } else {
          this.semi -= TICK;
          if (this.semi <= 0) {
            b |= BTN.FIRE;
            this.semi = def.bolt
              ? 0.1
              : Math.max(60 / def.rpm, (0.16 + 0.12 * this.rng.next()) * (1.7 - k.burst * 0.6));
            if (def.bolt) this.rest = 0.15;
            if (s.slots[0].id === 'pistol' && s.slot.ammo + s.slot.reserve < 3) this.rest = 0.2;
          }
        }
      }
      const back = WEAPONS[s.slots[1].id];
      if (primary && back.round && back.id !== def.id) {
        // The launcher: for a knot of them, or one who has ducked behind something that will not stop it.
        if (
          s.slots[1].ammo > 0 &&
          s.next < 0 &&
          t > this.boomT &&
          d > back.round.radius * 1.5 &&
          d < back.reach * 1.9
        ) {
          let knot = 0;
          for (const [i, m] of this.mem)
            if (w.soldiers[i].alive && t - m.seen < 2 && dist(m.pos, at) < back.round.radius * 0.8) knot++;
          const ducked = !tm.visible && t - tm.seen > 0.5 && t - tm.seen < 3.5;
          if (ducked || knot > 1 || (tm.visible && this.rng.next() < TICK * 0.35 * k.wits)) {
            b |= BTN.SECONDARY;
            this.upT = t;
            this.boomT = t + (back.mag > 1 ? 9 : 14) + this.rng.next() * 12;
          }
        }
      } else if (!primary && shell && s.slots[0].id !== def.id && s.next < 0) {
        if ((s.slot.ammo === 0 || t - this.upT > 5 || d < clear) && s.slots[0].ammo + s.slots[0].reserve > 0)
          b |= BTN.PRIMARY;
      } else if (primary && s.slots[1].ammo > 0 && s.next < 0 && s.slots[1].id !== def.id)
        if (
          (def.pellets && d > 26 && back.reach >= 12) ||
          (s.slot.ammo === 0 && d < 22) ||
          (def.bolt && s.needBolt && d < 6 + 5 * k.wits)
        )
          b |= BTN.SECONDARY;
      // Footwork: strafe in the open, close distance indoors, plant for long shots.
      this.strafeT -= TICK;
      if (this.strafeT <= 0) {
        this.strafeT = 0.28 + this.rng.next() * (1.1 - 0.5 * k.wits);
        this.strafe = this.rng.next() < 0.25 * (1 - k.wits) ? 0 : -this.strafe || this.rng.pick([-1, 1]);
        if (this.rng.next() < 0.25) this.strafe = -this.strafe;
        this.crouch = this.rng.next() < (d > 16 ? 0.3 : 0.16 * k.wits);
      }
      const side = def.scoped && d > 14 ? 0 : this.strafe * (d > 35 ? 0.4 : 1);
      if (dry && s.order?.act !== 'use') {
        // Out of everything: close in and swing.
        const r = this.local(norm(v3(at.x - s.pos.x, 0, at.z - s.pos.z)));
        mx = r.x + side * 0.35;
        mz = r.z;
        b &= ~BTN.ADS;
        if (d > 4) b |= BTN.SPRINT;
        this.crouch = false;
      } else if (dir && (this.mode !== 'engage' || (s.order?.rush ?? 0) >= 0.6)) {
        const r = this.local(dir);
        mx = r.x;
        mz = r.z;
      } else {
        mx = side;
        mz =
          d < Math.min(5, def.reach * 0.6)
            ? -0.4
            : !def.scoped && !shell && d > def.reach * 1.2 && d < 40 && def.reach < 20
              ? 0.9
              : d > 16 && !def.scoped && d < 34 && k.wits < 0.6
                ? 0.35
                : 0;
        if (this.offLedge(mx, mz)) {
          mx = -mx;
          mz = 0;
          this.strafe = -this.strafe;
          if (this.offLedge(mx, 0)) mx = 0;
        }
      }
    } else {
      this.burst = 0;
      if (this.using && w.phase === 'live') b |= BTN.USE;
      if (!primary && s.next < 0 && s.wstate === 'ready' && s.slots[0].ammo + s.slots[0].reserve > 0) b |= BTN.PRIMARY;
      const threat = this.lastThreat(),
        hot = threat && t - threat.seen < 5;
      if (
        s.wstate === 'ready' &&
        primary &&
        !this.using &&
        s.slot.ammo < def.mag * (0.45 + 0.25 * k.wits) &&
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
        const a = anglesTo(s.eye(), this.gaze || add(this.ahead(5.5), v3(0, 1.5, 0)));
        wantYaw = a.yaw + this.scan * (this.gaze ? 0.35 : remain > 10 ? 0.5 : 1);
        wantPitch = clamp(a.pitch, -0.6, 0.6);
        if (hot) {
          const h = anglesTo(s.eye(), add(threat!.pos, v3(0, 1.3, 0)));
          if (Math.abs(wrap(h.yaw - a.yaw)) < 1.5 || dist(threat!.pos, s.pos) < 9) {
            wantYaw = h.yaw + this.scan * 0.3;
            wantPitch = clamp(h.pitch, -0.7, 0.7);
            if (dist(threat!.pos, s.pos) < 14 && this.mode === 'hunt' && !threat!.tip) b |= BTN.ADS;
          }
        }
        const r = this.local(dir);
        mx = r.x;
        mz = r.z;
        if (
          r.z > 0.8 &&
          s.wstate !== 'reload' &&
          (!hot ||
            this.mode === 'cover' ||
            (s.order?.rush ?? 0) >= 0.6 ||
            dist(threat!.pos, s.pos) > 12 + 8 * k.wits) &&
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
          look =
            this.alert && t - this.alert.t < 3
              ? this.alert.p
              : this.holdLook || (p ? v3(p.look[0], s.pos.y, p.look[1]) : null);
        if (look) {
          const a = anglesTo(s.eye(), add(look, v3(0, 1.3, 0)));
          wantYaw = a.yaw + this.scan;
          wantPitch = clamp(a.pitch, -0.7, 0.5);
        }
        if ((this.sniper || (this.holdLook && t - this.lost < 3)) && this.mode === 'hold' && !this.using) {
          b |= BTN.ADS;
          turn *= 0.5;
        }
      }
    }
    if ((this.crouch && (this.mode === 'hold' || this.mode === 'engage')) || (this.mode === 'cover' && !dir))
      b |= BTN.CROUCH;
    // A live grenade at my feet: get away from it, whatever else is going on.
    for (const r of w.rounds) {
      const R = WEAPONS[r.w].round!,
        by = w.soldiers[r.who];
      if (r.fuse > 1.4 || r.age < 0.12 || (by !== s && !w.foe(by, s))) continue;
      const dx = s.pos.x - r.p.x,
        dz = s.pos.z - r.p.z,
        q = Math.hypot(dx, dz);
      if (q > R.radius || Math.abs(r.p.y - s.pos.y) > 2.2 || s.id % 7 > k.wits * 7) continue;
      const a = this.local(q > 0.2 ? v3(dx / q, 0, dz / q) : v3(1, 0, 0));
      if (this.offLedge(a.x, a.z)) continue;
      mx = a.x;
      mz = a.z;
      b &= ~(BTN.CROUCH | BTN.ADS);
      if (a.z > 0.5) b |= BTN.SPRINT;
      break;
    }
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
