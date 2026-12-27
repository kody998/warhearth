import { beforeAll, describe, expect, it } from 'vitest';
import { Match } from '../src/sim/match';
import { Charge, DEFUSE, FUSE, MODES, PLANT, modeOf, type ModeId } from '../src/sim/modes';
import { MAPS, type MapId } from '../src/sim/map';
import { TICK } from '../src/sim/world';
import { BTN, type MatchOptions, type SimEvent } from '../src/sim/types';
import type { Soldier } from '../src/sim/soldier';

const maps = Object.keys(MAPS) as MapId[];
const opt = (mode: ModeId, o: Partial<MatchOptions> = {}): MatchOptions => ({
  seed: 11,
  map: 'tallow',
  mode,
  difficulty: 3,
  mates: 3,
  scoreLimit: modeOf(mode).limits[0],
  timeLimit: modeOf(mode).time,
  playerLoadout: ['rifle', 'pistol'],
  playerTeam: 0,
  teamSize: 5,
  warmup: 0,
  ...o,
});
beforeAll(() => Promise.all(maps.map((m) => Match.load(m))));

/** A match with the bots switched off, so the test moves everyone by hand. */
function stage(mode: ModeId, o: Partial<MatchOptions> = {}) {
  const m = new Match(opt(mode, o), false),
    w = m.world,
    log: SimEvent[] = [];
  m.bots.length = 0;
  const step = (sec: number, each?: () => void) => {
    for (let i = 0; i < sec / TICK; i++) {
      each?.();
      m.step();
      log.push(...w.drain());
    }
  };
  const put = (s: Soldier, p: { x: number; y: number; z: number }) => {
    s.pos = { x: p.x, y: p.y + 0.03, z: p.z };
    s.vel = { x: 0, y: 0, z: 0 };
    s.protect = 0;
  };
  const kill = (s: Soldier, by: Soldier) => {
    s.protect = 0;
    w.hurt(s, by, 999, 'torso', s.eye(), { x: 1, y: 0, z: 0 }, 'rifle', false);
  };
  step(0.2);
  return { m, w, step, put, kill, log, side: (t: number) => w.soldiers.filter((s) => s.team === t) };
}

/** Presses and holds USE. */
const hold = (s: Soldier) => () => {
  s.cmd.buttons |= BTN.USE;
};

describe('search and destroy', () => {
  /** Everyone parked out of the way, the carrier on site A. */
  const ready = (o: Partial<MatchOptions> = {}) => {
    const t = stage('snd', o),
      r = t.w.rules as Charge,
      c = t.w.soldiers[r.charge!.carrier];
    t.put(c, r.zones[0].p);
    return { ...t, r, c, foe: t.side(1 - r.attackers)[0] };
  };

  it('gives the charge to an attacker, who can only plant it on a site', () => {
    const t = stage('snd'),
      r = t.w.rules as Charge,
      c = t.w.soldiers[r.charge!.carrier];
    expect(c.team).toBe(r.attackers);
    expect(r.use(c)).toBeNull();
    t.put(c, r.zones[1].p);
    t.step(0.1);
    expect(r.use(c)?.kind).toBe('plant');
  });

  it('plants, burns down and takes the round when nobody cuts it', () => {
    const { w, r, c, step, log } = ready();
    step(PLANT + 0.3, hold(c));
    expect(r.charge!.state).toBe('set');
    expect(r.site).toBe(0);
    c.cmd.buttons = 0;
    step(1);
    expect(w.timeLeft()).toBeLessThan(FUSE);
    step(FUSE);
    expect(log.some((e) => e.type === 'boom')).toBe(true);
    expect(w.score[r.attackers]).toBe(1);
  });

  it('starts the plant again after letting go', () => {
    const { r, c, step } = ready();
    step(PLANT * 0.8, hold(c));
    c.cmd.buttons = 0;
    step(0.1);
    step(PLANT * 0.8, hold(c));
    expect(r.charge!.state).toBe('carried');
  });

  it('lets a defender cut the charge, even with every attacker down', () => {
    const { w, r, c, foe, step, put, kill, side } = ready();
    step(PLANT + 0.3, hold(c));
    for (const s of side(r.attackers)) kill(s, foe);
    step(0.2);
    expect(w.phase).toBe('live');
    put(foe, r.charge!.p);
    step(DEFUSE + 0.4, hold(foe));
    expect(w.score[foe.team]).toBe(1);
    expect(w.score[r.attackers]).toBe(0);
  });

  it('drops the charge with its carrier and lets a team mate pick it up', () => {
    const { r, c, foe, step, put, kill, side } = ready();
    kill(c, foe);
    step(0.7);
    expect(r.charge!.state).toBe('down');
    const mate = side(r.attackers).find((s) => s.alive)!;
    put(mate, r.charge!.p);
    step(0.3);
    expect(r.charge!.carrier).toBe(mate.id);
  });

  it('gives one life a round, then brings everyone back and swaps sides at the half', () => {
    const { w, r, foe, step, kill, side } = ready({ scoreLimit: 2 });
    const first = r.attackers;
    for (const s of side(first)) kill(s, foe);
    step(0.1);
    expect(w.phase).toBe('between');
    expect(w.score[1 - first]).toBe(1);
    expect(side(first).some((s) => s.alive)).toBe(false);
    step(12);
    expect(w.phase).toBe('live');
    expect(w.soldiers.every((s) => s.alive)).toBe(true);
    expect(r.attackers).toBe(1 - first);
  });
});

describe('objective modes', () => {
  it('Strongpoints pays only the side that holds a point', () => {
    const { w, step, put, side } = stage('points');
    put(side(0)[0], w.rules.zones[1].p);
    step(12);
    expect(w.rules.zones[1].owner).toBe(0);
    expect(w.score[0]).toBeGreaterThan(1);
    expect(w.score[1]).toBe(0);
    // Two sides in it: nobody takes it.
    const z = w.rules.zones[0];
    put(side(0)[1], z.p);
    put(side(1)[0], { ...z.p, x: z.p.x + 1 });
    step(5);
    expect([z.contested, z.owner]).toEqual([true, -1]);
  });

  it('Moving Ground pays by the second and moves on', () => {
    const { w, step, put, side } = stage('ground'),
      p = { ...w.rules.zones[0].p };
    put(side(1)[0], p);
    step(6);
    expect(w.score[1]).toBeGreaterThanOrEqual(5);
    step(42);
    expect(w.rules.zones[0].p).not.toEqual(p);
  });

  it('Salvage counts cases, not kills', () => {
    const { w, step, put, kill, side } = stage('salvage'),
      [a] = side(0),
      [b, c] = side(1);
    put(b, { x: 0, y: 0, z: 0 });
    kill(b, a);
    step(0.5);
    expect(w.score).toEqual([0, 0]);
    put(a, w.rules.items[0].p);
    step(0.3);
    expect(w.score).toEqual([1, 0]);
    put(a, { x: -21, y: 0, z: 1 });
    put(c, { x: 0, y: 0, z: 0 });
    kill(c, a);
    const mate = side(1)[2];
    step(0.5);
    put(mate, w.rules.items[0].p);
    step(0.3);
    expect(w.score).toEqual([1, 0]); // denied
    expect(w.rules.items.length).toBe(0);
  });

  it('Fuel Run needs your own can at home to score', () => {
    const { w, step, put, kill, side } = stage('fuel'),
      [a] = side(0),
      [b] = side(1),
      [mine, theirs] = w.rules.items;
    put(a, theirs.home!);
    put(b, mine.home!);
    step(0.1);
    expect([theirs.carrier, mine.carrier]).toEqual([a.id, b.id]);
    put(b, { x: 0, y: 0, z: 0 });
    put(a, mine.home!);
    step(0.5);
    expect(w.score).toEqual([0, 0]);
    kill(b, a);
    const mate = side(0)[1];
    step(0.1);
    put(mate, mine.p);
    step(0.3);
    expect(mine.state).toBe('home');
    step(0.2);
    expect(w.score).toEqual([1, 0]);
  });

  it('Arms Ladder hands out the next gun and ends on a strike', () => {
    const { w, step } = stage('ladder', { scoreLimit: 3 }),
      [a, b] = w.soldiers,
      die = (weapon: 'rifle' | 'melee') => {
        b.protect = 0;
        w.hurt(b, a, 999, 'torso', b.eye(), { x: 1, y: 0, z: 0 }, weapon, false);
        step(6);
      };
    const guns = [a.slot.id];
    die('rifle');
    guns.push(a.slot.id);
    die('rifle');
    guns.push(a.slot.id);
    expect(guns).toEqual(['rifle', 'smg', 'pistol']);
    expect(a.slot.ammo + a.slot.reserve).toBe(0);
    die('rifle');
    expect(w.phase).toBe('live');
    die('melee');
    expect(w.phase).toBe('over');
    expect(w.winnerId).toBe(a.id);
  });
});

describe('every mode on every map', () => {
  for (const map of maps)
    it(`${map}: bots play all ${MODES.length} modes to an end`, () => {
      for (const d of MODES) {
        const m = new Match(opt(d.id, { map, seed: 3, scoreLimit: Math.min(d.limits[0], d.rounds ? 2 : 12) }), false),
          w = m.world,
          B = w.map.bounds;
        while (w.phase !== 'over' && w.time < 660) {
          m.step();
          w.drain();
        }
        expect([d.id, w.phase]).toEqual([d.id, 'over']);
        for (const s of w.soldiers) expect(Math.abs(s.pos.x) < B.x + 0.5 && Math.abs(s.pos.z) < B.z + 0.5).toBe(true);
      }
    }, 60000);
});

describe('bot skill', () => {
  it('each level beats the one below it', () => {
    for (const hi of [1, 2, 3, 4]) {
      let a = 0,
        b = 0;
      for (const seed of [1, 2]) {
        const m = new Match(opt('tdm', { seed, difficulty: hi - 1, mates: hi, scoreLimit: 60, teamSize: 6 }), false);
        while (m.world.phase !== 'over') {
          m.step();
          m.world.drain();
        }
        a += m.world.score[0];
        b += m.world.score[1];
      }
      expect(a / b).toBeGreaterThan(1.1);
    }
  }, 60000);
});
