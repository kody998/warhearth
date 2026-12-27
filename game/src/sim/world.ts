import {
  type V3,
  v3,
  add,
  sub,
  mul,
  mad,
  len,
  norm,
  dist,
  dot,
  cross,
  clamp,
  approach,
  lerp,
  wrap,
  dirFrom,
  Rng,
  segCapsule,
} from './math';
import { Collision, solidsOf } from './collision';
import type { MapData } from './map';
import { WEAPONS, damageAt, wallDamage, type Kit, type WeaponDef, type WeaponId } from './weapons';
import { Broken, cellAt, cellOf, GIVE, wallsOf } from './walls';
import { BTN, type Cmd, type MatchOptions, type Phase, type SimEvent, type Surface, type Team } from './types';
import { Soldier, RADIUS, STAND, CROUCH, type Builds } from './soldier';
import { makeRules, work, type Rules } from './modes';
export const TICK = 1 / 120;
/** Seconds out of trouble before new guns are handed over in the field, and between one hand-over and the next. */
const KIT_QUIET = 4,
  KIT_REST = 15;
/** A loaded soldier leaves the ground with a shove and comes down harder than they went up. */
const RISE = 18.5,
  FALL = 26,
  JUMP = 5.75,
  /** Landing speed that starts to hurt: a drop of a little over four metres. */
  HARD = 14.9;
export const SPEED = { walk: 4.7, sprint: 7.0, crouch: 2.5, slide: 9.3 };
/** How briskly a kit lets its owner start, stop and turn: 1 for a carbine, two thirds for a machine gun or a rocket tube. */
export const nimble = (moveMul: number) => clamp(1.06 - (1 - moveMul) * 2.6, 0.66, 1.08);
const PEN: Record<Surface, number> = {
  wood: 1,
  cloth: 1.6,
  metal: 0.16,
  brick: 0.5,
  concrete: 0.42,
  dirt: 0.3,
  flesh: 1,
};
/** Steepest strike, as the sine of the angle off the surface, at which a round still skips away instead of digging in. */
const SKIP: Partial<Record<Surface, number>> = { metal: 0.85, concrete: 0.62, brick: 0.6, dirt: 0.22, wood: 0.24 };
/** A rocket or grenade in flight. */
export interface Round {
  id: number;
  who: number;
  w: WeaponId;
  p: V3;
  v: V3;
  age: number;
  gone: number;
  /** Set once it has knocked into something too early, or is inside a wall: seconds until it goes off. */
  fuse: number;
  /** Where a rocket is hunting towards, sideways and up. */
  hunt: [number, number];
}
interface Bullet {
  id: number;
  who: number;
  w: WeaponId;
  /** The gun it left, as built. */
  def: WeaponDef;
  p: V3;
  v: V3;
  dist: number;
  dmg: number;
  life: number;
  pens: number;
  wall: boolean;
  first: boolean;
  /** Times it has come off a wall. */
  skips: number;
  hit: Set<number>;
}
export class World {
  time = 0;
  tick = 0;
  soldiers: Soldier[] = [];
  events: SimEvent[] = [];
  bullets: Bullet[] = [];
  rounds: Round[] = [];
  /** Breakable walls that have taken damage, by index. */
  broken = new Map<number, Broken>();
  private worn = new Map<number, { dir: V3; hard: number }>();
  score: [number, number] = [0, 0];
  phase: Phase = 'warmup';
  phaseEnd = 0;
  winner: Team | -1 = -1;
  rng: Rng;
  col: Collision;
  rules: Rules;
  /** The soldier who won an everyone-for-themselves match, or -1. */
  winnerId = -1;
  private bid = 1;
  constructor(
    public map: MapData,
    public opt: MatchOptions,
  ) {
    this.rng = new Rng(opt.seed);
    this.col = new Collision(solidsOf(map));
    this.phaseEnd = opt.warmup;
    this.rules = makeRules(this, opt.mode || 'tdm', opt.scoreLimit);
  }
  /** The single test for who may shoot whom. */
  foe(a: Soldier, b: Soldier) {
    return a !== b && (!!this.rules.def.solo || a.team !== b.team);
  }
  award(s: Soldier, pts: number, text: string) {
    s.score += pts;
    this.emit({ type: 'award', who: s.id, pts, text });
  }
  /** Hands a soldier what the mode says they carry. */
  gear(s: Soldier) {
    const k = this.rules.kit(s);
    s.arm(k?.ids, k?.ammo);
  }
  regear(s: Soldier) {
    this.gear(s);
    this.emit({ type: 'swap', who: s.id, weapon: s.slots[0].id });
  }
  /**
   * Asks for a different kit. It is handed over at once when that cannot decide a fight: before the first shot,
   * between lives, or once a soldier has been out of trouble for a few seconds. Otherwise it waits for the next life.
   */
  rekit(s: Soldier, kit: Kit, builds: Builds) {
    s.want = { kit, builds };
    return this.handOver(s);
  }
  /** Seconds until a waiting kit may be handed over in the field; Infinity if only the next life will do. */
  kitIn(s: Soldier) {
    const R = this.rules.def;
    if (!s.alive || this.phase === 'warmup' || s.lastShot < s.spawnT) return R.rounds && !s.alive ? Infinity : 0;
    if (R.rounds || this.phase !== 'live') return Infinity;
    return Math.max(0, KIT_QUIET - (this.time - Math.max(s.lastShot, s.lastHurt)), KIT_REST - (this.time - s.kitT));
  }
  private handOver(s: Soldier) {
    const q = s.want;
    if (!q || (s.alive && (this.kitIn(s) > 0 || s.mantle || s.use > 0))) return false;
    s.want = null;
    s.loadout = q.kit;
    s.builds = q.builds;
    if (!s.alive) return true;
    s.kitT = this.time;
    this.gear(s);
    s.ads = 0;
    this.emit({ type: 'rekit', who: s.id, weapon: s.slots[0].id });
    return true;
  }
  /** Everybody is in place: lets the mode set out its objectives. */
  ready() {
    this.rules.begin();
  }
  endRound(winner: Team | -1, why: string) {
    if (this.phase !== 'live') return;
    if (winner >= 0) this.score[winner as Team]++;
    this.emit({ type: 'round', n: this.rules.round, winner, why });
    if (Math.max(...this.score) >= this.opt.scoreLimit) this.finish();
    else {
      this.phase = 'between';
      this.phaseEnd = this.time + 5;
      this.emit({ type: 'phase', phase: 'between' });
    }
  }
  private nextRound() {
    const r = this.rules;
    r.round++;
    if ((r.round - 1) % Math.max(1, this.opt.scoreLimit - 1) === 0) r.flip = !r.flip;
    this.bullets.length = 0;
    this.rounds.length = 0;
    this.mend();
    this.phase = 'warmup';
    for (const s of this.soldiers) s.alive = false;
    for (const s of this.soldiers) this.spawn(s);
    this.phaseEnd = this.time + 4;
    this.ready();
    this.emit({ type: 'phase', phase: 'warmup' });
  }
  private finish() {
    this.phase = 'over';
    if (this.rules.def.solo) {
      const L = [...this.soldiers].sort((a, b) => b.tally - a.tally);
      this.winnerId = L.length > 1 && L[0].tally === L[1].tally ? -1 : L[0].id;
      this.winner = -1;
    } else this.winner = this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1;
    this.phaseEnd = this.time + 9;
    this.emit({ type: 'over', winner: this.winner, id: this.winnerId });
    this.emit({ type: 'phase', phase: 'over' });
  }
  /** Did this soldier win? 1 yes, 0 drawn, -1 no. */
  result(s: Soldier) {
    if (this.rules.def.solo) return this.winnerId < 0 ? 0 : this.winnerId === s.id ? 1 : -1;
    return this.winner < 0 ? 0 : this.winner === s.team ? 1 : -1;
  }
  /** Yours and the best rival's, whatever the mode counts. */
  standing(s: Soldier): [number, number] {
    if (!this.rules.def.solo) return [this.score[s.team], this.score[1 - s.team]];
    return [s.tally, Math.max(0, ...this.soldiers.filter((o) => o !== s).map((o) => o.tally))];
  }
  /** The charge going off. Walls take most of it. */
  blast(p: V3, by: Soldier) {
    this.emit({ type: 'boom', p: { ...p }, n: v3(0, 1, 0), r: 13, weapon: null, id: 0 });
    const c = add(p, v3(0, 0.6, 0));
    this.shake(c, 13, 260, by, null, -1);
    this.bite(c, 5.5);
  }
  /** Blast damage to everyone in reach, by how much of them the walls leave exposed. */
  private shake(c: V3, r: number, max: number, by: Soldier, w: WeaponId | null, skip: number) {
    for (const s of this.soldiers) {
      if (!s.alive || s.id === skip) continue;
      const foe = this.foe(by, s);
      // Your own side is only ever in danger from the charge.
      if (w && !foe && s !== by) continue;
      const t = add(s.pos, v3(0, s.height * 0.55, 0)),
        d = Math.max(0, dist(c, t) - 0.35);
      if (d > r) continue;
      let open = 0;
      for (const h of [0.2, 0.55, 0.9]) if (!this.col.blocked(c, add(s.pos, v3(0, s.height * h, 0)))) open++;
      const dmg = max * (1 - d / r) * (0.25 + open * 0.25) * (w && s === by ? 0.55 : 1);
      if (dmg < 4) continue;
      const dir = norm(add(sub(t, c), v3(0, 0.3, 0)));
      if (w && s.grounded) {
        const k = 5.5 * (1 - d / r);
        s.vel.x += dir.x * k;
        s.vel.z += dir.z * k;
      }
      this.hurt(s, foe ? by : s, dmg, 'torso', t, dir, w ?? 'blast', false);
    }
  }
  /** Tears cells out of every breakable wall near a blast. */
  private bite(c: V3, r: number) {
    for (const w of wallsOf(this.map)) {
      if (dist(c, w.c) > r + Math.hypot(w.len, w.high) / 2) continue;
      for (let k = 0; k < w.nx * w.ny; k++) {
        const q = cellAt(w, k),
          d = dist(c, q) * (0.88 + this.rng.next() * 0.24);
        if (d < r) this.wear(w.id, k, 1500 * (1 - d / r), norm(sub(q, c)), 1);
      }
    }
  }
  /** Damages one cell of a wall. It comes out at the end of the tick, when nothing is mid-flight. */
  private wear(wall: number, cell: number, dmg: number, dir: V3, hard: number) {
    let b = this.broken.get(wall);
    if (!b) this.broken.set(wall, (b = new Broken(wallsOf(this.map)[wall])));
    if (b.gone[cell]) return;
    b.hp[cell] -= dmg;
    if (b.hp[cell] <= 0) this.worn.set(wall, { dir, hard });
  }
  private settle() {
    if (!this.worn.size) return;
    for (const [id, { dir, hard }] of this.worn) {
      const b = this.broken.get(id)!,
        cells = b.settle();
      if (!cells.length) continue;
      this.col.rebuild(b.wall, b.gone);
      this.emit({ type: 'break', wall: id, cells, dir, hard });
    }
    this.worn.clear();
    this.col.refresh();
  }
  /** Puts every wall back up. */
  mend() {
    if (!this.broken.size) return;
    for (const b of this.broken.values()) if (b.left < b.gone.length) this.col.rebuild(b.wall, null);
    this.broken.clear();
    this.worn.clear();
    this.col.refresh();
    this.emit({ type: 'mend' });
  }
  /** Sends a rocket or grenade on its way. */
  private launch(s: Soldier, w: WeaponDef, o: V3, d: V3) {
    const def = w.round!,
      right = norm(cross(d, v3(0, 1, 0))),
      // It leaves the tube beside the head, and meets the line of sight further out.
      from = add(mad(o, d, 0.35), add(mul(right, 0.09), v3(0, -0.07, 0))),
      wall = this.col.cast(o, d, 60),
      aim = norm(sub(mad(o, d, Math.max(6, wall ? wall.t : 60)), from));
    const r: Round = {
      id: this.bid++,
      who: s.id,
      w: w.id,
      p: this.col.blocked(o, from) ? { ...o } : from,
      v: mul(aim, def.speed),
      age: 0,
      gone: 0,
      fuse: def.hop !== undefined ? def.fuse! : Infinity,
      hunt: [0, 0],
    };
    this.rounds.push(r);
    this.emit({ type: 'launch', id: r.id, who: s.id, weapon: w.id, p: { ...r.p }, v: { ...r.v } });
  }
  private burstAt(r: Round, n: V3, struck = -1) {
    const def = WEAPONS[r.w].round!,
      c = mad(r.p, n, 0.12);
    this.emit({ type: 'boom', p: c, n, r: def.radius, weapon: r.w, id: r.id });
    this.shake(c, def.radius, def.dmg, this.soldiers[r.who], r.w, struck);
    this.bite(c, def.bite);
    return false;
  }
  /** Moves one round a tick. False once it has gone off. */
  private soar(r: Round): boolean {
    const w = WEAPONS[r.w],
      def = w.round!,
      by = this.soldiers[r.who];
    r.age += TICK;
    r.fuse -= TICK;
    if (r.fuse <= 0 || r.age > 7 || r.p.y < -6) return this.burstAt(r, v3(0, 1, 0));
    let sp = len(r.v);
    if (sp < 0.05) return true;
    let d = mul(r.v, 1 / sp);
    if (def.push) {
      if (r.age > 0.04) sp = Math.min(def.top, sp + def.push * TICK);
      if (def.wobble) {
        for (const i of [0, 1])
          r.hunt[i] = clamp(r.hunt[i] + (this.rng.next() - 0.5) * 34 * TICK, -1, 1) * (1 - 2.2 * TICK);
        const right = norm(cross(d, v3(0, 1, 0))),
          up = cross(right, d),
          k = (def.wobble * TICK * Math.PI) / 18;
        d = norm(add(d, add(mul(right, r.hunt[0] * k), mul(up, r.hunt[1] * k))));
      }
      r.v = mul(d, sp);
    }
    r.v.y -= def.fall * TICK;
    let left = TICK;
    for (let guard = 0; left > 1e-6 && guard < 4; guard++) {
      sp = len(r.v);
      if (sp < 0.05) return true;
      d = mul(r.v, 1 / sp);
      const max = sp * left,
        wall = this.col.cast(r.p, d, max + 0.04, false);
      let t = wall ? Math.max(0, wall.t - 0.04) : max,
        who: Soldier | null = null,
        part: 'head' | 'torso' | 'limb' = 'torso';
      const seg = mul(d, Math.max(t, 1e-3));
      let bt = 2;
      for (const o of this.soldiers) {
        if (!o.alive || !this.foe(o, by) || dist(o.pos, r.p) > 3 + max) continue;
        for (const h of o.hitboxes()) {
          const k = segCapsule(r.p, seg, h.a, h.b, h.r + 0.1);
          if (k >= 0 && k < bt) {
            bt = k;
            who = o;
            part = h.part;
          }
        }
      }
      if (who) t *= bt;
      r.p = mad(r.p, d, t);
      r.gone += t;
      left -= t / sp;
      const armed = r.gone >= def.arm;
      if (who) {
        this.hurt(who, by, armed ? def.direct : 60, part, { ...r.p }, d, r.w, false);
        if (armed) return this.burstAt(r, mul(d, -1), who.id);
        r.v = add(mul(d, -sp * 0.15), v3(0, 1, 0));
        r.fuse = Math.min(r.fuse, 0.9);
        continue;
      }
      if (!wall) return true;
      if (r.fuse < 0.05) return true;
      if (def.bore && wall.wall >= 0 && r.fuse === Infinity && armed) {
        // Straight through: a small hole on the way in, and the charge goes off just past it.
        const W = wallsOf(this.map)[wall.wall];
        for (let k = 0; k < W.nx * W.ny; k++) if (dist(cellAt(W, k), wall.p) < 0.55) this.wear(W.id, k, 9999, d, 1);
        this.wear(W.id, cellOf(W, wall.p), 9999, d, 1);
        this.emit({
          type: 'impact',
          pos: wall.p,
          normal: wall.n,
          dir: d,
          surface: wall.surface,
          weapon: r.w,
          exit: false,
          wall: true,
        });
        r.p = mad(wall.p, d, W.thick / Math.max(0.3, Math.abs(dot(d, wall.n))) + 0.1);
        r.fuse = 1.4 / sp;
        continue;
      }
      if (def.hop === undefined && armed) return this.burstAt(r, wall.n);
      // Skips off the world, losing more of its drive into the surface than along it.
      const into = dot(r.v, wall.n),
        hop = def.hop ?? 0.3;
      if (r.fuse === Infinity) r.fuse = 0.9;
      r.v = mul(mad(r.v, wall.n, -into * (1 + hop)), into < -1.5 ? 0.82 : 0.985);
      if (into < -1.2)
        this.emit({ type: 'bounce', id: r.id, p: { ...r.p }, n: wall.n, speed: -into, surface: wall.surface });
      if (wall.n.y > 0.7 && Math.abs(into) < 0.6) r.v.y = 0;
    }
    return true;
  }
  emit(e: SimEvent) {
    this.events.push(e);
  }
  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }
  addSoldier(s: Soldier) {
    s.body = this.col.makeCapsule(RADIUS, STAND / 2 - RADIUS);
    s.bodyHalf = STAND / 2 - RADIUS;
    this.soldiers.push(s);
    this.spawn(s);
    return s;
  }
  /** Hands the pulled-down recoil to whoever owns the view angles, so aim stays put while the punch settles. */
  foldRecoil(s: Soldier) {
    const a = s.absorb;
    s.absorb = 0;
    s.pitch += a;
    s.lastCmdPitch += a;
    return a;
  }
  timeLeft() {
    return Math.max(0, this.phaseEnd - this.time);
  }

  spawn(s: Soldier) {
    const R = this.rules,
      solo = !!R.def.solo,
      end = R.end(s.team),
      foes = this.soldiers.filter((o) => o.alive && this.foe(o, s)),
      mates = this.soldiers.filter((o) => o.alive && o !== s && !this.foe(o, s));
    let best = this.map.spawns[0],
      bs = -1e9;
    for (const sp of this.map.spawns) {
      if (!solo && sp.team !== -1 && sp.team !== end) continue;
      if (!solo && (this.phase === 'warmup' || R.def.rounds) && sp.team !== end) continue;
      const p = v3(...sp.p);
      let v = this.rng.next() * 6 + (!solo && sp.team === end ? 14 : 0);
      if (sp.team === -1 && !solo) v += p.x * (end ? 1 : -1) * 0.22;
      for (const f of foes) {
        const d = dist(p, f.pos);
        v -= d < 14 ? 70 : d < 30 ? (30 - d) * 1.6 : 0;
        if (d < 60 && !this.col.blocked(add(p, v3(0, 1.5, 0)), f.eye())) v -= 40;
      }
      for (const m of mates) {
        const d = dist(p, m.pos);
        if (d < 1.6) v -= 200;
        else if (d < 22) v += 2;
      }
      if (v > bs) {
        bs = v;
        best = sp;
      }
    }
    s.pos = { x: best.p[0], y: best.p[1] + 0.04, z: best.p[2] };
    s.vel = v3();
    s.yaw = s.cmd.yaw = best.yaw;
    s.pitch = s.cmd.pitch = s.lastCmdPitch = 0;
    s.alive = true;
    s.health = 100;
    s.lastHurt = -99;
    s.crouch = 0;
    s.wantCrouch = false;
    s.sliding = 0;
    s.mantle = null;
    s.recP = s.recY = s.recPv = s.recYv = s.absorb = 0;
    s.ads = 0;
    s.heat = 0;
    s.sprinting = false;
    s.sprintT = 0;
    s.protect = this.time + 1.2;
    s.spawnT = this.time;
    s.grounded = true;
    s.airTime = 0;
    s.breath = 1;
    s.use = 0;
    s.useKind = null;
    s.stagger = 0;
    s.jolt = 0;
    s.order = null;
    if (s.want) {
      s.loadout = s.want.kit;
      s.builds = s.want.builds;
      s.want = null;
    }
    this.gear(s);
    this.syncBody(s, STAND);
    this.emit({ type: 'spawn', who: s.id });
  }
  private syncBody(s: Soldier, h: number, lift = 0) {
    const half = h / 2 - RADIUS;
    if (Math.abs(half - s.bodyHalf) > 0.002) {
      s.body.setHalfHeight(half);
      s.bodyHalf = half;
    }
    s.body.setTranslation({ x: s.pos.x, y: s.pos.y + h / 2 + 0.02 + lift, z: s.pos.z });
  }

  step() {
    this.time += TICK;
    this.tick++;
    const live = this.phase === 'live';
    if (this.phase === 'warmup' && this.time >= this.phaseEnd) {
      this.phase = 'live';
      this.phaseEnd = this.time + this.opt.timeLimit;
      this.emit({ type: 'phase', phase: 'live' });
    } else if (this.phase === 'between' && this.time >= this.phaseEnd) this.nextRound();
    else if (live) {
      this.rules.step(TICK);
      if (this.phase === 'live' && this.time >= this.phaseEnd) {
        if (this.rules.def.rounds) this.endRound(this.rules.timeUp() ?? -1, 'Out of time');
        else this.finish();
      } else if (this.phase === 'live' && !this.rules.def.rounds) {
        const top = this.rules.def.solo ? Math.max(...this.soldiers.map((s) => s.tally)) : Math.max(...this.score);
        if (top >= this.opt.scoreLimit) this.finish();
      }
    }
    for (const s of this.soldiers) {
      if (!s.alive) {
        if (this.phase !== 'over' && !this.rules.def.rounds && this.time >= s.respawnAt) this.spawn(s);
        continue;
      }
      work(this, this.rules, s, TICK);
      if (s.stagger > 0) s.stagger = Math.max(0, s.stagger - TICK * 2.8);
      this.move(s, s.cmd);
      this.weapon(s, s.cmd);
      if (s.want) this.handOver(s);
      s.prevButtons = s.cmd.buttons;
      if (this.time - s.lastHurt > 4.2 && s.health < 100) s.health = Math.min(100, s.health + 42 * TICK);
    }
    this.separate();
    for (let i = this.bullets.length - 1; i >= 0; i--) if (!this.fly(this.bullets[i])) this.bullets.splice(i, 1);
    for (let i = this.rounds.length - 1; i >= 0; i--) if (!this.soar(this.rounds[i])) this.rounds.splice(i, 1);
    this.settle();
  }

  // ---------------------------------------------------------------- movement
  private move(s: Soldier, c: Cmd) {
    const dt = TICK,
      frozen =
        s.use > 0 ||
        (this.phase !== 'live' &&
          this.phase !== 'between' &&
          !(this.phase === 'warmup' && s.isBot === false && this.opt.warmup > 900));
    const b = c.buttons,
      hit = (k: number) => b & k && !(s.prevButtons & k);
    s.yaw = c.yaw;
    const dp = c.pitch - s.lastCmdPitch;
    s.lastCmdPitch = c.pitch;
    s.pitch = clamp(c.pitch, -1.5, 1.5);
    if (dp < 0 && s.recP > 0) {
      const k = Math.min(s.recP, -dp);
      s.recP -= k;
      s.absorb += k;
    }
    if (s.mantle) {
      const m = s.mantle;
      m.t += dt;
      const k = Math.min(1, m.t / m.dur),
        up = Math.min(1, k * 1.55),
        fw = clamp((k - 0.34) / 0.66, 0, 1);
      s.pos = {
        x: lerp(m.from.x, m.to.x, fw),
        y: lerp(m.from.y, m.to.y, up * (2 - up)),
        z: lerp(m.from.z, m.to.z, fw),
      };
      if (k >= 1) {
        s.mantle = null;
        const d = norm(sub(m.to, m.from));
        s.vel = v3(d.x * 3, 0, d.z * 3);
        s.grounded = true;
      }
      this.syncBody(s, s.height);
      return;
    }
    const l = Math.hypot(c.mx, c.mz),
      mx = frozen ? 0 : l > 1 ? c.mx / l : c.mx,
      mz = frozen ? 0 : l > 1 ? c.mz / l : c.mz,
      sn = Math.sin(s.yaw),
      cs = Math.cos(s.yaw);
    const wx = mx * cs - mz * sn,
      wz = -mx * sn - mz * cs,
      w = s.def,
      hs = Math.hypot(s.vel.x, s.vel.z);
    if (hit(BTN.JUMP)) s.jumpBuf = 0.13;
    s.jumpBuf -= dt;
    s.coyote = s.grounded ? 0.09 : s.coyote - dt;
    s.slideCd -= dt;
    const firing = !!(b & BTN.FIRE) && s.sprintT < 0.9 && s.wstate !== 'reload';
    const canSprint =
      mz > 0.45 &&
      !(b & BTN.ADS) &&
      !firing &&
      s.wstate !== 'melee' &&
      s.sliding <= 0 &&
      !(b & BTN.CROUCH && s.crouch > 0.5);
    if (hit(BTN.CROUCH) && s.sprinting && s.grounded && hs > 5.6 && s.slideCd <= 0) {
      s.sliding = 0.78;
      s.slideCd = 1.1;
      const d = norm(v3(s.vel.x, 0, s.vel.z));
      s.slideDir = d;
      s.vel.x = d.x * SPEED.slide;
      s.vel.z = d.z * SPEED.slide;
      this.emit({ type: 'slide', who: s.id, surface: this.under(s) });
    }
    s.sprinting = !!(b & BTN.SPRINT) && canSprint && (s.grounded || s.sprinting);
    s.sprintT = approach(s.sprintT, s.sprinting ? 1 : 0, dt / (s.sprinting ? 0.14 : w.sprintOut));
    s.wantCrouch = !!(b & BTN.CROUCH) || s.sliding > 0 || s.use > 0;
    if (!s.wantCrouch && s.crouch > 0) {
      const up = this.col.cast(
        { x: s.pos.x, y: s.pos.y + s.height - 0.1, z: s.pos.z },
        v3(0, 1, 0),
        STAND - s.height + 0.16,
      );
      if (up) s.wantCrouch = true;
    }
    s.crouch = approach(s.crouch, s.wantCrouch ? 1 : 0, dt / (s.sliding > 0 ? 0.11 : 0.17));
    let sp =
      (s.sprinting ? SPEED.sprint : lerp(SPEED.walk, SPEED.crouch, s.crouch)) *
      w.moveMul *
      lerp(1, w.adsMoveMul, s.ads);
    if (!s.sprinting && mz < -0.2) sp *= 0.86;
    sp *= (1 - 0.34 * s.stagger) * (1 - 0.42 * s.jolt);
    s.jolt = Math.max(0, s.jolt - dt * 2.1);
    const brisk = nimble(w.moveMul);
    if (s.sliding > 0 && s.grounded) {
      s.sliding -= dt;
      // Boots and hip dragging: the longer it goes on the harder it bites.
      const v = Math.hypot(s.vel.x, s.vel.z) || 1,
        k = Math.max(0, 1 - ((5.6 + 8 * (1 - s.sliding / 0.78)) * dt) / v);
      s.vel.x = s.vel.x * k + wx * 1.8 * dt;
      s.vel.z = s.vel.z * k + wz * 1.8 * dt;
      if (Math.hypot(s.vel.x, s.vel.z) < 3) s.sliding = 0;
    } else {
      s.sliding = Math.min(s.sliding, 0);
      const wl = Math.hypot(wx, wz);
      if (!s.grounded) {
        // In the air there is nothing to push against: a jump goes where it was aimed, with a little steering.
        const dx = wx * sp - s.vel.x,
          dz = wz * sp - s.vel.z,
          dl = Math.hypot(dx, dz),
          acc = (wl > 0.05 ? 5.5 : 0.6) * dt;
        if (dl > acc) {
          s.vel.x += (dx / dl) * acc;
          s.vel.z += (dz / dl) * acc;
        }
      } else {
        // The first stride is immediate. Getting from a walk to a full run takes a few more, and so does pulling up
        // from one. Speed across the way you want to go is stamped out by the feet, so turning never skates.
        let gx = wx,
          gz = wz;
        // Brushing a wall, they push along it and not into it.
        if (s.brushT > 0) {
          s.brushT--;
          for (const n of s.brush) {
            const q = gx * n.x + gz * n.z;
            if (q < 0) {
              gx -= n.x * q;
              gz -= n.z * q;
            }
          }
        }
        const gl = Math.hypot(gx, gz),
          go = wl > 0.05 && gl > 0.02,
          ux = go ? gx / gl : hs > 0.01 ? s.vel.x / hs : 0,
          uz = go ? gz / gl : hs > 0.01 ? s.vel.z / hs : 0,
          want = go ? gl * sp : 0,
          run = SPEED.walk * 0.98 * w.moveMul;
        let on = s.vel.x * ux + s.vel.z * uz,
          ox = s.vel.x - ux * on,
          oz = s.vel.z - uz * on;
        const rate = want > on ? (on < 0 ? 52 : on < run ? 60 : 15) : on > run * 1.04 ? 25 : 47;
        on = approach(on, want, rate * brisk * dt);
        const off = Math.hypot(ox, oz),
          left = off > 0 ? Math.max(0, off - 44 * brisk * dt) / off : 0;
        ox *= left;
        oz *= left;
        s.vel.x = ux * on + ox;
        s.vel.z = uz * on + oz;
      }
    }
    if (s.jumpBuf > 0 && !frozen) {
      const up = this.tryMantle(s);
      if (up) {
        s.jumpBuf = 0;
        s.sliding = 0;
        s.mantle = up;
        this.emit({ type: 'mantle', who: s.id, height: up.to.y - up.from.y });
        return;
      }
      if (s.coyote > 0) {
        s.jumpBuf = 0;
        s.coyote = 0;
        // Straight back up off a landing there is no spring left in the legs.
        s.vel.y = JUMP * (1 - 0.4 * s.jolt);
        s.grounded = false;
        s.sliding = 0;
        this.emit({ type: 'jump', who: s.id });
      }
    } else if (!s.grounded && b & BTN.JUMP && s.airTime > 0.12 && mz > 0.3) {
      const up = this.tryMantle(s);
      if (up) {
        s.mantle = up;
        this.emit({ type: 'mantle', who: s.id, height: up.to.y - up.from.y });
        return;
      }
    }
    s.vel.y = s.grounded && s.vel.y <= 0 ? -1.2 : Math.max(-36, s.vel.y - (s.vel.y > 0 ? RISE : FALL) * dt);
    this.syncBody(s, s.height);
    const was = s.grounded,
      vy = s.vel.y,
      d = mul(s.vel, dt);
    if (was && vy <= 0) {
      const n = this.groundNormal(s);
      d.y = n ? -(n.x * d.x + n.z * d.z) / n.y - 0.15 * dt : -0.6 * dt;
      if (d.y > 0) {
        const k = 1 / Math.sqrt(1 + (d.y / (Math.hypot(d.x, d.z) || 1)) ** 2 * 0.55);
        d.x *= k;
        d.z *= k;
        d.y *= k;
      }
    }
    let m = this.col.move(s.body, d);
    const wantH = Math.hypot(d.x, d.z);
    // Rapier's skin can swallow a tick on flat ground when the capsule rests a hair too deep; lift it clear and go again.
    if (was && vy <= 0 && wantH > 1e-4 && !m.walls.length && Math.hypot(m.x, m.z) < wantH * 0.85) {
      this.syncBody(s, s.height, 0.012);
      m = this.col.move(s.body, v3(d.x, Math.max(0, d.y), d.z));
      m.y += 0.012;
    }
    s.pos.x += m.x;
    s.pos.y += m.y;
    s.pos.z += m.z;
    s.grounded = m.grounded && s.vel.y <= 0.01;
    if (!s.grounded) {
      s.airTime += dt;
      if (s.vel.y > 0 && m.y < s.vel.y * dt * 0.4) s.vel.y = 0;
      if (was && vy <= 0) s.vel.y = Math.min(0, m.y / dt);
    } else {
      if (!was && s.airTime > 0.16) {
        this.emit({ type: 'land', who: s.id, speed: -vy, surface: this.under(s) });
        s.jolt = Math.max(s.jolt, clamp((-vy - 2.5) / 9, 0.15, 1));
        s.vel.x *= 1 - 0.32 * s.jolt;
        s.vel.z *= 1 - 0.32 * s.jolt;
        if (vy < -HARD) this.hurt(s, s, (-vy - HARD) * 10.8, 'limb', s.pos, v3(0, -1, 0), 'melee', false);
      }
      s.airTime = 0;
    }
    if (!s.alive) return;
    const hspeed = Math.hypot(m.x, m.z) / dt;
    if (hspeed < Math.hypot(s.vel.x, s.vel.z) * 0.9)
      for (const n of m.walls) {
        const l = Math.hypot(n.x, n.z) || 1,
          q = (s.vel.x * n.x + s.vel.z * n.z) / l;
        if (q < 0) {
          if (s.brushT < 6) s.brush.length = 0;
          if (s.brush.length < 2) s.brush.push({ x: n.x / l, z: n.z / l });
          s.brushT = 6;
          s.vel.x -= (n.x / l) * q;
          s.vel.z -= (n.z / l) * q;
          if (s.sliding > 0 && q < -3) s.sliding = 0;
        }
      }
    if (s.pos.y < -5) this.hurt(s, s, 999, 'limb', s.pos, v3(0, -1, 0), 'melee', false);
    if (s.grounded && s.sliding <= 0) {
      const d = Math.hypot(m.x, m.z);
      s.stepDist += d;
      const stride = s.sprinting ? 2.15 : s.crouch > 0.5 ? 1.5 : 1.75;
      if (s.stepDist > stride) {
        s.stepDist = 0;
        s.stepSide ^= 1;
        const loud = s.sprinting ? 1 : s.crouch > 0.5 ? 0.22 : 0.55;
        this.emit({ type: 'step', who: s.id, surface: this.under(s), loud });
      }
    }
  }
  /** Walkable plane under the feet, probed slightly ahead so stairs are felt before the shin meets them. */
  private groundNormal(s: Soldier) {
    const l = Math.hypot(s.vel.x, s.vel.z) || 1,
      o = v3(s.pos.x + (s.vel.x / l) * RADIUS * 0.8, s.pos.y + 0.5, s.pos.z + (s.vel.z / l) * RADIUS * 0.8),
      h = this.col.cast(o, v3(0, -1, 0), 0.95);
    return h && h.n.y > 0.55 ? h.n : null;
  }
  under(s: Soldier): Surface {
    return this.col.cast({ x: s.pos.x, y: s.pos.y + 0.3, z: s.pos.z }, v3(0, -1, 0), 0.8)?.surface === 'concrete' &&
      this.isDirt(s.pos)
      ? 'dirt'
      : this.col.cast({ x: s.pos.x, y: s.pos.y + 0.3, z: s.pos.z }, v3(0, -1, 0), 0.8)?.surface || 'concrete';
  }
  isDirt(p: V3) {
    return p.y < 0.25 && this.map.dirt(p.x, p.z);
  }
  private tryMantle(s: Soldier) {
    const f = v3(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)),
      o = add(s.pos, v3(0, 0.55, 0));
    let h = this.col.cast(o, f, RADIUS + 0.55) || this.col.cast(add(s.pos, v3(0, 1.05, 0)), f, RADIUS + 0.55);
    if (!h || Math.abs(h.n.y) > 0.5 || dot(f, h.n) > -0.35) return null;
    const top = this.col.cast(add(mad(h.p, f, 0.28), v3(0, s.pos.y + 2.15 - h.p.y, 0)), v3(0, -1, 0), 2.1);
    if (!top || top.n.y < 0.75) return null;
    const rise = top.p.y - s.pos.y;
    if (rise < 0.5 || rise > 1.95) return null;
    const to = v3(h.p.x + f.x * 0.42, top.p.y + 0.03, h.p.z + f.z * 0.42);
    if (
      this.col.cast(add(to, v3(0, 0.15, 0)), v3(0, 1, 0), 1.1) ||
      this.col.cast(add(s.pos, v3(0, 1.6, 0)), v3(0, 1, 0), Math.max(0.05, rise - 0.3)) ||
      this.col.blocked(add(v3(s.pos.x, 0, s.pos.z), v3(0, top.p.y + 0.6, 0)), add(to, v3(0, 0.6, 0)))
    )
      return null;
    return { from: { ...s.pos }, to, t: 0, dur: 0.22 + rise * 0.19 };
  }
  private separate() {
    const L = this.soldiers;
    for (let i = 0; i < L.length; i++)
      for (let j = i + 1; j < L.length; j++) {
        const a = L[i],
          b = L[j];
        if (!a.alive || !b.alive || Math.abs(a.pos.y - b.pos.y) > 1.5) continue;
        const dx = b.pos.x - a.pos.x,
          dz = b.pos.z - a.pos.z,
          d = Math.hypot(dx, dz);
        if (d < 0.72 && d > 1e-4) {
          const k = ((0.72 - d) / d) * 0.12;
          for (const [s, q] of [
            [a, -k],
            [b, k],
          ] as const) {
            if (s.mantle) continue;
            this.syncBody(s, s.height);
            const m = this.col.move(s.body, v3(dx * q, 0, dz * q));
            s.pos.x += m.x;
            s.pos.z += m.z;
          }
        }
      }
  }

  // ---------------------------------------------------------------- weapons
  private weapon(s: Soldier, c: Cmd) {
    const dt = TICK,
      w = s.def,
      b = c.buttons,
      hit = (k: number) => !!(b & k) && !(s.prevButtons & k);
    s.swayT += dt;
    s.wt += dt;
    s.meleeCd -= dt;
    const kick = Math.exp(-w.recoil.snap * dt),
      held = this.time - s.lastShot < Math.max(0.1, 70 / w.rpm);
    s.recP += s.recPv * dt;
    s.recY += s.recYv * dt;
    s.recPv *= kick;
    s.recYv *= kick;
    if (!held) {
      const k = Math.exp(-w.recoil.recover * dt);
      s.recP *= k;
      s.recY *= k;
      s.heat = Math.max(0, s.heat - dt * 5);
    }
    const wantAds =
      !!(b & BTN.ADS) &&
      s.wstate !== 'raise' &&
      s.wstate !== 'lower' &&
      s.wstate !== 'melee' &&
      s.wstate !== 'reload' &&
      !s.mantle &&
      s.sprintT < 0.5 &&
      !(w.scoped && s.wstate === 'bolt');
    s.ads = approach(s.ads, wantAds ? 1 : 0, dt / (wantAds ? w.adsTime : w.adsTime * 0.8));
    const hold = !!(b & BTN.STEADY) && s.ads > 0.9 && w.scoped && s.breath > 0 && s.steady >= 0;
    s.breath = clamp(s.breath + (hold ? -dt / 4.5 : dt / 3), 0, 1);
    s.steady = approach(s.steady, hold ? 1 : 0, dt * 5);
    if (this.phase === 'over') return;
    const live = this.phase === 'live' || this.opt.warmup > 900;
    if (s.mantle || s.use > 0) return;
    if (s.next < 0) {
      let to = -1;
      if (hit(BTN.SWAP)) to = s.cur ^ 1;
      if (hit(BTN.PRIMARY)) to = 0;
      if (hit(BTN.SECONDARY)) to = 1;
      if (to >= 0 && to !== s.cur && s.slots[to].id !== s.slots[s.cur].id) {
        s.next = to;
        s.volley = 0;
        s.wstate = 'lower';
        s.wt = 0;
        s.wdur = w.lower;
        this.emit({ type: 'swap', who: s.id, weapon: s.slots[to].id });
      }
    }
    if (hit(BTN.MELEE) && s.meleeCd <= 0 && s.wstate !== 'lower' && live) {
      s.wstate = 'melee';
      s.wt = 0;
      s.wdur = 0.55;
      s.meleeCd = 0.75;
      s.shots = 0;
      s.volley = 0;
      this.melee(s);
    }
    if (s.wstate !== 'ready' && s.wt >= s.wdur) {
      if (s.wstate === 'lower') {
        s.cur = s.next < 0 ? s.cur : s.next;
        s.next = -1;
        s.wstate = 'raise';
        s.wt = 0;
        s.wdur = s.def.raise;
        return;
      }
      if (s.wstate === 'reload' && w.shells) {
        const k = s.slot;
        if (s.feed === 1) {
          k.ammo++;
          k.reserve--;
        }
        if (s.feed < 2) {
          const more = k.ammo < w.mag && k.reserve > 0 && !(s.fireBuf > 0 && k.ammo > 0);
          s.feed = more ? 1 : 2;
          s.wt = 0;
          s.wdur = w.shells[more ? 1 : 2];
          this.emit({ type: 'shell', who: s.id, n: k.ammo + (more ? 1 : 0), time: s.wdur, last: !more });
          return;
        }
        // An empty chamber still has to be racked.
        s.needBolt = w.bolt && s.reloadEmpty;
      } else if (s.wstate === 'reload') s.needBolt = false;
      if (s.wstate === 'bolt') s.needBolt = false;
      s.wstate = 'ready';
    }
    if (s.wstate === 'reload' && !w.shells && !s.reloadFed && s.wt >= s.wdur * 0.68) {
      const k = s.slot,
        n = Math.min(w.mag - k.ammo, k.reserve);
      k.ammo += n;
      k.reserve -= n;
      s.reloadFed = true;
    }
    if (hit(BTN.FIRE)) s.fireBuf = 0.14;
    s.fireBuf -= dt;
    const pull = !!(b & BTN.FIRE),
      k = s.slot;
    if (!pull) s.shots = 0;
    if (s.wstate === 'ready' && live) {
      if (s.needBolt && k.ammo > 0 && this.time - s.lastShot > 0.16) {
        s.wstate = 'bolt';
        s.wt = 0;
        s.wdur = w.boltTime;
        this.emit({ type: 'bolt', who: s.id });
        return;
      }
      if ((hit(BTN.RELOAD) || (k.ammo === 0 && this.time - s.lastShot > 0.22)) && k.ammo < w.mag && k.reserve > 0) {
        s.wstate = 'reload';
        s.wt = 0;
        s.reloadEmpty = k.ammo === 0;
        s.wdur = w.shells ? w.shells[0] : s.reloadEmpty ? w.reloadEmpty : w.reload;
        s.reloadFed = false;
        s.feed = 0;
        s.volley = 0;
        this.emit({ type: 'reload', who: s.id, empty: s.reloadEmpty, time: s.wdur });
        return;
      }
      const want = w.auto ? pull || s.volley > 0 : s.fireBuf > 0;
      if (want && s.sprintT <= 0.02) {
        if (k.ammo <= 0) {
          if (hit(BTN.FIRE)) this.emit({ type: 'dry', who: s.id });
          s.fireBuf = 0;
        } else if (this.time >= s.nextShot && !s.needBolt) this.fire(s);
      }
    } else if (s.wstate === 'reload' && hit(BTN.FIRE) && k.ammo > 0 && (w.shells ? s.feed < 2 : s.wt < s.wdur * 0.5)) {
      s.wstate = 'ready';
      if (w.shells) {
        s.needBolt = w.bolt && s.reloadEmpty;
        s.nextShot = Math.max(s.nextShot, this.time + 0.12);
      }
    }
  }
  private fire(s: Soldier) {
    const w = s.def,
      k = s.slot;
    s.fireBuf = 0;
    k.ammo--;
    s.nextShot = Math.max(s.nextShot + 60 / w.rpm, this.time + 60 / w.rpm - TICK);
    if (w.burst) {
      s.volley = k.ammo > 0 ? (s.volley > 0 ? s.volley : w.burst[0]) - 1 : 0;
      if (!s.volley) s.nextShot = this.time + w.burst[1];
    }
    s.lastShot = this.time;
    s.protect = 0;
    s.shotsFired++;
    const mv = clamp(Math.hypot(s.vel.x, s.vel.z) / SPEED.walk, 0, 1.4),
      air = s.grounded ? 0 : 1.6;
    const hip = (w.hipSpread + w.moveSpread * (mv + air) + s.heat * 1.2) * (1 - s.crouch * 0.25),
      spread =
        (lerp(hip, w.adsSpread + s.heat * 0.12 + (w.scoped ? air * 1.5 + mv * 0.12 : air * 0.4), s.ads ** 2) *
          Math.PI) /
        180;
    const r = spread * Math.sqrt(this.rng.next()),
      a = this.rng.next() * 6.283,
      fwd = dirFrom(s.aimYaw(), s.aimPitch()),
      right = norm(cross(fwd, v3(0, 1, 0))),
      up = cross(right, fwd),
      d = norm(add(fwd, add(mul(right, Math.cos(a) * r), mul(up, Math.sin(a) * r)))),
      o = s.eye();
    this.emit({ type: 'shot', who: s.id, weapon: w.id, origin: o, dir: d, last: k.ammo === 0, quiet: !!w.quiet });
    if (w.round) this.launch(s, w, o, d);
    else
      for (let i = 0, n = w.pellets ? w.pellets[0] : 1; i < n; i++) {
        let q = d;
        if (w.pellets) {
          // One down the middle, the rest in an even ring with a little luck in it.
          const c = i ? ((w.pellets[1] * Math.PI) / 180) * (0.35 + 0.65 * Math.sqrt(this.rng.next())) : 0,
            g = ((i + this.rng.next() * 0.8) / (n - 1)) * 6.283;
          q = norm(add(d, add(mul(right, Math.cos(g) * c), mul(up, Math.sin(g) * c))));
        }
        const blt: Bullet = {
          id: this.bid++,
          who: s.id,
          w: w.id,
          def: w,
          p: o,
          v: mul(q, w.velocity),
          dist: 0,
          dmg: 1,
          life: 0.6,
          pens: 0,
          wall: false,
          first: true,
          skips: 0,
          hit: new Set(),
        };
        if (this.fly(blt)) this.bullets.push(blt);
      }
    const bias = w.recoil.bias[s.shots % w.recoil.bias.length],
      soft = lerp(1.25, 1, s.ads) * (1 - s.crouch * 0.18),
      first = s.shots === 0 && w.auto ? 1.25 : 1;
    s.recPv += (w.recoil.up * soft * first * w.recoil.snap * (0.9 + this.rng.next() * 0.2) * Math.PI) / 180;
    s.recYv -=
      ((bias * w.recoil.side * 2 + (this.rng.next() - 0.5) * w.recoil.side) * soft * w.recoil.snap * Math.PI) / 180;
    s.shots++;
    s.heat = Math.min(6, s.heat + w.bloom * 2);
    if (w.bolt) s.needBolt = true;
  }
  /** Advances one bullet a tick: gravity, soldiers, then walls, with penetration through thin cover. */
  private fly(b: Bullet): boolean {
    const w = b.def;
    b.life -= TICK;
    b.v.y -= w.drop * TICK;
    let left = TICK,
      guard = 0;
    let seg0: Extract<SimEvent, { type: 'path' }> | null = null;
    const stop = () => {
      if (seg0) seg0.end = true;
      return false;
    };
    while (left > 1e-7 && guard++ < 6) {
      const sp = len(b.v),
        d = mul(b.v, 1 / sp),
        max = sp * left,
        wall = this.col.cast(b.p, d, max, false);
      let t = wall ? wall.t : max,
        who: Soldier | null = null,
        part: 'head' | 'torso' | 'limb' = 'torso';
      const seg = mul(d, t);
      let bt = 2;
      for (const o of this.soldiers) {
        if (!o.alive || b.hit.has(o.id) || !this.foe(o, this.soldiers[b.who])) continue;
        const cx = o.pos.x - b.p.x,
          cz = o.pos.z - b.p.z,
          along = cx * d.x + cz * d.z;
        if (along < -1.5 || along > t + 1.5 || Math.hypot(cx - d.x * along, cz - d.z * along) > 1.4) continue;
        for (const h of o.hitboxes()) {
          const k = segCapsule(b.p, seg, h.a, h.b, h.r);
          if (k >= 0 && k < bt) {
            bt = k;
            who = o;
            part = h.part;
          }
        }
      }
      if (who) t *= bt;
      const to = mad(b.p, d, t),
        ev = {
          type: 'path' as const,
          id: b.id,
          who: b.who,
          weapon: b.w,
          from: { ...b.p },
          to,
          first: b.first,
          end: false,
        };
      this.emit((seg0 = ev));
      b.first = false;
      b.dist += t;
      left -= t / sp;
      b.p = to;
      if (who) {
        const mult = part === 'head' ? w.head : part === 'limb' ? w.limb : 1;
        b.hit.add(who.id);
        this.hurt(who, this.soldiers[b.who], damageAt(w, b.dist) * mult * b.dmg, part, to, d, b.w, b.wall, b.skips > 0);
        this.emit({ type: 'impact', pos: to, normal: mul(d, -1), dir: d, surface: 'flesh', weapon: b.w, exit: false });
        b.dmg *= 0.55;
        if (++b.pens > 2 || w.pen < 0.2) return stop();
        b.p = mad(to, d, 0.02);
        continue;
      }
      if (!wall) return (b.life > 0 && b.p.y > -2) || stop();
      const soft = wall.wall >= 0 ? wallsOf(this.map)[wall.wall] : null;
      this.emit({
        type: 'impact',
        pos: to,
        normal: wall.n,
        dir: d,
        surface: wall.surface,
        weapon: b.w,
        exit: false,
        ...(soft ? { wall: true } : {}),
      });
      if (soft) this.wear(soft.id, cellOf(soft, to), wallDamage(w) * b.dmg, d, 0);
      const max2 = w.pen * (soft ? GIVE[soft.kind] * (soft.kind === 'brick' ? PEN.brick : 1) : PEN[wall.surface]);
      const depth = b.pens < 3 ? this.col.exitDepth(wall.collider, to, d, max2) : -1;
      if (depth < 0) {
        const into = -dot(d, wall.n),
          skip = SKIP[wall.surface] ?? 0;
        // A round already buried in something meets the far face from inside; it goes no further.
        if (b.skips > 1 || into <= 0 || into > skip || !wall.collider.containsPoint(mad(to, wall.n, -0.01)))
          return stop();
        // Skips off, flatter than it came in, and never quite true.
        const j = () => (this.rng.next() - 0.5) * 0.07,
          flat = norm(add(mad(d, wall.n, into * (1.55 + this.rng.next() * 0.3)), v3(j(), j(), j()))),
          lift = 0.03 - dot(flat, wall.n),
          away = lift > 0 ? norm(mad(flat, wall.n, lift)) : flat;
        this.emit({
          type: 'ricochet',
          who: b.who,
          pos: to,
          normal: wall.n,
          dir: away,
          surface: wall.surface,
          weapon: b.w,
        });
        b.skips++;
        b.dmg *= 0.82 - (0.32 * into) / skip;
        b.v = mul(away, sp * 0.72);
        b.p = mad(to, wall.n, 0.015);
        b.life = Math.max(b.life, 0.25);
        continue;
      }
      const out = mad(to, d, depth + 0.012);
      this.emit({ type: 'impact', pos: out, normal: d, dir: d, surface: wall.surface, weapon: b.w, exit: true });
      b.p = mad(out, d, 0.01);
      b.dmg *= 0.92 - (0.55 * depth) / max2;
      b.v = mul(b.v, 0.85);
      b.pens++;
      b.wall = true;
    }
    return b.life > 0 || stop();
  }
  private melee(s: Soldier) {
    let best: Soldier | null = null,
      bd = 2.1;
    const f = dirFrom(s.yaw, 0);
    for (const o of this.soldiers)
      if (o.alive && this.foe(o, s)) {
        const d = sub(o.pos, s.pos),
          l = Math.hypot(d.x, d.z);
        if (
          l < bd &&
          Math.abs(d.y) < 1.4 &&
          (d.x * f.x + d.z * f.z) / (l || 1) > 0.55 &&
          !this.col.blocked(s.eye(), add(o.pos, v3(0, 1, 0)))
        ) {
          best = o;
          bd = l;
        }
      }
    this.emit({ type: 'melee', who: s.id, hit: !!best });
    if (best) this.hurt(best, s, 100, 'torso', add(best.pos, v3(0, 1.2, 0)), f, 'melee', false);
  }
  hurt(
    s: Soldier,
    by: Soldier,
    dmg: number,
    part: 'head' | 'torso' | 'limb',
    pos: V3,
    dir: V3,
    weapon: WeaponId | 'melee' | 'blast',
    wall: boolean,
    bounce = false,
  ) {
    if (!s.alive || this.phase === 'over' || (this.time < s.protect && by !== s)) return;
    if (by !== s)
      dmg =
        this.rules.damage(dmg, part, weapon) *
        (this.opt.hard ? (weapon === 'melee' || weapon === 'blast' ? 1.7 : WEAPONS[weapon].hard) : 1);
    const gun = weapon === 'melee' || weapon === 'blast' ? null : WEAPONS[weapon];
    s.stagger = Math.min(1, s.stagger + dmg / (part === 'limb' ? 30 : 42));
    // Every round shoves whoever it lands on.
    if (by !== s && s.grounded && s.sliding <= 0) {
      const push = Math.min(2.2, 0.35 / (gun?.pellets?.[0] ?? 1) + dmg / 32);
      s.vel.x += dir.x * push;
      s.vel.z += dir.z * push;
    }
    s.health -= dmg;
    s.lastHurt = this.time;
    s.lastHurtBy = by.id;
    s.hurtDir = { ...dir };
    if (by !== s && !(gun?.pellets && by.lastHitShot === by.shotsFired)) {
      by.shotsHit++;
      by.lastHitShot = by.shotsFired;
    }
    const dead = s.health <= 0;
    this.emit({ type: 'hit', who: s.id, by: by.id, part, dmg, pos, dir, killed: dead, weapon });
    if (!dead) return;
    s.alive = false;
    s.health = 0;
    s.deaths++;
    s.streak = 0;
    s.respawnAt = this.time + this.rules.respawn;
    s.use = 0;
    if (by !== s) {
      by.kills++;
      by.streak++;
      by.score += part === 'head' ? 150 : 100;
      if (part === 'head') by.headshots++;
      if (this.phase === 'live') this.rules.onKill(s, by, weapon);
    }
    if (this.phase === 'live') this.rules.onDeath(s);
    this.emit({
      type: 'kill',
      who: s.id,
      by: by.id,
      weapon,
      head: part === 'head',
      dist: dist(s.pos, by.pos),
      wall,
      bounce,
      dir,
    });
  }
}
