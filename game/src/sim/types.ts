import type { V3 } from './math';
import type { WeaponId, LoadoutId } from './weapons';
export type Team = 0 | 1;
export type Surface = 'concrete' | 'brick' | 'metal' | 'wood' | 'dirt' | 'cloth' | 'flesh';
export const BTN = {
  FIRE: 1,
  ADS: 2,
  JUMP: 4,
  CROUCH: 8,
  SPRINT: 16,
  RELOAD: 32,
  MELEE: 64,
  STEADY: 128,
  SWAP: 256,
  PRIMARY: 512,
  SECONDARY: 1024,
} as const;
/** The only thing a player or bot can send to the simulation. A network layer would carry exactly this. */
export interface Cmd {
  mx: number;
  mz: number;
  yaw: number;
  pitch: number;
  buttons: number;
}
export type HitPart = 'head' | 'torso' | 'limb';
export type SimEvent =
  | { type: 'shot'; who: number; weapon: WeaponId; origin: V3; dir: V3; last: boolean }
  | { type: 'dry'; who: number }
  | { type: 'bolt'; who: number }
  | { type: 'reload'; who: number; empty: boolean; time: number }
  | { type: 'swap'; who: number; weapon: WeaponId }
  | { type: 'melee'; who: number; hit: boolean }
  | { type: 'path'; id: number; who: number; weapon: WeaponId; from: V3; to: V3; first: boolean; end: boolean }
  | { type: 'impact'; pos: V3; normal: V3; dir: V3; surface: Surface; weapon: WeaponId; exit: boolean }
  | {
      type: 'hit';
      who: number;
      by: number;
      part: HitPart;
      dmg: number;
      pos: V3;
      dir: V3;
      killed: boolean;
      weapon: WeaponId | 'melee';
    }
  | {
      type: 'kill';
      who: number;
      by: number;
      weapon: WeaponId | 'melee';
      head: boolean;
      dist: number;
      wall: boolean;
      dir: V3;
    }
  | { type: 'step'; who: number; surface: Surface; loud: number }
  | { type: 'jump'; who: number }
  | { type: 'land'; who: number; speed: number; surface: Surface }
  | { type: 'slide'; who: number; surface: Surface }
  | { type: 'mantle'; who: number; height: number }
  | { type: 'spawn'; who: number }
  | { type: 'phase'; phase: Phase }
  | { type: 'over'; winner: Team | -1 };
export type Phase = 'warmup' | 'live' | 'over';
export interface MatchOptions {
  seed: number;
  difficulty: number;
  scoreLimit: number;
  timeLimit: number;
  playerLoadout: LoadoutId;
  playerTeam: Team;
  teamSize: number;
  warmup: number;
}
