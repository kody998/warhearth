import { PRIMARIES, SECONDARIES, type Kit } from '../sim/weapons';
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
  scores: [17, 8],
  pause: [9],
};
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
  /** What you carry: a primary and a second weapon. */
  loadout: Kit;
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
  loadout: ['rifle', 'pistol'],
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
    // Older saves named a class instead of listing guns.
    if (k === 'loadout' && v === 'marksman') s.loadout = ['sniper', 'pistol'];
    if (v === undefined || typeof v !== typeof s[k]) continue;
    if (k === 'limits') {
      for (const m of MODES) {
        const n = (v as Record<string, unknown>)?.[m.id];
        if (m.limits.includes(n as number)) s.limits[m.id] = n as number;
      }
    } else if (k === 'loadout') {
      const [a, b] = Array.isArray(v) ? v : [];
      if (PRIMARIES.includes(a)) s.loadout[0] = a;
      if (SECONDARIES.includes(b)) s.loadout[1] = b;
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
  if (!['low', 'medium', 'high'].includes(s.quality)) s.quality = DEFAULTS.quality;
  if (s.team !== 1) s.team = 0;
  if (!Object.hasOwn(MAPS, s.map)) s.map = DEFAULTS.map;
  if (!MODES.some((m) => m.id === s.mode)) s.mode = DEFAULTS.mode;
  for (const k of ['difficulty', 'mates', 'size'] as const) s[k] = Math.round(s[k]);
  return s;
}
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
