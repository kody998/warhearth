import type { Surface, Team } from './types';
/** Building kit shared by every map: +X east, +Z south, metres. */
export type Mat =
  | 'brick'
  | 'concrete'
  | 'slab'
  | 'plaster'
  | 'floor'
  | 'corrugated'
  | 'corrugated_worn'
  | 'rust'
  | 'tread'
  | 'green'
  | 'planks'
  | 'shutter'
  | 'asphalt'
  | 'rubble'
  | 'mud'
  | 'tiles'
  | 'render'
  | 'turf'
  | 'pave'
  | 'paper';
export type N3 = [number, number, number];
/** ghost: drawn, never collides. hidden: collides, never drawn. clip: blocks bodies, not bullets, never drawn. */
export interface Box {
  c: N3;
  s: N3;
  mat: Mat;
  surf: Surface;
  yaw?: number;
  pitch?: number;
  ghost?: boolean;
  hidden?: boolean;
  clip?: boolean;
  /** A coat of paint over the material, as linear colour. The grain and the wear still show. */
  paint?: N3;
}
export interface Prop {
  id: string;
  p: N3;
  yaw: number;
  s?: number;
  tilt?: N3;
}
export interface Lamp {
  p: N3;
  color: N3;
  power: number;
  kind: 'wall' | 'hang' | 'none';
  yaw?: number;
}
export interface Spawn {
  p: N3;
  yaw: number;
  team: Team | -1;
}
export interface Poi {
  p: N3;
  kind: 'hot' | 'sniper' | 'hold';
  look: [number, number];
}
export type MapId = 'brennick' | 'tallow' | 'corrow' | 'tuppenny';
/** A place a mode can care about. */
export interface Spot {
  p: N3;
  r: number;
}
export interface MapData {
  id: MapId;
  name: string;
  /** One line for the menu, and where each side starts. */
  blurb: string;
  sides: [string, string];
  /** Loose ground (ballast, silt) as opposed to paving, by position at ground level. */
  dirt: (x: number, z: number) => boolean;
  /** North of this line the ground is drawn as ballast. */
  dirtZ: number;
  /** A closed road: a turning circle at x, z with a green in the middle, a pavement round it and a road leading in from the south. */
  close?: { x: number; z: number; r: number; green: number; road: number; path: number };
  /** Built out over water: the ground is boards, and beyond the rail there is sea out to this height below it. */
  sea?: number;
  /** Strings of flags, and strings of coloured bulbs: from, to, sag. */
  bunting?: [N3, N3, number][];
  bulbs?: [N3, N3, number][];
  /** Height of the raised ground on a two-level map, 0 when there is none. */
  deck: number;
  /** Search and Destroy: the attackers always come from the west. */
  sites: [Spot, Spot];
  /** Strongpoints, west to east. */
  points: [Spot, Spot, Spot];
  /** Moving Ground visits these in turn. */
  grounds: Spot[];
  /** Fuel Run: where each side keeps its can. */
  bases: [N3, N3];
  /** Menu camera: x, y, z, yaw, pitch in degrees, drift in m/s, seconds. */
  views: [number, number, number, number, number, number, number][];
  /** Places a person can drop down but not climb back: from, to. */
  drops: [N3, N3][];
  pipes: { pts: N3[]; r: number; m: 0 | 1 }[];
  cables: [N3, N3, number][];
  boxes: Box[];
  props: Prop[];
  lamps: Lamp[];
  spawns: Spawn[];
  pois: Poi[];
  bounds: { x: number; z: number; h: number };
  signs: { p: N3; yaw: number; w: number; h: number; id: string }[];
}
interface Shape {
  c: N3;
  s: N3;
  surf: Surface;
  cyl?: boolean;
  yaw?: number;
  clip?: boolean;
}
const B = (s: N3, surf: Surface, c: N3 = [0, s[1] / 2, 0]): Shape => ({ c, s, surf }),
  C = (d: number, h: number, surf: Surface): Shape => ({ c: [0, h / 2, 0], s: [d, h, d], surf, cyl: true });
const DODGEM: Shape[] = [B([1.4, 0.62, 2.15], 'metal'), B([1.0, 0.3, 0.5], 'metal', [0, 0.77, -0.72])];
export const PROP_SHAPES: Record<string, Shape[]> = {
  barrel_a: [C(0.56, 0.87, 'metal')],
  barrel_b: [C(0.48, 0.88, 'metal')],
  barrel_c: [C(0.64, 0.93, 'metal')],
  barrier: [B([1.54, 1.08, 0.4], 'concrete')],
  crate_mil: [B([1.22, 0.46, 0.5], 'wood')],
  crate_old: [B([0.8, 0.29, 0.46], 'wood')],
  crate_wood: [B([0.52, 0.45, 1.15], 'wood')],
  ammo_box: [],
  utility_box_a: [B([0.52, 1.12, 0.43], 'metal')],
  utility_box_b: [B([0.92, 1.12, 0.43], 'metal')],
  covered_car: [B([1.7, 0.95, 4.2], 'cloth'), B([1.4, 0.5, 2.2], 'cloth', [0, 1.13, -0.1])],
  trash_can: [C(0.56, 0.9, 'metal')],
  cement_bag: [B([0.45, 0.17, 0.68], 'cloth')],
  generator: [B([0.8, 0.57, 0.55], 'metal')],
  hand_truck: [],
  aircon: [B([0.8, 0.62, 0.3], 'metal', [0, 0.62, 0])],
  propane: [C(0.34, 0.55, 'metal')],
  tool_chest: [B([0.69, 0.65, 0.41], 'metal')],
  drill_press: [B([0.34, 0.9, 0.5], 'metal')],
  trashbag: [],
  cardboard: [B([0.38, 0.34, 0.5], 'cloth')],
  jerrycan: [],
  rock: [],
  tyre: [],
  container_open: [
    B([5.77, 2.5, 0.1], 'metal', [-0.3, 1.25, 0.8]),
    B([5.77, 2.5, 0.1], 'metal', [-0.3, 1.25, -1.555]),
    B([0.1, 2.5, 2.4], 'metal', [-3.14, 1.25, -0.38]),
    B([5.77, 0.1, 2.47], 'metal', [-0.3, 2.48, -0.38]),
    B([5.77, 0.14, 2.47], 'wood', [-0.3, 0.07, -0.38]),
    B([0.08, 2.4, 1.2], 'metal', [2.53, 1.25, -0.99]),
    { c: [2.89, 1.25, 1.22], s: [1, 2.4, 0.08], surf: 'metal', yaw: -0.89 },
  ],
  container_shut: [B([5.95, 2.76, 2.95], 'metal')],
  carousel: [
    { c: [0, 0.1, 0], s: [8.7, 0.2, 8.7], surf: 'wood', cyl: true },
    { c: [0, 0.16, 0], s: [6.5, 0.32, 6.5], surf: 'wood', cyl: true },
    { c: [0, 1.6, 0], s: [2.1, 3.2, 2.1], surf: 'wood', cyl: true },
    { c: [0, 3.45, 0], s: [7.3, 0.55, 7.3], surf: 'wood', cyl: true },
  ],
  ticket_booth: [B([1.5, 2.7, 1.1], 'wood')],
  claw: [B([0.93, 2.1, 1.1], 'metal')],
  ice_cart: [B([0.85, 1.15, 1.5], 'metal')],
  popcorn: [B([0.8, 1.25, 0.8], 'metal')],
  deckchair: [],
  parasol: [],
  lifebuoy: [],
  dodgem_g: DODGEM,
  dodgem_y: DODGEM,
  dodgem_r: DODGEM,
  surfboard: [],
  rowboat: [B([1.5, 0.8, 4.2], 'wood')],
  beachball: [],
  airhockey: [B([2.3, 0.85, 1.25], 'metal')],
  truck_ural: [
    B([2.95, 1.0, 4.05], 'metal', [0, 1.5, -1.75]),
    B([2.9, 1.3, 4.0], 'cloth', [0, 2.6, -1.75]),
    B([2.3, 1.95, 1.35], 'metal', [0, 1.55, 1.25]),
    B([2.0, 1.15, 1.75], 'metal', [0, 1.15, 2.8]),
    B([2.5, 1.1, 2.4], 'metal', [0, 0.55, -2.0]),
    { c: [0, 0.5, 0.4], s: [2.4, 1, 6.9], surf: 'metal', clip: true },
  ],
  truck_kamaz: [
    B([2.8, 1.0, 4.9], 'metal', [0, 1.5, -1.05]),
    B([2.75, 1.4, 4.8], 'cloth', [0, 2.65, -1.05]),
    B([2.6, 2.45, 1.65], 'metal', [0, 1.7, 2.65]),
    B([2.4, 1.1, 2.3], 'metal', [0, 0.55, -1.9]),
    { c: [0, 0.5, 0], s: [2.4, 1, 6.7], surf: 'metal', clip: true },
  ],
  forklift: [B([1.2, 2.1, 2.1], 'metal', [0, 1.05, 0.65]), B([1.0, 0.16, 1.3], 'metal', [0, 0.08, -1.05])],
  chem_tank: [
    { c: [0, 2.5, -1.87], s: [2.3, 5, 2.3], surf: 'metal', cyl: true },
    { c: [0, 2.5, 1.87], s: [2.3, 5, 2.3], surf: 'metal', cyl: true },
    B([2.6, 0.28, 6.1], 'metal'),
  ],
  dumpster_a: [B([1.5, 0.98, 1.0], 'metal')],
  dumpster_b: [B([1.85, 1.2, 1.35], 'metal')],
  pallet_a: [B([1.18, 0.14, 1.18], 'wood')],
  pallet_b: [B([1.18, 0.14, 1.18], 'wood')],
  sandbags: [],
  sofa: [B([1.75, 0.45, 0.75], 'cloth'), B([1.75, 0.75, 0.2], 'cloth', [0, 0.38, -0.3])],
  bed: [B([0.9, 0.5, 1.95], 'metal')],
  cabinet: [B([1.15, 1.18, 0.55], 'wood')],
  picnic: [B([0.9, 0.75, 2.2], 'wood')],
  lamppost: [C(0.3, 3.8, 'metal')],
  gnome: [],
  shelf: [B([1, 2.05, 0.26], 'wood')],
  table: [B([2.3, 0.94, 0.9], 'wood')],
  trunk: [B([3.8, 0.75, 0.75], 'wood')],
  freight_car: [
    B([2.9, 3.1, 8.3], 'wood', [0, 2.6, 0]),
    { c: [0, 0.55, 0], s: [2.4, 1.1, 8.2], surf: 'metal', clip: true },
  ],
};
export interface Open {
  a: number;
  w: number;
  y: number;
  h: number;
  win?: boolean;
  door?: boolean;
}
/** trim: what window and door frames are made of. */
export function kit(trim: Mat = 'rust') {
  const boxes: Box[] = [],
    props: Prop[] = [],
    lamps: Lamp[] = [],
    spawns: Spawn[] = [],
    pois: Poi[] = [],
    signs: MapData['signs'] = [],
    pipes: MapData['pipes'] = [],
    cables: MapData['cables'] = [];
  /** What the brush is loaded with: walls and boards built from here on are painted, and their frames in the second colour. */
  let coat: N3 | undefined, edge: N3 | undefined;
  const brush = (paint?: N3, trimPaint?: N3) => {
    coat = paint;
    edge = trimPaint;
  };
  const surfOf: Record<Mat, Surface> = {
    brick: 'brick',
    concrete: 'concrete',
    slab: 'concrete',
    plaster: 'concrete',
    floor: 'concrete',
    corrugated: 'metal',
    corrugated_worn: 'metal',
    rust: 'metal',
    tread: 'metal',
    green: 'metal',
    planks: 'wood',
    shutter: 'metal',
    asphalt: 'concrete',
    rubble: 'dirt',
    mud: 'dirt',
    tiles: 'concrete',
    render: 'concrete',
    turf: 'dirt',
    pave: 'concrete',
    paper: 'concrete',
  };
  /** x,z centre; y is the base. */ const box = (
    mat: Mat,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    o: Partial<Box> = {},
  ) => {
    boxes.push({ c: [x, y + h / 2, z], s: [w, h, d], mat, surf: surfOf[mat], ...(coat ? { paint: coat } : {}), ...o });
  };
  const put = (id: string, x: number, z: number, yaw = 0, y = 0, s?: number, tilt?: N3) => {
    props.push({ id, p: [x, y, z], yaw, ...(s ? { s } : {}), ...(tilt ? { tilt } : {}) });
  };
  const G = { ghost: true };
  /** A wall along X (axis 'x', fixed z) or Z, split around its openings, with frames and lintels. */
  const wall = (
    axis: 'x' | 'z',
    at: number,
    a0: number,
    a1: number,
    y0: number,
    h: number,
    t: number,
    mat: Mat,
    open: Open[] = [],
  ) => {
    const F: Partial<Box> = edge ? { ghost: true, paint: edge } : G;
    const seg = (u0: number, u1: number, v0: number, v1: number, m = mat, th = t, o: Partial<Box> = {}, off = 0) => {
      if (u1 - u0 < 0.01 || v1 - v0 < 0.01) return;
      const c = (u0 + u1) / 2;
      axis === 'x'
        ? box(m, c, v0, at + off, u1 - u0, v1 - v0, th, o)
        : box(m, at + off, v0, c, th, v1 - v0, u1 - u0, o);
    };
    const cuts = [...new Set([a0, a1, ...open.flatMap((o) => [o.a - o.w / 2, o.a + o.w / 2])])]
      .filter((v) => v >= a0 && v <= a1)
      .sort((p, q) => p - q);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const m = (cuts[i] + cuts[i + 1]) / 2;
      let y = y0;
      for (const o of open.filter((o) => Math.abs(m - o.a) < o.w / 2).sort((p, q) => p.y - q.y)) {
        seg(cuts[i], cuts[i + 1], y, y0 + o.y);
        y = y0 + o.y + o.h;
      }
      seg(cuts[i], cuts[i + 1], y, y0 + h);
    }
    for (const o of open) {
      const u0 = o.a - o.w / 2,
        u1 = o.a + o.w / 2,
        v0 = y0 + o.y,
        v1 = v0 + o.h,
        f = 0.09;
      if (o.win) {
        const sill = edge ? trim : 'concrete';
        seg(u0 - 0.12, u1 + 0.12, v0 - 0.1, v0, sill, t + 0.16, F);
        seg(u0 - 0.12, u1 + 0.12, v1, v1 + (edge ? 0.12 : 0.2), sill, t + 0.06, F);
        for (const [p, q] of [
          [u0, u0 + 0.06],
          [u1 - 0.06, u1],
        ])
          seg(p, q, v0, v1, trim, 0.08, F);
        seg(u0, u1, v1 - 0.06, v1, trim, 0.08, F);
        if (o.y > 3) {
          const n = Math.max(2, Math.round(o.w / 0.8));
          for (let k = 1; k < n; k++)
            seg(u0 + (o.w * k) / n - 0.02, u0 + (o.w * k) / n + 0.02, v0, v1, 'rust', 0.05, G);
          seg(u0, u1, (v0 + v1) / 2 - 0.02, (v0 + v1) / 2 + 0.02, 'rust', 0.05, G);
        }
      }
      if (o.door) {
        for (const [p, q] of [
          [u0 - f, u0],
          [u1, u1 + f],
        ])
          seg(p, q, v0, v1, trim, t + 0.08, F);
        seg(u0 - f, u1 + f, v1, v1 + (trim === 'rust' ? 0.22 : 0.1), trim, t + 0.1, F);
      }
    }
  };
  const beam = (x: number, z: number, h: number, y = 0) => {
    box('rust', x, y, z, 0.3, h, 0.03, {});
    box('rust', x, y, z - 0.15, 0.3, h, 0.025);
    box('rust', x, y, z + 0.15, 0.3, h, 0.025);
    box('concrete', x, y, z, 0.55, 0.18, 0.55);
  };
  const stairs = (
    x: number,
    z: number,
    yaw: number,
    y0: number,
    rise: number,
    run: number,
    w: number,
    mat: Mat,
    rail = true,
  ) => {
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw),
      pitch = Math.atan2(rise, run),
      L = Math.hypot(rise, run),
      th = 0.2;
    const nx = -fx * Math.sin(pitch),
      ny = Math.cos(pitch),
      nz = -fz * Math.sin(pitch);
    boxes.push({
      c: [x + (fx * run) / 2 - (nx * th) / 2, y0 + rise / 2 - (ny * th) / 2, z + (fz * run) / 2 - (nz * th) / 2],
      s: [w, th, L],
      yaw,
      pitch,
      mat,
      surf: surfOf[mat],
      hidden: true,
    });
    const n = Math.round(rise / 0.2),
      sx = Math.cos(yaw),
      sz = -Math.sin(yaw);
    for (let i = 0; i < n; i++) {
      const r = ((i + 0.5) / n) * run;
      boxes.push({
        c: [x + fx * r, y0 + ((i + 1) * rise) / n - 0.03, z + fz * r],
        s: [w, 0.05, run / n + 0.03],
        yaw,
        mat,
        surf: surfOf[mat],
        ghost: true,
      });
    }
    for (const e of [-1, 1]) {
      const ox = sx * e * (w / 2 + 0.03),
        oz = sz * e * (w / 2 + 0.03);
      boxes.push({
        c: [x + (fx * run) / 2 + ox, y0 + rise / 2 - 0.08, z + (fz * run) / 2 + oz],
        s: [0.05, 0.28, L],
        yaw,
        pitch,
        mat: 'rust',
        surf: 'metal',
        ghost: true,
      });
      if (rail) {
        boxes.push({
          c: [x + (fx * run) / 2 + ox, y0 + rise / 2 + 0.95, z + (fz * run) / 2 + oz],
          s: [0.05, 0.05, L],
          yaw,
          pitch,
          mat: 'rust',
          surf: 'metal',
          ghost: true,
        });
        for (let k = 0; k <= 3; k++) {
          const r = (0.05 + (0.9 * k) / 3) * run;
          boxes.push({
            c: [x + fx * r + ox, y0 + (r / run) * rise + 0.48, z + fz * r + oz],
            s: [0.04, 0.96, 0.04],
            yaw,
            mat: 'rust',
            surf: 'metal',
            ghost: true,
          });
        }
      }
    }
  };
  const railing = (x0: number, z0: number, x1: number, z1: number, y: number) => {
    const l = Math.hypot(x1 - x0, z1 - z0),
      X = Math.abs(x1 - x0) > 0.1,
      cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2;
    for (const h of [0.5, 1.0]) box('rust', cx, y + h, cz, X ? l : 0.05, 0.05, X ? 0.05 : l, G);
    const n = Math.ceil(l / 1.4);
    for (let i = 0; i <= n; i++)
      box('rust', x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n, 0.05, 1.05, 0.05, G);
    box('rust', cx, y, cz, X ? l : 0.08, 0.9, X ? 0.08 : l, { clip: true });
  };
  /** Stacked sandbag wall: bags are drawn as props, one hidden box stops bullets. */
  const bags = (x: number, z: number, yaw: number, n: number, rows: number, y = 0) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < n - (r % 2); i++) {
        const u = (i - (n - 1) / 2 + (r % 2) * 0.5) * 0.66,
          j = (((i * 7 + r * 13) % 5) - 2) * 0.02;
        put(
          'sandbags',
          x + u * c + j * s,
          z - u * s + j * c,
          yaw + j * 2 + ((i + r) % 2 ? Math.PI : 0),
          y + r * 0.2 - 0.02,
          0.5,
        );
      }
    boxes.push({
      c: [x, y + rows * 0.1 + 0.02, z],
      s: [n * 0.66 + 0.1, rows * 0.2 + 0.04, 0.42],
      yaw,
      mat: 'mud',
      surf: 'dirt',
      hidden: true,
    });
  };
  const barrels = (l: [string, number, number, number?][]) =>
    l.forEach(([k, x, z, y], i) => put(k, x, z, i * 1.7, y || 0));

  return {
    boxes,
    props,
    lamps,
    spawns,
    pois,
    signs,
    pipes,
    cables,
    box,
    put,
    brush,
    G,
    wall,
    beam,
    stairs,
    railing,
    bags,
    barrels,
  };
}
