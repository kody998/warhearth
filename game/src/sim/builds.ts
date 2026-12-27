import { WEAPONS, type WeaponDef, type WeaponId } from './weapons';
/** What a gun can have bolted on. Every part gives something and takes something. */
export type PartSlot = 'optic' | 'muzzle' | 'under' | 'mag' | 'laser';
export type PartId = 'holo' | 'suppressor' | 'brake' | 'grip' | 'bigmag' | 'quickmag' | 'laser';
export type Build = Partial<Record<PartSlot, PartId>>;
export interface PartDef {
  slot: PartSlot;
  name: string;
  blurb: string;
  plus: string;
  minus: string;
}
export const SLOT_NAMES: Record<PartSlot, string> = {
  optic: 'Sight',
  muzzle: 'Muzzle',
  under: 'Grip',
  mag: 'Magazine',
  laser: 'Laser',
};
export const PARTS: Record<PartId, PartDef> = {
  holo: {
    slot: 'optic',
    name: 'Window sight',
    blurb: 'A lit ring in a clear pane.',
    plus: 'Clear view, quicker aim',
    minus: 'Climbs a little more',
  },
  suppressor: {
    slot: 'muzzle',
    name: 'Suppressor',
    blurb: 'Takes the crack and the flash away.',
    plus: 'Quiet, off their radar',
    minus: 'Shorter reach, slower rounds',
  },
  brake: {
    slot: 'muzzle',
    name: 'Muzzle brake',
    blurb: 'Turns the blast against the kick.',
    plus: 'Much less climb',
    minus: 'Wider from the hip',
  },
  grip: {
    slot: 'under',
    name: 'Upright grip',
    blurb: 'Something to hang on to.',
    plus: 'Much less side to side',
    minus: 'Slower to aim',
  },
  bigmag: {
    slot: 'mag',
    name: 'Long magazine',
    blurb: 'Half as many rounds again.',
    plus: 'Half as many rounds again',
    minus: 'Slower to load and carry',
  },
  quickmag: {
    slot: 'mag',
    name: 'Quick magazine',
    blurb: 'Taped, tabbed and ready to grab.',
    plus: 'Reloads a fifth faster',
    minus: 'Fewer spare rounds',
  },
  laser: {
    slot: 'laser',
    name: 'Laser',
    blurb: 'Point it and they are lit.',
    plus: 'Tighter from the hip',
    minus: 'Slower to aim',
  },
};
/** Which parts fit which gun. A gun left out takes a finish and nothing else. */
export const FITS: Partial<Record<WeaponId, PartId[]>> = {
  rifle: ['suppressor', 'brake', 'grip', 'bigmag', 'quickmag', 'laser'],
  ak: ['holo', 'suppressor', 'brake', 'grip', 'bigmag', 'quickmag', 'laser'],
  burst: ['bigmag', 'quickmag', 'laser'],
  smg: ['suppressor', 'brake', 'bigmag', 'quickmag', 'laser'],
  pdw: ['suppressor', 'brake', 'laser', 'quickmag'],
  pump: ['holo', 'brake', 'laser'],
  auto12: ['holo', 'brake', 'laser'],
  lmg: ['holo', 'suppressor', 'brake', 'grip', 'laser'],
  dmr: ['suppressor', 'brake', 'grip', 'bigmag', 'quickmag', 'laser'],
  sniper: ['suppressor', 'brake', 'laser'],
  scout: ['suppressor', 'brake', 'bigmag', 'quickmag', 'laser'],
  match: ['suppressor', 'brake', 'bigmag', 'quickmag'],
  heavy: ['bigmag', 'quickmag', 'laser'],
  pistol: ['suppressor', 'bigmag', 'quickmag', 'laser'],
  magnum: ['bigmag', 'quickmag', 'laser'],
  mpistol: ['suppressor', 'bigmag', 'quickmag', 'laser'],
};
/** Drops anything that does not belong on this gun, so a stored or received build can be trusted. */
export function legal(id: WeaponId, b?: Build | null): Build {
  const out: Build = {};
  for (const p of Object.values(b || {}))
    if (p && Object.hasOwn(PARTS, p) && FITS[id]?.includes(p)) out[PARTS[p].slot] = p;
  return out;
}
const round = (v: number, n = 3) => Number(v.toFixed(n));
const APPLY: Record<PartId, (d: WeaponDef) => void> = {
  holo(d) {
    d.adsTime *= 0.92;
    d.zoom = Math.max(d.zoom, 1.35);
    d.recoil.up *= 1.05;
  },
  suppressor(d) {
    d.quiet = true;
    d.velocity *= 0.9;
    d.adsTime *= 1.04;
    // Falls off sooner, but never hits softer up close.
    d.damage = d.damage.map(([m, v], i, a) => [i === 0 || i === a.length - 1 ? m : m * 0.8, v]);
  },
  brake(d) {
    d.recoil.up *= 0.78;
    d.hipSpread *= 1.18;
    d.moveSpread *= 1.1;
  },
  grip(d) {
    d.recoil.side *= 0.62;
    d.recoil.up *= 0.95;
    d.adsTime *= 1.09;
  },
  bigmag(d) {
    d.mag = Math.round(d.mag * 1.5);
    d.reload *= 1.16;
    d.reloadEmpty *= 1.14;
    d.adsTime *= 1.05;
    d.moveMul = round(d.moveMul - 0.015);
  },
  quickmag(d) {
    d.reload *= 0.8;
    d.reloadEmpty *= 0.82;
    d.reserve = Math.max(d.mag, Math.round((d.reserve * 0.7) / d.mag) * d.mag);
  },
  laser(d) {
    d.hipSpread *= 0.68;
    d.moveSpread *= 0.8;
    d.adsTime *= 1.05;
  },
};
const made = new Map<string, WeaponDef>();
/** The gun as built. Stock guns are the table entry itself. */
export function tune(id: WeaponId, b?: Build | null): WeaponDef {
  const parts = Object.values(legal(id, b)).sort() as PartId[];
  if (!parts.length) return WEAPONS[id];
  const key = id + ':' + parts.join();
  let d = made.get(key);
  if (!d) {
    d = structuredClone(WEAPONS[id]);
    for (const p of parts) APPLY[p](d);
    d.adsTime = round(d.adsTime);
    d.reload = round(d.reload);
    d.reloadEmpty = round(d.reloadEmpty);
    made.set(key, d);
  }
  return d;
}
/** What the armoury draws as bars, 0 to 1. */
export interface Stats {
  damage: number;
  range: number;
  rate: number;
  control: number;
  hip: number;
  handling: number;
  speed: number;
}
export const STAT_NAMES: [keyof Stats, string][] = [
  ['damage', 'Damage'],
  ['range', 'Range'],
  ['rate', 'Rate of fire'],
  ['control', 'Control'],
  ['hip', 'Hip fire'],
  ['handling', 'Handling'],
  ['speed', 'Movement'],
];
export function stats(d: WeaponDef): Stats {
  const k = (v: number, lo: number, hi: number) => Math.min(1, Math.max(0.03, (v - lo) / (hi - lo))),
    n = d.pellets?.[0] ?? 1,
    hit = d.round ? d.round.direct : d.damage[0][1] * n,
    shotsAMinute = d.round && d.mag === 1 ? 60 / (d.reload + 0.4) : d.bolt ? 60 / (d.boltTime + 0.2) : d.rpm,
    // Metres at which it still does four fifths of its best, or how far a round is worth lobbing.
    far = d.round
      ? d.reach * 2.2
      : (d.damage.findLast(([, v]) => v >= d.damage[0][1] * 0.8)?.[0] ?? 0) * (d.velocity / 800) ** 0.3;
  return {
    damage: k(Math.log(hit), Math.log(14), Math.log(215)),
    range: k(Math.sqrt(far), 1.2, 13),
    rate: k(Math.log(shotsAMinute), Math.log(12), Math.log(1100)),
    control: 1 - k(Math.log((d.recoil.up + d.recoil.side * 1.2) * (d.auto ? 1.9 : 1)), Math.log(0.6), Math.log(9)),
    hip: 1 - k(d.pellets ? d.hipSpread + d.pellets[1] * 0.4 : d.hipSpread + d.moveSpread * 0.4, 0.6, 7),
    handling: 1 - k(d.adsTime + d.raise * 0.35, 0.18, 0.86),
    speed: k(d.moveMul, 0.8, 1.03),
  };
}
