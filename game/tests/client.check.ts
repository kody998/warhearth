import { describe, expect, it } from 'vitest';
import { crc32, dualSenseReport, Haptics, triggerBytes } from '../src/client/haptics';
import { buildsOf, DEFAULTS, loadSettings, kitOf } from '../src/client/settings';
import { stick } from '../src/client/input';

describe('controller output', () => {
  it('uses the standard CRC-32', () => expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926));

  it('builds a USB report with both trigger programs in place', () => {
    const { id, data } = dualSenseReport(false, 0, 'rifle', 'aim', [1, 2, 3]);
    expect([id, data.length]).toEqual([0x02, 47]);
    expect([...data.subarray(10, 21)]).toEqual([...triggerBytes('rifle')]);
    expect([...data.subarray(21, 32)]).toEqual([...triggerBytes('aim')]);
    expect([...data.subarray(44)]).toEqual([1, 2, 3]);
    expect(data[0] & 0x03).toBe(0); // motor bits stay clear so the Gamepad API keeps the rumble
  });

  it('signs Bluetooth reports over everything before the checksum', () => {
    const { id, data } = dualSenseReport(true, 3, 'sniper', 'aimHeavy', [0, 0, 0]);
    expect([id, data.length]).toEqual([0x31, 77]);
    const crc = crc32(Uint8Array.from([0xa2, 0x31, ...data.subarray(0, 73)]));
    expect(new DataView(data.buffer).getUint32(73, true)).toBe(crc);
  });

  it('gives every gun its own trigger feel', () => {
    const all = (['rifle', 'pistol', 'sniper', 'empty'] as const).map((t) => triggerBytes(t).join());
    expect(new Set(all).size).toBe(4);
  });

  it('kicks hardest for the sniper, falls silent afterwards and respects the strength setting', () => {
    const run = (gun: 'rifle' | 'sniper' | 'pistol', vibration = 1) => {
      const s = { ...DEFAULTS, vibration },
        h = new Haptics(s);
      let t = 0;
      h.now = () => t;
      h.shot(gun);
      let sum = 0;
      for (; t < 600; t += 4) sum += h.level(t).strong;
      return { sum, end: h.level(600) };
    };
    const [r, p, z] = [run('rifle'), run('pistol'), run('sniper')];
    expect(z.sum).toBeGreaterThan(p.sum);
    expect(p.sum).toBeGreaterThan(r.sum);
    expect(z.end).toEqual({ strong: 0, weak: 0 });
    expect(run('sniper', 0).sum).toBe(0);
  });
});

describe('stick response', () => {
  it('ignores drift, keeps direction and reaches full speed at the rim', () => {
    expect(stick(0.05, 0.05, 0.08, 1.85)).toEqual([0, 0]);
    expect(Math.hypot(...stick(0.6, -0.8, 0.08, 1.85))).toBeCloseTo(1);
    const [x, y] = stick(0.3, 0.4, 0.08, 1.85);
    expect(y / x).toBeCloseTo(4 / 3);
    expect(Math.hypot(x, y)).toBeLessThan(0.5); // finer than linear near the centre
  });
});

describe('saved settings', () => {
  it('survives junk', () => {
    for (const raw of ['', 'null', '[]', '{', '"x"', '{"fov":"wide","keys":7,"pad":{"fire":["a"]},"quality":"ultra"}'])
      expect(loadSettings(raw)).toEqual(DEFAULTS);
  });
  it('clamps numbers and keeps valid choices', () => {
    const s = loadSettings(
      JSON.stringify({ fov: 400, sens: -3, difficulty: 2.4, quality: 'low', keys: { fire: ['KeyF'] } }),
    );
    expect([s.fov, s.sens, s.difficulty, s.quality]).toEqual([120, 0.05, 2, 'low']);
    expect(s.keys.fire).toEqual(['KeyF']);
    expect(s.keys.jump).toEqual(DEFAULTS.keys.jump);
  });
  it('carries a pair of guns over from before there were five loadouts', () => {
    const s = loadSettings(JSON.stringify({ loadout: ['lmg', 'magnum'] }));
    expect(s.kits[0].guns).toEqual(['lmg', 'magnum']);
    expect(s.kits.slice(1)).toEqual(DEFAULTS.kits.slice(1));
    expect(loadSettings(JSON.stringify({ loadout: ['pistol', 'lmg'] }))).toEqual(DEFAULTS);
  });
  it('gives back every loadout, part and finish it saved, and nothing that does not fit', () => {
    const s = loadSettings(''),
      back = () => loadSettings(JSON.stringify(s));
    s.active = 3;
    s.palette = 'mint';
    s.kits[3] = { name: 'Rooftop', guns: ['heavy', 'magnum'] };
    s.guns.heavy = { parts: { mag: 'quickmag' }, finish: 'cobalt' };
    expect(back()).toEqual(s);
    expect(kitOf(s)).toEqual(['heavy', 'magnum']);
    expect(buildsOf(s)).toEqual([{ mag: 'quickmag' }, {}]);
    s.guns.heavy = { parts: { optic: 'holo', mag: 'nope' } as never, finish: 'plaid' as never };
    s.kits[3].guns = ['magnum', 'heavy'];
    s.palette = 'plaid' as never;
    s.active = 40;
    const b = back();
    expect(b.guns).toEqual({});
    expect(b.kits[3].guns).toEqual(DEFAULTS.kits[3].guns);
    expect([b.palette, b.active]).toEqual(['blue', 4]);
  });
});
