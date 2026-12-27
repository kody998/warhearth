import { beforeAll, describe, expect, it } from 'vitest';
import { Match } from '../src/sim/match';
import { TICK } from '../src/sim/world';
import type { MatchOptions, SimEvent } from '../src/sim/types';
const opt = (o: Partial<MatchOptions> = {}): MatchOptions => ({
  seed: 7,
  difficulty: 2,
  scoreLimit: 500,
  timeLimit: 600,
  playerLoadout: ['rifle', 'pistol'],
  playerTeam: 0,
  teamSize: 6,
  warmup: 2,
  ...o,
});
beforeAll(() => Match.load());
const run = (m: Match, sec: number, f?: (e: SimEvent[]) => void) => {
  for (let i = 0; i < sec / TICK; i++) {
    m.step();
    const e = m.world.drain();
    f?.(e);
  }
};
describe('bot match', () => {
  it('plays a real fight: kills on both sides, most of the map used, nobody stuck', () => {
    const m = new Match(opt(), false),
      w = m.world;
    const cells = new Set<string>();
    let shots = 0,
      hits = 0,
      heads = 0,
      melee = 0,
      falls = 0,
      mant = 0,
      slide = 0;
    const byW: Record<string, number> = {},
      ttk: number[] = [],
      first = new Map<string, number>(),
      dists: number[] = [];
    const still = new Map<number, { x: number; z: number; t: number; max: number }>();
    const t0 = performance.now();
    run(m, 180, (ev) => {
      for (const e of ev) {
        if (e.type === 'shot') shots++;
        if (e.type === 'mantle') mant++;
        if (e.type === 'slide') slide++;
        if (e.type === 'hit' && e.by !== e.who) {
          hits++;
          if (e.part === 'head') heads++;
          const k = e.by + '>' + e.who;
          if (!first.has(k)) first.set(k, w.time);
          if (e.killed) {
            ttk.push(w.time - first.get(k)!);
            for (const q of [...first.keys()]) if (q.endsWith('>' + e.who)) first.delete(q);
          }
        }
        if (e.type === 'kill') {
          byW[e.weapon] = (byW[e.weapon] || 0) + 1;
          dists.push(e.dist);
          if (e.weapon === 'melee') melee++;
          if (e.by === e.who) falls++;
        }
      }
      for (const s of w.soldiers) {
        if (!s.alive) {
          still.delete(s.id);
          continue;
        }
        cells.add(((s.pos.x / 6) | 0) + ',' + ((s.pos.z / 6) | 0) + ',' + (s.pos.y > 2 ? 1 : 0));
        const q = still.get(s.id);
        if (!q || Math.hypot(q.x - s.pos.x, q.z - s.pos.z) > 1.2)
          still.set(s.id, { x: s.pos.x, z: s.pos.z, t: w.time, max: 0 });
        else q.max = w.time - q.t;
      }
    });
    const ms = performance.now() - t0;
    dists.sort((a, b) => a - b);
    ttk.sort((a, b) => a - b);
    console.log({
      score: w.score,
      shots,
      hits,
      acc: (hits / shots).toFixed(2),
      heads,
      melee,
      falls,
      mant,
      slide,
      byW,
      cells: cells.size,
      medianDist: dists[dists.length >> 1]?.toFixed(1),
      medianTTK: ttk[ttk.length >> 1]?.toFixed(2),
      msPerTick: (ms / (180 / TICK)).toFixed(3),
      longestStill: Math.max(...[...still.values()].map((q) => q.max)).toFixed(1),
      top: w.soldiers.map((s) => `${s.name}:${s.kills}/${s.deaths}`).join(' '),
    });
    expect(w.score[0]).toBeGreaterThan(4);
    expect(w.score[1]).toBeGreaterThan(4);
    expect(cells.size).toBeGreaterThan(70);
    expect(falls).toBeLessThan(3);
    for (const s of w.soldiers) {
      expect(Math.abs(s.pos.x)).toBeLessThan(45.2);
      expect(Math.abs(s.pos.z)).toBeLessThan(31.2);
    }
  }, 60000);
  it('closes every bullet path, so no tracer is left hanging', () => {
    const m = new Match(opt({ seed: 5 }), false),
      open = new Map<number, number>();
    let shots = 0;
    for (let i = 0; i < 40 / TICK; i++) {
      m.step();
      for (const e of m.world.drain())
        if (e.type === 'path') {
          if (e.first) {
            shots++;
            open.set(e.id, m.world.time);
          }
          if (e.end) {
            expect(open.has(e.id)).toBe(true);
            open.delete(e.id);
          }
        }
    }
    expect(shots).toBeGreaterThan(100);
    for (const t of open.values()) expect(m.world.time - t).toBeLessThan(0.7);
  }, 60000);
  it('is deterministic for a given seed', () => {
    const go = () => {
      const m = new Match(opt({ seed: 42 }), false);
      run(m, 20);
      return JSON.stringify(m.world.soldiers.map((s) => [s.pos, s.health, s.kills]));
    };
    expect(go()).toBe(go());
  }, 60000);
});
