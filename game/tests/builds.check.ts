import { beforeAll, describe, expect, it } from 'vitest';
import { Match } from '../src/sim/match';
import { TICK } from '../src/sim/world';
import { BTN, type SimEvent } from '../src/sim/types';
import type { ModeId } from '../src/sim/modes';
import { FITS, legal, PARTS, stats, tune, type PartId } from '../src/sim/builds';
import { WEAPONS, type WeaponId } from '../src/sim/weapons';
const ALL = Object.keys(WEAPONS) as WeaponId[];
const BOLTS = ['scout', 'iron', 'sniper', 'match', 'heavy'] as const;
beforeAll(async () => {
  await Match.load('brennick');
}, 60000);
const field = (mode: ModeId = 'tdm') => {
  const m = new Match({
    map: 'brennick',
    mode,
    seed: 9,
    difficulty: 1,
    scoreLimit: 6,
    timeLimit: 600,
    playerLoadout: ['rifle', 'pistol'],
    playerTeam: 0,
    teamSize: 1,
    warmup: 0,
  });
  m.bots.length = 0;
  const w = m.world,
    me = w.soldiers[0],
    ev: SimEvent[] = [],
    tick = (sec: number, buttons = 0) => {
      for (let i = 0; i < Math.round(sec / TICK); i++) {
        me.cmd.buttons = buttons;
        w.step();
        ev.push(...w.drain());
      }
    };
  tick(0.1);
  return { w, me, ev, tick, got: () => ev.filter((e) => e.type === 'rekit').length };
};
describe('parts', () => {
  it('leaves the stock gun alone and always trades one thing for another', () => {
    for (const w of ALL) {
      expect(tune(w)).toBe(WEAPONS[w]);
      for (const p of FITS[w] ?? []) {
        const d = tune(w, { [PARTS[p].slot]: p }),
          s = JSON.stringify(WEAPONS[w]);
        expect(JSON.stringify(d), `${p} does nothing on ${w}`).not.toBe(s);
        expect(Math.max(...d.damage.map((x) => x[1]))).toBe(Math.max(...WEAPONS[w].damage.map((x) => x[1])));
        expect(d.mag % 1).toBe(0);
        expect(d.reserve % 1).toBe(0);
      }
      for (const v of Object.values(stats(tune(w)))) expect(v >= 0 && v <= 1).toBe(true);
    }
  });
  it('throws out parts that do not belong', () => {
    expect(legal('rifle', { optic: 'holo', muzzle: 'brake' })).toEqual({ muzzle: 'brake' });
    expect(legal('rocket', { laser: 'laser' })).toEqual({});
    expect(legal('rifle', { muzzle: '__proto__' as PartId })).toEqual({});
  });
});
describe('changing loadout in the middle of a match', () => {
  it('hands it over at once when things are quiet', () => {
    const { w, me, got, tick } = field();
    me.lastShot = me.lastHurt = -99;
    expect(w.rekit(me, ['scout', 'magnum'], [{ mag: 'bigmag' }, {}])).toBe(true);
    tick(0.05);
    expect([me.slots[0].id, me.slots[1].id, got()]).toEqual(['scout', 'magnum', 1]);
    expect(me.slots[0].ammo).toBe(me.slots[0].def.mag);
    expect(me.slots[0].def.mag).toBeGreaterThan(WEAPONS.scout.mag);
  });
  it('waits for a lull after shooting, then gives it', () => {
    const { w, me, got, tick } = field();
    tick(1);
    tick(0.4, BTN.FIRE);
    expect(w.rekit(me, ['ak', 'pistol'], [{}, {}])).toBe(false);
    const wait = w.kitIn(me);
    expect(wait).toBeGreaterThan(1);
    tick(wait - 0.3);
    expect(me.slots[0].id).toBe('rifle');
    tick(0.6);
    expect([me.slots[0].id, got()]).toEqual(['ak', 1]);
  });
  it('gives it with the next life', () => {
    const { w, me, tick } = field();
    tick(1);
    tick(0.3, BTN.FIRE);
    w.rekit(me, ['pump', 'mpistol'], [{ laser: 'laser' }, {}]);
    me.health = 1;
    me.pos.y = -20;
    tick(0.1);
    expect(me.alive).toBe(false);
    tick(6);
    expect(me.alive).toBe(true);
    expect(me.slots[0].id).toBe('pump');
    expect(me.slots[0].build).toEqual({ laser: 'laser' });
  });
  it('makes you see a round out with what you brought', () => {
    const { w, me, tick } = field('elim');
    tick(1);
    tick(0.3, BTN.FIRE);
    w.rekit(me, ['pump', 'mpistol'], [{}, {}]);
    expect(w.kitIn(me)).toBe(Infinity);
    tick(9);
    expect(me.slots[0].id).toBe('rifle');
  });
});
describe('the bolt-action rifles', () => {
  it('are five different rifles', () => {
    const d = BOLTS.map((b) => WEAPONS[b]);
    expect(d.every((x) => x.bolt)).toBe(true);
    for (const k of ['adsTime', 'zoom', 'velocity', 'moveMul'] as const)
      expect(new Set(d.map((x) => x[k])).size, k).toBeGreaterThanOrEqual(4);
  });
  it('trade weight for power, lightest to heaviest', () => {
    const [scout, , sniper, , heavy] = BOLTS.map((b) => WEAPONS[b]);
    expect(scout.adsTime).toBeLessThan(sniper.adsTime);
    expect(sniper.adsTime).toBeLessThan(heavy.adsTime);
    expect(scout.moveMul).toBeGreaterThan(heavy.moveMul);
    expect(heavy.damage.at(-1)![1]).toBeGreaterThan(scout.damage.at(-1)![1]);
  });
});
