import { kit, type Box, type MapData, type Mat, type N3, type Open, type Poi } from '../mapkit';
import type { Team } from '../types';
/** Floor to floor, and the height of the rooms upstairs. */
const UP = 3,
  TOP = 2.6;
type Kit = ReturnType<typeof kit>;
interface HouseOpts {
  /** Along the front, and front to back. The front looks along local -Z. */
  W: number;
  D: number;
  mat: Mat;
  /** Which end walls carry a staircase: -1 left, 1 right. */
  stairs: (1 | -1)[];
  /** Width of the stairwell. */
  stair?: number;
  front: Open[];
  back: Open[];
  left: Open[];
  right: Open[];
  upFront: Open[];
  upBack: Open[];
  /** Porches, by position along the front. The door upstairs opens onto the flat top of each. */
  porch: number[];
}
/** A two-storey house with papered rooms, a stair along an end wall, porches and a slate roof, standing at the origin. */
function house(k: Kit, o: HouseOpts) {
  const { W, D, mat } = o,
    { box, wall, stairs, G, boxes } = k,
    t = 0.25,
    X = W / 2,
    Z = D / 2;
  const sides: ['x' | 'z', number, Open[], Open[]][] = [
    ['x', -Z + t / 2, o.front, o.upFront],
    ['x', Z - t / 2, o.back, o.upBack],
    ['z', -X + t / 2, o.left, []],
    ['z', X - t / 2, o.right, []],
  ];
  for (const [axis, at, low, high] of sides) {
    const half = axis === 'x' ? X : Z - t;
    wall(axis, at, -half, half, 0, UP, t, mat, low);
    wall(axis, at, -half, half, UP, TOP, t, mat, high);
    // Wallpaper: the same wall again, paper thin, without its frames.
    const n = boxes.length,
      bare = (l: Open[]) => l.map(({ a, w, y, h }) => ({ a, w, y, h })),
      face = at - Math.sign(at) * (t / 2 + 0.012),
      in_ = (axis === 'x' ? X : Z) - t;
    wall(
      axis,
      face,
      -in_,
      in_,
      0.05,
      UP - 0.25,
      0.02,
      'paper',
      bare(low).map((q) => ({ ...q, y: q.y - 0.05 })),
    );
    wall(axis, face, -in_, in_, UP, TOP, 0.02, 'paper', bare(high));
    for (let i = n; i < boxes.length; i++) boxes[i].ghost = true;
    // Skirting, and a brick plinth outside.
    box(
      'brick',
      axis === 'x' ? 0 : at,
      0,
      axis === 'x' ? at : 0,
      axis === 'x' ? W + 0.06 : t + 0.06,
      0.16,
      axis === 'x' ? t + 0.06 : D + 0.06,
      G,
    );
  }
  box('planks', 0, 0, 0, W - 2 * t, 0.05, D - 2 * t);
  // Upper floor, cut away over each stair.
  const sw = o.stair || 1.36,
    z0 = -1.7,
    z1 = 1.75,
    inner = X - t,
    cutL = o.stairs.includes(-1) ? sw : 0,
    cutR = o.stairs.includes(1) ? sw : 0;
  const floor = (x: number, z: number, w: number, d: number) => {
    box('plaster', x, UP - 0.2, z, w, 0.19, d);
    box('planks', x, UP - 0.01, z, w, 0.012, d, G);
  };
  floor((cutL - cutR) / 2, 0, 2 * inner - cutL - cutR, D - 2 * t);
  for (const s of o.stairs) {
    const x = s * (inner - sw / 2);
    floor(x, (z0 - Z + t) / 2, sw, z0 + Z - t);
    floor(x, (z1 + Z - t) / 2, sw, Z - t - z1);
    stairs(x, 2.6, 0, 0, UP, 4.3, sw - 0.08, 'planks', false);
    const e = s * (inner - sw);
    box('planks', e, UP, (z0 + z1) / 2, 0.06, 0.95, z1 - z0);
    box('planks', x, UP, z1, sw, 0.95, 0.06);
  }
  box('plaster', 0, UP + TOP, 0, W, 0.14, D);
  // Slate roof, with the gable ends built up under it.
  const pitch = 0.6,
    over = 0.4,
    run = Z + over,
    rise = run * Math.tan(pitch),
    y0 = UP + TOP - over * Math.tan(pitch) + 0.16,
    len = run / Math.cos(pitch) + 0.1,
    th = 0.16;
  for (const s of [1, -1])
    boxes.push({
      c: [0, y0 + rise / 2 + (th / 2) * Math.cos(pitch), s * (run / 2)],
      s: [W + 2 * 0.3, th, len],
      yaw: s > 0 ? 0 : Math.PI,
      pitch,
      mat: 'tiles',
      surf: 'concrete',
    } satisfies Box);
  box('concrete', 0, y0 + rise + 0.08, 0, W + 0.6, 0.12, 0.26, G);
  const base = UP + TOP + 0.14,
    dy = 0.16;
  for (let y = base; y < y0 + rise - 0.1; y += dy) {
    const half = (y0 + rise - y) / Math.tan(pitch);
    for (const s of [1, -1]) box(mat, s * (X - t / 2), y, 0, t, dy, Math.min(D, 2 * half), G);
  }
  for (const s of [1, -1]) box('planks', 0, y0 - 0.1, s * (run - 0.02), W + 0.6, 0.18, 0.04, G);
  box('brick', X - 1.1, UP + TOP + 1, 0.9, 0.7, 2.6, 0.7);
  for (const a of o.porch) {
    box('concrete', a, UP - 0.16, -Z - 0.85, 2.2, 0.16, 1.7);
    for (const e of [-1, 1]) box(mat === 'brick' ? 'brick' : 'planks', a + e * 0.96, 0, -Z - 1.55, 0.2, UP - 0.16, 0.2);
    box('pave', a, 0, -Z - 0.85, 2.2, 0.06, 1.7);
  }
}
/**
 * Corrow Close: the end of a closed road on an estate that was cleared in a hurry. The road runs in from the south and ends
 * in a turning circle round a green, where an old brick well house still stands. A knocked-through pair of semis looks down
 * from the head of the close, an angled house stands to either side, garages fill the gaps between them, and two plots by
 * the road were never finished. West and east are mirror images.
 */
export function corrow(): MapData {
  const k = kit('planks'),
    { boxes, props, lamps, spawns, pois, signs, pipes, cables, box, put, G, wall } = k,
    drops: [N3, N3][] = [],
    C = { x: 0, z: -1 };
  box('asphalt', 0, -0.5, 0, 72, 0.5, 70, { hidden: true });
  /** Sets something built at the origin down at x, z, turned by yaw, mirrored for the east side. */
  const stamp = (h: Kit, x: number, z: number, yaw: number, m: 1 | -1) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      at = (p: N3): N3 => [m * (x + p[0] * c + p[2] * s), p[1], z - p[0] * s + p[2] * c];
    for (const b of h.boxes) boxes.push({ ...b, c: at(b.c), yaw: m * ((b.yaw || 0) + yaw) || undefined });
    for (const p of h.props) props.push({ ...p, p: at(p.p), yaw: m * (p.yaw + yaw) });
    for (const l of h.lamps) lamps.push({ ...l, p: at(l.p), yaw: m * ((l.yaw || 0) + yaw) });
    return at;
  };
  const door = (a: number, w = 1.3): Open => ({ a, w, y: 0, h: 2.25, door: true }),
    win = (a: number, w = 1.6, y = 0.95, h = 1.25): Open => ({ a, w, y, h, win: true });
  const wood = (h: Kit, x: number, y: number, z: number, yaw: number, power = 7) =>
    h.lamps.push({ p: [x, y, z], yaw: yaw + Math.PI, power, color: [1, 0.74, 0.45], kind: 'wall' });

  // ---- head of the close: a pair of semis, one wall between them knocked through on both floors ----
  {
    const h = kit('planks'),
      W = 12.4,
      D = 7.5;
    house(h, {
      W,
      D,
      mat: 'brick',
      stairs: [-1, 1],
      front: [door(-2.4), door(2.4), win(-4.4, 1.4), win(4.4, 1.4)],
      back: [door(-3.1), door(3.1)],
      left: [win(-2.2, 1.3)],
      right: [win(-2.2, 1.3)],
      upFront: [door(-2.4, 1.6), door(2.4, 1.6), win(-4.6, 1.3), win(4.6, 1.3)],
      upBack: [win(-2.4, 1.4), win(2.4, 1.4)],
      porch: [-2.4, 2.4],
    });
    h.wall('z', 0, -D / 2 + 0.25, D / 2 - 0.25, 0, UP - 0.2, 0.2, 'brick', [{ a: 0.7, w: 2, y: 0, h: 2.2 }]);
    h.wall('z', 0, -D / 2 + 0.25, D / 2 - 0.25, UP, TOP, 0.2, 'brick', [{ a: -0.9, w: 1.7, y: 0, h: 2.1 }]);
    for (const s of [-1, 1]) {
      h.put('sofa', s * 1.5, 3.0, Math.PI, 0.05);
      h.put('cabinet', s * 0.62, -2.6, s * (Math.PI / 2), 0.05);
      h.put('bed', s * 3.4, 2.4, 0, UP);
      h.put('shelf', s * 1.2, 3.32, Math.PI, UP);
      wood(h, s * 0.12, 2.1, -1.4, (-s * Math.PI) / 2);
      wood(h, s * 2.4, UP + 2, 3.45, 0, 6);
    }
    const at = stamp(h, 0, -19, Math.PI, 1);
    for (const s of [-1, 1]) drops.push([at([s * 2.4, UP, -D / 2 - 1.3]), at([s * 2.4, 0, -D / 2 - 2.9])]);
  }

  for (const m of [1, -1] as const) {
    const west = m > 0,
      b = (mat: Mat, x: number, y: number, z: number, w: number, h: number, d: number, o: Partial<Box> = {}) =>
        box(mat, x * m, y, z, w, h, d, { ...o, ...(o.yaw ? { yaw: o.yaw * m } : {}) }),
      p = (id: string, x: number, z: number, yaw = 0, y = 0, sc?: number, tilt?: N3) =>
        put(id, x * m, z, yaw * m, y, sc, tilt),
      w = (
        axis: 'x' | 'z',
        at: number,
        a0: number,
        a1: number,
        y0: number,
        h: number,
        t: number,
        mat: Mat,
        open: Open[] = [],
      ) =>
        axis === 'z'
          ? wall('z', at * m, a0, a1, y0, h, t, mat, open)
          : wall(
              'x',
              at,
              Math.min(a0 * m, a1 * m),
              Math.max(a0 * m, a1 * m),
              y0,
              h,
              t,
              mat,
              open.map((o) => ({ ...o, a: o.a * m })),
            ),
      sand = (x: number, z: number, yaw: number, n: number, rows: number) => k.bags(x * m, z, yaw * m, n, rows);

    // ---- estate wall ----
    w('z', -27, -26, 26, 0, 3, 0.28, 'slab');
    w('x', -26, -27, 0, 0, 3, 0.28, 'slab');
    w('x', 26, -27, -4.4, 0, 3, 0.28, 'slab');
    b('slab', -27, 3, 0, 0.2, 10, 52, { clip: true });
    for (const z of [-26, 26]) b('slab', -13.5, 3, z, 27, 10, 0.2, { clip: true });
    for (let z = -24; z <= 24; z += 6) b('concrete', -26.8, 0, z, 0.32, 3.15, 0.36, G);
    for (let x = -24; x <= -6; x += 6) for (const z of [-25.8, 25.8]) b('concrete', x, 0, z, 0.36, 3.15, 0.32, G);

    // ---- side house, turned to face the green ----
    {
      const h = kit('planks'),
        W = 9.6,
        D = 7.5,
        f = 1;
      house(h, {
        W,
        D,
        mat: 'render',
        stairs: [-1],
        stair: 1.75,
        front: [door(f, 1.4), win(-2.2, 1.8), win(3.3, 1.3)],
        back: [door(-1.1, 1.4), win(2.6, 1.5)],
        left: [win(-2.3, 1.2)],
        right: [door(1.7, 1.3)],
        upFront: [door(f, 1.7), win(-2.6, 1.6), win(3.3, 1.4)],
        upBack: [win(-0.8, 1.4), win(2.8, 1.4)],
        porch: [f],
      });
      // One partition downstairs, so the front door does not see straight through to the garden.
      h.wall('z', 2.2, -3.5, 0.4, 0, UP - 0.2, 0.14, 'paper', [{ a: -2.3, w: 1.2, y: 0, h: 2.15 }]);
      h.wall('x', 0.4, 0.6, 2.27, 0, UP - 0.2, 0.14, 'paper');
      h.wall('x', 0.2, -1.6, 4.55, UP, TOP, 0.14, 'paper', [
        { a: -0.6, w: 1.4, y: 0, h: 2.15 },
        { a: 3.5, w: 1.2, y: 0, h: 2.15 },
      ]);
      h.put('table', 0.3, 2.2, 0.1, 0.05);
      h.put('cabinet', 3.9, -1.1, -Math.PI / 2, 0.05);
      h.put('sofa', -1.7, -3.0, 0, 0.05);
      h.put('bed', 1.5, 2.3, 0.1, UP);
      h.put('cabinet', 4.1, -2.6, -Math.PI / 2, UP);
      h.put('shelf', 0.9, 3.33, Math.PI, UP);
      wood(h, 2.12, 2.1, -0.6, Math.PI / 2);
      wood(h, -0.5, 2.2, -3.42, Math.PI, 6);
      wood(h, 0.4, UP + 2, 0.12, 0, 6);
      wood(h, -2.6, 2.2, 3.45, 0, 5);
      wood(h, 3.6, 2.2, 0.55, Math.PI, 5);
      wood(h, 1.2, UP + 2, 0.28, Math.PI, 5);
      const at = stamp(h, -17.2, 5, -1.23, m);
      drops.push([at([f, UP, -D / 2 - 1.3]), at([f, 0, -D / 2 - 2.9])]);
      const poi = (kind: Poi['kind'], q: N3, l: N3) => {
        const a = at(q),
          c = at(l);
        pois.push({ p: a, kind, look: [c[0], c[2]] });
      };
      poi('sniper', [-2.6, UP, -2.9], [-2, 0, -18]);
      poi('sniper', [3.3, UP, -2.9], [4, 0, -18]);
      poi('hold', [-2.2, 0.05, -1.9], [-2, 0, -18]);
      poi('hold', [3.4, 0.05, -2.7], [3, 0, -18]);
      poi('hold', [-1.2, 0.05, 1.2], [1, 0, -8]);
    }

    // ---- garages between the houses ----
    {
      const h = kit('planks'),
        W = 9,
        D = 6.4;
      h.wall('x', -D / 2 + 0.125, -W / 2, W / 2, 0, 3, 0.25, 'brick', [
        { a: -2.2, w: 3.2, y: 0, h: 2.45, door: true },
        { a: 2.2, w: 3.2, y: 0, h: 2.45, door: true },
      ]);
      h.wall('x', D / 2 - 0.125, -W / 2, W / 2, 0, 3, 0.25, 'brick', [door(-3.2, 1.2), win(1.8, 1.2, 1.2, 0.9)]);
      h.wall('z', -W / 2 + 0.125, -D / 2 + 0.25, D / 2 - 0.25, 0, 3, 0.25, 'brick', [win(0, 1.2, 1.2, 0.9)]);
      h.wall('z', W / 2 - 0.125, -D / 2 + 0.25, D / 2 - 0.25, 0, 3, 0.25, 'brick', [door(0.9, 1.2)]);
      h.box('shutter', 2.2, 1.25, -D / 2 + 0.16, 3.2, 1.2, 0.05);
      h.box('floor', 0, 0, 0, W - 0.5, 0.02, D - 0.5, G);
      h.box('concrete', 0, 3, 0, W + 0.4, 0.18, D + 0.4);
      h.box('planks', 0, 2.98, -D / 2 - 0.21, W + 0.44, 0.24, 0.04, G);
      for (const z of [-1.6, 1.6]) h.box('planks', 0, 2.8, z, W - 0.5, 0.2, 0.09, G);
      h.put('tool_chest', 0.2, 2.75, Math.PI, 0);
      h.put('drill_press', 1.2, 2.7, Math.PI, 0);
      h.put('tyre', 3.7, 2.4, 0.4);
      h.put('tyre', 3.65, 2.35, 1.4, 0.2);
      h.put('crate_wood', -0.1, 0.4, 0.2);
      h.put('crate_wood', -0.1, 0.4, 0.5, 0.45);
      h.put('jerrycan', 3.2, 2.8, 0.7);
      wood(h, 0, 2.3, 2.9, 0, 8);
      stamp(h, -14.2, -15.2, -2.375, m);
    }

    // ---- unfinished plot by the road ----
    w('x', 14.2, -17.4, -8.6, 0, 1.25, 0.25, 'brick', [{ a: -11, w: 1.5, y: 0, h: 1.3 }]);
    w('x', 21, -17.4, -8.6, 0, 1.25, 0.25, 'brick', [{ a: -14.6, w: 1.5, y: 0, h: 1.3 }]);
    w('z', -17.3, 14.3, 20.9, 0, 2.3, 0.25, 'brick', [{ a: 16.4, w: 1.3, y: 0, h: 2.4 }]);
    w('z', -8.7, 14.3, 20.9, 0, 1.25, 0.25, 'brick', [{ a: 19.4, w: 1.3, y: 0, h: 1.3 }]);
    for (const [x, z, h] of [
      [-17.05, 14.35, 2.7],
      [-17.05, 20.85, 2.5],
      [-8.95, 14.35, 2.1],
    ])
      b('brick', x, 0, z, 0.8, h, 0.3);
    b('floor', -13, 0, 17.6, 8.5, 0.03, 6.6, G);
    p('pallet_a', -11, 18.2, 0.3);
    p('cement_bag', -11.1, 18.1, 0.2, 0.14);
    p('cement_bag', -10.8, 18.4, 1.3, 0.14);
    p('cement_bag', -11, 18.25, 0.8, 0.31);
    p('pallet_b', -15.6, 19.7, -0.2);
    b('brick', -13.6, 0, 17.2, 1.2, 0.95, 0.8);
    p('hand_truck', -16.3, 15, 2.2);
    p('dumpster_b', -6.6, 18.4, 0.25);
    p('barrel_a', -18.2, 14.6);

    // ---- back garden and fences ----
    w('z', -14.8, -9.5, -0.9, 0, 1.85, 0.07, 'planks', [{ a: -2.4, w: 1.6, y: 0, h: 2 }]);
    for (const z of [-9.4, -7.4, -5.3, -3.25, -1.5]) b('concrete', -14.8, 0, z, 0.12, 1.95, 0.12, G);
    w('z', -20.6, 11, 26, 0, 1.85, 0.07, 'planks', [
      { a: 13, w: 1.6, y: 0, h: 2 },
      { a: 22.6, w: 1.6, y: 0, h: 2 },
    ]);
    w('x', -16.2, -27, -20.2, 0, 1.85, 0.07, 'planks', [{ a: -22, w: 1.7, y: 0, h: 2 }]);
    b('planks', -24.6, 0, -13.6, 2.6, 2.1, 2);
    b('tiles', -24.6, 2.1, -13.6, 3, 0.1, 2.4);
    b('planks', -16.5, 0, -2.5, 0.07, 1.85, 2.4);
    p('picnic', -20.6, -7.4, 0.3);
    p('gnome', -15.3, -7.1, 1.2);
    p('gnome', -18.4, -11.6, 2.4);
    p('trash_can', -23.6, 1.4, 0.5);
    p('trash_can', -23.5, 2.2, 1.9);
    p('trashbag', -23.9, 2.9, 0.2);
    p('propane', -23.2, 12, 0);
    p('aircon', -26.5, 6.5, -Math.PI / 2);
    p('crate_old', -25.2, 11.2, 0.4);
    p('barrel_c', -25.9, -11.4);

    // ---- turning circle: hard cover on the ring, thinner towards the road ----
    p('covered_car', -10.1, -8.1, -0.75);
    p('covered_car', -6.0, 13.2, 0.12);
    p('barrier', -7.0, -4.2, 1.15);
    p('barrier', -7.35, 4.3, -1.1);
    sand(-10.4, 0.6, -1.4, 4, 5);
    p('lamppost', -11.6, 3.3, 0.6);
    p('lamppost', -5.0, 10.7, 0);
    p('lamppost', -7.2, -12.6, 0);
    p('trash_can', -4.4, -13.6, 0.3);
    p('crate_mil', -2.7, 9.7, 0.4);
    p('crate_mil', -2.75, 9.7, 0.3, 0.46);
    p('power_box', -26.75, -2, -Math.PI / 2, 1.1);
    b('brick', -11.2, 0, 11.6, 4.6, 0.95, 0.24, { yaw: -0.5 });
    b('brick', -10.9, 0, -10.9, 0.24, 0.95, 2.2, { yaw: 0.77 });
    // Closed road: concrete blocks behind the truck.
    p('barrier', -3.6, 23.6, 0.1);
    p('barrier', -1.7, 24.2, -0.08);
    b('slab', -2.2, 0, 25.9, 4.4, 1.6, 0.4);
    b('corrugated_worn', -2.2, 1.6, 25.9, 4.4, 1.4, 0.06);

    // ---- well house: four solid corners, open to north and south, waist high to the sides ----
    for (const [a, h] of [
      [Math.PI / 4, 2.5],
      [Math.PI / 2, 1.05],
      [(3 * Math.PI) / 4, 2.5],
    ]) {
      b('brick', -Math.sin(a) * 2.1, 0, C.z + Math.cos(a) * 2.1, 1.76, h, 0.3, { yaw: -a });
      b('concrete', -Math.sin(a) * 2.1, h, C.z + Math.cos(a) * 2.1, 1.82, 0.08, 0.38, { yaw: -a, ghost: true });
    }
    for (const a of [Math.PI / 8, (3 * Math.PI) / 8, (5 * Math.PI) / 8, (7 * Math.PI) / 8])
      b('brick', -Math.sin(a) * 2.27, 0, C.z + Math.cos(a) * 2.27, 0.4, 2.62, 0.4, { yaw: -a });

    // ---- kerbs ----
    const arc = (r: number, a0: number, a1: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const a = a0 + ((i + 0.5) / n) * (a1 - a0),
          l = ((a1 - a0) * r) / n + 0.02;
        b('concrete', -Math.sin(a) * r, 0, C.z + Math.cos(a) * r, l, 0.11, 0.16, { yaw: -a, ghost: true });
      }
    };
    arc(4.6, 0, Math.PI, 12);
    arc(10.6, 0.352, Math.PI, 20);
    b('concrete', -3.7, 0, 17.4, 0.16, 0.11, 17, G);

    // ---- houses over the wall, never reached ----
    for (const [x, z, yaw] of [
      [-34, -9, -1.5],
      [-33.5, 9, -1.7],
      [-12.5, -33.5, 3.05],
      [-14, 34, 0.1],
    ]) {
      const h = kit('planks'),
        n = 9,
        d = 7;
      h.box(z > 20 || z < -20 ? 'render' : 'brick', 0, 0, 0, n, 5.6, d, G);
      for (const s of [1, -1]) {
        h.boxes.push({
          c: [0, 5.6 + 1.42, s * 1.95],
          s: [n + 0.6, 0.16, 4.75],
          yaw: s > 0 ? 0 : Math.PI,
          pitch: 0.6,
          mat: 'tiles',
          surf: 'concrete',
          ghost: true,
        });
        for (const u of [-2.6, 2.6])
          for (const y of [1, 3.7]) {
            h.box('planks', u, y, s * (d / 2), 1.5, 1.2, 0.05, G);
            h.box('concrete', u, y - 0.12, s * (d / 2), 1.8, 0.12, 0.16, G);
          }
      }
      for (let y = 0; y < 14; y++)
        h.box(
          z > 20 || z < -20 ? 'render' : 'brick',
          0,
          5.6 + y * 0.17,
          0,
          n,
          0.17,
          Math.max(0.2, d - (y * 0.34) / Math.tan(0.6)),
          G,
        );
      h.box('brick', 2.8, 6.6, 0.8, 0.7, 2.6, 0.7, G);
      stamp(h, x, z, yaw, m);
    }

    // ---- spawns and points of interest ----
    const team: Team = west ? 0 : 1;
    for (const [x, z] of [
      [-25.2, -8.6],
      [-22.6, -5.2],
      [-25.4, -4.6],
      [-25, -0.6],
      [-25.2, 4.4],
      [-24.6, 8.8],
      [-22.4, 14],
      [-25, 17.4],
    ])
      spawns.push({ p: [x * m, 0, z], yaw: (-Math.PI / 2) * m, team });
    for (const [x, z, yaw] of [
      [-24, -21.5, -1.9],
      [-9.4, -23.9, 2.9],
      [-23.6, 22.6, -0.9],
      [-13, 23.6, -0.3],
      [-18.6, 22.6, -0.6],
      [-8.2, -22.8, 2.6],
    ])
      spawns.push({ p: [x * m, 0, z], yaw: yaw * m, team: -1 });
    const poi = (kind: Poi['kind'], x: number, z: number, lx: number, lz: number, y = 0) =>
      pois.push({ p: [x * m, y, z], kind, look: [lx * m, lz] });
    poi('hot', -3.4, -4.6, 6, 2);
    poi('hot', -3.4, 2.8, 6, -4);
    poi('hot', -8.2, -5.2, 8, -4);
    poi('hot', -8.6, 5.2, 8, 4);
    poi('hot', -5.8, -10.4, 6, -8);
    poi('hot', -1.2, 13, 2, -8);
    poi('hot', -6.6, -23.9, 8, -23.9);
    poi('hot', -12.2, 12.6, 6, 8);
    poi('hold', -11.4, 0.9, 8, -1);
    poi('hold', -13.2, 15.4, 4, 10);
    poi('hold', -10, 19.6, 6, 18);
    poi('hold', -13.6, -12.6, 2, -4);
    poi('hold', -15.7, -7.2, 6, -4);
    poi('hold', -3.1, -20.6, -2, -10);
    poi('sniper', -4.6, -16.1, -4, 8, UP);
    poi('sniper', -2.6, -15, 4, 14, UP);
  }
  // Slate cap: four crossed slabs make an octagon, and each course is smaller than the last.
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 4; j++) {
      const a = 2.62 - i * 0.44;
      box(i ? 'tiles' : 'concrete', C.x, 2.62 + i * 0.17 + j * 0.003, C.z, a * 2 * Math.tan(Math.PI / 8), 0.17, a * 2, {
        yaw: (j * Math.PI) / 4 || undefined,
      });
    }
  // The well itself, with its windlass.
  for (const [x, z, w, d] of [
    [0, -0.52, 1.24, 0.2],
    [0, 0.52, 1.24, 0.2],
    [-0.52, 0, 0.2, 0.84],
    [0.52, 0, 0.2, 0.84],
  ])
    box('brick', C.x + x, 0, C.z + z, w, 0.82, d);
  box('mud', C.x, 0, C.z, 0.86, 0.3, 0.86);
  for (const s of [-1, 1]) box('planks', C.x + s * 0.55, 0.82, C.z, 0.12, 1.1, 0.12);
  box('planks', C.x, 1.7, C.z, 1.2, 0.14, 0.14);
  put('trunk', 0.1, 6.3, 0.06, -0.42);
  put('truck_ural', 0.6, 21.4, Math.PI / 2 + 0.05);
  // Weeds where nobody has mown: gardens, plots, and thick along the walls.
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0, n = 0; i < 900 && n < 150; i++) {
    const x = (rnd() - 0.5) * 52,
      z = (rnd() - 0.5) * 50,
      d = Math.hypot(x - C.x, z - C.z),
      edge = Math.min(27 - Math.abs(x), 26 - Math.abs(z)) < 1.6;
    if (d < 12.8 ? d > 4.2 || d < 2.9 : Math.abs(x) < 5.6 && z > 0) continue;
    if (!edge && rnd() < 0.55) continue;
    if (
      boxes.some(
        (q) =>
          !q.hidden &&
          !q.clip &&
          q.c[1] - q.s[1] / 2 < 0.5 &&
          Math.hypot(q.c[0] - x, q.c[2] - z) < Math.hypot(q.s[0], q.s[2]) / 2 + 0.1 &&
          inside(q, x, z),
      )
    )
      continue;
    put(['weed_a', 'weed_b', 'weed_c'][n % 3], x, z, rnd() * 6.28, 0, 0.7 + rnd() * 0.7);
    n++;
  }
  cables.push([[-11.6, 3.9, 3.3], [-5, 3.9, 10.7], 0.5], [[11.6, 3.9, 3.3], [5, 3.9, 10.7], 0.5]);
  signs.push(
    { p: [-4.6, 1.55, 25.66], yaw: Math.PI, w: 2.2, h: 0.5, id: 'corrow' },
    { p: [4.9, 1.6, 25.66], yaw: Math.PI, w: 1.5, h: 1.05, id: 'cleared' },
    { p: [-26.84, 1.7, 3], yaw: Math.PI / 2, w: 1.9, h: 1.2, id: 'corvane' },
    { p: [26.84, 1.7, 3], yaw: -Math.PI / 2, w: 1.9, h: 1.2, id: 'ostrik' },
  );
  return {
    id: 'corrow',
    name: 'Corrow Close',
    blurb:
      'A cul-de-sac cleared in a hurry. Five buildings round one green, windows over all of it, and nowhere to stand still.',
    sides: ['Starts in the west gardens.', 'Starts in the east gardens.'],
    dirt: (x, z) => {
      const d = Math.hypot(x - C.x, z - C.z);
      return d < 4.6 || (d > 12.4 && !(Math.abs(x) < 5.4 && z > 0));
    },
    dirtZ: -99,
    close: { x: C.x, z: C.z, r: 10.6, green: 4.6, road: 3.7, path: 1.8 },
    deck: 0,
    sites: [
      { p: [14.2, 0, -15.2], r: 2.6 },
      { p: [13.2, 0, 17.6], r: 2.7 },
    ],
    points: [
      { p: [-10.6, 0, -6], r: 3 },
      { p: [0, 0, 0.6], r: 3.4 },
      { p: [10.6, 0, -6], r: 3 },
    ],
    grounds: [
      { p: [0, 0, 0.6], r: 3.6 },
      { p: [12.8, 0, 17.6], r: 3.2 },
      { p: [0, 0.05, -19], r: 3.4 },
      { p: [-12.8, 0, 17.6], r: 3.2 },
      { p: [0, 0, 11.6], r: 3.2 },
    ],
    bases: [
      [-24.4, 0, -2.2],
      [24.4, 0, -2.2],
    ],
    views: [
      [-9, 5.2, 11, -38, -12, 0.3, 14],
      [2.4, 4.7, -14.6, 172, -13, 0.12, 13],
      [12.5, 1.7, -3, 82, 2, 0.2, 13],
      [-21, 3.4, 23, -42, -7, 0.3, 14],
    ],
    drops,
    bounds: { x: 27, z: 26, h: 12 },
    boxes,
    props,
    lamps,
    spawns,
    pois,
    signs,
    pipes,
    cables,
  };
}
/** Whether x, z falls inside a box's footprint, with a little to spare. */
function inside(b: Box, x: number, z: number) {
  const a = b.yaw || 0,
    dx = x - b.c[0],
    dz = z - b.c[2],
    u = dx * Math.cos(a) - dz * Math.sin(a),
    v = dx * Math.sin(a) + dz * Math.cos(a);
  return Math.abs(u) < b.s[0] / 2 + 0.2 && Math.abs(v) < b.s[2] / 2 + 0.2;
}
