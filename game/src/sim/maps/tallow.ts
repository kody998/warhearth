import { kit, type Lamp, type MapData, type Mat, type N3, type Open, type Poi } from '../mapkit';
import type { Team } from '../types';
/** Quay height, and floor-to-floor height of the winding houses. */
const Q = 2.6,
  UP = 3.3;
/**
 * Tallow Lock: a canal lock with the water let out. A sunken chamber runs down the middle, quays stand either side of it,
 * and each quay carries a two-storey winding house set diagonally across from the other. Turn the map half round and it is
 * the same map, so everything below is written once, for the west side, and placed twice.
 */
export function tallow(): MapData {
  const k = kit(),
    { boxes, props, lamps, spawns, pois, signs, pipes, cables, box, put, G, wall, stairs, railing, bags } = k;
  box('asphalt', 0, -0.5, 0, 70, 0.5, 54, { hidden: true });
  for (const s of [1, -1] as const) {
    const west = s > 0,
      turn = west ? 0 : Math.PI,
      b = (mat: Mat, x: number, y: number, z: number, w: number, h: number, d: number, o = {}) =>
        box(mat, x * s, y, z * s, w, h, d, o),
      p = (id: string, x: number, z: number, yaw = 0, y = 0, sc?: number, tilt?: N3) =>
        put(id, x * s, z * s, yaw + turn, y, sc, tilt),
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
        wall(
          axis,
          at * s,
          Math.min(a0 * s, a1 * s),
          Math.max(a0 * s, a1 * s),
          y0,
          h,
          t,
          mat,
          open.map((o) => ({ ...o, a: o.a * s })),
        ),
      st = (x: number, z: number, yaw: number, y0: number, rise: number, run: number, wd: number, rail = true) =>
        stairs(x * s, z * s, yaw + turn, y0, rise, run, wd, 'tread', rail),
      rail = (x0: number, z0: number, x1: number, z1: number, y: number) => railing(x0 * s, z0 * s, x1 * s, z1 * s, y),
      sand = (x: number, z: number, yaw: number, n: number, rows: number, y = 0) => bags(x * s, z * s, yaw, n, rows, y),
      lamp = (x: number, y: number, z: number, yaw: number, power: number, color: N3 = [1, 0.72, 0.42]) =>
        lamps.push({ p: [x * s, y, z * s], yaw: yaw + turn, power, color, kind: 'wall' } satisfies Lamp);

    // ---- perimeter ----
    w('z', -24, -16, 16, 0, 4.4, 0.3, 'slab');
    b('concrete', -24, 4.4, 0, 0.42, 0.14, 32, G);
    for (let z = -15; z <= 15; z += 5) b('concrete', -23.8, 0, z, 0.3, 4.55, 0.34, G);
    b('slab', -24, 4.4, 0, 0.2, 9, 32, { clip: true });
    w('x', -16, -24.15, 24.15, 0, 6.8, 0.3, 'brick');
    b('concrete', 0, 6.8, -16, 48.6, 0.16, 0.46, G);
    for (let x = -21; x <= 21; x += 6) b('brick', x, 0, -15.8, 0.6, 6.95, 0.3, G);
    b('slab', 0, 6.8, -16, 48, 8, 0.2, { clip: true });

    // ---- quay: x -16.5..-5, with the sluice tunnel running under it ----
    b('concrete', -10.75, 0, -11.65, 11.5, Q, 8.7);
    b('concrete', -10.75, 0, 5.55, 11.5, Q, 20.9);
    b('concrete', -10.75, Q - 0.3, -6.1, 11.5, 0.3, 2.4);
    b('asphalt', -10.75, Q, 0, 10.4, 0.015, 31.6, G);
    for (const [x, o] of [
      [-5, 1],
      [-16.5, -1],
    ] as const) {
      for (const [z0, z1] of o > 0
        ? [
            [-13.2, -7.45],
            [-4.75, 13.2],
          ]
        : [
            [-15.85, -7.45],
            [-4.75, 15.85],
          ])
        b('brick', x + o * 0.02, 0, (z0 + z1) / 2, 0.08, Q - 0.28, z1 - z0, G);
      b('slab', x + o * 0.03, Q - 0.28, 0, 0.6, 0.3, o > 0 ? 26.4 : 31.7, G);
      // Tunnel mouth.
      for (const z of [-7.42, -4.78]) b('concrete', x + o * 0.06, 0, z, 0.3, Q - 0.2, 0.26, G);
      b('concrete', x + o * 0.06, Q - 0.42, -6.1, 0.3, 0.24, 2.9, G);
    }
    for (const z of [-3.6, 2.2, 4.4, 12.4]) b('planks', -4.93, 0, z, 0.12, Q - 0.3, 0.24, G);
    for (const z of [-7.24, -4.96]) b('brick', -10.75, 0, z, 11.4, Q - 0.3, 0.12, G);
    // Head gate and the ground behind it, which carries the quay across.
    b('green', 0, 0, -13.7, 10, Q - 0.1, 1);
    b('planks', 0, Q - 0.1, -13.7, 10, 0.1, 1.1);
    b('concrete', 0, 0, -15.1, 10, Q, 1.8);
    b('asphalt', 0, Q, -15.05, 10, 0.012, 1.7, G);
    for (let i = 0; i < 9; i++) b('rust', -4.6 + i * 1.15, 0, -13.16, 0.14, Q - 0.12, 0.12, G);
    for (const y of [0.3, 1.2, 2.1]) b('rust', 0, y, -13.14, 9.9, 0.14, 0.1, G);
    b('green', 0, 0, -13.1, 0.5, Q - 0.1, 0.24, G);
    rail(-4.9, -13.24, -1.6, -13.24, Q);

    // ---- winding house: x -15..-6.5, z 3..12 ----
    w('x', 3, -15, -6.5, Q, UP, 0.3, 'brick', [
      { a: -13.3, w: 1.6, y: 0, h: 2.4, door: true },
      { a: -9, w: 2.2, y: 1.05, h: 1.3, win: true },
    ]);
    w('x', 12, -15, -6.5, Q, UP, 0.3, 'brick', [
      { a: -8.3, w: 1.7, y: 0, h: 2.4, door: true },
      { a: -11.6, w: 2, y: 1.05, h: 1.3, win: true },
    ]);
    w('z', -6.5, 3, 12, Q, UP, 0.3, 'brick', [{ a: 7.2, w: 3.2, y: 0, h: 2.7, door: true }]);
    w('z', -15, 3, 12, Q, UP, 0.3, 'brick', [{ a: 5.2, w: 1.6, y: 1.05, h: 1.2, win: true }]);
    const L = Q + UP;
    w('x', 3, -15, -6.5, L, 3, 0.3, 'brick', [
      { a: -11.5, w: 1.5, y: 0, h: 2.3, door: true },
      { a: -8.4, w: 1.6, y: 1, h: 1.2, win: true },
    ]);
    w('x', 12, -15, -6.5, L, 3, 0.3, 'brick', [{ a: -9, w: 2, y: 1, h: 1.2, win: true }]);
    w('z', -6.5, 3, 12, L, 3, 0.3, 'brick', [
      { a: 5, w: 1.7, y: 0.95, h: 1.25, win: true },
      { a: 9.8, w: 1.7, y: 0.95, h: 1.25, win: true },
    ]);
    w('z', -15, 3, 12, L, 3, 0.3, 'brick', [{ a: 8.5, w: 1.6, y: 1.1, h: 1.1, win: true }]);
    b('floor', -10.75, Q, 7.5, 8.2, 0.03, 8.7, G);
    b('concrete', -9.85, L - 0.2, 7.5, 6.4, 0.2, 8.7);
    b('concrete', -13.95, L - 0.2, 4.875, 1.8, 0.2, 3.45);
    b('planks', -9.85, L, 7.5, 6.38, 0.015, 8.68, G);
    b('planks', -13.95, L, 4.875, 1.8, 0.015, 3.43, G);
    for (const z of [4.6, 6.6, 8.6, 10.6]) b('rust', -9.85, L - 0.42, z, 6.4, 0.22, 0.14, G);
    st(-14.1, 11.3, 0, Q, UP, 4.7, 1.4);
    rail(-13.05, 6.6, -13.05, 11.8, L);
    b('concrete', -10.75, L + 3, 7.5, 9.3, 0.2, 9.8);
    for (const z of [2.68, 12.32]) b('brick', -10.75, L + 3.2, z, 9.3, 0.45, 0.24);
    for (const x of [-15.3, -6.2]) b('brick', x, L + 3.2, 7.5, 0.24, 0.45, 9.8);
    for (const [x, z] of [
      [-15, 3],
      [-6.5, 3],
      [-15, 12],
      [-6.5, 12],
    ])
      b('brick', x, Q, z, 0.62, 2 * UP - 0.1, 0.62);
    b('concrete', -10.75, L - 0.12, 2.83, 9, 0.2, 0.12, G);
    b('concrete', -10.75, L - 0.12, 12.17, 9, 0.2, 0.12, G);
    b('concrete', -6.33, L - 0.12, 7.5, 0.12, 0.2, 9, G);
    // Hoist beam out over the chamber, and the old winch it served.
    b('rust', -5.2, L + 2.55, 7.4, 6.4, 0.26, 0.2, G);
    props.push({ id: 'crane_winch', p: [-3 * s, L + 2.3, 7.4 * s], yaw: Math.PI / 2, s: 0.8 });
    b('green', -11.4, Q, 7.8, 1.5, 1.15, 2.2);
    b('rust', -11.4, Q + 1.15, 7.8, 0.9, 0.35, 1.6);
    b('rust', -12.35, Q, 7.8, 0.28, 1.45, 0.28);
    // Outside steel stair to the loft.
    b('tread', -11.5, L - 0.12, 2.15, 1.7, 0.12, 1.4);
    st(-11.5, -3.25, Math.PI, Q, UP, 4.7, 1.5);
    rail(-10.68, 1.45, -10.68, 2.8, L);
    rail(-12.32, 1.45, -12.32, 2.8, L);
    for (const x of [-12.28, -10.72]) b('rust', x, Q, 1.55, 0.1, UP, 0.1);

    // ---- ways up and down ----
    st(-20.7, -1.1, -Math.PI / 2, 0, Q, 4.2, 2.2);
    st(-20.7, 14.1, -Math.PI / 2, 0, Q, 4.2, 2.2);
    st(-4.25, 11.4, 0, 0, Q, 3.9, 1.35);
    b('tread', -4.25, Q - 0.12, 6.75, 1.45, 0.12, 1.5);
    b('rust', -3.6, 0, 6.1, 0.1, Q - 0.1, 0.1);
    b('rust', -3.6, 0, 7.4, 0.1, Q - 0.1, 0.1);
    st(-4.25, -8.1, 0, 0, Q, 3.7, 1.35);
    b('tread', -4.25, Q - 0.12, -12.5, 1.45, 0.12, 1.4);
    b('rust', -3.6, 0, -11.9, 0.1, Q - 0.1, 0.1);
    // Half of the middle bridge; the other half comes from the other side.
    b('tread', -2.5, Q - 0.14, 0, 5, 0.14, 2.3);
    b('rust', -2.5, Q - 0.36, 1.05, 5, 0.24, 0.14, G);
    b('rust', -2.5, Q - 0.36, -1.05, 5, 0.24, 0.14, G);
    rail(-4.9, 1.12, -0.7, 1.12, Q);
    b('green', -1.7, Q, -0.62, 0.1, 1.12, 1.0);
    b('rust', -1.7, Q + 1.12, -0.62, 0.14, 0.05, 1.04, G);

    // ---- chamber ----
    p('container_open', -0.9, -5.4, Math.PI / 2 + 0.05);
    p('crate_mil', 1.9, -3.1, 0.5);
    p('crate_mil', 1.9, -3.1, 0.65, 0.46);
    p('crate_old', 2.7, -2.7, 1.1);
    p('barrier', 2.4, -9.2, 0.25);
    p('barrel_a', 0.9, -11.6);
    p('barrel_c', 1.6, -12.1);
    sand(-1.9, 3.1, 0.15, 3, 4);
    p('tyre', -3.9, 1.9, 0.4, 0.1, 1.6, [Math.PI / 2, 0, 0]);
    p('trashbag', 4.2, -4.3, 0.6);
    p('pallet_a', -2.6, 0.3, 0.4);

    // ---- open quay ----
    p('container_shut', -12.6, -14.1, 0.02, Q);
    p('covered_car', -8.3, -10.6, 0.32, Q);
    p('crate_mil', -14.6, -9.3, 0.2, Q);
    p('crate_mil', -14.6, -9.3, 0.05, Q + 0.46);
    p('crate_wood', -13.4, -9.1, 1.2, Q);
    p('barrier', -6.3, -4.4, 1.52, Q);
    p('barrier', -6.25, -2.4, 1.62, Q);
    p('barrier', -9.2, -5.4, 0.1, Q);
    p('generator', -8.7, 1.7, 0.1, Q);
    p('barrel_b', -7.5, 2.0, 0, Q);
    p('barrel_a', -15.8, 1.9, 0, Q);
    p('pallet_b', -14.6, -4.6, 0.2, Q);
    p('cement_bag', -14.6, -4.5, 0.3, Q + 0.14);
    p('cement_bag', -14.4, -4.9, 1.5, Q + 0.14);
    p('cement_bag', -14.5, -4.7, 0.6, Q + 0.31);
    p('propane', -15.7, -5.6, 0, Q);
    p('jerrycan', -9.7, 1.8, 0.7, Q);
    sand(-7.4, -7.2, 0.08, 3, 4, Q);
    p('utility_box_b', -12.6, 12.6, 0, Q);
    p('crate_old', -6.0, 13.6, 0.3, Q);
    p('crate_old', -6.0, 13.6, 0.8, Q + 0.29);
    p('crate_mil', -5.9, 14.3, 1.4, Q);
    p('hand_truck', -10.4, 12.55, Math.PI, Q);

    // ---- winding house contents ----
    p('tool_chest', -14.5, 3.9, Math.PI / 2, Q);
    p('drill_press', -7.3, 11.2, -2.3, Q);
    p('crate_mil', -7.5, 4.0, 0.1, Q);
    p('crate_mil', -7.5, 4.0, 0.3, Q + 0.46);
    p('cardboard', -10.6, 11.4, 0.4, Q);
    p('cardboard', -11.1, 11.3, 1.1, Q);
    p('crate_mil', -7.6, 7.4, Math.PI / 2, L);
    p('ammo_box', -7.6, 7.2, 0.4, L + 0.46);
    p('crate_wood', -11.6, 10.9, 1.4, L);
    p('cardboard', -14.3, 4.0, 0.5, L);
    p('cardboard', -13.8, 3.8, 1.3, L);

    // ---- landing yard: x -24..-16.5 ----
    p('truck_ural', -20.4, -11.6, 0.1);
    p('container_shut', -21.0, 5.4, 1.55);
    p('barrier', -18.0, 2.6, 1.5);
    p('crate_mil', -18.2, 9.8, 0.4);
    p('crate_mil', -18.2, 9.8, 0.6, 0.46);
    p('dumpster_b', -23.0, -4.6, Math.PI / 2);
    p('trashbag', -22.9, -3.0, 0.8);
    p('barrel_a', -17.3, -8.3);
    p('barrel_c', -17.4, -9.1);
    p('utility_box_a', -23.5, 10.4, Math.PI / 2);
    p('pallet_a', -17.6, 5.2, 0.2);
    p('tyre', -23.2, 1.0, 0.3, 0.1, 1.5, [Math.PI / 2, 0, 0]);

    // ---- beyond the walls ----
    p('brick_building', -13, -23.5, Math.PI / 2);
    p('brick_building', 9, -24.2, Math.PI / 2);
    p('brick_building', -31.8, 7, 0);
    p('chem_tank', -30, -11, 0, 0, 1.6);
    for (const [x, z, y] of [
      [-16.7, 4.0, 0],
      [-16.7, 11.2, 0],
      [-23.6, -8, 0],
      [-23.6, 13, 0],
      [-4.8, 4.9, 0],
      [-4.8, -3.0, 0],
      [3.4, -12.9, 0],
      [-15.7, -15.6, Q],
      [-6.2, 2.7, Q],
      [-3.0, -15.6, Q],
      [-15.6, 12.4, Q],
    ])
      for (let i = 0; i < 3; i++)
        p(
          ['weed_a', 'weed_b', 'weed_c'][(i + Math.round(x * 3 + 90)) % 3],
          x + Math.sin(z * 5 + i * 2.1) * 0.2,
          z + Math.cos(x * 3 + i * 2.4) * 0.35,
          i * 2 + x,
          y,
          0.8 + ((i * 3) % 4) * 0.18,
        );
    for (let i = 0; i < 9; i++) p('rock', -3 + ((i * 2.7) % 6), -12 + i * 2.6, i, -0.01, 1 + (i % 3) * 0.5);

    // ---- lights, signs, fixtures ----
    lamp(-13.3, Q + 2.75, 2.7, Math.PI, 5);
    lamp(-8.3, Q + 2.75, 12.3, 0, 5);
    lamp(-6.2, Q + 3.0, 9.4, Math.PI / 2, 7);
    lamp(-14.7, Q + 2.6, 7.4, Math.PI / 2, 6);
    lamp(-10.8, L + 2.4, 11.7, Math.PI, 6);
    lamp(-16.8, Q + 0.25, -6.1, -Math.PI / 2, 5);
    lamp(-4.75, 2.05, -3.4, Math.PI / 2, 4);
    lamp(-10.75, 1.95, -7.1, 0, 4, [0.75, 0.9, 1]);
    signs.push(
      { p: [-10.75 * s, L + 2.3, 2.82 * s], yaw: Math.PI + turn, w: 6.2, h: 1.0, id: 'tallow' },
      { p: [-6.32 * s, L + 0.15, 7.4 * s], yaw: Math.PI / 2 + turn, w: 0.9, h: 0.9, id: west ? 'west' : 'east' },
      { p: [-4.92 * s, 1.35, 3.3 * s], yaw: Math.PI / 2 + turn, w: 0.46, h: 2.2, id: 'gauge' },
      { p: [-16.66 * s, 1.55, -8.3 * s], yaw: -Math.PI / 2 + turn, w: 1.1, h: 0.75, id: 'sluice' },
      { p: [-23.7 * s, 2.7, 3.5 * s], yaw: Math.PI / 2 + turn, w: 5, h: 1.3, id: west ? 'corvane' : 'ostrik' },
    );
    p('power_box', -15.16, 9.6, -Math.PI / 2, Q + 1.2);
    p('power_box', -10.6, 2.84, Math.PI, Q + 1.25);
    p('aircon', -15.35, 10.6, -Math.PI / 2, L + 0.2);
    pipes.push(
      {
        pts: [
          [-15.3 * s, Q, 11.4 * s],
          [-15.3 * s, L + 2.6, 11.4 * s],
          [-15.3 * s, L + 2.6, 3.6 * s],
        ],
        r: 0.08,
        m: 0,
      },
      {
        pts: [
          [-16.3 * s, 2.02, -7.05 * s],
          [-5.2 * s, 2.02, -7.05 * s],
        ],
        r: 0.09,
        m: 1,
      },
      {
        pts: [
          [-6.2 * s, Q, 3.3 * s],
          [-6.2 * s, L + 2.7, 3.3 * s],
          [-6.2 * s, L + 2.7, 11.6 * s],
        ],
        r: 0.06,
        m: 1,
      },
    );
    cables.push(
      [[-15.2 * s, L + 3.4, 3 * s], [-23.9 * s, 4.5, -9 * s], 1.1],
      [[-12.2 * s, L + 3.4, 2.7 * s], [-9.5 * s, 6.9, -15.9 * s], 1.3],
    );
    if (west)
      cables.push(
        [[-6.3, L + 3.4, 4.2], [6.3, L + 3.4, -4.2], 1.0],
        [[-6.3, L + 3.4, 4.8], [6.3, L + 3.4, -3.6], 1.25],
      );

    // ---- spawns and points of interest ----
    const team: Team = west ? 0 : 1;
    for (const [x, z] of [
      [-22.7, -7.2],
      [-19, -4.2],
      [-22.8, 0.2],
      [-18.4, 6.6],
      [-22.8, 8.9],
      [-20.6, 10.6],
      [-22.6, 13.6],
      [-18.0, 11.9],
    ])
      spawns.push({ p: [x * s, 0, z * s], yaw: -Math.PI / 2 + turn, team });
    for (const [x, y, z, yaw] of [
      [-15.6, Q, 14.2, -1.57],
      [-7.2, Q, -14.8, 2.6],
      [-1.4, 0, -10.6, Math.PI],
      [-18, 0, -13.4, 2.6],
      [-13.4, Q, 4.6, -1.8],
      [-9, L, 10.8, 0],
    ])
      spawns.push({ p: [x * s, y, z * s], yaw: yaw + turn, team: -1 });
    const poi = (kind: Poi['kind'], x: number, y: number, z: number, lx: number, lz: number) =>
      pois.push({ p: [x * s, y, z * s], kind, look: [lx * s, lz * s] });
    poi('hot', -2.4, 0, 1.6, 2, -10);
    poi('hot', -3.2, 0, -5.6, 3, 8);
    poi('hot', 1.4, 0, -6.4, 0, 6);
    poi('hot', -10.6, 0, -6.1, 4, -6);
    poi('hot', -7.6, Q, -0.2, 8, 0);
    poi('hot', -11.8, Q, -7.2, 8, 0);
    poi('hot', -3.4, Q, -14.8, 10, -14);
    poi('hot', -9.4, Q, 5.6, -4, 6);
    poi('hot', -9.4, Q, 13.9, 6, 14);
    poi('hot', -18.6, 0, -6.1, -8, -6);
    poi('hold', -8.2, Q, 8.4, 6, 4);
    poi('hold', -13.6, Q, 13.6, 4, 14);
    poi('hold', -6.9, Q, -11.6, 6, -8);
    poi('hold', -7.3, Q, -3.4, 8, -5);
    poi('hold', -11.5, L, 4.6, -11, -10);
    poi('hold', -15.4, Q, -7.6, -4, -8);
    poi('sniper', -7.4, L, 5.1, 8, -2);
    poi('sniper', -7.4, L, 9.8, 9, 9);
    poi('sniper', -8.4, L, 3.8, -8, -14);
    poi('sniper', -5.8, Q, -14.9, 12, -9);
  }
  for (const l of lamps) {
    const y = l.yaw || 0;
    put('security_light', l.p[0] - Math.sin(y) * 0.1, l.p[2] - Math.cos(y) * 0.1, y, l.p[1] + 0.15);
  }
  const twice = (a: N3, b: N3): [N3, N3][] => [
    [a, b],
    [
      [-a[0], a[1], -a[2]],
      [-b[0], b[1], -b[2]],
    ],
  ];
  return {
    id: 'tallow',
    name: 'Tallow Lock',
    blurb:
      'A canal lock with the water let out. Tiny and even-sided: a sunken chamber, two quays, two winding houses. Nobody is ever far away.',
    sides: ['Starts at the west landing.', 'Starts at the east landing.'],
    dirt: (x, z) => Math.abs(x) < 5 && Math.abs(z) < 13.2,
    dirtZ: -99,
    deck: Q,
    sites: [
      { p: [9.6, Q, -5.4], r: 2.3 },
      { p: [11.6, Q, 7.6], r: 2.5 },
    ],
    points: [
      { p: [-10.6, Q, -7.4], r: 3 },
      { p: [0, 0, 0], r: 3.2 },
      { p: [10.6, Q, 7.4], r: 3 },
    ],
    grounds: [
      { p: [0, 0, 0], r: 3.2 },
      { p: [9.4, Q, -6], r: 3 },
      { p: [-10.6, Q, -7.4], r: 3 },
      { p: [10.6, Q, 7.4], r: 3 },
      { p: [-9.4, Q, 6], r: 3 },
    ],
    bases: [
      [-21.4, 0, 1.4],
      [21.4, 0, -1.4],
    ],
    views: [
      [-6.0, 4.6, -14.6, -152, -9, 0.25, 14],
      [-5.9, 7.3, 2.6, -68, -17, 0.2, 13],
      [0.4, 1.5, 12.2, 4, 3, 0.1, 13],
      [-20.2, 7.4, -12.2, -122, -15, 0.25, 14],
    ],
    drops: [
      ...twice([-5.3, Q, 3.4], [-3.4, 0, 3.4]),
      ...twice([-5.3, Q, -1.2], [-3.4, 0, -1.2]),
      ...twice([2.4, Q, 0.9], [2.4, 0, 3]),
      ...twice([-16.2, Q, -9.6], [-18.3, 0, -9.9]),
      ...twice([-16.2, Q, 1.2], [-18.2, 0, 1.2]),
      ...twice([0.4, Q, -13.5], [0.4, 0, -12]),
    ],
    bounds: { x: 24, z: 16, h: 12 },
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
