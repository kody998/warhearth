import { type V3, v3, dist, dist2d, clamp, add } from './math';
import type { World } from './world';
import type { Soldier } from './soldier';
import { BOLT_GUNS, WEAPONS, type WeaponId } from './weapons';
import type { HitPart, Team } from './types';
import { BTN } from './types';
export type ModeId =
  'tdm' | 'snd' | 'ffa' | 'points' | 'ground' | 'salvage' | 'fuel' | 'elim' | 'ladder' | 'single' | 'long';
export interface ModeDef {
  id: ModeId;
  name: string;
  blurb: string;
  /** What the limit counts. */
  unit: string;
  limits: [number, number, number, number];
  limit: number;
  /** Seconds: the whole match, or one round. */
  time: number;
  /** Everyone for themselves. */
  solo?: boolean;
  /** One life a round. */
  rounds?: boolean;
  /** The mode hands out the guns, so the loadout choice is hidden. */
  armed?: boolean;
}
export const MODES: ModeDef[] = [
  {
    id: 'tdm',
    name: 'Team Deathmatch',
    blurb: 'Two sides, one number. First to the kill limit.',
    unit: 'Kill limit',
    limits: [30, 50, 75, 100],
    limit: 75,
    time: 600,
  },
  {
    id: 'snd',
    name: 'Search and Destroy',
    blurb: 'One life a round. Attackers plant the charge at A or B, defenders stop them. Sides swap at the half.',
    unit: 'Rounds to win',
    limits: [2, 3, 4, 6],
    limit: 4,
    time: 105,
    rounds: true,
  },
  {
    id: 'ffa',
    name: 'Free-for-All',
    blurb: 'Everyone against everyone.',
    unit: 'Kill limit',
    limits: [10, 15, 25, 40],
    limit: 25,
    time: 600,
    solo: true,
  },
  {
    id: 'points',
    name: 'Strongpoints',
    blurb: 'Take and hold A, B and C. Every point you own keeps paying.',
    unit: 'Score limit',
    limits: [75, 100, 150, 200],
    limit: 150,
    time: 600,
  },
  {
    id: 'ground',
    name: 'Moving Ground',
    blurb: 'One zone, and it moves every 45 seconds. Stand in it alone to score.',
    unit: 'Score limit',
    limits: [75, 100, 150, 250],
    limit: 150,
    time: 600,
  },
  {
    id: 'salvage',
    name: 'Salvage',
    blurb: 'Every kill drops a supply case. It only counts once your side picks it up.',
    unit: 'Cases',
    limits: [15, 25, 40, 60],
    limit: 40,
    time: 600,
  },
  {
    id: 'fuel',
    name: 'Fuel Run',
    blurb: 'Take their fuel can and carry it home, while yours is still there.',
    unit: 'Cans',
    limits: [1, 2, 3, 5],
    limit: 3,
    time: 600,
  },
  {
    id: 'elim',
    name: 'No Returns',
    blurb: 'One life, no charge, last side standing takes the round.',
    unit: 'Rounds to win',
    limits: [2, 3, 4, 6],
    limit: 4,
    time: 90,
    rounds: true,
  },
  {
    id: 'ladder',
    name: 'Arms Ladder',
    blurb: 'Everyone for themselves. Each kill hands you the next gun, and the last rung is a strike.',
    unit: 'Rungs',
    limits: [7, 10, 13, 16],
    limit: 10,
    time: 600,
    solo: true,
    armed: true,
  },
  {
    id: 'single',
    name: 'One Round',
    blurb: 'A pistol, one bullet, and one hit kills. Every kill earns the next bullet.',
    unit: 'Kill limit',
    limits: [10, 15, 20, 30],
    limit: 15,
    time: 480,
    solo: true,
    armed: true,
  },
  {
    id: 'long',
    name: 'Long Watch',
    blurb: 'Bolt guns and sidearms only.',
    unit: 'Kill limit',
    limits: [15, 25, 40, 60],
    limit: 25,
    time: 600,
    armed: true,
  },
];
export const modeOf = (id: ModeId) => MODES.find((m) => m.id === id) || MODES[0];

export interface Zone {
  label: string;
  p: V3;
  r: number;
  owner: Team | -1;
  /** -1 is wholly side 0, +1 wholly side 1. */
  hold: number;
  contested: boolean;
  /** Who is standing in it: counts per side. */
  inside: [number, number];
  /** Shown but not in play yet. */
  next?: boolean;
}
export interface Item {
  id: number;
  kind: 'charge' | 'can' | 'case';
  /** The side it belongs to; for a case, the side that lost a soldier. */
  team: Team;
  p: V3;
  yaw: number;
  state: 'home' | 'carried' | 'down' | 'set' | 'gone';
  carrier: number;
  /** When it changed state. */
  t: number;
  home: V3 | null;
  from: number;
}
export interface Order {
  key: string;
  p: V3;
  r: number;
  /** go: stand in it. guard: cover it from nearby. use: stand on it and work. grab: run over it. */
  act: 'go' | 'guard' | 'use' | 'grab';
  /** 0: fight first. 1: keep moving whatever happens. */
  rush: number;
  /** Where trouble comes from. */
  face?: V3;
}
export const PLANT = 3.6,
  DEFUSE = 5.5,
  FUSE = 40;
const V = (p: [number, number, number]) => v3(p[0], p[1], p[2]);
const at = (s: Soldier, p: V3, r: number) => dist2d(s.pos, p) < r && Math.abs(s.pos.y - p.y) < 1.7;

/** Rules for one match. The base class is Team Deathmatch; each mode changes what it needs. */
export class Rules {
  zones: Zone[] = [];
  items: Item[] = [];
  /** Sides have swapped ends. */
  flip = false;
  round = 1;
  respawn = 3.6;
  /** Kills are the score. Modes about something else switch this off. */
  protected killsCount = true;
  protected ids = 1;
  constructor(
    protected w: World,
    public def: ModeDef,
    public limit: number,
  ) {}
  /** 0: starts west. 1: starts east. */
  end(t: Team): Team {
    return (this.flip ? 1 - t : t) as Team;
  }
  /** A round, or the whole match, is about to begin. */
  begin() {}
  step(_dt: number) {}
  onKill(_who: Soldier, by: Soldier, _w: WeaponId | 'melee' | 'blast') {
    if (this.def.solo) by.tally++;
    else if (this.killsCount) this.w.score[by.team]++;
  }
  onDeath(_who: Soldier) {}
  /** Primary, sidearm and their ammunition, or null for the soldier's own loadout. */
  kit(_s: Soldier): { ids: [WeaponId, WeaponId]; ammo?: [number, number][] } | null {
    return null;
  }
  damage(dmg: number, _part: HitPart, _w: WeaponId | 'melee' | 'blast') {
    return dmg;
  }
  use(_s: Soldier): { kind: 'plant' | 'defuse'; need: number; p: V3 } | null {
    return null;
  }
  order(_s: Soldier): Order | null {
    return null;
  }
  /** Called when the clock runs out: the winner, or null to let the score decide. */
  timeUp(): Team | -1 | null {
    return null;
  }
  /** One line for the top of the screen. */
  status(_me: Soldier): string {
    return '';
  }
  protected alive(t: Team) {
    return this.w.soldiers.filter((s) => s.alive && s.team === t);
  }
  /** Position in the living side's list, used to hand out jobs without anyone talking. */
  protected rank(s: Soldier) {
    return this.alive(s.team).indexOf(s);
  }
  protected spawnMiddle(t: Team) {
    const L = this.w.map.spawns.filter((q) => q.team === this.end(t));
    return v3(L.reduce((a, q) => a + q.p[0], 0) / L.length, L[0].p[1], L.reduce((a, q) => a + q.p[2], 0) / L.length);
  }
  protected drop(i: Item, p: V3) {
    const h = this.w.col.cast(add(p, v3(0, 0.6, 0)), v3(0, -1, 0), 8);
    i.p = h ? { ...h.p } : { ...p };
    i.state = 'down';
    i.carrier = -1;
    i.t = this.w.time;
  }
}

class Points extends Rules {
  protected killsCount = false;
  private pay = 0;
  begin() {
    this.zones = this.w.map.points.map((z, i) => ({
      label: 'ABC'[i],
      p: V(z.p),
      r: z.r,
      owner: -1,
      hold: 0,
      contested: false,
      inside: [0, 0],
    }));
  }
  step(dt: number) {
    const w = this.w;
    for (const z of this.zones) {
      z.inside = [0, 0];
      for (const s of w.soldiers) if (s.alive && at(s, z.p, z.r)) z.inside[s.team]++;
      const [a, b] = z.inside;
      z.contested = a > 0 && b > 0;
      if (z.contested) continue;
      const n = a || b,
        t: Team = a ? 0 : 1,
        to = t ? 1 : -1;
      if (n) {
        if (z.owner === t && z.hold === to) continue;
        z.hold = clamp(z.hold + (to * dt * (1 + 0.45 * Math.min(3, n - 1))) / 4.5, -1, 1);
        if (z.owner >= 0 && z.owner !== t && z.hold * to >= 0) {
          z.owner = -1;
          w.emit({ type: 'zone', label: z.label, team: -1, by: t });
        }
        if (z.hold === to && z.owner !== t) {
          z.owner = t;
          w.emit({ type: 'zone', label: z.label, team: t, by: t });
          for (const s of w.soldiers)
            if (s.alive && s.team === t && at(s, z.p, z.r)) w.award(s, 100, `Took ${z.label}`);
        }
      } else {
        const rest = z.owner < 0 ? 0 : z.owner ? 1 : -1;
        z.hold += clamp(rest - z.hold, -dt / 7, dt / 7);
      }
    }
    this.pay += dt;
    if (this.pay >= 2.5) {
      this.pay = 0;
      for (const z of this.zones) if (z.owner >= 0) w.score[z.owner as Team]++;
    }
  }
  order(s: Soldier): Order | null {
    let best: Zone | null = null,
      bv = -1e9;
    const mates = this.alive(s.team);
    this.zones.forEach((z, i) => {
      const mine = z.owner === s.team,
        full = mine && Math.abs(z.hold) === 1;
      let v = full ? (z.inside[1 - s.team] ? 1.5 : 0.35) : 1.6;
      v -= dist(s.pos, z.p) * 0.022;
      if (s.order?.key === 'z' + i) v += 0.45;
      for (const m of mates) if (m !== s && m.order?.key === 'z' + i) v -= 0.42;
      if (v > bv) {
        bv = v;
        best = z;
      }
    });
    const z = best as Zone | null;
    if (!z) return null;
    const mine = z.owner === s.team && Math.abs(z.hold) === 1;
    return {
      key: 'z' + this.zones.indexOf(z),
      p: z.p,
      r: z.r,
      act: mine ? 'guard' : 'go',
      rush: 0.35,
      face: this.spawnMiddle((1 - s.team) as Team),
    };
  }
  status() {
    return '';
  }
}

export const GROUND_TIME = 45;
class Ground extends Rules {
  protected killsCount = false;
  private i = 0;
  private until = 0;
  private pay = 0;
  left = GROUND_TIME;
  begin() {
    this.i = 0;
    this.until = this.w.time + GROUND_TIME;
    this.place();
  }
  private place() {
    const G = this.w.map.grounds,
      mk = (i: number, next: boolean): Zone => ({
        label: next ? 'Next' : 'Hold',
        p: V(G[i % G.length].p),
        r: G[i % G.length].r,
        owner: -1,
        hold: 0,
        contested: false,
        inside: [0, 0],
        next,
      });
    this.zones = [mk(this.i, false)];
  }
  step(dt: number) {
    const w = this.w,
      G = w.map.grounds;
    this.left = Math.max(0, this.until - w.time);
    if (w.time >= this.until) {
      this.i++;
      this.until = w.time + GROUND_TIME;
      this.place();
      w.emit({ type: 'zone', label: '', team: -1, by: -1 });
    }
    if (this.left < 10 && this.zones.length < 2) {
      const n = G[(this.i + 1) % G.length];
      this.zones.push({
        label: 'Next',
        p: V(n.p),
        r: n.r,
        owner: -1,
        hold: 0,
        contested: false,
        inside: [0, 0],
        next: true,
      });
    }
    const z = this.zones[0];
    z.inside = [0, 0];
    for (const s of w.soldiers) if (s.alive && at(s, z.p, z.r)) z.inside[s.team]++;
    const [a, b] = z.inside,
      was = z.owner;
    z.contested = a > 0 && b > 0;
    z.owner = z.contested || (!a && !b) ? -1 : a ? 0 : 1;
    z.hold = z.owner < 0 ? 0 : z.owner ? 1 : -1;
    if (z.owner >= 0 && z.owner !== was) w.emit({ type: 'zone', label: z.label, team: z.owner, by: z.owner });
    if (z.owner >= 0) {
      this.pay += dt;
      if (this.pay >= 1) {
        this.pay = 0;
        w.score[z.owner as Team]++;
        for (const s of w.soldiers) if (s.alive && s.team === z.owner && at(s, z.p, z.r)) s.score += 10;
      }
    }
  }
  order(s: Soldier): Order {
    const r = this.rank(s),
      early = this.zones[1] && r % 3 === 1,
      z = early ? this.zones[1] : this.zones[0],
      full = z.inside[s.team] >= 3 && !at(s, z.p, z.r);
    return {
      key: 'g' + this.i + (early ? 'n' : ''),
      p: z.p,
      r: z.r,
      act: early || full || r % 4 === 3 ? 'guard' : 'go',
      rush: 0.4,
      face: this.spawnMiddle((1 - s.team) as Team),
    };
  }
  status() {
    return `Moves in ${Math.ceil(this.left)}`;
  }
}

class Salvage extends Rules {
  protected killsCount = false;
  onDeath(who: Soldier) {
    const i: Item = {
      id: this.ids++,
      kind: 'case',
      team: who.team,
      p: { ...who.pos },
      yaw: who.yaw,
      state: 'down',
      carrier: -1,
      t: this.w.time,
      home: null,
      from: who.id,
    };
    this.drop(i, who.pos);
    this.items.push(i);
    if (this.items.length > 24) this.items.shift();
  }
  step() {
    const w = this.w;
    this.items = this.items.filter((i) => {
      if (w.time - i.t > 40) return false;
      if (w.time - i.t < 0.35) return true;
      for (const s of w.soldiers) {
        if (!s.alive || !at(s, i.p, 1.25)) continue;
        const won = s.team !== i.team;
        if (won) w.score[s.team]++;
        w.award(s, won ? 100 : 50, won ? 'Case taken' : 'Case denied');
        for (const k of s.slots) k.reserve = Math.min(k.def.reserve, k.reserve + 30);
        w.emit({ type: 'item', what: 'take', kind: 'case', who: s.id, team: i.team, p: { ...i.p } });
        return false;
      }
      return true;
    });
  }
  order(s: Soldier): Order | null {
    let best: Item | null = null,
      bd = 26;
    for (const i of this.items) {
      const d = dist(s.pos, i.p) + (i.team === s.team ? 5 : 0);
      if (d >= bd) continue;
      const taken = this.alive(s.team).some((m) => m !== s && m.order?.key === 'c' + i.id && dist(m.pos, i.p) < d);
      if (!taken) {
        bd = d;
        best = i;
      }
    }
    return best ? { key: 'c' + best.id, p: best.p, r: 0.9, act: 'grab', rush: 0.45 } : null;
  }
}

class Fuel extends Rules {
  protected killsCount = false;
  begin() {
    this.items = ([0, 1] as Team[]).map((t) => ({
      id: this.ids++,
      kind: 'can',
      team: t,
      p: V(this.w.map.bases[this.end(t)]),
      yaw: 0.6,
      state: 'home',
      carrier: -1,
      t: this.w.time,
      home: V(this.w.map.bases[this.end(t)]),
      from: -1,
    }));
  }
  private can(t: Team) {
    return this.items[t];
  }
  onDeath(who: Soldier) {
    for (const i of this.items)
      if (i.carrier === who.id) {
        this.drop(i, who.pos);
        this.w.emit({ type: 'item', what: 'drop', kind: 'can', who: who.id, team: i.team, p: { ...i.p } });
      }
  }
  step() {
    const w = this.w;
    for (const i of this.items) {
      if (i.state === 'carried') {
        const c = w.soldiers[i.carrier];
        i.p = { ...c.pos };
        const own = this.can(c.team);
        if (own.state === 'home' && at(c, own.home!, 1.8)) {
          w.score[c.team]++;
          w.award(c, 300, 'Can delivered');
          this.send(i);
          w.emit({ type: 'item', what: 'score', kind: 'can', who: c.id, team: i.team, p: { ...i.p } });
        }
        continue;
      }
      if (i.state === 'down' && w.time - i.t > 25) {
        this.send(i);
        w.emit({ type: 'item', what: 'return', kind: 'can', who: -1, team: i.team, p: { ...i.p } });
        continue;
      }
      for (const s of w.soldiers) {
        if (!s.alive || !at(s, i.p, 1.35)) continue;
        if (s.team !== i.team) {
          i.state = 'carried';
          i.carrier = s.id;
          i.t = w.time;
          w.award(s, 50, 'Can taken');
          w.emit({ type: 'item', what: 'take', kind: 'can', who: s.id, team: i.team, p: { ...i.p } });
          break;
        } else if (i.state === 'down') {
          this.send(i);
          w.award(s, 100, 'Can returned');
          w.emit({ type: 'item', what: 'return', kind: 'can', who: s.id, team: i.team, p: { ...i.p } });
          break;
        }
      }
    }
  }
  private send(i: Item) {
    i.p = { ...i.home! };
    i.state = 'home';
    i.carrier = -1;
    i.t = this.w.time;
  }
  order(s: Soldier): Order {
    const mine = this.can(s.team),
      theirs = this.can((1 - s.team) as Team),
      home = mine.home!,
      face = this.spawnMiddle((1 - s.team) as Team);
    if (theirs.carrier === s.id)
      return { key: 'run', p: home, r: 1, act: 'grab', rush: mine.state === 'home' ? 0.9 : 0.5 };
    const r = this.rank(s);
    if (mine.state === 'down' && dist(s.pos, mine.p) < 30)
      return { key: 'back', p: mine.p, r: 0.9, act: 'grab', rush: 0.7 };
    if (mine.state === 'carried' && r % 2 === 0) return { key: 'chase', p: mine.p, r: 3, act: 'grab', rush: 0.3 };
    if (theirs.state === 'carried' && r % 2) return { key: 'escort', p: theirs.p, r: 5, act: 'guard', rush: 0.4, face };
    if (r % 3 === 0 && theirs.state !== 'carried') return { key: 'keep', p: home, r: 7, act: 'guard', rush: 0, face };
    return { key: 'steal', p: theirs.p, r: 0.9, act: 'grab', rush: 0.55 };
  }
  status(me: Soldier) {
    const mine = this.can(me.team),
      theirs = this.can((1 - me.team) as Team);
    if (theirs.carrier === me.id)
      return mine.state === 'home' ? 'Carry it home' : 'Your own can is gone. Hold on to theirs';
    if (mine.state === 'carried') return 'They have your can';
    if (theirs.state === 'carried') return 'Your side has their can';
    return mine.state === 'down' ? 'Your can is on the ground' : '';
  }
}

/** One life a round, last side standing. Search and Destroy builds on it. */
class Rounds extends Rules {
  protected killsCount = false;
  begin() {
    this.items = [];
  }
  protected settle(): [Team | -1, string] | null {
    const a = this.alive(0).length,
      b = this.alive(1).length;
    if (a && b) return null;
    return [a ? 0 : b ? 1 : -1, 'Nobody left standing'];
  }
  step() {
    const r = this.settle();
    if (r) this.w.endRound(r[0], r[1]);
  }
  timeUp(): Team | -1 {
    const h = (t: Team) => this.alive(t).reduce((a, s) => a + 1000 + s.health, 0),
      d = h(0) - h(1);
    return Math.abs(d) < 1 ? -1 : d > 0 ? 0 : 1;
  }
  status(me: Soldier) {
    return `${this.alive(me.team).length} against ${this.alive((1 - me.team) as Team).length}`;
  }
}

export class Charge extends Rounds {
  /** Attackers start west; whichever side is there attacks. */
  get attackers(): Team {
    return this.flip ? 1 : 0;
  }
  site = -1;
  /** The side's plan for this round: which site, and who goes the other way. */
  private plan = 0;
  private known = -1;
  get charge(): Item | undefined {
    return this.items[0];
  }
  /** Seconds left on the fuse, or -1. */
  fuse() {
    const c = this.charge;
    return c?.state === 'set' ? Math.max(0, c.t + FUSE - this.w.time) : -1;
  }
  begin() {
    const w = this.w,
      m = w.map;
    this.site = -1;
    this.known = -1;
    this.plan = w.rng.int(2);
    this.zones = m.sites.map((z, i) => ({
      label: 'AB'[i],
      p: V(z.p),
      r: z.r,
      owner: (1 - this.attackers) as Team,
      hold: 0,
      contested: false,
      inside: [0, 0],
    }));
    const L = this.alive(this.attackers),
      c = L[w.rng.int(L.length)];
    this.items = [
      {
        id: this.ids++,
        kind: 'charge',
        team: this.attackers,
        p: { ...c.pos },
        yaw: 0,
        state: 'carried',
        carrier: c.id,
        t: w.time,
        home: null,
        from: c.id,
      },
    ];
  }
  onDeath(who: Soldier) {
    const c = this.charge;
    if (c?.carrier === who.id && c.state === 'carried') {
      this.drop(c, who.pos);
      this.w.emit({ type: 'item', what: 'drop', kind: 'charge', who: who.id, team: c.team, p: { ...c.p } });
    }
  }
  use(s: Soldier) {
    const c = this.charge;
    if (!c || !s.grounded) return null;
    if (c.carrier === s.id && c.state === 'carried') {
      const z = this.zones.find((q) => at(s, q.p, q.r));
      return z ? { kind: 'plant' as const, need: PLANT, p: z.p } : null;
    }
    if (c.state === 'set' && s.team !== this.attackers && at(s, c.p, 1.5))
      return { kind: 'defuse' as const, need: DEFUSE, p: c.p };
    return null;
  }
  /** Called by the world when someone finishes working. */
  done(s: Soldier, kind: 'plant' | 'defuse') {
    const w = this.w,
      c = this.charge!;
    if (kind === 'plant') {
      const z = this.zones.findIndex((q) => at(s, q.p, q.r + 0.5));
      this.site = Math.max(0, z);
      this.drop(c, add(s.pos, v3(-Math.sin(s.yaw) * 0.55, 0.3, -Math.cos(s.yaw) * 0.55)));
      if (Math.abs(c.p.y - s.pos.y) > 0.5) c.p = { ...s.pos };
      c.yaw = s.yaw;
      c.state = 'set';
      c.t = w.time;
      c.from = s.id;
      w.phaseEnd = w.time + FUSE;
      w.award(s, 200, 'Charge set');
      w.emit({ type: 'item', what: 'plant', kind: 'charge', who: s.id, team: s.team, p: { ...c.p } });
    } else {
      c.state = 'gone';
      w.award(s, 300, 'Charge cut');
      w.emit({ type: 'item', what: 'defuse', kind: 'charge', who: s.id, team: s.team, p: { ...c.p } });
      w.endRound(s.team, 'Charge cut');
    }
  }
  step() {
    const w = this.w,
      c = this.charge;
    if (!c) return;
    if (c.state === 'carried') c.p = { ...w.soldiers[c.carrier].pos };
    if (c.state === 'down')
      for (const s of w.soldiers)
        if (s.alive && s.team === this.attackers && at(s, c.p, 1.3) && w.time - c.t > 0.5) {
          c.state = 'carried';
          c.carrier = s.id;
          w.emit({ type: 'item', what: 'take', kind: 'charge', who: s.id, team: c.team, p: { ...c.p } });
          break;
        }
    // Defenders rotate once one of them has actually seen the carrier near a site.
    if (c.state === 'carried' && w.tick % 24 === 0) {
      const k = w.soldiers[c.carrier];
      for (const z of [0, 1])
        if (dist(k.pos, this.zones[z].p) < 16)
          for (const s of this.alive((1 - this.attackers) as Team))
            if (dist(s.pos, k.pos) < 40 && !w.col.blocked(s.eye(), k.eye())) this.known = z;
    }
    if (c.state === 'set' && w.time - c.t >= FUSE) {
      c.state = 'gone';
      w.blast(c.p, w.soldiers[c.from]);
      w.endRound(this.attackers, 'Charge went off');
      return;
    }
    const r = this.settle();
    if (r) w.endRound(r[0], r[1]);
  }
  protected settle(): [Team | -1, string] | null {
    const A = this.attackers,
      D = (1 - A) as Team,
      set = this.charge?.state === 'set';
    if (!this.alive(D).length) return [A, 'Defenders down'];
    if (!this.alive(A).length && !set) return [D, 'Attackers down'];
    return null;
  }
  timeUp(): Team | -1 {
    return this.charge?.state === 'set' ? this.attackers : ((1 - this.attackers) as Team);
  }
  order(s: Soldier): Order | null {
    const c = this.charge;
    if (!c) return null;
    const A = s.team === this.attackers,
      w = this.w,
      face = this.spawnMiddle((1 - s.team) as Team),
      near = (p: V3) => this.alive(s.team).sort((a, b) => dist(a.pos, p) - dist(b.pos, p))[0] === s,
      r = this.rank(s);
    if (A) {
      if (c.state === 'set') return { key: 'hold', p: c.p, r: 8, act: 'guard', rush: 0, face };
      if (c.carrier === s.id) {
        const z = this.zones[this.plan];
        return { key: 'plant' + this.plan, p: z.p, r: z.r * 0.6, act: 'use', rush: w.timeLeft() < 30 ? 0.9 : 0.4 };
      }
      if (c.state === 'down')
        return near(c.p)
          ? { key: 'fetch', p: c.p, r: 0.8, act: 'grab', rush: 0.6 }
          : { key: 'cover', p: c.p, r: 7, act: 'guard', rush: 0, face };
      const lone = r === this.alive(s.team).length - 1 && this.alive(s.team).length > 3 && w.timeLeft() > 45,
        z = this.zones[lone ? 1 - this.plan : this.plan];
      return { key: 'push' + z.label, p: z.p, r: lone ? 9 : 6, act: 'guard', rush: 0.3, face };
    }
    if (c.state === 'set') {
      const busy = this.alive(s.team).some((m) => m !== s && m.use > 0);
      if (!busy && near(c.p)) return { key: 'cut', p: c.p, r: 0.9, act: 'use', rush: this.fuse() < 14 ? 1 : 0.5 };
      return { key: 'retake', p: c.p, r: 6, act: 'guard', rush: 0.4, face };
    }
    let i = r % 2;
    if (this.known >= 0 && r % 4 !== 3) i = this.known;
    const z = this.zones[i];
    return { key: 'post' + i, p: z.p, r: 7.5, act: 'guard', rush: 0, face };
  }
  status(me: Soldier) {
    const c = this.charge,
      A = me.team === this.attackers;
    if (!c) return '';
    if (c.state === 'set') return A ? `Guard the charge at ${'AB'[this.site]}` : `Cut the charge at ${'AB'[this.site]}`;
    if (c.carrier === me.id) return 'You have the charge. Plant it at A or B';
    if (A) return c.state === 'down' ? 'Pick up the charge' : `Get ${this.w.soldiers[c.carrier].name} to A or B`;
    return 'Defend A and B';
  }
}

/** The order guns come in: strong and easy first, and the awkward ones near the top. */
const RUNGS: WeaponId[] = [
  'rifle',
  'smg',
  'pump',
  'ak',
  'glauncher',
  'pdw',
  'dmr',
  'magnum',
  'lmg',
  'drum',
  'burst',
  'auto12',
  'rocket',
  'mpistol',
  'sniper',
  'iron',
  'revolver',
  'scout',
  'tube',
  'heavy',
  'sawn',
  'match',
  'pistol',
];
class Ladder extends Rules {
  respawn = 2.4;
  weaponAt(n: number): WeaponId {
    return RUNGS[n % RUNGS.length];
  }
  kit(s: Soldier) {
    const last = s.tally >= this.limit - 1,
      g = last ? 'pistol' : this.weaponAt(s.tally);
    return {
      ids: [g, g] as [WeaponId, WeaponId],
      ammo: last
        ? ([
            [0, 0],
            [0, 0],
          ] as [number, number][])
        : WEAPONS[g].round
          ? ([
              [WEAPONS[g].mag, 30],
              [WEAPONS[g].mag, 30],
            ] as [number, number][])
          : undefined,
    };
  }
  onKill(who: Soldier, by: Soldier, wp: WeaponId | 'melee' | 'blast') {
    const last = by.tally >= this.limit - 1;
    if (last && wp !== 'melee') return;
    by.tally++;
    if (wp === 'melee' && who.tally > 0) who.tally--;
    if (by.tally < this.limit) this.w.regear(by);
  }
  status(me: Soldier) {
    return me.tally >= this.limit - 1 ? 'Last rung: strike someone' : `Rung ${me.tally + 1} of ${this.limit}`;
  }
}
class Single extends Rules {
  respawn = 2.6;
  kit() {
    return {
      ids: ['pistol', 'pistol'] as [WeaponId, WeaponId],
      ammo: [
        [1, 0],
        [0, 0],
      ] as [number, number][],
    };
  }
  damage() {
    return 999;
  }
  onKill(_who: Soldier, by: Soldier) {
    by.tally++;
    by.slots[0].ammo = Math.min(9, by.slots[0].ammo + 1);
  }
  status(me: Soldier) {
    return me.slots[0]?.ammo ? '' : 'Empty. Strike someone for a bullet';
  }
}
class Long extends Rules {
  /** Your own bolt gun if you brought one, or one off the rack. */
  kit(s: Soldier) {
    const own = s.loadout[0],
      side = s.loadout[1];
    return {
      ids: [
        BOLT_GUNS.includes(own) ? own : s.isBot ? BOLT_GUNS[s.id % BOLT_GUNS.length] : 'sniper',
        WEAPONS[side].cls === 'sidearm' ? side : 'pistol',
      ] as [WeaponId, WeaponId],
    };
  }
}
const MAKE: Partial<Record<ModeId, typeof Rules>> = {
  snd: Charge,
  points: Points,
  ground: Ground,
  salvage: Salvage,
  fuel: Fuel,
  elim: Rounds,
  ladder: Ladder,
  single: Single,
  long: Long,
};
export function makeRules(w: World, id: ModeId, limit: number) {
  const d = modeOf(id);
  return new (MAKE[id] || Rules)(w, d, limit);
}
/** Progress on planting or cutting, driven by the USE button. */
export function work(w: World, r: Rules, s: Soldier, dt: number) {
  const u = s.cmd.buttons & BTN.USE && w.phase === 'live' ? r.use(s) : null;
  if (!u) {
    s.use = 0;
    s.useKind = null;
    return;
  }
  if (s.use === 0) w.emit({ type: 'use', who: s.id, kind: u.kind, time: u.need });
  s.useKind = u.kind;
  s.use += dt / u.need;
  if (s.use >= 1) {
    s.use = 0;
    s.useKind = null;
    (r as Charge).done(s, u.kind);
  }
}
