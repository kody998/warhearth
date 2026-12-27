import type { V3 } from './math';
import type { WeaponId, Kit } from './weapons';
import type { MapId } from './mapkit';
import type { ModeId } from './modes';
import type { Build } from './builds';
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
  USE: 2048,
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
  | { type: 'shot'; who: number; weapon: WeaponId; origin: V3; dir: V3; last: boolean; quiet: boolean }
  | { type: 'dry'; who: number }
  | { type: 'bolt'; who: number }
  | { type: 'reload'; who: number; empty: boolean; time: number }
  | { type: 'swap'; who: number; weapon: WeaponId }
  | { type: 'melee'; who: number; hit: boolean }
  | { type: 'path'; id: number; who: number; weapon: WeaponId; from: V3; to: V3; first: boolean; end: boolean }
  | { type: 'impact'; pos: V3; normal: V3; dir: V3; surface: Surface; weapon: WeaponId; exit: boolean; wall?: boolean }
  /** A round glancing off something hard and flying on. */
  | { type: 'ricochet'; who: number; pos: V3; normal: V3; dir: V3; surface: Surface; weapon: WeaponId }
  | { type: 'shell'; who: number; n: number; time: number; last: boolean }
  | { type: 'launch'; id: number; who: number; weapon: WeaponId; p: V3; v: V3 }
  | { type: 'bounce'; id: number; p: V3; n: V3; speed: number; surface: Surface }
  /** Cells of a breakable wall coming out: from bullets (hard is small) or a blast. */
  | { type: 'break'; wall: number; cells: number[]; dir: V3; hard: number }
  | { type: 'mend' }
  | {
      type: 'hit';
      who: number;
      by: number;
      part: HitPart;
      dmg: number;
      pos: V3;
      dir: V3;
      killed: boolean;
      weapon: WeaponId | 'melee' | 'blast';
    }
  | {
      type: 'kill';
      who: number;
      by: number;
      weapon: WeaponId | 'melee' | 'blast';
      head: boolean;
      dist: number;
      wall: boolean;
      /** Killed by a round that had come off a wall. */
      bounce: boolean;
      dir: V3;
    }
  | { type: 'step'; who: number; surface: Surface; loud: number }
  | { type: 'jump'; who: number }
  | { type: 'land'; who: number; speed: number; surface: Surface }
  | { type: 'slide'; who: number; surface: Surface }
  | { type: 'mantle'; who: number; height: number }
  | { type: 'spawn'; who: number }
  /** New guns handed over in the field. */
  | { type: 'rekit'; who: number; weapon: WeaponId }
  | { type: 'phase'; phase: Phase }
  /** winner is a side; in everyone-for-themselves modes `id` is the soldier who won. */
  | { type: 'over'; winner: Team | -1; id: number }
  | { type: 'round'; n: number; winner: Team | -1; why: string }
  | { type: 'award'; who: number; pts: number; text: string }
  | { type: 'zone'; label: string; team: Team | -1; by: Team | -1 }
  | {
      type: 'item';
      what: 'take' | 'drop' | 'return' | 'score' | 'plant' | 'defuse';
      kind: 'charge' | 'can' | 'case';
      who: number;
      team: Team;
      p: V3;
    }
  | { type: 'use'; who: number; kind: 'plant' | 'defuse'; time: number }
  /** Something going off. Without a weapon it is the charge. */
  | { type: 'boom'; p: V3; n: V3; r: number; weapon: WeaponId | null; id: number };
export type Phase = 'warmup' | 'live' | 'between' | 'over';
export interface MatchOptions {
  map?: MapId;
  mode?: ModeId;
  seed: number;
  /** Skill of the other side, 0 to 4. */
  difficulty: number;
  /** Skill of your own side; the same as theirs when left out. */
  mates?: number;
  /** Hard rules: guns hit harder, no radar pings, no crosshair. */
  hard?: boolean;
  scoreLimit: number;
  timeLimit: number;
  playerLoadout: Kit;
  /** Parts fitted to the player's two guns. */
  playerBuilds?: [Build, Build];
  playerTeam: Team;
  teamSize: number;
  warmup: number;
}
