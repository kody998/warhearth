import { type V3, v3 } from './math';
import type { WeaponDef, WeaponId, Kit } from './weapons';
import { tune, type Build } from './builds';
import type { Cmd, Team, HitPart } from './types';
import type { Order } from './modes';
import type RAPIER from '@dimforge/rapier3d-compat';
export const RADIUS = 0.33,
  STAND = 1.8,
  CROUCH = 1.2,
  EYE_DROP = 0.17;
export interface Slot {
  id: WeaponId;
  ammo: number;
  reserve: number;
  /** The gun as built, parts and all. */
  def: WeaponDef;
  build: Build;
}
export type Builds = [Build, Build];
export type WState = 'raise' | 'lower' | 'ready' | 'reload' | 'bolt' | 'melee';
export class Soldier {
  alive = false;
  respawnAt = 0;
  pos: V3 = v3();
  vel: V3 = v3();
  yaw = 0;
  pitch = 0;
  grounded = true;
  airTime = 0;
  fallSpeed = 0;
  crouch = 0;
  wantCrouch = false;
  sprinting = false;
  sliding = 0;
  slideCd = 0;
  slideDir: V3 = v3();
  mantle: { from: V3; to: V3; t: number; dur: number } | null = null;
  stepDist = 0;
  stepSide = 0;
  jumpBuf = 0;
  coyote = 0;
  health = 100;
  lastHurt = -99;
  lastHurtBy = -1;
  hurtDir: V3 = v3();
  slots: Slot[] = [];
  cur = 0;
  next = -1;
  wstate: WState = 'raise';
  wt = 0;
  wdur = 0;
  needBolt = false;
  reloadEmpty = false;
  reloadFed = false;
  /** Loading shells one at a time: 0 reaching for the first, 1 feeding them in, 2 closing up. */
  feed = 0;
  /** Rounds of a burst still to come. */
  volley = 0;
  /** The last shot that landed, so a load of pellets counts as one hit. */
  lastHitShot = -1;
  ads = 0;
  sprintT = 0;
  nextShot = 0;
  lastShot = -9;
  fireBuf = 0;
  shots = 0;
  heat = 0;
  triggerWas = false;
  meleeCd = 0;
  breath = 1;
  steady = 0;
  swayT = 0;
  recP = 0;
  recY = 0;
  recPv = 0;
  recYv = 0;
  /** recoil the player has already pulled down; the client folds this into its own view pitch. */ absorb = 0;
  lastCmdPitch = 0;
  kills = 0;
  deaths = 0;
  score = 0;
  streak = 0;
  headshots = 0;
  shotsFired = 0;
  shotsHit = 0;
  spawnT = -9;
  protect = 0;
  lastSeenT = -99;
  /** A different kit, waiting for the next moment it may be handed over, and when the last one was. */
  want: { kit: Kit; builds: Builds } | null = null;
  kitT = -99;
  /** Kills, rungs or bullets that count towards an everyone-for-themselves win. */
  tally = 0;
  /** 0 to 1 while planting or cutting a charge. */
  use = 0;
  useKind: 'plant' | 'defuse' | null = null;
  /** How badly the last hits have broken this soldier's stride, fading in about a third of a second. */
  stagger = 0;
  /** How much of a landing the legs are still soaking up. */
  jolt = 0;
  /** Walls being brushed against, and for how many more ticks that counts. */
  brush: { x: number; z: number }[] = [];
  brushT = 0;
  order: Order | null = null;
  cmd: Cmd = { mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0 };
  prevButtons = 0;
  body!: RAPIER.Collider;
  bodyHalf = 0;
  constructor(
    public id: number,
    public team: Team,
    public name: string,
    public isBot: boolean,
    public loadout: Kit,
    /** What is bolted onto each of the two. */
    public builds: Builds = [{}, {}],
  ) {}
  get slot() {
    return this.slots[this.cur];
  }
  get def() {
    return this.slots[this.cur].def;
  }
  get height() {
    return STAND + (CROUCH - STAND) * this.crouch;
  }
  arm(ids?: [WeaponId, WeaponId], ammo?: [number, number][]) {
    // Guns the mode hands out are stock; your own come as you built them.
    this.slots = (ids || this.loadout).map((id, i) => {
      const build = !ids || id === this.loadout[i] ? this.builds[i] : {},
        def = tune(id, build);
      return { id, def, build, ammo: ammo ? ammo[i][0] : def.mag, reserve: ammo ? ammo[i][1] : def.reserve };
    });
    this.cur = 0;
    this.next = -1;
    this.wstate = 'raise';
    this.wdur = this.slots[0].def.raise;
    this.wt = 0;
    this.needBolt = false;
    this.volley = 0;
    this.feed = 0;
  }
  eye(): V3 {
    return { x: this.pos.x, y: this.pos.y + this.height - EYE_DROP, z: this.pos.z };
  }
  /** Breathing sway, in radians; holding breath calms it until it runs out. */
  sway() {
    const w = this.def.sway * this.ads * (1 - this.steady * 0.9) * (1 + this.crouch * -0.35),
      t = this.swayT;
    return {
      y: w * (Math.sin(t * 0.93) + 0.45 * Math.sin(t * 2.17 + 1)),
      p: w * (0.8 * Math.sin(t * 1.31 + 2) + 0.35 * Math.sin(t * 2.71)),
    };
  }
  aimYaw() {
    return this.yaw + this.recY + this.sway().y;
  }
  aimPitch() {
    return this.pitch + this.absorb + this.recP + this.sway().p;
  }
  /** Hit volumes follow stance; the rendered body is posed to match them. */
  hitboxes(): { a: V3; b: V3; r: number; part: HitPart }[] {
    const { x, y, z } = this.pos,
      c = this.crouch,
      f = Math.sin(this.yaw),
      g = Math.cos(this.yaw),
      slide = this.sliding > 0 ? 1 : 0,
      fw = (d: number, h: number): V3 => ({ x: x - f * d, y: y + h, z: z - g * d });
    const top = this.height,
      lean = 0.1 + c * 0.1 - slide * 0.34;
    return [
      { a: fw(lean, top - 0.2), b: fw(lean + 0.01, top - 0.1), r: 0.125, part: 'head' },
      { a: fw(0.02, top * 0.56), b: fw(lean * 0.8, top - 0.46), r: 0.235, part: 'torso' },
      { a: fw(slide * 0.6, 0.12), b: fw(0, top * 0.5), r: 0.17, part: 'limb' },
    ];
  }
}
