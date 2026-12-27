import { PRIMARIES, SECONDARIES, WEAPONS, type Kit, type WeaponId } from '../sim/weapons';
import { legal, type Build } from '../sim/builds';
import type { Builds } from '../sim/soldier';
import { FINISH_IDS, type FinishId } from './finishes';
import type { Quality } from './gfx/renderer';
import { MODES, type ModeId } from '../sim/modes';
import { MAPS, type MapId } from '../sim/map';
export const ACTIONS = [
  'forward',
  'back',
  'left',
  'right',
  'sprint',
  'jump',
  'crouch',
  'fire',
  'ads',
  'steady',
  'reload',
  'use',
  'melee',
  'swap',
  'primary',
  'secondary',
  'kit',
  'scores',
  'pause',
] as const;
export type Action = (typeof ACTIONS)[number];
export const ACTION_NAMES: Record<Action, string> = {
  forward: 'Move forward',
  back: 'Move back',
  left: 'Strafe left',
  right: 'Strafe right',
  sprint: 'Sprint',
  jump: 'Jump / climb',
  crouch: 'Crouch / slide',
  fire: 'Fire',
  ads: 'Aim',
  steady: 'Hold breath (scoped)',
  reload: 'Reload',
  use: 'Plant / cut charge',
  melee: 'Strike',
  swap: 'Switch weapon',
  primary: 'Primary weapon',
  secondary: 'Sidearm',
  kit: 'Change loadout',
  scores: 'Scoreboard',
  pause: 'Pause',
};
export const DEFAULT_KEYS: Record<Action, string[]> = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft'],
  jump: ['Space'],
  crouch: ['KeyC', 'ControlLeft'],
  fire: ['Mouse0'],
  ads: ['Mouse2'],
  steady: ['ShiftLeft'],
  reload: ['KeyR'],
  use: ['KeyF'],
  melee: ['KeyV', 'Mouse3'],
  swap: ['KeyQ', 'Wheel'],
  primary: ['Digit1'],
  secondary: ['Digit2'],
  kit: ['KeyB'],
  scores: ['Tab'],
  pause: ['Escape', 'KeyP'],
};
/** Standard-mapping button numbers. Sticks always move and look. */
export const DEFAULT_PAD: Record<Action, number[]> = {
  forward: [],
  back: [],
  left: [],
  right: [],
  sprint: [10],
  jump: [0],
  crouch: [1],
  fire: [7],
  ads: [6],
  steady: [10, 4],
  reload: [2],
  use: [2],
  melee: [11, 5],
  swap: [3],
  primary: [14],
  secondary: [15],
  kit: [12],
  scores: [17, 8],
  pause: [9],
};
/** A loadout as saved: a name and two guns. What is bolted to each gun is kept with the gun, so it is the same in all of them. */
export interface SavedKit {
  name: string;
  guns: Kit;
}
export interface SavedGun {
  parts: Build;
  finish: FinishId;
}
const KITS: SavedKit[] = [
  { name: 'Rifleman', guns: ['rifle', 'pistol'] },
  { name: 'Runner', guns: ['smg', 'magnum'] },
  { name: 'Breacher', guns: ['pump', 'mpistol'] },
  { name: 'Long watch', guns: ['scout', 'mpistol'] },
  { name: 'Support', guns: ['lmg', 'pistol'] },
];
export const KIT_NAME = 16;
/** Colours for your side and theirs. The first is the house style; the others stay apart for colour-blind eyes. */
export const PALETTES = {
  blue: { name: 'Blue, red', ally: '#6db8f2', foe: '#ff5136' },
  gold: { name: 'Blue, yellow', ally: '#63a8ff', foe: '#ffd02e' },
  mint: { name: 'Green, pink', ally: '#5fe0a0', foe: '#ff5cc0' },
};
export type PaletteId = keyof typeof PALETTES;
export interface Settings {
  sens: number;
  adsSens: number;
  invert: boolean;
  fov: number;
  quality: Quality;
  autoScale: boolean;
  scale: number;
  showFps: boolean;
  toggleAds: boolean;
  toggleCrouch: boolean;
  toggleSprint: boolean;
  padX: number;
  padY: number;
  padInvert: boolean;
  deadzone: number;
  assist: boolean;
  vibration: number;
  triggers: boolean;
  master: number;
  sfx: number;
  music: number;
  shake: number;
  keys: Record<Action, string[]>;
  pad: Record<Action, number[]>;
  /** Five loadouts, and which one you carry. */
  kits: SavedKit[];
  active: number;
  /** Parts and paint for every gun that has any. */
  guns: Partial<Record<WeaponId, SavedGun>>;
  palette: PaletteId;
  /** Names over your own side: 0 none, 1 when close, 2 always. */
  tags: number;
  /** Strength of the coloured edge on soldiers. */
  glow: number;
  team: 0 | 1;
  /** Skill of the other side, 0 to 4. */
  difficulty: number;
  /** Skill of your own side. */
  mates: number;
  map: MapId;
  mode: ModeId;
  /** Soldiers on each side, you included. */
  size: number;
  hard: boolean;
  /** Score, kill or round limit chosen for each mode. */
  limits: Partial<Record<ModeId, number>>;
}
const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o));
export const DEFAULTS: Settings = {
  sens: 1,
  adsSens: 1,
  invert: false,
  fov: 90,
  quality: 'high',
  autoScale: true,
  scale: 1,
  showFps: false,
  toggleAds: false,
  toggleCrouch: false,
  toggleSprint: false,
  padX: 1,
  padY: 1,
  padInvert: false,
  deadzone: 0.08,
  assist: true,
  vibration: 1,
  triggers: true,
  master: 0.9,
  sfx: 1,
  music: 0.6,
  shake: 1,
  keys: DEFAULT_KEYS,
  pad: DEFAULT_PAD,
  kits: KITS,
  active: 0,
  guns: {},
  palette: 'blue',
  tags: 2,
  glow: 0.6,
  team: 0,
  difficulty: 1,
  mates: 1,
  map: 'corrow',
  mode: 'tdm',
  size: 6,
  hard: false,
  limits: {},
};
const KEY = 'slagline.settings.1';
const RANGE: Partial<Record<keyof Settings, [number, number]>> = {
  sens: [0.05, 6],
  adsSens: [0.2, 2],
  fov: [65, 120],
  scale: [0.5, 1],
  padX: [0.3, 3],
  padY: [0.3, 3],
  deadzone: [0.02, 0.35],
  vibration: [0, 1],
  master: [0, 1],
  sfx: [0, 1],
  music: [0, 1],
  shake: [0, 1],
  difficulty: [0, 4],
  mates: [0, 4],
  size: [3, 8],
  active: [0, KITS.length - 1],
  tags: [0, 2],
  glow: [0, 1],
};
/** Reads saved settings, dropping anything missing, mistyped or out of range. */
export function loadSettings(
  raw: string | null = (() => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  })(),
): Settings {
  const s = clone(DEFAULTS);
  let o: Record<string, unknown> = {};
  try {
    o = JSON.parse(raw || '{}') || {};
  } catch {
    return s;
  }
  for (const k of Object.keys(s) as (keyof Settings)[]) {
    const v = o[k];
    if (v === undefined || typeof v !== typeof s[k]) continue;
    if (k === 'limits') {
      for (const m of MODES) {
        const n = (v as Record<string, unknown>)?.[m.id];
        if (m.limits.includes(n as number)) s.limits[m.id] = n as number;
      }
    } else if (k === 'kits') {
      s.kits.forEach((kit, i) => {
        const q = (v as SavedKit[])[i];
        if (typeof q?.name === 'string' && q.name.trim()) kit.name = q.name.trim().slice(0, KIT_NAME);
        take(kit.guns, q?.guns);
      });
    } else if (k === 'guns') {
      for (const w of Object.keys(WEAPONS) as WeaponId[]) {
        const g = (v as Record<string, SavedGun>)?.[w];
        if (!g || typeof g !== 'object') continue;
        const parts = legal(w, g.parts && typeof g.parts === 'object' ? g.parts : {}),
          finish = FINISH_IDS.includes(g.finish) ? g.finish : 'factory';
        if (Object.keys(parts).length || finish !== 'factory') s.guns[w] = { parts, finish };
      }
    } else if (k === 'keys' || k === 'pad') {
      for (const a of ACTIONS) {
        const l = (v as Record<string, unknown>)?.[a];
        if (Array.isArray(l) && l.every((x) => typeof x === (k === 'keys' ? 'string' : 'number')))
          (s[k] as Record<string, unknown>)[a] = l.slice(0, 3);
      }
    } else if (typeof v === 'number') {
      const r = RANGE[k];
      if (Number.isFinite(v)) (s as unknown as Record<string, unknown>)[k] = r ? Math.min(r[1], Math.max(r[0], v)) : v;
    } else (s as unknown as Record<string, unknown>)[k] = v;
  }
  // Saves from before there were five: one pair of guns, or older still, the name of a class.
  if (o.kits === undefined && o.loadout !== undefined)
    take(s.kits[0].guns, o.loadout === 'marksman' ? ['sniper', 'pistol'] : o.loadout);
  if (!['low', 'medium', 'high'].includes(s.quality)) s.quality = DEFAULTS.quality;
  if (!Object.hasOwn(PALETTES, s.palette)) s.palette = DEFAULTS.palette;
  if (s.team !== 1) s.team = 0;
  if (!Object.hasOwn(MAPS, s.map)) s.map = DEFAULTS.map;
  if (!MODES.some((m) => m.id === s.mode)) s.mode = DEFAULTS.mode;
  for (const k of ['difficulty', 'mates', 'size', 'active', 'tags'] as const) s[k] = Math.round(s[k]);
  return s;
}
/** Copies a pair of guns over, slot by slot, where each belongs in its slot. */
function take(to: Kit, from: unknown) {
  const [a, b] = Array.isArray(from) ? from : [];
  if (PRIMARIES.includes(a)) to[0] = a;
  if (SECONDARIES.includes(b)) to[1] = b;
}
export const gunOf = (s: Settings, w: WeaponId): SavedGun => s.guns[w] ?? { parts: {}, finish: 'factory' };
export const kitOf = (s: Settings): Kit => [...s.kits[s.active].guns];
export const buildsOf = (s: Settings) => kitOf(s).map((w) => ({ ...gunOf(s, w).parts })) as Builds;
export const limitOf = (s: Settings, m: ModeId) => s.limits[m] ?? MODES.find((q) => q.id === m)!.limit;
/** Two actions that never apply at the same moment may sit on one button. */
export const mayShare = (a: Action, b: Action) => ['sprint,steady', 'reload,use'].includes([a, b].sort().join());
export const saveSettings = (s: Settings) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode: settings last for this visit */
  }
};
const NICE: Record<string, string> = {
  Mouse0: 'Left click',
  Mouse1: 'Middle click',
  Mouse2: 'Right click',
  Mouse3: 'Mouse 4',
  Mouse4: 'Mouse 5',
  Wheel: 'Mouse wheel',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  ControlLeft: 'Left Ctrl',
  ControlRight: 'Right Ctrl',
  AltLeft: 'Left Alt',
  Space: 'Space',
  Escape: 'Esc',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};
export const keyName = (c: string) => NICE[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
export const PAD_NAMES = [
  '✕',
  '○',
  '□',
  '△',
  'L1',
  'R1',
  'L2',
  'R2',
  'Create',
  'Options',
  'L3',
  'R3',
  'D-pad ↑',
  'D-pad ↓',
  'D-pad ←',
  'D-pad →',
  'PS',
  'Touchpad',
];
const XBOX = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'View',
  'Menu',
  'LS',
  'RS',
  'D-pad ↑',
  'D-pad ↓',
  'D-pad ←',
  'D-pad →',
  'Guide',
  'Share',
];
export const padName = (b: number, sony: boolean) => (sony ? PAD_NAMES : XBOX)[b] || 'Button ' + b;
