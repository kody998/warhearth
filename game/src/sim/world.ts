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
import { WEAPONS, damageAt, type WeaponId } from './weapons';
import { BTN, type Cmd, type MatchOptions, type Phase, type SimEvent, type Surface, type Team } from './types';
import { Soldier, RADIUS, STAND, CROUCH } from './soldier';
import { makeRules, work, type Rules } from './modes';
export const TICK = 1 / 120;
const GRAV = 15.5,
  JUMP = 5.35;
export const SPEED = { walk: 4.7, sprint: 7.0, crouch: 2.5, slide: 9.4 };
const PEN: Record<Surface, number> = {
  wood: 1,
  cloth: 1.6,
  metal: 0.16,
  brick: 0.5,
  concrete: 0.42,
  dirt: 0.3,
  flesh: 1,
};
interface Bullet {
  id: number;
  who: number;
  w: WeaponId;
  p: V3;
  v: V3;
  dist: number;
  dmg: number;
  life: number;
  pens: number;
  wall: boolean;
  first: boolean;
  hit: Set<number>;
}
export class World {
  time = 0;
  tick = 0;
  soldiers: Soldier[] = [];
  events: SimEvent[] = [];
  bullets: Bullet[] = [];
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
  fullReserve(id: WeaponId) {
    return WEAPONS[id].reserve;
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
    this.emit({ type: 'boom', p: { ...p } });
    const c = add(p, v3(0, 0.6, 0));
    for (const s of this.soldiers) {
      if (!s.alive) continue;
      const t = add(s.pos, v3(0, 1, 0)),
        d = dist(c, t);
      if (d > 13) continue;
      const dmg = 260 * (1 - d / 13) * (this.col.blocked(c, t) ? 0.3 : 1);
      if (dmg > 5) this.hurt(s, this.foe(by, s) ? by : s, dmg, 'torso', t, norm(sub(t, c)), 'blast', false);
    }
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
    s.order = null;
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
      s.prevButtons = s.cmd.buttons;
      if (this.time - s.lastHurt > 4.2 && s.health < 100) s.health = Math.min(100, s.health + 42 * TICK);
    }
    this.separate();
    for (let i = this.bullets.length - 1; i >= 0; i--) if (!this.fly(this.bullets[i])) this.bullets.splice(i, 1);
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
    sp *= 1 - 0.34 * s.stagger;
    if (s.sliding > 0 && s.grounded) {
      s.sliding -= dt;
      const k = Math.exp(-1.45 * dt);
      s.vel.x = s.vel.x * k + wx * 2.2 * dt;
      s.vel.z = s.vel.z * k + wz * 2.2 * dt;
      if (Math.hypot(s.vel.x, s.vel.z) < 3) s.sliding = 0;
    } else {
      s.sliding = Math.min(s.sliding, 0);
      const tx = wx * sp,
        tz = wz * sp,
        dx = tx - s.vel.x,
        dz = tz - s.vel.z,
        dl = Math.hypot(dx, dz),
        acc = (s.grounded ? (l > 0.05 ? 62 : 48) : 13) * dt;
      if (dl > acc) {
        s.vel.x += (dx / dl) * acc;
        s.vel.z += (dz / dl) * acc;
      } else {
        s.vel.x = tx;
        s.vel.z = tz;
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
        s.vel.y = JUMP;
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
    s.vel.y = s.grounded && s.vel.y <= 0 ? -1.2 : Math.max(-28, s.vel.y - GRAV * dt);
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
        if (vy < -11.5) this.hurt(s, s, (-vy - 11.5) * 14, 'limb', s.pos, v3(0, -1, 0), 'melee', false);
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
    return { from: { ...s.pos }, to, t: 0, dur: 0.2 + rise * 0.15 };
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
      if (s.wstate === 'reload') s.needBolt = false;
      if (s.wstate === 'bolt') s.needBolt = false;
      s.wstate = 'ready';
    }
    if (s.wstate === 'reload' && !s.reloadFed && s.wt >= s.wdur * 0.68) {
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
        s.wdur = s.reloadEmpty ? w.reloadEmpty : w.reload;
        s.reloadFed = false;
        this.emit({ type: 'reload', who: s.id, empty: s.reloadEmpty, time: s.wdur });
        return;
      }
      const want = w.auto ? pull : s.fireBuf > 0;
      if (want && s.sprintT <= 0.02) {
        if (k.ammo <= 0) {
          if (hit(BTN.FIRE)) this.emit({ type: 'dry', who: s.id });
          s.fireBuf = 0;
        } else if (this.time >= s.nextShot && !s.needBolt) this.fire(s);
      }
    } else if (s.wstate === 'reload' && hit(BTN.FIRE) && k.ammo > 0 && s.wt < s.wdur * 0.5) {
      s.wstate = 'ready';
    }
  }
  private fire(s: Soldier) {
    const w = s.def,
      k = s.slot;
    s.fireBuf = 0;
    k.ammo--;
    s.nextShot = Math.max(s.nextShot + 60 / w.rpm, this.time + 60 / w.rpm - TICK);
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
    this.emit({ type: 'shot', who: s.id, weapon: w.id, origin: o, dir: d, last: k.ammo === 0 });
    const blt: Bullet = {
      id: this.bid++,
      who: s.id,
      w: w.id,
      p: o,
      v: mul(d, w.velocity),
      dist: 0,
      dmg: 1,
      life: 0.6,
      pens: 0,
      wall: false,
      first: true,
      hit: new Set(),
    };
    if (this.fly(blt)) this.bullets.push(blt);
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
    const w = WEAPONS[b.w];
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
        this.hurt(who, this.soldiers[b.who], damageAt(w, b.dist) * mult * b.dmg, part, to, d, b.w, b.wall);
        this.emit({ type: 'impact', pos: to, normal: mul(d, -1), dir: d, surface: 'flesh', weapon: b.w, exit: false });
        b.dmg *= 0.55;
        if (++b.pens > 2 || w.pen < 0.2) return stop();
        b.p = mad(to, d, 0.02);
        continue;
      }
      if (!wall) return (b.life > 0 && b.p.y > -2) || stop();
      this.emit({ type: 'impact', pos: to, normal: wall.n, dir: d, surface: wall.surface, weapon: b.w, exit: false });
      const max2 = w.pen * PEN[wall.surface];
      const depth = b.pens < 3 ? this.col.exitDepth(wall.collider, to, d, max2) : -1;
      if (depth < 0) return stop();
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
  ) {
    if (!s.alive || this.phase === 'over' || (this.time < s.protect && by !== s)) return;
    if (by !== s)
      dmg =
        this.rules.damage(dmg, part, weapon) *
        (this.opt.hard ? (weapon === 'rifle' || weapon === 'pistol' ? 2.4 : 1.7) : 1);
    s.stagger = Math.min(1, s.stagger + dmg / (part === 'limb' ? 30 : 42));
    // Every round shoves whoever it lands on.
    if (by !== s && s.grounded && s.sliding <= 0) {
      const push = Math.min(2.2, 0.35 + dmg / 32);
      s.vel.x += dir.x * push;
      s.vel.z += dir.z * push;
    }
    s.health -= dmg;
    s.lastHurt = this.time;
    s.lastHurtBy = by.id;
    s.hurtDir = { ...dir };
    if (by !== s) by.shotsHit++;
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
      dir,
    });
  }
}
