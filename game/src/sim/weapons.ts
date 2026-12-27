export type WeaponId = 'rifle' | 'sniper' | 'pistol';
export interface WeaponDef {
  id: WeaponId;
  name: string;
  kind: string;
  blurb: string;
  auto: boolean;
  bolt: boolean;
  /** [metres, damage] pairs, linearly interpolated. */ damage: [number, number][];
  head: number;
  limb: number;
  rpm: number;
  mag: number;
  reserve: number;
  reload: number;
  reloadEmpty: number;
  boltTime: number;
  adsTime: number;
  raise: number;
  lower: number;
  sprintOut: number;
  moveMul: number;
  adsMoveMul: number;
  hipSpread: number;
  adsSpread: number;
  moveSpread: number;
  bloom: number;
  recoil: { up: number; side: number; bias: number[]; snap: number; recover: number };
  sway: number;
  velocity: number;
  drop: number;
  pen: number;
  zoom: number;
  scoped: boolean;
  tracerEvery: number;
}
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  rifle: {
    id: 'rifle',
    name: 'Harrow KR-6',
    kind: 'Assault rifle',
    blurb: 'Full-auto carbine with a 1.6x prism sight. Five hits drop a target inside 35 m, four with one to the head.',
    auto: true,
    bolt: false,
    damage: [
      [0, 22],
      [35, 22],
      [60, 17.5],
      [200, 15],
    ],
    head: 1.55,
    limb: 0.92,
    rpm: 790,
    mag: 30,
    reserve: 210,
    reload: 1.95,
    reloadEmpty: 2.45,
    boltTime: 0,
    adsTime: 0.21,
    raise: 0.42,
    lower: 0.2,
    sprintOut: 0.17,
    moveMul: 0.97,
    adsMoveMul: 0.62,
    hipSpread: 2.6,
    adsSpread: 0.06,
    moveSpread: 1.2,
    bloom: 0.16,
    recoil: {
      up: 0.42,
      side: 0.16,
      bias: [0, 0.1, 0.3, 0.2, -0.2, -0.5, -0.4, 0.1, 0.5, 0.6, 0.2, -0.3],
      snap: 60,
      recover: 9,
    },
    sway: 0.0009,
    velocity: 880,
    drop: 9.8,
    pen: 0.22,
    zoom: 1.6,
    scoped: false,
    tracerEvery: 3,
  },
  sniper: {
    id: 'sniper',
    name: 'Longcoat 762',
    kind: 'Bolt-action sniper',
    blurb: 'One shot to the chest or head at any range. Work the bolt, lead the target, hold your breath.',
    auto: false,
    bolt: true,
    damage: [
      [0, 118],
      [200, 104],
    ],
    head: 2.2,
    limb: 0.72,
    rpm: 400,
    mag: 5,
    reserve: 40,
    reload: 2.7,
    reloadEmpty: 3.1,
    boltTime: 1.08,
    adsTime: 0.34,
    raise: 0.6,
    lower: 0.26,
    sprintOut: 0.24,
    moveMul: 0.92,
    adsMoveMul: 0.42,
    hipSpread: 5.5,
    adsSpread: 0,
    moveSpread: 2.5,
    bloom: 0,
    recoil: { up: 3.6, side: 0.55, bias: [0.4, -0.3, 0.6], snap: 42, recover: 5.2 },
    sway: 0.0046,
    velocity: 820,
    drop: 9.8,
    pen: 0.55,
    zoom: 5.5,
    scoped: true,
    tracerEvery: 1,
  },
  pistol: {
    id: 'pistol',
    name: 'Stave P-9',
    kind: 'Sidearm',
    blurb: 'Snappy nine-shot sidearm. Faster to draw than any reload.',
    auto: false,
    bolt: false,
    damage: [
      [0, 28],
      [14, 28],
      [32, 19],
      [200, 14],
    ],
    head: 1.6,
    limb: 0.9,
    rpm: 430,
    mag: 9,
    reserve: 54,
    reload: 1.45,
    reloadEmpty: 1.75,
    boltTime: 0,
    adsTime: 0.14,
    raise: 0.26,
    lower: 0.13,
    sprintOut: 0.11,
    moveMul: 1.0,
    adsMoveMul: 0.8,
    hipSpread: 1.9,
    adsSpread: 0.12,
    moveSpread: 0.9,
    bloom: 0.5,
    recoil: { up: 0.95, side: 0.28, bias: [0.1, -0.2, 0.3, -0.1], snap: 55, recover: 11 },
    sway: 0.0012,
    velocity: 360,
    drop: 9.8,
    pen: 0.08,
    zoom: 1.2,
    scoped: false,
    tracerEvery: 2,
  },
};
export type LoadoutId = 'rifleman' | 'marksman';
export const LOADOUTS: Record<LoadoutId, { name: string; primary: WeaponId; secondary: WeaponId }> = {
  rifleman: { name: 'Rifleman', primary: 'rifle', secondary: 'pistol' },
  marksman: { name: 'Marksman', primary: 'sniper', secondary: 'pistol' },
};
export const damageAt = (w: WeaponDef, d: number) => {
  const t = w.damage;
  for (let i = 1; i < t.length; i++)
    if (d <= t[i][0]) {
      const k = (d - t[i - 1][0]) / (t[i][0] - t[i - 1][0]);
      return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * k;
    }
  return t[t.length - 1][1];
};
