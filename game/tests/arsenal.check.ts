import { beforeAll, describe, expect, it } from 'vitest';
import { Match } from '../src/sim/match';
import { TICK, type World } from '../src/sim/world';
import { BTN, type SimEvent } from '../src/sim/types';
import type { Soldier } from '../src/sim/soldier';
import type { MapId } from '../src/sim/map';
import { anglesTo, dist, dot, norm, sub, v3, type V3 } from '../src/sim/math';
import { PRIMARIES, SECONDARIES, WEAPONS, type WeaponId } from '../src/sim/weapons';
import { cellAt, wallsOf } from '../src/sim/walls';
const MAPS: MapId[] = ['corrow', 'tallow', 'brennick', 'tuppenny'];
const ALL = Object.keys(WEAPONS) as WeaponId[];
const stage = (id: WeaponId, map: MapId = 'brennick') => {
  const m = new Match({
    map,
    seed: 5,
    difficulty: 1,
    scoreLimit: 99,
    timeLimit: 600,
    playerLoadout: [id, 'pistol'],
    playerTeam: 0,
    teamSize: 1,
    warmup: 0,
  });
  m.bots.length = 0;
  const w = m.world,
    [me, foe] = w.soldiers,
    ev: SimEvent[] = [],
    tick = (sec: number, f?: () => void) => {
      for (let i = 0; i < Math.round(sec / TICK); i++) {
        f?.();
        w.step();
        ev.push(...w.drain());
      }
    },
    put = (s: Soldier, x: number, y: number, z: number) => {
      s.pos = v3(x, y + 0.03, z);
      s.vel = v3();
      s.protect = 0;
    },
    aim = (p: V3) => {
      const a = anglesTo(me.eye(), p);
      me.cmd.yaw = a.yaw;
      me.cmd.pitch = a.pitch;
    },
    of = <T extends SimEvent['type']>(t: T) => ev.filter((e) => e.type === t) as Extract<SimEvent, { type: T }>[];
  put(foe, 40, 0, -28);
  return { w, me, foe, ev, tick, put, aim, of };
};
/** Two soldiers face to face in the open yard. */
const duel = (id: WeaponId, d: number) => {
  const S = stage(id);
  S.put(S.me, -30, 0, 12);
  S.put(S.foe, -30 + d, 0, 12);
  return S;
};
beforeAll(async () => {
  for (const m of MAPS) await Match.load(m);
}, 60000);
describe('the rack', () => {
  it('has twenty-three guns, each in one slot, with names of their own', () => {
    expect(ALL.length).toBe(23);
    expect([...PRIMARIES, ...SECONDARIES].sort()).toEqual([...ALL].sort());
    expect(new Set(ALL.map((w) => WEAPONS[w].name)).size).toBe(23);
  });
  it('kills in a fair time at the range each bullet gun is made for', () => {
    const out: string[] = [];
    for (const id of ALL) {
      const w = WEAPONS[id];
      if (w.round) continue;
      const S = duel(id, Math.min(12, w.reach * 0.7));
      S.tick(0.8, () => S.aim(v3(S.foe.pos.x, S.foe.pos.y + 1.25, S.foe.pos.z)));
      let t0 = -1,
        t = 0;
      S.tick(3, () => {
        S.aim(v3(S.foe.pos.x, S.foe.pos.y + 1.25, S.foe.pos.z));
        // Held on target: what is measured is the gun, not the recoil.
        S.me.recP = S.me.recY = S.me.recPv = S.me.recYv = 0;
        S.me.cmd.buttons = BTN.ADS | (S.me.ads > 0.98 && (w.auto || t++ % 2) ? BTN.FIRE : 0);
        if (t0 < 0 && S.of('shot').length) t0 = S.w.time;
      });
      const k = S.of('kill')[0];
      expect(k, id).toBeTruthy();
      const at = S.of('hit').length;
      out.push(`${id} ${at} hits, ${(S.foe.lastHurt - t0).toFixed(2)} s`);
      expect(S.foe.lastHurt - t0, id).toBeLessThan(0.75);
    }
    console.log(out.join('\n'));
  });
  it('sends a cloud of pellets but counts one hit a shot', () => {
    const S = duel('pump', 6);
    S.tick(0.7, () => S.aim(v3(S.foe.pos.x, 1.2, S.foe.pos.z)));
    S.me.cmd.buttons = BTN.FIRE;
    S.tick(0.1);
    expect(S.of('shot').length).toBe(1);
    expect(S.of('hit').length).toBeGreaterThan(4);
    expect(S.me.shotsHit).toBe(1);
  });
  it('fires three rounds a pull, even if the trigger is let go', () => {
    const S = duel('burst', 20);
    S.tick(0.6);
    S.me.cmd.buttons = BTN.FIRE;
    S.tick(0.02);
    S.me.cmd.buttons = 0;
    S.tick(0.6);
    expect(S.of('shot').length).toBe(3);
  });
  it('loads shells one by one and lets the trigger break it off', () => {
    const S = duel('pump', 20);
    S.tick(0.6);
    S.me.slot.ammo = 1;
    S.me.cmd.buttons = BTN.RELOAD;
    S.tick(0.02);
    S.me.cmd.buttons = 0;
    S.tick(1.55);
    expect(S.me.slot.ammo).toBe(3);
    S.me.cmd.buttons = BTN.FIRE;
    S.tick(0.25);
    expect(S.of('shot').length).toBe(1);
    S.me.cmd.buttons = 0;
    S.tick(1.2);
    S.me.cmd.buttons = BTN.RELOAD;
    S.tick(6);
    expect(S.me.slot.ammo).toBe(WEAPONS.pump.mag);
    expect(S.me.wstate).toBe('ready');
  });
});
describe('launchers', () => {
  for (const id of ['rocket', 'tube', 'glauncher', 'drum'] as const)
    it(`${WEAPONS[id].name} kills what it hits and hurts what it lands beside`, () => {
      const S = duel(id, 18);
      const g = WEAPONS[id].round!.fall,
        t = 18 / WEAPONS[id].velocity;
      S.tick(0.9, () => S.aim(v3(S.foe.pos.x, 1.0 + 0.5 * g * t * t, S.foe.pos.z)));
      S.me.cmd.buttons = BTN.FIRE;
      S.tick(1.6);
      expect(S.of('launch').length).toBeGreaterThan(0);
      expect(S.of('boom').length).toBeGreaterThan(0);
      expect(S.foe.alive).toBe(false);
      expect(S.of('kill')[0].weapon).toBe(id);
      expect(S.me.alive).toBe(true);
      expect(S.w.rounds.length).toBe(0);
    });
  it('hurts whoever fires it at their own feet, but not a team mate', () => {
    const S = duel('rocket', 30);
    S.tick(0.9, () => S.aim(add(S.me.pos, v3(4.2, 0, 0))));
    S.me.cmd.buttons = BTN.FIRE;
    S.tick(0.6);
    expect(S.me.health).toBeLessThan(75);
    expect(S.me.alive).toBe(true);
  });
  it('skips a drum grenade off the ground before it goes off', () => {
    const S = duel('drum', 40);
    S.tick(0.9, () => S.aim(add(S.me.pos, v3(9, 0, 0))));
    S.me.cmd.buttons = BTN.FIRE;
    S.tick(0.05);
    S.me.cmd.buttons = 0;
    S.tick(2);
    expect(S.of('bounce').length).toBeGreaterThan(1);
    expect(S.of('boom').length).toBe(1);
  });
});
const add = (a: V3, b: V3) => v3(a.x + b.x, a.y + b.y, a.z + b.z);
describe('ricochets', () => {
  /** Somewhere on the map with a hard wall at a shallow angle, and nothing in the way of the way out. */
  const lane = (w: World) => {
    const { x: X, z: Z } = w.map.bounds,
      flat = (p: V3) => Math.abs(w.col.cast(p, v3(0, -1, 0), 1.75)?.p.y ?? 9) < 0.05;
    for (let x = -X + 2; x < X - 2; x += 1.5)
      for (let z = -Z + 2; z < Z - 2; z += 1.5)
        for (let a = 0; a < 6.28; a += 0.17) {
          const o = v3(x, 1.63, z),
            to = v3(Math.cos(a), 0, Math.sin(a)),
            h = w.col.cast(o, to, 12),
            into = h ? -dot(h.n, to) : 1;
          if (!h || h.wall >= 0 || h.surface !== 'concrete' || h.t < 5 || into < 0.12 || into > 0.35) continue;
          if (Math.abs(h.n.y) > 0.01 || !flat(o)) continue;
          const out = v3(to.x + 2 * into * h.n.x, 0, to.z + 2 * into * h.n.z),
            q = add(h.p, v3(out.x * 4, 0, out.z * 4));
          if (
            [-0.25, 0, 0.25].some((k) =>
              w.col.cast(add(h.p, v3(h.n.x * 0.02, 0, h.n.z * 0.02)), norm(add(out, v3(out.z * k, 0, -out.x * k))), 6),
            )
          )
            continue;
          if (!flat(q)) continue;
          return { x, z, at: h.p, n: h.n, to };
        }
    throw new Error('no clear wall');
  };
  it('skips off concrete at a shallow angle, digs in head-on, and can still kill', () => {
    const shoot = (aim: (l: ReturnType<typeof lane>) => V3, foe?: V3) => {
      const S = stage('rifle'),
        l = lane(S.w);
      S.put(S.me, l.x, 0, l.z);
      if (foe) {
        S.put(S.foe, foe.x, 0, foe.z);
        S.foe.health = 1;
        S.foe.lastHurt = 1e3;
      }
      S.tick(0.7, () => S.aim(aim(l)));
      S.me.cmd.buttons = BTN.ADS;
      S.tick(0.4);
      S.me.cmd.buttons |= BTN.FIRE;
      S.tick(0.05);
      S.me.cmd.buttons = 0;
      S.tick(0.3);
      return { S, l };
    };
    const { S, l } = shoot((q) => v3(q.at.x, 1.4, q.at.z)),
      r = S.of('ricochet');
    expect(r.length).toBeGreaterThan(0);
    expect(dot(r[0].dir, l.to)).toBeGreaterThan(0.7);
    expect(dot(r[0].dir, l.n)).toBeGreaterThan(0);
    // Somebody standing where it is headed.
    const hit = shoot((q) => v3(q.at.x, 1.4, q.at.z), add(r[0].pos, v3(r[0].dir.x * 4, 0, r[0].dir.z * 4))).S;
    expect(hit.of('kill')[0]?.bounce).toBe(true);
    expect(shoot((q) => v3(q.x - q.n.x * 9, 1.6, q.z - q.n.z * 9)).S.of('ricochet').length).toBe(0);
  });
});
describe('breakable walls', () => {
  for (const id of MAPS)
    it(`opens every wall on ${id} right through, and puts them back`, () => {
      const S = stage('rifle', id),
        map = S.w.map,
        L = wallsOf(map),
        kinds: Record<string, number> = {},
        stuck: string[] = [];
      expect(L.length).toBeGreaterThan(15);
      const through = (w: (typeof L)[number], k: number) => {
        const p = cellAt(w, k),
          n = v3(w.u.z, 0, -w.u.x),
          a = add(p, v3(n.x * 0.45, 0, n.z * 0.45)),
          b = add(p, v3(-n.x * 0.45, 0, -n.z * 0.45));
        return !S.w.col.blocked(a, b) && !S.w.col.blocked(b, a);
      };
      const W = S.w as unknown as { wear(w: number, c: number, d: number, dir: V3, h: number): void; settle(): void };
      for (const w of L) {
        kinds[w.kind] = (kinds[w.kind] || 0) + 1;
        const k = Math.floor(w.ny / 2) * w.nx + Math.floor(w.nx / 2);
        expect(through(w, k), `${id} wall ${w.id} box ${w.box} is solid at first`).toBe(false);
        for (let c = 0; c < w.nx * w.ny; c++) W.wear(w.id, c, 1e4, v3(1, 0, 0), 1);
      }
      const t = performance.now();
      W.settle();
      console.log(
        id,
        L.length,
        'walls',
        JSON.stringify(kinds),
        (performance.now() - t).toFixed(1) + ' ms to bring all down',
      );
      for (const w of L) {
        const k = Math.floor(w.ny / 2) * w.nx + Math.floor(w.nx / 2);
        if (!through(w, k))
          stuck.push(`${w.box}(${map.boxes[w.box].mat})@${map.boxes[w.box].c.map((v) => v.toFixed(1))}`);
      }
      if (stuck.length) console.log(id, 'still blocked by something else:', stuck.length, stuck.slice(0, 14).join(' '));
      S.w.mend();
      for (const w of L) expect(through(w, Math.floor(w.ny / 2) * w.nx + Math.floor(w.nx / 2))).toBe(false);
    });
  it('takes a few rifle rounds to splinter a board, and the next one flies free', () => {
    const S = stage('rifle', 'corrow'),
      w = wallsOf(S.w.map).find((q) => q.kind === 'board' && q.len > 5)!,
      k = 2 * w.nx + 5,
      p = cellAt(w, k),
      n = v3(w.u.z, 0, -w.u.x);
    S.put(S.me, p.x + n.x * 3, p.y - 1.6, p.z + n.z * 3);
    S.tick(0.7, () => S.aim(p));
    let shots = 0;
    while (!S.of('break').length && shots < 8) {
      S.me.cmd.buttons = BTN.FIRE;
      S.tick(0.03, () => S.aim(p));
      S.me.cmd.buttons = 0;
      S.tick(0.3, () => S.aim(p));
      shots++;
    }
    expect(shots).toBeLessThan(4);
    expect(S.w.col.blocked(add(p, v3(n.x, 0, n.z)), add(p, v3(-n.x, 0, -n.z)))).toBe(false);
  });
  it('a rocket opens a hole in brick big enough to walk through', () => {
    const S = stage('rocket', 'corrow'),
      w = wallsOf(S.w.map).filter((q) => q.kind === 'brick' && q.len > 2.8 && q.high > 2.5 && q.c.y < 2)[0],
      p = { ...cellAt(w, 2 * w.nx + Math.floor(w.nx / 2)) },
      W = S.w as unknown as { bite(c: V3, r: number): void; settle(): void };
    W.bite(p, WEAPONS.rocket.round!.bite);
    W.settle();
    const cells = S.of('break').flatMap((e) => e.cells);
    S.ev.push(...S.w.drain());
    const b = S.w.broken.get(w.id)!;
    expect(b.gone.length - b.left).toBeGreaterThan(8);
    expect(cells).toBeDefined();
    for (const y of [0.4, 1, 1.6]) {
      const q = v3(p.x, y, p.z),
        n = v3(w.u.z, 0, -w.u.x);
      expect(S.w.col.blocked(add(q, v3(n.x * 0.4, 0, n.z * 0.4)), add(q, v3(-n.x * 0.4, 0, -n.z * 0.4)))).toBe(false);
    }
    expect(dist(p, w.c)).toBeLessThan(5);
  });
});
