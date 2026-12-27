import { kit, type Box, type MapData, type Mat, type N3, type Open, type Poi } from '../mapkit';
import type { Team } from '../types';
/** Ground floor to roof terrace or upper floor. */
const UP = 3;
const PAINT = {
  white: [0.7, 0.69, 0.64],
  cream: [0.7, 0.6, 0.4],
  teal: [0.03, 0.34, 0.34],
  sky: [0.13, 0.41, 0.62],
  coral: [0.7, 0.15, 0.1],
  red: [0.52, 0.025, 0.025],
  yellow: [0.78, 0.44, 0.04],
  mint: [0.27, 0.58, 0.41],
  pink: [0.74, 0.26, 0.36],
  navy: [0.025, 0.06, 0.18],
  orange: [0.76, 0.23, 0.03],
  lilac: [0.36, 0.24, 0.56],
  green: [0.07, 0.33, 0.12],
} satisfies Record<string, N3>;
/**
 * Tuppenny Pier: a small seaside funfair on the end of a pier, shut for the season and never opened again. A carousel stands
 * in the middle. North of it is the fun house, with a slide out of either side; south is the ice cream kiosk. Each side has
 * an amusement hall with a terrace on its roof, a dodgem rink and a row of painted huts. West and east are mirror images in
 * different colours, and there is sea on every side.
 */
export function tuppenny(): MapData {
  const k = kit('planks'),
    { boxes, props, spawns, pois, signs, lamps, box, put, brush, wall, stairs, G } = k,
    P = PAINT,
    BX = 27,
    BZ = 22,
    drops: [N3, N3][] = [],
    bunting: [N3, N3, number][] = [],
    bulbs: [N3, N3, number][] = [];
  box('planks', 0, -0.5, 0, 2 * BX + 8, 0.5, 2 * BZ + 8, { hidden: true });
  const door = (a: number, w = 1.4): Open => ({ a, w, y: 0, h: 2.25, door: true }),
    win = (a: number, w = 1.6, y = 0.95, h = 1.25): Open => ({ a, w, y, h, win: true });

  for (const m of [1, -1] as const) {
    const west = m > 0,
      b = (mat: Mat, x: number, y: number, z: number, w: number, h: number, d: number, o: Partial<Box> = {}) =>
        box(mat, x * m, y, z, w, h, d, { ...o, ...(o.yaw ? { yaw: o.yaw * m } : {}) }),
      p = (id: string, x: number, z: number, yaw = 0, y = 0, sc?: number, tilt?: N3) => {
        put(id, x * m, z, yaw * m, y, sc, tilt && [tilt[0], tilt[1] * m, tilt[2] * m]);
      },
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
      lamp = (x: number, y: number, z: number, yaw: number, power = 7) =>
        lamps.push({ p: [x * m, y, z], yaw: yaw * m, power, color: [1, 0.72, 0.42], kind: 'wall' }),
      sign = (id: string, x: number, y: number, z: number, yaw: number, wd: number, h: number) =>
        signs.push({ p: [x * m, y, z], yaw: yaw * m, w: wd, h, id });

    // ---- pier rail ----
    const rail = (x0: number, z0: number, x1: number, z1: number) => {
      const l = Math.hypot(x1 - x0, z1 - z0),
        X = Math.abs(x1 - x0) > 0.1,
        cx = (x0 + x1) / 2,
        cz = (z0 + z1) / 2,
        n = Math.round(l / 2);
      brush(P.white);
      for (const y of [0.42, 0.78]) b('planks', cx, y, cz, X ? l : 0.05, 0.09, X ? 0.05 : l, G);
      b('planks', cx, 1.08, cz, X ? l : 0.16, 0.07, X ? 0.16 : l, G);
      for (let i = 0; i <= n; i++)
        b('planks', x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 0.13, 1.16, 0.13, G);
      brush();
      b('planks', cx, 0, cz, X ? l : 0.2, 10, X ? 0.2 : l, { clip: true });
    };
    rail(-BX, -BZ, -BX, BZ);
    rail(-BX, -BZ, 0, -BZ);
    rail(-BX, BZ, 0, BZ);
    // The edge of the deck, and the first row of piles under it.
    b('planks', -BX - 1, -0.5, 0, 0.16, 0.5, 2 * BZ + 2, G);
    for (const z of [-BZ - 1, BZ + 1]) b('planks', -(BX + 1) / 2, -0.5, z, BX + 1, 0.5, 0.16, G);
    for (let z = -21; z <= 21; z += 6) b('rust', -BX - 0.6, -2.2, z, 0.4, 2, 0.4, G);
    for (let x = -24; x <= 0; x += 6) for (const z of [-22.6, 22.6]) b('rust', x, -2.2, z, 0.4, 2, 0.4, G);

    // ---- amusement hall ----
    const hall = west ? P.teal : P.coral,
      side = west ? P.cream : P.sky;
    {
      brush(hall, P.white);
      w('z', -11.72, -10, 2, 0, UP - 0.2, 0.24, 'planks', [door(-7, 1.6), win(-4.6, 1.5), door(-1.3, 2.8)]);
      w('z', -19.48, -10, 2, 0, UP - 0.2, 0.24, 'planks', [door(-7.8, 1.5), win(-4.8, 1.6)]);
      w('x', -9.88, -19.36, -11.84, 0, UP - 0.2, 0.24, 'planks', [door(-16.8, 1.5), win(-13.6, 1.5)]);
      w('x', 1.88, -19.36, -11.84, 0, UP - 0.2, 0.24, 'planks', [door(-15.4, 1.7), win(-18, 1.2)]);
      // Paler boards inside.
      brush(side);
      const inside: ['x' | 'z', number, number, number, Open[]][] = [
        ['z', -11.86, -9.76, 1.76, [door(-7, 1.6), win(-4.6, 1.5), door(-1.3, 2.8)]],
        ['z', -19.34, -9.76, 1.76, [door(-7.8, 1.5), win(-4.8, 1.6)]],
        ['x', -9.74, -19.32, -11.88, [door(-16.8, 1.5), win(-13.6, 1.5)]],
        ['x', 1.74, -19.32, -11.88, [door(-15.4, 1.7), win(-18, 1.2)]],
      ];
      for (const [axis, at, a0, a1, open] of inside) {
        const n = boxes.length;
        w(
          axis,
          at,
          a0,
          a1,
          0.03,
          UP - 0.23,
          0.03,
          'planks',
          open.map(({ a, w, y, h }) => ({ a, w, y: Math.max(0, y - 0.03), h: y ? h : h - 0.03 })),
        );
        for (let i = n; i < boxes.length; i++) boxes[i].ghost = true;
      }
      // One partition, so nobody sees straight through from the back door to the carousel.
      w('z', -15.4, -9.7, -3.9, 0, UP - 0.2, 0.14, 'planks', [{ a: -8.6, w: 1.4, y: 0, h: 2.2 }]);
      brush();
      b('planks', -15.6, UP - 0.2, -4, 7.96, 0.2, 12.2);
      b('floor', -15.6, 0, -4, 7.5, 0.02, 11.5, G);
      // Terrace wall: open where the stair comes up, and at the front, where it is a short drop.
      brush(P.white);
      const par = (x: number, z: number, wd: number, d: number) => b('planks', x, UP, z, wd, 1, d);
      par(-11.7, -8.75, 0.12, 2.7);
      par(-11.7, -2.6, 0.12, 6.0);
      par(-11.7, 1.75, 0.12, 0.6);
      par(-19.52, -7.05, 0.12, 6.1);
      par(-19.52, 0.35, 0.12, 3.4);
      par(-15.6, -10.04, 7.95, 0.12);
      par(-15.6, 2.04, 7.95, 0.12);
      brush(hall);
      b('planks', -11.62, UP - 0.12, -4, 0.1, 0.34, 12.3, G);
      // The name board, on the wall of the terrace and head high above it.
      brush(hall);
      b('planks', -11.7, UP + 1, -3.4, 0.12, 0.95, 4.3);
      brush();
      sign(west ? 'penny' : 'prize', -11.62, UP + 1.02, -3.4, Math.PI / 2, 4.1, 1.5);
      stairs(-20.42 * m, 2.7, 0, 0, UP, 4.4, 1.5, 'planks');
      b('planks', -20.36, UP - 0.2, -2.6, 1.62, 0.2, 1.85);
      brush(P.white);
      b('planks', -21.14, UP, -2.6, 0.08, 1, 1.85);
      b('planks', -20.36, UP, -3.52, 1.6, 1, 0.08);
      brush();
      for (const z of [-3.35, -1.85]) b('planks', -21.05, 0, z, 0.14, UP - 0.2, 0.14);
      p('claw', -16.05, -9.05, -Math.PI / 2, 0.02);
      p('claw', -14.75, -9.05, Math.PI / 2, 0.02);
      p('claw', -18.75, -2.4, Math.PI / 2, 0.02);
      p('claw', -18.75, -1.3, Math.PI / 2, 0.02);
      p('airhockey', -15.4, -2.6, 0.12, 0.02);
      p('popcorn', -12.6, 1.0, -0.6, 0.02);
      p('crate_mil', -17.6, -6.4, 0.3, 0.02);
      p('crate_mil', -12.9, -5.7, 1.4, 0.02);
      lamp(-15.3, 2.2, -7, Math.PI / 2, 8);
      lamp(-15.5, 2.2, -6.2, -Math.PI / 2, 8);
      lamp(-13.2, 2.25, 1.68, Math.PI, 8);
      lamp(-17.4, 2.25, 1.68, Math.PI, 7);
      lamp(-11.55, 2.45, -5.8, Math.PI / 2, 6);
      // Up top: somewhere to sit, and something to hide behind.
      p('deckchair', -17.6, -7.8, 0.9, UP);
      p('deckchair', -16.4, -8.3, 0.5, UP);
      p('parasol', -17.4, -8.8, 0.2, UP);
      p('crate_wood', -14.2, -5.2, 0.4, UP);
      p('crate_wood', -14.2, -5.2, 0.1, UP + 0.45);
      p('crate_wood', -15.1, 0.4, 1.2, UP);
      p('aircon', -18.7, 1.3, Math.PI, UP);
      drops.push([
        [-12.4 * m, UP, -6.3],
        [-10.4 * m, 0, -6.3],
      ]);
    }

    // ---- slide out of the fun house ----
    {
      const pitch = Math.atan2(UP, 4.4),
        L = Math.hypot(UP, 4.4),
        x0 = -5.6 - 4.4,
        z = -14.2,
        yaw = -Math.PI / 2,
        c: N3 = [(x0 + 2.2 + Math.sin(pitch) * 0.09) * m, UP / 2 - Math.cos(pitch) * 0.09, z];
      const mine = west ? P.yellow : P.red;
      boxes.push({ c, s: [1.7, 0.18, L], yaw: yaw * m, pitch, mat: 'shutter', surf: 'metal', paint: mine });
      for (const e of [-1, 1])
        boxes.push({
          c: [c[0] - Math.sin(pitch) * 0.2 * m, c[1] + Math.cos(pitch) * 0.2, z + e * 0.87],
          s: [0.1, 0.5, L],
          yaw: yaw * m,
          pitch,
          mat: 'planks',
          surf: 'wood',
          ghost: true,
          paint: P.white,
        });
      brush(P.white);
      for (const [x, h] of [
        [-6.6, 2.15],
        [-8.1, 1.1],
      ])
        for (const e of [-0.8, 0.8]) b('planks', x, 0, z + e, 0.14, h, 0.14, G);
      brush();
    }

    // ---- prize stall between the fun house and the hall: solid, so the north lane has no long view ----
    {
      brush(west ? P.pink : P.lilac, P.white);
      b('planks', -8.4, 0, -9.7, 2.5, 1.0, 1.9);
      b('planks', -8.4, 1.0, -9.7, 2.3, 1.5, 0.3);
      for (const [x, z] of [
        [-9.58, -10.58],
        [-7.22, -10.58],
        [-9.58, -8.82],
        [-7.22, -8.82],
      ])
        b('planks', x, 1, z, 0.12, 1.5, 0.12);
      brush(P.white);
      b('planks', -8.4, 1.0, -9.7, 2.7, 0.07, 2.1, G);
      for (let i = 0; i < 6; i++) {
        brush(i % 2 ? P.white : west ? P.pink : P.lilac);
        b('planks', -9.65 + i * 0.5, 2.5, -9.7, 0.5, 0.09, 2.5);
        for (const s of [-1, 1]) b('planks', -9.65 + i * 0.5, 2.28, -9.7 + s * 1.25, 0.5, 0.31, 0.04, G);
      }
      brush();
      p('beachball', -8.9, -8.95, 0.4, 1.07);
      p('beachball', -8.2, -9.05, 1.9, 1.07);
      p('beachball', -7.7, -10.4, 1.2, 1.07);
      p('cardboard', -9.2, -10.35, 0.5, 1.07);
      sign('hoopla', -8.4, 1.85, -9.53, 0, 2, 0.62);
      sign('hoopla', -8.4, 1.85, -9.87, Math.PI, 2, 0.62);
    }

    // ---- behind the fun house ----
    brush(west ? P.sky : P.mint, P.white);
    b('planks', -7.4, 0, -19.2, 0.16, 2.4, 2.6);
    b('planks', -13, 0, -17.6, 3, 1.1, 0.16);
    b('planks', -13, 0, -17.1, 0.16, 1.1, 1);
    b('planks', -14.4, 0, -17.1, 0.16, 1.1, 1);
    brush();
    p('ice_cart', -11.2, -13.7, 0.5);
    p('rowboat', -17.4, -14.4, 1.25);
    p('picnic', -20.8, -18.6, 0.3);
    p('picnic', -11.4, -20.2, 1.35);
    p('deckchair', -16.2, -20.6, 2.9);
    p('deckchair', -17.4, -20.7, 3.3);
    p('parasol', -16.8, -21, 0.3);
    p('lifebuoy', -9.5, -21.83, 0, 0.95, 0.85, [Math.PI / 2, 0, 0]);
    p('lifebuoy', -26.83, 6, Math.PI / 2, 0.95, 0.85, [Math.PI / 2, 0, 0]);
    p('trash_can', -20.5, -11.1, 0.3);
    p('barrel_a', -6.3, -20.8, 0.4);

    // ---- dodgem rink ----
    {
      const kerb = west ? P.red : P.navy;
      for (let i = 0; i < 12; i++) {
        brush(i % 2 ? P.white : kerb);
        for (const z of [4.3, 11.1]) b('planks', -18.9 + i, 0, z, 1, 0.24, 0.24, { ghost: true });
      }
      // The back wall of the rink closes it off from the spawn.
      brush(kerb, P.white);
      w('z', -20.1, 4.2, 11.2, 0, 2.7, 0.18, 'planks', [door(9.6, 1.6)]);
      b('planks', -20.1, 2.7, 6.2, 0.18, 0.8, 3.8);
      brush(P.white);
      b('planks', -13.4, 0, 9.6, 2.6, 1.05, 0.14);
      brush(kerb);
      b('planks', -13.4, 1.05, 9.6, 2.7, 0.08, 0.22, G);
      brush();
      sign('dodgems', -19.98, 2.75, 6.2, Math.PI / 2, 3.5, 1.25);
      p(west ? 'dodgem_y' : 'dodgem_r', -16.8, 6.1, 0.7);
      p(west ? 'dodgem_r' : 'dodgem_g', -10.4, 7.6, -1.9);
      p('tyre', -18.9, 10.4, 0.4);
      p('tyre', -18.85, 10.35, 1.4, 0.2);
      p('tyre', -18.9, 10.4, 2.2, 0.4);
      k.bags(-7.2 * m, 5.9, 0.75 * m, 3, 5);
    }

    // ---- painted huts: every other one is open front and back ----
    const row = west ? [P.pink, P.sky, P.yellow, P.mint] : [P.orange, P.lilac, P.cream, P.green];
    row.forEach((c, i) => {
      const x = -19.6 + i * 3.6,
        z = 14.1,
        W = 2.5,
        D = 2.8,
        H = 2.25,
        open = i % 2 === 1;
      brush(c, P.white);
      w('x', z - D / 2, x - W / 2, x + W / 2, 0, H, 0.12, 'planks', open ? [{ ...door(x, 1.35), h: 2.05 }] : []);
      w('x', z + D / 2, x - W / 2, x + W / 2, 0, H, 0.12, 'planks', open ? [{ ...door(x, 1.35), h: 2.05 }] : []);
      w('z', x - W / 2, z - D / 2, z + D / 2, 0, H, 0.12, 'planks');
      w('z', x + W / 2, z - D / 2, z + D / 2, 0, H, 0.12, 'planks');
      const pitch = 0.66,
        run = W / 2 + 0.22,
        len = run / Math.cos(pitch);
      for (let j = 0; j < 7; j++) {
        const half = W / 2 - (j * 0.135) / Math.tan(pitch);
        for (const s of [-1, 1]) b('planks', x, H + j * 0.135, z + (s * D) / 2, 2 * half, 0.136, 0.12, G);
      }
      for (const s of [-1, 1])
        boxes.push({
          c: [(x + (s * run) / 2) * m, H - 0.12 + (run * Math.tan(pitch)) / 2, z],
          s: [D + 0.5, 0.08, len],
          yaw: ((-s * Math.PI) / 2) * m + Math.PI,
          pitch,
          mat: 'planks',
          surf: 'wood',
          paint: i % 2 ? P.white : P.cream,
        });
      brush(P.white);
      for (const [ex, ez] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        b('planks', x + (ex * W) / 2, 0, z + (ez * D) / 2, 0.16, H, 0.16, G);
      if (!open) {
        // A shut hut still has its doors: a pair of white panels with a stripe of the wall between them.
        for (const s of [-1, 1]) b('planks', x + s * 0.36, 0.08, z - D / 2 - 0.06, 0.66, 1.95, 0.05, G);
        brush(P.navy);
        for (const s of [-1, 1]) b('planks', x + s * 0.1, 0.95, z - D / 2 - 0.09, 0.04, 0.2, 0.05, G);
      }
      brush();
      if (open) lamp(x + 1.1, 1.95, z, -Math.PI / 2, 3.5);
    });
    p('surfboard', -17.95, 13.2, 0.1, 0.02, undefined, [-0.13, 0, 0]);
    p('surfboard', -10.7, 13.15, -0.2, 0.02, undefined, [-0.12, 0, 0]);

    // ---- south walk ----
    brush(west ? P.yellow : P.coral, P.white);
    b('planks', -11.6, 0, 18.2, 0.16, 2.3, 2.4);
    b('planks', -4.9, 0, 16.3, 0.16, 2.3, 2.4);
    brush();
    p('ticket_booth', -5.6, 20.9, Math.PI + 0.05);
    p('rowboat', -16, 19.5, 1.7);
    p('deckchair', -20.6, 20.2, 2.7);
    p('deckchair', -21.8, 19.9, 3.1);
    p('parasol', -21.2, 20.7, 0.9);
    p('beachball', -19.2, 17.6, 0.2);
    p('crate_old', -13.2, 20.9, 0.2);
    p('trash_can', -8.4, 16.4, 0.8);
    p('picnic', -8.6, 20, 0.2);

    // ---- by the spawn ----
    p('ice_cart', -23.2, 12.8, 2.2);
    p('crate_mil', -22.6, -7.2, 1.2);
    p('crate_mil', -22.6, -7.2, 1.35, 0.46);
    p('barrel_a', -23.4, 1.1, 0.2);
    p('propane', -22.1, 4.4);
    p('lamppost', -22.4, -12.6, 0);
    p('lamppost', -22.4, 15.6, 0);
    p('lamppost', -6.3, 11.6, 0);
    p('lamppost', -6.2, -7.1, 0);

    // ---- the carousel's near cover ----
    brush(west ? P.orange : P.teal, P.white);
    b('planks', -9, 0, 3.05, 0.16, 2.3, 2.1);
    brush();
    p('barrier', -5.6, 1.9, 1.2);
    p('barrier', -5.8, -3.3, 1.75);

    // ---- strings of flags and bulbs ----
    const post: N3 = [-6.2 * m, 3.9, -7.1],
      post2: N3 = [-6.3 * m, 3.9, 11.6];
    bunting.push(
      [post, [-11.7 * m, 4.9, -5.2], 0.35],
      [post, [-0.6 * m, 6.1, 0], 0.5],
      [post2, [-0.6 * m, 6.1, 0], 0.7],
      [post2, [-11.7 * m, 3.9, 2], 0.6],
      [[-20.1 * m, 3.5, 4.4], [-11.7 * m, 3.9, 2], 0.4],
      [[-22.4 * m, 3.9, 15.6], [-20.1 * m, 3.4, 8], 0.4],
      [[-22.4 * m, 3.9, -12.6], [-19.5 * m, 4, -10], 0.25],
    );
    bulbs.push(
      [post, [-4.4 * m, 5.6, -11.5], 0.4],
      [[-20.1 * m, 3.5, 8], post2, 0.9],
      [post2, [-2.2 * m, 2.7, 7.6], 0.3],
      [[-11.62 * m, 4.97, -5.45], [-11.62 * m, 4.97, -1.35], 0.04],
    );

    // ---- spawns and points of interest ----
    const team: Team = west ? 0 : 1;
    for (const [x, z] of [
      [-25.2, -14.5],
      [-24.4, -10],
      [-25.3, -5.2],
      [-24.6, -1.4],
      [-25.2, 3],
      [-24.4, 7],
      [-25.3, 11],
      [-24.6, 16],
    ])
      spawns.push({ p: [x * m, 0, z], yaw: (-Math.PI / 2) * m, team });
    for (const [x, z, yaw] of [
      [-24.2, -20.4, -1.9],
      [-13.4, -20.8, 2.9],
      [-24.2, 20.4, -1.1],
      [-13.8, 17.2, -0.4],
      [-9.8, 17.6, -0.3],
      [-18.4, -11.9, -1.9],
    ])
      spawns.push({ p: [x * m, 0, z], yaw: yaw * m, team: -1 });
    const poi = (kind: Poi['kind'], x: number, z: number, lx: number, lz: number, y = 0) =>
      pois.push({ p: [x * m, y, z], kind, look: [lx * m, lz] });
    poi('hot', -4.9, -6.6, 6, -4);
    poi('hot', -4.9, 5.4, 6, 4);
    poi('hot', -9.4, 5.4, 8, 5);
    poi('hot', -8.6, -5.6, 8, -4);
    poi('hot', -5.2, -20.2, 6, -20);
    poi('hot', -7.2, 18.6, 6, 18);
    poi('hold', -12.9, -1.2, 4, -1);
    poi('hold', -13, -4.4, 4, -4);
    poi('hold', -16, 14.1, -10, 2);
    poi('hold', -8.8, 14.1, 0, 4);
    poi('hold', -12.4, 10.6, 2, 6);
    poi('hold', -3, -16.4, -8, -8, 0.05);
    poi('sniper', -12.4, -0.4, 8, 3, UP);
    poi('sniper', -12.5, -8.3, 8, -4, UP);
    poi('sniper', -3.2, -10.8, -4, 8, UP);
  }

  // ---- carousel ----
  put('carousel', 0, 0, 0.2);
  // ---- fun house ----
  {
    const X = 5.6,
      z0 = -18.6,
      z1 = -11.6,
      zc = (z0 + z1) / 2,
      side = P.lilac;
    for (const [y, h, up] of [
      [0, UP - 0.2, false],
      [UP, 2.5, true],
    ] as const) {
      brush(up ? P.yellow : side, P.white);
      wall(
        'x',
        z1 - 0.12,
        -X,
        X,
        y,
        h,
        0.24,
        'planks',
        up
          ? [door(-2.4, 1.7), door(2.4, 1.7), win(-4.6, 1, 1), win(4.6, 1, 1)]
          : [door(-3.4, 1.6), door(3.4, 1.6), win(0, 1.6)],
      );
      wall(
        'x',
        z0 + 0.12,
        -X,
        X,
        y,
        h,
        0.24,
        'planks',
        up ? [win(-3, 1.6), win(3, 1.6)] : [door(-2.6, 1.5), door(2.6, 1.5)],
      );
      for (const s of [-1, 1])
        wall(
          'z',
          s * (X - 0.12),
          z0 + 0.24,
          z1 - 0.24,
          y,
          h,
          0.24,
          'planks',
          up ? [door(-14.2, 1.7)] : [door(-16.9, 1.4)],
        );
      const n = boxes.length;
      brush(up ? P.sky : P.mint);
      const bare = (l: Open[]) => l.map(({ a, w, y, h }) => ({ a, w, y, h }));
      wall(
        'x',
        z1 - 0.26,
        -X + 0.25,
        X - 0.25,
        y,
        h,
        0.03,
        'planks',
        bare(
          up
            ? [door(-2.4, 1.7), door(2.4, 1.7), win(-4.6, 1, 1), win(4.6, 1, 1)]
            : [door(-3.4, 1.6), door(3.4, 1.6), win(0, 1.6)],
        ),
      );
      wall(
        'x',
        z0 + 0.26,
        -X + 0.25,
        X - 0.25,
        y,
        h,
        0.03,
        'planks',
        bare(up ? [win(-3, 1.6), win(3, 1.6)] : [door(-2.6, 1.5), door(2.6, 1.5)]),
      );
      for (const s of [-1, 1])
        wall(
          'z',
          s * (X - 0.26),
          z0 + 0.28,
          z1 - 0.28,
          y,
          h,
          0.03,
          'planks',
          bare(up ? [door(-14.2, 1.7)] : [door(-16.9, 1.4)]),
        );
      for (let i = n; i < boxes.length; i++) boxes[i].ghost = true;
      brush();
    }
    box('planks', 0, 0, zc, 2 * X - 0.5, 0.04, z1 - z0 - 0.5);
    box('planks', 0, UP - 0.2, zc, 2 * X, 0.2, z1 - z0);
    box('planks', 0, UP + 2.5, zc, 2 * X + 0.3, 0.16, z1 - z0 + 0.3);
    // Crooked passages below, one screen above.
    brush(P.orange, P.white);
    wall('z', 0, z0 + 0.24, z1 - 0.24, 0, UP - 0.2, 0.14, 'planks', [{ a: -13.2, w: 1.5, y: 0, h: 2.2 }]);
    brush(P.pink);
    for (const s of [-1, 1]) box('planks', s * 2.7, 0.04, -14.6, 2, 2.1, 0.12, { yaw: s * 0.5 });
    brush(P.coral);
    box('planks', 0, UP, -15.4, 2.8, 2.1, 0.14);
    // Balcony along the front, with a way off either end.
    brush(P.white);
    box('planks', 0, UP - 0.2, z1 + 0.9, 8.4, 0.2, 1.8);
    for (const x of [-4, -1.4, 1.4, 4]) box('planks', x, 0, z1 + 1.66, 0.16, UP - 0.2, 0.16);
    box('planks', 0, UP, z1 + 1.74, 8.4, 0.95, 0.1);
    // A stepped false front in stripes, with the name on it.
    const top = UP + 2.66,
      steps: [number, number][] = [
        [5.6, 0.45],
        [4.2, 0.45],
        [2.8, 0.45],
      ];
    let y = top;
    steps.forEach(([hw, h], i) => {
      brush([P.coral, P.yellow, P.sky][i]);
      box('planks', 0, y, z1 - 0.05, hw * 2, h, 0.16);
      y += h;
    });
    brush();
    signs.push({ p: [0, UP + 2.98, z1 + 0.06], yaw: 0, w: 5.6, h: 1.15, id: 'funhouse' });
    for (const s of [-1, 1]) {
      lamps.push({ p: [s * 0.1, 2.15, -16], yaw: (s * Math.PI) / 2, power: 7, color: [1, 0.72, 0.42], kind: 'wall' });
      lamps.push({ p: [s * 5.3, 2.2, -12.8], yaw: (-s * Math.PI) / 2, power: 6, color: [1, 0.72, 0.42], kind: 'wall' });
      lamps.push({
        p: [s * 5.3, UP + 2, -16.6],
        yaw: (-s * Math.PI) / 2,
        power: 6,
        color: [1, 0.72, 0.42],
        kind: 'wall',
      });
      drops.push([
        [s * 3.9, UP, z1 + 0.9],
        [s * 5.4, 0, z1 + 1.1],
      ]);
      put('cabinet', s * 1.2, z0 + 0.6, 0, 0.04);
      put('crate_wood', s * 4.6, -17.6, 0.3 * s, UP);
    }
  }
  // Store at the very end of the pier: closes the long view behind the fun house.
  brush(P.navy, P.white);
  box('planks', 0, 0, -20.9, 2.6, 2.4, 1.7);
  brush(P.white);
  box('planks', 0, 2.4, -20.9, 2.9, 0.1, 2, {});
  brush();
  signs.push({ p: [0, 1.6, -20.02], yaw: 0, w: 1.7, h: 0.7, id: 'deep' });

  // ---- ice cream kiosk ----
  {
    const z = 8.9,
      X = 2.3,
      Z = 1.6;
    brush(P.mint, P.white);
    wall('x', z - Z, -X, X, 0, 2.6, 0.14, 'planks', [
      { a: -1.15, w: 1.6, y: 1.05, h: 1.2 },
      { a: 1.15, w: 1.6, y: 1.05, h: 1.2 },
    ]);
    wall('x', z + Z, -X, X, 0, 2.6, 0.14, 'planks', [door(-1.2, 1.3), door(1.2, 1.3)]);
    for (const s of [-1, 1])
      wall('z', s * X, z - Z, z + Z, 0, 2.6, 0.14, 'planks', [{ a: z - 0.1, w: 1.7, y: 1.05, h: 1.2 }]);
    wall('z', 0, z - Z, z + 0.3, 0, 2.6, 0.12, 'planks');
    brush(P.white);
    box('planks', 0, 0.98, z - Z - 0.12, 2 * X + 0.2, 0.07, 0.34, G);
    box('planks', 0, 2.6, z, 2 * X + 0.3, 0.12, 2 * Z + 0.3);
    for (let i = 0; i < 12; i++) {
      brush(i % 2 ? P.white : P.coral);
      const x = -X - 0.3 + (i + 0.5) * ((2 * X + 0.6) / 12);
      boxes.push({
        c: [x, 2.42, z - Z - 0.5],
        s: [(2 * X + 0.6) / 12, 0.05, 1.05],
        pitch: 0.38,
        mat: 'planks',
        surf: 'wood',
        ghost: true,
        paint: i % 2 ? P.white : P.coral,
      });
      box('planks', x, 2.02, z - Z - 0.99, (2 * X + 0.6) / 12, 0.2, 0.03, G);
    }
    brush();
    signs.push({ p: [0, 3.05, z - Z - 0.02], yaw: Math.PI, w: 2.6, h: 0.75, id: 'ices' });
    signs.push({ p: [0, 3.05, z - Z + 0.03], yaw: 0, w: 2.6, h: 0.75, id: 'ices' });
    for (const s of [-1, 1])
      lamps.push({
        p: [s * 0.1, 2.1, z - 0.5],
        yaw: (s * Math.PI) / 2,
        power: 5,
        color: [1, 0.72, 0.42],
        kind: 'wall',
      });
  }

  // ---- way in from the shore, shut ----
  brush(P.coral);
  for (const s of [-1, 1]) box('planks', s * 3.6, 0, 21.6, 0.4, 4.2, 0.4);
  brush(P.sky);
  box('planks', 0, 4.2, 21.6, 8.2, 1.3, 0.2, {});
  brush(P.white);
  for (const s of [-1, 1]) box('planks', s * 1.75, 0, 21.7, 3.3, 2.2, 0.1);
  box('planks', 0, 5.5, 21.6, 8.5, 0.12, 0.36, G);
  brush();
  signs.push({ p: [0, 4.85, 21.48], yaw: Math.PI, w: 7.4, h: 1.05, id: 'tuppenny' });
  put('barrier', 0.4, 17.2, 0.08);

  // ---- seen from the rail and never reached: the big wheel, the pier's neck, and the front with its painted houses ----
  box('planks', 0, -0.7, -40, 30, 0.7, 13, G);
  box('planks', 0, -0.7, -28.5, 3, 0.66, 12, G);
  put('wheel', 6.5, -40, Math.PI / 2 + 0.12, 0);
  for (const x of [-13, -4, 5, 13]) for (const z of [-45, -35]) box('rust', x, -2.4, z, 0.5, 1.9, 0.5, G);
  box('planks', 0, -0.75, 42, 9, 0.7, 40, G);
  for (let z = 26; z < 62; z += 6) for (const s of [-1, 1]) box('rust', s * 4, -2.4, z, 0.4, 1.8, 0.4, G);
  box('mud', 0, -2, 88, 420, 1.05, 52, { ghost: true, paint: [0.5, 0.38, 0.22] });
  box('concrete', 0, -1.6, 86, 420, 2.6, 36, G);
  const front = [P.pink, P.cream, P.sky, P.mint, P.yellow, P.white, P.coral, P.lilac, P.teal];
  for (let i = 0; i < 26; i++) {
    const x = -112 + i * 9,
      h = 8 + ((i * 7) % 5) * 1.1;
    brush(front[(i * 4) % front.length]);
    box('plaster', x, 1, 80, 8.9, h, 9, G);
    brush(P.white);
    box('planks', x, 1 + h, 75.6, 9, 0.35, 0.5, G);
    for (let r = 0; r < 3; r++)
      for (const u of [-2.4, 0, 2.4]) {
        brush(P.white);
        box('planks', x + u, 2 + r * 2.5, 75.45, 1.5, 1.8, 0.1, G);
        brush(P.navy);
        box('planks', x + u, 2.15 + r * 2.5, 75.4, 1.15, 1.5, 0.1, G);
      }
    brush();
    box('tiles', x, 1 + h, 80.4, 8.6, 1.3, 7, G);
  }

  return {
    id: 'tuppenny',
    name: 'Tuppenny Pier',
    blurb:
      'A painted funfair out over the sea. Run up the slides, hold the carousel, and mind who is on the roof of the amusements.',
    sides: ['Starts at the west rail.', 'Starts at the east rail.'],
    dirt: () => false,
    dirtZ: -99,
    sea: 1.5,
    bunting,
    bulbs,
    deck: 0,
    sites: [
      { p: [13.4, 0, -13.6], r: 2.6 },
      { p: [13.6, 0, 7.2], r: 2.7 },
    ],
    points: [
      { p: [-14.4, 0, 7.6], r: 3 },
      { p: [0, 0.2, 3.7], r: 3.6 },
      { p: [14.4, 0, 7.6], r: 3 },
    ],
    grounds: [
      { p: [0, 0.2, 3.7], r: 3.6 },
      { p: [-13.6, 0, 7.4], r: 3.2 },
      { p: [2.6, 0.04, -16.6], r: 3.4 },
      { p: [13.6, 0, 7.4], r: 3.2 },
      { p: [0, 0, 15], r: 3.4 },
    ],
    bases: [
      [-23.6, 0, -3.2],
      [23.6, 0, -3.2],
    ],
    views: [
      [-9.5, 4.9, 9.8, -36, -10, 0.3, 14],
      [3.4, 4.7, -10.6, 172, -14, 0.12, 13],
      [-22.5, 2.2, 13.4, -76, 1, 0.3, 14],
      [12.8, 4.8, -8.6, 128, -9, 0.2, 13],
    ],
    drops,
    bounds: { x: BX, z: BZ, h: 12 },
    boxes,
    props,
    lamps,
    spawns,
    pois,
    signs,
    pipes: k.pipes,
    cables: k.cables,
  };
}
