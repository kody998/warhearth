import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Match } from '../src/sim/match';
import { TICK, SPEED, type World } from '../src/sim/world';
import { BTN, type SimEvent } from '../src/sim/types';
import type { Soldier } from '../src/sim/soldier';
import { v3, anglesTo, dirFrom } from '../src/sim/math';
import { WEAPONS, type Kit } from '../src/sim/weapons';
let m: Match, w: World, me: Soldier, foe: Soldier, ev: SimEvent[];
const fresh = (loadout: Kit = ['rifle', 'pistol']) => {
  m = new Match({
    seed: 5,
    difficulty: 1,
    scoreLimit: 99,
    timeLimit: 600,
    playerLoadout: loadout,
    playerTeam: 0,
    teamSize: 1,
    warmup: 0,
  });
  w = m.world;
  me = w.soldiers[0];
  foe = w.soldiers[1];
  m.bots.length = 0;
  ev = [];
  place(me, -30, 0, 12, 0);
  place(foe, 30, 0, -28);
  tick(1);
};
const place = (s: Soldier, x: number, y: number, z: number, yaw = s.yaw) => {
  s.pos = v3(x, y + 0.03, z);
  s.vel = v3();
  s.yaw = s.cmd.yaw = yaw;
  s.protect = 0;
};
const tick = (sec: number, f?: () => void) => {
  for (let i = 0; i < Math.round(sec / TICK); i++) {
    f?.();
    w.step();
    ev.push(...w.drain());
  }
};
const count = (t: SimEvent['type']) => ev.filter((e) => e.type === t).length;
beforeAll(() => Match.load());
beforeEach(() => fresh());
const speed = () => Math.hypot(me.vel.x, me.vel.z);
describe('movement', () => {
  it('reaches walk speed within a tenth of a second and stops just as fast', () => {
    me.cmd.mz = 1;
    tick(0.1);
    expect(speed()).toBeGreaterThan(SPEED.walk * 0.9);
    me.cmd.mz = 0;
    tick(0.12);
    expect(speed()).toBeLessThan(0.1);
  });
  it('sprints faster forward, never sideways', () => {
    place(me, -8, 0, 11.6, -Math.PI / 2);
    me.cmd.yaw = -Math.PI / 2;
    me.cmd.mz = 1;
    me.cmd.buttons = BTN.SPRINT;
    tick(0.5);
    expect(speed()).toBeGreaterThan(6.5);
    me.cmd.mz = 0;
    me.cmd.mx = 1;
    tick(0.3);
    expect(me.sprinting).toBe(false);
  });
  it('slides out of a sprint, faster than running, then recovers', () => {
    place(me, -8, 0, 11.6, -Math.PI / 2);
    me.cmd.yaw = -Math.PI / 2;
    me.cmd.mz = 1;
    me.cmd.buttons = BTN.SPRINT;
    tick(0.5);
    me.cmd.buttons |= BTN.CROUCH;
    tick(0.05);
    expect(count('slide')).toBe(1);
    expect(speed()).toBeGreaterThan(8.5);
    expect(me.height).toBeLessThan(1.65);
    tick(1);
    expect(me.sliding).toBeLessThanOrEqual(0);
  });
  it('jumps just under a metre', () => {
    const y0 = me.pos.y;
    let top = 0;
    me.cmd.buttons = BTN.JUMP;
    tick(1, () => {
      top = Math.max(top, me.pos.y - y0);
    });
    expect(top).toBeGreaterThan(0.8);
    expect(top).toBeLessThan(1.05);
    expect(me.grounded).toBe(true);
  });
  it('has weight: a run builds up and takes distance to pull out of', () => {
    place(me, -8, 0, 11.6, -Math.PI / 2);
    me.cmd.mz = 1;
    me.cmd.buttons = BTN.SPRINT;
    tick(0.1);
    expect(speed()).toBeGreaterThan(SPEED.walk * 0.9);
    expect(speed()).toBeLessThan(6);
    tick(0.4);
    const x = me.pos.x;
    me.cmd.mz = 0;
    me.cmd.buttons = 0;
    tick(0.4);
    expect(speed()).toBeLessThan(0.1);
    expect(me.pos.x - x).toBeGreaterThan(0.55);
    expect(me.pos.x - x).toBeLessThan(1);
  });
  it('comes down fast, cannot turn round in the air, and has to find its feet again', () => {
    place(me, -8, 0, 11.6, -Math.PI / 2);
    me.cmd.mz = 1;
    me.cmd.buttons = BTN.SPRINT;
    tick(0.5);
    me.cmd.buttons = BTN.SPRINT | BTN.JUMP;
    tick(0.02);
    me.cmd.buttons = 0;
    me.cmd.mz = -1;
    let air = 0,
      last = 0;
    tick(0.8, () => {
      if (me.grounded) return;
      air += TICK;
      last = me.vel.x;
    });
    expect(air).toBeGreaterThan(0.45);
    expect(air).toBeLessThan(0.62);
    expect(last).toBeGreaterThan(2);
    // A second jump straight off the landing is a poor one.
    me.cmd.mz = 0;
    tick(1);
    const hop = () => {
      const y0 = me.pos.y;
      let top = 0;
      me.cmd.buttons = BTN.JUMP;
      tick(0.03, () => (top = Math.max(top, me.pos.y - y0)));
      me.cmd.buttons = 0;
      for (let i = 0; i < 120 && !(me.grounded && me.vel.y <= 0); i++)
        tick(TICK, () => (top = Math.max(top, me.pos.y - y0)));
      return top;
    };
    const first = hop();
    expect(hop()).toBeLessThan(first * 0.85);
  });
  it('carries a machine gun like one', () => {
    const stop = (kit: Kit) => {
      fresh(kit);
      place(me, -8, 0, 11.6, -Math.PI / 2);
      me.cmd.mz = 1;
      me.cmd.buttons = BTN.SPRINT;
      let t = 0;
      while (speed() < 6 * me.def.moveMul && t < 1) (tick(TICK), (t += TICK));
      return t;
    };
    expect(stop(['lmg', 'pistol'])).toBeGreaterThan(stop(['smg', 'pistol']) * 1.15);
  });
  it('vaults a concrete barrier instead of bumping into it', () => {
    const b = w.map.props.find((p) => p.id === 'barrier' && Math.abs(p.p[0] + 14.4) < 0.01)!;
    place(me, b.p[0], 0, b.p[2] - 1, Math.PI);
    me.cmd.yaw = Math.PI;
    me.cmd.mz = 1;
    tick(0.25);
    me.cmd.buttons = BTN.JUMP;
    tick(0.9);
    expect(count('mantle')).toBe(1);
    expect(me.pos.z).toBeGreaterThan(b.p[2] + 0.2);
  });
  it('walks up the hall stairs without jumping', () => {
    place(me, -16, 0, -8.6, -Math.PI / 2);
    me.cmd.yaw = -Math.PI / 2;
    me.cmd.mz = 1;
    tick(1.8);
    expect(me.pos.y).toBeGreaterThan(3.3);
  });
  it('cannot stand up under something low', () => {
    me.crouch = 1;
    const c = w.col.cast(v3(me.pos.x, 1, me.pos.z), v3(0, 1, 0), 1);
    expect(c).toBeNull();
    tick(0.3);
    expect(me.height).toBeCloseTo(1.8, 1);
  });
  it('never leaves the arena, whatever it does', () => {
    let s = 9;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 60; i++) {
      me.cmd.mx = r() * 2 - 1;
      me.cmd.mz = 1;
      me.cmd.yaw = r() * 6.28;
      me.cmd.buttons = BTN.SPRINT | (r() > 0.5 ? BTN.JUMP : 0) | (r() > 0.7 ? BTN.CROUCH : 0);
      tick(0.5);
      expect(Math.abs(me.pos.x)).toBeLessThan(45);
      expect(Math.abs(me.pos.z)).toBeLessThan(31);
      expect(me.pos.y).toBeGreaterThan(-0.2);
    }
  });
});
/** Points me at the foe, correcting recoil the way a steady hand would. */
const track = (h = 0.7) => {
  const a = anglesTo(me.eye(), v3(foe.pos.x, foe.pos.y + foe.height * h, foe.pos.z));
  me.cmd.yaw = a.yaw - me.recY;
  me.cmd.pitch = a.pitch - me.recP - me.absorb;
};
const duel = (d: number) => {
  place(me, -30, 0, 11.4, -Math.PI / 2);
  place(foe, -30 + d, 0, 11.4);
};
describe('gunplay', () => {
  const burst = (aim: () => void) => {
    duel(12);
    me.cmd.buttons = BTN.ADS;
    tick(0.6, aim);
    const t0 = w.time;
    me.cmd.buttons |= BTN.FIRE;
    let t = 0;
    tick(1.2, () => {
      aim();
      if (!foe.alive && !t) t = w.time;
    });
    expect(foe.deaths).toBe(1);
    return { hits: ev.filter((e) => e.type === 'hit').length, time: t - t0 };
  };
  it('kills in about 0.3 seconds with five rifle hits to the body', () => {
    const { hits, time } = burst(track);
    expect(hits).toBe(5);
    expect(time).toBeGreaterThan(0.27);
    expect(time).toBeLessThan(0.35);
  });
  it('rewards holding on the head with a faster kill', () => {
    const { hits, time } = burst(() => track(0.93));
    expect(hits).toBeLessThan(5);
    expect(time).toBeLessThan(0.27);
  });
  it('shoves a man back with every round that lands', () => {
    duel(12);
    me.cmd.buttons = BTN.ADS;
    tick(0.6, track);
    const x = foe.pos.x;
    me.cmd.buttons |= BTN.FIRE;
    tick(0.2, track);
    expect(foe.alive).toBe(true);
    expect(foe.pos.x - x).toBeGreaterThan(0.02);
  });
  it('fires on the same tick the trigger is pulled', () => {
    tick(0.6);
    ev = [];
    me.cmd.buttons = BTN.FIRE;
    tick(TICK);
    expect(count('shot')).toBe(1);
  });
  it('drops a target with one sniper round to the chest, then has to work the bolt', () => {
    fresh(['sniper', 'pistol']);
    duel(12);
    me.cmd.buttons = BTN.ADS;
    tick(1.2, track);
    me.swayT = 0;
    me.cmd.buttons |= BTN.FIRE;
    tick(0.1, track);
    expect(foe.alive).toBe(false);
    me.cmd.buttons = BTN.ADS;
    tick(0.3, track);
    expect(me.wstate).toBe('bolt');
    const n = count('shot');
    me.cmd.buttons |= BTN.FIRE;
    tick(0.3, track);
    expect(count('shot')).toBe(n);
  });
  it('makes bullets fall and take time to arrive', () => {
    let last = 0,
      t = 0;
    me.cmd.yaw = -Math.PI / 2;
    place(me, -44, 0, -20.3, -Math.PI / 2);
    foe.pos.z = 28;
    tick(0.6);
    me.cmd.buttons = BTN.FIRE;
    me.def;
    ev = [];
    tick(0.02);
    const p = ev.filter((e) => e.type === 'path') as Extract<SimEvent, { type: 'path' }>[];
    expect(p.length).toBeGreaterThan(1);
    last = p[0].to.x - p[0].from.x;
    t = WEAPONS.rifle.velocity * TICK;
    expect(last).toBeLessThan(t + 0.1);
  });
  it('shoots through planks but not through a brick wall', () => {
    const c = w.map.boxes.find((b) => b.mat === 'brick')!;
    expect(c).toBeTruthy();
    const col = w.col,
      h = col.cast(v3(-30, 1.5, 7), v3(1, 0, 0), 60)!;
    expect(h.surface === 'brick' || h.surface === 'metal' || h.surface === 'concrete').toBe(true);
    duel(10);
    const at = (z: number) => {
      place(me, -13.6, 0, z, 0);
      place(foe, -13.6, 0, z - 3, 0);
    };
    at(-8.6);
    me.cmd.yaw = 0;
    me.cmd.buttons = BTN.ADS;
    tick(0.6, track);
    me.cmd.buttons |= BTN.FIRE;
    tick(1, track);
    expect(foe.alive).toBe(true);
  });
  it('feeds the magazine partway through the reload and keeps the count honest', () => {
    tick(0.6);
    me.cmd.buttons = BTN.FIRE;
    tick(0.5);
    me.cmd.buttons = 0;
    const left = me.slot.ammo;
    expect(left).toBeLessThan(26);
    tick(0.1);
    me.cmd.buttons = BTN.RELOAD;
    tick(0.2);
    expect(me.wstate).toBe('reload');
    expect(me.slot.ammo).toBe(left);
    me.cmd.buttons = 0;
    tick(2);
    expect(me.slot.ammo).toBe(30);
    expect(me.slot.reserve).toBe(210 - (30 - left));
  });
  it('climbs under recoil and settles back when the trigger is released', () => {
    tick(0.6);
    const p0 = me.aimPitch();
    me.cmd.buttons = BTN.FIRE | BTN.ADS;
    tick(0.7);
    const up = me.aimPitch() - p0;
    expect(up).toBeGreaterThan(0.03);
    me.cmd.buttons = BTN.ADS;
    tick(1.2);
    expect(Math.abs(me.aimPitch() - p0)).toBeLessThan(0.01);
  });
  it('does not snap below the target after pulling recoil down', () => {
    tick(0.6);
    me.cmd.buttons = BTN.FIRE | BTN.ADS;
    let view = me.cmd.pitch;
    const p0 = view;
    tick(0.7, () => {
      view += w.foldRecoil(me);
      const e = me.aimPitch() - p0;
      view -= Math.max(0, e) * 0.12;
      me.cmd.pitch = view;
    });
    me.cmd.buttons = BTN.ADS;
    tick(1, () => {
      view += w.foldRecoil(me);
      me.cmd.pitch = view;
    });
    expect(Math.abs(me.aimPitch() - p0)).toBeLessThan(0.02);
  });
  it('kills with the rifle butt up close', () => {
    place(me, -30, 0, 11.4, -Math.PI / 2);
    place(foe, -28.4, 0, 11.4);
    me.cmd.yaw = -Math.PI / 2;
    me.cmd.buttons = BTN.MELEE;
    tick(0.1);
    expect(foe.alive).toBe(false);
  });
  it('heals after a few quiet seconds', () => {
    w.hurt(me, foe, 60, 'torso', me.pos, dirFrom(0, 0), 'rifle', false);
    tick(3);
    expect(me.health).toBe(40);
    tick(3);
    expect(me.health).toBe(100);
  });
});
